import { avatarThrowAt, CHASE_LEGS, chaseAt, KAEL, stormFront, stormSpot } from '../config/kael';
import { restPose, type Hand, type Pose } from './combo';

/**
 * Tư thế các chiêu chạy theo thanh Long Huyết của Kael: Bão Quyền (hình người), Long Thần Truy Kích và Pháp Tướng Quyền (dạng rồng).
 * Dựng từ các khung đấm có sẵn như combo.ts và dragonMoves.ts.
 * Mốc thời gian đọc từ config/kael.ts như mô phỏng. Chỉ có đấm thẳng: chủ game không muốn cào hay móc.
 */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (u: number) => 1 - (1 - u) ** 3;
const easeIn = (u: number) => u * u * u;
const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

const S = KAEL.storm;
const A = KAEL.avatar;
const C = KAEL.chase;

/** Long Thần Truy Kích: hạ người, bứt tốc, mười lần lướt tới đấm rồi lướt đi, trượt lùi nén người, lao xuyên qua đích và đứng quay lưng chờ ám kình nổ. */
export function sampleChase(t: number): Pose {
  const p = restPose();
  const start = CHASE_LEGS[0].at;
  if (t < start) {
    const u = clamp01(t / start), low = easeOut(u);
    p.phase = 'charge';
    p.a = 'idle';
    p.b = 'charge';
    p.blend = clamp01(t / 40);
    p.glow = 0.7 * u;
    p.sy = 1 - 0.13 * low;
    p.sx = 1 + 0.08 * low;
    p.lean = 0.12 * u;
    p.lunge = -12 * low;
    p.tremble = 1.8 * u;
    return p;
  }
  if (t < C.slideAt) {
    // Cú thứ mấy: đang lướt tới thì tính luôn là cú sắp đấm.
    let i = 0;
    while (i + 1 < C.hops && t >= CHASE_LEGS[i + 1].at) i++;
    const d = t - chaseAt(i), hand: Hand = i % 2 ? 'R' : 'L';
    p.phase = 'flurry';
    p.hand = hand;
    p.a = p.b = hand === 'L' ? 'jabL' : 'crossR';
    if (d < 0) {
      // Lướt: thu tay, người đổ về trước và kéo dài theo hướng chạy.
      const u = clamp01(1 + d / CHASE_LEGS[i].ms);
      p.ext = 0.1 + 0.25 * easeIn(u);
      p.lean = 0.24 * Math.sin(u * Math.PI * 0.7 + 0.5);
      p.sx = 1.16 - 0.06 * u;
      p.sy = 0.91 + 0.03 * u;
      return p;
    }
    p.ext = 1;
    p.lunge = lerp(4, 18, easeOut(clamp01(d / 30)));
    p.lean = 0.1;
    p.sx = 1.07;
    p.sy = 0.97;
    p.flash = 1 - clamp01(d / 55);
    return p;
  }
  p.hand = 'R';
  if (t < C.dashAt) {
    const u = clamp01((t - C.slideAt) / (C.dashAt - C.slideAt)), low = easeOut(clamp01(u * 2.2));
    p.phase = 'charge';
    p.a = p.b = 'charge';
    p.glow = 0.4 + 0.6 * u;
    p.sy = 1 - 0.13 * low;
    p.sx = 1 + 0.07 * low;
    p.lean = -0.14 * low;
    p.lunge = -14 * low;
    p.tremble = u > 0.3 && u < 0.85 ? 2 : 0;
    return p;
  }
  const hold = C.burstAt + 60;
  if (t < hold) {
    const u = easeOut(clamp01((t - C.dashAt) / (C.lastAt - C.dashAt))), since = t - C.lastAt;
    p.phase = 'finisher';
    p.a = p.b = 'finisher';
    p.ext = Math.max(0.4, u);
    p.glow = since < 0 ? 1 : 0;
    p.lunge = lerp(-14, 24, u);
    p.lean = lerp(-0.14, 0.16, u);
    p.sx = lerp(1.07, 1.16, u);
    p.sy = lerp(0.87, 0.95, u);
    p.flash = since >= 0 ? 1 - clamp01(since / 110) : 0;
    p.frozen = t >= C.dashEnd;
    return p;
  }
  const u = clamp01((t - hold) / (C.duration - hold));
  p.phase = 'recover';
  p.a = 'finisher';
  p.b = 'idle';
  p.blend = easeInOut(u);
  p.lunge = lerp(24, 0, easeInOut(u));
  p.lean = lerp(0.16, 0, u);
  p.sx = lerp(1.16, 1, u);
  p.sy = lerp(0.95, 1, u);
  return p;
}

