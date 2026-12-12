import type { DefenseResult, DefenseSim } from '../../battle/DefenseSim';
import { CIVS } from '../../config/civilizations';
import { COMMANDER, DEFENSE_WAVES } from '../../config/defense';
import { HEROES, heroTierOf, type HeroId } from '../../config/heroes';
import type { Resources } from '../../core/types';
import { formatNumber } from '../../utils/format';
import { rewardRow } from '../common';
import { h } from '../dom';

export interface DefenseHudCallbacks {
  onStart: () => void;
  onSpeed: (s: 1 | 2) => void;
  onLeave: () => void;
  onReplay: () => void;
  /** Chơi màn khác (màn kế tiếp sau khi thắng). */
  onStage: (stage: number) => void;
}

const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Giao diện DOM của màn bảo vệ thành. Dùng lại khung và lớp CSS của đấu trường. */
export class DefenseHud {
  readonly root: HTMLElement;
  private els: Record<string, HTMLElement> = {};
  private speed: 1 | 2 = 1;
  private last = '';
  private waves = DEFENSE_WAVES;

  constructor(
    parent: HTMLElement,
    private cb: DefenseHudCallbacks,
    stage: number,
    private maxStage: number,
    castleLevel: number,
    leader: { heroId: HeroId; level: number } | null = null,
    /** Trận giữ ô bị phản công: tên ô, số đợt. Thua hoặc rút lui là mất ô. */
    private hold: { tileName: string; waves: number } | null = null,
  ) {
    this.waves = hold?.waves ?? DEFENSE_WAVES;
    this.root = h('div.arena-ui.defense-ui');
    parent.append(this.root);
    const hp = h('div.a-bar.hp', {}, h('div.fill'), h('span.txt'));
    const card = h(
      'div.d-castle.frame',
      {},
      h('div.d-castle-name', {}, h('strong', {}, 'Thành chính'), h('span', {}, hold ? `Giữ ô · Màn ${stage}` : `Cấp ${castleLevel} · Màn ${stage}`)),
      hp,
    );
    const wave = h('div.a-timer.frame.d-wave', {}, h('span.t', {}, `Đợt 0/${this.waves}`), h('span.e', {}, ''));
    const speedBtn = h('button.a-btn.speed', { type: 'button', title: 'Đổi tốc độ trận', 'aria-label': 'Đổi tốc độ trận' }, 'x1');
    speedBtn.addEventListener('click', () => {
      this.speed = this.speed === 1 ? 2 : 1;
      speedBtn.textContent = `x${this.speed}`;
      speedBtn.classList.toggle('on', this.speed === 2);
      this.cb.onSpeed(this.speed);
    });
    const leave = h('button.a-btn.leave', { type: 'button', title: hold ? 'Rút lui giữa trận coi như thua, ô sẽ mất' : undefined }, hold ? 'Rút lui' : 'Rời trận');
    leave.addEventListener('click', () => this.cb.onLeave());
    const tools = h('div.a-tools', {}, speedBtn, leave);

    // Thẻ tướng thống lĩnh
    let cmd: HTMLElement | null = null;
    if (leader) {
      const d = HEROES[leader.heroId];
      const civ = CIVS[d.civ];
      cmd = h(
        'div.d-cmd.frame',
        { style: `--civ:${civ.color}`, title: `Lính đứng gần ${d.name} đánh mạnh hơn ${Math.round(COMMANDER.auraAtk * 100)}%. Cứ ${COMMANDER.strikeEvery} đòn lại có một đòn đánh lan.` },
        h('img', { src: d.portrait(heroTierOf(leader.level, d)), alt: '', draggable: 'false' }),
        h(
          'div.d-cmd-body',
          {},
          h('div.d-cmd-name', {}, h('strong', {}, d.name), h('span', {}, `Thống lĩnh · Cấp ${leader.level}`)),
          h('div.a-bar.hp.d-cmd-hp', {}, h('div.fill'), h('span.txt')),
        ),
      );
    }

    const deploy = h(
      'div.a-deploy.frame',
      {},
      h('p', {}, hold ? `Địch đang tấn công ${hold.tileName}. Chặn đủ ${this.waves} đợt để giữ ô; thua hoặc rút lui là mất ô. ` : '', `Màn ${stage}. Quái kéo tới theo ${this.waves} đợt từ bên phải. Gọi lính ở thanh dưới, mỗi lính tốn tài nguyên. Tháp tên trên thành tự bắn quái lại gần.`),
      leader
        ? h('p', {}, `${HEROES[leader.heroId].name} dẫn quân làm tướng thống lĩnh. Lính đứng gần tướng đánh mạnh hơn. Tướng gục sẽ về thành và quay lại sau ${COMMANDER.reviveMs / 1000} giây.`)
        : h('p', {}, 'Chưa có tướng trong đội hình nên trận này không có tướng thống lĩnh. Xếp tướng ở Đại sảnh anh hùng.'),
      h(
        'div.a-deploy-actions',
        {},
        h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về làng'),
        h('button.btn.btn-gold', { type: 'button', onclick: () => this.cb.onStart() }, 'Bắt đầu'),
      ),
    );
    const result = h('div.a-result');
    result.hidden = true;
    this.root.replaceChildren(h('div.a-top', {}, card, cmd, wave, tools), deploy, result);
    this.els = { hp, wave, deploy, result };
    if (cmd) this.els.cmd = cmd;
    this.setPhase('deploy');
  }

