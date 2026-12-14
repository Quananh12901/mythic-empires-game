import type { BattleResult, BattleSim } from '../../battle/BattleSim';
import { fightSettings, setFightSetting, type FightSpeed } from '../../battle/fightSettings';
import { adventureStage, adventureStageLabel } from '../../config/campaign';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { DIEPHAM_SAINT_SKILLS, DIEPHAM_TUNING } from '../../config/diepham';
import { ROSTER_LABELS, type ArenaRosterId } from '../../config/forest';
import { HEROES, hasSkill, heroTierOf, KAEL_DRAGON_SKILLS, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { towerFloorLabel, towerLevel } from '../../config/tower';
import { VANLONG_TUNING } from '../../config/vanlong';
import { WUKONG_TUNING } from '../../config/wukong';
import type { Resources } from '../../core/types';
import { formatNumber } from '../../utils/format';
import { rewardRow } from '../common';
import { h, icon } from '../dom';

export interface ArenaHudCallbacks {
  onStart: () => void;
  onUltimate: () => void;
  onTransform: () => void;
  onSkill1?: () => void;
  onSkill2?: () => void;
  onSkill3?: () => void;
  onSpeed: (s: FightSpeed) => void;
  onAutoSkill?: (on: boolean) => void;
  onAutoSummon?: (on: boolean) => void;
  onAutoAdvance?: (on: boolean) => void;
  onLeave: () => void;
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
  /** Lãnh thổ: sang ô kế tiếp đang mở khi tự động chinh phạt. */
  onNextTile?: () => void;
}

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const NEXT_SPEED: Record<FightSpeed, FightSpeed> = { 1: 2, 2: 3, 3: 1 };

/** Giao diện DOM của đấu trường (Vượt ải, Tháp thử thách, Lãnh thổ, Luyện tập). */
export class ArenaHud {
  readonly root: HTMLElement;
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
  private own: HTMLElement[] = [];
  private autoTimer: number | null = null;

  constructor(
    parent: HTMLElement,
    private cb: ArenaHudCallbacks,
    level: number,
    private dev: boolean,
    private heroId: HeroId = 'kael',
  ) {
    this.level = level;
    this.realLevel = level;
    this.root = h('div.arena-ui');
    parent.append(this.root);
    this.build();
  }

  setLevel(level: number, testing = false): void {
    this.level = level;
    this.testing = testing;
    this.build();
  }

  setTile(tile: { name: string; level: number } | null): void {
    this.tile = tile;
  }

  setSetup(trial: boolean, roster: ArenaRosterId, tower: number | null = null, campaign: number | null = null): void {
    this.trial = trial;
    this.roster = roster;
    this.tower = tower;
    this.campaign = campaign;
    this.build();
  }

  private has(heroId: HeroId, level: number, id: string): boolean {
    return this.trial || hasSkill(heroId, level, id);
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
      b.title = s.description;
      b.setAttribute('aria-label', s.name);
      b.classList.toggle('saint', saint);
    });
  }

  private dragonShown = false;

  private swapKaelSkills(dragon: boolean): void {
    this.dragonShown = dragon;
    const human = HEROES.kael.skills;
    const pairs: [HTMLElement | undefined, string][] = [
      [this.els.combo, 'bachliet'],
      [this.els.ult, 'thienlong'],
    ];
    for (const [b, id] of pairs) {
      if (!b || b.classList.contains('locked')) continue;
      const s = dragon ? KAEL_DRAGON_SKILLS.find((k) => k.replaces === id)! : human.find((k) => k.id === id)!;
      (b.querySelector('img') as HTMLImageElement).src = s.icon;
      b.title = s.description;
      b.setAttribute('aria-label', s.name);
      b.classList.toggle('dragon', dragon);
    }
  }

  private isTriSkill(): boolean {
    return this.heroId === 'lubu' || this.heroId === 'chucuoi' || this.heroId === 'diepham' || this.heroId === 'vanlong';
  }

  private triSpec(): { ids: [string, string, string]; cds: [number, number, number]; cost3: number; casting: [string, string] } {
    if (this.heroId === 'lubu') {
      return { ids: ['xichtho', 'bavuong', 'mathan'], cds: [LUBU_TUNING.xichtho.cooldown, LUBU_TUNING.bavuong.cooldown, LUBU_TUNING.mathan.cooldown], cost3: LUBU_TUNING.mathan.cost, casting: ['Đang lướt', 'Đang chém'] };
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

  private towerLevelTag(floor: number): HTMLElement {
    return this.recTag(towerLevel(floor));
  }

  private recTag(rec: number): HTMLElement {
    const low = this.level < rec;
    return h(
      low ? 'span.a-rec.warn' : 'span.a-rec',
      { title: low ? `Tướng của bạn thấp hơn cấp đề xuất ${rec - this.level} cấp, trận sẽ khó.` : 'Quái cố định theo cấp đề xuất.' },
      `Cấp đề xuất: ${rec}${low ? ` (tướng cấp ${this.level})` : ''}`,
    );
  }

  private cancelCountdown(): void {
    if (this.autoTimer !== null) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
  }

  private build(): void {
    this.cancelCountdown();
    this.saintShown = false;
    this.dragonShown = false;
    const fs = fightSettings();
    this.speed = fs.speed;
    const def = HEROES[this.heroId];
    const tier = heroTierOf(this.level, def);
    const wk = this.heroId === 'wukong';
    const tri = this.isTriSkill();
    const hp = h('div.a-bar.hp', {}, h('div.fill'), h('div.shield'), h('span.txt'));
    const en = h('div.a-bar.energy', {}, h('div.fill'), h('span.txt'));
    en.hidden = this.heroId === 'kael' && !this.has('kael', this.level, 'thienlong');
    const status = h('div.a-status');
    const card = h(
      'div.a-hero.frame',
      {},
      h('img.a-portrait', { src: def.portrait(tier), alt: def.name, draggable: 'false' }),
      h('div.a-hero-main', {}, h('div.a-hero-name', {}, h('strong', {}, def.name), h('span', {}, `Cấp ${this.level} · ${def.tierNames[tier - 1]}`)), hp, en, status),
    );
    const timer = h('div.a-timer.frame', {}, h('span.t', {}, '1:30'), h('span.e', {}, ''));

    const mkAutoChip = (label: string, key: 'autoSkill' | 'autoSummon' | 'autoAdvance', title: string, onChange?: (on: boolean) => void) => {
      const btn = h('button.a-btn.auto-chip', { type: 'button', class: fs[key] ? 'on' : undefined, title }, label);
      btn.addEventListener('click', () => {
        const next = !btn.classList.contains('on');
        btn.classList.toggle('on', next);
        setFightSetting(key, next);
        if (key === 'autoAdvance' && !next) this.cancelCountdown();
        onChange?.(next);
      });
      return btn;
    };

    const advLabel = this.tower ? 'Tự leo tháp' : this.campaign ? 'Tự vượt ải' : this.tile ? 'Tự chinh phạt' : 'Tự đánh tiếp';
    const autoSkillBtn = mkAutoChip('Tự chiêu', 'autoSkill', 'Tự động cho tướng tung kỹ năng chủ động & biến hình', (on) => this.cb.onAutoSkill?.(on));
    const autoSummonBtn = mkAutoChip('Tự lính', 'autoSummon', 'Tự động triệu hồi lính theo đội hình cân bằng (giữ lại Vàng & Tri thức dự phòng)', (on) => this.cb.onAutoSummon?.(on));
    const autoAdvBtn = mkAutoChip(advLabel, 'autoAdvance', 'Tự động bắt đầu trận và tự tiến sang ải / tầng / ô kế tiếp khi chiến thắng', (on) => this.cb.onAutoAdvance?.(on));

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
    const toggle = (label: string, key: 'sound' | 'shake' | 'reducedFx') => {
      const input = h('input', { type: 'checkbox', checked: fightSettings()[key] }) as HTMLInputElement;
      input.addEventListener('change', () => setFightSetting(key, input.checked));
      return h('label.a-toggle', {}, input, h('span', {}, label));
    };
    opts.append(toggle('Âm thanh', 'sound'), toggle('Rung màn hình', 'shake'), toggle('Giảm hiệu ứng', 'reducedFx'));
    optBtn.addEventListener('click', () => (opts.hidden = !opts.hidden));
    const leave = h('button.a-btn.leave', { type: 'button' }, 'Rời trận');
    leave.addEventListener('click', () => {
      this.cancelCountdown();
      this.cb.onLeave();
    });
    const tools = h('div.a-tools', {}, autoSkillBtn, autoSummonBtn, autoAdvBtn, speedBtn, optBtn, leave, opts);

    const skill = (id: string, label: string, onClick?: () => void) => {
      const s = def.skills.find((k) => k.id === id)!;
      const unlocked = this.has(this.heroId, this.level, id);
      const b = h(
        'button.a-skill',
        { type: 'button', class: unlocked ? undefined : 'locked', disabled: !unlocked || !onClick, title: unlocked ? s.description : `Mở ở cấp ${s.unlockLevel}` },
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
      const sk1 = skill(spec.ids[0], 'Phím 1', () => this.cb.onSkill1?.());
      const sk2 = skill(spec.ids[1], 'Phím 2', () => this.cb.onSkill2?.());
      const sk3 = skill(spec.ids[2], this.heroId === 'diepham' ? 'Biến hình · Phím 3' : `${spec.cost3} NL · Phím 3`, () => (this.cb.onSkill3 ? this.cb.onSkill3() : this.cb.onUltimate()));
      skills = h('div.a-skills', { 'data-hero': this.heroId }, sk1, sk2, sk3);
      extraEls.sk1 = sk1;
      extraEls.sk2 = sk2;
      extraEls.sk3 = sk3;
    } else {
      const cloud = wk ? skill('candau', 'Tự động') : null;
      const combo = skill(wk ? 'bienhoa' : 'bachliet', 'Tự động');
      const ult = wk
        ? skill('phanthan', `${WUKONG_TUNING.phanthan.cost} năng lượng`, () => this.cb.onUltimate())
        : skill('thienlong', `${SKILL_TUNING.thienlong.cost} năng lượng`, () => this.cb.onUltimate());
      const tf = skill(wk ? 'dainao' : 'longhoa', wk ? 'Đầy 100' : 'Hóa rồng', () => this.cb.onTransform());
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
    const isProgressionMode = !!(this.tile || this.tower || this.campaign);
    const setup = h(
      'div.a-setup',
      {},
      this.tile
        ? h('div.a-roster.a-tower', {}, h('span', {}, 'Đánh chiếm'), h('strong', {}, this.tile.name), this.recTag(this.tile.level))
        : this.campaign
        ? h('div.a-roster.a-tower', {}, h('span', {}, 'Chiến dịch vượt ải'), h('strong', {}, adventureStageLabel(this.campaign)), this.recTag(adventureStage(this.campaign).recommendedLevel))
        : this.tower
        ? h('div.a-roster.a-tower', {}, h('span', {}, 'Tháp thử thách'), h('strong', {}, towerFloorLabel(this.tower)), this.towerLevelTag(this.tower))
        : h('label.a-roster', {}, h('span', {}, 'Đối thủ'), rosterSel),
      isProgressionMode ? null : h('label.a-toggle.a-trial', { title: 'Mở mọi kỹ năng và hiệu ứng ở cấp hiện tại, đầy năng lượng. Không đổi tiến trình thật.' }, trialBox, h('span', {}, 'Dùng thử toàn bộ kỹ năng')),
    );
    const deploy = h(
      'div.a-deploy.frame',
      {},
      h('p', {}, `Chạm vào vùng sáng bên trái để chọn chỗ thả ${def.name}, rồi bấm Bắt đầu (hoặc bật ${advLabel}).`),
      setup,
      this.trial ? h('p.a-trial-note', {}, 'Dùng thử: đầy năng lượng, hồi nhanh, gọi lính miễn phí. Trận không lưu gì.') : null,
      this.dev
        ? h(
            'label.a-test',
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
      h('div.a-deploy-actions', {}, h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về làng'), h('button.btn.btn-gold', { type: 'button', onclick: () => this.cb.onStart() }, 'Bắt đầu')),
    );
    const result = h('div.a-result');
    result.hidden = true;

    this.own.forEach((el) => el.remove());
    this.own = [h('div.a-top', {}, card, timer, tools), skills, deploy, result];
    this.root.prepend(...this.own);
    this.els = { hp, en, status, timer, deploy, result, skills, tools, card, autoAdvBtn, ...extraEls };
    this.setPhase('deploy');
  }

  setPhase(phase: 'deploy' | 'fight' | 'result'): void {
    this.root.dataset.phase = phase;
    this.els.deploy.hidden = phase !== 'deploy';
    this.els.result.hidden = phase !== 'result';
  }

  update(sim: BattleSim): void {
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
    this.els.status.replaceChildren(...chips);
    if (hero.dragon !== this.dragonShown) this.swapKaelSkills(hero.dragon);

    const alive = sim.enemies().filter((e) => e.alive).length;
    (this.els.timer.querySelector('.t') as HTMLElement).textContent = fmtTime(sim.timeLimit - sim.time);
    (this.els.timer.querySelector('.e') as HTMLElement).textContent = `Còn ${alive} đối thủ`;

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
      setCd(this.els.combo, left, SKILL_TUNING.bachliet.cooldown, !inCombo && left <= 0, inCombo ? 'Đang đánh' : 'Tự động');
    }
    if (this.has('kael', hero.level, 'thienlong')) {
      const c = sim.canUltimate();
      const left = hero.cooldowns.ultimate - sim.time;
      (this.els.ult as HTMLButtonElement).disabled = !c.ok;
      const ut = hero.dragon ? SKILL_TUNING.longthan : SKILL_TUNING.thienlong;
      setCd(this.els.ult, left, ut.cooldown, c.ok, hero.action?.kind === 'dragonGodFist' ? 'Đang thi triển' : left > 0 ? 'Hồi chiêu' : `${ut.cost} năng lượng`);
    }
    if (this.has('kael', hero.level, 'longhoa')) {
      const c = sim.canTransform();
      const changing = hero.action?.kind === 'transform';
      const left = changing ? 0 : hero.cooldowns.dragon - sim.time;
      (this.els.tf as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.tf, left, SKILL_TUNING.longhoa.toggleCooldown, c.ok, changing ? 'Đang biến hình' : hero.dragon ? 'Trở về người' : 'Hóa rồng');
      this.els.tf.classList.toggle('active', hero.dragon);
    }
  }

  private updateTriSkill(sim: BattleSim): void {
    const hero = sim.hero;
    const chips: HTMLElement[] = [];
    if (hero.shield > 0) chips.push(h('span.chip.shield', {}, `Chiến Thần Giáp ${formatNumber(hero.shield)}`));
    if (sim.time < hero.hasteUntil) chips.push(h('span.chip.shield', {}, 'Nguyệt Ảnh +40% tốc chạy'));
    if (sim.isMoonDomainActive()) {
      const sec = Math.max(1, Math.ceil((sim.moonDomainUntil - sim.time) / 1000));
      chips.push(h('span.chip.dragon', {}, `Lãnh Địa Mặt Trăng · ${sec}s`));
    }
    const foes = sim.enemies().filter((e) => e.alive);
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
    this.els.status.replaceChildren(...chips);

    (this.els.timer.querySelector('.t') as HTMLElement).textContent = fmtTime(sim.timeLimit - sim.time);
    (this.els.timer.querySelector('.e') as HTMLElement).textContent = `Còn ${foes.length} đối thủ`;

    const setCd = (btn: HTMLElement, left: number, total: number, ready: boolean, label: string) => {
      const cd = btn.querySelector('.cd') as HTMLElement;
      cd.style.setProperty('--p', total > 0 && left > 0 ? String(Math.min(1, left / total)) : '0');
      cd.textContent = left > 0 ? String(Math.ceil(left / 1000)) : '';
      btn.classList.toggle('ready', ready);
      (btn.querySelector('.lbl') as HTMLElement).textContent = label;
    };

    const act = hero.action?.kind;
    if (this.heroId === 'diepham' && sim.isSaint() !== this.saintShown) this.swapDiephamSkills(sim.isSaint());
    const spec = this.triSpec();
    const [id1, id2, id3] = spec.ids;
    const [cd1, cd2, cd3] = spec.cds;
    const cost3 = spec.cost3;
    if (this.els.sk1 && this.has(this.heroId, hero.level, id1)) {
      const c = sim.canSkill1();
      const casting = act === 'lubuSkill1' || act === 'chucuoiSkill1' || act === 'diephamSkill1' || act === 'diephamStomp' || act === 'vanlongSkill1';
      const left = casting ? 0 : hero.cooldowns.skill1 - sim.time;
      (this.els.sk1 as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.sk1, left, cd1, c.ok, casting ? spec.casting[0] : left > 0 ? 'Hồi chiêu' : 'Phím 1');
    }

    if (this.els.sk2 && this.has(this.heroId, hero.level, id2)) {
      const c = sim.canSkill2();
      const casting = act === 'lubuSkill2' || act === 'chucuoiSkill2' || act === 'diephamSkill2' || act === 'diephamFists' || act === 'vanlongSkill2';
      const left = casting ? 0 : hero.cooldowns.skill2 - sim.time;
      (this.els.sk2 as HTMLButtonElement).disabled = !c.ok;
      const pearl = this.heroId === 'vanlong' ? sim.pearlStacks() : -1;
      setCd(this.els.sk2, left, cd2, c.ok, casting ? spec.casting[1] : left > 0 ? 'Hồi chiêu' : pearl >= 0 ? `${pearl} ngọc · Phím 2` : 'Phím 2');
    }

    if (this.els.sk3 && this.has(this.heroId, hero.level, id3)) {
      const c = sim.canSkill3();
      const casting = act === 'lubuSkill3' || act === 'chucuoiSkill3' || act === 'diephamSkill3' || act === 'diephamRevert' || act === 'vanlongSkill3';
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
                ? 'Về người · Phím 3'
                : hero.energy < DIEPHAM_TUNING.hienhoa.minEnergy
                  ? 'Hết năng lượng'
                  : 'Biến hình · Phím 3'
              : `${cost3} NL · Phím 3`;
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
    this.els.status.replaceChildren(...chips);
    const alive = sim.enemies().filter((e) => e.alive).length;
    (this.els.timer.querySelector('.t') as HTMLElement).textContent = fmtTime(sim.timeLimit - sim.time);
    (this.els.timer.querySelector('.e') as HTMLElement).textContent = `Còn ${alive} đối thủ`;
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
      tower?: number | null;
      canClimb?: boolean;
      campaign?: number | null;
      canNextStage?: boolean;
      campaignReward?: { firstClear: boolean; resources?: Partial<Resources>; xp?: number; heroXp?: number } | null;
      tile?: string | null;
      nextTileLabel?: string | null;
    } = {},
  ): void {
    this.cancelCountdown();
    const name = HEROES[this.heroId].name;
    const win = r.outcome === 'victory';
    const title = win ? 'Chiến thắng' : r.outcome === 'timeout' ? 'Hết giờ' : r.outcome === 'aborted' ? 'Đã rời trận' : 'Thất bại';
    const note =
      win
        ? `${name} đã hạ mọi đối thủ.`
        : r.outcome === 'timeout'
          ? 'Chưa hạ hết đối thủ trong 90 giây.'
          : r.outcome === 'aborted'
            ? 'Trận đã dừng giữa chừng.'
            : `${name} đã gục. Nâng cấp tướng ở Đại sảnh rồi thử lại.`;
    const stat = (k: string, v: string) => h('div.r-stat', {}, h('span', {}, k), h('strong', {}, v));

    // Thua trận thì tự tắt chuỗi Tự vượt ải / Tự leo tháp để không đâm đầu lặp lại khi chưa đủ sức.
    if (!win && fightSettings().autoAdvance) {
      setFightSetting('autoAdvance', false);
      this.els.autoAdvBtn?.classList.remove('on');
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

    const rw = opts.campaignReward;
    const rewardBlock = rw
      ? h(
          'div.d-reward',
          {},
          h('span', {}, rw.firstClear ? `Thưởng lần đầu vượt Ải ${opts.campaign}: +${rw.xp ?? 0} XP, +${rw.heroXp ?? 0} XP tướng` : `Thưởng cày lại Ải ${opts.campaign}: +${rw.heroXp ?? 0} XP tướng`),
          rw.resources ? rewardRow(rw.resources) : null,
        )
      : null;

    this.els.result.replaceChildren(
      h(
        'div.a-result-card.frame',
        { class: r.outcome },
        h('h2', {}, title),
        h('p', {}, note),
        h(
          'div.r-stats',
          {},
          stat('Thời gian', fmtTime(r.time)),
          stat('Sát thương gây ra', formatNumber(Math.round(r.damage))),
          stat('Số đòn trúng', formatNumber(r.hits)),
          this.heroId === 'kael' && this.has('kael', this.level, 'bachliet') ? stat('Chuỗi combo dài nhất', `${r.maxComboHits}/13`) : null,
          stat('Đối thủ bị hạ', String(r.enemiesDefeated)),
        ),
        rewardBlock,
        h(
          'p.r-note',
          {},
          this.trial
            ? 'Chế độ dùng thử không đổi tiến trình thật.'
            : opts.tile
              ? win
                ? `Đã chiếm ${opts.tile}. Ô bắt đầu sản xuất tài nguyên về thành.`
                : `Chưa chiếm được ${opts.tile}. Nâng cấp tướng hoặc gọi thêm lính rồi thử lại.`
              : opts.campaign
              ? win
                ? `Đã hoàn thành Ải ${opts.campaign}.`
                : `Chưa vượt được Ải ${opts.campaign}. Nâng cấp tướng hoặc gọi thêm lính rồi thử lại.`
              : opts.tower
              ? win
                ? `Đã qua tầng ${opts.tower}.`
                : `Chưa qua tầng ${opts.tower}. Nâng cấp tướng hoặc gọi thêm lính rồi thử lại.`
              : 'Trận tập luyện không đổi dữ liệu vương quốc.',
        ),
        autoBanner,
        h(
          'div.r-actions',
          {},
          h('button.btn.btn-ghost', { type: 'button', onclick: () => (this.cancelCountdown(), this.cb.onLeave()) }, 'Về làng'),
          h('button.btn', { type: 'button', class: nextAction ? 'btn-ghost' : 'btn-gold', onclick: () => (this.cancelCountdown(), this.cb.onReplay()) }, opts.tile ? 'Đánh lại ô' : opts.campaign ? 'Đánh lại ải' : opts.tower ? 'Đánh lại tầng' : 'Chơi lại'),
          nextAction ? h('button.btn.btn-gold', { type: 'button', onclick: () => (this.cancelCountdown(), nextAction!()) }, nextLabel) : null,
        ),
      ),
    );
    this.setPhase('result');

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
            this.els.autoAdvBtn?.classList.remove('on');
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

  destroy(): void {
    this.cancelCountdown();
    this.root.remove();
  }
}
