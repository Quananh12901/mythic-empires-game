import { heroTierOf, type HeroId } from '../../config/heroes';
import { heroPortrait, lightCss } from '../../config/heroArt';
import { fightSettings } from '../../battle/fightSettings';
import type { BattleSim } from '../../battle/BattleSim';
import { GUARD, type Threat } from '../../battle/arena/Guard';
import { isBoss } from '../../battle/arena/enemies';
import { formatNumber } from '../../utils/format';
import { withKey } from '../../utils/keyHint';
import { bossMove, BOSSES } from '../../config/bosses';
import { bossSheet } from '../battle/BossSheet';
import { setBar, setDisabled, setHidden, setText } from '../battle/write';
import { h } from '../dom';
import { BossBar } from './BossBar';

const emblem = `<svg viewBox="0 0 64 66" fill="none" aria-hidden="true">
  <path fill="#092e52" stroke="#effffe" stroke-width="2.4" d="M32 4Q20 13 7 13Q7 47 32 61Q57 47 57 13Q44 13 32 4Z"/>
  <path fill="#27d5f3" stroke="#a8fbff" stroke-width="2" d="M32 11Q21 18 13 18Q15 42 32 53Q49 42 51 18Q43 18 32 11Z"/>
  <path fill="#1167b9" d="M32 12V52Q48 42 50 19Q42 18 32 12Z"/>
  <path fill="#ffde7a" stroke="#fffacc" stroke-width="1.5" d="M32 16L35 27L44 30L35 33L32 46L29 33L20 30L29 27Z"/>
</svg>`;

export class BattlePanel {
  private name = h('strong');
  private hp = h('span');
  private bar = h('i');
  private trailing = h('b');
  private sign = h('span.target-kind');
  private target = h('div.foe-vitals', {},
    h('div.foe-line', {}, this.sign, this.name, this.hp),
    h('div.foe-life', {}, this.trailing, this.bar, h('span')),
  );
  private chainText = h('strong');
  private chainBar = h('i');
  private chain = h('div.battle-chain', {}, this.chainText, h('span', {}, 'Liên kích'), this.chainBar);
  private message = h('div.guard-call', { role: 'status' });
  private buttons: HTMLButtonElement[] = [];
  readonly banner = h('div.skill-announcement', { hidden: true });
  /** Bảng riêng của boss Đấu trường, thay cho dòng mục tiêu thường. */
  readonly boss = new BossBar();
  private bannerUntil = 0;
  private notice = '';
  private noticeUntil = 0;
  private lastSim: BattleSim | null = null;
  private lastTarget = -1;

  constructor(private root: HTMLElement) {
    root.append(this.chain, this.message);
  }

  mount(timer: HTMLElement, skills: HTMLElement[], onGuard: () => void) {
    this.buttons = skills.map((row) => {
      const btn = h('button.guard-btn', {
        type: 'button', 'aria-label': 'Đỡ đòn', 'aria-keyshortcuts': 'F',
        title: 'Đỡ đòn (F) · Chặn một đòn trong 0,8 giây. Đỡ đúng lúc để phản công.',
        onclick: onGuard,
      }, h('span.guard-mark', { html: emblem }), h('span.guard-cd'), h('span.guard-key', {}, withKey('Đỡ', 'F')));
      row.append(btn);
      return btn;
    });
    return h('div.a-command', {}, this.target, this.boss.el, timer);
  }

  /** `form`: người ra chiêu đang ở dạng biến hình. Bỏ trống thì theo Long Hóa của tướng mình. */
  announce(now: number, title: string, detail?: string, hero?: HeroId, form = !!this.lastSim?.player.hero.dragon) {
    const caption = h('div.skill-caption', {}, h('strong', {}, title));
    if (detail) caption.append(h('span', {}, detail));
    this.banner.classList.toggle('signature', !!hero);
    this.banner.classList.toggle('still', fightSettings().reducedFx);
    this.banner.replaceChildren(caption);
    if (hero) {
      this.banner.style.setProperty('--light', lightCss(hero));
      this.banner.prepend(h('img.skill-face', { src: heroPortrait(hero, form, heroTierOf(this.lastSim?.player.hero.level ?? 100)), alt: '', draggable: 'false' }));
    }
    this.bannerUntil = now + 1700;
  }

  feedback(perfect: boolean, now: number) {
    this.notice = perfect ? 'Đỡ hoàn hảo  ·  Phản công!' : 'Đã chặn đòn';
    this.noticeUntil = now + 1150;
  }

