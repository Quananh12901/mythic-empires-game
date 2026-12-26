import { heroPortrait, lightCss, oneLook } from '../../config/heroArt';
import { BattlePanel } from './BattlePanel';
import type { BattleGuard } from '../../battle/arena/Guard';
import type { ArenaSquadSlot, BattleResult, BattleSim } from '../../battle/BattleSim';
import { fightSettings, setFightSetting, type FightSpeed } from '../../battle/fightSettings';
import { adventureStage } from '../../config/campaign';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { CIVS } from '../../config/civilizations';
import { DIEPHAM_SAINT_SKILLS, DIEPHAM_TUNING } from '../../config/diepham';
import { BOSS_HEX, type BossDef } from '../../config/bosses';
import { isSilenced } from '../../config/counters';
import { ROSTER_LABELS, rosterUnits, type ArenaRosterId } from '../../config/forest';
import { HEROES, hasSkill, heroTierOf, KAEL_DRAGON_SKILLS, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_SKILLS, SHIKIGAMI, SHIKIGAMI_IDS, type ShikigamiId } from '../../config/megumi';
import { towerEnemies, towerFloorLabel, towerLevel } from '../../config/tower';
import { triSkillHero } from '../../config/triSkillHeroes';
import { VANLONG_TUNING } from '../../config/vanlong';
import { WUKONG_TUNING } from '../../config/wukong';
import type { Resources } from '../../core/types';
import { formatNumber } from '../../utils/format';
import type { AfterBattle } from '../../config/expedition';
import type { WitsSummary } from '../../scenes/arena/wits';
import { audioControls } from '../audioControls';
import { bossIn, bossPassives } from '../battle/BossSheet';
import { oneLookBar, oneLookChips, swarmSize, type TriBarSpec } from '../battle/oneLookBar';
import { prepCard } from '../battle/PrepCard';
import { resultCard } from '../battle/ResultCard';
import { h, icon } from '../dom';
import { slotKey, withKey } from '../../utils/keyHint';

export interface ArenaHudCallbacks {
  onStart: () => void;
  onGuard: () => void;
  onPause: () => void;
  onUltimate: () => void;
  onTransform: () => void;
  /** Bách Liệt Quyền của Kael (phím 1). */
  onCombo?: () => void;
  onSkill1?: () => void;
  onSkill2?: () => void;
  onSkill3?: () => void;
  onSpeed: (s: FightSpeed) => void;
  onAutoSkill?: (on: boolean) => void;
  onAutoSub?: (on: boolean) => void;
  onAutoSummon?: (on: boolean) => void;
  onAutoAdvance?: (on: boolean) => void;
  onSelectHero?: (heroId: HeroId) => void;
  /** Rời trận. `open`: bảng mở ra ở làng, bỏ trống thì mở bảng của chế độ vừa đánh. */
  onLeave: (open?: AfterBattle) => void;
  onReplay: () => void;
  /** Chỉ có trong ?dev: chọn cấp thử (không lưu). */
  onTestLevel?: (level: number | null) => void;
  /** Chọn đội hình đối thủ. */
  onRoster?: (id: ArenaRosterId) => void;
  /** Bật hoặc tắt chế độ dùng thử toàn bộ kỹ năng. */
  onTrial?: (on: boolean) => void;
  /** Tháp thử thách: sang tầng kế tiếp sau khi thắng. */
  onNextFloor?: () => void;
  /** Vượt ải: sang ải kế tiếp sau khi thắng. */
  onNextStage?: () => void;
  /** Trí Chiến: gặp boss kế tiếp sau khi thắng. */
  onNextWits?: () => void;
  /** Lãnh thổ: sang ô kế tiếp đang mở khi tự động chinh phạt. */
  onNextTile?: () => void;
  /** Megumi: bấm nút một thức thần (gọi ra hoặc thu về). */
  onShiki?: (id: ShikigamiId) => void;
  /** Megumi: nắm hoặc trả quyền điều khiển Mahoraga (phím E). */
  onPilotShiki?: () => void;
  /** Megumi: bắt đầu hoặc ngừng Trấn Bóng (phím 4). */
  onChannel?: () => void;
  /** Chiêu của Mahoraga khi đang điều khiển nó (phím 1, 2, 3). */
  onMahoragaSkill?: (slot: 1 | 2 | 3) => void;
}

/** Phần thưởng đã cộng vào kho khi thắng ải, tầng tháp hoặc ô lãnh thổ. */
export interface ArenaReward {
  firstClear: boolean;
  resources?: Partial<Resources>;
  xp?: number;
  heroXp?: number;
}

/** Kết quả một trận Trí Chiến: điểm hỏi đáp, thưởng lần đầu và tên boss kế tiếp (nếu vừa mở). */
export interface ArenaWitsResult extends WitsSummary {
  first: { resources: Partial<Resources>; xp: number; heroXp: number } | null;
  next: string | null;
}

const MEGUMI_ICON_DIR = 'assets/heroes/megumi';
/** Ba chiêu của Mahoraga trên hàng kỹ năng khi người chơi điều khiển nó. */
const MAHORAGA_BAR = [
  { slot: 1 as const, s: MAHORAGA_SKILLS.rush, icon: 'icon_mahoraga_rush', desc: 'Lao húc tới địch gần nhất (hoặc lao thẳng về trước), gây choáng ngắn.' },
  { slot: 2 as const, s: MAHORAGA_SKILLS.slam, icon: 'icon_mahoraga_slam', desc: 'Dậm đất: sát thương và choáng mọi địch quanh thân.' },
  { slot: 3 as const, s: MAHORAGA_SKILLS.judgement, icon: 'icon_mahoraga_judgement', desc: 'Một cú đấm cực mạnh vào mục tiêu trước mặt.' },
];

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const NEXT_SPEED: Record<FightSpeed, FightSpeed> = { 1: 2, 2: 3, 3: 1 };

/** Giao diện DOM của đấu trường (Vượt ải, Tháp thử thách, Lãnh thổ, Luyện tập). */
export class ArenaHud {
  readonly root: HTMLElement;
  readonly panel: BattlePanel;
  private els: Record<string, HTMLElement> = {};
  private speed: FightSpeed = fightSettings().speed;
  private level = 1;
  private realLevel = 1;
  private testing = false;
  private trial = false;
  private roster: ArenaRosterId = 'training';
  private tower: number | null = null;
  private campaign: number | null = null;
  private tile: { name: string; level: number } | null = null;
  private taming: { name: string; level: number; hint: string } | null = null;
  private duel: { heroId: HeroId; level: number } | null = null;
  private shikiBtns = new Map<ShikigamiId, HTMLButtonElement>();
  private own: HTMLElement[] = [];
  private prologue = false;
  private showcase = false;
  private wits = false;
  private hint: HTMLElement | null = null;
  private autoTimer: number | null = null;
  private closePopoverHandler: ((e: MouseEvent) => void) | null = null;
  private curPhase: 'deploy' | 'fight' | 'result' = 'deploy';
  private squadSlots = new Map<HeroId, { btn: HTMLButtonElement; hpFill: HTMLElement; enFill: HTMLElement }>();

  constructor(
    parent: HTMLElement,
    private cb: ArenaHudCallbacks,
    level: number,
    private dev: boolean,
    private heroId: HeroId = 'kael',
    private squadSpecs: readonly { heroId: HeroId; level: number }[] = [{ heroId, level }],
  ) {
    this.level = level;
    this.realLevel = level;
    this.root = h('div.arena-ui');
    this.panel = new BattlePanel(this.root);
    parent.append(this.root);
    this.build();
  }

  /** Đang điều khiển tay (true) hay tướng tự đánh (false). Gắn lên gốc giao diện nên còn nguyên khi dựng lại HUD. */
  setPiloting(on: boolean): void {
    this.root.classList.toggle('piloting', on);
    this.root.classList.toggle('self-fight', !on);
  }

  /** Đồng bộ tướng đang điều khiển trực tiếp khi người chơi ấn đổi tướng ở thanh đội hình. */
  syncControlledHero(heroId: HeroId, level: number): void {
    if (this.heroId === heroId && this.level === level) return;
    this.heroId = heroId;
    this.level = level;
    const keepPhase = this.curPhase;
    this.build();
    this.setPhase(keepPhase);
  }

  setLevel(level: number, testing = false): void {
    this.level = level;
    this.testing = testing;
    this.build();
  }

  setTile(tile: { name: string; level: number } | null): void {
    this.tile = tile;
  }

