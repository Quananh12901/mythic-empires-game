/**
 * Khoảng cách giữa hai thân trên sân trống. Mọi chiêu lướt đều đáp sát đối thủ, và thân to (Kael hóa rồng, Pháp Tướng,
 * Mahoraga, boss) rộng hơn chỗ đáp, nên không có gì tách ra thì hai hình đứng chồng lên nhau tới hết trận.
 *
 * Hai việc đi cùng nhau: người đánh thân to thì với xa hơn đúng phần thân lồi ra (`bodyPad`), và cuối mỗi nhịp ai đứng lọt
 * vào thân đối thủ thì trượt dần ra (`keepApart`). Khoảng cách giữ luôn nhỏ hơn tầm đánh, nên không ai bị đẩy khỏi tầm.
 */
import { isBossId } from '../../config/bosses';
import { isGiant } from '../../config/giant';
import { KAEL } from '../../config/kael';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import { shikiPad } from '../heroes/megumi/defenseShiki';
import type { AssaultSim } from './AssaultSim';
import { slide } from './move';

/** Nửa bề ngang của tướng thường (px sân trận). */
const HERO = 40;
/** Phần thân lồi ra so với tướng thường, đo trên tranh vẽ. */
const PAD = { dragon: 44, giant: 46, boss: 0 } as const;
/** Kael hóa rồng vung tay dài hơn hệ số tầm có sẵn chừng này, để đứng ngoài thân mình vẫn đánh tới. */
const DRAGON_REACH = 16;
/** Hai thân to mấy cũng chỉ giữ cách nhau tới đây, để đòn quét quanh mình vẫn với tới. */
const MAX_GAP = 140;
/** Lính và quái thường đánh rất gần: khoảng cách giữ phải nhỏ hơn tầm của chúng, kể cả khi đứng trước sau. */
const SMALL_GAP = { hero: 56, small: 40 } as const;
/** Tốc độ trượt ra (px mỗi giây): khi lọt vào thân nhau, và khi chỉ đứng che nhau theo hàng dọc. */
const PUSH = 320;
const TURN = 130;
/** Hai tướng đứng trước sau trong chừng này (px dọc) thì hình vẫn che nhau, nên xoay ra đứng cạnh nhau. */
const TALL = 74;
const SIDE = 0.72;
/** Hai thân to cùng phe đứng lệch nhau chừng này (px dọc), và tốc độ dạt ra. */
const ROW = 40;
const ROW_PUSH = 110;

/** Phần thân lồi ra ngoài cỡ tướng thường. Chỉ tính trên sân trống; các trận trong làng giữ nguyên tầm cũ. */
export function bodyPad(sim: AssaultSim, u: GuardFoe): number {
  if (!('kind' in u)) return grown(u, !!u.dragon);
  if (u.shiki) return shikiPad(u);
  if (u.beast) return isBossId(u.beast) ? PAD.boss : 0;
  if (u === sim.commander) return grown(sim.cmdState!, sim.cmdState!.dragon);
  return u.guard ? grown(u.guard, !!u.guard.dragon) : 0;
}

const grown = (form: Parameters<typeof isGiant>[0], dragon: boolean): number => (dragon ? PAD.dragon : isGiant(form) ? PAD.giant : 0);

/** `by` đánh `foe` thì với thêm được bao nhiêu so với tầm của mình. */
export function bulkReach(sim: AssaultSim, by: GuardFoe, foe: GuardFoe): number {
  const dragon = by === sim.commander ? sim.cmdState!.dragon : 'kind' in by ? by.guard?.dragon : by.dragon;
  return bodyPad(sim, foe) + (dragon ? DRAGON_REACH : 0);
}

interface Bulk {
  u: GuardFoe;
  ally: boolean;
  /** Nửa bề ngang. */
  r: number;
  /** Tướng, thức thần, boss: hình cao, che nhau thì khó nhìn. */
  big: boolean;
  hero: boolean;
  /** Dễ bị đẩy tới đâu; 0 là đứng nguyên. */
  give: number;
}

const casting = (sim: AssaultSim, u: GuardFoe) => (u === sim.commander ? sim.cmdState!.cast : null);

/** Đang bay qua đầu, đang lao hoặc lướt theo chiêu: chưa tính là chạm thân. */
function passing(sim: AssaultSim, u: GuardFoe): boolean {
  if ('kind' in u && (u.shiki?.id === 'nue' || (u.kind >= 0 && !u.shiki && sim.flies(u.kind)))) return true;
  if ('kind' in u && u.shiki?.action?.kind === 'mahoRush') return true;
  // Kael tự đánh đang chạy từ kẻ này sang kẻ khác.
  if (('kind' in u ? u.guard?.cast : u.castSkill)?.chase) return true;
  const cast = casting(sim, u);
  if (!cast) return false;
  const age = sim.time - cast.start;
  if (cast.kind === 'chase') return age < KAEL.chase.dashEnd;
  return !!cast.cloud || (!!cast.dashEnd && age >= (cast.dashStart ?? 0) && age <= cast.dashEnd);
}

