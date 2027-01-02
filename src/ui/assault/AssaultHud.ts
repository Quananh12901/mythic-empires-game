/**
 * Giao diện trận trên sân làng. Đi đánh: của cải, đồng hồ, ba sao, dải thẻ thả quân. Giữ làng: xếp quân trước trận,
 * rồi đồng hồ, đợt địch, phần làng còn đứng. Phần tướng nằm ở HeroHud.
 */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { fielded, strength } from '../../battle/assault/field';
import type { DefenseSim } from '../../battle/DefenseSim';
import { fightSettings, setFightSetting } from '../../battle/fightSettings';
import { troopDef } from '../../config/army';
import { RAID_GOALS, type RaidArmy, type RaidLoot } from '../../config/assault';
import type { BlessingId } from '../../config/blessings';
import { CIVS } from '../../config/civilizations';
import { HEROES, heroTierOf, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { RESOURCE_INFO } from '../../config/resources';
import type { FieldSide } from '../../config/field';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import { formatCompact, formatNumber } from '../../utils/format';
import { NO_KEYS } from '../../utils/keyHint';
import { resultCard, rewardBlock, type ResultCardSpec, type ResultReward } from '../battle/ResultCard';
import { setBar, setDisabled, setHidden, setPercent, setText } from '../battle/write';
import { resourceIcon } from '../common';
import { fmtTime, HeroHud, type HeroHudCallbacks } from '../defense/HeroHud';
import { h, icon } from '../dom';
import { BigTitle, type Title } from './BigTitle';
import { ChargeButton } from './ChargeButton';
import { HuntHud } from './HuntHud';
import { sweptText, TideHud } from './TideHud';

/** Thẻ đang cầm trên tay: một loại lính, hoặc một tướng chưa ra trận. */
export type RaidPick = { kind: number } | { hero: HeroId };

export const samePick = (a: RaidPick | null, b: RaidPick | null): boolean =>
  !!a && !!b && ('kind' in a ? 'kind' in b && a.kind === b.kind : 'hero' in b && a.hero === b.hero);

export type DeskAction = 'preset' | 'clear' | 'swap' | 'drill' | 'start';

export interface AssaultHudCallbacks extends HeroHudCallbacks {
  /** Chạm một thẻ ở dải thả quân. */
  onCard: (card: RaidPick) => void;
  onAutoDeploy: (on: boolean) => void;
  /** Nút ở pha xếp quân giữ làng. */
  onDesk: (act: DeskAction) => void;
  /** Thú triều: chọn một Ân Điển. */
  onBless: (id: BlessingId) => void;
  /** Ra lệnh Xung phong. */
  onCharge: () => void;
}

export interface RaidHudInfo {
  /** 'attack': đi đánh. 'hold': giữ làng. 'plan': chỉ xếp quân. */
  role: 'attack' | 'hold' | 'plan';
  name: string;
  /** Của cải lấy được nếu phá sạch làng; trận không cướp thì toàn số 0. */
  loot: RaidLoot;
  /** Quân mang đi đánh. */
  army: RaidArmy;
  /** Xếp quân giữ làng: những loại lính xếp được và tổng chỗ quân. */
  desk: { kinds: readonly number[]; space: number } | null;
  waves: number;
  /** Thú triều: kỷ lục trước trận này (số đợt đã quét sạch). */
  hunt?: boolean;
  tide?: { best: number; from: number };
  /** Trận trực diện trên sân trống. `sandbox`: Thử trận, đang xếp hai phe hay đang đánh. `chain`: tên nút tự đánh tiếp sau khi thắng. */
  field?: { sandbox?: 'edit' | 'fight'; chain?: string; noHero?: boolean };
  /** Trận này có Khí thế: thêm nút Xung phong. */
  charge: boolean;
  /** Lúc vào trận nút Tự thả quân đang bật. */
  auto: boolean;
}

/** Số lính đang xếp trên sân. */
export interface DeskState {
  /** Dòng chỗ quân ở góc trái; Thử trận có một dòng cho mỗi phe. */
  tally: readonly { text: string; side?: FieldSide }[];
  placed: (kind: number) => number;
  room: (kind: number) => boolean;
  /** Chữ trên thẻ lính thay cho số lính (Thử trận: số của hai phe). */
  badge?: (kind: number) => string;
  /** Chữ trên thẻ tướng: đang đứng ở phe nào. */
  heroTag?: (id: HeroId) => string;
}

const LOOT_TYPES = ['gold', 'wood', 'stone'] as const;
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
  /** Phần riêng của Thú triều: thanh máu boss, lời báo lớn, bảng chọn Ân Điển. */
  readonly tide: TideHud | null;
  /** Phần riêng của Săn boss: thanh máu La Hầu và lời báo lớn. */
  readonly hunt: HuntHud | null;
  private readonly charge: ChargeButton | null;
  /** Lời báo lớn của Đánh làng và Giữ làng. */
  private readonly big: BigTitle;

  constructor(
    parent: HTMLElement,
    cb: AssaultHudCallbacks,
    private info: RaidHudInfo,
    leader: { heroId: HeroId; level: number } | null,
    squad: readonly TeamMemberSpec[],
  ) {
    super(parent, 'assault', cb, leader, squad);
    this.root.classList.add('raid-ui');
    this.root.dataset.role = info.role;
    this.big = new BigTitle(this.root);
    this.autoDeploy = info.auto;
    const attack = info.role === 'attack';
    // Trận trực diện mượn thanh máu boss và lời báo lớn của Thú triều.
    this.tide = info.tide || info.field ? new TideHud(this.root, info.tide?.best ?? 0, info.tide?.from ?? 1, cb.onBless, (text, ms, tone) => this.say(text, ms, tone)) : null;
    this.root.classList.toggle('hunt', !!info.hunt);
    this.root.classList.toggle('tide', !!info.tide);
    this.root.classList.toggle('field', !!info.field);
    if (info.field?.sandbox) this.root.dataset.sandbox = info.field.sandbox;
    if (info.field?.noHero) this.root.dataset.nohero = '';

    // 1. Góc trái: của cải đã cướp (hoặc chỗ quân giữ làng, số địch còn lại), thẻ tướng đang điều khiển
    const lootEls: Record<string, HTMLElement> = {};
    const tally = h('span.rd-tally');
    const loots = LOOT_TYPES.filter((t) => info.loot[t] > 0).map((t) => {
      const n = h('b', {}, '0');
      lootEls[`loot_${t}`] = n;
      return h('span.rd-res', { title: `${RESOURCE_INFO[t].name}: làng này có ${formatNumber(info.loot[t])}` }, resourceIcon(t, 'rd-res-icon'), n, h('small', {}, `/${formatCompact(info.loot[t])}`));
    });
    const haul = h('div.rd-haul', {}, ...(attack ? loots : [tally]));
    haul.hidden = attack && !loots.length;
    const loot = h('div.rd-loot.frame', {}, h('strong.rd-name', {}, info.name), haul);
    const cmdWrap = h('div.d-cmd-wrap');

    // 2. Giữa: đồng hồ, ba sao (hoặc đợt địch), phần trăm đã phá (hoặc còn đứng)
    const time = h('span.rd-time', { role: 'timer' }, fmtTime(180_000));
    const starEls = attack ? RAID_GOALS.map((goal) => h('span.star', { title: goal, 'aria-label': goal })) : [];
    const wave = h('b.rd-wave');
    const percent = h('b.rd-pct', { title: attack ? 'Phần làng đã phá' : info.field ? 'Máu còn lại của phe bạn và phe địch' : 'Phần làng còn đứng' }, '0%');
    const fill = h('i');
    const score = h(
      'div.rd-score.frame',
      {},
      h('div.rd-line', {}, time, attack ? h('span.rd-stars', {}, ...starEls) : wave, percent),
      h('div.rd-fill', {}, fill, attack ? h('em', { title: 'Mốc 50%' }) : null),
    );
    this.hunt = info.hunt ? new HuntHud(this.root, time) : null;
    if (this.hunt) score.replaceChildren(...this.hunt.parts);
    score.hidden = info.role === 'plan' || info.field?.sandbox === 'edit';

    // 3. Góc phải: tự động, tốc độ, tùy chọn, rút quân
    const tools = this.buildTools({
      autoTitle: attack ? 'Bật hoặc tắt nhanh: tự tung chiêu và tự thả quân' : 'Bật hoặc tắt tự tung chiêu',
      switches: [
        ...this.skillSwitches(),
        ...(info.field?.chain
          ? [
              {
                label: info.field.chain,
                desc: 'Thắng thì tự vào trận kế tiếp, thua thì dừng',
                main: false,
                counted: true,
                get: () => fightSettings().autoAdvance,
                set: (on: boolean) => setFightSetting('autoAdvance', on),
              },
            ]
          : []),
        ...(attack
          ? [
              {
                label: 'Tự thả quân',
                desc: 'Máy chọn hướng và thả giúp bạn',
                main: true,
                counted: true,
                get: () => this.autoDeploy,
                set: (on: boolean) => {
                  if (this.autoDeploy === on) return;
                  this.autoDeploy = on;
                  this.cb.onAutoDeploy(on);
                },
              },
            ]
          : []),
      ],
      leave: { label: 'Rời', title: info.field ? 'Rời trận này' : 'Rời làng này', run: () => this.cb.onLeave() },
    });

    // 4. Đáy: hàng chiêu, dải thẻ thả quân
    const skillsSlot = h('div.d-skills-slot');
    const cardRow = h('div.rd-cards', { role: 'group', 'aria-label': attack ? 'Thả quân' : info.field ? 'Xếp quân' : 'Xếp quân giữ làng' });
    this.buildCards(cardRow);
    const hint = h('p.rd-hint', { 'aria-live': 'polite' });
    const deskRow = h('div.rd-desk', {}, ...(info.desk ? this.deskButtons() : []));
    this.charge = info.charge ? new ChargeButton(cb.onCharge, attack && !info.hunt ? 'hạ địch và phá nhà' : 'hạ địch') : null;
    const bottomDock = h('div.d-bottom-dock.rd-dock', {}, hint, h('div.d-dock-row', {}, this.charge?.el ?? null, skillsSlot, deskRow), cardRow);
    // Giữ sẵn chỗ cho nút chiêu thứ tư để dải thẻ không nhích khi đổi tướng.
    bottomDock.classList.toggle('four', squad.some((m) => FOUR_KEYS.includes(m.heroId)));

    const note = h('div.rd-note.frame', { role: 'status' });
    note.hidden = true;
    const pop = h('div.rd-pop', { 'aria-hidden': 'true' });
    pop.hidden = true;
    const streak = h('div.rd-streak', { 'aria-hidden': 'true' });
    streak.hidden = true;
    const result = h('div.a-result');
    result.hidden = true;

    this.root.replaceChildren(h('div.rd-top', {}, h('div.rd-left', {}, loot, cmdWrap, this.tide?.bars ?? null), score, h('div.rd-right', {}, tools)), note, pop, streak, bottomDock, result, ...(this.tide ? [this.tide.owned] : []));
    this.watchDock(bottomDock);
    this.els = { cmdWrap, skillsSlot, deskRow, bottomDock, cardRow, hint, note, pop, streak, result, score, haul, tally, time, wave, percent, fill, leave: tools.querySelector<HTMLElement>('.leave')!, ...lootEls };
    starEls.forEach((el, i) => (this.els[`star${i}`] = el));
    if (this.leader) this.rebuildCommanderAndSkills(this.leader.heroId, this.leader.level);
    this.setPhase('scout');
  }

  // ------------------------------------------------------------ xếp quân giữ làng

  private deskButtons(): HTMLElement[] {
    const act = (label: string, act: DeskAction, variant: string, title: string) => h('button.btn', { type: 'button', class: `btn-${variant}`, title, onclick: () => this.cb.onDesk(act) }, label);
    return [
      act('Dọn hết', 'clear', 'ghost', this.info.field?.sandbox ? 'Bỏ hết tướng và lính của cả hai phe' : 'Bỏ hết lính khỏi sân để xếp lại từ đầu'),
      ...(this.info.field?.sandbox ? [act('Đổi bên', 'swap', 'ghost', 'Hai phe đổi đội hình cho nhau')] : []),
      act('Xếp sẵn', 'preset', 'blue', 'Để máy xếp quân giúp bạn'),
      this.info.role === 'plan' ? act('Đánh thử', 'drill', 'gold', 'Đem quân của bạn đánh vào làng này xem có giữ nổi không') : act('Bắt đầu', 'start', 'gold', this.info.field ? 'Hai bên lao vào đánh nhau' : 'Xếp xong, sẵn sàng đón địch'),
    ];
  }

  /** Số lính trên sân vừa đổi: cập nhật chỗ quân và số trên từng thẻ. */
  setDesk(d: DeskState): void {
    this.els.tally.replaceChildren(...d.tally.map((t) => h('span.rd-side', { 'data-side': t.side }, t.text)));
    for (const c of this.cards) {
      if ('hero' in c.pick) {
        if (d.heroTag) c.tag!.textContent = d.heroTag(c.pick.hero);
        continue;
      }
      const n = d.placed(c.pick.kind);
      c.count!.textContent = d.badge?.(c.pick.kind) ?? `×${n}`;
      c.btn.classList.toggle('empty', n === 0);
      c.btn.classList.toggle('full', !d.room(c.pick.kind));
    }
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
    const troopsOf = this.info.desk ? this.info.desk.kinds.map((k) => [k, 0] as const) : Object.entries(this.info.army).filter(([, n]) => n > 0).map(([k, n]) => [Number(k), n] as const);
    for (const [kind, n] of troopsOf) {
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
    // Chuột chỉ lăn dọc: đổi thành kéo ngang dải thẻ.
    row.addEventListener(
      'wheel',
      (e) => {
        const line = (e.target as Element).closest<HTMLElement>('.rd-row');
        const strip = line && line.scrollWidth > line.clientWidth ? line : row;
        if (strip.scrollWidth <= strip.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        strip.scrollLeft += e.deltaY;
      },
      { passive: false },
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
    const plan = sim.hold && sim.phase === 'scout';
    let text = '';
    if (sim.ended) text = '';
    else if (sim.hunt && pick) text = `${'hero' in pick ? HEROES[pick.hero].name : troopDef(pick.kind).name}: chạm ngoài vùng đỏ để thả${'kind' in pick ? ', giữ để thả nhiều' : ''}`;
    else if (sim.hunt && sim.phase === 'scout') text = 'Chọn một thẻ rồi chạm ngoài vùng đỏ để thả';
    else if (plan && this.info.field) text = this.fieldHint(pick);
    else if (plan && pick) text = 'kind' in pick ? `${troopDef(pick.kind).name}: chạm chỗ trống để đặt, giữ để đặt nhiều` : `${HEROES[pick.hero].name}: chạm chỗ trống để đổi chỗ đứng`;
    else if (plan && this.info.tide) text = 'Cờ đỏ là chỗ đợt quái đầu tiên tràn vào. Chọn thẻ để đặt quân chặn đường';
    else if (plan) text = this.info.waves ? 'Cờ đỏ là chỗ từng đợt địch đổ bộ. Chọn thẻ để đặt quân chặn đường' : 'Chọn một thẻ để đặt quân. Chạm người trên sân để dời chỗ';
    else if (pick && 'kind' in pick) text = `${troopDef(pick.kind).name}: chạm quanh làng để thả, giữ để thả nhiều`;
    else if (pick) text = `${HEROES[pick.hero].name}: chạm quanh làng để thả tướng`;
    else if (sim.phase === 'scout') text = 'Chọn một thẻ quân rồi chạm quanh làng để thả';
    else if (!sim.commander?.alive) text = '';
    else if (this.steering) text = `Đang điều khiển ${HEROES[sim.cmdState!.heroId].name}: chạm đất để đi, chạm ${sim.hunt ? 'La Hầu' : sim.hold ? 'địch' : 'công trình'} để đánh`;
    else text = this.autoSkill ? 'Tướng đang tự đánh. Chạm thẻ tướng để điều khiển' : 'Tự chiêu tướng đang tắt. Bấm nút chiêu để tung chiêu';
    const now = performance.now();
    if (text !== this.hintKey) {
      this.hintKey = text;
      this.els.hint.textContent = text;
      this.hintUntil = pick || sim.phase === 'scout' ? Infinity : now + HINT_MS;
    }
    setHidden(this.els.hint, !text || now > this.hintUntil);
  }

  /** Lời nhắc lúc xếp quân trên sân trống. */
  private fieldHint(pick: RaidPick | null): string {
    const box = this.info.field!.sandbox === 'edit';
    if (!pick) return box ? 'Chọn thẻ rồi chạm vùng xanh hoặc vùng đỏ để đặt. Chạm người trên sân để dời hoặc cất đi' : 'Địch ở vùng đỏ. Chọn thẻ để đặt quân trong vùng xanh, rồi bấm Bắt đầu';
    const name = 'hero' in pick ? HEROES[pick.hero].name : troopDef(pick.kind).name;
    const where = box ? 'chạm vùng xanh hoặc vùng đỏ để đặt' : 'chạm vùng xanh để đặt';
    return `${name}: ${where}${'kind' in pick ? ', giữ để đặt nhiều' : ''}`;
  }

  // ------------------------------------------------------------ mỗi khung hình

  setPhase(phase: 'scout' | 'fight' | 'result'): void {
    this.root.dataset.phase = phase;
    this.els.result.hidden = phase !== 'result';
    const { role } = this.info;
    const [label, title] =
      role === 'plan'
        ? ['Xong', 'Mọi thay đổi đã được lưu']
        : phase !== 'fight'
          ? ['Rời', this.info.field ? 'Rời trận này' : 'Rời làng này']
          : this.info.field?.sandbox
            ? ['Dừng', 'Dừng trận và quay lại xếp quân']
          : this.info.tide
            ? ['Dừng', 'Kết thúc trận và nhận thưởng cho các đợt đã sạch']
            : role === 'hold'
              ? ['Bỏ cuộc', 'Bỏ trận này, tính là thua']
              : ['Rút quân', this.info.hunt ? 'Rút quân, không nhận thưởng' : 'Kết thúc trận với số sao đang có'];
    this.els.leave.textContent = label;
    this.els.leave.title = title;
  }

  /** Máy vừa ngừng hoặc bắt đầu tự thả quân từ phía cảnh. */
  setAutoDeploy(on: boolean): void {
    this.autoDeploy = on;
    this.syncAuto();
  }

  /** Bề cao (px CSS) mà thanh điểm, dải thẻ và hàng chiêu đang che, để máy quay đặt làng vào giữa phần còn trống. */
  clearBand(): { top: number; bottom: number } {
    const root = this.root.getBoundingClientRect();
    const { score, haul, cardRow, skillsSlot, deskRow } = this.els;
    // Của cải chỉ nằm giữa màn khi xuống dòng dưới thanh điểm (điện thoại dọc).
    const under = haul.getBoundingClientRect();
    const mid = score.getBoundingClientRect();
    const tops = [cardRow, skillsSlot, deskRow].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top);
    return {
      top: Math.max(0, (under.top >= mid.bottom - 4 ? under.bottom : mid.bottom) - root.top, (this.tide?.barsBottom() ?? 0) - root.top),
      bottom: Math.max(0, root.bottom - Math.min(root.bottom, ...tops)),
    };
  }

  update(base: DefenseSim): void {
    const sim = base as AssaultSim;
    const st = sim.cmdState;
    if (st && (!this.leader || this.leader.heroId !== st.heroId || this.leader.level !== st.level)) this.syncControlledHero(st.heroId, st.level);
    // Chưa có tướng nào trên sân thì chưa có gì để điều khiển.
    const onField = !sim.waiting.has(st!.heroId);
    // Hàng chiêu vẫn hiện mờ để xem trước, và để dải thẻ không xê dịch lúc thả tướng.
    setHidden(this.els.cmdWrap, !onField);
    this.els.skillsSlot.toggleAttribute('data-idle', !onField);
    if (this.els.shikiBar && !onField) setHidden(this.els.shikiBar, true);
    if (onField) this.updateHeroCard(sim);
    else this.updateSkills(sim);
    this.updateHint(sim);
    this.tide?.update(sim);
    this.hunt?.update(sim);
    this.charge?.update(sim);

    const now = performance.now();
    if (now < this.slowAt) return;
    this.slowAt = now + SLOW_MS;
    // Thú triều không giới hạn thời gian nên đồng hồ đếm lên.
    const left = this.info.tide ? Infinity : sim.timeLeftMs;
    this.put('time', fmtTime(this.info.tide ? sim.elapsedMs : Math.ceil(left / 1000) * 1000));
    this.els.time.classList.toggle('urgent', sim.phase === 'fight' && left <= 30_000);
    if (sim.field) {
      this.updateField(sim);
      return this.updateCards(sim);
    }
    const pct = sim.hold ? 100 - sim.percent : sim.percent;
    this.put('percent', `${pct}%`);
    setPercent(this.els.fill, 'width', pct);
    if (sim.hunt) return this.updateCards(sim);
    if (sim.tide) this.updateTide(sim);
    else if (sim.hold) this.updateHold(sim);
    else {
      const loot = sim.loot();
      for (const t of LOOT_TYPES) if (this.els[`loot_${t}`]) this.put(`loot_${t}`, formatNumber(loot[t]));
    }
    this.updateCards(sim);
  }

  /** Giữ làng: đang ở đợt nào, trên sân còn bao nhiêu địch. */
  private updateHold(sim: AssaultSim): void {
    const { landed } = sim.waves;
    this.put('wave', landed ? `Đợt ${landed}/${this.info.waves}` : `${this.info.waves} đợt địch`);
    if (sim.phase === 'scout') return;
    const foes = sim.raiders().length + sim.waves.queue.length;
    this.put('tally', foes ? `Địch trên sân: ${foes}` : sim.ended ? 'Hết địch' : 'Đang chờ địch');
  }

  /** Trận trực diện: thanh so sức hai bên, đợt địch, và mỗi bên còn mấy người. */
  private updateField(sim: AssaultSim): void {
    const { wave, spec } = sim.field!;
    const of = spec.waves.length;
    const fighting = sim.phase !== 'scout';
    const [us, them] = fighting ? [strength(sim, 'ally'), strength(sim, 'enemy')] : [1, 1];
    this.put('percent', `${Math.ceil(us * 100)}% | ${Math.ceil(them * 100)}%`);
    setPercent(this.els.fill, 'width', us + them ? (100 * us) / (us + them) : 50);
    this.put('wave', of > 1 ? `Đợt ${Math.max(1, wave)}/${of}` : '');
    if (fighting) this.put('tally', `Bên bạn ${fielded(sim, 'ally').length}, địch ${fielded(sim, 'enemy').length}`);
  }

  /** Thú triều: đang ở đợt nào, trên sân còn bao nhiêu quái, đợt kế tiếp tới sau bao lâu. */
  private updateTide(sim: AssaultSim): void {
    const t = sim.tide!;
    const { from } = this.info.tide!;
    const best = Math.max(this.info.tide!.best, t.cleared);
    const came = t.wave >= from;
    this.put('wave', sim.phase === 'scout' ? (best ? `Kỷ lục ${best} đợt` : 'Chưa có kỷ lục') : came ? `Đợt ${t.wave}` : 'Sắp có quái');
    if (sim.phase === 'scout') return;
    const foes = sim.defenders().filter((u) => u.alive).length + t.queue.length;
    const secs = Math.max(0, Math.ceil((t.nextAt - sim.time) / 1000));
    const next = `đợt ${t.next.n} sau ${secs} giây`;
    this.put('tally', sim.ended ? sweptText(t.cleared, from) : foes ? `Còn ${foes} quái, ${next}` : came ? `Hết quái, ${next}` : `Đợt ${t.next.n} tới sau ${secs} giây`);
  }

  private put(key: string, text: string): void {
    setText(this.els[key], text);
  }

  private updateCards(sim: AssaultSim): void {
    // Đang xếp hai phe thì chữ trên thẻ do setDesk ghi, chưa có ai ra trận.
    if (this.info.field?.sandbox === 'edit') return;
    const roster = sim.squadRoster();
    for (const c of this.cards) {
      if ('kind' in c.pick) {
        if (this.info.desk) continue;
        const n = sim.left[c.pick.kind] ?? 0;
        const text = `×${n}`;
        setText(c.count!, text);
        setDisabled(c.btn, n === 0 || sim.ended);
        continue;
      }
      const id = c.pick.hero;
      const s = roster.find((r) => r.heroId === id);
      if (!s) continue;
      const state = s.waiting ? 'wait' : s.alive ? 'field' : 'down';
      if (c.btn.dataset.state !== state) c.btn.dataset.state = state;
      c.btn.classList.toggle('active', !!s.active && s.alive);
      setDisabled(c.btn, state === 'down' || sim.ended);
      setBar(c.hp!, state === 'down' ? 0 : s.hp / Math.max(1, s.maxHp), 100);
      setBar(c.energy!, state === 'down' ? 0 : s.energy / SKILL_TUNING.energy.max, 100);
      const tag = state === 'wait' ? 'Thả' : state === 'field' ? '' : s.reviveLeftMs > 0 ? `${Math.ceil(s.reviveLeftMs / 1000)}s` : 'Ngã';
      setText(c.tag!, tag);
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

  /** Lời báo lớn giữa màn, dùng chung cho mọi chế độ. `soft`: đang có lời khác thì nhường. */
  title(t: Title, soft = false): void {
    if (this.tide) this.tide.title(t, soft);
    else if (this.hunt) this.hunt.title(t);
    else if (!soft || !this.big.shown) this.big.show(t);
  }

  /** Chuỗi hạ liên tiếp đang tới `n` người; 0 là chuỗi đã đứt. Mỗi người thêm vào thì con số nảy lên một cái. */
  setStreak(n: number): void {
    const { streak } = this.els;
    if (!n) return void (streak.hidden = true);
    const grow = Math.min(1, n / 30);
    streak.style.setProperty('--grow', grow.toFixed(2));
    streak.dataset.level = n >= 20 ? '3' : n >= 10 ? '2' : '1';
    const count = h('b', {}, `×${n}`);
    streak.replaceChildren(h('span', {}, 'Hạ liên tiếp'), count);
    streak.hidden = false;
    if (fightSettings().reducedFx) return;
    count.animate([{ transform: 'scale(1.55) rotate(-4deg)' }, { transform: 'scale(1)' }], { duration: 190, easing: 'cubic-bezier(.2, 1.3, .4, 1)' });
  }

  /** Dòng báo ngắn dưới thanh điểm: thông tin tháp vừa chạm, chỗ không thả được. */
  say(text: string, ms = 2200, tone: 'info' | 'bad' = 'info'): void {
    window.clearTimeout(this.noteTimer);
    this.els.note.textContent = text;
    this.els.note.classList.toggle('bad', tone === 'bad');
    this.els.note.hidden = false;
    this.noteTimer = window.setTimeout(() => (this.els.note.hidden = true), ms);
  }

  protected override downText(sim: DefenseSim): string {
    const s = sim.squadRoster().find((r) => r.heroId === sim.cmdState?.heroId);
    return s?.reviveLeftMs ? `Đứng dậy sau ${Math.ceil(s.reviveLeftMs / 1000)}s` : 'Đã ngã';
  }

  showResult(card: Omit<ResultCardSpec, 'actions'>, actions: { label: string; variant: string; run: () => void }[]): void {
    this.els.result.replaceChildren(
      resultCard({ ...card, actions: actions.map((a) => h('button.btn', { type: 'button', class: `btn-${a.variant}`, onclick: a.run }, a.label)) }),
    );
    this.setPhase('result');
  }

  /** Thay dòng thưởng trên bảng kết quả khi máy chủ ghi xong trận. */
  setReward(reward: ResultReward): void {
    this.els.result.querySelector('.d-reward')?.replaceWith(rewardBlock(reward, 0));
  }

  override setPiloting(on: boolean): void {
    super.setPiloting(on);
    this.steering = on;
    for (const c of this.cards) if ('hero' in c.pick) c.btn.classList.toggle('steer', on);
  }

  override destroy(): void {
    window.clearTimeout(this.noteTimer);
    this.big.clear();
    this.tide?.destroy();
    this.hunt?.destroy();
    super.destroy();
  }
}
