import {
  buildTerritoryMap,
  CAPITAL_REGION_BONUS,
  RAID_COOLDOWN_AFTER_LOSS_MS,
  RAID_FIRST_DELAY_MS,
  RAID_GAP_MIN_MS,
  RAID_GAP_SPAN_MS,
  RAID_MIN_HELD,
  RAID_WINDOW_MS,
  tileBaseRate,
  tileReward,
  tileRewardId,
  TERRAIN_RESOURCE,
  TILE_CAPACITY_HOURS,
  type FactionId,
  type TerritoryMap,
  type TileDef,
} from '../config/territory';
import { bus } from '../core/EventBus';
import type { RaidState, Resources, SaveData } from '../core/types';
import type { RewardService } from './learning/RewardService';
import type { ResourceManager } from './ResourceManager';

const HOUR = 3_600_000;

export type TerritoryEvent = { type: 'raid'; tileId: string; expiresAt: number } | { type: 'lost'; tileId: string; at: number };

/** Bộ sinh số giả ngẫu nhiên nhỏ (mulberry32). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type AttackCheck = { ok: true } | { ok: false; reason: string };

/**
 * Logic thuần của Viễn chinh lãnh thổ (không import Phaser): ô đã chiếm, sản xuất theo thời gian có sức chứa,
 * phản công theo mốc thời gian tuyệt đối. `tick` tính lại mọi thứ từ mốc đã lưu nên chạy đúng cả khi đóng trang.
 */
export class TerritoryManager {
  readonly map: TerritoryMap;

  constructor(
    private data: SaveData,
    private resources: Pick<ResourceManager, 'add'>,
    private rewards: Pick<RewardService, 'grant'>,
    private now: () => number = Date.now,
    /** Hạt giống phản công; mặc định lấy từ ngày tạo bản lưu để mỗi tài khoản một khác nhưng xác định. */
    private seed: number = data.createdAt || 1,
  ) {
    this.map = buildTerritoryMap(data.civ);
  }

  private get t() {
    return this.data.territory;
  }

  tile(id: string): TileDef | undefined {
    return this.map.tiles[id];
  }

  isHeld(id: string): boolean {
    return !!this.t.held[id];
  }

  heldIds(): string[] {
    return Object.keys(this.t.held).sort();
  }

  get heldCount(): number {
    return Object.keys(this.t.held).length;
  }

  get raid(): RaidState | null {
    return this.t.raid;
  }

  get lastLoss(): { tileId: string; at: number } | null {
    return this.t.lastLoss;
  }

  get nextRaidAt(): number {
    return this.t.nextRaidAt;
  }

  /** Ô đang bị tấn công. */
  isRaided(id: string): boolean {
    return this.t.raid?.tileId === id;
  }

  /** Số ô của vùng đang giữ. */
  heldInRegion(regionId: string): number {
    return this.map.regions.find((r) => r.id === regionId)?.tiles.filter((id) => this.isHeld(id)).length ?? 0;
  }

  /** Có thể đánh chiếm ô này không: chưa giữ, và sát thành hoặc kề một ô đã giữ. */
  canAttack(id: string): AttackCheck {
    const tile = this.map.tiles[id];
    if (!tile) return { ok: false, reason: 'Ô không tồn tại' };
    if (this.isHeld(id)) return { ok: false, reason: 'Đã chiếm ô này' };
    if (tile.entry || tile.neighbors.some((n) => this.isHeld(n))) return { ok: true };
    return { ok: false, reason: 'Phải chiếm một ô kề trước' };
  }

  /** Ô chưa giữ mà đánh được ngay. */
  attackable(): string[] {
    return Object.keys(this.map.tiles).filter((id) => this.canAttack(id).ok);
  }

  /** Ô đang giữ mà có ô kề chưa giữ: nơi địch có thể phản công. */
  borderTiles(): string[] {
    return this.heldIds().filter((id) => this.map.tiles[id].neighbors.some((n) => !this.isHeld(n)));
  }

  // ---------- Chiếm ô ----------

