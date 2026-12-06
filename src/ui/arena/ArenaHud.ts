import type { BattleResult, BattleSim } from '../../battle/BattleSim';
import { fightSettings, setFightSetting } from '../../battle/fightSettings';
import { HEROES, hasSkill, heroTierOf, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { WUKONG_TUNING } from '../../config/wukong';
import { ROSTER_LABELS, type ArenaRosterId } from '../../config/forest';
import { formatNumber } from '../../utils/format';
import { h, icon } from '../dom';

export interface ArenaHudCallbacks {
  onStart: () => void;
  onUltimate: () => void;
  onTransform: () => void;
  onSpeed: (s: 1 | 2) => void;
  onLeave: () => void;
  onReplay: () => void;
  /** Chỉ có trong ?dev: chọn cấp thử (không lưu). */
  onTestLevel?: (level: number | null) => void;
  /** Chọn đội hình đối thủ. */
  onRoster?: (id: ArenaRosterId) => void;
  /** Bật hoặc tắt chế độ dùng thử toàn bộ kỹ năng. */
  onTrial?: (on: boolean) => void;
}

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Giao diện DOM của đấu trường. Đọc trạng thái mô phỏng mỗi khung, không tự giữ số liệu trận. */
export class ArenaHud {
  readonly root: HTMLElement;
  private els: Record<string, HTMLElement> = {};
  private speed: 1 | 2 = 1;
  private level = 1;
  private trial = false;
  private roster: ArenaRosterId = 'training';
  /** Các phần tử do HUD dựng, để dựng lại mà không đụng phần tử khác trong root. */
  private own: HTMLElement[] = [];

  constructor(
    parent: HTMLElement,
    private cb: ArenaHudCallbacks,
    level: number,
    private dev: boolean,
    private heroId: HeroId = 'kael',
  ) {
    this.level = level;
    this.root = h('div.arena-ui');
    parent.append(this.root);
    this.build();
  }

  setLevel(level: number): void {
    this.level = level;
    this.build();
  }

  /** Chế độ dùng thử và đội hình: dựng lại giao diện để nút kỹ năng mở khoá theo. */
  setSetup(trial: boolean, roster: ArenaRosterId): void {
    this.trial = trial;
    this.roster = roster;
    this.build();
  }

  /** Kỹ năng đã mở chưa; chế độ dùng thử mở tất cả. */
  private has(heroId: HeroId, level: number, id: string): boolean {
    return this.trial || hasSkill(heroId, level, id);
  }

  private build(): void {
    const def = HEROES[this.heroId];
    const tier = heroTierOf(this.level, def);
    const wk = this.heroId === 'wukong';
    const hp = h('div.a-bar.hp', {}, h('div.fill'), h('div.shield'), h('span.txt'));
    const en = h('div.a-bar.energy', {}, h('div.fill'), h('span.txt'));
    const status = h('div.a-status');
    const card = h(
      'div.a-hero.frame',
      {},
      h('img.a-portrait', { src: def.portrait(tier), alt: def.name, draggable: 'false' }),
      h('div.a-hero-main', {}, h('div.a-hero-name', {}, h('strong', {}, def.name), h('span', {}, `Cấp ${this.level} · ${def.tierNames[tier - 1]}`)), hp, en, status),
    );
    const timer = h('div.a-timer.frame', {}, h('span.t', {}, '1:30'), h('span.e', {}, ''));

    const speedBtn = h('button.a-btn.speed', { type: 'button', title: 'Đổi tốc độ trận', 'aria-label': 'Đổi tốc độ trận' }, 'x1');
    speedBtn.addEventListener('click', () => {
      this.speed = this.speed === 1 ? 2 : 1;
      speedBtn.textContent = `x${this.speed}`;
      speedBtn.classList.toggle('on', this.speed === 2);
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
    leave.addEventListener('click', () => this.cb.onLeave());
    const tools = h('div.a-tools', {}, speedBtn, optBtn, leave, opts);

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
    // Kael: Bách Liệt Quyền tự động, Thiên Long Phá Giới, Long Hóa.
    // Ngộ Không: Cân Đẩu Vân và Thất Thập Nhị Biến tự động, Phân Thân Thuật, Đại Náo Thiên Cung.
    const cloud = wk ? skill('candau', 'Tự động') : null;
    const combo = skill(wk ? 'bienhoa' : 'bachliet', 'Tự động');
    const ult = wk
      ? skill('phanthan', `${WUKONG_TUNING.phanthan.cost} năng lượng`, () => this.cb.onUltimate())
      : skill('thienlong', `${SKILL_TUNING.thienlong.cost} năng lượng`, () => this.cb.onUltimate());
    const tf = skill(wk ? 'dainao' : 'longhoa', wk ? 'Đầy 100' : 'Hóa rồng', () => this.cb.onTransform());
    const skills = h('div.a-skills', { 'data-hero': this.heroId }, cloud, combo, ult, tf);

    const rosterSel = h(
      'select',
      { 'aria-label': 'Đối thủ' },
      ...(Object.keys(ROSTER_LABELS) as ArenaRosterId[]).map((id) => h('option', { value: id, selected: id === this.roster }, ROSTER_LABELS[id])),
    ) as HTMLSelectElement;
    rosterSel.addEventListener('change', () => this.cb.onRoster?.(rosterSel.value as ArenaRosterId));
    const trialBox = h('input', { type: 'checkbox', checked: this.trial }) as HTMLInputElement;
    trialBox.addEventListener('change', () => this.cb.onTrial?.(trialBox.checked));
    const setup = h(
      'div.a-setup',
      {},
      h('label.a-roster', {}, h('span', {}, 'Đối thủ'), rosterSel),
      h('label.a-toggle.a-trial', { title: 'Mở mọi kỹ năng và hiệu ứng ở cấp hiện tại, đầy năng lượng. Không đổi tiến trình thật.' }, trialBox, h('span', {}, 'Dùng thử toàn bộ kỹ năng')),
    );
    const deploy = h(
      'div.a-deploy.frame',
      {},
      h('p', {}, `Chạm vào vùng sáng bên trái để chọn chỗ thả ${def.name}, rồi bấm Bắt đầu.`),
      setup,
      this.trial ? h('p.a-trial-note', {}, 'Dùng thử: đầy năng lượng, hồi nhanh, gọi lính miễn phí. Trận không lưu gì.') : null,
      this.dev
        ? h(
            'label.a-test',
            {},
            h('span', {}, 'Cấp thử (không lưu)'),
            (() => {
              const sel = h('select', {}, h('option', { value: '' }, `Cấp thật (${this.level})`), ...[10, 21, 41, 61, 81, 100].map((l) => h('option', { value: String(l) }, `Cấp ${l}`))) as HTMLSelectElement;
              sel.addEventListener('change', () => this.cb.onTestLevel?.(sel.value ? Number(sel.value) : null));
              return sel;
            })(),
          )
        : null,
      h('div.a-deploy-actions', {}, h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về làng'), h('button.btn.btn-gold', { type: 'button', onclick: () => this.cb.onStart() }, 'Bắt đầu')),
    );
    const result = h('div.a-result');
    result.hidden = true;

    // Chỉ thay phần của HUD; bảng Triệu hồi và các phần khác gắn vào root được giữ nguyên.
    this.own.forEach((el) => el.remove());
    this.own = [h('div.a-top', {}, card, timer, tools), skills, deploy, result];
    this.root.prepend(...this.own);
    this.els = { hp, en, status, timer, combo, ult, tf, deploy, result, skills, tools, card };
    if (cloud) this.els.cloud = cloud;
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

    if (this.heroId === 'wukong') {
      this.updateWukong(sim);
      return;
    }
    const chips: HTMLElement[] = [];
    if (hero.shield > 0) chips.push(h('span.chip.shield', {}, `Khiên ${formatNumber(hero.shield)}`));
    if (hero.passiveStacks > 0) chips.push(h('span.chip.stack', {}, `Huyết mạch ${hero.passiveStacks}/${SKILL_TUNING.huyetmach.maxStacks}`));
    if (hero.dragon) chips.push(h('span.chip.dragon', {}, 'Long Hóa đang bật'));
    this.els.status.replaceChildren(...chips);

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
      const inCombo = hero.action?.kind === 'combo';
      const left = inCombo ? 0 : hero.cooldowns.combo - sim.time;
      setCd(this.els.combo, left, SKILL_TUNING.bachliet.cooldown, !inCombo && left <= 0, inCombo ? 'Đang ra đòn' : 'Tự động');
    }
    if (this.has('kael', hero.level, 'thienlong')) {
      const c = sim.canUltimate();
      const left = hero.cooldowns.ultimate - sim.time;
      (this.els.ult as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.ult, left, SKILL_TUNING.thienlong.cooldown, c.ok, left > 0 ? 'Hồi chiêu' : `${SKILL_TUNING.thienlong.cost} năng lượng`);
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

  /** Phần riêng của Ngộ Không: hồi chiêu Cân Đẩu Vân, Thất Thập Nhị Biến, phân thân, né đòn. */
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

  showResult(r: BattleResult): void {
    const name = HEROES[this.heroId].name;
    const title = r.outcome === 'victory' ? 'Chiến thắng' : r.outcome === 'timeout' ? 'Hết giờ' : r.outcome === 'aborted' ? 'Đã rời trận' : 'Thất bại';
    const note =
      r.outcome === 'victory'
        ? `${name} đã hạ mọi đối thủ.`
        : r.outcome === 'timeout'
          ? 'Chưa hạ hết đối thủ trong 90 giây.'
          : r.outcome === 'aborted'
            ? 'Trận đã dừng giữa chừng.'
            : `${name} đã gục. Nâng cấp tướng ở Đại sảnh rồi thử lại.`;
    const stat = (k: string, v: string) => h('div.r-stat', {}, h('span', {}, k), h('strong', {}, v));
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
          this.heroId === 'kael' ? stat('Chuỗi combo dài nhất', `${r.maxComboHits}/13`) : null,
          stat('Đối thủ bị hạ', String(r.enemiesDefeated)),
        ),
        h('p.r-note', {}, this.trial ? 'Chế độ dùng thử không đổi tiến trình thật.' : 'Trận tập luyện không đổi dữ liệu vương quốc.'),
        h('div.r-actions', {}, h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về làng'), h('button.btn.btn-gold', { type: 'button', onclick: () => this.cb.onReplay() }, 'Chơi lại')),
      ),
    );
    this.setPhase('result');
  }

  destroy(): void {
    this.root.remove();
  }
}
