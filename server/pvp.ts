/**
 * Máy chủ Đấu người chơi. Luật nằm ở `src/config/pvp.ts`, dữ liệu ở bảng `pvp_players` và `pvp_matches` (D1).
 *
 * - Làng của người thủ (công trình, tướng, lính, chỗ đứng gác) luôn đọc từ bản lưu trên máy chủ.
 * - Bắt đầu đánh là trừ điểm hạng ngay, thắng thì trả lại kèm điểm thưởng. Đóng trang giữa trận coi như thua.
 * - Máy chủ không sửa bản lưu của ai. Thưởng và phần bị cướp nằm trong danh sách `settle`; trò chơi của mỗi người
 *   tự cộng trừ một lần theo mã trận, lưu xong thì báo lại bằng `/pvp/ack`.
 * - Trận chạy trên máy người công nên máy chủ chưa kiểm chứng được kết quả, chỉ chặn báo thắng quá sớm hoặc báo hai lần.
 * - Cột `formation` còn lại từ lúc phải bày trận riêng: giờ chỉ đánh dấu người chơi đã có làng để đánh.
 */
import { botVillageNo, villageLevel } from '../src/config/assault.ts';
import { botName, gainFor, lootOf, lootTaken, PVP, PVP_PATH, pvpReward, ratingStakes, type PvpBattle, type PvpMode } from '../src/config/pvp.ts';
import { pvpSource, topLevel, type PvpSource } from '../src/systems/pvpVillage.ts';
import type { Resources } from '../src/core/types.ts';
import type { KV } from './accounts.ts';

