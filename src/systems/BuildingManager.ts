import { BUILDINGS, costFor, getDef, requirementsFor, secondsFor } from '../config/buildings';
import { MAP_TILES } from '../config/constants';
import { isEvolutionLevel, tierOf, type Requirement } from '../config/evolution';
import { bus } from '../core/EventBus';
import type { BuildingInstance, BuildingTypeId, GridPoint, Resources, SaveData } from '../core/types';
import { makeId } from '../utils/id';
import { inBounds } from './iso';
import { levelFromXp } from './PlayerManager';
import type { ResourceManager } from './ResourceManager';

export interface CheckResult {
  ok: boolean;
  reason?: string;
}

export interface RequirementStatus {
  req: Requirement;
  met: boolean;
  label: string;
  /** Câu báo khi chưa đạt. */
  reason: string;
  /** Giá trị hiện có và giá trị cần, để vẽ thanh tiến độ. */
  current: number;
  target: number;
}

export interface UpgradeInfo extends CheckResult {
  nextLevel: number;
  cost: Resources;
  seconds: number;
  maxed: boolean;
  /** Lần nâng cấp này đổi sang bậc mới. */
  evolves: boolean;
  requirements: RequirementStatus[];
}

/** Các công trình cùng loại, cùng cấp, đang rảnh và chưa đạt cấp tối đa. Nâng chung một lần được. */
/** Hoàn thành nhanh nhiều công trình: `ids` và `cost` là phần đủ tri thức để trả ngay. */
export interface FinishPlan {
  ids: string[];
  cost: number;
  /** Số công trình đang thi công và giá để xong hết. */
  total: number;
  totalCost: number;
}

export interface UpgradeGroup {
  type: BuildingTypeId;
  level: number;
  ids: string[];
  /** Giá, thời gian và điều kiện của một công trình trong nhóm. */
  info: UpgradeInfo;
  /** Điều kiện chưa đạt. Không tính việc thiếu tài nguyên. */
  locked?: string;
  /** Số công trình trong nhóm mà tài nguyên hiện có đủ nâng. */
  affordable: number;
}

/** Số tri thức để hoàn thành ngay: 1 tri thức cho mỗi 15 giây còn lại. */
export const SECONDS_PER_KNOWLEDGE = 15;

/**
 * Quản lý toàn bộ công trình: đặt, di chuyển, nâng cấp, hẹn giờ xây và sản xuất.
 * Không phụ thuộc Phaser, có thể kiểm thử độc lập.
 */
export class BuildingManager {
  /** Mỗi ô lưu id công trình đang chiếm, hoặc null. */
  private grid: (string | null)[] = new Array(MAP_TILES * MAP_TILES).fill(null);

  constructor(
    private data: SaveData,
    private resources: ResourceManager,
    private now: () => number = Date.now,
  ) {
    this.rebuildGrid();
  }

  // ---------- Truy vấn ----------

  list(): readonly BuildingInstance[] {
    return this.data.buildings;
  }

  get(id: string): BuildingInstance | undefined {
    return this.data.buildings.find((b) => b.id === id);
  }

  count(type: BuildingTypeId): number {
    return this.data.buildings.filter((b) => b.type === type).length;
  }

  townhallLevel(): number {
    const th = this.data.buildings.find((b) => b.type === 'townhall');
    return Math.max(1, th?.level ?? 1);
  }

  /** Tổng cấp đã hoàn thành của một loại công trình (dùng cho thưởng cộng dồn). */
  totalLevel(type: BuildingTypeId): number {
    return this.data.buildings.filter((b) => b.type === type).reduce((s, b) => s + b.level, 0);
  }

  limitFor(type: BuildingTypeId): number {
    return getDef(type).limit(this.townhallLevel());
  }

