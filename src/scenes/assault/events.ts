/** Biến sự kiện của trận Đánh làng thành hình ảnh, tiếng và rung màn hình. */
import { sfx } from '../../audio/Sfx';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import type { RaidEvent } from '../../battle/assault/types';
import { SHIKI_KIND, type DefenseEvent } from '../../battle/DefenseSim';
import { SHAKE_PX, shakeScreen } from '../../battle/screenShake';
import { HEROES } from '../../config/heroes';
import { TOWERS } from '../../config/towers';
import { formatNumber } from '../../utils/format';
import { handleHeroEvent } from '../defense/events';
import type { AssaultScene } from '../AssaultScene';

const LOOT_TINT = { gold: '#ffd86b', wood: '#e8b27a', stone: '#d5dee8' } as const;

/** Chỗ này đang ở trong khung nhìn (chừa thêm một ít quanh mép). Ngoài khung thì khỏi phát tiếng, khỏi rung. */
function seen(scene: AssaultScene, x: number, y: number): boolean {
  const v = scene.cameras.main.worldView;
  return x > v.x - 120 && x < v.right + 120 && y > v.y - 120 && y < v.bottom + 200;
}

/** Sự kiện của đội tướng, thức thần và lính. Số sát thương của lính bỏ bớt: cả chục người đánh một lúc thì số che kín sân. */
export function handleEvents(scene: AssaultScene, sim: AssaultSim, events: readonly DefenseEvent[]): void {
  for (const ev of events) {
    if (handleHeroEvent(scene, sim, ev)) continue;
    if (ev.type === 'hit') {
      if (ev.kind === SHIKI_KIND) scene.fx.number(ev.x, ev.y - 96, formatNumber(ev.damage), sim.unit(ev.attacker)?.side === 'enemy' ? 'enemy' : 'normal');
    } else if (ev.type === 'summon') sfx.drop();
    else if (ev.type === 'death' && sim.unit(ev.unit)?.shiki) scene.shikiR?.markDead(ev.unit);
  }
}

export function handleRaidEvents(scene: AssaultScene, sim: AssaultSim): void {
  for (const ev of sim.consumeRaidEvents()) onRaidEvent(scene, sim, ev);
}

/** Hướng của một điểm so với giữa làng, nói theo màn hình người chơi đang nhìn. */
function sideOf(sim: AssaultSim, x: number, y: number): string {
  const { midX, midY } = sim;
  const dx = x - midX;
  const dy = (y - midY) * 1.7;
  const flat = Math.abs(dy) < Math.abs(dx) * 0.42;
  const tall = Math.abs(dx) < Math.abs(dy) * 0.42;
  const v = dy < 0 ? 'trên' : 'dưới';
  const h = dx < 0 ? 'trái' : 'phải';
  return flat ? `bên ${h}` : tall ? `phía ${v}` : `góc ${v} bên ${h}`;
}