  /** Ải Thu Phục của Megumi (null: không phải ải). Gọi trước `setSetup` để bảng chuẩn bị dựng lại. */
  setTaming(t: { name: string; level: number; hint: string } | null): void {
    this.taming = t;
  }

  /** Đối luyện: tướng đứng phe đối thủ (null: không phải Đối luyện). Gọi trước `setSetup`. */
  setDuel(d: { heroId: HeroId; level: number } | null): void {
    this.duel = d;
  }

  /** Trận mở đầu: vào đánh luôn, không có bảng chuẩn bị. */
  setPrologue(on: boolean, showcase = false): void {
    this.showcase = showcase;
    this.prologue = on;
    this.root.classList.toggle('in-prologue', on);
  }

  /** Trí Chiến: ẩn chiêu, đỡ đòn, đồng hồ và bảng chuẩn bị. Bảng câu hỏi do WitsPanel dựng. */
  setWits(on: boolean): void {
    this.wits = on;
    this.root.classList.toggle('wits-mode', on);
  }

  /** Nhắc người mới bấm chiêu: nút sẵn sàng nhấp nháy kèm một dòng chữ. null thì tắt. */
  setHint(text: string | null): void {
    this.root.classList.toggle('guided', !!text);
    this.hint?.remove();
    this.hint = text ? h('div.a-hint', { role: 'status' }, text) : null;
    if (this.hint) this.root.append(this.hint);
  }

  private intro: HTMLElement | null = null;

  /** Màn xuất hiện của boss: hai dải đen và tên boss. Boss Đấu trường có thêm danh hiệu, nội tại và cách đánh. Tự gỡ khi hết giờ. */
  showBossIntro(name: string, ms: number, taunt: string | null = null, def: BossDef | null = null): void {
    this.intro?.remove();
    const el = h(
      'div.boss-intro',
      { style: `--ms:${ms}ms;--boss:${def?.css ?? '#ff5a3c'}`, class: def ? 'rich' : undefined },
      h('i'),
      h(
        'div.bi-name',
        {},
        h('span', {}, 'Boss xuất hiện'),
        h('strong', {}, name),
        def ? h('em', {}, def.title) : null,
        taunt ? h('q', {}, taunt) : null,
        def ? bossPassives(def) : null,
        def ? h('p', {}, def.tip) : null,
      ),
      h('i', {}, def ? h('small', {}, 'Chạm để vào trận ngay') : null),
    );
    this.intro = el;
    this.root.append(el);
    window.setTimeout(() => el.remove(), ms);
  }

  /** Người chơi bỏ qua màn xuất hiện: mờ đi thật nhanh. */
  hideBossIntro(): void {
    const el = this.intro;
    this.intro = null;
    if (!el) return;
    el.classList.add('leave');
    window.setTimeout(() => el.remove(), 260);
  }

  /** Boss sang giai đoạn mới: số giai đoạn, tên và câu nó gầm lên. */
  showBossPhase(phase: number, name: string, cry: string, css: string): void {
    this.root.querySelector('.boss-phase')?.remove();
    const el = h('div.boss-phase', { style: `--boss:${css}`, role: 'status' }, h('span', {}, `Giai đoạn ${phase}`), h('strong', {}, name), h('q', {}, cry));
    this.root.append(el);
    window.setTimeout(() => el.remove(), 2600);
  }

  /** Những gì boss đang đặt lên tướng đang điều khiển. */
  private hexChips(sim: BattleSim): HTMLElement[] {
    const { hero } = sim;
    const chips: HTMLElement[] = [];
    const { cold = 0, curse = 0 } = hero.hex ?? {};
    if (cold) chips.push(h('span.chip.cold', { title: 'Đủ 5 tầng thì bị đóng băng. Đỡ chuẩn để xoá hết' }, `Lạnh ${cold}/${BOSS_HEX.cold.max}`));
    if (curse) chips.push(h('span.chip.curse', { title: 'Đỡ chuẩn để xoá hết ấn' }, `Ấn nguyền ${curse} · chịu thêm ${Math.round(curse * BOSS_HEX.curse.taken * 100)}%`));
    if (isSilenced(hero, sim.time)) chips.push(h('span.chip.hush', {}, 'Câm lặng'));
    if (sim.hasBoss && sim.time < (hero.rootedUntil ?? 0)) chips.push(h('span.chip.curse', {}, 'Bị trói chân'));
    return chips;
  }

  setSetup(trial: boolean, roster: ArenaRosterId, tower: number | null = null, campaign: number | null = null): void {
    this.trial = trial;
    this.roster = roster;
    this.tower = tower;
    this.campaign = campaign;
    this.build();
  }

  private has(heroId: HeroId, level: number, id: string): boolean {
    return hasSkill(heroId, this.trial ? Infinity : level, id);
  }

  private saintShown = false;

  private swapDiephamSkills(saint: boolean): void {
    this.saintShown = saint;
    const human = HEROES.diepham.skills;
    const btns = [this.els.sk1, this.els.sk2, this.els.sk3];
    btns.forEach((b, i) => {
      if (!b) return;
      const s = saint ? DIEPHAM_SAINT_SKILLS[i] : human.find((k) => k.id === ['hanhtubi', 'lucdao', 'hienhoa'][i])!;
      (b.querySelector('img') as HTMLImageElement).src = s.icon;
      b.title = s.name + ' · ' + s.description;
      b.setAttribute('aria-label', s.name);
      b.classList.toggle('saint', saint);
    });
  }

  private dragonShown = false;

  private swapKaelSkills(dragon: boolean): void {
    this.dragonShown = dragon;
    const face = this.root.querySelector<HTMLImageElement>('.a-portrait');
    if (face) face.src = heroPortrait('kael', dragon, heroTierOf(this.level));
    const human = HEROES.kael.skills;
    const pairs: [HTMLElement | undefined, string][] = [
      [this.els.combo, 'bachliet'],
      [this.els.ult, 'thienlong'],
    ];
    for (const [b, id] of pairs) {
      if (!b || b.classList.contains('locked')) continue;
      const s = dragon ? KAEL_DRAGON_SKILLS.find((k) => k.replaces === id)! : human.find((k) => k.id === id)!;
      (b.querySelector('img') as HTMLImageElement).src = s.icon;
      b.title = s.name + ' · ' + s.description;
      b.setAttribute('aria-label', s.name);
      b.classList.toggle('dragon', dragon);
    }
  }

  private isTriSkill(): boolean {
    return !!triSkillHero(this.heroId);
  }

  private triSpec(): TriBarSpec {
    if (oneLook(this.heroId)) return oneLookBar(this.heroId);
    if (this.heroId === 'lubu') {
      return { ids: ['xichtho', 'bavuong', 'mathan'], cds: [LUBU_TUNING.xichtho.cooldown, LUBU_TUNING.bavuong.cooldown, LUBU_TUNING.mathan.cooldown], cost3: LUBU_TUNING.mathan.cost, casting: ['Đang lướt', 'Đang chém'] };
    }
    if (this.heroId === 'megumi') {
      const m = MEGUMI_SKILLS;
      return { ids: ['trieuhoi', 'hieulenh', 'daitrieuhoi'], cds: [m.summon.cooldown, m.command.cooldown, m.grand.cooldown], cost3: m.grand.cost, casting: ['Đang kết ấn', 'Đang ra lệnh'] };
    }
    if (this.heroId === 'vanlong') {
      return { ids: ['thuylongquyen', 'longchau', 'cuuthienloivu'], cds: [VANLONG_TUNING.thuylongquyen.cooldown, VANLONG_TUNING.longchau.cooldown, VANLONG_TUNING.cuuthienloivu.cooldown], cost3: VANLONG_TUNING.cuuthienloivu.cost, casting: ['Đang cuốn', 'Phóng sét'] };
    }
    if (this.heroId === 'diepham') {
      if (this.saintShown) {
        return { ids: ['hienhoa', 'hienhoa', 'hienhoa'], cds: [DIEPHAM_TUNING.thanhhu.cooldown, DIEPHAM_TUNING.quyenlam.cooldown, DIEPHAM_TUNING.hienhoa.cooldown], cost3: 0, casting: ['Đang dậm', 'Đang gọi quyền'] };
      }
      return { ids: ['hanhtubi', 'lucdao', 'hienhoa'], cds: [DIEPHAM_TUNING.hanhtubi.cooldown, DIEPHAM_TUNING.lucdao.cooldown, DIEPHAM_TUNING.hienhoa.cooldown], cost3: 0, casting: ['Đang lướt', 'Đang đấm'] };
    }
    return { ids: ['nguyetanh', 'tramcanhda', 'caydalentrang'], cds: [CHUCUOI_TUNING.nguyetanh.cooldown, CHUCUOI_TUNING.tramcanhda.cooldown, CHUCUOI_TUNING.caydalentrang.cooldown], cost3: CHUCUOI_TUNING.caydalentrang.cost, casting: ['Đang lướt', 'Đang chém'] };
  }

