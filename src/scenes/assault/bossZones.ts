/**
 * Vẽ vùng chiêu của boss Thú triều trên mặt đất làng. Quy ước màu giống Đấu trường: đỏ là sắp nổ, xanh lá là chỗ an toàn.
 * Hình lấy thẳng từ các vùng trong mô phỏng (tính bằng ô), nên thấy sao thì trúng vậy.
 */
import type Phaser from 'phaser';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { STEP_X, STEP_Y, toField, type Pt } from '../../battle/assault/grid';
import type { SafeTile, TideZone, ZoneShape } from '../../battle/assault/tideTypes';
import type { FightFx } from '../../battle/FightFx';
import { blend, burst, LAVA_POOL, throwChain } from '../arena/bossArt';
import { DEEP, EDGE, RED, SAFE } from '../arena/bossZones';
import { FxPool } from '../arena/fxPool';

type Gfx = Phaser.GameObjects.Graphics;

/** Nửa bề ngang trên màn của vòng tròn bán kính `r` ô. */
export const wideOf = (r: number): number => r * Math.SQRT2 * STEP_X;
/** Vòng tròn trên mặt đất nghiêng dẹt chừng này. */
export const FLAT = STEP_Y / STEP_X;
/** Bề dày mỗi hàng khi tô vùng có lỗ. */
const ROW = 4;
/** Xích lửa bay tới đầu đường và thiên thạch rơi tới đất mất chừng này (ms). */
const CHAIN_OUT = 110;
const METEOR_FALL = 200;

/** Mép vòng tròn bán kính `r` ô quanh `p`, theo toạ độ sân. */
function oval(p: Pt, r: number, n = 44): Pt[] {
  const c = toField(p.x, p.y);
  const w = wideOf(r);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: c.x + Math.cos(a) * w, y: c.y + Math.sin(a) * w * FLAT };
  });
}

/** Hình quạt mở `arc` radian mỗi bên quanh hướng `angle`, bán kính tính theo tỉ lệ `k`. */
export function fanEdge(z: ZoneShape, k = 1, n = 22): Pt[] {
  const arc = z.arc ?? 0;
  const tips = Array.from({ length: n + 1 }, (_, i) => {
    const a = (z.angle ?? 0) + arc * ((2 * i) / n - 1);
    return toField(z.x + Math.cos(a) * z.r * k, z.y + Math.sin(a) * z.r * k);
  });
  return [toField(z.x, z.y), ...tips];
}

function band(g: Gfx, p: Pt, a: number, b: number, n = 48): void {
  if (b - a < 0.02) return;
  const far = oval(p, b, n);
  const near = oval(p, a, n);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.fillTriangle(near[i].x, near[i].y, far[i].x, far[i].y, far[j].x, far[j].y);
    g.fillTriangle(near[i].x, near[i].y, far[j].x, far[j].y, near[j].x, near[j].y);
  }
}

/** Bốn góc của vệt thẳng, dài tới tỉ lệ `k`. */
export function lineCorners(z: ZoneShape, k = 1): Pt[] {
  const c = Math.cos(z.angle ?? 0);
  const s = Math.sin(z.angle ?? 0);
  const len = (z.len ?? 0) * k;
  const at = (along: number, side: number) => toField(z.x + c * along - s * side, z.y + s * along + c * side);
  return [at(0, z.r), at(len, z.r), at(len, -z.r), at(0, -z.r)];
}

