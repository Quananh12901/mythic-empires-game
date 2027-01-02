/**
 * Trí Chiến: trận đánh theo lượt trên sân Đấu trường.
 *
 * Mô phỏng vẫn chạy bình thường nên hai bên thở, đi và ra chiêu bằng đúng động tác của mình. Khác ở hai chỗ:
 * ai được cử động do lượt quyết định, và máu chỉ trừ theo con số mà luật (`rules.ts`) đã tính cho câu trả lời.
 * Đòn của chiêu lấy dần từ con số đó, phần còn lại dồn vào Trí Lực Nhất Kích ở cuối lượt.
 */
import { FOREST_UNITS, forestIdOf, type ForestSkillDef } from '../../config/forest';
import type { Hand } from '../../heroes/combo';
import type { BattleSim } from '../BattleSim';
import { impactOf } from '../HitFeel';
import * as combat from '../arena/combat';
import * as enemies from '../arena/enemies';
import * as movement from '../arena/movement';
import type { AnyHitKind, Unit } from '../arena/types';
import * as diephamArena from '../heroes/diepham/arena';
import { arenaKitOf } from '../heroes/arenaKit';
import { witsMove, type WitsMove } from './moves';
import type { WitsTier } from './rules';

/** Đang chờ câu trả lời, lượt của tướng, hoặc lượt của boss. */
export type WitsPhase = 'wait' | 'hero' | 'foe';

/** Chỗ đứng của hai bên: đủ gần để cả hai nằm gọn trong khung hình điện thoại. */
export const WITS_SPOTS = { left: 446, right: 752, y: 472 } as const;

/** Sát thương theo thời gian (cháy, chảy máu, ánh trăng): không nằm trong lượt nào nên bỏ qua. */
const DOT: ReadonlySet<AnyHitKind> = new Set(['lubuBurn', 'moonDot', 'shikiBleed', 'nhatthucHalo']);
/** Phần sát thương của lượt để dành cho Trí Lực Nhất Kích. */
const FINISH_SHARE = 0.42;
/** Lượt dài nhất (ms): quá mốc này thì chốt đòn luôn dù chiêu chưa ra được. */
const HERO_LIMIT = 7000;
const FOE_LIMIT = 4600;
const CHARGE_MS = 320;
/** Từ mức này trở lên, tướng đánh thường tiếp trong lúc chờ (xem `WitsMove.tail`). */
const LONG_TAIL = 1500;
/** Trong lượt, hai bên đi nhanh hơn trận thường để người chơi không phải chờ. */
const RUSH = { hero: 1.6, foe: 2.4, back: 1.9 } as const;

/** Đòn càng nặng thì lấy càng nhiều từ phần đang có. */
function bite(kind: AnyHitKind): number {
  const im = impactOf(kind);
  return im.stop >= 80 ? 0.75 : im.stop > 0 ? 0.5 : 0.26;
}

export class WitsDuel {
  phase: WitsPhase = 'wait';
  readonly foe: Unit;
  private step: 'act' | 'charge' | 'rest' = 'rest';
  /** Mốc của bước kế tiếp, và mốc bắt đầu lượt. */
  private at = 0;
  private began = 0;
  /** Sát thương của lượt chưa gây ra. */
  private pool = 0;
  private saved = 0;
  private move: WitsMove | null = null;
  private cast = false;
  private castEnd = 0;
  /** Boss: chiêu của lượt, số cú còn lại, và lượt này bị Khiên Tri Thức đỡ. */
  private skill: ForestSkillDef | null = null;
  private blows = 0;
  private blocked = false;
  private heal = 0;
  private foeTurns = 0;
  /** Máu thật của hai bên. Cuối mỗi nhịp ghi đè lên đơn vị, nên hồi máu hay hút máu trong chiêu không làm lệch luật. */
  private life: { hero: number; foe: number };

  constructor(private sim: BattleSim) {
    this.foe = sim.enemies()[0];
    this.life = { hero: sim.player.hero.hp, foe: this.foe.hp };
  }

  private get hero(): Unit {
    return this.sim.player.hero;
  }

