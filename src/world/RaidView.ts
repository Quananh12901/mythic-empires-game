import Phaser from 'phaser';
import { EnemyRig } from '../battle/EnemyRig';
import type { RaidController } from '../battle/RaidController';
import { VillageRaidSim, type RaidBuildingInput, type RaidEvent, type RaidHeroInput, type RaidResult } from '../battle/VillageRaidSim';
import type { AllyKitSlot } from '../config/allyKit';
import { getDef } from '../config/buildings';
import { ENEMY_TYPES } from '../config/defense';
import type { HeroId } from '../config/heroes';
import { bus } from '../core/EventBus';
import { gridToWorld } from '../systems/iso';
import type { BuildingView } from './BuildingView';
import type { Effects } from './Effects';
import type { VillageHero } from './VillageHero';

/** Bảng điều khiển trận Tập kích làng mà giao diện DOM dùng. */
export type { RaidController };

export interface RaidHooks {
  views: Map<string, BuildingView>;
  walkers: Map<HeroId, VillageHero>;
  fx: Effects;
  overlayScale: () => number;
  textScale: () => number;
}

interface RigSlot {
  rig: EnemyRig;
  look: string;
  hurt: number;
  punchStart: number;
  wasAttacking: boolean;
  deadAt: number;
  x: number;
  y: number;
}

/** Cỡ quái so với tranh gốc: cao khoảng 1,2 ô như tướng trong làng. */
const ENEMY_SCALE = 0.2;
const BAR_DEPTH = 850_000;
const AREA_DEPTH = 700_000;

const SKILL_COLOR: Record<HeroId, number> = {
  kael: 0xffb347,
  wukong: 0xffd54a,
  lubu: 0xff5a36,
  chucuoi: 0xb8f0ff,
  diepham: 0xf3e3b0,
  vanlong: 0x4fc3f7,
};

/** Khung hình Kael cần cho quái (bóng võ sinh và bóng giáo đầu). */
export function raidEnemyFrames(): string[] {
  const out: string[] = [];
  for (const f of ['t5', 'dragon'])
    for (let i = 0; i < 4; i++) out.push(`${f}_idle${i}`, `${f}_run${i}`, `${f}_punch${i}`);
  return out;
}

/**
 * Phần hình ảnh của trận Tập kích làng trên bản đồ làng. Mô phỏng nằm ở VillageRaidSim; lớp này chỉ vẽ quái,
 * thanh máu, vùng chiêu và hiệu ứng, và giao tướng đi dạo cho mô phỏng điều khiển.
 */
export class RaidView implements RaidController {
  readonly sim: VillageRaidSim;
  readonly heroIds: HeroId[];
  selected = 0;
  private rigs = new Map<number, RigSlot>();
  private bars: Phaser.GameObjects.Graphics;
  private ring: Phaser.GameObjects.Graphics;
  private clock = 0;
  private ended = false;
  private marker: { x: number; y: number; t: number } | null = null;
  private skillName = new Map<string, string>();

  constructor(
    private scene: Phaser.Scene,
    private hooks: RaidHooks,
    heroes: RaidHeroInput[],
    buildings: RaidBuildingInput[],
  ) {
    this.sim = new VillageRaidSim({ heroes, buildings, seed: Math.floor(Math.random() * 1e9) });
    this.heroIds = heroes.map((h) => h.heroId);
    this.bars = scene.add.graphics().setDepth(BAR_DEPTH);
    this.ring = scene.add.graphics();
    for (let i = 0; i < this.heroIds.length; i++) for (const s of this.sim.skillViews(i)) this.skillName.set(`${i}:${s.slot}`, s.name);
    this.syncHeroes();
  }

  // ---------- Điều khiển ----------

  select(i: number): void {
    if (i >= 0 && i < this.heroIds.length) this.selected = i;
  }

  cast(slot: AllyKitSlot): void {
    const r = this.sim.castSkill(this.selected, slot);
    const name = this.skillName.get(`${this.selected}:${slot}`) ?? 'Chiêu';
    if (r === 'locked') bus.emit('toast', { text: `${name} chưa mở ở cấp này`, kind: 'error' });
    else if (r === 'noTarget') bus.emit('toast', { text: 'Chưa có quái trong làng', kind: 'info' });
    else if (r === 'down') bus.emit('toast', { text: 'Tướng đang gục, chờ đứng dậy ở Nhà chính', kind: 'error' });
  }

