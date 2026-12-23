/** Vẽ công trình và vật bay: xe phá thành, công trình địch, đạn, thợ mỏ và thành ta. */
import type { DefenseScene } from '../DefenseScene';
import type { HeroFieldScene } from '../HeroFieldScene';
import * as field from './field';
import { DefenseSim, type DefenseUnit } from '../../battle/DefenseSim';
import { FIELD } from '../../config/defense';
import { MINER_KIND } from '../../config/lane';
import LANE_ART from '../../config/laneArt.json';
import { ARROW_FLIGHT_MS, WATER_BOLT_MS, SIEGE_RAM, BASTION_CRYSTAL, CITY_LIGHT, FIELD_LIGHT, groundShadow, RAM_W, LANE_MINER, LANE_MINER_SCALE } from './shared';

/** Xe Công Thành bằng tranh: nhún khi lăn bánh, giật tới khi húc, loé đỏ khi trúng đòn. */
export function drawRamSprites(scene: DefenseScene, rams: readonly DefenseUnit[], t: number): void {
  const seen = new Set<number>();
  for (const r of rams) {
    seen.add(r.id);
    let img = scene.ramImgs.get(r.id);
    if (!img) {
      img = scene.add.image(r.x, r.y, SIEGE_RAM).setOrigin(0.5, 0.98);
      img.setScale(RAM_W / img.width);
      scene.ramImgs.set(r.id, img);
    }
    const acting = t >= r.actionStart && t < r.actionEnd;
    const swing = acting ? Math.sin(((t - r.actionStart) / Math.max(1, r.actionEnd - r.actionStart)) * Math.PI) : 0;
    const bob = r.moving ? Math.abs(Math.sin(t / 110)) * 3 : 0;
    img
      .setPosition(r.x + swing * 16, r.y - bob)
      .setDepth(r.y)
      .setTint(t - r.hurtAt < 140 ? 0xff9a8a : FIELD_LIGHT[scene.art]);
    groundShadow(scene.plotGfx, r.x, r.y - 1, img.displayWidth * 0.9);
    const bw = 78;
    const bx = r.x - bw / 2;
    const by = r.y - img.displayHeight * 0.98 - 12;
    scene.bars.fillStyle(0x0d0a08, 0.86).fillRoundedRect(bx - 1.5, by - 1.5, bw + 3, 8, 2);
    scene.bars.fillStyle(0xffb84a, 1).fillRoundedRect(bx, by, bw * Math.max(0, r.hp / r.maxHp), 5, 1.5);
  }
  for (const [id, img] of scene.ramImgs) {
    if (!seen.has(id)) {
      img.destroy();
      scene.ramImgs.delete(id);
    }
  }
}

export function bastionBaseY(): number {
  return (FIELD.laneTop + FIELD.laneBottom) / 2 + 40;
}