  /** Đầu lượt của tướng, chiêu của lượt chưa ra: lúc Kael đủ Long Huyết được hóa rồng. */
  get opening(): boolean {
    return this.phase === 'hero' && this.step === 'act' && !this.cast;
  }

  /** Lượt của tướng: gây `share` phần máu tối đa của boss bằng chiêu bậc `tier`. */
  heroTurn(share: number, tier: WitsTier): void {
    const { sim, hero } = this;
    if (sim.ended || this.phase !== 'wait') return;
    this.begin('hero', Math.max(1, Math.ceil(this.foe.maxHp * share)));
    this.saved = Math.round(this.pool * FINISH_SHARE);
    this.move = witsMove(sim.player.heroId, tier);
    const cd = hero.cooldowns;
    for (const k of Object.keys(cd) as (keyof typeof cd)[]) cd[k] = 0;
    // Biến Hóa và Cân Đẩu Vân tự ra khi hết hồi chiêu: chỉ để mở ở bậc dùng chúng.
    if (!this.move.kinds.includes('spin')) cd.spin = cd.cloud = sim.time + 1e6;
    hero.energy = 100;
    hero.nextAttack = sim.time + 700;
  }

  /** Lượt của boss: tướng mất `share` phần máu tối đa, trừ khi `blocked`. Xong lượt boss hồi `heal` phần máu. */
  foeTurn(share: number, blocked: boolean, heal = 0): void {
    const { sim, foe } = this;
    if (sim.ended || this.phase !== 'wait') return;
    this.begin('foe', blocked ? 0 : Math.max(1, Math.ceil(this.hero.maxHp * share)));
    this.blocked = blocked;
    this.heal = Math.round(foe.maxHp * heal);
    this.skill = this.pickSkill();
    this.blows = this.skill ? 1 : 2;
    foe.nextAttack = sim.time;
    // Đứt chuỗi thì trở lại hình người.
    diephamArena.endSaint(sim);
    arenaKitOf(sim.player.heroId).onEnd?.(sim, this.hero);
  }

  private begin(phase: 'hero' | 'foe', pool: number): void {
    this.phase = phase;
    this.step = 'act';
    this.pool = pool;
    this.saved = 0;
    this.cast = false;
    this.castEnd = 0;
    this.blocked = false;
    this.heal = 0;
    this.began = this.sim.time;
  }

  /** Chiêu của boss lần lượt theo danh sách. Bỏ chiêu gọi quái, và chiêu nổi giận khi máu còn nhiều. */
  private pickSkill(): ForestSkillDef | null {
    const fid = forestIdOf(this.foe.look);
    const left = this.life.foe / this.foe.maxHp;
    const list = fid ? FOREST_UNITS[fid].skills.filter((s) => !s.summon && (!s.belowHp || left <= s.belowHp)) : [];
    return list.length ? list[this.foeTurns++ % list.length] : null;
  }

  /** Đầu mỗi nhịp: bấm chiêu, và chuyển bước khi động tác xong. */
  tick(): void {
    const { sim, hero } = this;
    if (this.phase === 'wait') return;
    const t = sim.time;
    if (this.step === 'act') {
      const mine = this.phase === 'hero';
      const doer = mine ? hero : this.foe;
      const doing = !!doer.action && (mine ? this.move!.kinds.includes(doer.action.kind) : doer.action.kind !== 'spawn');
      if (doing) {
        this.cast = true;
        this.castEnd = doer.action!.end;
      } else if (mine && !this.cast) this.move!.press(sim, sim.dist(hero, this.foe));
      const tail = mine ? this.move!.tail : 260;
      const over = this.cast && !doing && t >= this.castEnd + tail && (mine || this.skill !== null || this.blows <= 0);
      if (over || t >= this.began + (mine ? HERO_LIMIT : FOE_LIMIT)) {
        if (mine) this.charge();
        else this.land();
      }
    } else if (t >= this.at) {
      if (this.step === 'charge') this.strike();
      else this.close();
    }
  }

