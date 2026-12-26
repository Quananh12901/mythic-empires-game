/**
 * Bảng boss ở đầu màn hình Đấu trường: máu có vạch chia giai đoạn, thanh Thế, thanh riêng, huy hiệu nội tại
 * và một dòng nói boss đang làm gì. Câu hỏi của Vô Minh hiện ở ô riêng ngay bên dưới.
 */
import type { BattleSim } from '../../battle/BattleSim';
import { hiding } from '../../battle/arena/bosses/core';
import { FROST } from '../../battle/arena/bosses/frost';
import { INFERNO } from '../../battle/arena/bosses/inferno';
import { TREANT } from '../../battle/arena/bosses/treant';
import { VO_MINH } from '../../battle/arena/bosses/vominh';
import { heroesAlive } from '../../battle/arena/bosses/zones';
import type { Unit } from '../../battle/arena/types';
import { BOSS_RULES, BOSSES, bossIconUrl, bossMove, type BossDef, type BossIcon, type BossId, type BossMoveDef } from '../../config/bosses';
import { isSilenced } from '../../config/counters';
import { formatNumber } from '../../utils/format';
import { setBar, setHidden, setText } from '../battle/write';
import { h } from '../dom';

/** Thanh máu boss dài gấp đôi các thanh khác nên chia mịn hơn. */
const BOSS_BAR_STEPS = 500;

/** Chiêu boss đang tung (hoặc còn vùng chờ nổ) và đã đi được bao nhiêu phần tới cú nổ kế tiếp. */
export function currentMove(sim: BattleSim, u: Unit): { m: BossMoveDef; k: number } | null {
  const t = sim.time;
  const a = u.action?.kind === 'bossMove' && t < u.action.end ? u.action : null;
  const mine = sim.bossZones.filter((z) => z.by === u.id);
  const waiting = mine.filter((z) => !z.struck).sort((p, q) => p.hitAt - q.hitAt);
  const m = bossMove(a?.move ?? waiting[0]?.skill ?? '');
  if (!m) return null;
  const next = waiting.find((z) => z.skill === m.id);
  if (next) return { m, k: Math.max(0, Math.min(1, (t - next.warnAt) / Math.max(1, next.hitAt - next.warnAt))) };
  // Nổ xong mà vùng còn cắn (bão tuyết, tia nắng) thì vẫn phải tránh.
  if (m.big && mine.some((z) => z.skill === m.id && z.every && t < z.endAt)) return { m, k: 1 };
  if (a && t < a.start + m.windup + 180) return { m, k: Math.min(1, (t - a.start) / Math.max(1, m.windup)) };
  return null;
}

interface Line {
  tone: 'calm' | 'cast' | 'big' | 'open' | 'ice';
  name: string;
  hint: string;
  k: number;
}

function lineOf(sim: BattleSim, u: Unit, def: BossDef): Line {
  const b = u.boss!;
  const t = sim.time;
  const cool = (b.memo.coolUntil ?? 0) - t;
  const cocoon = (b.memo.cocoonUntil ?? 0) - t;
  if (t < b.brokenUntil) return { tone: 'open', name: 'Vỡ thế', hint: 'Dồn hết chiêu lớn vào!', k: (b.brokenUntil - t) / Math.max(BOSS_RULES.breakMs, FROST.cocoonBreakMs) };
  if (cool > 0) return { tone: 'open', name: 'Nguội đá', hint: 'Dồn hết chiêu lớn vào!', k: cool / INFERNO.coolMs };
  if (cocoon > 0) return { tone: 'ice', name: 'Kén Băng', hint: 'Phá kén trước khi hết giờ!', k: Math.min(1, cocoon / FROST.cocoonMs) };
  const cast = currentMove(sim, u);
  if (cast) return { tone: cast.m.big ? 'big' : 'cast', name: cast.m.name, hint: cast.m.hint, k: cast.k };
  if (t < b.hiddenUntil) return { tone: 'calm', name: 'Ẩn trong bóng tối', hint: '', k: 0 };
  if (isSilenced(u, t)) return { tone: 'calm', name: 'Bị câm lặng', hint: 'Chưa tung được chiêu', k: 0 };
  return { tone: 'calm', name: `Giai đoạn ${b.phase}/${def.phases.length}`, hint: def.phases[b.phase - 1].name, k: 0 };
}

