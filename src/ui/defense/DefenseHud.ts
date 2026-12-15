import type { DefenseResult, DefenseSim } from '../../battle/DefenseSim';
import { fightSettings, setFightSetting, type FightSpeed } from '../../battle/fightSettings';
import { CHUCUOI_TUNING } from '../../config/chucuoi';
import { CIVS, type CivId } from '../../config/civilizations';
import { CIV_SIEGE_FORTS, civFrontTitle, civSiegeFortress } from '../../config/siegeCivs';
import {
  COMMANDER,
  DEFENSE_WAVES,
  SIEGE_MAX_STAGE,
  siegeFortress,
  warOrdersForMode,
  type DefenseMode,
  type WarOrderSlot,
} from '../../config/defense';
import { DIEPHAM_SAINT_SKILLS, DIEPHAM_TUNING } from '../../config/diepham';
import { HEROES, hasSkill, heroTierOf, KAEL_DRAGON_SKILLS, SKILL_TUNING, type HeroId } from '../../config/heroes';
import { LUBU_TUNING } from '../../config/lubu';
import { VANLONG_TUNING } from '../../config/vanlong';
import { WUKONG_TUNING } from '../../config/wukong';
import type { Resources } from '../../core/types';
import { formatNumber } from '../../utils/format';
import { rewardRow } from '../common';
import { h, icon } from '../dom';

/** Thông tin trận công thành cho giao diện. */
export interface LaneHudInfo {
  /** Tên trận, ví dụ tên ô đất. */
  name: string;
  /** Tên phe địch. */
  foe: string;
  level: number;
}

export interface DefenseHudCallbacks {
  onStart: () => void;
  onSpeed: (s: FightSpeed) => void;
  onAutoSkill: (on: boolean) => void;
  onAutoSummon: (on: boolean) => void;
  onAutoAdvance: (on: boolean) => void;
  onSkill1?: () => void;
  onSkill2?: () => void;
  onSkill3?: () => void;
  onUltimate?: () => void;
  onTransform?: () => void;
  onWarOrder?: (slot: WarOrderSlot) => void;
  onLeave: () => void;
  onReplay: () => void;
  /** Chơi màn khác (chọn màn hoặc sang màn kế tiếp sau khi thắng). */
  onStage: (stage: number) => void;
}

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const NEXT_SPEED: Record<FightSpeed, FightSpeed> = { 1: 2, 2: 3, 3: 1 };

export interface DefenseRewardSummary {
  label: string;
  resources: Partial<Resources>;
  xp?: number;
  heroXp?: number;
}

/** Giao diện DOM của màn Bảo vệ thành / Tử thủ vô tận / Công thành chiến: kỹ năng tướng Q/W/E, Quân lệnh R/T/Y, tự động chiêu/lính/qua màn. */
export class DefenseHud {
  readonly root: HTMLElement;
  private els: Record<string, HTMLElement> = {};
  private orderBtns: HTMLElement[] = [];
  private speed: FightSpeed = fightSettings().speed;
  private autoSkill = fightSettings().autoSkill;
  private autoSummon = fightSettings().autoSummon;
  private autoAdvance = fightSettings().autoAdvance;
  private waves = DEFENSE_WAVES;
  private saintShown = false;
  private dragonShown = false;
  private autoTimer: number | null = null;

