/**
 * Bách Liệt Quyền: chuỗi 2,5 giây, 13 đòn khi trúng đủ. Toàn bộ mốc thời gian nằm trong COMBO_CONFIG.
 * Thời gian tính bằng ms mô phỏng kể từ lúc bắt đầu chuỗi; hình, âm và sát thương đều đọc cùng
 * dòng thời gian này nên luôn khớp nhau ở x1, x2 và khi tụt khung hình.
 *
 * Tư thế chính lấy từ combo.png (tay trái, tay phải, tích lực, kết thúc). Các tư thế trung gian
 * (thu tay, chuyển vai, hồi phục) được dựng bằng độ duỗi tay, co giãn quanh điểm chân, nghiêng người
 * và chuyển mờ giữa hai tư thế chính. Không lật cả người để giả đổi tay.
 */

export type Hand = 'L' | 'R';
export type ComboPhaseId = 'jab' | 'cross' | 'flurry' | 'charge' | 'finisher' | 'recover';
export type HitKind = 'jab' | 'cross' | 'flurry' | 'finisher';
/** Tư thế chính của sprite. 'idle' là tư thế đứng chờ của hình thái. */
export type PoseFrame = 'idle' | 'jabL' | 'crossR' | 'charge' | 'finisher';

export interface ComboHitDef {
  /** Số thứ tự đòn, 1 đến 13. */
  index: number;
  hand: Hand;
  kind: HitKind;
  /** Bắt đầu ra đòn, lúc trúng và lúc thu tay xong (ms). */
  start: number;
  at: number;
  end: number;
  /** Hệ số sát thương so với công. */
  mult: number;
}

export interface ComboPhase {
  id: ComboPhaseId;
  from: number;
  to: number;
  label: string;
}

export interface ComboDef {
  duration: number;
  phases: ComboPhase[];
  hits: ComboHitDef[];
  hitstop: { at: number; ms: number };
}

export const COMBO_CONFIG = {
  duration: 2500,
  jab: { from: 0, to: 200, hitFrac: 0.55, mult: 0.5 },
  cross: { from: 200, to: 400, hitFrac: 0.6, mult: 0.6 },
  /** 10 cú, mỗi khe ngắn dần để thấy tăng tốc. Tổng đúng 1000 ms. */
  flurry: { from: 400, to: 1400, slots: [130, 120, 110, 105, 100, 95, 90, 85, 85, 80], hitFrac: 0.5, mult: 0.35, firstHand: 'L' as Hand },
  charge: { from: 1400, to: 1800 },
  /** Lao tới 1800 đến 1880, trúng ở 1880, giữ hình va chạm 80 ms, theo đà đến 2100. */
  finisher: { from: 1800, to: 2100, windup: 40, hitAt: 1880, hitstop: 80, mult: 3.0 },
  recover: { from: 2100, to: 2500 },
};

export function buildCombo(cfg = COMBO_CONFIG): ComboDef {
  const hits: ComboHitDef[] = [];
  const push = (h: Omit<ComboHitDef, 'index'>) => hits.push({ index: hits.length + 1, ...h });
  const jl = cfg.jab.to - cfg.jab.from;
  push({ hand: 'L', kind: 'jab', start: cfg.jab.from, at: Math.round(cfg.jab.from + jl * cfg.jab.hitFrac), end: cfg.jab.to, mult: cfg.jab.mult });
  const cl = cfg.cross.to - cfg.cross.from;
  push({ hand: 'R', kind: 'cross', start: cfg.cross.from, at: Math.round(cfg.cross.from + cl * cfg.cross.hitFrac), end: cfg.cross.to, mult: cfg.cross.mult });
  let t = cfg.flurry.from;
  let hand: Hand = cfg.flurry.firstHand;
  for (const slot of cfg.flurry.slots) {
    push({ hand, kind: 'flurry', start: t, at: Math.round(t + slot * cfg.flurry.hitFrac), end: t + slot, mult: cfg.flurry.mult });
    t += slot;
    hand = hand === 'L' ? 'R' : 'L';
  }
  push({ hand: 'R', kind: 'finisher', start: cfg.finisher.from, at: cfg.finisher.hitAt, end: cfg.finisher.to, mult: cfg.finisher.mult });
  return {
    duration: cfg.duration,
    hits,
    hitstop: { at: cfg.finisher.hitAt, ms: cfg.finisher.hitstop },
    phases: [
      { id: 'jab', from: cfg.jab.from, to: cfg.jab.to, label: 'Thọc trái' },
      { id: 'cross', from: cfg.cross.from, to: cfg.cross.to, label: 'Đấm thẳng phải' },
      { id: 'flurry', from: cfg.flurry.from, to: cfg.flurry.to, label: 'Liên hoàn 10 cú' },
      { id: 'charge', from: cfg.charge.from, to: cfg.charge.to, label: 'Tụ lực' },
      { id: 'finisher', from: cfg.finisher.from, to: cfg.finisher.to, label: 'Long Quyền' },
      { id: 'recover', from: cfg.recover.from, to: cfg.recover.to, label: 'Dư chấn' },
    ],
  };
}

