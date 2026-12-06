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
    return h('div.hud-top-left', {}, card);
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
        'button.side-btn.frame',
        { type: 'button', onclick: () => openArmy(), 'aria-label': 'Quân đoàn' },
        h('div.side-art', {}, h('img', { src: 'assets/army/icon_4.webp', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Quân đoàn'),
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
      if (anyModalOpen() || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'b' || e.key === 'B') openShop();
      if (e.key === 'h' || e.key === 'H') openLearning();
      if (e.key === 'v' || e.key === 'V') openCampaign();
    });
    const syncDot = () => {
      if (this.questDot) this.questDot.hidden = unclaimedQuestCount() === 0;
    };
    bus.on('quest:changed', syncDot);
    bus.on('learning:changed', syncDot);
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
