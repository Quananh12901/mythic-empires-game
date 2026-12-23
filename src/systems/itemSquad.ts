/**
 * Trang bị đặc biệt trong trận: logic thuần, không import Phaser. Mỗi trận (`BattleSim`, `DefenseSim`) giữ một `ItemSquad`
 * và cung cấp một `ItemWorld` để đọc vị trí và gây hiệu ứng lên đơn vị của trận đó.
 *
 * - Trang bị của Chủ tướng: chỉ dùng khi người chơi bấm (`trigger`), hoặc tự dùng khi trận bật tự động.
 * - Trang bị của Phó tướng: hồi xong là tự dùng.
 */
import { addWard, applyMark, type CounterMarks } from '../config/counters';
import { ITEM_FIRST_MS, ITEMS, itemPower, itemSide, type ItemId } from '../config/equipment';
import type { HeroId } from '../config/heroes';

export interface ItemSpec {
  id: ItemId;
  stars: number;
  /** Tướng mang trang bị. */
  owner: HeroId;
}

export interface ItemUnitLike extends CounterMarks {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface ItemHolder<U> {
  unit: U;
  atk: number;
  /** Tướng mang là Chủ tướng (người chơi điều khiển). */
  lead: boolean;
}

export interface ItemWorld<U extends ItemUnitLike> {
  /** Tướng mang trang bị còn sống trên sân, null nếu không có hoặc đã gục. */
  holder(owner: HeroId): ItemHolder<U> | null;
  /** Đối thủ còn sống trên sân. */
  foes(): readonly U[];
  /** Phe ta còn sống (có cả tướng) để hồi máu, tăng sức, phủ khiên. */
  friends(): readonly U[];
  isShiki(u: U): boolean;
  isBoss(u: U): boolean;
  /** Gây sát thương thô (trước giáp), trả về sát thương thật. */
  hurt(u: U, raw: number): number;
  stun(u: U, until: number): void;
  slow(u: U, until: number): void;
  /** Hồi `amount` máu (trận tự nhân hệ số Trọng thương), trả về lượng hồi thật. */
  heal(u: U, amount: number): number;
  /** Hồi sinh đồng đội vừa gục với `pct` máu, trả về đơn vị vừa đứng dậy hoặc null. */
  revive(pct: number): { id: number; x: number; y: number; amount: number } | null;
  /** Trang bị của Chủ tướng tự dùng (trận đang bật tự động). */
  auto: boolean;
}

export interface ItemCast {
  item: ItemId;
  owner: HeroId;
  x: number;
  y: number;
  targets: { id: number; x: number; y: number; amount: number }[];
}

export interface ItemStatus {
  id: ItemId;
  owner: HeroId;
  stars: number;
  /** Còn chừng này ms nữa thì dùng được (0 là sẵn sàng). */
  readyIn: number;
  cooldownMs: number;
  /** Đang chờ dùng (đã bấm, chưa có mục tiêu). */
  pending: boolean;
}

/** Bấm mà chưa có mục tiêu thì giữ lệnh chừng này rồi bỏ. */
const PENDING_MS = 2000;

const reachOf = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);

interface Member {
  id: ItemId;
  stars: number;
  owner: HeroId;
  readyAt: number;
  cdMs: number;
  mult: number;
  pendingUntil: number;
}

export class ItemSquad {
  private readonly members: Member[];

  constructor(specs: readonly ItemSpec[], startAt = 0) {
    const seen = new Set<string>();
    this.members = [];
    for (const s of specs) {
      // Mỗi món một tướng, mỗi tướng một món.
      if (!ITEMS[s.id] || seen.has(s.id) || seen.has(`h:${s.owner}`)) continue;
      seen.add(s.id);
      seen.add(`h:${s.owner}`);
      const p = itemPower(s.stars);
      this.members.push({
        id: s.id,
        stars: s.stars,
        owner: s.owner,
        readyAt: startAt + ITEM_FIRST_MS,
        cdMs: Math.round(ITEMS[s.id].cooldownMs * p.cdMult),
        mult: p.mult,
        pendingUntil: -1,
      });
    }
  }

  get size(): number {
    return this.members.length;
  }

  /** Lùi mọi mốc hồi chiêu thêm `ms`: thời gian đứng xem trước trận không tính. */
  delay(ms: number): void {
    for (const m of this.members) m.readyAt += ms;
  }

  status(now: number): ItemStatus[] {
    return this.members.map((m) => ({ id: m.id, owner: m.owner, stars: m.stars, readyIn: Math.max(0, m.readyAt - now), cooldownMs: m.cdMs, pending: m.pendingUntil > now }));
  }

