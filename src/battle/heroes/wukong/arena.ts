/** Tôn Ngộ Không ở Đấu trường: gậy, Cân Đẩu Vân, Biến Hoá xoay gậy, Phân Thân, Đại Náo. */
import type { BattleSim } from '../../BattleSim';
import * as megumiArena from '../megumi/arena';
import * as combat from '../../arena/combat';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from '../../../config/wukong';
import { cloudFlight, cloudPlan } from '../../../heroes/wukongArt';
import { ARENA, type WukongHitKind, type CloudMove, type Unit } from '../../arena/types';
import type { ArenaHeroKit } from '../arenaKit';

export function canPhanThan(sim: BattleSim): { ok: boolean; reason?: string } {
  const h = sim.hero;
  const t = WUKONG_TUNING.phanthan;
  if (sim.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
  if (!sim.can(h.level, 'phanthan')) return { ok: false, reason: sim.unlockText('phanthan') };
  if (h.action?.kind === 'clone' || h.action?.kind === 'havoc') return { ok: false, reason: 'Đang thi triển' };
  if (sim.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
  if (h.energy < t.cost) return { ok: false, reason: `Cần ${t.cost} năng lượng` };
  return { ok: true };
}

export function canDaiNao(sim: BattleSim): { ok: boolean; reason?: string } {
  const h = sim.hero;
  if (sim.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
  if (!sim.can(h.level, 'dainao')) return { ok: false, reason: sim.unlockText('dainao') };
  if (h.action?.kind === 'havoc') return { ok: false, reason: 'Đang thi triển' };
  if (h.energy < WUKONG_TUNING.dainao.cost) return { ok: false, reason: 'Cần đầy 100 năng lượng' };
  return { ok: true };
}

/** Đánh thường bằng gậy (bản thể và phân thân). */
export function startStaff(sim: BattleSim, u: Unit, target: Unit): void {
  const tune = WUKONG_TUNING.basic;
  const a = sim.beginAction(u, 'staff', animDuration(WUKONG_ANIMS.attack), target.id);
  u.nextAttack = sim.time + u.attackInterval / sim.attackSpeed(u);
  sim.schedule(a.start + tune.hitAt, a.token, () => {
    const t = combat.resolveTarget(sim, u, a);
    if (t) combat.dealDamage(sim, u, t, tune.mult, 'staff');
    else sim.emit({ type: 'whiff', t: sim.time, attacker: u.id, kind: 'jab' });
  });
}

export function canCloud(sim: BattleSim): boolean {
  const h = sim.hero;
  return sim.can(h.level, 'candau') && sim.time >= h.cooldowns.cloud && !h.action;
}

/** Cân Đẩu Vân: bay tới cạnh đối thủ rồi đáp xuống đánh. Vị trí tính theo kế hoạch bay, không theo tốc độ chạy. */
export function startCloud(sim: BattleSim, h: Unit, target: Unit): void {
  const c = WUKONG_TUNING.candau;
  const side = h.x <= target.x ? -1 : 1;
  const toX = Math.min(ARENA.width - 40, Math.max(40, target.x + side * (sim.reach(h) - 16)));
  const toY = target.y;
  const plan = cloudPlan(Math.hypot(toX - h.x, (toY - h.y) * 2));
  sim.face(h, target.x - h.x, 1);
  const a = sim.beginAction(h, 'cloud', plan.total, target.id);
  a.cloud = { plan, fromX: h.x, fromY: h.y, toX, toY };
  h.cooldowns.cloud = a.end + c.cooldown;
  h.nextAttack = a.end + 120;
  sim.schedule(a.start + plan.takeoff + plan.ride + c.landHitAt, a.token, () => {
    const t = combat.resolveTarget(sim, h, a);
    if (t) combat.dealDamage(sim, h, t, c.landMult, 'cloud');
  });
}

export function cloudPosition(u: Unit, c: CloudMove, t: number): void {
  const f = cloudFlight(c.plan, t);
  u.x = c.fromX + (c.toX - c.fromX) * f.u;
  u.y = c.fromY + (c.toY - c.fromY) * f.u;
}

/** Thất Thập Nhị Biến: hóa lốc vàng, né đòn, đánh lan rồi nện xuống. */
export function startSpin(sim: BattleSim, h: Unit): void {
  const b = WUKONG_TUNING.bienhoa;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  const a = sim.beginAction(h, 'spin', animDuration(WUKONG_ANIMS.spin), target?.id);
  h.dodgeFrom = a.start + b.dodgeFrom;
  h.dodgeUntil = a.start + b.dodgeTo;
  h.cooldowns.spin = a.end + b.cooldown;
  h.nextAttack = a.end + 100;
  const area = (radius: number, mult: number, kind: WukongHitKind) => {
    for (const e of sim.foes(h)) if (sim.dist(h, e) <= radius) combat.dealDamage(sim, h, e, mult, kind);
  };
  for (const at of b.spinHits) sim.schedule(a.start + at, a.token, () => area(b.radius, b.spinMult, 'spin'));
  sim.schedule(a.start + b.slamAt, a.token, () => area(b.slamRadius, b.slamMult, 'slam'));
}

export function startPhanThan(sim: BattleSim): void {
  const h = sim.hero;
  const p = WUKONG_TUNING.phanthan;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  h.energy -= p.cost;
  h.cooldowns.ultimate = sim.time + p.cooldown;
  const a = sim.beginAction(h, 'clone', animDuration(WUKONG_ANIMS.clone), target?.id);
  // phân thân xuất hiện kể cả khi hành động bị Đại Náo cắt ngang: dùng mã riêng
  const token = ++sim.tokenSeq;
  sim.schedule(a.start + p.spawnAt, token, () => {
    for (let i = 0; i < p.count; i++) spawnClone(sim, i, p.count, p.life);
  });
  h.nextAttack = a.end;
}

export function startDaiNao(sim: BattleSim): void {
  const h = sim.hero;
  const d = WUKONG_TUNING.dainao;
  const target = sim.nearest(h);
  if (target) sim.face(h, target.x - h.x, 1);
  h.energy -= d.cost;
  const a = sim.beginAction(h, 'havoc', animDuration(WUKONG_ANIMS.havoc), target?.id);
  // Đang thi triển thì không trúng đòn.
  h.dodgeFrom = a.start;
  h.dodgeUntil = a.end;
  const token = ++sim.tokenSeq;
  sim.schedule(a.start + d.spawnAt, token, () => {
    for (let i = 0; i < d.count; i++) spawnClone(sim, i, d.count, d.life);
  });
  sim.schedule(a.start + d.hitAt, a.token, () => {
    for (const e of sim.foes(h)) combat.dealDamage(sim, h, e, d.mult, 'havoc');
  });
  h.nextAttack = a.end;
}

/** Thả phân thân thứ `i` quanh `h` (tướng đang cầm, hoặc Ngộ Không đang làm Phó tướng). Nó đánh cùng rồi tự biến mất khi hết `life`. */
export function spawnClone(sim: BattleSim, i: number, total: number, life: number, h: Pick<Unit, 'id' | 'team' | 'x' | 'y' | 'facing' | 'atk' | 'level' | 'alive'> = sim.hero): void {
  if (!h.alive || sim.ended) return;
  const c = WUKONG_TUNING.clone;
  const slots =
    total === 1
      ? [[-h.facing * 46, -34]]
      : [
          [-h.facing * 50, -46],
          [-h.facing * 50, 46],
          [h.facing * 34, -64],
          [h.facing * 34, 64],
          [-h.facing * 96, 0],
        ];
  const [ox, oy] = slots[i % slots.length];
  const u = sim.addUnit({
    team: h.team,
    name: 'Phân thân',
    look: 'wukongClone',
    x: Math.min(ARENA.width - 40, Math.max(40, h.x + ox)),
    y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, h.y + oy)),
    hp: 1,
    atk: Math.round(h.atk * c.atkPct),
    def: 0,
    range: c.range,
    moveSpeed: c.moveSpeed,
    attackInterval: c.attackInterval,
    level: h.level,
  });
  u.facing = h.facing;
  u.ownerId = h.id;
  u.untargetable = true;
  u.expireAt = sim.time + life;
  u.nextAttack = sim.time + 150 + i * 120;
  sim.emit({ type: 'clone', t: sim.time, unit: u.id, owner: h.id, on: true });
  sim.schedule(u.expireAt, ++sim.tokenSeq, () => dismissClone(sim, u));
}

export function dismissClone(sim: BattleSim, u: Unit): void {
  if (!u.alive) return;
  if (u.shiki) {
    megumiArena.recallShikiUnit(sim, u);
    return;
  }
  if (u.action) sim.cancelToken(u.action.token);
  u.action = null;
  u.alive = false;
  u.moving = false;
  sim.emit({ type: 'clone', t: sim.time, unit: u.id, owner: u.ownerId ?? 0, on: false });
}

/** Ngộ Không `id` rời sân hoặc gục: phân thân của nó tan theo. */
export function dismissClonesOf(sim: BattleSim, id: number): void {
  for (const u of sim.units) if (u.ownerId === id && u.look === 'wukongClone') dismissClone(sim, u);
}

export const arenaKit: ArenaHeroKit = {
  onAllyDown: (sim, a) => dismissClonesOf(sim, a.id),
  autoThink(sim, h) {
    if (sim.canTransform().ok) sim.requestTransform();
    else if ((!sim.can(h.level, 'dainao') || h.energy < 78) && !sim.units.some((o) => o.alive && o.ownerId === h.id) && sim.canUltimate().ok) {
      sim.requestUltimate();
    }
  },
  foeThink(sim, h) {
    if (sim.canTransform().ok) sim.requestTransform();
    else if (!sim.units.some((o) => o.alive && o.ownerId === h.id) && sim.canUltimate().ok) sim.requestUltimate();
  },
  // Cân Đẩu Vân: đích ở xa thì cưỡi mây lao tới.
  approach(sim, hc, u, target, d) {
    if (d > WUKONG_TUNING.candau.minDistance && sim.withCtx(hc, () => canCloud(sim))) {
      sim.withCtx(hc, () => startCloud(sim, u, target));
      return true;
    }
    return false;
  },
};
