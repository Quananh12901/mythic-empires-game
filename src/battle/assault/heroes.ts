/** Tướng trong trận Đánh làng: thả từng tướng, điều khiển tướng thống lĩnh đi quanh tường, Phó tướng tự đánh. */
import { hitGapOf, hitSkill, formMods, keepForm, settleMoving, spreadHeroes, takeForm } from '../../config/allyKit';
import { HOLD } from '../../config/assault';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { dropForms } from '../../config/giant';
import { SKILL_TUNING, type HeroId } from '../../config/heroes';
import * as combat from '../defense/combat';
import { commanderReach, commanderSteady } from '../defense/commander';
import { chillMult } from '../defense/fort';
import * as solo from '../defense/solo';
import * as subCmd from '../defense/subCommanders';
import type { DefenseUnit } from '../defense/types';
import type { AssaultSim, RaidHero } from './AssaultSim';
import { nearestRaider } from './defenders';
import { rectDist, STEP_X, STEP_Y, toField, toTile, type Pt } from './grid';
import { guardWay, heroReach, routeToBuilding, routeToFoe, slide, stepTile, unstick, walkTo } from './move';
import { nearestDefender } from './troops';
import type { Mind } from './types';
import { canDrop, nearestBuilding } from './village';
import { evade, keepsOut, mustStay, stepsIn } from './zones';

const THINK_MS = 180;
/** Tướng quay sang đánh quân giữ làng trong chừng này ô trước khi phá nhà. */
const FOE_TILES = 6;
/** Giữ làng: tướng rời chỗ gác tối đa chừng này ô để chặn địch. */
const HOME_TILES = 17;
/** Tướng đang điều khiển gục thì chừng này sau mới chuyển sang tướng kế tiếp, để kịp thấy cảnh gục. */
const SWAP_MS = 900;
/** Mã giả của điểm người chơi vừa chạm, dùng để nhớ đường đi tới đó. */
const ORDER_ID = -7;

/** Dời điểm đứng của một đoạn tường tới mép gần `at` nhất rồi trả về đoạn tường đó. */
export function faceWall(sim: AssaultSim, index: number, at: Pt): DefenseUnit {
  const w = sim.walls[index];
  const k = 0.3;
  const p = toField(Math.max(w.rect.x + k, Math.min(w.rect.x + 1 - k, at.x)), Math.max(w.rect.y + k, Math.min(w.rect.y + 1 - k, at.y)));
  w.unit.x = p.x;
  w.unit.y = p.y;
  return w.unit;
}

/** Đoạn tường chắn đường đã nằm trong tầm đánh chưa. */
export function wallInReach(sim: AssaultSim, m: Mind, at: Pt, range: number): number {
  if (m.wall < 0) return -1;
  const w = sim.walls[m.wall];
  if (!w.unit.alive) return -1;
  return rectDist(w.rect, at.x, at.y) <= Math.min(2.5, heroReach(range)) + 0.1 ? m.wall : -1;
}

/**
 * Giữ làng: chọn kẻ địch gần nhất quanh chỗ gác. Quanh đó đã yên thì ra đuổi kẻ còn sót ở nơi khác, không còn ai mới về chỗ.
 * Tướng đang được lái (`steered`) thì không tự chạy xa. Tường nhà mình thì đi qua được.
 */
function thinkHome(sim: AssaultSim, m: Mind, who: { x: number; y: number }, at: Pt, range: number, focus: DefenseUnit | null, steered = false): void {
  const home = (m.home ??= at);
  const near = (leash: number) => nearestRaider(sim, who, home, leash, heroReach(range), true);
  m.thinkAt = sim.time + THINK_MS;
  m.aim = -1;
  m.wall = -1;
  // Thú triều: mỗi đợt phải quét sạch mới tính, nên tướng đi săn khắp làng thay vì chỉ quanh chỗ gác.
  m.foe = focus ?? near(sim.tide ? Infinity : HOME_TILES) ?? (steered ? null : near(Infinity));
  m.way = guardWay(sim, at, m.foe ? toTile(m.foe.x, m.foe.y) : home);
}

