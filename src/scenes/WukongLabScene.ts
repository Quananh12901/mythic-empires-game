import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { EnemyRig } from '../battle/EnemyRig';
import { FightFx } from '../battle/FightFx';
import { fightSettings, setFightSetting } from '../battle/fightSettings';
import { createFightTextures } from '../battle/fightTextures';
import { WukongPerformer, wukongCues, type WkCue, type WkPerformCtx } from '../battle/WukongPerformer';
import { WukongRig } from '../battle/WukongRig';
import type { WukongHitKind } from '../battle/BattleSim';
import { HEROES } from '../config/heroes';
import { animDuration, stepStart, WUKONG_ANIMS, WUKONG_TUNING, type AnimDef } from '../config/wukong';
import { bus } from '../core/EventBus';
import { preloadKaelFrames, allFrames } from '../heroes/kaelArt';
import {
  allWukongFrames,
  cloudFlight,
  cloudPlan,
  frameAt,
  preloadWukongFrames,
  wukongFrameFor,
  wukongArtTier,
  wukongHasTierArt,
  type CloudPlan,
  type WukongState,
} from '../heroes/wukongArt';
import { h } from '../ui/dom';

/**
 * Trình xem chuyển động Tôn Ngộ Không (chỉ trong ?dev). Dùng đúng bộ dựng hình, nhịp khung và hiệu ứng
 * của đấu trường, với đồng hồ riêng: chạy chậm 0,25x, dừng, bước từng khung hình (1/60 giây) hoặc nhảy
 * từng khung tranh, tua trên thanh thời gian.
 */

const FRAME_MS = 1000 / 60;
const LOOP_GAP = 650;
const VIEW = { floorY: 470 };
const SCALE = WUKONG_TUNING.scale.lab;
/** Tỉ lệ trình xem so với đấu trường, để khoảng cách và hiệu ứng khớp với trận. */
const K = WUKONG_TUNING.scale.lab / WUKONG_TUNING.scale.arena;
const CLOUD_DISTANCE = 420;

type LabAction = 'idle' | 'run' | 'cloud' | 'staff' | 'spin' | 'clone' | 'havoc';

const ACTIONS: [LabAction, string][] = [
  ['idle', 'Đứng chờ'],
  ['run', 'Chạy'],
  ['cloud', 'Cân Đẩu Vân'],
  ['staff', 'Thần Hầu'],
  ['spin', 'Thất Thập Nhị Biến'],
  ['clone', 'Phân Thân Thuật'],
  ['havoc', 'Đại Náo Thiên Cung'],
];

const ANIM_OF: Partial<Record<LabAction, AnimDef>> = {
  idle: WUKONG_ANIMS.idle,
  run: WUKONG_ANIMS.run,
  staff: WUKONG_ANIMS.attack,
  spin: WUKONG_ANIMS.spin,
  clone: WUKONG_ANIMS.clone,
  havoc: WUKONG_ANIMS.havoc,
};

const SPEEDS = [0.25, 0.5, 1, 2];

interface HitMark {
  at: number;
  kind: WukongHitKind;
  label: string;
}

export class WukongLabScene extends Phaser.Scene {
  private rig!: WukongRig;
  private clones: WukongRig[] = [];
  private dummy!: EnemyRig;
  private fx!: FightFx;
  private perf!: WukongPerformer;
  private floor!: Phaser.GameObjects.TileSprite;
  private ui!: HTMLElement;
  private refs: Record<string, HTMLElement> = {};

  private tier = 3;
  private facing: 1 | -1 = 1;
  private action: LabAction = 'staff';
  private speed = 1;
  private paused = false;
  private loop = true;
  private showDummy = true;
  private t = 0;
  private prevT = -1;
  private vis = 0;
  private plan: CloudPlan = cloudPlan(CLOUD_DISTANCE);
  private dummyHurtAt = -1e9;
  private dummyKnockAt = -1e9;
  private clonesShownAt = -1;

  constructor() {
    super('WukongLab');
  }

  preload(): void {
    preloadWukongFrames(this, allWukongFrames());
    // hình nhân dùng khung của Kael
    preloadKaelFrames(this, allFrames());
  }