  /**
   * Ghi nhận chiếm ô sau trận thắng. Trả về thưởng nếu là lần đầu chiếm ô này (mất rồi chiếm lại không thưởng nữa).
   * Trả null nếu không đánh được ô này.
   */
  conquer(id: string): { firstTime: boolean } | null {
    if (!this.canAttack(id).ok) return null;
    const tile = this.map.tiles[id];
    const now = this.now();
    const before = this.heldCount;
    this.t.held[id] = { since: now, lastCollect: now };
    const rw = tileReward(tile);
    const g = this.rewards.grant({ id: tileRewardId(id), source: 'territory', resources: rw.resources, xp: rw.xp, heroXp: rw.heroXp });
    // Vừa đủ số ô để địch bắt đầu phản công: hẹn lần đầu, cho người chơi thời gian củng cố.
    if (before < RAID_MIN_HELD && this.heldCount >= RAID_MIN_HELD) this.t.nextRaidAt = Math.max(this.t.nextRaidAt, now + RAID_FIRST_DELAY_MS);
    bus.emit('territory:changed');
    return { firstTime: g.granted };
  }

  // ---------- Sản xuất ----------

  /** Sản lượng mỗi giờ của ô đang giữ, đã tính thưởng thủ phủ. */
  ratePerHour(id: string): number {
    const tile = this.map.tiles[id];
    if (!tile || !this.isHeld(id)) return 0;
    const region = this.map.regions.find((r) => r.id === tile.region)!;
    const bonus = tile.kind !== 'capital' && this.isHeld(region.capital) ? 1 + CAPITAL_REGION_BONUS : 1;
    const v = tileBaseRate(tile) * bonus;
    return tile.terrain === 'temple' ? Math.round(v * 10) / 10 : Math.round(v);
  }

  capacity(id: string): number {
    return Math.max(1, Math.floor(this.ratePerHour(id) * TILE_CAPACITY_HOURS));
  }

  /** Số tài nguyên chờ thu của ô tại thời điểm `at` (mặc định bây giờ), tối đa bằng sức chứa. */
  pending(id: string, at: number = this.now()): number {
    const h = this.t.held[id];
    if (!h) return 0;
    const hours = Math.max(0, at - h.lastCollect) / HOUR;
    return Math.min(this.capacity(id), Math.floor(this.ratePerHour(id) * hours));
  }

  resourceOf(id: string): keyof Resources {
    return TERRAIN_RESOURCE[this.map.tiles[id].terrain];
  }

  /** Tổng sản lượng mỗi giờ theo loại tài nguyên. */
  totalRates(): Partial<Resources> {
    const out: Partial<Resources> = {};
    for (const id of this.heldIds()) {
      const r = this.resourceOf(id);
      out[r] = Math.round(((out[r] ?? 0) + this.ratePerHour(id)) * 10) / 10;
    }
    return out;
  }

  /** Tổng tài nguyên đang chờ thu. */
  pendingTotals(at: number = this.now()): Partial<Resources> {
    const out: Partial<Resources> = {};
    for (const id of this.heldIds()) {
      const n = this.pending(id, at);
      if (n > 0) out[this.resourceOf(id)] = (out[this.resourceOf(id)] ?? 0) + n;
    }
    return out;
  }

  private collectAt(id: string, at: number): number {
    const h = this.t.held[id];
    if (!h) return 0;
    const amount = this.pending(id, at);
    if (amount <= 0) return 0;
    const perMs = this.ratePerHour(id) / HOUR;
    const full = amount >= this.capacity(id);
    // Giữ phần lẻ chưa đủ 1 đơn vị, trừ khi kho đã đầy (giống công trình).
    h.lastCollect = full ? at : h.lastCollect + Math.round(amount / perMs);
    this.resources.add({ [this.resourceOf(id)]: amount });
    return amount;
  }

  collect(id: string): number {
    const n = this.collectAt(id, this.now());
    if (n > 0) bus.emit('territory:changed');
    return n;
  }

