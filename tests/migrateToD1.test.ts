import { describe, expect, it } from 'vitest';
import { hashClaimCode } from '../server/accounts.ts';
import { planMigration } from '../tools/migrate_to_d1.ts';

const NOW = 1_800_000_000_000;
const DAY = 24 * 3600 * 1000;

const oldUser = (name: string) =>
  JSON.stringify({ name, salt: 'muoi-cu', hash: 'bam-cu', createdAt: 123, fails: 3, lockUntil: 999 });

/** Bản lưu bọc như máy chủ lưu: { updatedAt, data }. */
const saveOf = (xp: number, heroes: string[]) =>
  JSON.stringify({
    updatedAt: 5,
    data: {
      version: 2,
      buildings: [],
      player: { xp },
      heroes: { roster: Object.fromEntries(heroes.map((h) => [h, { level: 1 }])), team: [heroes[0] ?? null] },
    },
  });

const entries = [
  { key: 'user/quananh12901', value: oldUser('Quananh12901') },
  { key: 'save/quananh12901', value: saveOf(0, ['kael', 'wukong']) },
  { key: 'user/ban1', value: oldUser("Ban'1") },
  { key: 'save/ban1', value: saveOf(1500, ['kael', 'wukong']) }, // cấp 6
  { key: 'user/ban2', value: oldUser('ban2') },
  { key: 'save/ban2', value: saveOf(100, ['wukong']) }, // cấp 2
  { key: 'user/hong', value: oldUser('hong') },
  { key: 'save/hong', value: '{không phải json' },
  { key: 'save/mocoi', value: saveOf(5000, ['wukong']) }, // không có user
  { key: 'session/abc123', value: JSON.stringify({ user: 'ban1', exp: 1 }) },
];

/** Lấy giá trị JSON của một khoá từ câu SQL sinh ra. */
function valueOf(sql: string, key: string): Record<string, any> {
  const line = sql.split('\n').find((l) => l.startsWith(`INSERT INTO kv (key, value) VALUES ('${key}',`))!;
  expect(line).toBeTruthy();
  const m = /VALUES \('[^']*', '(.*)'\) ON CONFLICT/.exec(line)!;
  return JSON.parse(m[1].replace(/''/g, "'"));
}

describe('planMigration', () => {
  it('giữ quananh12901 và cấp >= 5, bỏ phần còn lại', async () => {
    const plan = await planMigration(entries, NOW);
    for (const k of ['user/quananh12901', 'save/quananh12901', 'user/ban1', 'save/ban1'])
      expect(plan.sql).toContain(`INSERT INTO kv (key, value) VALUES ('${k}',`);
    expect(plan.sql).not.toContain("'user/ban2'");
    expect(plan.sql).not.toContain("'save/ban2'");
    expect(plan.sql).not.toContain("'user/hong'");
    expect(plan.sql).not.toContain("'save/mocoi'");
    expect(plan.sql).not.toContain('session/');
    expect(plan.codes.map((c) => c.username).sort()).toEqual(['ban1', 'quananh12901']);
    expect([...plan.skipped].sort()).toEqual(['ban2', 'hong', 'mocoi']);
    expect(plan.sql.match(/ON CONFLICT\(key\) DO UPDATE SET value = excluded\.value;/g)).toHaveLength(4);
  });

  it('bản ghi user mất salt/hash, có mã nhận khớp và hạn 30 ngày', async () => {
    const plan = await planMigration(entries, NOW);
    for (const { username, code } of plan.codes) {
      const rec = valueOf(plan.sql, `user/${username}`);
      expect(rec.salt).toBeUndefined();
      expect(rec.hash).toBeUndefined();
      expect(rec.algo).toBeUndefined();
      expect(rec.iter).toBeUndefined();
      expect(rec.fails).toBe(0);
      expect(rec.lockUntil).toBe(0);
      expect(rec.createdAt).toBe(123);
      expect(rec.reset.codeHash).toBe(await hashClaimCode(code));
      expect(rec.reset.exp).toBe(NOW + 30 * DAY);
    }
  });

  it('Kael còn ở quananh12901, bị gỡ ở ban1 (giữ nguyên bọc)', async () => {
    const plan = await planMigration(entries, NOW);
    const q = valueOf(plan.sql, 'save/quananh12901');
    expect(q.data.heroes.roster.kael).toBeTruthy();
    const b = valueOf(plan.sql, 'save/ban1');
    expect(b.updatedAt).toBe(5);
    expect(b.data.heroes.roster.kael).toBeUndefined();
    expect(b.data.heroes.roster.wukong).toBeTruthy();
  });

  it('bản lưu thô (không bọc) được bọc lại thành { updatedAt, data }', async () => {
    const raw = { version: 2, buildings: [], player: { xp: 1500 }, heroes: { roster: { wukong: { level: 1 } }, team: ['wukong'] } };
    const plan = await planMigration(
      [
        { key: 'user/tho', value: oldUser('tho') },
        { key: 'save/tho', value: JSON.stringify(raw) },
      ],
      NOW,
    );
    const v = valueOf(plan.sql, 'save/tho');
    expect(v.updatedAt).toBe(NOW);
    expect(v.data.player.xp).toBe(1500);
    expect(v.data.heroes.roster.wukong).toBeTruthy();
  });

  it('nhân đôi dấu nháy đơn trong JSON', async () => {
    const plan = await planMigration(entries, NOW);
    expect(plan.sql).toContain("Ban''1");
    expect(plan.sql).not.toMatch(/[^']'Ban'1/);
  });
});

/** Áp các câu INSERT/UPDATE lên một kho trong bộ nhớ. */
function applySql(sql: string): Map<string, string> {
  const kv = new Map<string, string>();
  const unq = (t: string) => t.replace(/''/g, "'");
  for (const line of sql.split('\n').filter(Boolean)) {
    let m = /^INSERT INTO kv \(key, value\) VALUES \('([^']*)', '(.*)'\) ON CONFLICT\(key\) DO UPDATE SET value = excluded\.value;$/.exec(line);
    if (m) {
      kv.set(m[1], unq(m[2]));
      continue;
    }
    m = /^UPDATE kv SET value = value \|\| '(.*)' WHERE key = '([^']*)';$/.exec(line);
    if (!m) throw new Error('Câu SQL lạ: ' + line.slice(0, 80));
    kv.set(m[2], kv.get(m[2])! + unq(m[1]));
  }
  return kv;
}

describe('planMigration với bản lưu lớn', () => {
  it('chia thành các câu <= 90.000 byte và ghép lại đúng nguyên văn', async () => {
    const filler = Array.from({ length: 12000 }, (_, i) => `Tôn Ngộ Không 😀 it's ${i}`).join('|');
    const big = JSON.stringify({
      updatedAt: 7,
      data: { version: 2, buildings: [], player: { xp: 9000 }, note: filler, heroes: { roster: { wukong: {} }, team: ['wukong'] } },
    });
    expect(big.length).toBeGreaterThan(300_000);
    const plan = await planMigration(
      [
        { key: 'user/big', value: oldUser('big') },
        { key: 'save/big', value: big },
      ],
      NOW,
    );
    const lines = plan.sql.split('\n').filter(Boolean);
    for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(90_000);
    expect(lines.filter((l) => l.startsWith('UPDATE kv')).length).toBeGreaterThan(2);
    expect(applySql(plan.sql).get('save/big')).toBe(big);
  });
});
