/** Kael ở Đấu trường: Bách Liệt Quyền, Thiên Long, Dã Long Huyết, Bá Long Trảo Quyền, Cuồng Long Loạn Vũ. Bão Quyền, lúc hóa rồng, Long Thần Truy Kích và Pháp Tướng Quyền ở arenaForm.ts. */
import type { BattleSim } from '../../BattleSim';
import * as enemies from '../../arena/enemies';
import * as combat from '../../arena/combat';
import { avatarSkill, finishes } from '../../../config/allyKit';
import { defFactor } from '../../../config/counters';
import { SKILL_TUNING } from '../../../config/heroes';
import { feedBlood, flurryHits, flurryOf, flurryPrey, flurrySlide, isBloodFull, KAEL, moveBlood, type FlurryField } from '../../../config/kael';
import { COMBO, type Hand } from '../../../heroes/combo';
import { rampageBeats } from '../../../heroes/dragonMoves';
import { ATTACK_DY, type Unit, type UnitAction } from '../../arena/types';
import { cue, fitX, fitY } from '../arenaCast';
import type { ArenaHeroKit } from '../arenaKit';
import { asks, fed, keep, revert } from './arenaForm';

const edgeTo = (sim: BattleSim, h: Unit, e: Unit): number => sim.dist(h, e) - sim.bodyExtra(h, e);
const stuck = (sim: BattleSim, h: Unit): boolean => sim.time < h.rootedUntil && !h.frenzy;
/** Long Huyết đầy, sắp hóa rồng hoặc đang gầm: chiêu 1 chờ một chút để ra luôn chiêu của rồng. */
const turning = (sim: BattleSim, h: Unit): boolean => !h.dragon && isBloodFull(h) && sim.can(h.level, 'longhoa') && (!asks(sim, h) || !!h.wake);

/** Đã bấm chiêu 1 và có địch trong `call`: ra chiêu ngay, kể cả đang lái tướng hay đang dở cú đánh thường. Bị choáng hoặc địch ở quá xa thì giữ lệnh. */
function answer(sim: BattleSim, h: Unit): void {
  if (!sim.pending.combo || turning(sim, h) || !sim.canCombo().ok || sim.time < sim.cinematicUntil || (sim.time < h.stunnedUntil && !sim.steadfast(h))) return;
  const c = flurryOf(h.dragon);
  const far = stuck(sim, h) ? c.reach : c.call;
  // Đích đang chọn ở quá xa thì đánh kẻ gần nhất.
  const foe = [sim.nearest(h), ...sim.foes(h).sort((p, q) => edgeTo(sim, h, p) - edgeTo(sim, h, q))].find((e) => e && edgeTo(sim, h, e) <= far);
  if (!foe) return;
  sim.pending.combo = false;
  // Dạng rồng: Cuồng Long Loạn Vũ thay Bách Liệt Quyền, cùng hồi chiêu.
  if (h.dragon) startRampage(sim, h, foe);
  else startCombo(sim, h, foe);
}

/** Mở chiêu 1 mà địch còn ngoài tầm đấm: trượt tới trước cú đầu tiên. */
function closeIn(sim: BattleSim, h: Unit, a: UnitAction, foe: Unit): void {
  const to = stuck(sim, h) ? null : flurrySlide(h, foe, edgeTo(sim, h, foe), sim.dist(h, foe), h.dragon);
  if (!to) return;
  const ms = KAEL.flurry.slideMs;
  a.dash = { fromX: h.x, fromY: h.y, toX: fitX(to.x), toY: fitY(to.y), startOffset: 0, endOffset: ms };
  cue(sim, h, 'kael', 'surge', h, { x: a.dash.toX, y: a.dash.toY }, 0, ms);
  // Tới nơi thì thôi giữ chỗ, để hai thân vẫn tách nhau được như lúc đứng đánh.
  sim.schedule(a.start + ms + 10, a.token, () => (a.dash = undefined));
}

export function startCombo(sim: BattleSim, h: Unit, target: Unit): void {
  const a = sim.beginAction(h, 'combo', COMBO.duration, target.id);
  sim.comboHitsThisAction = 0;
  closeIn(sim, h, a, target);
  for (const hit of COMBO.hits) {
    sim.schedule(a.start + hit.at, a.token, () => {
      const t = combat.resolveTarget(sim, h, a);
      if (t) {
        combat.dealDamage(sim, h, t, hit.mult, hit.kind, hit.hand, hit.index);
        sim.comboHitsThisAction++;
        sim.maxComboHits = Math.max(sim.maxComboHits, sim.comboHitsThisAction);
      } else {
        sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: hit.kind, index: hit.index });
      }
    });
  }
  // hồi chiêu tính từ lúc chuỗi kết thúc
  h.cooldowns.combo = a.end + SKILL_TUNING.bachliet.cooldown;
  h.nextAttack = a.end + 200;
}

