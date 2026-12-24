/**
 * Phần giao diện riêng của Thú triều: thanh máu từng boss kèm chiêu đang tung, lời báo lớn giữa màn, bảng chọn Ân Điển.
 * Số đợt, đồng hồ và phần làng còn đứng nằm ở AssaultHud.
 */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import type { TideBoss } from '../../battle/assault/tideTypes';
import type { BlessingId } from '../../config/blessings';
import { BOSSES, bossMove } from '../../config/bosses';
import { isSilenced } from '../../config/counters';
import { TIDE, TIDE_BLESSING_TEXT, TIDE_BOSS, TIDE_HINTS } from '../../config/tide';
import { formatNumber } from '../../utils/format';
import { BlessingPicker } from '../defense/BlessingPicker';
import { h } from '../dom';

const label = (el: HTMLElement, value: string): void => {
  if (el.textContent !== value) el.textContent = value;
};
const clamp = (k: number): number => Math.max(0, Math.min(1, k));
const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** Dòng dưới thanh máu: boss đang làm gì, né thế nào, còn bao lâu tới cú nổ. */
interface Line {
  tone: 'calm' | 'cast' | 'big' | 'open';
  name: string;
  hint: string;
  k: number;
}

function lineOf(sim: AssaultSim, b: TideBoss): Line {
  const t = sim.time;
  const u = b.unit;
  const { phases } = BOSSES[b.id];
  if (!u.alive) return { tone: 'calm', name: 'Đã gục', hint: 'Sắp đứng dậy lần nữa', k: 0 };
  if (t < b.braceUntil) return { tone: 'big', name: phases[b.phase - 1].name, hint: 'Đang gồng, lùi ra', k: clamp(1 - (b.braceUntil - t) / TIDE_BOSS.braceMs) };
  const mine = sim.tide!.zones.filter((z) => z.by === u.id);
  const waiting = mine.filter((z) => !z.struck).sort((p, q) => p.hitAt - q.hitAt);
  const act = b.act && t < b.act.end ? b.act : null;
  const m = act?.move ?? bossMove(waiting[0]?.move ?? '');
  if (m) {
    const say = (k: number): Line => ({ tone: m.big ? 'big' : 'cast', name: m.name, hint: TIDE_HINTS[m.id] ?? m.hint, k: clamp(k) });
    const next = waiting.find((z) => z.move === m.id);
    if (next) return say((t - next.warnAt) / Math.max(1, next.hitAt - next.warnAt));
    // Nổ xong mà vùng còn cắn (bão tuyết, tia nắng) thì vẫn phải tránh.
    if (m.big && mine.some((z) => z.move === m.id && z.every && t < z.endAt)) return say(1);
    if (act && t < act.hitAt + 180) return say((t - act.start) / Math.max(1, act.hitAt - act.start));
  }
  if (t < u.stunnedUntil) return { tone: 'open', name: 'Đang choáng', hint: 'Dồn chiêu vào!', k: 1 };
  if (isSilenced(u, t)) return { tone: 'calm', name: 'Bị câm lặng', hint: 'Chưa tung được chiêu', k: 0 };
  return { tone: 'calm', name: `Giai đoạn ${b.phase}/${phases.length}`, hint: phases[b.phase - 1].name, k: 0 };
}

/** Thanh máu của một boss. */
class BossRow {
  private readonly hp = h('span.td-hp');
  private readonly pct = h('b');
  private readonly trail = h('b');
  private readonly fill = h('i');
  private readonly ward = h('u');
  private readonly lineFill = h('i');
  private readonly lineName = h('strong');
  private readonly lineHint = h('span');
  private readonly line = h('div.bb-line', {}, this.lineFill, this.lineName, this.lineHint);
  readonly el: HTMLElement;

  constructor(b: TideBoss) {
    const def = BOSSES[b.id];
    this.el = h(
      'div.boss-bar.td-boss.frame',
      { style: `--boss:${def.css}` },
      h('div.bb-head', {}, h('strong', {}, def.name), h('span.bb-pct', {}, this.hp, this.pct)),
      h('div.foe-life.bb-life', {}, this.trail, this.fill, this.ward, h('em', {}, ...def.phases.filter((p) => p.at > 0 && p.at < 1).map((p) => h('s.phase', { style: `left:${p.at * 100}%` })))),
      this.line,
    );
  }

  update(sim: AssaultSim, b: TideBoss): void {
    const u = b.unit;
    const rate = u.alive ? clamp(u.hp / u.maxHp) : 0;
    label(this.hp, `${formatNumber(Math.max(0, Math.ceil(u.alive ? u.hp : 0)))} máu`);
    label(this.pct, `${Math.ceil(rate * 100)}%`);
    this.fill.style.width = this.trail.style.width = `${rate * 100}%`;
    this.ward.style.width = `${sim.time < (u.wardUntil ?? 0) ? clamp((u.wardHp ?? 0) / (u.maxHp * 0.12)) * 100 : 0}%`;
    if (this.el.dataset.phase !== String(b.phase)) this.el.dataset.phase = String(b.phase);
    const line = lineOf(sim, b);
    if (this.line.dataset.tone !== line.tone) this.line.dataset.tone = line.tone;
    label(this.lineName, line.name);
    label(this.lineHint, line.hint);
    this.lineFill.style.transform = `scaleX(${line.k.toFixed(3)})`;
  }
}

export interface TideTitle {
  small: string;
  big: string;
  /** Câu boss nói. */
  line?: string;
  css?: string;
  ms: number;
}

