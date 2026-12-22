/** Sân Bảo vệ thành và Công thành: máy quay, nền sân, mỏ vàng, thành ta và thành địch. */
import { fieldKey } from '../../config/fields';
import type { DefenseScene } from '../DefenseScene';
import * as structures from './structures';
import Phaser from 'phaser';
import { DefenseSim } from '../../battle/DefenseSim';
import { textureFor } from '../../config/buildings';
import { CIVS } from '../../config/civilizations';
import { civSiegeFortress, civSiegeLevel } from '../../config/siegeCivs';
import { FIELD, SIEGE_FIELD, siegeFortress } from '../../config/defense';
import { MINER_KIND, LANE, LANE_FIELD, laneFoeOfSiege, laneSide, type LaneFoe } from '../../config/lane';
import LANE_ART from '../../config/laneArt.json';
import { pvpLaneFoe } from '../../config/pvp';
import { type LaneHudInfo } from '../../ui/defense/DefenseHud';
import { activeKingdomCiv } from '../../world/BuildingArt';
import {
  CASTLE_GATE,
  SIEGE_BASTION,
  BASTION_H,
  LANE_CASTLE_ALLY,
  LANE_CASTLE_FOE,
  LANE_MINE,
  FIELD_ART_H,
  FIELD_ROAD_MID,
  LANE_BG_SCALE,
  LANE_BG_SCALE_X,
  LANE_GATE_ALLY,
  LANE_GATE_FOE,
  LANE_CASTLE_H,
  LANE_MINE_H,
} from './shared';

export function fieldMaxX(scene: DefenseScene): number {
  return scene.wideField ? LANE_FIELD.width : FIELD.width;
}

export function clampCam(scene: DefenseScene, x: number): number {
  const half = scene.viewW / 2;
  const left = scene.wideField ? half - 260 : half - 40;
  return Math.min(fieldMaxX(scene) + (scene.wideField ? 260 : 100) - half, Math.max(left, x));
}

export function followCamera(scene: DefenseScene, sim: DefenseSim, dt: number): void {
  if (scene.time.now > scene.manualCamUntil) {
    const foes = sim.enemies();
    const allies = sim.allies();
    const fighters = scene.laneFoe ? foes.filter((e) => e.kind !== MINER_KIND) : foes;
    const enemyFront = fighters.length ? Math.min(...fighters.map((e) => e.x)) : scene.laneFoe ? scene.fieldW - FIELD.gateX : FIELD.gateX + 400;
    const allyFront = allies.length ? Math.max(...allies.map((a) => a.x)) : FIELD.gateX;
    let target = Math.min(enemyFront, allyFront + 200) - scene.viewW * (scene.narrow ? 0.2 : 0.15);
    // Megumi giữ thành (khi người chơi không tự điều khiển): máy quay theo mặt trận của thức thần, không giữ Megumi trong khung.
    const c = sim.pilotUnit() ?? (sim.megumiHolding() && !scene.piloting ? null : sim.commander);
    if (c?.alive) {
      const margin = scene.viewW / 2 - (scene.narrow ? 70 : 110);
      target = Math.min(c.x + margin, Math.max(c.x - margin, target));
    }
    target = clampCam(scene, target);
    scene.camX += (target - scene.camX) * Math.min(1, dt / 400);
  }
  scene.cameras.main.centerOn(scene.camX, scene.camY);
}

export function laneInfo(scene: DefenseScene): LaneHudInfo | null {
  if (!scene.laneFoe) return null;
  const f = siegeFort(scene);
  return {
    name: f.name,
    foe: f.foe,
    level: scene.laneFoe.level,
    towerFromEdge: scene.laneFoe.towerFromEdge,
    timeLimitMs: scene.laneFoe.pvp?.timeLimitMs,
    pvp: scene.pvp ? { practice: !scene.pvp.id, raid: scene.pvp.mode === 'raid', gain: scene.pvp.gain, loss: scene.pvp.loss } : undefined,
  };
}

