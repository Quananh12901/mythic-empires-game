import type { DefenseSim, SquadRosterSlot } from '../../battle/DefenseSim';
import { fightSettings, setFightSetting, type FightSpeed } from '../../battle/fightSettings';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { CIVS } from '../../config/civilizations';
import { COMMANDER } from '../../config/defense';
import { DIEPHAM_SAINT_SKILLS, DIEPHAM_TUNING } from '../../config/diepham';
import type { AfterBattle } from '../../config/expedition';
import { heroPortrait, oneLook } from '../../config/heroArt';
import { HEROES, hasSkill, heroTierOf, KAEL_DRAGON_SKILLS, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_SKILLS, SHIKIGAMI, SHIKIGAMI_IDS, type ShikigamiId } from '../../config/megumi';
import { triSkillHero } from '../../config/triSkillHeroes';
import { VANLONG_TUNING } from '../../config/vanlong';
import { WUKONG_TUNING } from '../../config/wukong';
import { formatCompact, formatNumber } from '../../utils/format';
import { slotKey, withKey } from '../../utils/keyHint';
import { audioControls } from '../audioControls';
import { oneLookBar, oneLookChips, swarmSize, type TriBarSpec } from '../battle/oneLookBar';
import { h, icon } from '../dom';

/** Nút của phần tướng: đổi tướng, chiêu, thức thần, tốc độ, rời trận. */
export interface HeroHudCallbacks {
  onSpeed: (s: FightSpeed) => void;
  onAutoSkill: (on: boolean) => void;
  onAutoSub: (on: boolean) => void;
  /** Bật tắt kiểu đánh Megumi giữ thành. */
  onMegumiHold?: (on: boolean) => void;
  onSelectHero?: (heroId: HeroId) => void;
  /** Bách Liệt Quyền của Kael (phím Q). */
  onCombo?: () => void;
  onSkill1?: () => void;
  onSkill2?: () => void;
  onSkill3?: () => void;
  onUltimate?: () => void;
  onTransform?: () => void;
  /** Bấm nút một thức thần của Megumi: gọi ra, bấm lại để thu về bóng. */
  onShiki?: (id: ShikigamiId) => void;
  /** Nắm hoặc thả quyền điều khiển Mahoraga (phím F). */
  onPilotShiki?: () => void;
  /** Megumi: bắt đầu hoặc ngừng Trấn Bóng (phím G). */
  onChannel?: () => void;
  /** Chiêu của Mahoraga khi đang điều khiển (Q/W/E). */
  onMahoragaSkill?: (slot: 1 | 2 | 3) => void;
  /** Rời trận. `open`: bảng mở ra ở làng, bỏ trống thì mở bảng của chế độ vừa đánh. */
  onLeave: (open?: AfterBattle) => void;
}

const MEGUMI_ICON_DIR = 'assets/heroes/megumi';
const MAHORAGA_BAR = [
  { slot: 1 as const, key: 'Q', s: MAHORAGA_SKILLS.rush, icon: 'icon_mahoraga_rush', desc: 'Lao húc tới địch gần nhất (hoặc lao thẳng về trước), gây choáng ngắn.' },
  { slot: 2 as const, key: 'W', s: MAHORAGA_SKILLS.slam, icon: 'icon_mahoraga_slam', desc: 'Dậm đất: sát thương và choáng mọi địch quanh thân.' },
  { slot: 3 as const, key: 'E', s: MAHORAGA_SKILLS.judgement, icon: 'icon_mahoraga_judgement', desc: 'Một cú đấm cực mạnh vào mục tiêu trước mặt.' },
];

export const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const NEXT_SPEED: Record<FightSpeed, FightSpeed> = { 1: 2, 2: 3, 3: 1 };

/** Một công tắc trong bảng Tự động. */
export interface AutoSwitch {
  label: string;
  desc: string;
  get: () => boolean;
  set: (on: boolean) => void;
  /** Nút Tự động bật tắt luôn mục này. */
  main?: boolean;
  /** Tính vào số mục đang bật ghi trên nút. */
  counted?: boolean;
}

