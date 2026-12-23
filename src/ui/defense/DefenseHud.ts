import type { DefenseResult, DefenseSim } from '../../battle/DefenseSim';
import { fightSettings, setFightSetting } from '../../battle/fightSettings';
import type { CivId } from '../../config/civilizations';
import { CIV_SIEGE_FORTS, civFrontTitle, civSiegeFortress } from '../../config/siegeCivs';
import {
  DEFENSE_WAVES,
  FIELD,
  SIEGE_FIELD,
  SIEGE_MAX_STAGE,
  siegeFortress,
  warOrdersForMode,
  type DefenseMode,
  type WarOrderSlot,
} from '../../config/defense';
import { LANE, LANE_FIELD } from '../../config/lane';
import { OUTPOST_DEFS, OUTPOST_KINDS, type OutpostKind } from '../../config/outposts';
import type { HeroId } from '../../config/heroes';
import { game } from '../../core/GameContext';
import type { Resources } from '../../core/types';
import { formatCompact, formatNumber } from '../../utils/format';
import { prepCard, type PrepInfo } from '../battle/PrepCard';
import { resultCard, rewardBlock } from '../battle/ResultCard';
import { h, icon } from '../dom';
import { fortBoard } from '../fortBoard';
import type { FortPiece } from '../../config/fort';
import { NO_KEYS } from '../../utils/keyHint';
import { fmtTime, HeroHud, type AutoSwitch, type HeroHudCallbacks } from './HeroHud';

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

export interface DefenseHudCallbacks extends HeroHudCallbacks {
  onStart: () => void;
  /** Mở Bố phòng để bày công sự (Thủ thành). */
  onFort?: () => void;
  onAutoSummon: (on: boolean) => void;
  onAutoAdvance: (on: boolean) => void;
  onJumpCameraRatio?: (ratio01: number) => void;
  onWarOrder?: (slot: WarOrderSlot) => void;
  onReplay: () => void;
  /** Chơi màn khác (chọn màn hoặc sang màn kế tiếp sau khi thắng). */
  onStage: (stage: number) => void;
}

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

/**
 * Giao diện DOM cho Bảo vệ thành / Tử thủ vô tận / Công thành chiến:
 * - Cụm trên đối xứng 3 vùng: Phe Ta (Thành chính + Tướng đang điều khiển + Dải đổi 5 tướng) — Đồng hồ & La bàn chiến tuyến — Phe Địch & Công cụ gom gọn.
 * - Cụm dưới 1 dải Dock sát đáy: Kỹ năng tướng (Q/W/E) — Gọi lính (1–4) — Quân lệnh (R/T/Y) kèm dải Tài nguyên thời gian thực.
 */
export class DefenseHud extends HeroHud<DefenseHudCallbacks> {
  readonly summonSlot: HTMLElement;
  private orderBtns: HTMLElement[] = [];
  private deployHeroBtns = new Map<HeroId, HTMLButtonElement>();
  private autoSummon = fightSettings().autoSummon;
  private autoAdvance = fightSettings().autoAdvance;
  private waves = DEFENSE_WAVES;
  private autoTimer: number | null = null;

