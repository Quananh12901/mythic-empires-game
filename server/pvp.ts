/**
 * Máy chủ PvP bày trận. Luật nằm ở `src/config/pvp.ts`, dữ liệu ở bảng `pvp_players` và `pvp_matches` (D1).
 *
 * - Cấp tướng, lính, thành của bên thủ luôn đọc từ bản lưu trên máy chủ, người chơi chỉ gửi vị trí.
 * - Bắt đầu đánh là trừ điểm hạng ngay, thắng thì trả lại kèm điểm thưởng. Đóng trang giữa trận coi như thua.
 * - Máy chủ không sửa bản lưu của ai. Thưởng và phần bị cướp nằm trong danh sách `settle`; trò chơi của mỗi người
 *   tự cộng trừ một lần theo mã trận, lưu xong thì báo lại bằng `/pvp/ack`.
 * - Trận chạy trên máy người công nên máy chủ chưa kiểm chứng được kết quả, chỉ chặn báo thắng quá sớm hoặc báo hai lần.
 */
import {
  botDefense,
  buildDefense,
  checkFormation,
  lootOf,
  PVP,
  pvpReward,
  pvpSource,
  ratingStakes,
  suggestFormation,
  type Formation,
  type PvpBattle,
  type PvpMode,
  type PvpSource,
} from '../src/config/pvp.ts';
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
  gain: number;
  loss: number;
  reward: string;
  loot: string;
  atk_settled: number;
  def_settled: number;
}

type Reply = { status: number; body: unknown };
const ok = (body: unknown): Reply => ({ status: 200, body });
const fail = (status: number, error: string): Reply => ({ status, body: { error } });

const heroLevel = (s: PvpSource) => Math.max(1, ...Object.values(s.heroes).map((v) => v ?? 1));

async function sourceOf(kv: KV, user: string): Promise<PvpSource | null> {
  const text = await kv.get(`save/${user}`);
  if (!text) return null;
  try {
    const data = (JSON.parse(text) as { data?: unknown }).data;
    return data ? pvpSource(data) : null;
  } catch {
    return null;
  }
}

const player = (db: SqlDb, user: string) => db.prepare('SELECT * FROM pvp_players WHERE user = ?').bind(user).first<PlayerRow>();

/**
 * Hồ sơ PvP của một tài khoản: tạo mới nếu chưa có, cập nhật cấp để người khác thấy đúng.
 * Chưa bày trận thì nhận trận gợi ý, Chế độ cướp vẫn tắt. Trận đã lưu không bị thay.
 */
async function ensurePlayer(db: SqlDb, user: string, name: string, src: PvpSource): Promise<PlayerRow> {
  await db
    .prepare(
      `INSERT INTO pvp_players (user, name, rating, hero_level, castle_level, formation) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user) DO UPDATE SET name = excluded.name, hero_level = excluded.hero_level, castle_level = excluded.castle_level,
         formation = COALESCE(pvp_players.formation, excluded.formation)`,
    )
    .bind(user, name, PVP.startRating, heroLevel(src), src.castleLevel, Object.keys(src.heroes).length ? JSON.stringify(suggestFormation(src)) : null)
    .run();
  return (await player(db, user))!;
}

/** Mỗi lần tìm đối thủ ghi danh thêm chừng này tài khoản, để một yêu cầu không phải đọc quá nhiều bản lưu. */
const ENROLL_BATCH = 4;

/** Ghi danh các tài khoản có bản lưu mà chưa vào Đấu người chơi, để bạn bè thấy nhau ngay. */
async function enrollOthers(db: SqlDb, kv: KV): Promise<void> {
  const { results } = await db
    .prepare(`SELECT substr(key, 6) AS user FROM kv WHERE key >= 'save/' AND key < 'save0' AND substr(key, 6) NOT IN (SELECT user FROM pvp_players) LIMIT ?`)
    .bind(ENROLL_BATCH)
    .all<{ user: string }>();
  for (const { user } of results) {
    const rec = await kv.get(`user/${user}`);
    if (!rec) continue;
    // Bản lưu hỏng vẫn có hồ sơ (không trận hình) để lần sau không đọc lại.
    await ensurePlayer(db, user, (JSON.parse(rec) as { name: string }).name, (await sourceOf(kv, user)) ?? pvpSource(null));
  }
}

const PENDING = `EXISTS (SELECT 1 FROM pvp_matches WHERE id = ? AND status = 'pending')`;

