/**
 * Luật chung của boss Đấu trường: chọn chiêu, thanh Thế, sang giai đoạn, giáp và khiên, phản đòn, vật dựng trên sân.
 * Phần riêng của từng boss nằm ở tệp mang tên nó, khai báo qua `BossKit`. Trí Chiến không dùng phần này.
 */
import type { BattleSim } from '../../BattleSim';
import * as combat from '../combat';
import * as troops from '../troops';
import { BOSS_HEX, BOSS_RULES, BOSSES, bossMove, type BossMoveDef, type BossSkillId } from '../../../config/bosses';
import type { BossId } from '../../../config/bosses';
import { isSilenced } from '../../../config/counters';
import type { AllyHeroUnit, Unit } from '../types';
import type { BossFxKind, BossKit, BossState, HexState, Pt, Victim } from './types';
import { floorDist, heroesAlive, onFloor, shiftZones, tickZones } from './zones';
import { treantKit } from './treant';
import { shadowKit } from './shadow';
import { infernoKit } from './inferno';
import { frostKit } from './frost';
import { pharaohKit } from './pharaoh';
import { voMinhKit } from './vominh';

/** Bộ móc của boss. Tra lúc chạy để các tệp gọi vòng nhau không vướng thứ tự nạp. */
export function kitOf(id: BossId): BossKit {
  switch (id) {
    case 'treantBoss':
      return treantKit;
    case 'shadowLord':
      return shadowKit;
    case 'infernoLord':
      return infernoKit;
    case 'frostQueen':
      return frostKit;
    case 'pharaoh':
      return pharaohKit;
    case 'voMinh':
      return voMinhKit;
  }
}

export const fx = (sim: BattleSim, u: Unit, kind: BossFxKind, at: Pt = u, more: { toX?: number; toY?: number; amount?: number } = {}): void =>
  sim.emit({ type: 'bossFx', t: sim.time, unit: u.id, fx: kind, x: at.x, y: at.y, ...more });

/** Người bị đánh dưới dạng dùng chung cho tướng và Phó tướng. */
export const victimOf = (h: Unit | AllyHeroUnit): Victim => ('team' in h ? { kind: 'unit', u: h } : { kind: 'ally', u: h });

// ------------------------------------------------------------ ra sân

export function init(sim: BattleSim, u: Unit, id: BossId): void {
  const d = BOSSES[id];
  sim.bossCount++;
  const ready: Record<string, number> = {};
  for (const m of d.moves) ready[m.id] = m.first;
  u.boss = {
    id,
    phase: 1,
    baseAtk: u.atk,
    baseInterval: u.attackInterval,
    rage: 1,
    poise: d.poise,
    poiseMax: d.poise,
    poiseLockUntil: 0,
    flow: 0,
    flowAt: 0,
    brokenUntil: 0,
    braceUntil: 0,
    hiddenUntil: 0,
    idleUntil: 0,
    ready,
    nextMove: 1500,
    lastMove: null,
    gauge: 0,
    sting: {},
    memo: {},
  };
  // Đợt tiếp viện: mốc hồi chiêu tính từ lúc boss ra sân.
  if (sim.time > 0) {
    for (const k of Object.keys(ready)) ready[k] += sim.time;
    u.boss.nextMove += sim.time;
  }
  refreshPower(u);
  kitOf(id).init?.(sim, u);
}

/** Công thật của boss: gốc × giai đoạn × nội tại. */
export function refreshPower(u: Unit): void {
  const b = u.boss!;
  u.atk = Math.round(b.baseAtk * BOSS_RULES.power[b.phase - 1] * b.rage * 10) / 10;
}

// ------------------------------------------------------------ mỗi bước

