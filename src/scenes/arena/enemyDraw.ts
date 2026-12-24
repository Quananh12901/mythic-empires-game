/** Vẽ đối thủ, trạng thái, thanh máu, vùng chiêu và vàng trên sân Đấu trường. */
import type { ArenaScene } from '../ArenaScene';
import * as heroDraw from './heroDraw';
import * as arenaEvents from './events';
import * as stage from './stage';
import { ARENA, BattleSim, type Unit } from '../../battle/BattleSim';
import { EnemyRig } from '../../battle/EnemyRig';
import { SheetRig, sheetKey } from '../../battle/SheetRig';
import { shakeScreen, SHAKE_PX } from '../../battle/screenShake';
import { FOREST_UNITS, forestIdOf, skillDef, type ForestUnitId } from '../../config/forest';
import { shikiHeight } from '../../battle/ShikigamiRenderer';
import { SKILL_TUNING } from '../../config/heroes';
import LANE_ART from '../../config/laneArt.json';
import { PROP_HEIGHT } from './bossArt';
import { BASE, UPPER_LIFT, LANE_MINER, ARENA_MINER_SCALE } from './shared';

/** Vẽ hiệu ứng choáng, thiêu đốt, làm chậm và lơ lửng trọng lực thấp trên kẻ địch. */
export function drawEnemyStatuses(scene: ArenaScene, sim: BattleSim, dtVis: number): void {
  const g = scene.statusGfx;
  g.clear();
  if (scene.phase === 'deploy') return;
  const moon = sim.isMoonDomainActive();
  // Tướng trúng hơi băng, bị đóng băng hoặc trúng độc của quái.
  const h = sim.player.hero;
  if (h.alive) {
    const pulse = 0.6 + 0.25 * Math.sin(scene.vis * 0.012);
    if (sim.time < h.slowedUntil) g.lineStyle(2.4, 0x9fdcff, pulse).strokeEllipse(h.x, h.y + 3, 74, 24);
    if (sim.time < h.bleedUntil) g.lineStyle(2.4, 0x9be36a, pulse).strokeEllipse(h.x, h.y + 3, 62, 19);
    if (sim.time < h.stunnedUntil) g.fillStyle(0xbfeaff, 0.28).fillEllipse(h.x, h.y + 3, 70, 24);
  }
  for (const e of sim.enemies()) {
    if (!e.alive) continue;
    const eh = enemyHeight(e);
    // 1) Lơ lửng giảm trọng lực hoặc làm chậm: vòng ánh trăng xanh ngọc dưới chân
    if (moon || sim.time < e.slowedUntil) {
      const pulse = 0.5 + 0.25 * Math.sin(scene.vis * 0.01 + e.id);
      g.lineStyle(2.2, 0x4fd1c5, pulse);
      g.strokeEllipse(e.x, e.y + 2, 58, 18);
    }
    // 2) Thiêu đốt (Bá Vương Trảm): vòng lửa đỏ cam + tàn lửa bốc lên
    if (sim.time < e.burnUntil) {
      g.lineStyle(2.4, 0xff5a28, 0.65 + 0.2 * Math.sin(scene.vis * 0.018 + e.id));
      g.strokeEllipse(e.x, e.y + 2, 54, 16);
      if (!scene.fx.reduced && Math.random() < dtVis * 0.018) {
        scene.fx.spark(e.x + (Math.random() - 0.5) * 24, e.y - eh * 0.45, 'R', 0.45, 1);
      }
    }
    // 3) Choáng (Ma Thần Giáng Thế): 3 ngôi sao vàng quay quanh đỉnh đầu
    if (sim.time < e.stunnedUntil) {
      const cy = e.y - eh - 26;
      for (let k = 0; k < 3; k++) {
        const ang = scene.vis * 0.008 + (k * Math.PI * 2) / 3;
        const sx = e.x + Math.cos(ang) * 22;
        const sy = cy + Math.sin(ang) * 6;
        g.fillStyle(0xffde6a, 0.95).fillCircle(sx, sy, 3.5);
        g.lineStyle(1.2, 0xc8322b, 0.85).strokeCircle(sx, sy, 4.5);
      }
    }
  }
}

