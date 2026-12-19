import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { handle, type KV } from '../server/accounts.ts';
import { d1KV } from '../server/d1kv.ts';
import type { SqlDb, SqlStatement } from '../server/pvp.ts';
import { PVP, suggestFormation } from '../src/config/pvp.ts';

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

const heroes = { lubu: 40, diepham: 35 };
const formation = suggestFormation({ civ: 'tamquoc', heroes });

async function join(who: string, raid = false, withDefense = true) {
  const r = await api(who, 'POST', '/register', { username: who, password: 'matkhau123' });
  tokens[who] = r.data.token;
  await api(who, 'PUT', '/save', {
    save: {
      version: 2,
      updatedAt: T0,
      civ: 'tamquoc',
      heroes: { roster: { lubu: { level: 40 }, diepham: { level: 35 } }, team: ['lubu'] },
      army: { levels: {} },
      buildings: [{ type: 'townhall', level: 8 }],
      resources: { gold: 11_000, wood: 5000, stone: 100, knowledge: 500 },
    },
  });
  if (withDefense) expect((await api(who, 'PUT', '/pvp/defense', { formation, raid })).status).toBe(200);
}

const rating = (u: string) => (db.raw.prepare('SELECT rating FROM pvp_players WHERE user = ?').get(u) as { rating: number }).rating;
const fight = async (who: string, target: string, mode: string, won: boolean, at = T0) => {
  const a = await api(who, 'POST', '/pvp/attack', { target, mode }, at);
  expect(a.status).toBe(200);
  return { battle: a.data.battle, res: await api(who, 'POST', '/pvp/result', { id: a.data.battle.id, won }, at + 60_000) };
};

beforeEach(async () => {
  db = sqlDb();
  kv = d1KV(db);
  for (const k of Object.keys(tokens)) delete tokens[k];
  await join('anh');
  await join('binh');
});

