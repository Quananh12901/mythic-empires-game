/** Biến sự kiện của trận Bảo vệ thành thành hình ảnh, tiếng và rung màn hình. */
import type { DefenseScene } from '../DefenseScene';
import type { HeroFieldScene } from '../HeroFieldScene';
import * as heroFx from './heroFx';
import * as unitDraw from './units';
import * as fort from './fort';
import * as outposts from './outposts';
import { sfx } from '../../audio/Sfx';
import { music } from '../../audio/Music';
import { DefenseSim, SHIKI_KIND, type DefenseEvent } from '../../battle/DefenseSim';
import { SHAKE_PX, shakeScreen } from '../../battle/screenShake';
import { COMMANDER_KIND, FIELD } from '../../config/defense';
import { isChop, isGiant } from '../../config/duongtien';
import { oneLook } from '../../config/heroArt';
import { FOLLOWS, heroVfx } from '../../battle/heroes/heroVfx';
import { cueSound, fieldPooled, swingSound } from '../../battle/heroes/oneLookFx';
import { playItemCast } from '../../battle/itemFx';
import { formatNumber } from '../../utils/format';
import { NO_KEYS } from '../../utils/keyHint';
import { shikiSource } from './shared';

/** Tên đòn của tướng thống lĩnh cho bộ hiệu ứng riêng: chiêu thứ mấy, hoặc đòn thường. Pháp Tướng có tên đòn khác. */
function moveName(sim: DefenseSim, slot?: number): string {
  const st = sim.cmdState, cast = st?.cast?.kind;
  if (slot) return cast?.endsWith(String(slot)) ? cast : `skill${slot}`;
  return !st || !isGiant(st) ? 'basic' : isChop(sim.commander?.swings ?? 0) ? 'giantChop' : 'giantBasic';
}

/**
 * Sự kiện của đội tướng, giống nhau ở mọi trận trên sân rộng: thức thần, trang bị, chiêu, đòn đánh của tướng thống lĩnh.
 * Trả về false khi sự kiện không thuộc nhóm này để cảnh tự xử lý.
 */
export function handleHeroEvent(scene: HeroFieldScene, sim: DefenseSim, ev: DefenseEvent): boolean {
  switch (ev.type) {
    case 'shiki':
    case 'shikiFx':
    case 'adapt':
    case 'totality':
      scene.shikiR?.handleEvent(shikiSource(sim), ev);
      return true;
    case 'item':
      playItemCast(scene, scene.fx, ev, (id) => {
        const u = sim.unit(id);
        return u ? u.y - 110 : null;
      });
      return true;
    case 'pilot': {
      const u = sim.unit(ev.unit);
      if (u && ev.on) scene.fx.banner(u.x, u.y - 260, 'Điều khiển Mahoraga', NO_KEYS ? 'Ba ô chiêu là đòn của Mahoraga' : 'Q, W, E · F để về Megumi');
      return true;
    }
    case 'hit': {
      if (ev.kind !== COMMANDER_KIND) return false;
      const facing = ev.fromX <= ev.x ? 1 : -1;
      const up = scene.hitRise(ev.target);
      const lead = ev.attacker === sim.commander?.id ? scene.leader : null;
      const one = lead && oneLook(lead.heroId) ? lead.heroId : null, move = moveName(sim, ev.slot);
      const own = !!lead && !!heroVfx(lead.heroId).hit?.(scene.fx, {
        kind: one ? move : ev.strike ? 'strike' : 'basic', arena: false, x: ev.x, y: ev.y - 52 - up, groundY: ev.y, facing, h: scene.signature.height, targetH: scene.signature.height * 0.8, crit: !!ev.crit, killed: false,
        from: { x: ev.fromX, y: ev.fromY }, struct: sim.isBuilding({ id: ev.target }),
      });
      scene.fx.quiet = own;
      swingSound(move);
      if (!own && ev.attacker === sim.commander?.id && scene.leader) scene.signature.hit(scene.leader.heroId, sim.time, ev.x, ev.y - 52 - up, facing, !!(ev.strike || ev.crit));
      if (up && ev.damage <= 0) {
        // Khiên của boss chặn hết: phần nhìn của trận Săn boss hiện tổng riêng.
      } else if (one && fieldPooled(one, ev, move)) scene.fx.burstTotal(`${ev.attacker}:${ev.slot}:${ev.target}`, ev.x, ev.y - 96 - up, ev.damage);
      else scene.fx.number(
        ev.x,
        ev.y - 96 - up,
        ev.crit ? `${formatNumber(ev.damage)}!` : formatNumber(ev.damage),
        ev.crit || ev.strike ? 'big' : 'normal',
        ev.crit ? '#ff9a5a' : undefined,
      );
      scene.fx.spark(ev.x, ev.y - 52 - up, facing > 0 ? 'R' : 'L', ev.strike ? 1.35 : 0.85, facing);
      if (ev.strike) {
        scene.fx.groundRing(ev.x, ev.y + 2, 1.4, unitDraw.leaderColor(scene));
        sfx.punch('R', 'cross');
      } else {
        sfx.punch('L', 'jab');
      }
      scene.fx.quiet = false;
      return true;
    }
    case 'heroSkill':
      if (ev.unit === sim.commander?.id) scene.signature.cast(ev.heroId, ev.t, ev.kind, ev, { x: ev.toX, y: ev.toY }, false);
      heroFx.playCommanderSkillFx(scene, ev);
      return true;
    case 'heroFx':
      heroFx.playCommanderSubFx(scene, ev);
      return true;
    case 'heroCue':
      heroVfx(ev.heroId).cue?.(scene.fx, {
        cue: ev.cue, arena: false, x: ev.x, y: ev.y, toX: ev.toX, toY: ev.toY, n: ev.n, ms: ev.ms,
        facing: sim.commander?.facing ?? 1, h: scene.signature.height, body: scene.shRig?.body,
        follow: FOLLOWS.has(ev.cue) ? () => sim.unit(ev.n) ?? sim.allyHeroes.find((a) => a.id === ev.n) : undefined,
      });
      cueSound(ev.cue, ev.n);
      return true;
    case 'commander':
      if (ev.state === 'down') scene.fx.groundRing(ev.x, ev.y + 2, 1.2, 0x8a6cc4, 0, 0.7);
      else scene.fx.groundRing(ev.x, ev.y + 2, 1.4, unitDraw.leaderColor(scene));
      return true;
    default:
      return false;
  }
}

