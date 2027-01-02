/** Hiệu ứng hình ảnh và tiếng của Kael ở Đấu trường (chỉ phần vẽ, không đổi số liệu trận). */
import type { ArenaScene } from '../../../scenes/ArenaScene';
import { sfx } from '../../../audio/Sfx';
import { BattleSim, type BattleEvent } from '../../BattleSim';
import * as v from './vfx';

/** Vào và ra Cuồng Bạo (Dã Long Huyết). */
export function playDragonFx(scene: ArenaScene, sim: BattleSim, e: Extract<BattleEvent, { type: 'dragonFx' }>): void {
  const u = sim.unit(e.unit);
  if (!u) return;
  const height = scene.heroRig.height(u.scale);
  switch (e.fx) {
    case 'frenzyOn': {
      v.roarBlast(scene.fx, scene.heroRig.body, u.x, u.y, u.facing, height);
      scene.fx.banner(u.x, u.y + 70, 'Cuồng Bạo', 'Không bị khống chế');
      sfx.roar();
      if (!scene.fx.reduced) scene.cameras.main.flash(180, 255, 60, 50);
      break;
    }
    case 'frenzyOff':
      break;
  }
}