/** Các lời báo nối nhau: lời trước hiện đủ lâu rồi mới tới lời sau. */
class Turns {
  private list: { show: () => void; hold: number }[] = [];
  private left = 0;

  add(show: () => void, hold: number): void {
    this.list.push({ show, hold });
  }

  /** Vừa có một lời hiện thẳng, không qua hàng chờ: các lời sau đợi nó `ms`. */
  hold(ms: number): void {
    this.left = ms;
  }

  tick(dt: number): void {
    this.left -= dt;
    const next = this.left <= 0 ? this.list.shift() : undefined;
    if (!next) return;
    this.left = next.hold;
    next.show();
  }
}

/** Dòng báo ngắn đứng ít nhất chừng này (ms) trước khi nhường cho dòng sau. */
const NOTE_HOLD_MS = 1300;

export class TideHud {
  /** Các thanh máu boss: ở cột trái trên màn ngang để khỏi che làng, dưới thanh điểm trên điện thoại dọc. */
  readonly bars = h('div.td-bosses');
  private readonly rows = new Map<number, BossRow>();
  private readonly picker: BlessingPicker;
  private banner: HTMLElement | null = null;
  private bannerTimer = 0;
  private last = performance.now();
  /** Dòng báo ngắn và lời báo lớn chờ tới lượt. Trong lúc chọn Ân Điển thì cả hai đứng lại. */
  private readonly notes = new Turns();
  private readonly titles = new Turns();
  /** Đã báo phá kỷ lục trong trận này. */
  private broke = false;

  constructor(
    private root: HTMLElement,
    private best: number,
    onBless: (id: BlessingId) => void,
    private say: (text: string, ms: number, tone?: 'info' | 'bad') => void,
  ) {
    this.picker = new BlessingPicker(root, onBless, TIDE_BLESSING_TEXT);
  }

  /** Hàng biểu tượng các Ân Điển đang có. */
  get owned(): HTMLElement {
    return this.picker.owned;
  }

  /** Mép dưới của các thanh máu boss (px CSS trong cửa sổ), 0 khi chúng không nằm giữa màn. */
  barsBottom(): number {
    if (!this.rows.size) return 0;
    const r = this.bars.getBoundingClientRect();
    return r.right > innerWidth / 2 ? r.bottom : 0;
  }

  update(sim: AssaultSim): void {
    const now = performance.now();
    // Tab vừa mở lại sau một lúc ẩn: không để giờ chọn thẻ nhảy vọt.
    const dt = Math.min(250, now - this.last);
    this.last = now;
    const offer = sim.ended ? null : (sim.blessings?.offer ?? null);
    this.picker.update(offer, sim.blessings?.stacks ?? {}, dt);
    if (!offer) {
      this.titles.tick(dt);
      // Lời báo lớn đang hiện thì dòng ngắn bị ẩn (assault.css), nên chờ tới khi nó tắt.
      if (!this.banner) this.notes.tick(dt);
    }
    const { bosses } = sim.tide!;
    for (const b of bosses) {
      let row = this.rows.get(b.unit.id);
      if (!row) {
        this.rows.set(b.unit.id, (row = new BossRow(b)));
        this.bars.append(row.el);
      }
      row.update(sim, b);
    }
    for (const [id, row] of this.rows) {
      if (bosses.some((b) => b.unit.id === id)) continue;
      row.el.remove();
      this.rows.delete(id);
    }
  }

  /** Dòng báo ngắn dưới thanh điểm, xếp sau những dòng đang chờ. */
  note(text: string, ms: number, tone: 'info' | 'bad' = 'info'): void {
    this.notes.add(() => this.say(text, ms, tone), Math.min(ms, NOTE_HOLD_MS));
  }

  /** Lời báo lớn giữa màn, hiện ngay và thay lời cũ. */
  title(t: TideTitle): void {
    this.titles.hold(t.ms);
    this.show(t);
  }

  private show(t: TideTitle): void {
    this.clearTitle();
    this.banner = h('div.boss-phase.td-title', { style: `--boss:${t.css ?? '#ffd76a'};animation-duration:${t.ms}ms`, role: 'status' }, h('span', {}, t.small), h('strong', {}, t.big), t.line ? h('q', {}, t.line) : null);
    this.root.append(this.banner);
    this.bannerTimer = window.setTimeout(() => this.clearTitle(), t.ms);
  }

  private clearTitle(): void {
    window.clearTimeout(this.bannerTimer);
    this.banner?.remove();
    this.banner = null;
  }

  /** Đợt `n` vừa sạch. `rest`: vừa qua đợt boss nên được nghỉ. */
  cleared(n: number, rest: boolean): void {
    const mended = `Nhà còn đứng hồi ${percent(rest ? TIDE.restMend : TIDE.mend)} máu`;
    const record = !this.broke && this.best > 0 && n > this.best;
    if (record) this.broke = true;
    if (!rest && !record) return this.note(`Đợt ${n} đã sạch. ${mended}`, 2400);
    const t: TideTitle = {
      small: record ? 'Kỷ lục mới' : 'Qua đợt boss',
      big: `Đã quét sạch ${n} đợt`,
      line: rest ? `${mended}. Lính và tướng đã gục quay lại.` : undefined,
      css: '#9dffb8',
      ms: 2600,
    };
    this.titles.add(() => this.show(t), t.ms);
  }

  destroy(): void {
    this.clearTitle();
    this.picker.destroy();
  }
}
