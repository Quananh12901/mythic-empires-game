/** Giao diện trận Đánh làng: của cải, đồng hồ, ba sao, dải thẻ thả quân và bảng kết quả. Phần tướng nằm ở HeroHud. */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import type { RaidResult } from '../../battle/assault/types';
import type { DefenseSim } from '../../battle/DefenseSim';
import { troopDef } from '../../config/army';
import type { RaidArmy, RaidLoot } from '../../config/assault';
import { STAR_BITS } from '../../config/campaignStars';
import { CIVS } from '../../config/civilizations';
import { HEROES, heroTierOf, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { RESOURCE_INFO } from '../../config/resources';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import type { RaidPayout } from '../../systems/AssaultManager';
import { formatCompact, formatNumber } from '../../utils/format';
import { NO_KEYS } from '../../utils/keyHint';
import { resultCard } from '../battle/ResultCard';
import { resourceIcon } from '../common';
import { fmtTime, HeroHud, type HeroHudCallbacks } from '../defense/HeroHud';
import { h, icon } from '../dom';

/** Thẻ đang cầm trên tay: một loại lính, hoặc một tướng chưa ra trận. */
export type RaidPick = { kind: number } | { hero: HeroId };

export const samePick = (a: RaidPick | null, b: RaidPick | null): boolean =>
  !!a && !!b && ('kind' in a ? 'kind' in b && a.kind === b.kind : 'hero' in b && a.hero === b.hero);

export interface AssaultHudCallbacks extends HeroHudCallbacks {
  /** Chạm một thẻ ở dải thả quân. */
  onCard: (card: RaidPick) => void;
  onAutoDeploy: (on: boolean) => void;
  onReplay: () => void;
  /** Đánh làng kế tiếp. */
  onNext: () => void;
}

export interface RaidHudInfo {
  no: number;
  name: string;
  /** Của cải lấy được nếu phá sạch làng. */
  loot: RaidLoot;
  army: RaidArmy;
  /** Lúc vào trận nút Tự thả quân đang bật. */
  auto: boolean;
}

const LOOT_TYPES = ['gold', 'wood', 'stone'] as const;
export const RAID_GOALS = ['Phá 50% làng', 'Hạ Nhà chính', 'Phá sạch làng'] as const;
/** Số trên thẻ cập nhật thưa hơn khung hình cho nhẹ máy. */
const SLOW_MS = 90;
const HINT_MS = 5000;
/** Tướng có bốn nút chiêu, các tướng khác có ba. */
const FOUR_KEYS: readonly HeroId[] = ['wukong', 'megumi'];
/** Số thẻ nằm vừa một hàng trên điện thoại dọc. */
const ONE_ROW = 6;

interface Card {
  pick: RaidPick;
  btn: HTMLButtonElement;
  count?: HTMLElement;
  hp?: HTMLElement;
  energy?: HTMLElement;
  tag?: HTMLElement;
}

export class AssaultHud extends HeroHud<AssaultHudCallbacks> {
  private cards: Card[] = [];
  private autoDeploy: boolean;
  private slowAt = 0;
  private noteTimer = 0;
  private stars = 0;
  private hintKey = '';
  /** Lời nhắc không gắn với thẻ đang cầm thì tự ẩn sau một lúc cho đỡ che sân. */
  private hintUntil = 0;
  /** Thẻ đang cầm, và người chơi có đang tự tay điều khiển tướng không. */
  private pick: RaidPick | null = null;
  private steering = false;

  constructor(
    parent: HTMLElement,
    cb: AssaultHudCallbacks,
    private info: RaidHudInfo,
    leader: { heroId: HeroId; level: number } | null,
    squad: readonly TeamMemberSpec[],
  ) {
    super(parent, 'assault', cb, leader, squad);
    this.root.classList.add('raid-ui');
    this.autoDeploy = info.auto;

    // 1. Góc trái: của cải đã cướp, thẻ tướng đang điều khiển
    const lootEls: Record<string, HTMLElement> = {};
    const haul = h(
      'div.rd-haul',
      {},
      ...LOOT_TYPES.filter((t) => info.loot[t] > 0).map((t) => {
        const n = h('b', {}, '0');
        lootEls[`loot_${t}`] = n;
        return h('span.rd-res', { title: `${RESOURCE_INFO[t].name}: làng này có ${formatNumber(info.loot[t])}` }, resourceIcon(t, 'rd-res-icon'), n, h('small', {}, `/${formatCompact(info.loot[t])}`));
      }),
    );
    const loot = h('div.rd-loot.frame', {}, h('strong.rd-name', {}, info.name), haul);
    const cmdWrap = h('div.d-cmd-wrap');

    // 2. Giữa: đồng hồ, ba sao, phần trăm đã phá
    const time = h('span.rd-time', { role: 'timer' }, fmtTime(180_000));
    const starEls = RAID_GOALS.map((goal) => h('span.star', { title: goal, 'aria-label': goal }));
    const percent = h('b.rd-pct', {}, '0%');
    const fill = h('i');
    const score = h('div.rd-score.frame', {}, h('div.rd-line', {}, time, h('span.rd-stars', {}, ...starEls), percent), h('div.rd-fill', {}, fill, h('em', { title: 'Mốc 50%' })));

    // 3. Góc phải: tự động, tốc độ, tùy chọn, rút quân
    const tools = this.buildTools({
      autoTitle: 'Bật hoặc tắt nhanh: tự tung chiêu và tự thả quân',
      switches: [
        this.skillSwitch(),
        {
          label: 'Tự thả quân',
          desc: 'Máy chọn hướng và thả giúp bạn',
          main: true,
          counted: true,
          get: () => this.autoDeploy,
          set: (on) => {
            if (this.autoDeploy === on) return;
            this.autoDeploy = on;
            this.cb.onAutoDeploy(on);
          },
        },
      ],
      leave: { label: 'Rời', title: 'Rời làng này', run: () => this.cb.onLeave() },
    });

    // 4. Đáy: hàng chiêu, dải thẻ thả quân
    const skillsSlot = h('div.d-skills-slot');
    const cardRow = h('div.rd-cards', { role: 'group', 'aria-label': 'Thả quân' });
    this.buildCards(cardRow);
    const hint = h('p.rd-hint', { 'aria-live': 'polite' });
    const bottomDock = h('div.d-bottom-dock.rd-dock', {}, hint, h('div.d-dock-row', {}, skillsSlot), cardRow);
    // Giữ sẵn chỗ cho nút chiêu thứ tư để dải thẻ không nhích khi đổi tướng.
    bottomDock.classList.toggle('four', squad.some((m) => FOUR_KEYS.includes(m.heroId)));

    const note = h('div.rd-note.frame', { role: 'status' });
    note.hidden = true;
    const pop = h('div.rd-pop', { 'aria-hidden': 'true' });
    pop.hidden = true;
    const result = h('div.a-result');
    result.hidden = true;

    this.root.replaceChildren(h('div.rd-top', {}, h('div.rd-left', {}, loot, cmdWrap), score, h('div.rd-right', {}, tools)), note, pop, bottomDock, result);
    this.watchDock(bottomDock);
    this.els = { cmdWrap, skillsSlot, bottomDock, cardRow, hint, note, pop, result, score, haul, time, percent, fill, leave: tools.querySelector<HTMLElement>('.leave')!, ...lootEls };
    starEls.forEach((el, i) => (this.els[`star${i}`] = el));
    if (this.leader) this.rebuildCommanderAndSkills(this.leader.heroId, this.leader.level);
    this.setPhase('scout');
  }

  // ------------------------------------------------------------ dải thẻ thả quân

  private buildCards(row: HTMLElement): void {
    this.squadSpecs.forEach((m) => {
      const d = HEROES[m.heroId];
      const hp = h('i');
      const energy = h('i');
      const tag = h('span.rd-tag');
      const btn = this.cardButton(
        { hero: m.heroId },
        'hero',
        `${d.name} cấp ${m.level}`,
        h('img', { src: d.portrait(heroTierOf(m.level, d)), alt: d.name, draggable: 'false' }),
        tag,
        h('span.rd-pad', {}, icon('pad')),
        h('span.rd-bars', {}, h('span.hp', {}, hp), h('span.en', {}, energy)),
      );
      btn.style.setProperty('--civ', CIVS[d.civ].color);
      this.cards.push({ pick: { hero: m.heroId }, btn, hp, energy, tag });
    });
    for (const [k, n] of Object.entries(this.info.army)) {
      if (n <= 0) continue;
      const kind = Number(k);
      const count = h('b.rd-count', {}, `×${n}`);
      const btn = this.cardButton({ kind }, 'troop', troopDef(kind).name, h('img', { src: `assets/army/icon_${kind}.webp`, alt: troopDef(kind).name, draggable: 'false' }), count);
      this.cards.push({ pick: { kind }, btn, count });
    }
    const heroes = this.cards.filter((c) => 'hero' in c.pick).map((c) => c.btn);
    const troops = this.cards.filter((c) => 'kind' in c.pick).map((c) => c.btn);
    row.append(
      h('div.rd-row.heroes', {}, ...heroes),
      heroes.length && troops.length ? h('span.rd-gap', { 'aria-hidden': 'true' }) : '',
      h('div.rd-row.troops', {}, ...troops),
    );
    // Điện thoại dọc: nhiều thẻ quá thì tướng một hàng, lính một hàng.
    row.classList.toggle('split', this.cards.length > ONE_ROW && heroes.length > 0 && troops.length > 0);
  }

  private cardButton(pick: RaidPick, cls: string, title: string, ...body: (HTMLElement | null)[]): HTMLButtonElement {
    const n = this.cards.length + 1;
    return h(
      'button.rd-card',
      { type: 'button', class: cls, title, 'aria-pressed': 'false', onclick: () => this.cb.onCard(pick) },
      ...body,
      NO_KEYS || n > 9 ? null : h('kbd', {}, String(n)),
    ) as HTMLButtonElement;
  }

  /** Thẻ ở vị trí thứ `n` (từ 1), cho các phím số. */
  cardAt(n: number): RaidPick | null {
    return this.cards[n - 1]?.pick ?? null;
  }

  /** Sáng thẻ đang cầm và đổi lời nhắc theo việc sắp làm. */
  setPick(pick: RaidPick | null): void {
    this.pick = pick;
    for (const c of this.cards) {
      const on = samePick(c.pick, pick);
      c.btn.classList.toggle('picked', on);
      c.btn.setAttribute('aria-pressed', String(on));
      if (on) c.btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  /** Lời nhắc ngay trên dải thẻ. */
  private updateHint(sim: AssaultSim): void {
    const { pick } = this;
    let text = '';
    if (sim.ended) text = '';
    else if (pick && 'kind' in pick) text = `${troopDef(pick.kind).name}: chạm quanh làng để thả, giữ để thả nhiều`;
    else if (pick) text = `${HEROES[pick.hero].name}: chạm quanh làng để thả tướng`;
    else if (sim.phase === 'scout') text = 'Chọn một thẻ quân rồi chạm quanh làng để thả';
    else if (!sim.commander?.alive) text = '';
    else if (this.steering) text = `Đang điều khiển ${HEROES[sim.cmdState!.heroId].name}: chạm đất để đi, chạm công trình để đánh`;
    else text = 'Tướng đang tự đánh. Chạm thẻ tướng để điều khiển';
    const now = performance.now();
    if (text !== this.hintKey) {
      this.hintKey = text;
      this.els.hint.textContent = text;
      this.hintUntil = pick || sim.phase === 'scout' ? Infinity : now + HINT_MS;
    }
    this.els.hint.hidden = !text || now > this.hintUntil;
  }

  // ------------------------------------------------------------ mỗi khung hình

  setPhase(phase: 'scout' | 'fight' | 'result'): void {
    this.root.dataset.phase = phase;
    this.els.result.hidden = phase !== 'result';
    this.els.leave.textContent = phase === 'fight' ? 'Rút quân' : 'Rời';
    this.els.leave.title = phase === 'fight' ? 'Kết thúc trận với số sao đang có' : 'Rời làng này';
  }

  /** Máy vừa ngừng hoặc bắt đầu tự thả quân từ phía cảnh. */
  setAutoDeploy(on: boolean): void {
    this.autoDeploy = on;
    this.syncAuto();
  }

  /** Bề cao (px CSS) mà thanh điểm, dải thẻ và hàng chiêu đang che, để máy quay đặt làng vào giữa phần còn trống. */
  clearBand(): { top: number; bottom: number } {
    const root = this.root.getBoundingClientRect();
    const { score, haul, cardRow, skillsSlot } = this.els;
    // Của cải chỉ nằm giữa màn khi xuống dòng dưới thanh điểm (điện thoại dọc).
    const under = haul.getBoundingClientRect();
    const mid = score.getBoundingClientRect();
    return {
      top: Math.max(0, (under.top >= mid.bottom - 4 ? under.bottom : mid.bottom) - root.top),
      bottom: Math.max(0, root.bottom - Math.min(cardRow.getBoundingClientRect().top, skillsSlot.getBoundingClientRect().top)),
    };
  }

  update(base: DefenseSim): void {
    const sim = base as AssaultSim;
    const st = sim.cmdState;
    if (st && (!this.leader || this.leader.heroId !== st.heroId || this.leader.level !== st.level)) this.syncControlledHero(st.heroId, st.level);
    // Chưa có tướng nào trên sân thì chưa có gì để điều khiển.
    const onField = !sim.waiting.has(st!.heroId);
    // Hàng chiêu vẫn hiện mờ để xem trước, và để dải thẻ không xê dịch lúc thả tướng.
    this.els.cmdWrap.hidden = !onField;
    this.els.skillsSlot.toggleAttribute('data-idle', !onField);
    if (this.els.shikiBar && !onField) this.els.shikiBar.hidden = true;
    if (onField) this.updateHeroCard(sim);
    else this.updateSkills(sim);
    this.updateHint(sim);

    const now = performance.now();
    if (now < this.slowAt) return;
    this.slowAt = now + SLOW_MS;
    const left = sim.timeLeftMs;
    this.put('time', fmtTime(Math.ceil(left / 1000) * 1000));
    this.els.time.classList.toggle('urgent', sim.phase === 'fight' && left <= 30_000);
    this.put('percent', `${sim.percent}%`);
    this.els.fill.style.width = `${sim.percent}%`;
    const loot = sim.loot();
    for (const t of LOOT_TYPES) if (this.els[`loot_${t}`]) this.put(`loot_${t}`, formatNumber(loot[t]));
    this.updateCards(sim);
  }

  private put(key: string, text: string): void {
    const el = this.els[key];
    if (el.textContent !== text) el.textContent = text;
  }

  private updateCards(sim: AssaultSim): void {
    const roster = sim.squadRoster();
    for (const c of this.cards) {
      if ('kind' in c.pick) {
        const n = sim.left[c.pick.kind] ?? 0;
        const text = `×${n}`;
        if (c.count!.textContent !== text) c.count!.textContent = text;
        c.btn.disabled = n === 0 || sim.ended;
        continue;
      }
      const id = c.pick.hero;
      const s = roster.find((r) => r.heroId === id);
      if (!s) continue;
      const state = s.waiting ? 'wait' : s.alive ? 'field' : 'down';
      c.btn.dataset.state = state;
      c.btn.classList.toggle('active', !!s.active && s.alive);
      c.btn.disabled = state === 'down' || sim.ended;
      c.hp!.style.width = `${state === 'down' ? 0 : Math.max(0, Math.min(100, (s.hp / Math.max(1, s.maxHp)) * 100))}%`;
      c.energy!.style.width = `${state === 'down' ? 0 : Math.max(0, Math.min(100, (s.energy / SKILL_TUNING.energy.max) * 100))}%`;
      const tag = state === 'wait' ? 'Thả' : state === 'down' ? 'Ngã' : '';
      if (c.tag!.textContent !== tag) c.tag!.textContent = tag;
    }
  }

  // ------------------------------------------------------------ sao, lời báo, kết quả

  /** Vừa đạt thêm một sao: sáng sao trên thanh điểm và bật ngôi sao lớn giữa màn. */
  popStar(stars: number, calm: boolean): void {
    for (let i = 0; i < 3; i++) this.els[`star${i}`].classList.toggle('on', i < stars);
    if (stars <= this.stars) return;
    this.stars = stars;
    if (calm) return;
    const { pop } = this.els;
    pop.replaceChildren(...Array.from({ length: stars }, () => h('span.star.on')));
    pop.hidden = false;
    pop.getAnimations().forEach((a) => a.cancel());
    pop.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(0.4)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1.12)', offset: 0.18 },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.75 },
        { opacity: 0, transform: 'translate(-50%, -60%) scale(0.9)' },
      ],
      { duration: 1300, easing: 'ease-out' },
    ).onfinish = () => (pop.hidden = true);
  }

  /** Dòng báo ngắn dưới thanh điểm: thông tin tháp vừa chạm, chỗ không thả được. */
  say(text: string, ms = 2200, tone: 'info' | 'bad' = 'info'): void {
    window.clearTimeout(this.noteTimer);
    this.els.note.textContent = text;
    this.els.note.classList.toggle('bad', tone === 'bad');
    this.els.note.hidden = false;
    this.noteTimer = window.setTimeout(() => (this.els.note.hidden = true), ms);
  }

  protected override downText(): string {
    return 'Đã ngã';
  }

  showResult(r: RaidResult, pay: RaidPayout, o: { had: number; hasNext: boolean; left: number; fallenHeroes: number }): void {
    const win = r.stars > 0;
    const next = win && o.hasNext;
    const { name, no } = this.info;
    const got = [r.percent >= 50, r.townhall, r.percent >= 100];
    const mask = STAR_BITS.reduce((m, bit, i) => m | (got[i] ? bit : 0), 0);
    // Bản lưu nhớ số sao, không nhớ mốc nào: các mốc đạt sau cùng trong trận này là mốc mới.
    let order = 0;
    const fresh = STAR_BITS.reduce((m, bit, i) => (got[i] && ++order > o.had ? m | bit : m), 0);
    const resources = { ...pay.bonus };
    for (const t of LOOT_TYPES) resources[t] = (resources[t] ?? 0) + pay.loot[t];
    const act = (label: string, variant: string, run: () => void) => h('button.btn', { type: 'button', class: `btn-${variant}`, onclick: run }, label);
    this.els.result.replaceChildren(
      resultCard({
        tone: win ? 'victory' : 'defeat',
        title: r.stars === 3 ? 'Phá sạch làng' : win ? 'Đánh thắng' : 'Chưa lấy được sao',
        note: win
          ? `Phá được ${r.percent}% ${name}.${r.townhall ? ' Nhà chính đã sập.' : ' Nhà chính vẫn đứng.'}`
          : `Phá được ${r.percent}% ${name}. Phá 50% làng hoặc hạ Nhà chính thì có sao đầu tiên.`,
        stars: { goals: RAID_GOALS, mask, fresh },
        reward: {
          label: pay.newStars.length
            ? `Của cải cướp được và thưởng ${pay.newStars.length} sao mới: +${pay.xp} XP, +${pay.heroXp} XP tướng`
            : pay.heroXp
              ? `Của cải cướp được: +${pay.heroXp} XP tướng`
              : 'Của cải cướp được',
          resources,
        },
        stats: [
          ['Thời gian', fmtTime(r.timeMs)],
          ['Lính đã mất', `${r.lost}/${r.used}`],
          ['Tướng đã ngã', `${o.fallenHeroes}/${this.squadSpecs.length}`],
        ],
        foot: `Làng còn ${Math.round(o.left * 100)}% của cải cho lần đánh sau.`,
        actions: [
          act('Chọn làng', 'ghost', () => this.cb.onLeave()),
          win ? null : act('Nâng cấp tướng', 'blue', () => this.cb.onLeave('heroes')),
          act('Đánh lại', next ? 'ghost' : 'gold', () => this.cb.onReplay()),
          next ? act(`Làng ${no + 1}`, 'gold', () => this.cb.onNext()) : null,
        ],
      }),
    );
    this.setPhase('result');
  }

  override setPiloting(on: boolean): void {
    super.setPiloting(on);
    this.steering = on;
    for (const c of this.cards) if ('hero' in c.pick) c.btn.classList.toggle('steer', on);
  }

  override destroy(): void {
    window.clearTimeout(this.noteTimer);
    super.destroy();
  }
}