export interface SqlStatement {
  bind(...values: unknown[]): SqlStatement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

/** Phần của `D1Database` mà PvP dùng. `batch` chạy trong một giao dịch. */
export interface SqlDb {
  prepare(sql: string): SqlStatement;
  batch(list: SqlStatement[]): Promise<unknown>;
}

interface PlayerRow {
  user: string;
  name: string;
  rating: number;
  formation: string | null;
  raid: number;
  raid_lock_until: number;
  shield_until: number;
  hero_level: number;
  castle_level: number;
  wins: number;
  losses: number;
}

interface MatchRow {
  id: string;
  attacker: string;
  attacker_name: string;
  defender: string;
  defender_name: string;
  mode: PvpMode;
  status: 'pending' | 'won' | 'lost';
  created_at: number;
  /** Lúc chờ: điểm được khi trọn ba sao. Trận xong: điểm được thật. */
  gain: number;
  loss: number;
  /** Thưởng của người công kèm số sao và phần trăm đã phá (`MatchReward`). */
  reward: string;
  loot: string;
  atk_settled: number;
  def_settled: number;
}

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const fail = (status: number, error: string): Reply => ({ status, body: { error } });
const NO_VILLAGE = 'Người chơi này chưa có làng để đánh. Hãy chọn người khác';

interface MatchReward {
  resources: Partial<Resources>;
  heroXp: number;
  stars: number;
  percent: number;
}
/** Trận từ trước khi có sao thì thiếu hai trường cuối. */
const readReward = (text: string) => JSON.parse(text) as Partial<MatchReward>;

/** Làng của một tài khoản. null: chưa có bản lưu, bản lưu hỏng, hoặc chưa có Nhà chính hay tướng nào. */
async function sourceOf(kv: KV, user: string, now: number): Promise<PvpSource | null> {
  const text = await kv.get(`save/${user}`);
  if (!text) return null;
  try {
    return pvpSource((JSON.parse(text) as { data?: unknown }).data, now);
  } catch {
    return null;
  }
}

const player = (db: SqlDb, user: string) => db.prepare('SELECT * FROM pvp_players WHERE user = ?').bind(user).first<PlayerRow>();

/**
 * Hồ sơ PvP của một tài khoản: tạo mới nếu chưa có (Chế độ cướp tắt), cập nhật cấp để người khác thấy đúng.
 * `src` null là chưa có làng: vẫn có hồ sơ nhưng không ai tìm thấy.
 */
async function ensurePlayer(db: SqlDb, user: string, name: string, src: PvpSource | null): Promise<PlayerRow> {
  await db
    .prepare(
      `INSERT INTO pvp_players (user, name, rating, hero_level, castle_level, formation) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user) DO UPDATE SET name = excluded.name, hero_level = excluded.hero_level, castle_level = excluded.castle_level,
         formation = COALESCE(pvp_players.formation, excluded.formation)`,
    )
    .bind(user, name, PVP.startRating, src?.heroLevel ?? 1, src?.hall ?? 1, src ? '{}' : null)
    .run();
  return (await player(db, user))!;
}

/** Mỗi lần tìm đối thủ ghi danh thêm chừng này tài khoản, để một yêu cầu không phải đọc quá nhiều bản lưu. */
const ENROLL_BATCH = 4;

/** Ghi danh các tài khoản có bản lưu mà chưa vào Đấu người chơi, để bạn bè thấy nhau ngay. */
async function enrollOthers(db: SqlDb, kv: KV, now: number): Promise<void> {
  const { results } = await db
    .prepare(`SELECT substr(key, 6) AS user FROM kv WHERE key >= 'save/' AND key < 'save0' AND substr(key, 6) NOT IN (SELECT user FROM pvp_players) LIMIT ?`)
    .bind(ENROLL_BATCH)
    .all<{ user: string }>();
  for (const { user } of results) {
    const rec = await kv.get(`user/${user}`);
    if (!rec) continue;
    // Bản lưu hỏng vẫn có hồ sơ (không có làng) để lần sau không đọc lại.
    await ensurePlayer(db, user, (JSON.parse(rec) as { name: string }).name, await sourceOf(kv, user, now));
  }
}

const PENDING = `EXISTS (SELECT 1 FROM pvp_matches WHERE id = ? AND status = 'pending')`;

/** Chốt trận thua: người công đã bị trừ điểm lúc bắt đầu, người thủ được cộng. Gọi lại nhiều lần vẫn chỉ tính một lần. */
async function settleLost(db: SqlDb, m: MatchRow, percent = 0): Promise<void> {
  await db.batch([
    db.prepare(`UPDATE pvp_players SET losses = losses + 1 WHERE user = ? AND ${PENDING}`).bind(m.attacker, m.id),
    db.prepare(`UPDATE pvp_players SET rating = rating + ? WHERE user = ? AND ${PENDING}`).bind(m.loss, m.defender, m.id),
    db.prepare(`UPDATE pvp_matches SET status = 'lost', reward = ?, atk_settled = 1, def_settled = 1 WHERE id = ? AND status = 'pending'`).bind(JSON.stringify({ percent }), m.id),
  ]);
}

/** Trận bỏ dở quá lâu (đóng trang, mất mạng) thì tính thua. `all`: chốt cả trận chưa quá hạn của người công. */
async function closeStale(db: SqlDb, user: string, now: number, all = false): Promise<void> {
  const { results } = await db
    .prepare(`SELECT * FROM pvp_matches WHERE status = 'pending' AND (attacker = ? OR defender = ?)`)
    .bind(user, user)
    .all<MatchRow>();
  for (const m of results) if (now - m.created_at > PVP.pendingMs || (all && m.attacker === user)) await settleLost(db, m);
}

async function attacksLeft(db: SqlDb, user: string, now: number): Promise<number> {
  const r = await db
    .prepare('SELECT COUNT(*) AS n FROM pvp_matches WHERE attacker = ? AND created_at > ?')
    .bind(user, now - PVP.dayMs)
    .first<{ n: number }>();
  return Math.max(0, PVP.attacksPerDay - (r?.n ?? 0));
}

async function overview(db: SqlDb, me: PlayerRow, now: number): Promise<Reply> {
  const { results } = await db
    .prepare(`SELECT * FROM pvp_matches WHERE (attacker = ? OR defender = ?) AND status != 'pending' ORDER BY created_at DESC LIMIT 20`)
    .bind(me.user, me.user)
    .all<MatchRow>();
  const due = await db
    .prepare(
      `SELECT * FROM pvp_matches WHERE status = 'won' AND ((attacker = ? AND atk_settled = 0) OR (defender = ? AND def_settled = 0))
       ORDER BY created_at LIMIT 40`,
    )
    .bind(me.user, me.user)
    .all<MatchRow>();
  return ok({
    me: {
      rating: me.rating,
      wins: me.wins,
      losses: me.losses,
      raid: !!me.raid,
      raidLockUntil: me.raid_lock_until,
      shieldUntil: me.shield_until,
    },
    now,
    attacksLeft: await attacksLeft(db, me.user, now),
    log: results.map((m) => {
      const attacking = m.attacker === me.user;
      const won = (m.status === 'won') === attacking;
      const { stars, percent } = readReward(m.reward);
      return {
        id: m.id,
        attacking,
        won,
        opponent: attacking ? m.defender_name : m.attacker_name,
        mode: m.mode,
        at: m.created_at,
        stars: stars ?? null,
        percent: percent ?? null,
        points: m.status === 'won' ? (attacking ? m.gain : -m.gain) : attacking ? -m.loss : m.loss,
        loot: m.status === 'won' ? JSON.parse(m.loot) : {},
      };
    }),
    settle: due.results.map((m) => settleItem(m, m.attacker === me.user)),
  });
}

function settleItem(m: MatchRow, attacking: boolean) {
  const { resources = {}, heroXp = 0 } = readReward(m.reward);
  return {
    id: m.id,
    side: attacking ? 'atk' : 'def',
    opponent: attacking ? m.defender_name : m.attacker_name,
    reward: attacking ? { resources, heroXp } : { resources: {}, heroXp: 0 },
    loot: JSON.parse(m.loot),
  };
}

async function opponents(db: SqlDb, kv: KV, me: PlayerRow, now: number, rnd: () => number): Promise<Reply> {
  await enrollOthers(db, kv, now);
  const { results } = await db
    .prepare(
      `SELECT * FROM pvp_players WHERE user != ? AND formation IS NOT NULL
         AND user NOT IN (SELECT defender FROM pvp_matches WHERE attacker = ? AND created_at > ?)
       ORDER BY ABS(rating - ?) LIMIT 12`,
    )
    .bind(me.user, me.user, now - PVP.sameTargetMs, me.rating)
    .all<PlayerRow>();
  // Lấy ngẫu nhiên trong nhóm gần điểm nhất để bấm "Tìm lại" thấy người khác.
  const pool = results.map((p) => ({ p, k: rnd() })).sort((a, b) => a.k - b.k);
  const list = pool.slice(0, PVP.opponents).map(({ p }) => ({
    target: p.user,
    name: p.name,
    bot: false,
    rating: p.rating,
    heroLevel: p.hero_level,
    castleLevel: p.castle_level,
    raidable: !!me.raid && !!p.raid && p.shield_until <= now,
    ...ratingStakes(me.rating, p.rating),
  }));
  while (list.length < PVP.opponents) {
    const level = Math.max(1, Math.min(100, me.hero_level - 4 + list.length * 3));
    const seed = Math.floor(rnd() * 9000);
    list.push({
      target: `bot:${level}:${seed}`,
      name: botName(seed),
      bot: true,
      rating: me.rating,
      heroLevel: level,
      castleLevel: villageLevel(botVillageNo(level)),
      raidable: false,
      ...ratingStakes(me.rating, me.rating, true),
    });
  }
  return ok({ opponents: list });
}

/** Trinh sát làng của một người chơi trước khi quyết định đánh. `loot`: số có thể cướp, chỉ có khi cướp được. */
async function scout(db: SqlDb, kv: KV, b: Record<string, unknown>, now: number): Promise<Reply> {
  const target = typeof b.target === 'string' ? b.target : '';
  const foe = await player(db, target);
  const src = foe?.formation ? await sourceOf(kv, target, now) : null;
  if (!foe || !src) return fail(404, NO_VILLAGE);
  return ok({ village: src.village, loot: foe.raid && foe.shield_until <= now ? lootOf(src.resources) : {} });
}

async function attack(db: SqlDb, kv: KV, me: PlayerRow, b: Record<string, unknown>, now: number): Promise<Reply> {
  const target = typeof b.target === 'string' ? b.target : '';
  const mode: PvpMode = b.mode === 'raid' ? 'raid' : 'ranked';
  let battle: Omit<PvpBattle, 'id'>;
  let foeLevel: number;
  const bot = /^bot:(\d{1,3}):(\d{1,5})$/.exec(target);
  if (bot) {
    if (mode === 'raid') return fail(400, 'Đối thủ máy không có tài nguyên để cướp');
    const level = Number(bot[1]);
    const seed = Number(bot[2]);
    if (level < 1 || level > 100 || Math.abs(level - me.hero_level) > 10) return fail(400, 'Đối thủ này không còn hợp lệ. Hãy tìm lại');
    foeLevel = level;
    battle = { mode, name: botName(seed), foe: { level, seed }, loot: {}, ...ratingStakes(me.rating, me.rating, true) };
  } else {
    if (target === me.user) return fail(400, 'Không thể tự đánh mình');
    const foe = await player(db, target);
    const src = foe?.formation ? await sourceOf(kv, target, now) : null;
    if (!foe || !src) return fail(404, NO_VILLAGE);
    const recent = await db
      .prepare('SELECT 1 AS x FROM pvp_matches WHERE attacker = ? AND defender = ? AND created_at > ?')
      .bind(me.user, target, now - PVP.sameTargetMs)
      .first();
    if (recent) return fail(409, 'Bạn vừa đánh người này. Hãy chọn người khác');
    if (mode === 'raid') {
      if (!me.raid) return fail(403, 'Bật Chế độ cướp ở Làng của bạn trước khi đi cướp');
      if (!foe.raid) return fail(403, 'Người chơi này không bật Chế độ cướp');
      if (foe.shield_until > now) return fail(409, 'Người chơi này đang có khiên bảo vệ');
    }
    foeLevel = topLevel(src.village);
    battle = { mode, name: foe.name, foe: src.village, loot: mode === 'raid' ? lootOf(src.resources) : {}, ...ratingStakes(me.rating, foe.rating) };
  }
  const id = crypto.randomUUID();
  // Điều kiện số lượt nằm ngay trong câu INSERT để hai yêu cầu cùng lúc không vượt hạn mức.
  await db.batch([
    db
      .prepare(
        `INSERT INTO pvp_matches (id, attacker, attacker_name, defender, defender_name, mode, created_at, gain, loss, reward, loot)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE (SELECT COUNT(*) FROM pvp_matches WHERE attacker = ? AND created_at > ?) < ?`,
      )
      .bind(id, me.user, me.name, target, battle.name, mode, now, battle.gain, battle.loss, JSON.stringify({ level: foeLevel }), JSON.stringify(battle.loot), me.user, now - PVP.dayMs, PVP.attacksPerDay),
    db
      .prepare(`UPDATE pvp_players SET rating = MAX(0, rating - ?), raid_lock_until = MAX(raid_lock_until, ?) WHERE user = ? AND ${PENDING}`)
      .bind(battle.loss, mode === 'raid' ? now + PVP.raidLockMs : 0, me.user, id),
  ]);
  const made = await db.prepare('SELECT id FROM pvp_matches WHERE id = ?').bind(id).first();
  if (!made) return fail(429, `Bạn đã dùng hết ${PVP.attacksPerDay} lượt đánh trong 24 giờ`);
  return ok({ battle: { id, ...battle } satisfies PvpBattle });
}

const whole = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);

