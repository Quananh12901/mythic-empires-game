/** Phe địch ở Đấu trường: ra quân theo đợt, tướng địch, ải thu phục thức thần, đòn và kỹ năng của quái. */
import type { BattleSim } from '../BattleSim';
import * as troops from './troops';
import * as combat from './combat';
import { troopDef, troopStats } from '../../config/army';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { HEROES, heroStats, SKILL_TUNING } from '../../config/heroes';
import { SHIKIGAMI, TAMING_BOSS, type ShikigamiId } from '../../config/megumi';
import { WUKONG_TUNING } from '../../config/wukong';
import { isSilenced } from '../../config/counters';
import { clipMs, FOREST_UNITS, forestIdOf, forestLook, impactMs, type ForestSkillDef } from '../../config/forest';
import {
  ARENA,
  type Unit,
  type AllyHeroUnit,
  type EnemySpec,
  type BattleConfig,
  noPending,
  type HeroCtx,
  ENEMY_PUNCH,
  TROOP_MELEE_RANGE,
  TROOP_RANGED_RANGE,
} from './types';

/** Ải Thu Phục: một thức thần làm boss, sức mạnh tính theo tướng ở cấp đề xuất của ải. */
export function spawnTamingBoss(sim: BattleSim, id: ShikigamiId): void {
  const d = SHIKIGAMI[id];
  const b = TAMING_BOSS[id];
  const ref = sim.enemyRef;
  const u = sim.addUnit({
    team: 'enemy',
    name: d.name,
    look: `shiki:${id}`,
    x: 900,
    y: 470,
    hp: Math.round(ref.hp * b.hpMult),
    atk: Math.round(ref.atk * b.atkMult * sim.enemyDefNorm * 10) / 10,
    def: d.def + Math.round((sim.cfg.enemyLevel ?? sim.cfg.level) * 0.3),
    range: d.range,
    moveSpeed: d.moveSpeed,
    attackInterval: d.attackInterval,
    level: sim.cfg.enemyLevel ?? sim.cfg.level,
  });
  u.shiki = id;
  u.facing = -1;
  if (id === 'mahoraga') u.adapt = new Map();
  u.nextAttack = 900;
  u.skillReady.special = d.specialEveryMs * 0.6;
  sim.beginAction(u, 'shikiSpawn', 600);
}

/** Đưa một nhóm quái / đối thủ lên sân (đợt đầu và các đợt tiếp viện). */
export function spawnEnemySpecs(sim: BattleSim, list: readonly EnemySpec[], buff: { hpMult: number; atkMult: number }): void {
  const cfg = sim.cfg;
  for (const e of list) {
    const fd = e.forest ? FOREST_UNITS[e.forest] : null;
    const u = sim.addUnit({
      team: 'enemy',
      name: e.name,
      look: fd ? forestLook(fd.id) : e.look,
      x: e.x,
      y: e.y,
      hp: Math.round(sim.enemyRef.atk * e.hpMult * buff.hpMult),
      atk: Math.round(sim.enemyRef.atk * e.atkMult * buff.atkMult * sim.enemyDefNorm * 10) / 10,
      def: 10,
      range: fd?.range ?? (e.look === 'shadowBoss' ? 80 : 68),
      moveSpeed: fd?.moveSpeed ?? (e.look === 'shadowBoss' ? 95 : 115),
      attackInterval: fd?.attackInterval ?? ENEMY_PUNCH.interval,
      level: cfg.level,
    });
    if (fd) {
      // Quái rừng xuất hiện bằng động tác riêng, đứng yên tới khi xong.
      sim.beginAction(u, 'spawn', clipMs(fd.clips.spawn));
      u.nextSkill = 2600 + sim.rand() * 800;
      for (const sk of fd.skills) u.skillReady[sk.id] = sk.belowHp ? 0 : 1500 + sim.rand() * 2000;
    }
  }
}