/** Nội tại đang có tác dụng: huy hiệu sáng lên. */
function passiveOn(sim: BattleSim, u: Unit, icon: BossIcon): boolean {
  const b = u.boss!;
  const t = sim.time;
  switch (icon) {
    case 'heart':
    case 'soul':
    case 'jar':
      return b.gauge > 0;
    case 'thorn':
      return b.phase >= 2 && b.gauge > 0;
    case 'blink':
      return t < b.hiddenUntil;
    case 'heat':
      return b.gauge >= 80 || t < (b.memo.coolUntil ?? 0);
    case 'burn':
      return b.gauge >= INFERNO.burnFrom && t >= (b.memo.coolUntil ?? 0);
    case 'cold':
      return heroesAlive(sim).some((x) => (x.hex?.cold ?? 0) > 0);
    case 'cocoon':
      return t < (b.memo.cocoonUntil ?? 0) || u.shield > 0;
    case 'curse':
      return heroesAlive(sim).some((x) => (x.hex?.curse ?? 0) > 0);
    case 'riddle':
      return sim.bossZones.some((z) => z.by === u.id && z.skill === 'riddle' && !z.struck);
    case 'memory':
      return u.action?.kind === 'bossMove';
  }
}

/** Mốc máu làm nội tại kích hoạt, vạch mờ trên thanh máu. */
const TICKS: Partial<Record<BossId, readonly number[]>> = {
  treantBoss: TREANT.heartAt,
  voMinh: Array.from({ length: Math.round(1 / VO_MINH.riddleEvery) - 1 }, (_, i) => 1 - VO_MINH.riddleEvery * (i + 1)),
};

export class BossBar {
  private readonly name = h('strong');
  private readonly icons = h('span.bb-icons');
  private readonly pct = h('span.bb-pct');
  private readonly trail = h('b');
  private readonly fill = h('i');
  private readonly shield = h('u');
  private readonly marks = h('em');
  private readonly poiseBar = h('i');
  private readonly poiseName = h('small', {}, 'Thế');
  private readonly poise = h(
    'div.bb-poise',
    { title: `Choáng và Đỡ chuẩn làm Thế tụt. Thế cạn thì boss vỡ thế, đứng im ${String(BOSS_RULES.breakMs / 1000).replace('.', ',')} giây. Còn Thế thì đòn dồn quá nhanh bị Giáp Thế giảm.` },
    this.poiseName,
    h('div', {}, this.poiseBar),
  );
  private readonly gaugeName = h('small');
  private readonly gaugeBody = h('div');
  private readonly gauge = h('div.bb-gauge', {}, this.gaugeName, this.gaugeBody);
  private readonly lineFill = h('i');
  private readonly lineName = h('strong');
  private readonly lineHint = h('span');
  private readonly line = h('div.bb-line', {}, this.lineFill, this.lineName, this.lineHint);
  readonly el = h(
    'div.boss-bar',
    { hidden: true },
    h('div.bb-head', {}, this.name, this.icons, this.pct),
    h('div.foe-life.bb-life', {}, this.trail, this.fill, this.shield, this.marks),
    h('div.bb-low', {}, this.poise, this.gauge),
    this.line,
  );

  private readonly sum = h('strong');
  private readonly clock = h('i');
  readonly riddle = h('div.boss-riddle', { hidden: true, role: 'status' }, h('small', {}, 'Câu hỏi của Vô Minh'), this.sum, h('div', {}, this.clock));
  private question = '';
  private answeredUntil = 0;

  private shown: Unit | null = null;
  private iconEls: { icon: BossIcon; el: HTMLElement }[] = [];

  /** Vô Minh vừa ra câu hỏi. */
  ask(text: string): void {
    this.question = text;
    this.answeredUntil = 0;
    this.riddle.dataset.state = 'ask';
    setText(this.sum, `${text} = ?`);
  }

  /** Hết giờ: hiện đáp án đúng thêm một nhịp. */
  answered(sim: BattleSim, right: boolean, answer: string): void {
    if (!this.question) return;
    this.riddle.dataset.state = right ? 'right' : 'wrong';
    setText(this.sum, `${this.question} = ${answer}`);
    this.answeredUntil = sim.time + 1700;
  }

  reset(): void {
    this.shown = null;
    this.question = '';
    this.answeredUntil = 0;
  }

