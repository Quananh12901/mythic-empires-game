/** Hiệu ứng riêng của Megumi: bóng tối lỏng trồi lên từ đất rồi chìm xuống. Hình vẽ ở `ink.ts`. */
import type { FightFx } from '../../FightFx';
import type { CastFx, HeroVfx, HitFx } from '../heroVfx';
import { MEGUMI_SKILLS, MEGUMI_TUNING, SHIKIGAMI_IDS, type ShikigamiId } from '../../../config/megumi';
import { at, clamp01, dim, easeOut, envelope, smoke, sprite } from '../../vfx/kit';
import { type Beast, INK, beast, drops, eyes, poolBody, pool, ripple, seal, shade, stream, taper, tendrils } from './ink';

const BEAST: Partial<Record<ShikigamiId, Beast>> = { divineDogs: 'hound', toad: 'toad', nue: 'owl', maxElephant: 'elephant', roundDeer: 'deer' };
type Spot = { x: number; y: number; id: ShikigamiId };

/** Chỉ đọc chỗ đứng các thức thần của người ra chiêu, để bóng chảy đúng nơi. Hai loại trận ghi thức thần hơi khác nhau. */
function pack(fx: FightFx, x: number, y: number): Spot[] {
  type U = { id: number; x: number; y: number; alive: boolean; ownerId?: number | null; shiki?: ShikigamiId | { id: ShikigamiId; ownerId: number } | null };
  const sim = (fx.scene as unknown as { sim?: { units?: readonly U[]; allyHeroes?: readonly U[] } }).sim, units = sim?.units ?? [];
  const owners = new Set(units.map((u) => (typeof u.shiki === 'string' ? u.ownerId : u.shiki?.ownerId)));
  let me: U | undefined, best = 40;
  // Megumi làm Phó tướng nằm ở danh sách riêng, không ở `units`.
  for (const u of [...units, ...(sim?.allyHeroes ?? [])]) {
    const d = Math.hypot(u.x - x, u.y - y);
    if (u.alive && !u.shiki && owners.has(u.id) && d < best) [me, best] = [u, d];
  }
  const out: Spot[] = [];
  for (const u of units) {
    if (!u.alive || !u.shiki || !me) continue;
    const own = typeof u.shiki === 'string' ? u.ownerId : u.shiki.ownerId;
    if (own === me.id) out.push({ x: u.x, y: u.y, id: typeof u.shiki === 'string' ? u.shiki : u.shiki.id });
  }
  return out;
}

const back = (c: CastFx) => (c.body?.depth ?? c.y) - 0.6;

/** Cầu Bóng: mực dưới chân bò lên tay (cầu bay vẽ ở ShikigamiRenderer). */
function basic(fx: FightFx, c: CastFx): void {
  const hit = MEGUMI_TUNING.basic.hitAt;
  pool(fx, c.x, c.y, c.h * 0.36, 620, { grow: 160, shrink: 240, alpha: 0.85 });
  tendrils(fx, c.x + c.facing * c.h * 0.22, c.y, 3, c.h * 0.16, c.h * 0.62, hit + 160, { delay: 60, curl: 0.2 });
  drops(fx, c.x + c.facing * 40, c.y - 90, 4, c.h * 1.6, c.h * 0.05, hit, 1.4);
}

/** Triệu Hồi: bóng thú hiện sau lưng, tan xuống đất, chảy thành dải tới chỗ gọi rồi bật lên. */
function summon(fx: FightFx, c: CastFx): void {
  const { h, facing: f } = c, hit = MEGUMI_SKILLS.summon.at;
  const out = pack(fx, c.x, c.y);
  const [ox, oy] = [[80, -40], [80, 44], [130, 0]][out.length % 3];
  const x = c.x + f * ox, y = c.y + oy;
  const next = SHIKIGAMI_IDS.find((id) => BEAST[id] && !out.some((s) => s.id === id)) ?? 'divineDogs';
  pool(fx, c.x, c.y, h * 0.62, 760, { grow: 200, shrink: 300 });
  beast(fx, BEAST[next] ?? 'hound', c.x - f * h * 0.72, c.y - 3, h * 1.7, f, { rise: 120, hold: 110, sink: 130, depth: back(c) });
  shade(fx, c.x - f * h * 0.72, c.y, h * 1.4, 620, back(c));
  stream(fx, c.x, c.y, x, y, h * 0.3, 460, hit - 190);
  pool(fx, x, y, h * 0.62, 820, { delay: hit - 60, grow: 120, shrink: 380 });
  tendrils(fx, x, y, 6, h * 0.5, h * 0.85, 520, { delay: hit });
  drops(fx, x, y, 9, h * 3, h * 0.07, hit);
  ripple(fx, x, y, h * 1.15, 520, hit);
}

