import { heroTierOf } from '../../config/heroes';
import { heroPortrait } from '../../config/heroArt';
import type { DefenseResult, DefenseSim, SquadRosterSlot } from '../../battle/DefenseSim';
import { fightSettings, setFightSetting, type FightSpeed } from '../../battle/fightSettings';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { CIVS, type CivId } from '../../config/civilizations';
import { CIV_SIEGE_FORTS, civFrontTitle, civSiegeFortress } from '../../config/siegeCivs';
import {
  COMMANDER,
  DEFENSE_WAVES,
  FIELD,
  SIEGE_FIELD,
  SIEGE_MAX_STAGE,
  siegeFortress,
  warOrdersForMode,
  type DefenseMode,
  type WarOrderSlot,
} from '../../config/defense';
import { DIEPHAM_SAINT_SKILLS, DIEPHAM_TUNING } from '../../config/diepham';
import { LANE, LANE_FIELD } from '../../config/lane';
import { OUTPOST_DEFS, OUTPOST_KINDS, type OutpostKind } from '../../config/outposts';
import { HEROES, hasSkill, KAEL_DRAGON_SKILLS, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { VANLONG_TUNING } from '../../config/vanlong';
import { MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_SKILLS, SHIKIGAMI, SHIKIGAMI_IDS, type ShikigamiId } from '../../config/megumi';
import { WUKONG_TUNING } from '../../config/wukong';
import { game } from '../../core/GameContext';
import type { Resources } from '../../core/types';
import { formatCompact, formatNumber } from '../../utils/format';
import { rewardRow } from '../common';
import { h, icon } from '../dom';
import { fortBoard } from '../fortBoard';
import type { FortPiece } from '../../config/fort';
import { audioControls } from '../audioControls';

/** Thông tin trận công thành cho giao diện. */
export interface LaneHudInfo {
  /** Tên trận, ví dụ tên ô đất. */
  name: string;
  /** Tên phe địch. */
  foe: string;
  level: number;
  towerFromEdge?: number;
  /** Bố phòng của địch mà trinh sát thấy trước trận. */
  scout?: { list: readonly FortPiece[]; tower: number; plan?: string };
  /** Trận có giới hạn giờ: đồng hồ đếm ngược. */
  timeLimitMs?: number;
  /** Đấu người chơi. `practice`: đánh thử trận hình của mình, không tính điểm. */
  pvp?: { practice: boolean; raid: boolean; gain: number; loss: number };
}

export interface DefenseHudCallbacks {
  onStart: () => void;
  /** Mở Bố phòng để bày công sự (Thủ thành). */
  onFort?: () => void;
  onSpeed: (s: FightSpeed) => void;
  onAutoSkill: (on: boolean) => void;
  onAutoSummon: (on: boolean) => void;
  onAutoAdvance: (on: boolean) => void;
  /** Bật tắt kiểu đánh Megumi giữ thành. */
  onMegumiHold?: (on: boolean) => void;
  onSelectHero?: (heroId: HeroId) => void;
  onJumpCameraRatio?: (ratio01: number) => void;
  /** Bách Liệt Quyền của Kael (phím Q). */
  onCombo?: () => void;
  onSkill1?: () => void;
  onSkill2?: () => void;
  onSkill3?: () => void;
  onUltimate?: () => void;
  onTransform?: () => void;
  onWarOrder?: (slot: WarOrderSlot) => void;
  /** Bấm nút một thức thần của Megumi: gọi ra, bấm lại để thu về bóng. */
  onShiki?: (id: ShikigamiId) => void;
  /** Nắm hoặc thả quyền điều khiển Mahoraga (phím F). */
  onPilotShiki?: () => void;
  /** Megumi: bắt đầu hoặc ngừng Trấn Bóng (phím G). */
  onChannel?: () => void;
  /** Chiêu của Mahoraga khi đang điều khiển (Q/W/E). */
  onMahoragaSkill?: (slot: 1 | 2 | 3) => void;
  onLeave: () => void;
  onReplay: () => void;
  /** Chơi màn khác (chọn màn hoặc sang màn kế tiếp sau khi thắng). */
  onStage: (stage: number) => void;
}

const MEGUMI_ICON_DIR = 'assets/heroes/megumi';
const MAHORAGA_BAR = [
  { slot: 1 as const, key: 'Q', s: MAHORAGA_SKILLS.rush, icon: 'icon_mahoraga_rush', desc: 'Lao húc tới địch gần nhất (hoặc lao thẳng về trước), gây choáng ngắn.' },
  { slot: 2 as const, key: 'W', s: MAHORAGA_SKILLS.slam, icon: 'icon_mahoraga_slam', desc: 'Dậm đất: sát thương và choáng mọi địch quanh thân.' },
  { slot: 3 as const, key: 'E', s: MAHORAGA_SKILLS.judgement, icon: 'icon_mahoraga_judgement', desc: 'Một cú đấm cực mạnh vào mục tiêu trước mặt.' },
];

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const NEXT_SPEED: Record<FightSpeed, FightSpeed> = { 1: 2, 2: 3, 3: 1 };

const SHORT_ORDER_NAMES: Record<string, string> = {
  'Xe Công Thành': 'Xe Công',
  'Gia Cố Thành': 'Gia Cố',
  'Mưa Hỏa Tiễn': 'Hỏa Tiễn',
  'Trống Trận': 'Trống Trận',
};

export interface DefenseRewardSummary {
  label: string;
  resources: Partial<Resources>;
  xp?: number;
  heroXp?: number;
}

interface SquadSlotRefs {
  btn: HTMLButtonElement;
  hpFill: HTMLElement;
  enFill: HTMLElement;
  reviveEl: HTMLElement;
}

/**
 * Giao diện DOM cho Bảo vệ thành / Tử thủ vô tận / Công thành chiến:
 * - Cụm trên đối xứng 3 vùng: Phe Ta (Thành chính + Tướng đang điều khiển + Dải đổi 5 tướng) — Đồng hồ & La bàn chiến tuyến — Phe Địch & Công cụ gom gọn.
 * - Cụm dưới 1 dải Dock sát đáy: Kỹ năng tướng (Q/W/E) — Gọi lính (1–4) — Quân lệnh (R/T/Y) kèm dải Tài nguyên thời gian thực.
 */
export class DefenseHud {
  readonly root: HTMLElement;
  readonly summonSlot: HTMLElement;
  private els: Record<string, HTMLElement> = {};
  private orderBtns: HTMLElement[] = [];
  private dockObserver: ResizeObserver | null = null;
  private squadSlots = new Map<HeroId, SquadSlotRefs>();
  private shikiBtns = new Map<ShikigamiId, HTMLButtonElement>();
  private deployHeroBtns = new Map<HeroId, HTMLButtonElement>();
  private speed: FightSpeed = fightSettings().speed;
  private autoSkill = fightSettings().autoSkill;
  private autoSummon = fightSettings().autoSummon;
  private autoAdvance = fightSettings().autoAdvance;
  private waves = DEFENSE_WAVES;
  private saintShown = false;
  private dragonShown = false;
  private autoTimer: number | null = null;
  private closePopoverHandler: ((e: MouseEvent) => void) | null = null;

  constructor(
    parent: HTMLElement,
    private cb: DefenseHudCallbacks,
    private stage: number,
    private maxStage: number,
    castleLevel: number,
    private leader: { heroId: HeroId; level: number } | null = null,
    /** Trận giữ ô bị phản công: tên ô, số đợt. Thua hoặc rút lui là mất ô. */
    private hold: { tileName: string; waves: number } | null = null,
    private mode: DefenseMode = 'defense',
    private bestRecord = 0,
    /** Công thành vào nền văn minh này (5 pháo đài); null là 15 Pháo Đài Hắc Ám. */
    private foeCiv: CivId | null = null,
    private squadSpecs: readonly { heroId: HeroId; level: number }[] = leader ? [leader] : [],
    /** Công thành đường thẳng: tên pháo đài, phe địch, cấp lính địch. Không có đợt quái, thắng khi phá nhà chính địch. */
    private lane: LaneHudInfo | null = null,
  ) {
    this.waves = hold?.waves ?? DEFENSE_WAVES;
    this.root = h('div.arena-ui.defense-ui', { 'data-mode': mode });
    parent.append(this.root);

    // 1. CỘT TRÁI: Thành chính + Tướng đang điều khiển + Dải đổi nhanh 5 tướng
    const hp = h('div.a-bar.hp', {}, h('div.fill'), h('span.txt'));
    const modeSub = hold
      ? `Giữ ô · Màn ${stage}`
      : mode === 'siege'
        ? `Cấp ${castleLevel}`
        : mode === 'endless'
          ? `Cấp ${castleLevel} · Kỷ lục ${bestRecord} đợt`
          : `Cấp ${castleLevel} · Màn ${stage}`;
    const card = h(
      'div.d-castle.frame',
      {},
      h('div.d-castle-name', {}, h('strong', {}, '🏰 Thành chính'), h('span', {}, modeSub)),
      hp,
    );

    const cmdWrap = h('div.d-cmd-wrap');
    const squadStrip = h('div.squad-strip', {
      hidden: this.squadSpecs.length <= 1,
      title: 'Ấn vào khung tướng (hoặc phím Tab) để điều khiển tướng đó, ấn lần nữa để tướng tự đánh',
    });
    this.buildSquadStrip(squadStrip);

    const leftCol = h('div.d-top-left', {}, h('div.d-ally-row', {}, card, cmdWrap), squadStrip);

    // 2. CỘT GIỮA: Đồng hồ & La bàn chiến tuyến (Công thành)
    let wave: HTMLElement;
    const extraTopEls: Record<string, HTMLElement> = {};
    if (mode === 'siege') {
      const timerTxt = h('strong.d-siege-time', {}, lane ? `⏱ ${fmtTime(lane.timeLimitMs ?? 0)}` : '6:00');
      const countTxt = h('span.d-siege-counts', {}, lane ? 'Ta 0 · Địch 0' : '⚔️ 0 · 🔨 0');
      const dangerTag = h('span.d-gate-alert', { hidden: true }, '⚠️ Cổng bị đánh!');

      const bastionPct = lane
        ? `${Math.round(((LANE_FIELD.width - (lane.towerFromEdge ?? LANE.towerFromEdge) - FIELD.gateX) / (LANE_FIELD.width - 2 * FIELD.gateX)) * 100)}%`
        : `${Math.round((SIEGE_FIELD.bastionX / SIEGE_FIELD.width) * 100)}%`;
      const mmFill = h('div.mm-fill');
      const mmBastion = h('span.mm-mark.bastion', { style: `left:${bastionPct}`, title: lane ? 'Trụ Hộ Thành (còn đứng thì nhà chính địch chỉ nhận 35% ST)' : 'Trụ Hộ Thành (-65% ST)' }, '🛡️');
      const mmHero = h('span.mm-dot.hero', { title: 'Vị trí tướng đang điều khiển' });
      const mmRam = h('span.mm-dot.ram', { hidden: true, title: 'Xe Công Thành' });
      const mmFoe = h('span.mm-dot.foe', { hidden: true, title: 'Mũi nhọn quân địch' });
      const minimap = h(
        'div.siege-minimap',
        { title: 'Thanh chiến tuyến Công Thành — Chạm vào để chuyển nhanh góc nhìn camera' },
        h('span.mm-end.ally', {}, '🏰'),
        h('div.mm-track', {}, mmFill, mmBastion, mmFoe, mmRam, mmHero),
        h('span.mm-end.enemy', {}, '🏯'),
      );
      minimap.addEventListener('click', (ev) => {
        const rect = minimap.getBoundingClientRect();
        if (rect.width <= 0) return;
        const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        this.cb.onJumpCameraRatio?.(ratio);
      });

      wave = h(
        'div.a-timer.frame.d-wave.d-siege-center',
        {},
        h(
          'div.d-siege-head',
          {},
          h('span.d-stage-pill', {}, lane ? lane.name : `PĐ ${stage}/${this.siegeMax}`),
          timerTxt,
          countTxt,
          dangerTag,
        ),
        minimap,
        lane ? this.outpostRow() : null,
      );
      extraTopEls.timerTxt = timerTxt;
      extraTopEls.countTxt = countTxt;
      extraTopEls.dangerTag = dangerTag;
      extraTopEls.mmFill = mmFill;
      extraTopEls.mmBastion = mmBastion;
      extraTopEls.mmHero = mmHero;
      extraTopEls.mmRam = mmRam;
      extraTopEls.mmFoe = mmFoe;
      extraTopEls.minimap = minimap;
    } else {
      const waveInit = mode === 'endless' ? 'Tử Thủ · Đợt 0 (Vô Tận)' : `Đợt 0/${this.waves}`;
      wave = h('div.a-timer.frame.d-wave', {}, h('span.t', {}, waveInit), h('span.e', {}, ''));
    }
    const centerCol = h('div.d-top-center', {}, wave);

    // 3. CỘT PHẢI: Cụm nút gom gọn + Thẻ Pháo Đài Địch & Thanh Trụ Hộ Thành
    const tools = this.buildCompactTools(extraTopEls);
    let enemyCard: HTMLElement | null = null;
    if (mode === 'siege') {
      const fDef = this.fortress(stage);
      const eHp = h('div.a-bar.hp.d-enemy-hp', {}, h('div.fill'), h('span.txt'));
      const bBar = h('div.a-bar.d-bastion-bar', {}, h('div.fill'), h('span.txt', {}, lane ? '🛡️ Trụ Hộ Thành' : '🛡️ Trụ Khiên (-65% ST)'));
      enemyCard = h(
        'div.d-castle.d-enemy-castle.frame',
        {},
        lane
          ? h('div.d-castle-name', {}, h('strong', {}, `🏯 ${lane.foe}`), h('span.d-rec-pill', {}, `Cấp ${lane.level}`))
          : h('div.d-castle-name', {}, h('strong', {}, `🏯 ${fDef.name}`), h('span.d-rec-pill', {}, `Cấp ${fDef.recommendedLevel}+`)),
        eHp,
        bBar,
      );
      extraTopEls.enemyHp = eHp;
      extraTopEls.bastionBar = bBar;
    }
    const rightCol = h('div.d-top-right', {}, tools, enemyCard);

    // 4. DẢI DOCK ĐÁY: [Kỹ năng tướng | Gọi lính | Quân lệnh]. Không còn dòng hướng dẫn di chuyển (17/12).
    const skillsSlot = h('div.d-skills-slot');
    this.summonSlot = h('div.d-summon-slot');
    const ordersBar = this.buildOrdersBar();
    const dockRow = h('div.d-dock-row', {}, skillsSlot, this.summonSlot, ordersBar);
    const bottomDock = h('div.d-bottom-dock', {}, dockRow);

    // 5. BẢNG CHUẨN BỊ VÀO TRẬN & KẾT QUẢ
    const deploy = this.buildDeployCard();
    const result = h('div.a-result');
    result.hidden = true;

    this.root.replaceChildren(h('div.a-top.d-top', {}, leftCol, centerCol, rightCol), bottomDock, deploy, result);
    this.watchDock(bottomDock);
    this.els = {
      hp,
      wave,
      deploy,
      result,
      bottomDock,
      cmdWrap,
      skillsSlot,
      squadStrip,
      ...extraTopEls,
    };

    if (this.leader) {
      this.rebuildCommanderAndSkills(this.leader.heroId, this.leader.level);
    }
    this.setPhase('deploy');
  }

  private buildCompactTools(extraEls: Record<string, HTMLElement>): HTMLElement {
    const autoBadge = h('span.auto-count-dot');
    const autoMainBtn = h(
      'button.a-btn.auto-main',
      {
        type: 'button',
        title: 'Bật / tắt nhanh Tự động chiến đấu (Tự tung chiêu + Tự gọi lính)',
      },
      '⚡',
      h('span.auto-lbl', {}, ' Tự động'),
      autoBadge,
    );
    const autoCaretBtn = h(
      'button.a-btn.auto-caret',
      {
        type: 'button',
        title: 'Mở tùy chọn bật/tắt lẻ từng chế độ Tự động',
        'aria-label': 'Tùy chọn tự động',
      },
      '▾',
    );

    const popover = h('div.auto-popover.frame');
    popover.hidden = true;

    const mkSwitchRow = (
      label: string,
      desc: string,
      getVal: () => boolean,
      onToggle: (on: boolean) => void,
    ): { row: HTMLElement; sync: () => void } => {
      const box = h('input', { type: 'checkbox', checked: getVal() }) as HTMLInputElement;
      box.addEventListener('change', () => {
        onToggle(box.checked);
        syncAutoUi();
      });
      const row = h(
        'label.auto-pop-row',
        {},
        box,
        h('span.auto-pop-txt', {}, h('strong', {}, label), h('small', {}, desc)),
      );
      return { row, sync: () => (box.checked = getVal()) };
    };

    const skRow = mkSwitchRow('Tự chiêu tướng', 'Tự tung kỹ năng & biến hình', () => this.autoSkill, (on) => {
      this.autoSkill = on;
      setFightSetting('autoSkill', on);
      this.cb.onAutoSkill(on);
    });
    const sumRow = mkSwitchRow('Tự gọi lính & lệnh', 'Tự gọi quân & phát Quân lệnh', () => this.autoSummon, (on) => {
      this.autoSummon = on;
      setFightSetting('autoSummon', on);
      this.cb.onAutoSummon(on);
    });
    const advLabel = this.mode === 'siege' ? 'Tự công pháo đài kế' : this.mode === 'endless' ? 'Tự tái đấu' : 'Tự qua màn kế';
    const advRow = this.hold
      ? null
      : mkSwitchRow(advLabel, 'Thắng tự sang màn tiếp theo', () => this.autoAdvance, (on) => {
          this.autoAdvance = on;
          setFightSetting('autoAdvance', on);
          this.cancelCountdown();
          this.cb.onAutoAdvance(on);
        });

    // Kiểu đánh riêng của Megumi: chỉ hiện khi đội có Megumi, không tính vào số mục tự động đang bật.
    const holdRow = this.squadSpecs.some((s) => s.heroId === 'megumi')
      ? mkSwitchRow('Megumi giữ thành', 'Đứng trước cổng, gọi thức thần và giữ Trấn Bóng', () => fightSettings().megumiHold, (on) => {
          setFightSetting('megumiHold', on);
          this.cb.onMegumiHold?.(on);
        })
      : null;

    popover.append(skRow.row, sumRow.row, ...(advRow ? [advRow.row] : []), ...(holdRow ? [holdRow.row] : []));

    const syncAutoUi = () => {
      skRow.sync();
      sumRow.sync();
      advRow?.sync();
      holdRow?.sync();
      const total = this.hold ? 2 : 3;
      const activeCount = (this.autoSkill ? 1 : 0) + (this.autoSummon ? 1 : 0) + (!this.hold && this.autoAdvance ? 1 : 0);
      autoMainBtn.classList.toggle('on', activeCount > 0);
      autoCaretBtn.classList.toggle('on', activeCount > 0);
      autoBadge.textContent = activeCount > 0 ? `${activeCount}/${total}` : '';
      autoBadge.hidden = activeCount === 0;
    };
    syncAutoUi();

    autoMainBtn.addEventListener('click', () => {
      const turnOn = !(this.autoSkill && this.autoSummon);
      this.autoSkill = turnOn;
      this.autoSummon = turnOn;
      setFightSetting('autoSkill', turnOn);
      setFightSetting('autoSummon', turnOn);
      this.cb.onAutoSkill(turnOn);
      this.cb.onAutoSummon(turnOn);
      syncAutoUi();
    });

    autoCaretBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      popover.hidden = !popover.hidden;
    });

    this.closePopoverHandler = (e: MouseEvent) => {
      if (!popover.hidden && !popover.contains(e.target as Node) && !autoCaretBtn.contains(e.target as Node)) {
        popover.hidden = true;
      }
    };
    document.addEventListener('click', this.closePopoverHandler);

    const autoGroup = h('div.auto-btn-group', {}, autoMainBtn, autoCaretBtn, popover);
    extraEls.autoMainBtn = autoMainBtn;
    extraEls.autoSyncProxy = Object.assign(h('span', { hidden: true }), { syncAutoUi });

    const speedBtn = h(
      'button.a-btn.speed',
      {
        type: 'button',
        class: this.speed > 1 ? 'on' : undefined,
        title: 'Đổi tốc độ trận (x1 / x2 / x3)',
        'aria-label': 'Đổi tốc độ trận',
      },
      `x${this.speed}`,
    );
    speedBtn.addEventListener('click', () => {
      this.speed = NEXT_SPEED[this.speed];
      speedBtn.textContent = `x${this.speed}`;
      speedBtn.classList.toggle('on', this.speed > 1);
      setFightSetting('speed', this.speed);
      this.cb.onSpeed(this.speed);
    });

    const leave = h(
      'button.a-btn.leave',
      {
        type: 'button',
        title: this.hold ? 'Rút lui giữa trận coi như thua, ô sẽ mất' : this.lane ? 'Rút lui giữa trận coi như thua' : 'Rời trận về làng',
      },
      this.hold || this.lane ? 'Rút lui' : 'Rời',
    );
    leave.addEventListener('click', () => {
      this.cancelCountdown();
      this.cb.onLeave();
    });

    // Tùy chọn hiển thị trong trận: âm thanh, rung, giảm hiệu ứng, ẩn số sát thương (giữ qua các trận).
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

    return h('div.a-tools.d-tools-compact', {}, autoGroup, speedBtn, optBtn, leave, opts);
  }

  /** Ghi khoảng từ đáy màn tới mép trên dải dock vào biến CSS, để bảng lệnh công thành luôn nằm ngay trên dock dù dock cao thấp. */
  private watchDock(dock: HTMLElement): void {
    this.dockObserver?.disconnect();
    const apply = () => {
      const rootRect = this.root.getBoundingClientRect();
      const top = dock.getBoundingClientRect().top;
      if (!dock.offsetParent || rootRect.height === 0) return;
      this.root.style.setProperty('--dock-top', `${Math.max(0, Math.round(rootRect.bottom - top))}px`);
    };
    if (typeof ResizeObserver === 'undefined') return;
    this.dockObserver = new ResizeObserver(apply);
    this.dockObserver.observe(dock);
    this.dockObserver.observe(this.root);
    requestAnimationFrame(apply);
  }

  private buildSquadStrip(container: HTMLElement): void {
    this.squadSlots.clear();
    container.replaceChildren();
    if (this.squadSpecs.length <= 1) return;
    for (const spec of this.squadSpecs) {
      const d = HEROES[spec.heroId];
      const civ = CIVS[d.civ];
      const hpFill = h('i.sq-hp-fill', { style: 'width:100%' });
      const enFill = h('i.sq-en-fill', { style: 'width:0%' });
      const reviveEl = h('span.sq-revive', { hidden: true });
      const btn = h(
        'button.squad-slot',
        {
          type: 'button',
          class: this.leader?.heroId === spec.heroId ? 'active' : undefined,
          style: `--civ:${civ.color}`,
          title: `Điều khiển ${d.name} (Cấp ${spec.level}) — dùng toàn bộ chiêu Q/W/E & di chuyển`,
          onclick: () => this.cb.onSelectHero?.(spec.heroId),
        },
        h('img', { src: d.portrait(heroTierOf(spec.level, d)), alt: d.name, draggable: 'false' }),
        reviveEl,
        h('span.sq-bars', {}, h('span.sq-bar', {}, hpFill), h('span.sq-bar.en', {}, enFill)),
      ) as HTMLButtonElement;
      this.squadSlots.set(spec.heroId, { btn, hpFill, enFill, reviveEl });
      container.append(btn);
    }
    container.append(h('kbd.sq-tab-hint', { title: 'Nhấn phím Tab để đổi nhanh qua các tướng trong đội hình' }, 'Tab'));
  }

  private buildDeployCard(): HTMLElement {
    const f = this.fortress(this.stage);
    const stagePicker =
      !this.hold && !this.lane?.pvp && this.mode !== 'endless' && this.maxStage > 1
        ? h(
            'label.a-roster',
            {},
            h('span', {}, this.mode === 'siege' ? 'Pháo đài:' : 'Chọn màn:'),
            (() => {
              const sel = h(
                'select',
                { 'aria-label': this.mode === 'siege' ? 'Chọn pháo đài công thành' : 'Chọn màn bảo vệ thành' },
                ...Array.from({ length: this.maxStage }, (_, idx) => {
                  const s = idx + 1;
                  const label =
                    this.mode === 'siege'
                      ? `${s}. ${this.fortress(s).name}${s <= this.bestRecord ? ' ✓' : ' (Mới)'}`
                      : s < this.maxStage
                        ? `Màn ${s} ✓`
                        : `Màn ${s} (Mới)`;
                  return h('option', { value: String(s), selected: s === this.stage }, label);
                }),
              ) as HTMLSelectElement;
              sel.addEventListener('change', () => this.cb.onStage(Number(sel.value)));
              return sel;
            })(),
          )
        : null;

    const leadLv = this.leader?.level ?? 0;
    const lowLv = this.mode === 'siege' && leadLv > 0 && leadLv < f.recommendedLevel;

    const pvp = this.lane?.pvp;
    const headerBadges = pvp
      ? h(
          'div.deploy-head-badges',
          {},
          h('span.campaign-badge.tier-boss', {}, pvp.practice ? 'Đánh thử' : pvp.raid ? 'Cướp tài nguyên' : 'Đấu điểm hạng'),
          h('span.deploy-rec', {}, pvp.practice ? 'Không tính điểm, không có thưởng' : `Thắng +${pvp.gain} điểm, thua -${pvp.loss} điểm`),
        )
      : this.mode === 'siege'
        ? h(
            'div.deploy-head-badges',
            {},
            h('span.campaign-badge.tier-boss', {}, this.foeCiv ? `${civFrontTitle(this.foeCiv)} · ${this.stage}/${this.siegeMax}` : `Công Thành Chiến · ${this.stage}/${this.siegeMax}`),
            h('span.deploy-rec', { class: lowLv ? 'warn' : undefined }, `Đề xuất Cấp ${f.recommendedLevel}+`),
          )
        : this.mode === 'endless'
          ? h('div.deploy-head-badges', {}, h('span.campaign-badge.tier-elite', {}, `Tử Thủ Vô Tận · Kỷ lục ${this.bestRecord} đợt`))
          : h('div.deploy-head-badges', {}, h('span.campaign-badge.tier-common', {}, this.hold ? `Giữ ô · ${this.hold.tileName}` : `Bảo Vệ Thành · Màn ${this.stage}`));

    const titleText =
      pvp
        ? this.lane!.name
        : this.mode === 'siege'
        ? f.name
        : this.mode === 'endless'
          ? 'Huyết Chiến Tử Thủ'
          : this.hold
            ? `Bảo vệ ${this.hold.tileName}`
            : `Phòng Thủ Cổng Thành · Màn ${this.stage}`;

    const loreText =
      this.mode === 'siege'
        ? f.lore
        : this.mode === 'endless'
          ? 'Quái khởi đầu từ ngưỡng Endgame kèm Đột biến mỗi đợt và Đại Ma Thần mỗi 5 đợt. Chỉ huy quân và tướng đi cùng: Phòng thủ (Z), Giữ vị trí (X), Tấn công (C).'
          : `${this.waves} đợt quái chia nhau đi ba ngả đường. Bày công sự đúng ngả rồi hãy vào trận.`;

    const chips =
      this.mode === 'siege' && !pvp
        ? h(
            'div.deploy-chips',
            {},
            h('span.deploy-chip', {}, '🛡️ Phá Trụ gỡ khiên -65%'),
            h('span.deploy-chip', {}, '💣 Né vòng đỏ Đại Pháo'),
            h('span.deploy-chip', {}, '🔨 Xe Công [R] · Tên [T] · Trống [Y]'),
          )
        : h(
            'div.deploy-chips',
            {},
            h('span.deploy-chip', {}, '⚔️ Gọi lính phím 1–4'),
            h('span.deploy-chip', {}, '✨ Chiêu tướng Q · W · E'),
            h('span.deploy-chip', {}, '🛡️ Gia Cố [R] · Tên [T] · Trống [Y]'),
          );

    this.deployHeroBtns.clear();
    const squadBox = this.squadSpecs.length
      ? h(
          'div.deploy-squad',
          {},
          h('span.deploy-squad-lbl', {}, this.squadSpecs.length > 1 ? 'Chọn tướng cầm lái đầu trận (trong trận ấn vào khung chọn tướng để đổi):' : 'Tướng xuất trận:'),
          h(
            'div.deploy-squad-list',
            {},
            ...this.squadSpecs.map((sp) => {
              const d = HEROES[sp.heroId];
              const civ = CIVS[d.civ];
              const b = h(
                'button.deploy-hero-pick',
                {
                  type: 'button',
                  class: this.leader?.heroId === sp.heroId ? 'active' : undefined,
                  style: `--civ:${civ.color}`,
                  onclick: () => this.cb.onSelectHero?.(sp.heroId),
                },
                h('img', { src: d.portrait(heroTierOf(sp.level, d)), alt: d.name, draggable: 'false' }),
                h('span', {}, h('strong', {}, d.name), h('small', {}, `Cấp ${sp.level}`)),
              ) as HTMLButtonElement;
              this.deployHeroBtns.set(sp.heroId, b);
              return b;
            }),
          ),
        )
      : h('p.a-trial-note', {}, 'Chưa xếp tướng vào đội hình ở Đại sảnh anh hùng nên trận này chỉ có quân đoàn.');

    return h(
      'div.a-deploy.d-deploy-card.frame',
      {},
      headerBadges,
      h('h3.deploy-title', {}, titleText),
      this.lane ? null : h('p.deploy-lore', {}, loreText),
      this.lane
        ? h(
            'div.s-intro',
            {},
            h('p', {}, pvp ? null : h('strong', {}, `${this.foeCiv ? `${civFrontTitle(this.foeCiv)} · ` : ''}${this.lane.name}. `), `Phá nhà chính của ${this.lane.foe} ở cuối đường bên phải để thắng. Mất Thành chính là thua. ${this.lane.timeLimitMs ? `Hết ${this.lane.timeLimitMs / 60_000} phút mà thành địch còn đứng cũng là thua.` : 'Trận không giới hạn thời gian.'}`),
            h(
              'ul',
              {},
              h('li', {}, 'Tìm ngả mỏng nhất ở bảng trinh sát rồi chọn Ngả đánh (phím N). Tướng gây ít sát thương lên công sự, khí tài (U, I, O) phá nhanh hơn.'),
              h('li', {}, 'Trụ Hộ Thành ở ngả giữa còn đứng thì nhà chính địch chỉ nhận 35% sát thương.'),
              h('li', {}, 'Chiếm ba điểm giữa sân: Tháp Canh cho vàng, Trại Lính cho ba lính khi hạ xong, Làng góp lính đều. Hạ lính và phá công sự địch cũng có vàng.'),
              h('li', {}, 'Mua lính bằng phím 1 tới 4, rồi ra lệnh Phòng thủ (Z), Giữ vị trí (X), Tấn công (C).'),
              h('li', {}, 'Tướng tự đánh. Ấn khung tướng để tự dẫn, ấn lần nữa để trả lại. Kỹ năng phím Q, W, E.'),
            ),
          )
        : null,
      this.lane?.scout
        ? h('div.deploy-scout', {}, h('strong', {}, 'Trinh sát'), this.lane.scout.plan ? h('span', {}, ` ${this.lane.scout.plan}`) : null, fortBoard({ list: this.lane.scout.list, tower: this.lane.scout.tower, gateRight: true, hideTraps: true }))
        : null,
      this.lane ? null : chips,
      squadBox,
      stagePicker,
      h(
        'div.a-deploy-actions',
        {},
        h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về làng'),
        this.mode === 'defense' ? h('button.btn.btn-blue', { type: 'button', onclick: () => this.cb.onFort?.() }, 'Bố phòng') : null,
        h(
          'button.btn.btn-gold',
          { type: 'button', onclick: () => this.cb.onStart() },
          this.mode === 'siege' ? '⚔️ Phát lệnh Công Thành' : this.mode === 'endless' ? '⚔️ Bắt đầu Tử Thủ' : '⚔️ Bắt đầu',
        ),
      ),
    );
  }

  /** Đang điều khiển tay (true) hay tướng tự đánh (false). */
  setPiloting(on: boolean): void {
    this.root.classList.toggle('piloting', on);
    this.root.classList.toggle('self-fight', !on);
  }

  /** Dựng lại thẻ Tướng đang cầm lái và thanh Kỹ năng Q/W/E tương ứng khi người chơi đổi tướng. */
  syncControlledHero(heroId: HeroId, level: number): void {
    if (this.leader && this.leader.heroId === heroId && this.leader.level === level && this.els.cmd) return;
    this.leader = { heroId, level };
    this.saintShown = false;
    this.dragonShown = false;
    this.rebuildCommanderAndSkills(heroId, level);
    for (const [id, refs] of this.squadSlots) {
      refs.btn.classList.toggle('active', id === heroId);
    }
    for (const [id, btn] of this.deployHeroBtns) {
      btn.classList.toggle('active', id === heroId);
    }
  }

  private rebuildCommanderAndSkills(heroId: HeroId, level: number): void {
    const d = HEROES[heroId];
    const civ = CIVS[d.civ];
    const cmdHp = h('div.a-bar.hp.d-cmd-hp', {}, h('div.fill'), h('div.shield'), h('span.txt'));
    const cmdEn = h('div.a-bar.energy.d-cmd-en', {}, h('div.fill'), h('span.txt'));
    cmdEn.hidden = heroId === 'kael' && !hasSkill('kael', level, 'thienlong');
    const cmdStatus = h('div.a-status.d-cmd-status');
    const cmd = h(
      'div.d-cmd.frame.pilot-frame',
      {
        style: `--civ:${civ.color}`,
        title: `${d.name} (Hào quang +${Math.round(COMMANDER.auraAtk * 100)}% công lính gần). Ấn để điều khiển, ấn lần nữa để tướng tự đánh.`,
        onclick: () => this.cb.onSelectHero?.(heroId),
      },
      h('div.d-cmd-avatar', {}, h('img', { src: d.portrait(heroTierOf(level, d)), alt: d.name, draggable: 'false' }), h('span.d-pilot-tag', {}, '🎮')),
      h(
        'div.d-cmd-body',
        {},
        h('div.d-cmd-name', {}, h('strong', {}, d.name), h('span', {}, `Cấp ${level}`)),
        cmdHp,
        cmdEn,
        cmdStatus,
      ),
    );
    this.els.cmdWrap.replaceChildren(cmd);
    this.els.cmd = cmd;
    this.els.cmdHp = cmdHp;
    this.els.cmdEn = cmdEn;
    this.els.cmdStatus = cmdStatus;

    delete this.els.sk1;
    delete this.els.sk2;
    delete this.els.sk3;
    delete this.els.combo;
    delete this.els.ult;
    delete this.els.tf;
    delete this.els.cloud;
    delete this.els.channel;
    delete this.els.mChannel;

    const skillsBar = this.buildSkillsBar(heroId, level, this.els);
    this.els.skillsSlot.replaceChildren(skillsBar);
    this.els.skillsBar = skillsBar;
    this.buildShikiBar(heroId);
  }

  /** Thanh thức thần của Megumi, đặt trên dải dock: mỗi con một nút, bấm để gọi, bấm lại để thu về. */
  private buildShikiBar(heroId: HeroId): void {
    this.els.shikiBar?.remove();
    this.els.mskills?.remove();
    delete this.els.shikiBar;
    delete this.els.shikiFold;
    delete this.els.mskills;
    delete this.els.pilotBtn;
    this.root.classList.remove('mahoraga-pilot');
    this.shikiBtns.clear();
    if (heroId !== 'megumi') return;
    const bar = h('div.a-shiki-bar.d-shiki-bar', { 'aria-label': 'Thức thần' });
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
      { type: 'button', hidden: true, title: 'Điều khiển Mahoraga (phím F). Bấm lại để về Megumi.', onclick: () => this.cb.onPilotShiki?.() },
      h('span.pic.icon', { style: `background-image:url(assets/hero-art/spirits/mahoraga.webp)` }),
      h('span.nm', {}, 'Điều khiển · F'),
    );
    bar.append(pilot);
    this.els.pilotBtn = pilot;
    // Nút thu gọn: thu lại chỉ còn một nhãn nhỏ để nhìn rõ trận; nút điều khiển Mahoraga vẫn hiện khi có.
    const fold = h(
      'button.shiki-fold',
      { type: 'button', onclick: () => this.setShikiFolded(!bar.classList.contains('folded')) },
      h('span.shiki-fold-ic'),
      h('span.shiki-fold-lbl', {}, 'Thức thần ', h('b.shiki-fold-n')),
    );
    bar.append(fold);
    this.els.shikiFold = fold;
    this.els.bottomDock.prepend(bar);
    this.els.shikiBar = bar;
    this.setShikiFolded(fightSettings().shikiBarFolded);
    // Hàng chiêu của Mahoraga thay hàng chiêu Megumi khi đang điều khiển Mahoraga.
    const mskills = h('div.a-skills.d-skills.a-mskills', { 'data-hero': 'mahoraga' });
    for (const m of MAHORAGA_BAR) {
      const b = h(
        'button.a-skill.d-skill',
        { type: 'button', title: `${m.s.name}: ${m.desc}`, onclick: () => this.cb.onMahoragaSkill?.(m.slot) },
        h('img', { src: `${MEGUMI_ICON_DIR}/${m.icon}.webp`, alt: '', draggable: 'false' }),
        h('span.cd'),
        h('span.lbl', {}, m.key),
      );
      this.els[`msk${m.slot}`] = b;
      mskills.append(b);
    }
    if (this.els.mChannel) mskills.append(this.els.mChannel);
    this.els.skillsSlot.append(mskills);
    this.els.mskills = mskills;
  }

  /** Thu gọn hoặc mở thanh thức thần, nhớ lựa chọn cho các trận sau. */
  private setShikiFolded(folded: boolean): void {
    const bar = this.els.shikiBar;
    const fold = this.els.shikiFold;
    if (!bar || !fold) return;
    bar.classList.toggle('folded', folded);
    fold.querySelector('.shiki-fold-ic')?.replaceChildren(icon(folded ? 'chevronUp' : 'chevronDown'));
    const label = folded ? 'Hiện thanh thức thần' : 'Thu gọn thanh thức thần';
    fold.title = label;
    fold.setAttribute('aria-label', label);
    fold.setAttribute('aria-expanded', String(!folded));
    if (fightSettings().shikiBarFolded !== folded) setFightSetting('shikiBarFolded', folded);
  }

  private updateShikiBar(sim: DefenseSim): void {
    if (!this.shikiBtns.size) return;
    const panel = sim.shikiPanel();
    const bar = this.els.shikiBar;
    if (bar) bar.hidden = !panel;
    if (!panel) return;
    const c = sim.commander;
    const fighting = !sim.ended && !!c?.alive;
    for (const p of panel) {
      const b = this.shikiBtns.get(p.id);
      if (!b) continue;
      const locked = p.status === 'locked';
      b.hidden = locked;
      b.dataset.status = p.status;
      b.disabled = !fighting || locked || ((p.status === 'cooldown' || p.status === 'stored') && p.readyIn > 0);
      (b.querySelector('.hpbar i') as HTMLElement).style.width = `${Math.round(Math.max(0, Math.min(1, p.hpFrac)) * 100)}%`;
      (b.querySelector('.cd') as HTMLElement).textContent = p.readyIn > 0 && p.status !== 'active' ? String(Math.ceil(p.readyIn / 1000)) : '';
    }
    const n = this.els.shikiFold?.querySelector('.shiki-fold-n');
    if (n) n.textContent = String(panel.filter((p) => p.status === 'active').length);
    const piloting = sim.pilotingShiki;
    this.root.classList.toggle('mahoraga-pilot', piloting);
    const pb = this.els.pilotBtn as HTMLButtonElement | undefined;
    if (pb) {
      pb.hidden = !piloting && !sim.canPilotMahoraga();
      pb.classList.toggle('on', piloting);
      (pb.querySelector('.nm') as HTMLElement).textContent = piloting ? 'Về Megumi · F' : 'Điều khiển · F';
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
      (b.querySelector('.lbl') as HTMLElement).textContent = ch.active ? 'Ngừng · G' : 'G';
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
      (b.querySelector('.lbl') as HTMLElement).textContent = sk.left > 0 ? 'Hồi chiêu' : MAHORAGA_BAR[sk.slot - 1].key;
    }
  }

  private buildOrdersBar(): HTMLElement {
    const specs = warOrdersForMode(this.lane ? 'defense' : this.mode);
    const icons = [this.mode === 'siege' && !this.lane ? '🔨' : '🛡️', '🏹', '🎺'];
    this.orderBtns = specs.map((sp, i) => {
      const shortName = SHORT_ORDER_NAMES[sp.name] ?? sp.name;
      const btn = h(
        'button.d-order-btn.frame',
        {
          type: 'button',
          title: `${sp.name} (Phím ${sp.key}, ${sp.goldCost} vàng trong trận): ${sp.desc}`,
          onclick: () => this.cb.onWarOrder?.(sp.slot),
        },
        h('kbd.d-ord-key', {}, sp.key),
        h('span.d-ord-ico', {}, icons[i]),
        h('span.d-ord-txt', {}, h('strong', {}, shortName), h('small.d-ord-gold', {}, h('span.s-coin'), String(sp.goldCost))),
        h('span.d-ord-cd', { hidden: true }),
      );
      return btn;
    });
    return h('div.d-orders', {}, ...this.orderBtns);
  }

  private isTriSkill(heroId: HeroId): boolean {
    return heroId === 'lubu' || heroId === 'chucuoi' || heroId === 'diepham' || heroId === 'vanlong' || heroId === 'megumi';
  }

  private triSpec(heroId: HeroId): { ids: [string, string, string]; cds: [number, number, number]; cost3: number; casting: [string, string] } {
    if (heroId === 'lubu') {
      return { ids: ['xichtho', 'bavuong', 'mathan'], cds: [LUBU_TUNING.xichtho.cooldown, LUBU_TUNING.bavuong.cooldown, LUBU_TUNING.mathan.cooldown], cost3: LUBU_TUNING.mathan.cost, casting: ['Đang lướt', 'Đang chém'] };
    }
    if (heroId === 'megumi') {
      const m = MEGUMI_SKILLS;
      return { ids: ['trieuhoi', 'hieulenh', 'daitrieuhoi'], cds: [m.summon.cooldown, m.command.cooldown, m.grand.cooldown], cost3: m.grand.cost, casting: ['Triệu hồi', 'Ra lệnh'] };
    }
    if (heroId === 'vanlong') {
      return { ids: ['thuylongquyen', 'longchau', 'cuuthienloivu'], cds: [VANLONG_TUNING.thuylongquyen.cooldown, VANLONG_TUNING.longchau.cooldown, VANLONG_TUNING.cuuthienloivu.cooldown], cost3: VANLONG_TUNING.cuuthienloivu.cost, casting: ['Đang cuốn', 'Phóng sét'] };
    }
    if (heroId === 'diepham') {
      if (this.saintShown) {
        return { ids: ['hienhoa', 'hienhoa', 'hienhoa'], cds: [DIEPHAM_TUNING.thanhhu.cooldown, DIEPHAM_TUNING.quyenlam.cooldown, DIEPHAM_TUNING.hienhoa.cooldown], cost3: 0, casting: ['Đang dậm', 'Gọi quyền'] };
      }
      return { ids: ['hanhtubi', 'lucdao', 'hienhoa'], cds: [DIEPHAM_TUNING.hanhtubi.cooldown, DIEPHAM_TUNING.lucdao.cooldown, DIEPHAM_TUNING.hienhoa.cooldown], cost3: 0, casting: ['Đang lướt', 'Đang đấm'] };
    }
    return { ids: ['nguyetanh', 'tramcanhda', 'caydalentrang'], cds: [CHUCUOI_TUNING.nguyetanh.cooldown, CHUCUOI_TUNING.tramcanhda.cooldown, CHUCUOI_TUNING.caydalentrang.cooldown], cost3: CHUCUOI_TUNING.caydalentrang.cost, casting: ['Đang lướt', 'Đang chém'] };
  }

  private buildSkillsBar(heroId: HeroId, level: number, extraEls: Record<string, HTMLElement>): HTMLElement {
    const def = HEROES[heroId];
    const mkSkill = (id: string, label: string, onClick?: () => void) => {
      const s = def.skills.find((k) => k.id === id)!;
      const unlocked = hasSkill(heroId, level, id);
      const b = h(
        'button.a-skill.d-skill',
        { type: 'button', class: unlocked ? undefined : 'locked', disabled: !unlocked || !onClick, title: unlocked ? `${s.name}: ${s.description}` : `Mở ở cấp ${s.unlockLevel}` },
        h('img', { src: s.icon, alt: s.name, draggable: 'false' }),
        h('span.cd'),
        h('span.lbl', {}, unlocked ? label : `Cấp ${s.unlockLevel}`),
        unlocked ? null : h('span.lock', {}, icon('lock')),
      );
      if (onClick) b.addEventListener('click', onClick);
      return b;
    };

    if (this.isTriSkill(heroId)) {
      const spec = this.triSpec(heroId);
      const sk1 = mkSkill(spec.ids[0], 'Q', () => this.cb.onSkill1?.());
      const sk2 = mkSkill(spec.ids[1], 'W', () => this.cb.onSkill2?.());
      const sk3 = mkSkill(spec.ids[2], heroId === 'diepham' ? 'Thánh · E' : `${spec.cost3}NL · E`, () => this.cb.onSkill3?.());
      extraEls.sk1 = sk1;
      extraEls.sk2 = sk2;
      extraEls.sk3 = sk3;
      if (heroId === 'megumi') {
        // Trấn Bóng có ở cả hai hàng chiêu: vừa đứng kết ấn vừa điều khiển Mahoraga được (hàng kia ghép ở buildShikiBar).
        extraEls.channel = mkSkill(MEGUMI_CHANNEL.skillId, 'G', () => this.cb.onChannel?.());
        extraEls.mChannel = mkSkill(MEGUMI_CHANNEL.skillId, 'G', () => this.cb.onChannel?.());
        return h('div.a-skills.d-skills', { 'data-hero': heroId }, sk1, sk2, sk3, extraEls.channel);
      }
      return h('div.a-skills.d-skills', { 'data-hero': heroId }, sk1, sk2, sk3);
    }

    const wk = heroId === 'wukong';
    const cloud = wk ? mkSkill('candau', 'Tự động') : null;
    // Kael: Bách Liệt Quyền phải bấm (Q), Thiên Long W, Long Hóa E. Ngộ Không giữ nguyên.
    const combo = wk ? mkSkill('bienhoa', 'Tự động') : mkSkill('bachliet', 'Q', () => this.cb.onCombo?.());
    const ult = wk
      ? mkSkill('phanthan', `${WUKONG_TUNING.phanthan.cost}NL · Q`, () => this.cb.onUltimate?.())
      : mkSkill('thienlong', `${SKILL_TUNING.thienlong.cost}NL · W`, () => this.cb.onUltimate?.());
    const tf = mkSkill(wk ? 'dainao' : 'longhoa', wk ? '100NL · W' : 'Rồng · E', () => this.cb.onTransform?.());
    extraEls.combo = combo;
    extraEls.ult = ult;
    extraEls.tf = tf;
    if (cloud) extraEls.cloud = cloud;
    return h('div.a-skills.d-skills', { 'data-hero': heroId }, cloud, combo, ult, tf);
  }

  private swapDiephamSkills(saint: boolean): void {
    this.saintShown = saint;
    const human = HEROES.diepham.skills;
    [this.els.sk1, this.els.sk2, this.els.sk3].forEach((b, i) => {
      if (!b) return;
      const s = saint ? DIEPHAM_SAINT_SKILLS[i] : human.find((k) => k.id === ['hanhtubi', 'lucdao', 'hienhoa'][i])!;
      (b.querySelector('img') as HTMLImageElement).src = s.icon;
      b.title = `${s.name}: ${s.description}`;
      b.classList.toggle('saint', saint);
    });
  }

  private swapKaelSkills(dragon: boolean): void {
    this.dragonShown = dragon;
    const face = this.root.querySelector<HTMLImageElement>('.d-cmd-avatar img');
    if (face) face.src = heroPortrait('kael', dragon, heroTierOf(this.leader?.level ?? 100));
    const human = HEROES.kael.skills;
    const pairs: [HTMLElement | undefined, string][] = [
      [this.els.combo, 'bachliet'],
      [this.els.ult, 'thienlong'],
    ];
    for (const [b, id] of pairs) {
      if (!b || b.classList.contains('locked')) continue;
      const s = dragon ? KAEL_DRAGON_SKILLS.find((k) => k.replaces === id)! : human.find((k) => k.id === id)!;
      (b.querySelector('img') as HTMLImageElement).src = s.icon;
      b.title = `${s.name}: ${s.description}`;
      b.classList.toggle('dragon', dragon);
    }
  }

  private get siegeMax(): number {
    return this.foeCiv ? CIV_SIEGE_FORTS : SIEGE_MAX_STAGE;
  }

  private fortress(stage: number): { name: string; recommendedLevel: number; lore: string } {
    return this.foeCiv ? civSiegeFortress(this.foeCiv, stage) : siegeFortress(stage);
  }

  setPhase(phase: 'deploy' | 'fight' | 'result'): void {
    this.root.dataset.phase = phase;
    this.els.deploy.hidden = phase !== 'deploy';
    this.els.result.hidden = phase !== 'result';
    if (this.els.bottomDock) this.els.bottomDock.hidden = phase !== 'fight';
  }

  private updateSquadStrip(roster: readonly SquadRosterSlot[]): void {
    if (roster.length <= 1) return;
    for (const slot of roster) {
      const refs = this.squadSlots.get(slot.heroId);
      if (!refs) continue;
      refs.btn.classList.toggle('active', slot.active);
      refs.btn.classList.toggle('down', !slot.alive);
      refs.btn.disabled = !slot.alive;
      refs.hpFill.style.width = slot.alive ? `${Math.max(0, Math.min(100, (slot.hp / Math.max(1, slot.maxHp)) * 100))}%` : '0%';
      refs.enFill.style.width = slot.alive ? `${Math.max(0, Math.min(100, (slot.energy / SKILL_TUNING.energy.max) * 100))}%` : '0%';
      if (!slot.alive && slot.reviveLeftMs > 0) {
        refs.reviveEl.hidden = false;
        refs.reviveEl.textContent = `${Math.ceil(slot.reviveLeftMs / 1000)}s`;
      } else {
        refs.reviveEl.hidden = true;
      }
    }
  }

  private outpostChips = new Map<OutpostKind, HTMLElement>();
  private outpostKey = '';

  /** Hàng biểu tượng ba điểm tranh chấp: viền xanh là ta giữ, tím là địch giữ. */
  private outpostRow(): HTMLElement {
    return h(
      'div.d-outposts',
      {},
      ...OUTPOST_KINDS.map((k) => {
        const chip = h('span.d-outpost', { role: 'img' }, h('img', { src: `assets/outpost/icon_${k}.webp`, alt: '', draggable: 'false' }), h('i'));
        this.outpostChips.set(k, chip);
        return chip;
      }),
    );
  }

  private updateOutposts(sim: DefenseSim): void {
    const key = sim.outposts.map((o) => `${o.owner}${o.contested}${Math.round((o.kind === 'camp' && !o.owner ? 1 - o.hp / Math.max(1, o.maxHp) : Math.abs(o.progress)) * 20)}`).join('|');
    if (key === this.outpostKey) return;
    this.outpostKey = key;
    for (const o of sim.outposts) {
      const chip = this.outpostChips.get(o.kind);
      if (!chip) continue;
      const d = OUTPOST_DEFS[o.kind];
      const who = o.contested ? 'đang giành nhau' : o.owner === 'ally' ? 'ta giữ' : o.owner === 'enemy' ? 'địch giữ' : 'chưa ai giữ';
      chip.classList.toggle('ally', o.owner === 'ally');
      chip.classList.toggle('enemy', o.owner === 'enemy');
      chip.classList.toggle('contested', o.contested);
      chip.title = `${d.name}: ${who}. ${d.desc}`;
      chip.setAttribute('aria-label', `${d.name}: ${who}`);
      const part = o.owner ? 1 : o.kind === 'camp' ? 1 - o.hp / Math.max(1, o.maxHp) : Math.abs(o.progress);
      (chip.lastChild as HTMLElement).style.width = `${Math.round(part * 100)}%`;
    }
  }

  update(sim: DefenseSim): void {
    const c = sim.castle;
    const foes = sim.enemies();
    const left = foes.length + sim.pendingSpawns;
    const cm = sim.commander;
    const st = sim.cmdState;

    if (st && (!this.leader || this.leader.heroId !== st.heroId || this.leader.level !== st.level)) {
      this.syncControlledHero(st.heroId, st.level);
    }

    (this.els.hp.firstChild as HTMLElement).style.width = `${Math.max(0, (c.hp / c.maxHp) * 100)}%`;
    this.els.hp.querySelector('.txt')!.textContent = `${formatNumber(c.hp)}/${formatNumber(c.maxHp)}${sim.isFortified() ? ' · 🛡️' : ''}`;

    this.updateSquadStrip(sim.squadRoster());

    if (this.lane && sim.foeCastle) {
      const f = sim.foeCastle;
      const b = sim.bastion;
      const allyArmy = sim.army('ally');
      const foeArmy = sim.army('enemy');
      if (this.els.timerTxt) this.els.timerTxt.textContent = `⏱ ${fmtTime(this.lane.timeLimitMs ? this.lane.timeLimitMs - sim.time : sim.time)}`;
      if (this.els.countTxt) this.els.countTxt.textContent = `Ta ${allyArmy.length} · Địch ${foeArmy.length}`;
      this.updateOutposts(sim);
      const fieldW = sim.fieldWidth;
      const toPct = (x: number) => `${Math.max(2, Math.min(98, ((x - FIELD.gateX) / Math.max(1, fieldW - 2 * FIELD.gateX)) * 100))}%`;
      const frontX = allyArmy.length ? Math.max(...allyArmy.map((a) => a.x)) : FIELD.gateX;
      if (this.els.mmFill) this.els.mmFill.style.width = toPct(frontX);
      if (this.els.mmBastion && b) this.els.mmBastion.classList.toggle('broken', !b.alive);
      if (this.els.mmHero && cm) {
        this.els.mmHero.hidden = !cm.alive;
        if (cm.alive) this.els.mmHero.style.left = toPct(cm.x);
      }
      if (this.els.mmRam) this.els.mmRam.hidden = true;
      if (this.els.mmFoe) {
        this.els.mmFoe.hidden = foeArmy.length === 0;
        const closest = foeArmy.length ? Math.min(...foeArmy.map((e) => e.x)) : Infinity;
        if (foeArmy.length) this.els.mmFoe.style.left = toPct(closest);
        const gateDanger = closest <= FIELD.gateX + 260;
        if (this.els.dangerTag) this.els.dangerTag.hidden = !gateDanger;
        this.els.minimap?.classList.toggle('danger', gateDanger);
      }
      if (this.els.enemyHp) {
        (this.els.enemyHp.firstChild as HTMLElement).style.width = `${Math.max(0, (f.hp / f.maxHp) * 100)}%`;
        this.els.enemyHp.querySelector('.txt')!.textContent = `${formatNumber(Math.max(0, f.hp))}/${formatNumber(f.maxHp)}`;
      }
      if (this.els.bastionBar) {
        const fill = this.els.bastionBar.querySelector('.fill') as HTMLElement;
        const txt = this.els.bastionBar.querySelector('.txt') as HTMLElement;
        const alive = !!b?.alive;
        fill.style.width = b && alive ? `${Math.max(0, (b.hp / b.maxHp) * 100)}%` : '0%';
        txt.textContent = b && alive ? `🛡️ Trụ: ${formatCompact(b.hp)}/${formatCompact(b.maxHp)} ` : '💥 Trụ đã sập · đánh thẳng nhà chính!';
        this.els.bastionBar.classList.toggle('broken', !alive);
      }
    } else if (this.mode === 'siege') {
      const ec = sim.enemyCastle;
      const b = sim.bastion;
      const rams = sim.rams();
      const leftMs = sim.siegeTimeLeftMs();

      if (this.els.timerTxt) {
        this.els.timerTxt.textContent = `⏱ ${fmtTime(leftMs)}`;
        this.els.timerTxt.classList.toggle('urgent', leftMs <= 60_000);
      }
      if (this.els.countTxt) {
        this.els.countTxt.textContent = `⚔️ ${foes.length} · 🔨 ${rams.length}`;
      }

      // Cập nhật La bàn chiến tuyến Công Thành
      const toPct = (x: number) => `${Math.max(2, Math.min(98, ((x - FIELD.gateX) / Math.max(1, SIEGE_FIELD.enemyGateX - FIELD.gateX)) * 100))}%`;
      const allies = sim.allies();
      const frontX = allies.length ? Math.max(...allies.map((a) => a.x)) : FIELD.gateX;
      if (this.els.mmFill) this.els.mmFill.style.width = toPct(frontX);
      if (this.els.mmBastion && b) this.els.mmBastion.classList.toggle('broken', !b.alive);
      if (this.els.mmHero && cm) {
        this.els.mmHero.hidden = !cm.alive;
        if (cm.alive) this.els.mmHero.style.left = toPct(cm.x);
      }
      if (this.els.mmRam) {
        this.els.mmRam.hidden = rams.length === 0;
        if (rams.length) {
          const leadRamX = Math.max(...rams.map((r) => r.x));
          this.els.mmRam.style.left = toPct(leadRamX);
        }
      }
      if (this.els.mmFoe) {
        this.els.mmFoe.hidden = foes.length === 0;
        if (foes.length) {
          const closestFoeX = Math.min(...foes.map((e) => e.x));
          this.els.mmFoe.style.left = toPct(closestFoeX);
          const gateDanger = closestFoeX <= FIELD.gateX + 260;
          if (this.els.dangerTag) this.els.dangerTag.hidden = !gateDanger;
          this.els.minimap?.classList.toggle('danger', gateDanger);
        } else {
          if (this.els.dangerTag) this.els.dangerTag.hidden = true;
          this.els.minimap?.classList.remove('danger');
        }
      }

      if (ec && this.els.enemyHp) {
        (this.els.enemyHp.firstChild as HTMLElement).style.width = `${Math.max(0, (ec.hp / ec.maxHp) * 100)}%`;
        this.els.enemyHp.querySelector('.txt')!.textContent = `${formatNumber(ec.hp)}/${formatNumber(ec.maxHp)}`;
      }
      if (b && this.els.bastionBar) {
        const fill = this.els.bastionBar.querySelector('.fill') as HTMLElement;
        const txt = this.els.bastionBar.querySelector('.txt') as HTMLElement;
        fill.style.width = b.alive ? `${Math.max(0, (b.hp / b.maxHp) * 100)}%` : '0%';
        txt.textContent = b.alive
          ? `🛡️ Trụ Khiên: ${formatCompact(b.hp)}/${formatCompact(b.maxHp)} (-65% ST)`
          : '💥 Trụ đã sập · Tấn công thẳng Pháo Đài!';
        this.els.bastionBar.classList.toggle('broken', !b.alive);
      }
    } else if (this.mode === 'endless') {
      this.els.wave.querySelector('.t')!.textContent = sim.wave ? `Tử Thủ · Đợt ${sim.wave}` : 'Tử Thủ';
      this.els.wave.querySelector('.e')!.textContent = sim.currentAffix
        ? `${sim.currentAffix.label} · Còn ${left} quái`
        : 'Đang dàn quân';
    } else {
      this.els.wave.querySelector('.t')!.textContent = `Đợt ${sim.wave}/${this.waves}`;
      this.els.wave.querySelector('.e')!.textContent = sim.wave ? `Còn ${left} quái · ${fmtTime(sim.time)}` : 'Chuẩn bị';
    }

    // Cập nhật 3 nút Quân Lệnh Chiến Thuật
    const specs = warOrdersForMode(this.lane ? 'defense' : this.mode);
    const res = game().resources;
    this.orderBtns.forEach((btn, i) => {
      const sp = specs[i];
      const leftMs = sim.orderLeftMs(sp.slot);
      const afford = sim.hasGold ? sim.gold >= sim.orderGoldCost(sp.slot) : res.canAfford(sp.cost);
      const ready = sim.canOrder(sp.slot) && afford;
      (btn as HTMLButtonElement).disabled = !ready;
      btn.classList.toggle('ready', ready);
      btn.classList.toggle('poor', !afford && leftMs <= 0);
      const cdEl = btn.querySelector('.d-ord-cd') as HTMLElement;
      cdEl.textContent = leftMs > 0 ? `${Math.ceil(leftMs / 1000)}s` : '';
      cdEl.hidden = leftMs <= 0;
    });

    const card = this.els.cmd;
    if (!card || !cm || !st || !this.leader) return;

    const pct = (v: number, m: number) => `${Math.max(0, Math.min(100, (v / Math.max(1, m)) * 100))}%`;
    const hpBar = this.els.cmdHp;
    (hpBar.querySelector('.fill') as HTMLElement).style.width = cm.alive ? pct(cm.hp, cm.maxHp) : '0%';
    (hpBar.querySelector('.shield') as HTMLElement).style.width = cm.alive ? pct(st.shield, cm.maxHp) : '0%';
    (hpBar.querySelector('.txt') as HTMLElement).textContent = cm.alive
      ? `${formatNumber(cm.hp)}/${formatNumber(cm.maxHp)}`
      : `Hồi sinh ${Math.max(1, Math.ceil((cm.reviveAt - sim.time) / 1000))}s`;
    card.classList.toggle('down', !cm.alive);

    if (this.els.cmdEn && !this.els.cmdEn.hidden) {
      (this.els.cmdEn.querySelector('.fill') as HTMLElement).style.width = pct(st.energy, SKILL_TUNING.energy.max);
      (this.els.cmdEn.querySelector('.txt') as HTMLElement).textContent = `${Math.floor(st.energy)}/${SKILL_TUNING.energy.max}`;
      this.els.cmdEn.classList.toggle('full', st.energy >= SKILL_TUNING.energy.max);
    }

    // Giới hạn tối đa 3 badge ngắn gọn trên 1 hàng để thẻ tướng không bao giờ nở phình che sân
    const chips: HTMLElement[] = [];
    if (st.dragon) chips.push(h('span.chip.dragon', {}, 'Long Hóa'));
    else if (st.saint) chips.push(h('span.chip.dragon', {}, 'Thánh Thể'));
    if (sim.isMoonDomainActive()) chips.push(h('span.chip.dragon', {}, `Trăng ${Math.max(1, Math.ceil((st.moonDomainUntil - sim.time) / 1000))}s`));
    if (sim.isWarDrumActive()) chips.push(h('span.chip.dragon', {}, '🎺 +35% Tốc'));
    if (st.shield > 0 && chips.length < 3) chips.push(h('span.chip.shield', {}, `Khiên ${formatCompact(st.shield)}`));
    if (sim.clones.length && chips.length < 3) chips.push(h('span.chip.dragon', {}, `Phân thân ×${sim.clones.length}`));
    if (st.passiveStacks > 0 && !st.dragon && chips.length < 3) chips.push(h('span.chip.stack', {}, `Huyết ${st.passiveStacks}/15`));
    this.els.cmdStatus.replaceChildren(...chips.slice(0, 3));

    this.updateSkills(sim);
    this.updateShikiBar(sim);
  }

  private updateSkills(sim: DefenseSim): void {
    const st = sim.cmdState;
    if (!st || !this.leader) return;
    const heroId = st.heroId;
    const setCd = (btn: HTMLElement | undefined, left: number, total: number, ready: boolean, label?: string) => {
      if (!btn || btn.classList.contains('locked')) return;
      const cd = btn.querySelector('.cd') as HTMLElement;
      cd.style.setProperty('--p', total > 0 && left > 0 ? String(Math.min(1, left / total)) : '0');
      cd.textContent = left > 0 ? String(Math.ceil(left / 1000)) : '';
      btn.classList.toggle('ready', ready);
      if (label !== undefined) (btn.querySelector('.lbl') as HTMLElement).textContent = label;
    };

    const castKind = st.cast?.kind;
    if (this.isTriSkill(heroId)) {
      if (heroId === 'diepham' && st.saint !== this.saintShown) this.swapDiephamSkills(st.saint);
      const spec = this.triSpec(heroId);
      const [id1, id2, id3] = spec.ids;
      const [cd1, cd2, cd3] = spec.cds;
      if (hasSkill(heroId, st.level, id1)) {
        const c = sim.canSkill1();
        const casting = castKind === 'skill1' || castKind === 'saint1';
        const left = casting ? 0 : st.cooldowns.skill1 - sim.time;
        (this.els.sk1 as HTMLButtonElement).disabled = !c.ok;
        setCd(this.els.sk1, left, cd1, c.ok, casting ? spec.casting[0] : 'Q');
      }
      if (hasSkill(heroId, st.level, id2)) {
        const c = sim.canSkill2();
        const casting = castKind === 'skill2' || castKind === 'saint2';
        const left = casting ? 0 : st.cooldowns.skill2 - sim.time;
        (this.els.sk2 as HTMLButtonElement).disabled = !c.ok;
        const pearl = heroId === 'vanlong' ? st.pearl : -1;
        setCd(this.els.sk2, left, cd2, c.ok, casting ? spec.casting[1] : pearl >= 0 ? `${pearl}⚡ · W` : 'W');
      }
      if (hasSkill(heroId, st.level, id3)) {
        const c = sim.canSkill3();
        const casting = castKind === 'skill3' || castKind === 'saint3';
        const left = casting ? 0 : st.cooldowns.ultimate - sim.time;
        (this.els.sk3 as HTMLButtonElement).disabled = !c.ok;
        const lbl = casting
          ? 'Thi triển'
          : heroId === 'chucuoi' && sim.isMoonDomainActive()
            ? 'Lãnh địa'
            : heroId === 'diepham'
              ? st.saint
                ? 'Về người · E'
                : st.energy < DIEPHAM_TUNING.hienhoa.minEnergy
                  ? 'Thiếu NL'
                  : 'Thánh · E'
              : `${spec.cost3}NL · E`;
        setCd(this.els.sk3, left, cd3, c.ok, lbl);
        this.els.sk3?.classList.toggle('active', casting || (heroId === 'chucuoi' && sim.isMoonDomainActive()) || st.saint);
      }
      return;
    }

    if (heroId === 'wukong') {
      const T = WUKONG_TUNING;
      if (hasSkill('wukong', st.level, 'candau')) {
        const left = castKind === 'cloud' ? 0 : st.cooldowns.cloud - sim.time;
        setCd(this.els.cloud, left, T.candau.cooldown, castKind !== 'cloud' && left <= 0, castKind === 'cloud' ? 'Đang bay' : 'Tự động');
      }
      if (hasSkill('wukong', st.level, 'bienhoa')) {
        const left = castKind === 'spin' ? 0 : st.cooldowns.spin - sim.time;
        setCd(this.els.combo, left, T.bienhoa.cooldown, castKind !== 'spin' && left <= 0, castKind === 'spin' ? 'Đang biến' : 'Tự động');
      }
      if (hasSkill('wukong', st.level, 'phanthan')) {
        const c = sim.canUltimate();
        const left = st.cooldowns.ultimate - sim.time;
        (this.els.ult as HTMLButtonElement).disabled = !c.ok;
        setCd(this.els.ult, left, T.phanthan.cooldown, c.ok, `${T.phanthan.cost}NL · Q`);
      }
      if (hasSkill('wukong', st.level, 'dainao')) {
        const c = sim.canTransform();
        (this.els.tf as HTMLButtonElement).disabled = !c.ok;
        setCd(this.els.tf, 0, 1, c.ok, castKind === 'havoc' ? 'Đại Náo' : st.energy >= T.dainao.cost ? 'Sẵn sàng · W' : '100NL · W');
        this.els.tf?.classList.toggle('active', castKind === 'havoc');
      }
      return;
    }

    // Kael
    if (st.dragon !== this.dragonShown) this.swapKaelSkills(st.dragon);
    if (hasSkill('kael', st.level, 'bachliet')) {
      const inCombo = castKind === 'combo' || castKind === 'rampage';
      const left = inCombo ? 0 : st.cooldowns.combo - sim.time;
      const c = sim.canCombo();
      (this.els.combo as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.combo, left, SKILL_TUNING.bachliet.cooldown, c.ok, inCombo ? 'Đang đánh' : sim.comboQueued() ? 'Chờ áp sát' : 'Q');
    }
    if (hasSkill('kael', st.level, 'thienlong')) {
      const c = sim.canUltimate();
      const left = st.cooldowns.ultimate - sim.time;
      (this.els.ult as HTMLButtonElement).disabled = !c.ok;
      const ut = st.dragon ? SKILL_TUNING.longthan : SKILL_TUNING.thienlong;
      setCd(this.els.ult, left, ut.cooldown, c.ok, castKind === 'godfist' ? 'Thi triển' : `${ut.cost}NL · W`);
    }
    if (hasSkill('kael', st.level, 'longhoa')) {
      const c = sim.canTransform();
      const changing = castKind === 'transform';
      const left = changing ? 0 : st.cooldowns.transform - sim.time;
      (this.els.tf as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.tf, left, SKILL_TUNING.longhoa.toggleCooldown, c.ok, changing ? 'Biến hình' : st.dragon ? 'Về người · E' : 'Rồng · E');
      this.els.tf?.classList.toggle('active', st.dragon);
    }
  }

  private cancelCountdown(): void {
    if (this.autoTimer !== null) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
  }

  showResult(r: DefenseResult, reward: DefenseRewardSummary | null, maxStage: number, newEndlessBest?: number): void {
    this.cancelCountdown();
    this.maxStage = maxStage;
    if (newEndlessBest !== undefined && newEndlessBest > this.bestRecord) this.bestRecord = newEndlessBest;
    const win = r.outcome === 'victory';
    const holdName = this.hold?.tileName;

    let title: string;
    let note: string;
    if (holdName) {
      title = win ? 'Giữ được ô' : 'Đã mất ô';
      note = win
        ? `Đã chặn đủ ${this.waves} đợt, ${holdName} vẫn thuộc về bạn.`
        : `${holdName} đã rơi vào tay địch. Chiếm lại từ bản đồ Viễn chinh (không có thưởng lần đầu nữa).`;
    } else if (this.mode === 'siege') {
      const fName = this.fortress(r.stage).name;
      title = win ? 'Công Thành Đại Thắng!' : r.outcome === 'aborted' ? 'Đã rút quân' : 'Công Thành Thất Bại';
      note = this.lane
        ? win
          ? `Nhà chính của ${this.lane.foe} ở ${fName} đã sụp đổ!`
          : r.outcome === 'aborted'
            ? 'Đã thu quân về thành.'
            : 'Thành chính đã thất thủ. Chiếm Tháp Canh sớm để có vàng, gom đủ quân rồi mới ra lệnh Tấn công.'
        : win
        ? `Đại quân của bạn đã san phẳng Trụ Hộ Thành và đạp đổ ${fName}!`
        : r.outcome === 'aborted'
          ? 'Đã thu quân về thành. Tài nguyên gọi lính trong trận không hoàn lại.'
          : r.castleHp <= 0
            ? `Quân phản kích của ${fName} đã phá vỡ Thành Chính của bạn. Hãy gọi Xe Công Thành kèm lính đỡ đòn và canh Mưa Hỏa Tiễn!`
            : `Hết thời gian công thành mà ${fName} vẫn còn đứng vững. Hãy gọi Xe Công Thành (phím R) và Trống Trận (phím Y) để đục thành nhanh hơn!`;
    } else if (this.mode === 'endless') {
      title = r.outcome === 'aborted' ? 'Kết thúc Tử Thủ' : `Tử Thủ Anh Dũng · ${r.wavesCleared} Đợt!`;
      note =
        newEndlessBest !== undefined
          ? `🏆 Kỷ lục mới! Bạn đã nâng kỷ lục Huyết Chiến Tử Thủ lên ${newEndlessBest} đợt!`
          : `Quân đoàn đã chặn đứng ${r.wavesCleared} đợt quái tinh anh (Kỷ lục hiện tại: ${this.bestRecord} đợt).`;
    } else {
      title = win ? 'Giữ được thành' : r.outcome === 'aborted' ? 'Đã rời trận' : 'Thành đã thất thủ';
      note = win
        ? `Đã chặn đủ ${this.waves} đợt quái ở màn ${r.stage}.`
        : r.outcome === 'aborted'
          ? 'Trận đã dừng giữa chừng. Tài nguyên đã dùng để gọi lính không được hoàn lại.'
          : `Quái phá được thành ở đợt ${Math.min(this.waves, r.wavesCleared + 1)}. Nâng cấp tướng/lính hoặc dùng Gia Cố Thành (phím R).`;
    }

    if (this.lane?.pvp) {
      title = win ? 'Phá được thành' : r.outcome === 'aborted' ? 'Đã rút quân' : 'Công thành thất bại';
      note = win
        ? `${this.lane.name} đã vỡ.`
        : r.castleHp <= 0
          ? 'Thành chính của bạn đã vỡ trước.'
          : `${this.lane.name} vẫn đứng vững.`;
    }

    const stat = (k: string, v: string) => h('div.r-stat', {}, h('span', {}, k), h('strong', {}, v));
    const canNextStage =
      !this.hold &&
      !this.lane?.pvp &&
      win &&
      ((this.mode === 'defense' && r.stage + 1 <= this.maxStage) ||
        (this.mode === 'siege' && r.stage < this.siegeMax && r.stage + 1 <= this.maxStage));

    if (!win && this.autoAdvance && !this.hold && !this.lane?.pvp && this.mode !== 'endless') {
      this.autoAdvance = false;
      setFightSetting('autoAdvance', false);
      (this.els.autoSyncProxy as unknown as { syncAutoUi?: () => void })?.syncAutoUi?.();
    }

    const autoBanner = canNextStage && this.autoAdvance ? h('div.auto-next-banner', {}) : null;
    const cardPositive = win || (this.mode === 'endless' && r.wavesCleared > 0);

    this.els.result.replaceChildren(
      h(
        'div.a-result-card.frame',
        { class: cardPositive ? 'victory' : 'defeat' },
        h('h2', {}, title),
        h('p', {}, note),
        h(
          'div.r-stats',
          {},
          stat('Thời gian', fmtTime(r.time)),
          this.lane
            ? stat('Vàng kiếm được', formatNumber(r.goldMined ?? 0))
            : null,
          this.lane
            ? stat('Thành địch còn', `${formatNumber(Math.max(0, r.foeCastleHp ?? 0))}/${formatNumber(r.foeCastleMaxHp ?? 0)}`)
            : this.mode === 'siege'
            ? stat('Pháo đài địch còn', `${formatNumber(r.enemyCastleHp ?? 0)}/${formatNumber(r.enemyCastleMaxHp ?? 0)}`)
            : stat('Đợt đã chặn', this.mode === 'endless' ? `${r.wavesCleared} đợt` : `${r.wavesCleared}/${this.waves}`),
          stat('Máu thành ta', `${formatNumber(r.castleHp)}/${formatNumber(r.castleMaxHp)}`),
          stat('Lính đã gọi', String(r.summoned)),
          stat(this.lane?.pvp ? 'Địch bị hạ' : 'Quái bị hạ', String(r.defeated)),
        ),
        reward && !this.hold
          ? h('div.d-reward', {}, h('span', {}, reward.label), rewardRow(reward.resources))
          : win && this.mode === 'defense'
            ? h('p.r-note', {}, 'Màn này đã nhận thưởng lần đầu trước đó.')
            : null,
        autoBanner,
        h(
          'div.r-actions',
          {},
          h('button.btn.btn-ghost', { type: 'button', onclick: () => (this.cancelCountdown(), this.cb.onLeave()) }, 'Về làng'),
          this.hold || (this.lane?.pvp && !this.lane.pvp.practice) ? null : h('button.btn.btn-blue', { type: 'button', onclick: () => (this.cancelCountdown(), this.cb.onReplay()) }, this.mode === 'endless' ? 'Tử chiến lại' : 'Chơi lại'),
          canNextStage
            ? h(
                'button.btn.btn-gold',
                { type: 'button', onclick: () => (this.cancelCountdown(), this.cb.onStage(r.stage + 1)) },
                this.mode === 'siege' ? `Công Pháo Đài ${r.stage + 1}` : `Màn ${r.stage + 1}`,
              )
            : null,
        ),
      ),
    );
    this.setPhase('result');

    if (autoBanner && canNextStage) {
      let leftMs = 1600;
      const nextLabel = this.mode === 'siege' ? `Pháo Đài ${r.stage + 1}` : `Màn ${r.stage + 1}`;
      const stopBtn = h(
        'button.btn.btn-ghost.auto-stop-btn',
        {
          type: 'button',
          onclick: () => {
            this.cancelCountdown();
            this.autoAdvance = false;
            setFightSetting('autoAdvance', false);
            (this.els.autoSyncProxy as unknown as { syncAutoUi?: () => void })?.syncAutoUi?.();
            autoBanner.remove();
          },
        },
        'Dừng tự động',
      );
      const txt = h('span', {}, `Tự động tiến đánh ${nextLabel} sau 1.6s...`);
      autoBanner.append(txt, stopBtn);
      this.autoTimer = window.setInterval(() => {
        leftMs -= 200;
        if (leftMs <= 0) {
          this.cancelCountdown();
          this.cb.onStage(r.stage + 1);
        } else {
          txt.textContent = `Tự động tiến đánh ${nextLabel} sau ${(leftMs / 1000).toFixed(1)}s...`;
        }
      }, 200);
    }
  }

  /** Thay dòng thưởng trên bảng kết quả (đấu người chơi: chờ máy chủ ghi xong mới biết). */
  setReward(reward: DefenseRewardSummary): void {
    this.els.result.querySelector('.d-reward')?.replaceChildren(h('span', {}, reward.label), rewardRow(reward.resources));
  }

  destroy(): void {
    this.cancelCountdown();
    this.dockObserver?.disconnect();
    this.dockObserver = null;
    if (this.closePopoverHandler) {
      document.removeEventListener('click', this.closePopoverHandler);
      this.closePopoverHandler = null;
    }
    this.root.remove();
  }
}