/** Lúc nào và trong bao lâu (ms) Kael lướt giữa hai chỗ đứng của Bão Quyền: lần đầu lao từ xa nên dài hơn. */
const STORM_DASH = [
  ...Array.from({ length: S.hits }, (_, i) => ({ at: S.from + i * S.gap, travel: i ? S.travel : S.travel * 2 })),
  { at: S.coilAt, travel: S.travel },
  { at: S.lastAt, travel: S.travel },
] as const;

/** Bão Quyền: hít một hơi, lao đi, tám lần lướt và đấm, đứng lại nén người, rồi một cú đấm thẳng dồn cả thân. */
export function sampleStorm(t: number): Pose {
  const p = restPose();
  const first = STORM_DASH[0].at - STORM_DASH[0].travel;
  const launch = S.lastAt - S.travel;
  if (t < first) {
    const u = clamp01(t / first);
    p.phase = 'charge';
    p.a = 'idle';
    p.b = 'charge';
    p.blend = clamp01(t / 50);
    p.glow = 0.5 * u;
    p.sy = 1 - 0.1 * easeOut(u);
    p.sx = 1 + 0.06 * easeOut(u);
    p.lean = 0.1 * u;
    p.lunge = -8 * u;
    p.tremble = 1.6 * u;
    return p;
  }
  if (t < S.coilAt) {
    // Đang ở quãng lướt nào, hay đang đứng đấm.
    const i = STORM_DASH.findIndex((d) => t < d.at);
    const next = STORM_DASH[i];
    const k = Math.min(S.hits - 1, t < next.at - next.travel ? i - 1 : i);
    const hand: Hand = k % 2 ? 'R' : 'L';
    p.hand = hand;
    p.a = p.b = hand === 'L' ? 'jabL' : 'crossR';
    p.phase = 'flurry';
    if (t >= next.at - next.travel) {
      // Lướt: thu tay, người kéo dài theo hướng lao. Chớm duỗi tay ngay trước khi tới nơi.
      const u = clamp01((t - next.at + next.travel) / next.travel);
      const back = i === S.hits;
      p.ext = back ? 0 : 0.2 + 0.5 * easeIn(u);
      p.lean = (back ? -0.12 : 0.2) * Math.sin(u * Math.PI * 0.8 + 0.3);
      p.sx = 1.12 - 0.06 * u;
      p.sy = 0.93;
      return p;
    }
    const d = t - (S.from + k * S.gap);
    p.ext = 1;
    p.lunge = lerp(4, 15, easeOut(clamp01(d / 30)));
    p.lean = 0.09;
    p.sx = 1.06;
    p.sy = 0.97;
    p.flash = 1 - clamp01(d / 55);
    return p;
  }
  if (t < launch) {
    // Nén: hạ người, tay phải thu về hông. Run ở quãng giữa rồi nín hẳn ngay trước cú đấm.
    const u = clamp01((t - S.coilAt) / (launch - S.coilAt)), low = easeOut(clamp01(u * 2.5));
    p.phase = 'charge';
    p.a = p.b = 'charge';
    p.hand = 'R';
    p.glow = 0.35 + 0.65 * u;
    p.sy = 1 - 0.13 * low;
    p.sx = 1 + 0.08 * low;
    p.lean = -0.08 * low;
    p.lunge = -12 * low;
    p.tremble = u > 0.2 && u < 0.75 ? 2 : 0;
    return p;
  }
  p.hand = 'R';
  if (t < S.lastAt + 170) {
    const u = easeOut(clamp01((t - launch) / S.travel)), since = t - S.lastAt;
    p.phase = 'finisher';
    p.a = p.b = 'finisher';
    p.ext = Math.max(0.4, u);
    p.glow = since < 0 ? 1 : 0;
    p.lunge = lerp(-12, 26, u);
    p.lean = lerp(-0.08, 0.13, u);
    p.sx = lerp(1.08, 1.12, u);
    p.sy = lerp(0.87, 0.96, u);
    p.flash = since >= 0 ? 1 - clamp01(since / 170) : 0;
    p.frozen = since >= 0 && since < 110;
    return p;
  }
  const u = clamp01((t - S.lastAt - 170) / (S.duration - S.lastAt - 170));
  p.phase = 'recover';
  p.a = 'finisher';
  p.b = 'idle';
  p.blend = easeInOut(u);
  p.lunge = lerp(26, 0, easeInOut(u));
  p.lean = lerp(0.13, 0, u);
  p.sx = lerp(1.12, 1, u);
  p.sy = lerp(0.96, 1, u);
  return p;
}

