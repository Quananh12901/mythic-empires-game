/** Hằng số và bộ chuyển đổi quân dùng chung cho các trận theo đội tướng trên sân rộng (HeroFieldScene, AssaultScene). */
import { type ArmySource, type TroopView } from '../../battle/ArmyRenderer';
import type { TroopVisualEvent } from '../../battle/BattleSim';
import { DefenseSim, type DefenseEvent, type DefenseUnit } from '../../battle/DefenseSim';
import { WUKONG_TUNING } from '../../config/wukong';
import { type ShikiSource, type ShikiUnitLike } from '../../battle/ShikigamiRenderer';


export const POST_END_MS = 1400;
export const FOE_TINT = 0xe0525a;
export const KAEL_BASE = 0.55;
/** Lớp tối dừng thời gian của Long Thần Nhất Quyền: tối cả sân, bóng rồng và Kael vẽ trên nó. */
export const CINE_DIM_DEPTH = 4740;
export const CINE_SPIRIT_DEPTH = 4750;
export const CINE_HERO_DEPTH = 4760;
export const WUKONG_SCALE = WUKONG_TUNING.scale.arena * 0.92;

/** Chuyển trạng thái DefenseSim sang dạng ArmyRenderer đọc được (dùng chung hình lính với đấu trường). */
export class ArmyAdapter implements ArmySource {
  /** 'ally': lính phe ta; 'enemy': lính phe địch (vẽ bằng bộ vẽ quân đoàn tô đỏ). */
  constructor(private side: 'ally' | 'enemy' = 'ally') {}

  /** Điểm lính đang nhắm tới, để đạn bay đúng hướng. */
  protected aimFor(sim: DefenseSim, u: DefenseUnit): { x: number; y: number } | undefined {
    return sim.aimOf(u.target);
  }

  time = 0;
  troops: TroopView[] = [];
  readonly weakened = new Map<number, number>();
  private foes: DefenseUnit[] = [];
  private evs: TroopVisualEvent[] = [];

  enemies(): readonly DefenseUnit[] {
    return this.foes;
  }

  consumeTroopEvents(): TroopVisualEvent[] {
    const out = this.evs;
    this.evs = [];
    return out;
  }

  sync(sim: DefenseSim, events: DefenseEvent[]): void {
    this.time = sim.time;
    const mine = this.side;
    const list = mine === 'ally' ? sim.troops() : sim.units.filter((u) => u.side === 'enemy' && u.alive && !u.hero && u.kind >= 0);
    this.troops = list.map((u) => {
      const tgt = this.aimFor(sim, u);
      return {
        id: u.id,
        kind: u.kind,
        x: u.x,
        y: u.y,
        hp: u.hp,
        maxHp: u.maxHp,
        born: u.born,
        impact: u.impact,
        actionStart: u.actionStart,
        actionEnd: u.actionEnd,
        aimX: tgt ? tgt.x : u.x + u.facing * 120,
        aimY: tgt ? tgt.y : u.y,
        moving: u.moving,
        facing: u.facing,
        hurtAt: u.hurtAt,
        blockAt: -1e9,
      };
    });
    this.foes = mine === 'ally' ? sim.enemies() : sim.allies();
    this.weakened.clear();
    for (const e of this.foes) if (e.weakenUntil > sim.time) this.weakened.set(e.id, e.weakenUntil);
    const sideOf = (id: number) => sim.unit(id)?.side;
    for (const ev of events) {
      if (ev.type === (mine === 'ally' ? 'summon' : 'foeSummon')) {
        const e = ev as Extract<DefenseEvent, { type: 'summon' | 'foeSummon' }>;
        this.evs.push({ type: 'summon', t: e.t, troopId: e.unit, kind: e.kind, x: e.x, y: e.y });
      } else if (ev.type === 'hit' && ev.kind >= 0 && sideOf(ev.attacker) === mine) {
        const a = sim.unit(ev.attacker);
        this.evs.push({ type: 'impact', t: ev.t, troopId: ev.attacker, kind: ev.kind, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, facing: a?.facing ?? 1, hitPositions: ev.hits });
      } else if (ev.type === 'heal' && sideOf(ev.unit) === mine) this.evs.push({ type: 'heal', t: ev.t, troopId: ev.unit, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, amount: ev.amount });
      else if (ev.type === 'death' && ev.side === mine) {
        const u = sim.unit(ev.unit);
        if (u && !u.hero && u.kind >= 0) this.evs.push({ type: 'dissolve', t: ev.t, troopId: u.id, kind: u.kind, x: ev.x, y: ev.y, facing: u.facing });
      }
    }
  }
}

/** Thức thần của DefenseSim theo dạng bộ vẽ thức thần của Đấu trường cần (phe ta là 'hero', vòng chân tím; phe địch vòng đỏ). */
export function shikiView(u: DefenseUnit): ShikiUnitLike {
  const b = u.shiki!;
  return {
    id: u.id,
    shiki: b.id,
    ownerId: b.ownerId,
    team: u.side === 'ally' ? 'hero' : 'enemy',
    x: u.x,
    y: u.y,
    facing: u.facing,
    alive: u.alive,
    moving: u.moving,
    moveSince: b.moveSince,
    hurtAt: u.hurtAt,
    empowerUntil: b.empowerUntil,
    action: b.action,
  };
}

export function shikiSource(sim: DefenseSim): ShikiSource {
  const units = sim.units.filter((u) => !!u.shiki).map(shikiView);
  return {
    units,
    unit: (id) => units.find((v) => v.id === id),
    pilotUnit: () => {
      const p = sim.pilotUnit();
      return p ? (units.find((v) => v.id === p.id) ?? null) : null;
    },
    adaptLevel: (v) => {
      const u = sim.unit(v.id);
      return u ? sim.adaptLevel(u) : 0;
    },
  };
}
