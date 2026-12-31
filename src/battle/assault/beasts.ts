/** Quái của Thú triều: dựng một con, con nào sẽ đứng dậy, tác dụng kèm đòn cắn, và các hệ số từ Ân Điển. */
import { BLESSING_TUNING } from '../../config/blessings';
import { FOREST_UNITS } from '../../config/forest';
import { BEASTS, TIDE_BLESS, tidePower, type BeastId } from '../../config/tide';
import * as combat from '../defense/combat';
import * as guards from '../defense/guards';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { AssaultSim } from './AssaultSim';
import { toField, type Pt } from './grid';

/** Độc của Bọ Cạp Vương: số nhịp, cách nhau bao lâu, mỗi nhịp bằng mấy phần cú chích. */
const VENOM = { ticks: 3, everyMs: 900, mult: 0.3 } as const;

/** Dựng một con quái của đợt `wave` tại ô `at`. Trận trên sân trống tự tính sẵn máu và sức đánh (`own`). */
export function spawnBeast(sim: AssaultSim, id: BeastId, wave: number, at: Pt, own?: { hp: number; atk: number; def: number }): DefenseUnit {
  const def = FOREST_UNITS[id];
  const s = own ?? sim.field?.spec.call?.[id] ?? BEASTS[id];
  const power = sim.field ? 1 : tidePower(wave);
  const p = toField(at.x, at.y);
  const u = sim.add({
    side: 'enemy',
    kind: -1,
    hero: null,
    enemyType: null,
    look: `forest:${id}`,
    name: def.name,
    x: p.x,
    y: p.y,
    hp: Math.round(s.hp * power),
    atk: s.atk * power,
    def: s.def,
    heal: 0,
    level: wave,
    speed: 0,
    range: 0,
    cooldownMs: def.attackInterval,
    windupMs: def.attack.hitAt,
    actionMs: def.attack.duration,
    aoeRadius: 0,
    weakenMs: 0,
    taunt: false,
  });
  u.beast = id;
  u.next = sim.time + 350;
  sim.used++;
  sim.tide!.waveOf.set(u.id, wave);
  return u;
}

/** Con đã nằm xuống nhưng sẽ đứng dậy (Xác Ướp, Pharaoh). */
export const willRise = (sim: AssaultSim, u: DefenseUnit): boolean => !u.alive && !!u.beast && !!FOREST_UNITS[u.beast].rise && !sim.tide!.risen.has(u.id);

/** Đòn của quái vừa trúng: cắn lạnh làm chậm (tháp canh trúng băng thì bắn thưa hơn), chích độc làm mất máu dần. */
export function beastBite(sim: AssaultSim, u: DefenseUnit, o: GuardFoe): void {
  const fx = FOREST_UNITS[u.beast!].onHit;
  if (!fx || !o.alive) return;
  if (fx.slowMs) {
    if ('kind' in o && sim.structs.has(o.id)) o.slowedUntil = Math.max(o.slowedUntil, sim.time + fx.slowMs);
    else o.chillUntil = Math.max(o.chillUntil ?? 0, sim.time + fx.slowMs);
  }
  if (!fx.poisonMs || ('kind' in o && sim.structs.has(o.id))) return;
  for (let i = 1; i <= VENOM.ticks; i++) {
    sim.schedule(i * VENOM.everyMs, 0, () => {
      if (!o.alive || sim.ended) return;
      const dealt = 'kind' in o ? combat.damageUnit(sim, o, u.atk * VENOM.mult) : guards.hurtGuardFoe(sim, o, u.atk * VENOM.mult, u);
      if (dealt > 0) sim.raidQueue.push({ type: 'venom', t: sim.time, x: o.x, y: o.y, amount: dealt });
    });
  }
}

// ---- Ân Điển. Trận không có Ân Điển thì các hệ số này đều bằng 1.

/** Sương Giá: mọi quái đi chậm lại. */
export const tidePace = (sim: AssaultSim): number => (1 - BLESSING_TUNING.frostSlow) ** sim.bless('frost');
/** Mưa Tên: tháp bắn mạnh hơn. */
export const towerBoost = (sim: AssaultSim): number => 1 + TIDE_BLESS.arrows * sim.bless('arrows');
/** Vá Tường: công trình nhận ít sát thương hơn. */
export const houseTaken = (sim: AssaultSim): number => (1 - TIDE_BLESS.wallCut) ** sim.bless('wall');
