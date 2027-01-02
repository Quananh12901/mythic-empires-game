/**
 * Người vừa gục bị hất bay: bay theo hướng đòn đánh, xoay trên không, rơi xuống tung bụi, trượt thêm một đoạn rồi tan.
 * Con nhỏ bay xa và lộn cả vòng, con to chỉ ngã nặng xuống. Chỉ là hình: mô phỏng đã tính người đó gục từ lúc trúng đòn.
 */
import type { ArmyRenderer } from '../../battle/ArmyRenderer';
import type { DefenseUnit } from '../../battle/DefenseSim';
import type { FightFx } from '../../battle/FightFx';
import type { SheetRig } from '../../battle/SheetRig';
import { clamp01, easeOut, smoke } from '../../battle/vfx/kit';
import type { ForestUnitId } from '../../config/forest';
import { beastHeight, type BeastView } from './beastView';

export interface Toss {
  /** Hướng bay trên màn hình, dài 1. */
  dx: number;
  dy: number;
  /** Lực của cú hạ: 1 là đòn của tướng, dưới 1 là đòn của lính. */
  force: number;
}

/** Cú văng đổi theo cỡ người, từ con nhỏ nhất (bọ hung) tới con to nhất (golem): bay xa, bay cao chừng này px. */
const SMALL = { h: 68, far: 250, high: 118 };
const BIG = { h: 178, far: 54, high: 7 };
/** Người đi hai chân ngã nằm ngang; thú và bọ bò bốn chân thì ngã ngửa, chân chổng lên trời. */
const LIE = 1.48;
const BELLY_UP = Math.PI;
const CRAWLS = new Set<ForestUnitId>(['wolf', 'alphaWolf', 'snowWolf', 'salamander', 'scarab', 'scorpion']);
/** Nằm ngang thì thân hạ xuống sát đất thêm chừng này phần chiều cao. */
const SINK = 0.25;
/** Chạm đất rồi còn trượt thêm chừng này (ms), sau đó tan trong chừng này. */
const SLIDE_MS = 240;
const FADE_MS = 300;
/** Nhiều hơn chừng này thì người mới gục tan tại chỗ như thường, cho nhẹ máy. */
const MAX = 26;
/** Lính cao chừng này (px), tính từ chân. */
const TROOP_H = 88;

interface Body {
  /** Vẽ xác ở (x, y) mặt đất, cao `lift`, xoay `spin`, tan `fade`. */
  draw: (x: number, y: number, lift: number, spin: number, fade: number, age: number) => void;
  drop: () => void;
  at: number;
  x: number;
  y: number;
  far: number;
  high: number;
  ms: number;
  spin: number;
  dx: number;
  dy: number;
  h: number;
  /** Góc nằm khi đã chạm đất. */
  lie: number;
  landed: boolean;
}

type Art = Pick<Body, 'draw' | 'drop' | 'h' | 'lie'>;

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

export class Flings {
  private list: Body[] = [];

  /** `dust`: màu bụi của mặt đất đang đánh. */
  constructor(
    private readonly fx: FightFx,
    private readonly dust: number,
  ) {}

  /** Hất một người vừa gục. Trả về false khi không có hình để hất (chưa có tranh, đang quá đông, bật Giảm hiệu ứng). */
  toss(u: DefenseUnit, t: Toss, now: number, beasts: BeastView | null, army: ArmyRenderer): boolean {
    if (this.fx.reduced || this.list.length >= MAX) return false;
    const body = u.beast ? this.beast(u, u.beast, beasts) : this.troop(u, army);
    if (!body) return false;
    const k = clamp01((body.h - SMALL.h) / (BIG.h - SMALL.h));
    const luck = 0.72 + Math.random() * 0.56;
    const high = mix(SMALL.high, BIG.high, k) * t.force * luck;
    this.list.push({
      ...body,
      at: now,
      x: u.x,
      y: u.y,
      far: mix(SMALL.far, BIG.far, k) * t.force * luck,
      high,
      ms: 300 + high * 2.1,
      // Người nhỏ trúng đòn mạnh thì lộn thêm cả vòng rồi mới nằm xuống.
      spin: (body.lie + (t.force < 0.8 || k > 0.55 ? 0 : Math.PI * 2)) * (t.dx < 0 ? -1 : 1),
      dx: t.dx,
      dy: t.dy,
      landed: false,
    });
    return true;
  }