  constructor(
    parent: HTMLElement,
    private cb: DefenseHudCallbacks,
    stage: number,
    private maxStage: number,
    castleLevel: number,
    private leader: { heroId: HeroId; level: number } | null = null,
    /** Trận giữ ô bị phản công: tên ô, số đợt. Thua hoặc rút lui là mất ô. */
    private hold: { tileName: string; waves: number } | null = null,
    private mode: DefenseMode = 'defense',
    private bestRecord = 0,
    /** Công thành vào nền văn minh này (5 pháo đài); null là 15 Pháo Đài Hắc Ám. */
    private foeCiv: CivId | null = null,
    /** Công thành: không có đợt quái, thắng khi phá được nhà chính địch ở bên phải. */
    private lane: LaneHudInfo | null = null,
  ) {
    this.waves = hold?.waves ?? DEFENSE_WAVES;
    this.root = h('div.arena-ui.defense-ui', { 'data-mode': mode });
    parent.append(this.root);

    const hp = h('div.a-bar.hp', {}, h('div.fill'), h('span.txt'));
    const modeSub = hold
      ? `Giữ ô · Màn ${stage}`
      : lane
        ? `Cấp ${castleLevel}`
        : mode === 'siege'
        ? `Cấp ${castleLevel} · Công Thành ${stage}/${this.siegeMax}`
        : mode === 'endless'
          ? `Cấp ${castleLevel} · Kỷ lục ${bestRecord} đợt`
          : `Cấp ${castleLevel} · Màn ${stage}`;
    const card = h(
      'div.d-castle.frame',
      {},
      h('div.d-castle-name', {}, h('strong', {}, 'Thành chính'), h('span', {}, modeSub)),
      hp,
    );

    const foeHp = h('div.a-bar.hp.d-foe-hp', {}, h('div.fill'), h('span.txt'));
    const foeCard = lane
      ? h('div.d-castle.d-foe.frame', {}, h('div.d-castle-name', {}, h('strong', {}, 'Thành địch'), h('span', {}, `${lane.foe} · Cấp ${lane.level}`)), foeHp)
      : null;
    const waveInit =
      mode === 'siege'
        ? `Công thành · ${this.fortress(stage).name}`
        : mode === 'endless'
          ? 'Tử Thủ · Đợt 0 (Vô Tận)'
          : `Đợt 0/${this.waves}`;
    const wave = h('div.a-timer.frame.d-wave', {}, h('span.t', {}, waveInit), h('span.e', {}, ''));

    // Thẻ Pháo Đài Địch & Trụ Hộ Thành (chỉ hiển thị trong Công Thành Chiến)
    let enemyCard: HTMLElement | null = null;
    const extraTopEls: Record<string, HTMLElement> = {};
    if (mode === 'siege') {
      const fDef = this.fortress(stage);
      const eHp = h('div.a-bar.hp.d-enemy-hp', {}, h('div.fill'), h('span.txt'));
      const bTag = h('div.d-bastion-tag', {}, '🛡️ Trụ Hộ Thành đang che chắn (-65% ST)');
      enemyCard = h(
        'div.d-castle.d-enemy-castle.frame',
        {},
        h('div.d-castle-name', {}, h('strong', {}, fDef.name), h('span', {}, `Đề xuất Cấp ${fDef.recommendedLevel}+`)),
        eHp,
        bTag,
      );
      extraTopEls.enemyHp = eHp;
      extraTopEls.bastionTag = bTag;
    }

    const mkAutoBtn = (label: string, title: string, active: boolean, onToggle: (next: boolean) => void) => {
      const btn = h('button.a-btn.auto-chip', { type: 'button', class: active ? 'on' : undefined, title }, label);
      btn.addEventListener('click', () => {
        const next = !btn.classList.contains('on');
        btn.classList.toggle('on', next);
        onToggle(next);
      });
      return btn;
    };

    const autoSkillBtn = mkAutoBtn('Tự chiêu', 'Tự động cho tướng thống lĩnh tung kỹ năng & biến hình', this.autoSkill, (on) => {
      this.autoSkill = on;
      setFightSetting('autoSkill', on);
      this.cb.onAutoSkill(on);
    });
    const autoSummonBtn = mkAutoBtn('Tự lính', 'Tự động triệu hồi đội hình quân đoàn cân bằng (giữ lại Tri thức dự phòng)', this.autoSummon, (on) => {
      this.autoSummon = on;
      setFightSetting('autoSummon', on);
      this.cb.onAutoSummon(on);
    });
    const autoAdvLabel = mode === 'siege' ? 'Tự công tiếp' : mode === 'endless' ? 'Tự tái đấu' : 'Tự qua màn';
    const autoAdvBtn = hold || lane
      ? null
      : mkAutoBtn(autoAdvLabel, 'Tự động bắt đầu trận và tự chuyển sang pháo đài/màn kế tiếp khi thắng', this.autoAdvance, (on) => {
          this.autoAdvance = on;
          setFightSetting('autoAdvance', on);
          this.cancelCountdown();
          this.cb.onAutoAdvance(on);
        });

    const speedBtn = h('button.a-btn.speed', { type: 'button', class: this.speed > 1 ? 'on' : undefined, title: 'Đổi tốc độ trận (x1 / x2 / x3)', 'aria-label': 'Đổi tốc độ trận' }, `x${this.speed}`);
    speedBtn.addEventListener('click', () => {
      this.speed = NEXT_SPEED[this.speed];
      speedBtn.textContent = `x${this.speed}`;
      speedBtn.classList.toggle('on', this.speed > 1);
      setFightSetting('speed', this.speed);
      this.cb.onSpeed(this.speed);
    });

    const leave = h(
      'button.a-btn.leave',
      { type: 'button', title: hold ? 'Rút lui giữa trận coi như thua, ô sẽ mất' : lane ? 'Rút lui giữa trận coi như thua' : undefined },
      hold || lane ? 'Rút lui' : 'Rời trận',
    );
    leave.addEventListener('click', () => {
      this.cancelCountdown();
      this.cb.onLeave();
    });
    const tools = h('div.a-tools', {}, autoSkillBtn, autoSummonBtn, autoAdvBtn, speedBtn, leave);

    // Thẻ tướng thống lĩnh kèm thanh máu, khiên, năng lượng và trạng thái
    let cmd: HTMLElement | null = null;
    let skillsBar: HTMLElement | null = null;
    const extraEls: Record<string, HTMLElement> = {};
    if (leader) {
      const d = HEROES[leader.heroId];
      const civ = CIVS[d.civ];
      const cmdHp = h('div.a-bar.hp.d-cmd-hp', {}, h('div.fill'), h('div.shield'), h('span.txt'));
      const cmdEn = h('div.a-bar.energy.d-cmd-en', {}, h('div.fill'), h('span.txt'));
      cmdEn.hidden = leader.heroId === 'kael' && !hasSkill('kael', leader.level, 'thienlong');
      const cmdStatus = h('div.a-status.d-cmd-status');
      cmd = h(
        'div.d-cmd.frame',
        { style: `--civ:${civ.color}`, title: `Lính đứng gần ${d.name} tăng ${Math.round(COMMANDER.auraAtk * 100)}% công. Dùng phím Q/W/E hoặc Tự chiêu để tung kỹ năng tướng.` },
        h('img', { src: d.portrait(heroTierOf(leader.level, d)), alt: '', draggable: 'false' }),
        h(
          'div.d-cmd-body',
          {},
          h('div.d-cmd-name', {}, h('strong', {}, d.name), h('span', {}, `Thống lĩnh · Cấp ${leader.level}`)),
          cmdHp,
          cmdEn,
          cmdStatus,
        ),
      );
      extraEls.cmd = cmd;
      extraEls.cmdHp = cmdHp;
      extraEls.cmdEn = cmdEn;
      extraEls.cmdStatus = cmdStatus;

      skillsBar = this.buildSkillsBar(leader.heroId, leader.level, extraEls);
    }

    const ordersBar = this.buildOrdersBar();

    const stagePicker =
      !hold && !lane && mode !== 'endless' && maxStage > 1
        ? h(
            'label.a-roster',
            {},
            h('span', {}, mode === 'siege' ? 'Chọn pháo đài' : 'Chọn màn'),
            (() => {
              const sel = h(
                'select',
                { 'aria-label': mode === 'siege' ? 'Chọn pháo đài công thành' : 'Chọn màn bảo vệ thành' },
                ...Array.from({ length: maxStage }, (_, idx) => {
                  const s = idx + 1;
                  const label =
                    mode === 'siege'
                      ? `${s}. ${this.fortress(s).name}${s <= bestRecord ? ' (Đã phá)' : ' (Mới)'}`
                      : s < maxStage
                        ? `Màn ${s} (Đã qua)`
                        : `Màn ${s} (Mới)`;
                  return h('option', { value: String(s), selected: s === stage }, label);
                }),
              ) as HTMLSelectElement;
              sel.addEventListener('change', () => this.cb.onStage(Number(sel.value)));
              return sel;
            })(),
          )
        : null;

    const deployIntro =
      mode === 'siege'
        ? `${this.foeCiv ? `${civFrontTitle(this.foeCiv)} · ` : ''}${this.fortress(stage).name} (đề xuất cấp ${this.fortress(stage).recommendedLevel}+). ${this.fortress(stage).lore} Phá Trụ Hộ Thành giữa sân để gỡ khiên giảm 65% sát thương của thành địch, rồi đánh sập cổng. Quân lệnh: Xe Công Thành (R), Mưa Hỏa Tiễn (T), Trống Trận (Y).`
        : mode === 'endless'
          ? `Huyết Chiến Tử Thủ (Vô Tận) · Kỷ lục hiện tại: ${bestRecord} đợt. Quái khởi đầu ngay từ ngưỡng Endgame, kèm Đột biến mỗi đợt và Đại Ma Thần công thành mỗi 5 đợt! Dùng Gia Cố Thành (R), Mưa Hỏa Tiễn (T) và Trống Trận (Y) để trụ vững lâu nhất.`
          : `${hold ? `Địch đang tấn công ${hold.tileName}. Chặn đủ ${this.waves} đợt để giữ ô; thua hoặc rút lui là mất ô. ` : ''}Màn ${stage}. Quái kéo tới theo ${this.waves} đợt từ bên phải. Gọi lính phím 1–4, kỹ năng tướng phím Q/W/E, Quân lệnh phím R/T/Y.`;

    const deploy = h(
      'div.a-deploy.frame',
      {},
      lane
        ? h(
            'div.s-intro',
            {},
            h('p', {}, h('strong', {}, `Công thành ${lane.name}. `), `Phá nhà chính của ${lane.foe} ở cuối đường bên phải để thắng. Mất Thành chính là thua. Trận không giới hạn thời gian.`),
            h(
              'ul',
              {},
              h('li', {}, 'Thợ mỏ tự đào vàng. Thuê thêm thợ (phím M) để có nhiều vàng hơn.'),
              h('li', {}, 'Dùng vàng mua lính (phím 1–4).'),
              h('li', {}, 'Ra lệnh cho cả quân: Phòng thủ (Z), Giữ vị trí (X), Tấn công (C).'),
              h('li', {}, 'Tự dẫn tướng bằng phím A/D, mũi tên hoặc nút ◀ ▶. Kỹ năng tướng phím Q/W/E.'),
            ),
          )
        : h('p', {}, deployIntro),
      stagePicker,
      leader
        ? h('p.a-trial-note', {}, `${HEROES[leader.heroId].name} dẫn đầu đội hình 5 tướng cùng quân đoàn xuất trận, tăng ${Math.round(COMMANDER.auraAtk * 100)}% công cho lính xung quanh.`)
        : h('p.a-trial-note', {}, 'Chưa xếp tướng vào đội hình ở Đại sảnh anh hùng nên trận này chỉ có quân đoàn.'),
      h(
        'div.a-deploy-actions',
        {},
        h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về làng'),
        h('button.btn.btn-gold', { type: 'button', onclick: () => this.cb.onStart() }, mode === 'siege' ? 'Phát lệnh Công Thành' : mode === 'endless' ? 'Bắt đầu Tử Thủ' : 'Bắt đầu'),
      ),
    );
    const result = h('div.a-result');
    result.hidden = true;
    const actionCluster = h('div.d-action-cluster', {}, ...(skillsBar ? [skillsBar] : []), ordersBar);
    this.root.replaceChildren(h('div.a-top', {}, card, cmd, enemyCard, wave, foeCard, tools), actionCluster, deploy, result);
    this.els = { hp, foeHp, wave, deploy, result, actionCluster, ...(autoAdvBtn ? { autoAdvBtn } : {}), ...(skillsBar ? { skillsBar } : {}), ...extraTopEls, ...extraEls };
    this.setPhase('deploy');
  }

