/** Vẽ địa thế: vòng báo trước trên sàn và hiệu ứng lúc tác động. */
import { TERRAINS } from '../../config/terrain';
import type { BattleSim } from '../../battle/BattleSim';
import type { BattleEvent } from '../../battle/arena/types';
import { sfx } from '../../audio/Sfx';
import { formatNumber } from '../../utils/format';
import type { ArenaScene } from '../ArenaScene';
import { hasFx, ice, pillar } from './bossArt';

export function drawTerrainWarning(scene: ArenaScene, sim: BattleSim): void {
  const f = sim.terrain;
  const g = scene.terrainGfx.clear();
  if (!f?.spots.length || sim.ended || scene.phase !== 'fight') return;
  const p = Math.min(1, (sim.time - f.warnAt) / (f.strikeAt - f.warnAt));
  const { color, radius: r } = f.def;
  for (const s of f.spots) {
    g.fillStyle(color, 0.2).fillEllipse(s.x, s.y, 2 * r, r);
    g.fillStyle(color, 0.3).fillEllipse(s.x, s.y, 2 * r * p, r * p);
    g.lineStyle(5, 0x0a0d18, 0.5).strokeEllipse(s.x, s.y, 2 * r, r);
    g.lineStyle(3.5, color, 1).strokeEllipse(s.x, s.y, 2 * r, r);
  }
}

export function terrainStrike(scene: ArenaScene, e: Extract<BattleEvent, { type: 'terrain' }>): void {
  const def = TERRAINS[e.terrain];
  const { fx } = scene;
  for (const p of e.points) {
    fx.groundRing(p.x, p.y, def.radius / 40, def.color, 0, 0.95);
    if (e.terrain === 'forest') {
      if (!fx.reduced) for (let i = 0; i < 5; i++) pillar(scene, p.x + (i - 2) * 34, p.y, def.color, 80, 12, { delay: i * 60 });
    } else if (e.terrain === 'sky') {
      bolt(scene, p.x, p.y, def.color);
    } else if (e.terrain === 'inferno') {
      pillar(scene, p.x, p.y, def.color, 250, 62);
      fx.rocks(p.x, p.y, fx.reduced ? 3 : 8, 1);
    } else if (e.terrain === 'mine') {
      shards(scene, p.x, p.y, def.color, def.radius);
      fx.rocks(p.x, p.y, fx.reduced ? 2 : 6, 1);
    } else if (e.terrain === 'frost') {
      // Trận gặp Nữ Hoàng Băng đã tải sẵn tranh gai băng.
      if (hasFx(scene, 'iceWall')) ice(scene, p.x, p.y, def.radius * 0.9, 0, 1.4);
      else shards(scene, p.x, p.y, def.color, def.radius, true);
    } else if (e.terrain === 'shadow') {
      const n = fx.reduced ? 3 : 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        tendril(scene, p.x + Math.cos(a) * def.radius * 0.62, p.y + Math.sin(a) * def.radius * 0.31, def.color, i * 35);
      }
    }
    if (e.terrain !== 'forest' && e.terrain !== 'sky') fx.dust(p.x, p.y, fx.reduced ? 3 : 8, 1.3);
  }
  if (e.terrain !== 'forest') sfx.boom();
  for (const h of e.hits) {
    if (h.amount < 0) fx.number(h.x, h.y - 120, `+${formatNumber(-h.amount)}`, 'heal');
    else fx.number(h.x, h.y - 120, formatNumber(h.amount), h.team === 'hero' ? 'enemy' : 'normal');
  }
}