/** Chiều cao hiển thị của đối thủ (px thế giới), dùng cho thanh máu và số sát thương. */
export function enemyHeight(u: Unit): number {
  if (u.shiki) return shikiHeight(u);
  if (u.prop) return PROP_HEIGHT[u.prop.kind] + 6;
  const fid = forestIdOf(u.look);
  if (fid) return 185 * BASE * (SheetRig.available(fid) ? FOREST_UNITS[fid].height : FOREST_UNITS[fid].fallback.scale);
  return 185 * BASE * (u.look === 'shadowBoss' ? 1.12 : 1);
}

export function drawEnemy(scene: ArenaScene, e: Unit, heroFrozen: boolean): void {
  // Vật boss dựng trên sân (Tâm Rễ, bình linh hồn).
  if (e.prop) {
    scene.bossActors.drawProp(e);
    return;
  }
  const moonLift = e.alive && scene.moonAlpha > 0.05 ? scene.moonAlpha * (10 + 5 * Math.sin(scene.vis / 250 + e.id * 1.7)) : 0;
  const fid = forestIdOf(e.look);
  if (fid && SheetRig.available(fid)) {
    drawSheetEnemy(scene, e, fid, moonLift);
    return;
  }
  let rig = scene.enemyRigs.get(e.id);
  if (!rig) {
    rig = new EnemyRig(scene, BASE);
    scene.enemyRigs.set(e.id, rig);
  }
  const hurtAge = scene.vis - e.hurtAt;
  const hurt = heroFrozen && hurtAge < 120 ? 1 : Math.max(0, 1 - hurtAge / 140);
  const knock = stage.knockOf(scene, e.id);
  const punchT = e.action?.kind === 'enemyPunch' && scene.vis < e.action.end ? scene.vis - e.action.start : -1;
  rig.update({
    look: e.look,
    x: e.x,
    y: e.y - moonLift - upperLift(scene, e),
    facing: e.facing,
    time: scene.enemyVis + e.id * 137,
    moving: e.moving,
    punchT,
    hurt,
    knock,
    alive: e.alive,
    deadT: e.alive ? 0 : scene.vis - (scene.deadAt.get(e.id) ?? scene.vis),
  });
}

/** Bá Long Trảo Quyền: địch bị móc bay lên rồi rơi xuống trong thời gian bị hất. */
export function upperLift(scene: ArenaScene, e: Unit): number {
  const at = scene.liftAt.get(e.id);
  if (at === undefined) return 0;
  const u = (scene.vis - at) / SKILL_TUNING.balongtrao.airMs;
  if (u < 0 || u >= 1) return 0;
  return UPPER_LIFT * Math.sin(u * Math.PI) * (u < 0.5 ? 1 : 1 - 0.15 * (u - 0.5));
}

