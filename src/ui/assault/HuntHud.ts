/**
 * Phần giao diện riêng của trận Săn boss: thanh máu La Hầu ở đầu màn (ba pha, khiên, chiêu đang gồng),
 * lời báo lớn, và dải cận mặt mỗi khi sang pha.
 */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import type { Eclipse } from '../../battle/assault/hunt';
import type { SunZone } from '../../battle/assault/huntTypes';
import { HUNT, SUN_FIGHT, SUN_MOVES, type SunMoveId } from '../../config/hunt';
import { formatNumber } from '../../utils/format';
import { setBar, setText } from '../battle/write';
import { h } from '../dom';
import { BigTitle, type Title } from './BigTitle';

const clamp = (k: number): number => Math.max(0, Math.min(1, k));
const BOSS = 'La Hầu';

interface Line {
  tone: 'calm' | 'cast' | 'big' | 'open';
  name: string;
  hint: string;
  k: number;
}

/** Vùng sẽ nổ sớm nhất trong các vùng đang báo của chiêu `move` (hoặc của mọi chiêu). */
function soonest(e: Eclipse, move?: SunMoveId): SunZone | undefined {
  return e.zones.filter((z) => !z.struck && e.clock >= z.warnAt && e.clock < z.hitAt && (!move || z.move === move)).sort((a, b) => a.hitAt - b.hitAt)[0];
}

/** Boss đang làm gì, né thế nào, còn bao lâu tới cú nổ. */
function lineOf(sim: AssaultSim, e: Eclipse): Line {
  const { act, clock, unit: u } = e;
  if (!u.alive) return { tone: 'calm', name: 'Đã gục', hint: '', k: 0 };
  if (sim.phase === 'scout') return { tone: 'calm', name: `${formatNumber(u.maxHp)} máu`, hint: 'Thả người đầu tiên thì trận bắt đầu', k: 0 };
  if (act?.id === 'awaken') return { tone: 'calm', name: 'Đang thức dậy', hint: 'Đứng sát sẽ bị đẩy lùi', k: 0 };
  if (act?.id === 'totality') {
    const { roar, hold } = SUN_FIGHT.totality;
    const lit = e.zones.some((z) => z.part === 'dark' && clock >= z.warnAt);
    return { tone: 'big', name: SUN_MOVES.totality.name, hint: lit ? 'Phá khiên, hoặc vào vòng sáng' : 'Phá khiên trước khi trời tối hẳn', k: clamp((clock - act.start) / (roar + hold)) };
  }
  if (e.open && act?.id === 'weak') return { tone: 'open', name: 'Kiệt sức', hint: 'Giáp mỏng, dồn chiêu ngay', k: clamp(1 - (clock - act.start) / (act.end - act.start)) };
  const own = act && act.id !== 'weak' ? act.id : undefined;
  const next = (own && soonest(e, own)) || soonest(e);
  if (next) return { tone: next.part === 'sun' ? 'big' : 'cast', name: SUN_MOVES[next.move].name, hint: SUN_MOVES[next.move].tip, k: clamp((clock - next.warnAt) / Math.max(1, next.hitAt - next.warnAt)) };
  if (e.blades.length) return { tone: 'cast', name: SUN_MOVES.wheel.name, hint: 'Lưỡi hái đang quay về', k: clamp((clock - e.blades[0].at[0]) / (e.blades[0].at[3] - e.blades[0].at[0])) };
  if (own) return { tone: 'cast', name: SUN_MOVES[own].name, hint: SUN_MOVES[own].tip, k: 1 };
  if (sim.time < u.stunnedUntil) return { tone: 'open', name: 'Đang choáng', hint: 'Dồn chiêu vào', k: 1 };
  return { tone: 'calm', name: `Pha ${e.phase + 1}`, hint: `Nhật thực ${HUNT.phases[e.phase].toLowerCase()}`, k: 0 };
}

/** Dải cận mặt La Hầu, và màu lời báo: lửa lúc boss ra đòn, vàng lúc boss sơ hở. */
const FACE = 'assets/heroes/nhatthuc/canmat.webp';
const SUN = '#ff8a4a';
const OPEN = '#ffe08a';

export class HuntHud {
  private readonly pct = h('b.rd-pct', { title: `Máu còn lại của ${BOSS}` }, '100%');
  private readonly stage = h('small');
  private readonly trail = h('b');
  private readonly fill = h('i');
  private readonly ward = h('u');
  private readonly lineFill = h('i');
  private readonly lineName = h('strong');
  private readonly lineHint = h('span');
  private readonly line = h('div.bb-line', { 'aria-live': 'polite' }, this.lineFill, this.lineName, this.lineHint);
  private readonly life = h('div.foe-life.bb-life', {}, this.trail, this.fill, this.ward, h('em', {}, ...HUNT.levels.map((at) => h('s.phase', { style: `left:${at * 100}%` }))));
  /** Các phần của khung giữa màn, đặt vào khung điểm của AssaultHud. */
  readonly parts: HTMLElement[];
  private readonly banner: BigTitle;

  constructor(root: HTMLElement, time: HTMLElement) {
    this.banner = new BigTitle(root, 'sun-title');
    this.parts = [h('div.rd-line', {}, time, h('strong.hb-name', {}, BOSS, this.stage), this.pct), this.life, this.line];
  }

  update(sim: AssaultSim): void {
    const e = sim.hunt!;
    const { unit: u } = e;
    const rate = u.alive ? clamp(u.hp / u.maxHp) : 0;
    setText(this.pct, `${Math.ceil(rate * 100)}%`);
    setText(this.stage, `Pha ${e.phase + 1}/${HUNT.phases.length}`);
    setBar(this.fill, rate);
    setBar(this.trail, rate);
    const ward = u.alive ? e.wardLeft(sim.time) : 0;
    setBar(this.ward, ward);
    this.life.classList.toggle('warded', ward > 0);
    const phase = String(e.phase);
    if (this.life.dataset.phase !== phase) this.life.dataset.phase = phase;
    const line = lineOf(sim, e);
    if (this.line.dataset.tone !== line.tone) this.line.dataset.tone = line.tone;
    setText(this.lineName, line.name);
    setText(this.lineHint, line.hint);
    this.lineFill.style.transform = `scaleX(${line.k.toFixed(3)})`;
  }

  // ------------------------------------------------------------ lời báo lớn

  enter(): void {
    this.banner.show({ small: 'Thần Nhật Thực', big: BOSS, line: 'Bãi đất này ta canh. Muốn qua thì bước lên.', css: SUN, ms: 2300, face: FACE });
  }

  /** Sang pha `n` (1 hoặc 2). */
  phase(n: number): void {
    this.banner.show({ small: `Pha ${n + 1}`, big: `Nhật thực ${HUNT.phases[n].toLowerCase()}`, line: n > 1 ? 'Mặt trời tắt rồi. Các ngươi thấy đường không?' : 'Nắng chỉ còn một vành. Ở lại đến hết đi.', css: SUN, ms: 2500, face: FACE });
  }

  /** La Hầu đang sơ hở. */
  open(big: string, line: string, ms: number): void {
    this.banner.show({ big, line, css: OPEN, ms: Math.min(ms, 2200) });
  }

  fallen(): void {
    this.banner.show({ small: BOSS, big: 'Đã gục', line: 'Đánh hay lắm. Trời sáng rồi.', css: OPEN, ms: 3600 });
  }

  /** Lời báo của phe mình: nhường chỗ khi đang có lời báo về La Hầu. */
  title(t: Title): void {
    if (!this.banner.shown) this.banner.show(t);
  }

  destroy(): void {
    this.banner.clear();
  }
}