async function result(db: SqlDb, me: PlayerRow, b: Record<string, unknown>, now: number): Promise<Reply> {
  const id = typeof b.id === 'string' ? b.id : '';
  const find = () => db.prepare('SELECT * FROM pvp_matches WHERE id = ? AND attacker = ?').bind(id, me.user).first<MatchRow>();
  const m = await find();
  if (!m) return fail(404, 'Không tìm thấy trận này');
  if (m.status === 'pending') {
    const percent = whole(b.percent, 100);
    // Ba sao là phá sạch: báo ba sao mà chưa đủ 100% thì chỉ tính hai.
    const stars = Math.min(whole(b.stars, 3), percent < 100 ? 2 : 3);
    if (!stars || now - m.created_at > PVP.pendingMs) await settleLost(db, m, percent);
    else if (now - m.created_at < PVP.minWinMs) return fail(400, 'Kết quả trận không hợp lệ');
    else {
      // Trong lúc đánh, người thủ có thể vừa bị người khác cướp: khi đó khiên đã bật và trận này không cướp nữa.
      const foe = await player(db, m.defender);
      const taken = b.taken && typeof b.taken === 'object' ? (b.taken as Partial<Resources>) : {};
      const loot = JSON.stringify(m.mode === 'raid' && foe && foe.shield_until <= now ? lootTaken(JSON.parse(m.loot) as Partial<Resources>, taken) : {});
      const robbed = loot !== '{}';
      const gain = gainFor(m.gain, stars);
      const { level } = JSON.parse(m.reward) as { level?: number };
      const reward: MatchReward = { ...pvpReward(level ?? 1, stars), stars, percent };
      await db.batch([
        db.prepare(`UPDATE pvp_players SET rating = rating + ?, wins = wins + 1 WHERE user = ? AND ${PENDING}`).bind(m.loss + gain, m.attacker, id),
        db
          .prepare(`UPDATE pvp_players SET rating = MAX(0, rating - ?), shield_until = MAX(shield_until, ?) WHERE user = ? AND ${PENDING}`)
          .bind(gain, robbed ? now + PVP.shieldMs : 0, m.defender, id),
        db
          .prepare(`UPDATE pvp_matches SET status = 'won', gain = ?, reward = ?, loot = ?, def_settled = ? WHERE id = ? AND status = 'pending'`)
          .bind(gain, JSON.stringify(reward), loot, robbed ? 0 : 1, id),
      ]);
    }
  }
  const done = (await find())!;
  const won = done.status === 'won';
  return ok({
    won,
    points: won ? done.gain : -done.loss,
    rating: (await player(db, me.user))!.rating,
    settle: won && !done.atk_settled ? [settleItem(done, true)] : [],
  });
}

