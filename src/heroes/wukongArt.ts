import { hasOrQueued } from '../battle/loadGuard';
import type Phaser from 'phaser';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING, type AnimDef, type WukongRow } from '../config/wukong';

/**
 * Tranh Tôn Ngộ Không: mỗi bậc một tấm 12 tư thế (4 cột × 3 hàng, ô 320×320), cùng tư thế, cùng cỡ xương và
 * cùng điểm đặt chân, chỉ khác trang phục. Vì vậy đổi khung hay lên bậc không làm thân trôi hay phình ra.
 * Bậc I đến IV do tools/cut_gemini_heroes.py cắt từ assets-src/heroes/gemini, bậc V là celestial.webp.
 */
const CELL = 320;
const FOOT = { x: 144, y: 275 };

export const WUKONG_ROWS: WukongRow[] = ['idle', 'run', 'cloud', 'attack', 'spin', 'ultimate'];

/** Bậc có tranh riêng. */
export const WUKONG_ART_TIERS: number[] = [1, 2, 3, 4, 5];

/** Bậc dùng để vẽ: kẹp vào khoảng có tranh. */
export function wukongArtTier(tier: number): number {
  return Math.min(5, Math.max(1, Number.isFinite(tier) ? Math.round(tier) : 3));
}

export const wukongTexKey = (tier = 3) => `wukong-t${wukongArtTier(tier)}`;
export const frameName = (row: WukongRow, i: number) => `${row}${i}`;

export function wukongSheetPath(tier: number): string {
  const t = wukongArtTier(tier);
  return t === 5 ? 'assets/hero-art/celestial.webp' : `assets/heroes/wukong/sheet_t${t}.webp`;
}

export function hasWukongFrame(frame: string): boolean {
  return frame in POSES;
}

/** Tên 24 khung (giống nhau ở mọi bậc). */
export function allWukongFrames(): string[] {
  return WUKONG_ROWS.flatMap((r) => rowFrames(r));
}

/** Khung động tác ứng với tư thế nào trên tấm (0 đến 11). */
const POSES: Record<string, number> = {
  idle0: 0, idle1: 1, idle2: 2, idle3: 3, run0: 4, run1: 5, run2: 6, run3: 7,
  attack0: 8, attack1: 3, attack2: 9, attack3: 3,
  cloud0: 3, cloud1: 5, cloud2: 8, cloud3: 7,
  spin0: 8, spin1: 4, spin2: 9, spin3: 11,
  ultimate0: 3, ultimate1: 10, ultimate2: 8, ultimate3: 3,
};

// Tách gậy và mây khỏi thân để nhân vật không thu nhỏ theo khung chứa cả hiệu ứng.
export function wukongPose(frame: string, tier: number, elapsed = 0) {
  const { hitAt } = WUKONG_TUNING.dainao;
  const slam = frame === 'ultimate2' && elapsed >= hitAt;
  const index = slam ? (elapsed < hitAt + 390 ? 11 : 3) : POSES[frame] ?? 0;
  return { key: wukongTexKey(tier), index, ox: FOOT.x / CELL, oy: FOOT.y / CELL };
}

/** Nạp tấm tranh cho các bậc cho trước (mặc định mọi bậc). */
export function preloadWukongSheets(scene: Phaser.Scene, tiers: number[] = WUKONG_ART_TIERS): void {
  for (const t of new Set(tiers.map(wukongArtTier))) {
    const key = wukongTexKey(t);
    if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, wukongSheetPath(t), { frameWidth: CELL, frameHeight: CELL });
  }
}

/**
 * Khung đang hiện của một động tác tại thời điểm `t` (ms tính từ lúc bắt đầu). Động tác lặp quay vòng;
 * động tác một lần giữ khung cuối khi đã hết.
 */