export function drawSiegeStructures(scene: DefenseScene, sim: DefenseSim): void {
  const g = scene.siegeGfx;
  g.clear();
  if (scene.mode !== 'siege') return;
  const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
  const b = sim.bastion;
  const ec = sim.enemyCastle;
  // Tia khiên nối từ trụ về cổng thành địch (Pháo Đài cũ hoặc nhà chính cuối đường).
  const shieldX = ec ? ec.gateX : scene.laneFoe ? scene.fieldW - FIELD.gateX : null;

  const img = scene.bastionImg;
  if (b && img) {
    const hurt = sim.time - b.hurtAt < 140;
    if (b.alive) {
      img.setCrop().setTint(hurt ? 0xff9a9a : FIELD_LIGHT[scene.art]).setAlpha(1);
      groundShadow(g, img.x, img.y - 2, img.displayWidth * 1.05);
      const cx = img.x + (BASTION_CRYSTAL.x - img.originX) * img.displayWidth;
      const cy = img.y + (BASTION_CRYSTAL.y - img.originY) * img.displayHeight;
      const pulse = 0.5 + 0.3 * Math.sin(sim.time / 210);
      g.fillStyle(0xff355e, pulse * 0.45).fillCircle(cx, cy, 22);
      if (shieldX !== null) {
        g.lineStyle(5, 0xff3b6b, 0.3 + 0.14 * Math.sin(sim.time / 180));
        g.lineBetween(cx, cy, shieldX + 10, FIELD.laneTop - 60);
      }
      const bw = 96;
      const hpx = img.x - bw / 2;
      const hpy = img.y - img.displayHeight * img.originY - 14;
      scene.bars.fillStyle(0x0f0a14, 0.88).fillRoundedRect(hpx - 1.5, hpy - 1.5, bw + 3, 9, 3);
      scene.bars.fillStyle(0xff4769, 1).fillRoundedRect(hpx, hpy, bw * Math.max(0, b.hp / b.maxHp), 6, 2);
    } else {
      // Trụ sập: chỉ còn chân tháp phủ tối.
      const keep = img.height * 0.3;
      img.setCrop(0, img.height - keep, img.width, keep).setTint(0x5e5466);
    }
    return;
  }

  if (b) {
    const bx = b.x;
    const baseY = FIELD.laneBottom - 16;
    if (b.alive) {
      const hurt = sim.time - b.hurtAt < 140;
      // Đế đá & thân Trụ Hộ Thành Hắc Thạch
      g.fillStyle(0x0b070e, 0.55).fillEllipse(bx, baseY + 6, 118, 34);
      g.fillStyle(hurt ? 0xa3495d : 0x2c1f33, 1).fillRoundedRect(bx - 38, baseY - 168, 76, 168, 8);
      g.lineStyle(3, 0x6b3a52, 0.95).strokeRoundedRect(bx - 38, baseY - 168, 76, 168, 8);
      // Mái tháp gai & lõi tinh thể huyết nguyệt
      g.fillStyle(0x1a1121, 1).fillTriangle(bx - 48, baseY - 164, bx + 48, baseY - 164, bx, baseY - 222);
      const pulse = 0.72 + 0.25 * Math.sin(sim.time / 210);
      g.fillStyle(0xff355e, pulse).fillCircle(bx, baseY - 122, 16);
      g.fillStyle(0xffb8c9, 0.95).fillCircle(bx, baseY - 122, 7);

      // Tia Khiên Hộ Thành nối từ Trụ về Pháo Đài Chính
      if (ec) {
        g.lineStyle(5, 0xff3b6b, 0.36 + 0.16 * Math.sin(sim.time / 180));
        g.lineBetween(bx + 18, baseY - 122, ec.gateX + 10, baseY - 165);
        g.lineStyle(3, 0xff85a3, 0.45);
        g.strokeEllipse(ec.gateX + 16, laneMid - 20, 120, 220);
      }

      // Thanh máu trên đỉnh Trụ Hộ Thành
      const bw = 96;
      const hpx = bx - bw / 2;
      const hpy = baseY - 238;
      scene.bars.fillStyle(0x0f0a14, 0.88).fillRoundedRect(hpx - 1.5, hpy - 1.5, bw + 3, 9, 3);
      scene.bars.fillStyle(0xff4769, 1).fillRoundedRect(hpx, hpy, bw * Math.max(0, b.hp / b.maxHp), 6, 2);
    } else {
      // Phế tích Trụ Hộ Thành đã sập
      g.fillStyle(0x140d18, 0.6).fillEllipse(bx, baseY + 4, 108, 28);
      g.fillStyle(0x2a1f2d, 1).fillRoundedRect(bx - 36, baseY - 34, 72, 34, 6);
      g.fillStyle(0x3a2a3d, 1).fillTriangle(bx - 28, baseY - 34, bx + 12, baseY - 34, bx - 8, baseY - 56);
    }
  }
}

