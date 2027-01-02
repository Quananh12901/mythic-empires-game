/** Kael trên sân làng: Bách Liệt Quyền, cộng dồn Long Mạch, Thiên Long Phá Giới. Long Huyết, Bão Quyền, Long Thần Truy Kích và Pháp Tướng Quyền ở `defenseForm.ts`. */
import type { DefenseSim } from '../../DefenseSim';
import * as siegeMode from '../../defense/siege';
import * as cmd from '../../defense/commander';
import * as combat from '../../defense/combat';
import { SKILL_TUNING } from '../../../config/heroes';
import { feedBlood, flurryHits, flurryOf, flurryPrey, flurrySlide, isBloodFull, KAEL, moveBlood, sleepDragon, type FlurryField } from '../../../config/kael';
import { COMBO } from '../../../heroes/combo';
import { rampageBeats } from '../../../heroes/dragonMoves';
import type { CommanderSkillCast, DefenseUnit } from '../../defense/types';
import { cue, fitX, fitY, span } from '../defenseCast';
import type { DefenseHeroKit } from '../defenseKit';
import * as form from './defenseForm';

const edgeTo = (sim: DefenseSim, e: DefenseUnit): number => span(sim.commander!, e) - sim.bulkReach(sim.commander!, e);
const stuck = (sim: DefenseSim): boolean => sim.time < (sim.commander!.rootedUntil ?? 0);
/** Long Huyết đầy, sắp hóa rồng hoặc đang gầm: chiêu 1 chờ một chút để ra luôn chiêu của rồng. */
const turning = (sim: DefenseSim): boolean => !sim.cmdState!.dragon && !!sim.cmdState!.wake && isBloodFull(sim.cmdState!) && sim.hasCommanderSkill('longhoa');

/** Đã bấm chiêu 1 và có địch trong `call`: ra chiêu ngay, kể cả đang lái tướng hay đang dở cú đánh thường. Địch ở quá xa thì giữ lệnh. */
function answer(sim: DefenseSim): void {
  const st = sim.cmdState!;
  if (!st.pending.combo || turning(sim) || !sim.canCombo().ok) return;
  const foes = sim.enemies();
  const k = flurryOf(st.dragon);
  const far = stuck(sim) ? k.reach : k.call;
  // Đích đang chọn ở quá xa thì đánh kẻ gần nhất.
  const foe = [foes.find((e) => e.id === sim.focusedTargetId()), combat.nearest(sim.commander!, foes)].find((e) => e && edgeTo(sim, e) <= far);
  if (!foe) return;
  st.pending.combo = false;
  castKaelCombo(sim, foe);
}

/** Mở chiêu 1 mà địch còn ngoài tầm đấm: trượt tới trước cú đầu tiên. */
function closeIn(sim: DefenseSim, cast: CommanderSkillCast, foe: DefenseUnit): void {
  const c = sim.commander!;
  const spot = stuck(sim) ? null : flurrySlide(c, foe, edgeTo(sim, foe), span(c, foe), sim.cmdState!.dragon);
  if (!spot) return;
  const to = { x: fitX(sim, spot.x), y: fitY(sim, spot.y) };
  cue(sim, 'kael', 'surge', c, to, 0, KAEL.flurry.slideMs);
  form.dash(sim, cast, to, KAEL.flurry.slideMs);
}

/** Cuồng Long Loạn Vũ: mưa nắm đấm bay về phía một kẻ địch, đồng thời đánh mọi địch quanh thân. Càng đông người ăn đủ đòn càng nặng. */
function castRampage(sim: DefenseSim, target: DefenseUnit): void {
  const c = sim.commander!;
  const cfg = SKILL_TUNING.cuonglong;
  const { flyMs, reach } = KAEL.flurry.dragon;
  const ground: FlurryField<DefenseUnit> = { flat: 1.25, bulk: (e) => sim.bulkReach(c, e) };
  sim.cmdState!.cooldowns.combo = sim.time + cfg.cooldown;
  const cast = cmd.beginCast(sim, 'rampage', cfg.duration, c.x, c.y);
  closeIn(sim, cast, target);
  let prey: DefenseUnit | undefined = target;
  rampageBeats().forEach((beat, i) => {
    sim.schedule(beat.at - flyMs, cast.token, () => {
      prey = flurryPrey(c, prey, sim.enemies(), ground);
      if (prey) c.facing = prey.x >= c.x ? 1 : -1;
      cue(sim, 'kael', 'fist', c, prey ?? { x: c.x + (c.facing * reach) / 2, y: c.y }, i, flyMs);
    });
    sim.schedule(beat.at, cast.token, () => {
      const near = (e: DefenseUnit): boolean => Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= c.range * 1.75 + sim.bulkReach(c, e);
      const hits = flurryHits(c, prey, sim.enemies(), near, ground);
      const bonus = 1 + Math.min(cfg.crowdMax, hits.filter((s) => s.share === 1).length) * cfg.crowdBonus;
      for (const { foe, share } of hits) cmd.dealHeroDamage(sim, foe, beat.mult * bonus * share);
      cmd.gainEnergy(sim, 2);
    });
  });
}