export const COMBO = buildCombo();

// ------------------------------------------------------------------ tư thế

export interface Pose {
  /** Lớp dưới và lớp trên; `blend` là độ hiện của lớp trên (chuyển vai, hồi phục). */
  a: PoseFrame;
  b: PoseFrame;
  blend: number;
  /** Độ duỗi tay của cú đấm hiện tại, 0 thu về, 1 duỗi hết. */
  ext: number;
  /** Dịch người về phía trước (px ở cỡ gốc). */
  lunge: number;
  /** Nghiêng người (radian, dương là ngả về trước). */
  lean: number;
  /** Co giãn quanh điểm chân. */
  sx: number;
  sy: number;
  /** Rung nhẹ khi tụ lực (px). */
  tremble: number;
  /** Ánh sáng tụ ở nắm tay, 0 đến 1. */
  glow: number;
  /** Lóe sáng va chạm, 1 ngay lúc trúng rồi tắt dần. */
  flash: number;
  /** Đang giữ hình va chạm. */
  frozen: boolean;
  phase: ComboPhaseId | 'basic' | 'idle';
  hand?: Hand;
  /** Đòn đang ra (nếu có) và số đòn đã trúng tính đến thời điểm này. */
  hit?: ComboHitDef;
  landed: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (u: number) => 1 - Math.pow(1 - u, 3);
const easeInQuad = (u: number) => u * u;
const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const easeOutExpo = (u: number) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * u));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

export const handFrame = (hand: Hand): PoseFrame => (hand === 'L' ? 'jabL' : 'crossR');

export function restPose(): Pose {
  return { a: 'idle', b: 'idle', blend: 0, ext: 0, lunge: 0, lean: 0, sx: 1, sy: 1, tremble: 0, glow: 0, flash: 0, frozen: false, phase: 'idle', landed: 0 };
}

/**
 * Tư thế một cú đấm đơn trong khe [start, end), trúng ở `at`.
 * Ra đòn: duỗi nhanh (ease out). Sau khi trúng: thu tay (ease in), 40% cuối chuyển mờ sang vai kế tiếp.
 */
function punchPose(t: number, hit: Pick<ComboHitDef, 'start' | 'at' | 'end' | 'hand' | 'kind'>, next: PoseFrame | null, prev: PoseFrame | null): Pose {
  const p = restPose();
  const own = handFrame(hit.hand);
  p.a = own;
  p.b = own;
  p.hand = hit.hand;
  const heavy = hit.kind === 'cross' ? 1.35 : hit.kind === 'jab' ? 1.1 : 0.8;
  if (t < hit.at) {
    const u = clamp01((t - hit.start) / Math.max(1, hit.at - hit.start));
    p.ext = lerp(0.18, 1, easeOutCubic(u));
    // đầu khe: vai trước còn mờ dần (nối tiếp chuyển vai của cú trước)
    if (prev && prev !== own && u < 0.35) {
      p.a = prev;
      p.b = own;
      p.blend = 0.55 + 0.45 * (u / 0.35);
    }
  } else {
    const v = clamp01((t - hit.at) / Math.max(1, hit.end - hit.at));
    p.ext = 1 - 0.82 * easeInQuad(v);
    if (next && next !== own && v > 0.6) {
      p.b = next;
      p.blend = 0.55 * ((v - 0.6) / 0.4);
    }
  }
  p.lunge = p.ext * 6 * heavy;
  p.lean = p.ext * 0.045 * heavy * (hit.hand === 'R' ? 1.15 : 1);
  p.sx = 0.95 + 0.075 * p.ext;
  p.sy = 1 + 0.018 * (1 - p.ext);
  if (Math.abs(t - hit.at) < 40) p.flash = 1 - Math.abs(t - hit.at) / 40;
  return p;
}