export function startUltimate(sim: BattleSim): void {
  const h = sim.hero;
  const tune = SKILL_TUNING.thienlong;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  h.energy -= tune.cost;
  h.cooldowns.ultimate = sim.time + tune.cooldown;
  const a = sim.beginAction(h, 'ultimate', tune.castTime, target?.id);
  sim.schedule(a.start + tune.hitAt, a.token, () => {
    // rồng vàng lao theo hướng mặt, trúng mọi đối thủ trong dải phía trước, mỗi đối thủ một lần
    for (const e of sim.foes(h)) {
      const dx = (e.x - h.x) * h.facing;
      if (dx > -30 && dx < tune.length && Math.abs(e.y - h.y) < tune.width / 2 + 30) combat.dealDamage(sim, h, e, tune.mult, 'ultimate');
    }
  });
  h.nextAttack = a.end;
}

/** Phần máu đã mất, 0 đến 1 (Dã Long Huyết). */
export function missingHp(u: Unit): number {
  return Math.max(0, Math.min(1, 1 - u.hp / u.maxHp));
}

/** Dã Long Huyết: rồng dưới ngưỡng máu thì Cuồng Bạo, gỡ mọi khống chế đang dính. */
export function updateFrenzy(sim: BattleSim): void {
  const h = sim.hero;
  const on = h.dragon && sim.can(h.level, 'huyetmach') && h.hp / h.maxHp < SKILL_TUNING.dalong.frenzyHp;
  if (on) h.rootedUntil = h.stunnedUntil = 0;
  if (on === h.frenzy) return;
  h.frenzy = on;
  sim.emit({ type: 'dragonFx', t: sim.time, unit: h.id, fx: on ? 'frenzyOn' : 'frenzyOff' });
}

/** Bá Long Trảo Quyền: cú thứ 4 là đấm thẳng tay phải thật nặng, địch thường choáng. */
export function startUppercut(sim: BattleSim, h: Unit, target: Unit): void {
  const tune = SKILL_TUNING.balongtrao;
  const a = sim.beginAction(h, 'basic', tune.duration, target.id, 'R');
  a.variant = 'upper';
  h.nextHand = 'L';
  h.nextAttack = sim.time + tune.duration + 60;
  sim.schedule(a.start + tune.hitAt, a.token, () => {
    const t = combat.resolveTarget(sim, h, a);
    if (!t) {
      sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'cross' });
      return;
    }
    combat.dealDamage(sim, h, t, tune.mult, 'dragonUpper', 'R');
    // Boss nặng quá, không choáng.
    if (t.alive && !enemies.isBoss(t)) t.stunnedUntil = Math.max(t.stunnedUntil, sim.time + tune.airMs);
  });
}

/** Cuồng Long Loạn Vũ: mưa nắm đấm bay về phía một kẻ địch, đồng thời đánh mọi địch quanh thân. Càng đông người ăn đủ đòn càng nặng. */
export function startRampage(sim: BattleSim, h: Unit, target: Unit): void {
  const tune = SKILL_TUNING.cuonglong;
  const c = KAEL.flurry.dragon;
  const floor: FlurryField<Unit> = { flat: 2, bulk: (e) => sim.bodyExtra(h, e) };
  const a = sim.beginAction(h, 'dragonRampage', tune.duration, target.id);
  sim.comboHitsThisAction = 0;
  closeIn(sim, h, a, target);
  let prey: Unit | undefined = target;
  rampageBeats().forEach((beat, i) => {
    const hand: Hand = i % 2 === 0 ? 'L' : 'R';
    sim.schedule(a.start + beat.at - c.flyMs, a.token, () => {
      prey = flurryPrey(h, prey, sim.foes(h), floor);
      if (prey) {
        a.targetId = prey.id;
        sim.face(h, prey.x - h.x, 1);
      }
      cue(sim, h, 'kael', 'fist', h, prey ?? { x: h.x + (h.facing * c.reach) / 2, y: h.y }, i, c.flyMs);
    });
    sim.schedule(a.start + beat.at, a.token, () => {
      const radius = sim.reach(h) * tune.radius;
      const near = (e: Unit): boolean => Math.abs(e.x - h.x) <= radius + sim.bodyExtra(h, e) && Math.abs(e.y - h.y) <= ATTACK_DY * 1.6;
      const hits = flurryHits(h, prey, sim.foes(h), near, floor);
      if (!hits.length) {
        sim.emit({ type: 'whiff', t: sim.time, attacker: h.id, kind: 'flurry', index: i + 1 });
        return;
      }
      const crowd = Math.min(hits.filter((s) => s.share === 1).length, tune.crowdMax);
      const mult = beat.mult * (1 + tune.crowdBonus * Math.max(0, crowd - 1));
      for (const { foe, share } of hits) combat.dealDamage(sim, h, foe, mult * share, 'dragonRampage', hand, i + 1);
      sim.comboHitsThisAction++;
      sim.maxComboHits = Math.max(sim.maxComboHits, sim.comboHitsThisAction);
    });
  });
  h.cooldowns.combo = a.end + tune.cooldown;
  h.nextAttack = a.end + 150;
}

