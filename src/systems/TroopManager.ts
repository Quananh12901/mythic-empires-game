import {
  TROOP_DEFS,
  TROOP_MAX_LEVEL,
  troopDef,
  troopStats,
  troopSummonCost,
  troopUpgradeCost,
  type TroopStats,
} from '../config/army';
import { bus } from '../core/EventBus';
import type { Resources, SaveData } from '../core/types';
import type { BuildingManager } from './BuildingManager';
import type { ResourceManager } from './ResourceManager';

export interface TroopUpgradeCheck {
  ok: boolean;
  /** Lý do chưa nâng được, hiển thị cho người chơi. */
  reason?: string;
  maxed: boolean;
  cost: Partial<Resources> | null;
  next: TroopStats | null;
}

/**
 * Cấp, chỉ số và giá của quân đoàn. Chỉ đọc và ghi `data.army`; không có logic trận đấu.
 * Lính có chỉ số riêng theo cấp của nó, không phụ thuộc tướng.
 */
export class TroopManager {
  constructor(
    private data: SaveData,
    private resources: ResourceManager,
    private buildings?: Pick<BuildingManager, 'bonusTotal'>,
  ) {}

  private forgePower(): number {
    return this.buildings ? this.buildings.bonusTotal('forge', 'troopPower') : 0;
  }

  level(kind: number): number {
    return this.data.army.levels[troopDef(kind).id] ?? 1;
  }

  /** Cấp của cả 8 loại lính, theo mã kind. Truyền vào mô phỏng trận. */
  levels(): number[] {
    return TROOP_DEFS.map((d) => this.level(d.kind));
  }

  stats(kind: number): TroopStats {
    return troopStats(kind, this.level(kind), this.forgePower());
  }

  summonCost(kind: number): Partial<Resources> {
    return troopSummonCost(kind, this.level(kind));
  }

  canAffordSummon(kind: number): boolean {
    return this.resources.canAfford(this.summonCost(kind));
  }

  /** Trừ giá triệu hồi. Trả false và không đổi gì nếu thiếu tài nguyên. */
  paySummon(kind: number): boolean {
    return this.resources.spend(this.summonCost(kind));
  }

  check(kind: number): TroopUpgradeCheck {
    const lv = this.level(kind);
    const cost = troopUpgradeCost(kind, lv);
    const maxed = lv >= TROOP_MAX_LEVEL || !cost;
    const next = maxed ? null : troopStats(kind, lv + 1, this.forgePower());
    if (maxed) return { ok: false, reason: `Đã đạt cấp tối đa ${TROOP_MAX_LEVEL}`, maxed, cost: null, next };
    if (!this.resources.canAfford(cost)) return { ok: false, reason: 'Không đủ tài nguyên', maxed, cost, next };
    return { ok: true, maxed, cost, next };
  }

  upgrade(kind: number): boolean {
    const c = this.check(kind);
    if (!c.ok || !c.cost) return false;
    if (!this.resources.spend(c.cost)) return false;
    const id = troopDef(kind).id;
    this.data.army.levels[id] = this.level(kind) + 1;
    bus.emit('army:changed', { id });
    return true;
  }

  // ---------------------------------------------------------- bảo vệ thành

  get bestStage(): number {
    return this.data.army.bestStage;
  }

  /** Màn cao nhất được chơi: màn kế tiếp sau màn đã qua. */
  get maxPlayableStage(): number {
    return this.data.army.bestStage + 1;
  }

  /** Ghi nhận qua màn. Trả true nếu đây là lần đầu qua màn này. */
  recordClear(stage: number): boolean {
    const s = Math.floor(stage);
    if (s <= this.data.army.bestStage || s > this.maxPlayableStage) return false;
    this.data.army.bestStage = s;
    bus.emit('army:changed', { id: 'defense' });
    return true;
  }

  /** Chỉ dùng trong chế độ nhà phát triển (bản lưu riêng). */
  devSetLevel(kind: number, level: number): void {
    const id = troopDef(kind).id;
    this.data.army.levels[id] = Math.min(TROOP_MAX_LEVEL, Math.max(1, Math.floor(level)));
    bus.emit('army:changed', { id });
  }
}
