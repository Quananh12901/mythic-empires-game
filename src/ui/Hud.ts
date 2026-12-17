import { sfx } from '../audio/Sfx';
import { getDef } from '../config/buildings';
import { RESOURCE_INFO } from '../config/resources';
import { bus, type PlacementState } from '../core/EventBus';
import { game } from '../core/GameContext';
import { RESOURCE_TYPES, type ResourceType } from '../core/types';
import { formatCompact, formatNumber } from '../utils/format';
import { buildingThumb, button, costRow } from './common';
import { h, icon } from './dom';
import { anyModalOpen } from './Modal';
import { BuildingInfoPanel } from './panels/BuildingInfoPanel';
import { unclaimedQuestCount } from '../systems/DailyQuestManager';
import { openArmy } from './panels/ArmyPanel';
import { openCampaign } from './panels/CampaignPanel';
import { openHeroes } from './panels/HeroPanel';
import { openLearning } from './panels/LearningPanel';
import { openSettings } from './panels/SettingsPanel';
import { openShop } from './panels/ShopPanel';
import { openWish } from './panels/WishPanel';
import { toast } from './Toast';
import { RAID_DAILY_REWARDS } from '../config/villageRaid';
import { raidRewardsLeft } from './raid/RaidHud';

/** Giao diện cố định trên bản đồ: hồ sơ, tài nguyên, nút chức năng, thanh đặt công trình. */
export class Hud {
  private root: HTMLElement;
  private resEls = new Map<ResourceType, { value: HTMLElement; chip: HTMLElement; shown: number }>();
  private playerName!: HTMLElement;
  private playerLevel!: HTMLElement;
  private xpFill!: HTMLElement;
  private thLevel!: HTMLElement;
  private learnBtn!: HTMLElement;
  private sideButtons!: HTMLElement;
  private questDot!: HTMLElement;
  private raidDot!: HTMLElement;
  private collectAllBtn!: HTMLButtonElement;
  private collectBadge!: HTMLElement;
  private placementBar!: HTMLElement;
  private info: BuildingInfoPanel;

  constructor() {
    this.root = document.getElementById('hud')!;
    this.root.append(this.buildPlayer(), this.buildResources(), this.buildSide(), this.buildBottom());
    this.info = new BuildingInfoPanel(this.root);
    this.bind();
    this.refreshPlayer();
    for (const t of RESOURCE_TYPES) this.setResource(t, game().resources.get(t), false);
  }

  // ---------- Dựng giao diện ----------

  private buildPlayer(): HTMLElement {
    this.playerName = h('div.player-name');
    this.playerLevel = h('div.player-level');
    this.xpFill = h('div.xp-fill');
    this.thLevel = h('div.player-sub');
    const card = h(
      'button.player-card.frame',
      { type: 'button', 'aria-label': 'Hồ sơ người chơi', onclick: () => openSettings() },
      h('div.avatar', {}, h('img', { src: 'assets/icons/avatar.png', alt: '', draggable: 'false' }), this.playerLevel),
      h('div.player-info', {}, this.playerName, h('div.xp-bar', {}, this.xpFill), this.thLevel),
    );
    this.collectBadge = h('span.side-count-badge', {}, '0');
    this.collectAllBtn = h(
      'button.side-btn.frame.side-collect-all.collect-under-card',
      {
        type: 'button',
        hidden: true,
        title: 'Thu hoạch toàn bộ mỏ tài nguyên trong làng và các ô lãnh thổ đang giữ (Phím C)',
        'aria-label': 'Thu hoạch tất cả',
        onclick: () => this.harvestEverything(),
      },
      h('div.side-art', {}, h('img', { src: RESOURCE_INFO.gold.icon, alt: '', draggable: 'false' })),
      h('span.side-label', {}, 'Thu tất cả'),
      this.collectBadge,
    ) as HTMLButtonElement;
    // Thu tất cả nằm dưới thẻ người chơi để cột nút bên phải không quá cao, che thanh tài nguyên.
    return h('div.hud-top-left', {}, card, this.collectAllBtn);
  }

  private buildResources(): HTMLElement {
    const bar = h('div.resource-bar.frame');
    for (const t of RESOURCE_TYPES) {
      const info = RESOURCE_INFO[t];
      const value = h('span.res-value');
      const chip = h(
        'div.res-chip',
        { title: info.name, 'data-res': t },
        h('div.res-medal', {}, h('img', { src: info.icon, alt: info.name, draggable: 'false' })),
        h('div.res-text', {}, h('span.res-name', {}, info.name), value),
      );
      this.resEls.set(t, { value, chip, shown: 0 });
      bar.append(chip);
    }
    return h('div.hud-top-right', {}, bar);
  }

