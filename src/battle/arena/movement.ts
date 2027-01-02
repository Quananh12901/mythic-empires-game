/** Di chuyển trên sân Đấu trường: chỗ đứng quanh đích, áp sát, lùi, tách nhau ra và lướt theo đường của chiêu. */
import type { BattleSim } from '../BattleSim';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { SKILL_TUNING } from '../../config/heroes';
import { KAEL } from '../../config/kael';
import { MEGUMI_CHANNEL, SHIKIGAMI } from '../../config/megumi';
import { FOREST_UNITS, forestIdOf } from '../../config/forest';
import { isBossId } from '../../config/bosses';
import { ARENA, type DashMove, type Unit, SLOT_DY, WIDE_PUSH } from './types';

/**
 * Chỗ đứng đánh của đối thủ quanh mục tiêu. Các đối thủ cùng nhắm một mục tiêu chia nhau chỗ theo
 * thứ tự mã: ngang hàng phía mình, hai chỗ lệch sâu ±24, rồi sang phía bên kia.
 * Khoảng cách ngang theo tầm đánh: quái thường khoảng 58 đến 64px, boss xa hơn.
 */
export function slotFor(sim: BattleSim, u: Unit, target: Unit): { x: number; y: number } {
  const ranged = isRanged(u);
  const crowd = sim.units.filter((o) => o.alive && o.team === u.team && (!ranged || isRanged(o)) && !sim.ctxOf(o) && o.action?.kind !== 'spawn' && sim.nearest(o) === target);
  crowd.sort((a, b) => a.id - b.id);
  const i = Math.max(0, crowd.indexOf(u));
  const pad = Math.max(0, sim.bodyGap(u, target) - 58);
  // Quái đánh xa giữ cự ly gần hết tầm bắn, không chen vào hàng đầu.
  const near = (ranged ? sim.reach(u) * 0.85 : Math.max(56, Math.min(sim.reach(u) - 6, 96))) + pad;
  const sideOf = (x: number) => (x >= target.x ? 1 : -1);
  // Quái đánh xa ở lại phía của mình, không băng qua tướng.
  let side = crowd.length && !ranged ? sideOf(crowd[0].x) : sideOf(u.x);
  const ring = [
    { dx: near, dy: 0 },
    { dx: near + 6, dy: -SLOT_DY },
    { dx: near + 6, dy: SLOT_DY },
  ];
  let k = i;
  if (k >= ring.length) {
    if (!ranged) side = -side;
    k = (k - ring.length) % ring.length;
  }
  let x = target.x + side * ring[k].dx;
  // Sát mép sân thì sang phía bên kia; chiều sâu ra ngoài sàn thì lật lại.
  if (x < 40 || x > ARENA.width - 40) x = target.x - side * ring[k].dx;
  let y = target.y + ring[k].dy;
  if (y < ARENA.floorTop || y > ARENA.floorBottom) y = target.y - ring[k].dy;
  return { x, y };
}

/** Quái phóng đạn từ xa. */
export function isRanged(u: Unit): boolean {
  const fid = forestIdOf(u.look);
  return !!fid && FOREST_UNITS[fid].attack.releaseAt !== undefined;
}

/** Khoảng cách tối thiểu tới mép sân. Boss to nên đứng lùi vào trong để không tràn ra ngoài khung hình. */
export function edge(u: Unit): number {
  const fid = forestIdOf(u.look);
  // Boss cầm vũ khí dài (búa, gậy) nên phần tranh rộng hơn thân nhiều: 130 vẫn để lộ búa ra ngoài mép phải.
  return 40 + (isBossId(fid) ? 150 : 0);
}

export function moveTo(sim: BattleSim, u: Unit, gx: number, gy: number, target: { x: number }, dt: number): void {
  // Đứng trong Bát Trận Đồ: không bước đi được, vẫn quay mặt và ra đòn.
  if (u.snareUntil !== undefined && sim.time < u.snareUntil) {
    sim.face(u, target.x - u.x);
    sim.setMoving(u, false);
    return;
  }
  const dx = gx - u.x;
  const dy = gy - u.y;
  const len = Math.hypot(dx, dy * 1.4) || 1;
  const step = Math.min(len, (effectiveMoveSpeed(sim, u) * dt) / 1000);
  u.x += (dx / len) * step;
  u.y += ((dy * 1.4) / len) * step * 0.7;
  u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y));
  u.x = Math.min(ARENA.width - edge(u), Math.max(edge(u), u.x));
  sim.face(u, target.x - u.x);
  sim.setMoving(u, step > 0.01);
}