/** Chạy trước lượt của các đơn vị. `frozen`: sân đang dừng hình vì tuyệt kỹ. */
export function tick(sim: BattleSim, dt: number, frozen: boolean): void {
  if (!sim.hasBoss) return;
  if (frozen) {
    shiftZones(sim, dt);
    for (const s of sim.shoves) {
      s.start += dt;
      s.end += dt;
    }
    const late = (t: number) => (t > sim.time ? t + dt : t);
    for (const u of sim.units) {
      if (!u.boss) continue;
      const b = u.boss;
      b.nextMove += dt;
      b.hiddenUntil = late(b.hiddenUntil);
      b.idleUntil = late(b.idleUntil);
      b.braceUntil = late(b.braceUntil);
      b.brokenUntil = late(b.brokenUntil);
      b.poiseLockUntil = late(b.poiseLockUntil);
      u.shieldUntil = late(u.shieldUntil);
      for (const k in b.memo) if (/(At|Until)$/.test(k)) b.memo[k] = late(b.memo[k]);
      if (u.action) sim.delayAction(u.action, dt);
    }
    return;
  }
  tickShoves(sim);
  tickHex(sim);
  for (const u of [...sim.units]) {
    const b = u.boss;
    if (!b || !u.alive) continue;
    const kit = kitOf(b.id);
    steady(sim, u);
    if (b.brokenUntil && sim.time >= b.brokenUntil) {
      b.brokenUntil = 0;
      b.poise = b.poiseMax;
      b.poiseLockUntil = sim.time + BOSS_RULES.poiseLockMs;
      // Đứng dậy là phản công ngay, không chờ theo chiêu đã bị ngắt.
      b.nextMove = sim.time + 500;
      sim.emit({ type: 'bossBreak', t: sim.time, unit: u.id, on: false, ms: 0 });
    }
    if (b.hiddenUntil && sim.time >= b.hiddenUntil) appear(sim, u);
    if (u.shield > 0 && sim.time >= u.shieldUntil) {
      u.shield = 0;
      sim.emit({ type: 'shield', t: sim.time, unit: u.id, amount: 0, on: false });
    }
    checkPhase(sim, u);
    kit.tick?.(sim, u, dt);
    if (sim.ended) return;
  }
  tickZones(sim, dt);
}

/** Boss không bị choáng: thời gian choáng đổi thành Thế bị mất. Đang vỡ thế thì quỵ thật. */
export function steady(sim: BattleSim, u: Unit): void {
  const b = u.boss!;
  if (sim.time < b.brokenUntil) {
    u.stunnedUntil = b.brokenUntil;
    return;
  }
  if (u.stunnedUntil <= sim.time) return;
  const ms = u.stunnedUntil - sim.time;
  u.stunnedUntil = 0;
  drainPoise(sim, u, ms);
}

/** Boss đang biến mất hoặc nguội đá: không tự đi, không ra đòn. */
export function hold(sim: BattleSim, u: Unit): boolean {
  const b = u.boss!;
  if (sim.time >= b.hiddenUntil && sim.time >= b.idleUntil) return false;
  sim.setMoving(u, false);
  return true;
}

// ------------------------------------------------------------ chiêu

/** Tới lượt thì chọn một chiêu đã hồi: chiêu lớn trước, tránh lặp chiêu vừa dùng. */
export function act(sim: BattleSim, u: Unit, target: Unit | AllyHeroUnit): boolean {
  const b = u.boss!;
  if (sim.time < b.nextMove || sim.time < b.braceUntil || isSilenced(u, sim.time)) return false;
  const kit = kitOf(b.id);
  const usable = BOSSES[b.id].moves.filter((m) => !m.passive && m.phase <= b.phase && sim.time >= (b.ready[m.id] ?? 0) && (kit.can?.(sim, u, m, target) ?? true));
  const pick = usable.find((m) => m.id !== b.lastMove) ?? usable[0];
  if (!pick) return false;
  startMove(sim, u, pick, target);
  return true;
}

export function startMove(sim: BattleSim, u: Unit, m: BossMoveDef, target: Unit | AllyHeroUnit): void {
  const b = u.boss!;
  const a = sim.beginAction(u, 'bossMove', m.windup + m.recover, target.id);
  a.move = m.id;
  sim.face(u, target.x - u.x, 1);
  a.end += kitOf(b.id).cast(sim, u, m, a, target) || 0;
  b.ready[m.id] = sim.time + m.cooldown * BOSS_RULES.haste[b.phase - 1];
  b.nextMove = a.end + BOSS_RULES.gap[b.phase - 1] * (0.85 + sim.rand() * 0.3);
  b.lastMove = m.id;
  u.nextAttack = Math.max(u.nextAttack, a.end + 250);
  sim.emit({ type: 'bossMove', t: sim.time, unit: u.id, move: m.id, ms: m.windup });
}

export const moveDef = (id: BossSkillId): BossMoveDef => bossMove(id)!;

// ------------------------------------------------------------ Thế

