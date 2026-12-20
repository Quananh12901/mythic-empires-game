import {
  ITEM_IDS,
  ITEM_MAX_STARS,
  ITEM_MAXED_REFUND,
  ITEM_PITY,
  ITEM_PULL_COST,
  ITEM_RATE_TOTAL,
  ITEM_RATES,
  ITEMS,
  type ItemBannerCurrency,
  type ItemId,
} from '../config/equipment';
import { HEROES, type HeroId } from '../config/heroes';
import { bus } from '../core/EventBus';
import type { EquipmentSave, Resources, SaveData } from '../core/types';
import type { HeroManager } from '../heroes/HeroManager';
import type { ItemSpec } from './itemSquad';
import type { ResourceManager } from './ResourceManager';

/** Một lượt ở Bảo Khố. */
export type ItemPull =
  | { rarity: 1 | 2; kind: 'resources'; gain: Partial<Resources> }
  | { rarity: 1 | 2; kind: 'heroXp'; amount: number }
  | {
      rarity: 3 | 4;
      kind: 'item';
      id: ItemId;
      /** Lần đầu có món này. */
      isNew: boolean;
      /** Số sao sau lượt này. */
      stars: number;
      /** Đã đủ 5 sao: đổi thành tài nguyên. */
      refund?: Partial<Resources>;
    };

export function defaultEquipment(): EquipmentSave {
  return { owned: {}, gear: {}, total: 0, sinceLegendary: 0 };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nonNeg = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const isItemId = (v: unknown): v is ItemId => typeof v === 'string' && v in ITEMS;

/** Sửa dữ liệu trang bị đọc từ bản lưu: bỏ mã lạ, giới hạn sao, mỗi món chỉ gắn cho một tướng. */
export function sanitizeEquipment(raw: unknown): EquipmentSave {
  const out = defaultEquipment();
  if (!isObj(raw)) return out;
  if (isObj(raw.owned)) {
    for (const [id, n] of Object.entries(raw.owned)) {
      const v = Math.min(ITEM_MAX_STARS, nonNeg(n));
      if (isItemId(id) && v > 0) out.owned[id] = v;
    }
  }
  if (isObj(raw.gear)) {
    const used = new Set<string>();
    for (const [hero, id] of Object.entries(raw.gear)) {
      if (hero in HEROES && isItemId(id) && out.owned[id] && !used.has(id)) {
        out.gear[hero] = id;
        used.add(id);
      }
    }
  }
  out.total = nonNeg(raw.total);
  out.sinceLegendary = Math.min(ITEM_PITY - 1, nonNeg(raw.sinceLegendary));
  return out;
}

export function itemRatePercent(r: 1 | 2 | 3 | 4): number {
  return (ITEM_RATES[r] / ITEM_RATE_TOTAL) * 100;
}

export function rollItemRarity(rng: () => number): 1 | 2 | 3 | 4 {
  let x = rng() * ITEM_RATE_TOTAL;
  for (const r of [4, 3, 2, 1] as const) {
    x -= ITEM_RATES[r];
    if (x < 0) return r;
  }
  return 1;
}

const between = (rng: () => number, lo: number, hi: number, step = 1) => lo + Math.floor(rng() * (Math.floor((hi - lo) / step) + 1)) * step;

/** Trang bị đặc biệt: Bảo Khố (quay bằng gỗ hoặc đá), sao, và món gắn cho từng tướng. */
export class EquipmentManager {
  constructor(
    private data: SaveData,
    private resources: ResourceManager,
    private heroes: HeroManager,
    private rng: () => number = Math.random,
  ) {}

  get state(): EquipmentSave {
    if (!this.data.equipment) this.data.equipment = defaultEquipment();
    return this.data.equipment;
  }

  stars(id: ItemId): number {
    return this.state.owned[id] ?? 0;
  }

  owned(): ItemId[] {
    return ITEM_IDS.filter((id) => this.stars(id) > 0);
  }

  /** Món đang gắn cho tướng `hero`. */
  itemOf(hero: HeroId): ItemId | null {
    const id = this.state.gear[hero];
    return isItemId(id) && this.stars(id) > 0 ? id : null;
  }

  /** Tướng đang mang món `id`. */
  holderOf(id: ItemId): HeroId | null {
    for (const [hero, item] of Object.entries(this.state.gear)) if (item === id && hero in HEROES) return hero as HeroId;
    return null;
  }

  /** Gắn món cho tướng. Món đang ở tướng khác thì chuyển sang; tướng đang có món khác thì món đó được tháo ra. */
  equip(id: ItemId, hero: HeroId): boolean {
    if (!this.stars(id) || !(hero in HEROES)) return false;
    const g = this.state.gear;
    for (const h of Object.keys(g)) if (g[h] === id) delete g[h];
    g[hero] = id;
    bus.emit('equipment:changed');
    return true;
  }

  unequip(hero: HeroId): void {
    if (!this.state.gear[hero]) return;
    delete this.state.gear[hero];
    bus.emit('equipment:changed');
  }

  /** Trang bị mang vào trận của các tướng trong đội. */
  specsFor(team: readonly HeroId[]): ItemSpec[] {
    return team.flatMap((owner) => {
      const id = this.itemOf(owner);
      return id ? [{ id, stars: this.stars(id), owner }] : [];
    });
  }

  pityLeft(): number {
    return ITEM_PITY - Math.min(ITEM_PITY - 1, this.state.sinceLegendary);
  }

  costOf(currency: ItemBannerCurrency, count: 1 | 10): Partial<Resources> {
    return { [currency]: ITEM_PULL_COST * count };
  }

  canPull(currency: ItemBannerCurrency, count: 1 | 10): boolean {
    return this.resources.canAfford(this.costOf(currency, count));
  }

  /** Quay 1 hoặc 10 lượt. Mười lượt chắc chắn có ít nhất một món Sử thi. Trả về null nếu không đủ tài nguyên. */
  pull(currency: ItemBannerCurrency, count: 1 | 10): ItemPull[] | null {
    if (!this.resources.spend(this.costOf(currency, count))) return null;
    const s = this.state;
    let since = s.sinceLegendary;
    const rarities = Array.from({ length: count }, () => {
      const r = since + 1 >= ITEM_PITY ? 4 : rollItemRarity(this.rng);
      since = r === 4 ? 0 : since + 1;
      return r;
    });
    if (count >= 10 && !rarities.some((r) => r >= 3)) rarities[count - 1] = 3;
    s.sinceLegendary = since;
    s.total += count;
    const out = rarities.map((r) => this.grant(r, currency));
    bus.emit('equipment:changed');
    return out;
  }

  private grant(rarity: 1 | 2 | 3 | 4, currency: ItemBannerCurrency): ItemPull {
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
    const pool = ITEM_IDS.filter((id) => ITEMS[id].rarity === rarity);
    const id = pool[Math.floor(rng() * pool.length)] ?? pool[0];
    const had = this.stars(id);
    if (had >= ITEM_MAX_STARS) {
      this.resources.add(ITEM_MAXED_REFUND);
      return { rarity, kind: 'item', id, isNew: false, stars: had, refund: { ...ITEM_MAXED_REFUND } };
    }
    this.state.owned[id] = had + 1;
    return { rarity, kind: 'item', id, isNew: !had, stars: had + 1 };
  }
}
