/** Biến sự kiện của trận Đấu trường thành hình ảnh, tiếng và rung màn hình. */
import { terrainStrike } from './terrainFx';
import type { ArenaScene } from '../ArenaScene';
import * as heroDraw from './heroDraw';
import * as enemyDraw from './enemyDraw';
import * as heroFx from './heroFx';
import * as stage from './stage';
import { bossDown, bossEvent } from './bossEvents';
import { formatNumber } from '../../utils/format';
import { sfx } from '../../audio/Sfx';
import { type ArmySource, type TroopView } from '../../battle/ArmyRenderer';
import { BattleSim, type BattleEvent, type Unit } from '../../battle/BattleSim';
import { shakeScreen, SHAKE_PX } from '../../battle/screenShake';
import { FOREST_UNITS, forestIdOf, skillDef } from '../../config/forest';
import { type PerformCtx } from '../../battle/HeroPerformer';
import { HERO_VFX_KEYS, isSheetHero } from '../../battle/HeroSheetRig';
import { DIEPHAM_SAINT_SKILLS } from '../../config/diepham';
import { SKILL_TUNING } from '../../config/heroes';
import { KAEL } from '../../config/kael';
import { type HitKind } from '../../heroes/combo';
import { frameMeta, texKey } from '../../heroes/kaelArt';
import { troopDef } from '../../config/army';
import { playItemCast } from '../../battle/itemFx';
import { BASE, PARRY_SNAP_MS, SLIP_FRAMES, mixHex, VIEW_KEYS } from './shared';
import { FOLLOWS, heroVfx } from '../../battle/heroes/heroVfx';
import * as oneLookFx from '../../battle/heroes/oneLookFx';
import { oneLook } from '../../config/heroArt';
import * as kaelArenaFx from '../../battle/heroes/kael/arenaFx';
import { cueSound } from '../../battle/heroes/kael/cueSound';
import * as diephamArenaFx from '../../battle/heroes/diepham/arenaFx';
import * as vanlongArenaFx from '../../battle/heroes/vanlong/arenaFx';
import { NO_KEYS, slotKey } from '../../utils/keyHint';

export function handleEvents(scene: ArenaScene, sim: BattleSim, ctx: PerformCtx | null): void {
  const events = scene.pending;
  scene.pending = [];
  for (const e of events) {
    if (scene.foeView && sim.foe && isFoeEvent(sim, e)) withFoeView(scene, sim, () => handleEvent(scene, sim, e, scene.foeCtx));
    else handleEvent(scene, sim, e, ctx);
    scene.fx.quiet = false;
  }
}

/** Sự kiện do tướng địch hoặc phân thân của nó gây ra: phát hiệu ứng bằng bộ vẽ của tướng địch. */
export function isFoeEvent(sim: BattleSim, e: BattleEvent): boolean {
  const id = e.type === 'hit' ? e.attacker : e.type === 'death' || e.type === 'heroHeal' ? -1 : 'unit' in e && typeof e.unit === 'number' ? e.unit : -1;
  const u = id >= 0 ? sim.unit(id) : undefined;
  return !!u && !!sim.foeHero && (u === sim.foeHero || u.ownerId === sim.foeHero.id);
}

/** Đổi trạng thái vẽ sang tướng địch (và mô phỏng sang ngữ cảnh tướng địch) trong lúc chạy `fn`. */
export function withFoeView<T>(scene: ArenaScene, sim: BattleSim, fn: () => T): T {
  const foe = scene.foeView!;
  const self = scene as unknown as Record<string, unknown>;
  const mine: Record<string, unknown> = {};
  const theirs = foe as unknown as Record<string, unknown>;
  for (const k of VIEW_KEYS) {
    mine[k] = self[k];
    self[k] = theirs[k];
  }
  try {
    return sim.ctxRun('foe', fn);
  } finally {
    for (const k of VIEW_KEYS) {
      theirs[k] = self[k];
      self[k] = mine[k];
    }
  }
}