  /**
   * Đơn vị đang rảnh tay thì làm gì trong nhịp này. Trả true nếu đã lo xong, false thì mô phỏng xử lý như trận thường
   * (tướng và phân thân trong lượt của tướng: tự áp sát rồi đánh).
   */
  hold(u: Unit, dt: number): boolean {
    const { sim, hero, foe } = this;
    if (this.phase === 'hero' && this.step === 'act' && u.team === 'hero') {
      // Chiêu xong thì đứng chờ chốt đòn. Chỉ đánh tiếp cùng phân thân hoặc thức thần, vì chúng cần thêm thời gian.
      if (u !== hero) return false;
      if (!this.cast) {
        // Ngộ Không tự cưỡi mây lao tới (móc `approach`), các tướng khác chạy bộ.
        if (this.move!.kinds.includes('spin') || sim.dist(u, foe) <= sim.reachTo(u, foe) - 4) return false;
        movement.moveToward(sim, u, foe, dt * RUSH.hero);
        return true;
      }
      if (this.move!.tail >= LONG_TAIL) return false;
      sim.setMoving(u, false);
      sim.face(u, foe.x - u.x, 1);
      return true;
    }
    if (this.phase === 'foe' && this.step === 'act' && u === foe && this.driveFoe(dt)) return true;
    const other = u === foe ? hero : foe;
    const spot = this.spotOf(u);
    if (Math.hypot(spot.x - u.x, spot.y - u.y) > 7) {
      movement.moveTo(sim, u, spot.x, spot.y, other, dt * RUSH.back);
      return true;
    }
    sim.setMoving(u, false);
    sim.face(u, other.x - u.x, 1);
    return true;
  }

  /**
   * Chỗ đứng chờ. Chiêu lướt có thể đưa tướng sang bên kia boss: ai đang ở bên nào thì về chỗ bên đó, không đi
   * xuyên qua nhau. Phân thân xếp hàng sau lưng tướng, nếu để chúng đứng cạnh boss thì chúng đẩy boss trôi đi.
   */
  private spotOf(u: Unit): { x: number; y: number } {
    const { hero, foe } = this;
    const heroLeft = hero.x <= foe.x;
    if (u === foe) return { x: heroLeft ? WITS_SPOTS.right : WITS_SPOTS.left, y: WITS_SPOTS.y };
    const x = heroLeft ? WITS_SPOTS.left : WITS_SPOTS.right;
    if (u === hero) return { x, y: WITS_SPOTS.y };
    const i = this.sim.units.filter((w) => w.alive && w.team === 'hero' && w !== hero && !w.shiki).indexOf(u);
    return { x: x + (heroLeft ? -1 : 1) * (78 + 30 * (i % 3)), y: WITS_SPOTS.y + [-46, 44, -4][i % 3] };
  }

  /** Boss trong lượt của nó: vào đúng khoảng cách của chiêu rồi tung, hoặc áp sát đấm hai cú. */
  private driveFoe(dt: number): boolean {
    const { sim, hero, foe } = this;
    const sk = this.skill;
    if (sk ? this.cast : this.blows <= 0) return false;
    const dx = Math.abs(hero.x - foe.x);
    const dy = Math.abs(hero.y - foe.y);
    const near = !sk
      ? dx <= sim.reachTo(foe, hero) + 8 && dy <= 30
      : sk.place === 'front'
        ? dx <= sim.reach(foe) + 60 && dy <= 50
        : sk.place === 'self'
          ? Math.hypot(dx, dy * 2) <= sk.radius * 0.85
          : true;
    if (!near) {
      movement.moveToward(sim, foe, hero, dt * RUSH.foe);
      return true;
    }
    sim.setMoving(foe, false);
    sim.face(foe, hero.x - foe.x, 1);
    if (sk) enemies.castSkill(sim, foe, sk, hero);
    else if (sim.time >= foe.nextAttack) {
      enemies.enemyPunch(sim, foe, hero);
      foe.nextAttack = foe.action!.end + 140;
      // Cú đấm trượt vẫn tính là đã đấm, để lượt không kéo dài mãi.
      this.blows--;
    }
    return true;
  }

