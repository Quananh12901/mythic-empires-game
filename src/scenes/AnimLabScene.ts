import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { EnemyRig } from '../battle/EnemyRig';
import { FightFx } from '../battle/FightFx';
import { fightSettings, setFightSetting } from '../battle/fightSettings';
import { createFightTextures } from '../battle/fightTextures';
import { HeroPerformer, type PerformCtx } from '../battle/HeroPerformer';
import { KaelRig } from '../battle/KaelRig';
import { SKILL_TUNING } from '../config/heroes';
import { KAEL } from '../config/kael';
import { bus } from '../core/EventBus';
import { actionCues, actionDuration, actionPose, cuesBetween, type Cue, type HeroActionKind } from '../heroes/actions';
import { avatarLift } from '../heroes/bloodMoves';
import { COMBO, type Hand } from '../heroes/combo';
import { allFrames, frameMeta, poseFrame, preloadKaelFrames, selectCombatFrame, type FormKey } from '../heroes/kaelArt';
import { h } from '../ui/dom';

/**
 * Trình xem chuyển động Kael (chỉ trong ?dev). Dùng đúng bộ dựng hình, hiệu ứng và dòng thời gian
 * của đấu trường, với đồng hồ riêng có thể chạy chậm, dừng, bước từng khung và tua.
 */

const FRAME_MS = 1000 / 60;
const LOOP_GAP = 650;
const VIEW = { w: 1000, h: 600, floorY: 470 };
const BASE = 0.95;

type LabAction = HeroActionKind | 'jab' | 'cross';

const FORM_LABELS: [FormKey, string][] = [
  ['t1', 'I'],
  ['t2', 'II'],
  ['t3', 'III'],
  ['t4', 'IV'],
  ['t5', 'V'],
  ['dragon', 'Long Hóa'],
];

const ACTION_LABELS: [LabAction, string][] = [
  ['idle', 'Đứng chờ'],
  ['run', 'Chạy'],
  ['jab', 'Thọc trái'],
  ['cross', 'Đấm thẳng phải'],
  ['combo', 'Bách Liệt Quyền'],
  ['ultimate', 'Thiên Long Phá Giới'],
  ['storm', 'Bão Quyền'],
  ['transform', 'Biến hình Long Hóa'],
  ['avatar', 'Pháp Tướng Quyền'],
];

const SPEEDS = [0.25, 0.5, 1, 2];

export class AnimLabScene extends Phaser.Scene {
  private rig!: KaelRig;
  private dummy!: EnemyRig;
  private fx!: FightFx;
  private perf!: HeroPerformer;
  private floor!: Phaser.GameObjects.TileSprite;
  private ui!: HTMLElement;
  private refs: Record<string, HTMLElement> = {};

  private form: FormKey = 't5';
  private facing: 1 | -1 = 1;
  private action: LabAction = 'combo';
  private speed = 1;
  private paused = false;
  private loop = true;
  private showDummy = true;
  private t = 0;
  private prevT = -1;
  private vis = 0;
  private dragonUntil = -1;
  private dummyHurtAt = -1e9;
  private dummyKnockAt = -1e9;

  constructor() {
    super('AnimLab');
  }

  preload(): void {
    preloadKaelFrames(this, allFrames());
  }