/** Chọn việc cho một tướng đi đánh làng: mục tiêu người chơi chỉ, quân giữ làng ở gần, rồi tới công trình gần nhất. */
export function thinkRaid(sim: AssaultSim, m: Mind, who: { id: number; x: number; y: number }, at: Pt, range: number, focus: DefenseUnit | null): void {
  const reach = heroReach(range);
  m.thinkAt = sim.time + THINK_MS;
  m.foe = null;
  if (focus) {
    const i = sim.buildingIds.get(focus.id);
    if (i !== undefined) m.aim = i;
    else m.foe = focus;
  } else {
    m.foe = !sim.hunt ? nearestDefender(sim, who, at, reach, sim.field ? Infinity : FOE_TILES, true) : sim.hunt.aloft ? null : sim.hunt.unit;
    if (m.aim >= 0 && sim.buildings[m.aim].gone) m.aim = -1;
    if (m.aim < 0) m.aim = nearestBuilding(sim, at.x, at.y, undefined, 1 + (who.id % 7));
  }
  if (sim.hunt) {
    // Sân trống: đi thẳng tới chỗ của mình quanh chân La Hầu.
    m.way = m.foe && sim.hunt.berth(sim, who, reach);
    return;
  }
  const ok = m.foe ? routeToFoe(sim, m, at, m.foe, reach) : m.aim >= 0 && routeToBuilding(sim, m, at, m.aim, reach);
  if (!ok) m.thinkAt = sim.time + 30;
}

// ------------------------------------------------------------ tướng thống lĩnh