/** Sân công thành: nền dài, hai thành ở hai đầu, mỗi bên một mỏ vàng. */
export function drawLaneField(scene: DefenseScene): void {
  const W = scene.fieldW;
  const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
  scene.cameras.main.setBackgroundColor(0x080f1c);
  const key = fieldKey(scene.art);
  if (scene.textures.exists(key)) {
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const tileW = scene.textures.get(key).getSourceImage().width * LANE_BG_SCALE_X;
    // Tranh gốc ở giữa sân, hai bên nối bản lật gương. Chỗ nối nằm sau hai thành và chồng nhau 2 px để không hở vệt.
    for (const n of [-1, 0, 1]) {
      scene.add
        .image(W / 2 + n * (tileW - 2), laneMid, key)
        .setOrigin(0.5, FIELD_ROAD_MID)
        .setScale(LANE_BG_SCALE_X, LANE_BG_SCALE)
        .setFlipX(n !== 0)
        .setDepth(-20);
    }
    const h = FIELD_ART_H * LANE_BG_SCALE;
    const top = laneMid - h * FIELD_ROAD_MID;
    const bottom = top + h;
    valleyShadeTexture(scene);
    scene.add.image(W / 2, bottom, 'valley-shade').setOrigin(0.5, 1).setDepth(-19).setDisplaySize(W + 6000, 70);
    scene.add.image(W / 2, top, 'valley-shade').setOrigin(0.5, 0).setFlipY(true).setDepth(-19).setDisplaySize(W + 6000, 260);
    const g = scene.add.graphics().setDepth(-19);
    g.fillStyle(0x080f1c, 1).fillRect(-3000, bottom - 1, W + 6000, 1600);
    g.fillStyle(0x080f1c, 1).fillRect(-3000, top - 1600, W + 6000, 1601);
  } else {
    drawFieldFallback(scene);
  }
  for (const side of scene.laneFoe ? (['ally', 'enemy'] as const) : (['ally'] as const)) placeMine(scene, side);
  const allyKey = scene.textures.exists(LANE_CASTLE_ALLY) ? LANE_CASTLE_ALLY : CASTLE_GATE;
  scene.castleImg = scene.add.image(FIELD.gateX - 10, FIELD.laneBottom - 30, allyKey).setOrigin(allyKey === CASTLE_GATE ? 0.67 : LANE_GATE_ALLY, 1);
  scene.castleImg.setScale(LANE_CASTLE_H / scene.castleImg.height).setDepth(FIELD.laneTop - 20);
  const foeX = W - FIELD.gateX + 10;
  if (!scene.laneFoe) {
    // Tử Thủ Vô Tận: chỉ có thành ta, quái kéo đến từ cuối đường.
  } else if (scene.textures.exists(LANE_CASTLE_FOE)) {
    scene.foeCastleImg = scene.add.image(foeX, FIELD.laneBottom - 30, LANE_CASTLE_FOE).setOrigin(LANE_GATE_FOE, 1);
  } else {
    scene.foeCastleImg = scene.add.image(foeX, FIELD.laneBottom - 30, allyKey).setOrigin(LANE_GATE_ALLY, 1).setFlipX(true).setTint(0x9a7ab8);
  }
  if (scene.foeCastleImg) scene.foeCastleImg.setScale(LANE_CASTLE_H / scene.foeCastleImg.height).setDepth(FIELD.laneTop - 20);
  if (scene.laneFoe?.tower && scene.textures.exists(SIEGE_BASTION)) {
    // Trụ Hộ Thành của phe địch giữa đường, cùng tranh với Công Thành Chiến cũ.
    scene.bastionImg = scene.add.image(W - (scene.laneFoe.towerFromEdge ?? LANE.towerFromEdge), structures.bastionBaseY(), SIEGE_BASTION).setOrigin(0.5, 0.96);
    scene.bastionImg.setScale(BASTION_H / scene.bastionImg.height).setDepth(structures.bastionBaseY() - 40);
  }
  scene.gateRing = scene.add
    .image(FIELD.gateX + 10, laneMid, 'fx-shock')
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffd86b)
    .setAlpha(0.18)
    .setScale(0.9, 0.32)
    .setDepth(2);
}

export function drawField(scene: DefenseScene): void {
  if (scene.wideField) {
    drawLaneField(scene);
    return;
  }
  if (scene.textures.exists(fieldKey(scene.art))) drawFieldPainting(scene);
  else drawFieldFallback(scene);
  placeCastle(scene);
  placeMine(scene, 'ally');
}

/** Mỏ vàng của một bên, cách mép sân bên đó LANE_FIELD.mineFromEdge. */
export function placeMine(scene: DefenseScene, side: 'ally' | 'enemy'): void {
  if (!scene.textures.exists(LANE_MINE)) return;
  const me = laneSide(side, scene.fieldW);
  const img = scene.add.image(me.mineX, FIELD.laneTop + 34, LANE_MINE).setOrigin(0.5, 1 - LANE_ART.mine.groundFromBottom / LANE_ART.mine.h);
  img.setScale(LANE_MINE_H / img.height).setDepth(FIELD.laneTop - 30);
  if (side === 'enemy') img.setFlipX(true).setTint(0xd8c4ff);
}

