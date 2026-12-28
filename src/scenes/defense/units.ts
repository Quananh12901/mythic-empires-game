/** Vẽ quái, phân thân, tướng thống lĩnh, dấu điều khiển và tướng phe địch trên sân Bảo vệ thành. */
import type { DefenseScene } from '../DefenseScene';
import type { HeroFieldScene } from '../HeroFieldScene';
import * as structures from './structures';
import { triSheetScale, triSkillHero } from '../../config/triSkillHeroes';
import { type TroopView } from '../../battle/ArmyRenderer';
import type { AllyHeroUnit, TroopVisualEvent } from '../../battle/BattleSim';
import { BASTION_TARGET, DefenseSim, ENEMY_CASTLE_TARGET, type CommanderSkillKind, type DefenseUnit } from '../../battle/DefenseSim';
import { EnemyRig } from '../../battle/EnemyRig';
import { MEGUMI_CHANNEL_POSE } from '../../config/megumi';
import { isSheetHero, type SheetHeroAnim } from '../../battle/HeroSheetRig';
import { SheetRig } from '../../battle/SheetRig';
import { WukongRig } from '../../battle/WukongRig';
import { CIVS } from '../../config/civilizations';
import { parseCivLook } from '../../config/siegeCivs';
import { COMMANDER, FIELD } from '../../config/defense';
import { giantSize, isGiant } from '../../config/duongtien';
import { formKey, HEROES, heroTierOf, SKILL_TUNING } from '../../config/heroes';
import { MINER_KIND } from '../../config/lane';
import { WUKONG_TUNING } from '../../config/wukong';
import { actionPose, type HeroActionKind } from '../../heroes/actions';
import { restPose } from '../../heroes/combo';
import { cloudFlight, wukongFrameFor, type WukongState } from '../../heroes/wukongArt';
import { ENEMY_BASE, ENEMY_SHEET, CINE_HERO_DEPTH, WUKONG_SCALE } from './shared';

export function drawEnemies(scene: DefenseScene, sim: DefenseSim): void {
  const t = sim.time;
  const seen = new Set<number>();
  scene.bars.clear();
  scene.statusGfx.clear();
  for (const u of sim.units) {
    if (u.side !== 'enemy' || u.kind === MINER_KIND || u.struct) continue;
    const civLook = parseCivLook(u.look);
    if (civLook) {
      // Lính đã có thanh máu đỏ của bộ vẽ quân đoàn; tướng trấn thủ cần thanh máu riêng dưới chân.
      drawEnemyStatus(scene, u, t, 'heroId' in civLook ? 72 : 0);
      continue;
    }
    if (u.shiki) {
      drawEnemyStatus(scene, u, t, 60);
      continue;
    }
    if (u.kind >= 0) continue;
    seen.add(u.id);
    const acting = t >= u.actionStart && t < u.actionEnd && t >= u.stunnedUntil;
    const spec = u.enemyType ? ENEMY_SHEET[u.enemyType] : null;
    if (spec && SheetRig.available(spec.id)) {
      const old = scene.enemyRigs.get(u.id);
      if (old) {
        old.destroy();
        scene.enemyRigs.delete(u.id);
      }
      let srig = scene.sheetRigs.get(u.id);
      if (!srig) {
        srig = new SheetRig(scene, spec.id, spec.heightPx);
        scene.sheetRigs.set(u.id, srig);
      }
      srig.update({
        x: u.x,
        y: u.y,
        facing: u.facing,
        time: t + u.id * 137,
        moving: u.moving,
        alive: u.alive,
        attackT: acting ? t - u.actionStart : -1,
        skill: null,
        hurtAge: t - u.hurtAt,
        spawnT: t - u.born,
        deadT: u.alive ? 0 : t - u.deadAt,
        knock: 0,
      });
    } else {
      let rig = scene.enemyRigs.get(u.id);
      if (!rig) {
        rig = new EnemyRig(scene, ENEMY_BASE);
        scene.enemyRigs.set(u.id, rig);
      }
      rig.update({
        look: u.look,
        x: u.x,
        y: u.y,
        facing: u.facing,
        time: t + u.id * 137,
        moving: u.moving,
        punchT: acting ? t - u.actionStart : -1,
        hurt: Math.max(0, 1 - (t - u.hurtAt) / 180),
        knock: 0,
        alive: u.alive,
        deadT: u.alive ? 0 : t - u.deadAt,
      });
    }
    drawEnemyStatus(scene, u, t, u.enemyType === 'brute' ? 60 : 40);
  }
  drawFoeCiv(scene, sim);
  for (const [id, rig] of scene.enemyRigs) {
    if (!seen.has(id)) {
      rig.destroy();
      scene.enemyRigs.delete(id);
    }
  }
  for (const [id, rig] of scene.sheetRigs) {
    if (!seen.has(id)) {
      rig.destroy();
      scene.sheetRigs.delete(id);
    }
  }
}

