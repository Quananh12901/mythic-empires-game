import type { RaidResult } from '../../battle/VillageRaidSim';
import type { AllyKitSlot } from '../../config/allyKit';
import { HEROES, heroTierOf } from '../../config/heroes';
import { nextRaidRewardSlot, RAID_DAILY_REWARDS, RAID_FIRST_WAVE_MS, RAID_WAVES, raidReward, raidRewardId } from '../../config/villageRaid';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { localDay } from '../../systems/learning/ExamService';
import type { RaidController } from '../../battle/RaidController';
import { button, rewardRow } from '../common';
import { clear, h } from '../dom';
import { anyModalOpen, confirmDialog, openModal } from '../Modal';

const SLOT_KEYS: Record<AllyKitSlot, string> = { 1: 'Q', 2: 'W', 3: 'E' };

/** Số trận Tập kích có thưởng còn lại hôm nay. */
export function raidRewardsLeft(now = Date.now()): number {
  const day = localDay(now);
  const rewards = game().rewards;
  let left = 0;
  for (let n = 1; n <= RAID_DAILY_REWARDS; n++) if (!rewards.hasClaimed(raidRewardId(day, n))) left++;
  return left;
}

/**
 * Giao diện trận Tập kích làng: thanh đợt và máu Nhà chính ở trên, thẻ tướng và nút chiêu ở dưới,
 * bảng kết quả khi xong trận. Bản đồ và tướng nằm ở WorldScene (RaidView).
 */
export class RaidHud {
  private ctl: RaidController | null = null;
  private root: HTMLElement | null = null;
  private timer = 0;
  private waveEl!: HTMLElement;
  private foesEl!: HTMLElement;
  private thFill!: HTMLElement;
  private thText!: HTMLElement;
  private cards: { el: HTMLElement; hp: HTMLElement; rev: HTMLElement }[] = [];
  private skillsEl!: HTMLElement;
  private skillBtns: { slot: AllyKitSlot; el: HTMLButtonElement; cd: HTMLElement; lock: HTMLElement }[] = [];
  private shownFor = -1;
  private autoBtn!: HTMLButtonElement;
  private guardBtn!: HTMLButtonElement;
  private auto = true;

  constructor() {
    bus.on('raid:started', ({ ctl }) => this.mount(ctl));
    bus.on('raid:ended', ({ result }) => this.showEnd(result));
    bus.on('raid:closed', () => this.unmount());
    document.addEventListener('keydown', (e) => this.onKey(e));
  }

  private mount(ctl: RaidController): void {
    this.unmount();
    this.ctl = ctl;
    this.auto = true;
    document.body.classList.add('in-raid');
    this.waveEl = h('div.raid-wave');
    this.foesEl = h('div.raid-foes');
    this.thFill = h('div.raid-th-fill');
    this.thText = h('span.raid-th-text');
    const quit = button('Bỏ cuộc', {
      variant: 'red',
      cls: 'raid-quit',
      onClick: () =>
        confirmDialog('Bỏ trận thủ làng?', 'Trận dừng ngay và tính là thua. Làng không mất gì, công trình trở lại như cũ.', 'Bỏ cuộc', () => ctl.quit(), true),
    });
    const top = h(
      'div.raid-top.frame',
      {},
      h('div.raid-title', {}, 'Thủ làng'),
      this.waveEl,
      h('div.raid-th', { title: 'Độ bền Nhà chính. Nhà chính sập là thua.' }, h('span.raid-th-label', {}, 'Nhà chính'), h('div.raid-th-bar', {}, this.thFill, this.thText)),
      this.foesEl,
      quit,
    );

    this.cards = [];
    const cardRow = h('div.raid-heroes');
    ctl.heroIds.forEach((id, i) => {
      const lv = game().heroes.level(id) || 1;
      const hp = h('div.raid-card-hp-fill');
      const rev = h('div.raid-card-rev');
      const el = h(
        'button.raid-card.frame',
        { type: 'button', title: `${HEROES[id].name} (phím ${i + 1})`, onclick: () => this.select(i) },
        h('img.raid-card-img', { src: HEROES[id].portrait(heroTierOf(lv, HEROES[id])), alt: '', draggable: 'false' }),
        h('div.raid-card-lv', {}, `Cấp ${lv}`),
        h('div.raid-card-hp', {}, hp),
        rev,
      );
      this.cards.push({ el, hp, rev });
      cardRow.append(el);
    });

    this.skillsEl = h('div.raid-skills');
    this.autoBtn = h('button.raid-toggle', { type: 'button', title: 'Tướng tự ra chiêu khi quái vào tầm (phím A)', onclick: () => this.toggleAuto() }) as HTMLButtonElement;
    this.guardBtn = h(
      'button.raid-toggle',
      { type: 'button', title: 'Tướng đang gác chỗ bạn chỉ. Bấm để tướng tự đi đánh quái gần nhất.', onclick: () => ctl.release(ctl.selected) },
      'Thôi gác',
    ) as HTMLButtonElement;
    const hint = h('div.raid-hint', {}, 'Chạm bản đồ để đưa tướng đang chọn tới đó gác. Bấm chiêu để tướng lao vào quái gần nhất.');
    const bottom = h('div.raid-bottom', {}, cardRow, h('div.raid-actions', {}, this.skillsEl, h('div.raid-toggles', {}, this.autoBtn, this.guardBtn)), hint);

    this.root = h('div.raid-hud', {}, top, bottom);
    document.body.append(this.root);
    this.shownFor = -1;
    this.refresh();
    this.timer = window.setInterval(() => this.refresh(), 120);
  }