/** Hiệu Lệnh Bóng: đầu sói bóng trồi lên, há hàm lướt tới; thức thần nào nó đi qua thì bóng dưới chân dựng dậy. */
function command(fx: FightFx, c: CastFx): void {
  const { h, facing: f } = c, hit = MEGUMI_SKILLS.command.at;
  const x0 = c.x + f * h * 0.15, x1 = c.x + f * h * 2.3;
  pool(fx, c.x, c.y, h * 0.7, 760, { grow: 170, shrink: 300 });
  stream(fx, c.x, c.y - 3, x1, c.y - 3, h * 0.42, 900, 120);
  beast(fx, 'hound', x0, c.y - 3, h * 1.85, f, { delay: 70, rise: 170, hold: 330, sink: 260, toX: x1, bite: hit - 90, depth: back(c) });
  shade(fx, x1, c.y, h * 1.5, 700, back(c), hit + 300);
  for (let i = 0; i < 3; i++) ripple(fx, x0 + f * h * (0.9 + i * 0.35), c.y, h * (1.2 + i * 0.35), 520, hit + i * 80);
  drops(fx, x0 + f * h, c.y - h * 0.5, 8, h * 2.4, h * 0.07, hit, 1.5);
  for (const s of pack(fx, c.x, c.y)) {
    const late = hit + Math.min(300, Math.abs(s.x - c.x) * 0.6);
    pool(fx, s.x, s.y, h * 0.5, 700, { delay: late, grow: 110, shrink: 340 });
    tendrils(fx, s.x, s.y, 5, h * 0.45, h * 0.7, 560, { delay: late, depth: s.y - 0.5 });
    ripple(fx, s.x, s.y, h * 0.95, 480, late);
  }
}

/** Đại Triệu Hồi: bóng nuốt mặt sân, mắt mở lần lượt, ấn xoay một nấc, cả bầy bật lên cùng lúc rồi chìm. */
function grand(fx: FightFx, c: CastFx): void {
  const { h, facing: f, x, y } = c, hit = MEGUMI_SKILLS.grand.at;
  dim(fx, 0x07040f, 0.6, 1500);
  pool(fx, x, y, h * 2.8, 1750, { grow: hit - 60, shrink: 520 });
  ripple(fx, x, y, h * 1.8, 460, 60);
  ripple(fx, x, y, h * 2.5, 480, 200);
  const looks: [number, number, number][] = [[-1.2, 0.1, 0.2], [1.1, -0.42, 0.17], [-0.5, 0.62, 0.24], [1.75, 0.2, 0.2], [-1.95, -0.2, 0.16], [0.75, 0.56, 0.26], [-0.8, -0.6, 0.14], [2.1, -0.3, 0.13]];
  looks.slice(0, fx.reduced ? 3 : 8).forEach(([dx, dy, k], i) => eyes(fx, x + dx * h, y + dy * h, h * k, hit - 90 - i * 32 + 120, 90 + i * 34));
  seal(fx, x, y - h * 0.95, h * 1.9, 620, hit - 170, 90, back(c) - 1.2);
  // Khung chạm: tối sập hẳn, chỉ còn mắt và mép bóng, rồi cả bầy bật lên.
  dim(fx, 0x020106, 0.8, 420, hit - 90);
  at(fx, hit, () => {
    const herd: [Beast, number, number, number, 1 | -1][] = [['owl', 0, -0.5, 1.95, 1], ['elephant', -1.55, -0.3, 1.8, 1], ['deer', 1.75, -0.3, 1.85, -1], ['toad', -2.45, 0.05, 1.05, 1], ['houndOpen', 2.55, 0.05, 1.3, -1]];
    herd.forEach(([kind, dx, dy, size, look], i) => {
      const deep = back(c) - 0.9 + dy * 0.4;
      shade(fx, x + f * dx * h, y + dy * h, size * h, 1050, deep, 40);
      beast(fx, kind, x + f * dx * h, y + dy * h, size * h, (look * f) as 1 | -1, { delay: i * 12, rise: 150, hold: 380, sink: 340 + i * 30, depth: deep });
    });
    tendrils(fx, x, y + h * 0.1, 10, h * 2.6, h * 0.6, 760, { depth: back(c) - 0.1 });
    drops(fx, x - h, y, 12, h * 4, h * 0.09);
    drops(fx, x + h, y, 12, h * 4, h * 0.09);
    ripple(fx, x, y, h * 3.5, 720);
    ripple(fx, x, y, h * 2.8, 760, 110);
  });
  // Sương nhạt ngay sau lưng để áo đen của Megumi không chìm vào bầy bóng.
  sprite(fx, 'fx-glow', x, y - h * 0.5, 0x9c8bd8, 900, (im, u) => im.setScale(h / 78, h / 62).setAlpha(0.75 * envelope(u, 0.12, 0.35)), { delay: hit - 20, additive: false, depth: back(c) });
  smoke(fx, x, y, 8, h * 0.9, INK, { delay: hit + 520, spread: h * 1.8, rise: h * 0.5, life: 800, alpha: 0.4, depth: back(c) - 0.05 });
}