export function drawClones(scene: HeroFieldScene, sim: DefenseSim): void {
  if (!scene.leader || scene.leader.heroId !== 'wukong') {
    if (scene.cloneRigs.size) {
      scene.cloneRigs.forEach((r) => r.destroy());
      scene.cloneRigs.clear();
      scene.cloneStates.clear();
    }
    return;
  }
  const t = sim.time;
  const tier = heroTierOf(scene.leader.level, HEROES.wukong);
  const seen = new Set<number>();
  for (const cl of sim.clones) {
    seen.add(cl.id);
    let rig = scene.cloneRigs.get(cl.id);
    if (!rig) {
      rig = new WukongRig(scene);
      scene.cloneRigs.set(cl.id, rig);
    }
    const acting = t >= cl.actionStart && t < cl.actionEnd;
    const state: WukongState = acting ? 'staff' : cl.moving ? 'run' : 'idle';
    const prev = scene.cloneStates.get(cl.id);
    if (!prev || prev.state !== state || (acting && prev.since !== cl.actionStart)) {
      scene.cloneStates.set(cl.id, { state, since: acting ? cl.actionStart : t });
    }
    const st = scene.cloneStates.get(cl.id)!;
    const lifeLeft = cl.expireAt - t;
    const fade = lifeLeft < 400 ? Math.max(0.15, lifeLeft / 400) : 1;
    rig.update({
      frame: wukongFrameFor(state, t - st.since),
      tier,
      x: cl.x,
      y: cl.y,
      facing: cl.facing,
      scale: WUKONG_SCALE * 0.94,
      alpha: WUKONG_TUNING.clone.alpha * fade,
      tint: WUKONG_TUNING.clone.tint,
      hurt: 0,
      time: t,
      depthY: cl.y,
    });
    rig.setVisible(true);
  }
  for (const [id, rig] of scene.cloneRigs) {
    if (!seen.has(id)) {
      rig.destroy();
      scene.cloneRigs.delete(id);
      scene.cloneStates.delete(id);
    }
  }
}

export function leaderColor(scene: HeroFieldScene): number {
  if (scene.leader?.heroId === 'vanlong') return 0x3fd0c9;
  const civ = scene.leader ? HEROES[scene.leader.heroId].civ : 'longtoc';
  return parseInt(CIVS[civ].color.slice(1), 16);
}

export function mapKaelKind(kind?: CommanderSkillKind): HeroActionKind {
  if (kind === 'combo' || kind === 'ultimate' || kind === 'transform' || kind === 'upper' || kind === 'rampage' || kind === 'godfist') return kind;
  return 'basic';
}

export function mapWukongState(kind: CommanderSkillKind | undefined, acting: boolean, moving: boolean): WukongState {
  if (kind === 'cloud' || kind === 'spin' || kind === 'clone' || kind === 'havoc') return kind;
  if (acting) return 'staff';
  return moving ? 'run' : 'idle';
}