interface SquadSlotRefs {
  btn: HTMLButtonElement;
  hpFill: HTMLElement;
  enFill: HTMLElement;
  reviveEl: HTMLElement;
}

/**
 * Phần tướng của giao diện trận trên sân rộng (Bảo vệ thành, Công thành và các trận trên sân làng): thẻ tướng đang điều khiển,
 * dải đổi tướng, hàng chiêu theo từng tướng, thanh thức thần của Megumi và cụm nút tự động, tốc độ, tùy chọn, rời trận.
 * Lớp con dựng khung, đặt `els.cmdWrap`, `els.skillsSlot`, `els.bottomDock` rồi gọi `rebuildCommanderAndSkills`.
 */
export abstract class HeroHud<C extends HeroHudCallbacks = HeroHudCallbacks> {
  readonly root: HTMLElement;
  protected els: Record<string, HTMLElement> = {};
  protected dockObserver: ResizeObserver | null = null;
  protected squadSlots = new Map<HeroId, SquadSlotRefs>();
  protected shikiBtns = new Map<ShikigamiId, HTMLButtonElement>();
  protected speed: FightSpeed = fightSettings().speed;
  protected autoSkill = fightSettings().autoSkill;
  protected saintShown = false;
  protected dragonShown = false;
  private closePopoverHandler: ((e: MouseEvent) => void) | null = null;

  constructor(
    parent: HTMLElement,
    mode: string,
    protected cb: C,
    protected leader: { heroId: HeroId; level: number } | null,
    protected squadSpecs: readonly { heroId: HeroId; level: number }[],
  ) {
    this.root = h('div.arena-ui.defense-ui', { 'data-mode': mode });
    parent.append(this.root);
  }

  /** Tướng đang điều khiển vừa đổi: lớp con sáng nút tương ứng ở phần giao diện riêng. */
  protected onControlledHero(_heroId: HeroId): void {}

  /** Chữ trên thanh máu khi tướng đang điều khiển đã gục. */
  protected downText(sim: DefenseSim): string {
    return `Hồi sinh ${Math.max(1, Math.ceil(((sim.commander?.reviveAt ?? 0) - sim.time) / 1000))}s`;
  }

  /** Ghi lại số mục tự động đang bật lên nút, sau khi có mục đổi từ nơi khác. */
  protected syncAuto: () => void = () => {};

  /** Hai công tắc tự tung chiêu, có ở mọi trận: tướng dẫn đầu và Phó tướng. */
  protected skillSwitches(): AutoSwitch[] {
    return [{
      label: 'Tự chiêu tướng',
      desc: 'Tướng dẫn đầu tự tung chiêu, tự biến hình',
      main: true,
      counted: true,
      get: () => this.autoSkill,
      set: (on) => {
        this.autoSkill = on;
        setFightSetting('autoSkill', on);
        this.cb.onAutoSkill(on);
      },
    }, {
      label: 'Tự chiêu Phó tướng',
      desc: 'Tắt thì Phó tướng chỉ đánh thường',
      main: true,
      counted: true,
      get: () => fightSettings().autoSub,
      set: (on) => {
        setFightSetting('autoSub', on);
        this.cb.onAutoSub(on);
      },
    }];
  }