  update(sim: BattleSim, risk: Threat | null, live: boolean) {
    if (this.lastSim !== sim) {
      this.lastSim = sim;
      this.noticeUntil = this.bannerUntil = 0;
      this.lastTarget = -1;
      this.boss.reset();
    }
    const hero = sim.player.hero;
    const foe = this.boss.update(sim, live) ? undefined : (sim.nearest(hero) ?? sim.enemies().find((e) => e.alive));
    const { guard, time } = sim;
    setHidden(this.banner, !live || time >= this.bannerUntil);
    // Theo đồng hồ trận, kể cả khi tạm dừng hoặc đổi tốc độ.
    if (!this.banner.hidden) this.banner.style.opacity = String(Math.min(1, (this.bannerUntil - time) / 230));
    setHidden(this.target, !foe);
    if (foe) {
      const fraction = Math.min(1, Math.max(0, foe.hp / foe.maxHp));
      const pct = Math.ceil(fraction * 100) + '%';
      if (foe.id !== this.lastTarget) {
        this.target.classList.toggle('boss', isBoss(foe));
        setText(this.sign, isBoss(foe) ? 'BOSS' : 'Mục tiêu');
        setText(this.name, foe.name);
        this.trailing.style.transition = 'none';
        this.lastTarget = foe.id;
      } else if (this.trailing.style.transition) this.trailing.style.transition = '';
      setText(this.hp, pct);
      const title = foe.name + ' · ' + formatNumber(Math.ceil(foe.hp)) + ' / ' + formatNumber(foe.maxHp);
      if (this.target.title !== title) this.target.title = title;
      setBar(this.trailing, fraction);
      setBar(this.bar, fraction);
      this.target.classList.toggle('critical', fraction <= 0.25);
    }
    const elapsed = time - guard.lastHit;
    setHidden(this.chain, !live || guard.streak < 2 || elapsed > GUARD.streak);
    if (!this.chain.hidden) {
      setText(this.chainText, String(guard.streak));
      this.chainBar.style.transform = 'scaleX(' + (1 - elapsed / GUARD.streak) + ')';
    }
    const active = guard.until > time;
    const left = Math.max(0, guard.readyAt - time);
    const ready = live && hero.alive && time >= sim.cinematicUntil && !left;
    const perfect = ready && !!risk && risk.remaining <= GUARD.perfect;
    for (const button of this.buttons) {
      setDisabled(button, !ready);
      button.classList.toggle('window', perfect);
      button.classList.toggle('raised', active);
      const wait = `${Math.ceil(left / GUARD.cooldown * 50) * 2}%`;
      if (button.style.getPropertyValue('--wait') !== wait) button.style.setProperty('--wait', wait);
      setText(button.children[1], left && !active ? (left / 1000).toFixed(1) : '');
    }

    let call = '';
    let tone = '';
    if (this.noticeUntil > time) {
      call = this.notice;
      tone = 'success';
    } else if (active) {
      call = 'Đang đỡ';
      tone = 'held';
    } else if (risk && (ready || risk.skill)) {
      const hint = risk.zone && bossMove(risk.zone)?.hint;
      call = risk.name + (perfect ? '  ·  Đỡ ngay!' : hint ? `  ·  ${hint}` : '');
      tone = perfect ? 'perfect' : 'danger';
    }
    setHidden(this.message, !call || !live);
    setText(this.message, call);
    if (this.message.dataset.tone !== tone) this.message.dataset.tone = tone;
  }

  pause(sim: BattleSim, resume: () => void) {
    const g = sim.guard;
    const boss = sim.enemies().find((e) => e.alive && e.boss)?.boss;
    const stat = (k: string, v: number) => h('div.r-stat', {}, h('span', {}, k), h('strong', {}, formatNumber(Math.round(v))));
    const modal = h('dialog.battle-pause.frame', { 'aria-label': 'Tạm dừng' },
      h('h2', {}, 'Tạm dừng'),
      h('div.r-stats', {}, stat('Sát thương', sim.player.hero.dealt), stat('Liên kích cao nhất', g.best), stat('Đã đỡ', g.blocked), stat('Phản công', g.counters)),
      boss ? h('section.pause-boss', {}, h('h3', {}, BOSSES[boss.id].name), h('p', {}, BOSSES[boss.id].tip), bossSheet(BOSSES[boss.id])) : null,
      h('p', {}, h('strong', {}, withKey('Đỡ đòn', 'F')), '   Chạm khiên để chặn một đòn trong 0,8 giây. Khi vòng báo chuyển vàng, đỡ trong 0,4 giây cuối để phản công. Khiên hồi sau 4,5 giây.'),
      h('p', {}, h('strong', {}, 'Điều khiển'), '   Chạm chân dung tướng để tự điều khiển. Chạm kẻ địch để chọn mục tiêu, chạm đất để di chuyển.'),
      h('div.pause-foot', {}, h('button.btn.btn-gold', { type: 'button', onclick: () => modal.close() }, 'Tiếp tục')),
    );
    modal.addEventListener('keydown', e => {
      e.stopPropagation();
      if (!e.repeat && e.code === 'KeyP') modal.close();
    });
    modal.addEventListener('close', () => { modal.remove(); resume(); }, { once: true });
    this.root.append(modal);
    modal.showModal();
    // Trình duyệt đưa tiêu điểm vào nút Tiếp tục ở cuối bảng: kéo về đầu để thấy tên và chiêu của boss trước.
    modal.scrollTop = 0;
  }
}