export function drawSheetEnemy(scene: ArenaScene, e: Unit, fid: ForestUnitId, moonLift = 0): void {
  // Tranh vừa tải xong giữa chừng: bỏ hình tạm đang vẽ.
  const temp = scene.enemyRigs.get(e.id);
  if (temp) {
    temp.destroy();
    scene.enemyRigs.delete(e.id);
  }
  let rig = scene.sheetRigs.get(e.id);
  if (!rig) {
    rig = new SheetRig(scene, fid, 185 * BASE * FOREST_UNITS[fid].height);
    scene.sheetRigs.set(e.id, rig);
  }
  const a = e.action && scene.vis < e.action.end ? e.action : null;
  const knock = stage.knockOf(scene, e.id);
  // Ngã nhanh, nằm một lúc, rồi dựng dậy ở phần ba cuối.
  const rise = a?.kind === 'spawn' && e.reviveUsed ? (scene.vis - a.start) / (a.end - a.start) : -1;
  rig.update({
    x: e.x,
    y: e.y - moonLift - upperLift(scene, e),
    facing: e.facing,
    time: scene.enemyVis + e.id * 137,
    moving: e.moving,
    alive: e.alive,
    fallen: rise < 0 ? 0 : rise < 0.12 ? rise / 0.12 : rise < 0.65 ? 1 : Math.max(0, 1 - (rise - 0.65) / 0.35),
    attackT: a?.kind === 'enemyPunch' ? scene.vis - a.start : -1,
    skill: a?.kind === 'enemySkill' && a.skill ? { id: a.skill, t: scene.vis - a.start, duration: a.end - a.start } : null,
    hurtAge: scene.vis - e.hurtAt,
    spawnT: e.calledBy !== undefined ? (a?.kind === 'spawn' ? scene.vis - a.start : 1e9) : scene.phase === 'deploy' || scene.hadIntro ? 1e9 : scene.vis,
    deadT: e.alive ? 0 : scene.vis - (scene.deadAt.get(e.id) ?? scene.vis),
    knock,
    ...(e.boss && scene.sim ? scene.bossActors.look(scene.sim, e) : null),
  });
}

/** Hiệu ứng kỹ năng boss: sprite sheet 16 khung nếu có, không thì vẽ tạm bằng hiệu ứng có sẵn. */
export function forestSkillFx(scene: ArenaScene, unitId: number, skillId: string, points: { x: number; y: number }[], tick: number, sim: BattleSim): void {
  const u = sim.unit(unitId);
  const fid = u ? forestIdOf(u.look) : null;
  const sk = skillDef(skillId);
  if (!u || !fid || !sk) return;
  const key = sheetKey(fid, sk.vfx.sheet);
  const size = 185 * BASE * FOREST_UNITS[fid].height * sk.vfxScale;
  const has = scene.textures.exists(key);
  if (tick === 0 || !has) {
    for (const p of points) {
      if (has && tick === 0) scene.fx.sheetBurst(key, sk.vfx.count, sk.vfx.fps, p.x, p.y, size, { ground: sk.vfxGround ?? sk.place !== 'field', from: sk.vfxFrom });
      else if (!has) {
        // Hình tạm khi chưa có tranh hiệu ứng.
        const lava = sk.id === 'magma_slam' || sk.id === 'flame_chains' || sk.id === 'meteor_rain';
        const tint = sk.tint !== undefined ? sk.tint : lava ? (sk.id === 'flame_chains' ? 0xff7a2a : 0xff4a1a) : sk.id === 'cursed_spore_bloom' ? 0x9be36a : sk.id === 'root_prison' ? 0x7a5a2e : 0xb7e05a;
        scene.fx.groundRing(p.x, p.y, (sk.radius / 60) * 0.9, tint, 0, 0.7);
        scene.fx.dust(p.x, p.y, scene.fx.reduced ? 2 : 6, 1.2, 0);
        if (sk.heavy || sk.id === 'ancient_root_slam' || sk.id === 'wrath_of_cursed_forest' || sk.id === 'magma_slam' || sk.id === 'meteor_rain') scene.fx.rocks(p.x, p.y, scene.fx.reduced ? 2 : 5, u.facing, 1);
      }
    }
  }
  if (tick === 0) {
    const heavy = sk.heavy || sk.id === 'ancient_root_slam' || sk.id === 'wrath_of_cursed_forest' || sk.id === 'magma_slam' || sk.id === 'meteor_rain';
    shakeScreen(scene, heavy ? SHAKE_PX.heavy : SHAKE_PX.medium, heavy ? 150 : 130);
  }
}