/** Tư thế combo tại thời điểm `t` (ms kể từ đầu chuỗi). */
export function sampleCombo(t: number, def: ComboDef = COMBO): Pose {
  const cfg = COMBO_CONFIG;
  const landed = def.hits.filter((h) => h.at <= t).length;
  const punches = def.hits.filter((h) => h.kind !== 'finisher');
  const lastPunch = punches[punches.length - 1];
  if (t < lastPunch.end) {
    const i = Math.max(0, punches.findIndex((h) => t < h.end));
    const hit = punches[i];
    const next = punches[i + 1] ? handFrame(punches[i + 1].hand) : 'charge';
    const prev = i > 0 ? handFrame(punches[i - 1].hand) : 'idle';
    const p = punchPose(Math.max(0, t), hit, next, prev);
    p.phase = hit.kind === 'flurry' ? 'flurry' : hit.kind;
    p.hit = hit;
    p.landed = landed;
    return p;
  }
  const p = restPose();
  p.landed = landed;
  const fin = def.hits[def.hits.length - 1];
  if (t < cfg.charge.to) {
    // Tụ lực: chuyển từ vai cuối sang thế tấn thấp, ánh sáng dồn vào nắm tay.
    const u = clamp01((t - cfg.charge.from) / (cfg.charge.to - cfg.charge.from));
    p.phase = 'charge';
    p.a = handFrame(lastPunch.hand);
    p.b = 'charge';
    p.blend = clamp01((t - cfg.charge.from) / 70);
    p.glow = easeInQuad(u);
    p.sx = 1 + 0.03 * u;
    p.sy = 1 - 0.035 * u;
    p.lunge = -3 * u;
    p.tremble = 1.4 * u * u;
    p.lean = -0.02 * u;
    return p;
  }
  if (t < cfg.finisher.to) {
    p.phase = 'finisher';
    p.hand = 'R';
    p.hit = fin;
    const w0 = cfg.finisher.from;
    const w1 = w0 + cfg.finisher.windup;
    const hs0 = cfg.finisher.hitAt;
    const hs1 = hs0 + cfg.finisher.hitstop;
    if (t < w1) {
      // lấy đà: thu người sâu hơn
      const u = clamp01((t - w0) / (w1 - w0));
      p.a = 'charge';
      p.b = 'charge';
      p.glow = 1;
      p.sx = 1.03 + 0.03 * u;
      p.sy = 0.965 - 0.02 * u;
      p.lunge = -3 - 3 * u;
      p.lean = -0.02 - 0.02 * u;
      p.tremble = 1.4;
    } else if (t < hs0) {
      // lao tới: chuyển nhanh sang tư thế kết thúc
      const u = clamp01((t - w1) / (hs0 - w1));
      p.a = 'charge';
      p.b = 'finisher';
      p.blend = clamp01(u / 0.4);
      p.glow = 1 - 0.3 * u;
      p.ext = easeOutExpo(u);
      p.lunge = lerp(-6, 18, easeOutExpo(u));
      p.sx = lerp(1.06, 1.07, u);
      p.sy = lerp(0.945, 1, u);
      p.lean = lerp(-0.04, 0.06, easeOutExpo(u));
    } else if (t < hs1) {
      // giữ hình va chạm
      p.a = 'finisher';
      p.b = 'finisher';
      p.ext = 1;
      p.lunge = 18;
      p.sx = 1.07;
      p.lean = 0.06;
      p.flash = 1;
      p.frozen = true;
    } else {
      const u = clamp01((t - hs1) / (cfg.finisher.to - hs1));
      p.a = 'finisher';
      p.b = 'finisher';
      p.ext = 1 - 0.2 * u;
      p.lunge = lerp(18, 14, u);
      p.sx = lerp(1.07, 1.0, easeOutCubic(u));
      p.lean = lerp(0.06, 0.03, u);
      p.flash = 1 - u;
    }
    return p;
  }
  // Dư chấn, trở về đứng chờ.
  const u = clamp01((t - cfg.recover.from) / (cfg.recover.to - cfg.recover.from));
  p.phase = 'recover';
  p.a = 'finisher';
  p.b = 'idle';
  p.blend = easeInOut(clamp01(u / 0.75));
  p.lunge = lerp(14, 0, easeInOut(u));
  p.lean = lerp(0.03, 0, u);
  return p;
}