/** Tô vòng tròn lớn theo từng hàng, chừa các vòng an toàn. */
function holed(g: Gfx, z: ZoneShape, r: number): void {
  const c = toField(z.x, z.y);
  const w = wideOf(r);
  const h = w * FLAT;
  const holes = (z.safe ?? []).map((s) => ({ ...toField(s.x, s.y), w: wideOf(s.r) }));
  for (let y = c.y - h; y < c.y + h; y += ROW) {
    const mid = y + ROW / 2;
    const half = w * Math.sqrt(Math.max(0, 1 - ((mid - c.y) / h) ** 2));
    const cuts = holes
      .map((o) => ({ x: o.x, half: o.w * Math.sqrt(Math.max(0, 1 - ((mid - o.y) / (o.w * FLAT)) ** 2)) }))
      .filter((o) => o.half > 0)
      .sort((p, q) => p.x - q.x);
    let at = c.x - half;
    const end = c.x + half;
    for (const o of cuts) {
      if (o.x - o.half > at) g.fillRect(at, y, Math.min(o.x - o.half, end) - at, ROW);
      at = Math.max(at, o.x + o.half);
    }
    if (at < end) g.fillRect(at, y, end - at, ROW);
  }
}

/** Tô đúng hình một vùng. `grow`: phần đã dâng lên, 0..1; `inward`: dâng từ ngoài vào trong. */
export function fillShape(g: Gfx, z: ZoneShape, color: number, alpha: number, grow = 1, inward = false): void {
  g.fillStyle(color, alpha);
  if (z.shape === 'line') g.fillPoints(lineCorners(z, grow) as Phaser.Math.Vector2[], true);
  else if (z.shape === 'fan') g.fillPoints(fanEdge(z, grow) as Phaser.Math.Vector2[], true);
  else if (z.shape === 'ring') {
    const inner = z.inner ?? 0;
    if (inward) band(g, z, z.r - (z.r - inner) * grow, z.r);
    else band(g, z, inner, inner + (z.r - inner) * grow);
  } else if (z.safe?.length) holed(g, z, z.r * grow);
  else g.fillPoints(oval(z, z.r * grow) as Phaser.Math.Vector2[], true);
}

export function strokeShape(g: Gfx, z: ZoneShape): void {
  const loop = (pts: Pt[]) => g.strokePoints(pts as Phaser.Math.Vector2[], true, true);
  if (z.shape === 'line') return void loop(lineCorners(z));
  if (z.shape === 'fan') return void loop(fanEdge(z));
  loop(oval(z, z.r, 52));
  if (z.shape === 'ring' && (z.inner ?? 0) > 0.05) loop(oval(z, z.inner!, 48));
}

export class ZoneView {
  private readonly g: Gfx;
  /** Tuyết quất ngang, mũi tên chỉ chỗ an toàn, viền mờ của vùng khuất sau nhà: nằm trên đầu mọi người. */
  private readonly top: Gfx;
  private readonly pool: FxPool;
  /** Vùng đã cho thiên thạch rơi hoặc phóng xích: hình bay phải bắt đầu trước lúc chạm. */
  private fired = new Set<number>();

  constructor(private scene: Phaser.Scene & { fx: FightFx }) {
    this.g = scene.add.graphics().setDepth(1.45);
    this.top = scene.add.graphics().setDepth(4796);
    this.pool = new FxPool(scene);
  }

  destroy(): void {
    this.pool.clear();
    this.g.destroy();
    this.top.destroy();
  }

  /** Nét vẽ dày lên khi nhìn từ xa, để trên điện thoại vẫn thấy rõ mép vùng. */
  private get px(): number {
    return this.scene.fx.textScale;
  }

  update(sim: AssaultSim): void {
    this.g.clear();
    this.top.clear();
    this.pool.begin();
    const zones = sim.tide?.zones ?? [];
    // Vũng đọng nằm dưới, vùng sắp nổ vẽ sau cho nổi lên trên.
    for (const z of zones) if (z.struck) this.linger(z, sim.time);
    for (const z of zones) if (!z.struck && !z.place && sim.time >= z.warnAt) this.warn(z, sim.time);
    this.pool.sweep();
    if (!zones.length) this.fired.clear();
  }

  // ------------------------------------------------------------ vùng sắp nổ

