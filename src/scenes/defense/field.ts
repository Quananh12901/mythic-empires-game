/** Sân Bảo vệ thành và Công thành: máy quay, nền sân, mỏ vàng, thành ta và thành địch. */
import { fieldKey } from '../../config/fields';
import type { DefenseScene } from '../DefenseScene';
import * as structures from './structures';
import Phaser from 'phaser';
import { DefenseSim } from '../../battle/DefenseSim';
import { CIVS } from '../../config/civilizations';
import { civSiegeFortress, civSiegeLevel } from '../../config/siegeCivs';
import { FIELD, siegeFortress } from '../../config/defense';
import { MINER_KIND, LANE, LANE_FIELD, laneFoeOfSiege, laneSide, type LaneFoe } from '../../config/lane';
import LANE_ART from '../../config/laneArt.json';
import { pvpFortSetup, pvpLaneFoe, towerCell } from '../../config/pvp';
import { FORT_FIELD, FORT_PLANS, fortCell, fortOfSiege } from '../../config/fort';
import { type LaneHudInfo } from '../../ui/defense/DefenseHud';
import {
  CASTLE_GATE,
  CITY,
  CITY_ALLY,
  CITY_EDGE,
  CITY_FOE,
  FIELD_LIGHT,
  YARD,
  YARD_LIGHT,
  YARD_LOOK,
  SIEGE_BASTION,
  BASTION_H,
  LANE_CASTLE_ALLY,
  LANE_MINE,
  FIELD_ART_H,
  FIELD_ROAD_MID,
  LANE_BG_SCALE,
  LANE_BG_SCALE_X,
  LANE_GATE_ALLY,
  LANE_CASTLE_H,
  LANE_MINE_H,
} from './shared';

export function fieldMaxX(scene: DefenseScene): number {
  return scene.wideField ? LANE_FIELD.width : FIELD.width;
}

export function clampCam(scene: DefenseScene, x: number): number {
  const half = scene.viewW / 2;
  // Sân ba ngả: máy quay dừng đúng ở mép tranh thành.
  const left = scene.fortField ? half - CITY_EDGE : half - 260;
  const right = scene.laneFoe ? CITY_EDGE : scene.wideField ? 260 : 100;
  return Math.min(fieldMaxX(scene) + right - half, Math.max(left, x));
}

/** Chỗ máy quay tự đứng: màn hẹp thì chừa phần lớn khung cho công sự, muốn ngắm phố thì kéo tay. */
export function restCam(scene: DefenseScene, x: number): number {
  return clampCam(scene, scene.narrow && scene.fortField ? Math.max(x, FIELD.gateX - 90 + scene.viewW / 2) : x);
}

export function followCamera(scene: DefenseScene, sim: DefenseSim, dt: number): void {
  if (scene.time.now > scene.manualCamUntil) {
    const foes = sim.enemies().filter((e) => !e.struct);
    const allies = sim.allies().filter((a) => !a.struct);
    const fighters = scene.laneFoe ? foes.filter((e) => e.kind !== MINER_KIND) : foes;
    const enemyFront = fighters.length ? Math.min(...fighters.map((e) => e.x)) : scene.laneFoe ? scene.fieldW - FIELD.gateX : FIELD.gateX + 400;
    const allyFront = allies.length ? Math.max(...allies.map((a) => a.x)) : FIELD.gateX;
    let target = Math.min(enemyFront, allyFront + 200) - scene.viewW * (scene.narrow ? 0.2 : 0.15);
    // Megumi giữ thành (khi người chơi không tự điều khiển): máy quay theo mặt trận của thức thần, không giữ Megumi trong khung.
    let c = sim.pilotUnit() ?? (sim.megumiHolding() && !scene.piloting ? null : sim.commander);
    // Tướng tự đánh mà ở quá xa mũi tiến công (giữ nhà, khí tài đi trước) thì theo mũi tiến công.
    if (c && !scene.piloting && scene.laneFoe && allyFront - c.x > scene.viewW * 0.7) c = null;
    if (c?.alive) {
      const margin = scene.viewW / 2 - (scene.narrow ? 70 : 110);
      target = Math.min(c.x + margin, Math.max(c.x - margin, target));
    }
    target = restCam(scene, target);
    scene.camX += (target - scene.camX) * Math.min(1, dt / 400);
  }
  scene.cameras.main.centerOn(scene.camX, scene.camY);
}

/** Điều trinh sát thấy trước trận: bố phòng địch và kiểu bày của pháo đài máy. */
function scoutInfo(scene: DefenseScene): LaneHudInfo['scout'] {
  if (scene.pvp) return { list: pvpFortSetup(scene.pvp.defense).enemy, tower: towerCell(scene.pvp.defense.tower) };
  const f = siegeFort(scene);
  const s = fortOfSiege(f.level, f.power);
  return { list: s.enemy, tower: fortCell(3, 1), plan: `${FORT_PLANS[s.plan].name}: ${FORT_PLANS[s.plan].note.toLowerCase()}.` };
}

export function laneInfo(scene: DefenseScene): LaneHudInfo | null {
  if (!scene.laneFoe) return null;
  const f = siegeFort(scene);
  return {
    name: f.name,
    foe: f.foe,
    level: scene.laneFoe.level,
    towerFromEdge: scene.laneFoe.towerFromEdge,
    scout: scoutInfo(scene),
    timeLimitMs: scene.laneFoe.pvp?.timeLimitMs,
    pvp: scene.pvp ? { practice: !scene.pvp.id, raid: scene.pvp.mode === 'raid', gain: scene.pvp.gain, loss: scene.pvp.loss } : undefined,
  };
}