  setAuto(on: boolean): void {
    this.sim.setAutoSkill(on);
  }

  release(i: number): void {
    this.sim.releaseHero(i);
  }

  quit(): void {
    this.sim.abort();
  }

  /** Chạm bản đồ: đưa tướng đang chọn tới đó gác. */
  moveSelectedTo(gx: number, gy: number): void {
    if (this.ended) return;
    if (this.sim.moveHero(this.selected, gx, gy)) this.marker = { x: gx, y: gy, t: 0 };
    else bus.emit('toast', { text: 'Tướng đang gục, chờ đứng dậy ở Nhà chính', kind: 'error' });
  }

  get isOver(): boolean {
    return this.ended;
  }

  // ---------- Vòng vẽ ----------

  update(delta: number): void {
    this.clock += delta;
    if (!this.ended) this.sim.advance(delta);
    for (const e of this.sim.consumeEvents()) this.onEvent(e);
    this.syncHeroes();
    this.syncEnemies(delta);
    this.drawOverlay(delta);
  }

  destroy(): void {
    for (const r of this.rigs.values()) r.rig.destroy();
    this.rigs.clear();
    this.bars.destroy();
    this.ring.destroy();
    for (const w of this.hooks.walkers.values()) w.setPuppet(null);
    for (const v of this.hooks.views.values()) v.raidMark('clear');
  }

  private syncHeroes(): void {
    for (const h of this.sim.heroViews()) {
      const w = this.hooks.walkers.get(h.heroId);
      if (!w) continue;
      w.setPuppet({
        gx: h.x,
        gy: h.y,
        moving: h.moving,
        facing: h.facing,
        attacking: h.attacking,
        casting: h.castingSlot != null,
        alive: h.alive,
      });
    }
  }

  private syncEnemies(delta: number): void {
    for (const e of this.sim.enemyViews()) {
      let slot = this.rigs.get(e.uid);
      if (!slot) {
        if (!e.alive) continue;
        slot = {
          rig: new EnemyRig(this.scene, ENEMY_SCALE),
          look: ENEMY_TYPES[e.type].look,
          hurt: 0,
          punchStart: -1,
          wasAttacking: false,
          deadAt: -1,
          x: 0,
          y: 0,
        };
        this.rigs.set(e.uid, slot);
      }
      if (!e.alive && slot.deadAt < 0) slot.deadAt = this.clock;
      if (slot.deadAt >= 0 && this.clock - slot.deadAt > 800) {
        slot.rig.destroy();
        this.rigs.delete(e.uid);
        continue;
      }
      if (e.attacking && !slot.wasAttacking) slot.punchStart = this.clock;
      slot.wasAttacking = e.attacking;
      const punchT = slot.punchStart >= 0 && this.clock - slot.punchStart < 620 ? this.clock - slot.punchStart : -1;
      slot.hurt = Math.max(0, slot.hurt - delta / 140);
      const w = gridToWorld(e.x, e.y);
      slot.x = w.x;
      slot.y = w.y;
      slot.rig.update({
        look: slot.look,
        x: w.x,
        y: w.y,
        facing: e.facing,
        time: this.clock + e.uid * 97,
        moving: e.moving,
        punchT,
        hurt: slot.hurt,
        knock: 0,
        alive: e.alive,
        deadT: slot.deadAt >= 0 ? this.clock - slot.deadAt : 0,
        depth: (e.x + e.y) * 10 + (e.alive ? 2 : -20),
      });
    }
  }

