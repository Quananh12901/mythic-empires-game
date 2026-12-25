import { SKILL_TUNING } from '../config/heroes';
import { restPose, type Hand, type Pose } from './combo';

/**
 * Tư thế các chiêu dạng rồng của Kael. Dựng từ các khung có sẵn của tấm motionDragon
 * (punch0 thu quyền, punch1 tay trái, crossRm tay phải, punch3 thủ thế) bằng độ duỗi, nghiêng và co giãn,
 * giống cách combo.ts dựng Bách Liệt Quyền. Mốc thời gian đọc từ SKILL_TUNING như mô phỏng.
 */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutExpo = (u: number) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * u));
const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Mốc trúng (ms) và hệ số sát thương từng cú của Cuồng Long Loạn Vũ. Cú cuối tách ra sau một nhịp khựng. */
export function rampageBeats(): { at: number; mult: number }[] {
  const c = SKILL_TUNING.cuonglong;
  return Array.from({ length: c.hits }, (_, i) => (i === c.hits - 1 ? { at: c.finalAt, mult: c.finalMult } : { at: c.firstAt + i * c.gap, mult: c.mult }));
}

/** Bá Long Trảo Quyền, cú thứ 4: hạ thấp người thu quyền rồi dồn cả thân đấm thẳng tay phải. */
export function sampleUppercut(t: number): Pose {
  const c = SKILL_TUNING.balongtrao;
  const p = restPose();
  p.hand = 'R';
  const wind = c.hitAt - 70;
  if (t < wind) {
    const u = clamp01(t / wind);
    p.phase = 'charge';
    p.a = 'idle';
    p.b = 'charge';
    p.blend = clamp01(t / 60);
    p.sy = 1 - 0.07 * u;
    p.sx = 1 + 0.04 * u;
    p.lean = 0.08 * u;
    p.lunge = -4 * u;
    p.glow = 0.4 * u;
  } else if (t < c.hitAt + 110) {
    const u = clamp01((t - wind) / 70);
    p.phase = 'finisher';
    p.a = 'crossR';
    p.b = 'crossR';
    p.ext = easeOutExpo(u);
    p.sy = lerp(0.93, 0.97, easeOutExpo(u));
    p.sx = lerp(1.04, 1.07, u);
    p.lean = lerp(0.08, 0.1, easeOutExpo(u));
    p.lunge = lerp(-4, 24, easeOutExpo(u));
    p.flash = t >= c.hitAt ? 1 - (t - c.hitAt) / 110 : 0;
    p.frozen = t >= c.hitAt && t < c.hitAt + 60;
  } else {
    const u = clamp01((t - c.hitAt - 110) / Math.max(1, c.duration - c.hitAt - 110));
    p.phase = 'recover';
    p.a = 'crossR';
    p.b = 'idle';
    p.blend = easeInOut(u);
    p.lean = lerp(0.1, 0, u);
    p.lunge = lerp(24, 0, u);
    p.sy = lerp(0.97, 1, u);
  }
  return p;
}