  /** Trang bị của tướng `owner` (nếu có). */
  of(owner: HeroId): ItemStatus | null {
    const m = this.members.find((x) => x.owner === owner);
    return m ? { id: m.id, owner: m.owner, stars: m.stars, readyIn: 0, cooldownMs: m.cdMs, pending: false } : null;
  }

  /** Người chơi bấm dùng trang bị của tướng `owner`. */
  trigger(owner: HeroId, now: number): { ok: true } | { ok: false; reason: string } {
    const m = this.members.find((x) => x.owner === owner);
    if (!m) return { ok: false, reason: 'Tướng này chưa gắn trang bị' };
    if (now < m.readyAt) return { ok: false, reason: `Hồi chiêu ${Math.ceil((m.readyAt - now) / 1000)} giây` };
    m.pendingUntil = now + PENDING_MS;
    return { ok: true };
  }

  /** Chạy mỗi bước mô phỏng. Trả về các lần dùng để trận phát sự kiện cho phần vẽ. */
  tick<U extends ItemUnitLike>(now: number, world: ItemWorld<U>): ItemCast[] {
    const out: ItemCast[] = [];
    for (const m of this.members) {
      if (now < m.readyAt) continue;
      const holder = world.holder(m.owner);
      if (!holder) continue;
      if (holder.lead && !world.auto && m.pendingUntil <= now) continue;
      const cast = this.cast(m, holder, now, world);
      if (!cast) continue;
      m.readyAt = now + m.cdMs;
      m.pendingUntil = -1;
      out.push(cast);
    }
    return out;
  }

  private cast<U extends ItemUnitLike>(m: Member, holder: ItemHolder<U>, now: number, world: ItemWorld<U>): ItemCast | null {
    const def = ITEMS[m.id];
    const at = holder.unit;
    const base = { item: m.id, owner: m.owner, x: at.x, y: at.y };
    const side = itemSide(def.effect);
    if (side === 'revive') {
      const r = world.revive(def.pct ?? 0.4);
      return r ? { ...base, targets: [r] } : null;
    }
    if (side === 'friend') {
      const near = world.friends().filter((u) => u.alive && reachOf(u, at) <= def.radius);
      if (!near.length) return null;
      if (def.effect === 'heal') {
        const lowest = Math.min(...near.map((u) => u.hp / u.maxHp));
        if (lowest >= (def.belowHp ?? 1)) return null;
        const picks = [...near].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, def.maxTargets);
        return { ...base, targets: picks.map((u) => ({ id: u.id, x: u.x, y: u.y, amount: world.heal(u, Math.round(u.maxHp * (def.pct ?? 0) * m.mult)) })) };
      }
      // Tăng sức và khiên chỉ dùng khi đang giao chiến.
      if (!world.foes().some((f) => f.alive && reachOf(f, at) <= def.radius * 1.5)) return null;
      const picks = [...near].sort((a, b) => reachOf(a, at) - reachOf(b, at)).slice(0, def.maxTargets);
      const targets = picks.map((u) => {
        if (def.effect === 'rally') {
          applyMark(u, 'rally', now + def.durationMs);
          return { id: u.id, x: u.x, y: u.y, amount: 0 };
        }
        const amount = Math.round(u.maxHp * (def.pct ?? 0) * m.mult);
        addWard(u, amount, now + def.durationMs, now);
        return { id: u.id, x: u.x, y: u.y, amount };
      });
      return { ...base, targets };
    }
    const inRange = world.foes().filter((u) => u.alive && reachOf(u, at) <= def.radius);
    if (!inRange.length) return null;
    const score = (u: U) => {
      let s = -reachOf(u, at);
      if (def.shikiFirst && world.isShiki(u)) s += 100_000;
      if (def.toughFirst) s += u.maxHp;
      return s;
    };
    const picks = [...inRange].sort((a, b) => score(b) - score(a)).slice(0, def.maxTargets);
    const until = now + def.durationMs;
    const targets = picks.map((u) => {
      // Hiệu ứng gắn trước sát thương, để Trừ tà và Phá giáp có tác dụng ngay nhát này.
      if (def.effect === 'grievous' || def.effect === 'exorcise' || def.effect === 'sunder' || def.effect === 'silence') applyMark(u, def.effect, until);
      if (def.effect === 'stun' && !world.isBoss(u)) world.stun(u, until);
      if (def.effect === 'slow') world.slow(u, until);
      const amount = def.dmgMult > 0 ? world.hurt(u, holder.atk * def.dmgMult * m.mult) : 0;
      return { id: u.id, x: u.x, y: u.y, amount };
    });
    return { ...base, targets };
  }
}