export function commanderAct(sim: AssaultSim, dt: number): void {
  const c = sim.commander!;
  const st = sim.cmdState!;
  c.moving = false;
  if (!c.alive) return;
  const m = sim.mind(c.id);
  sim.look(c);
  if (st.cast) {
    sim.castGround = true;
    return;
  }
  // Vừa xong một chiêu lướt hay nhảy: đáp xuống chỗ trống gần nhất.
  if (sim.castGround) {
    sim.castGround = false;
    unstick(sim, c, sim.hold);
    m.thinkAt = 0;
    m.aim = -1;
  }
  const stunned = sim.time < c.stunnedUntil && !commanderSteady(sim);
  // Rễ của boss Thú triều giữ chân: vẫn đánh và tung chiêu được, chỉ không bước đi.
  const rooted = sim.time < (c.rootedUntil ?? 0);
  const range = commanderReach(sim);
  const at = toTile(c.x, c.y);
  const steer = !stunned && !rooted && sim.pilotShikiId === null;
  sim.heroWall = -1;

  if (steer && Math.hypot(sim.moveVec.x, sim.moveVec.y) > 0.05) {
    // Phím mũi tên hoặc cần gạt: đi theo hướng trên màn hình, gặp tường thì trượt dọc theo.
    const a = sim.moveVec.x / STEP_X;
    const b = sim.moveVec.y / STEP_Y;
    const v = { x: (a + b) / 2, y: (b - a) / 2 };
    const len = Math.hypot(v.x, v.y) || 1;
    steerTo(sim, c, stepTile(sim, at, { x: at.x + v.x / len, y: at.y + v.y / len }, manualStep(sim, dt), sim.walk));
    if (Math.abs(sim.moveVec.x) > 0.08) c.facing = sim.moveVec.x >= 0 ? 1 : -1;
    sim.moveOrder = null;
    m.aim = -1;
    m.thinkAt = 0;
    sim.steeredAt = sim.time;
    return;
  }

  const order = steer ? sim.moveOrder : null;
  if (order) {
    sim.steeredAt = sim.time;
    const goal = toTile(order.x, order.y);
    if (sim.time >= m.thinkAt || sim.orderSeen !== order) {
      sim.orderSeen = order;
      m.thinkAt = sim.time + 120;
      m.aim = -1;
      m.foe = null;
      if (sim.hold) m.way = guardWay(sim, at, goal);
      else if (!routeToFoe(sim, m, at, { id: ORDER_ID, x: order.x, y: order.y }, 0.6, true)) m.way = goal;
    }
    sim.heroWall = wallInReach(sim, m, at, range);
    if (sim.heroWall < 0) {
      const left = m.way ? Math.hypot(goal.x - at.x, goal.y - at.y) : 0;
      if (!m.way || left < 0.3) {
        sim.moveOrder = null;
        sim.holdUntil = sim.time + 1600;
        m.thinkAt = 0;
        return;
      }
      if (walkTo(sim, c, at, m.way, manualStep(sim, dt), sim.walk) < 0.08) m.thinkAt = 0;
      c.impact = 0;
      c.actionEnd = 0;
      sim.holdUntil = sim.time + 1600;
      return;
    }
  } else if (!stunned && !c.impact && sim.time >= c.actionEnd && sim.time >= m.thinkAt) {
    const id = sim.focusTargetId;
    const focus = (id !== null && sim.unit(id)) || null;
    const aim = focus?.alive ? focus : null;
    if (sim.hold) thinkHome(sim, m, c, at, range, aim, sim.steered);
    else thinkRaid(sim, m, c, at, range, aim);
  }
  const holding = !order && sim.time < sim.holdUntil && sim.focusedTargetId() === null;
  if (!order && !holding) sim.heroWall = wallInReach(sim, m, at, range);
  if (sim.heroWall >= 0) faceWall(sim, sim.heroWall, at);
  sim.heroAim = m.foe && 'kind' in m.foe ? m.foe.id : m.aim >= 0 ? sim.buildings[m.aim].unit.id : null;

  // Ra đòn, chí mạng, nội tại dùng nguyên lối đánh của các chế độ khác; chỉ phần bước chân là đi theo đường của làng.
  const px = c.x;
  const py = c.y;
  sim.moveOrder = null;
  sim.acting = true;
  combat.act(sim, c, dt);
  sim.acting = false;
  sim.moveOrder = order;
  // Giữ làng mà hết việc: tướng tự đánh thì quay về chỗ gác, tướng đang được lái thì đứng yên.
  const idle = sim.hold && !order && !holding && !m.foe && !c.impact && !sim.steered && sim.time >= c.actionEnd;
  if (idle && m.home && m.way && Math.hypot(m.home.x - at.x, m.home.y - at.y) > 0.35) {
    c.x = px;
    c.y = py;
    const home = c.speed * chillMult(sim, c) * dt * sim.tilesPerPx;
    if (!rooted && !holdsBack(sim, at, m.way, home)) walkTo(sim, c, at, m.way, home, sim.walk);
    return;
  }
  if (!c.moving) {
    // Săn boss: giữa hai đòn, tướng tự đánh dịch dần về chỗ của mình, như các Phó tướng.
    const drift = sim.hunt && m.way && m.foe && !order && !holding && !rooted && !stunned && !c.impact && sim.time >= c.actionEnd;
    if (drift && !sim.steered && Math.hypot(m.way!.x - at.x, m.way!.y - at.y) > 0.55) {
      const stride = c.speed * chillMult(sim, c) * dt * sim.tilesPerPx;
      if (!holdsBack(sim, at, m.way!, stride)) walkTo(sim, c, at, m.way!, stride, sim.walk);
    }
    return;
  }
  const step = Math.hypot(c.x - px, c.y - py) * sim.tilesPerPx;
  c.x = px;
  c.y = py;
  c.moving = false;
  if (rooted || (m.way && holdsBack(sim, at, m.way, step))) return;
  if (m.way && walkTo(sim, c, at, m.way, step, sim.walk) < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
}

/** Trận có boss đánh theo vùng báo trước: Thú triều và Săn boss. */
const zoned = (sim: AssaultSim): boolean => !!(sim.tide ?? sim.hunt);

/** Người chơi vừa lái tướng ra khỏi vùng chiêu của boss: tướng không tự đuổi địch vào lại vùng đó. */
const holdsBack = (sim: AssaultSim, at: Pt, way: Pt, step: number): boolean => zoned(sim) && keepsOut(sim, at, stepTile(sim, at, way, step, sim.walk));

/** Quãng đường (ô) tướng đi được trong một nhịp khi người chơi tự lái. */
function manualStep(sim: AssaultSim, dt: number): number {
  const c = sim.commander!;
  const st = sim.cmdState!;
  let sp = c.speed * 1.12;
  if (st.dragon) sp *= SKILL_TUNING.longhoa.moveMult;
  if (sim.time < st.hasteUntil) sp *= CHUCUOI_TUNING.nguyetanh.hasteMult;
  return sp * chillMult(sim, c) * sim.rushMove('ally') * dt * sim.tilesPerPx;
}

function steerTo(sim: AssaultSim, c: DefenseUnit, p: Pt): void {
  const f = toField(p.x, p.y);
  c.x = f.x;
  c.y = f.y;
  c.moving = true;
  c.impact = 0;
  c.actionEnd = 0;
  sim.holdUntil = sim.time + 1600;
}

// ------------------------------------------------------------ Phó tướng

export function tickRaidHeroes(sim: AssaultSim, dt: number): void {
  const list = sim.allyHeroes;
  if (!list.length) return;
  const moon = sim.isMoonDomainActive();
  const before = list.map((a) => ({ x: a.x, y: a.y }));
  for (const [i, a] of list.entries()) {
    if (!a.alive) {
      a.reviveAt = Infinity;
      continue;
    }
    // Trúng chiêu làm choáng của boss Thú triều: đòn đang ra bị bỏ dở.
    const giant = keepForm(a, sim.time, a.actionEnd, a.castSkill, a.skillCd);
    if (sim.time < (a.stunnedUntil ?? 0) && !giant) {
      a.moving = false;
      a.impact = a.actionEnd = 0;
      a.actionKind = null;
      a.castSkill = null;
      continue;
    }
    solo.tick(sim, solo.fighterOf(a));
    if (sim.ended) return;
    if (moon && a.hp < a.maxHp && sim.time % 1000 < dt) a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.round(a.maxHp * 0.05)));
    a.moving = false;
    sim.look(a);
    if (subCmd.chaseOn(sim, a) && sim.time >= a.actionEnd) unstick(sim, a, sim.hold);
    if (a.impact && sim.time >= a.impact) {
      a.impact = 0;
      const sk = a.castSkill;
      if (sk && a.actionKind !== 'basic') {
        subCmd.resolveSubCommanderKitSkill(sim, a, hitSkill(sk, a.hitsLeft ?? 0), sim.enemies());
        if ((a.hitsLeft ?? 0) > 1) {
          a.hitsLeft!--;
          a.impact = sim.time + hitGapOf(sk, a.hitsLeft!);
        }
      } else {
        const v = sim.unit(a.targetId);
        if (v?.alive) solo.swing(sim, solo.fighterOf(a), v);
      }
    }
    if (sim.time < a.actionEnd) continue;
    if (a.castSkill?.chase) unstick(sim, a, sim.hold);
    takeForm(a, a.level, a.castSkill, a.skillCd, sim.time);
    a.actionKind = null;
    a.castSkill = null;
    const mods = formMods(a, sim.time);
    const range = a.range * mods.range;
    const m = sim.mind(a.id);
    const at = toTile(a.x, a.y);
    const step = a.moveSpeed * mods.move * chillMult(sim, a) * sim.rushMove('ally') * dt * sim.tilesPerPx;
    if (zoned(sim) && evade(sim, a, i, at, step)) {
      m.thinkAt = 0;
      continue;
    }
    if (sim.time >= m.thinkAt) (sim.hold ? thinkHome : thinkRaid)(sim, m, a, at, range, null);
    const rooted = !giant && sim.time < (a.rootedUntil ?? 0);
    /** Đi về phía `way`, trừ khi đang bị rễ giữ chân hoặc bước đó đi vào vùng boss đang báo. */
    const walk = (way: Pt): number => (rooted || (zoned(sim) && stepsIn(sim, at, stepTile(sim, at, way, step, sim.walk))) ? 1 : walkTo(sim, a, at, way, step, sim.walk));
    const wall = wallInReach(sim, m, at, range);
    const target = wall >= 0 ? faceWall(sim, wall, at) : m.foe && 'kind' in m.foe && m.foe.alive ? m.foe : m.aim >= 0 ? sim.buildings[m.aim].unit : null;
    if (!target?.alive) {
      if (!sim.hold) m.thinkAt = Math.min(m.thinkAt, sim.time);
      else if (m.home && m.way && Math.hypot(m.home.x - at.x, m.home.y - at.y) > 0.35) walk(m.way);
      continue;
    }
    const dist = sim.sdist(a, target);
    // Đang đứng trong vòng an toàn chờ chiêu của boss nổ thì không dùng chiêu lướt ra ngoài.
    const stay = zoned(sim) && mustStay(sim);
    // Săn boss: đang khuất sau lưng La Hầu thì bước ra đã, rồi mới đánh tiếp.
    const veiled = !!sim.hunt && !!m.way && !rooted && !stay && sim.hunt.hides(at) && !sim.hunt.hides(m.way);
    if (!veiled && wall < 0 && !stay && sim.time >= a.nextAssist && subCmd.startSubCommanderKitSkill(sim, a, target, dist, sim.maxUnitX())) {
      unstick(sim, a, sim.hold);
      m.thinkAt = 0;
      continue;
    }
    if (!veiled && dist <= range + 14 + sim.bulkReach(a, target)) {
      if (Math.abs(target.x - a.x) > 3) a.facing = target.x >= a.x ? 1 : -1;
      if (sim.time < a.nextAttack) {
        // Giữa hai đòn, tướng dịch dần về chỗ của mình để cả đội vây quanh boss.
        if (sim.hunt && m.way && Math.hypot(m.way.x - at.x, m.way.y - at.y) > 0.55) walk(m.way);
        continue;
      }
      a.targetId = target.id;
      a.actionKind = 'basic';
      a.actionStart = sim.time;
      a.impact = sim.time + 260;
      a.actionEnd = sim.time + 520;
      a.nextAttack = sim.time + Math.round(a.attackInterval / (mods.aspd + sim.rushAspd('ally') + (moon ? CHUCUOI_TUNING.caydalentrang.allyAspdBonus : 0)));
      a.swings++;
      continue;
    }
    if (!m.way) continue;
    if (walk(m.way) < 0.08) m.thinkAt = Math.min(m.thinkAt, sim.time);
  }
  const spots = list.map((a) => ({ x: a.x, y: a.y }));
  spreadHeroes(sim.commander, list, { minX: 220, maxX: sim.maxUnitX(), minY: sim.laneTop, maxY: sim.laneBottom });
  list.forEach((a, i) => {
    if (a.alive) slide(sim, a, spots[i]);
  });
  settleMoving(list, before, 0.012 * dt);
}

