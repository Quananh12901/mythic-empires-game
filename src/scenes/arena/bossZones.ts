/**
 * Vẽ vùng chiêu của boss trên sàn: nền đỏ dâng dần tới lúc nổ, vòng an toàn, khe hở, vũng đọng, tia nắng.
 * Quy ước màu cho mọi boss: đỏ là sắp nổ, xanh lá là chỗ an toàn. Hình học lấy thẳng từ mô phỏng nên thấy sao thì trúng vậy.
 */
import Phaser from 'phaser';
import type { BattleSim } from '../../battle/BattleSim';
import { ARENA } from '../../battle/arena/types';
import { PHARAOH } from '../../battle/arena/bosses/pharaoh';
import type { BossZone, SafeSpot, ZoneShot } from '../../battle/arena/bosses/types';
import type { BossId, BossSkillId } from '../../config/bosses';
import type { ArenaScene } from '../ArenaScene';
import { BOSS_FX, blend, burst, hasFx, ICICLE, LAVA_POOL, placeFx, throwChain, type BossFxId } from './bossArt';

/** Phần sàn được tô, rộng hơn chỗ đứng một chút cho kín mép sân. */
export const FLOOR = { left: -110, right: ARENA.width + 110, top: ARENA.floorTop - 16, bottom: ARENA.floorBottom + 34 } as const;

const RED = 0xff2a1c;
const DEEP = 0x2c0408;
export const SAFE = 0x7dffa6;
/** Viền vùng nguy hiểm theo boss. Cổ Thụ dùng vàng cam: xanh lá đã dành cho chỗ an toàn. */
export const EDGE: Record<BossId, number> = {
  treantBoss: 0xffb648,
  shadowLord: 0xdc9bff,
  infernoLord: 0xffc04a,
  frostQueen: 0xc9efff,
  pharaoh: 0xffe27a,
  voMinh: 0xc9b4ff,
};

type Spot = { x: number; y: number };
type Gfx = Phaser.GameObjects.Graphics;

const onFloorY = (y: number) => Math.min(FLOOR.bottom, Math.max(FLOOR.top, y));

/** Vòng tròn nằm trên sàn. Phần tràn khỏi sàn bị cắt phẳng theo mép, nên vùng lớn không vẽ đè lên tường. */
function oval(z: Spot, r: number, n = 48): Spot[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: z.x + Math.cos(a) * r, y: onFloorY(z.y + (Math.sin(a) * r) / 2) };
  });
}

/** Tô vành khăn nằm trên sàn, từ bán kính `a` tới `b`. */
function band(g: Gfx, z: Spot, a: number, b: number, n = 48): void {
  if (b - a < 1) return;
  const far = oval(z, b, n);
  if (a < 2) {
    g.fillPoints(far, true);
    return;
  }
  const near = oval(z, a, n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.fillTriangle(near[i].x, near[i].y, far[i].x, far[i].y, far[j].x, far[j].y);
    g.fillTriangle(near[i].x, near[i].y, far[j].x, far[j].y, near[j].x, near[j].y);
  }
}

/** Cắt một đa giác lồi theo mép trên và mép dưới của sàn. */
function clip(pts: Spot[]): Spot[] {
  for (const [at, side] of [
    [FLOOR.top, 1],
    [FLOOR.bottom, -1],
  ] as const) {
    const out: Spot[] = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const [a, b] = [(p.y - at) * side, (q.y - at) * side];
      if (a >= 0) out.push(p);
      if (a >= 0 !== b >= 0) out.push({ x: p.x + ((q.x - p.x) * a) / (a - b), y: at });
    });
    pts = out;
  }
  return pts;
}

/** Mép trên và mép dưới của sàn mờ dần để vùng phủ cả sân không lộ cạnh cứng. */
const softRow = (y: number) => Math.min(1, (y - FLOOR.top) / 16, (FLOOR.bottom - y) / 22);

/** Bốn góc của dải thẳng nằm trên sàn, dài từ đầu dải tới tỉ lệ `k`. */
export function lineCorners(z: ZoneShot, k = 1): Spot[] {
  const c = Math.cos(z.angle ?? 0);
  const s = Math.sin(z.angle ?? 0);
  const len = (z.len ?? 0) * k;
  const at = (along: number, side: number) => ({ x: z.x + c * along - s * side, y: z.y + (s * along + c * side) / 2 });
  return [at(0, z.r), at(len, z.r), at(len, -z.r), at(0, -z.r)];
}

