/** Đạn của tháp canh trong trận Đánh làng: tên, đạn pháo, đá ném, băng, nỏ và sét. Đạn bay đúng bằng thời gian trong mô phỏng. */
import type Phaser from 'phaser';
import { STEP_X, STEP_Y } from '../../battle/assault/grid';
import type { RaidEvent } from '../../battle/assault/types';
import { TOWERS, type TowerId } from '../../config/towers';

type ShotEvent = Extract<RaidEvent, { type: 'shot' }>;
type LandEvent = Extract<RaidEvent, { type: 'land' }>;

interface Shot extends ShotEvent {
  fromY: number;
  /** Số ngẫu nhiên riêng của phát bắn, để tia sét không giống nhau. */
  seed: number;
}

/** Miệng nòng cao bằng chừng này phần chiều cao công trình tính từ nền lên. */
const MUZZLE: Partial<Record<TowerId, number>> = { archertower: 0.86, cannon: 0.52, mortar: 0.6, frosttower: 0.84, ballista: 0.72, thundertower: 0.93 };
/** Đạn trúng ngang ngực người. */
const CHEST = 42;
/** Tia sét còn sáng thêm chừng này ms sau khi chạm. */
const SPARK_LINGER = 130;
/** Vết nổ nhỏ ở chỗ đạn chạm. */
const HIT_MS = 190;
const HIT_LOOK: Partial<Record<TowerId, { color: number; r: number }>> = {
  archertower: { color: 0xffe9b0, r: 17 },
  cannon: { color: 0xffb066, r: 30 },
  ballista: { color: 0xffd38a, r: 36 },
  frosttower: { color: 0x9fe8ff, r: 30 },
  thundertower: { color: 0xbfe4ff, r: 32 },
};

/** Nửa bề ngang và nửa bề cao trên màn của một vòng tròn bán kính `r` ô trên mặt đất nghiêng. */
export const groundEllipse = (r: number): { w: number; h: number } => ({ w: r * Math.SQRT2 * STEP_X * 2, h: r * Math.SQRT2 * STEP_Y * 2 });