type Spot = { x: number; y: number };

/**
 * Chỗ đứng trong Bão Quyền ở mốc `t`, cho tướng mà mô phỏng chỉ dời một lần (Phó tướng, tướng địch trên sân làng).
 * `from`: chỗ đứng lúc ra chiêu. `prey`: chỗ của đích. `end`: chỗ mô phỏng đặt tướng. Trả về cả hướng mặt.
 */
export function stormPath(t: number, from: Spot, prey: Spot, end: Spot): Spot & { facing: 1 | -1 } {
  const side: 1 | -1 = from.x < prey.x ? -1 : 1;
  const stop = (i: number): Spot => (i < 0 ? from : i < S.hits ? stormSpot(prey, i, side) : i === S.hits ? stormFront(prey, side, 0, 58) : end);
  let i = 0;
  while (i < STORM_DASH.length && t >= STORM_DASH[i].at) i++;
  const d = STORM_DASH[i];
  const u = d ? easeInOut(clamp01((t - d.at + d.travel) / d.travel)) : 1;
  const a = stop(i - 1);
  const b = d ? stop(i) : end;
  const at = { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) };
  // Vừa rời chỗ cũ là quay mặt ngay về phía đích, nhìn từ chỗ sắp tới.
  const look = u > 0 ? b : a;
  return { ...at, facing: prey.x >= look.x ? 1 : -1 };
}

/** Kael ở cao bao nhiêu trong Pháp Tướng Quyền, 0 là dưới đất, 1 là ngang ngực pháp tướng. */
export function avatarRise(t: number): number {
  if (t <= A.leapAt || t >= A.blastAt) return 0;
  if (t < A.leapEnd) return easeOut((t - A.leapAt) / (A.leapEnd - A.leapAt));
  if (t < A.diveAt) return 1 + 0.03 * Math.sin((t - A.leapEnd) / 130) + 0.16 * easeInOut(clamp01((t - A.mergeAt) / (A.diveAt - A.mergeAt)));
  return 1.16 * (1 - easeIn((t - A.diveAt) / (A.blastAt - A.diveAt)));
}

/** Độ cao (px) của Kael cao `h` px ở mốc `t` của Pháp Tướng Quyền. */
export const avatarLift = (t: number, h: number): number => avatarRise(t) * h * 0.75;

/** Pháp tướng (và Kael theo nó) đang vung nắm đấm thứ mấy, bằng tay nào, và đã duỗi được bao nhiêu. Trước và sau cơn mưa đấm thì trả null. */
export function avatarPunch(t: number, fists: number): { i: number; hand: Hand; ext: number } | null {
  const gap = A.rainMs / fists;
  // Tay duỗi hết đúng lúc nắm đấm rời đi.
  const lead = Math.min(70, gap * 0.7);
  if (t < A.rainAt - lead || t > A.rainAt + A.rainMs + 60) return null;
  let i = 0;
  while (i < fists - 1 && t >= avatarThrowAt(i + 1, fists) - lead) i++;
  const d = t - avatarThrowAt(i, fists);
  return { i, hand: i % 2 ? 'R' : 'L', ext: d < 0 ? easeOut(1 + d / lead) : 1 - 0.25 * clamp01(d / gap) };
}

