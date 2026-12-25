import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { handle, type KV } from '../server/accounts.ts';
import { d1KV } from '../server/d1kv.ts';
import type { SqlDb, SqlStatement } from '../server/pvp.ts';
import { gainFor, PVP } from '../src/config/pvp.ts';

/** D1 giả chạy trên SQLite thật trong bộ nhớ, dùng đúng file migration. */
function sqlDb(): SqlDb & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  for (const f of ['0001_kv', '0002_pvp']) raw.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), 'utf8'));
  const stmt = (sql: string, args: SQLInputValue[] = []): SqlStatement => ({
    bind: (...v) => stmt(sql, v as SQLInputValue[]),
    first: async <T>() => (raw.prepare(sql).get(...args) ?? null) as T | null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...args) as T[] }),
    run: async () => raw.prepare(sql).run(...args),
  });
  return {
    raw,
    prepare: (sql) => stmt(sql),
    batch: async (list) => {
      raw.exec('BEGIN');
      for (const s of list) await s.run();
      raw.exec('COMMIT');
    },
  };
}

const T0 = 1_800_000_000_000;
const HOUR = 3600_000;
let kv: KV;
let db: ReturnType<typeof sqlDb>;
const tokens: Record<string, string> = {};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function api(who: string, method: string, path: string, body?: unknown, now = T0): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (tokens[who]) headers.authorization = `Bearer ${tokens[who]}`;
  const req = new Request(`https://game.test/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handle(req, kv, now, db);
  return { status: res.status, data: await res.json() };
}

const PATH = '/pvp/v2';
const VILLAGE = [
  { type: 'townhall', x: 19, y: 19, level: 8 },
  { type: 'herohall', x: 26, y: 19, level: 6 },
  { type: 'barracks', x: 12, y: 19, level: 6 },
  { type: 'cannon', x: 15, y: 26, level: 3 },
];
/** Bản lưu mẫu theo lưới 44 ô cũ, máy chủ trả về theo lưới rộng (systems/widerVillage.ts). */
const SEEN = VILLAGE.map((b) => ({ ...b, x: b.x + 8, y: b.y + 8 }));

/** Đăng ký rồi gửi bản lưu. `open`: có mở trang Đấu người chơi, `raid`: bật Chế độ cướp. */
async function join(who: string, { raid = false, open = true, buildings = VILLAGE as unknown[] } = {}) {
  const r = await api(who, 'POST', '/register', { username: who, password: 'matkhau123' });
  tokens[who] = r.data.token;
  await api(who, 'PUT', '/save', {
    save: {
      version: 2,
      updatedAt: T0,
      civ: 'tamquoc',
      heroes: { roster: { lubu: { level: 40 }, diepham: { level: 35 } }, team: ['lubu', 'diepham'] },
      army: { levels: {} },
      buildings,
      resources: { gold: 11_000, wood: 5000, stone: 100, knowledge: 500 },
    },
  });
  if (open) expect((await api(who, 'GET', PATH)).status).toBe(200);
  if (raid) expect((await raidMode(who, true)).status).toBe(200);
}

const raidMode = (who: string, on: boolean, now = T0) => api(who, 'PUT', `${PATH}/raid`, { on }, now);
const rating = (u: string) => (db.raw.prepare('SELECT rating FROM pvp_players WHERE user = ?').get(u) as { rating: number }).rating;
const overview = async (who: string, now = T0 + HOUR) => (await api(who, 'GET', PATH, undefined, now)).data;
interface Report {
  stars: number;
  percent?: number;
  taken?: Record<string, number>;
}
/** Đánh một trận rồi báo kết quả sau một phút. */
const fight = async (who: string, target: string, mode: string, report: Report, at = T0) => {
  const a = await api(who, 'POST', `${PATH}/attack`, { target, mode }, at);
  expect(a.status).toBe(200);
  const { battle } = a.data;
  return { battle, res: await api(who, 'POST', `${PATH}/result`, { id: battle.id, percent: [30, 60, 80, 100][report.stars], ...report }, at + 60_000) };
};
const people = async (who: string) =>
  (await api(who, 'GET', `${PATH}/opponents`)).data.opponents.filter((o: { bot: boolean }) => !o.bot).map((o: { target: string }) => o.target).sort();

beforeEach(async () => {
  db = sqlDb();
  kv = d1KV(db);
  for (const k of Object.keys(tokens)) delete tokens[k];
  await join('anh');
  await join('binh');
});

describe('Máy chủ PvP', () => {
  it('cần đăng nhập; trang mở từ bản cũ được báo tải lại', async () => {
    expect((await api('khach', 'GET', PATH)).status).toBe(401);
    for (const [method, path] of [['GET', '/pvp'], ['PUT', '/pvp/defense'], ['POST', '/pvp/attack'], ['GET', '/pvp/v1/opponents']]) {
      const r = await api('anh', method, path, method === 'GET' ? undefined : {});
      expect(r.status, path).toBe(426);
      expect(r.data.error, path).toContain('Tải lại');
    }
  });

  it('làng, cấp tướng và cấp lính của bên thủ lấy từ bản lưu, không lấy từ dữ liệu gửi lên', async () => {
    const a = await api('anh', 'POST', `${PATH}/attack`, { target: 'binh', village: { levels: { lubu: 1 } }, loot: { gold: 9e9 } });
    const { foe, loot, name } = a.data.battle;
    expect(name).toBe('binh');
    expect(loot).toEqual({});
    expect(foe).toMatchObject({ civ: 'tamquoc', team: ['lubu', 'diepham'], levels: { lubu: 40, diepham: 35 }, buildings: SEEN });
    expect(foe.resources).toBeUndefined();
  });

  it('trinh sát được làng trước khi đánh, chưa bật cướp thì không báo tài nguyên', async () => {
    const r = await api('anh', 'POST', `${PATH}/scout`, { target: 'binh' });
    expect(r.data.village.buildings).toEqual(SEEN);
    expect(r.data.loot).toEqual({});
    await raidMode('binh', true);
    expect((await api('anh', 'POST', `${PATH}/scout`, { target: 'binh' })).data.loot).toEqual({ gold: 1000, wood: 400 });
    expect((await api('anh', 'POST', `${PATH}/scout`, { target: 'aido' })).status).toBe(404);
  });

  it('danh sách đối thủ không có mình, thiếu thì thêm máy', async () => {
    const { data } = await api('anh', 'GET', `${PATH}/opponents`);
    expect(data.opponents).toHaveLength(PVP.opponents);
    expect(await people('anh')).toEqual(['binh']);
  });

  it('người chưa từng mở Đấu người chơi vẫn hiện ra, Chế độ cướp tắt', async () => {
    await join('chi', { open: false });
    expect(db.raw.prepare(`SELECT 1 FROM pvp_players WHERE user = 'chi'`).get()).toBeUndefined();
    expect(await people('anh')).toEqual(['binh', 'chi']);
    const { battle } = await fight('anh', 'chi', 'ranked', { stars: 1 });
    expect(battle.name).toBe('chi');
    await raidMode('binh', true);
    expect((await api('binh', 'POST', `${PATH}/attack`, { target: 'chi', mode: 'raid' })).status).toBe(403);
  });

  it('chưa có Nhà chính hoặc bản lưu hỏng thì không vào danh sách và không làm hỏng tìm đối thủ', async () => {
    await join('trong', { open: false, buildings: [] });
    const r = await api('moi', 'POST', '/register', { username: 'moi', password: 'matkhau123' });
    tokens.moi = r.data.token;
    await kv.set('save/moi', '{hong');
    expect(await people('anh')).toEqual(['binh']);
    expect(await people('anh')).toEqual(['binh']);
    for (const target of ['trong', 'moi']) expect((await api('anh', 'POST', `${PATH}/attack`, { target })).status, target).toBe(404);
  });

  it('thắng: điểm theo số sao, trừ người thủ, thưởng nhận một lần', async () => {
    const { battle, res } = await fight('anh', 'binh', 'ranked', { stars: 2, percent: 81 });
    const gain = gainFor(battle.gain, 2);
    expect(battle.gain).toBe(20);
    expect(gain).toBe(16);
    expect(res.data).toMatchObject({ won: true, points: gain, rating: 1000 + gain });
    expect(rating('binh')).toBe(1000 - gain);
    expect(res.data.settle[0].loot).toEqual({});
    await api('anh', 'POST', `${PATH}/result`, { id: battle.id, stars: 3, percent: 100 }, T0 + 70_000);
    expect(rating('anh')).toBe(1000 + gain);
    expect((await overview('anh')).settle).toHaveLength(1);
    await api('anh', 'POST', `${PATH}/ack`, { ids: [battle.id] });
    expect((await overview('anh')).settle).toHaveLength(0);
    expect(await overview('binh')).toMatchObject({ settle: [], log: [{ attacking: false, won: false, opponent: 'anh', points: -gain, stars: 2, percent: 81 }] });
  });

  it('ba sao phải kèm 100%, báo thiếu thì chỉ tính hai sao', async () => {
    const { res } = await fight('anh', 'binh', 'ranked', { stars: 3, percent: 90 });
    expect(res.data.points).toBe(16);
    const full = await fight('binh', 'anh', 'ranked', { stars: 3, percent: 100 });
    expect(full.res.data.points).toBe(gainFor(full.battle.gain, 3));
  });

  it('bỏ dở trận coi như thua, báo thua rồi không đổi thành thắng được', async () => {
    const a = await api('anh', 'POST', `${PATH}/attack`, { target: 'binh' });
    const { loss, id } = a.data.battle;
    expect(rating('anh')).toBe(1000 - loss);
    await overview('binh');
    expect(rating('binh')).toBe(1000 + loss);
    const late = await api('anh', 'POST', `${PATH}/result`, { id, stars: 3, percent: 100 }, T0 + HOUR);
    expect(late.data.won).toBe(false);
    expect(rating('anh')).toBe(1000 - loss);
  });

  it('không nhận báo thắng quá sớm, không cho người khác báo hộ', async () => {
    const a = await api('anh', 'POST', `${PATH}/attack`, { target: 'binh' });
    const { id } = a.data.battle;
    expect((await api('anh', 'POST', `${PATH}/result`, { id, stars: 1, percent: 55 }, T0 + 1000)).status).toBe(400);
    expect((await api('binh', 'POST', `${PATH}/result`, { id, stars: 0 }, T0 + 60_000)).status).toBe(404);
  });

  it('chỉ cướp được khi cả hai bật Chế độ cướp; cướp xong người thủ có khiên', async () => {
    const raid = (who: string, target: string, now = T0, mode = 'raid') => api(who, 'POST', `${PATH}/attack`, { target, mode }, now);
    expect((await raid('anh', 'binh')).status).toBe(403);
    await raidMode('anh', true);
    expect((await raid('anh', 'binh')).status).toBe(403);
    await raidMode('binh', true);
    // Lấy được bao nhiêu trong kho thì cướp bấy nhiêu, báo quá số có thể mất thì chỉ tính tới đó.
    const { battle, res } = await fight('anh', 'binh', 'raid', { stars: 1, taken: { gold: 650, wood: 99_999, stone: 40 } });
    expect(battle.loot).toEqual({ gold: 1000, wood: 400 });
    expect(res.data.settle[0].loot).toEqual({ gold: 650, wood: 400 });
    const b = await overview('binh');
    expect(b.settle).toEqual([{ id: battle.id, side: 'def', opponent: 'anh', reward: { resources: {}, heroXp: 0 }, loot: { gold: 650, wood: 400 } }]);
    expect(b.me.shieldUntil).toBeGreaterThan(T0 + HOUR);
    await join('chi', { raid: true });
    expect((await raid('chi', 'binh', T0 + HOUR)).status).toBe(409);
    expect((await raid('chi', 'binh', T0 + HOUR, 'ranked')).status).toBe(200);
    // vừa đi cướp xong thì chưa tắt được, đủ 24 giờ mới tắt
    expect((await raidMode('anh', false, T0 + HOUR)).status).toBe(409);
    expect((await raidMode('anh', false, T0 + 25 * HOUR)).status).toBe(200);
  });

  it('không được sao nào thì không ai mất tài nguyên', async () => {
    for (const u of ['anh', 'binh']) await raidMode(u, true);
    await fight('anh', 'binh', 'raid', { stars: 0, taken: { gold: 700 } });
    for (const u of ['anh', 'binh']) expect((await overview(u)).settle).toEqual([]);
  });

  it('không đánh lại cùng người trong 12 giờ và tối đa 10 lượt trong 24 giờ', async () => {
    await fight('anh', 'binh', 'ranked', { stars: 0 });
    expect((await api('anh', 'POST', `${PATH}/attack`, { target: 'binh' }, T0 + HOUR)).status).toBe(409);
    for (let i = 1; i < PVP.attacksPerDay; i++) await fight('anh', `bot:40:${i}`, 'ranked', { stars: 0 }, T0 + i * 120_000);
    expect((await api('anh', 'POST', `${PATH}/attack`, { target: 'bot:40:99' }, T0 + HOUR)).status).toBe(429);
    expect((await api('anh', 'POST', `${PATH}/attack`, { target: 'binh' }, T0 + 25 * HOUR)).status).toBe(200);
  });

  it('máy: không cướp được, không chọn máy quá yếu, thắng được nửa điểm', async () => {
    expect((await api('anh', 'POST', `${PATH}/attack`, { target: 'bot:40:1', mode: 'raid' })).status).toBe(400);
    expect((await api('anh', 'POST', `${PATH}/attack`, { target: 'bot:5:1' })).status).toBe(400);
    const { battle, res } = await fight('anh', 'bot:40:1', 'ranked', { stars: 3, percent: 100 });
    expect(battle.foe).toEqual({ level: 40, seed: 1 });
    expect(res.data.points).toBe(10);
  });
});