export class ShotView {
  private list: Shot[] = [];
  private hits: LandEvent[] = [];
  private g: Phaser.GameObjects.Graphics;
  private ground: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(4690);
    this.ground = scene.add.graphics().setDepth(1);
  }

  /** `top`: mép trên của tháp trên sân. */
  add(ev: ShotEvent, top: number): void {
    this.list.push({ ...ev, fromY: ev.y - (ev.y - top) * (MUZZLE[ev.tower] ?? 0.7), seed: Math.random() * 1000 });
  }

  /** Đạn chạm đích: một vết loé nhỏ, vẽ chung một lớp cho nhẹ vì cả chục tháp bắn liên tục. */
  land(ev: LandEvent): void {
    if (HIT_LOOK[ev.tower]) this.hits.push(ev);
  }

  update(t: number): void {
    const { g, ground } = this;
    g.clear();
    ground.clear();
    this.hits = this.hits.filter((h) => t - h.t < HIT_MS);
    for (const h of this.hits) {
      const { color, r } = HIT_LOOK[h.tower]!;
      const p = Math.max(0, (t - h.t) / HIT_MS);
      const a = 1 - p;
      if (h.splash) {
        // Băng và sét nổ lan: vòng sáng trải trên mặt đất đúng bằng vùng trúng đòn.
        const e = groundEllipse(h.splash);
        const k = 0.45 + 0.55 * p;
        ground.fillStyle(color, 0.24 * a).fillEllipse(h.x, h.y, e.w * k, e.h * k);
        ground.lineStyle(4, color, 0.85 * a).strokeEllipse(h.x, h.y, e.w * k, e.h * k);
      }
      const y = h.y - (h.splash ? 20 : CHEST);
      g.fillStyle(0xffffff, 0.75 * a).fillCircle(h.x, y, r * 0.42 * (1 - p * 0.6));
      g.lineStyle(3.5, color, a);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + h.t;
        const from = r * (0.35 + 0.5 * p);
        const to = r * (0.6 + 0.75 * p);
        g.lineBetween(h.x + Math.cos(ang) * from, y + Math.sin(ang) * from, h.x + Math.cos(ang) * to, y + Math.sin(ang) * to);
      }
    }
    this.list = this.list.filter((s) => t - s.t < s.flightMs + (s.tower === 'thundertower' ? SPARK_LINGER : 0));
    for (const s of this.list) {
      const p = Math.max(0, Math.min(1, (t - s.t) / s.flightMs));
      const splash = TOWERS[s.tower].splash;
      const toY = splash ? s.toY - 6 : s.toY - CHEST;
      const lift = s.tower === 'mortar' ? 420 : s.tower === 'cannon' ? 16 : s.tower === 'archertower' ? 26 : 0;
      const x = s.x + (s.toX - s.x) * p;
      const y = s.fromY + (toY - s.fromY) * p - Math.sin(p * Math.PI) * lift;
      const ang = Math.atan2(toY - s.fromY - Math.cos(p * Math.PI) * lift * Math.PI, s.toX - s.x);
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      switch (s.tower) {
        case 'archertower':
          g.lineStyle(3.5, 0xfff1c4, 0.95).lineBetween(x - cos * 30, y - sin * 30, x, y);
          g.fillStyle(0xffd86b, 1).fillCircle(x, y, 3.4);
          break;
        case 'ballista':
          g.lineStyle(9, 0xffc46a, 0.32).lineBetween(x - cos * 120, y - sin * 120, x, y);
          g.lineStyle(6, 0x8a5a2b, 1).lineBetween(x - cos * 66, y - sin * 66, x, y);
          g.fillStyle(0xe8eef5, 1).fillTriangle(x + cos * 18, y + sin * 18, x - sin * 9, y + cos * 9, x + sin * 9, y - cos * 9);
          break;
        case 'cannon':
          g.fillStyle(0xffa24a, 0.35).fillCircle(x - cos * 16, y - sin * 16, 11);
          g.fillStyle(0x20222c, 1).fillCircle(x, y, 13);
          g.fillStyle(0x7d8698, 0.9).fillCircle(x - 4, y - 5, 4);
          break;
        case 'mortar': {
          // Vòng báo chỗ đá sắp rơi: thấy mà tránh.
          const e = groundEllipse(splash!);
          ground.fillStyle(0xff5a3a, 0.08 + 0.16 * p).fillEllipse(s.toX, s.toY, e.w * p, e.h * p);
          ground.lineStyle(3, 0xffb38a, 0.35 + 0.45 * p).strokeEllipse(s.toX, s.toY, e.w, e.h);
          g.fillStyle(0x3b332c, 1).fillCircle(x, y, 19);
          g.fillStyle(0xa3968a, 1).fillCircle(x - 3, y - 4, 14);
          g.fillStyle(0xcfc4b6, 0.8).fillCircle(x - 7, y - 8, 5);
          break;
        }
        case 'frosttower':
          g.fillStyle(0x8fe4ff, 0.25).fillCircle(x - cos * 20, y - sin * 20, 12).fillCircle(x - cos * 10, y - sin * 10, 15);
          g.fillStyle(0xe9fbff, 0.95).fillCircle(x, y, 9);
          break;
        case 'thundertower':
          this.bolt(s, t, toY);
          break;
        default:
          break;
      }
    }
  }

  /** Tia sét gãy khúc, đổi dáng vài lần trong lúc còn sáng. */
  private bolt(s: Shot, t: number, toY: number): void {
    const age = t - s.t;
    const fade = Math.max(0, 1 - age / (s.flightMs + SPARK_LINGER));
    const flick = Math.floor(age / 45);
    const steps = 7;
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const k = i / steps;
      const r = Math.sin((s.seed + i * 12.9898 + flick * 78.233) * 43.17);
      const amp = i === 0 || i === steps ? 0 : 34;
      return { x: s.x + (s.toX - s.x) * k + r * amp, y: s.fromY + (toY - s.fromY) * k + r * amp * 0.5 };
    });
    for (const [w, c, a] of [[15, 0x5aa6ff, 0.28], [7, 0x9fdcff, 0.7], [3, 0xffffff, 1]] as const) {
      this.g.lineStyle(w, c, a * fade);
      this.g.beginPath().moveTo(pts[0].x, pts[0].y);
      for (const p of pts.slice(1)) this.g.lineTo(p.x, p.y);
      this.g.strokePath();
    }
  }
}