// ------------------------------------------------------------ giữ làng: đứng gác, đứng dậy sau khi gục

/** Đặt các tướng của người chơi vào chỗ gác. */
export function setupHome(sim: AssaultSim): void {
  const posts = sim.raid.posts ?? [];
  const at = (id: HeroId): Pt => {
    const p = posts.find((o) => o.heroId === id);
    const hall = sim.buildings.find((b) => b.role === 'townhall')?.rect;
    return p ? sim.grid.nearestOpen(p.x, p.y) : sim.grid.nearestOpen((hall?.x ?? 19) + (hall?.size ?? 6) + 1, (hall?.y ?? 19) + (hall?.size ?? 6) + 1);
  };
  const c = sim.commander!;
  for (const [id, u] of [[sim.cmdState!.heroId, c] as const, ...sim.allyHeroes.map((a) => [a.heroId, a] as const)]) {
    const p = at(id);
    const f = toField(p.x, p.y);
    sim.homeOf.set(id, p);
    u.x = f.x;
    u.y = f.y;
    u.facing = sim.outward(f.x);
    sim.mind(u.id).home = p;
  }
}

/** Dời chỗ gác của một tướng (lúc đang xếp quân). */
export function moveHome(sim: AssaultSim, id: HeroId, p: Pt): void {
  const u = sim.cmdState!.heroId === id ? sim.commander! : sim.allyHeroes.find((a) => a.heroId === id);
  if (!u) return;
  const f = toField(p.x, p.y);
  sim.homeOf.set(id, p);
  u.x = f.x;
  u.y = f.y;
  u.facing = sim.outward(f.x);
  sim.mind(u.id).home = p;
}