export function drawBars(scene: ArenaScene, sim: BattleSim): void {
  const g = scene.bars;
  g.clear();
  if (scene.phase === 'deploy') return;
  const bars: { x: number; y: number; w: number }[] = [];
  for (const u of sim.units) {
    // Lính địch: thanh máu do bộ vẽ quân đoàn vẽ.
    if (!u.alive || u.untargetable || u.troopKind !== null) continue;
    const isHero = !!sim.heroIdOf(u);
    const height = !isHero ? enemyHeight(u) : u.team === 'hero' ? heroDraw.heroHeight(scene, u) : arenaEvents.withFoeView(scene, sim, () => heroDraw.heroHeight(scene, u));
    const fid = forestIdOf(u.look);
    const big = fid ? FOREST_UNITS[fid] : null;
    const w = isHero ? 64 : u.prop ? 60 : big?.boss && (big.skills.length || u.boss) ? 96 : u.look === 'shadowBoss' || (big && big.hpMult >= 20) ? 70 : 54;
    const body = u === sim.player.hero ? heroDraw.heroBody(scene, u)
      : u === sim.foeHero ? arenaEvents.withFoeView(scene, sim, () => heroDraw.heroBody(scene, u)) : undefined;
    const x = (body?.x ?? u.x) - w / 2;
    let y = (body?.y ?? u.y) - height - 16;
    // Khi nhiều đơn vị áp sát nhau, tách các thanh máu bị chồng lên nhau.
    for (let i = 0; i < 5; i++) {
      const over = bars.find(b => x < b.x + b.w + 4 && b.x < x + w + 4 && Math.abs(b.y - y) < 13);
      if (!over) break;
      y = over.y - 13;
    }
    bars.push({ x, y, w });
    const life = Math.min(w, Math.max(0, w * u.hp / u.maxHp));
    g.fillStyle(0x070b16, 0.91).fillRoundedRect(x - 2, y - 2, w + 4, 9, 3);
    g.fillStyle(u.team === 'hero' ? 0x23ca96 : 0xe34551, 1).fillRect(x, y, life, 5);
    g.fillStyle(u.team === 'hero' ? 0xaaffce : 0xffbaa2, 1).fillRect(x, y, life, 1.4);
    if (big?.boss || u === sim.player.hero) {
      g.lineStyle(1, 0xffda81, .88).strokeRoundedRect(x - 2, y - 2, w + 4, 9, 3);
      if (big?.boss) {
        g.fillStyle(0x350e1e, .78);
        for (let j = 1; j < 5; j++) g.fillRect(x + j * w / 5, y, 1, 5);
      }
    }
    if (u.shield > 0) g.fillStyle(0x7fd8ff, 0.9).fillRect(x, y - 3, Math.min(w, (w * u.shield) / u.maxHp), 2);
    if (isHero) {
      g.fillStyle(0xf2c14e, 1).fillRect(x, y + 6, (w * u.energy) / SKILL_TUNING.energy.max, 2);
    }
  }
}