/** Đòn đánh thường (Long Quyền): một cú thọc trái hoặc đấm thẳng phải rồi về thế chờ. */
export const BASIC_DURATION = 420;

export function sampleBasic(t: number, hand: Hand, hitAt: number): Pose {
  const hit = { start: 0, at: hitAt, end: 300, hand, kind: (hand === 'L' ? 'jab' : 'cross') as HitKind };
  if (t < hit.end) {
    const p = punchPose(t, hit, null, 'idle');
    p.phase = 'basic';
    p.landed = t >= hitAt ? 1 : 0;
    return p;
  }
  const u = clamp01((t - hit.end) / (BASIC_DURATION - hit.end));
  const p = punchPose(hit.end, hit, null, null);
  p.phase = 'basic';
  p.b = 'idle';
  p.blend = easeInOut(u);
  p.ext *= 1 - u;
  p.lunge *= 1 - u;
  p.lean *= 1 - u;
  p.sx = lerp(p.sx, 1, u);
  p.sy = lerp(p.sy, 1, u);
  p.landed = 1;
  return p;
}

/** Thiên Long Phá Giới: tụ lực, tung quyền gọi rồng vàng (trúng ở `hitAt`), rồi về thế chờ. */
export function sampleUltimate(t: number, hitAt: number, duration: number): Pose {
  const p = restPose();
  p.phase = 'finisher';
  p.hand = 'R';
  if (t < hitAt - 90) {
    const u = clamp01(t / (hitAt - 90));
    p.a = 'idle';
    p.b = 'charge';
    p.blend = clamp01(t / 90);
    p.glow = easeInQuad(u);
    p.sx = 1 + 0.04 * u;
    p.sy = 1 - 0.04 * u;
    p.lunge = -5 * u;
    p.tremble = 1.6 * u;
    p.lean = -0.03 * u;
  } else if (t < hitAt) {
    const u = clamp01((t - (hitAt - 90)) / 90);
    p.a = 'charge';
    p.b = 'finisher';
    p.blend = clamp01(u / 0.4);
    p.glow = 1 - 0.4 * u;
    p.ext = easeOutExpo(u);
    p.lunge = lerp(-5, 20, easeOutExpo(u));
    p.sx = 1.07;
    p.lean = lerp(-0.03, 0.06, u);
  } else if (t < hitAt + 120) {
    p.a = 'finisher';
    p.b = 'finisher';
    p.ext = 1;
    p.lunge = 20;
    p.sx = 1.07;
    p.lean = 0.06;
    p.flash = 1 - (t - hitAt) / 120;
    p.frozen = t < hitAt + 80;
  } else {
    const u = clamp01((t - hitAt - 120) / Math.max(1, duration - hitAt - 120));
    p.a = 'finisher';
    p.b = 'idle';
    p.blend = easeInOut(clamp01((u - 0.35) / 0.65));
    p.lunge = lerp(20, 0, easeInOut(u));
    p.lean = lerp(0.06, 0, u);
    p.phase = 'recover';
  }
  return p;
}

/** Nguyên Thủy Long Hóa: thu người, rung, bùng sáng; hình thái đổi sang rồng ở giữa quá trình. */
export function sampleTransform(t: number, duration: number): Pose & { grow: number; swapped: boolean } {
  const u = clamp01(t / duration);
  const p = restPose();
  p.phase = 'charge';
  p.a = 'idle';
  p.b = 'charge';
  p.blend = clamp01(t / 120);
  p.glow = clamp01(u * 1.4);
  p.tremble = 2.2 * Math.sin(u * Math.PI);
  p.sx = 1 + 0.05 * Math.sin(u * Math.PI);
  p.sy = 1 - 0.05 * Math.sin(u * Math.PI);
  const swapped = u >= 0.5;
  if (swapped) {
    p.a = 'charge';
    p.b = 'idle';
    p.blend = easeInOut(clamp01((u - 0.55) / 0.45));
  }
  if (Math.abs(u - 0.5) < 0.08) p.flash = 1 - Math.abs(u - 0.5) / 0.08;
  return { ...p, grow: easeOutCubic(clamp01((u - 0.45) / 0.55)), swapped };
}