/** Tướng gục đứng dậy ở chỗ gác sau một lúc. */
function reviveHome(sim: AssaultSim): void {
  const c = sim.commander!;
  const lead = sim.cmdState!.heroId;
  const place = (id: HeroId, u: { x: number; y: number; id: number }) => {
    const p = sim.homeOf.get(id);
    if (!p) return;
    const f = toField(p.x, p.y);
    u.x = f.x;
    u.y = f.y;
    sim.forgetMind(u.id);
    sim.mind(u.id).home = p;
  };
  for (const a of sim.allyHeroes) {
    if (a.alive || sim.time - a.deadAt < HOLD.reviveMs) continue;
    place(a.heroId, a);
    ready(sim, a, a.x, a.y);
    sim.mind(a.id).home = sim.homeOf.get(a.heroId) ?? null;
    a.hp = Math.round(a.maxHp * HOLD.reviveHp);
  }
  if (c.alive || sim.time - c.deadAt < HOLD.reviveMs) return;
  place(lead, c);
  c.alive = true;
  c.hp = Math.round(c.maxHp * HOLD.reviveHp);
  c.next = sim.time + 300;
  sim.events.push({ type: 'commander', t: sim.time, unit: c.id, state: 'enter', x: c.x, y: c.y });
}

// ------------------------------------------------------------ thả tướng, chuyển tướng