  private buildOrdersBar(): HTMLElement {
    const specs = warOrdersForMode(this.mode);
    const icons = [this.mode === 'siege' ? '🔨' : '🛡️', '🏹', '🎺'];
    this.orderBtns = specs.map((sp, i) => {
      const costParts: string[] = [];
      if (sp.cost.gold) costParts.push(`${sp.cost.gold}V`);
      if (sp.cost.wood) costParts.push(`${sp.cost.wood}G`);
      if (sp.cost.stone) costParts.push(`${sp.cost.stone}Đ`);
      const btn = h(
        'button.d-order-btn.frame',
        {
          type: 'button',
          title: `${sp.name} (Phím ${sp.key}): ${sp.desc}`,
          onclick: () => this.cb.onWarOrder?.(sp.slot),
        },
        h('span.d-ord-ico', {}, icons[i]),
        h('span.d-ord-txt', {}, h('strong', {}, sp.name), h('small', {}, `${costParts.join(' ')} · ${sp.key}`)),
        h('span.d-ord-cd'),
      );
      return btn;
    });
    return h('div.d-orders', {}, ...this.orderBtns);
  }

  private isTriSkill(heroId: HeroId): boolean {
    return heroId === 'lubu' || heroId === 'chucuoi' || heroId === 'diepham' || heroId === 'vanlong';
  }

