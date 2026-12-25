/** Hiệu ứng Chú Cuội: trăng, rễ và lá đa. Nhịp chậm và êm, thân hình vẽ đè đậm, cộng sáng chỉ để điểm. */
import type { FightFx } from '../../FightFx';
import { ARENA } from '../../arena/types';
import { CHUCUOI_TUNING } from '../../../config/chucuoi';
import { afterimages, at, clamp01, crack, dim, easeOut, envelope, flash, rand, smoke, sprite } from '../../vfx/kit';
import type { CastFx, HeroVfx, HitFx } from '../heroVfx';
import { texLeaf, texMoon, texRay, texSoil, texWater } from './art';
import { banyan, crescent, drum, JADE, leaves, NIGHT, ripple, SILVER, vine } from './grow';
import { markDomain } from './domain';

/** Chiêu gần nhất: sân nhìn từ xa chỉ báo `strike`, phải tự biết đòn đó của chiêu nào. */
const recent = new WeakMap<FightFx, { slot: number; at: number; moon: number; t: number; swing: number; leaf: number }>();
const memo = (fx: FightFx) => {
  let m = recent.get(fx);
  if (!m) recent.set(fx, (m = { slot: 0, at: -1e9, moon: -1e9, t: 0, swing: 0, leaf: 0 }));
  return m;
};

// ------------------------------------------------------------------ đánh thường

function basic(fx: FightFx, c: CastFx, swing: number): void {
  const down = swing % 2 === 0, x = c.x + c.facing * c.h * 0.3, y = c.y - c.h * 0.5;
  crescent(fx, x, y, c.facing, c.h * 1.05, { delay: 215, life: 250, angle: down ? 0.25 : -0.25, sweep: down ? 1.3 : -1.3, squash: 0.92, alpha: 0.8 });
  leaves(fx, x + c.facing * c.h * 0.3, y, 3, { delay: 235, spread: c.h * 0.2, tall: c.h * 0.25, wind: c.facing * c.h * 0.6, fall: c.h * 0.4, life: 800, size: c.h * 0.1 });
}

// ------------------------------------------------------------------ chiêu 1: Nguyệt Ảnh Lướt

function glide(fx: FightFx, c: CastFx): void {
  const t = CHUCUOI_TUNING.nguyetanh, f = c.facing, h = c.h, run = t.dashEnd - t.dashStart;
  const toX = c.arena ? Math.min(ARENA.width - 44, Math.max(44, c.x + f * t.dashDist)) : c.toX;
  const toY = c.arena ? c.y + Math.max(-52, Math.min(52, c.toY - c.y)) : c.toY;
  const len = Math.hypot(toX - c.x, toY - c.y) + h * 0.9, rot = Math.atan2(toY - c.y, Math.abs(toX - c.x)) * f;
  // Mặt nước mở ra theo bước lướt rồi khép lại thành một sợi sáng.
  sprite(fx, texWater(fx.scene), c.x - f * h * 0.4, c.y + 2, 0xffffff, 1050, (im, u) => {
    const ms = u * 1050, open = easeOut(clamp01((ms - 20) / (run + 60))), shut = clamp01((ms - 560) / 490);
    im.setScale(f * (len / 1024) * open, (h * 0.5 / 160) * (1 - shut ** 2)).setRotation(rot).setAlpha(clamp01(ms / 70) * (1 - 0.6 * shut));
  }, { additive: false, depth: fx.depthGround + 1.2 }).setOrigin(0, 0.5);
  // Vầng trăng hiện sau lưng rồi trượt theo, bóng của nó nằm dưới nước.
  const body = c.body;
  const where = () => (body?.scene ? body.x : toX);
  sprite(fx, texMoon(fx.scene), c.x, c.y, 0xffffff, 520, (im, u) => {
    const s = (h * 1.15 / 512) * (0.6 + 0.4 * easeOut(clamp01(u * 4)));
    im.setPosition(where() - f * h * 0.12, c.y + (toY - c.y) * u - h * 0.56).setScale(s).setAlpha(0.95 * envelope(u, 0.12, 0.4));
  }, { additive: false, depth: c.y - 6 });
  sprite(fx, texMoon(fx.scene), c.x, c.y, 0xa9d5e4, 620, (im, u) => {
    im.setPosition(where(), c.y + (toY - c.y) * u + h * 0.1).setScale((h * 0.8) / 512, (h * 0.2) / 512).setAlpha(0.7 * envelope(u, 0.15, 0.4));
  }, { additive: false, depth: fx.depthGround + 1.4 });
  // Bóng trăng để lại dọc đường, mỗi bóng rã thành lá.
  afterimages(fx, body, (body?.x ?? c.x) + (toX - c.x), (body?.y ?? c.y) + (toY - c.y), 5, 0x2d7f97, 460, { solid: true, alpha: 0.8, stagger: run / 5, delay: t.dashStart, depth: c.y - 2 });
  for (let i = 0; i < 5; i++) {
    const k = i / 4, x = c.x + (toX - c.x) * k, y = c.y + (toY - c.y) * k, d = t.dashStart + run * k;
    leaves(fx, x, y - h * 0.5, 4, { delay: d + 60, spread: h * 0.22, tall: h * 0.4, wind: -f * h * 0.35, fall: h * 0.5, life: 950, size: h * 0.11, kinds: [0, 1, 2] });
    ripple(fx, x, y + 3, h * (0.34 + 0.08 * i), 720, { delay: d });
  }
  // Lưỡi trăng non đón đầu.
  crescent(fx, toX + f * h * 0.3, toY - h * 0.5, f, h * 1.75, { delay: t.hitAt - 70, life: 430, angle: 0.05, sweep: 1.5, drift: h * 0.28 });
  ripple(fx, toX + f * h * 0.5, toY + 3, h * 1.15, 800, { delay: t.hitAt, tint: JADE });
}

