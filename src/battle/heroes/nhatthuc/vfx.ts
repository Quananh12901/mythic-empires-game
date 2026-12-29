/**
 * Hiệu ứng của La Hầu khi là tướng phe mình. Dùng chung bộ tranh lửa vẽ tay với boss Săn boss (`fire.ts`):
 * vết chém nhật thực, sao chổi lửa, vụ nổ mặt trời, cột lửa, nhật hoa, đất cháy và đất vỡ.
 * Chỉ phần vẽ: nhịp chạm đòn vẫn lấy từ `SUN` như mô phỏng.
 */
import { SUN } from '../../../config/nhatthuc';
import type { FightFx } from '../../FightFx';
import { feetOf, live, onFloor, rim, sizeOf as baseSize, slotOf } from '../../vfx/cast';
import { afterimages, crack, easeIn, easeOut, envelope, groundWave, implode, qty, rand, sparks, sprite } from '../../vfx/kit';
import type { CastFx, FrameFx, HeroVfx } from '../heroVfx';
import { HOT, HUE } from './art';
import { blast, blaze, comet, corona, crater, cut, geyser, meteor, scar, scorch, spike } from './fire';

/** La Hầu vẽ to hơn tướng thường một bậc để thấy rõ nét tranh lửa vẽ tay. */
const BIG = 1.18;
const sizeOf = (c: CastFx) => baseSize(c) * BIG;
/** Quầng cộng sáng vừa phải: quầng dày làm nhoè mép lửa. */
const CRISP = 0.32;

/** Đấu trường nhìn nghiêng dẹt hơn sân làng. */
const flatOf = (c: CastFx) => (c.arena ? 0.42 : 0.5625);
/** Lớp đất của sân: vết cháy nằm trên nền, dưới chân người. */
const soil = (fx: FightFx, k = 0.3) => fx.depthGround + k;

/** Đòn thường: một nhát lưỡi hái cong trước mặt, để lại vết cháy mờ. */
function basic(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), f = c.facing, p = feetOf(c);
  const at = Math.max(0, SUN.basic.hitAt - 120);
  cut(fx, p.x + f * h * 0.28, p.y - h * 0.08, h * 0.62, f > 0 ? -0.35 : Math.PI + 0.35, f > 0 ? 1 : -1, { delay: at, flat: c.arena ? 0.8 : 0.7, life: 300, sweep: 1.4, glow: CRISP });
  spike(fx, p.x + f * h * 0.72, p.y - h * 0.32, h * 0.42, { delay: at + 90, glow: CRISP });
  scar(fx, p.x + f * h * 0.42, p.y, h * 0.34, f > 0 ? 0.2 : Math.PI - 0.2, 900, at + 120, soil(fx));
}

/** Xung Nhật: lướt như sao chổi lửa, chém một vầng nhật thực ở chỗ dừng, đất cháy và tia sao lúc gây choáng. */
function rush(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = SUN.skills[0], f = c.facing;
  const from = feetOf(c), to = onFloor(c.arena, { x: c.toX, y: c.toY });
  const lift = h * 0.42;
  afterimages(fx, c.body, to.x, to.y, 4, HUE.fire, 380, { stagger: 55, delay: 80 });
  comet(fx, { x: from.x, y: from.y - lift }, { x: to.x + f * h * 0.15, y: to.y - lift }, h * 0.95, Math.max(120, s.at - 120), { delay: 80 });
  const span = Math.hypot(to.x - from.x, to.y - from.y);
  if (span > h * 0.3) scar(fx, (from.x + to.x) / 2, (from.y + to.y) / 2, span * 0.55, Math.atan2(to.y - from.y, to.x - from.x), 1500, s.at, soil(fx));
  // Nhát chém ngang ở chỗ dừng, rộng bằng vùng đòn.
  cut(fx, to.x + f * h * 0.1, to.y - h * 0.18, s.radius * 0.95 * BIG, f > 0 ? 0 : Math.PI, f > 0 ? 1 : -1, { delay: s.at - 60, flat: flatOf(c) + 0.15, life: 360, sweep: 1.6, glow: CRISP + 0.1 });
  blast(fx, to.x + f * h * 0.2, to.y - h * 0.32, h * 1.25, { delay: s.at, life: 560 });
  blaze(fx, to.x, to.y, s.radius, { delay: s.at, thin: true, life: 480, depth: soil(fx, 1.6) });
  spike(fx, to.x + f * h * 0.2, to.y - h * 0.45, h * 1.15, { delay: s.at + 30 });
  scorch(fx, to.x, to.y, s.radius * 0.7, 1800, s.at, soil(fx));
}