  /** Mọi đòn trong trận đi qua đây thay cho phép tính sát thương thường. */
  hit(att: Unit, tgt: Unit, kind: AnyHitKind, hand?: Hand, index?: number, lingering = false): void {
    const { sim, hero, foe } = this;
    if (lingering || DOT.has(kind) || !att.alive || !tgt.alive || this.step !== 'act') return;
    let damage = 0;
    if (this.phase === 'hero' && tgt === foe && att.team === 'hero') {
      damage = Math.round((this.pool - this.saved) * bite(kind));
      if (damage < 1) return;
      this.life.foe = Math.max(1, this.life.foe - damage);
      hero.dealt += damage;
      hero.hitsLanded++;
      if (att === hero) arenaKitOf(sim.player.heroId).onWitsHit?.(sim, hero, kind);
    } else if (this.phase === 'foe' && tgt === hero && att === foe) {
      if (this.blocked) {
        sim.emit({ type: 'wits', t: sim.time, fx: 'shield', unit: hero.id, target: foe.id, amount: 0 });
        return;
      }
      damage = this.skill ? this.pool : Math.ceil(this.pool / (this.blows + 1));
      if (damage < 1) return;
      this.life.hero -= damage;
    } else return;
    this.pool -= damage;
    tgt.hurtAt = sim.time;
    const killed = tgt === hero && this.life.hero <= 0;
    sim.emit({ type: 'hit', t: sim.time, attacker: att.id, target: tgt.id, damage, absorbed: 0, heal: 0, kind, hand, index, killed });
    if (killed) this.fall(hero);
  }

  private charge(): void {
    this.step = 'charge';
    this.at = this.sim.time + CHARGE_MS;
    this.sim.emit({ type: 'wits', t: this.sim.time, fx: 'charge', unit: this.hero.id, target: this.foe.id, amount: 0 });
  }

  /** Trí Lực Nhất Kích: gây nốt phần còn lại của lượt. Chỉ đòn này hạ được boss. */
  private strike(): void {
    const { sim, hero, foe } = this;
    const amount = this.pool;
    this.pool = 0;
    this.life.foe -= amount;
    hero.dealt += amount;
    hero.hitsLanded++;
    foe.hurtAt = sim.time;
    this.rest(720);
    sim.emit({ type: 'wits', t: sim.time, fx: 'strike', unit: hero.id, target: foe.id, amount });
    if (this.life.foe <= 0) {
      this.fall(foe);
      // Pharaoh đứng dậy: chờ nó dậy xong mới hỏi tiếp.
      if (foe.alive) this.rest(2700);
    }
  }

  /** Hết lượt boss: phần chưa trúng (chiêu đánh hụt) vẫn tính, rồi boss hồi máu nếu có. */
  private land(): void {
    const { sim, hero, foe } = this;
    if (this.pool > 0) {
      this.skill = null;
      this.blows = 0;
      this.hit(foe, hero, 'enemy');
      if (sim.ended) return;
    }
    if (this.heal > 0 && foe.alive) {
      const got = Math.min(foe.maxHp - this.life.foe, this.heal);
      this.life.foe += got;
      if (got > 0) sim.emit({ type: 'wits', t: sim.time, fx: 'heal', unit: foe.id, target: foe.id, amount: got });
    }
    this.rest(this.heal > 0 ? 700 : 380);
  }

  private rest(ms: number): void {
    this.step = 'rest';
    this.at = this.sim.time + ms;
  }

  private close(): void {
    this.phase = 'wait';
    // Choáng, trói chân, cháy… của lượt trước không theo sang lượt sau.
    for (const u of [this.hero, this.foe]) u.stunnedUntil = u.rootedUntil = u.slowedUntil = u.burnUntil = u.bleedUntil = 0;
  }

  /** Bên hết máu gục xuống. Tướng hoặc boss có phép đứng dậy thì sống tiếp với số máu mới. */
  private fall(u: Unit): void {
    u.hp = 0;
    combat.kill(this.sim, u);
    if (u === this.foe) this.life.foe = Math.max(0, u.hp);
    else this.life.hero = Math.max(0, u.hp);
  }

  /** Cuối mỗi nhịp: trả máu, khiên và năng lượng về đúng luật. */
  settle(): void {
    const { hero, foe } = this;
    if (hero.alive) hero.hp = Math.min(hero.maxHp, this.life.hero);
    if (foe.alive) foe.hp = Math.min(foe.maxHp, this.life.foe);
    hero.shield = foe.shield = 0;
    hero.energy = 100;
  }
}