  create(): void {
    createFightTextures(this);
    this.cameras.main.setBackgroundColor('#141a2c');
    this.drawBackdrop();
    this.rig = new KaelRig(this, BASE);
    this.dummy = new EnemyRig(this, BASE);
    this.fx = new FightFx(this, 5000, 1);
    this.perf = new HeroPerformer(this);
    this.buildUi();
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fit, this);
      this.ui.remove();
      this.fx.clear();
    });
    this.restart();
    if (import.meta.env.DEV) (window as unknown as { __lab: AnimLabScene }).__lab = this;
  }

  private fit(): void {
    const cam = this.cameras.main;
    const W = this.scale.width;
    const H = this.scale.height;
    const dpr = W / window.innerWidth;
    const narrow = window.innerWidth < 760;
    const panelW = narrow ? 0 : (this.ui?.getBoundingClientRect().width ?? 360) + 24;
    const panelH = narrow ? (this.ui?.getBoundingClientRect().height ?? window.innerHeight * 0.48) + 16 : 0;
    const usableW = W - panelW * dpr;
    const usableH = H - panelH * dpr;
    // khung nhìn quanh Kael và hình nhân, đủ chỗ cho Long Hóa cao gấp 1,8
    const focus = { x: 140, y: 120, w: 760, h: 420 };
    const zoom = Math.min(usableW / focus.w, usableH / focus.h);
    cam.setZoom(zoom);
    const cx = focus.x + focus.w / 2 + (panelW * dpr) / 2 / zoom;
    const cy = focus.y + focus.h / 2 + (panelH * dpr) / 2 / zoom;
    cam.centerOn(cx, cy);
  }

  private drawBackdrop(): void {
    const g = this.add.graphics().setDepth(-10);
    g.fillGradientStyle(0x1b2340, 0x1b2340, 0x0f1424, 0x0f1424, 1);
    g.fillRect(-1000, -600, 3000, VIEW.floorY + 600);
    g.fillStyle(0x2a2620, 1);
    g.fillRect(-1000, VIEW.floorY, 3000, 800);
    // sàn có vạch để thấy rõ trượt chân khi chạy
    const tex = this.textures.createCanvas('lab-floor', 128, 40);
    if (tex) {
      const ctx = tex.getContext();
      ctx.fillStyle = '#3a342a';
      ctx.fillRect(0, 0, 128, 40);
      ctx.fillStyle = '#4a4234';
      ctx.fillRect(0, 0, 126, 2);
      ctx.fillRect(0, 0, 2, 40);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(64, 20, 64, 20);
      tex.refresh();
    }
    this.floor = this.add.tileSprite(VIEW.w / 2, VIEW.floorY + 60, 4000, 120, 'lab-floor').setDepth(-9);
    const line = this.add.graphics().setDepth(-8);
    line.lineStyle(2, 0xf2c14e, 0.35);
    line.lineBetween(-1000, VIEW.floorY, 3000, VIEW.floorY);
    this.add
      .text(160, VIEW.floorY + 30, 'Đường vàng là mặt đất. Mọi tư thế neo ở điểm giữa hai chân.', { fontFamily: '"Be Vietnam Pro", sans-serif', fontSize: '14px', color: '#8f97b5' })
      .setDepth(-5);
  }

  // ------------------------------------------------------------ trạng thái

  private dragonActive(): boolean {
    return this.dragonUntil > this.vis;
  }

  private heroAction(): HeroActionKind {
    if (this.action === 'jab' || this.action === 'cross') return 'basic';
    return this.action;
  }

  private hand(): Hand {
    return this.action === 'cross' ? 'R' : 'L';
  }

  private duration(): number {
    const a = this.heroAction();
    if (a === 'idle' || a === 'run') return 1800;
    return actionDuration(a);
  }

  private cues(): Cue[] {
    return actionCues(this.heroAction(), this.hand());
  }

  /** Hình thái và cỡ đang hiện, tính cả lúc đang biến hình. */
  private look(): { form: FormKey; scale: number; aura: boolean } {
    if (this.action === 'transform') {
      const p = actionPose('transform', this.t);
      const grow = p.grow ?? 0;
      const from = this.form === 'dragon' ? 't5' : this.form;
      return { form: p.swapped ? 'dragon' : from, scale: 1 + (SKILL_TUNING.longhoa.scale - 1) * grow, aura: !!p.swapped };
    }
    // Pháp Tướng Quyền là chiêu của rồng, nện xong thì về hình người.
    if (this.action === 'avatar') {
      const on = this.t < KAEL.avatar.blastAt;
      return { form: on ? 'dragon' : this.form === 'dragon' ? 't5' : this.form, scale: on ? SKILL_TUNING.longhoa.scale : 1, aura: on };
    }
    if (this.form === 'dragon' || this.dragonActive()) return { form: 'dragon', scale: SKILL_TUNING.longhoa.scale, aura: true };
    return { form: this.form, scale: 1, aura: false };
  }

  private restart(): void {
    this.t = 0;
    this.prevT = -1;
    this.dummyHurtAt = -1e9;
    this.dummyKnockAt = -1e9;
    this.fx.clear();
  }

  private seek(t: number): void {
    this.t = Math.max(0, Math.min(this.duration(), t));
    this.prevT = this.t;
    this.dummyHurtAt = -1e9;
    this.dummyKnockAt = -1e9;
    this.fx.clear();
    this.render(0);
  }

  // ------------------------------------------------------------ vòng lặp

  update(_time: number, delta: number): void {
    const dt = Math.min(100, delta);
    if (!this.paused) this.advance(dt * this.speed);
    else this.render(0);
  }

  private advance(ms: number): void {
    this.vis += ms;
    this.prevT = this.t;
    this.t += ms;
    const dur = this.duration();
    if (this.t > dur + LOOP_GAP) {
      if (this.loop) {
        this.fireCues(this.prevT, dur + LOOP_GAP);
        if (this.action === 'transform') {
          // Trong trình xem, dạng rồng giữ cho đến khi bấm lại nút.
          this.dragonUntil = Number.POSITIVE_INFINITY;
          if (this.form !== 'dragon') this.setAction('combo');
        }
        this.t = 0;
        this.prevT = -1;
      } else this.t = dur + LOOP_GAP;
    }
    this.fireCues(this.prevT, this.t);
    this.render(ms);
  }

  private fireCues(from: number, to: number): void {
    const ctx = this.performCtx();
    for (const c of cuesBetween(this.cues(), from, to)) {
      this.perf.cue(c, ctx);
      if (c.type === 'hit' || c.type === 'impact') {
        this.dummyHurtAt = this.vis;
        if (c.type === 'impact' || c.kind === 'finisher' || c.kind === 'ultimate') this.dummyKnockAt = this.vis;
      }
    }
  }

  private heroX(): number {
    return this.facing > 0 ? 380 : 620;
  }

  private performCtx(): PerformCtx {
    const look = this.look();
    const size = BASE * look.scale;
    const tx = this.dummyX();
    return {
      rig: this.rig,
      fx: this.fx,
      form: look.form,
      facing: this.facing,
      size,
      x: this.heroX(),
      y: VIEW.floorY,
      target: this.showDummy ? { x: tx, y: VIEW.floorY - 100 * BASE, groundY: VIEW.floorY } : null,
    };
  }

  private dummyX(): number {
    const look = this.look();
    const m = frameMeta(poseFrame(look.form, 'jabL', 0));
    const reach = ((m.fistX ?? 150) - (m.anchorX ?? 60) + 46) * BASE * look.scale;
    return this.heroX() + this.facing * reach;
  }

  private render(ms: number): void {
    const look = this.look();
    const a = this.heroAction();
    const inAction = a !== 'idle' && a !== 'run' && this.t <= this.duration();
    const pose = inAction ? actionPose(a, this.t, this.hand()) : actionPose('idle', 0);
    const moving = a === 'run';
    if (moving) this.floor.tilePositionX += (ms / 1000) * SKILL_TUNING.basic.jabHitAt * 1.6 * this.facing * look.scale;
    this.fx.update(this.vis);
    this.rig.update({
      form: look.form,
      pose,
      lift: a === 'avatar' && inAction ? avatarLift(this.t, this.rig.height(look.scale)) : 0,
      x: this.heroX(),
      y: VIEW.floorY,
      facing: this.facing,
      scale: look.scale,
      time: this.vis,
      moving,
      dragonAura: look.aura,
    });
    if (look.aura && !this.paused) {
      this.fx.scales(this.heroX(), VIEW.floorY, 190 * BASE * look.scale, ms);
      if (moving && Math.random() < ms * 0.01) this.fx.dust(this.heroX() - this.facing * 20, VIEW.floorY, 1, 0.9, this.facing);
    }
    if (pose.glow > 0.05 && !this.paused) {
      const g = this.glowPoint(look.form);
      if (g) this.fx.gather(g.x, g.y, pose.glow, ms);
    }
    // hình nhân
    this.dummy.shadow.setVisible(this.showDummy);
    if (this.showDummy) {
      const hurtAge = this.vis - this.dummyHurtAt;
      const frozen = pose.frozen;
      const hurt = frozen ? 1 : Math.max(0, 1 - hurtAge / 140);
      const knockAge = this.vis - this.dummyKnockAt;
      const knock = knockAge < 600 ? 26 * Math.sin(Math.min(1, knockAge / 600) * Math.PI) : 0;
      this.dummy.update({ look: 'shadow', x: this.dummyX(), y: VIEW.floorY, facing: (-this.facing) as 1 | -1, time: this.vis, moving: false, punchT: -1, hurt, knock, alive: true, deadT: 0 });
    } else this.dummy.update({ look: 'shadow', x: -9999, y: VIEW.floorY, facing: 1, time: 0, moving: false, punchT: -1, hurt: 0, knock: 0, alive: false, deadT: 9999 });
    this.renderInfo(pose, look.form);
  }

  private glowPoint(form: FormKey) {
    const f = poseFrame(form, 'charge', 0);
    const m = frameMeta(f);
    if (m.glowX === undefined || m.glowY === undefined) return null;
    return this.rig.framePoint(f, m.glowX, m.glowY);
  }

  // ------------------------------------------------------------ giao diện DOM

  private setAction(a: LabAction): void {
    this.action = a;
    this.restart();
    this.syncUi();
  }

  private buildUi(): void {
    const seg = <T extends string | number>(name: string, items: [T, string][], get: () => T, set: (v: T) => void) => {
      const wrap = h('div.lab-seg', { role: 'group', 'aria-label': name });
      for (const [v, label] of items) {
        const b = h('button.lab-chip', { type: 'button', 'data-v': String(v) }, label);
        b.addEventListener('click', () => {
          sfx.unlock();
          set(v);
          this.syncUi();
        });
        wrap.append(b);
      }
      wrap.dataset.group = name;
      (wrap as HTMLElement & { sync?: () => void }).sync = () => {
        for (const b of Array.from(wrap.children) as HTMLElement[]) b.classList.toggle('on', b.dataset.v === String(get()));
      };
      return wrap;
    };
    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const input = h('input', { type: 'checkbox', checked: get() }) as HTMLInputElement;
      input.addEventListener('change', () => set(input.checked));
      return h('label.lab-toggle', {}, input, h('span', {}, label));
    };

    const playBtn = h('button.lab-btn.primary', { type: 'button' }, 'Dừng');
    playBtn.addEventListener('click', () => {
      sfx.unlock();
      this.paused = !this.paused;
      this.syncUi();
    });
    const stepBack = h('button.lab-btn', { type: 'button', title: 'Lùi 1 khung (phím trái)' }, 'Lùi 1 khung');
    const stepFwd = h('button.lab-btn', { type: 'button', title: 'Tới 1 khung (phím phải)' }, 'Tới 1 khung');
    stepBack.addEventListener('click', () => this.step(-1));
    stepFwd.addEventListener('click', () => this.step(1));

    const timeline = h('div.lab-timeline', { title: 'Bấm hoặc kéo để tua' });
    const playhead = h('div.lab-playhead');
    timeline.append(playhead);
    const scrub = (e: PointerEvent) => {
      const r = timeline.getBoundingClientRect();
      const u = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      this.paused = true;
      this.seek(u * this.duration());
      this.syncUi();
    };
    timeline.addEventListener('pointerdown', (e) => {
      timeline.setPointerCapture(e.pointerId);
      scrub(e);
      const move = (ev: PointerEvent) => scrub(ev);
      const up = () => {
        timeline.removeEventListener('pointermove', move);
        timeline.removeEventListener('pointerup', up);
      };
      timeline.addEventListener('pointermove', move);
      timeline.addEventListener('pointerup', up);
    });

    const info = h('div.lab-info');
    const frames = h('div.lab-frames');
    const hits = h('ol.lab-hits');
    const dragonLine = h('div.lab-dragon');

    const exit = h('button.lab-btn.exit', { type: 'button' }, 'Về làng');
    exit.addEventListener('click', () => bus.emit('ui:leaveArena'));

    const lv100 = h('button.lab-btn.gold', { type: 'button', title: 'Hiện hình thái bậc V, mở mọi kỹ năng trong trình xem. Không đổi dữ liệu.' }, 'Xem ngay cấp 100');
    lv100.addEventListener('click', () => {
      this.form = 't5';
      this.dragonUntil = -1;
      this.setAction('combo');
    });
    const dragonBtn = h('button.lab-btn.gold', { type: 'button' }, 'Bật hoặc tắt Long Hóa');
    dragonBtn.addEventListener('click', () => {
      sfx.unlock();
      // Giống trong trận: đang là rồng thì bấm để trở về hình người.
      if (this.dragonActive() && this.action !== 'transform') {
        this.dragonUntil = -1;
        this.fx.transformBurst(this.heroX(), VIEW.floorY, 120);
        this.setAction('combo');
        return;
      }
      if (this.form === 'dragon') this.form = 't5';
      this.dragonUntil = -1;
      this.paused = false;
      this.setAction('transform');
    });

    this.ui = h(
      'aside.lab-ui.frame',
      { 'aria-label': 'Trình xem chuyển động Kael' },
      h('header.lab-head', {}, h('div', {}, h('h2', {}, 'Trình xem chuyển động'), h('p', {}, 'Chỉ có trong chế độ nhà phát triển')), exit),
      h('div.lab-scroll', {},
        h('div.lab-label', {}, 'Tướng'),
        h(
          'div.lab-seg.lab-hero',
          { role: 'group', 'aria-label': 'Tướng' },
          h('button.lab-chip.on', { type: 'button', 'aria-pressed': 'true' }, 'Kael'),
          h('button.lab-chip', { type: 'button', onclick: () => this.scene.start('WukongLab') }, 'Ngộ Không'),
        ),
        h('div.lab-label', {}, 'Hình thái'),
        seg('Hình thái', FORM_LABELS, () => (this.dragonActive() ? 'dragon' : this.form), (v) => {
          this.form = v;
          this.dragonUntil = -1;
          if (this.action === 'transform') this.action = 'combo';
          this.restart();
        }),
        h('div.lab-row', {},
          h('div', {}, h('div.lab-label', {}, 'Hướng'), seg('Hướng', [[1, 'Phải'], [-1, 'Trái']], () => this.facing, (v) => {
            this.facing = v as 1 | -1;
            this.restart();
          })),
          h('div', {}, h('div.lab-label', {}, 'Tốc độ'), seg('Tốc độ', SPEEDS.map((s) => [s, `${String(s).replace('.', ',')}x`] as [number, string]), () => this.speed, (v) => (this.speed = v))),
        ),
        h('div.lab-label', {}, 'Động tác'),
        seg('Động tác', ACTION_LABELS, () => this.action, (v) => this.setAction(v)),
        h('div.lab-row.controls', {}, stepBack, playBtn, stepFwd),
        timeline,
        info,
        frames,
        h('div.lab-row', {}, lv100, dragonBtn),
        dragonLine,
        h('div.lab-label', {}, 'Mốc sát thương của Bách Liệt Quyền'),
        hits,
        h('div.lab-label', {}, 'Tùy chọn'),
        h('div.lab-toggles', {},
          toggle('Lặp lại', () => this.loop, (v) => (this.loop = v)),
          toggle('Hình nhân', () => this.showDummy, (v) => (this.showDummy = v)),
          toggle('Âm thanh', () => fightSettings().sound, (v) => setFightSetting('sound', v)),
          toggle('Rung màn hình', () => fightSettings().shake, (v) => setFightSetting('shake', v)),
          toggle('Giảm hiệu ứng', () => fightSettings().reducedFx, (v) => setFightSetting('reducedFx', v)),
        ),
        h('p.lab-note', {}, 'Phím cách: dừng hoặc phát. Phím trái, phải: bước từng khung.'),
      ),
    );
    document.body.append(this.ui);
    this.refs = { playBtn, timeline, playhead, info, frames, hits, dragonLine };

    // vạch các pha và mốc đòn trên thanh thời gian
    for (const ph of COMBO.phases) {
      const el = h('div.lab-phase', { 'data-ph': ph.id, title: `${ph.label}: ${ph.from} đến ${ph.to} ms` });
      el.style.left = `${(ph.from / COMBO.duration) * 100}%`;
      el.style.width = `${((ph.to - ph.from) / COMBO.duration) * 100}%`;
      timeline.append(el);
    }
    for (const hit of COMBO.hits) {
      const el = h('div.lab-mark', { class: hit.kind === 'finisher' ? 'fin' : hit.hand === 'L' ? 'left' : 'right', title: `Đòn ${hit.index}, ${hit.hand === 'L' ? 'tay trái' : 'tay phải'}, ${hit.at} ms` });
      el.style.left = `${(hit.at / COMBO.duration) * 100}%`;
      el.dataset.idx = String(hit.index);
      timeline.append(el);
      const li = h(
        'li',
        { 'data-idx': String(hit.index), title: `Bấm để nhảy tới đòn ${hit.index} (${hit.at} ms)` },
        h('span.n', {}, String(hit.index)),
        h('span.hand', { class: hit.hand === 'L' ? 'left' : 'right' }, hit.kind === 'finisher' ? 'Long Quyền' : hit.hand === 'L' ? 'Trái' : 'Phải'),
        h('span.at', {}, `${hit.at} ms`),
        h('span.mult', {}, `x${String(hit.mult).replace('.', ',')}`),
      );
      li.addEventListener('click', () => {
        if (this.heroAction() !== 'combo') this.action = 'combo';
        this.paused = true;
        this.seek(hit.at);
        this.syncUi();
      });
      hits.append(li);
    }
    playhead.style.zIndex = '3';

    this.input.keyboard?.on('keydown-SPACE', () => {
      this.paused = !this.paused;
      this.syncUi();
    });
    this.input.keyboard?.on('keydown-LEFT', () => this.step(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.step(1));
    this.syncUi();
  }

  private step(dir: 1 | -1): void {
    this.paused = true;
    if (dir > 0) this.advance(FRAME_MS);
    else {
      this.vis = Math.max(0, this.vis - FRAME_MS);
      this.seek(this.t - FRAME_MS);
    }
    this.syncUi();
  }

  private syncUi(): void {
    for (const el of Array.from(this.ui.querySelectorAll('.lab-seg')) as (HTMLElement & { sync?: () => void })[]) el.sync?.();
    this.refs.playBtn.textContent = this.paused ? 'Phát' : 'Dừng';
    const comboish = this.heroAction() === 'combo';
    this.refs.timeline.classList.toggle('combo', comboish);
  }

  private renderInfo(pose: ReturnType<typeof actionPose>, form: FormKey): void {
    const dur = this.duration();
    const t = Math.min(this.t, dur);
    this.refs.playhead.style.left = `${(t / dur) * 100}%`;
    const a = this.heroAction();
    const phaseLabel =
      a === 'combo' ? (COMBO.phases.find((p) => t >= p.from && t < p.to)?.label ?? 'Về thế chờ') : ACTION_LABELS.find(([k]) => k === this.action)?.[1] ?? '';
    const hand = pose.hand ? (pose.hand === 'L' ? 'tay trái' : 'tay phải') : 'không';
    const landed = a === 'combo' ? `${pose.landed}/13` : a === 'basic' ? `${pose.landed}/1` : 'không có';
    this.refs.info.replaceChildren(
      h('div', {}, h('span', {}, 'Đòn đã trúng'), h('strong', {}, landed)),
      h('div', {}, h('span', {}, 'Bên tay'), h('strong', { class: pose.hand === 'L' ? 'left' : pose.hand === 'R' ? 'right' : undefined }, hand)),
      h('div', {}, h('span', {}, 'Pha'), h('strong', {}, pose.frozen ? `${phaseLabel}, giữ hình va chạm` : phaseLabel)),
      h('div', {}, h('span', {}, 'Thời điểm'), h('strong', {}, `${Math.round(t)} / ${dur} ms`)),
    );
    const active = selectCombatFrame(form, pose, this.vis, a === 'run');
    this.refs.frames.textContent = `Khung: ${active} · duỗi tay ${Math.round(pose.ext * 100)}%`;
    for (const li of Array.from(this.refs.hits.children) as HTMLElement[]) {
      const idx = Number(li.dataset.idx);
      li.classList.toggle('done', a === 'combo' && idx <= pose.landed);
      li.classList.toggle('now', a === 'combo' && pose.hit?.index === idx);
    }
    for (const m of Array.from(this.refs.timeline.querySelectorAll('.lab-mark')) as HTMLElement[]) m.classList.toggle('done', a === 'combo' && Number(m.dataset.idx) <= pose.landed);
    this.refs.dragonLine.textContent = this.dragonActive() ? 'Long Hóa đang bật. Bấm nút Long Hóa lần nữa để trở về hình người.' : '';
  }
}
