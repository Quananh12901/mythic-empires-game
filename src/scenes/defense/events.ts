/** Biến sự kiện của đội tướng thành hình ảnh và tiếng, dùng cho mọi trận trên sân rộng. */
import type { HeroFieldScene } from '../HeroFieldScene';
import * as heroFx from './heroFx';
import * as unitDraw from './units';
import { sfx } from '../../audio/Sfx';
import { DefenseSim, type DefenseEvent } from '../../battle/DefenseSim';
import { COMMANDER_KIND } from '../../config/defense';
import { isChop } from '../../config/duongtien';
import { isGiant } from '../../config/giant';
import { oneLook } from '../../config/heroArt';
import { FOLLOWS, heroVfx } from '../../battle/heroes/heroVfx';
import { fieldCue, fieldPooled, swingSound } from '../../battle/heroes/oneLookFx';
import { cueSound } from '../../battle/heroes/kael/cueSound';
import { playItemCast } from '../../battle/itemFx';
import { formatNumber } from '../../utils/format';
import { NO_KEYS } from '../../utils/keyHint';
import { shikiSource } from './shared';

/** Tên đòn của tướng thống lĩnh cho bộ hiệu ứng riêng: chiêu thứ mấy, hoặc đòn thường. Dạng khổng lồ có tên đòn khác. */
function moveName(sim: DefenseSim, slot?: number): string {
  const st = sim.cmdState, cast = st?.cast?.kind;
  if (slot) return cast?.endsWith(String(slot)) ? cast : `skill${slot}`;
  return !st || !isGiant(st) ? 'basic' : st.giantOf === 'duongtien' && isChop(sim.commander?.swings ?? 0) ? 'giantChop' : 'giantBasic';
}

/** Nắm đấm bay tới boss khổng lồ thì rải khắp thân nó, như các đòn trúng. */
function liftAt(scene: HeroFieldScene, sim: DefenseSim, x: number, y: number): (() => number) | undefined {
  const foe = sim.enemies().find((e) => Math.hypot(e.x - x, e.y - y) < 40);
  return foe && (() => scene.hitRise(foe.id));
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
      // Bốn chiêu này của Kael đấm dồn: số cộng vào một dòng ở mỗi đích, tiếng theo nhịp chiêu (kael/cueSound.ts).
      const act = lead?.heroId === 'kael' ? sim.cmdState?.cast?.kind : undefined, rain = act === 'rampage' || act === 'storm' || act === 'chase' || act === 'avatar';
      const own = !!lead && !!heroVfx(lead.heroId).hit?.(scene.fx, {
        kind: one ? move : rain ? act! : ev.strike ? 'strike' : 'basic', arena: false, x: ev.x, y: ev.y - 52 - up, groundY: ev.y, facing, h: scene.signature.height, targetH: scene.signature.height * 0.8, crit: !!ev.crit, killed: false,
        from: { x: ev.fromX, y: ev.fromY }, struct: sim.isBuilding({ id: ev.target }),
      });
      scene.fx.quiet = own;
      swingSound(one, move);
      if (!own && ev.attacker === sim.commander?.id && scene.leader) scene.signature.hit(scene.leader.heroId, sim.time, ev.x, ev.y - 52 - up, facing, !!(ev.strike || ev.crit));
      if (up && ev.damage <= 0) {
        // Khiên của boss chặn hết: phần nhìn của trận Săn boss hiện tổng riêng.
      } else if (rain || (one && fieldPooled(one, ev, move))) scene.fx.burstTotal(`${ev.attacker}:${ev.slot}:${ev.target}`, ev.x, ev.y - 96 - up, ev.damage);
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
        if (act !== 'avatar') sfx.punch('R', 'cross');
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
        facing: sim.commander?.facing ?? 1, h: scene.signature.height, body: (ev.heroId === 'kael' ? scene.kaelRig : scene.shRig)?.body,
        follow: FOLLOWS.has(ev.cue) ? () => sim.unit(ev.n) ?? sim.allyHeroes.find((a) => a.id === ev.n) : undefined,
        lift: ev.cue === 'fist' ? liftAt(scene, sim, ev.toX, ev.toY) : undefined,
      });
      if (ev.heroId === 'kael') cueSound(scene, ev, (title) => scene.fx.banner(ev.x, ev.y + 70, title));
      else fieldCue(scene, ev);
      return true;
    case 'commander':
      if (ev.state === 'down') scene.fx.groundRing(ev.x, ev.y + 2, 1.2, 0x8a6cc4, 0, 0.7);
      else scene.fx.groundRing(ev.x, ev.y + 2, 1.4, unitDraw.leaderColor(scene));
      return true;
    default:
      return false;
  }
}
