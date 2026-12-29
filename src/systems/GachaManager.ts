import { CIVS } from '../config/civilizations';
import { HERO_OWNERS } from '../config/exclusive';
import {
  BOX_CIV_BIAS,
  FREE_SPIN_CORRECT,
  LEGENDARY_PITY,
  MARKET_OFFERS,
  MYTHIC_PITY,
  RARITY_TOTAL,
  rarityWeight,
  shardsToUnlock,
  TEN_PULL_PRICE_MULT,
  WISH_BOXES,
  XP_PER_SHARD,
  type WishBoxId,
  type WishRarity,
} from '../config/gacha';
import { HEROES, type HeroId } from '../config/heroes';
import { bus } from '../core/EventBus';
import { RESOURCE_TYPES, type GachaSave, type Resources, type SaveData } from '../core/types';
import type { HeroManager } from '../heroes/HeroManager';
import type { ResourceManager } from './ResourceManager';

/** Một phần thưởng của một lượt quay. */
export type WishReward =
  | { kind: 'resources'; gain: Partial<Resources> }
  | { kind: 'heroXp'; amount: number }
  | {
      kind: 'shards';
      hero: HeroId;
      amount: number;
      /** Tướng đã có: mảnh đổi thành chừng này XP. */
      xp: number;
      /** Lượt này đủ mảnh và mở được tướng. */
      unlocked: boolean;
      /** Số mảnh tích được sau lượt này. Không có khi tướng đã mở. */
      total?: number;
    };

export interface WishResult {
  rarity: WishRarity;
  reward: WishReward;
}

export interface SpinCheck {
  ok: boolean;
  reason?: string;
  cost: Partial<Resources>;
}