  /** Thu mọi ô. Trả về tổng theo loại tài nguyên. */
  collectAll(): Partial<Resources> {
    const at = this.now();
    const out: Partial<Resources> = {};
    for (const id of this.heldIds()) {
      const r = this.resourceOf(id);
      const n = this.collectAt(id, at);
      if (n > 0) out[r] = (out[r] ?? 0) + n;
    }
    if (Object.keys(out).length) bus.emit('territory:changed');
    return out;
  }

  // ---------- Phản công ----------

  private rng(salt: number): () => number {
    return mulberry32((this.seed ^ Math.imul(this.t.raidSeq + 1, 0x9e3779b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0);
  }

  private nextGap(): number {
    return RAID_GAP_MIN_MS + Math.floor(this.rng(2)() * RAID_GAP_SPAN_MS);
  }

  /** Mất ô: về tay địch, ngừng sản xuất. Sản lượng tồn đến lúc mất vẫn được cộng cho người chơi. */
  private loseTile(id: string, at: number): void {
    if (!this.t.held[id]) return;
    this.collectAt(id, at);
    delete this.t.held[id];
    this.t.lastLoss = { tileId: id, at };
    this.t.nextRaidAt = Math.max(this.t.nextRaidAt, at + RAID_COOLDOWN_AFTER_LOSS_MS);
  }

  private spawnRaid(startedAt: number): boolean {
    const border = this.borderTiles();
    if (!border.length) return false;
    const r = this.rng(1);
    const tileId = border[Math.floor(r() * border.length)];
    const foes = this.map.tiles[tileId].neighbors.filter((n) => !this.isHeld(n));
    const from: FactionId = this.map.tiles[foes[Math.floor(r() * foes.length)]].faction;
    this.t.raid = { tileId, from, startedAt, expiresAt: startedAt + RAID_WINDOW_MS };
    this.t.raidSeq++;
    return true;
  }

  /**
   * Tính lại phản công từ mốc thời gian tuyệt đối: ô quá hạn thì mất, đến hẹn thì sinh phản công mới.
   * Mỗi ô mất kéo theo ít nhất 24 giờ không có phản công, nên vắng lâu cũng không mất sạch.
   * Trả về các sự kiện mới để báo cho người chơi.
   */
  tick(at: number = this.now()): TerritoryEvent[] {
    const events: TerritoryEvent[] = [];
    for (let guard = 0; guard < 50; guard++) {
      const raid = this.t.raid;
      if (raid) {
        if (at < raid.expiresAt) break;
        this.t.raid = null;
        this.loseTile(raid.tileId, raid.expiresAt);
        events.push({ type: 'lost', tileId: raid.tileId, at: raid.expiresAt });
        continue;
      }
      if (this.heldCount < RAID_MIN_HELD) break;
      if (this.t.nextRaidAt === 0) this.t.nextRaidAt = at + RAID_FIRST_DELAY_MS;
      if (at < this.t.nextRaidAt) break;
      if (!this.spawnRaid(this.t.nextRaidAt)) {
        this.t.nextRaidAt = at + this.nextGap();
        break;
      }
      events.push({ type: 'raid', tileId: this.t.raid!.tileId, expiresAt: this.t.raid!.expiresAt });
    }
    if (events.length) bus.emit('territory:changed');
    return events;
  }

  /** Kết quả trận giữ ô. Thắng: giữ được ô, địch nghỉ một lúc. Thua: mất ô. Trả false nếu không có phản công. */
  resolveRaid(victory: boolean, tileId?: string): boolean {
    const raid = this.t.raid;
    if (!raid || (tileId && raid.tileId !== tileId)) return false;
    const at = this.now();
    // Quá hạn thì ô đã mất, thắng muộn không cứu được.
    if (at >= raid.expiresAt) {
      this.tick(at);
      return false;
    }
    this.t.raid = null;
    if (victory) {
      this.t.nextRaidAt = Math.max(this.t.nextRaidAt, at + this.nextGap());
      this.t.raidSeq++;
    } else {
      this.loseTile(raid.tileId, at);
    }
    bus.emit('territory:changed');
    return true;
  }
}