  private buildSide(): HTMLElement {
    this.sideButtons = h(
      'div.hud-side',
      {},
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openShop(), 'aria-label': 'Xây dựng' },
        h('div.side-art', {}, h('img', { src: buildingThumb('house'), alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Xây dựng'),
      ),
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openHeroes(), 'aria-label': 'Tướng' },
        h('div.side-art.round', {}, h('img', { src: 'assets/icons/avatar.png', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Tướng'),
      ),
      h(
        'button.side-btn.frame.side-campaign',
        { type: 'button', onclick: () => openCampaign(), 'aria-label': 'Viễn chinh và Nhiệm vụ' },
        h('div.side-art', {}, h('img', { src: 'assets/heroes/kael/skill_longquyen.webp', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Viễn chinh'),
        (this.questDot = h('span.side-dot', { hidden: unclaimedQuestCount() === 0 })),
      ),
      h(
        'button.side-btn.frame.side-raid',
        {
          type: 'button',
          onclick: () => bus.emit('ui:startRaid'),
          'aria-label': 'Thủ làng',
          title: `Thủ làng: quái kéo vào làng, đội hình tướng ra chặn bằng chiêu của mình (Phím T). Thưởng ${RAID_DAILY_REWARDS} trận mỗi ngày.`,
        },
        h('div.side-art', {}, h('img', { src: buildingThumb('wall'), alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Thủ làng'),
        (this.raidDot = h('span.side-count-badge.raid-badge', { hidden: raidRewardsLeft() === 0 }, String(raidRewardsLeft()))),
      ),
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openArmy(), 'aria-label': 'Quân đoàn' },
        h('div.side-art', {}, h('img', { src: 'assets/army/icon_4.webp', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Quân đoàn'),
      ),
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openWish(), 'aria-label': 'Giếng Ước', title: 'Giếng Ước: quay thưởng và chợ đổi (Phím G)' },
        h('div.side-art.wish-side-art', {}, h('img', { src: RESOURCE_INFO.wood.icon, alt: '', draggable: 'false' }), h('img', { src: RESOURCE_INFO.stone.icon, alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Giếng Ước'),
      ),
      h('button.icon-btn.frame', { type: 'button', onclick: () => openSettings(), 'aria-label': 'Hồ sơ và cài đặt', title: 'Hồ sơ và cài đặt' }, icon('gear')),
    );
    return this.sideButtons;
  }

  private buildBottom(): HTMLElement {
    this.learnBtn = h(
      'button.learn-btn',
      { type: 'button', onclick: () => openLearning(), 'aria-label': 'Học tập' },
      h('div.learn-gem', {}, h('img', { src: RESOURCE_INFO.knowledge.icon, alt: '', draggable: 'false' })),
      h('div.learn-text', {}, h('strong', {}, 'Học tập'), h('span', {}, 'Trả lời đúng, nhận tài nguyên')),
    );
    this.placementBar = h('div.placement-bar.frame');
    this.placementBar.hidden = true;
    return h('div.hud-bottom', {}, this.placementBar, this.learnBtn);
  }

  // ---------- Đồng bộ ----------

  private bind(): void {
    bus.on('resources:changed', ({ resources, delta }) => {
      for (const t of RESOURCE_TYPES) {
        if (delta && delta[t] === undefined) continue;
        this.setResource(t, resources[t], !!delta);
        const d = delta?.[t];
        if (d && d > 0) this.popGain(t, d);
      }
    });
    bus.on('player:changed', () => this.refreshPlayer());
    bus.on('building:taskComplete', () => this.refreshPlayer());
    bus.on('building:updated', ({ building }) => building.type === 'townhall' && this.refreshPlayer());
    bus.on('world:selected', ({ id }) => this.info.show(id));
    bus.on('world:placementState', (st) => this.renderPlacement(st));

    document.addEventListener('keydown', (e) => {
      const body = document.body.classList;
      if (body.contains('in-arena') || body.contains('in-raid') || anyModalOpen() || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 't' || e.key === 'T') bus.emit('ui:startRaid');
      if (e.key === 'b' || e.key === 'B') openShop();
      if (e.key === 'h' || e.key === 'H') openLearning();
      if (e.key === 'v' || e.key === 'V') openCampaign();
      if (e.key === 'g' || e.key === 'G') openWish();
      if (e.key === 'c' || e.key === 'C') this.harvestEverything();
    });
    const syncDot = () => {
      if (this.questDot) this.questDot.hidden = unclaimedQuestCount() === 0;
    };
    bus.on('quest:changed', syncDot);
    const syncRaid = () => {
      const left = raidRewardsLeft();
      this.raidDot.hidden = left === 0;
      this.raidDot.textContent = String(left);
    };
    bus.on('raid:closed', syncRaid);
    bus.on('learning:changed', syncRaid);
    bus.on('learning:changed', syncDot);

    const syncCollect = () => this.refreshCollectBtn();
    bus.on('building:collected', syncCollect);
    bus.on('building:updated', syncCollect);
    bus.on('building:taskComplete', syncCollect);
    bus.on('territory:changed', syncCollect);
    window.setInterval(syncCollect, 2500);
    this.refreshCollectBtn();
  }

  private refreshCollectBtn(): void {
    if (!this.collectAllBtn) return;
    const ctx = game();
    const readyBuildings = ctx.buildings.readyCount();
    const terrPend = Object.values(ctx.territory.pendingTotals()).some((v) => (v ?? 0) > 0) ? 1 : 0;
    const totalReady = readyBuildings + terrPend;
    this.collectAllBtn.hidden = totalReady === 0;
    this.collectBadge.textContent = String(totalReady);
  }

  private harvestEverything(): void {
    const ctx = game();
    const village = ctx.buildings.collectAll();
    const terr = ctx.territory.collectAll();
    const hasTerr = Object.values(terr).some((v) => (v ?? 0) > 0);
    if (village.count > 0 || hasTerr) {
      sfx.unlock();
      sfx.ui();
      toast(
        hasTerr && village.count > 0
          ? `Đã thu hoạch ${village.count} công trình & toàn bộ ô Lãnh thổ!`
          : hasTerr
            ? 'Đã thu hoạch toàn bộ tài nguyên Lãnh thổ!'
            : `Đã thu hoạch nhanh ${village.count} công trình!`,
        'success',
      );
    } else {
      toast('Hiện chưa có tài nguyên chờ thu hoạch', 'info');
    }
    this.refreshCollectBtn();
  }

  private refreshPlayer(): void {
    const ctx = game();
    this.playerName.textContent = ctx.player.name;
    this.playerLevel.textContent = String(ctx.player.level);
    this.xpFill.style.width = `${Math.round(ctx.player.progress * 100)}%`;
    this.thLevel.textContent = `Nhà chính cấp ${ctx.buildings.townhallLevel()}`;
  }

  /** Hiện số tài nguyên, chạy số dần khi thay đổi. */
  private setResource(t: ResourceType, value: number, animate: boolean): void {
    const el = this.resEls.get(t)!;
    const from = el.shown;
    el.shown = value;
    el.value.title = formatNumber(value);
    if (!animate || from === value) {
      el.value.textContent = formatCompact(value);
      return;
    }
    el.chip.classList.remove('bump');
    void el.chip.offsetWidth;
    el.chip.classList.add('bump');
    const start = performance.now();
    const dur = 600;
    const step = (now: number) => {
      if (el.shown !== value) return; // đã có giá trị mới hơn
      const k = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      el.value.textContent = formatCompact(Math.round(from + (value - from) * eased));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private popGain(t: ResourceType, amount: number): void {
    const el = this.resEls.get(t)!;
    const pop = h('span.res-pop', {}, `+${formatCompact(amount)}`);
    el.chip.append(pop);
    setTimeout(() => pop.remove(), 1200);
  }

  private renderPlacement(st: PlacementState | null): void {
    const active = !!st;
    this.root.classList.toggle('placing', active);
    this.placementBar.hidden = !active;
    if (!st) return;
    const def = getDef(st.type);
    if (st.mode === 'move') {
      this.placementBar.replaceChildren(
        h('div.pb-info', {}, h('strong', {}, `Di chuyển ${def.name}`), h('span', {}, 'Thả vào ô màu xanh để đặt')),
      );
      return;
    }
    const ctx = game();
    const title = st.type === 'wall' ? `${def.name} · ${st.validCount} đoạn` : def.name;
    const hint =
      st.reason ??
      (st.type === 'wall' ? 'Kéo từ bóng tường để vẽ một đoạn dài, hoặc chạm để chọn ô' : 'Kéo công trình hoặc chạm vào ô trống');
    const cancel = button(h('span', {}, icon('close'), ' Huỷ'), { variant: 'ghost', onClick: () => bus.emit('ui:cancelPlacement') });
    const ok = button(h('span', {}, icon('check'), st.type === 'wall' ? ' Đặt tường' : ' Xây'), {
      variant: 'green',
      disabled: !st.valid,
      onClick: () => bus.emit('ui:confirmPlacement'),
    });
    this.placementBar.replaceChildren(
      h('div.pb-thumb', {}, h('img', { src: buildingThumb(st.type), alt: '', draggable: 'false' })),
      h('div.pb-info', {}, h('strong', {}, title), costRow(st.cost, ctx.resources.all), h('span', { class: st.reason ? 'warn' : 'muted' }, hint)),
      h('div.pb-actions', {}, cancel, ok),
    );
  }
}