function onRaidEvent(scene: AssaultScene, sim: AssaultSim, ev: RaidEvent): void {
  const { fx, village } = scene;
  switch (ev.type) {
    case 'shot': {
      const i = sim.buildings.findIndex((b) => b.x === ev.x && b.y === ev.y);
      scene.shots.add(ev, village.topOf(i));
      if (seen(scene, ev.x, ev.y)) sfx.shot(TOWERS[ev.tower].shot);
      break;
    }
    case 'land':
      scene.shots.land(ev);
      if (!seen(scene, ev.x, ev.y)) break;
      if (ev.tower === 'mortar') {
        fx.groundRing(ev.x, ev.y, 1.15, 0xffc08a, 0, 0.9);
        fx.dust(ev.x, ev.y, fx.reduced ? 3 : 7, 1.1);
        fx.rocks(ev.x, ev.y - 10, fx.reduced ? 2 : 6, 0, 0.9);
        sfx.crumble(false);
        shakeScreen(scene, SHAKE_PX.light, 90);
      } else if (ev.tower === 'spiketrap') {
        fx.dust(ev.x, ev.y, 5, 0.9);
        fx.spark(ev.x, ev.y - 24, 'enemy', 1.1, 1);
        sfx.enemyHit();
      }
      break;
    case 'trap':
      village.springTrap(ev.x, ev.y);
      break;
    case 'blast':
      fx.groundRing(ev.x, ev.y, 1.35, 0xff8a3a, 0, 0.95);
      fx.spark(ev.x, ev.y - 20, 'R', 1.7, 1);
      fx.rocks(ev.x, ev.y - 14, fx.reduced ? 3 : 8, 0, 1);
      if (!seen(scene, ev.x, ev.y)) break;
      sfx.boom();
      shakeScreen(scene, SHAKE_PX.light, 110);
      break;
    case 'wallDown':
      village.breakWall(ev.index);
      if (seen(scene, ev.x, ev.y)) sfx.crumble(false);
      break;
    case 'down':
      onCollapse(scene, sim, ev.index);
      break;
    case 'waveSoon': {
      const who = ev.heroes.map((id) => HEROES[id].name).join(', ');
      scene.landing.show(ev.x, ev.y, sim.time + ev.inMs);
      scene.hud.say(`Đợt ${ev.n}/${ev.of}: ${who ? `${who} kéo quân` : 'địch'} tới từ ${sideOf(sim, ev.x, ev.y)}`, ev.inMs + 600, 'bad');
      sfx.horn();
      break;
    }
    case 'wave':
      fx.groundRing(ev.x, ev.y, 3.4, 0xff5a4a, 0, 0.95);
      fx.dust(ev.x, ev.y, fx.reduced ? 5 : 14, 1.5);
      if (seen(scene, ev.x, ev.y)) shakeScreen(scene, SHAKE_PX.light, 140);
      sfx.whoosh();
      break;
    case 'captain':
      fx.groundRing(ev.x, ev.y + 3, 2.2, 0xff6a55, 0, 0.95);
      fx.banner(ev.x, ev.y - 210, `${HEROES[ev.heroId].name} dẫn quân tới!`);
      break;
    case 'star':
      scene.hud.popStar(ev.stars, fx.reduced);
      sfx.star(ev.stars - 1);
      break;
    case 'hero': {
      const { name } = HEROES[ev.heroId];
      if (ev.state === 'enter') {
        fx.groundRing(ev.x, ev.y + 3, 1.7, 0xffd76a, 0, 0.95);
        fx.dust(ev.x, ev.y, 6, 1.1);
        sfx.whoosh();
      } else if (ev.state === 'down') {
        fx.number(ev.x, ev.y - 120, `${name} đã ngã`, 'big', '#ff9a8a');
        sfx.death();
      } else {
        fx.number(ev.x, ev.y - 130, `${name} trở lại`, 'big', '#9dffc0');
        fx.groundRing(ev.x, ev.y + 3, 1.7, 0x64ffab, 0, 0.9);
      }
      break;
    }
  }
}

function onCollapse(scene: AssaultScene, sim: AssaultSim, index: number): void {
  const b = sim.buildings[index];
  const { fx, village } = scene;
  const top = village.topOf(index);
  village.collapse(index);
  let row = 0;
  for (const k of ['gold', 'wood', 'stone'] as const) {
    const n = Math.round(b.loot[k]);
    if (n > 0) fx.number(b.x, Math.max(top, b.y - 190) + row++ * 34, `+${formatNumber(n)}`, 'heal', LOOT_TINT[k]);
  }
  const hall = b.role === 'townhall';
  if (hall) {
    fx.goldSmoke(b.x, b.y, 2.6);
    fx.groundRing(b.x, b.y, 5.2, 0xffd76a, 0, 0.95);
    fx.groundRing(b.x, b.y, 3.4, 0xfff3c4, 160, 0.8);
    fx.banner(b.x, top - 40, sim.hold ? 'Nhà chính của bạn đã sập!' : 'Nhà chính sụp đổ!');
    sfx.rumble();
  }
  if (!hall && !seen(scene, b.x, b.y)) return;
  sfx.crumble(true);
  shakeScreen(scene, hall ? SHAKE_PX.heavy : b.rect.size > 2 ? SHAKE_PX.medium : SHAKE_PX.light, hall ? 260 : 130);
}
