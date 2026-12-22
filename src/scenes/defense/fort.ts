/** Vẽ công sự, ô đặt, tầm bắn và khí tài trên sân ba ngả (config/fort.ts). */
import type { DefenseScene } from '../DefenseScene';
import { sfx } from '../../audio/Sfx';
import type { DefenseEvent, DefenseSim } from '../../battle/DefenseSim';
import { FORT_CELLS, FORT_DEFS, FORT_FIELD, FORT_TYPES, fortPos, MANTLET_COVER, MANTLET_KIND, TREBUCHET_KIND, type FortBuild, type FortType } from '../../config/fort';

import { FIELD_LIGHT, groundShadow, YARD } from './shared';

const key = (id: string) => `fort-${id}`;
/** Chiều cao hiển thị trên sân và chỗ chạm đất (tỉ lệ theo chiều cao ảnh). */
const LOOK: Record<FortType, { h: number; oy: number }> = {
  arrow: { h: 160, oy: 0.98 },
  ballista: { h: 92, oy: 0.98 },
  catapult: { h: 92, oy: 0.98 },
  frost: { h: 118, oy: 0.98 },
  wall: { h: 80, oy: 0.98 },
  trap: { h: 44, oy: 0.9 },
};
const ENGINE_LOOK: Record<number, { id: string; h: number }> = { [TREBUCHET_KIND]: { id: 'trebuchet', h: 150 }, [MANTLET_KIND]: { id: 'mantlet', h: 104 } };

export function preloadFort(scene: DefenseScene): void {
  if (!scene.textures.exists(YARD)) scene.load.image(YARD, 'assets/fort/yard.webp');
  for (const id of [...FORT_TYPES, 'trebuchet', 'mantlet']) if (!scene.textures.exists(key(id))) scene.load.image(key(id), `assets/fort/${id}.webp`);
}