export function moveToward(sim: BattleSim, u: Unit, target: Unit, dt: number): void {
  // đứng lệch sang bên của mục tiêu, ngang hàng với nó
  const side = u.x <= target.x ? -1 : 1;
  const gx = target.x + side * (sim.reachTo(u, target) - 14);
  const gy = target.y;
  const dx = gx - u.x;
  const dy = gy - u.y;
  const len = Math.hypot(dx, dy * 1.4) || 1;
  const step = Math.min(len, (effectiveMoveSpeed(sim, u) * dt) / 1000);
  u.x += (dx / len) * step;
  u.y += ((dy * 1.4) / len) * step * 0.7;
  u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y));
  u.x = Math.min(ARENA.width - 40, Math.max(40, u.x));
  sim.face(u, target.x - u.x);
  sim.setMoving(u, step > 0.01);
}

/**
 * Địch đã bị dồn sát mép sân nên không lùi được nữa: tướng lùi dần ra cho đủ khoảng cách.
 * Không có bước này thì tướng lướt vào địch ở mép sân sẽ đứng trùng lên nó tới hết trận.
 */
export function backOff(hero: Unit, foe: Unit, side: number, gap: number): void {
  if (hero.action?.dash || hero.action?.cloud) return;
  const missing = gap - Math.abs(foe.x - hero.x);
  if (missing <= 0.01) return;
  const x = hero.x - side * Math.min(missing, WIDE_PUSH);
  hero.x = Math.min(ARENA.width - edge(hero), Math.max(edge(hero), x));
}

/** Chiêu lướt xuyên qua hoặc bay qua đầu hàng địch: Nhai Tí tan vào bóng, Dương Tiễn hóa chim ưng, Kael lướt trong Bão Quyền và ở trên không khi tung Pháp Tướng Quyền. */
const PASSES: ReadonlySet<string> = new Set(['nhaitiSkill1', 'nhaitiSkill2', 'duongtienSkill1', 'storm', 'dragonAvatar']);

