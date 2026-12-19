import { rarityOf, type RarityTier } from '../config/rarity';
import {
  SUPPORT_HEROES,
  SUPPORT_IDS,
  SUPPORT_MAX_STARS,
  SUPPORT_MAXED_REFUND,
  SUPPORT_PITY,
  SUPPORT_PULL_COST,
  SUPPORT_RATE_TOTAL,
  SUPPORT_RATES,
  SUPPORT_SLOTS,
  type SupportBannerCurrency,
  type SupportId,
} from '../config/supportHeroes';
import { bus } from '../core/EventBus';
import type { Resources, SaveData, SupportSave } from '../core/types';
import type { HeroManager } from '../heroes/HeroManager';
import type { ResourceManager } from './ResourceManager';
import type { SupportSpec } from './supportSquad';

/** Một lượt ở Đài Hộ Tướng. */
export type SupportPull =
  | { rarity: 1 | 2; kind: 'resources'; gain: Partial<Resources> }
  | { rarity: 1 | 2; kind: 'heroXp'; amount: number }
  | {
      rarity: 3 | 4;
      kind: 'support';
      id: SupportId;
      /** Lần đầu có Hộ tướng này. */
      isNew: boolean;
      /** Số sao sau lượt này. */
      stars: number;
      /** Đã đủ 5 sao: đổi thành tài nguyên. */
      refund?: Partial<Resources>;
    };