/** Các đoạn nguy hiểm trên một hàng ngang của sàn, trừ vòng an toàn và khe hở. */
function dangerSpans(z: ZoneShot, y: number, left: number, right: number): [number, number][] {
  const holes: [number, number][] = z.gap ? [[z.gap.x - z.gap.r, z.gap.x + z.gap.r]] : [];
  for (const s of z.safe ?? []) {
    const dy = (y - s.y) * 2;
    if (Math.abs(dy) >= s.r) continue;
    const w = Math.sqrt(s.r * s.r - dy * dy);
    holes.push([s.x - w, s.x + w]);
  }
  holes.sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  let at = left;
  for (const [a, b] of holes) {
    if (a > at) out.push([at, Math.min(a, right)]);
    at = Math.max(at, b);
  }
  if (at < right) out.push([at, right]);
  return out;
}

/** Xích lửa bay tới đầu đường mất chừng này (ms). */
const CHAIN_OUT = 110;

/** Vùng khép từ ngoài vào trong: nền đỏ cũng dâng theo chiều đó. */
const INWARD: ReadonlySet<BossSkillId> = new Set(['fireRings']);

/** Bề dày mỗi hàng khi tô cả sân. Dày hơn thì mép vòng an toàn thấy bậc thang. */
const ROW = 3;

/** Tô đúng hình một vùng trên sàn. `grow`: phần đã dâng lên, 0..1. */
export function fillShape(g: Gfx, z: ZoneShot, color: number, alpha: number, grow = 1, inward = false): void {
  const { x, r } = z;
  g.fillStyle(color, alpha);
  if (z.shape === 'circle') g.fillPoints(oval(z, r * grow, 44), true);
  else if (z.shape === 'ring') {
    const inner = z.inner ?? 0;
    if (inward) band(g, z, r - (r - inner) * grow, r);
    else band(g, z, inner, inner + (r - inner) * grow);
  } else if (z.shape === 'line') {
    const pts = clip(lineCorners(z, grow));
    if (pts.length > 2) g.fillPoints(pts, true);
  } else {
    for (let row = FLOOR.top; row < FLOOR.bottom; row += ROW) {
      const mid = row + ROW / 2;
      g.fillStyle(color, alpha * softRow(mid));
      for (const [a, b] of z.shape === 'column' ? [[x - r, x + r]] : dangerSpans(z, mid, FLOOR.left, FLOOR.right)) g.fillRect(a, row, b - a, ROW);
    }
  }
}

/** Vẽ viền quanh vùng tròn, vành khăn hoặc dải thẳng bằng nét hiện tại. */
function strokeShape(g: Gfx, z: ZoneShot): void {
  if (z.shape === 'line') {
    const pts = clip(lineCorners(z));
    if (pts.length > 2) g.strokePoints(pts, true, true);
    return;
  }
  g.strokePoints(oval(z, z.r, 52), true, true);
  if (z.shape === 'ring' && (z.inner ?? 0) > 2) g.strokePoints(oval(z, z.inner!, 48), true, true);
}

export class BossFloor {
  private readonly g: Gfx;
  /** Tuyết quất ngang trên đầu mọi người. */
  private readonly air: Gfx;
  /** Mũi tên chỉ chỗ an toàn. */
  private readonly hints: Gfx;
  private loops = new Map<string, Phaser.GameObjects.Image>();
  private tags = new Map<string, Phaser.GameObjects.Text>();
  private used = new Set<string>();
  /** Vùng đã cho thiên thạch rơi hoặc phóng xích: hình bay phải bắt đầu trước lúc chạm. */
  private fired = new Set<number>();

  constructor(private scene: ArenaScene) {
    this.g = scene.add.graphics().setDepth(1.45);
    this.air = scene.add.graphics().setDepth(4600);
    this.hints = scene.add.graphics().setDepth(4796);
  }

  clear(): void {
    for (const x of [this.g, this.air, this.hints]) x.clear();
    this.loops.forEach((im) => im.destroy());
    this.loops.clear();
    this.tags.forEach((t) => t.destroy());
    this.tags.clear();
    this.fired.clear();
  }

  update(sim: BattleSim, live: boolean): void {
    for (const x of [this.g, this.air, this.hints]) x.clear();
    this.used.clear();
    if (live) {
      // Vũng đọng nằm dưới, vùng sắp nổ vẽ sau cho nổi lên trên.
      for (const z of sim.bossZones) if (z.struck && this.shown(sim, z)) this.linger(sim, z);
      for (const z of sim.bossZones) if (!z.struck && this.shown(sim, z)) this.warn(sim, z);
    }
    for (const [key, im] of this.loops) {
      if (this.used.has(key)) continue;
      im.destroy();
      this.loops.delete(key);
    }
    for (const [key, t] of this.tags) {
      if (this.used.has(key)) continue;
      t.destroy();
      this.tags.delete(key);
    }
  }

  private shown(sim: BattleSim, z: BossZone): boolean {
    return !z.place && sim.time >= z.warnAt && !!sim.unit(z.by)?.boss;
  }

  // ------------------------------------------------------------ ảnh lặp và chữ