export function drainPoise(sim: BattleSim, u: Unit, amount: number): void {
  const b = u.boss!;
  if (sim.time < b.poiseLockUntil || sim.time < b.braceUntil || sim.time < b.hiddenUntil || sim.time < b.brokenUntil) return;
  b.poise = Math.max(0, b.poise - amount);
  if (b.poise <= 0) breakPoise(sim, u, BOSS_RULES.breakMs);
}

/** Vỡ thế: chiêu đang dở bị ngắt, boss quỵ và nhận thêm sát thương. */
export function breakPoise(sim: BattleSim, u: Unit, ms: number): void {
  const b = u.boss!;
  if (u.action) {
    sim.cancelToken(u.action.token);
    u.action = null;
  }
  b.poise = 0;
  b.idleUntil = 0;
  b.brokenUntil = sim.time + ms;
  u.stunnedUntil = b.brokenUntil;
  sim.emit({ type: 'bossBreak', t: sim.time, unit: u.id, on: true, ms });
  kitOf(b.id).onBreak?.(sim, u);
}

/** Tướng vừa Đỡ chuẩn một đòn của boss: bào Thế, xoá tầng lạnh và ấn nguyền. */
export function parried(sim: BattleSim, u: Unit, hero: Unit): void {
  if (hero.hex) hero.hex.cold = hero.hex.curse = 0;
  drainPoise(sim, u, BOSS_RULES.parryPoise);
}

// ------------------------------------------------------------ giai đoạn

function checkPhase(sim: BattleSim, u: Unit): void {
  const b = u.boss!;
  if (sim.time < b.braceUntil || sim.time < b.brokenUntil || sim.time < b.hiddenUntil) return;
  const { phases } = BOSSES[b.id];
  const rate = u.hp / u.maxHp;
  let next = b.phase;
  for (let n = b.phase + 1; n <= phases.length; n++) if (phases[n - 1].at > 0 && rate <= phases[n - 1].at) next = n as 2 | 3;
  if (next > b.phase) enterPhase(sim, u, next as 2 | 3);
}

export function enterPhase(sim: BattleSim, u: Unit, n: 2 | 3): void {
  const b = u.boss!;
  const p = BOSSES[b.id].phases[n - 1];
  const r = BOSS_RULES;
  b.phase = n;
  u.slowedUntil = u.burnUntil = u.bleedUntil = u.rootedUntil = u.stunnedUntil = 0;
  u.sunderUntil = u.silenceUntil = u.chillUntil = 0;
  b.idleUntil = 0;
  b.braceUntil = sim.time + r.braceMs;
  b.poise = b.poiseMax;
  b.poiseLockUntil = b.braceUntil + 1500;
  u.attackInterval = b.baseInterval * r.haste[n - 1];
  refreshPower(u);
  const a = sim.beginAction(u, 'bossMove', r.braceMs);
  a.move = 'phaseRoar';
  for (const h of heroesAlive(sim)) {
    const d = floorDist(h, u);
    if (d > r.roarRadius) continue;
    const dir = h.x >= u.x ? 1 : -1;
    shove(sim, h, { x: h.x + dir * r.roarPush, y: h.y }, 280);
  }
  b.nextMove = b.braceUntil + 350;
  u.nextAttack = Math.max(u.nextAttack, b.nextMove);
  sim.emit({ type: 'bossPhase', t: sim.time, unit: u.id, phase: n, name: p.name, cry: p.cry });
  kitOf(b.id).onPhase?.(sim, u, n);
}

// ------------------------------------------------------------ giáp, khiên, phản đòn

/** Boss đang hở sườn: vỡ thế, hoặc theo nội tại. Lúc này giáp Thế không còn tác dụng. */
export const exposed = (sim: BattleSim, u: Unit): boolean => !!u.boss && (sim.time < u.boss.brokenUntil || (kitOf(u.boss.id).exposed?.(sim, u) ?? false));

/** Giáp Thế: mỗi giây chỉ nhận trọn một lượng, phần dồn thêm bị giảm. */
function hide(sim: BattleSim, u: Unit, dmg: number): number {
  const b = u.boss!;
  if (u.shield > 0 || exposed(sim, u)) return dmg;
  const { perSec, room, over } = BOSS_RULES.hide;
  b.flow = Math.max(0, b.flow - (perSec * u.maxHp * (sim.time - b.flowAt)) / 1000);
  b.flowAt = sim.time;
  const full = Math.min(dmg, Math.max(0, room * u.maxHp - b.flow));
  b.flow += full;
  return full + (dmg - full) * over;
}