  private triSpec(heroId: HeroId): { ids: [string, string, string]; cds: [number, number, number]; cost3: number; casting: [string, string] } {
    if (heroId === 'lubu') {
      return { ids: ['xichtho', 'bavuong', 'mathan'], cds: [LUBU_TUNING.xichtho.cooldown, LUBU_TUNING.bavuong.cooldown, LUBU_TUNING.mathan.cooldown], cost3: LUBU_TUNING.mathan.cost, casting: ['Đang lướt', 'Đang chém'] };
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
        { type: 'button', class: unlocked ? undefined : 'locked', disabled: !unlocked || !onClick, title: unlocked ? s.description : `Mở ở cấp ${s.unlockLevel}` },
        h('img', { src: s.icon, alt: '', draggable: 'false' }),
        h('span.cd'),
        h('span.lbl', {}, unlocked ? label : `Cấp ${s.unlockLevel}`),
        unlocked ? null : h('span.lock', {}, icon('lock')),
      );
      if (onClick) b.addEventListener('click', onClick);
      return b;
    };

    if (this.isTriSkill(heroId)) {
      const spec = this.triSpec(heroId);
      const sk1 = mkSkill(spec.ids[0], 'Phím Q', () => this.cb.onSkill1?.());
      const sk2 = mkSkill(spec.ids[1], 'Phím W', () => this.cb.onSkill2?.());
      const sk3 = mkSkill(spec.ids[2], heroId === 'diepham' ? 'Biến hình · E' : `${spec.cost3} NL · E`, () => this.cb.onSkill3?.());
      extraEls.sk1 = sk1;
      extraEls.sk2 = sk2;
      extraEls.sk3 = sk3;
      return h('div.a-skills.d-skills', { 'data-hero': heroId }, sk1, sk2, sk3);
    }