/** Nền dài nối gương, dùng cho Công thành, Tử Thủ và mọi sân ba ngả. */
function drawLongBackground(scene: DefenseScene): void {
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
}

/** Sân lát đá và tường lũy nối vào thành: công sự đứng trong đó chứ không trơ giữa đường. */
function placeYard(scene: DefenseScene, side: 'ally' | 'enemy', reach: number): void {
  if (!scene.textures.exists(YARD)) return;
  const flip = side === 'ally';
  scene.add
    .image(flip ? reach : scene.fieldW - reach, YARD_LOOK.roadTopY, YARD)
    .setOrigin(flip ? 1 : 0, YARD_LOOK.roadTop / scene.textures.get(YARD).getSourceImage().height)
    .setFlipX(flip)
    .setScale(YARD_LOOK.scale)
    .setTint(YARD_LIGHT[scene.art] ?? FIELD_LIGHT[scene.art])
    .setDepth(-18);
}

/** Sân ba ngả: thành ba cổng của ta, thêm thành địch ở Công thành và Đấu người chơi. */
function placeCities(scene: DefenseScene): void {
  const y = FIELD.laneBottom + 20;
  const put = (x: number, key: string, flip: boolean) =>
    scene.add
      .image(x, y, key)
      .setOrigin(flip ? 1 - CITY.gateX : CITY.gateX, CITY.groundY)
      .setFlipX(flip)
      .setDisplaySize(CITY.h, CITY.h)
      .setDepth(FIELD.laneTop - 20);
  scene.castleImg = put(FIELD.gateX, CITY_ALLY, false);
  if (scene.laneFoe) scene.foeCastleImg = put(scene.fieldW - FIELD.gateX, CITY_FOE, true);
}

/** Tử Thủ: sân một đường, chỉ có thành ta với tranh thành cũ. */
function placeLaneCastle(scene: DefenseScene): void {
  const key = scene.textures.exists(LANE_CASTLE_ALLY) ? LANE_CASTLE_ALLY : CASTLE_GATE;
  scene.castleImg = scene.add.image(FIELD.gateX - 10, FIELD.laneBottom - 30, key).setOrigin(key === CASTLE_GATE ? 0.67 : LANE_GATE_ALLY, 1);
  scene.castleImg.setScale(LANE_CASTLE_H / scene.castleImg.height).setDepth(FIELD.laneTop - 20);
}

/** Vòng sáng trước cổng thành ta (đổi màu khi Gia Cố, Trống Trận). */
function addGateRing(scene: DefenseScene): void {
  const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
  scene.gateRing = scene.add
    .image(FIELD.gateX + 10, laneMid, 'fx-shock')
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffd86b)
    .setAlpha(0.18)
    .setScale(0.9, 0.32)
    .setDepth(2);
}

/** Sân dài: nền, thành hai đầu và Trụ Hộ Thành của địch. */
export function drawLaneField(scene: DefenseScene): void {
  const W = scene.fieldW;
  drawLongBackground(scene);
  if (!scene.laneFoe) placeMine(scene);
  if (scene.laneFoe) {
    placeYard(scene, 'ally', YARD_LOOK.shortReach);
    placeYard(scene, 'enemy', YARD_LOOK.reach);
  }
  if (scene.laneFoe) placeCities(scene);
  else placeLaneCastle(scene);
  if (scene.laneFoe?.tower && scene.textures.exists(SIEGE_BASTION)) {
    // Trụ Hộ Thành của phe địch giữa đường, cùng tranh với Công Thành Chiến cũ.
    scene.bastionImg = scene.add.image(W - (scene.laneFoe.towerFromEdge ?? LANE.towerFromEdge), structures.bastionBaseY(), SIEGE_BASTION).setOrigin(0.5, 0.96);
    scene.bastionImg.setScale(BASTION_H / scene.bastionImg.height).setDepth(structures.bastionBaseY() - 40);
  }
  addGateRing(scene);
}

export function drawField(scene: DefenseScene): void {
  if (scene.wideField) {
    drawLaneField(scene);
    return;
  }
  drawLongBackground(scene);
  placeYard(scene, 'ally', YARD_LOOK.reach);
  placeCities(scene);
  addGateRing(scene);
  placeMine(scene);
}

/** Mỏ vàng của ta ở Thủ thành và Tử Thủ, cách mép trái LANE_FIELD.mineFromEdge. */
export function placeMine(scene: DefenseScene): void {
  if (!scene.textures.exists(LANE_MINE)) return;
  const me = laneSide('ally', scene.fieldW);
  const img = scene.add.image(me.mineX, scene.fortField ? FORT_FIELD.laneTop + 16 : FIELD.laneTop + 34, LANE_MINE).setOrigin(0.5, 1 - LANE_ART.mine.groundFromBottom / LANE_ART.mine.h);
  img.setScale(LANE_MINE_H / img.height).setDepth(FIELD.laneTop - 30).setTint(FIELD_LIGHT[scene.art]);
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
  return { ...laneFoeOfSiege(f.level, f.power, scene.foeCiv), towerFromEdge: fortOfSiege(f.level, f.power).towerFromEdge };
}