export function handleEvents(scene: DefenseScene, sim: DefenseSim, events: DefenseEvent[]): void {
  for (const ev of events) {
    if (handleHeroEvent(scene, sim, ev)) continue;
    switch (ev.type) {
      case 'fort':
      case 'engine':
        fort.onFortEvent(scene, ev);
        break;
      case 'outpost':
        outposts.onOutpostEvent(scene, ev);
        break;
      case 'hit': {
        const ally = ev.kind === SHIKI_KIND ? sim.unit(ev.attacker)?.side !== 'enemy' : (scene.laneFoe ? sim.unit(ev.attacker)?.side === 'ally' : ev.kind >= 0);
        scene.fx.number(ev.x, ev.y - (ally ? 96 : 70), formatNumber(ev.damage), ally ? 'normal' : 'enemy');
        if (!ally) scene.fx.spark(ev.x, ev.y - 40, 'enemy', 0.6, -1);
        break;
      }
      case 'arrow':
        scene.arrows.push({ t: ev.t, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y - 50 });
        break;
      case 'enemyArrow':
        scene.arrows.push({ t: ev.t, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y - 52, enemy: true });
        break;
      case 'cannon':
        if (ev.phase === 'fire') {
          scene.cannonBalls.push({ t: ev.t, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, radius: ev.radius, flightMs: ev.flightMs });
          sfx.whoosh();
        } else if (sim.fort) {
          scene.fx.groundRing(ev.x, ev.y + 2, 1.7, 0xd8c09a, 0, 0.85);
          scene.fx.spark(ev.x, ev.y - 18, 'R', 1.1, 1);
          sfx.boom();
          shakeScreen(scene, SHAKE_PX.light, 90);
        } else {
          scene.fx.groundRing(ev.x, ev.y + 2, 2.2, 0xff3b5c, 0, 0.95);
          scene.fx.spark(ev.x, ev.y - 24, 'enemy', 1.6, -1);
          if (ev.damage) scene.fx.number(ev.x, ev.y - 105, `-${formatNumber(ev.damage)}`, 'enemy');
          sfx.boom();
          shakeScreen(scene, SHAKE_PX.medium, 170);
        }
        break;
      case 'enemyStructure':
        scene.fx.number(
          ev.x,
          FIELD.laneTop - (ev.target === 'bastion' ? 120 : 175),
          ev.shielded ? `${formatNumber(ev.damage)} (Khiên)` : ev.ram ? `${formatNumber(ev.damage)}!` : formatNumber(ev.damage),
          ev.ram ? 'big' : 'normal',
          ev.ram ? '#ffd76a' : ev.shielded ? '#9ad8ff' : '#ff9a8a',
        );
        scene.fx.spark(ev.x - 16, ev.y - 55, 'R', ev.ram ? 1.55 : 0.9, 1);
        if (ev.ram) {
          sfx.boom();
          shakeScreen(scene, SHAKE_PX.medium, 140);
        }
        break;
      case 'bastionFall':
        scene.fx.banner(ev.x, FIELD.laneTop - 95, 'Trụ Hộ Thành Sụp Đổ!');
        scene.fx.groundRing(ev.x, ev.y + 4, 3.0, 0xff5a36, 0, 0.95);
        scene.fx.goldSmoke(ev.x, ev.y, 1.35);
        sfx.rumble();
        shakeScreen(scene, SHAKE_PX.heavy, 260);
        break;
      case 'bossAlert':
        music.play('boss');
        scene.fx.banner(ev.x - 80, FIELD.laneTop - 92, `${ev.name} xuất kích!`);
        scene.fx.groundRing(ev.x, ev.y + 4, 2.6, 0xff3b5c, 0, 0.95);
        sfx.roar();
        shakeScreen(scene, SHAKE_PX.medium, 200);
        break;
      case 'warOrder':
        if (ev.kind === 'ram') {
          scene.fx.banner(ev.x + 80, ev.y - 110, 'Xe Công Thành xuất kích!');
          scene.fx.groundRing(ev.x, ev.y + 4, 1.9, 0xffc94a, 0, 0.9);
          sfx.rumble();
        } else if (ev.kind === 'fortify') {
          scene.fx.banner(FIELD.gateX + 60, FIELD.laneTop - 95, 'Gia cố thành!');
          scene.fx.groundRing(FIELD.gateX, ev.y + 4, 2.5, 0x6ce0ff, 0, 0.92);
          sfx.shield(true);
        } else if (ev.kind === 'volley') {
          scene.fx.banner(ev.x, FIELD.laneTop - 95, 'Mưa Hỏa Tiễn!');
          sfx.whoosh();
          const rad = ev.radius ?? 220;
          for (let i = 0; i < 14; i++) {
            const ox = ev.x + ((i / 13) - 0.5) * rad * 1.75;
            const oy = FIELD.laneTop + 18 + ((i * 47) % (FIELD.laneBottom - FIELD.laneTop - 32));
            scene.arrows.push({ t: ev.t + (i % 4) * 28, fromX: FIELD.castleX + 30, fromY: FIELD.laneTop - 170, x: ox, y: oy, fire: true });
          }
          scene.time.delayedCall(360, () => {
            if (!scene.sys.isActive()) return;
            scene.fx.groundRing(ev.x, ev.y + 4, 2.8, 0xff6a2b, 0, 0.92);
            sfx.boom();
            shakeScreen(scene, SHAKE_PX.light, 150);
          });
        } else if (ev.kind === 'drum') {
          scene.fx.banner(ev.x, ev.y - 155, 'Trống trận tổng công!');
          scene.fx.groundRing(ev.x, ev.y + 4, 3.0, 0xffd76a, 0, 0.95);
          sfx.roar();
        }
        break;
      case 'castle':
        scene.fx.number(FIELD.castleX + 40, FIELD.laneTop - 170, formatNumber(ev.damage), 'enemy');
        break;
      case 'wave':
        sfx.ui();
        break;
      case 'foeCastle':
        scene.fx.number(scene.fieldW - FIELD.castleX - 40, FIELD.laneTop - 170, formatNumber(ev.damage), 'normal');
        break;
      case 'gold':
        if (ev.side === 'ally') scene.fx.number(ev.x, ev.y - 90, `+${Math.round(ev.amount)}`, 'normal', '#ffd86b');
        break;
      case 'order':
        if (ev.side === 'enemy' && ev.order === 'attack') {
          scene.fx.banner(Math.min(scene.fieldW - 500, Math.max(500, scene.camX)), FIELD.laneTop - 150, 'Địch tấn công!');
          sfx.ui();
        }
        break;
      case 'death':
        if (sim.unit(ev.unit)?.shiki) scene.shikiR?.markDead(ev.unit);
        else if (ev.side === 'enemy') scene.fx.groundRing(ev.x, ev.y + 2, 0.7, 0x8a6cc4, 0, 0.6);
        break;
      default:
        break;
    }
  }
}