/** Dải chuyển sang màu tối, che mép tranh nền. */
function valleyShadeTexture(scene: DefenseScene): void {
  if (!scene.textures.exists('valley-shade')) {
    const tex = scene.textures.createCanvas('valley-shade', 4, 128);
    if (tex) {
      const ctx = tex.getContext();
      const shade = ctx.createLinearGradient(0, 0, 0, 128);
      shade.addColorStop(0, 'rgba(8,15,28,0)');
      shade.addColorStop(1, '#080f1c');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 4, 128);
      tex.refresh();
    }
  }
}

export function drawFieldPainting(scene: DefenseScene): void {
  scene.cameras.main.setBackgroundColor(0x080f1c);
  const mid = (FIELD.laneTop + FIELD.laneBottom) / 2;
  scene.valley = scene.add.image(fieldMaxX(scene) / 2, mid, fieldKey(scene.art)).setOrigin(0.5, 0.78).setDepth(-20);
  scene.textures.get(fieldKey(scene.art)).setFilter(Phaser.Textures.FilterMode.LINEAR);
  scene.add.rectangle(800, mid, 6700, 3200, 0x080e23, 0.18).setDepth(-19);
  valleyShadeTexture(scene);
  scene.valleyShade = scene.add.image(0, 0, 'valley-shade').setOrigin(.5, 1).setDepth(-17);
}

/** Mép đường nằm ở 64% và 93% chiều cao tranh. Giữ nguyên trục ngang khi xoay màn hình. */
export function fitPainting(scene: DefenseScene, visibleH: number): void {
  if (!scene.valley) return;
  const view = scene.scale.width / scene.cameras.main.zoom;
  const width = fieldMaxX(scene) + Math.max(290, view - scene.viewW + 240);
  const height = Math.max(847, (500 - scene.camY + visibleH / 2 + 12) / 0.78);
  scene.valley.setDisplaySize(Math.max(width, height * 1.65), height);
  const bottom = scene.valley.y + height * (1 - scene.valley.originY);
  scene.valleyShade?.setPosition(scene.valley.x, bottom - 1).setDisplaySize(scene.valley.displayWidth, 104);
}