  /** Vẽ boss còn sống (đang bị nhắm, hoặc gần tướng nhất). Trả về false khi trận không có boss. */
  update(sim: BattleSim, live: boolean): boolean {
    const u = this.pick(sim);
    setHidden(this.el, !u);
    this.askBox(sim, u, live);
    if (!u) return false;
    const b = u.boss!;
    const def = BOSSES[b.id];
    if (u !== this.shown) this.mount(u, def);
    const rate = Math.max(0, Math.min(1, u.hp / u.maxHp));
    setText(this.pct, `${Math.ceil(rate * 100)}%`);
    setBar(this.fill, rate, BOSS_BAR_STEPS);
    setBar(this.trail, rate, BOSS_BAR_STEPS);
    setBar(this.shield, u.shield / (u.maxHp * 0.12));
    const title = `${def.name} · ${formatNumber(Math.ceil(u.hp))} / ${formatNumber(u.maxHp)}`;
    if (this.el.title !== title) this.el.title = title;
    if (this.el.dataset.phase !== String(b.phase)) this.el.dataset.phase = String(b.phase);

    const line = lineOf(sim, u, def);
    const broken = sim.time < b.brokenUntil;
    setBar(this.poiseBar, broken ? 0 : b.poise / b.poiseMax);
    this.poise.classList.toggle('low', !broken && b.poise < b.poiseMax * 0.35);
    this.poise.classList.toggle('locked', !broken && sim.time < b.poiseLockUntil);
    const guard = live && hiding(sim, u);
    this.poise.classList.toggle('guard', guard);
    setText(this.poiseName, guard ? 'Giáp Thế' : 'Thế');
    this.paintGauge(b.gauge, def);
    if (this.line.dataset.tone !== line.tone) this.line.dataset.tone = line.tone;
    setText(this.lineName, line.name);
    setText(this.lineHint, line.hint);
    this.lineFill.style.transform = `scaleX(${Math.max(0, Math.min(1, line.k)).toFixed(3)})`;
    for (const { icon, el } of this.iconEls) el.classList.toggle('on', live && passiveOn(sim, u, icon));
    return true;
  }

  private pick(sim: BattleSim): Unit | null {
    const list = sim.enemies().filter((e) => e.alive && e.boss);
    if (list.length < 2) return list[0] ?? null;
    const focus = list.find((e) => e.id === sim.focusTargetId);
    if (focus) return focus;
    if (this.shown?.alive && list.includes(this.shown)) return this.shown;
    const { hero } = sim.player;
    return list.sort((p, q) => Math.abs(p.x - hero.x) - Math.abs(q.x - hero.x))[0];
  }

  private mount(u: Unit, def: BossDef): void {
    this.shown = u;
    this.el.style.setProperty('--boss', def.css);
    setText(this.name, def.name);
    this.iconEls = def.passives.map((p) => ({ icon: p.icon, el: h('img', { src: bossIconUrl(p.icon), alt: p.name, title: `${p.name} · ${p.text}`, draggable: 'false' }) }));
    this.icons.replaceChildren(...this.iconEls.map((x) => x.el));
    this.marks.replaceChildren(
      ...(TICKS[def.id] ?? []).map((at) => h('s', { style: `left:${at * 100}%` })),
      ...def.phases.filter((p) => p.at > 0 && p.at < 1).map((p) => h('s.phase', { style: `left:${p.at * 100}%` })),
    );
    this.gauge.hidden = !def.gauge;
    this.gaugeBody.replaceChildren();
    if (!def.gauge) return;
    setText(this.gaugeName, def.gauge.label);
    this.gauge.style.setProperty('--gauge', def.gauge.color);
    // Đếm được thì vẽ từng viên, nhiều quá thì vẽ thanh.
    this.gauge.classList.toggle('pips', def.gauge.max <= 8);
    this.gaugeBody.append(...Array.from({ length: def.gauge.max <= 8 ? def.gauge.max : 1 }, () => h('i')));
  }

  private paintGauge(value: number, def: BossDef): void {
    if (!def.gauge) return;
    const cells = this.gaugeBody.children;
    if (def.gauge.max <= 8) for (let i = 0; i < cells.length; i++) cells[i].classList.toggle('on', i < value);
    else setBar(cells[0] as HTMLElement, value / def.gauge.max);
    this.gauge.classList.toggle('full', value >= def.gauge.max * 0.8);
  }

  private askBox(sim: BattleSim, u: Unit | null, live: boolean): void {
    const z = this.question && u ? sim.bossZones.find((o) => o.by === u.id && o.skill === 'riddle' && !o.struck) : undefined;
    const show = live && !!this.question && (!!z || sim.time < this.answeredUntil);
    if (this.riddle.hidden === show) this.riddle.hidden = !show;
    if (z) this.clock.style.transform = `scaleX(${Math.max(0, (z.hitAt - sim.time) / Math.max(1, z.hitAt - z.warnAt)).toFixed(3)})`;
    // Câu hỏi bị ngắt giữa chừng (boss vỡ thế hoặc gục): bỏ luôn.
    if (this.question && !z && sim.time >= this.answeredUntil && this.riddle.dataset.state !== 'ask') this.question = '';
  }
}