/** Chốt trận thua: người công đã bị trừ điểm lúc bắt đầu, người thủ được cộng. Gọi lại nhiều lần vẫn chỉ tính một lần. */
async function settleLost(db: SqlDb, m: MatchRow): Promise<void> {
  await db.batch([
    db.prepare(`UPDATE pvp_players SET losses = losses + 1 WHERE user = ? AND ${PENDING}`).bind(m.attacker, m.id),
    db.prepare(`UPDATE pvp_players SET rating = rating + ? WHERE user = ? AND ${PENDING}`).bind(m.loss, m.defender, m.id),
    db.prepare(`UPDATE pvp_matches SET status = 'lost', atk_settled = 1, def_settled = 1 WHERE id = ? AND status = 'pending'`).bind(m.id),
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
      formation: me.formation ? JSON.parse(me.formation) : null,
    },
    now,
    attacksLeft: await attacksLeft(db, me.user, now),
    log: results.map((m) => {
      const attacking = m.attacker === me.user;
      const won = (m.status === 'won') === attacking;
      return {
        id: m.id,
        attacking,
        won,
        opponent: attacking ? m.defender_name : m.attacker_name,
        mode: m.mode,
        at: m.created_at,
        points: m.status === 'won' ? (attacking ? m.gain : -m.gain) : attacking ? -m.loss : m.loss,
        loot: m.status === 'won' ? JSON.parse(m.loot) : {},
      };
    }),
    settle: due.results.map((m) => settleItem(m, m.attacker === me.user)),
  });
}

function settleItem(m: MatchRow, attacking: boolean) {
  return {
    id: m.id,
    side: attacking ? 'atk' : 'def',
    opponent: attacking ? m.defender_name : m.attacker_name,
    reward: attacking ? JSON.parse(m.reward) : { resources: {}, heroXp: 0 },
    loot: JSON.parse(m.loot),
  };
}

async function opponents(db: SqlDb, kv: KV, me: PlayerRow, now: number, rnd: () => number): Promise<Reply> {
  await enrollOthers(db, kv);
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
    const bot = botDefense(level, seed);
    list.push({
      target: `bot:${level}:${seed}`,
      name: bot.name,
      bot: true,
      rating: me.rating,
      heroLevel: level,
      castleLevel: bot.defense.castleLevel,
      raidable: false,
      ...ratingStakes(me.rating, me.rating, true),
    });
  }
  return ok({ opponents: list });
}

async function attack(db: SqlDb, kv: KV, me: PlayerRow, b: Record<string, unknown>, now: number): Promise<Reply> {
  const target = typeof b.target === 'string' ? b.target : '';
  const mode: PvpMode = b.mode === 'raid' ? 'raid' : 'ranked';
  let battle: Omit<PvpBattle, 'id'>;
  const bot = /^bot:(\d{1,3}):(\d{1,5})$/.exec(target);
  if (bot) {
    if (mode === 'raid') return fail(400, 'Đối thủ máy không có tài nguyên để cướp');
    const level = Number(bot[1]);
    if (level < 1 || level > 100 || Math.abs(level - me.hero_level) > 10) return fail(400, 'Đối thủ này không còn hợp lệ. Hãy tìm lại');
    const d = botDefense(level, Number(bot[2]));
    battle = { mode, name: d.name, bot: true, defense: d.defense, loot: {}, ...ratingStakes(me.rating, me.rating, true) };
  } else {
    if (target === me.user) return fail(400, 'Không thể tự đánh mình');
    const foe = await player(db, target);
    const src = foe?.formation ? await sourceOf(kv, target) : null;
    if (!foe?.formation || !src) return fail(404, 'Người chơi này chưa bày trận thủ');
    const recent = await db
      .prepare('SELECT 1 AS x FROM pvp_matches WHERE attacker = ? AND defender = ? AND created_at > ?')
      .bind(me.user, target, now - PVP.sameTargetMs)
      .first();
    if (recent) return fail(409, 'Bạn vừa đánh người này. Hãy chọn người khác');
    if (mode === 'raid') {
      if (!me.raid) return fail(403, 'Bật Chế độ cướp ở Trận thủ trước khi đi cướp');
      if (!foe.raid) return fail(403, 'Người chơi này không bật Chế độ cướp');
      if (foe.shield_until > now) return fail(409, 'Người chơi này đang có khiên bảo vệ');
    }
    const defense = buildDefense(JSON.parse(foe.formation) as Formation, src);
    battle = { mode, name: foe.name, bot: false, defense, loot: mode === 'raid' ? lootOf(src.resources) : {}, ...ratingStakes(me.rating, foe.rating) };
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
      .bind(id, me.user, me.name, target, battle.name, mode, now, battle.gain, battle.loss, JSON.stringify(pvpReward(battle.defense)), JSON.stringify(battle.loot), me.user, now - PVP.dayMs, PVP.attacksPerDay),
    db
      .prepare(`UPDATE pvp_players SET rating = MAX(0, rating - ?), raid_lock_until = MAX(raid_lock_until, ?) WHERE user = ? AND ${PENDING}`)
      .bind(battle.loss, mode === 'raid' ? now + PVP.raidLockMs : 0, me.user, id),
  ]);
  const made = await db.prepare('SELECT id FROM pvp_matches WHERE id = ?').bind(id).first();
  if (!made) return fail(429, `Bạn đã dùng hết ${PVP.attacksPerDay} lượt đánh trong 24 giờ`);
  return ok({ battle: { id, ...battle } satisfies PvpBattle });
}