/** Nhật Luân: bốn vòng lưỡi hái quanh mình, mỗi vòng một hướng, vòng cuối bung vành lửa. */
function wheel(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = SUN.skills[1], { x, y } = c, flat = flatOf(c);
  scorch(fx, x, y, s.radius * 0.75, 2000, s.at, soil(fx));
  for (let i = 0; i < s.hits; i++) {
    const delay = s.at + i * s.gap - 40;
    const side = i % 2 ? -1 : 1;
    const angle = i * Math.PI / 2 + 0.6;
    const last = i === s.hits - 1;
    cut(fx, x, y - h * 0.12, s.radius * BIG * (last ? 1.05 : 0.9), angle, side, { delay, flat, life: last ? 380 : 300, sweep: 2.2, glow: last ? CRISP + 0.15 : CRISP });
    const p = rim(x, y, s.radius * 0.72, angle, flat);
    spike(fx, p.x, p.y - h * 0.3, h * (last ? 0.95 : 0.6), { delay: delay + 90 });
    if (!fx.reduced) sparks(fx, p.x, p.y - h * 0.25, qty(fx, 4), h * 2.6, HOT, { life: 320, delay: delay + 90 });
    if (last) {
      blaze(fx, x, y, s.radius * 1.05, { delay: delay + 60, life: 560, depth: soil(fx, 1.6) });
      scar(fx, x, y, s.radius * 0.9, angle, 1600, delay + 60, soil(fx));
    }
  }
}

/** Hắc Nhật: nhật thực nhỏ tụ trên cao rồi rơi, ba vành lửa lan dần, cột lửa phun quanh vành, đất vỡ ở đợt cuối. */
function blackSun(fx: FightFx, c: CastFx): void {
  const h = sizeOf(c), s = SUN.skills[2], flat = flatOf(c);
  const p = onFloor(c.arena, { x: c.toX, y: c.toY });
  const top = p.y - h * 1.6;
  implode(fx, p.x, top, h * 1.5, Math.max(200, s.at - 200), HOT);
  corona(fx, p.x, top, h * 0.55, { moon: true, life: s.at + 120, spin: 1.2 });
  // Đĩa đen rơi xuống đúng lúc vành lửa đầu chạm đất.
  for (const [k, tint, add] of [[1.7, HUE.fire, true], [1.25, HUE.gold, true], [1, HUE.dark, false]] as const) {
    sprite(fx, 'fx-glow', p.x, top, tint, s.at + 80, (im, u) => {
      im.setY(top + (p.y - h * 0.2 - top) * easeIn(Math.min(1, u / 0.9)));
      im.setScale(k * h / 128 * easeOut(Math.min(1, u * 2))).setAlpha(envelope(u, 0.15, 0.12));
    }, { additive: add });
  }
  meteor(fx, p.x, p.y - h * 0.1, h * 0.9, s.at, 0);
  for (let i = 0; i < s.hits; i++) {
    const delay = s.at + i * s.gap;
    const r = s.radius * (0.55 + 0.45 * (i + 1) / s.hits);
    const last = i === s.hits - 1;
    blaze(fx, p.x, p.y, r, { delay, life: 560, from: 0.3, depth: soil(fx, 1.6) });
    groundWave(fx, p.x, p.y, r, i % 2 ? HUE.gold : HUE.fire, 480, { delay, squash: flat });
    blast(fx, p.x, p.y - h * 0.3, h * (1.2 + 0.35 * i), { delay, life: 600 });
    const n = qty(fx, last ? 6 : 4);
    for (let j = 0; j < n; j++) {
      const q = rim(p.x, p.y, r * 0.85, (j / n) * Math.PI * 2 + i * 0.5 + rand(-0.2, 0.2), flat);
      geyser(fx, q.x, q.y, h * (last ? 1.5 : 1.1), { delay: delay + j * 25 });
    }
    if (last) {
      corona(fx, p.x, p.y - h * 0.55, h * 1.1, { delay, life: 760, spin: 0.9 });
      spike(fx, p.x, p.y - h * 0.5, h * 1.6, { delay: delay + 20 });
      crater(fx, p.x, p.y, s.radius * 0.6, 2600, delay, soil(fx, 0.34));
      crack(fx, p.x, p.y, s.radius, HUE.fire, 900, { delay });
    }
  }
}

/** Tàn lửa bay lên quanh thân và vầng nhật thực mờ sau lưng, như lúc La Hầu là boss nhưng nhẹ hơn. */
function frame(fx: FightFx, f: FrameFx): void {
  if (fx.reduced || fx.load > 220 || !live(f.body)) return;
  if (Math.random() < f.dt / 260) {
    const x = f.body.x + rand(-0.32, 0.32) * f.h, y = f.groundY - rand(0.1, 0.8) * f.h;
    sparks(fx, x, y, 1, f.h * 0.5, HOT, { angle: -Math.PI / 2, spread: 0.6, gravity: -f.h * 0.4, life: rand(520, 820), size: f.h / 230, depth: f.body.depth + (Math.random() < 0.5 ? 0.2 : -0.2) });
  }
  if (Math.random() < f.dt / 2600) corona(fx, f.body.x, f.groundY - f.h * 0.62, f.h * 0.3, { life: 900, alpha: 0.35, glow: 0, depth: f.body.depth - 0.3, spin: 0.4 });
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const slot = slotOf(c.action);
    if (slot === 1) rush(fx, c);
    else if (slot === 2) wheel(fx, c);
    else if (slot === 3) blackSun(fx, c);
    else basic(fx, c);
    return true;
  },
  frame,
  hit(fx, e) {
    spike(fx, e.x, e.y, e.h * (e.crit ? 1.25 : 0.9), { glow: CRISP + 0.1 });
    if (e.crit || e.killed) blast(fx, e.x, e.y, e.h * 1.1, { life: 420, glow: CRISP });
    sparks(fx, e.x, e.y, qty(fx, e.crit ? 7 : 5), e.h * 3.5, HOT, { life: 310 });
    return true;
  },
};