/** Giáp Thế đang cản phần sát thương dồn thêm (bảng boss báo cho người chơi biết). */
export function hiding(sim: BattleSim, u: Unit): boolean {
  const b = u.boss;
  if (!b || u.shield > 0 || exposed(sim, u)) return false;
  const { perSec, room } = BOSS_RULES.hide;
  return b.flow - (perSec * u.maxHp * (sim.time - b.flowAt)) / 1000 > room * u.maxHp * 0.8;
}

/** Sát thương vào boss sau khi tính gồng, vỡ thế, nội tại và giáp Thế (chưa trừ khiên). */
export function armor(sim: BattleSim, u: Unit, dmg: number): number {
  const b = u.boss;
  if (!b || dmg <= 0) return dmg;
  let k = kitOf(b.id).taken?.(sim, u) ?? 1;
  if (sim.time < b.braceUntil) k *= BOSS_RULES.braceTaken;
  if (sim.time < b.brokenUntil) k *= 1 + BOSS_RULES.breakTaken;
  return Math.max(1, Math.round(hide(sim, u, dmg * k)));
}

/** Đòn của Phó tướng và lính: qua giáp rồi trừ vào khiên của boss. Trả về phần vào máu và tổng đã gây. */
export function soak(sim: BattleSim, u: Unit, dmg: number): { hp: number; dealt: number } {
  if (!u.boss) return { hp: Math.min(u.hp, dmg), dealt: Math.min(u.hp, dmg) };
  const d = armor(sim, u, dmg);
  const onShield = Math.min(u.shield, d);
  u.shield -= onShield;
  if (onShield > 0 && u.shield <= 0) shieldBroken(sim, u);
  const hp = Math.min(u.hp, d - onShield);
  return { hp, dealt: hp + onShield };
}

export function shieldBroken(sim: BattleSim, u: Unit): void {
  if (!u.boss) return;
  sim.emit({ type: 'shield', t: sim.time, unit: u.id, amount: 0, on: false });
  kitOf(u.boss.id).onShieldBroken?.(sim, u);
}

/** Tầm coi là đánh cận chiến vào boss (px sàn), và tướng có tầm đánh dài hơn mức này là đánh xa. */
const MELEE_REACH = 215;
const MELEE_RANGE = 150;

/** Có người vừa đánh trúng boss: boss có gai hoặc lửa thì trả lại nếu người đó đứng sát. */
export function touched(sim: BattleSim, u: Unit, att: Unit | AllyHeroUnit, dmg: number): void {
  const b = u.boss;
  if (!b || !u.alive || sim.ended || !att.alive) return;
  const kit = kitOf(b.id);
  if (!kit.onTouched || att.range > MELEE_RANGE || floorDist(att, u) > MELEE_REACH) return;
  kit.onTouched(sim, u, victimOf(att), dmg);
}

/** Boss làm bị thương người vừa chạm vào nó, mỗi người cách nhau `gap` ms. */
export function sting(sim: BattleSim, u: Unit, who: Victim, mult: number, gap: number, kind: BossFxKind): void {
  const b = u.boss!;
  if (sim.time < (b.sting[who.u.id] ?? 0)) return;
  b.sting[who.u.id] = sim.time + gap;
  fx(sim, u, kind, u, { toX: who.u.x, toY: who.u.y });
  if (who.kind === 'unit') combat.dealDamage(sim, u, who.u, mult, 'enemy', undefined, undefined, true);
  else troops.hitAlly(sim, u, who.u, mult);
}

/** Hệ số sát thương boss gây lên một người, theo nội tại. */
export const outgoing = (sim: BattleSim, u: Unit, who: Victim): number => (u.boss ? (kitOf(u.boss.id).dealt?.(sim, u, who) ?? 1) : 1);

/** Đòn của boss vừa trúng một người. */
export function landed(sim: BattleSim, u: Unit, who: Victim, lingering: boolean): void {
  if (!u.boss || !u.alive || sim.ended) return;
  kitOf(u.boss.id).onLand?.(sim, u, who, lingering);
}