// ------------------------------------------------------------------ chiêu 2: Trảm Cành Đa

function rootFan(fx: FightFx, c: CastFx): void {
  const t = CHUCUOI_TUNING.tramcanhda, f = c.facing, h = c.h, hit = t.hitAt;
  dim(fx, NIGHT, 0.3, 1100);
  // Lấy đà: lá bay vòng lên lưỡi rìu, trăng mỏng kết trên đầu.
  for (let i = 0; i < 9; i++) {
    const a0 = (i / 9) * 6.283;
    sprite(fx, texLeaf(fx.scene, i), c.x, c.y, 0xffffff, t.slashAt, (im, u) => {
      const r = h * 0.85 * (1 - 0.75 * u * u), a = a0 + u * 3.6 * f;
      im.setPosition(c.x + Math.cos(a) * r, c.y - h * (0.15 + 0.85 * u) + Math.sin(a) * r * 0.3).setRotation(a * 1.5).setScale((h * 0.12) / 80).setAlpha(envelope(u, 0.2, 0.15));
    }, { additive: false, depth: c.y + (Math.sin(a0) > 0 ? 3 : -3) });
  }
  crescent(fx, c.x + f * h * 0.32, c.y - h * 0.52, f, h * 1.6, { delay: t.slashAt - 60, life: 330, angle: 0.45, sweep: 1.9 });
  // Rễ trồi từ chỗ rìu cắm, lan thành quạt.
  const x0 = c.x + f * h * 0.35, reach = t.fanRange - h * 0.35, n = fx.reduced ? 4 : 7;
  at(fx, t.slashAt, () => {
    crack(fx, x0, c.y + 2, h * 0.75, 0x2f9f90, 1500, { alpha: 0.7 });
    for (let i = 0; i < n; i++) {
      const k = (i / (n - 1)) * 2 - 1, len = reach * (1 - 0.16 * Math.abs(k)) * rand(0.9, 1), ph = rand(0, 6), humps = 2.6 + (i % 3) * 0.5;
      const flat = (s: number) => ({ x: x0 + f * len * s, y: c.y + k * (h * 0.06 + (t.fanFarHalfY * 0.92 - h * 0.06) * s) + Math.sin(s * 9 + ph) * h * 0.045 });
      const lift = (s: number) => { const p = flat(s); p.y -= Math.abs(Math.sin(s * Math.PI * humps)) * h * 0.24 * (1 - 0.65 * s); return p; };
      const grow = 250 + Math.abs(k) * 60, depth = c.y + k * t.fanFarHalfY * 0.62;
      vine(fx, flat, h * 0.36, 1700, { tex: texSoil(fx.scene), grow, depth: fx.depthGround + 1.1, alpha: 0.95 });
      vine(fx, lift, h * rand(0.2, 0.27), 1500, { grow, depth });
      // mạch trăng chạy từ rìu ra ngọn rễ
      sprite(fx, 'fx-glow', x0, c.y, JADE, grow + 260, (im, u) => { const p = lift(clamp01(u * 1.2)); im.setPosition(p.x, p.y).setScale((h * 0.36) / 64).setAlpha(0.75 * envelope(u, 0.1, 0.4)); }, { depth: depth + 0.2 });
      // rễ con rẽ nhánh
      for (const s of [0.42, 0.7]) {
        const from = lift(s), side = i % 2 ? 1 : -1, l = h * rand(0.35, 0.55);
        vine(fx, (q) => ({ x: from.x + f * l * q, y: from.y + (flat(s).y - from.y) * q + side * l * 0.42 * Math.sin(q * 1.6) - Math.sin(q * Math.PI) * h * 0.08 }), h * 0.1, 1200, { delay: grow * s + 40, grow: 220, depth: depth + 0.1 });
      }
      const tip = flat(0.75);
      leaves(fx, tip.x, tip.y - h * 0.15, 3, { delay: grow * 0.6, spread: h * 0.5, tall: h * 0.2, wind: f * h * 0.9, fall: h * 0.35, life: 1250, size: h * 0.13, kinds: [0, 0, 0, 1], depth: depth + 2 });
      if (i % 2) smoke(fx, tip.x, tip.y, 2, h * 0.5, 0x24303a, { delay: grow * 0.6, alpha: 0.38, rise: h * 0.2, depth: depth - 1 });
    }
  });
  ripple(fx, x0, c.y + 3, h * 1.3, 760, { delay: hit - 30, tint: JADE });
}