  private drawOverlay(delta: number): void {
    const g = this.bars;
    g.clear();
    const s = this.hooks.overlayScale();
    const bar = (cx: number, top: number, w: number, frac: number, color: number) => {
      const bw = w * s;
      const bh = 3.2 * s;
      const x = cx - bw / 2;
      const y = top - 5 * s;
      g.fillStyle(0x140c06, 0.85).fillRect(x - 1, y - 1, bw + 2, bh + 2);
      g.fillStyle(color, 1).fillRect(x, y, bw * Math.max(0, Math.min(1, frac)), bh);
    };
    // Công trình đã bị đánh.
    for (const b of this.sim.buildingViews()) {
      if (!b.alive || b.hp >= b.maxHp) continue;
      const v = this.hooks.views.get(b.id);
      if (!v) continue;
      const c = v.center();
      bar(c.x, v.isWall ? c.y - 14 : v.topY() + 4, v.isWall ? 14 : 26 + getDef(b.type).size * 3, b.hp / b.maxHp, 0xf0c040);
    }
    // Quái.
    for (const e of this.sim.enemyViews()) {
      if (!e.alive) continue;
      const slot = this.rigs.get(e.uid);
      if (!slot) continue;
      const top = slot.y - slot.rig.height(slot.look);
      bar(slot.x, top, ENEMY_TYPES[e.type].boss ? 26 : 16, e.hp / e.maxHp, 0xe0483c);
    }
    // Tướng.
    const heroes = this.sim.heroViews();
    for (const h of heroes) {
      const w = this.hooks.walkers.get(h.heroId);
      if (!w || !h.alive) continue;
      const f = w.feet();
      bar(f.x, w.topY(), 22, h.hp / h.maxHp, 0x5fd16b);
    }
    // Vòng dưới chân tướng đang chọn.
    this.ring.clear();
    const sel = heroes[this.selected];
    const sw = sel ? this.hooks.walkers.get(sel.heroId) : null;
    if (sel && sw && sel.alive) {
      const f = sw.feet();
      const pulse = 1 + 0.06 * Math.sin(this.clock / 180);
      this.ring.setDepth(sw.drawDepth - 1);
      this.ring.lineStyle(2, 0xffe48a, 0.95).strokeEllipse(f.x, f.y, 26 * pulse, 13 * pulse);
      this.ring.lineStyle(1, 0x3d2805, 0.6).strokeEllipse(f.x, f.y, 30 * pulse, 15 * pulse);
    }
    // Dấu chỗ vừa chỉ cho tướng tới.
    if (this.marker) {
      this.marker.t += delta;
      const m = this.marker;
      const u = m.t / 700;
      if (u >= 1) this.marker = null;
      else {
        const p = gridToWorld(m.x, m.y);
        g.lineStyle(2, 0x8fe3ff, 1 - u).strokeEllipse(p.x, p.y, 14 + 18 * u, 7 + 9 * u);
      }
    }
  }

  // ---------- Sự kiện mô phỏng ----------

  private onEvent(e: RaidEvent): void {
    const fx = this.hooks.fx;
    const ts = this.hooks.textScale();
    switch (e.kind) {
      case 'wave':
        bus.emit('toast', { text: `Đợt ${e.wave}/${e.total}: quái đang kéo vào làng!`, kind: 'error' });
        break;
      case 'heroAttack': {
        const r = this.rigs.get(e.uid);
        if (r) {
          r.hurt = 1;
          fx.sparkleAt(r.x, r.y - 12, 2);
        }
        break;
      }
      case 'enemyAttack': {
        const r = this.rigs.get(e.uid);
        let to: { x: number; y: number } | null = null;
        if (e.building) {
          const v = this.hooks.views.get(e.building);
          if (v) {
            const c = v.center();
            to = { x: c.x, y: c.y - 6 };
          }
        } else if (e.hero != null) {
          const h = this.sim.heroViews()[e.hero];
          const w = h ? this.hooks.walkers.get(h.heroId) : null;
          if (w) {
            const f = w.feet();
            to = { x: f.x, y: f.y - 12 };
          }
        }
        if (r && to && e.ranged) this.shoot(r.x, r.y - 18, to.x, to.y, 0xff7a2a);
        break;
      }
      case 'buildingHit':
        this.hooks.views.get(e.id)?.raidMark('hit');
        break;
      case 'buildingDown': {
        const v = this.hooks.views.get(e.id);
        v?.raidMark('down');
        if (v && !v.isWall) bus.emit('toast', { text: `${getDef(v.type).name} bị phá!`, kind: 'error' });
        break;
      }
      case 'arrow': {
        const th = [...this.hooks.views.values()].find((v) => v.type === 'townhall' && !v.isRaidDown);
        const r = this.rigs.get(e.uid);
        if (th && r) {
          const c = th.center();
          this.tracer(c.x, th.topY() + 10, r.x, r.y - 14);
          r.hurt = Math.max(r.hurt, 0.7);
        }
        break;
      }
      case 'skillCast': {
        const h = this.sim.heroViews()[e.hero];
        const w = h ? this.hooks.walkers.get(h.heroId) : null;
        if (w) {
          const f = w.feet();
          fx.floatText(f.x, w.topY() - 6, this.skillName.get(`${e.hero}:${e.slot}`) ?? '', '#ffe48a', ts * 0.85);
        }
        break;
      }
      case 'skillImpact':
        this.drawSkill(e);
        break;
      case 'enemyDie': {
        const p = gridToWorld(e.x, e.y);
        fx.dustAt(p.x, p.y - 2, 5);
        break;
      }
      case 'heroDown': {
        const h = this.sim.heroViews()[e.hero];
        if (h) bus.emit('toast', { text: 'Một tướng đã gục, sẽ đứng dậy ở Nhà chính sau 15 giây', kind: 'error' });
        break;
      }
      case 'heroRevive': {
        const h = this.sim.heroViews()[e.hero];
        const w = h ? this.hooks.walkers.get(h.heroId) : null;
        if (w) {
          const f = w.feet();
          fx.sparkleAt(f.x, f.y - 14, 6);
        }
        break;
      }
      case 'heal': {
        const h = this.sim.heroViews()[e.hero];
        const w = h ? this.hooks.walkers.get(h.heroId) : null;
        if (w) fx.floatText(w.feet().x, w.topY(), `+${Math.round(e.amount)}`, '#8dff9a', ts * 0.7);
        break;
      }
      case 'end':
        this.ended = true;
        bus.emit('raid:ended', { result: this.sim.result() as RaidResult });
        break;
      default:
        break;
    }
  }