export function drawFieldFallback(scene: DefenseScene): void {
  const top = FIELD.laneTop - 70;
  const map = scene.add.image(FIELD.width / 2, top, 'map').setDepth(-20).setTint(0x56607a);
  map.setScale(Math.max((FIELD.width * 1.5) / map.width, 1));
  map.setOrigin(0.5, 0.8);
  const sky = scene.add.graphics().setDepth(-19);
  sky.fillGradientStyle(0x0d1222, 0x0d1222, 0x0d1222, 0x0d1222, 0.8, 0.8, 0.1, 0.1);
  sky.fillRect(-900, -1000, FIELD.width + 1800, top + 1000);

  if (!scene.textures.exists('defense-floor')) {
    const W = 1800;
    const Hh = 820;
    const tex = scene.textures.createCanvas('defense-floor', W, Hh);
    if (tex) {
      const ctx = tex.getContext();
      const g = ctx.createLinearGradient(0, 0, 0, Hh);
      g.addColorStop(0, 'rgba(42, 66, 30, 0)');
      g.addColorStop(0.11, 'rgba(61, 90, 44, 0.96)');
      g.addColorStop(0.22, '#3d5a2c');
      g.addColorStop(1, '#25381c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, Hh);
      const road = ctx.createLinearGradient(0, 78, 0, 286);
      road.addColorStop(0, 'rgba(120,96,64,0)');
      road.addColorStop(0.16, 'rgba(120,96,64,0.85)');
      road.addColorStop(0.84, 'rgba(98,76,50,0.85)');
      road.addColorStop(1, 'rgba(98,76,50,0)');
      ctx.fillStyle = road;
      ctx.fillRect(0, 78, W, 208);
      for (let i = 0; i < 1400; i++) {
        const light = Math.random() < 0.5;
        ctx.fillStyle = `rgba(${light ? '220,240,170' : '0,0,0'},${Math.random() * 0.08})`;
        ctx.fillRect(Math.random() * W, Math.random() * Hh, 2 + Math.random() * 7, 1 + Math.random() * 3);
      }
      tex.refresh();
    }
  }
  scene.add.image(-100, top - 36, 'defense-floor').setOrigin(0, 0).setDepth(-10);
}

export function placeCastle(scene: DefenseScene): void {
  if (scene.textures.exists(CASTLE_GATE)) {
    scene.castleImg = scene.add.image(FIELD.gateX - 40, FIELD.laneBottom - 34, CASTLE_GATE).setOrigin(0.67, 1);
    scene.castleImg.setScale(360 / scene.castleImg.height);
  } else {
    const key = textureFor('townhall', scene.castleLevel, activeKingdomCiv());
    const texKey = scene.textures.exists(key) ? key : 'townhall';
    scene.castleImg = scene.add.image(FIELD.castleX, FIELD.laneBottom - 40, texKey).setOrigin(0.5, 1);
    if (scene.castleImg.height > 0) scene.castleImg.setScale(330 / scene.castleImg.height);
  }
  scene.castleImg.setDepth(FIELD.laneTop - 20);
  scene.gateRing = scene.add
    .image(FIELD.gateX + 10, (FIELD.laneTop + FIELD.laneBottom) / 2, 'fx-shock')
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffd86b)
    .setAlpha(0.18)
    .setScale(0.9, 0.32)
    .setDepth(2);

  if (scene.mode === 'siege') {
    if (scene.foeCiv) {
      // Thành địch là Nhà chính bậc cao nhất của nền văn minh đó (cầu thang quay về phía quân ta).
      const key = textureFor('townhall', 25, scene.foeCiv);
      const texKey = scene.textures.exists(key) ? key : 'townhall';
      scene.enemyCastleImg = scene.add.image(SIEGE_FIELD.enemyCastleX - 10, FIELD.laneBottom - 20, texKey).setOrigin(0.5, 1);
      if (scene.enemyCastleImg.height > 0) scene.enemyCastleImg.setScale(360 / scene.enemyCastleImg.height);
    } else if (scene.textures.exists(CASTLE_GATE)) {
      scene.enemyCastleImg = scene.add
        .image(SIEGE_FIELD.enemyGateX + 44, FIELD.laneBottom - 34, CASTLE_GATE)
        .setOrigin(0.33, 1)
        .setFlipX(true);
      scene.enemyCastleImg.setScale(375 / scene.enemyCastleImg.height);
    } else {
      const key = textureFor('townhall', 25, 'longtoc');
      const texKey = scene.textures.exists(key) ? key : 'townhall';
      scene.enemyCastleImg = scene.add
        .image(SIEGE_FIELD.enemyCastleX, FIELD.laneBottom - 40, texKey)
        .setOrigin(0.5, 1)
        .setFlipX(true);
      if (scene.enemyCastleImg.height > 0) scene.enemyCastleImg.setScale(345 / scene.enemyCastleImg.height);
    }
    scene.enemyCastleImg.setDepth(FIELD.laneTop - 20);
    if (scene.textures.exists(SIEGE_BASTION)) {
      // Trụ Hộ Thành đứng giữa đường: quân phía sau (y nhỏ hơn) bị trụ che, quân phía trước đè lên trụ.
      scene.bastionImg = scene.add.image(SIEGE_FIELD.bastionX, structures.bastionBaseY(), SIEGE_BASTION).setOrigin(0.5, 0.96);
      scene.bastionImg.setScale(BASTION_H / scene.bastionImg.height).setDepth(structures.bastionBaseY() - 40);
    }
    tintEnemyCastle(scene, false);
    scene.enemyGateRing = scene.add
      .image(SIEGE_FIELD.enemyGateX - 10, (FIELD.laneTop + FIELD.laneBottom) / 2, 'fx-shock')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff3b5c)
      .setAlpha(0.24)
      .setScale(1.0, 0.35)
      .setDepth(2);
  }
}

/** Pháo Đài Hắc Ám nhuộm đá tối; thành của nền văn minh giữ màu gốc. Trúng đòn thì loé đỏ. */
export function tintEnemyCastle(scene: DefenseScene, hurt: boolean): void {
  const img = scene.enemyCastleImg;
  if (!img) return;
  if (hurt) img.setTint(0xffb3c1);
  else if (scene.foeCiv) img.clearTint();
  else img.setTint(0x8a7c9c);
}

/** Pháo đài đang đánh: tên, phe giữ thành, cấp đề xuất và bậc khó. */
export function siegeFort(scene: DefenseScene): { name: string; foe: string; level: number; power: number } {
  if (scene.pvp) {
    const level = Math.max(1, ...scene.pvp.defense.guards.map((g) => g.level));
    return { name: `Thành của ${scene.pvp.name}`, foe: scene.pvp.name, level, power: 1 };
  }
  const civ = scene.foeCiv;
  if (civ) {
    const f = civSiegeFortress(civ, scene.stage);
    return { name: f.name, foe: CIVS[civ].name, level: f.recommendedLevel, power: civSiegeLevel(scene.stage) };
  }
  const f = siegeFortress(scene.stage);
  return { name: f.name, foe: 'Quân Hắc Ám', level: f.recommendedLevel, power: scene.stage };
}

export function siegeLaneFoe(scene: DefenseScene): LaneFoe {
  if (scene.pvp) return pvpLaneFoe(scene.pvp.defense);
  const f = siegeFort(scene);
  return laneFoeOfSiege(f.level, f.power, scene.foeCiv);
}