  constructor(
    parent: HTMLElement,
    cb: DefenseHudCallbacks,
    private stage: number,
    private maxStage: number,
    castleLevel: number,
    leader: { heroId: HeroId; level: number } | null = null,
    /** Trận giữ ô bị phản công: tên ô, số đợt. Thua hoặc rút lui là mất ô. */
    private hold: { tileName: string; waves: number } | null = null,
    private mode: DefenseMode = 'defense',
    private bestRecord = 0,
    /** Công thành vào nền văn minh này (5 pháo đài); null là 15 Pháo Đài Hắc Ám. */
    private foeCiv: CivId | null = null,
    squadSpecs: readonly { heroId: HeroId; level: number }[] = leader ? [leader] : [],
    /** Công thành đường thẳng: tên pháo đài, phe địch, cấp lính địch. Không có đợt quái, thắng khi phá nhà chính địch. */
    private lane: LaneHudInfo | null = null,
  ) {
    super(parent, mode, cb, leader, squadSpecs);
    this.waves = hold?.waves ?? DEFENSE_WAVES;

    // 1. CỘT TRÁI: Thành chính + Tướng đang điều khiển + Dải đổi nhanh 5 tướng
    const hp = h('div.a-bar.hp', {}, h('div.fill'), h('span.txt'));
    const card = h(
      'div.d-castle.frame',
      {},
      h('div.d-castle-name', {}, h('strong', {}, 'Thành chính'), h('span', {}, `Cấp ${castleLevel}`)),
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
      const timerTxt = h('strong.d-siege-time', {}, lane ? fmtTime(lane.timeLimitMs ?? 0) : '6:00');
      const countTxt = h('span.d-siege-counts', {}, lane ? 'Ta 0 · Địch 0' : 'Địch 0 · Xe công 0');
      const dangerTag = h('span.d-gate-alert', { hidden: true }, 'Cổng bị đánh!');

      const bastionPct = lane
        ? `${Math.round(((LANE_FIELD.width - (lane.towerFromEdge ?? LANE.towerFromEdge) - FIELD.gateX) / (LANE_FIELD.width - 2 * FIELD.gateX)) * 100)}%`
        : `${Math.round((SIEGE_FIELD.bastionX / SIEGE_FIELD.width) * 100)}%`;
      const mmFill = h('div.mm-fill');
      const mmBastion = h('span.mm-mark.bastion', { style: `left:${bastionPct}`, title: 'Trụ Hộ Thành: còn đứng thì thành địch chỉ nhận 35% sát thương' }, icon('shield'));
      const mmHero = h('span.mm-dot.hero', { title: 'Vị trí tướng đang điều khiển' });
      const mmRam = h('span.mm-dot.ram', { hidden: true, title: 'Xe Công Thành' });
      const mmFoe = h('span.mm-dot.foe', { hidden: true, title: 'Mũi nhọn quân địch' });
      const minimap = h(
        'div.siege-minimap',
        { title: 'Thanh chiến tuyến: chạm vào để đưa góc nhìn tới chỗ đó' },
        h('span.mm-end.ally', {}, icon('castle')),
        h('div.mm-track', {}, mmFill, mmBastion, mmFoe, mmRam, mmHero),
        h('span.mm-end.enemy', {}, icon('castle')),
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
      const waveInit = mode === 'endless' ? 'Tử thủ' : `Đợt 0/${this.waves}`;
      wave = h('div.a-timer.frame.d-wave', {}, h('span.t', {}, waveInit), h('span.e', {}, ''));
    }
    const centerCol = h('div.d-top-center', {}, wave);

    // 3. CỘT PHẢI: Cụm nút gom gọn + Thẻ Pháo Đài Địch & Thanh Trụ Hộ Thành
    const tools = this.buildDefenseTools();
    let enemyCard: HTMLElement | null = null;
    if (mode === 'siege') {
      const fDef = this.fortress(stage);
      const eHp = h('div.a-bar.hp.d-enemy-hp', {}, h('div.fill'), h('span.txt'));
      const bBar = h('div.a-bar.d-bastion-bar', {}, h('div.fill'), h('span.txt', {}, lane ? 'Trụ Hộ Thành' : 'Trụ Khiên (-65% ST)'));
      enemyCard = h(
        'div.d-castle.d-enemy-castle.frame',
        {},
        lane
          ? h('div.d-castle-name', {}, h('strong', {}, lane.pvp?.practice ? lane.name : lane.foe), h('span.d-rec-pill', {}, `Cấp ${lane.level}`))
          : h('div.d-castle-name', {}, h('strong', {}, fDef.name), h('span.d-rec-pill', {}, `Cấp ${fDef.recommendedLevel}+`)),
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

  private buildDefenseTools(): HTMLElement {
    const switches: AutoSwitch[] = [
      this.skillSwitch(),
      {
        label: 'Tự gọi lính & lệnh',
        desc: 'Tự gọi quân & phát Quân lệnh',
        main: true,
        counted: true,
        get: () => this.autoSummon,
        set: (on) => {
          this.autoSummon = on;
          setFightSetting('autoSummon', on);
          this.cb.onAutoSummon(on);
        },
      },
    ];
    if (!this.hold) {
      switches.push({
        label: this.mode === 'siege' ? 'Tự công pháo đài kế' : this.mode === 'endless' ? 'Tự tái đấu' : 'Tự qua màn kế',
        desc: 'Thắng tự sang màn tiếp theo',
        counted: true,
        get: () => this.autoAdvance,
        set: (on) => {
          this.autoAdvance = on;
          setFightSetting('autoAdvance', on);
          this.cancelCountdown();
          this.cb.onAutoAdvance(on);
        },
      });
    }
    // Kiểu đánh riêng của Megumi: chỉ hiện khi đội có Megumi, không tính vào số mục tự động đang bật.
    if (this.squadSpecs.some((m) => m.heroId === 'megumi')) {
      switches.push({
        label: 'Megumi giữ thành',
        desc: 'Đứng trước cổng, gọi thức thần và giữ Trấn Bóng',
        get: () => fightSettings().megumiHold,
        set: (on) => {
          setFightSetting('megumiHold', on);
          this.cb.onMegumiHold?.(on);
        },
      });
    }
    const retreat = !!this.hold || !!this.lane;
    return this.buildTools({
      autoTitle: 'Bật / tắt nhanh Tự động chiến đấu (Tự tung chiêu + Tự gọi lính)',
      switches,
      leave: {
        label: retreat ? 'Rút lui' : 'Rời',
        title: this.hold ? 'Rút lui giữa trận coi như thua, ô sẽ mất' : this.lane ? 'Rút lui giữa trận coi như thua' : 'Rời trận về làng',
        run: () => {
          this.cancelCountdown();
          this.cb.onLeave();
        },
      },
    });
  }

  protected override onControlledHero(heroId: HeroId): void {
    for (const [id, btn] of this.deployHeroBtns) {
      btn.classList.toggle('active', id === heroId);
      btn.setAttribute('aria-pressed', String(id === heroId));
    }
  }

  /** Tên trận, việc phải làm và cách đánh trên bảng chuẩn bị. */
  private prepNames(): Pick<PrepInfo, 'mode' | 'title' | 'note' | 'goal' | 'tips'> {
    const lane = this.lane;
    const pvp = lane?.pvp;
    const orders = NO_KEYS ? 'Ra lệnh cho lính bằng ba nút Phòng thủ, Giữ vị trí, Tấn công.' : 'Ra lệnh cho lính: Phòng thủ (Z), Giữ vị trí (X), Tấn công (C).';
    if (lane) {
      const low = (this.leader?.level ?? 0) < lane.level;
      return {
        mode: pvp
          ? pvp.practice ? 'Đánh thử trận hình' : pvp.raid ? 'Cướp tài nguyên' : 'Đấu điểm hạng'
          : `${this.foeCiv ? civFrontTitle(this.foeCiv) : 'Công thành'} · ${this.stage}/${this.siegeMax}`,
        title: lane.name,
        note: pvp
          ? { text: pvp.practice ? 'Không tính điểm' : `Thắng +${pvp.gain} điểm, thua -${pvp.loss} điểm` }
          : { text: `Cấp đề xuất ${lane.level}`, low: !!this.leader && low },
        goal: `Phá nhà chính của ${lane.foe} ở bên phải.${lane.timeLimitMs ? ` Bạn có ${lane.timeLimitMs / 60_000} phút.` : ''}`,
        tips: [
          `Nhìn bảng trinh sát, tìm ngả mỏng nhất rồi chọn Ngả đánh${NO_KEYS ? '' : ' (phím N)'}.`,
          `Tướng đánh công sự rất yếu. Dùng khí tài${NO_KEYS ? '' : ' (U, I, O)'} để phá.`,
          'Trụ Hộ Thành ở ngả giữa còn đứng thì nhà chính địch chỉ nhận 35% sát thương.',
          'Chiếm ba điểm giữa sân: Tháp Canh cho vàng, Trại Lính cho ba lính, Làng góp lính đều.',
          NO_KEYS ? `Chạm ô đếm quân cạnh hàng chiêu để mua lính. ${orders}` : `Mua lính bằng phím 1 tới 4. ${orders}`,
          `Tướng tự đánh. Ấn khung tướng để tự dẫn, ấn lần nữa để trả lại.${NO_KEYS ? '' : ' Chiêu ở phím Q, W, E.'}`,
        ],
      };
    }
    const tips = [
      NO_KEYS ? 'Chạm ô đếm quân cạnh hàng chiêu để gọi lính.' : 'Gọi lính bằng phím 1 tới 4. Chiêu của tướng ở phím Q, W, E.',
      NO_KEYS ? 'Ba quân lệnh ở hàng dưới cùng dùng vàng kiếm trong trận.' : 'Quân lệnh: Gia Cố Thành (R), Mưa Hỏa Tiễn (T), Trống Trận (Y).',
      `Trong trận, ấn khung tướng${NO_KEYS ? '' : ' hoặc phím Tab'} để đổi tướng cầm lái.`,
    ];
    if (this.mode === 'endless') {
      return {
        mode: 'Tử thủ',
        title: 'Đêm Huyết Nguyệt',
        note: { text: this.bestRecord ? `Kỷ lục ${this.bestRecord} đợt` : 'Chưa có kỷ lục' },
        goal: 'Quái đông và mạnh dần, không có đợt cuối. Trụ càng lâu, thưởng càng nhiều.',
        tips: ['Mỗi đợt quái có một đột biến. Cứ 5 đợt gặp một Đại Ma Thần.', ...tips, orders],
      };
    }
    return {
      mode: this.hold ? 'Giữ đất' : 'Thủ thành',
      title: this.hold ? this.hold.tileName : `Màn ${this.stage}`,
      note: { text: `${this.waves} đợt quái` },
      goal: 'Quái đi theo ba ngả đường. Bày công sự ở Bố phòng rồi hãy vào trận.',
      tips,
    };
  }

  private buildDeployCard(): HTMLElement {
    const scout = this.lane?.scout;
    const { el, heroes } = prepCard({
      ...this.prepNames(),
      plan: scout?.plan,
      squad: this.squadSpecs,
      leader: this.leader?.heroId ?? null,
      onHero: (id) => this.cb.onSelectHero?.(id),
      scout: scout
        ? h('div', {}, h('small', {}, 'Trinh sát'), fortBoard({ list: scout.list, tower: scout.tower, gateRight: true, hideTraps: true }))
        : null,
      back: () => this.cb.onLeave(),
      side: this.mode === 'defense' ? { label: 'Bố phòng', onClick: () => this.cb.onFort?.() } : null,
      go: { label: this.mode === 'siege' && !this.lane?.pvp ? 'Công thành' : 'Bắt đầu', onClick: () => this.cb.onStart() },
    });
    this.deployHeroBtns = heroes;
    return el;
  }

  private buildOrdersBar(): HTMLElement {
    const specs = warOrdersForMode(this.lane ? 'defense' : this.mode);
    const icons = [this.mode === 'siege' && !this.lane ? 'hammer' : 'shield', 'bow', 'horn'] as const;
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
        h('span.d-ord-ico', {}, icon(icons[i])),
        h('span.d-ord-txt', {}, h('strong', {}, shortName), h('small.d-ord-gold', {}, h('span.s-coin'), String(sp.goldCost))),
        h('span.d-ord-cd', { hidden: true }),
      );
      return btn;
    });
    return h('div.d-orders', {}, ...this.orderBtns);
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
    this.els.hp.querySelector('.txt')!.textContent = `${formatNumber(c.hp)}/${formatNumber(c.maxHp)}${sim.isFortified() ? ' · Gia cố' : ''}`;

    this.updateSquadStrip(sim.squadRoster());

    if (this.lane && sim.foeCastle) {
      const f = sim.foeCastle;
      const b = sim.bastion;
      const allyArmy = sim.army('ally');
      const foeArmy = sim.army('enemy');
      if (this.els.timerTxt) this.els.timerTxt.textContent = fmtTime(this.lane.timeLimitMs ? this.lane.timeLimitMs - sim.time : sim.time);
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
        txt.textContent = b && alive ? `Trụ: ${formatCompact(b.hp)}/${formatCompact(b.maxHp)}` : 'Trụ đã sập, đánh thẳng nhà chính!';
        this.els.bastionBar.classList.toggle('broken', !alive);
      }
    } else if (this.mode === 'siege') {
      const ec = sim.enemyCastle;
      const b = sim.bastion;
      const rams = sim.rams();
      const leftMs = sim.siegeTimeLeftMs();

      if (this.els.timerTxt) {
        this.els.timerTxt.textContent = fmtTime(leftMs);
        this.els.timerTxt.classList.toggle('urgent', leftMs <= 60_000);
      }
      if (this.els.countTxt) {
        this.els.countTxt.textContent = `Địch ${foes.length} · Xe công ${rams.length}`;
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
          ? `Trụ Khiên: ${formatCompact(b.hp)}/${formatCompact(b.maxHp)} (-65% ST)`
          : 'Trụ đã sập, tấn công thẳng pháo đài!';
        this.els.bastionBar.classList.toggle('broken', !b.alive);
      }
    } else if (this.mode === 'endless') {
      this.els.wave.querySelector('.t')!.textContent = sim.wave ? `Tử thủ · Đợt ${sim.wave}` : 'Tử thủ';
      this.els.wave.querySelector('.e')!.textContent = sim.currentAffix
        ? `Còn ${left} quái · ${sim.currentAffix.label}` // số quái đứng trước để màn hẹp không cắt mất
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

    this.updateHeroCard(sim);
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
      title = win ? 'Công thành đại thắng' : r.outcome === 'aborted' ? 'Đã rút quân' : 'Công thành thất bại';
      note = this.lane
        ? win
          ? `Nhà chính của ${this.lane.foe} ở ${fName} đã sụp đổ.`
          : r.outcome === 'aborted'
            ? 'Đã thu quân về thành.'
            : 'Thành chính đã thất thủ. Chiếm Tháp Canh sớm để có vàng, gom đủ quân rồi mới ra lệnh Tấn công.'
        : win
        ? `Quân của bạn đã hạ Trụ Hộ Thành và phá đổ ${fName}.`
        : r.outcome === 'aborted'
          ? 'Đã thu quân về thành. Tài nguyên gọi lính trong trận không hoàn lại.'
          : r.castleHp <= 0
            ? `Quân phản kích của ${fName} đã phá Thành chính của bạn. Thử gọi Xe Công Thành kèm lính đỡ đòn và canh lúc có Mưa Hỏa Tiễn.`
            : `Hết giờ mà ${fName} vẫn đứng vững. Xe Công Thành và Trống Trận giúp phá thành nhanh hơn.`;
    } else if (this.mode === 'endless') {
      title = r.outcome === 'aborted' ? 'Dừng Tử thủ' : `Trụ được ${r.wavesCleared} đợt`;
      note =
        newEndlessBest !== undefined
          ? `Kỷ lục mới: ${newEndlessBest} đợt.`
          : `Kỷ lục của bạn vẫn là ${this.bestRecord} đợt.`;
    } else {
      title = win ? 'Giữ được thành' : r.outcome === 'aborted' ? 'Đã rời trận' : 'Thành đã thất thủ';
      note = win
        ? `Đã chặn đủ ${this.waves} đợt quái ở màn ${r.stage}.`
        : r.outcome === 'aborted'
          ? 'Trận đã dừng giữa chừng. Tài nguyên đã dùng để gọi lính không được hoàn lại.'
          : `Quái phá được thành ở đợt ${Math.min(this.waves, r.wavesCleared + 1)}. Thử nâng cấp tướng, gọi thêm lính hoặc dùng Gia Cố Thành.`;
    }

    if (this.lane?.pvp) {
      title = win ? 'Phá được thành' : r.outcome === 'aborted' ? 'Đã rút quân' : 'Công thành thất bại';
      note = win
        ? `${this.lane.name} đã vỡ.`
        : r.castleHp <= 0
          ? 'Thành chính của bạn đã vỡ trước.'
          : `${this.lane.name} vẫn đứng vững.`;
    }

    const canNextStage =
      !this.hold &&
      !this.lane?.pvp &&
      win &&
      ((this.mode === 'defense' && r.stage + 1 <= this.maxStage) ||
        (this.mode === 'siege' && r.stage < this.siegeMax && r.stage + 1 <= this.maxStage));

    if (!win && this.autoAdvance && !this.hold && !this.lane?.pvp && this.mode !== 'endless') {
      this.autoAdvance = false;
      setFightSetting('autoAdvance', false);
      this.syncAuto();
    }

    const autoBanner = canNextStage && this.autoAdvance ? h('div.auto-next-banner', {}) : null;
    const cardPositive = win || (this.mode === 'endless' && r.wavesCleared > 0);

    const act = (label: string, variant: string, run: () => void) =>
      h('button.btn', { type: 'button', class: `btn-${variant}`, onclick: () => (this.cancelCountdown(), run()) }, label);
    const pvpReal = !!this.lane?.pvp && !this.lane.pvp.practice;
    this.els.result.replaceChildren(
      resultCard({
        tone: cardPositive ? 'victory' : r.outcome === 'aborted' ? 'aborted' : 'defeat',
        title,
        note,
        reward: reward && !this.hold ? reward : null,
        stats: [
          ['Thời gian', fmtTime(r.time)],
          this.lane ? ['Vàng kiếm được', formatNumber(r.goldMined ?? 0)] : null,
          this.lane
            ? ['Thành địch còn', `${formatNumber(Math.max(0, r.foeCastleHp ?? 0))}/${formatNumber(r.foeCastleMaxHp ?? 0)}`]
            : this.mode === 'siege'
              ? ['Pháo đài địch còn', `${formatNumber(r.enemyCastleHp ?? 0)}/${formatNumber(r.enemyCastleMaxHp ?? 0)}`]
              : ['Đợt đã chặn', this.mode === 'endless' ? String(r.wavesCleared) : `${r.wavesCleared}/${this.waves}`],
          ['Máu thành ta', `${formatNumber(r.castleHp)}/${formatNumber(r.castleMaxHp)}`],
          ['Lính đã gọi', String(r.summoned)],
          [this.lane?.pvp ? 'Địch bị hạ' : 'Quái bị hạ', String(r.defeated)],
        ],
        foot: win && !reward && !this.hold && this.mode === 'defense' ? 'Màn này đã nhận thưởng lần đầu trước đó.' : null,
        banner: autoBanner,
        actions: [
          act(this.lane?.pvp ? 'Về Đấu người chơi' : this.hold ? 'Về lãnh thổ' : 'Chọn màn', this.hold || pvpReal ? 'gold' : 'ghost', () => this.cb.onLeave()),
          !cardPositive && r.outcome !== 'aborted' && !this.hold && !this.lane?.pvp ? act('Nâng cấp tướng', 'blue', () => this.cb.onLeave('heroes')) : null,
          this.hold || pvpReal ? null : act('Chơi lại', canNextStage ? 'ghost' : 'gold', () => this.cb.onReplay()),
          canNextStage ? act(this.mode === 'siege' ? `Pháo đài ${r.stage + 1}` : `Màn ${r.stage + 1}`, 'gold', () => this.cb.onStage(r.stage + 1)) : null,
        ],
      }),
    );
    this.setPhase('result');

    if (autoBanner && canNextStage) {
      let leftMs = 1600;
      const nextLabel = this.mode === 'siege' ? `Pháo đài ${r.stage + 1}` : `Màn ${r.stage + 1}`;
      const stopBtn = h(
        'button.btn.btn-ghost.auto-stop-btn',
        {
          type: 'button',
          onclick: () => {
            this.cancelCountdown();
            this.autoAdvance = false;
            setFightSetting('autoAdvance', false);
            this.syncAuto();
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
    this.els.result.querySelector('.d-reward')?.replaceWith(rewardBlock(reward, 0));
  }

  override destroy(): void {
    this.cancelCountdown();
    super.destroy();
  }
}