  create(): void {
    createFightTextures(this);
    this.cameras.main.setBackgroundColor('#141a2c');
    this.drawBackdrop();
    this.dummy = new EnemyRig(this, 0.95);
    this.rig = new WukongRig(this);
    this.fx = new FightFx(this, 5000, 1);
    this.perf = new WukongPerformer(this);
    this.buildUi();
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fit, this);
      this.ui.remove();
      this.fx.clear();
      for (const c of this.clones) c.destroy();
      this.clones = [];
    });
    this.restart();
    if (import.meta.env.DEV) (window as unknown as { __wklab: WukongLabScene }).__wklab = this;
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
    const focus = { x: 140, y: 110, w: 760, h: 430 };
    const zoom = Math.min(usableW / focus.w, usableH / focus.h);
    cam.setZoom(zoom);
    cam.centerOn(focus.x + focus.w / 2 + (panelW * dpr) / 2 / zoom, focus.y + focus.h / 2 + (panelH * dpr) / 2 / zoom);
  }

  private drawBackdrop(): void {
    const g = this.add.graphics().setDepth(-10);
    g.fillGradientStyle(0x1b2340, 0x1b2340, 0x0f1424, 0x0f1424, 1);
    g.fillRect(-1000, -600, 3000, VIEW.floorY + 600);
    g.fillStyle(0x2a2620, 1);
    g.fillRect(-1000, VIEW.floorY, 3000, 800);
    if (!this.textures.exists('lab-floor')) {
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
    }
    this.floor = this.add.tileSprite(500, VIEW.floorY + 60, 4000, 120, 'lab-floor').setDepth(-9);
    const line = this.add.graphics().setDepth(-8);
    line.lineStyle(2, 0xf2c14e, 0.35);
    line.lineBetween(-1000, VIEW.floorY, 3000, VIEW.floorY);
    this.add
      .text(160, VIEW.floorY + 30, 'Đường vàng là mặt đất. Mọi khung neo ở mặt đất dưới chân.', { fontFamily: '"Be Vietnam Pro", sans-serif', fontSize: '14px', color: '#8f97b5' })
      .setDepth(-5);
  }

  // ------------------------------------------------------------ trạng thái

  private duration(): number {
    if (this.action === 'cloud') return this.plan.total;
    const a = ANIM_OF[this.action]!;
    return animDuration(a);
  }

  private looping(): boolean {
    return this.action === 'idle' || this.action === 'run';
  }

  private hitMarks(): HitMark[] {
    const T = WUKONG_TUNING;
    switch (this.action) {
      case 'staff':
        return [{ at: T.basic.hitAt, kind: 'staff', label: 'Trúng gậy' }];
      case 'cloud':
        return [{ at: this.plan.takeoff + this.plan.ride + T.candau.landHitAt, kind: 'cloud', label: 'Đáp xuống' }];
      case 'spin':
        return [
          ...T.bienhoa.spinHits.map((at, i) => ({ at, kind: 'spin' as const, label: `Lốc ${i + 1}` })),
          { at: T.bienhoa.slamAt, kind: 'slam', label: 'Nện đất' },
        ];
      case 'havoc':
        return [{ at: T.dainao.hitAt, kind: 'havoc', label: 'Gậy khổng lồ' }];
      default:
        return [];
    }
  }

  private cues(): WkCue[] {
    return this.looping() ? [] : wukongCues(this.action as WukongState, this.plan);
  }

  private heroX(): number {
    return this.facing > 0 ? 380 : 620;
  }

  private dummyX(): number {
    return this.heroX() + this.facing * WUKONG_TUNING.clone.range * K;
  }

  private restart(): void {
    this.t = 0;
    this.prevT = -1;
    this.dummyHurtAt = -1e9;
    this.dummyKnockAt = -1e9;
    this.fx.clear();
    this.clearClones(false);
  }

  private seek(t: number): void {
    this.t = Math.max(0, Math.min(this.duration(), t));
    this.prevT = this.t;
    this.dummyHurtAt = -1e9;
    this.dummyKnockAt = -1e9;
    this.fx.clear();
    this.clearClones(false);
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
    if (!this.looping() && this.t > dur + LOOP_GAP) {
      if (this.loop) {
        this.fire(this.prevT, dur + LOOP_GAP);
        this.t = 0;
        this.prevT = -1;
        this.clearClones(true);
      } else this.t = dur + LOOP_GAP;
    }
    this.fire(this.prevT, this.t);
    this.render(ms);
  }

  private ctx(): WkPerformCtx {
    const v = this.cameras.main.worldView;
    return {
      fx: this.fx,
      x: this.heroX(),
      y: VIEW.floorY,
      facing: this.facing,
      scale: SCALE,
      target: this.showDummy ? { x: this.dummyX(), groundY: VIEW.floorY } : null,
      view: { left: v.x, right: v.x + v.width, centerX: (this.heroX() + this.dummyX()) / 2, top: VIEW.floorY - 330, groundY: VIEW.floorY },
      foes: this.showDummy ? [{ x: this.dummyX(), y: VIEW.floorY }] : [],
    };
  }

  private fire(from: number, to: number): void {
    if (to <= from) return;
    const ctx = this.ctx();
    for (const c of this.cues()) if (c.at > from && c.at <= to) this.perf.cue(c, ctx);
    for (const m of this.hitMarks()) {
      if (m.at > from && m.at <= to && this.showDummy) {
        this.perf.hit(ctx, { x: this.dummyX(), y: VIEW.floorY - 100 * 0.95, groundY: VIEW.floorY }, m.kind, false);
        this.dummyHurtAt = this.vis;
        if (m.kind !== 'staff' && m.kind !== 'spin') this.dummyKnockAt = this.vis;
      }
    }
    // phân thân hiện ra đúng mốc của trận
    const spawnAt = this.action === 'clone' ? WUKONG_TUNING.phanthan.spawnAt : this.action === 'havoc' ? WUKONG_TUNING.dainao.spawnAt : -1;
    if (spawnAt >= 0 && spawnAt > from && spawnAt <= to) this.showClones(this.action === 'clone' ? 1 : 3);
  }

  private clonePos(i: number, total: number): { x: number; y: number } {
    const f = this.facing;
    const slots = total === 1 ? [[-f * 46, -34]] : [[-f * 50, -46], [-f * 50, 46], [f * 34, -64]];
    const [ox, oy] = slots[i];
    // trình xem nhìn ngang: chiều sâu đổi thành lệch dọc nhẹ
    return { x: this.heroX() + ox * K * 1.6, y: VIEW.floorY + oy * 0.35 };
  }

  private showClones(n: number): void {
    this.clearClones(false);
    for (let i = 0; i < n; i++) {
      const p = this.clonePos(i, n);
      this.clones.push(new WukongRig(this));
      this.fx.goldSmoke(p.x, p.y, K * 0.8);
    }
    this.clonesShownAt = this.vis;
  }

  /** Hết vòng: phân thân tan bằng khói vàng (trong trận là sau 8 hoặc 12 giây). */
  private clearClones(smoke: boolean): void {
    if (smoke && this.clones.length) {
      this.clones.forEach((_, i) => {
        const p = this.clonePos(i, this.clones.length);
        this.fx.goldSmoke(p.x, p.y, K * 0.8);
      });
    }
    for (const c of this.clones) c.destroy();
    this.clones = [];
    this.clonesShownAt = -1;
  }

  private state(): WukongState {
    return this.action;
  }

  private render(ms: number): void {
    const dur = this.duration();
    const t = this.looping() ? this.t : Math.min(this.t, dur);
    const inAction = this.looping() || this.t <= dur;
    const state: WukongState = inAction ? this.state() : 'idle';
    const tt = inAction ? t : this.t - dur;
    let lift = 0;
    // sàn trôi khi chạy và khi bay mây để thấy rõ chân có trượt hay không
    if (this.action === 'run') this.floor.tilePositionX += (ms / 1000) * 185 * K * this.facing;
    if (this.action === 'cloud' && inAction) {
      const f = cloudFlight(this.plan, t);
      const prev = cloudFlight(this.plan, Math.max(0, t - ms));
      this.floor.tilePositionX += (f.u - prev.u) * CLOUD_DISTANCE * K * this.facing;
      lift = f.lift * K;
      if (t > this.plan.takeoff && t < this.plan.takeoff + this.plan.ride && !this.paused) this.fx.cloudTrail(this.heroX(), VIEW.floorY - lift + 4, this.facing, ms, K);
    }
    this.fx.update(this.vis);
    const frame = wukongFrameFor(state, tt, this.plan);
    this.rig.update({
      frame, elapsed: tt,
      tier: this.tier,
      x: this.heroX(),
      y: VIEW.floorY,
      facing: this.facing,
      scale: SCALE,
      lift,
      aura: state === 'havoc' ? 1 : 0,
      time: this.vis,
      depthY: VIEW.floorY + 1,
    });
    // phân thân: đứng chờ cạnh bản thể, hào quang vàng, nhuộm vàng nhạt
    this.clones.forEach((c, i) => {
      const p = this.clonePos(i, this.clones.length);
      c.update({
        frame: frameAt(WUKONG_ANIMS.idle, this.vis - this.clonesShownAt + i * 400).frame,
        tier: this.tier,
        x: p.x,
        y: p.y,
        facing: this.facing,
        scale: SCALE,
        alpha: WUKONG_TUNING.clone.alpha,
        tint: WUKONG_TUNING.clone.tint,
        aura: 1,
        time: this.vis + i * 300,
        depthY: p.y,
      });
    });
    this.dummy.shadow.setVisible(this.showDummy);
    if (this.showDummy) {
      const hurt = Math.max(0, 1 - (this.vis - this.dummyHurtAt) / 140);
      const kAge = this.vis - this.dummyKnockAt;
      const knock = kAge < 600 ? 26 * Math.sin(Math.min(1, kAge / 600) * Math.PI) : 0;
      this.dummy.update({ look: 'shadow', x: this.dummyX(), y: VIEW.floorY, facing: (-this.facing) as 1 | -1, time: this.vis, moving: false, punchT: -1, hurt, knock, alive: true, deadT: 0 });
    } else this.dummy.update({ look: 'shadow', x: -9999, y: VIEW.floorY, facing: 1, time: 0, moving: false, punchT: -1, hurt: 0, knock: 0, alive: false, deadT: 9999 });
    this.renderInfo(frame, t, inAction);
  }

  // ------------------------------------------------------------ giao diện DOM

  private setAction(a: LabAction): void {
    this.action = a;
    this.restart();
    this.buildTimeline();
    this.syncUi();
  }

  /** Bước tranh: nhảy tới đầu khung tranh trước hoặc sau. */
  private jumpStep(dir: 1 | -1): void {
    this.paused = true;
    const starts = this.stepStarts();
    const t = Math.min(this.t, this.duration());
    let target = t;
    if (dir > 0) target = starts.find((s) => s > t + 0.5) ?? 0;
    else target = [...starts].reverse().find((s) => s < t - 0.5) ?? starts[starts.length - 1];
    this.seek(target);
    this.syncUi();
  }

  private stepStarts(): number[] {
    if (this.action === 'cloud') return [0, WUKONG_TUNING.candau.takeoff[0][1], this.plan.takeoff, this.plan.takeoff + this.plan.ride];
    const a = ANIM_OF[this.action]!;
    return a.steps.map((_, i) => stepStart(a, i));
  }

  private stepList(): { from: number; to: number; label: string }[] {
    if (this.action === 'cloud') {
      const [s0, s1] = WUKONG_TUNING.candau.takeoff;
      const p = this.plan;
      return [
        { from: 0, to: s0[1], label: `cloud${s0[0]}` },
        { from: s0[1], to: p.takeoff, label: `cloud${s1[0]}` },
        { from: p.takeoff, to: p.takeoff + p.ride, label: `cloud${WUKONG_TUNING.candau.rideFrame}` },
        { from: p.takeoff + p.ride, to: p.total, label: `cloud${WUKONG_TUNING.candau.land[0][0]}` },
      ];
    }
    const a = ANIM_OF[this.action]!;
    return a.steps.map((st, i) => ({ from: stepStart(a, i), to: stepStart(a, i) + st.ms, label: `${a.row}${st.frame}` }));
  }

  private buildTimeline(): void {
    const tl = this.refs.timeline;
    if (!tl) return;
    tl.replaceChildren(this.refs.playhead);
    const dur = this.duration();
    for (const s of this.stepList()) {
      const el = h('div.lab-phase', { 'data-ph': 'wk', title: `${s.label}: ${Math.round(s.from)} đến ${Math.round(s.to)} ms` });
      el.style.left = `${(s.from / dur) * 100}%`;
      el.style.width = `${((s.to - s.from) / dur) * 100}%`;
      el.textContent = s.label.replace(/^[a-z]+/, '');
      tl.append(el);
    }
    for (const m of this.hitMarks()) {
      const el = h('div.lab-mark', { class: 'fin', title: `${m.label}, ${m.at} ms` });
      el.style.left = `${(m.at / dur) * 100}%`;
      tl.append(el);
    }
    const steps = this.stepList();
    this.refs.steps.replaceChildren(
      ...steps.map((s, i) => {
        const li = h('li', { title: 'Bấm để nhảy tới khung này' }, h('span.n', {}, String(i + 1)), h('span.hand', {}, s.label), h('span.at', {}, `${Math.round(s.to - s.from)} ms`));
        li.addEventListener('click', () => {
          this.paused = true;
          this.seek(s.from);
          this.syncUi();
        });
        return li;
      }),
    );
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
    const stepBack = h('button.lab-btn', { type: 'button', title: 'Về khung tranh trước' }, 'Khung trước');
    const stepFwd = h('button.lab-btn', { type: 'button', title: 'Sang khung tranh sau' }, 'Khung sau');
    stepBack.addEventListener('click', () => this.jumpStep(-1));
    stepFwd.addEventListener('click', () => this.jumpStep(1));
    const tickBack = h('button.lab-btn', { type: 'button', title: 'Lùi 1/60 giây (phím trái)' }, '−1/60 s');
    const tickFwd = h('button.lab-btn', { type: 'button', title: 'Tới 1/60 giây (phím phải)' }, '+1/60 s');
    tickBack.addEventListener('click', () => this.tick(-1));
    tickFwd.addEventListener('click', () => this.tick(1));

    const timeline = h('div.lab-timeline.wk', { title: 'Bấm hoặc kéo để tua' });
    const playhead = h('div.lab-playhead');
    playhead.style.zIndex = '3';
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
    const steps = h('ol.lab-hits');
    const tierNote = h('p.lab-note');

    const exit = h('button.lab-btn.exit', { type: 'button' }, 'Về làng');
    exit.addEventListener('click', () => bus.emit('ui:leaveArena'));
    const heroSwitch = h(
      'div.lab-seg.lab-hero',
      { role: 'group', 'aria-label': 'Tướng' },
      h('button.lab-chip', { type: 'button', onclick: () => this.scene.start('AnimLab') }, 'Kael'),
      h('button.lab-chip.on', { type: 'button', 'aria-pressed': 'true' }, 'Ngộ Không'),
    );
    const def = HEROES.wukong;

    this.ui = h(
      'aside.lab-ui.frame',
      { 'aria-label': 'Trình xem chuyển động Tôn Ngộ Không' },
      h('header.lab-head', {}, h('div', {}, h('h2', {}, 'Trình xem chuyển động'), h('p', {}, 'Chỉ có trong chế độ nhà phát triển')), exit),
      h(
        'div.lab-scroll',
        {},
        h('div.lab-label', {}, 'Tướng'),
        heroSwitch,
        h('div.lab-label', {}, 'Bậc'),
        seg('Bậc', def.tierNames.map((_n, i) => [i + 1, ['I', 'II', 'III', 'IV', 'V'][i]] as [number, string]), () => this.tier, (v) => (this.tier = v)),
        tierNote,
        h(
          'div.lab-row',
          {},
          h('div', {}, h('div.lab-label', {}, 'Hướng'), seg('Hướng', [[1, 'Phải'], [-1, 'Trái']], () => this.facing, (v) => {
            this.facing = v as 1 | -1;
            this.restart();
          })),
          h('div', {}, h('div.lab-label', {}, 'Tốc độ'), seg('Tốc độ', SPEEDS.map((s) => [s, `${String(s).replace('.', ',')}x`] as [number, string]), () => this.speed, (v) => (this.speed = v))),
        ),
        h('div.lab-label', {}, 'Động tác'),
        seg('Động tác', ACTIONS, () => this.action, (v) => this.setAction(v)),
        h('div.lab-row.controls', {}, stepBack, playBtn, stepFwd),
        h('div.lab-row.controls', {}, tickBack, tickFwd),
        timeline,
        info,
        frames,
        h('div.lab-label', {}, 'Khung tranh và thời gian giữ'),
        steps,
        h('div.lab-label', {}, 'Tùy chọn'),
        h(
          'div.lab-toggles',
          {},
          toggle('Lặp lại', () => this.loop, (v) => (this.loop = v)),
          toggle('Hình nhân', () => this.showDummy, (v) => (this.showDummy = v)),
          toggle('Âm thanh', () => fightSettings().sound, (v) => setFightSetting('sound', v)),
          toggle('Rung màn hình', () => fightSettings().shake, (v) => setFightSetting('shake', v)),
          toggle('Giảm hiệu ứng', () => fightSettings().reducedFx, (v) => setFightSetting('reducedFx', v)),
        ),
        h('p.lab-note', {}, 'Phím cách: dừng hoặc phát. Phím trái, phải: bước 1/60 giây. Phân thân trong trận ở lại 8 giây (Phân Thân Thuật) hoặc 12 giây (Đại Náo Thiên Cung); trình xem cho chúng tan ở cuối mỗi vòng.'),
      ),
    );
    document.body.append(this.ui);
    this.refs = { playBtn, timeline, playhead, info, frames, steps, tierNote };
    this.buildTimeline();

    this.input.keyboard?.on('keydown-SPACE', () => {
      this.paused = !this.paused;
      this.syncUi();
    });
    this.input.keyboard?.on('keydown-LEFT', () => this.tick(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.tick(1));
    this.syncUi();
  }

  private tick(dir: 1 | -1): void {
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
    const def = HEROES.wukong;
    this.refs.tierNote.textContent = wukongHasTierArt(this.tier)
      ? `Bậc ${['I', 'II', 'III', 'IV', 'V'][this.tier - 1]}: ${def.tierNames[this.tier - 1]}. Có tranh chuyển động riêng.`
      : `Bậc ${['I', 'II', 'III', 'IV', 'V'][this.tier - 1]}: ${def.tierNames[this.tier - 1]}. Chưa có tranh bậc này, đang hiện tranh bậc ${['I', 'II', 'III', 'IV', 'V'][wukongArtTier(this.tier) - 1]}.`;
  }

  private renderInfo(frame: string, t: number, inAction: boolean): void {
    const dur = this.duration();
    const shownT = this.looping() ? ((t % dur) + dur) % dur : t;
    this.refs.playhead.style.left = `${(shownT / dur) * 100}%`;
    const list = this.stepList();
    const idx = Math.max(0, list.findIndex((s) => shownT >= s.from && shownT < s.to));
    const cur = list[idx] ?? list[list.length - 1];
    this.refs.info.replaceChildren(
      h('div', {}, h('span', {}, 'Khung'), h('strong', {}, frame)),
      h('div', {}, h('span', {}, 'Bước'), h('strong', {}, `${idx + 1}/${list.length}`)),
      h('div', {}, h('span', {}, 'Trong khung'), h('strong', {}, `${Math.round(shownT - cur.from)} / ${Math.round(cur.to - cur.from)} ms`)),
      h('div', {}, h('span', {}, 'Thời điểm'), h('strong', {}, inAction ? `${Math.round(shownT)} / ${Math.round(dur)} ms` : 'Về thế chờ')),
    );
    this.refs.frames.textContent = `Ảnh: public/assets/heroes/wukong/t${wukongArtTier(this.tier)}/${frame}.webp`;
    Array.from(this.refs.steps.children).forEach((li, i) => li.classList.toggle('now', inAction && i === idx));
  }
}