  private warn(z: TideZone, t: number): void {
    const { g, px } = this;
    const left = Math.max(0, z.hitAt - t);
    const k = Math.min(1, 1 - left / Math.max(1, z.hitAt - z.warnAt));
    const edge = EDGE[z.boss];
    const beat = 0.5 + 0.5 * Math.sin(t / 95);
    if (z.move === 'sunMark') return this.sunMark(z, t, k, left);
    if (z.pull) this.vortex(z, t);
    const inward = z.move === 'fireRings';
    // Vùng rất rộng thì nền nhạt hơn, để vẫn thấy người và nhà bên dưới.
    const soft = z.wide ? 0.72 : 1;
    fillShape(g, z, DEEP, 0.32 * soft);
    fillShape(g, z, RED, (0.24 + 0.06 * beat) * soft);
    fillShape(g, z, blend(RED, 0xff7a3a, 0.35 * k), 0.36 * soft, Math.max(0.02, k), inward);
    // Sát lúc nổ thì chớp sáng.
    if (left < 170) fillShape(g, z, 0xffffff, 0.3 * (0.5 + 0.5 * Math.sin(t / 18)) * soft);
    for (const [w, color, a] of [
      [5.5, 0x140206, 0.62],
      [2.6, edge, 0.95],
    ] as const) {
      strokeShape(g.lineStyle(w * px, color, a), z);
    }
    // Vùng nằm khuất sau nhà: một đường viền mờ nổi trên mái để vẫn biết mép ở đâu.
    strokeShape(this.top.lineStyle(3.2 * px, edge, 0.6), z);
    for (const [i, s] of (z.safe ?? []).entries()) this.safeRing(`${z.id}.${i}`, s, t);
    this.flavour(z, t, k, left, edge);
  }

  /** Nét riêng của từng chiêu trong lúc báo trước. */
  private flavour(z: TideZone, t: number, k: number, left: number, edge: number): void {
    const { g, px } = this;
    const c = toField(z.x, z.y);
    const r = wideOf(z.r);
    switch (z.move) {
      case 'hushBell':
        for (let i = 0; i < 3; i++) {
          const p = (k * 1.6 + i / 3) % 1;
          g.lineStyle(2.5 * px, 0xe4d8ff, 0.7 * (1 - p)).strokeEllipse(c.x, c.y, 2 * r * p, 2 * r * FLAT * p, 40);
        }
        break;
      case 'mindOrbs':
        this.pool.loop(`orb${z.id}`, 'mind', Math.min(2, Math.floor(k * 3)), c.x, c.y, r, c.y + 40, left < 90 ? 0.6 : Math.min(1, 0.35 + k));
        break;
      case 'meteorRain':
        if (left > METEOR_FALL || this.fired.has(z.id)) break;
        this.fired.add(z.id);
        burst(this.scene, 'meteor', c.x, c.y, r * 1.12, { from: 2 });
        break;
      case 'shadowStep':
        // Bóng búa phình to dưới đất.
        g.fillStyle(0x0a0216, 0.5 * k).fillEllipse(c.x, c.y, 1.5 * r * k, 1.5 * r * FLAT * k, 36);
        break;
      case 'raBeam':
        this.sunShaft(z, 0.18 + 0.2 * k, 9 + 14 * k);
        break;
      case 'fireChain':
      case 'iceLance':
      case 'sunSweep':
        this.arrows(z, t, edge);
        if (z.move !== 'fireChain' || left > CHAIN_OUT || this.fired.has(z.id)) break;
        this.fired.add(z.id);
        {
          const [, a, b] = lineCorners(z);
          const tip = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          throwChain(this.scene, { x: c.x, y: c.y - 92 }, { x: tip.x, y: tip.y - 44 }, Math.max(c.y, tip.y), Math.max(40, left));
        }
        break;
      default:
        break;
    }
  }

  /** Mũi tên chạy dọc vệt thẳng. */
  private arrows(z: TideZone, t: number, color: number): void {
    const c = Math.cos(z.angle ?? 0);
    const s = Math.sin(z.angle ?? 0);
    const len = z.len ?? 0;
    const w = z.r * 0.5;
    const at = (along: number, side: number) => toField(z.x + c * along - s * side, z.y + s * along + c * side);
    this.g.fillStyle(color, 0.85);
    for (let i = 0; i < 5; i++) {
      const d = ((i / 5 + t / 900) % 1) * len;
      const [tip, a, b] = [at(d + w * 1.3, 0), at(d - w * 0.4, w), at(d - w * 0.4, -w)];
      this.g.fillTriangle(tip.x, tip.y, a.x, a.y, b.x, b.y);
    }
  }