/** Ô gần điểm chạm nhất, null nếu chạm ngoài ô. */
export function cellAtPoint(x: number, y: number): number | null {
  let best: number | null = null;
  let bd = 1;
  for (let c = 0; c < FORT_CELLS; c++) {
    const p = fortPos(c);
    const d = Math.max(Math.abs(x - p.x) / (FORT_FIELD.colStep / 2), Math.abs(y - (p.y - 6)) / (FORT_FIELD.halfRow + 4));
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

export function clearFort(scene: DefenseScene): void {
  scene.fortImgs.forEach((i) => i.destroy());
  scene.fortImgs.clear();
  scene.engineImgs.forEach((i) => i.destroy());
  scene.engineImgs.clear();
  scene.bolts = [];
  scene.plotGfx?.clear();
  scene.boltGfx?.clear();
}

export function drawFort(scene: DefenseScene, sim: DefenseSim): void {
  if (!sim.fort) return;
  drawPlots(scene, sim);
  const t = sim.time;
  const seen = new Set<number>();
  for (const b of sim.forts) {
    if (!scene.textures.exists(key(b.type))) continue;
    seen.add(b.id);
    let img = scene.fortImgs.get(b.id);
    const L = LOOK[b.type];
    if (!img) {
      img = scene.add.image(b.x, b.y, key(b.type)).setOrigin(0.5, L.oy).setFlipX(b.side === 'enemy');
      scene.fortImgs.set(b.id, img);
    }
    const s = (L.h / img.height) * (1 + 0.07 * (b.level - 1));
    const since = t - b.lastShot;
    const dir = b.side === 'ally' ? 1 : -1;
    const kick = b.type !== 'frost' && since < 220 ? Math.sin((since / 220) * Math.PI) : 0;
    const u = b.unitId ? sim.unit(b.unitId) : undefined;
    const hurt = u ? t - u.hurtAt < 120 : false;
    img
      .setPosition(b.x - (b.type === 'ballista' || b.type === 'catapult' ? kick * 7 * dir : 0), b.y + 12)
      .setScale(s, s * (b.type === 'trap' ? 1 + 0.25 * kick : 1))
      .setDepth(b.type === 'trap' ? 5 : b.y + 4)
      .setTint(hurt ? 0xff9a8a : FIELD_LIGHT[scene.art])
      .setAlpha(b.type === 'trap' && b.side === 'enemy' ? 0.3 : 1);
    if (b.type !== 'trap') groundShadow(scene.plotGfx, b.x, b.y + 11, img.displayWidth);
    if (!u) continue;
    if (b.level > 1) for (let i = 0; i < b.level; i++) scene.bars.fillStyle(0xffd86b, 1).fillCircle(b.x + (i - (b.level - 1) / 2) * 9, b.y + 24, 3);
    if (u.hp < u.maxHp) {
      const bw = 48;
      const by = b.y + 12 - L.h * L.oy - 8;
      scene.bars.fillStyle(0x100d18, 0.85).fillRoundedRect(b.x - bw / 2 - 1, by - 1, bw + 2, 7, 2);
      scene.bars.fillStyle(b.side === 'ally' ? 0x69e3a2 : 0xe0566a, 1).fillRoundedRect(b.x - bw / 2, by, bw * Math.max(0, u.hp / u.maxHp), 5, 1.5);
    }
  }
  for (const [id, img] of scene.fortImgs) {
    if (!seen.has(id)) {
      img.destroy();
      scene.fortImgs.delete(id);
    }
  }
  drawEngines(scene, sim);
  drawBolts(scene, sim);
}

/** Ô đặt chỉ hiện khi mở Bố phòng, kèm tầm bắn của loại đang chọn. */
function drawPlots(scene: DefenseScene, sim: DefenseSim): void {
  const g = scene.plotGfx;
  g.clear();
  // Quái đang bị chậm vì Trụ Băng.
  for (const u of sim.units) {
    if (u.alive && u.chillUntil !== undefined && sim.time < u.chillUntil) g.lineStyle(2.5, 0x9be8ff, 0.8).strokeEllipse(u.x, u.y + 3, 46, 15);
  }
  const p = scene.fortPanel;
  if (!p?.open) return;
  const pulse = 0.5 + 0.5 * Math.sin(scene.time.now / 260);
  for (let c = 0; c < FORT_CELLS; c++) {
    const { x, y } = fortPos(c);
    const taken = !!sim.fortAt(c);
    const on = p.sel === c;
    g.fillStyle(on ? 0xffd86b : taken ? 0x7fd8ff : 0xffffff, on ? 0.35 : taken ? 0.14 : 0.16 + 0.08 * pulse).fillEllipse(x, y + 6, 92, 46);
    g.lineStyle(on ? 3.5 : 2, on ? 0xffd86b : taken ? 0x7fd8ff : 0xfff3cf, on ? 1 : 0.75).strokeEllipse(x, y + 6, 92, 46);
  }
  const sel = p.sel !== null ? sim.fortAt(p.sel) : undefined;
  if (sel) drawRange(g, sel);
  else if (scene.hoverCell !== null && p.pick && !sim.fortAt(scene.hoverCell)) drawRange(g, { type: p.pick, ...fortPos(scene.hoverCell) });
}

function drawRange(g: Phaser.GameObjects.Graphics, b: Pick<FortBuild, 'type' | 'x' | 'y'>): void {
  const d = FORT_DEFS[b.type];
  if (!d.range || b.type === 'trap') return;
  if (b.type === 'ballista') {
    g.fillStyle(0xffd86b, 0.14).fillRect(b.x, b.y - d.radius!, d.range, d.radius! * 2);
    g.lineStyle(2, 0xffd86b, 0.8).strokeRect(b.x, b.y - d.radius!, d.range, d.radius! * 2);
    return;
  }
  const c = b.type === 'frost' ? 0x9be8ff : 0xffd86b;
  g.fillStyle(c, 0.08).fillCircle(b.x, b.y, d.range);
  g.lineStyle(2, c, 0.8).strokeCircle(b.x, b.y, d.range);
  if (d.minRange) g.lineStyle(2, 0xff7a5a, 0.8).strokeCircle(b.x, b.y, d.minRange);
}

function drawEngines(scene: DefenseScene, sim: DefenseSim): void {
  const t = sim.time;
  const seen = new Set<number>();
  for (const u of sim.units) {
    const L = ENGINE_LOOK[u.kind];
    if (!L || !u.alive || !scene.textures.exists(key(L.id))) continue;
    seen.add(u.id);
    let img = scene.engineImgs.get(u.id);
    if (!img) {
      img = scene.add.image(u.x, u.y, key(L.id)).setOrigin(0.5, 0.98);
      img.setScale(L.h / img.height);
      scene.engineImgs.set(u.id, img);
    }
    const acting = t >= u.actionStart && t < u.actionEnd;
    const swing = acting ? Math.sin(((t - u.actionStart) / Math.max(1, u.actionEnd - u.actionStart)) * Math.PI) : 0;
    img
      .setPosition(u.x, u.y + 6 - (u.moving ? Math.abs(Math.sin(t / 120)) * 3 : 0))
      .setAngle(-5 * swing)
      .setDepth(u.y)
      .setTint(t - u.hurtAt < 120 ? 0xff9a8a : FIELD_LIGHT[scene.art]);
    groundShadow(scene.plotGfx, u.x, u.y + 5, img.displayWidth);
    if (u.kind === MANTLET_KIND) scene.plotGfx.lineStyle(2, 0x7fd8ff, 0.35).strokeEllipse(u.x, u.y + 4, MANTLET_COVER.radius * 2, MANTLET_COVER.radius * 0.9);
    const bw = 64;
    const by = u.y - L.h * 0.9 - 8;
    scene.bars.fillStyle(0x0d0a08, 0.86).fillRoundedRect(u.x - bw / 2 - 1.5, by - 1.5, bw + 3, 8, 2);
    scene.bars.fillStyle(0xffb84a, 1).fillRoundedRect(u.x - bw / 2, by, bw * Math.max(0, u.hp / u.maxHp), 5, 1.5);
  }
  for (const [id, img] of scene.engineImgs) {
    if (!seen.has(id)) {
      img.destroy();
      scene.engineImgs.delete(id);
    }
  }
}

const BOLT_MS = 260;

function drawBolts(scene: DefenseScene, sim: DefenseSim): void {
  const g = scene.boltGfx;
  g.clear();
  scene.bolts = scene.bolts.filter((b) => sim.time - b.t < BOLT_MS);
  for (const b of scene.bolts) {
    const p = Math.max(0, (sim.time - b.t) / BOLT_MS);
    const x = b.x + (b.toX - b.x) * p;
    const dir = Math.sign(b.toX - b.x);
    g.lineStyle(7, 0xfff0b8, 0.22).lineBetween(b.x, b.y, x, b.y);
    g.lineStyle(5, 0x7a4a22, 1).lineBetween(x - dir * 58, b.y, x, b.y);
    g.fillStyle(0xe8eef6, 1).fillTriangle(x - dir * 4, b.y - 7, x - dir * 4, b.y + 7, x + dir * 16, b.y);
  }
}

/** Hình ảnh và tiếng của sự kiện công sự, khí tài. */
export function onFortEvent(scene: DefenseScene, ev: Extract<DefenseEvent, { type: 'fort' | 'engine' }>): void {
  if (ev.type === 'engine') {
    scene.fx.groundRing(ev.x, ev.y + 4, 1.4, 0xffc94a, 0, 0.85);
    sfx.rumble();
    return;
  }
  switch (ev.act) {
    case 'bolt':
      scene.bolts.push({ t: ev.t, x: ev.x, y: ev.y - 48, toX: ev.toX! });
      sfx.whoosh();
      break;
    case 'frost':
      scene.fx.groundRing(ev.x, ev.y + 2, 2.4, 0x9be8ff, 0, 0.45);
      break;
    case 'trap':
      scene.fx.groundRing(ev.x, ev.y + 2, 0.9, 0xffb06a, 0, 0.9);
      scene.fx.spark(ev.x, ev.y - 20, 'R', 0.9, 1);
      break;
    case 'fall':
      if (ev.fort !== 'trap') {
        scene.fx.goldSmoke(ev.x, ev.y, 0.8);
        sfx.rumble();
        if (ev.side === 'ally') scene.fx.banner(ev.x, ev.y - 130, `Mất ${FORT_DEFS[ev.fort].name}`);
      }
      break;
    case 'build':
    case 'upgrade':
    case 'repair':
      scene.fx.groundRing(ev.x, ev.y + 4, 1.1, ev.act === 'repair' ? 0x69e3a2 : 0xffd86b, 0, 0.9);
      sfx.ui();
      break;
    default:
      break;
  }
}