/** Đẩy các đơn vị cùng phe ra khỏi nhau để không chồng hình. */
export function separate(sim: BattleSim): void {
  const alive = sim.units.filter((u) => u.alive);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      // Vật boss dựng thì đứng yên; boss đang tan vào bóng tối thì không xô ai.
      if (a.prop || b.prop || (a.boss && a.untargetable) || (b.boss && b.untargetable)) continue;
      if (a.team !== b.team) {
        // Đối thủ không được đứng đè hay đi xuyên qua tướng: giữ khoảng cách ngang tối thiểu, chỉ đẩy đối thủ.
        const hero = sim.heroSide(a) && (a.team === 'hero' || !sim.heroSide(b)) ? a : b;
        const foe = hero === a ? b : a;
        // Hành Tự Bí lướt xuyên qua hàng địch: không đẩy địch theo trong lúc lướt.
        const passing = (w: Unit) =>
          (w.action?.kind === 'diephamSkill1' && !!w.action.dash && sim.time < w.action.start + w.action.dash.endOffset) ||
          // Long Thần Truy Kích chạy từ kẻ này sang kẻ khác và lao xuyên qua: không xô ai.
          (w.action?.kind === 'dragonChase' && sim.time < w.action.start + KAEL.chase.dashEnd) ||
          // Lao Húc tự đặt vị trí từng bước, dừng sẵn ở đúng khoảng cách.
          w.action?.kind === 'mahoRush' ||
          (!!w.action?.dash && PASSES.has(w.action.kind) && sim.time < w.action.start + w.action.dash.endOffset);
        if (passing(a) || passing(b)) continue;
        // Hai thân thường 58, nhỏ hơn tầm đánh 68 - 4. Rồng hay boss to thì giãn thêm, và reachTo cộng đúng phần đó.
        const gap = sim.bodyGap(hero, foe);
        const dxh = foe.x - hero.x;
        if (sim.wideHalf(hero) !== null || sim.wideHalf(foe) !== null) {
          // Thân rộng thì khoảng phải giãn lớn: đẩy dần mỗi bước để hình không nhảy, thức thần và địch cùng lùi.
          const need = gap - Math.abs(dxh);
          if (Math.abs(foe.y - hero.y) < 30 && need > 0) {
            const side = dxh !== 0 ? Math.sign(dxh) : -foe.facing;
            const step = Math.min(need, WIDE_PUSH);
            const share = hero.shiki ? 0.5 : 1;
            const at = (w: Unit, x: number) => Math.min(ARENA.width - edge(w), Math.max(edge(w), x));
            foe.x = at(foe, foe.x + side * step * share);
            if (share < 1) hero.x = at(hero, hero.x - side * step * (1 - share));
            else backOff(hero, foe, side, gap - need + step);
          }
          continue;
        }
        if (Math.abs((foe.y - hero.y) * 2) < 44 && Math.abs(dxh) < gap) {
          const side = dxh !== 0 ? Math.sign(dxh) : -foe.facing;
          foe.x = Math.min(ARENA.width - edge(foe), Math.max(edge(foe), hero.x + side * gap));
          backOff(hero, foe, side, gap);
        }
        continue;
      }
      const dx = b.x - a.x;
      const dy = (b.y - a.y) * 2;
      const d = Math.hypot(dx, dy);
      // Hai thức thần cùng phe: con to cần chỗ rộng hơn để không đứng lồng vào nhau.
      const min = a.shiki && b.shiki ? Math.max(54, 0.6 * (SHIKIGAMI[a.shiki].body + SHIKIGAMI[b.shiki].body)) : 54;
      if (d > 0 && d < min) {
        const push = (min - d) / 2 / d;
        a.x -= dx * push * 0.5;
        b.x += dx * push * 0.5;
        a.y -= (dy / 2) * push * 0.5;
        b.y += (dy / 2) * push * 0.5;
        // Đứng sát mép thì không bị đồng đội đẩy ra ngoài sân.
        for (const w of [a, b]) {
          w.x = Math.min(ARENA.width - edge(w), Math.max(edge(w), w.x));
          w.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, w.y));
        }
      }
    }
  }
}

export function dashPosition(u: Unit, d: DashMove, elapsed: number): void {
  const back = d.windBack ?? 0;
  const dir = Math.sign(d.toX - d.fromX) || u.facing;
  const startX = d.fromX - dir * back;
  if (elapsed <= d.startOffset) {
    // Lùi lấy đà (nếu có), giảm tốc dần ở cuối pha.
    const k = back > 0 ? 1 - Math.pow(1 - Math.min(1, elapsed / Math.max(1, d.startOffset)), 2) : 0;
    u.x = d.fromX - dir * back * k;
    u.y = d.fromY;
    return;
  }
  if (elapsed >= d.endOffset) {
    u.x = d.toX;
    u.y = d.toY;
    return;
  }
  const raw = (elapsed - d.startOffset) / Math.max(1, d.endOffset - d.startOffset);
  const e = 1 - Math.pow(1 - raw, 2.4);
  u.x = startX + (d.toX - startX) * e;
  u.y = d.fromY + (d.toY - d.fromY) * e;
}

export function effectiveMoveSpeed(sim: BattleSim, u: Unit): number {
  let sp = u.moveSpeed;
  if (u.dragon) sp *= SKILL_TUNING.longhoa.moveMult;
  if (sim.time < u.empowerUntil) sp *= 1 + MEGUMI_CHANNEL.move;
  if (sim.time < u.hasteUntil) sp *= CHUCUOI_TUNING.nguyetanh.hasteMult;
  if (sim.hostileDomain(u)) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
  if (sim.time < u.slowedUntil) sp *= CHUCUOI_TUNING.tramcanhda.slowFactor;
  return sp;
}