function bulk(sim: AssaultSim, u: GuardFoe): Bulk {
  const unit = 'kind' in u ? u : null;
  const boss = !!unit?.beast && isBossId(unit.beast);
  const big = !unit || !!unit.guard || !!unit.shiki || unit === sim.commander || boss;
  const r = HERO + bodyPad(sim, u);
  const held = sim.time < (u.rootedUntil ?? 0) || (u === sim.commander && sim.steered) || unit?.id === sim.pilotShikiId;
  return { u, ally: !unit || unit.side === 'ally', r, big, hero: big && !boss && !unit?.shiki, give: held ? 0 : boss ? 0.002 : 1 / r };
}

/** Dời một người. Tướng đang tung chiêu tại chỗ thì dời luôn mốc của chiêu, không thì chiêu kéo tướng về chỗ cũ. */
function shift(sim: AssaultSim, u: GuardFoe, dx: number, dy: number): void {
  const from = { x: u.x, y: u.y };
  u.x += dx;
  u.y += dy;
  slide(sim, u, from);
  const cast = casting(sim, u);
  if (!cast) return;
  const age = sim.time - cast.start;
  const [mx, my] = [u.x - from.x, u.y - from.y];
  if (!cast.dashEnd || age <= (cast.dashStart ?? 0)) {
    cast.fromX += mx;
    cast.fromY += my;
  }
  if (!cast.dashEnd || age >= cast.dashEnd) {
    cast.toX += mx;
    cast.toY += my;
  }
}

/**
 * Hai thân to cùng phe đứng trùng chỗ (Mahoraga với voi, hai tướng địch cùng vây một người): lệch nhau theo hàng dọc, con to
 * đứng phía sau để không che con nhỏ. Các tướng của người chơi đã có `spreadHeroes` lo.
 */
function stagger(sim: AssaultSim, side: readonly Bulk[], dt: number): void {
  for (let i = 0; i < side.length; i++) {
    for (let j = i + 1; j < side.length; j++) {
      const [a, b] = [side[i], side[j]];
      const give = a.give + b.give;
      if (!give || (a.hero && b.hero && a.ally)) continue;
      if (Math.abs(b.u.x - a.u.x) >= ((a.r + b.r) / 2) * SIDE) continue;
      const behind = Math.abs(a.r - b.r) > 8 ? a.r > b.r : a.u.y !== b.u.y ? a.u.y < b.u.y : i % 2 === 0;
      const need = ROW - (behind ? b.u.y - a.u.y : a.u.y - b.u.y);
      if (need <= 0) continue;
      const step = (behind ? 1 : -1) * Math.min(need, (ROW_PUSH * dt) / 1000);
      const k = b.give / give;
      if (k < 1) shift(sim, a.u, 0, -step * (1 - k));
      if (k > 0) shift(sim, b.u, 0, step * k);
    }
  }
}

/** Cuối mỗi nhịp trên sân trống: tách những người khác phe đang đứng lọt vào thân nhau. */
export function keepApart(sim: AssaultSim, dt: number): void {
  const all: GuardFoe[] = [...sim.units.filter((u: DefenseUnit) => u.alive), ...sim.allyHeroes.filter((a) => a.alive)];
  const list = all.filter((u) => !passing(sim, u)).map((u) => bulk(sim, u));
  const foes = list.filter((b) => !b.ally);
  stagger(sim, list.filter((b) => b.big && b.ally), dt);
  stagger(sim, foes.filter((b) => b.big), dt);
  for (const a of list) {
    if (!a.ally) continue;
    for (const b of foes) {
      const gap = a.big && b.big ? Math.min(MAX_GAP, a.r + b.r) : a.big || b.big ? SMALL_GAP.hero : SMALL_GAP.small;
      const dx = b.u.x - a.u.x;
      if (Math.abs(dx) >= gap) continue;
      const dy = b.u.y - a.u.y;
      const d = Math.hypot(dx, dy * 1.4);
      const side = gap * SIDE;
      const veiled = a.big && b.big && Math.abs(dx) < side && Math.abs(dy) < TALL;
      const give = a.give + b.give;
      if ((d >= gap && !veiled) || !give) continue;
      // Trùng hẳn chỗ thì phe mình lùi về phía mình, phe địch về phía địch.
      const dir = Math.abs(dx) > 1 ? Math.sign(dx) : 1;
      let mx = 0;
      let my = 0;
      if (d < gap) {
        const step = Math.min(gap - d, (PUSH * dt) / 1000);
        const [nx, ny] = d > 1 ? [dx / d, dy / d] : [dir, 0];
        mx = nx * step;
        my = ny * step;
      }
      if (veiled) mx += dir * Math.min(side - Math.abs(dx), ((d < gap ? PUSH : TURN) * dt) / 1000);
      const k = b.give / give;
      if (k < 1) shift(sim, a.u, -mx * (1 - k), -my * (1 - k));
      if (k > 0) shift(sim, b.u, mx * k, my * k);
    }
  }
}