export function castKaelCombo(sim: DefenseSim, target: DefenseUnit): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  c.facing = target.x >= c.x ? 1 : -1;
  if (st.dragon) return castRampage(sim, target);
  st.cooldowns.combo = sim.time + SKILL_TUNING.bachliet.cooldown;
  const cast = cmd.beginCast(sim, 'combo', COMBO.duration, c.x, c.y);
  closeIn(sim, cast, target);
  for (const h of COMBO.hits) {
    sim.schedule(h.at, cast.token, () => {
      const foes = sim.enemies().filter((e) => Math.abs(e.x - c.x) <= c.range + 65 + sim.bulkReach(c, e) && Math.abs(e.y - c.y) <= 75);
      const primary = combat.nearest(c, foes);
      if (!primary) return;
      const fullBlood = h.kind === 'finisher' && sim.hasCommanderSkill('huyetmach') && st.passiveStacks >= SKILL_TUNING.huyetmach.maxStacks;
      if (h.kind === 'finisher') {
        for (const f of foes) cmd.dealHeroDamage(sim, f, h.mult, { forceCrit: fullBlood });
      } else {
        cmd.dealHeroDamage(sim, primary, h.mult);
      }
      gainKaelStack(sim);
      cmd.gainEnergy(sim, 1.5);
    });
  }
}

export function gainKaelStack(sim: DefenseSim): void {
  const c = sim.commander;
  const st = sim.cmdState;
  if (!c || !st || st.dragon || !sim.hasCommanderSkill('huyetmach')) return;
  const prev = st.passiveStacks;
  st.passiveStacks = Math.min(SKILL_TUNING.huyetmach.maxStacks, st.passiveStacks + 1);
  if (prev < SKILL_TUNING.huyetmach.maxStacks && st.passiveStacks >= SKILL_TUNING.huyetmach.maxStacks) {
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'bloodline', x: c.x, y: c.y });
    // Long Mạch Tuần Hoàn: Huyết Mạch đầy tầng thì Bách Liệt Quyền hồi xong ngay.
    if (sim.hasCommanderSkill('longmach')) st.cooldowns.combo = Math.min(st.cooldowns.combo, sim.time);
  }
}

/** Long Mạch Tuần Hoàn (Kael cấp 81): đòn đánh thường trúng rút ngắn hồi chiêu Bách Liệt Quyền và Thiên Long. */
export function kaelLongMachHit(sim: DefenseSim): void {
  const st = sim.cmdState;
  if (!st || st.heroId !== 'kael' || !sim.hasCommanderSkill('longmach')) return;
  const cut = SKILL_TUNING.longmach.cdCutMs;
  st.cooldowns.combo = Math.max(Math.min(st.cooldowns.combo, sim.time), st.cooldowns.combo - cut);
  st.cooldowns.ultimate = Math.max(Math.min(st.cooldowns.ultimate, sim.time), st.cooldowns.ultimate - cut);
}

export function castKaelUltimate(sim: DefenseSim): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  const cfg = SKILL_TUNING.thienlong;
  st.energy = Math.max(0, st.energy - cfg.cost);
  st.cooldowns.ultimate = sim.time + cfg.cooldown;
  const foe = combat.nearest(c, sim.enemies());
  if (foe) c.facing = foe.x >= c.x ? 1 : -1;
  const cast = cmd.beginCast(sim, 'ultimate', cfg.castTime, c.x, c.y);
  sim.schedule(cfg.hitAt, cast.token, () => {
    const endX = c.x + c.facing * cfg.length;
    sim.events.push({ type: 'heroFx', t: sim.time, fx: 'dragonWave', x: c.x, y: c.y, toX: endX, toY: c.y, facing: c.facing });
    for (const e of sim.enemies()) {
      const forward = (e.x - c.x) * c.facing;
      if (forward >= -30 && forward <= cfg.length && Math.abs(e.y - c.y) <= cfg.width * 0.75) {
        cmd.dealHeroDamage(sim, e, cfg.mult);
      }
    }
    siegeMode.splashEnemyStructures(sim, Math.min(c.x, endX) - 20, Math.max(c.x, endX) + 20, cfg.mult);
  });
}

