/** Địa thế của Đấu trường: chọn chỗ, báo trước rồi tác động lên mọi người trong vòng. Dùng bộ ngẫu nhiên riêng. */
import type { BattleSim } from '../BattleSim';
import { FOREST_UNITS } from '../../config/forest';
import { TERRAIN_BOSS_K, TERRAIN_FIRST_MS, TERRAINS, type TerrainId } from '../../config/terrain';
import { ARENA, mulberry32, type Unit } from './types';

export interface TerrainSpot {
  x: number;
  y: number;
}

export interface TerrainHit extends TerrainSpot {
  amount: number;
  team: 'hero' | 'enemy';
}

export class TerrainField {
  readonly def;
  /** Vòng đang báo trước; rỗng là chưa có. */
  spots: TerrainSpot[] = [];
  warnAt = 0;
  strikeAt = 0;
  nextAt = TERRAIN_FIRST_MS;
  private rand: () => number;

  constructor(readonly id: TerrainId, seed: number) {
    this.def = TERRAINS[id];
    this.rand = mulberry32((seed ^ 0x7e44a1) >>> 0);
  }

  tick(sim: BattleSim): void {
    if (this.spots.length) {
      if (sim.time >= this.strikeAt) this.strike(sim);
    } else if (sim.time >= this.nextAt) {
      this.warn(sim);
    }
  }

  /** Vòng đầu nhắm gần quái, vòng kế nhắm gần tướng, các vòng sau rơi ngẫu nhiên. */
  private warn(sim: BattleSim): void {
    const foes = sim.enemies().filter((e) => e.alive && e.ownerId === null);
    for (let i = 0; i < this.def.spots; i++) {
      const foe = foes[Math.floor(this.rand() * foes.length)];
      const c = i === 0 && foe ? foe : i === 1 ? sim.hero : { x: ARENA.width * (0.2 + 0.6 * this.rand()), y: ARENA.floorTop + 135 };
      const x = c.x + (this.rand() - 0.5) * 150;
      const y = c.y + (this.rand() - 0.5) * 90;
      this.spots.push({
        x: Math.max(110, Math.min(ARENA.width - 110, x)),
        y: Math.max(ARENA.floorTop + 25, Math.min(ARENA.floorBottom - 25, y)),
      });
    }
    this.warnAt = sim.time;
    this.strikeAt = sim.time + this.def.warnMs;
  }

  /** Mỗi người chịu nhiều nhất một lần dù đứng ở chỗ hai vòng chồng nhau. */
  private strike(sim: BattleSim): void {
    const { def, spots } = this;
    const hits: TerrainHit[] = [];
    const inside = (p: TerrainSpot) => spots.some((s) => Math.hypot(p.x - s.x, (p.y - s.y) * 2) <= def.radius);
    const change = (u: { x: number; y: number; hp: number; maxHp: number; hurtAt: number }, k: number, team: 'hero' | 'enemy') => {
      const before = u.hp;
      u.hp = Math.max(Math.min(1, before), Math.min(u.maxHp, before - Math.round(u.maxHp * def.hpPct * k)));
      const amount = Math.round(before - u.hp);
      if (!amount) return;
      if (amount > 0) u.hurtAt = sim.time;
      hits.push({ x: u.x, y: u.y, amount, team });
    };
    for (const u of sim.units) {
      if (!u.alive || !inside(u) || (u.untargetable && !u.shiki)) continue;
      // Đang né, lướt hay gạt đòn đúng lúc thì tránh được; suối hồi máu vẫn có tác dụng.
      const dodging = (sim.time >= u.dodgeFrom && sim.time <= u.dodgeUntil) || (u === sim.player.hero && sim.guard.until > sim.time);
      if (dodging && def.hpPct > 0) continue;
      // Boss đang gồng hoặc có khiên thì địa thế không vào máu được.
      if (u.boss && (u.shield > 0 || sim.time < u.boss.braceUntil)) continue;
      const tough = this.tough(sim, u);
      change(u, tough ? TERRAIN_BOSS_K : 1, u.team);
      if (tough) continue;
      if (def.stunMs) u.stunnedUntil = Math.max(u.stunnedUntil, sim.time + def.stunMs);
      if (def.rootMs) u.rootedUntil = Math.max(u.rootedUntil, sim.time + def.rootMs);
    }
    for (const a of sim.allyHeroes) if (a.alive && inside(a)) change(a, 1, 'hero');
    for (const t of sim.troops) if (t.hp > 0 && inside(t)) change(t, 1, 'hero');
    sim.emit({ type: 'terrain', t: sim.time, terrain: this.id, points: spots, hits });
    this.spots = [];
    this.nextAt = sim.time + def.everyMs;
  }

  private tough(sim: BattleSim, u: Unit): boolean {
    const forest = FOREST_UNITS[u.look.replace('forest:', '') as keyof typeof FOREST_UNITS];
    return !!forest?.boss || !!u.shiki || (!!sim.foe && u === sim.foe.hero);
  }
}