  /** Cụm nút góc phải: Tự động (kèm bảng công tắc), tốc độ, tùy chọn hiển thị, rời trận. */
  protected buildTools(o: { autoTitle: string; switches: AutoSwitch[]; leave: { label: string; title: string; run: () => void } }): HTMLElement {
    const autoBadge = h('span.auto-count-dot');
    const autoMainBtn = h('button.a-btn.auto-main', { type: 'button', title: o.autoTitle }, icon('bolt'), h('span.auto-lbl', {}, ' Tự động'), autoBadge);
    const autoCaretBtn = h(
      'button.a-btn.auto-caret',
      { type: 'button', title: 'Mở tùy chọn bật/tắt lẻ từng chế độ Tự động', 'aria-label': 'Tùy chọn tự động' },
      '▾',
    );
    const popover = h('div.auto-popover.frame');
    popover.hidden = true;

    const rows = o.switches.map((sw) => {
      const box = h('input', { type: 'checkbox', checked: sw.get() }) as HTMLInputElement;
      box.addEventListener('change', () => {
        sw.set(box.checked);
        this.syncAuto();
      });
      popover.append(h('label.auto-pop-row', {}, box, h('span.auto-pop-txt', {}, h('strong', {}, sw.label), h('small', {}, sw.desc))));
      return { sw, box };
    });
    const counted = o.switches.filter((sw) => sw.counted);
    this.syncAuto = () => {
      for (const r of rows) r.box.checked = r.sw.get();
      const n = counted.filter((sw) => sw.get()).length;
      autoMainBtn.classList.toggle('on', n > 0);
      autoCaretBtn.classList.toggle('on', n > 0);
      autoBadge.textContent = n > 0 ? `${n}/${counted.length}` : '';
      autoBadge.hidden = n === 0;
    };
    this.syncAuto();

    autoMainBtn.addEventListener('click', () => {
      const main = o.switches.filter((sw) => sw.main);
      const turnOn = !main.every((sw) => sw.get());
      for (const sw of main) sw.set(turnOn);
      this.syncAuto();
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

    const leave = h('button.a-btn.leave', { type: 'button', title: o.leave.title, onclick: () => o.leave.run() }, o.leave.label);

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

  /** Ghi khoảng từ đáy màn tới mép trên dải dock vào biến CSS, để thứ gì cần nằm ngay trên dock (cả dải trang bị ở ngoài khung này) luôn đúng chỗ. */
  protected watchDock(dock: HTMLElement): void {
    this.dockObserver?.disconnect();
    const apply = () => {
      const rootRect = this.root.getBoundingClientRect();
      const top = dock.getBoundingClientRect().top;
      if (!dock.offsetParent || rootRect.height === 0) return;
      const px = `${Math.max(0, Math.round(rootRect.bottom - top))}px`;
      this.root.style.setProperty('--dock-top', px);
      document.body.style.setProperty('--dock-top', px);
    };
    if (typeof ResizeObserver === 'undefined') return;
    this.dockObserver = new ResizeObserver(apply);
    this.dockObserver.observe(dock);
    this.dockObserver.observe(this.root);
    requestAnimationFrame(apply);
  }

  protected buildSquadStrip(container: HTMLElement): void {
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
          title: `Điều khiển ${d.name} (cấp ${spec.level}): di chuyển và dùng chiêu Q, W, E`,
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
    this.onControlledHero(heroId);
  }

  protected rebuildCommanderAndSkills(heroId: HeroId, level: number): void {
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
      h('div.d-cmd-avatar', {}, h('img', { src: d.portrait(heroTierOf(level, d)), alt: d.name, draggable: 'false' }), h('span.d-pilot-tag', {}, icon('pad'))),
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
  protected buildShikiBar(heroId: HeroId): void {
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
      h('span.nm', {}, withKey('Điều khiển', 'F')),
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
  protected setShikiFolded(folded: boolean): void {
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

  protected updateShikiBar(sim: DefenseSim): void {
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
      (pb.querySelector('.nm') as HTMLElement).textContent = withKey(piloting ? 'Về Megumi' : 'Điều khiển', 'F');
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
      (b.querySelector('.lbl') as HTMLElement).textContent = ch.active ? withKey('Ngừng', 'G') : slotKey(4, 'G');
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

  protected isTriSkill(heroId: HeroId): boolean {
    return !!triSkillHero(heroId);
  }

  protected triSpec(heroId: HeroId): TriBarSpec {
    if (oneLook(heroId)) return oneLookBar(heroId);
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

  protected buildSkillsBar(heroId: HeroId, level: number, extraEls: Record<string, HTMLElement>): HTMLElement {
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
      const sk1 = mkSkill(spec.ids[0], slotKey(1, 'Q'), () => this.cb.onSkill1?.());
      const sk2 = mkSkill(spec.ids[1], slotKey(2, 'W'), () => this.cb.onSkill2?.());
      const sk3 = mkSkill(spec.ids[2], withKey(heroId === 'diepham' ? 'Thánh' : `${spec.cost3}NL`, 'E'), () => this.cb.onSkill3?.());
      extraEls.sk1 = sk1;
      extraEls.sk2 = sk2;
      extraEls.sk3 = sk3;
      if (heroId === 'megumi') {
        // Trấn Bóng có ở cả hai hàng chiêu: vừa đứng kết ấn vừa điều khiển Mahoraga được (hàng kia ghép ở buildShikiBar).
        extraEls.channel = mkSkill(MEGUMI_CHANNEL.skillId, slotKey(4, 'G'), () => this.cb.onChannel?.());
        extraEls.mChannel = mkSkill(MEGUMI_CHANNEL.skillId, slotKey(4, 'G'), () => this.cb.onChannel?.());
        return h('div.a-skills.d-skills', { 'data-hero': heroId }, sk1, sk2, sk3, extraEls.channel);
      }
      return h('div.a-skills.d-skills', { 'data-hero': heroId }, sk1, sk2, sk3);
    }

    const wk = heroId === 'wukong';
    const cloud = wk ? mkSkill('candau', 'Tự động') : null;
    // Kael: Bách Liệt Quyền phải bấm (Q), Thiên Long W, Long Hóa E. Ngộ Không giữ nguyên.
    const combo = wk ? mkSkill('bienhoa', 'Tự động') : mkSkill('bachliet', slotKey(1, 'Q'), () => this.cb.onCombo?.());
    const ult = wk
      ? mkSkill('phanthan', withKey(`${WUKONG_TUNING.phanthan.cost}NL`, 'Q'), () => this.cb.onUltimate?.())
      : mkSkill('thienlong', withKey(`${SKILL_TUNING.thienlong.cost}NL`, 'W'), () => this.cb.onUltimate?.());
    const tf = mkSkill(wk ? 'dainao' : 'longhoa', wk ? withKey('100NL', 'W') : withKey('Rồng', 'E'), () => this.cb.onTransform?.());
    extraEls.combo = combo;
    extraEls.ult = ult;
    extraEls.tf = tf;
    if (cloud) extraEls.cloud = cloud;
    return h('div.a-skills.d-skills', { 'data-hero': heroId }, cloud, combo, ult, tf);
  }

  protected swapDiephamSkills(saint: boolean): void {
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

  protected swapKaelSkills(dragon: boolean): void {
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

  protected updateSquadStrip(roster: readonly SquadRosterSlot[]): void {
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

  /** Thẻ tướng đang điều khiển: máu, năng lượng, trạng thái, rồi tới hàng chiêu và thanh thức thần. */
  protected updateHeroCard(sim: DefenseSim): void {
    const cm = sim.commander;
    const st = sim.cmdState;
    const card = this.els.cmd;
    if (!card || !cm || !st || !this.leader) return;

    const pct = (v: number, m: number) => `${Math.max(0, Math.min(100, (v / Math.max(1, m)) * 100))}%`;
    const hpBar = this.els.cmdHp;
    (hpBar.querySelector('.fill') as HTMLElement).style.width = cm.alive ? pct(cm.hp, cm.maxHp) : '0%';
    (hpBar.querySelector('.shield') as HTMLElement).style.width = cm.alive ? pct(st.shield, cm.maxHp) : '0%';
    (hpBar.querySelector('.txt') as HTMLElement).textContent = cm.alive
      ? `${formatNumber(cm.hp)}/${formatNumber(cm.maxHp)}`
      : this.downText(sim);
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
    if (sim.isWarDrumActive()) chips.push(h('span.chip.dragon', {}, 'Trống trận +35% tốc'));
    if (oneLook(st.heroId)) {
      const state = {
        now: sim.time,
        level: st.level,
        hits: st.passiveStacks,
        braceUntil: cm.braceUntil,
        lamps: st.lamps,
        stacks: st.pearl,
        grudges: sim.enemies().filter((e) => e.grudgeUntil !== undefined && sim.time < e.grudgeUntil).length,
      };
      for (const c of oneLookChips(st.heroId, state)) chips.push(h(`span.chip.${c.cls}`, {}, c.text));
    }
    if (st.shield > 0 && chips.length < 3) chips.push(h('span.chip.shield', {}, `Khiên ${formatCompact(st.shield)}`));
    if (sim.clones.length && chips.length < 3) chips.push(h('span.chip.dragon', {}, `Phân thân ×${sim.clones.length}`));
    if (st.heroId === 'kael' && st.passiveStacks > 0 && !st.dragon && chips.length < 3) chips.push(h('span.chip.stack', {}, `Huyết ${st.passiveStacks}/15`));
    this.els.cmdStatus.replaceChildren(...chips.slice(0, 3));

    this.updateSkills(sim);
    this.updateShikiBar(sim);
  }

  protected updateSkills(sim: DefenseSim): void {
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
        setCd(this.els.sk1, left, cd1, c.ok, casting ? spec.casting[0] : slotKey(1, 'Q'));
      }
      if (hasSkill(heroId, st.level, id2)) {
        const c = sim.canSkill2();
        const casting = castKind === 'skill2' || castKind === 'saint2';
        const left = casting ? 0 : st.cooldowns.skill2 - sim.time;
        (this.els.sk2 as HTMLButtonElement).disabled = !c.ok;
        const load = heroId === 'vanlong' ? `Ngọc ${st.pearl}` : heroId === 'thanhsuong' ? `Kiếm ${swarmSize(st.pearl)}` : '';
        setCd(this.els.sk2, left, cd2, c.ok, casting ? spec.casting[1] : load ? withKey(load, 'W') : slotKey(2, 'W'));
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
                ? withKey('Về người', 'E')
                : st.energy < DIEPHAM_TUNING.hienhoa.minEnergy
                  ? 'Thiếu NL'
                  : withKey('Thánh', 'E')
              : withKey(`${spec.cost3}NL`, 'E');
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
        setCd(this.els.ult, left, T.phanthan.cooldown, c.ok, withKey(`${T.phanthan.cost}NL`, 'Q'));
      }
      if (hasSkill('wukong', st.level, 'dainao')) {
        const c = sim.canTransform();
        (this.els.tf as HTMLButtonElement).disabled = !c.ok;
        setCd(this.els.tf, 0, 1, c.ok, castKind === 'havoc' ? 'Đại Náo' : withKey(st.energy >= T.dainao.cost ? 'Sẵn sàng' : '100NL', 'W'));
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
      setCd(this.els.combo, left, SKILL_TUNING.bachliet.cooldown, c.ok, inCombo ? 'Đang đánh' : sim.comboQueued() ? 'Chờ áp sát' : slotKey(1, 'Q'));
    }
    if (hasSkill('kael', st.level, 'thienlong')) {
      const c = sim.canUltimate();
      const left = st.cooldowns.ultimate - sim.time;
      (this.els.ult as HTMLButtonElement).disabled = !c.ok;
      const ut = st.dragon ? SKILL_TUNING.longthan : SKILL_TUNING.thienlong;
      setCd(this.els.ult, left, ut.cooldown, c.ok, castKind === 'godfist' ? 'Thi triển' : withKey(`${ut.cost}NL`, 'W'));
    }
    if (hasSkill('kael', st.level, 'longhoa')) {
      const c = sim.canTransform();
      const changing = castKind === 'transform';
      const left = changing ? 0 : st.cooldowns.transform - sim.time;
      (this.els.tf as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.tf, left, SKILL_TUNING.longhoa.toggleCooldown, c.ok, changing ? 'Biến hình' : withKey(st.dragon ? 'Về người' : 'Rồng', 'E'));
      this.els.tf?.classList.toggle('active', st.dragon);
    }
  }

  destroy(): void {
    this.dockObserver?.disconnect();
    this.dockObserver = null;
    document.body.style.removeProperty('--dock-top');
    if (this.closePopoverHandler) {
      document.removeEventListener('click', this.closePopoverHandler);
      this.closePopoverHandler = null;
    }
    this.root.remove();
  }
}