async function result(db: SqlDb, me: PlayerRow, b: Record<string, unknown>, now: number): Promise<Reply> {
  const id = typeof b.id === 'string' ? b.id : '';
  const find = () => db.prepare('SELECT * FROM pvp_matches WHERE id = ? AND attacker = ?').bind(id, me.user).first<MatchRow>();
  const m = await find();
  if (!m) return fail(404, 'Không tìm thấy trận này');
  if (m.status === 'pending') {
    if (b.won !== true || now - m.created_at > PVP.pendingMs) await settleLost(db, m);
    else if (now - m.created_at < PVP.minWinMs) return fail(400, 'Kết quả trận không hợp lệ');
    else {
      // Trong lúc đánh, người thủ có thể vừa bị người khác cướp: khi đó khiên đã bật và trận này không cướp nữa.
      const foe = await player(db, m.defender);
      const loot = m.mode === 'raid' && foe && foe.shield_until <= now ? m.loot : '{}';
      const robbed = loot !== '{}';
      await db.batch([
        db.prepare(`UPDATE pvp_players SET rating = rating + ?, wins = wins + 1 WHERE user = ? AND ${PENDING}`).bind(m.loss + m.gain, m.attacker, id),
        db
          .prepare(`UPDATE pvp_players SET rating = MAX(0, rating - ?), shield_until = MAX(shield_until, ?) WHERE user = ? AND ${PENDING}`)
          .bind(m.gain, robbed ? now + PVP.shieldMs : 0, m.defender, id),
        db.prepare(`UPDATE pvp_matches SET status = 'won', loot = ?, def_settled = ? WHERE id = ? AND status = 'pending'`).bind(loot, robbed ? 0 : 1, id),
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
  const { path, method, user } = req;
  const src = await sourceOf(kv, user);
  if (!src) return fail(409, 'Chưa có bản lưu trên máy chủ. Chờ trò chơi lưu xong rồi thử lại');
  let me = await ensurePlayer(db, user, req.name, src);

  if (path === '/pvp' && method === 'GET') {
    await closeStale(db, user, now);
    me = (await player(db, user))!;
    return overview(db, me, now);
  }
  if (path === '/pvp/opponents' && method === 'GET') return opponents(db, kv, me, now, rnd);

  const b = (method === 'GET' ? null : await req.readBody()) ?? {};
  if (path === '/pvp/defense' && method === 'PUT') {
    const f = checkFormation(b.formation, src);
    if (typeof f === 'string') return fail(400, f);
    const raid = b.raid === true;
    if (!raid && me.raid && me.raid_lock_until > now) return fail(409, 'Bạn vừa đi cướp nên phải để Chế độ cướp bật đủ 24 giờ');
    await db.prepare('UPDATE pvp_players SET formation = ?, raid = ? WHERE user = ?').bind(JSON.stringify(f), raid ? 1 : 0, user).run();
    return ok({ formation: f, raid });
  }
  if (path === '/pvp/attack' && method === 'POST') {
    // Còn trận chưa báo kết quả mà đã đánh trận mới: trận cũ tính thua.
    await closeStale(db, user, now, true);
    me = (await player(db, user))!;
    return attack(db, kv, me, b, now);
  }
  if (path === '/pvp/result' && method === 'POST') return result(db, me, b, now);
  if (path === '/pvp/ack' && method === 'POST') {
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