/** Pháp Tướng Quyền: nhún người, bật lên, đấm luân phiên hai tay theo pháp tướng, thu quyền khi nó nhập vào, rồi lao xuống nắm đấm đi trước. */
export function sampleAvatar(t: number, fists: number = A.base): Pose {
  const p = restPose();
  p.hand = 'R';
  if (t < A.leapAt) {
    const u = clamp01(t / A.leapAt);
    p.phase = 'charge';
    p.a = 'idle';
    p.b = 'charge';
    p.blend = clamp01(t / 50);
    p.glow = 0.5 * u;
    p.sy = 1 - 0.15 * easeOut(u);
    p.sx = 1 + 0.09 * easeOut(u);
    p.tremble = 1.8 * u;
    return p;
  }
  const punch = avatarPunch(t, fists);
  if (punch) {
    p.hand = punch.hand;
    p.a = p.b = punch.hand === 'L' ? 'jabL' : 'crossR';
    p.phase = 'flurry';
    p.ext = punch.ext;
    p.lunge = 12 * punch.ext;
    p.lean = 0.06 + 0.08 * punch.ext;
    p.sx = 1 + 0.05 * punch.ext;
    p.sy = 1.02 - 0.04 * punch.ext;
    p.flash = punch.ext > 0.95 ? 0.6 : 0;
    return p;
  }
  if (t < A.diveAt) {
    // Bật lên rồi chờ pháp tướng hiện ra; sau cơn mưa đấm thì thu quyền để nó nhập vào người.
    const rise = clamp01((t - A.leapAt) / (A.leapEnd - A.leapAt)), merge = clamp01((t - A.mergeAt) / (A.diveAt - A.mergeAt));
    p.phase = 'charge';
    p.a = p.b = 'charge';
    p.glow = t < A.mergeAt ? 0.5 : 0.5 + 0.5 * merge;
    p.sy = t < A.leapEnd ? lerp(1.16, 1, rise) : 1 - 0.07 * easeOut(merge);
    p.sx = t < A.leapEnd ? lerp(0.9, 1, rise) : 1 + 0.05 * easeOut(merge);
    p.lean = -0.1 * easeOut(merge);
    p.tremble = merge > 0.15 && merge < 0.8 ? 2.2 : 0;
    return p;
  }
  p.a = p.b = 'finisher';
  if (t < A.blastAt + 150) {
    const u = easeOut(clamp01((t - A.diveAt) / 70)), down = t >= A.blastAt;
    p.phase = 'finisher';
    p.ext = 1;
    p.glow = down ? 0 : 1;
    // Lao chúi: nắm đấm và đầu đi trước. Chạm đất thì khuỵu xuống, tay còn cắm ở đó.
    p.lean = down ? 0.3 : lerp(-0.1, 0.72, u);
    p.sx = down ? 1.1 : 1.14;
    p.sy = down ? 0.8 : 1;
    p.lunge = down ? 16 : 20 * u;
    p.flash = down ? 1 - (t - A.blastAt) / 150 : 0;
    p.frozen = down && t < A.blastAt + 110;
    return p;
  }
  const u = clamp01((t - A.blastAt - 150) / (A.duration - A.blastAt - 150));
  p.phase = 'recover';
  p.b = 'idle';
  p.blend = easeInOut(u);
  p.lean = lerp(0.3, 0, easeInOut(u));
  p.lunge = lerp(16, 0, easeInOut(u));
  p.sx = lerp(1.1, 1, u);
  p.sy = lerp(0.8, 1, easeOut(u));
  return p;
}
