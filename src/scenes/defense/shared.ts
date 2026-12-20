/** Kiểu dữ liệu, hằng số và bộ chuyển đổi quân dùng chung cho cảnh Bảo vệ thành (DefenseScene và các module trong scenes/defense). */
import { type ArmySource, type TroopView } from '../../battle/ArmyRenderer';
import type { TroopVisualEvent } from '../../battle/BattleSim';
import { DefenseSim, type DefenseEvent, type DefenseUnit } from '../../battle/DefenseSim';
import { type CivId } from '../../config/civilizations';
import { type DefenseMode, type EnemyType } from '../../config/defense';
import type { ForestUnitId } from '../../config/forest';
import { type PvpBattle } from '../../config/pvp';
import { WUKONG_TUNING } from '../../config/wukong';
import { type ShikiSource, type ShikiUnitLike } from '../../battle/ShikigamiRenderer';


export interface DefenseData {
  stage: number;
  /** Mã ô đang bị phản công: trận giữ ô 3 đợt, thắng thì giữ ô, thua hoặc rút lui thì mất ô. */
  tile?: string;
  /** Chế độ trận: 'defense' (Bảo vệ thành 5 đợt), 'endless' (Tử thủ vô tận), 'siege' (Công thành chiến 2 thành). */
  mode?: DefenseMode;
  /** Công thành vào nền văn minh này (stage là pháo đài 1..5 của mặt trận đó). Bỏ trống là Pháo Đài Hắc Ám. */
  foeCiv?: CivId;
  /** Đấu người chơi: đánh vào trận hình của người khác. */
  pvp?: PvpBattle;
}

export const ENEMY_BASE = 0.55;
export const DEFENSE_UNITS: ForestUnitId[] = ['shadowSoldier', 'shadowRunner', 'shadowBrute', 'salamander', 'lavaGolem', 'treantBoss', 'infernoLord'];
export const ENEMY_SHEET: Record<EnemyType, { id: ForestUnitId; heightPx: number }> = {
  grunt: { id: 'shadowSoldier', heightPx: 118 },
  runner: { id: 'shadowRunner', heightPx: 106 },
  brute: { id: 'shadowBrute', heightPx: 175 },
  salamander: { id: 'salamander', heightPx: 112 },
  golem: { id: 'lavaGolem', heightPx: 186 },
  treantBoss: { id: 'treantBoss', heightPx: 235 },
  infernoBoss: { id: 'infernoLord', heightPx: 245 },
};
export const POST_END_MS = 1400;
export const NARROW_VIEW_W = 580;
export const WIDE_VIEW_W = 1250;
export const ARROW_FLIGHT_MS = 260;
export const WATER_BOLT_MS = 240;
export const DEFENSE_BG = 'bg-defense';
export const DEFENSE_BG_SCALE = 1.66;
export const CASTLE_GATE = 'castle-gate';
export const SIEGE_BASTION = 'siege-bastion';
export const SIEGE_RAM = 'siege-ram';
/** Chiều cao hiển thị Trụ Hộ Thành và vị trí viên pha lê trên tranh (tỉ lệ theo khung ảnh). */
export const BASTION_H = 300;
export const BASTION_CRYSTAL = { x: 0.58, y: 0.51 };
/** Bề ngang hiển thị Xe Công Thành. */
export const RAM_W = 160;
export const LANE_BG = 'lane-bg';
export const LANE_CASTLE_ALLY = 'lane-castle-ally';
export const LANE_CASTLE_FOE = 'lane-castle-foe';
export const LANE_MINE = 'lane-mine';
export const LANE_MINER = 'lane-miner';
/** Nền công thành 2048×768: dải đường đất nằm ở khoảng hàng 560–715, giữa đường ở hàng 637. */
export const LANE_BG_ROAD_MID_Y = 637;
/** Tỉ lệ tranh nền: đường đất trong tranh vừa khít dải lính đi, núi và trời vẫn hiện đủ cho thoáng. */
export const LANE_BG_SCALE = 1.2;
/** Chiều cao khung nhìn (đơn vị sân) ở trận đường thẳng: thấy cả núi phía xa lẫn hết mặt đường. */
export const LANE_VIEW_H = 780;
/** Cổng trong ảnh thành (tỉ lệ theo chiều ngang ảnh). */
export const LANE_GATE_ALLY = 0.8;
export const LANE_GATE_FOE = 0.25;
export const LANE_CASTLE_H = 390;
export const LANE_MINE_H = 150;
export const LANE_MINER_SCALE = 0.86;
/** Máy tự phát Quân lệnh thì vẫn chừa chừng này vàng trong trận để gọi lính. */
export const AUTO_ORDER_GOLD_RESERVE = 120;
export const FOE_TINT = 0xe0525a;
export const KAEL_BASE = 0.55;
/** Lớp tối dừng thời gian của Long Thần Nhất Quyền: tối cả sân, bóng rồng và Kael vẽ trên nó. */
export const CINE_DIM_DEPTH = 4740;
export const CINE_SPIRIT_DEPTH = 4750;
export const CINE_HERO_DEPTH = 4760;
export const WUKONG_SCALE = WUKONG_TUNING.scale.arena * 0.92;

/** Chuyển trạng thái DefenseSim sang dạng ArmyRenderer đọc được (dùng chung hình lính với đấu trường). */
export class ArmyAdapter implements ArmySource {
  /** 'ally': lính phe ta; 'enemy': lính phe địch trong chế độ công thành (vẽ bằng bộ vẽ quân đoàn tô đỏ). */
  constructor(private side: 'ally' | 'enemy' = 'ally') {}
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
      const tgt = sim.aimOf(u.target);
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