export function defaultGacha(): GachaSave {
  return { shards: {}, unlocked: [], freeDate: '', spinDate: '', spinsToday: 0, total: 0, sinceLegendary: 0, goldSinceLegendary: 0, goldSinceMythic: 0 };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nonNeg = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

/** Sửa dữ liệu Giếng Ước đọc từ bản lưu: bỏ tướng lạ và tướng độc quyền. */
export function sanitizeGacha(raw: unknown): GachaSave {
  const out = defaultGacha();
  if (!isObj(raw)) return out;
  if (isObj(raw.shards)) {
    for (const [id, n] of Object.entries(raw.shards)) {
      const v = nonNeg(n);
      if (id in HEROES && !HERO_OWNERS[id] && v > 0) out.shards[id] = Math.min(v, shardsToUnlock(id as HeroId) - 1);
    }
  }
  if (Array.isArray(raw.unlocked)) {
    out.unlocked = [...new Set(raw.unlocked.filter((id): id is string => typeof id === 'string' && id in HEROES && !HERO_OWNERS[id]))];
  }
  out.freeDate = typeof raw.freeDate === 'string' ? raw.freeDate.slice(0, 16) : '';
  out.spinDate = typeof raw.spinDate === 'string' ? raw.spinDate.slice(0, 16) : '';
  out.spinsToday = nonNeg(raw.spinsToday);
  out.total = nonNeg(raw.total);
  out.sinceLegendary = Math.min(LEGENDARY_PITY - 1, nonNeg(raw.sinceLegendary));
  out.goldSinceLegendary = Math.min(LEGENDARY_PITY - 1, nonNeg(raw.goldSinceLegendary));
  out.goldSinceMythic = Math.min(MYTHIC_PITY - 1, nonNeg(raw.goldSinceMythic));
  return out;
}

/** Ngày theo giờ máy, cùng cách tính với nhiệm vụ hằng ngày. */
export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Tướng có thể rơi mảnh: mọi phe, trừ tướng độc quyền và hai tướng riêng của Rương Vàng (Dương Tiễn, Megumi). */
export function wishHeroPool(): HeroId[] {
  return (Object.keys(HEROES) as HeroId[]).filter((id) => !HERO_OWNERS[id] && !HEROES[id].gachaOnly && !HEROES[id].bossOnly);
}

/** Tỷ lệ phần trăm của từng độ hiếm ở một rương, để hiện trên giao diện. */
export function rarityPercent(r: WishRarity, box: WishBoxId): number {
  return (rarityWeight(r, box) / RARITY_TOTAL) * 100;
}

export function rollRarity(rng: () => number, box: WishBoxId): WishRarity {
  let x = rng() * RARITY_TOTAL;
  for (const r of ['mythic', 'legendary', 'epic', 'rare', 'common'] as const) {
    x -= rarityWeight(r, box);
    if (x < 0) return r;
  }
  return 'common';
}

const between = (rng: () => number, lo: number, hi: number, step = 1) =>
  lo + Math.floor(rng() * (Math.floor((hi - lo) / step) + 1)) * step;

/**
 * Giếng Ước và Chợ đổi. Quay bằng vàng, gỗ hoặc đá, nhận tài nguyên, XP tướng, mảnh tướng hoặc trọn một tướng.
 * `rng` thay được để kiểm thử cho kết quả lặp lại.
 */
export class GachaManager {
  constructor(
    private data: SaveData,
    private resources: ResourceManager,
    private heroes: HeroManager,
    private rng: () => number = Math.random,
    private clock: () => number = Date.now,
  ) {}

  get state(): GachaSave {
    if (!this.data.gacha) this.data.gacha = defaultGacha();
    const g = this.data.gacha;
    const today = dayKey(this.clock());
    if (g.spinDate !== today) {
      g.spinDate = today;
      g.spinsToday = 0;
    }
    return g;
  }

  shards(id: HeroId): number {
    return this.state.shards[id] ?? 0;
  }

  /** Số lượt quay nữa thì chắc chắn ra Huyền thoại (1 là lượt kế tiếp). Rương Vàng đếm riêng. */
  pityLeft(box: WishBoxId = 'wood'): number {
    const since = WISH_BOXES[box].featured ? this.state.goldSinceLegendary : this.state.sinceLegendary;
    return LEGENDARY_PITY - Math.min(LEGENDARY_PITY - 1, since ?? 0);
  }

  /** Số lượt Rương Vàng nữa thì chắc chắn ra Thần thoại (1 là lượt kế tiếp). */
  mythicPityLeft(): number {
    return MYTHIC_PITY - Math.min(MYTHIC_PITY - 1, this.state.goldSinceMythic ?? 0);
  }

  /** Số lượt đã quay hôm nay (không còn giới hạn, chỉ để xem). */
  spinsTodayCount(): number {
    return this.state.spinsToday;
  }

  /** Câu đúng trong ngày (đếm ở nhiệm vụ hằng ngày). */
  correctToday(): number {
    const q = this.data.dailyQuests;
    return q && q.date === dayKey(this.clock()) ? q.learn : 0;
  }

  freeUsedToday(): boolean {
    return this.state.freeDate === dayKey(this.clock());
  }

  freeAvailable(): boolean {
    return !this.freeUsedToday() && this.correctToday() >= FREE_SPIN_CORRECT;
  }

  costOf(box: WishBoxId, count: 1 | 10): Partial<Resources> {
    const base = WISH_BOXES[box].cost;
    const mult = count === 10 ? TEN_PULL_PRICE_MULT : 1;
    const out: Partial<Resources> = {};
    for (const t of RESOURCE_TYPES) if (base[t]) out[t] = base[t]! * mult;
    return out;
  }

  check(box: WishBoxId, count: 1 | 10): SpinCheck {
    const cost = this.costOf(box, count);
    if (!this.resources.canAfford(cost)) return { ok: false, cost, reason: `Không đủ ${box === 'wood' ? 'gỗ' : box === 'stone' ? 'đá' : 'vàng'}` };
    return { ok: true, cost };
  }

  /** Quay 1 hoặc 10 lượt. Mười lượt chắc chắn có ít nhất một món Sử thi. Trả về null nếu không quay được. */
  spin(box: WishBoxId, count: 1 | 10): WishResult[] | null {
    const c = this.check(box, count);
    if (!c.ok || !this.resources.spend(c.cost)) return null;
    return this.roll(box, count);
  }

  /** Lượt miễn phí trong ngày, mở khi trả lời đúng đủ số câu. */
  spinFree(box: WishBoxId): WishResult[] | null {
    if (!this.freeAvailable()) return null;
    this.state.freeDate = dayKey(this.clock());
    return this.roll(box, 1, false);
  }

  private roll(box: WishBoxId, count: number, countsToCap = true): WishResult[] {
    const g = this.state;
    // Bảo hiểm: đủ LEGENDARY_PITY lượt chưa ra Huyền thoại thì lượt đó chắc chắn ra. Rương Vàng có bộ đếm riêng,
    // thêm một bộ đếm cho Thần thoại. Hai bảo hiểm cùng đến hạn thì Thần thoại ra trước, Huyền thoại ra ở lượt kế.
    const { featured, mythic } = WISH_BOXES[box];
    let since = (featured ? g.goldSinceLegendary : g.sinceLegendary) ?? 0;
    let sinceMythic = g.goldSinceMythic ?? 0;
    const rarities = Array.from({ length: count }, () => {
      const r: WishRarity = mythic && sinceMythic + 1 >= MYTHIC_PITY ? 'mythic' : since + 1 >= LEGENDARY_PITY ? 'legendary' : rollRarity(this.rng, box);
      since = r === 'legendary' ? 0 : since + 1;
      sinceMythic = r === 'mythic' ? 0 : sinceMythic + 1;
      return r;
    });
    if (featured) g.goldSinceLegendary = since;
    else g.sinceLegendary = since;
    if (mythic) g.goldSinceMythic = sinceMythic;
    if (count >= 10 && !rarities.some((r) => r !== 'common' && r !== 'rare')) rarities[count - 1] = 'epic';
    const results = rarities.map((rarity) => ({ rarity, reward: this.grant(this.rewardFor(box, rarity)) }));
    if (countsToCap) g.spinsToday += count;
    g.total += count;
    bus.emit('gacha:changed');
    return results;
  }

  /** Chọn phần thưởng cho một độ hiếm (chưa cộng vào bản lưu). */
  private rewardFor(box: WishBoxId, rarity: WishRarity): WishReward {
    const rng = this.rng;
    switch (rarity) {
      case 'common':
        return rng() < 0.6
          ? { kind: 'resources', gain: { gold: between(rng, 200, 500, 50) } }
          : { kind: 'resources', gain: { [WISH_BOXES[box].other]: between(rng, 100, 200, 10) } };
      case 'rare':
        return rng() < 0.5
          ? { kind: 'resources', gain: { knowledge: between(rng, 3, 8) } }
          : { kind: 'heroXp', amount: between(rng, 100, 300, 10) };
      case 'epic':
        return rng() < 0.6
          ? this.shardReward(box, between(rng, 5, 10))
          : { kind: 'resources', gain: { gold: 2000 } };
      // Trọn một tướng (đủ mảnh để mở). Rương Vàng luôn ra tướng riêng của nó: Megumi ở Huyền thoại, Dương Tiễn ở Thần thoại.
      case 'legendary':
        return this.shardReward(box, 'whole', WISH_BOXES[box].featured);
      case 'mythic':
        return this.shardReward(box, 'whole', WISH_BOXES[box].mythic);
    }
  }

  /** Mảnh của một tướng: `whole` là trọn số mảnh để mở tướng rơi ra. */
  private shardReward(box: WishBoxId, amount: number | 'whole', only?: HeroId): WishReward {
    const hero = only ?? this.pickHero(box);
    return { kind: 'shards', hero, amount: amount === 'whole' ? shardsToUnlock(hero) : amount, xp: 0, unlocked: false };
  }

  private pickHero(box: WishBoxId): HeroId {
    const pool = wishHeroPool();
    const favored = pool.filter((id) => CIVS[HEROES[id].civ].troopResource === box);
    const from = favored.length && this.rng() < BOX_CIV_BIAS ? favored : pool;
    return from[Math.floor(this.rng() * from.length)] ?? pool[0];
  }

  /** Cộng phần thưởng vào bản lưu, trả về phần thưởng đã điền kết quả (XP đổi, tướng mở). */
  private grant(reward: WishReward): WishReward {
    if (reward.kind === 'resources') {
      this.resources.add(reward.gain);
      return reward;
    }
    if (reward.kind === 'heroXp') {
      this.heroes.addXp(reward.amount);
      return reward;
    }
    const g = this.state;
    if (this.heroes.get(reward.hero)) {
      const xp = reward.amount * XP_PER_SHARD;
      this.heroes.addXpTo(reward.hero, xp);
      return { ...reward, xp };
    }
    const total = (g.shards[reward.hero] ?? 0) + reward.amount;
    const need = shardsToUnlock(reward.hero);
    if (total >= need) {
      delete g.shards[reward.hero];
      if (!g.unlocked.includes(reward.hero)) g.unlocked.push(reward.hero);
      this.heroes.unlock(reward.hero);
      // Mảnh dư sau khi mở đổi thành XP cho chính tướng đó.
      const extra = total - need;
      if (extra > 0) this.heroes.addXpTo(reward.hero, extra * XP_PER_SHARD);
      return { ...reward, unlocked: true, xp: extra * XP_PER_SHARD };
    }
    g.shards[reward.hero] = total;
    return { ...reward, total };
  }

  // ---------- Chợ đổi ----------

  /** Đổi `times` lần theo mục chợ. Trả về false và không đổi gì nếu thiếu tài nguyên. */
  trade(offerId: string, times = 1): boolean {
    const offer = MARKET_OFFERS.find((o) => o.id === offerId);
    const n = Math.floor(times);
    if (!offer || n < 1) return false;
    const give: Partial<Resources> = {};
    const get: Partial<Resources> = {};
    for (const t of RESOURCE_TYPES) {
      if (offer.give[t]) give[t] = offer.give[t]! * n;
      if (offer.get[t]) get[t] = offer.get[t]! * n;
    }
    if (!this.resources.spend(give)) return false;
    this.resources.add(get);
    return true;
  }

  /** Số lần đổi tối đa với tài nguyên đang có. */
  maxTrades(offerId: string): number {
    const offer = MARKET_OFFERS.find((o) => o.id === offerId);
    if (!offer) return 0;
    let max = Infinity;
    for (const t of RESOURCE_TYPES) if (offer.give[t]) max = Math.min(max, Math.floor(this.resources.get(t) / offer.give[t]!));
    return Number.isFinite(max) ? max : 0;
  }
}
