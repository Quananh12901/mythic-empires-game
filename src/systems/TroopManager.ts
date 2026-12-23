import {
  ALL_TROOP_DEFS,
  TROOP_MAX_LEVEL,
  troopDef,
  troopStats,
  troopSummonCost,
  troopUpgradeCost,
  type TroopStats,
} from '../config/army';
import type { CivId } from '../config/civilizations';
import { SIEGE_MAX_STAGE } from '../config/defense';
import { checkFort, planFort, type FortPiece } from '../config/fort';
import { CIV_SIEGE_FORTS } from '../config/siegeCivs';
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

  // ---------------------------------------------------------- tử thủ vô tận & công thành chiến

  get bestEndlessWave(): number {
    return this.data.army.bestEndlessWave ?? 0;
  }

  /** Ghi nhận kỷ lục đợt cao nhất trong Huyết Chiến Tử Thủ. Trả về mức kỷ lục cũ nếu vừa lập kỷ lục mới, ngược lại trả null. */
  recordEndlessWave(wavesCleared: number): { prevBest: number; newBest: number } | null {
    const w = Math.max(0, Math.floor(wavesCleared));
    const prev = this.bestEndlessWave;
    if (w <= prev) return null;
    this.data.army.bestEndlessWave = w;
    bus.emit('army:changed', { id: 'endless' });
    return { prevBest: prev, newBest: w };
  }

  get bestSiegeStage(): number {
    return Math.min(SIEGE_MAX_STAGE, this.data.army.bestSiegeStage ?? 0);
  }

  get maxPlayableSiegeStage(): number {
    return Math.min(SIEGE_MAX_STAGE, this.bestSiegeStage + 1);
  }

  /** Ghi nhận đạp đổ Pháo Đài Công Thành `stage` (1..SIEGE_MAX_STAGE). Trả true nếu phá lần đầu. */
  recordSiegeClear(stage: number): boolean {
    const s = Math.floor(stage);
    if (s < 1 || s > SIEGE_MAX_STAGE || s <= this.bestSiegeStage || s > this.maxPlayableSiegeStage) return false;
    this.data.army.bestSiegeStage = s;
    bus.emit('army:changed', { id: 'siege' });
    return true;
  }

  /** Pháo đài cao nhất đã đạp đổ ở mặt trận văn minh `civ` (0..5). */
  bestCivSiege(civ: CivId): number {
    return Math.min(CIV_SIEGE_FORTS, this.data.army.civSiege?.[civ] ?? 0);
  }

  maxPlayableCivSiege(civ: CivId): number {
    return Math.min(CIV_SIEGE_FORTS, this.bestCivSiege(civ) + 1);
  }

  /** Ghi nhận đạp đổ pháo đài `k` của mặt trận `civ`. Trả true nếu phá lần đầu. */
  recordCivSiegeClear(civ: CivId, k: number): boolean {
    const s = Math.floor(k);
    if (s < 1 || s > CIV_SIEGE_FORTS || s <= this.bestCivSiege(civ) || s > this.maxPlayableCivSiege(civ)) return false;
    this.data.army.civSiege = { ...(this.data.army.civSiege ?? {}), [civ]: s };
    bus.emit('army:changed', { id: 'siege' });
    return true;
  }

  // ---------------------------------------------------------- bố phòng công sự

  /** Bố phòng đã lưu của thành mình; chưa bày hoặc không còn hợp lệ thì trả bộ dựng sẵn. */
  fortLayout(castleLevel: number): FortPiece[] {
    const saved = this.data.army.fort;
    const ok = saved ? checkFort(saved, castleLevel) : '';
    return typeof ok === 'string' ? planFort(0, castleLevel) : ok;
  }

  /** Lưu bố phòng. Trả về câu báo lỗi nếu không hợp lệ. */
  saveFort(list: readonly FortPiece[], castleLevel: number): string | null {
    const ok = checkFort(list, castleLevel);
    if (typeof ok === 'string') return ok;
    this.data.army.fort = ok;
    bus.emit('army:changed', { id: 'fort' });
    return null;
  }

  /** Chỉ dùng trong chế độ nhà phát triển (bản lưu riêng). */
  devSetLevel(kind: number, level: number): void {
    const id = troopDef(kind).id;
    this.data.army.levels[id] = Math.min(TROOP_MAX_LEVEL, Math.max(1, Math.floor(level)));
    bus.emit('army:changed', { id });
  }
}