/** Vẽ Thiết Giáp Công Thành Xa (Xe Công Thành) đang lăn bánh tiến đánh Trụ & Pháo Đài Địch. */
export function drawRams(scene: DefenseScene, sim: DefenseSim): void {
  const g = scene.ramGfx;
  g.clear();
  const rams = sim.rams();
  const t = sim.time;
  if (scene.textures.exists(SIEGE_RAM)) {
    drawRamSprites(scene, rams, t);
    return;
  }
  if (!rams.length) return;

  for (const r of rams) {
    const acting = t >= r.actionStart && t < r.actionEnd;
    const swingP = acting ? Math.sin(((t - r.actionStart) / Math.max(1, r.actionEnd - r.actionStart)) * Math.PI) : 0;
    const thrust = swingP * 22;
    const hurt = t - r.hurtAt < 140;
    const x = r.x;
    const y = r.y;

    // Bóng đổ dưới gầm xe
    g.fillStyle(0x090806, 0.52).fillEllipse(x, y + 6, 134, 34);

    // Trục đồng & đầu trùy công thành húc về phía trước
    g.fillStyle(0x52361e, 1).fillRect(x - 48 + thrust * 0.5, y - 40, 102, 14);
    g.fillStyle(0xf0b84a, 1).fillRoundedRect(x + 42 + thrust, y - 45, 28, 24, 5);
    g.fillStyle(0xfff0b8, 0.95).fillTriangle(x + 68 + thrust, y - 44, x + 68 + thrust, y - 22, x + 86 + thrust, y - 33);

    // Khung gỗ bọc giáp sắt nghiêng chống tên
    g.fillStyle(hurt ? 0xb55d4c : 0x4a2e18, 1).fillRoundedRect(x - 54, y - 68, 102, 46, 8);
    g.fillStyle(hurt ? 0xd98068 : 0x2d3545, 1).fillTriangle(x - 58, y - 64, x + 52, y - 64, x - 3, y - 96);
    g.lineStyle(3, 0xd8a248, 0.95).strokeRoundedRect(x - 54, y - 68, 102, 46, 8);
    g.lineStyle(2.5, 0xd8a248, 0.9).strokeTriangle(x - 58, y - 64, x + 52, y - 64, x - 3, y - 96);

    // 2 bánh xe bọc sắt phía trước nhìn ngang
    const ang = (x * 0.045) % (Math.PI * 2);
    for (const wx of [x - 32, x + 26]) {
      const wy = y - 8;
      g.fillStyle(0x2a1b10, 1).fillCircle(wx, wy, 15);
      g.lineStyle(3, 0xc49545, 1).strokeCircle(wx, wy, 15);
      g.lineStyle(2, 0x9c7230, 0.9);
      g.lineBetween(wx - Math.cos(ang) * 13, wy - Math.sin(ang) * 13, wx + Math.cos(ang) * 13, wy + Math.sin(ang) * 13);
      g.lineBetween(wx + Math.sin(ang) * 13, wy - Math.cos(ang) * 13, wx - Math.sin(ang) * 13, wy + Math.cos(ang) * 13);
    }

    // Thanh máu cam-vàng của Xe Công Thành
    const bw = 78;
    const bx = x - bw / 2;
    const by = y - 110;
    scene.bars.fillStyle(0x0d0a08, 0.86).fillRoundedRect(bx - 1.5, by - 1.5, bw + 3, 8, 2);
    scene.bars.fillStyle(0xffb84a, 1).fillRoundedRect(bx, by, bw * Math.max(0, r.hp / r.maxHp), 5, 1.5);
  }
}