export function frameAt(a: AnimDef, t: number): { frame: string; step: number } {
  const total = animDuration(a);
  let u = a.loop ? ((t % total) + total) % total : Math.max(0, Math.min(t, total - 1));
  for (let i = 0; i < a.steps.length; i++) {
    if (u < a.steps[i].ms) return { frame: frameName(a.row, a.steps[i].frame), step: i };
    u -= a.steps[i].ms;
  }
  const last = a.steps.length - 1;
  return { frame: frameName(a.row, a.steps[last].frame), step: last };
}

/** Kế hoạch Cân Đẩu Vân: cất cánh, bay ngồi mây, đáp. Thời gian bay tuỳ quãng đường. */
export interface CloudPlan {
  takeoff: number;
  ride: number;
  land: number;
  total: number;
}

export function cloudPlan(distance: number): CloudPlan {
  const c = WUKONG_TUNING.candau;
  const takeoff = c.takeoff.reduce((s, [, ms]) => s + ms, 0);
  const land = c.land.reduce((s, [, ms]) => s + ms, 0);
  const ride = Math.round(Math.min(c.maxRide, Math.max(c.minRide, (distance / c.speed) * 1000)));
  return { takeoff, ride, land, total: takeoff + ride + land };
}

/** Khung của Cân Đẩu Vân theo kế hoạch. */
export function cloudFrameAt(plan: CloudPlan, t: number): string {
  const c = WUKONG_TUNING.candau;
  if (t < plan.takeoff) {
    let u = t;
    for (const [f, ms] of c.takeoff) {
      if (u < ms) return frameName('cloud', f);
      u -= ms;
    }
  }
  if (t < plan.takeoff + plan.ride) return frameName('cloud', c.rideFrame);
  return frameName('cloud', c.land[0][0]);
}

/** Tiến độ bay (0 đến 1) và độ cao mây tại thời điểm `t`. */
export function cloudFlight(plan: CloudPlan, t: number): { u: number; lift: number } {
  const c = WUKONG_TUNING.candau;
  const r = (t - plan.takeoff) / plan.ride;
  const u = Math.max(0, Math.min(1, r));
  // nhấc mây lên khi cất cánh, hạ xuống khi đáp
  const upT = Math.min(1, Math.max(0, t / plan.takeoff));
  const downT = Math.min(1, Math.max(0, (t - plan.takeoff - plan.ride) / plan.land));
  const lift = c.lift * Math.sin((upT * Math.PI) / 2) * (1 - downT * downT);
  // êm đầu êm cuối, không giật khi bắt đầu hay dừng bay
  const eased = u * u * (3 - 2 * u);
  return { u: eased, lift };
}

/** Các khung một hàng theo thứ tự, dùng cho trình xem. */
export function rowFrames(row: WukongRow): string[] {
  return [0, 1, 2, 3].map((i) => frameName(row, i));
}

export { WUKONG_ANIMS };

/** Trạng thái hiển thị của Ngộ Không: đứng chờ, chạy hoặc đang làm một động tác. */
export type WukongState = 'idle' | 'run' | 'staff' | 'cloud' | 'spin' | 'clone' | 'havoc';

/**
 * Khung đang hiện. `t` là ms tính từ lúc vào trạng thái hiện tại (đứng chờ và chạy cũng tính lại từ 0
 * mỗi lần chuyển sang, nên luôn bắt đầu ở tư thế gốc, không nhảy vào giữa chuỗi).
 */
export function wukongFrameFor(state: WukongState, t: number, plan?: CloudPlan): string {
  switch (state) {
    case 'run':
      return frameAt(WUKONG_ANIMS.run, t).frame;
    case 'staff':
      return frameAt(WUKONG_ANIMS.attack, t).frame;
    case 'spin':
      return frameAt(WUKONG_ANIMS.spin, t).frame;
    case 'clone':
      return frameAt(WUKONG_ANIMS.clone, t).frame;
    case 'havoc':
      return frameAt(WUKONG_ANIMS.havoc, t).frame;
    case 'cloud':
      return plan ? cloudFrameAt(plan, t) : frameName('cloud', WUKONG_TUNING.candau.rideFrame);
    default:
      return frameAt(WUKONG_ANIMS.idle, t).frame;
  }
}
