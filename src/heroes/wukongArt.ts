import { hasOrQueued } from '../battle/loadGuard';
import type Phaser from 'phaser';
import frames from '../config/wukongFrames.json';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING, type AnimDef, type WukongRow } from '../config/wukong';

/**
 * Khung hình Tôn Ngộ Không, do tools/extract_wukong.py cắt từ assets-src/heroes/wukong_tier<bậc>.*.
 * Mỗi bậc một bộ 24 khung cùng bố cục, trong public/assets/heroes/wukong/t<bậc>/. Mọi bậc và mọi khung
 * dùng chung một tỉ lệ. Điểm neo là mặt đất dưới chân, cột neo dùng chung cho cả hàng, nên đổi khung
 * không làm thân trôi ngang.
 *
 * Bậc chưa có tranh dùng bộ của bậc có tranh gần nhất (`wukongArtTier`).
 */

export interface WukongFrameMeta {
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  grounded: boolean;
}

type TierData = { source: string; frames: Record<string, WukongFrameMeta> };
const TIERS = (frames as unknown as { tiers: Record<string, TierData> }).tiers;
const DIR = 'assets/heroes/wukong';

export const WUKONG_ROWS: WukongRow[] = ['idle', 'run', 'cloud', 'attack', 'spin', 'ultimate'];

/** Bậc có tranh chuyển động riêng. */
export const WUKONG_ART_TIERS: number[] = Object.keys(TIERS)
  .map(Number)
  .sort((a, b) => a - b);

export function wukongHasTierArt(tier: number): boolean {
  return WUKONG_ART_TIERS.includes(tier);
}

/** Bậc dùng để vẽ: chính bậc đó nếu có tranh, nếu không thì bậc có tranh gần nhất (ưu tiên bậc thấp hơn). */
export function wukongArtTier(tier: number): number {
  if (wukongHasTierArt(tier)) return tier;
  let best = WUKONG_ART_TIERS[0] ?? 3;
  for (const t of WUKONG_ART_TIERS) if (Math.abs(t - tier) < Math.abs(best - tier)) best = t;
  return best;
}

export const wukongTexKey = (frame: string, tier = 3) => `wukong-t${wukongArtTier(tier)}-${frame}`;
export const frameName = (row: WukongRow, i: number) => `${row}${i}`;

export function wukongFrameMeta(frame: string, tier = 3): WukongFrameMeta {
  const m = TIERS[String(wukongArtTier(tier))]?.frames[frame];
  if (!m) throw new Error(`Thiếu khung Ngộ Không ${frame} bậc ${tier}`);
  return m;
}

export function hasWukongFrame(frame: string, tier = 3): boolean {
  return !!TIERS[String(wukongArtTier(tier))]?.frames[frame];
}

/** Tên 24 khung (giống nhau ở mọi bậc). */
export function allWukongFrames(): string[] {
  return WUKONG_ROWS.flatMap((r) => rowFrames(r));
}

/** Khung cần cho làng: đứng chờ và chạy. */
export function wukongVillageFrames(): string[] {
  return allWukongFrames().filter((f) => f.startsWith('idle') || f.startsWith('run'));
}

/** Nạp khung cho các bậc cho trước (mặc định mọi bậc có tranh). */
export function preloadWukongFrames(scene: Phaser.Scene, list: string[], tiers: number[] = WUKONG_ART_TIERS): void {
  const art = [...new Set(tiers.map(wukongArtTier))];
  for (const t of art) {
    for (const f of list) {
      const key = wukongTexKey(f, t);
      if (!hasOrQueued(scene, key)) scene.load.image(key, `${DIR}/t${t}/${f}.webp`);
    }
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