    const wk = heroId === 'wukong';
    const cloud = wk ? mkSkill('candau', 'Tự động') : null;
    const combo = mkSkill(wk ? 'bienhoa' : 'bachliet', 'Tự động');
    const ult = wk
      ? mkSkill('phanthan', `${WUKONG_TUNING.phanthan.cost} NL · Q`, () => this.cb.onUltimate?.())
      : mkSkill('thienlong', `${SKILL_TUNING.thienlong.cost} NL · Q`, () => this.cb.onUltimate?.());
    const tf = mkSkill(wk ? 'dainao' : 'longhoa', wk ? '100 NL · W' : 'Hóa rồng · W', () => this.cb.onTransform?.());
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
      b.title = s.description;
      b.classList.toggle('saint', saint);
    });
  }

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
      b.classList.toggle('dragon', dragon);
    }
  }

  private get siegeMax(): number {
    return this.foeCiv ? CIV_SIEGE_FORTS : SIEGE_MAX_STAGE;
  }

  /** Tên, cấp đề xuất và lời dẫn của pháo đài theo mặt trận đang đánh. */
  private fortress(stage: number): { name: string; recommendedLevel: number; lore: string } {
    return this.foeCiv ? civSiegeFortress(this.foeCiv, stage) : siegeFortress(stage);
  }

  setPhase(phase: 'deploy' | 'fight' | 'result'): void {
    this.root.dataset.phase = phase;
    this.els.deploy.hidden = phase !== 'deploy';
    this.els.result.hidden = phase !== 'result';
    if (this.els.actionCluster) this.els.actionCluster.hidden = phase !== 'fight';
  }

  update(sim: DefenseSim): void {
    const c = sim.castle;
    const left = sim.enemies().length + sim.pendingSpawns;
    const cm = sim.commander;
    const st = sim.cmdState;
    (this.els.hp.firstChild as HTMLElement).style.width = `${Math.max(0, (c.hp / c.maxHp) * 100)}%`;
    this.els.hp.querySelector('.txt')!.textContent = `${formatNumber(c.hp)}/${formatNumber(c.maxHp)}${sim.isFortified() ? ' · 🛡️ Gia cố' : ''}`;

    if (this.mode === 'siege') {
      const ec = sim.enemyCastle;
      const b = sim.bastion;
      this.els.wave.querySelector('.t')!.textContent = `Công thành · Hạn ${fmtTime(sim.siegeTimeLeftMs())}`;
      this.els.wave.querySelector('.e')!.textContent = `Địch trên sân: ${sim.enemies().length} · Xe công thành: ${sim.rams().length}`;
      if (ec && this.els.enemyHp) {
        (this.els.enemyHp.firstChild as HTMLElement).style.width = `${Math.max(0, (ec.hp / ec.maxHp) * 100)}%`;
        this.els.enemyHp.querySelector('.txt')!.textContent = `${formatNumber(ec.hp)}/${formatNumber(ec.maxHp)}`;
      }
      if (b && this.els.bastionTag) {
        this.els.bastionTag.textContent = b.alive
          ? `🛡️ Trụ Hộ Thành: ${formatNumber(b.hp)}/${formatNumber(b.maxHp)} (Che -65% ST)`
          : '💥 Trụ Hộ Thành đã sập · Tấn công thẳng Pháo Đài!';
        this.els.bastionTag.classList.toggle('broken', !b.alive);
      }
    } else if (this.lane && sim.foeCastle) {
      const f = sim.foeCastle;
      (this.els.foeHp.firstChild as HTMLElement).style.width = `${Math.max(0, (f.hp / f.maxHp) * 100)}%`;
      this.els.foeHp.querySelector('.txt')!.textContent = `${formatNumber(Math.max(0, f.hp))}/${formatNumber(f.maxHp)}`;
      this.els.wave.querySelector('.t')!.textContent = fmtTime(sim.time);
      this.els.wave.querySelector('.e')!.textContent = `Quân ta ${sim.army('ally').length} · địch ${sim.army('enemy').length}`;
    } else if (this.mode === 'endless') {
      this.els.wave.querySelector('.t')!.textContent = sim.wave ? `Tử Thủ · Đợt ${sim.wave}` : 'Chuẩn bị Tử Thủ';
      this.els.wave.querySelector('.e')!.textContent = sim.currentAffix
        ? `${sim.currentAffix.label} · Còn ${left} quái`
        : 'Đang dàn quân';
    } else {
      this.els.wave.querySelector('.t')!.textContent = `Đợt ${sim.wave}/${this.waves}`;
      this.els.wave.querySelector('.e')!.textContent = sim.wave ? `Còn ${left} quái · ${fmtTime(sim.time)}` : 'Chuẩn bị';
    }

    // Cập nhật 3 nút Quân Lệnh Chiến Thuật
    const specs = warOrdersForMode(this.mode);
    this.orderBtns.forEach((btn, i) => {
      const sp = specs[i];
      const leftMs = sim.orderLeftMs(sp.slot);
      const ready = sim.canOrder(sp.slot);
      (btn as HTMLButtonElement).disabled = !ready;
      btn.classList.toggle('ready', ready);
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

    const chips: HTMLElement[] = [];
    if (st.shield > 0) chips.push(h('span.chip.shield', {}, `Khiên ${formatNumber(st.shield)}`));
    if (st.dragon) chips.push(h('span.chip.dragon', {}, 'Long Hóa'));
    if (st.saint) chips.push(h('span.chip.dragon', {}, 'Thánh Thể'));
    if (sim.isMoonDomainActive()) chips.push(h('span.chip.dragon', {}, `Lãnh địa ${Math.max(1, Math.ceil((st.moonDomainUntil - sim.time) / 1000))}s`));
    if (sim.clones.length) chips.push(h('span.chip.dragon', {}, `Phân thân ×${sim.clones.length}`));
    if (st.passiveStacks > 0 && !st.dragon) chips.push(h('span.chip.stack', {}, `Huyết mạch ${st.passiveStacks}/15`));
    if (sim.allyHeroes.length > 0) {
      const aliveSub = sim.allyHeroes.filter((a) => a.alive).length;
      chips.push(h('span.chip.shield', {}, `Phó tướng ${aliveSub}/${sim.allyHeroes.length} · +${sim.synergy.atkBonusPct}% Công`));
    }
    if (sim.isWarDrumActive()) chips.push(h('span.chip.dragon', {}, '🎺 Trống Trận +35% Tốc'));
    this.els.cmdStatus.replaceChildren(...chips);

    this.updateSkills(sim);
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
        setCd(this.els.sk1, left, cd1, c.ok, casting ? spec.casting[0] : left > 0 ? 'Hồi chiêu' : 'Phím Q');
      }
      if (hasSkill(heroId, st.level, id2)) {
        const c = sim.canSkill2();
        const casting = castKind === 'skill2' || castKind === 'saint2';
        const left = casting ? 0 : st.cooldowns.skill2 - sim.time;
        (this.els.sk2 as HTMLButtonElement).disabled = !c.ok;
        const pearl = heroId === 'vanlong' ? st.pearl : -1;
        setCd(this.els.sk2, left, cd2, c.ok, casting ? spec.casting[1] : left > 0 ? 'Hồi chiêu' : pearl >= 0 ? `${pearl} ngọc · W` : 'Phím W');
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
            : left > 0
              ? 'Hồi chiêu'
              : heroId === 'diepham'
                ? st.saint
                  ? 'Về người · E'
                  : st.energy < DIEPHAM_TUNING.hienhoa.minEnergy
                    ? 'Thiếu NL'
                    : 'Biến hình · E'
                : `${spec.cost3} NL · E`;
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
        setCd(this.els.ult, left, T.phanthan.cooldown, c.ok, left > 0 ? 'Hồi chiêu' : `${T.phanthan.cost} NL · Q`);
      }
      if (hasSkill('wukong', st.level, 'dainao')) {
        const c = sim.canTransform();
        (this.els.tf as HTMLButtonElement).disabled = !c.ok;
        setCd(this.els.tf, 0, 1, c.ok, castKind === 'havoc' ? 'Đại Náo' : st.energy >= T.dainao.cost ? 'Sẵn sàng · W' : '100 NL · W');
        this.els.tf?.classList.toggle('active', castKind === 'havoc');
      }
      return;
    }

    // Kael
    if (st.dragon !== this.dragonShown) this.swapKaelSkills(st.dragon);
    if (hasSkill('kael', st.level, 'bachliet')) {
      const inCombo = castKind === 'combo' || castKind === 'rampage';
      const left = inCombo ? 0 : st.cooldowns.combo - sim.time;
      setCd(this.els.combo, left, SKILL_TUNING.bachliet.cooldown, !inCombo && left <= 0, inCombo ? 'Đang đánh' : 'Tự động');
    }
    if (hasSkill('kael', st.level, 'thienlong')) {
      const c = sim.canUltimate();
      const left = st.cooldowns.ultimate - sim.time;
      (this.els.ult as HTMLButtonElement).disabled = !c.ok;
      const ut = st.dragon ? SKILL_TUNING.longthan : SKILL_TUNING.thienlong;
      setCd(this.els.ult, left, ut.cooldown, c.ok, castKind === 'godfist' ? 'Thi triển' : left > 0 ? 'Hồi chiêu' : `${ut.cost} NL · Q`);
    }
    if (hasSkill('kael', st.level, 'longhoa')) {
      const c = sim.canTransform();
      const changing = castKind === 'transform';
      const left = changing ? 0 : st.cooldowns.transform - sim.time;
      (this.els.tf as HTMLButtonElement).disabled = !c.ok;
      setCd(this.els.tf, left, SKILL_TUNING.longhoa.toggleCooldown, c.ok, changing ? 'Biến hình' : st.dragon ? 'Về người · W' : 'Hóa rồng · W');
      this.els.tf?.classList.toggle('active', st.dragon);
    }
  }

  private cancelCountdown(): void {
    if (this.autoTimer !== null) {
      window.clearInterval(this.autoTimer);
      this.autoTimer = null;
    }
  }

  /** `reward` là phần thưởng nhận được cuối trận (lần đầu, phá kỷ lục hoặc chiến lợi phẩm cày lại). */
  showResult(r: DefenseResult, reward: DefenseRewardSummary | null, maxStage: number, newEndlessBest?: number): void {
    this.cancelCountdown();
    this.maxStage = maxStage;
    if (newEndlessBest !== undefined && newEndlessBest > this.bestRecord) this.bestRecord = newEndlessBest;
    const win = r.outcome === 'victory';
    if (this.lane) {
      this.showLaneResult(r);
      return;
    }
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
      note = win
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

    const stat = (k: string, v: string) => h('div.r-stat', {}, h('span', {}, k), h('strong', {}, v));
    const canNextStage =
      !this.hold &&
      win &&
      ((this.mode === 'defense' && r.stage + 1 <= this.maxStage) ||
        (this.mode === 'siege' && r.stage < this.siegeMax && r.stage + 1 <= this.maxStage));

    // Nếu thua khi đang bật Tự qua màn thì dừng chuỗi tự động để không trừ tài nguyên lặp lại vô ích.
    if (!win && this.autoAdvance && !this.hold && this.mode !== 'endless') {
      this.autoAdvance = false;
      setFightSetting('autoAdvance', false);
      this.els.autoAdvBtn?.classList.remove('on');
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
          this.mode === 'siege'
            ? stat('Pháo đài địch còn', `${formatNumber(r.enemyCastleHp ?? 0)}/${formatNumber(r.enemyCastleMaxHp ?? 0)}`)
            : stat('Đợt đã chặn', this.mode === 'endless' ? `${r.wavesCleared} đợt` : `${r.wavesCleared}/${this.waves}`),
          stat('Máu thành ta', `${formatNumber(r.castleHp)}/${formatNumber(r.castleMaxHp)}`),
          stat('Lính đã gọi', String(r.summoned)),
          stat('Quái bị hạ', String(r.defeated)),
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
          this.hold ? null : h('button.btn.btn-blue', { type: 'button', onclick: () => (this.cancelCountdown(), this.cb.onReplay()) }, this.mode === 'endless' ? 'Tử chiến lại' : 'Chơi lại'),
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
            this.els.autoAdvBtn?.classList.remove('on');
            autoBanner.remove();
          },
        },
        'Dừng tự động',
      );
      const txt = h('span', {}, `Tự động tiến đánh ${nextLabel} sau 2s...`);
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

  private showLaneResult(r: DefenseResult): void {
    const sg = this.lane!;
    const win = r.outcome === 'victory';
    const title = win ? `Đã chiếm ${sg.name}` : r.outcome === 'aborted' ? 'Đã rút lui' : 'Thành đã thất thủ';
    const note = win
      ? `Nhà chính của ${sg.foe} đã sụp đổ.`
      : r.outcome === 'aborted'
        ? 'Trận dừng giữa chừng, ô vẫn thuộc về địch.'
        : 'Thêm thợ mỏ sớm để có vàng, gom đủ quân rồi mới ra lệnh Tấn công.';
    const stat = (k: string, v: string) => h('div.r-stat', {}, h('span', {}, k), h('strong', {}, v));
    this.els.result.replaceChildren(
      h(
        'div.a-result-card.frame',
        { class: win ? 'victory' : 'defeat' },
        h('h2', {}, title),
        h('p', {}, note),
        h(
          'div.r-stats',
          {},
          stat('Thời gian', fmtTime(r.time)),
          stat('Vàng đã đào', formatNumber(r.goldMined ?? 0)),
          stat('Máu thành còn', `${formatNumber(r.castleHp)}/${formatNumber(r.castleMaxHp)}`),
          stat('Thành địch còn', `${formatNumber(Math.max(0, r.foeCastleHp ?? 0))}/${formatNumber(r.foeCastleMaxHp ?? 0)}`),
          stat('Lính đã gọi', String(r.summoned)),
          stat('Địch bị hạ', String(r.defeated)),
        ),
        h(
          'div.r-actions',
          {},
          h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về bản đồ'),
          win ? null : h('button.btn.btn-blue', { type: 'button', onclick: () => this.cb.onReplay() }, 'Đánh lại'),
        ),
      ),
    );
    this.setPhase('result');
  }

  destroy(): void {
    this.cancelCountdown();
    this.root.remove();
  }
}