  private beast(u: DefenseUnit, id: ForestUnitId, beasts: BeastView | null): Art | null {
    const rig: SheetRig | null | undefined = beasts?.release(u.id);
    if (!rig) return null;
    const { facing } = u;
    return {
      h: beastHeight(id),
      lie: CRAWLS.has(id) ? BELLY_UP : LIE,
      draw: (x, y, lift, spin, fade, age) => rig.update({ x, y, facing, time: 0, moving: false, alive: false, attackT: -1, skill: null, hurtAge: 1e9, spawnT: 1e9, deadT: age, knock: 0, thrown: { lift, spin, fade } }),
      drop: () => rig.destroy(),
    };
  }

  private troop(u: DefenseUnit, army: ArmyRenderer): Art | null {
    const got = army.release(u.id);
    if (!got) return null;
    const { sprite, shadow } = got;
    const mid = TROOP_H * 0.45;
    return {
      h: TROOP_H,
      lie: LIE,
      draw: (x, y, lift, spin, fade) => {
        sprite.setPosition(x - Math.sin(spin) * mid, y - lift + (Math.cos(spin) - 1) * mid).setRotation(spin).setDepth(y + 0.2).setAlpha(1 - fade);
        shadow.setPosition(x, y + 2).setDepth(y - 0.8).setAlpha(0.48 * (1 - fade) * (1 - Math.min(0.6, lift / 240)));
      },
      drop: () => {
        sprite.destroy();
        shadow.destroy();
      },
    };
  }

  update(now: number): void {
    if (!this.list.length) return;
    this.list = this.list.filter((b) => {
      const age = Math.max(0, now - b.at);
      const fly = Math.min(1, age / b.ms);
      const slide = clamp01((age - b.ms) / SLIDE_MS);
      const gone = clamp01((age - b.ms - SLIDE_MS * 0.5) / FADE_MS);
      if (gone >= 1) {
        b.drop();
        return false;
      }
      const d = b.far * (fly * 0.86 + easeOut(slide) * 0.14);
      const spin = b.spin * (1 - (1 - fly) ** 1.5);
      b.draw(b.x + b.dx * d, b.y + b.dy * d, 4 * b.high * fly * (1 - fly) - b.h * SINK * Math.abs(Math.sin(spin)) * fly ** 2, spin, gone, age);
      if (!b.landed && fly >= 1) {
        b.landed = true;
        smoke(this.fx, b.x + b.dx * d, b.y + b.dy * d + 2, 2, b.h * 0.85, this.dust, { spread: b.h * 0.3, rise: 16, life: 480, alpha: 0.5, depth: b.y + b.dy * d + 1 });
      }
      return true;
    });
  }

  destroy(): void {
    for (const b of this.list) b.drop();
    this.list = [];
  }
}

/** Hướng hất: từ kẻ đánh tới người gục, lệch ngẫu nhiên một chút để cả đám không bay song song. */
export function away(from: { x: number; y: number } | null, at: { x: number; y: number }, facing: 1 | -1): { dx: number; dy: number } {
  const a = (from && (from.x !== at.x || from.y !== at.y) ? Math.atan2((at.y - from.y) * 1.25, at.x - from.x) : facing > 0 ? Math.PI : 0) + (Math.random() - 0.5) * 1.1;
  return { dx: Math.cos(a), dy: Math.sin(a) * 0.6 };
}