/** Cuồng Long Loạn Vũ: đấm hai tay luân phiên, thu quyền khựng lại tụ lực, rồi dồn cả thân vào cú cuối. */
export function sampleRampage(t: number): Pose {
  const c = SKILL_TUNING.cuonglong;
  const p = restPose();
  const last = c.firstAt + (c.hits - 2) * c.gap;
  const strikeAt = c.finalAt - 60, held = c.finalAt + 230;
  if (t > last + 130 && t < strikeAt) {
    // Khựng: hạ người, tay phải thu về hông, sáng dần. Rung nhẹ ở nửa sau rồi nín hẳn ngay trước cú đấm.
    const u = clamp01((t - last - 130) / (strikeAt - last - 130)), settle = easeOutExpo(clamp01(u * 2));
    p.phase = 'charge';
    p.a = 'idle';
    p.b = 'charge';
    p.blend = settle;
    p.hand = 'R';
    p.glow = 0.3 + 0.7 * u;
    p.sy = 1 - 0.08 * settle;
    p.sx = 1 + 0.05 * settle;
    p.lean = -0.05 * settle;
    p.lunge = -14 * settle;
    p.tremble = u > 0.35 && u < 0.85 ? 1.8 : 0;
    return p;
  }
  if (t >= strikeAt && t < held) {
    const u = easeOutExpo(clamp01((t - strikeAt) / 60));
    p.phase = 'finisher';
    p.a = 'crossR';
    p.b = 'crossR';
    p.hand = 'R';
    p.ext = u;
    p.sx = lerp(1.05, 1.1, u);
    p.sy = lerp(0.92, 0.96, u);
    p.lean = lerp(-0.05, 0.12, u);
    p.lunge = lerp(-14, 34, u);
    p.flash = t >= c.finalAt ? 1 - clamp01((t - c.finalAt) / 160) : 0;
    p.frozen = t >= c.finalAt && t < c.finalAt + 130;
    return p;
  }
  if (t >= held) {
    const u = clamp01((t - held) / Math.max(1, c.duration - held));
    p.phase = 'recover';
    p.a = 'crossR';
    p.b = 'idle';
    p.blend = easeInOut(u);
    p.lean = lerp(0.12, 0, u);
    p.lunge = lerp(34, 0, u);
    return p;
  }
  // Nhịp gần nhất: mỗi nhịp ra đòn trước mốc trúng 90 ms, thu tay sau đó.
  const k = Math.max(0, Math.min(c.hits - 2, Math.round((t - c.firstAt) / c.gap)));
  const hitAt = c.firstAt + k * c.gap;
  const hand: Hand = k % 2 === 0 ? 'L' : 'R';
  const d = t - hitAt;
  p.phase = 'flurry';
  p.hand = hand;
  p.a = hand === 'L' ? 'jabL' : 'crossR';
  p.b = p.a;
  if (d < -90) p.ext = 0.3;
  else if (d < 0) p.ext = easeOutExpo((d + 90) / 90);
  else p.ext = 1 - clamp01((d - 40) / 100);
  // Nhịp chẵn thọc thấp ngả tới, nhịp lẻ vung rộng: người lắc qua lại như dã thú.
  const sway = k % 3 === 0 ? 0.1 : k % 3 === 1 ? -0.05 : 0.04;
  p.lean = sway * p.ext;
  p.lunge = (8 + 6 * (k % 2)) * p.ext;
  p.sx = 1 + 0.05 * p.ext;
  p.sy = 1 - 0.04 * p.ext;
  p.tremble = 1.2;
  p.flash = d >= 0 && d < 80 ? 1 - d / 80 : 0;
  return p;
}

/** Mốc (ms) của năm nhịp Long Thần Nhất Quyền. */
export function godFistBeats() {
  const g = SKILL_TUNING.longthan;
  const eyes = g.still;
  const dash = eyes + g.eyes;
  const contact = dash + g.dash;
  const burst = contact + g.freeze;
  return { eyes, dash, contact, burst, end: burst + g.recover };
}

/**
 * Long Thần Nhất Quyền. Tĩnh: thu quyền bên hông, ánh vàng tụ dần. Mở mắt: rung nhẹ. Lướt: lao người tới trong thế thủ.
 * Ngưng: nắm đấm đã chạm ngực đích, đứng yên tuyệt đối. Bùng: giữ cú đấm thêm một nhịp rồi về thế chờ.
 */
export function sampleGodFist(t: number): Pose {
  const b = godFistBeats();
  const p = restPose();
  p.hand = 'R';
  if (t < b.dash) {
    const u = clamp01(t / b.dash);
    p.phase = 'charge';
    p.a = 'idle';
    p.b = 'charge';
    p.blend = clamp01(t / 120);
    p.glow = 0.25 + 0.6 * u;
    p.sy = 1 - 0.03 * u;
    p.lean = -0.02 * u;
    p.tremble = t >= b.eyes ? 1.4 : 0;
  } else if (t < b.contact) {
    const u = clamp01((t - b.dash) / (b.contact - b.dash));
    p.phase = 'basic';
    p.a = 'crossR';
    p.b = 'crossR';
    p.ext = 0.3;
    p.lean = 0.14;
    p.sx = 1.08;
    p.sy = 0.96;
    p.glow = 0.85;
    p.lunge = 6 * u;
  } else if (t < b.burst + 140) {
    p.phase = 'finisher';
    p.a = 'finisher';
    p.b = 'finisher';
    p.ext = 1;
    p.lunge = 18;
    p.lean = 0.07;
    p.sx = 1.08;
    p.glow = t < b.burst ? 1 : 0;
    p.frozen = true;
    p.flash = t >= b.burst ? 1 - (t - b.burst) / 140 : 0;
  } else {
    const u = clamp01((t - b.burst - 140) / Math.max(1, b.end - b.burst - 140));
    p.phase = 'recover';
    p.a = 'finisher';
    p.b = 'idle';
    p.blend = easeInOut(clamp01((u - 0.3) / 0.7));
    p.lunge = lerp(18, 0, easeInOut(u));
    p.lean = lerp(0.07, 0, u);
    p.sx = lerp(1.08, 1, u);
  }
  return p;
}