/** Lính địch dưới dạng bộ vẽ quân đoàn đọc được: nhịp ra đòn, điểm ngắm và lúc tan biến. */
export function foeArmySource(scene: ArenaScene, sim: BattleSim): ArmySource {
  const t = sim.time;
  const troops: TroopView[] = [];
  const events: ReturnType<ArmySource['consumeTroopEvents']> = [];
  for (const u of sim.units) {
    if (u.troopKind === null) continue;
    if (!u.alive) {
      if (!scene.foeArmyGone.has(u.id)) {
        scene.foeArmyGone.add(u.id);
        events.push({ type: 'dissolve', t, troopId: u.id, kind: u.troopKind, x: u.x, y: u.y, facing: u.facing });
      }
      continue;
    }
    const def = troopDef(u.troopKind);
    const a = u.action?.kind === 'enemyPunch' && t < u.action.end ? u.action : null;
    const heals = def.base.heal > 0 && def.base.atk === 0;
    let aim: { x: number; y: number } | undefined = a?.targetId ? sim.unit(a.targetId) : undefined;
    if (heals) {
      let best: Unit | undefined;
      for (const o of sim.units) if (o.alive && o.team === u.team && !o.untargetable && (!best || o.hp / o.maxHp < best.hp / best.maxHp)) best = o;
      aim = best;
    }
    troops.push({
      id: u.id,
      kind: u.troopKind,
      x: u.x,
      y: u.y,
      hp: u.hp,
      maxHp: u.maxHp,
      born: -1e6,
      impact: a && t < a.start + def.windupMs ? a.start + def.windupMs : 0,
      actionStart: a ? a.start : -1e9,
      actionEnd: a ? a.end : 0,
      aimX: aim?.x ?? u.x + u.facing * 120,
      aimY: aim?.y ?? u.y,
      moving: u.moving,
      facing: u.facing,
      hurtAt: u.hurtAt,
      blockAt: -1e9,
    });
  }
  return {
    time: t,
    troops,
    enemies: () => sim.units.filter((o) => o.team === 'hero'),
    weakened: new Map(),
    consumeTroopEvents: () => events,
  };
}

/** Kael đang ra những chiêu này thì mọi đòn đều hụt: không hiện chữ "Né" liên tục. */
const UNTOUCHED: ReadonlySet<string> = new Set(['dragonChase', 'storm', 'transform', 'dragonAvatar']);