export function drawZone(scene: ArenaScene): void {
  const z = scene.zone;
  z.clear();
  scene.dropMarker.setVisible(scene.phase === 'deploy');
  if (scene.phase === 'deploy') {
    const pulse = 0.5 + 0.5 * Math.sin(scene.deployTime / 320);
    z.fillStyle(0x7fe0ff, 0.06 + 0.04 * pulse);
    z.fillRect(60 - 30, ARENA.floorTop - 20, ARENA.dropMaxX - 60 + 60, ARENA.floorBottom - ARENA.floorTop + 40);
    z.lineStyle(2, 0x7fe0ff, 0.45 + 0.3 * pulse);
    z.strokeRect(60 - 30, ARENA.floorTop - 20, ARENA.dropMaxX - 60 + 60, ARENA.floorBottom - ARENA.floorTop + 40);
    scene.dropMarker.setPosition(scene.drop.x, scene.drop.y + 2).setAlpha(0.6 + 0.4 * pulse);
    if (scene.sim) {
      for (const sub of scene.sim.allyHeroes) {
        z.lineStyle(1.6, 0x7ef4e6, 0.35 + 0.2 * pulse).strokeEllipse(sub.x, sub.y + 3, 52, 16);
      }
    }
    return;
  }

  if (scene.phase !== 'fight' || !scene.sim) return;
  const sim = scene.sim;
  const pulse = 0.5 + 0.5 * Math.sin(scene.vis / 220);

  for (const sub of sim.allyHeroes) {
    if (!sub.alive) continue;
    z.lineStyle(1.6, 0x7ef4e6, 0.28 + 0.15 * pulse).strokeEllipse(sub.x, sub.y + 4, 52, 16);
  }

  if (sim.hero.alive) {
    z.fillStyle(0xffd76a, 0.1 + 0.05 * pulse).fillEllipse(sim.hero.x, sim.hero.y + 4, 68, 22);
    z.lineStyle(2.5, 0xffe38a, 0.78 + 0.2 * pulse).strokeEllipse(sim.hero.x, sim.hero.y + 4, 68, 22);

    const dest = sim.manualMoveTarget();
    if (dest) {
      z.lineStyle(1.8, 0x6ce8ff, 0.45).lineBetween(sim.hero.x, sim.hero.y + 3, dest.x, dest.y + 3);
      z.lineStyle(2.4, 0x6ce8ff, 0.85).strokeEllipse(dest.x, dest.y + 3, 40 + 8 * pulse, 13 + 3 * pulse);
      z.fillStyle(0xbff6ff, 0.8).fillCircle(dest.x, dest.y + 3, 3.5);
    }
  }

  const focusId = sim.focusedTargetId();
  if (focusId !== null) {
    const foe = sim.unit(focusId);
    if (foe?.alive) {
      z.lineStyle(2.5, 0xff4769, 0.75 + 0.22 * pulse).strokeEllipse(foe.x, foe.y + 4, 62 + 6 * pulse, 20 + 2 * pulse);
    }
  }
}

/** Mỏ vàng, thợ mỏ, số vàng bay lên và bảng vàng trong trận. */
export function drawGold(scene: ArenaScene, sim: BattleSim): void {
  const crew = sim.crew;
  const fighting = scene.phase === 'fight' && !sim.ended;
  scene.mineImg?.setVisible(!!crew);
  const seen = new Set<number>();
  if (crew && scene.textures.exists(LANE_MINER)) {
    for (const m of crew.miners) {
      seen.add(m.id);
      let sp = scene.minerSprites.get(m.id);
      if (!sp) {
        sp = scene.add.sprite(m.x, m.y, LANE_MINER, 0).setOrigin(LANE_ART.miner.anchorX / LANE_ART.miner.cellW, LANE_ART.miner.anchorY / LANE_ART.miner.cellH);
        sp.setScale(ARENA_MINER_SCALE);
        scene.minerSprites.set(m.id, sp);
      }
      const row = m.state === 'mining' ? 2 : m.state === 'toBase' ? 3 : m.moving ? 1 : 0;
      const fps = row === 2 ? 5 : row === 0 ? 4 : 8;
      const frame = row * 4 + (Math.floor((scene.vis + m.id * 211) / (1000 / fps)) % 4);
      sp.setFrame(frame).setPosition(m.x, m.y).setFlipX(m.facing < 0).setDepth(m.y);
    }
  }
  for (const [id, sp] of scene.minerSprites) {
    if (!seen.has(id)) {
      sp.destroy();
      scene.minerSprites.delete(id);
    }
  }
  if (crew) {
    for (const d of crew.consumeDrops()) scene.fx.number(d.x, d.y - 70, `+${Math.round(d.amount)}`, 'normal', '#ffd86b');
    scene.goldPanel?.update(
      { gold: crew.gold, miners: crew.miners.length, maxMiners: crew.maxMiners, minerCost: crew.minerCost, canHire: crew.canHire() },
      fighting,
    );
  } else scene.goldPanel?.update({ gold: 0, miners: 0, maxMiners: 0, minerCost: 0, canHire: false }, false);
}