describe('Máy chủ PvP', () => {
  it('cần đăng nhập; cấp của bên thủ lấy từ bản lưu, không lấy từ dữ liệu gửi lên', async () => {
    expect((await api('khach', 'GET', '/pvp')).status).toBe(401);
    const cheat = { ...formation, guards: [{ hero: 'lubu', cell: 7, level: 100 }] };
    await api('binh', 'PUT', '/pvp/defense', { formation: cheat });
    const { battle } = await fight('anh', 'binh', 'ranked', false);
    expect(battle.defense.guards).toEqual([{ heroId: 'lubu', level: 40, cell: 7 }]);
    expect((await api('binh', 'PUT', '/pvp/defense', { formation: { ...formation, guards: [{ hero: 'kael', cell: 7 }] } })).status).toBe(400);
  });

  const people = async (who: string) =>
    (await api(who, 'GET', '/pvp/opponents')).data.opponents.filter((o: { bot: boolean }) => !o.bot).map((o: { target: string }) => o.target).sort();

  it('danh sách đối thủ không có mình, thiếu thì thêm máy', async () => {
    const { data } = await api('anh', 'GET', '/pvp/opponents');
    expect(data.opponents).toHaveLength(PVP.opponents);
    expect(await people('anh')).toEqual(['binh']);
  });

  it('người chưa từng mở Đấu người chơi vẫn hiện ra với trận gợi ý, Chế độ cướp tắt', async () => {
    await join('chi', false, false);
    expect(db.raw.prepare(`SELECT 1 FROM pvp_players WHERE user = 'chi'`).get()).toBeUndefined();
    expect(await people('anh')).toEqual(['binh', 'chi']);
    const { battle } = await fight('anh', 'chi', 'ranked', true);
    expect(battle.name).toBe('chi');
    expect(battle.defense.guards[0]).toMatchObject({ heroId: 'lubu', level: 40 });
    await api('binh', 'PUT', '/pvp/defense', { formation, raid: true });
    expect((await api('binh', 'POST', '/pvp/attack', { target: 'chi', mode: 'raid' })).status).toBe(403);
  });

  it('trận đã lưu không bị trận gợi ý thay', async () => {
    const mine = { guards: [{ hero: 'diepham', cell: 14 }], troops: [], tower: 'near' };
    expect((await api('binh', 'PUT', '/pvp/defense', { formation: mine })).status).toBe(200);
    await people('anh');
    expect((await api('binh', 'GET', '/pvp')).data.me.formation).toEqual(mine);
  });

  it('bản lưu chưa có tướng thì không vào danh sách và không làm hỏng tìm đối thủ', async () => {
    const r = await api('moi', 'POST', '/register', { username: 'moi', password: 'matkhau123' });
    tokens.moi = r.data.token;
    await kv.set('save/moi', '{hong');
    expect(await people('anh')).toEqual(['binh']);
    expect(await people('anh')).toEqual(['binh']);
  });

  it('thắng: cộng điểm người công, trừ người thủ, thưởng nhận một lần', async () => {
    const { battle, res } = await fight('anh', 'binh', 'ranked', true);
    expect(res.data).toMatchObject({ won: true, points: battle.gain, rating: 1000 + battle.gain });
    expect(rating('binh')).toBe(1000 - battle.gain);
    expect(res.data.settle[0].loot).toEqual({});
    await api('anh', 'POST', '/pvp/result', { id: battle.id, won: true }, T0 + 70_000);
    expect(rating('anh')).toBe(1000 + battle.gain);
    expect((await api('anh', 'GET', '/pvp', undefined, T0 + HOUR)).data.settle).toHaveLength(1);
    await api('anh', 'POST', '/pvp/ack', { ids: [battle.id] });
    expect((await api('anh', 'GET', '/pvp', undefined, T0 + HOUR)).data.settle).toHaveLength(0);
    expect((await api('binh', 'GET', '/pvp', undefined, T0 + HOUR)).data).toMatchObject({ settle: [], log: [{ attacking: false, won: false, opponent: 'anh', points: -battle.gain }] });
  });

  it('bỏ dở trận coi như thua, báo thua rồi không đổi thành thắng được', async () => {
    const a = await api('anh', 'POST', '/pvp/attack', { target: 'binh' });
    const { loss } = a.data.battle;
    expect(rating('anh')).toBe(1000 - loss);
    await api('binh', 'GET', '/pvp', undefined, T0 + HOUR);
    expect(rating('binh')).toBe(1000 + loss);
    const late = await api('anh', 'POST', '/pvp/result', { id: a.data.battle.id, won: true }, T0 + HOUR);
    expect(late.data.won).toBe(false);
    expect(rating('anh')).toBe(1000 - loss);
  });

  it('không nhận báo thắng quá sớm, không cho người khác báo hộ', async () => {
    const a = await api('anh', 'POST', '/pvp/attack', { target: 'binh' });
    const id = a.data.battle.id;
    expect((await api('anh', 'POST', '/pvp/result', { id, won: true }, T0 + 1000)).status).toBe(400);
    expect((await api('binh', 'POST', '/pvp/result', { id, won: false }, T0 + 60_000)).status).toBe(404);
  });

  it('chỉ cướp được khi cả hai bật Chế độ cướp; cướp xong người thủ có khiên', async () => {
    expect((await api('anh', 'POST', '/pvp/attack', { target: 'binh', mode: 'raid' })).status).toBe(403);
    await api('anh', 'PUT', '/pvp/defense', { formation, raid: true });
    expect((await api('anh', 'POST', '/pvp/attack', { target: 'binh', mode: 'raid' })).status).toBe(403);
    await api('binh', 'PUT', '/pvp/defense', { formation, raid: true });
    const { battle, res } = await fight('anh', 'binh', 'raid', true);
    expect(res.data.settle[0].loot).toEqual({ gold: 1000, wood: 400 });
    const b = (await api('binh', 'GET', '/pvp', undefined, T0 + HOUR)).data;
    expect(b.settle).toEqual([{ id: battle.id, side: 'def', opponent: 'anh', reward: { resources: {}, heroXp: 0 }, loot: { gold: 1000, wood: 400 } }]);
    expect(b.me.shieldUntil).toBeGreaterThan(T0 + HOUR);
    await join('chi', true);
    expect((await api('chi', 'POST', '/pvp/attack', { target: 'binh', mode: 'raid' }, T0 + HOUR)).status).toBe(409);
    expect((await api('chi', 'POST', '/pvp/attack', { target: 'binh', mode: 'ranked' }, T0 + HOUR)).status).toBe(200);
    // vừa đi cướp xong thì chưa tắt được, đủ 24 giờ mới tắt
    expect((await api('anh', 'PUT', '/pvp/defense', { formation, raid: false }, T0 + HOUR)).status).toBe(409);
    expect((await api('anh', 'PUT', '/pvp/defense', { formation, raid: false }, T0 + 25 * HOUR)).status).toBe(200);
  });

  it('thua trận cướp thì không ai mất tài nguyên', async () => {
    for (const u of ['anh', 'binh']) await api(u, 'PUT', '/pvp/defense', { formation, raid: true });
    await fight('anh', 'binh', 'raid', false);
    for (const u of ['anh', 'binh']) expect((await api(u, 'GET', '/pvp', undefined, T0 + HOUR)).data.settle).toEqual([]);
  });

  it('không đánh lại cùng người trong 12 giờ và tối đa 10 lượt trong 24 giờ', async () => {
    await fight('anh', 'binh', 'ranked', false);
    expect((await api('anh', 'POST', '/pvp/attack', { target: 'binh' }, T0 + HOUR)).status).toBe(409);
    for (let i = 1; i < PVP.attacksPerDay; i++) await fight('anh', `bot:40:${i}`, 'ranked', false, T0 + i * 120_000);
    expect((await api('anh', 'POST', '/pvp/attack', { target: 'bot:40:99' }, T0 + HOUR)).status).toBe(429);
    expect((await api('anh', 'POST', '/pvp/attack', { target: 'binh' }, T0 + 25 * HOUR)).status).toBe(200);
  });

  it('máy: không cướp được, không chọn máy quá yếu, thắng được nửa điểm', async () => {
    expect((await api('anh', 'POST', '/pvp/attack', { target: 'bot:40:1', mode: 'raid' })).status).toBe(400);
    expect((await api('anh', 'POST', '/pvp/attack', { target: 'bot:5:1' })).status).toBe(400);
    expect((await fight('anh', 'bot:40:1', 'ranked', true)).res.data.points).toBe(10);
  });
});