  private loop(key: string, fx: BossFxId, frame: number, x: number, y: number, r: number, depth: number, alpha: number): Phaser.GameObjects.Image | null {
    if (!hasFx(this.scene, fx)) return null;
    let im = this.loops.get(key);
    if (!im) {
      const tex = BOSS_FX[fx].key;
      this.scene.textures.get(tex).setFilter(Phaser.Textures.FilterMode.LINEAR);
      im = this.scene.add.image(x, y, tex, frame).setBlendMode(Phaser.BlendModes.SCREEN);
      this.loops.set(key, im);
    }
    this.used.add(key);
    placeFx(im, fx, frame, x, y, r);
    return im.setDepth(depth).setAlpha(alpha);
  }

  private glow(key: string, x: number, y: number, w: number, h: number, tint: number, alpha: number, depth: number): void {
    let im = this.loops.get(key);
    if (!im) {
      im = this.scene.add.image(x, y, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD);
      this.loops.set(key, im);
    }
    this.used.add(key);
    im.setPosition(x, y).setDisplaySize(w, h).setTint(tint).setAlpha(alpha).setDepth(depth);
  }

  /** Ánh sáng từ trời rọi xuống chân (x, y), hai mép mềm. */
  private beam(key: string, x: number, y: number, w: number, tint: number, alpha: number, depth: number): void {
    let im = this.loops.get(key);
    if (!im) {
      im = this.scene.add.image(x, y, 'fx-beam').setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD);
      this.loops.set(key, im);
    }
    this.used.add(key);
    // Nửa trên của tranh mờ dần, nên kéo cao gấp đôi cho phần mờ nằm ngoài khung hình.
    const tall = 2 * Math.max(80, y - this.scene.cameras.main.worldView.top);
    im.setPosition(x, y).setDisplaySize(w, tall).setTint(tint).setAlpha(alpha).setDepth(depth);
  }

  /** Ảnh vẽ bình thường, không cộng sáng: vũng dung nham, mũi băng. */
  private decal(key: string, tex: string, frame: number, x: number, y: number, w: number, h: number, alpha: number, depth: number): Phaser.GameObjects.Image | null {
    if (!this.scene.textures.exists(tex)) return null;
    let im = this.loops.get(key);
    if (!im) {
      this.scene.textures.get(tex).setFilter(Phaser.Textures.FilterMode.LINEAR);
      im = this.scene.add.image(x, y, tex, frame);
      this.loops.set(key, im);
    }
    this.used.add(key);
    return im.setPosition(x, y).setDisplaySize(w, h).setAlpha(alpha).setDepth(depth);
  }

  private tag(key: string, text: string, x: number, y: number, size: number, color: string, depth: number): void {
    let t = this.tags.get(key);
    if (!t) {
      t = this.scene.add
        .text(x, y, text, { fontFamily: '"Be Vietnam Pro", sans-serif', fontStyle: '900', fontSize: `${size}px`, color, stroke: '#150a2a', strokeThickness: Math.max(5, size * 0.2) })
        .setOrigin(0.5);
      this.tags.set(key, t);
    }
    this.used.add(key);
    if (t.text !== text) t.setText(text);
    t.setPosition(x, y).setDepth(depth);
  }

  // ------------------------------------------------------------ vùng sắp nổ

  private warn(sim: BattleSim, z: BossZone): void {
    const g = this.g;
    const t = sim.time;
    const id = sim.unit(z.by)!.boss!.id;
    const left = Math.max(0, z.hitAt - t);
    const k = Math.min(1, 1 - left / Math.max(1, z.hitAt - z.warnAt));
    const edge = EDGE[id];
    const beat = 0.5 + 0.5 * Math.sin(t / 95);
    // Sát lúc nổ thì chớp sáng.
    const hot = left < 170 ? 0.3 * (0.5 + 0.5 * Math.sin(t / 18)) : 0;
    const base = 0.24 + 0.06 * beat;

    if (z.shape === 'field') {
      this.field(sim, z, k, base, hot, edge);
      return;
    }
    if (z.skill === 'sunMark') {
      this.sunMark(sim, z, k, left);
      return;
    }
    if (z.shape === 'column') {
      this.column(z, k, base, hot, edge);
      return;
    }
    if (z.pull && z.mult > 5) this.vortex(z, t);

    const draw = (alpha: number, color: number, grow: number) => fillShape(g, z, color, alpha, grow, INWARD.has(z.skill));
    draw(0.34, DEEP, 1);
    draw(base, RED, 1);
    draw(0.36, blend(RED, 0xff7a3a, 0.35 * k), Math.max(0.02, k));
    if (hot) draw(hot, 0xffffff, 1);

    // Viền tối bên ngoài để vùng đọc được trên mọi nền sân.
    for (const [w, color, a] of [
      [6.5, 0x140206, 0.62],
      [3, edge, 0.95],
    ] as const) {
      strokeShape(g.lineStyle(w, color, a), z);
    }
    this.flavour(z, t, k, left, edge);
  }

  /** Cột nắng: sàn đỏ dần lên, ánh nắng từ trời tụ lại cho tới lúc giáng xuống. */
  private column(z: BossZone, k: number, base: number, hot: number, edge: number): void {
    const { x, r } = z;
    fillShape(this.g, z, DEEP, 0.3);
    fillShape(this.g, z, blend(RED, 0xff8a3a, 0.5 * k), base + 0.26 * k + hot);
    for (const [w, color, a] of [
      [6, 0x140206, 0.5],
      [2.6, edge, 0.35 + 0.6 * k],
    ] as const) this.g.lineStyle(w, color, a).lineBetween(x - r, FLOOR.top + 4, x - r, FLOOR.bottom - 6).lineBetween(x + r, FLOOR.top + 4, x + r, FLOOR.bottom - 6);
    this.beam(`col${z.id}`, x, FLOOR.bottom, 3 * r, 0xffb63a, 0.08 + 0.42 * k * k, 1.62);
  }

  /** Nét riêng của từng chiêu trong lúc báo trước. */
  private flavour(z: BossZone, t: number, k: number, left: number, edge: number): void {
    const { g } = this;
    const { x, y, r } = z;
    switch (z.skill) {
      case 'hushBell':
        // Sóng chuông lan ra từ boss.
        for (let i = 0; i < 3; i++) {
          const p = (k * 1.6 + i / 3) % 1;
          g.lineStyle(2.5, 0xe4d8ff, 0.7 * (1 - p)).strokeEllipse(x, y, 2 * r * p, r * p, 40);
        }
        break;
      case 'mindOrbs': {
        const im = this.loop(`orb${z.id}`, 'mind', Math.min(2, Math.floor(k * 3)), x, y, r, y + 40, Math.min(1, 0.35 + k));
        if (im && left < 90) im.setAlpha(0.6);
        break;
      }
      case 'meteorRain':
        // Thiên thạch rơi mất 200 ms: cho rơi trước để chạm đất đúng lúc nổ.
        if (left <= 200 && !this.fired.has(z.id)) {
          this.fired.add(z.id);
          burst(this.scene, 'meteor', x, y, r * 1.12, { from: 2 });
        }
        break;
      case 'iceCocoon': {
        const fall = 1 - Math.min(1, left / 240);
        if (fall > 0) this.decal(`fall${z.id}`, ICICLE, 0, x, y - 340 * (1 - fall * fall) - 70, 42, 150, Math.min(1, fall * 5), 4600);
        break;
      }
      case 'nightHunt':
      case 'shadowStep': {
        // Bóng búa phình to dưới sàn.
        g.fillStyle(0x0a0216, 0.5 * k).fillEllipse(x, y, 1.5 * r * k, 0.75 * r * k, 36);
        break;
      }
      case 'raBeam':
        this.sunShaft(z, 0.18 + 0.2 * k, 9 + 14 * k);
        break;
      case 'iceLance':
      case 'fireChain': {
        // Xích bay mất 110 ms: phóng trước để đầu xích tới nơi đúng lúc trúng.
        if (z.skill === 'fireChain' && left <= CHAIN_OUT && !this.fired.has(z.id)) {
          this.fired.add(z.id);
          const [, a, b] = lineCorners(z);
          const tip = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          throwChain(this.scene, { x, y: y - 74 }, { x: tip.x, y: tip.y - 44 }, Math.max(y, tip.y), Math.max(40, left));
        }
        // Mũi tên chạy dọc đường bay.
        const c = Math.cos(z.angle ?? 0);
        const s = Math.sin(z.angle ?? 0);
        const len = z.len ?? 0;
        g.fillStyle(edge, 0.85);
        for (let i = 0; i < 5; i++) {
          const d = ((i / 5 + t / 900) % 1) * len;
          const cx = x + c * d;
          const cy = y + (s * d) / 2;
          const w = r * 0.42;
          g.fillTriangle(cx + c * w * 1.3, cy + (s * w * 1.3) / 2, cx - s * w - c * w * 0.4, cy + (c * w - s * w * 0.4) / 2, cx + s * w - c * w * 0.4, cy - (c * w + s * w * 0.4) / 2);
        }
        break;
      }
      default:
        break;
    }
  }

  /** Cả sân nổ tung, trừ các vòng an toàn hoặc một khe hở. */
  private field(sim: BattleSim, z: BossZone, k: number, base: number, hot: number, edge: number): void {
    const g = this.g;
    const boss = sim.unit(z.by)!;
    const view = this.scene.cameras.main.worldView;
    const left = Math.min(FLOOR.left, view.left - 10);
    const right = Math.max(FLOOR.right, view.right + 10);
    // Sóng đỏ lan từ chân boss ra tới góc xa nhất. Khe hở thì hai bức sương khép từ hai mép vào.
    const far = 1.05 * Math.max(boss.x - left, right - boss.x);
    const reach = far * k;
    for (let y = FLOOR.top; y < FLOOR.bottom; y += ROW) {
      const mid = y + ROW / 2;
      const soft = softRow(mid);
      const dy = (mid - boss.y) * 2;
      const half = z.gap ? 0 : Math.sqrt(Math.max(0, reach * reach - dy * dy));
      for (const [a, b] of dangerSpans(z, mid, left, right)) {
        g.fillStyle(DEEP, 0.3 * soft).fillRect(a, y, b - a, ROW);
        g.fillStyle(RED, (base + hot * 0.6) * soft).fillRect(a, y, b - a, ROW);
        let [p, q] = [Math.max(a, boss.x - half), Math.min(b, boss.x + half)];
        if (z.gap) [p, q] = b <= z.gap.x ? [a, a + (b - a) * k] : [b - (b - a) * k, b];
        if (q > p) g.fillStyle(z.gap ? blend(edge, RED, 0.45) : 0xff5630, (z.gap ? 0.42 : 0.26) * soft).fillRect(p, y, q - p, ROW);
      }
    }
    if (z.gap) this.fog(z, k, left, right, sim.time);
    if (z.gap) this.lane(z, sim.time);
    for (const [i, s] of (z.safe ?? []).entries()) {
      if (s.label) this.answer(z, s, i, k);
      else this.safeRing(`${z.id}.${i}`, s, sim.time, z.skill === 'forestWrath');
    }
    if (z.skill === 'blizzardEye') this.storm(z, sim.time, 0.35 * k);
  }

  /** Vòng an toàn: xanh lá, có cột sáng để thấy từ xa. */
  private safeRing(key: string, s: SafeSpot, t: number, leaves: boolean): void {
    const g = this.g;
    const beat = 0.5 + 0.5 * Math.sin(t / 150);
    g.fillStyle(SAFE, 0.13 + 0.07 * beat).fillEllipse(s.x, s.y, 2 * s.r, s.r, 48);
    g.lineStyle(8, 0x052815, 0.65).strokeEllipse(s.x, s.y, 2 * s.r, s.r, 48);
    g.lineStyle(4, SAFE, 1).strokeEllipse(s.x, s.y, 2 * s.r, s.r, 48);
    g.lineStyle(1.8, 0xf2fff6, 0.75).strokeEllipse(s.x, s.y, 2 * s.r * 0.86, s.r * 0.86, 44);
    if (leaves) {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t / 2400;
        const [c, d] = [Math.cos(a), Math.sin(a) / 2];
        const [px, py] = [s.x + c * s.r, s.y + d * s.r];
        const w = i % 2 ? 9 : 12;
        g.fillStyle(i % 2 ? 0x3fd27a : 0xb9ffc9, 1).fillTriangle(px + c * w * 1.5, py + d * w * 1.5, px - d * w * 1.5, py + c * w * 0.45, px + d * w * 1.5, py - c * w * 0.45);
      }
    }
    this.glow(`safe${key}`, s.x, s.y - 62, s.r * 1.5, 230, SAFE, 0.24 + 0.1 * beat, 1.62);
    if (!s.onBoss) this.pointDown(s.x, s.y - 26 - 9 * beat, SAFE);
    this.edgeArrow(s.x, s.y, SAFE);
  }

  /** Khe hở giữa hai bức sương. */
  private lane(z: BossZone, t: number): void {
    const { x, r } = z.gap!;
    const g = this.g;
    const beat = 0.5 + 0.5 * Math.sin(t / 150);
    g.fillStyle(SAFE, 0.12 + 0.06 * beat).fillRect(x - r, FLOOR.top, 2 * r, FLOOR.bottom - FLOOR.top);
    g.lineStyle(7, 0x052815, 0.6).lineBetween(x - r, FLOOR.top, x - r, FLOOR.bottom).lineBetween(x + r, FLOOR.top, x + r, FLOOR.bottom);
    g.lineStyle(3.5, SAFE, 1).lineBetween(x - r, FLOOR.top, x - r, FLOOR.bottom).lineBetween(x + r, FLOOR.top, x + r, FLOOR.bottom);
    this.glow(`lane${z.id}`, x, FLOOR.top + 40, r * 2.4, 420, SAFE, 0.2 + 0.08 * beat, 1.62);
    this.pointDown(x, 430 - 9 * beat, SAFE);
    this.edgeArrow(x, 465, SAFE);
  }

  /** Hai bức sương dồn từ hai mép vào khe hở. */
  private fog(z: BossZone, k: number, left: number, right: number, t: number): void {
    const n = this.scene.fx.reduced ? 3 : 6;
    for (const side of [-1, 1]) {
      const edge = side < 0 ? left + (z.gap!.x - z.gap!.r - left) * k : right - (right - z.gap!.x - z.gap!.r) * k;
      for (let i = 0; i < n; i++) {
        const y = FLOOR.top + ((i + 0.5) / n) * (FLOOR.bottom - FLOOR.top);
        const sway = 14 * Math.sin(t / 260 + i * 1.7 + side);
        this.glow(`fog${z.id}${side}${i}`, edge + side * (34 + sway), y - 26, 190, 150, i % 2 ? 0x8f7bff : 0x5f4ad0, 0.5 * Math.min(1, k * 4), y);
      }
    }
  }

  /** Vòng đáp án của Vô Minh: cả ba giống nhau, chỉ khác con số. */
  private answer(z: BossZone, s: SafeSpot, i: number, k: number): void {
    const g = this.g;
    g.fillStyle(0x171038, 0.62).fillEllipse(s.x, s.y, 2 * s.r, s.r, 48);
    g.lineStyle(8, 0x0b0620, 0.7).strokeEllipse(s.x, s.y, 2 * s.r, s.r, 48);
    g.lineStyle(4, 0xe6dcff, 1).strokeEllipse(s.x, s.y, 2 * s.r, s.r, 48);
    // Kim đồng hồ: viền sáng rút dần theo thời gian còn lại.
    g.lineStyle(5, 0xffd76a, 0.95);
    const n = 40;
    const stop = Math.round(n * (1 - k));
    for (let j = 0; j < stop; j++) {
      const a = (j / n) * Math.PI * 2 - Math.PI / 2;
      const b = ((j + 1) / n) * Math.PI * 2 - Math.PI / 2;
      g.lineBetween(s.x + Math.cos(a) * s.r * 0.87, s.y + Math.sin(a) * s.r * 0.435, s.x + Math.cos(b) * s.r * 0.87, s.y + Math.sin(b) * s.r * 0.435);
    }
    this.tag(`ans${z.id}.${i}`, s.label!, s.x, s.y - 4, 46, '#fff6d8', 1.7);
    // Số nhắc lại phía trên vòng: có người đứng che thì vẫn đọc được.
    this.tag(`top${z.id}.${i}`, s.label!, s.x, s.y - s.r * 0.5 - 26, 26, '#ffe08a', 4786);
    this.edgeArrow(s.x, s.y, 0xffe08a, s.label);
  }

  /** Mũi tên nảy lên xuống trên chỗ an toàn. */
  private pointDown(x: number, y: number, color: number): void {
    this.hints.fillStyle(0x052815, 0.85).fillTriangle(x - 17, y - 21, x + 17, y - 21, x, y + 5);
    this.hints.fillStyle(color, 1).fillTriangle(x - 12, y - 17, x + 12, y - 17, x, y);
  }

  /** Chỗ an toàn nằm ngoài khung hình (điện thoại): mũi tên ở mép màn chỉ về phía nó. */
  private edgeArrow(x: number, y: number, color: number, label?: string): void {
    const view = this.scene.cameras.main.worldView;
    const side = x < view.left + 24 ? -1 : x > view.right - 24 ? 1 : 0;
    if (!side) return;
    const px = side < 0 ? view.left + 14 : view.right - 14;
    const py = Math.min(FLOOR.bottom - 20, Math.max(FLOOR.top + 10, y - 40));
    this.hints.fillStyle(0x0a0a18, 0.8).fillTriangle(px + side * 8, py, px - side * 22, py - 24, px - side * 22, py + 24);
    this.hints.fillStyle(color, 1).fillTriangle(px + side * 4, py, px - side * 16, py - 17, px - side * 16, py + 17);
    if (label) this.tag(`edge${label}`, label, px - side * 48, py, 30, '#ffe08a', 4797);
  }

  /** Mặt trời treo trên đầu người bị nhắm, phình to tới lúc nổ. */
  private sunMark(sim: BattleSim, z: BossZone, k: number, left: number): void {
    const g = this.g;
    const { x, y, r } = z;
    const beat = 0.5 + 0.5 * Math.sin(sim.time / (left < 700 ? 34 : 110));
    g.fillStyle(DEEP, 0.24).fillEllipse(x, y, 2 * r, r, 44);
    g.fillStyle(0xff8a2a, 0.12 + 0.1 * beat).fillEllipse(x, y, 2 * r, r, 44);
    g.fillStyle(0xffd45c, 0.26).fillEllipse(x, y, 2 * r * k, r * k, 44);
    g.lineStyle(6, 0x1c0a02, 0.55).strokeEllipse(x, y, 2 * r, r, 44);
    g.lineStyle(3, 0xffe27a, 1).strokeEllipse(x, y, 2 * r, r, 44);
    const im = this.loop(`sun${z.id}`, 'sunfall', 1, x, y, r, 4785, 1);
    const top = y - 176;
    if (im) {
      const s = (0.55 + 0.5 * k) * (1 + 0.06 * beat);
      im.setOrigin(0.5, 0.275).setPosition(x, top).setScale(s);
    }
    this.glow(`sunHalo${z.id}`, x, top, 150 + 90 * k, 150 + 90 * k, 0xffb63a, 0.45 + 0.3 * beat, 4784);
    this.tag(`sunT${z.id}`, String(Math.max(1, Math.ceil(left / 1000))), x, top, 30, '#fff3c4', 4787);
  }

  /** Hố đen: lòng tối, vòng xoáy, các vệt bị hút vào giữa. */
  private vortex(z: BossZone, t: number): void {
    const g = this.g;
    const { x, y, r } = z;
    const age = t - z.warnAt;
    const grow = Math.min(1, age / 420);
    g.fillStyle(0x030008, 0.82).fillEllipse(x, y, 1.9 * r * grow, 0.95 * r * grow, 48);
    const f = age < 140 ? 0 : age < 280 ? 1 : 2 + (Math.floor((age - 280) / 76) % 11);
    this.loop(`hole${z.id}`, 'hole', f, x, y, r * 1.02, 1.55, 1);
    const reach = z.pull!.reach;
    const n = this.scene.fx.reduced ? 10 : 22;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + age / 2600;
      const p = (age / 1000 + i * 0.618) % 1;
      const d = reach - (reach - r * 0.5) * p * p;
      const e = Math.min(reach, d + 26 + 46 * p);
      const [c, s] = [Math.cos(a), Math.sin(a) / 2];
      g.lineStyle(2 + 2 * p, 0xc79bff, 0.75 * Math.sin(p * Math.PI)).lineBetween(x + c * d, y + s * d, x + c * e, y + s * e);
    }
  }

  /** Tia nắng từ trời rọi xuống tâm vùng. */
  private sunShaft(z: BossZone, power: number, w: number): void {
    for (const [k, color, a] of [
      [8, 0xff8a1e, 0.5],
      [4.6, 0xffd45c, 0.75],
      [2, 0xffffff, 1],
    ] as const) this.beam(`ray${z.id}.${k}`, z.x, z.y + 8, w * k, color, Math.min(1, a * power), z.y + 30);
  }

  /** Bão tuyết phủ sân, chừa mắt bão quanh Nữ Hoàng. */
  private storm(z: BossZone, t: number, power: number): void {
    const eye = z.safe?.[0];
    const n = this.scene.fx.reduced ? 4 : 9;
    for (let i = 0; i < n; i++) {
      const x = 60 + (i * 1100) / (n - 1);
      const y = i % 2 ? 392 : 540;
      if (eye && Math.hypot(x - eye.x, (y - eye.y) * 2) < eye.r + 90) continue;
      const f = 4 + ((Math.floor(t / 84) + i * 2) % 6);
      this.loop(`storm${z.id}.${i}`, 'blizzard', f, x, y, 118, y + 4, 0.85 * power);
    }
    // Tuyết quất ngang.
    const g = this.air;
    const m = this.scene.fx.reduced ? 14 : 44;
    for (let i = 0; i < m; i++) {
      const y = FLOOR.top - 210 + ((i * 97) % 520);
      const x = FLOOR.right - ((t * (0.9 + (i % 5) * 0.16) + i * 233) % (FLOOR.right - FLOOR.left + 120));
      if (eye && Math.hypot(x - eye.x, (y - eye.y + 60) * 1.4) < eye.r) continue;
      g.lineStyle(1.6 + (i % 3) * 0.7, 0xf0fbff, 0.62 * power).lineBetween(x, y, x + 34 + (i % 4) * 14, y - 7);
    }
  }

  // ------------------------------------------------------------ vùng đọng

  private linger(sim: BattleSim, z: BossZone): void {
    if (!z.every || sim.time >= z.endAt) return;
    const { x, y, r } = z;
    const t = sim.time;
    const g = this.g;
    const fade = Math.min(1, (t - z.hitAt) / 260, (z.endAt - t) / 420);
    const beat = 0.5 + 0.5 * Math.sin(t / 160);
    switch (z.skill) {
      case 'sporeField': {
        g.fillStyle(0x16230c, 0.55 * fade).fillEllipse(x, y, 2 * r, r, 44);
        g.fillStyle(0x7ab82e, 0.2 * fade).fillEllipse(x, y, 1.8 * r, 0.9 * r, 44);
        this.rim(z, 0xffb648, fade * (0.55 + 0.3 * beat));
        this.loop(`pool${z.id}`, 'spore', 5 + (Math.floor((t - z.hitAt) / 118) % 6), x, y, r, y + 2, 0.82 * fade);
        break;
      }
      case 'lavaHammer': {
        // Hai khung đổi qua lại chậm rãi nên thấy đá trôi trên dung nham. Vành đá lấn ra ngoài vùng một chút.
        const grow = 0.35 + 0.65 * Math.min(1, (t - z.hitAt) / 240);
        const w = 2.12 * r * grow;
        this.decal(`poolA${z.id}`, LAVA_POOL, 0, x, y, w, w / 2, fade, 1.5);
        this.decal(`poolB${z.id}`, LAVA_POOL, 1, x, y, w, w / 2, fade * (0.5 - 0.5 * Math.cos((t - z.hitAt) / 620)), 1.51);
        this.rim(z, 0xff7a2a, 0.45 * fade);
        this.glow(`pool${z.id}`, x, y - 10, 2.6 * r, 1.5 * r, 0xff6a1e, (0.42 + 0.2 * beat) * fade, 1.52);
        break;
      }
      case 'quicksand': {
        g.fillStyle(0x3a2408, 0.62 * fade).fillEllipse(x, y, 2 * r, r, 44);
        for (let i = 0; i < 4; i++) {
          // Cát xoáy trôn ốc vào giữa.
          g.lineStyle(4 - i * 0.6, i % 2 ? 0xffe2a0 : 0xd29a3a, 0.5 * fade);
          const pts: Spot[] = [];
          for (let j = 0; j <= 16; j++) {
            const a = (j / 16) * 4.4 + (i * Math.PI) / 2 + t / 420;
            const d = r * (0.95 - 0.84 * (j / 16));
            pts.push({ x: x + Math.cos(a) * d, y: y + (Math.sin(a) * d) / 2 });
          }
          g.strokePoints(pts);
        }
        g.fillStyle(0x120902, 0.8 * fade).fillEllipse(x, y, 0.36 * r, 0.18 * r, 26);
        this.rim(z, 0xffd45c, fade * (0.6 + 0.3 * beat));
        this.loop(`pool${z.id}`, 'sandGrasp', 1 + (Math.floor((t - z.hitAt) / 110) % 3), x, y, r, 1.55, 0.9 * fade);
        break;
      }
      case 'raBeam': {
        const w = PHARAOH.beamR * (0.34 + 0.05 * Math.sin(t / 40));
        g.fillStyle(0x2a0f02, 0.5).fillEllipse(x, y, 2.3 * r, 1.15 * r, 40);
        g.fillStyle(0xff7a1e, 0.45).fillEllipse(x, y, 2 * r, r, 40);
        this.rim(z, 0xffe27a, 0.95);
        this.sunShaft(z, 0.8, w);
        // Đĩa mặt trời treo phía trên, rọi thẳng xuống vòng cháy.
        this.loop(`ra${z.id}`, 'sunfall', 5 + (Math.floor(t / 85) % 4), x, y, r * 1.45, y + 31, 1);
        this.glow(`beam${z.id}`, x, y - 30, 330, 250, 0xffc04a, 0.45 + 0.2 * beat, y + 29);
        if (!this.scene.fx.reduced && Math.random() < 0.35) this.scene.fx.spark(x + (Math.random() - 0.5) * r, y - 6, 'R', 0.55, 1);
        break;
      }
      case 'blizzardEye': {
        const eye = z.safe?.[0];
        const view = this.scene.cameras.main.worldView;
        const left = Math.min(FLOOR.left, view.left - 10);
        const right = Math.max(FLOOR.right, view.right + 10);
        for (let row = FLOOR.top; row < FLOOR.bottom; row += ROW) {
          const mid = row + ROW / 2;
          for (const [a, b] of dangerSpans(z, mid, left, right)) g.fillStyle(0xbfe9ff, (0.26 + 0.08 * beat) * fade * softRow(mid)).fillRect(a, row, b - a, ROW);
        }
        if (eye) this.safeRing(`${z.id}.0`, eye, t, false);
        this.storm(z, t, fade);
        break;
      }
      default:
        this.rim(z, 0xff6a4a, 0.7 * fade);
    }
  }

  /** Viền của vũng đọng: vẫn thấy rõ mép để biết đứng chỗ nào là dính. */
  private rim(z: BossZone, color: number, alpha: number): void {
    this.g.lineStyle(5.5, 0x140206, 0.5 * alpha).strokeEllipse(z.x, z.y, 2 * z.r, z.r, 44);
    this.g.lineStyle(2.6, color, alpha).strokeEllipse(z.x, z.y, 2 * z.r, z.r, 44);
  }
}