export function defaultSupport(): SupportSave {
  return { owned: {}, slots: Array.from({ length: SUPPORT_SLOTS }, () => null), total: 0, sinceLegendary: 0 };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nonNeg = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const isSupportId = (v: unknown): v is SupportId => typeof v === 'string' && v in SUPPORT_HEROES;

/** Sửa dữ liệu Hộ tướng đọc từ bản lưu: bỏ mã lạ, giới hạn sao, ô trống nếu chưa có hoặc trùng. */
export function sanitizeSupport(raw: unknown): SupportSave {
  const out = defaultSupport();
  if (!isObj(raw)) return out;
  if (isObj(raw.owned)) {
    for (const [id, n] of Object.entries(raw.owned)) {
      const v = Math.min(SUPPORT_MAX_STARS, nonNeg(n));
      if (isSupportId(id) && v > 0) out.owned[id] = v;
    }
  }
  if (Array.isArray(raw.slots)) {
    for (let i = 0; i < SUPPORT_SLOTS; i++) {
      const id = raw.slots[i];
      if (isSupportId(id) && out.owned[id] && !out.slots.includes(id)) out.slots[i] = id;
    }
  }
  out.total = nonNeg(raw.total);
  out.sinceLegendary = Math.min(SUPPORT_PITY - 1, nonNeg(raw.sinceLegendary));
  return out;
}

export function supportRatePercent(r: 1 | 2 | 3 | 4): number {
  return (SUPPORT_RATES[r] / SUPPORT_RATE_TOTAL) * 100;
}

export function rollSupportRarity(rng: () => number): 1 | 2 | 3 | 4 {
  let x = rng() * SUPPORT_RATE_TOTAL;
  for (const r of [4, 3, 2, 1] as const) {
    x -= SUPPORT_RATES[r];
    if (x < 0) return r;
  }
  return 1;
}

const between = (rng: () => number, lo: number, hi: number, step = 1) => lo + Math.floor(rng() * (Math.floor((hi - lo) / step) + 1)) * step;

/** Hộ tướng: Đài Hộ Tướng (quay bằng gỗ hoặc đá), sao, và hai ô mang theo trận. */
export class SupportManager {
  constructor(
    private data: SaveData,
    private resources: ResourceManager,
    private heroes: HeroManager,
    private rng: () => number = Math.random,
  ) {}

  get state(): SupportSave {
    if (!this.data.support) this.data.support = defaultSupport();
    return this.data.support;
  }

  stars(id: SupportId): number {
    return this.state.owned[id] ?? 0;
  }

  owned(): SupportId[] {
    return SUPPORT_IDS.filter((id) => this.stars(id) > 0);
  }

  slots(): (SupportId | null)[] {
    return Array.from({ length: SUPPORT_SLOTS }, (_, i) => {
      const id = this.state.slots[i];
      return isSupportId(id) && this.stars(id) > 0 ? id : null;
    });
  }

  /** Hộ tướng mang vào trận (đã có, đang ở ô). */
  equippedSpecs(): SupportSpec[] {
    return this.slots()
      .filter((id): id is SupportId => !!id)
      .map((id) => ({ id, stars: this.stars(id) }));
  }

  /** Đặt Hộ tướng vào ô `slot`. Đang ở ô khác thì đổi chỗ. */
  equip(id: SupportId, slot: number): boolean {
    if (!this.stars(id) || slot < 0 || slot >= SUPPORT_SLOTS) return false;
    const s = this.state;
    while (s.slots.length < SUPPORT_SLOTS) s.slots.push(null);
    const from = s.slots.indexOf(id);
    if (from >= 0) s.slots[from] = s.slots[slot] ?? null;
    s.slots[slot] = id;
    bus.emit('support:changed');
    return true;
  }

  unequip(slot: number): void {
    if (slot < 0 || slot >= SUPPORT_SLOTS) return;
    this.state.slots[slot] = null;
    bus.emit('support:changed');
  }

  /** Bật hoặc tắt: đang mang thì gỡ, chưa mang thì đặt vào ô trống đầu tiên (đầy thì thay ô cuối). */
  toggle(id: SupportId): boolean {
    const slots = this.slots();
    const at = slots.indexOf(id);
    if (at >= 0) {
      this.unequip(at);
      return false;
    }
    const free = slots.indexOf(null);
    return this.equip(id, free >= 0 ? free : SUPPORT_SLOTS - 1);
  }

  pityLeft(): number {
    return SUPPORT_PITY - Math.min(SUPPORT_PITY - 1, this.state.sinceLegendary);
  }

  costOf(currency: SupportBannerCurrency, count: 1 | 10): Partial<Resources> {
    return { [currency]: SUPPORT_PULL_COST * count };
  }

  canPull(currency: SupportBannerCurrency, count: 1 | 10): boolean {
    return this.resources.canAfford(this.costOf(currency, count));
  }

  /** Quay 1 hoặc 10 lượt. Mười lượt chắc chắn có ít nhất một Hộ tướng Sử thi. Trả về null nếu không đủ tài nguyên. */
  pull(currency: SupportBannerCurrency, count: 1 | 10): SupportPull[] | null {
    if (!this.resources.spend(this.costOf(currency, count))) return null;
    const s = this.state;
    let since = s.sinceLegendary;
    const rarities = Array.from({ length: count }, () => {
      const r = since + 1 >= SUPPORT_PITY ? 4 : rollSupportRarity(this.rng);
      since = r === 4 ? 0 : since + 1;
      return r;
    });
    if (count >= 10 && !rarities.some((r) => r >= 3)) rarities[count - 1] = 3;
    s.sinceLegendary = since;
    s.total += count;
    const out = rarities.map((r) => this.grant(r, currency));
    bus.emit('support:changed');
    return out;
  }

  private grant(rarity: 1 | 2 | 3 | 4, currency: SupportBannerCurrency): SupportPull {
    const rng = this.rng;
    if (rarity === 1) {
      const other = currency === 'wood' ? 'stone' : 'wood';
      const gain: Partial<Resources> = rng() < 0.5 ? { gold: between(rng, 200, 400, 50) } : { [other]: between(rng, 300, 600, 50) };
      this.resources.add(gain);
      return { rarity, kind: 'resources', gain };
    }
    if (rarity === 2) {
      if (rng() < 0.5) {
        const gain = { knowledge: between(rng, 4, 10) };
        this.resources.add(gain);
        return { rarity, kind: 'resources', gain };
      }
      const amount = between(rng, 150, 300, 10);
      this.heroes.addXp(amount);
      return { rarity, kind: 'heroXp', amount };
    }
    const pool = SUPPORT_IDS.filter((id) => SUPPORT_HEROES[id].rarity === rarity);
    const id = pool[Math.floor(rng() * pool.length)] ?? pool[0];
    const had = this.stars(id);
    if (had >= SUPPORT_MAX_STARS) {
      this.resources.add(SUPPORT_MAXED_REFUND);
      return { rarity, kind: 'support', id, isNew: false, stars: had, refund: { ...SUPPORT_MAXED_REFUND } };
    }
    this.state.owned[id] = had + 1;
    // Lần đầu có thì tự mang vào ô trống.
    if (!had) {
      const free = this.slots().indexOf(null);
      if (free >= 0) this.state.slots[free] = id;
    }
    return { rarity, kind: 'support', id, isNew: !had, stars: had + 1 };
  }
}

/** Tên bậc độ hiếm của một lượt (Phổ thông, Hiếm, Sử thi, Huyền thoại). */
export function pullRarityName(r: RarityTier): string {
  return rarityOf(r).name;
}