export function handleEvent(scene: ArenaScene, sim: BattleSim, e: BattleEvent, ctx: PerformCtx | null): void {
  {
    switch (e.type) {
      case 'action':
        if (e.unit === sim.player.hero.id) {
          const user = sim.player.hero;
          scene.signature.cast(scene.heroId, e.t, e.action, user, sim.unit(user.action?.targetId ?? -1) ?? sim.nearest(user));
          // Kael hóa rồng: máy quay ghé sát một nhịp.
          if (e.action === 'transform' && !scene.fx.reduced) scene.lookAt({ x: user.x, y: user.y - 120, k: 0.16 }, 900);
        } else if (sim.foe && e.unit === sim.foe.hero.id) {
          // Đang trong khung nhìn của tướng địch (withFoeView): vẽ chiêu của nó bằng bộ hiệu ứng riêng của nó.
          const foe = sim.foe.hero;
          const aim = sim.unit(foe.action?.targetId ?? -1) ?? sim.player.hero;
          heroVfx(scene.heroId).cast?.(scene.fx, { action: e.action, arena: true, x: foe.x, y: foe.y, facing: foe.facing, toX: aim.x, toY: aim.y, h: heroDraw.heroHeight(scene, foe), body: heroDraw.heroBody(scene, foe) });
        }
        if (e.unit === sim.hero.id && /Skill|combo|ultimate|transform|clone|havoc/.test(e.action)) scene.hud.setHint(null);
        break;
      case 'guard': {
        const hero = sim.player.hero;
        const foe = sim.unit(e.attacker);
        const face = foe && foe.x < hero.x ? -1 : 1;
        const y = hero.y - heroDraw.heroHeight(scene, hero) * 0.52;
        scene.fx.parryFlash(hero.x + face * 34, y, face, e.perfect ? 1.4 : 0.85);
        scene.fx.groundRing(hero.x, hero.y, 1.2, 0x51eaff);
        if (e.perfect && !scene.fx.reduced) scene.feel.stop(65 / sim.speed);
        scene.hud.panel.feedback(e.perfect, e.t);
        scene.hud.setHint(null);
        sfx.shield(true);
        break;
      }
      case 'hit': {
        stage.applyImpact(scene, sim, e);
        // Đòn của trang bị: số và hiệu ứng vẽ ở sự kiện 'item'.
        if (e.kind === 'item') break;
        const att = sim.unit(e.attacker)!;
        const tgt = sim.unit(e.target)!;
        const top = tgt.y - (sim.heroIdOf(tgt) ? heroDraw.heroHeight(scene, tgt) : enemyDraw.enemyHeight(tgt));
        // Đòn của chính tướng hoặc phân thân (không tính lính, thức thần): tướng tự vẽ được thì bỏ hiệu ứng mặc định.
        const own = !!sim.heroIdOf(att) && !!heroVfx(scene.heroId).hit?.(scene.fx, {
          kind: e.kind, arena: true, x: tgt.x, y: (top + tgt.y) * 0.5, groundY: tgt.y, facing: tgt.x < att.x ? -1 : 1,
          h: heroDraw.heroHeight(scene, att), targetH: tgt.y - top, crit: !!e.crit, killed: !!e.killed,
        });
        scene.fx.quiet = own || !!att.shiki;
        if (!own && att === sim.player.hero && e.kind !== 'lubuBurn' && e.kind !== 'moonDot') {
          scene.signature.hit(scene.heroId, scene.vis, tgt.x, (top + tgt.y) * 0.5, tgt.x < att.x ? -1 : 1,
            !!e.crit || /skill|ultimate|slam|havoc|dragonBurst|storm|bolt|stomp|heavy|final|finisher|riposte/i.test(e.kind));
        }
        if (e.kind === 'riposte') {
          const y = (top + tgt.y) * 0.5;
          const facing = tgt.x < att.x ? -1 : 1;
          scene.fx.trail(att.x, att.y - heroDraw.heroHeight(scene, att) * 0.5, tgt.x, y, 'L', 2.3);
          scene.fx.counterSlash(tgt.x, y, facing);
          scene.fx.number(tgt.x, top - 8, formatNumber(e.damage), 'big', '#a7fbff');
          scene.fx.groundRing(tgt.x, tgt.y, 1.45, 0x8cfeff);
          sfx.punch('R', 'cross');
          break;
        }
        // Đòn của tướng (người chơi hoặc địch, đã đổi bộ vẽ ở handleEvents) dùng hiệu ứng riêng của tướng đó.
        const heroHit = !!sim.heroIdOf(att);
        if (att.shiki && att.team === 'hero' && !heroHit) {
          // Thức thần của Megumi phó tướng: đòn của phe ta, không dùng hiệu ứng của tướng đang điều khiển.
          scene.fx.spark(tgt.x, tgt.y - 90 * BASE, 'R', 0.9, att.facing);
          scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, formatNumber(e.damage), 'normal');
          if (e.kind === 'mahoragaFlurry') sfx.punch(e.hand ?? 'R', 'flurry', e.index ?? 0);
          else sfx.punch('R', 'cross');
        } else if (heroHit && isSheetHero(scene.heroId)) {
          const k = e.kind;
          const isMoon = scene.heroId === 'chucuoi';
          if (oneLook(scene.heroId)) {
            oneLookFx.arenaHit(scene, scene.heroId, tgt, e, top);
            // Khát Máu: nhát chí mạng của Nhai Tí hút máu.
            if (e.crit && scene.heroId === 'nhaiti') oneLookFx.leech(scene.fx, att.x, att.y - heroDraw.heroHeight(scene, att) - 10, e.heal);
          } else if (scene.heroId === 'diepham') {
            diephamArenaFx.diephamHitFx(scene, sim, att, tgt, k, e.damage, top, e.hand);
          } else if (scene.heroId === 'vanlong') {
            vanlongArenaFx.vanlongHitFx(scene, tgt, k, e.damage, top);
          } else if (k === 'moonDot') {
            // Cột sáng ánh trăng giáng xuống kẻ địch mỗi giây trong Lãnh Địa Mặt Trăng
            scene.fx.sheetBurst(HERO_VFX_KEYS.chucuoiPillar, 15, 22, tgt.x, tgt.y + 8, 220, { ground: true });
            scene.fx.number(tgt.x + (Math.random() - 0.5) * 18, top - 4, formatNumber(e.damage), 'shield');
          } else if (k === 'lubuBurn') {
            scene.fx.spark(tgt.x, tgt.y - 72 * BASE, 'R', 0.65, 1);
            scene.fx.number(tgt.x + (Math.random() - 0.5) * 18, top - 4, `${formatNumber(e.damage)} cháy`, 'normal');
          } else {
            scene.fx.spark(tgt.x, tgt.y - 90 * BASE, isMoon ? 'L' : 'R', k === 'lubuSkill3' ? 1.8 : 1.05, att.facing);
            if (k === 'lubuSkill1' || k === 'lubuSkill3' || k === 'chucuoiSkill2') {
              stage.knock(scene, tgt.id);
            }
            const big = k === 'lubuSkill3' || k === 'chucuoiSkill3' || k === 'lubuSkill2' || k === 'chucuoiSkill2';
            const suffix = k === 'lubuSkill3' ? ' · Choáng' : k === 'chucuoiSkill2' ? ' · Chậm' : '';
            scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, `${formatNumber(e.damage)}${suffix}`, big ? 'big' : 'normal');
            if (big) sfx.boom();
            else sfx.strike(scene.heroId);
          }
        } else if (heroHit && scene.heroId === 'wukong') {
          const k = e.kind;
          if (k === 'staff' || k === 'cloud' || k === 'spin' || k === 'slam' || k === 'havoc') {
            scene.wkPerf.hit(heroDraw.wkCtx(scene, sim, att), { x: tgt.x, y: tgt.y - 100 * BASE, groundY: tgt.y }, k, !!e.crit);
            if (k === 'cloud' || k === 'slam' || k === 'havoc') stage.knock(scene, tgt.id);
          }
          if (k === 'havoc' || k === 'spin') {
            scene.fx.burstTotal(k + tgt.id, tgt.x, top, e.damage);
            break;
          }
          const big = !!e.crit;
          scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, e.crit ? `${formatNumber(e.damage)} chí mạng` : formatNumber(e.damage), big ? 'big' : 'normal');
        } else if (heroHit && ctx) {
          const local = { ...ctx, target: { x: tgt.x, y: tgt.y - 100 * BASE, groundY: tgt.y } };
          const k = e.kind;
          if (k === 'ultimate') {
            scene.fx.spark(tgt.x, tgt.y - 90 * BASE, 'R', 1.6, att.facing);
            stage.knock(scene, tgt.id);
          } else if (k === 'dragonUpper') {
            // Đấm thẳng nặng: vệt tay, tia lớn, địch bật lùi.
            scene.perf.hit(local, 'R', 'cross', 0);
            scene.fx.spark(tgt.x, tgt.y - 70 * BASE, 'R', 1.5, att.facing);
            scene.fx.dust(tgt.x, tgt.y, 4, 1, att.facing);
            stage.knock(scene, tgt.id);
            sfx.boom();
          } else if (k === 'storm' || k === 'dragonChase') {
            // Lướt tới đấm: một tiếng mỗi cú dù trúng mấy người. Vệt tay do formVfx.ts vẽ.
            scene.fx.spark(tgt.x, tgt.y - (76 + Math.random() * 40) * BASE * tgt.scale, e.hand ?? 'R', e.index! > KAEL.chase.hops ? 1.7 : 0.95, att.facing);
            if (scene.lastRampageSfx !== e.index) {
              scene.lastRampageSfx = e.index ?? -1;
              sfx.punch(e.hand ?? 'R', 'flurry', e.index ?? 0);
            }
          } else if (k === 'dragonMeteor') {
            scene.fx.spark(tgt.x, tgt.y - 60 * BASE * tgt.scale, e.hand ?? 'R', 0.8, att.facing);
          } else if (k === 'stormLast' || k === 'dragonRoar' || k === 'dragonBurst' || k === 'dragonAvatar') {
            if (k !== 'dragonRoar') scene.fx.spark(tgt.x, tgt.y - 84 * BASE * tgt.scale, 'R', k === 'dragonAvatar' ? 2.4 : 2, att.facing);
            stage.knock(scene, tgt.id);
          } else if (k === 'dragonRampage') {
            // Loạn vũ trúng nhiều địch một lúc: tia ở từng địch, chỉ một tiếng đấm mỗi nhịp. Cú cuối nổ lớn, địch bật lùi.
            const last = e.index === SKILL_TUNING.cuonglong.hits;
            if (last) stage.knock(scene, tgt.id);
            scene.fx.spark(tgt.x - att.facing * 10, tgt.y - (80 + Math.random() * 40) * BASE * tgt.scale, e.hand ?? 'R', last ? 2.2 : 1.05, att.facing);
            if (tgt.id === att.action?.targetId || scene.lastRampageSfx !== e.index) {
              scene.lastRampageSfx = e.index ?? -1;
              if (last) sfx.boom();
              else sfx.punch(e.hand ?? 'R', 'flurry', e.index ?? 0);
              const fist = scene.heroRig.fist();
              const sh = scene.heroRig.shoulder();
              if (fist && sh) scene.fx.trail(sh.x, sh.y, fist.x, fist.y, e.hand ?? 'R', local.size / 0.62);
            }
          } else if (k === 'dragonCounter') {
            scene.counterAt = scene.vis;
            scene.counterSide = scene.parrySide;
            scene.perf.hit(local, e.hand ?? 'R', 'cross', 0);
            stage.knock(scene, tgt.id);
          } else if (k !== 'enemy') {
            scene.perf.hit(local, e.hand ?? 'R', k as HitKind, e.index ?? 0);
            if (k === 'finisher') stage.knock(scene, tgt.id);
          }
          const big = k === 'finisher' || k === 'ultimate' || k === 'dragonUpper' || k === 'dragonBurst' || k === 'stormLast' || k === 'dragonAvatar' || (k === 'dragonRampage' && e.index === SKILL_TUNING.cuonglong.hits);
          const act = att.action;
          // Huyết Mạch: số sát thương ngả dần sang đỏ theo tầng.
          const blood = att.passiveStacks / SKILL_TUNING.huyetmach.maxStacks;
          const tint = blood > 0 ? mixHex(big ? '#ffd76a' : '#ffffff', big ? '#ff6a3a' : '#ff8a7a', blood) : undefined;
          const label = e.crit
            ? `${formatNumber(e.damage)} chí mạng`
            : k === 'dragonCounter'
              ? `${formatNumber(e.damage)} phản đòn`
              : formatNumber(e.damage);
          const around = act?.kind === 'storm' || act?.kind === 'dragonChase', aloft = act?.kind === 'dragonAvatar';
          if ((act?.kind === 'combo' || act?.kind === 'dragonRampage' || around || aloft) && k !== 'ultimate' && k !== 'dragonCounter') {
            // Đánh liên hoàn: cộng dồn vào bảng đếm, chỉ cú kết bung số lớn riêng.
            if (scene.comboTally.token !== act.token) scene.comboTally = { token: act.token, hits: 0, total: 0 };
            scene.comboTally.hits += 1;
            scene.comboTally.total += e.damage;
            // Bão Quyền và Long Thần Truy Kích chạy quanh đích nên bảng đếm treo trên đích. Pháp Tướng Quyền chiếm cả phía trên nên bảng nằm dưới chân.
            const prey = (around && sim.unit(act.targetId ?? -1)) || tgt;
            const [cx, cy] = around
              ? [prey.x, prey.y - (sim.heroIdOf(prey) ? heroDraw.heroHeight(scene, prey) : enemyDraw.enemyHeight(prey)) - 96]
              : aloft ? [att.x, att.y + 64] : [att.x + att.facing * 70 * BASE, att.y - scene.heroRig.height(att.scale) - 84];
            scene.fx.comboCounter(cx, cy, scene.comboTally.hits, scene.comboTally.total, k === 'finisher' || k === 'stormLast' || k === 'dragonBurst' || k === 'dragonAvatar');
            if (big) scene.fx.number(tgt.x, top - 6, label, 'big', tint);
          } else {
            scene.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, label, big ? 'big' : 'normal', tint);
          }
          if (e.heal > 0) scene.fx.number(att.x, att.y - scene.heroRig.height(att.scale) - 10, `+${e.heal}`, 'heal');
        } else {
          scene.fx.spark(tgt.x - tgt.facing * 4, tgt.y - 95 * BASE * tgt.scale, 'enemy', 0.7, att.facing);
          sfx.enemyHit();
          if (e.absorbed > 0) scene.fx.number(tgt.x, top - 4, `-${e.absorbed}`, 'shield');
          if (e.damage - e.absorbed > 0) scene.fx.number(tgt.x + 14, top + 10, `-${e.damage - e.absorbed}`, 'enemy');
        }
        break;
      }
      case 'heroSkill': {
        heroFx.playHeroSkillFx(scene, e);
        break;
      }
      case 'saintFx': {
        diephamArenaFx.playSaintFx(scene, e);
        break;
      }
      case 'heroCue': {
        const u = sim.unit(e.unit);
        if (!u) break;
        heroVfx(e.heroId).cue?.(scene.fx, {
          cue: e.cue, arena: true, x: e.x, y: e.y, toX: e.toX, toY: e.toY, n: e.n, ms: e.ms,
          facing: u.facing, h: heroDraw.heroHeight(scene, u), body: heroDraw.heroBody(scene, u),
          follow: FOLLOWS.has(e.cue) ? () => sim.unit(e.n) ?? sim.allyHeroes.find((a) => a.id === e.n) : undefined,
        });
        if (e.heroId === 'kael') cueSound(scene, e, (title, sub) => scene.fx.banner(u.x, u.y + 70, title, sub, 'kael'));
        else oneLookFx.arenaCue(scene, e);
        break;
      }
      case 'saint': {
        const u = sim.unit(e.unit)!;
        if (e.on) {
          scene.fx.banner(u.x, u.y - heroDraw.heroHeight(scene, u) - 40, 'Hoang Cổ Thánh Thể', sim.wits ? DIEPHAM_SAINT_SKILLS[1].name : `${slotKey(3)} để trở về`, 'diepham');
        } else {
          // Hết dạng Thánh Thể: ánh vàng tan ra.
          scene.fx.transformBurst(u.x, u.y, 120);
          sfx.shield(false);
        }
        break;
      }
      case 'revive': {
        const u = sim.unit(e.unit)!;
        if (!sim.heroIdOf(u)) {
          // Xác Ướp và Pharaoh gục lần đầu: cát xoáy quanh chỗ nằm rồi đứng dậy.
          const big = isBossUnit(u);
          scene.fx.groundRing(u.x, u.y + 2, big ? 2.4 : 1.3, 0xffc766, 0, 0.9);
          scene.fx.dust(u.x, u.y, scene.fx.reduced ? 2 : big ? 10 : 5, 1.2, 0);
          scene.fx.banner(u.x, u.y - enemyDraw.enemyHeight(u) - (big ? 90 : 30), big ? 'Bất Tử Chi Thân' : 'Hồi sinh', big ? `Đứng dậy với ${formatNumber(e.hp)} máu` : undefined);
          if (big) sfx.roar();
          else sfx.rumble();
          break;
        }
        // Kim Huyết Bất Diệt: máu vàng hồi sinh tại chỗ.
        sfx.roar();
        scene.fx.groundRing(u.x, u.y + 2, 2.2, 0xffc23a, 0, 0.95);
        scene.fx.goldSmoke(u.x, u.y, 1.1);
        scene.fx.banner(u.x, u.y - heroDraw.heroHeight(scene, u) - 40, 'Kim Huyết Bất Diệt', `Hồi ${formatNumber(e.hp)} máu`);
        if (!scene.fx.reduced) scene.cameras.main.flash(220, 255, 214, 120);
        break;
      }
      case 'item':
        playItemCast(scene, scene.fx, e, (id) => {
          const u = sim.unit(id);
          return u ? u.y - (sim.heroIdOf(u) ? heroDraw.heroHeight(scene, u) : enemyDraw.enemyHeight(u)) : null;
        });
        break;
      case 'wits':
        scene.wits?.onEvent(sim, e);
        break;
      case 'heroHeal': {
        // Trí Chiến: máu do câu trả lời quyết định, nên không hiện số hồi máu của chiêu.
        if (sim.wits) break;
        const u = sim.unit(e.unit);
        if (u && e.amount > 0) {
          scene.fx.groundRing(u.x, u.y + 2, 1.1, 0x4fd1c5, 0, 0.8);
          scene.fx.number(u.x, u.y - heroDraw.heroHeight(scene, u) - 8, `+${formatNumber(e.amount)}`, 'heal');
        }
        break;
      }
      case 'moonDomain': {
        if (e.on) {
          sfx.shield(true);
          shakeScreen(scene, SHAKE_PX.medium, 140);
        }
        break;
      }
      case 'enemySkill': {
        const u = sim.unit(e.unit)!;
        const sk = skillDef(e.skill);
        if (sk && e.targetId !== sim.player.hero.id && sk.place !== 'field') {
          // Giữ cả dòng chữ trong khung nhìn khi boss đứng sát mép.
          const view = scene.cameras.main.worldView;
          const half = Math.min(300, view.width / 2);
          const bx = Math.min(view.right - half, Math.max(view.left + half, u.x));
          // Đặt cao hơn thanh máu và chỗ bật số sát thương để tên chiêu không đè lên số.
          scene.fx.banner(bx, Math.max(view.top + 150, u.y - enemyDraw.enemyHeight(u) - 120), sk.name);
        }
        break;
      }
      case 'enemyShot':
        scene.fx.shard(e.x, e.y - 62 * BASE, e.toX, e.toY - 80 * BASE, e.travel);
        sfx.whoosh();
        break;
      case 'enemySkillHit':
        enemyDraw.forestSkillFx(scene, e.unit, e.skill, e.points, e.tick, sim);
        break;
      case 'bloodline': {
        // Long Huyết bùng phát: hai vòng sóng đỏ, lóe đỏ, tên nội tại dưới chân (trên đầu là bảng đếm combo).
        // Đang giữa một chiêu lớn của Kael thì thôi, kẻo che mất chiêu. Thẻ tướng vẫn báo đầy tầng.
        const u = sim.unit(e.unit);
        if (u && !UNTOUCHED.has(u.action?.kind ?? '')) {
          const sc = u.scale;
          scene.fx.groundRing(u.x, u.y + 2, 2.6 * sc, 0xff3a3a, 0, 0.95);
          scene.fx.groundRing(u.x, u.y + 2, 3.6 * sc, 0xff7a4a, 140, 0.8);
          scene.fx.banner(u.x, u.y + 70, 'Huyết Mạch Thức Tỉnh', 'Long Quyền kết combo luôn chí mạng');
          sfx.roar();
          if (!scene.fx.reduced) scene.cameras.main.flash(200, 255, 70, 60);
        }
        break;
      }
      case 'dodge': {
        const u = sim.unit(e.unit)!;
        if (sim.heroIdOf(u) && e.parry) {
          // Long Bộ Tá Lực: gạt đòn ra trước mặt.
          scene.fx.parryFlash(u.x + u.facing * 60 * BASE * u.scale, u.y - 95 * BASE * u.scale, u.facing, u.scale * 0.9);
          // tàn ảnh xanh ở chỗ đầu vừa rời đi, thân thật đã slip (xem PARRY_MS trong drawHero)
          scene.parrySide = (scene.parrySide + 1) % SLIP_FRAMES.length;
          if (scene.vis - scene.parryAt > PARRY_SNAP_MS * 2) {
            const frame = 'dragon_punch3';
            const m = frameMeta(frame);
            const size = BASE * u.scale;
            scene.fx.ghost(texKey(frame), u.x, u.y, size * u.facing, size, (m.anchorX ?? m.w / 2) / m.w, (m.anchorY ?? m.h) / m.h, 0x9fe3ff, 0.4, 240, u.y - 0.5);
          }
          scene.parryAt = scene.vis;
          scene.fx.number(u.x, u.y - heroDraw.heroHeight(scene, u) - 4, 'Gạt', 'shield');
          sfx.whoosh();
        } else if (e.miss) {
          // Kẻ đánh đang mờ mắt (Phệ Quang của La Hầu). Lính đánh lính mà trượt thì không hiện chữ.
          const by = sim.unit(e.attacker);
          if (sim.heroIdOf(u) || (by && sim.heroIdOf(by))) scene.fx.number(u.x, u.y - 128 * BASE * u.scale, 'Trượt', 'shield');
        } else if (sim.heroIdOf(u) && !UNTOUCHED.has(u.action?.kind ?? '')) scene.fx.number(u.x, u.y - heroDraw.heroHeight(scene, u) - 4, 'Né', 'shield');
        break;
      }
      case 'dragonFx':
        kaelArenaFx.playDragonFx(scene, sim, e);
        break;
      case 'clone':
        // Cụm mây hiện phân thân do heroes/wukong/vfx.ts vẽ.
        break;
      case 'pilot': {
        const u = sim.unit(e.unit);
        if (u && e.on) scene.fx.banner(u.x, u.y - 300 * BASE, 'Điều khiển Mahoraga', NO_KEYS ? 'Ba ô chiêu là đòn của Mahoraga' : 'Phím 1, 2, 3 · E để về Megumi');
        break;
      }
      case 'shiki':
      case 'shikiFx':
      case 'orb':
      case 'adapt':
      case 'totality':
        scene.shikiR?.handleEvent(sim, e);
        break;
      case 'bossMove':
      case 'bossStrike':
      case 'bossPhase':
      case 'bossBreak':
      case 'bossFx':
      case 'bossRiddle':
        bossEvent(scene, sim, e);
        break;
      case 'death': {
        const u = sim.unit(e.unit)!;
        // Tâm Rễ và bình vỡ có mảnh bắn ra riêng (bossFx).
        if (u.prop) break;
        if (u.boss) {
          scene.deadAt.set(u.id, scene.vis);
          bossDown(scene, u);
          break;
        }
        scene.deadAt.set(u.id, scene.vis);
        if (u.shiki) scene.shikiR?.markDead(u.id);
        else scene.fx.deathPoof(u.x, u.y);
        sfx.death();
        break;
      }
      case 'shield': {
        const u = sim.unit(e.unit)!;
        if (e.on) scene.fx.shieldPop(u.x, u.y - 80 * BASE * u.scale, BASE / 0.62);
        sfx.shield(e.on);
        break;
      }
      case 'transform': {
        const u = sim.unit(e.unit)!;
        if (!e.on) {
          // Về hình người ngay trong vụ nổ của Pháp Tướng Quyền thì vụ nổ đó đã che hết.
          if (u.action?.kind === 'dragonAvatar') break;
          scene.fx.transformBurst(u.x, u.y, 120);
          sfx.shield(false);
        } else {
          scene.fx.banner(u.x, u.y - 180, 'Nguyên Thủy Long Hóa', sim.wits ? 'Long Thần Truy Kích' : 'Đổi cả ba chiêu', 'kael');
        }
        break;
      }
      case 'terrain':
        terrainStrike(scene, e);
        break;
      case 'wave': {
        const view = scene.cameras.main.worldView;
        // Đợt có boss: dừng một nhịp giới thiệu như lúc vào trận.
        const met = scene.phase === 'fight' && sim.enemies().some((u) => u.boss && u.alive) && scene.startBossIntro(sim);
        if (!met) scene.fx.banner(view.centerX, view.top + 150, `Đợt ${e.wave}/${e.total}`, 'Quân tiếp viện kéo tới');
        break;
      }
      case 'end': {
        if (e.result.outcome !== 'victory') break;
        // Đòn kết liễu: chậm lại và camera hướng về kẻ địch vừa gục.
        const last = [...sim.enemies()].filter((u) => !u.alive && !u.prop).sort((a, b) => (scene.deadAt.get(b.id) ?? 0) - (scene.deadAt.get(a.id) ?? 0))[0];
        if (sim.speed === 1) scene.feel.slow(700, 0.25);
        if (last && !scene.fx.reduced) scene.holdLook({ x: last.x, y: last.y - 50, k: 0.16 });
        break;
      }
      default:
        break;
    }
  }
}

export function isBossUnit(u: Unit): boolean {
  const fid = forestIdOf(u.look);
  return u.look === 'shadowBoss' || (!!fid && !!FOREST_UNITS[fid].boss);
}