/** Động tác không bị choáng cắt ngang. */
const UNBROKEN: ReadonlySet<string> = new Set(['storm', 'transform', 'chase', 'avatar']);

export const defenseKit: DefenseHeroKit = {
  quick: ['combo', 'ultimate'],
  ultimate: {
    skillId: 'thienlong',
    cost: (st) => (st.dragon ? SKILL_TUNING.longthan.cost : SKILL_TUNING.thienlong.cost),
    check: (sim, st) => (st.dragon ? form.canChase(sim) : { ok: true }),
    cast: (sim) => (sim.cmdState?.dragon ? form.castChase(sim) : castKaelUltimate(sim)),
  },
  // Nút thứ ba: Bão Quyền ở hình người, Pháp Tướng Quyền khi là rồng. Hóa rồng thì tự động, khi đủ Long Huyết.
  transform: {
    skillId: 'baoquyen',
    check: form.canThird,
    cast: (sim) => (sim.cmdState!.dragon ? form.castAvatar(sim) : form.castStorm(sim)),
  },
  tick(sim, c, st) {
    form.keep(sim, c, st);
    answer(sim);
  },
  steadfast: (_sim, st) => UNBROKEN.has(st.cast?.kind ?? ''),
  afterHit: form.fed,
  onHurt(sim, st) {
    if (sim.hasCommanderSkill('longhoa')) feedBlood(st, 'hurt', sim.time);
  },
  onDown: (sim) => sleepDragon(sim.cmdState!),
  // Huyết Mạch: mỗi tầng cộng công khi chưa hóa rồng.
  atk: (_sim, st, atk) => (!st.dragon && st.passiveStacks > 0 ? atk * (1 + st.passiveStacks * SKILL_TUNING.huyetmach.perStack) : atk),
  basicHit(sim, _st, u) {
    const mult = u.swings % 2 === 1 ? SKILL_TUNING.basic.jabMult : SKILL_TUNING.basic.crossMult;
    gainKaelStack(sim);
    kaelLongMachHit(sim);
    return mult;
  },
  // Bão Quyền mở đường, Thiên Long hoặc Long Thần Truy Kích khi có quái trong tầm, chiêu 1 khi quái ở gần.
  // Là rồng thì không bao giờ bấm thay Pháp Tướng Quyền: chủ game yêu cầu Kael giữ dạng rồng tới khi chính người chơi bấm chiêu đó.
  autoThink(sim, { st, near, dist }) {
    if (!st.dragon && near && dist <= KAEL.storm.range && sim.canTransform().ok) sim.requestTransform();
    else if (dist <= 520 && sim.canUltimate().ok) sim.requestUltimate();
    else if (near && !turning(sim) && edgeTo(sim, near) <= flurryOf(st.dragon).think && sim.requestCombo()) answer(sim);
  },
  // Long Lân Hộ Thể: khiên khi máu thấp (chỉ ở dạng người).
  autoShield(sim, c, st, ratio) {
    if (st.dragon || !sim.hasCommanderSkill('longlan') || ratio > SKILL_TUNING.longlan.hpThreshold) return false;
    cmd.raiseAutoShield(sim, c, st, SKILL_TUNING.longlan);
    return true;
  },
  // Đổi tướng: Long Huyết và dạng rồng đi theo Kael sang vai mới, nút thứ ba hồi tiếp từ chỗ đang dở.
  onBecameSub(sim, _from, to) {
    const st = sim.heroBank.get('kael')!.state;
    if (!to.alive) return sleepDragon(st);
    moveBlood(st, to);
    if (to.skillCd) to.skillCd[4] = Math.max(sim.time + 1500, st.cooldowns.transform);
  },
  onBecameCommander: (sim, from) => moveBlood(from, sim.cmdState!),
};