/** Xử lý `/pvp...` của tài khoản `user` đã đăng nhập. `readBody` chỉ gọi khi cần. */
export async function handlePvp(
  req: { path: string; method: string; user: string; name: string; readBody: () => Promise<Record<string, unknown> | null> },
  kv: KV,
  db: SqlDb,
  now: number,
  rnd: () => number = Math.random,
): Promise<Reply> {
  const { method, user } = req;
  // Trang mở từ trước lần cập nhật còn gọi đường dẫn cũ, dữ liệu hai bên không khớp nhau.
  if (!req.path.startsWith(PVP_PATH)) return fail(426, 'Game vừa có bản mới. Tải lại trang để đấu tiếp');
  const path = req.path.slice(PVP_PATH.length);
  const b = (method === 'GET' ? null : await req.readBody()) ?? {};
  if (path === '/scout' && method === 'POST') return scout(db, kv, b, now);

  const src = await sourceOf(kv, user, now);
  if (!src) return fail(409, 'Máy chủ chưa đọc được làng của bạn. Chờ trò chơi lưu xong rồi thử lại');
  let me = await ensurePlayer(db, user, req.name, src);

  if (path === '' && method === 'GET') {
    await closeStale(db, user, now);
    me = (await player(db, user))!;
    return overview(db, me, now);
  }
  if (path === '/opponents' && method === 'GET') return opponents(db, kv, me, now, rnd);
  if (path === '/raid' && method === 'PUT') {
    const on = b.on === true;
    if (!on && me.raid && me.raid_lock_until > now) return fail(409, 'Bạn vừa đi cướp nên phải để Chế độ cướp bật đủ 24 giờ');
    await db.prepare('UPDATE pvp_players SET raid = ? WHERE user = ?').bind(on ? 1 : 0, user).run();
    return ok({ on });
  }
  if (path === '/attack' && method === 'POST') {
    // Còn trận chưa báo kết quả mà đã đánh trận mới: trận cũ tính thua.
    await closeStale(db, user, now, true);
    me = (await player(db, user))!;
    return attack(db, kv, me, b, now);
  }
  if (path === '/result' && method === 'POST') return result(db, me, b, now);
  if (path === '/ack' && method === 'POST') {
    const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    if (ids.length) {
      await db.batch(
        ids.flatMap((id) => [
          db.prepare(`UPDATE pvp_matches SET atk_settled = 1 WHERE id = ? AND attacker = ? AND status = 'won'`).bind(id, user),
          db.prepare(`UPDATE pvp_matches SET def_settled = 1 WHERE id = ? AND defender = ? AND status = 'won'`).bind(id, user),
        ]),
      );
    }
    return ok({ ok: true });
  }
  return fail(404, 'Không có đường dẫn này');
}