/** Quân của đợt này gục hết: ra đợt tiếp viện kế tiếp, hoặc thắng nếu đã hết đợt. */
export function nextWaveOrWin(sim: BattleSim): void {
  const waves = sim.cfg.waves ?? [];
  if (sim.waveIdx >= waves.length) {
    sim.finish('victory');
    return;
  }
  if (sim.waveLaunching) return;
  sim.waveLaunching = true;
  const w = waves[sim.waveIdx];
  sim.schedule(sim.time + 1500, ++sim.tokenSeq, () => {
    if (sim.ended) return;
    sim.waveIdx++;
    sim.waveLaunching = false;
    spawnEnemySpecs(sim, w.enemies ?? [], sim.enemyBuff);
    for (const t of w.enemyTroops ?? []) addEnemyTroop(sim, t.kind, t.level, t.x, t.y);
    sim.emit({ type: 'wave', t: sim.time, wave: sim.waveIdx + 1, total: waves.length + 1 });
    if (!sim.enemies().some((e) => e.alive && e.ownerId === null)) nextWaveOrWin(sim);
  });
}

export function addFoeHero(sim: BattleSim, e: NonNullable<BattleConfig['enemyHero']>): HeroCtx {
  const st = heroStats(e.heroId, e.level);
  const u = sim.addUnit({
    team: 'enemy',
    name: HEROES[e.heroId].name,
    look: e.heroId,
    x: Math.min(ARENA.width - 60, Math.max(60, e.x)),
    y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, e.y)),
    hp: Math.round(st.hp * (e.hpMult ?? 1) * sim.enemyBuff.hpMult),
    atk: Math.round(st.atk * (e.atkMult ?? 1) * sim.enemyBuff.atkMult * 10) / 10,
    def: st.def,
    range: st.range,
    moveSpeed: st.moveSpeed,
    attackInterval: st.attackInterval,
    level: e.level,
  });
  u.cooldowns.combo = SKILL_TUNING.bachliet.firstAt;
  u.cooldowns.spin = WUKONG_TUNING.bienhoa.firstAt;
  return { side: 'foe', hero: u, heroId: e.heroId, trial: false, pending: noPending(), comboHitsThisAction: 0, moonDomainUntil: 0 };
}

/** Lính địch: chỉ số theo cấp lính, tầm và nhịp đòn theo loại lính. */
export function addEnemyTroop(sim: BattleSim, kind: number, level: number, x: number, y: number): Unit {
  const def = troopDef(kind);
  const st = troopStats(kind, level);
  const u = sim.addUnit({
    team: 'enemy',
    name: def.name,
    look: `troop:${kind}`,
    x,
    y,
    hp: Math.round(st.hp * sim.enemyBuff.hpMult),
    atk: Math.round(st.atk * sim.enemyBuff.atkMult),
    def: st.def,
    range: def.melee ? TROOP_MELEE_RANGE : TROOP_RANGED_RANGE,
    moveSpeed: def.melee ? 112 : 100,
    attackInterval: def.cooldownMs,
    level: st.level,
  });
  u.troopKind = kind;
  u.nextAttack = 500 + (sim.units.length % 3) * 150;
  return u;
}

export function isBoss(u: Unit): boolean {
  const fid = forestIdOf(u.look);
  // Boss Ải Thu Phục (thức thần không có chủ) không bị choáng, kéo hay đẩy lùi.
  return u.look === 'shadowBoss' || (!!fid && !!FOREST_UNITS[fid].boss) || (!!u.shiki && u.ownerId === null);
}