  /** Vòng an toàn: xanh lá, có ánh sáng và mũi tên để thấy từ xa. */
  private safeRing(key: string, s: SafeTile, t: number): void {
    const { g, px } = this;
    const c = toField(s.x, s.y);
    const w = 2 * wideOf(s.r);
    const h = w * FLAT;
    const beat = 0.5 + 0.5 * Math.sin(t / 150);
    g.fillStyle(SAFE, 0.16 + 0.08 * beat).fillEllipse(c.x, c.y, w, h, 48);
    g.lineStyle(7 * px, 0x052815, 0.6).strokeEllipse(c.x, c.y, w, h, 48);
    g.lineStyle(3.6 * px, SAFE, 1).strokeEllipse(c.x, c.y, w, h, 48);
    this.pool.glow(`safe${key}`, c.x, c.y - 62, w * 0.75, 260, SAFE, 0.24 + 0.1 * beat, 1.62);
    const y = c.y - (s.onBoss ? h * 0.5 + 30 : 30) - 12 * beat;
    const n = 14 * px;
    this.top.fillStyle(0x052815, 0.85).fillTriangle(c.x - n * 1.3, y - n * 1.6, c.x + n * 1.3, y - n * 1.6, c.x, y + n * 0.3);
    this.top.fillStyle(SAFE, 1).fillTriangle(c.x - n * 0.95, y - n * 1.35, c.x + n * 0.95, y - n * 1.35, c.x, y);
  }

  /** Mặt trời treo trên đầu người bị nhắm, phình to tới lúc nổ. */
  private sunMark(z: TideZone, t: number, k: number, left: number): void {
    const { g, px } = this;
    const c = toField(z.x, z.y);
    const r = wideOf(z.r);
    const beat = 0.5 + 0.5 * Math.sin(t / (left < 700 ? 34 : 110));
    g.fillStyle(DEEP, 0.24).fillEllipse(c.x, c.y, 2 * r, 2 * r * FLAT, 44);
    g.fillStyle(0xff8a2a, 0.14 + 0.1 * beat).fillEllipse(c.x, c.y, 2 * r, 2 * r * FLAT, 44);
    g.fillStyle(0xffd45c, 0.26).fillEllipse(c.x, c.y, 2 * r * k, 2 * r * FLAT * k, 44);
    g.lineStyle(5.5 * px, 0x1c0a02, 0.55).strokeEllipse(c.x, c.y, 2 * r, 2 * r * FLAT, 44);
    g.lineStyle(2.8 * px, 0xffe27a, 1).strokeEllipse(c.x, c.y, 2 * r, 2 * r * FLAT, 44);
    const y = c.y - 190;
    const size = (0.75 + 0.5 * k) * (1 + 0.06 * beat);
    // Tranh mặt trời cộng sáng nên chìm vào nền cỏ: lót một đĩa tối phía sau.
    this.top.fillStyle(0x2a0f02, 0.62).fillCircle(c.x, y, 54 * size);
    this.top.lineStyle(3 * px, 0xffc23a, 0.9).strokeCircle(c.x, y, 54 * size);
    this.pool.glow(`sunHalo${z.id}`, c.x, y, 200 + 110 * k, 200 + 110 * k, 0xffb63a, 0.45 + 0.3 * beat, 4797);
    this.pool.loop(`sun${z.id}`, 'sunfall', 3, c.x, c.y, r, 4798, 1)?.setOrigin(0.5, 0.275).setPosition(c.x, y).setScale(size);
    this.pool.tag(`sunT${z.id}`, String(Math.max(1, Math.ceil(left / 1000))), c.x, y, 44, '#fff3c4', 4799);
  }

