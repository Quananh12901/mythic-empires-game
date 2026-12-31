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
import { LayoutBar } from './layout/LayoutBar';
import { BuildingInfoPanel } from './panels/BuildingInfoPanel';
import { unclaimedQuestCount } from '../systems/DailyQuestManager';
import { ageEmblem } from '../config/ages';
import { currentAge, readyAges } from '../systems/ages';
import { currentGoal, journeyViews } from '../systems/journey';
import { readyChests } from '../systems/campaignStars';
import { openAges } from './story/Ages';
import { chapterLabel, collectJourney, goToGoal, openJourney } from './story/Journey';
import { openArmy } from './panels/ArmyPanel';
import { openCampaign } from './panels/CampaignPanel';
import { mapControls } from './MapControls';
import { HEROES, heroTierOf } from '../config/heroes';
import { openGuide } from './panels/GuidePanel';
import { openHeroes } from './panels/HeroPanel';
import { openLearning } from './panels/LearningPanel';
import { openOptions } from './panels/OptionsPanel';
import { openSettings } from './panels/SettingsPanel';
import { openShop } from './panels/ShopPanel';
import { openWish } from './panels/WishPanel';
import { toast } from './Toast';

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
  private ageImg = h('img', { alt: '', draggable: 'false' });
  private ageDot = h('span.side-dot', { hidden: true });
  private ageBtn!: HTMLButtonElement;
  private collectAllBtn!: HTMLButtonElement;
  private collectBadge!: HTMLElement;
  private placementBar!: HTMLElement;
  private info: BuildingInfoPanel;
  private starter = h('div.starter.frame');
  private portrait = h('img', { alt: '', draggable: 'false' });
  private commander = h('img', { alt: '', draggable: 'false' });

  constructor() {
    this.root = document.getElementById('hud')!;
    this.root.append(this.buildPlayer(), this.buildResources(), this.buildSide(), this.buildBottom(), mapControls(openGuide, openOptions));
    this.info = new BuildingInfoPanel(this.root);
    new LayoutBar(this.root);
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
      h('div.avatar', {}, this.portrait, this.playerLevel),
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
    this.ageBtn = h('button.age-medal', { type: 'button', onclick: () => openAges() }, this.ageImg, this.ageDot);
    // Thu tất cả nằm dưới thẻ người chơi để cột nút bên phải không quá cao, che thanh tài nguyên.
    return h('div.hud-top-left', {}, h('div.player-row', {}, card, this.ageBtn), this.starter, this.collectAllBtn);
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

  private refreshGuide() {
    const views = journeyViews();
    const view = currentGoal(views);
    this.starter.hidden = !view;
    if (!view) return;
    const { goal, state, now } = view;
    const waiting = views.filter((v) => v.state === 'ready').length;
    const ready = state === 'ready';
    const go = h(
      'button.starter-go',
      { type: 'button', title: goal.text, onclick: () => (ready ? collectJourney() : goToGoal(goal)) },
      h('span.starter-flag', {}, icon(ready ? 'gift' : 'flag')),
      h(
        'span.starter-info',
        {},
        h('small', {}, ready ? (waiting > 1 ? `Xong ${waiting} việc, chạm để nhận quà` : 'Đã xong, chạm để nhận quà') : chapterLabel(view, views)),
        h('strong', {}, goal.title),
        !ready && goal.need > 1 ? h('span.starter-bar', {}, h('i', { style: `width:${(now / goal.need) * 100}%` }), h('b', {}, `${now}/${goal.need}`)) : null,
      ),
    );
    this.starter.classList.toggle('ready', ready);
    this.starter.replaceChildren(go, h('button.starter-all', { type: 'button', title: 'Xem cả hành trình', 'aria-label': 'Xem cả hành trình', onclick: () => openJourney() }, icon('list')));
  }

  private refreshPortrait() {
    const heroes = game().heroes;
    const id = heroes.leader();
    const hero = HEROES[id];
    this.portrait.src = hero.portrait(heroTierOf(heroes.level(id), hero));
    this.commander.src = this.portrait.src;
  }

  private buildSide(): HTMLElement {
    this.sideButtons = h(
      'div.hud-side',
      {},
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openShop(), 'aria-label': 'Xây dựng' },
        h('div.side-art', {}, h('img', { src: 'assets/ui/build.webp', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Xây dựng'),
      ),
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openHeroes(), 'aria-label': 'Tướng' },
        h('div.side-art.round', {}, this.commander),
        h('span.side-label', {}, 'Tướng'),
      ),
      h(
        'button.side-btn.frame.side-campaign',
        { type: 'button', onclick: () => openCampaign(), 'aria-label': 'Viễn chinh và Nhiệm vụ' },
        h('div.side-art', {}, h('img', { src: 'assets/ui/campaign.webp', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Viễn chinh'),
        (this.questDot = h('span.side-dot', { hidden: true })),
      ),
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openArmy(), 'aria-label': 'Quân đoàn' },
        h('div.side-art', {}, h('img', { src: 'assets/ui/army.webp', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Quân đoàn'),
      ),
      h(
        'button.side-btn.frame',
        { type: 'button', onclick: () => openWish(), 'aria-label': 'Giếng Ước', title: 'Giếng Ước: quay thưởng và chợ đổi (Phím G)' },
        h('div.side-art', {}, h('img', { src: 'assets/ui/well.webp', alt: '', draggable: 'false' })),
        h('span.side-label', {}, 'Giếng Ước'),
      ),
    );
    return this.sideButtons;
  }

  private buildBottom(): HTMLElement {
    this.learnBtn = h(
      'button.learn-btn',
      { type: 'button', onclick: () => openLearning(), 'aria-label': 'Học tập' },
      h('div.learn-gem', {}, h('img', { src: 'assets/ui/learn.webp', alt: '', draggable: 'false' })),
      h('div.learn-text', {}, h('strong', {}, 'Học tập'), h('span', {}, 'Trả lời đúng, nhận tài nguyên')),
    );
    this.placementBar = h('div.placement-bar.frame');
    this.placementBar.hidden = true;
    return h('div.hud-bottom', {}, this.placementBar, this.learnBtn);
  }

  // ---------- Đồng bộ ----------

  private bind(): void {
    this.refreshGuide();
    this.refreshPortrait();
    const update = () => this.refreshGuide();
    bus.on('hero:changed', () => this.refreshPortrait());
    bus.on('hero:changed', update);
    bus.on('learning:changed', update);
    bus.on('building:added', update);
    bus.on('building:removed', update);
    bus.on('building:taskComplete', update);
    bus.on('territory:changed', update);
    bus.on('ui:leaveArena', update);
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
      if (document.body.classList.contains('in-arena') || anyModalOpen() || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.ctrlKey || e.metaKey || e.altKey || this.root.classList.contains('placing') || this.root.classList.contains('editing')) return;
      if (e.key === 'Home') bus.emit('ui:camera', 'home');
      if (e.key === '+' || e.key === '=') bus.emit('ui:camera', 'in');
      if (e.key === '-') bus.emit('ui:camera', 'out');
      if (e.key === 'b' || e.key === 'B') openShop();
      if (e.key === 'h' || e.key === 'H') openLearning();
      if (e.key === 'v' || e.key === 'V') openCampaign();
      if (e.key === 'g' || e.key === 'G') openWish();
      if (e.key === '?') openGuide();
      if (e.key === 'c' || e.key === 'C') this.harvestEverything();
    });
    // Chấm đỏ ở Viễn chinh: nhiệm vụ xong chưa nhận, hoặc rương sao trên bản đồ chờ mở.
    const syncDot = () => {
      this.questDot.hidden = unclaimedQuestCount() + readyChests() === 0;
    };
    syncDot();
    bus.on('quest:changed', () => this.refreshPlayer());
    bus.on('ui:leaveArena', syncDot);
    bus.on('quest:changed', syncDot);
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
          ? `Đã thu ${village.count} công trình và các ô lãnh thổ`
          : hasTerr
            ? 'Đã thu tài nguyên từ các ô lãnh thổ'
            : `Đã thu ${village.count} công trình`,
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
    const age = currentAge();
    this.thLevel.replaceChildren(h('span.sub-age', {}, `${age.name} · `), `Nhà chính ${ctx.buildings.townhallLevel()}`);
    this.ageImg.src = ageEmblem(age.no);
    const ready = readyAges();
    this.ageDot.hidden = ready === 0;
    this.ageBtn.title = ready ? `${age.name}, có quà chờ nhận` : age.name;
    this.ageBtn.setAttribute('aria-label', `Kỷ nguyên: ${this.ageBtn.title}`);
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