export function enemyPunch(sim: BattleSim, u: Unit, target: Unit): void {
  const fid = forestIdOf(u.look);
  const p = fid ? FOREST_UNITS[fid].attack : ENEMY_PUNCH;
  const a = sim.beginAction(u, 'enemyPunch', p.duration, target.id);
  let aspdDiv = 1;
  if (sim.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
  if (sim.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
  u.nextAttack = sim.time + (u.attackInterval / aspdDiv) * (0.9 + sim.rand() * 0.3);
  sim.schedule(a.start + p.hitAt, a.token, () => {
    const t = sim.unit(target.id);
    if (t && t.alive && sim.dist(u, t) <= sim.reach(u) * 1.7) combat.dealDamage(sim, u, t, 1, 'enemy');
  });
}

/**
 * Boss tung kỹ năng khi tới lượt: chọn kỹ năng đã hồi theo thứ tự trong config (Bạo Chùy Cổ Mộc cần
 * mục tiêu ở gần, Cơn Thịnh Nộ Đại Ngàn chỉ khi máu thấp). Đòn chạm và hiệu ứng ở khung 7 đến 8.
 */
export function bossSkill(sim: BattleSim, u: Unit, target: Unit | AllyHeroUnit): boolean {
  const fid = forestIdOf(u.look);
  if (!fid || sim.time < u.nextSkill || isSilenced(u, sim.time)) return false;
  const skills = FOREST_UNITS[fid].skills;
  if (!skills.length) return false;
  const hpRate = u.hp / u.maxHp;
  const near = Math.abs(target.x - u.x) <= sim.reach(u) + 70 && Math.abs(target.y - u.y) <= 60;
  const ok = (sk: ForestSkillDef) =>
    sim.time >= (u.skillReady[sk.id] ?? 0) && (!sk.belowHp || hpRate <= sk.belowHp) && (sk.place !== 'front' || near);
  // Cơn thịnh nộ ưu tiên khi đủ điều kiện, còn lại theo thứ tự.
  const pick = skills.find((sk) => sk.belowHp && ok(sk)) ?? skills.find((sk) => !sk.belowHp && ok(sk));
  if (!pick) return false;
  castSkill(sim, u, pick, target);
  return true;
}

export function castSkill(sim: BattleSim, u: Unit, sk: ForestSkillDef, target: Unit | AllyHeroUnit): void {
  const a = sim.beginAction(u, 'enemySkill', clipMs(sk.clip), target.id);
  a.skill = sk.id;
  sim.face(u, target.x - u.x, 1);
  u.skillReady[sk.id] = sim.time + sk.cooldown;
  u.nextSkill = sim.time + clipMs(sk.clip) + 2200 + sim.rand() * 900;
  u.nextAttack = Math.max(u.nextAttack, sim.time + clipMs(sk.clip) + 300);
  sim.emit({ type: 'enemySkill', t: sim.time, unit: u.id, skill: sk.id, targetId: target.id });
  const hitAt = a.start + impactMs(sk);
  for (let k = 0; k < sk.ticks; k++) {
    // Lần chạm đầu gắn với động tác (bị huỷ nếu boss gục); các lần sau là vùng độc còn lại trên sân.
    sim.schedule(hitAt + k * sk.tickGap, k === 0 ? a.token : 0, () => skillImpact(sim, u, sk, target.id, k));
  }
}

/** Cảnh báo và đòn đánh dùng cùng hình học, kể cả lúc mục tiêu đang di chuyển. */
export function skillAim(sim: BattleSim, u: Unit, sk: ForestSkillDef, targetId: number): { x: number; y: number }[] {
  if (sk.place === 'front') return [{ x: u.x + u.facing * sim.reach(u) * 0.85, y: u.y }];
  const t = sim.unit(targetId) ?? sim.allyHeroes.find(a => a.id === targetId);
  if (sk.place !== 'field' && t?.alive) return [{ x: t.x, y: t.y }];
  const heroes = sim.units.filter(o => o.alive && o.team !== u.team && !o.untargetable);
  return (sk.place === 'field' ? heroes : heroes.slice(0, 1)).map(o => ({ x: o.x, y: o.y }));
}

export function skillImpact(sim: BattleSim, u: Unit, sk: ForestSkillDef, targetId: number, tick: number): void {
  if (tick > 0 && !u.alive) return;
  if (tick === 0 && !u.alive) return;
  let points = tick > 0 ? sim.skillPoints.get(u.id) : undefined;
  if (!points) {
    points = skillAim(sim, u, sk, targetId);
    sim.skillPoints.set(u.id, points);
  }
  sim.emit({ type: 'enemySkillHit', t: sim.time, unit: u.id, skill: sk.id, points, tick });
  for (const o of sim.units) {
    if (!o.alive || o.team === u.team || o.untargetable) continue;
    const hit = points.some((p) => Math.hypot(o.x - p.x, (o.y - p.y) * 2) <= sk.radius);
    if (!hit) continue;
    if (combat.dealDamage(sim, u, o, sk.damage, 'enemy', undefined, undefined, tick > 0) === 'guarded') continue;
    if (sk.root && tick === 0) o.rootedUntil = Math.max(o.rootedUntil, sim.time + sk.root);
  }
  for (const a of sim.allyHeroes) {
    if (a.alive && points.some((p) => Math.hypot(a.x - p.x, (a.y - p.y) * 2) <= sk.radius)) troops.hitAlly(sim, u, a, sk.damage);
  }
}
