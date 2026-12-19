import { MEGUMI_TUNING } from '../config/megumi';

/**
 * Đòn 3 của Mahoraga: đấm liên hoàn hai tay luân phiên, mỗi cú một nhịp riêng và nhanh dần như chuỗi đấm của Kael.
 * Logic thuần: hai trận lấy thời điểm trúng, bộ vẽ lấy tư thế, nên hình và sát thương luôn khớp nhau.
 */

export interface FlurryHit {
  hand: 'L' | 'R';
  start: number;
  at: number;
  end: number;
}

const CFG = MEGUMI_TUNING.mahoragaCombo;

export const MAHORAGA_FLURRY: readonly FlurryHit[] = (() => {
  let t = CFG.flurryWindup;
  return CFG.flurrySlots.map((slot, i) => {
    // Đòn 1 tay phải, đòn 2 tay trái, nên chuỗi này mở bằng tay phải.
    const hit: FlurryHit = { hand: i % 2 ? 'L' : 'R', start: t, at: Math.round(t + slot * 0.45), end: t + slot };
    t += slot;
    return hit;
  });
})();

export const MAHORAGA_FLURRY_MS = MAHORAGA_FLURRY[MAHORAGA_FLURRY.length - 1].end + CFG.flurryRecover;

export interface FlurryPose {
  /** Khung trong tấm `mahoraga_combo`: 0..3 tay phải, 4..7 tay trái, 11 thu thế. */
  frame: number;
  /** Độ duỗi tay, 0 thu về, 1 duỗi hết. */
  ext: number;
}

/** Tư thế tại `ms` kể từ đầu đòn: co tay, phóng, chạm, rút về rồi mới đổi sang tay kia. */
export function sampleMahoragaFlurry(ms: number): FlurryPose {
  const hit = MAHORAGA_FLURRY.find((h) => ms < h.end);
  if (!hit) return { frame: 11, ext: 0 };
  if (ms < hit.start) return { frame: 0, ext: 0 };
  const right = hit.hand === 'R';
  const guard = right ? 0 : 7;
  if (ms < hit.at) {
    const u = (ms - hit.start) / (hit.at - hit.start);
    const ext = 1 - Math.pow(1 - u, 3);
    return { frame: u < 0.4 ? guard : right ? 1 : 5, ext };
  }
  const v = (ms - hit.at) / (hit.end - hit.at);
  return { frame: v < 0.7 ? (right ? 2 : 6) : guard, ext: 1 - v * v };
}