export function drawProjectiles(scene: DefenseScene, sim: DefenseSim): void {
  const g = scene.arrowsGfx;
  g.clear();
  const t = sim.time;
  scene.arrows = scene.arrows.filter((a) => t - a.t < (a.fire ? 360 : ARROW_FLIGHT_MS));
  for (const a of scene.arrows) {
    if (t < a.t) continue;
    const dur = a.fire ? 360 : ARROW_FLIGHT_MS;
    const arc = a.fire ? 135 : 60;
    const p = Math.max(0, Math.min(1, (t - a.t) / dur));
    const x = a.fromX + (a.x - a.fromX) * p;
    const y = a.fromY + (a.y - a.fromY) * p - Math.sin(p * Math.PI) * arc;
    const ang = Math.atan2(a.y - a.fromY - Math.cos(p * Math.PI) * arc * Math.PI, a.x - a.fromX);
    const col = a.enemy ? 0xff4d79 : a.fire ? 0xff7b29 : 0xfff1c4;
    const tipCol = a.enemy ? 0xffa3be : a.fire ? 0xffe47a : 0xffd86b;
    g.lineStyle(a.fire ? 3.5 : 3, col, 0.95);
    g.lineBetween(x - Math.cos(ang) * 17, y - Math.sin(ang) * 17, x, y);
    g.fillStyle(tipCol, 1).fillCircle(x, y, a.fire ? 3.8 : 2.6);
  }

  // Đạn Đại Pháo Hắc Hỏa bay cầu vồng từ Pháo Đài Địch kèm vòng cảnh báo vùng nổ trên mặt đất
  scene.cannonBalls = scene.cannonBalls.filter((c) => t - c.t < c.flightMs);
  for (const c of scene.cannonBalls) {
    const p = Math.max(0, Math.min(1, (t - c.t) / c.flightMs));
    if (sim.fort) {
      // Đá của Máy Ném Đá và Máy Bắn Đá.
      g.lineStyle(2, 0xffe2a8, 0.25 + 0.4 * p).strokeEllipse(c.x, c.y + 4, c.radius * 1.6, c.radius * 0.7);
      const sx = c.fromX + (c.x - c.fromX) * p;
      const sy = c.fromY + (c.y - c.fromY) * p - Math.sin(p * Math.PI) * 170;
      g.fillStyle(0x4a4038, 1).fillCircle(sx, sy, 12);
      g.fillStyle(0xa89c8c, 1).fillCircle(sx - 2, sy - 2, 9);
      continue;
    }
    // Vòng đỏ cảnh báo điểm rơi
    g.lineStyle(2.5, 0xff355e, 0.3 + 0.5 * p).strokeEllipse(c.x, c.y + 4, c.radius * 1.5, c.radius * 0.55);
    const x = c.fromX + (c.x - c.fromX) * p;
    const y = c.fromY + (c.y - c.fromY) * p - Math.sin(p * Math.PI) * 155;
    g.fillStyle(0xff2e5f, 0.45).fillCircle(x + 8, y - 4, 15);
    g.fillStyle(0x28091a, 1).fillCircle(x, y, 10.5);
    g.lineStyle(2.5, 0xff6b8b, 0.95).strokeCircle(x, y, 10.5);
    g.fillStyle(0xffc266, 0.95).fillCircle(x - 2, y - 2, 4);
  }

  drawWaterBolts(scene, g, t);
}

/** Đạn thủy tức tầm xa của Vân Long. */
export function drawWaterBolts(scene: HeroFieldScene, g: Phaser.GameObjects.Graphics, t: number): void {
  scene.waterBolts = scene.waterBolts.filter((b) => t - b.t < WATER_BOLT_MS);
  for (const b of scene.waterBolts) {
    const p = Math.max(0, Math.min(1, (t - b.t) / WATER_BOLT_MS));
    const x = b.fromX + (b.x - b.fromX) * p;
    const y = b.fromY + (b.y - b.fromY) * p - Math.sin(p * Math.PI) * 18;
    const ang = Math.atan2(b.y - b.fromY, b.x - b.fromX);
    g.lineStyle(5, 0x3fd0c9, 0.85);
    g.lineBetween(x - Math.cos(ang) * 24, y - Math.sin(ang) * 24, x, y);
    g.fillStyle(0xc8fffb, 0.95).fillCircle(x, y, 5);
  }
}