/** Boss hồi máu; đang bị Trọng thương thì chỉ được một nửa. */
export function healBoss(sim: BattleSim, u: Unit, amount: number): number {
  const cut = (u.grievousUntil ?? 0) > sim.time ? 0.5 : 1;
  const got = Math.max(0, Math.min(u.maxHp - u.hp, Math.round(amount * cut)));
  u.hp += got;
  return got;
}

// ------------------------------------------------------------ biến mất, đẩy, kéo

/** Boss tan vào bóng tối: không bị nhắm và không trúng đòn. */
export function vanish(sim: BattleSim, u: Unit, ms: number): void {
  const b = u.boss!;
  b.hiddenUntil = sim.time + ms;
  u.untargetable = true;
  u.dodgeFrom = sim.time;
  u.dodgeUntil = b.hiddenUntil;
  fx(sim, u, 'vanish');
}

export function appear(sim: BattleSim, u: Unit, at?: Pt): void {
  const b = u.boss!;
  b.hiddenUntil = 0;
  u.untargetable = false;
  u.dodgeUntil = Math.min(u.dodgeUntil, sim.time);
  if (at) {
    u.x = at.x;
    u.y = at.y;
  }
  fx(sim, u, 'appear');
}

/** Đẩy hoặc kéo một người tới `to` trong `ms`. Ghi đè lần đẩy trước đó. */
export function shove(sim: BattleSim, h: Unit | AllyHeroUnit, to: Pt, ms: number): void {
  if ('shiki' in h && h.shiki) return;
  const goal = onFloor(to, 46);
  sim.shoves = sim.shoves.filter((s) => s.who !== h.id);
  sim.shoves.push({ who: h.id, fromX: h.x, fromY: h.y, toX: goal.x, toY: goal.y, start: sim.time, end: sim.time + ms });
}

function tickShoves(sim: BattleSim): void {
  if (!sim.shoves.length) return;
  for (const s of sim.shoves) {
    const h = s.who >= 1000 ? sim.allyHeroes.find((a) => a.id === s.who) : sim.unit(s.who);
    if (!h?.alive || ('action' in h && (h.action?.dash || h.action?.cloud || h.action?.kind === 'dragonGodFist'))) {
      s.end = 0;
      continue;
    }
    const k = Math.min(1, (sim.time - s.start) / Math.max(1, s.end - s.start));
    const e = 1 - (1 - k) ** 2;
    h.x = s.fromX + (s.toX - s.fromX) * e;
    h.y = s.fromY + (s.toY - s.fromY) * e;
  }
  sim.shoves = sim.shoves.filter((s) => sim.time < s.end);
}

// ------------------------------------------------------------ khống chế và ấn trên tướng

/** Trói chân: không di chuyển, vẫn đánh được. */
export function root(sim: BattleSim, who: Victim, ms: number): void {
  who.u.rootedUntil = Math.max(who.u.rootedUntil ?? 0, sim.time + ms);
}

/** Choáng: không di chuyển, không ra đòn. Thức thần không bị. */
export function stun(sim: BattleSim, who: Victim, ms: number): void {
  if (who.kind === 'unit' && who.u.shiki) return;
  who.u.stunnedUntil = Math.max(who.u.stunnedUntil ?? 0, sim.time + ms);
}

export function hexOf(h: Unit | AllyHeroUnit): HexState {
  return (h.hex ??= { cold: 0, coldUntil: 0, coldImmuneUntil: 0, curse: 0, curseUntil: 0 });
}

/** Phủ tầng lạnh. Đủ tầng thì đóng băng và hết tầng. */
export function chill(sim: BattleSim, u: Unit, who: Victim, n: number): void {
  if (who.kind === 'unit' && who.u.shiki) return;
  const h = hexOf(who.u);
  if (sim.time < h.coldImmuneUntil) return;
  const c = BOSS_HEX.cold;
  h.cold = Math.min(c.max, h.cold + n);
  h.coldUntil = sim.time + c.lastMs;
  if (h.cold < c.max) return;
  h.cold = 0;
  h.coldImmuneUntil = sim.time + c.freezeMs + 2500;
  stun(sim, who, c.freezeMs);
  fx(sim, u, 'freeze', who.u);
}

export function curse(sim: BattleSim, who: Victim, n: number): void {
  if (who.kind === 'unit' && who.u.shiki) return;
  const h = hexOf(who.u);
  h.curse = Math.min(BOSS_HEX.curse.max, h.curse + n);
  h.curseUntil = sim.time + BOSS_HEX.curse.lastMs;
}