/** Thả một tướng xuống sân. Tướng đầu tiên được thả thì người chơi cầm luôn. */
export function deployHero(sim: AssaultSim, id: HeroId, x: number, y: number): boolean {
  if (sim.ended || !sim.waiting.has(id) || !canDrop(sim, toTile(x, y))) return false;
  sim.begin();
  sim.waiting.delete(id);
  const c = sim.commander!;
  if (sim.cmdState!.heroId === id) {
    c.x = x;
    c.y = y;
    c.alive = true;
    c.hp = c.maxHp;
    c.deadAt = 0;
    c.next = sim.time + 300;
    sim.mind(c.id).thinkAt = 0;
    sim.events.push({ type: 'commander', t: sim.time, unit: c.id, state: 'enter', x, y });
  } else {
    const a = sim.reserve.get(id)!;
    sim.reserve.delete(id);
    ready(sim, a, x, y);
    sim.allyHeroes.push(a);
    if (!c.alive) handOver(sim, id);
  }
  sim.raidQueue.push({ type: 'hero', t: sim.time, heroId: id, state: 'enter', x, y });
  return true;
}

function ready(sim: AssaultSim, a: RaidHero, x: number, y: number): void {
  a.x = x;
  a.y = y;
  a.alive = true;
  a.hp = a.maxHp;
  a.reviveAt = 0;
  a.deadAt = 0;
  a.nextAttack = sim.time + 400;
  a.nextAssist = sim.time + 1400;
  a.skillCd = [0, sim.time + 1400, sim.time + 3800, sim.time + 5500, sim.time + 6500];
  dropForms(a);
  sim.forgetMind(a.id);
}

/** Chuyển quyền điều khiển khi tướng đang cầm không còn trên sân. Tướng chưa thả thì về lại hàng chờ. */
export function handOver(sim: AssaultSim, id: HeroId): boolean {
  const out = sim.cmdState!.heroId;
  if (!sim.selectHero(id)) return false;
  sim.syncHomes();
  if (sim.waiting.has(out)) {
    const i = sim.allyHeroes.findIndex((a) => a.heroId === out);
    const [a] = sim.allyHeroes.splice(i, 1);
    a.hp = a.maxHp;
    sim.reserve.set(out, a);
  }
  return true;
}

/** Mỗi nhịp: báo tướng vừa gục, và chuyển sang tướng còn sống khi tướng đang cầm đã gục. */
export function tickHandOver(sim: AssaultSim): void {
  const c = sim.commander!;
  const lead = sim.cmdState!.heroId;
  const fell = (id: HeroId, x: number, y: number) => {
    if (sim.downed.has(id)) return;
    sim.downed.add(id);
    sim.raidQueue.push({ type: 'hero', t: sim.time, heroId: id, state: 'down', x, y });
  };
  for (const a of sim.allyHeroes) if (!a.alive) fell(a.heroId, a.x, a.y);
  if (sim.hold && !sim.field) reviveHome(sim);
  if (c.alive || sim.waiting.has(lead)) return;
  c.reviveAt = Infinity;
  fell(lead, c.x, c.y);
  if (sim.time - c.deadAt < SWAP_MS) return;
  const next = sim.allyHeroes.find((a) => a.alive);
  if (next) handOver(sim, next.heroId);
}
