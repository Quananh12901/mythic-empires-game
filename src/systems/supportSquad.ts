/**
 * Hộ tướng trong trận: logic thuần, không import Phaser. Mỗi trận (`BattleSim`, `DefenseSim`) giữ một `SupportSquad`
 * và cung cấp một `SupportWorld` để đọc vị trí và gây hiệu ứng lên đơn vị của trận đó.
 */
import { applyMark, type CounterMarks } from '../config/counters';
import { SUPPORT_HEROES, supportPower, type SupportId } from '../config/supportHeroes';

export interface SupportSpec {
  id: SupportId;
  stars: number;
}

export interface SupportUnitLike extends CounterMarks {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface SupportWorld<U extends SupportUnitLike> {
  /** Chủ tướng phe ta còn sống: vị trí và công. null thì Hộ tướng chờ. */
  anchor(): { x: number; y: number; atk: number } | null;
  /** Đối thủ còn sống trên sân. */
  foes(): readonly U[];
  /** Phe ta (có cả Chủ tướng) để hồi máu. */
  friends(): readonly U[];
  isShiki(u: U): boolean;
  isBoss(u: U): boolean;
  /** Gây sát thương thô (trước giáp), trả về sát thương thật. */
  hurt(u: U, raw: number): number;
  /** Choáng tới mốc `until`. */
  stun(u: U, until: number): void;
  /** Hồi `amount` máu (trận tự nhân hệ số Trọng thương), trả về lượng hồi thật. */
  heal(u: U, amount: number): number;
}

export interface SupportCast {
  support: SupportId;
  x: number;
  y: number;
  targets: { id: number; x: number; y: number; amount: number }[];
}

export interface SupportStatus {
  id: SupportId;
  stars: number;
  /** Còn chừng này ms nữa thì tung (0 là sẵn sàng). */
  readyIn: number;
  cooldownMs: number;
}

/** Khoảng cách sàn, chiều sâu nhân 1,3 như chiêu Phó tướng. */
const reachOf = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3);

export class SupportSquad {
  private readonly members: { id: SupportId; stars: number; readyAt: number; cdMs: number; mult: number }[];

  constructor(specs: readonly SupportSpec[], startAt = 0) {
    this.members = specs
      .filter((s, i, all) => SUPPORT_HEROES[s.id] && all.findIndex((o) => o.id === s.id) === i)
      .map((s) => {
        const def = SUPPORT_HEROES[s.id];
        const p = supportPower(s.stars);
        return { id: s.id, stars: s.stars, readyAt: startAt + def.skill.firstMs, cdMs: Math.round(def.skill.cooldownMs * p.cdMult), mult: p.mult };
      });
  }

  get size(): number {
    return this.members.length;
  }

  status(now: number): SupportStatus[] {
    return this.members.map((m) => ({ id: m.id, stars: m.stars, readyIn: Math.max(0, m.readyAt - now), cooldownMs: m.cdMs }));
  }

  /** Chạy mỗi bước mô phỏng. Trả về các chiêu vừa tung để trận phát sự kiện cho phần vẽ. */
  tick<U extends SupportUnitLike>(now: number, world: SupportWorld<U>): SupportCast[] {
    if (!this.members.length) return [];
    const anchor = world.anchor();
    if (!anchor) return [];
    const out: SupportCast[] = [];
    for (const m of this.members) {
      if (now < m.readyAt) continue;
      const cast = this.cast(m, anchor, now, world);
      // Không có ai trong tầm thì giữ chiêu, thử lại sau một nhịp ngắn.
      if (!cast) {
        m.readyAt = now + 250;
        continue;
      }
      m.readyAt = now + m.cdMs;
      out.push(cast);
    }
    return out;
  }

  private cast<U extends SupportUnitLike>(
    m: { id: SupportId; mult: number },
    anchor: { x: number; y: number; atk: number },
    now: number,
    world: SupportWorld<U>,
  ): SupportCast | null {
    const sk = SUPPORT_HEROES[m.id].skill;
    if (sk.effect === 'heal') {
      const hurt = world.friends().filter((u) => u.alive && u.hp < u.maxHp && reachOf(u, anchor) <= sk.radius);
      if (!hurt.length) return null;
      const picks = [...hurt].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, sk.maxTargets);
      const targets = picks.map((u) => ({ id: u.id, x: u.x, y: u.y, amount: world.heal(u, Math.round(u.maxHp * (sk.healPct ?? 0) * m.mult)) }));
      return { support: m.id, x: anchor.x, y: anchor.y, targets };
    }
    const inRange = world.foes().filter((u) => u.alive && reachOf(u, anchor) <= sk.radius);
    if (!inRange.length) return null;
    const score = (u: U) => {
      let s = -reachOf(u, anchor);
      if (sk.shikiFirst && world.isShiki(u)) s += 10_000;
      if (sk.toughFirst) s += u.maxHp;
      return s;
    };
    const picks = [...inRange].sort((a, b) => score(b) - score(a)).slice(0, sk.maxTargets);
    const targets = picks.map((u) => {
      // Hiệu ứng gắn trước sát thương, để Trừ tà nhân đôi ngay nhát này.
      if (sk.grievousMs) applyMark(u, 'grievous', now + Math.round(sk.grievousMs * m.mult));
      if (sk.exorciseMs) applyMark(u, 'exorcise', now + Math.round(sk.exorciseMs * m.mult));
      if (sk.stunMs && !world.isBoss(u)) world.stun(u, now + sk.stunMs);
      const amount = sk.dmgMult > 0 ? world.hurt(u, anchor.atk * sk.dmgMult * m.mult) : 0;
      return { id: u.id, x: u.x, y: u.y, amount };
    });
    return { support: m.id, x: anchor.x, y: anchor.y, targets };
  }
}