function tickHex(sim: BattleSim): void {
  for (const h of heroesAlive(sim)) {
    if (!h.hex) continue;
    if (h.hex.cold && sim.time >= h.hex.coldUntil) h.hex.cold = 0;
    if (h.hex.curse && sim.time >= h.hex.curseUntil) h.hex.curse = 0;
  }
}

// ------------------------------------------------------------ vật dựng trên sân

/** Dựng một vật có máu bằng `hpPct` máu tối đa của boss. */
export function plantProp(sim: BattleSim, u: Unit, kind: 'heart' | 'jar', name: string, at: Pt, hpPct: number): Unit {
  const p = onFloor(at, 90);
  const o = sim.addUnit({
    team: 'enemy',
    name,
    look: `prop:${kind}`,
    x: p.x,
    y: Math.min(Math.max(p.y, 350), 585),
    hp: Math.max(1, Math.round(u.maxHp * hpPct)),
    atk: 0,
    def: 10,
    range: 0,
    moveSpeed: 0,
    attackInterval: 1e9,
    level: u.level,
  });
  o.prop = { kind, by: u.id };
  return o;
}

export const propsOf = (sim: BattleSim, u: Unit): Unit[] => sim.units.filter((o) => o.alive && o.prop?.by === u.id);

/** Đơn vị vừa gục: vật vỡ thì báo cho boss, boss gục thì dọn hết đồ của nó. */
export function onDeath(sim: BattleSim, u: Unit): void {
  if (!sim.hasBoss) return;
  if (u.prop) {
    const boss = sim.unit(u.prop.by);
    if (boss?.alive && boss.boss) kitOf(boss.boss.id).onPropDown?.(sim, boss, u);
    return;
  }
  if (u.boss) {
    sim.bossZones = sim.bossZones.filter((z) => z.by !== u.id);
    sim.shoves = [];
    for (const o of propsOf(sim, u)) {
      o.alive = false;
      o.hp = 0;
      fx(sim, u, o.prop!.kind === 'heart' ? 'heartBreak' : 'jarBreak', o);
    }
  }
  deathNear(sim, u, u);
}

/** Có người gục trên sân: boss nhặt linh hồn thì hưởng. */
export function deathNear(sim: BattleSim, at: Pt, dead?: Unit): void {
  if (!sim.hasBoss || sim.ended) return;
  for (const u of sim.units) if (u.boss && u.alive && u !== dead) kitOf(u.boss.id).onDeathNear?.(sim, u, at);
}

// ------------------------------------------------------------ hồi sinh

/** Phần máu khi boss đứng dậy. */
export const riseHp = (sim: BattleSim, u: Unit, base: number): number => (u.boss ? (kitOf(u.boss.id).riseHp?.(sim, u) ?? base) : base);

/** Boss vừa gục lần đầu và đang nằm: dọn vùng chiêu, tới giờ thì đứng dậy ở giai đoạn cuối. */
export function rising(sim: BattleSim, u: Unit, ms: number): void {
  const b = u.boss;
  if (!b) return;
  sim.bossZones = sim.bossZones.filter((z) => z.by !== u.id);
  b.brokenUntil = b.idleUntil = b.hiddenUntil = 0;
  b.braceUntil = sim.time + ms;
  b.nextMove = Math.max(b.nextMove, sim.time + ms + 600);
  sim.schedule(sim.time + ms, 0, () => {
    if (!u.alive || sim.ended) return;
    b.braceUntil = 0;
    enterPhase(sim, u, 3);
    kitOf(b.id).onRise?.(sim, u);
  });
}

// ------------------------------------------------------------ hết trận

/** Boss còn đứng khi trận kết thúc: còn bao nhiêu máu và cách đánh, để thẻ kết quả nhắc người chơi. */
export function standing(sim: BattleSim): { text: string; tip: string } | null {
  const left = sim.enemies().filter((u) => u.boss && u.alive);
  if (!left.length) return null;
  return {
    text: left.map((u) => `${u.name} còn ${Math.max(1, Math.round((u.hp / u.maxHp) * 100))}% máu`).join(', '),
    tip: BOSSES[left[0].boss!.id].tip,
  };
}

export type { BossState };