export function mapSheetAnim(kind: CommanderSkillKind | undefined, acting: boolean, moving: boolean): SheetHeroAnim {
  if (kind === 'channel') return 'skill3';
  if (kind === 'skill1' || kind === 'skill2' || kind === 'skill3' || kind === 'saint1' || kind === 'saint2' || kind === 'saint3') return kind;
  if (acting) return 'basic';
  return moving ? 'run' : 'idle';
}

/** Tướng thống lĩnh: hình đúng bậc & biến hình, hoạt ảnh kỹ năng đầy đủ, hào quang và thanh máu/năng lượng. */
export function drawCommander(scene: HeroFieldScene, sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  const lead = scene.leader;
  if (!c || !st || !lead) {
    scene.signature.clear();
    return;
  }
  const t = sim.time;
  const cast = st.cast;
  const acting = c.alive && (!!cast || (t >= c.actionStart && t < c.actionEnd));
  const fadeOut = c.alive ? 1 : Math.max(0, 1 - (t - c.deadAt) / 700);
  const hurtAge = t - c.hurtAt;
  let depthY = c.y;
  // Kael Long Hóa to gấp rưỡi: luôn vẽ trên quái đứng sát (cả lúc đứng yên) và tầm xét nở theo thân rồng,
  // để rồng không lúc bị quái đè lúc đè quái như ở màn Vượt ải.
  // Pháp Tướng của Dương Tiễn cũng vậy.
  const dragonLead = lead.heroId === 'kael' && !!st.dragon;
  const giant = giantSize(st, t);
  const lift = dragonLead ? 170 * SKILL_TUNING.longhoa.scale * 0.85 : 160 * giant;
  if (acting || dragonLead || giant > 1) for (const e of sim.enemies()) if (Math.abs(e.x - c.x) < lift) depthY = Math.max(depthY, e.y + 0.5);
  const lit = cast?.kind === 'godfist' || (lead.heroId === 'duongtien' && (cast?.kind === 'skill3' || cast?.kind === 'saint3'));
  if (lit && (scene.cineDimTarget > 0 || scene.cineDim.alpha > 0.02)) depthY = CINE_HERO_DEPTH;
  let top: number;

  if (scene.kaelRig && lead.heroId === 'kael') {
    const hand = c.swings % 2 ? 'L' : 'R';
    const actionKind = cast ? mapKaelKind(cast.kind) : 'basic';
    const elapsed = cast ? t - cast.start : t - c.actionStart;
    const pose = acting ? actionPose(actionKind, elapsed, hand) : restPose();
    const dragonScale = st.dragon ? SKILL_TUNING.longhoa.scale * 0.85 : 1;
    scene.kaelRig.update({
      depthY,
      form: st.dragon ? 'dragon' : formKey(heroTierOf(lead.level)),
      pose,
      x: c.x,
      y: c.y,
      facing: c.facing,
      scale: dragonScale,
      time: t,
      moving: c.moving && !cast,
      hurt: hurtAge < 120 ? 0.4 * (1 - hurtAge / 120) : 0,
      alpha: fadeOut,
    });
    scene.kaelRig.setVisible(fadeOut > 0);
    top = scene.kaelRig.height(dragonScale);
  } else if (scene.wkRig && lead.heroId === 'wukong') {
    const state = mapWukongState(cast?.kind, acting, c.moving);
    const startRef = cast ? cast.start : acting ? c.actionStart : t;
    if (scene.cmdState.state !== state || (acting && scene.cmdState.since !== startRef)) {
      scene.cmdState = { state, since: startRef };
    }
    const elapsed = t - scene.cmdState.since;
    const lift = cast?.cloud ? cloudFlight(cast.cloud, elapsed).lift : 0;
    scene.wkRig.update({
      pose: state, elapsed, duration: c.actionEnd - c.actionStart,
      frame: wukongFrameFor(state, elapsed, cast?.cloud),
      tier: heroTierOf(lead.level, HEROES.wukong),
      x: c.x,
      y: c.y - lift,
      facing: c.facing,
      scale: WUKONG_SCALE,
      alpha: fadeOut,
      hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
      time: t,
      depthY,
    });
    scene.wkRig.setVisible(fadeOut > 0);
    top = scene.wkRig.height(WUKONG_SCALE) + lift;
  } else if (scene.shRig && isSheetHero(lead.heroId)) {
    // Khung vẽ đi sau mô phỏng vài ms: chiêu vừa xong thì giữ thế cuối của nó, đừng nhảy sang thế đánh thường đúng một khung.
    const tail = !cast && acting && scene.cmdState.since === c.actionStart && scene.cmdState.state !== 'idle' && scene.cmdState.state !== 'run';
    const anim = tail ? (scene.cmdState.state as SheetHeroAnim) : mapSheetAnim(cast?.kind, acting, c.moving);
    const startRef = cast ? cast.start : acting ? c.actionStart : t;
    if (scene.cmdState.state !== anim || (acting && scene.cmdState.since !== startRef)) {
      scene.cmdState = { state: anim, since: startRef };
    }
    const elapsed = t - scene.cmdState.since;
    const dur = cast ? cast.end - cast.start : Math.max(240, c.actionEnd - c.actionStart);
    const sc = triSheetScale(lead.heroId, 'defense', lead.level, st.saint) * giant;
    const lift = triSkillHero(lead.heroId)?.lift?.(anim, elapsed, c.swings) ?? 0;

    scene.shRig.update({
      tier: heroTierOf(lead.level, HEROES[lead.heroId]),
      anim,
      elapsedMs: cast?.kind === 'channel' ? MEGUMI_CHANNEL_POSE : elapsed,
      durationMs: cast?.kind === 'channel' ? 1 : dur,
      x: c.x,
      y: c.y,
      facing: c.facing,
      scale: sc,
      lift,
      alpha: fadeOut * (triSkillHero(lead.heroId)?.fade?.(anim, elapsed, sim.time < st.dodgeUntil) ?? 1),
      hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
      shield: st.shield,
      saint: st.saint || isGiant(st),
      comboStep: (c.swings - 1 + 3) % 3,
      time: t,
      depthY,
    });
    scene.shRig.setVisible(fadeOut > 0);
    top = scene.shRig.height(sc) + lift;
  } else return;

  const body = lead.heroId === 'kael' ? scene.kaelRig?.body
    : lead.heroId === 'wukong' ? scene.wkRig?.body : scene.shRig?.body;
  scene.signature.draw(lead.heroId, t, c.alive ? body : undefined, top - Math.max(0, c.y - (body?.y ?? c.y)), false, undefined, st);
  const color = leaderColor(scene);
  const ringW = scene.auraRing.width || 1;
  scene.auraRing
    .setPosition(c.x, c.y + 4)
    .setTint(color)
    .setScale((COMMANDER.auraRadius * 2) / ringW, (COMMANDER.auraRadius * 0.7) / ringW)
    .setAlpha(c.alive && scene.phase !== 'result' ? 0.1 + 0.04 * Math.sin(t / 260) : 0);
  if (c.alive) {
    const bw = 66;
    const bx = c.x - bw / 2;
    const by = c.y - top - 16;
    scene.bars.fillStyle(0x100d18, 0.85).fillRoundedRect(bx - 1, by - 1, bw + 2, 10, 2);
    const life = bw * Math.min(1, Math.max(0, c.hp / c.maxHp));
    scene.bars.fillStyle(0x23ca96, 1).fillRect(bx, by, life, 5);
    scene.bars.fillStyle(0xaaffce, 1).fillRect(bx, by, life, 1.4);
    scene.bars.lineStyle(1, 0xffda81, .88).strokeRoundedRect(bx - 2, by - 2, bw + 4, 9, 3);
    if (st.shield > 0) scene.bars.fillStyle(0x7fd8ff, 0.95).fillRect(bx, by - 2, Math.min(bw, (bw * st.shield) / c.maxHp), 2);
    scene.bars.fillStyle(0xffc94a, 1).fillRect(bx, by + 6, (bw * st.energy) / SKILL_TUNING.energy.max, 2);
  }
}

