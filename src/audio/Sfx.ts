import { fightSettings } from '../battle/fightSettings';

/**
 * Âm thanh trận đấu tổng hợp bằng WebAudio (dự án chưa có tệp âm thanh).
 * Mỗi âm được gọi đúng lúc sự kiện mô phỏng xảy ra, nên luôn khớp với hình và sát thương.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastAt = new Map<string, number>();

  /** Gọi trong một thao tác của người chơi để trình duyệt cho phép phát âm thanh. */
  unlock(): void {
    if (!this.ensure()) return;
    if (this.ctx!.state === 'suspended') void this.ctx!.resume();
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    const AC = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) as typeof AudioContext | undefined;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  private ready(tag: string, minGapMs = 0): AudioContext | null {
    if (!fightSettings().sound || !this.ensure() || this.ctx!.state !== 'running') return null;
    const now = performance.now();
    if (minGapMs && now - (this.lastAt.get(tag) ?? 0) < minGapMs) return null;
    this.lastAt.set(tag, now);
    return this.ctx;
  }

  private burst(ctx: AudioContext, opts: { dur: number; freq: number; q?: number; gain: number; type?: BiquadFilterType; delay?: number }) {
    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.value = opts.freq;
    f.Q.value = opts.q ?? 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(opts.gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + opts.dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + opts.dur + 0.02);
  }

  private tone(ctx: AudioContext, opts: { from: number; to: number; dur: number; gain: number; type?: OscillatorType; delay?: number; attack?: number }) {
    const t = ctx.currentTime + (opts.delay ?? 0);
    const o = ctx.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(opts.from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + opts.dur);
    const g = ctx.createGain();
    const a = opts.attack ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0008, t + opts.dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + opts.dur + 0.02);
  }

  /** Cú đấm: tay trái thanh hơn, tay phải nặng hơn; liên hoàn nhanh dần thì cao dần. */
  punch(hand: 'L' | 'R', kind: 'jab' | 'cross' | 'flurry', index = 0): void {
    const ctx = this.ready('punch', 18);
    if (!ctx) return;
    const rise = kind === 'flurry' ? index * 0.035 : 0;
    const base = hand === 'L' ? 1500 : 1050;
    this.burst(ctx, { dur: kind === 'flurry' ? 0.06 : 0.09, freq: base * (1 + rise), q: 1.6, gain: kind === 'flurry' ? 0.55 : 0.75 });
    this.tone(ctx, { from: (hand === 'L' ? 210 : 160) * (1 + rise), to: 70, dur: kind === 'cross' ? 0.14 : 0.09, gain: kind === 'flurry' ? 0.35 : 0.55 });
  }

  whoosh(): void {
    const ctx = this.ready('whoosh', 40);
    if (!ctx) return;
    this.burst(ctx, { dur: 0.12, freq: 2600, q: 0.7, gain: 0.12, type: 'highpass' });
  }

  /** Tụ lực: tiếng ù tăng dần trong 400 ms. */
  charge(durMs = 400): void {
    const ctx = this.ready('charge', 200);
    if (!ctx) return;
    const t = ctx.currentTime;
    const d = durMs / 1000;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(240, t + d);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + d * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0008, t + d + 0.06);
    o.connect(f).connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + d + 0.1);
  }

  /** Long Quyền: tiếng nổ trầm, rền dài. */
  boom(): void {
    const ctx = this.ready('boom', 60);
    if (!ctx) return;
    this.tone(ctx, { from: 120, to: 32, dur: 0.9, gain: 1, type: 'sine' });
    this.tone(ctx, { from: 64, to: 26, dur: 1.2, gain: 0.7, type: 'triangle', delay: 0.01 });
    this.burst(ctx, { dur: 0.5, freq: 380, q: 0.6, gain: 0.9, type: 'lowpass' });
    this.burst(ctx, { dur: 0.18, freq: 2400, q: 0.8, gain: 0.5 });
  }

  /** Dư chấn sau cú kết thúc. */
  rumble(): void {
    const ctx = this.ready('rumble', 200);
    if (!ctx) return;
    this.burst(ctx, { dur: 0.6, freq: 140, q: 0.5, gain: 0.35, type: 'lowpass' });
  }

  enemyHit(): void {
    const ctx = this.ready('enemyHit', 50);
    if (!ctx) return;
    this.burst(ctx, { dur: 0.08, freq: 700, q: 1.4, gain: 0.35 });
    this.tone(ctx, { from: 120, to: 60, dur: 0.08, gain: 0.25 });
  }

  shield(on: boolean): void {
    const ctx = this.ready('shield', 100);
    if (!ctx) return;
    if (on) {
      for (const [i, f] of [660, 880, 1320].entries()) this.tone(ctx, { from: f, to: f * 1.02, dur: 0.5, gain: 0.12, type: 'triangle', delay: i * 0.05, attack: 0.02 });
    } else this.tone(ctx, { from: 700, to: 300, dur: 0.25, gain: 0.08, type: 'triangle' });
  }

  /** Tiếng gầm khi Long Hóa. */
  roar(): void {
    const ctx = this.ready('roar', 300);
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(90, t);
    o.frequency.linearRampToValueAtTime(140, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(55, t + 1.1);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 28;
    const lg = ctx.createGain();
    lg.gain.value = 18;
    lfo.connect(lg).connect(o.frequency);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 1.2);
    o.connect(f).connect(g).connect(this.master!);
    o.start(t);
    lfo.start(t);
    o.stop(t + 1.25);
    lfo.stop(t + 1.25);
    this.burst(ctx, { dur: 1, freq: 500, q: 0.5, gain: 0.3, type: 'lowpass' });
  }

  ultimate(): void {
    const ctx = this.ready('ult', 300);
    if (!ctx) return;
    this.burst(ctx, { dur: 0.6, freq: 1800, q: 0.5, gain: 0.35, type: 'highpass' });
    this.tone(ctx, { from: 300, to: 900, dur: 0.35, gain: 0.18, type: 'triangle' });
    this.boom();
  }

  death(): void {
    const ctx = this.ready('death', 100);
    if (!ctx) return;
    this.tone(ctx, { from: 220, to: 50, dur: 0.6, gain: 0.3, type: 'triangle' });
    this.burst(ctx, { dur: 0.4, freq: 300, q: 0.6, gain: 0.3, type: 'lowpass' });
  }

  result(victory: boolean): void {
    const ctx = this.ready('result', 500);
    if (!ctx) return;
    const notes = victory ? [523, 659, 784, 1046] : [392, 330, 262];
    notes.forEach((f, i) => this.tone(ctx, { from: f, to: f, dur: 0.45, gain: 0.16, type: 'triangle', delay: i * 0.13, attack: 0.02 }));
  }

  ui(): void {
    const ctx = this.ready('ui', 40);
    if (!ctx) return;
    this.tone(ctx, { from: 900, to: 1200, dur: 0.06, gain: 0.08, type: 'triangle' });
  }
}

export const sfx = new Sfx();