/** Dải bóng tối trồi lên khỏi sàn, uốn về một bên rồi rút xuống. */
function tendril(scene: ArenaScene, x: number, y: number, color: number, delay: number): void {
  const bend = (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 14);
  const h = 74 + Math.random() * 40;
  const left: { x: number; y: number }[] = [];
  const right: { x: number; y: number }[] = [];
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    const cx = Math.sin(k * 2.4) * bend;
    const half = 10 * (1 - k) ** 0.8;
    left.push({ x: cx - half, y: -h * k });
    right.unshift({ x: cx + half, y: -h * k });
  }
  const g = scene.add.graphics({ x, y }).setDepth(y + 2).setScale(1, 0.05);
  g.fillStyle(0x140a24, 0.92).fillPoints([...left, ...right], true);
  g.lineStyle(2.5, color, 0.95).strokePoints(left);
  scene.tweens.add({ targets: g, scaleY: 1, duration: 190, delay, ease: 'Back.Out' });
  scene.tweens.add({ targets: g, alpha: 0, scaleY: 0.3, delay: delay + 780, duration: 280, onComplete: () => g.destroy() });
}

/** Sét đánh từ trời: một tia chính gãy khúc, vài nhánh con, và quầng loé ở chân. */
function bolt(scene: ArenaScene, x: number, y: number, color: number): void {
  const { fx } = scene;
  const step = 26;
  const main: { x: number; y: number }[] = [{ x: 0, y: 0 }];
  // Đi từ chân lên trời, càng lên cao càng lệch dần về một bên.
  const drift = (Math.random() - 0.5) * 9;
  for (let i = 1; i < 24; i++) main.push({ x: main[i - 1].x * 0.94 + drift + (Math.random() - 0.5) * 34, y: -i * step });
  const lines = [main];
  if (!fx.reduced)
    for (const at of [5, 9, 14]) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const twig = [main[at]];
      for (let i = 1; i < 5; i++) twig.push({ x: twig[i - 1].x + side * (10 + Math.random() * 20), y: twig[i - 1].y + 8 + Math.random() * 18 });
      lines.push(twig);
    }
  const g = scene.add.graphics({ x, y }).setDepth(y + 4).setBlendMode('ADD');
  lines.forEach((pts, i) => {
    const thin = i ? 0.45 : 1;
    g.lineStyle(26 * thin, color, 0.1).strokePoints(pts);
    g.lineStyle(13 * thin, color, 0.28).strokePoints(pts);
    g.lineStyle(4.5 * thin, 0xffffff, 1).strokePoints(pts);
  });
  const glow = fx.img('fx-flare', x, y - 10, color, true, y + 5);
  // Nháy hai lần rồi tắt, như sét thật.
  fx.add([g, glow], 380, (u) => {
    g.setAlpha(u < 0.14 ? 1 : u < 0.24 ? 0.35 : (1 - u) / 0.76);
    glow.setScale(2.4 - 1.2 * u).setAlpha(1 - u);
  });
}

/** Tinh thể rơi từ trên xuống, hoặc gai băng mọc từ dưới lên. */
function shards(scene: ArenaScene, x: number, y: number, color: number, r: number, rise = false): void {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const h = 44 + Math.random() * 40;
    const gx = x + Math.cos(a) * r * 0.6;
    const gy = y + Math.sin(a) * r * 0.3;
    const g = scene.add.graphics({ x: gx, y: gy }).setDepth(gy + 2);
    const flip = rise ? 1 : -1;
    g.fillStyle(color, 0.95).fillTriangle(-9, rise ? 0 : -h, 0, rise ? -h : 0, 2, rise ? 0 : -h);
    g.fillStyle(0xffffff, 0.8).fillTriangle(2, rise ? 0 : -h, 0, rise ? -h : 0, 10, rise ? 0 : -h);
    if (rise) g.setScale(1, 0.05);
    else g.setY(gy - 190);
    scene.tweens.add({ targets: g, ...(rise ? { scaleY: flip } : { y: gy }), duration: 130, delay: i * 18, ease: 'Quad.In' });
    scene.tweens.add({ targets: g, alpha: 0, delay: rise ? 750 : 320, duration: 260, onComplete: () => g.destroy() });
  }
}