/** Chỗ đặt vòng đỏ của mục tiêu đang khóa: tâm và bề ngang vòng. */
export interface FocusMark {
  x: number;
  y: number;
  w: number;
}

/** Mục tiêu đang khóa ở Thủ thành và Công thành: quái, Trụ Hộ Thành hoặc nhà chính địch. */
export function focusMark(scene: DefenseScene, sim: DefenseSim): FocusMark | null {
  const id = sim.focusedTargetId();
  if (id === null) return null;
  const mid = (FIELD.laneTop + FIELD.laneBottom) / 2 + 8;
  if (id === BASTION_TARGET && sim.bastion?.alive) return { x: sim.bastion.x, y: structures.bastionBaseY() + 4, w: 96 };
  if (id === ENEMY_CASTLE_TARGET && scene.laneFoe) return { x: scene.fieldW - FIELD.gateX, y: mid, w: 120 };
  if (id === ENEMY_CASTLE_TARGET && sim.enemyCastle) return { x: sim.enemyCastle.gateX, y: mid, w: 110 };
  const foe = sim.unit(id);
  return foe?.alive ? { x: foe.x, y: foe.y + 4, w: 62 } : null;
}

/** Vòng sáng dưới chân tướng đang điều khiển, vòng gợi ý tướng đồng minh có thể ấn chọn, điểm đến di chuyển & tâm khóa mục tiêu. */
export function drawControlIndicators(scene: HeroFieldScene, sim: DefenseSim, focus: FocusMark | null): void {
  const g = scene.ctrlGfx;
  g.clear();
  const pulse = 0.5 + 0.5 * Math.sin(scene.time.now / 220);

  // Vòng mảnh dưới chân các Phó tướng còn sống báo hiệu có thể ấn chọn
  for (const sub of sim.allyHeroes) {
    if (!sub.alive) continue;
    g.lineStyle(1.6, 0x7ef4e6, 0.28 + 0.14 * pulse);
    g.strokeEllipse(sub.x, sub.y + 4, 52, 16);
  }

  // Vòng vàng nổi bật dưới chân tướng đang trực tiếp cầm lái
  const c = sim.commander;
  if (c?.alive) {
    const col = leaderColor(scene);
    g.fillStyle(col, 0.12 + 0.06 * pulse).fillEllipse(c.x, c.y + 4, 68, 22);
    g.lineStyle(2.6, 0xffe38a, 0.78 + 0.2 * pulse).strokeEllipse(c.x, c.y + 4, 68, 22);

    const dest = sim.manualMoveTarget();
    const mover = sim.pilotUnit() ?? c;
    if (dest && scene.phase === 'fight') {
      g.lineStyle(1.8, 0x6ce8ff, 0.48).lineBetween(mover.x, mover.y + 3, dest.x, dest.y + 3);
      g.lineStyle(2.4, 0x6ce8ff, 0.85).strokeEllipse(dest.x, dest.y + 3, 40 + 8 * pulse, 13 + 3 * pulse);
      g.fillStyle(0xbff6ff, 0.8).fillCircle(dest.x, dest.y + 3, 3.5);
    }
  }

  if (focus && focus.x > 0 && scene.phase === 'fight') {
    g.lineStyle(2.5, 0xff4769, 0.75 + 0.22 * pulse).strokeEllipse(focus.x, focus.y, focus.w + 6 * pulse, focus.w * 0.32 + 2 * pulse);
  }
}