  /** Tên chiêu khiên của tướng đang điều khiển. Tướng không có chiêu khiên riêng thì chỉ ghi "Khiên". */
  private shieldName(): string {
    return HEROES[this.heroId].skills.find((k) => k.kind === 'shield')?.name ?? 'Khiên';
  }

  /** Tên trận, cấp đề xuất và lời dặn trên bảng chuẩn bị. */
  private prepNames(): { mode: string; title: string; note?: { text: string; low?: boolean }; goal: string; boss?: BossDef | null } {
    const rec = (no: number) => ({ text: `Cấp đề xuất ${no}`, low: this.level < no });
    const move = `Chạm vùng sáng bên trái để đổi chỗ đứng của ${HEROES[this.heroId].name}.`;
    if (this.duel) return { mode: 'Đối luyện', title: HEROES[this.duel.heroId].name, note: { text: `Cấp ${this.duel.level}` }, goal: move };
    if (this.taming) return { mode: 'Ải Thu Phục', title: this.taming.name, note: rec(this.taming.level), goal: this.taming.hint };
    if (this.tile) return { mode: 'Lãnh thổ', title: this.tile.name, note: rec(this.tile.level), goal: move };
    if (this.campaign) {
      const st = adventureStage(this.campaign);
      const boss = bossIn(st.enemies.map((e) => e.unit));
      return { mode: `Vượt ải · Ải ${st.id}`, title: st.title, note: rec(st.recommendedLevel), goal: boss?.tip ?? move, boss };
    }
    if (this.tower) {
      const boss = bossIn(towerEnemies(this.tower).map((e) => e.unit));
      return { mode: 'Tháp thử thách', title: towerFloorLabel(this.tower), note: rec(towerLevel(this.tower)), goal: boss?.tip ?? move, boss };
    }
    const boss = bossIn(rosterUnits(this.roster));
    return { mode: 'Luyện tập', title: HEROES[this.heroId].name, goal: this.trial ? 'Đang dùng thử: đầy năng lượng, hồi nhanh, gọi lính miễn phí. Trận không lưu gì.' : (boss?.tip ?? move), boss };
  }

  private cancelCountdown(): void {
    if (this.autoTimer !== null) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
  }