  private drawSkill(e: Extract<RaidEvent, { kind: 'skillImpact' }>): void {
    const h = this.sim.heroViews()[e.hero];
    if (!h) return;
    const color = SKILL_COLOR[h.heroId] ?? 0xffe48a;
    const g = this.scene.add.graphics().setDepth(AREA_DEPTH);
    const poly = (pts: { x: number; y: number }[]) => pts.map((p) => gridToWorld(p.x, p.y));
    const fill = (pts: { x: number; y: number }[]) => {
      const w = poly(pts);
      g.fillStyle(color, 0.32).fillPoints(w as Phaser.Types.Math.Vector2Like[], true);
      g.lineStyle(2, color, 0.9).strokePoints(w as Phaser.Types.Math.Vector2Like[], true);
    };
    const circle = (cx: number, cy: number, r: number) => {
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      fill(pts);
    };
    if (e.shape === 'line') {
      const px = -e.dirY * (e.width / 2);
      const py = e.dirX * (e.width / 2);
      const ex = e.x + e.dirX * e.reach;
      const ey = e.y + e.dirY * e.reach;
      fill([
        { x: e.x + px, y: e.y + py },
        { x: ex + px, y: ey + py },
        { x: ex - px, y: ey - py },
        { x: e.x - px, y: e.y - py },
      ]);
    } else if (e.shape === 'circle' || e.shape === 'field') {
      circle(e.x, e.y, Math.min(e.radius, 14));
    } else {
      // Chuỗi: nối tướng với từng quái trúng.
      let from = gridToWorld(h.x, h.y);
      g.lineStyle(3, color, 0.95);
      for (const uid of e.hits) {
        const r = this.rigs.get(uid);
        if (!r) continue;
        g.lineBetween(from.x, from.y - 14, r.x, r.y - 14);
        from = { x: r.x, y: r.y };
      }
    }
    this.scene.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: 520, ease: 'Cubic.easeIn', onComplete: () => g.destroy() });
    const ts = this.hooks.textScale();
    let shown = 0;
    for (const uid of e.hits) {
      const r = this.rigs.get(uid);
      if (!r) continue;
      r.hurt = 1;
      if (shown++ < 6) this.hooks.fx.sparkleAt(r.x, r.y - 14, 3);
    }
    if (e.hits.length >= 3) {
      const c = gridToWorld(e.x, e.y);
      this.hooks.fx.floatText(c.x, c.y - 20, `Trúng ${e.hits.length}`, '#ffd27a', ts * 0.8);
    }
  }

  private shoot(x0: number, y0: number, x1: number, y1: number, color: number): void {
    const b = this.scene.add.circle(x0, y0, 2.6, color, 1).setDepth(AREA_DEPTH + 10);
    this.scene.tweens.add({ targets: b, x: x1, y: y1, duration: 260, onComplete: () => b.destroy() });
  }

  private tracer(x0: number, y0: number, x1: number, y1: number): void {
    const g = this.scene.add.graphics().setDepth(AREA_DEPTH + 10);
    g.lineStyle(1.6, 0xfff1c2, 1).lineBetween(x0, y0, x1, y1);
    this.scene.tweens.add({ targets: g, alpha: { from: 1, to: 0 }, duration: 220, onComplete: () => g.destroy() });
  }
}