  private unmount(): void {
    window.clearInterval(this.timer);
    this.root?.remove();
    this.root = null;
    this.ctl = null;
    document.body.classList.remove('in-raid');
  }

  private select(i: number): void {
    this.ctl?.select(i);
    this.refresh();
  }

  private toggleAuto(): void {
    if (!this.ctl) return;
    this.auto = !this.auto;
    this.ctl.setAuto(this.auto);
    this.refresh();
  }

  private onKey(e: KeyboardEvent): void {
    const ctl = this.ctl;
    if (!ctl || ctl.sim.ended || anyModalOpen() || (e.target as HTMLElement)?.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    const n = Number(k);
    if (n >= 1 && n <= ctl.heroIds.length) this.select(n - 1);
    else if (k === 'q') ctl.cast(1);
    else if (k === 'w') ctl.cast(2);
    else if (k === 'e') ctl.cast(3);
    else if (k === 'a') this.toggleAuto();
  }

  private buildSkills(): void {
    const ctl = this.ctl!;
    clear(this.skillsEl);
    this.skillBtns = [];
    for (const s of ctl.sim.skillViews(ctl.selected)) {
      const cd = h('div.raid-skill-cd');
      const lock = h('div.raid-skill-lock', {}, `Cấp ${s.unlockLevel}`);
      const el = h(
        'button.raid-skill',
        { type: 'button', title: `${s.name} (phím ${SLOT_KEYS[s.slot]})`, onclick: () => this.ctl?.cast(s.slot) },
        s.icon ? h('img', { src: s.icon, alt: '', draggable: 'false' }) : null,
        h('span.raid-skill-key', {}, SLOT_KEYS[s.slot]),
        h('span.raid-skill-name', {}, s.name),
        cd,
        lock,
      ) as HTMLButtonElement;
      this.skillBtns.push({ slot: s.slot, el, cd, lock });
      this.skillsEl.append(el);
    }
    this.shownFor = ctl.selected;
  }

  private refresh(): void {
    const ctl = this.ctl;
    if (!ctl || !this.root) return;
    const sim = ctl.sim;
    if (sim.wave === 0) this.waveEl.textContent = `Quái tới sau ${Math.max(0, Math.ceil((RAID_FIRST_WAVE_MS - sim.time) / 1000))} giây`;
    else this.waveEl.textContent = `Đợt ${sim.wave}/${RAID_WAVES}`;
    this.foesEl.textContent = `Quái: ${sim.aliveEnemies()}`;
    const th = sim.townhallHp();
    const frac = th.maxHp > 0 ? th.hp / th.maxHp : 0;
    this.thFill.style.width = `${Math.round(frac * 100)}%`;
    this.thFill.classList.toggle('low', frac < 0.35);
    this.thText.textContent = `${Math.ceil(frac * 100)}%`;

    const heroes = sim.heroViews();
    heroes.forEach((v, i) => {
      const c = this.cards[i];
      if (!c) return;
      c.el.classList.toggle('selected', i === ctl.selected);
      c.el.classList.toggle('down', !v.alive);
      c.hp.style.width = `${Math.round((v.hp / v.maxHp) * 100)}%`;
      c.rev.textContent = v.alive ? '' : `${Math.ceil(v.reviveInMs / 1000)}s`;
    });

    if (this.shownFor !== ctl.selected) this.buildSkills();
    const selHero = heroes[ctl.selected];
    for (const s of sim.skillViews(ctl.selected)) {
      const b = this.skillBtns.find((x) => x.slot === s.slot);
      if (!b) continue;
      const cooling = s.readyInMs > 0;
      b.el.classList.toggle('locked', !s.unlocked);
      b.el.classList.toggle('cooling', cooling);
      b.el.classList.toggle('queued', s.queued);
      b.el.disabled = !s.unlocked || !selHero?.alive;
      b.cd.textContent = cooling ? String(Math.ceil(s.readyInMs / 1000)) : '';
      b.cd.style.setProperty('--cd', cooling ? String(s.readyInMs / s.cooldownMs) : '0');
      b.lock.hidden = s.unlocked;
    }
    this.autoBtn.textContent = this.auto ? 'Tự ra chiêu: Bật' : 'Tự ra chiêu: Tắt';
    this.autoBtn.classList.toggle('on', this.auto);
    this.guardBtn.hidden = !sim.isGuarding(ctl.selected);
  }

  private showEnd(result: RaidResult): void {
    const ctl = this.ctl;
    if (!ctl) return;
    this.refresh();
    const ctx = game();
    const th = ctx.buildings.list().find((b) => b.type === 'townhall')?.level ?? 1;
    const body = h('div.raid-end');
    body.append(
      h(
        'div.raid-end-stats',
        {},
        h('div', {}, h('strong', {}, `${result.wavesCleared}/${RAID_WAVES}`), ' đợt đã chặn'),
        h('div', {}, h('strong', {}, String(result.kills)), ' quái bị hạ'),
        h('div', {}, h('strong', {}, String(result.buildingsLost)), ' công trình sập trong trận'),
      ),
    );
    if (result.victory) {
      const day = localDay(Date.now());
      const slot = nextRaidRewardSlot(day, (id) => ctx.rewards.hasClaimed(id));
      if (slot != null) {
        const r = raidReward(th);
        const res = ctx.rewards.grant({ id: raidRewardId(day, slot), source: 'raid', resources: r.resources, heroXp: r.heroXp });
        if (res.granted) {
          body.append(h('p.raid-end-note', {}, `Thưởng giữ làng (trận ${slot}/${RAID_DAILY_REWARDS} hôm nay):`), rewardRow(r.resources));
          body.append(h('p.raid-end-sub', {}, `Đội hình nhận thêm ${r.heroXp} kinh nghiệm.`));
        }
      } else {
        body.append(h('p.raid-end-note', {}, `Hôm nay đã nhận đủ thưởng ${RAID_DAILY_REWARDS} trận. Vẫn thủ làng để luyện tay được, mai có thưởng tiếp.`));
      }
    } else {
      body.append(h('p.raid-end-note', {}, 'Làng không mất gì: công trình sập trong trận được dựng lại ngay. Nâng cấp tướng, xây tường quanh Nhà chính rồi thử lại.'));
    }
    const m = openModal({
      title: result.victory ? 'Giữ được làng!' : 'Làng thất thủ',
      className: 'raid-end-modal',
      content: body,
      onClose: () => bus.emit('ui:closeRaid'),
    });
    body.append(h('div.raid-end-actions', {}, button('Về làng', { variant: result.victory ? 'gold' : 'blue', onClick: () => m.close() })));
  }
}