/** Thợ mỏ hai bên: đi tới mỏ, đào, vác vàng về (khung vẽ 4×4: đứng, đi, đào, vác). */
export function drawMiners(scene: DefenseScene, sim: DefenseSim): void {
  const t = sim.time;
  const seen = new Set<number>();
  const has = scene.textures.exists(LANE_MINER);
  for (const u of sim.units) {
    if (u.kind !== MINER_KIND) continue;
    const fade = u.alive ? 1 : Math.max(0, 1 - (t - u.deadAt) / 600);
    if (fade <= 0) continue;
    seen.add(u.id);
    if (!has) continue;
    let sp = scene.minerSprites.get(u.id);
    if (!sp) {
      sp = scene.add.sprite(u.x, u.y, LANE_MINER, 0).setOrigin(LANE_ART.miner.anchorX / LANE_ART.miner.cellW, LANE_ART.miner.anchorY / LANE_ART.miner.cellH);
      sp.setScale(LANE_MINER_SCALE);
      if (u.side === 'enemy') sp.setTint(0xc8a6ff);
      scene.minerSprites.set(u.id, sp);
    }
    const job = u.job?.state;
    const row = !u.alive ? 0 : job === 'mining' ? 2 : job === 'toBase' ? 3 : u.moving ? 1 : 0;
    const fps = row === 2 ? 5 : row === 0 ? 4 : 8;
    const frame = row * 4 + (Math.floor((t + u.id * 211) / (1000 / fps)) % 4);
    sp.setFrame(frame).setPosition(u.x, u.y).setFlipX(u.facing < 0).setDepth(u.y).setAlpha(fade);
    const hurt = t - u.hurtAt;
    if (u.alive && hurt >= 0 && hurt < 140) sp.setTintFill(0xffffff);
    else if (u.side === 'enemy') sp.setTint(0xc8a6ff);
    else sp.clearTint();
    if (u.alive && u.hp < u.maxHp) {
      const bw = 30;
      scene.bars.fillStyle(0x100d18, 0.82).fillRoundedRect(u.x - bw / 2 - 1, u.y + 5, bw + 2, 5, 2);
      scene.bars.fillStyle(u.side === 'ally' ? 0x69e3a2 : 0xe0566a, 1).fillRoundedRect(u.x - bw / 2, u.y + 6, bw * Math.max(0, u.hp / u.maxHp), 3, 1.5);
    }
  }
  for (const [id, sp] of scene.minerSprites) {
    if (!seen.has(id)) {
      sp.destroy();
      scene.minerSprites.delete(id);
    }
  }
}

/** Màu ánh sáng pha nhẹ (35%) một màu báo hiệu. */
function mixTint(light: number, tint: number): number {
  const ch = (s: number) => Math.round(((light >> s) & 255) * (0.65 + (0.35 * ((tint >> s) & 255)) / 255)) << s;
  return ch(16) | ch(8) | ch(0);
}

export function drawCastle(scene: DefenseScene, sim: DefenseSim): void {
  const light = scene.fortField ? (CITY_LIGHT[scene.art] ?? FIELD_LIGHT[scene.art]) : 0xffffff;
  // Tranh thành sân ba ngả có cả mặt đường nên chỉ ám màu nhẹ, khỏi chớp cả một góc sân.
  const hurt = scene.fortField ? mixTint(light, 0xff9a8a) : 0xff9a8a;
  const strong = scene.fortField ? mixTint(light, 0xb5f0ff) : 0xb5f0ff;
  const age = sim.time - sim.castle.hurtAt;
  if (age >= 0 && age < 160) scene.castleImg.setTint(hurt);
  else if (sim.isFortified()) scene.castleImg.setTint(strong);
  else scene.castleImg.setTint(light);
  const fc = sim.foeCastle;
  if (fc && scene.foeCastleImg) {
    const fage = sim.time - fc.hurtAt;
    if (fc.hp <= 0) {
      // thành địch thất thủ: tối dần
      scene.foeCastleImg.setTint(0x6a5a5a).setAlpha(Math.max(0.7, scene.foeCastleImg.alpha - 0.01));
    } else if (fage >= 0 && fage < 160) scene.foeCastleImg.setTint(hurt);
    else scene.foeCastleImg.setTint(light);
  }
  const pulse = 0.14 + 0.06 * Math.sin(sim.time / 300);
  scene.gateRing
    .setTint(sim.isFortified() ? 0x5ee7ff : sim.isWarDrumActive() ? 0xff9d3b : 0xffd86b)
    .setAlpha(scene.phase === 'fight' ? (sim.isFortified() || sim.isWarDrumActive() ? pulse + 0.16 : pulse) : 0.1);

  if (scene.enemyCastleImg && sim.enemyCastle) {
    const eAge = sim.time - sim.enemyCastle.hurtAt;
    field.tintEnemyCastle(scene, eAge >= 0 && eAge < 150);
    scene.enemyGateRing?.setAlpha(scene.phase === 'fight' ? 0.22 + 0.08 * Math.sin(sim.time / 240) : 0.12);
  }
}