/** Rễ quấn quanh chân địch: chỉ vẽ nửa vòng phía trước, chồng ba nấc. */
function snare(fx: FightFx, t: HitFx): void {
  const w = Math.min(t.targetH, t.h * 1.3) * 0.3, H = Math.min(t.targetH, t.h * 1.4);
  for (let i = 0; i < 3; i++) {
    const s = i % 2 ? 1 : -1, y = t.groundY - H * (0.03 + i * 0.1), r = w * (1.15 - i * 0.16);
    vine(fx, (q) => ({ x: t.x + s * r * Math.cos(q * Math.PI * 1.06), y: y + Math.sin(q * Math.PI) * r * 0.34 - q * H * 0.09 }), H * 0.115, 1500 - i * 60, { delay: i * 70, grow: 260, depth: Math.max(t.groundY + 2, 3) + i * 0.1 });
  }
  leaves(fx, t.x, t.groundY - H * 0.3, 3, { spread: w, tall: H * 0.2, fall: H * 0.25, life: 1000, size: H * 0.1 });
}

// ------------------------------------------------------------------ chiêu 3: Cây Đa Lên Trăng

function moonTree(fx: FightFx, c: CastFx): void {
  const open = CHUCUOI_TUNING.caydalentrang.ascendStartAt, h = c.h, H = h * (c.arena ? 2.15 : 2.9), life = 2900;
  const x = c.x - c.facing * h * 0.5, y = c.y - h * 0.06, depth = c.y - 5;
  markDomain(fx.scene, c.x, c.y, h * 3.4);
  dim(fx, 0x050f20, 0.6, 1500);
  drum(fx, c.x, c.y + 3, h * 1.75, 2500);
  // Trăng lên sau tán: quầng đêm giữ cho đĩa trăng nổi trên cỏ sáng.
  const R = H * 0.52;
  const rise = (ms: number) => y - H * (0.2 + 0.56 * easeOut(clamp01((ms - 220) / 900)));
  const vis = (ms: number) => clamp01((ms - 200) / 260) * clamp01((life - ms) / 650);
  const disc = (key: string, r: number, texR: number, tint: number, a: number, additive: boolean, d: number) => sprite(fx, key, x, y, tint, life, (im, u) => {
    const ms = u * life;
    im.setPosition(x, rise(ms)).setScale((r / texR) * (0.82 + 0.18 * easeOut(clamp01(ms / 1100)))).setAlpha(a * vis(ms));
  }, { additive, depth: 0.75 + d });
  disc('fx-glow', R * 2.1, 64, 0x061528, 0.85, false, 0);
  disc('fx-glow', R * 1.7, 64, 0x6fc4d8, 0.4, true, 0.01);
  disc(texMoon(fx.scene), R, 246, 0xffffff, 1, false, 0.02);
  banyan(fx, x, y, H, life, open - 20, depth);
  // Nhịp mở: loé êm, sóng trăng lan ba lớp, lá tung.
  flash(fx, 0xbfe6f0, 90, open);
  for (let i = 0; i < 3; i++) ripple(fx, c.x, c.y + 3, h * (2 + i * 0.9), 1100 + i * 160, { delay: open + i * 130, tint: i === 1 ? JADE : SILVER, squash: 0.42 });
  leaves(fx, x, y - H * 0.72, 22, { delay: open + 20, spread: H * 0.42, tall: H * 0.16, wind: 0, fall: H * 0.62, life: 2100, size: h * 0.12, depth: fx.depthTop - 5 });
  smoke(fx, x, y, 7, h * 0.8, 0x1a2c3c, { delay: 60, alpha: 0.5, spread: h, rise: h * 0.25, life: 1100, depth: depth - 1 });
}

