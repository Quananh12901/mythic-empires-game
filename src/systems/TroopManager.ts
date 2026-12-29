import {
  ALL_TROOP_DEFS,
  TROOP_MAX_LEVEL,
  troopDef,
  troopStats,
  troopSummonCost,
  troopUpgradeCost,
  type TroopStats,
} from '../config/army';
import { SIEGE_MAX_STAGE } from '../config/defense';
import { unlockLevel } from '../config/siegeTroops';
import { bus } from '../core/EventBus';
import type { Resources, SaveData } from '../core/types';
import type { BuildingManager } from './BuildingManager';
import type { ResourceManager } from './ResourceManager';

export interface TroopUpgradeCheck {
  ok: boolean;
  /** Lý do chưa nâng được, hiển thị cho người chơi. */
  reason?: string;
  maxed: boolean;
  /** Quân công thành chưa mở vì Doanh trại chưa đủ cấp. */
  locked?: boolean;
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
    private buildings?: Pick<BuildingManager, 'bonusTotal' | 'highestLevel'>,
  ) {}

  private forgePower(): number {
    return this.buildings ? this.buildings.bonusTotal('forge', 'troopPower') : 0;
  }

  level(kind: number): number {
    return this.data.army.levels[troopDef(kind).id] ?? 1;
  }

  /** Cấp của mọi loại lính kể cả quân công thành, theo mã kind. Truyền vào mô phỏng trận. */
  levels(): number[] {
    return ALL_TROOP_DEFS.map((d) => this.level(d.kind));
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

  /** Cấp Doanh trại cao nhất, 0 khi chưa xây xong cái nào. */
  get barracksLevel(): number {
    return this.buildings?.highestLevel('barracks') ?? 0;
  }

  /** Lính của phe lúc nào cũng gọi được; quân công thành mở dần theo cấp Doanh trại. */
  unlocked(kind: number): boolean {
    return this.barracksLevel >= unlockLevel(kind);
  }

  check(kind: number): TroopUpgradeCheck {
    const lv = this.level(kind);
    const cost = troopUpgradeCost(kind, lv);
    const maxed = lv >= TROOP_MAX_LEVEL || !cost;
    const next = maxed ? null : troopStats(kind, lv + 1, this.forgePower());
    if (!this.unlocked(kind)) return { ok: false, reason: `Cần Doanh trại cấp ${unlockLevel(kind)}`, maxed: false, locked: true, cost, next };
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

  // ---------------------------------------------------------- kỷ lục của hai chế độ đã gỡ, Hành trình còn đọc

  /** Màn Thủ thành cao nhất đã qua. */
  get bestStage(): number {
    return this.data.army.bestStage;
  }

  /** Số Pháo Đài Hắc Ám đã phá ở Công thành. */
  get bestSiegeStage(): number {
    return Math.min(SIEGE_MAX_STAGE, this.data.army.bestSiegeStage ?? 0);
  }

  /** Chỉ dùng trong chế độ nhà phát triển (bản lưu riêng). */
  devSetLevel(kind: number, level: number): void {
    const id = troopDef(kind).id;
    this.data.army.levels[id] = Math.min(TROOP_MAX_LEVEL, Math.max(1, Math.floor(level)));
    bus.emit('army:changed', { id });
  }
}