  setPhase(phase: 'deploy' | 'fight' | 'result'): void {
    this.root.dataset.phase = phase;
    this.els.deploy.hidden = phase !== 'deploy';
    this.els.result.hidden = phase !== 'result';
  }

  update(sim: DefenseSim): void {
    const c = sim.castle;
    const left = sim.enemies().length + sim.pendingSpawns;
    const cm = sim.commander;
    const key = `${c.hp}|${sim.wave}|${left}|${Math.floor(sim.time / 1000)}|${cm ? `${cm.hp}|${cm.alive}` : ''}`;
    if (key === this.last) return;
    this.last = key;
    (this.els.hp.firstChild as HTMLElement).style.width = `${(c.hp / c.maxHp) * 100}%`;
    this.els.hp.querySelector('.txt')!.textContent = `${formatNumber(c.hp)}/${formatNumber(c.maxHp)}`;
    this.els.wave.querySelector('.t')!.textContent = `Đợt ${sim.wave}/${this.waves}`;
    this.els.wave.querySelector('.e')!.textContent = sim.wave ? `Còn ${left} quái · ${fmtTime(sim.time)}` : 'Chuẩn bị';
    const card = this.els.cmd;
    if (card && cm) {
      const bar = card.querySelector('.d-cmd-hp') as HTMLElement;
      (bar.firstChild as HTMLElement).style.width = `${cm.alive ? (cm.hp / cm.maxHp) * 100 : 0}%`;
      bar.querySelector('.txt')!.textContent = cm.alive ? `${formatNumber(cm.hp)}/${formatNumber(cm.maxHp)}` : `Quay lại sau ${Math.max(1, Math.ceil((cm.reviveAt - sim.time) / 1000))} giây`;
      card.classList.toggle('down', !cm.alive);
    }
  }

  /** `reward` là phần thưởng lần đầu qua màn, nếu có. */
  showResult(r: DefenseResult, reward: { resources: Resources; xp: number } | null, maxStage: number): void {
    this.maxStage = maxStage;
    const win = r.outcome === 'victory';
    const holdName = this.hold?.tileName;
    const title = holdName ? (win ? 'Giữ được ô' : 'Đã mất ô') : win ? 'Giữ được thành' : r.outcome === 'aborted' ? 'Đã rời trận' : 'Thành đã thất thủ';
    const note = holdName
      ? win
        ? `Đã chặn đủ ${this.waves} đợt, ${holdName} vẫn thuộc về bạn.`
        : `${holdName} đã rơi vào tay địch. Chiếm lại từ bản đồ Viễn chinh (không có thưởng lần đầu nữa).`
      : win
      ? `Đã chặn đủ ${this.waves} đợt quái ở màn ${r.stage}.`
      : r.outcome === 'aborted'
        ? 'Trận đã dừng giữa chừng. Tài nguyên đã dùng để gọi lính không được hoàn lại.'
        : `Quái phá được thành ở đợt ${Math.min(this.waves, r.wavesCleared + 1)}. Nâng cấp lính ở bảng Quân đoàn rồi thử lại.`;
    const stat = (k: string, v: string) => h('div.r-stat', {}, h('span', {}, k), h('strong', {}, v));
    const next = !this.hold && win && r.stage + 1 <= this.maxStage;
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
          stat('Đợt đã chặn', `${r.wavesCleared}/${this.waves}`),
          stat('Máu thành còn', `${formatNumber(r.castleHp)}/${formatNumber(r.castleMaxHp)}`),
          stat('Lính đã gọi', String(r.summoned)),
          stat('Quái bị hạ', String(r.defeated)),
        ),
        reward && !this.hold
          ? h('div.d-reward', {}, h('span', {}, `Thưởng lần đầu qua màn ${r.stage}, +${reward.xp} XP`), rewardRow(reward.resources))
          : win
            ? h('p.r-note', {}, 'Màn này đã nhận thưởng lần đầu trước đó.')
            : null,
        h(
          'div.r-actions',
          {},
          h('button.btn.btn-ghost', { type: 'button', onclick: () => this.cb.onLeave() }, 'Về làng'),
          this.hold ? null : h('button.btn.btn-blue', { type: 'button', onclick: () => this.cb.onReplay() }, 'Chơi lại'),
          next ? h('button.btn.btn-gold', { type: 'button', onclick: () => this.cb.onStage(r.stage + 1) }, `Màn ${r.stage + 1}`) : null,
        ),
      ),
    );
    this.setPhase('result');
  }

  destroy(): void {
    this.root.remove();
  }
}