  /** Hố đen: lòng tối, vòng xoáy, các vệt bị hút vào giữa. */
  private vortex(z: TideZone, t: number): void {
    const { g } = this;
    const c = toField(z.x, z.y);
    const r = wideOf(z.r);
    const age = t - z.warnAt;
    const grow = Math.min(1, age / 420);
    g.fillStyle(0x030008, 0.8).fillEllipse(c.x, c.y, 1.9 * r * grow, 1.9 * r * FLAT * grow, 48);
    const f = age < 140 ? 0 : age < 280 ? 1 : 2 + (Math.floor((age - 280) / 76) % 11);
    this.pool.loop(`hole${z.id}`, 'hole', f, c.x, c.y, r * 1.02, 1.55, 1);
    const reach = wideOf(z.pull!.reach);
    const n = this.scene.fx.reduced ? 10 : 24;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + age / 2600;
      const p = (age / 1000 + i * 0.618) % 1;
      const d = reach - (reach - r * 0.5) * p * p;
      const e = Math.min(reach, d + 34 + 60 * p);
      const [x, y] = [Math.cos(a), Math.sin(a) * FLAT];
      g.lineStyle((2 + 2 * p) * this.px, 0xc79bff, 0.75 * Math.sin(p * Math.PI)).lineBetween(c.x + x * d, c.y + y * d, c.x + x * e, c.y + y * e);
    }
  }

  /** Tia nắng từ trời rọi xuống tâm vùng. */
  private sunShaft(z: TideZone, power: number, w: number): void {
    const c = toField(z.x, z.y);
    for (const [k, color, a] of [
      [8, 0xff8a1e, 0.5],
      [4.6, 0xffd45c, 0.75],
      [2, 0xffffff, 1],
    ] as const) this.pool.beam(`ray${z.id}.${k}`, c.x, c.y + 8, w * k, color, Math.min(1, a * power), c.y + 30);
  }

  // ------------------------------------------------------------ vùng đọng

  private linger(z: TideZone, t: number): void {
    if (!z.every || t >= z.endAt) return;
    const { g } = this;
    const c = toField(z.x, z.y);
    const r = wideOf(z.r);
    const age = t - z.hitAt;
    const fade = Math.min(1, age / 260, (z.endAt - t) / 420);
    const beat = 0.5 + 0.5 * Math.sin(t / 160);
    const disc = (color: number, alpha: number, k = 1) => g.fillStyle(color, alpha * fade).fillEllipse(c.x, c.y, 2 * r * k, 2 * r * FLAT * k, 44);
    switch (z.move) {
      case 'sporeField':
        disc(0x16230c, 0.55);
        disc(0x7ab82e, 0.2, 0.9);
        this.rim(z, 0xffb648, fade * (0.55 + 0.3 * beat));
        this.pool.loop(`pool${z.id}`, 'spore', 5 + (Math.floor(age / 118) % 6), c.x, c.y, r, c.y + 2, 0.82 * fade);
        break;
      case 'lavaHammer': {
        // Hai khung đổi qua lại chậm rãi nên thấy đá trôi trên dung nham.
        const w = 2.12 * r * (0.35 + 0.65 * Math.min(1, age / 240));
        this.pool.decal(`poolA${z.id}`, LAVA_POOL, 0, c.x, c.y, w, w * FLAT, fade, 1.5);
        this.pool.decal(`poolB${z.id}`, LAVA_POOL, 1, c.x, c.y, w, w * FLAT, fade * (0.5 - 0.5 * Math.cos(age / 620)), 1.51);
        this.rim(z, 0xff7a2a, 0.6 * fade);
        this.pool.glow(`pool${z.id}`, c.x, c.y - 10, 2.6 * r, 1.6 * r, 0xff6a1e, (0.42 + 0.2 * beat) * fade, 1.52);
        break;
      }
      case 'quicksand':
        disc(0x3a2408, 0.62);
        for (let i = 0; i < 4; i++) {
          // Cát xoáy trôn ốc vào giữa.
          g.lineStyle((4 - i * 0.6) * this.px, i % 2 ? 0xffe2a0 : 0xd29a3a, 0.5 * fade);
          const pts: Pt[] = [];
          for (let j = 0; j <= 16; j++) {
            const a = (j / 16) * 4.4 + (i * Math.PI) / 2 + t / 420;
            const d = r * (0.95 - 0.84 * (j / 16));
            pts.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * FLAT });
          }
          g.strokePoints(pts as Phaser.Math.Vector2[]);
        }
        disc(0x120902, 0.8, 0.18);
        this.rim(z, 0xffd45c, fade * (0.6 + 0.3 * beat));
        this.pool.loop(`pool${z.id}`, 'sandGrasp', 1 + (Math.floor(age / 110) % 3), c.x, c.y, r, 1.55, 0.9 * fade);
        break;
      case 'raBeam':
        disc(0x2a0f02, 0.5, 1.15);
        disc(0xff7a1e, 0.45);
        this.rim(z, 0xffe27a, 0.95);
        this.sunShaft(z, 0.8, r * (0.34 + 0.05 * Math.sin(t / 40)));
        this.pool.loop(`ra${z.id}`, 'sunfall', 5 + (Math.floor(t / 85) % 4), c.x, c.y, r * 1.45, c.y + 31, 1);
        this.pool.glow(`beam${z.id}`, c.x, c.y - 30, 360, 280, 0xffc04a, 0.45 + 0.2 * beat, c.y + 29);
        break;
      case 'blizzardEye':
        fillShape(g, z, 0xbfe9ff, (0.24 + 0.08 * beat) * fade);
        this.rim(z, 0xc9efff, 0.8 * fade);
        for (const [i, s] of (z.safe ?? []).entries()) this.safeRing(`${z.id}.${i}`, s, t);
        this.storm(z, t, fade);
        break;
      default:
        this.rim(z, 0xff6a4a, 0.7 * fade);
    }
  }

  /** Viền của vũng đọng: thấy rõ mép để biết đứng chỗ nào là dính. */
  private rim(z: TideZone, color: number, alpha: number): void {
    const pts = oval(z, z.r) as Phaser.Math.Vector2[];
    this.g.lineStyle(5 * this.px, 0x140206, 0.5 * alpha).strokePoints(pts, true, true);
    this.g.lineStyle(2.4 * this.px, color, alpha).strokePoints(pts, true, true);
  }

  /** Bão tuyết trong vùng, chừa mắt bão quanh Nữ Hoàng. */
  private storm(z: TideZone, t: number, power: number): void {
    const c = toField(z.x, z.y);
    const r = wideOf(z.r);
    const eye = wideOf(z.safe?.[0]?.r ?? 0);
    const n = this.scene.fx.reduced ? 5 : 11;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + t / 3000;
      const d = eye + 110 + (r - eye - 150) * ((i * 0.618) % 1);
      const x = c.x + Math.cos(a) * d;
      const y = c.y + Math.sin(a) * d * FLAT;
      this.pool.loop(`storm${z.id}.${i}`, 'blizzard', 4 + ((Math.floor(t / 84) + i * 2) % 6), x, y, 130, y + 4, 0.8 * power);
    }
    const m = this.scene.fx.reduced ? 14 : 46;
    for (let i = 0; i < m; i++) {
      const v = ((i * 97) % 100) / 100;
      const y = c.y - r * FLAT + 2 * r * FLAT * v;
      const half = r * Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2));
      const x = c.x + half - ((t * (0.9 + (i % 5) * 0.16) + i * 233) % Math.max(60, 2 * half));
      if (Math.hypot(x - c.x, (y - c.y) / FLAT) < eye) continue;
      this.top.lineStyle((1.6 + (i % 3) * 0.7) * this.px, 0xf0fbff, 0.6 * power).lineBetween(x, y - 40, x + 40 + (i % 4) * 16, y - 49);
    }
  }
}