/** Động tác không bị choáng cắt ngang. */
const UNBROKEN: ReadonlySet<string> = new Set(['storm', 'transform', 'dragonChase', 'dragonAvatar']);

/** Các chiêu nhiều đòn, không được Long Mạch Tuần Hoàn tính. */
const FLURRIES: ReadonlySet<string> = new Set(['combo', 'dragonRampage', 'storm', 'dragonChase', 'dragonAvatar']);

/** Kael của máy: người chơi chỉ còn `e` và Pháp Tướng Quyền đủ sức hạ nó. Chưa tới lúc đó thì giữ dạng rồng. */
function canFinish(sim: BattleSim, h: Unit, e: Unit): boolean {
  if (sim.foes(h).length > 1 || sim.allyHeroes.some((a) => a.alive)) return false;
  const t = SKILL_TUNING.longhoa;
  const armour = e.def * (e.dragon ? 1 + t.def : 1) * defFactor(e, sim.time);
  return finishes(avatarSkill(h), (h.atk * (1 + t.dmg) * 100) / (100 + armour), e.hp + e.shield);
}

export const arenaKit: ArenaHeroKit = {
  // Bão Quyền mở đường, tuyệt kỹ khi địch trong tầm, chiêu 1 khi đối thủ ở gần. Là rồng thì không bao giờ bấm thay Pháp Tướng Quyền:
  // chủ game yêu cầu Kael giữ dạng rồng tới khi chính người chơi bấm chiêu đó.
  autoThink(sim, h, d) {
    if (!h.dragon && d <= KAEL.storm.range && sim.canTransform().ok) sim.requestTransform();
    else if (d <= 480 && sim.canUltimate().ok) sim.requestUltimate();
    else if (edgeTo(sim, h, sim.nearest(h)!) <= flurryOf(h.dragon).think && sim.canCombo().ok) sim.requestCombo();
  },
  foeThink(sim, h, near) {
    const e = sim.nearest(h)!;
    const third = h.dragon ? canFinish(sim, h, e) : sim.dist(h, e) <= KAEL.storm.range;
    if (third && sim.canTransform().ok) sim.requestTransform();
    else if (near && sim.canUltimate().ok) sim.requestUltimate();
    else if (edgeTo(sim, h, e) <= flurryOf(h.dragon).think && sim.canCombo().ok) sim.requestCombo();
  },
  tick(sim, h) {
    if (sim.can(h.level, 'longhoa')) keep(sim, h);
    answer(sim, h);
  },
  // Cuồng Bạo thì không bị khống chế. Đang lướt Bão Quyền hay Long Thần Truy Kích, đang hóa rồng, đang tung Pháp Tướng Quyền cũng không ai ngắt được.
  steadfast: (_sim, u) => u.frenzy || UNBROKEN.has(u.action?.kind ?? ''),
  onEnd: revert,
  // Long Mạch Tuần Hoàn: đòn trúng rút ngắn hồi chiêu Bách Liệt và Thiên Long. Các chiêu nhiều đòn không tính, kẻo đánh đông người là hồi xong ngay.
  onHitLanded(sim, ac, att, _tgt, kind) {
    if (sim.canAt(ac, att.level, 'longhoa')) fed(sim, att, kind);
    if (!sim.canAt(ac, att.level, 'longmach')) return;
    if (!FLURRIES.has(att.action?.kind ?? '')) {
      const cut = SKILL_TUNING.longmach.cdCutMs;
      att.cooldowns.combo = Math.max(Math.min(att.cooldowns.combo, sim.time), att.cooldowns.combo - cut);
      att.cooldowns.ultimate = Math.max(Math.min(att.cooldowns.ultimate, sim.time), att.cooldowns.ultimate - cut);
    }
  },
  onWitsHit(sim, att, kind) {
    if (sim.can(att.level, 'longhoa')) fed(sim, att, kind, KAEL.blood.witsFeed);
  },
  onHurt(sim, tc, tgt) {
    if (sim.canAt(tc, tgt.level, 'longhoa')) feedBlood(tgt, 'hurt', sim.time);
  },
  onKill(sim, ac, att) {
    if (sim.canAt(ac, att.level, 'longhoa')) feedBlood(att, 'kill', sim.time);
  },
  // Đổi tướng: Long Huyết và dạng rồng đi theo Kael sang vai mới, nút thứ ba hồi tiếp từ chỗ đang dở.
  onBecameSub(sim, _fromId, _from, to) {
    const h = sim.player.hero;
    moveBlood(h, to);
    if (to.skillCd) to.skillCd[4] = Math.max(sim.time + 1500, sim.heroBank.get('kael')?.cooldowns.dragon ?? 0);
  },
  onBecameCommander: (_sim, _fromId, from, to) => moveBlood(from, to),
};