  private build(): void {
    this.cancelCountdown();
    if (this.closePopoverHandler) {
      document.removeEventListener('click', this.closePopoverHandler);
      this.closePopoverHandler = null;
    }
    this.saintShown = false;
    this.dragonShown = false;
    const fs = fightSettings();
    this.speed = fs.speed;
    const def = HEROES[this.heroId];
    const civ = CIVS[def.civ];
    const tier = heroTierOf(this.level, def);
    const wk = this.heroId === 'wukong';
    const tri = this.isTriSkill();
    const hp = h('div.a-bar.hp', {}, h('div.fill'), h('div.shield'), h('span.txt'));
    const en = h('div.a-bar.energy', {}, h('div.fill'), h('span.txt'));
    en.hidden = this.heroId === 'kael' && !this.has('kael', this.level, 'thienlong');
    const status = h('div.a-status');
    const card = h(
      'div.a-hero.frame.pilot-frame',
      {
        style: `--civ:${civ.color}`,
        title: 'Ấn để điều khiển tướng này, ấn lần nữa để tướng tự đánh',
        onclick: () => this.cb.onSelectHero?.(this.heroId),
      },
      h('div.a-portrait-wrap', {}, h('img.a-portrait', { src: def.portrait(tier), alt: def.name, draggable: 'false' }), h('span.d-pilot-tag', {}, icon('pad'))),
      h('div.a-hero-main', {}, h('div.a-hero-name', {}, h('strong', {}, def.name), h('span', {}, `Cấp ${this.level} · ${def.tierNames[tier - 1]}`)), hp, en, status),
    );

    this.squadSlots.clear();
    const squadStrip = h('div.squad-strip', {
      hidden: this.squadSpecs.length <= 1,
      title: 'Ấn vào khung tướng (hoặc phím Tab) để điều khiển tướng đó, ấn lần nữa để tướng tự đánh',
    });
    if (this.squadSpecs.length > 1) {
      for (const sp of this.squadSpecs) {
        const sd = HEROES[sp.heroId];
        const sciv = CIVS[sd.civ];
        const hpFill = h('i.sq-hp-fill', { style: 'width:100%' });
        const enFill = h('i.sq-en-fill', { style: 'width:0%' });
        const btn = h(
          'button.squad-slot',
          {
            type: 'button',
            class: sp.heroId === this.heroId ? 'active' : undefined,
            style: `--civ:${sciv.color}`,
            title: `Điều khiển ${sd.name} (Cấp ${sp.level})`,
            onclick: () => this.cb.onSelectHero?.(sp.heroId),
          },
          h('img', { src: sd.portrait(heroTierOf(sp.level, sd)), alt: sd.name, draggable: 'false' }),
          h('span.sq-bars', {}, h('span.sq-bar', {}, hpFill), h('span.sq-bar.en', {}, enFill)),
        ) as HTMLButtonElement;
        this.squadSlots.set(sp.heroId, { btn, hpFill, enFill });
        squadStrip.append(btn);
      }
      squadStrip.append(h('kbd.sq-tab-hint', { title: 'Phím Tab đổi tướng' }, 'Tab'));
    }
    const leftHeroCol = h('div.a-left-col', {}, card, squadStrip);

    const timer = h('div.a-timer.frame', {}, h('span.t', {}, '1:30'), h('span.e', {}, ''));

    const advLabel = this.tower ? 'Tự leo tháp' : this.campaign ? 'Tự vượt ải' : this.tile ? 'Tự chinh phạt' : 'Tự đánh tiếp';
    const autoBadge = h('span.auto-count-dot');
    const autoMainBtn = h(
      'button.a-btn.auto-main',
      { type: 'button', title: 'Bật / tắt nhanh Tự động chiến đấu (Tự tung chiêu + Tự gọi lính)' },
      'Tự động',
      autoBadge,
    );
    const autoCaretBtn = h('button.a-btn.auto-caret', { type: 'button', title: 'Mở tùy chọn bật/tắt lẻ Tự động', 'aria-label': 'Tùy chọn tự động' }, '▾');
    const autoPopover = h('div.auto-popover.frame');
    autoPopover.hidden = true;

    const mkAutoRow = (label: string, desc: string, key: 'autoSkill' | 'autoSub' | 'autoSummon' | 'autoAdvance', onChange?: (on: boolean) => void) => {
      const box = h('input', { type: 'checkbox', checked: fightSettings()[key] }) as HTMLInputElement;
      box.addEventListener('change', () => {
        setFightSetting(key, box.checked);
        if (key === 'autoAdvance' && !box.checked) this.cancelCountdown();
        onChange?.(box.checked);
        syncAutoUi();
      });
      const row = h('label.auto-pop-row', {}, box, h('span.auto-pop-txt', {}, h('strong', {}, label), h('small', {}, desc)));
      return { row, sync: () => (box.checked = fightSettings()[key]) };
    };

    const rSkill = mkAutoRow('Tự chiêu tướng', 'Tướng dẫn đầu tự tung chiêu, tự biến hình', 'autoSkill', (on) => this.cb.onAutoSkill?.(on));
    const rSub = mkAutoRow('Tự chiêu Phó tướng', 'Tắt thì Phó tướng chỉ đánh thường', 'autoSub', (on) => this.cb.onAutoSub?.(on));
    const rSummon = mkAutoRow('Tự gọi lính', 'Tự triệu hồi đội hình quân đoàn', 'autoSummon', (on) => this.cb.onAutoSummon?.(on));
    const rAdv = mkAutoRow(advLabel, 'Thắng tự qua ải / tầng kế', 'autoAdvance', (on) => this.cb.onAutoAdvance?.(on));
    autoPopover.append(rSkill.row, rSub.row, rSummon.row, rAdv.row);

    const syncAutoUi = () => {
      const curFs = fightSettings();
      rSkill.sync();
      rSub.sync();
      rSummon.sync();
      rAdv.sync();
      const cnt = (curFs.autoSkill ? 1 : 0) + (curFs.autoSub ? 1 : 0) + (curFs.autoSummon ? 1 : 0) + (curFs.autoAdvance ? 1 : 0);
      autoMainBtn.classList.toggle('on', cnt > 0);
      autoCaretBtn.classList.toggle('on', cnt > 0);
      autoBadge.textContent = cnt > 0 ? `${cnt}/4` : '';
      autoBadge.hidden = cnt === 0;
    };
    syncAutoUi();

    autoMainBtn.addEventListener('click', () => {
      const curFs = fightSettings();
      const next = !(curFs.autoSkill && curFs.autoSub && curFs.autoSummon);
      setFightSetting('autoSkill', next);
      setFightSetting('autoSub', next);
      setFightSetting('autoSummon', next);
      this.cb.onAutoSkill?.(next);
      this.cb.onAutoSub?.(next);
      this.cb.onAutoSummon?.(next);
      syncAutoUi();
    });
    autoCaretBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      autoPopover.hidden = !autoPopover.hidden;
    });
    this.closePopoverHandler = (e: MouseEvent) => {
      if (!autoPopover.hidden && !autoPopover.contains(e.target as Node) && !autoCaretBtn.contains(e.target as Node)) {
        autoPopover.hidden = true;
      }
    };
    document.addEventListener('click', this.closePopoverHandler);
    const autoGroup = h('div.auto-btn-group', {}, autoMainBtn, autoCaretBtn, autoPopover);
    const autoAdvBtn = Object.assign(h('span', { hidden: true }), { syncAutoUi });

    const speedBtn = h('button.a-btn.speed', { type: 'button', title: 'Đổi tốc độ trận (x1 / x2 / x3)', 'aria-label': 'Đổi tốc độ trận' }, `x${this.speed}`);
    speedBtn.classList.toggle('on', this.speed > 1);
    speedBtn.addEventListener('click', () => {
      this.speed = NEXT_SPEED[this.speed];
      speedBtn.textContent = `x${this.speed}`;
      speedBtn.classList.toggle('on', this.speed > 1);
      setFightSetting('speed', this.speed);
      this.cb.onSpeed(this.speed);
    });
    const optBtn = h('button.a-btn', { type: 'button', title: 'Tùy chọn hiển thị', 'aria-label': 'Tùy chọn hiển thị' }, icon('gear'));
    const opts = h('div.a-opts.frame');
    opts.hidden = true;
    const toggle = (label: string, key: 'shake' | 'reducedFx' | 'hideDamage') => {
      const input = h('input', { type: 'checkbox', checked: fightSettings()[key] }) as HTMLInputElement;
      input.addEventListener('change', () => setFightSetting(key, input.checked));
      return h('label.a-toggle', {}, input, h('span', {}, label));
    };
    opts.append(...audioControls(), toggle('Rung màn hình', 'shake'), toggle('Giảm hiệu ứng', 'reducedFx'), toggle('Ẩn số sát thương', 'hideDamage'));
    optBtn.addEventListener('click', () => (opts.hidden = !opts.hidden));
    const leave = h('button.a-btn.leave', { type: 'button' }, 'Rời');
    leave.addEventListener('click', () => {
      this.cancelCountdown();
      this.cb.onLeave();
    });
    const pause = h('button.a-btn.a-pause', { type: 'button', title: 'Tạm dừng (P)', 'aria-label': 'Tạm dừng', onclick: this.cb.onPause }, h('i'), h('i'));
    const tools = h('div.a-tools.d-tools-compact', {}, autoGroup, speedBtn, pause, optBtn, leave, opts);

    const skill = (id: string, label: string, onClick?: () => void) => {
      const s = def.skills.find((k) => k.id === id)!;
      const unlocked = this.has(this.heroId, this.level, id);
      const b = h(
        'button.a-skill',
        { type: 'button', 'aria-label': s.name, class: unlocked ? undefined : 'locked', disabled: !unlocked || !onClick, title: unlocked ? s.name + ' · ' + s.description : `Mở ở cấp ${s.unlockLevel}` },
        h('img', { src: s.icon, alt: '', draggable: 'false' }),
        h('span.cd'),
        h('span.lbl', {}, unlocked ? label : `Cấp ${s.unlockLevel}`),
        unlocked ? null : h('span.lock', {}, icon('lock')),
      );
      if (onClick) b.addEventListener('click', onClick);
      return b;
    };

    let skills: HTMLElement;
    const extraEls: Record<string, HTMLElement> = {};
    if (tri) {
      const spec = this.triSpec();
      const sk1 = skill(spec.ids[0], slotKey(1), () => this.cb.onSkill1?.());
      const sk2 = skill(spec.ids[1], slotKey(2), () => this.cb.onSkill2?.());
      const sk3 = skill(spec.ids[2], withKey(this.heroId === 'diepham' ? 'Biến hình' : `${spec.cost3} NL`, 'Phím 3'), () => (this.cb.onSkill3 ? this.cb.onSkill3() : this.cb.onUltimate()));
      skills = h('div.a-skills', { 'data-hero': this.heroId }, sk1, sk2, sk3);
      this.shikiBtns.clear();
      if (this.heroId === 'megumi') {
        // Thanh bóng: mỗi thức thần một nút, bấm để gọi đúng con đó, bấm lại để thu về bóng.
        const bar = h('div.a-shiki-bar', { 'aria-label': 'Thức thần' });
        for (const id of SHIKIGAMI_IDS) {
          const d = SHIKIGAMI[id];
          const b = h(
            'button.a-shiki',
            { type: 'button', title: `${d.name}: ${d.description}`, 'aria-label': d.name, onclick: () => this.cb.onShiki?.(id) },
            h('span.pic', { style: `background-image:url(assets/hero-art/spirits/${d.art}.webp)` }),
            h('span.hpbar', {}, h('i')),
            h('span.cd'),
            h('span.nm', {}, d.name),
          ) as HTMLButtonElement;
          this.shikiBtns.set(id, b);
          bar.append(b);
        }
        // Nút nắm quyền Mahoraga: chỉ hiện khi Mahoraga đang trên sân.
        const pilot = h(
          'button.a-shiki.a-pilot',
          { type: 'button', hidden: true, title: 'Điều khiển Mahoraga (phím E). Bấm lại để về Megumi.', onclick: () => this.cb.onPilotShiki?.() },
          h('span.pic.icon', { style: `background-image:url(assets/hero-art/spirits/mahoraga.webp)` }),
          h('span.nm', {}, withKey('Điều khiển', 'E')),
        );
        bar.append(pilot);
        extraEls.pilotBtn = pilot;
        extraEls.shikiBar = bar;
        // Hàng chiêu của Mahoraga thay hàng chiêu Megumi khi đang điều khiển Mahoraga.
        const mskills = h('div.a-skills.a-mskills', { 'data-hero': 'mahoraga' });
        for (const m of MAHORAGA_BAR) {
          const b = h(
            'button.a-skill',
            { type: 'button', title: `${m.s.name}: ${m.desc}`, onclick: () => this.cb.onMahoragaSkill?.(m.slot) },
            h('img', { src: `${MEGUMI_ICON_DIR}/${m.icon}.webp`, alt: '', draggable: 'false' }),
            h('span.cd'),
            h('span.lbl', {}, slotKey(m.slot)),
          );
          extraEls[`msk${m.slot}`] = b;
          mskills.append(b);
        }
        // Trấn Bóng có ở cả hai hàng chiêu: vừa đứng kết ấn vừa điều khiển Mahoraga được.
        const channel = skill(MEGUMI_CHANNEL.skillId, slotKey(4), () => this.cb.onChannel?.());
        const mChannel = skill(MEGUMI_CHANNEL.skillId, slotKey(4), () => this.cb.onChannel?.());
        skills.append(channel);
        mskills.append(mChannel);
        extraEls.channel = channel;
        extraEls.mChannel = mChannel;
        extraEls.mskills = mskills;
      }
      extraEls.sk1 = sk1;
      extraEls.sk2 = sk2;
      extraEls.sk3 = sk3;
    } else {
      const cloud = wk ? skill('candau', 'Tự động') : null;
      // Kael: Bách Liệt Quyền phải bấm (phím 1), Thiên Long phím 2, Long Hóa phím 3. Ngộ Không giữ nguyên.
      const combo = wk ? skill('bienhoa', 'Tự động') : skill('bachliet', slotKey(1), () => this.cb.onCombo?.());
      const ult = wk
        ? skill('phanthan', `${WUKONG_TUNING.phanthan.cost} năng lượng`, () => this.cb.onUltimate())
        : skill('thienlong', withKey(`${SKILL_TUNING.thienlong.cost} NL`, 'Phím 2'), () => this.cb.onUltimate());
      const tf = skill(wk ? 'dainao' : 'longhoa', wk ? 'Đầy 100' : withKey('Hóa rồng', 'Phím 3'), () => this.cb.onTransform());
      skills = h('div.a-skills', { 'data-hero': this.heroId }, cloud, combo, ult, tf);
      extraEls.combo = combo;
      extraEls.ult = ult;
      extraEls.tf = tf;
      if (cloud) extraEls.cloud = cloud;
    }

    const rosterSel = h(
      'select',
      { 'aria-label': 'Đối thủ' },
      ...(Object.keys(ROSTER_LABELS) as ArenaRosterId[]).map((id) => h('option', { value: id, selected: id === this.roster }, ROSTER_LABELS[id])),
    ) as HTMLSelectElement;
    rosterSel.addEventListener('change', () => this.cb.onRoster?.(rosterSel.value as ArenaRosterId));
    const trialBox = h('input', { type: 'checkbox', checked: this.trial }) as HTMLInputElement;
    trialBox.addEventListener('change', () => this.cb.onTrial?.(trialBox.checked));
    const practice = !(this.tile || this.tower || this.campaign || this.taming || this.duel);
    const deploy = prepCard({
      ...this.prepNames(),
      squad: this.squadSpecs.map((sp) => (sp.heroId === this.heroId ? { ...sp, level: this.level } : sp)),
      leader: this.heroId,
      onHero: (id) => this.cb.onSelectHero?.(id),
      extra: [
        practice ? h('label.a-roster', {}, h('span', {}, 'Đối thủ'), rosterSel) : null,
        practice ? h('label.a-toggle.a-trial', { title: 'Mở mọi kỹ năng và hiệu ứng ở cấp hiện tại, đầy năng lượng. Không đổi tiến trình thật.' }, trialBox, h('span', {}, 'Dùng thử toàn bộ kỹ năng')) : null,
        this.dev
          ? h(
              'label.a-roster',
              {},
              h('span', {}, 'Cấp thử (không lưu)'),
              (() => {
                const sel = h('select', {}, h('option', { value: '' }, `Cấp thật (${this.realLevel})`), ...[1, 10, 21, 41, 61, 81, 100].map((l) => h('option', { value: String(l) }, `Cấp ${l}`))) as HTMLSelectElement;
                sel.value = this.testing ? String(this.level) : '';
                sel.addEventListener('change', () => this.cb.onTestLevel?.(sel.value ? Number(sel.value) : null));
                return sel;
              })(),
            )
          : null,
      ],
      back: () => this.cb.onLeave(),
      go: { label: 'Bắt đầu', onClick: () => this.cb.onStart() },
    }).el;
    const result = h('div.a-result');
    result.hidden = true;

    this.own.forEach((el) => el.remove());
    const command = this.panel.mount(timer, extraEls.mskills ? [skills, extraEls.mskills] : [skills], this.cb.onGuard);
    skills.style.setProperty('--light', lightCss(this.heroId));
    this.own = [h('div.a-top', {}, leftHeroCol, command, tools, this.panel.boss.riddle, this.panel.banner), skills, ...(extraEls.shikiBar ? [extraEls.shikiBar, extraEls.mskills] : []), deploy, result];
    this.root.prepend(...this.own);
    this.els = { hp, en, status, timer, deploy, result, skills, tools, card, autoAdvBtn, ...extraEls };
    this.setPhase(this.curPhase);
  }

  setPhase(phase: 'deploy' | 'fight' | 'result'): void {
    this.curPhase = phase;
    this.root.dataset.phase = phase;
    this.els.deploy.hidden = phase !== 'deploy' || this.prologue || this.wits;
    this.els.result.hidden = phase !== 'result';
  }

  private updateSquadStrip(roster: readonly ArenaSquadSlot[]): void {
    if (roster.length <= 1) return;
    for (const slot of roster) {
      const refs = this.squadSlots.get(slot.heroId);
      if (!refs) continue;
      refs.btn.classList.toggle('active', slot.active);
      refs.btn.classList.toggle('down', !slot.alive);
      refs.btn.disabled = !slot.alive;
      refs.hpFill.style.width = slot.alive ? `${Math.max(0, Math.min(100, (slot.hp / Math.max(1, slot.maxHp)) * 100))}%` : '0%';
      refs.enFill.style.width = slot.alive ? `${Math.max(0, Math.min(100, (slot.energy / SKILL_TUNING.energy.max) * 100))}%` : '0%';
    }
  }

  update(sim: BattleSim): void {
    if (sim.heroId !== this.heroId) {
      this.syncControlledHero(sim.heroId, sim.hero.level);
    }
    this.updateSquadStrip(sim.squadRoster());
    const hero = sim.hero;
    const pct = (v: number, m: number) => `${Math.max(0, Math.min(100, (v / m) * 100))}%`;
    (this.els.hp.querySelector('.fill') as HTMLElement).style.width = pct(hero.hp, hero.maxHp);
    (this.els.hp.querySelector('.shield') as HTMLElement).style.width = pct(hero.shield, hero.maxHp);
    (this.els.hp.querySelector('.txt') as HTMLElement).textContent = `${formatNumber(Math.ceil(hero.hp))}/${formatNumber(hero.maxHp)}`;
    (this.els.en.querySelector('.fill') as HTMLElement).style.width = pct(hero.energy, SKILL_TUNING.energy.max);
    (this.els.en.querySelector('.txt') as HTMLElement).textContent = `${Math.floor(hero.energy)}/${SKILL_TUNING.energy.max}`;
    this.els.en.classList.toggle('full', hero.energy >= SKILL_TUNING.energy.max);

    if (this.isTriSkill()) {
      this.updateTriSkill(sim);
      return;
    }
    if (this.heroId === 'wukong') {
      this.updateWukong(sim);
      return;
    }
    const chips: HTMLElement[] = [];
    if (hero.shield > 0) chips.push(h('span.chip.shield', {}, `Khiên ${formatNumber(hero.shield)}`));
    if (hero.passiveStacks > 0) {
      const full = hero.passiveStacks >= SKILL_TUNING.huyetmach.maxStacks;
      chips.push(h(full ? 'span.chip.stack.full' : 'span.chip.stack', {}, full ? 'Huyết mạch thức tỉnh' : `Huyết mạch ${hero.passiveStacks}/${SKILL_TUNING.huyetmach.maxStacks}`));
    }
    if (hero.dragon) chips.push(h('span.chip.dragon', {}, 'Long Hóa đang bật'));
    if (sim.parryActive(hero)) chips.push(h('span.chip.shield', {}, 'Tá Lực'));
    if (hero.frenzy) chips.push(h('span.chip.stack.full', {}, 'Cuồng Bạo'));
    if (sim.allyHeroes.length) {
      const aliveSubs = sim.allyHeroes.filter((a) => a.alive).length;
      chips.push(h('span.chip.shield', {}, `Phó tướng ${aliveSubs}/${sim.allyHeroes.length} · +${sim.synergy.atkBonusPct}% Công`));
    }
    this.els.status.replaceChildren(...this.hexChips(sim), ...chips);
    if (hero.dragon !== this.dragonShown) this.swapKaelSkills(hero.dragon);

    const alive = sim.enemies().filter((e) => e.alive && !e.prop).length;
    this.showTimer(sim, alive);

    const setCd = (btn: HTMLElement, left: number, total: number, ready: boolean, label?: string) => {
      const cd = btn.querySelector('.cd') as HTMLElement;
      cd.style.setProperty('--p', total > 0 && left > 0 ? String(Math.min(1, left / total)) : '0');
      cd.textContent = left > 0 ? String(Math.ceil(left / 1000)) : '';
      btn.classList.toggle('ready', ready);
      if (label !== undefined) (btn.querySelector('.lbl') as HTMLElement).textContent = label;
    };
    if (this.has('kael', hero.level, 'bachliet')) {
      const inCombo = hero.action?.kind === 'combo' || hero.action?.kind === 'dragonRampage';
      const left = inCombo ? 0 : hero.cooldowns.combo - sim.time;
      const c = sim.canCombo();
      (this.els.combo as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.combo, left, SKILL_TUNING.bachliet.cooldown, c.ok, inCombo ? 'Đang đánh' : sim.comboQueued() ? 'Chờ áp sát' : slotKey(1));
    }
    if (this.has('kael', hero.level, 'thienlong')) {
      const c = sim.canUltimate();
      const left = hero.cooldowns.ultimate - sim.time;
      (this.els.ult as HTMLButtonElement).disabled = !c.ok;
      const ut = hero.dragon ? SKILL_TUNING.longthan : SKILL_TUNING.thienlong;
      setCd(this.els.ult, left, ut.cooldown, c.ok, hero.action?.kind === 'dragonGodFist' ? 'Đang thi triển' : left > 0 ? 'Hồi chiêu' : withKey(`${ut.cost} NL`, 'Phím 2'));
    }
    if (this.has('kael', hero.level, 'longhoa')) {
      const c = sim.canTransform();
      const changing = hero.action?.kind === 'transform';
      const left = changing ? 0 : hero.cooldowns.dragon - sim.time;
      (this.els.tf as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.tf, left, SKILL_TUNING.longhoa.toggleCooldown, c.ok, changing ? 'Đang biến hình' : withKey(hero.dragon ? 'Về người' : 'Hóa rồng', 'Phím 3'));
      this.els.tf.classList.toggle('active', hero.dragon);
    }
  }

  /** Đồng hồ và số đối thủ còn lại. Trận nhiều đợt ghi rõ đang ở đợt mấy, và báo trước đợt sau trong lúc nghỉ. */
  private showTimer(sim: BattleSim, alive: number): void {
    const { wave, total } = sim.waveInfo;
    const foes = `Còn ${alive} đối thủ`;
    const text = !alive && sim.waveLaunching && !sim.result ? `Đợt ${wave + 1}/${total} sắp tới` : total > 1 ? `Đợt ${wave}/${total} · ${foes}` : foes;
    (this.els.timer.querySelector('.t') as HTMLElement).textContent = fmtTime(sim.timeLimit - sim.time);
    (this.els.timer.querySelector('.e') as HTMLElement).textContent = text;
  }

  private updateShikiBar(sim: BattleSim): void {
    if (!this.shikiBtns.size) return;
    const panel = sim.shikiPanel();
    if (!panel) return;
    const fighting = this.curPhase === 'fight' && !sim.ended && sim.hero.alive;
    for (const p of panel) {
      const b = this.shikiBtns.get(p.id);
      if (!b) continue;
      const locked = p.status === 'locked';
      b.hidden = locked && !this.dev;
      b.dataset.status = p.status;
      b.disabled = !fighting || locked || ((p.status === 'cooldown' || p.status === 'stored') && p.readyIn > 0);
      (b.querySelector('.hpbar i') as HTMLElement).style.width = `${Math.round(Math.max(0, Math.min(1, p.hpFrac)) * 100)}%`;
      (b.querySelector('.cd') as HTMLElement).textContent = locked ? 'Khoá' : p.readyIn > 0 && p.status !== 'active' ? String(Math.ceil(p.readyIn / 1000)) : '';
    }
    const piloting = sim.pilotingShiki;
    this.root.classList.toggle('mahoraga-pilot', piloting);
    const pb = this.els.pilotBtn as HTMLButtonElement | undefined;
    if (pb) {
      pb.hidden = !piloting && !sim.canPilotMahoraga();
      pb.classList.toggle('on', piloting);
      (pb.querySelector('.nm') as HTMLElement).textContent = piloting ? 'Về Megumi · E' : 'Điều khiển · E';
      pb.disabled = !fighting;
    }
    const ch = sim.channelInfo();
    for (const b of [this.els.channel, this.els.mChannel] as (HTMLButtonElement | undefined)[]) {
      if (!b || !ch || b.classList.contains('locked')) continue;
      b.disabled = !fighting || !ch.ok;
      b.classList.toggle('ready', ch.ok);
      b.classList.toggle('active', ch.active);
      const cd = b.querySelector('.cd') as HTMLElement;
      cd.style.setProperty('--p', ch.left > 0 ? String(Math.min(1, ch.left / ch.total)) : '0');
      cd.textContent = ch.left > 0 ? String(Math.ceil(ch.left / 1000)) : '';
      (b.querySelector('.lbl') as HTMLElement).textContent = ch.active ? withKey('Ngừng', 'Phím 4') : ch.left > 0 ? 'Hồi chiêu' : slotKey(4);
    }
    const info = sim.mahoragaPilotInfo();
    if (!info) return;
    for (const sk of info.skills) {
      const b = this.els[`msk${sk.slot}`] as HTMLButtonElement | undefined;
      if (!b) continue;
      b.disabled = !sk.ok;
      b.classList.toggle('ready', sk.ok);
      const cd = b.querySelector('.cd') as HTMLElement;
      cd.style.setProperty('--p', sk.left > 0 ? String(Math.min(1, sk.left / sk.total)) : '0');
      cd.textContent = sk.left > 0 ? String(Math.ceil(sk.left / 1000)) : '';
      (b.querySelector('.lbl') as HTMLElement).textContent = sk.left > 0 ? 'Hồi chiêu' : slotKey(sk.slot);
    }
  }

  private updateTriSkill(sim: BattleSim): void {
    const hero = sim.hero;
    const chips: HTMLElement[] = [];
    if (hero.shield > 0) chips.push(h('span.chip.shield', {}, `${this.shieldName()} ${formatNumber(hero.shield)}`));
    if (sim.time < hero.hasteUntil) chips.push(h('span.chip.shield', {}, this.heroId === 'nhaiti' ? 'Ẩn Nanh: chạy và đánh nhanh' : 'Nguyệt Ảnh +40% tốc chạy'));
    if (sim.isMoonDomainActive()) {
      const sec = Math.max(1, Math.ceil((sim.moonDomainUntil - sim.time) / 1000));
      chips.push(h('span.chip.dragon', {}, `Lãnh Địa Mặt Trăng · ${sec}s`));
    }
    const foes = sim.enemies().filter((e) => e.alive && !e.prop);
    if (oneLook(this.heroId)) {
      const state = {
        now: sim.time,
        level: this.trial ? Infinity : hero.level,
        hits: hero.passiveStacks,
        braceUntil: hero.braceUntil,
        lamps: hero.lamps,
        stacks: hero.pearl,
        grudges: foes.filter((e) => e.grudgeUntil !== undefined && sim.time < e.grudgeUntil).length,
      };
      for (const c of oneLookChips(this.heroId, state)) chips.push(h(`span.chip.${c.cls}`, {}, c.text));
    }
    const stunned = foes.filter((e) => sim.time < e.stunnedUntil).length;
    const burning = foes.filter((e) => sim.time < e.burnUntil).length;
    const slowed = foes.filter((e) => sim.time < e.slowedUntil).length;
    if (stunned > 0) chips.push(h('span.chip.dragon', {}, `Choáng ×${stunned}`));
    if (burning > 0) chips.push(h('span.chip.stack', {}, `Thiêu đốt ×${burning}`));
    if (slowed > 0) chips.push(h('span.chip.stack', {}, `Làm chậm ×${slowed}`));
    if (sim.allyHeroes.length) {
      const aliveSubs = sim.allyHeroes.filter((a) => a.alive).length;
      chips.push(h('span.chip.shield', {}, `Phó tướng ${aliveSubs}/${sim.allyHeroes.length} · +${sim.synergy.atkBonusPct}% Công`));
    }
    const sh = sim.shikiInfo();
    if (sh) {
      chips.unshift(h('span.chip.shield', {}, `Thức thần ${sh.active}/${sh.maxActive}`));
      const mp = sim.mahoragaPilotInfo();
      if (mp) {
        chips.unshift(
          h('span.chip.dragon', {}, `Mahoraga ${formatNumber(Math.ceil(mp.hp))}/${formatNumber(mp.maxHp)} · Thích nghi ${Math.round(mp.adapt * 100)}%`),
        );
      }
      if (sh.totality > 0) chips.unshift(h('span.chip.stack.full', {}, `Kế Thừa ${sh.totality} tầng · +${Math.round(sh.totality * 15)}%`));
    }
    this.els.status.replaceChildren(...this.hexChips(sim), ...chips);
    this.updateShikiBar(sim);

    this.showTimer(sim, foes.length);

    const setCd = (btn: HTMLElement, left: number, total: number, ready: boolean, label: string) => {
      const cd = btn.querySelector('.cd') as HTMLElement;
      cd.style.setProperty('--p', total > 0 && left > 0 ? String(Math.min(1, left / total)) : '0');
      cd.textContent = left > 0 ? String(Math.ceil(left / 1000)) : '';
      btn.classList.toggle('ready', ready);
      (btn.querySelector('.lbl') as HTMLElement).textContent = label;
    };

    const act = hero.action?.kind ?? '';
    if (this.heroId === 'diepham' && sim.isSaint() !== this.saintShown) this.swapDiephamSkills(sim.isSaint());
    const spec = this.triSpec();
    const [id1, id2, id3] = spec.ids;
    const [cd1, cd2, cd3] = spec.cds;
    const cost3 = spec.cost3;
    if (this.els.sk1 && this.has(this.heroId, hero.level, id1)) {
      const c = sim.canSkill1();
      const casting = act.endsWith('Skill1') || act === 'diephamStomp';
      this.els.sk1.classList.toggle('active', casting);
      const left = casting ? 0 : hero.cooldowns.skill1 - sim.time;
      (this.els.sk1 as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.sk1, left, cd1, c.ok, casting ? spec.casting[0] : left > 0 ? 'Hồi chiêu' : slotKey(1));
    }

    if (this.els.sk2 && this.has(this.heroId, hero.level, id2)) {
      const c = sim.canSkill2();
      const casting = act.endsWith('Skill2') || act === 'diephamFists';
      this.els.sk2.classList.toggle('active', casting);
      const left = casting ? 0 : hero.cooldowns.skill2 - sim.time;
      (this.els.sk2 as HTMLButtonElement).disabled = !c.ok;
      const load = this.heroId === 'vanlong' ? `${sim.pearlStacks()} ngọc` : this.heroId === 'thanhsuong' ? `${swarmSize(hero.pearl)} kiếm` : '';
      setCd(this.els.sk2, left, cd2, c.ok, casting ? spec.casting[1] : left > 0 ? 'Hồi chiêu' : load ? withKey(load, 'Phím 2') : slotKey(2));
    }

    if (this.els.sk3 && this.has(this.heroId, hero.level, id3)) {
      const c = sim.canSkill3();
      const casting = act.endsWith('Skill3') || act === 'diephamRevert';
      const left = casting ? 0 : hero.cooldowns.ultimate - sim.time;
      (this.els.sk3 as HTMLButtonElement).disabled = !c.ok;
      const lbl = casting
        ? 'Đang thi triển'
        : this.heroId === 'chucuoi' && sim.isMoonDomainActive()
          ? 'Lãnh địa mở'
          : left > 0
            ? 'Hồi chiêu'
            : this.heroId === 'diepham'
              ? sim.isSaint()
                ? withKey('Về người', 'Phím 3')
                : hero.energy < DIEPHAM_TUNING.hienhoa.minEnergy
                  ? 'Hết năng lượng'
                  : withKey('Biến hình', 'Phím 3')
              : withKey(`${cost3} NL`, 'Phím 3');
      setCd(this.els.sk3, left, cd3, c.ok, lbl);
      this.els.sk3.classList.toggle('active', casting || (this.heroId === 'chucuoi' && sim.isMoonDomainActive()) || sim.isSaint());
    }
  }

  private updateWukong(sim: BattleSim): void {
    const hero = sim.hero;
    const T = WUKONG_TUNING;
    const chips: HTMLElement[] = [];
    const clones = sim.activeClones();
    if (clones.length) {
      const left = Math.max(...clones.map((c) => c.expireAt)) - sim.time;
      chips.push(h('span.chip.dragon', {}, `Phân thân ${clones.length} · ${Math.max(0, Math.ceil(left / 1000))} giây`));
    }
    if (sim.time >= hero.dodgeFrom && sim.time < hero.dodgeUntil) chips.push(h('span.chip.shield', {}, 'Biến hóa: né mọi đòn'));
    if (sim.allyHeroes.length) {
      const aliveSubs = sim.allyHeroes.filter((a) => a.alive).length;
      chips.push(h('span.chip.shield', {}, `Phó tướng ${aliveSubs}/${sim.allyHeroes.length} · +${sim.synergy.atkBonusPct}% Công`));
    }
    this.els.status.replaceChildren(...this.hexChips(sim), ...chips);
    const alive = sim.enemies().filter((e) => e.alive && !e.prop).length;
    this.showTimer(sim, alive);
    const setCd = (btn: HTMLElement, left: number, total: number, ready: boolean, label: string) => {
      const cd = btn.querySelector('.cd') as HTMLElement;
      cd.style.setProperty('--p', total > 0 && left > 0 ? String(Math.min(1, left / total)) : '0');
      cd.textContent = left > 0 ? String(Math.ceil(left / 1000)) : '';
      btn.classList.toggle('ready', ready);
      (btn.querySelector('.lbl') as HTMLElement).textContent = label;
    };
    const kind = hero.action?.kind;
    if (this.els.cloud && this.has('wukong', hero.level, 'candau')) {
      const left = kind === 'cloud' ? 0 : hero.cooldowns.cloud - sim.time;
      setCd(this.els.cloud, left, T.candau.cooldown, kind !== 'cloud' && left <= 0, kind === 'cloud' ? 'Đang bay' : 'Tự động');
    }
    if (this.has('wukong', hero.level, 'bienhoa')) {
      const left = kind === 'spin' ? 0 : hero.cooldowns.spin - sim.time;
      setCd(this.els.combo, left, T.bienhoa.cooldown, kind !== 'spin' && left <= 0, kind === 'spin' ? 'Đang biến' : 'Tự động');
    }
    if (this.has('wukong', hero.level, 'phanthan')) {
      const c = sim.canUltimate();
      const left = hero.cooldowns.ultimate - sim.time;
      (this.els.ult as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.ult, left, T.phanthan.cooldown, c.ok, left > 0 ? 'Hồi chiêu' : `${T.phanthan.cost} năng lượng`);
    }
    if (this.has('wukong', hero.level, 'dainao')) {
      const c = sim.canTransform();
      (this.els.tf as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.tf, 0, 1, c.ok, kind === 'havoc' ? 'Đang thi triển' : hero.energy >= T.dainao.cost ? 'Sẵn sàng' : 'Đầy 100');
      this.els.tf.classList.toggle('active', kind === 'havoc');
    }
  }

  showResult(
    r: BattleResult,
    opts: {
      stats?: BattleGuard;
      tower?: number | null;
      canClimb?: boolean;
      campaign?: number | null;
      canNextStage?: boolean;
      reward?: ArenaReward | null;
      /** Vượt ải: mốc sao đã có và vừa đạt. */
      stars?: { mask: number; fresh: number } | null;
      tile?: string | null;
      nextTileLabel?: string | null;
      wits?: ArenaWitsResult | null;
      /** Thua khi boss còn đứng: "Viêm Ma Vương còn 24% máu" và cách đánh nó. */
      boss?: { text: string; tip: string } | null;
    } = {},
  ): void {
    this.cancelCountdown();
    if (opts.wits) {
      this.els.result.replaceChildren(this.witsResult(r, opts.wits));
      this.setPhase('result');
      return;
    }
    const name = HEROES[this.heroId].name;
    const win = r.outcome === 'victory';
    const title = win ? 'Chiến thắng' : r.outcome === 'timeout' ? 'Hết giờ' : r.outcome === 'aborted' ? 'Đã rời trận' : 'Thất bại';
    const duel = this.duel;
    const foeName = duel ? (duel.heroId === this.heroId ? `${HEROES[duel.heroId].name} phía đối thủ` : HEROES[duel.heroId].name) : '';
    /** Trận có tiến trình thật: thua thì gợi ý nâng cấp tướng ngay. */
    const real = !this.trial && !this.prologue && !duel;
    const note = this.prologue
      ? `Đây là ${name} ở cấp ${this.level}.`
      : duel && r.outcome !== 'aborted'
        ? win
          ? `${name} đã thắng ${foeName}.`
          : r.outcome === 'timeout'
            ? 'Hết 3 phút mà chưa tướng nào gục.'
            : `${foeName} đã thắng ${name}.`
        : win
        ? opts.tile
          ? `Đã chiếm ${opts.tile}. Ô bắt đầu gửi tài nguyên về thành.`
          : opts.tower
            ? `Đã qua ${towerFloorLabel(opts.tower)}.`
            : opts.campaign
              ? `Đã qua ải ${opts.campaign}: ${adventureStage(opts.campaign).title}.`
              : `${name} đã hạ mọi đối thủ.`
        : r.outcome === 'timeout'
          ? opts.boss
            ? `Hết giờ khi ${opts.boss.text}. ${opts.boss.tip}`
            : 'Chưa hạ hết đối thủ trong thời gian cho phép.'
          : r.outcome === 'aborted'
            ? 'Trận đã dừng giữa chừng.'
            : opts.boss
              ? `${name} gục khi ${opts.boss.text}. ${opts.boss.tip}`
              : `${name} đã gục. Nâng cấp tướng hoặc gọi thêm lính rồi thử lại.`;

    // Thua trận thì tự tắt chuỗi Tự vượt ải / Tự leo tháp để không đâm đầu lặp lại khi chưa đủ sức.
    if (!win && fightSettings().autoAdvance) {
      setFightSetting('autoAdvance', false);
      (this.els.autoAdvBtn as unknown as { syncAutoUi?: () => void })?.syncAutoUi?.();
    }

    let nextAction: (() => void) | null = null;
    let nextLabel = '';
    if (opts.canClimb && opts.tower) {
      nextAction = () => this.cb.onNextFloor?.();
      nextLabel = `Lên tầng ${opts.tower + 1}`;
    } else if (opts.canNextStage && opts.campaign) {
      nextAction = () => this.cb.onNextStage?.();
      nextLabel = `Sang ải ${opts.campaign + 1}`;
    } else if (win && opts.nextTileLabel) {
      nextAction = () => this.cb.onNextTile?.();
      nextLabel = `Đánh ${opts.nextTileLabel}`;
    }

    const autoOn = win && !!nextAction && fightSettings().autoAdvance;
    const autoBanner = autoOn ? h('div.auto-next-banner') : null;

    const rw = opts.reward;
    const act = (label: string, variant: string, run: () => void) =>
      h('button.btn', { type: 'button', class: `btn-${variant}`, onclick: () => (this.cancelCountdown(), run()) }, label);
    const home = opts.campaign ? 'Về bản đồ' : opts.tower ? 'Về tháp' : opts.tile ? 'Về lãnh thổ' : 'Về làng';

    this.els.result.replaceChildren(
      resultCard({
        tone: r.outcome,
        title,
        note,
        stars: win && opts.campaign && opts.stars ? { id: opts.campaign, ...opts.stars } : null,
        reward: rw
          ? { label: rw.firstClear ? `Thưởng lần đầu: +${rw.xp ?? 0} XP, +${rw.heroXp ?? 0} XP tướng` : `Thưởng đánh lại: +${rw.heroXp ?? 0} XP tướng`, resources: rw.resources }
          : null,
        stats: [
          ['Thời gian', fmtTime(r.time)],
          ['Sát thương', formatNumber(Math.round(r.damage))],
          ['Đòn trúng', formatNumber(r.hits)],
          ['Hạ gục', String(r.enemiesDefeated)],
          opts.stats ? ['Liên kích', String(opts.stats.best)] : null,
          opts.stats ? ['Đỡ và phản', `${opts.stats.blocked} / ${opts.stats.counters}`] : null,
        ],
        foot: this.showcase
          ? 'Trận thử không thay đổi tiến trình của bạn.'
          : this.prologue
            ? `${name} của bạn bắt đầu từ cấp 1 và đã có sẵn một chiêu. Trả lời câu hỏi và vượt ải để lên cấp.`
            : duel
              ? 'Trận Đối luyện không có thưởng và không đổi dữ liệu vương quốc.'
              : this.trial
                ? 'Chế độ dùng thử không đổi tiến trình thật.'
                : this.taming
                  ? win
                    ? `Đã thu phục ${this.taming.name}. Megumi gọi được thức thần này trong mọi trận Đấu trường.`
                    : `Chưa thu phục được ${this.taming.name}. ${this.taming.hint}`
                  : null,
        banner: autoBanner,
        actions: [
          act(this.showcase ? 'Chọn tướng' : home, this.prologue ? 'gold' : 'ghost', () => this.cb.onLeave()),
          !win && real && r.outcome !== 'aborted' ? act('Nâng cấp tướng', 'blue', () => this.cb.onLeave('heroes')) : null,
          this.prologue ? null : act(opts.tile || opts.campaign || opts.tower ? 'Đánh lại' : duel ? 'Đấu lại' : 'Chơi lại', nextAction ? 'ghost' : 'gold', () => this.cb.onReplay()),
          nextAction ? act(nextLabel, 'gold', nextAction) : null,
        ],
      }),
    );
    this.setPhase('result');
    const optsPanel = this.root.querySelector<HTMLElement>('.a-opts');
    if (optsPanel) optsPanel.hidden = true;

    if (autoBanner && nextAction) {
      let leftMs = 1500;
      const txt = h('span', {}, `Tự động "${nextLabel}" sau 1.5s...`);
      const stopBtn = h(
        'button.btn.btn-ghost.auto-stop-btn',
        {
          type: 'button',
          onclick: () => {
            this.cancelCountdown();
            setFightSetting('autoAdvance', false);
            (this.els.autoAdvBtn as unknown as { syncAutoUi?: () => void })?.syncAutoUi?.();
            autoBanner.remove();
          },
        },
        'Dừng tự động',
      );
      autoBanner.append(txt, stopBtn);
      this.autoTimer = window.setInterval(() => {
        leftMs -= 200;
        if (leftMs <= 0) {
          this.cancelCountdown();
          nextAction!();
        } else {
          txt.textContent = `Tự động "${nextLabel}" sau ${(leftMs / 1000).toFixed(1)}s...`;
        }
      }, 200);
    }
  }

  /** Kết quả Trí Chiến: đúng bao nhiêu câu, chuỗi dài nhất, và các câu sai để xem lại. */
  private witsResult(r: BattleResult, w: ArenaWitsResult): HTMLElement {
    const win = r.outcome === 'victory';
    const total = w.score.right + w.score.wrong;
    const name = HEROES[this.heroId].name;
    const act = (label: string, variant: string, run: () => void) => h('button.btn', { type: 'button', class: `btn-${variant}`, onclick: run }, label);
    const gained = w.score.right > 0;
    const fromAnswers = `+${w.earned.xp} XP, +${w.earned.heroXp} XP tướng`;
    return resultCard({
      tone: win ? 'victory' : 'defeat',
      title: win ? 'Chiến thắng' : 'Thất bại',
      note: win
        ? w.score.wrong
          ? `${name} đã hạ ${w.bossName}.${w.next ? ` ${w.next} đang chờ.` : ''}`
          : `${name} đã hạ ${w.bossName} mà không sai câu nào.${w.next ? ` ${w.next} đang chờ.` : ''}`
        : `${name} đã gục khi ${w.bossName} còn ${Math.max(1, Math.round(w.bossLeft * 100))}% máu.`,
      reward: w.first
        ? { label: `Thưởng thắng lần đầu: +${w.first.xp} XP, +${w.first.heroXp} XP tướng`, resources: w.first.resources }
        : gained
          ? { label: `Nhận từ ${w.score.right} câu đúng: ${fromAnswers}`, resources: w.earned.resources }
          : null,
      stats: [
        ['Trả lời đúng', `${w.score.right}/${total}`],
        ['Tỉ lệ', `${total ? Math.round((w.score.right / total) * 100) : 0}%`],
        ['Đúng liền nhiều nhất', String(w.score.best)],
      ],
      extra: w.missed.length
        ? h(
            'details.r-missed',
            { open: !win },
            h('summary', {}, `Xem lại ${w.missed.length} câu sai`),
            ...w.missed.map((m) => h('div', {}, h('p', {}, m.prompt), h('strong', {}, m.answer), m.explanation ? h('p', {}, m.explanation) : null)),
          )
        : null,
      foot: w.first && gained ? `${w.score.right} câu đúng trong trận cũng đã cho tài nguyên và ${fromAnswers}.` : null,
      actions: [
        act('Về Trí Chiến', 'ghost', () => this.cb.onLeave()),
        win ? null : act('Ôn bài', 'blue', () => this.cb.onLeave('learning')),
        act('Đánh lại', win && w.next ? 'ghost' : 'gold', () => this.cb.onReplay()),
        w.next ? act('Boss tiếp theo', 'gold', () => this.cb.onNextWits?.()) : null,
      ],
    });
  }

  destroy(): void {
    this.cancelCountdown();
    if (this.closePopoverHandler) {
      document.removeEventListener('click', this.closePopoverHandler);
      this.closePopoverHandler = null;
    }
    this.root.remove();
  }
}