/** Thanh máu dưới chân và vòng trạng thái (choáng, cháy, chậm) của quân địch. */
export function drawEnemyStatus(scene: HeroFieldScene, u: DefenseUnit, t: number, bw: number, head = u.enemyType === 'brute' ? 140 : 95): void {
  if (!u.alive) return;
  if (bw > 0) {
    const bx = u.x - bw / 2;
    const by = u.y + 6;
    scene.bars.fillStyle(0x100d18, 0.82).fillRoundedRect(bx - 1, by - 1, bw + 2, 6, 2);
    scene.bars.fillStyle(0xe0566a, 1).fillRoundedRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 4, 1.5);
  }
  if (t < u.stunnedUntil) {
    scene.statusGfx.lineStyle(2, 0xffe066, 0.85).strokeEllipse(u.x, u.y - head, 34, 11);
  }
  if (t < u.burnUntil) {
    scene.statusGfx.lineStyle(2, 0xff5a28, 0.75).strokeEllipse(u.x, u.y + 2, 42, 14);
  } else if (t < u.slowedUntil) {
    scene.statusGfx.lineStyle(2, 0x4fd1c5, 0.7).strokeEllipse(u.x, u.y + 2, 42, 14);
  }
}

/** Lính và tướng trấn thủ của nền văn minh bị công thành: vẽ bằng sprite lính và bộ dựng tướng sẵn có. */
export function drawFoeCiv(scene: DefenseScene, sim: DefenseSim): void {
  if (!scene.foeArmy || !scene.foeHeroes) return;
  const t = sim.time;
  const troops: TroopView[] = [];
  const events: TroopVisualEvent[] = [];
  const heroes: AllyHeroUnit[] = [];
  const heroSpec = scene.foeHeroSpec();
  for (const u of sim.units) {
    if (u.side !== 'enemy') continue;
    const look = parseCivLook(u.look);
    if (!look) continue;
    const acting = t >= u.actionStart && t < u.actionEnd && t >= u.stunnedUntil;
    const target = u.target ? sim.aimOf(u.target) : undefined;
    if ('heroId' in look) {
      if (!u.alive && t - u.deadAt > 700) continue;
      heroes.push({
        id: u.id,
        heroId: look.heroId,
        level: heroSpec.level,
        x: u.x,
        y: u.y,
        facing: u.facing,
        hp: u.hp,
        maxHp: u.maxHp,
        atk: u.atk,
        def: u.def,
        range: u.range,
        moveSpeed: u.speed,
        attackInterval: u.cooldownMs,
        alive: u.alive,
        moving: u.moving,
        actionKind: acting ? (u.swings % 3 === 2 ? 'assist' : 'basic') : null,
        actionStart: u.actionStart,
        actionEnd: u.actionEnd,
        impact: u.impact,
        nextAttack: u.next,
        nextAssist: 0,
        targetId: u.target,
        hurtAt: u.hurtAt,
        deadAt: u.deadAt,
        swings: u.swings,
      });
      continue;
    }
    if (!u.alive) {
      if (!scene.foeGone.has(u.id)) {
        scene.foeGone.add(u.id);
        events.push({ type: 'dissolve', t, troopId: u.id, kind: look.troopKind, x: u.x, y: u.y, facing: u.facing });
      }
      continue;
    }
    troops.push({
      id: u.id,
      kind: look.troopKind,
      x: u.x,
      y: u.y,
      hp: u.hp,
      maxHp: u.maxHp,
      born: u.born,
      impact: acting ? u.impact : 0,
      actionStart: acting ? u.actionStart : -1e9,
      actionEnd: acting ? u.actionEnd : 0,
      aimX: target?.x ?? u.x + u.facing * 120,
      aimY: target?.y ?? u.y,
      moving: u.moving,
      facing: u.facing,
      hurtAt: u.hurtAt,
      blockAt: -1e9,
    });
  }
  scene.foeArmy.update(
    {
      time: t,
      troops,
      enemies: () => sim.allies(),
      weakened: new Map(),
      consumeTroopEvents: () => events,
    },
    t,
  );
  scene.foeHeroes.update(heroes, [], null, t, false);
}
