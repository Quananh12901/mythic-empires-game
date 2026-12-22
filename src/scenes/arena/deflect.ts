import type { ArenaScene } from '../ArenaScene';
import type { BattleSim } from '../../battle/BattleSim';
import { GUARD, type Threat } from '../../battle/arena/Guard';
import { heroHeight } from './heroDraw';

/** Các lớp vẽ tái sử dụng, tách cảnh báo trên đất khỏi tấm khiên trước mặt tướng. */
export function drawSignals(scene: ArenaScene, sim: BattleSim, risk: Threat | null): void {
  const floor = scene.warning.clear();
  const shield = scene.deflector.clear();
  const reduced = scene.fx.reduced;
  if (sim.ended || scene.phase !== 'fight') return;
  const hero = sim.player.hero;
  const raised = sim.guard.until > sim.time;
  if (risk && !raised) {
    const { x, y, radius: r, progress: p } = risk;
    const ready = sim.time >= sim.guard.readyAt && risk.remaining <= GUARD.perfect;
    const color = ready ? 0xffdb73 : 0xff6046;
    floor.fillStyle(0x9f1823, 0.32).fillEllipse(x, y, 2 * r, r);
    floor.lineStyle(6, 0x641126, 0.85).strokeEllipse(x, y, 2 * r, r);
    floor.lineStyle(2.6, color, 1).strokeEllipse(x, y, 2 * r, r);
    const inner = r * (reduced ? 0.87 : 0.98 - 0.63 * p);
    floor.lineStyle(3, 0xffe2b0, 0.85).strokeEllipse(x, y, 2 * inner, inner);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      const dx = Math.cos(a), dy = Math.sin(a) / 2;
      floor.fillStyle(color, 1).fillTriangle(x + dx * (r - 7), y + dy * (r - 7),
        x + dx * (r + 12) - dy * 13, y + dy * (r + 12) + dx * 4,
        x + dx * (r + 12) + dy * 13, y + dy * (r + 12) - dx * 4);
    }
  }
  if (hero.alive && raised) {
    const h = Math.max(85, heroHeight(scene, hero));
    const cx = hero.x, cy = hero.y - h * 0.47;
    const rx = h * 0.57 + 12, ry = h * 0.6;
    const color = sim.guard.until - sim.time >= GUARD.duration - GUARD.perfect ? 0x91fcff : 0x77bbff;
    shield.fillStyle(0x179df0, 0.16).fillEllipse(cx, cy, rx * 2, ry * 2);
    shield.lineStyle(7, 0x2fe1ff, 0.34).strokeEllipse(cx, cy, rx * 2, ry * 2);
    shield.lineStyle(2.5, color, 1).strokeEllipse(cx, cy, rx * 2, ry * 2);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + (reduced ? 0 : scene.vis * 0.003);
      const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      shield.fillStyle(0xf3ffff, 1).fillTriangle(x, y - 7, x + 4, y, x - 4, y).fillTriangle(x, y + 7, x + 4, y, x - 4, y);
    }
  }
}