/**
 * Trấn Bóng: giữ tới khi Megumi rời thế kết ấn (khung hình đổi), nên chỉ dùng ba hình cố định và lặp theo đồng hồ.
 */
function channel(fx: FightFx, c: CastFx): void {
  const { h, body } = c, p = poolBody(fx, c.x, c.y), g = fx.scene.add.graphics().setDepth(fx.depthGround + 1.5);
  const objs: Phaser.GameObjects.GameObject[] = [p.c, g];
  let born = -1, held = body?.frame, end = 0, drawn = 0, links: Spot[] = [];
  fx.add(objs, 1e9, (_u, now) => {
    if (!objs.length) return;
    if (born < 0) born = now;
    const ms = now - born;
    if (ms < 120) held = body?.frame;
    else if (!end && (body ? !body.visible || body.frame !== held : ms > 2600)) end = now;
    const out = end ? clamp01((now - end) / 320) : 0;
    if (out >= 1) {
      // Mục hẹn giờ còn trong danh sách nhưng rỗng: gỡ hình ngay cho nhẹ.
      for (const o of objs.splice(0)) o.destroy();
      return;
    }
    const k = easeOut(clamp01(ms / 320)) * (1 - out);
    p.pose(Math.max(1, h * (0.82 + 0.04 * Math.sin(ms / 420)) * k), ms * 0.6, 0.94);
    if (now - drawn < 30) return;
    drawn = now;
    links = pack(fx, c.x, c.y);
    g.clear();
    // Hai vòng gợn chậm nối đuôi nhau.
    for (const s of [0, 0.5]) {
      const q = (ms / 2600 + s) % 1, r = h * (0.7 + 0.75 * q), a = Math.sin(q * Math.PI) * k;
      g.lineStyle(h * 0.035, INK, 0.75 * a).strokeEllipse(c.x, c.y, r * 2, r * 0.8);
      g.lineStyle(h * 0.012, 0x7257d6, a).strokeEllipse(c.x, c.y, r * 2, r * 0.8);
    }
    // Dây bóng nối tới từng thức thần, nhịp đẩy chạy dọc dây.
    for (const s of links) {
      const pts = Array.from({ length: 15 }, (_, i) => {
        const t = i / 14;
        return { x: c.x + (s.x - c.x) * t * k, y: c.y + (s.y - c.y) * t * k + Math.sin(t * 6 - ms / 380) * h * 0.06 * Math.sin(t * Math.PI) };
      });
      taper(g, pts, (t) => h * (0.05 + 0.05 * Math.max(0, Math.sin(t * 7 - ms / 260))), 1.2, 0.9);
      const r = h * 0.62 * k;
      g.fillStyle(0x7257d6, 0.9).fillEllipse(s.x, s.y, r + 3, r * 0.4 + 3).fillStyle(INK, 0.9).fillEllipse(s.x, s.y, r, r * 0.4);
    }
  });
  tendrils(fx, c.x, c.y, 6, h * 0.6, h * 0.55, 620, { depth: back(c) });
}

/** Trúng Cầu Bóng: mực vỡ ra, xúc tu bật lên cắn từ dưới chân. */
function hit(fx: FightFx, t: HitFx): boolean {
  if (!/orb|basic|strike/i.test(t.kind)) return false;
  const k = t.crit || t.kind === 'strike' ? 1.3 : 1;
  pool(fx, t.x, t.groundY, t.h * 0.4 * k, 480, { grow: 80, shrink: 260 });
  tendrils(fx, t.x, t.groundY, 4, t.h * 0.3 * k, t.h * 0.6 * k, 400);
  drops(fx, t.x, t.y, 7 * k, t.h * 2.2, t.h * 0.065, 0, 1.5);
  return true;
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const a = c.action.toLowerCase();
    if (a.endsWith('basic')) basic(fx, c);
    else if (a.endsWith('skill1')) summon(fx, c);
    else if (a.endsWith('skill2')) command(fx, c);
    else if (a.endsWith('skill3')) grand(fx, c);
    else if (a.endsWith('channel')) channel(fx, c);
    else return false;
    return true;
  },
  hit,
};