/** Mỗi giây trong lãnh địa: một cột trăng mảnh, gợn sáng dưới chân, một chiếc lá. */
function moonDot(fx: FightFx, t: HitFx): void {
  const H = Math.max(t.targetH, t.h * 0.5);
  sprite(fx, texRay(fx.scene), t.x, t.groundY + 4, 0xd8f2f7, 760, (im, u) => im.setScale((H * 0.34 * (1 - 0.5 * u)) / 96, (H * 1.9) / 512).setAlpha(0.5 * envelope(u, 0.25, 0.6)), { additive: false, depth: t.groundY - 2 }).setOrigin(0.5, 1);
  if (fx.load > 220) return;
  ripple(fx, t.x, t.groundY + 2, H * 0.38, 700, { alpha: 0.7 });
  leaves(fx, t.x, t.groundY - H, 1, { spread: H * 0.2, tall: H * 0.1, fall: H * 0.8, life: 1100, size: H * 0.11 });
}

/** Vết trăng nhỏ trên thân địch. */
function moonCut(fx: FightFx, t: HitFx, k: number): void {
  // Chiêu 1 và 3 đã có hình lớn, chỉ đòn thường mới vẽ thêm vết khuyết ở chỗ trúng.
  if (k === 1) crescent(fx, t.x - t.facing * t.h * 0.1, t.y, t.facing, t.h * 0.55, { life: 240, angle: rand(-0.6, 0.6), sweep: 0.7 });
  sprite(fx, 'fx-star', t.x, t.y, 0xffffff, 90, (im, u) => im.setScale((t.h / 150) * k * (0.6 + u)).setAlpha(1 - u));
  leaves(fx, t.x, t.y, t.crit ? 5 : 2, { spread: t.h * 0.12, tall: t.h * 0.15, wind: t.facing * t.h * 0.5, fall: t.h * 0.35, life: 750, size: t.h * 0.1, kinds: [0, 1] });
}

/** Sân nhìn từ xa không ghi riêng nhịp ánh trăng mỗi giây: nhận ra bằng đồng hồ của lãnh địa. */
function onMoonTick(sinceOpen: number): boolean {
  const { tickEveryMs, domainDuration } = CHUCUOI_TUNING.caydalentrang, k = Math.round(sinceOpen / tickEveryMs);
  return k >= 1 && sinceOpen < domainDuration + 100 && Math.abs(sinceOpen - k * tickEveryMs) < 60;
}

export const vfx: HeroVfx = {
  cast(fx, c) {
    const m = memo(fx), slot = /skill([123])$/i.exec(c.action)?.[1];
    if (!slot) {
      if (/basic$/i.test(c.action)) basic(fx, c, m.swing++);
      return true;
    }
    m.slot = Number(slot);
    m.at = m.t;
    if (m.slot === 3) m.moon = m.t + CHUCUOI_TUNING.caydalentrang.ascendStartAt;
    // Sân nhìn từ xa: tướng nhỏ, phóng hình thêm một phần tư cho đọc được.
    [glide, rootFan, moonTree][m.slot - 1](fx, c.arena ? c : { ...c, h: c.h * 1.25 });
    return true;
  },
  hit(fx, t) {
    const m = memo(fx), age = m.t - m.at;
    const slot = t.kind === 'moonDot' || (!t.arena && onMoonTick(m.t - m.moon)) ? 4 : t.arena ? Number(/Skill([123])$/.exec(t.kind)?.[1] ?? 0) : t.kind === 'basic' ? 0 : age < 900 ? m.slot : 1;
    if (slot === 4) moonDot(fx, t);
    else if (slot === 2) snare(fx, t);
    else moonCut(fx, t, slot ? 1.45 : 1);
    return true;
  },
  frame(fx, f) {
    const m = memo(fx);
    m.t = f.t;
    // Thỉnh thoảng một chiếc lá rời khỏi áo.
    m.leaf += f.dt;
    if (m.leaf < 1100 || fx.reduced) return;
    m.leaf = 0;
    leaves(fx, f.body.x, f.groundY - f.h * 0.7, 1, { spread: f.h * 0.3, tall: f.h * 0.15, fall: f.h * 0.6, life: 1700, size: f.h * 0.09, depth: f.body.depth - 0.1 });
  },
};