  ownerAt(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= MAP_TILES || y >= MAP_TILES) return null;
    return this.grid[y * MAP_TILES + x];
  }

  isWallAt(x: number, y: number): boolean {
    const id = this.ownerAt(x, y);
    return !!id && this.get(id)?.type === 'wall';
  }

  // ---------- Kiểm tra ----------

  canPlace(type: BuildingTypeId, x: number, y: number, ignoreId?: string): CheckResult {
    const size = getDef(type).size;
    if (!inBounds(x, y, size)) return { ok: false, reason: 'Ngoài vùng xây dựng' };
    for (let yy = y; yy < y + size; yy++) {
      for (let xx = x; xx < x + size; xx++) {
        const owner = this.grid[yy * MAP_TILES + xx];
        if (owner && owner !== ignoreId) return { ok: false, reason: 'Vị trí đã có công trình' };
      }
    }
    return { ok: true };
  }

  /** Kiểm tra giới hạn số lượng và chi phí cho `count` công trình mới. */
  canBuy(type: BuildingTypeId, count = 1): CheckResult {
    const def = getDef(type);
    if (!def.buyable) return { ok: false, reason: 'Không thể xây thêm' };
    const limit = this.limitFor(type);
    if (this.count(type) + count > limit) {
      return { ok: false, reason: `Đã đạt giới hạn ${limit} ${def.name.toLowerCase()}. Nâng cấp Nhà chính để xây thêm` };
    }
    if (!this.resources.canAfford(multiply(costFor(type, 1), count))) return { ok: false, reason: 'Không đủ tài nguyên' };
    return { ok: true };
  }

  /** Cấp cao nhất đã hoàn thành của một loại công trình. */
  highestLevel(type: BuildingTypeId): number {
    return this.data.buildings.filter((b) => b.type === type).reduce((m, b) => Math.max(m, b.level), 0);
  }

  /** Cộng dồn một chỉ số thưởng (ví dụ goldBonus) của mọi công trình đã xây xong. */
  bonusTotal(type: BuildingTypeId, key: string): number {
    const def = getDef(type);
    if (!def.bonuses) return 0;
    let sum = 0;
    for (const b of this.data.buildings) {
      if (b.type !== type || b.level < 1) continue;
      sum += def.bonuses(b.level).find((s) => s.key === key)?.value ?? 0;
    }
    return sum;
  }

  checkRequirement(req: Requirement): RequirementStatus {
    switch (req.kind) {
      case 'building': {
        const current = this.highestLevel(req.type);
        const name = getDef(req.type).name;
        return { req, current, target: req.level, met: current >= req.level, label: `${name} cấp ${req.level}`, reason: `Cần ${name} cấp ${req.level}` };
      }
      case 'playerLevel': {
        const current = levelFromXp(this.data.player.xp);
        return { req, current, target: req.level, met: current >= req.level, label: `Người chơi cấp ${req.level}`, reason: `Cần đạt cấp người chơi ${req.level}` };
      }
      case 'learningCorrect': {
        // Mỗi câu chỉ tính một lần, làm lại câu cũ không cộng thêm.
        const current = this.data.learning.correctIds.length;
        return { req, current, target: req.count, met: current >= req.count, label: `Trả lời đúng ${req.count} câu khác nhau`, reason: `Cần trả lời đúng ${req.count} câu khác nhau, hiện có ${current}` };
      }
    }
  }

  requirementStatus(type: BuildingTypeId, level: number): RequirementStatus[] {
    return requirementsFor(type, level).map((r) => this.checkRequirement(r));
  }

  upgradeInfo(b: BuildingInstance): UpgradeInfo {
    const def = getDef(b.type);
    const nextLevel = Math.min(b.level + 1, def.maxLevel);
    const maxed = b.level >= def.maxLevel;
    const cost = costFor(b.type, nextLevel);
    const seconds = secondsFor(b.type, nextLevel);
    const requirements = maxed ? [] : this.requirementStatus(b.type, nextLevel);
    const base = { nextLevel, cost, seconds, maxed, evolves: !maxed && isEvolutionLevel(nextLevel), requirements };
    if (maxed) return { ...base, ok: false, reason: 'Đã đạt cấp tối đa' };
    if (b.task) return { ...base, ok: false, reason: 'Công trình đang thi công' };
    const unmet = requirements.find((r) => !r.met);
    if (unmet) return { ...base, ok: false, reason: unmet.reason };
    if (!this.resources.canAfford(cost)) return { ...base, ok: false, reason: 'Không đủ tài nguyên' };
    return { ...base, ok: true };
  }

  /** Chia công trình theo loại và cấp để nâng hàng loạt, cấp thấp đứng trước. */
  upgradeGroups(): UpgradeGroup[] {
    const groups = new Map<string, BuildingInstance[]>();
    for (const b of this.data.buildings) {
      if (b.task || b.level < 1 || b.level >= getDef(b.type).maxLevel) continue;
      const key = `${b.type}:${b.level}`;
      const list = groups.get(key);
      if (list) list.push(b);
      else groups.set(key, [b]);
    }
    return [...groups.values()]
      .map((list) => {
        const info = this.upgradeInfo(list[0]);
        const locked = info.requirements.find((r) => !r.met)?.reason;
        return {
          type: list[0].type,
          level: list[0].level,
          ids: list.map((b) => b.id),
          info,
          locked,
          affordable: locked ? 0 : Math.min(list.length, this.resources.times(info.cost)),
        };
      })
      .sort((a, b) => a.level - b.level);
  }

  // ---------- Thay đổi ----------

  /** Xây mới một công trình. Trừ tài nguyên và bắt đầu hẹn giờ. */
  build(type: BuildingTypeId, x: number, y: number): BuildingInstance | null {
    if (!this.canPlace(type, x, y).ok || !this.canBuy(type).ok) return null;
    if (!this.resources.spend(costFor(type, 1))) return null;
    const now = this.now();
    const seconds = secondsFor(type, 1);
    const b: BuildingInstance = {
      id: makeId(type === 'wall' ? 'w' : 'b'),
      type,
      x,
      y,
      level: seconds > 0 ? 0 : 1,
      lastCollect: now,
      task: seconds > 0 ? { kind: 'build', start: now, end: now + seconds * 1000 } : undefined,
    };
    this.data.buildings.push(b);
    this.occupy(b);
    bus.emit('building:added', { building: b });
    return b;
  }

  /** Đặt nhiều đoạn tường một lần. Bỏ qua ô không hợp lệ, dừng khi hết tài nguyên hoặc chạm giới hạn. */
  buildWalls(points: GridPoint[]): number {
    let placed = 0;
    for (const p of points) {
      if (!this.canPlace('wall', p.x, p.y).ok) continue;
      if (!this.canBuy('wall').ok) break;
      if (this.build('wall', p.x, p.y)) placed++;
    }
    return placed;
  }

  move(id: string, x: number, y: number): boolean {
    const b = this.get(id);
    if (!b || !this.canPlace(b.type, x, y, id).ok) return false;
    b.x = x;
    b.y = y;
    this.rebuildGrid();
    bus.emit('building:updated', { building: b });
    return true;
  }

  /**
   * Đổi chỗ cả làng một lần (Sửa làng). Mọi công trình phải có chỗ, nằm trong vùng xây và không chồng nhau;
   * sai một cái là không đổi gì. Trả về số công trình đã dời, hoặc -1 khi bố cục không hợp lệ.
   */
  applyLayout(spots: ReadonlyMap<string, GridPoint | null>): number {
    const used = new Set<number>();
    for (const b of this.data.buildings) {
      const p = spots.get(b.id);
      const { size } = getDef(b.type);
      if (!p || !inBounds(p.x, p.y, size)) return -1;
      for (let yy = p.y; yy < p.y + size; yy++) {
        for (let xx = p.x; xx < p.x + size; xx++) {
          const i = yy * MAP_TILES + xx;
          if (used.has(i)) return -1;
          used.add(i);
        }
      }
    }
    const moved = this.data.buildings.filter((b) => spots.get(b.id)!.x !== b.x || spots.get(b.id)!.y !== b.y);
    for (const b of moved) Object.assign(b, { x: spots.get(b.id)!.x, y: spots.get(b.id)!.y });
    this.rebuildGrid();
    for (const b of moved) bus.emit('building:updated', { building: b });
    return moved.length;
  }

  startUpgrade(id: string): CheckResult {
    const b = this.get(id);
    if (!b) return { ok: false, reason: 'Không tìm thấy công trình' };
    const info = this.upgradeInfo(b);
    if (!info.ok) return info;
    if (!this.resources.spend(info.cost)) return { ok: false, reason: 'Không đủ tài nguyên' };
    this.beginUpgrade(b, info);
    return { ok: true };
  }

  /** Bắt đầu nâng một công trình đã trả đủ tài nguyên. */
  private beginUpgrade(b: BuildingInstance, info: UpgradeInfo, now = this.now()): void {
    this.collect(b.id); // thu hoạch trước khi nâng cấp để không mất sản lượng
    if (info.seconds <= 0) {
      this.applyLevel(b, info.nextLevel);
      bus.emit('building:taskComplete', { building: b });
    } else {
      b.task = { kind: 'upgrade', start: now, end: now + info.seconds * 1000 };
    }
    bus.emit('building:updated', { building: b });
  }

  /**
   * Nâng nhiều công trình một lần, mỗi cái lên một cấp. Cái nào chưa đủ điều kiện thì bỏ qua,
   * hết tài nguyên thì dừng. Trừ tài nguyên một lượt để thanh tài nguyên chỉ nhảy một lần. Trả về số công trình đã bắt đầu nâng.
   */
  startUpgrades(ids: readonly string[]): number {
    const total: Resources = { gold: 0, wood: 0, stone: 0, knowledge: 0 };
    const picked: { b: BuildingInstance; info: UpgradeInfo }[] = [];
    for (const id of new Set(ids)) {
      const b = this.get(id);
      if (!b || b.level < 1) continue;
      const info = this.upgradeInfo(b);
      if (info.maxed || b.task || info.requirements.some((r) => !r.met)) continue;
      const next = plus(total, info.cost);
      if (!this.resources.canAfford(next)) break;
      Object.assign(total, next);
      picked.push({ b, info });
    }
    if (!picked.length || !this.resources.spend(total)) return 0;
    // Cả lượt chung một mốc giờ để xong cùng lúc.
    const now = this.now();
    for (const { b, info } of picked) this.beginUpgrade(b, info, now);
    return picked.length;
  }

  /** Dỡ bỏ (hiện chỉ cho tường thành). Không hoàn tài nguyên. */
  remove(id: string): boolean {
    const b = this.get(id);
    if (!b || b.type !== 'wall') return false;
    this.data.buildings = this.data.buildings.filter((o) => o.id !== id);
    this.rebuildGrid();
    bus.emit('building:removed', { id });
    return true;
  }

  speedUpCost(b: BuildingInstance): number {
    if (!b.task) return 0;
    const remaining = Math.max(0, b.task.end - this.now()) / 1000;
    return Math.max(1, Math.ceil(remaining / SECONDS_PER_KNOWLEDGE));
  }

  finishNow(id: string): CheckResult {
    const b = this.get(id);
    if (!b?.task) return { ok: false, reason: 'Không có việc đang thi công' };
    const cost = this.speedUpCost(b);
    if (!this.resources.spend({ knowledge: cost })) return { ok: false, reason: `Cần ${cost} tri thức` };
    b.task.end = this.now();
    this.tick();
    return { ok: true };
  }

  /**
   * Hoàn thành nhanh mọi công trình `type` đang thi công. Giá bằng tổng giá từng cái (`speedUpCost`).
   * Không đủ tri thức cho tất cả thì chọn những cái sắp xong nhất trước.
   */
  finishPlan(type: BuildingTypeId): FinishPlan {
    const busy = this.data.buildings.filter((b) => b.type === type && b.task).map((b) => ({ id: b.id, cost: this.speedUpCost(b) }));
    busy.sort((a, b) => a.cost - b.cost);
    const ids: string[] = [];
    let cost = 0;
    for (const b of busy) {
      if (!this.resources.canAfford({ knowledge: cost + b.cost })) break;
      cost += b.cost;
      ids.push(b.id);
    }
    return { ids, cost, total: busy.length, totalCost: busy.reduce((n, b) => n + b.cost, 0) };
  }

  /** Trả tri thức một lần rồi hoàn thành các công trình trong `finishPlan`. Trả về số công trình đã xong. */
  finishAll(type: BuildingTypeId): number {
    const { ids, cost } = this.finishPlan(type);
    if (!ids.length || !this.resources.spend({ knowledge: cost })) return 0;
    const now = this.now();
    for (const id of ids) this.get(id)!.task!.end = now;
    this.tick();
    return ids.length;
  }

  /** Hoàn tất các việc đã hết giờ. Gọi đều đặn từ vòng lặp game và khi tải dữ liệu. */
  tick(): BuildingInstance[] {
    const now = this.now();
    const done: BuildingInstance[] = [];
    for (const b of this.data.buildings) {
      if (!b.task || b.task.end > now) continue;
      const def = getDef(b.type);
      const { kind, end } = b.task;
      b.task = undefined;
      if (kind === 'build') {
        b.level = Math.max(1, b.level);
        b.lastCollect = end;
      } else {
        this.applyLevel(b, Math.min(def.maxLevel, b.level + 1));
      }
      done.push(b);
      bus.emit('building:taskComplete', { building: b });
      bus.emit('building:updated', { building: b });
    }
    return done;
  }

  /**
   * Chỉ dùng trong chế độ nhà phát triển: đặt thẳng cấp, bỏ việc đang làm.
   * Không trừ tài nguyên, không cộng kinh nghiệm.
   */
  devSetLevel(id: string, level: number, animate = false): boolean {
    const b = this.get(id);
    if (!b) return false;
    const def = getDef(b.type);
    const target = Math.max(1, Math.min(def.maxLevel, Math.round(level)));
    b.task = undefined;
    b.lastCollect = this.now();
    if (animate) this.applyLevel(b, target);
    else b.level = target;
    bus.emit('building:updated', { building: b });
    return true;
  }

  /** Tua thời gian về trước `ms` mili giây cho mọi việc và sản xuất (chế độ nhà phát triển). */
  devSkipTime(ms: number): void {
    for (const b of this.data.buildings) {
      b.lastCollect -= ms;
      if (b.task) {
        b.task.start -= ms;
        b.task.end -= ms;
      }
    }
    this.tick();
    for (const b of this.data.buildings) bus.emit('building:updated', { building: b });
  }

  /** Hoàn tất ngay mọi việc đang làm (chế độ nhà phát triển). */
  devFinishAll(): number {
    const now = this.now();
    for (const b of this.data.buildings) if (b.task) b.task.end = now;
    return this.tick().length;
  }

  // ---------- Sản xuất ----------

  pending(b: BuildingInstance): number {
    const prod = getDef(b.type).production;
    if (!prod || b.level < 1) return 0;
    const hours = Math.max(0, this.now() - b.lastCollect) / 3_600_000;
    return Math.min(prod.capacity(b.level), Math.floor(prod.perHour(b.level) * hours));
  }

  /** Ngưỡng hiện bong bóng thu hoạch: 1/6 sức chứa, tối thiểu 1. */
  readyToCollect(b: BuildingInstance): boolean {
    const prod = getDef(b.type).production;
    if (!prod || b.level < 1) return false;
    return this.pending(b) >= Math.max(1, Math.floor(prod.capacity(b.level) / 6));
  }

  /** Số công trình sản xuất đã đủ ngưỡng hiện bong bóng thu hoạch. */
  readyCount(): number {
    let n = 0;
    for (const b of this.data.buildings) if (this.readyToCollect(b)) n++;
    return n;
  }

  /** Tổng tài nguyên đang chờ thu hoạch ở mọi công trình sản xuất trong làng. */
  pendingTotals(): Partial<Resources> {
    const out: Partial<Resources> = {};
    for (const b of this.data.buildings) {
      const prod = getDef(b.type).production;
      if (!prod || b.level < 1 || b.task) continue;
      const amt = this.pending(b);
      if (amt > 0) out[prod.resource] = (out[prod.resource] ?? 0) + amt;
    }
    return out;
  }

  /** Thu hoạch toàn bộ công trình có sản lượng chờ thu trong làng. */
  collectAll(): { count: number; gained: Partial<Resources> } {
    let count = 0;
    const gained: Partial<Resources> = {};
    for (const b of this.data.buildings) {
      const prod = getDef(b.type).production;
      if (!prod || b.level < 1 || b.task) continue;
      const got = this.collect(b.id);
      if (got > 0) {
        count++;
        gained[prod.resource] = (gained[prod.resource] ?? 0) + got;
      }
    }
    return { count, gained };
  }

  collect(id: string): number {
    const b = this.get(id);
    if (!b) return 0;
    const prod = getDef(b.type).production;
    const amount = this.pending(b);
    if (!prod || amount <= 0) return 0;
    const perMs = prod.perHour(b.level) / 3_600_000;
    const full = amount >= prod.capacity(b.level);
    // Giữ phần lẻ chưa đủ 1 đơn vị, trừ khi kho đã đầy.
    b.lastCollect = full ? this.now() : b.lastCollect + Math.round(amount / perMs);
    this.resources.add({ [prod.resource]: amount });
    bus.emit('building:collected', { building: b, amount });
    bus.emit('building:updated', { building: b });
    return amount;
  }

  // ---------- Nội bộ ----------

  /** Đổi cấp và báo tiến hóa nếu sang bậc mới. */
  private applyLevel(b: BuildingInstance, level: number) {
    const from = tierOf(b.level);
    b.level = level;
    const to = tierOf(level);
    if (to > from) bus.emit('building:evolved', { building: b, fromTier: from, toTier: to });
  }

  private rebuildGrid() {
    this.grid.fill(null);
    for (const b of this.data.buildings) this.occupy(b);
  }

  private occupy(b: BuildingInstance) {
    const size = BUILDINGS[b.type].size;
    for (let yy = b.y; yy < b.y + size; yy++) {
      for (let xx = b.x; xx < b.x + size; xx++) {
        if (xx < 0 || yy < 0 || xx >= MAP_TILES || yy >= MAP_TILES) continue;
        const i = yy * MAP_TILES + xx;
        // Dữ liệu cũ có thể chồng nhau: giữ chủ cũ của ô, không ghi đè.
        if (this.grid[i] === null) this.grid[i] = b.id;
      }
    }
  }
}

function plus(a: Resources, b: Resources): Resources {
  return { gold: a.gold + b.gold, wood: a.wood + b.wood, stone: a.stone + b.stone, knowledge: a.knowledge + b.knowledge };
}

export function multiply(cost: Resources, n: number): Resources {
  return { gold: cost.gold * n, wood: cost.wood * n, stone: cost.stone * n, knowledge: cost.knowledge * n };
}
