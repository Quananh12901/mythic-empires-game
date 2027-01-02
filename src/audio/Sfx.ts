import { fightSettings } from '../battle/fightSettings';
import type { HeroId } from '../config/heroes';
import { audioCore, unlockAudio } from './audioCore';

export type SunSound = 'draw' | 'cut' | 'nick' | 'dash' | 'leap' | 'crash' | 'throw' | 'catch' | 'call' | 'flare' | 'flame' | 'pull' | 'nova' | 'roar' | 'ward' | 'break' | 'weary' | 'land' | 'end';

/**
 * Tiếng động tổng hợp bằng WebAudio (dự án chưa có tệp âm thanh).
 * Mỗi âm được gọi đúng lúc sự kiện mô phỏng xảy ra, nên luôn khớp với hình và sát thương.
 */
class Sfx {
  private lastAt = new Map<string, number>();

  /** Gọi trong một thao tác của người chơi để trình duyệt cho phép phát âm thanh. */
  unlock(): void {
    unlockAudio();
  }

  private get master(): GainNode {
    return audioCore()!.sfx;
  }

  private get noise(): AudioBuffer {
    return audioCore()!.noise;
  }

  private ready(tag: string, minGapMs = 0): AudioContext | null {
    if (!fightSettings().sound || !fightSettings().sfxVolume) return null;
    const ctx = audioCore()?.ctx;
    if (!ctx || ctx.state !== 'running') return null;
    const now = performance.now();
    if (minGapMs && now - (this.lastAt.get(tag) ?? 0) < minGapMs) return null;
    this.lastAt.set(tag, now);
    return ctx;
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
    src.connect(f).connect(g).connect(this.master);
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
    o.connect(g).connect(this.master);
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

  /**
   * Đòn trúng theo vũ khí của tướng, để mỗi tướng nghe ra một kiểu: kích và rìu là thép, gậy Như Ý là gỗ bịt sắt,
   * Vân Long là nước, Megumi là bóng trầm. Côn sắt của Ngưu Ma Vương nặng và đục, dao của Nhai Tí mảnh và gắt, quạt của Gia Cát Lượng là gió,
   * lụa của Hằng Nga ngân như chuông nhỏ, phi kiếm của Thanh Sương trong như băng, trường đao của Dương Tiễn là thép trầm hơn kích.
   * Tướng đánh tay không dùng `punch`.
   */
  strike(hero: HeroId, heavy = false): void {
    if (hero === 'kael' || hero === 'diepham') {
      this.punch('R', heavy ? 'cross' : 'jab');
      return;
    }
    const ctx = this.ready('strike', 28);
    if (!ctx) return;
    const v = 0.94 + Math.random() * 0.12;
    const k = heavy ? 1.35 : 1;
    if (hero === 'lubu' || hero === 'chucuoi' || hero === 'duongtien') {
      const f = hero === 'lubu' ? 1 : hero === 'chucuoi' ? 1.35 : 0.78;
      this.burst(ctx, { dur: 0.07, freq: 4200 * v, q: 0.8, gain: 0.38 * k, type: 'highpass' });
      this.tone(ctx, { from: 1870 * f * v, to: 1790 * f * v, dur: 0.2, gain: 0.07 * k, type: 'triangle' });
      this.tone(ctx, { from: 2790 * f * v, to: 2700 * f * v, dur: 0.13, gain: 0.045 * k });
      this.tone(ctx, { from: 150, to: 60, dur: 0.12, gain: 0.45 * k });
    } else if (hero === 'wukong') {
      this.burst(ctx, { dur: 0.05, freq: 1900 * v, q: 3, gain: 0.7 * k });
      this.tone(ctx, { from: 520 * v, to: 300, dur: 0.09, gain: 0.34 * k, type: 'triangle' });
      this.tone(ctx, { from: 130, to: 58, dur: 0.12, gain: 0.42 * k });
    } else if (hero === 'vanlong') {
      this.burst(ctx, { dur: 0.2, freq: 1100 * v, q: 0.6, gain: 0.5 * k });
      this.tone(ctx, { from: 340 * v, to: 820, dur: 0.1, gain: 0.16 * k });
      this.tone(ctx, { from: 120, to: 60, dur: 0.12, gain: 0.34 * k });
    } else if (hero === 'nguumavuong') {
      this.burst(ctx, { dur: 0.1, freq: 760 * v, q: 0.9, gain: 0.75 * k });
      this.tone(ctx, { from: 118 * v, to: 42, dur: 0.22, gain: 0.62 * k });
      this.tone(ctx, { from: 640 * v, to: 610 * v, dur: 0.24, gain: 0.06 * k, type: 'triangle' });
    } else if (hero === 'nhaiti') {
      this.burst(ctx, { dur: 0.045, freq: 5200 * v, q: 0.8, gain: 0.42 * k, type: 'highpass' });
      this.burst(ctx, { dur: 0.05, freq: 3000 * v, q: 2.2, gain: 0.3 * k, delay: 0.035 });
      this.tone(ctx, { from: 260 * v, to: 90, dur: 0.07, gain: 0.26 * k });
    } else if (hero === 'giacatluong') {
      this.burst(ctx, { dur: 0.22, freq: 900 * v, q: 0.5, gain: 0.42 * k });
      this.tone(ctx, { from: 180 * v, to: 74, dur: 0.12, gain: 0.26 * k });
    } else if (hero === 'hangnga') {
      this.burst(ctx, { dur: 0.08, freq: 2300 * v, q: 0.8, gain: 0.26 * k });
      this.tone(ctx, { from: 1568 * v, to: 1560 * v, dur: 0.34, gain: 0.06 * k, type: 'triangle' });
      this.tone(ctx, { from: 200, to: 110, dur: 0.08, gain: 0.2 * k });
    } else if (hero === 'thanhsuong') {
      this.burst(ctx, { dur: 0.05, freq: 6000 * v, q: 0.7, gain: 0.3 * k, type: 'highpass' });
      this.tone(ctx, { from: 2637 * v, to: 2620 * v, dur: 0.26, gain: 0.07 * k, type: 'triangle' });
      this.tone(ctx, { from: 3951 * v, to: 3930 * v, dur: 0.14, gain: 0.04 * k });
      this.tone(ctx, { from: 170, to: 72, dur: 0.09, gain: 0.28 * k });
    } else if (hero === 'nhatthuc') {
      this.burst(ctx, { dur: 0.09, freq: 3600 * v, q: 0.8, gain: 0.34 * k, type: 'highpass' });
      this.tone(ctx, { from: 1180 * v, to: 1130 * v, dur: 0.28, gain: 0.08 * k, type: 'triangle' });
      this.burst(ctx, { dur: 0.24, freq: 620 * v, q: 0.6, gain: 0.4 * k, delay: 0.02 });
      this.tone(ctx, { from: 160, to: 48, dur: 0.16, gain: 0.5 * k });
    } else {
      this.burst(ctx, { dur: 0.14, freq: 480 * v, q: 1, gain: 0.6 * k, type: 'lowpass' });
      this.tone(ctx, { from: 210 * v, to: 62, dur: 0.2, gain: 0.36 * k, type: 'sawtooth' });
    }
  }

  /**
   * Tiếng của La Hầu. `draw`: rút lưỡi hái. `cut`, `nick`: nhát chém lớn, nhát hất nhanh. `dash`: lao đi. `leap`: bật khỏi mặt đất.
   * `crash`: giáng xuống. `throw`, `catch`: ném và bắt lưỡi hái. `call`: gọi lửa. `flare`: một đốm lửa nổ. `flame`: vành lửa phun.
   * `pull`: mặt trời đen hút. `nova`: mặt trời nổ. `roar`: gầm. `ward`, `break`: dựng khiên, vỡ khiên. `weary`: quỵ xuống.
   * `end`: gục hẳn. `land`: người đổ xuống đất.
   */
  eclipse(kind: SunSound): void {
    const ctx = this.ready(`eclipse:${kind}`, kind === 'flare' ? 70 : 110);
    if (!ctx) return;
    switch (kind) {
      case 'draw':
        this.burst(ctx, { dur: 0.3, freq: 5600, q: 0.7, gain: 0.13, type: 'highpass' });
        this.tone(ctx, { from: 820, to: 1720, dur: 0.26, gain: 0.03, type: 'sawtooth', attack: 0.05 });
        this.tone(ctx, { from: 58, to: 104, dur: 0.55, gain: 0.3, attack: 0.16 });
        break;
      case 'cut':
        this.burst(ctx, { dur: 0.36, freq: 680, q: 0.55, gain: 0.7 });
        this.burst(ctx, { dur: 0.13, freq: 4700, q: 0.7, gain: 0.34, type: 'highpass' });
        this.tone(ctx, { from: 1240, to: 1190, dur: 0.6, gain: 0.07, type: 'triangle', delay: 0.02 });
        this.tone(ctx, { from: 172, to: 40, dur: 0.38, gain: 0.7 });
        break;
      case 'nick':
        this.burst(ctx, { dur: 0.22, freq: 980, q: 0.6, gain: 0.5 });
        this.burst(ctx, { dur: 0.08, freq: 5200, q: 0.7, gain: 0.26, type: 'highpass' });
        this.tone(ctx, { from: 1480, to: 1430, dur: 0.36, gain: 0.05, type: 'triangle' });
        this.tone(ctx, { from: 190, to: 62, dur: 0.2, gain: 0.45 });
        break;
      case 'dash':
        this.burst(ctx, { dur: 0.34, freq: 1250, q: 0.5, gain: 0.6 });
        this.tone(ctx, { from: 340, to: 66, dur: 0.3, gain: 0.17, type: 'sawtooth' });
        this.burst(ctx, { dur: 0.5, freq: 280, q: 0.5, gain: 0.5, type: 'lowpass' });
        break;
      case 'leap':
        this.tone(ctx, { from: 56, to: 250, dur: 0.32, gain: 0.4 });
        this.burst(ctx, { dur: 0.4, freq: 380, q: 0.5, gain: 0.6, type: 'lowpass' });
        this.burst(ctx, { dur: 0.7, freq: 2500, q: 0.6, gain: 0.11, delay: 0.06 });
        break;
      case 'crash':
        this.tone(ctx, { from: 96, to: 21, dur: 1, gain: 0.95 });
        this.burst(ctx, { dur: 0.75, freq: 230, q: 0.5, gain: 0.85, type: 'lowpass' });
        this.burst(ctx, { dur: 0.09, freq: 1500, q: 0.8, gain: 0.6 });
        for (let i = 0; i < 5; i++) this.burst(ctx, { dur: 0.08, freq: 700 + Math.random() * 1500, q: 1.6, gain: 0.2, delay: 0.12 + i * 0.07 + Math.random() * 0.04 });
        break;
      case 'throw':
        this.burst(ctx, { dur: 0.34, freq: 920, q: 0.6, gain: 0.5 });
        this.tone(ctx, { from: 230, to: 640, dur: 0.24, gain: 0.12, type: 'sawtooth' });
        for (let i = 0; i < 4; i++) this.burst(ctx, { dur: 0.09, freq: 1700, q: 1.4, gain: 0.16, delay: 0.16 + i * 0.13 });
        break;
      case 'catch':
        this.burst(ctx, { dur: 0.05, freq: 2300, q: 2, gain: 0.65 });
        this.tone(ctx, { from: 1010, to: 985, dur: 0.44, gain: 0.08, type: 'triangle' });
        this.tone(ctx, { from: 126, to: 56, dur: 0.16, gain: 0.45 });
        break;
      case 'call':
        for (const [i, f] of [196, 233, 294].entries()) this.tone(ctx, { from: f * 0.98, to: f, dur: 0.75, gain: 0.09, type: 'triangle', delay: i * 0.08, attack: 0.03 });
        this.burst(ctx, { dur: 0.6, freq: 460, q: 0.5, gain: 0.36, type: 'lowpass' });
        break;
      case 'flare':
        this.burst(ctx, { dur: 0.18, freq: 860 + Math.random() * 300, q: 0.7, gain: 0.42 });
        this.tone(ctx, { from: 132, to: 38, dur: 0.24, gain: 0.5 });
        break;
      case 'flame':
        this.burst(ctx, { dur: 0.75, freq: 500, q: 0.5, gain: 0.7 });
        this.burst(ctx, { dur: 0.5, freq: 3100, q: 0.6, gain: 0.11, type: 'highpass' });
        this.tone(ctx, { from: 82, to: 28, dur: 0.65, gain: 0.7 });
        break;
      case 'pull':
        this.tone(ctx, { from: 38, to: 92, dur: 0.95, gain: 0.5, attack: 0.32 });
        this.tone(ctx, { from: 640, to: 170, dur: 0.95, gain: 0.05, type: 'sawtooth', attack: 0.22 });
        this.burst(ctx, { dur: 0.95, freq: 300, q: 0.8, gain: 0.28 });
        break;
      case 'nova':
        this.tone(ctx, { from: 112, to: 20, dur: 1.8, gain: 1 });
        this.burst(ctx, { dur: 1.5, freq: 200, q: 0.5, gain: 1, type: 'lowpass' });
        this.burst(ctx, { dur: 0.14, freq: 1900, q: 0.7, gain: 0.85 });
        for (const [i, f] of [98, 147, 196, 294].entries()) this.tone(ctx, { from: f, to: f * 0.98, dur: 1.6, gain: 0.09, type: 'triangle', delay: i * 0.02, attack: 0.02 });
        for (let i = 0; i < 6; i++) this.burst(ctx, { dur: 0.1, freq: 500 + Math.random() * 1700, q: 1.3, gain: 0.24, delay: 0.16 + i * 0.09 + Math.random() * 0.05 });
        break;
      case 'roar':
        this.tone(ctx, { from: 92, to: 56, dur: 1.15, gain: 0.32, type: 'sawtooth', attack: 0.09 });
        this.tone(ctx, { from: 138, to: 82, dur: 1.1, gain: 0.16, type: 'sawtooth', attack: 0.09 });
        this.burst(ctx, { dur: 1.1, freq: 420, q: 0.6, gain: 0.65 });
        this.tone(ctx, { from: 46, to: 31, dur: 1.3, gain: 0.7, attack: 0.05 });
        break;
      case 'ward':
        for (const [i, f] of [392, 523, 784].entries()) this.tone(ctx, { from: f, to: f * 1.01, dur: 1, gain: 0.05, type: 'triangle', delay: i * 0.07, attack: 0.08 });
        this.tone(ctx, { from: 58, to: 86, dur: 0.9, gain: 0.45, attack: 0.12 });
        break;
      case 'break':
        this.burst(ctx, { dur: 0.32, freq: 3700, q: 0.6, gain: 0.55, type: 'highpass' });
        for (let i = 0; i < 9; i++) {
          const f = 1400 + Math.random() * 2600;
          this.tone(ctx, { from: f, to: f * 0.985, dur: 0.24 + Math.random() * 0.3, gain: 0.055, type: 'triangle', delay: i * 0.024 });
        }
        this.tone(ctx, { from: 168, to: 28, dur: 0.7, gain: 0.85 });
        break;
      case 'weary':
        this.tone(ctx, { from: 152, to: 46, dur: 0.95, gain: 0.11, type: 'sawtooth', attack: 0.06 });
        this.burst(ctx, { dur: 0.65, freq: 250, q: 0.5, gain: 0.5, type: 'lowpass' });
        break;
      case 'land':
        this.tone(ctx, { from: 72, to: 23, dur: 0.65, gain: 0.95 });
        this.burst(ctx, { dur: 0.5, freq: 220, q: 0.5, gain: 0.75, type: 'lowpass' });
        break;
      case 'end':
        this.tone(ctx, { from: 134, to: 20, dur: 2.2, gain: 0.95 });
        this.burst(ctx, { dur: 1.7, freq: 280, q: 0.5, gain: 0.7, type: 'lowpass' });
        for (const [i, f] of [147, 220, 294, 440].entries()) this.tone(ctx, { from: f * 0.99, to: f, dur: 2.3, gain: 0.07, type: 'triangle', delay: 0.3 + i * 0.09, attack: 0.3 });
        break;
    }
  }

  /** Cồng đồng của Ngưu Ma Vương: đục, rung lâu. */
  gong(big = false): void {
    const ctx = this.ready('gong', 180);
    if (!ctx) return;
    const f = big ? 82 : 110, k = big ? 1 : 0.7, dur = big ? 1.7 : 1.1;
    for (const [m, g] of [[1, 0.42], [1.52, 0.2], [2.41, 0.13], [3.3, 0.07]] as const) this.tone(ctx, { from: f * m * 1.02, to: f * m, dur: dur / Math.sqrt(m), gain: g * k, type: 'triangle', attack: 0.012 });
    this.burst(ctx, { dur: 0.3, freq: 320, q: 0.6, gain: 0.4 * k, type: 'lowpass' });
  }

  /** Hàm rồng khép lại: hai hàng răng chạm nhau rồi một tiếng trầm. */
  bite(): void {
    const ctx = this.ready('bite', 200);
    if (!ctx) return;
    this.burst(ctx, { dur: 0.04, freq: 2600, q: 1.8, gain: 0.8 });
    this.burst(ctx, { dur: 0.06, freq: 1500, q: 1.2, gain: 0.7, delay: 0.03 });
    this.tone(ctx, { from: 170, to: 36, dur: 0.5, gain: 0.85, delay: 0.02 });
    this.burst(ctx, { dur: 0.4, freq: 300, q: 0.6, gain: 0.6, type: 'lowpass', delay: 0.03 });
  }

  /** Dây đàn của Gia Cát Lượng, thang ngũ cung; `i` là nốt thứ mấy. */
  zither(i = 0): void {
    const ctx = this.ready('zither', 60);
    if (!ctx) return;
    const f = [220, 262, 330, 392, 440, 523, 659][((i % 7) + 7) % 7];
    this.tone(ctx, { from: f * 1.012, to: f, dur: 0.75, gain: 0.2, type: 'triangle' });
    this.tone(ctx, { from: f * 2.004, to: f * 2, dur: 0.4, gain: 0.08 });
    this.burst(ctx, { dur: 0.03, freq: 2400, q: 1.5, gain: 0.16 });
  }

  /** Chuông trăng của Hằng Nga; `i` là nốt thứ mấy. */
  moonBell(i = 0): void {
    const ctx = this.ready('moonBell', 60);
    if (!ctx) return;
    const f = [784, 988, 1175, 1319, 1568][((i % 5) + 5) % 5];
    this.tone(ctx, { from: f, to: f, dur: 0.95, gain: 0.13, attack: 0.006 });
    this.tone(ctx, { from: f * 2.76, to: f * 2.75, dur: 0.4, gain: 0.04, attack: 0.004 });
  }

  /** Chày thỏ ngọc nện vào cối đá. */
  pound(): void {
    const ctx = this.ready('pound', 90);
    if (!ctx) return;
    this.burst(ctx, { dur: 0.05, freq: 1250, q: 3, gain: 0.55 });
    this.tone(ctx, { from: 420, to: 210, dur: 0.1, gain: 0.32, type: 'triangle' });
  }

  /** Kiếm ngân của Thanh Sương: `i` càng lớn càng cao. */
  swordSong(i = 0): void {
    const ctx = this.ready('swordSong', 45);
    if (!ctx) return;
    const f = 1480 * Math.pow(2, Math.min(12, i) / 12);
    this.burst(ctx, { dur: 0.09, freq: 5200, q: 0.8, gain: 0.16, type: 'highpass' });
    this.tone(ctx, { from: f * 0.9, to: f * 1.12, dur: 0.16, gain: 0.06, type: 'triangle' });
    this.tone(ctx, { from: f * 1.5, to: f * 1.52, dur: 0.34, gain: 0.03, delay: 0.03 });
  }

  /**
   * Tiếng của Dương Tiễn. `hawk`: chim ưng thét. `open`, `gaze`, `shut`: mắt trời mở, nhìn, khép. `cut`: một vạch thép ngân rồi lặng.
   * `thunder`: sét đen. `ray`: tia mắt thứ ba. `grow`: hóa Pháp Tướng.
   * Dạng Pháp Tướng: `sweep` lưỡi đao lớn quét qua, `chain` xích rơi, `yank` xích giật, `howl` chó trời tru, `gulp` nuốt mặt trời, `growl` gầm gừ trong bóng tối,
   * `crunch` hai hàm khép lại, `write` ghi tên lên Phong Thần Bảng, `ward` đòn nặng bị chặn bớt.
   */
  heaven(kind: 'hawk' | 'open' | 'gaze' | 'shut' | 'cut' | 'thunder' | 'ray' | 'grow' | 'sweep' | 'chain' | 'yank' | 'howl' | 'gulp' | 'growl' | 'crunch' | 'write' | 'ward'): void {
    const ctx = this.ready(`heaven:${kind}`, 90);
    if (!ctx) return;
    switch (kind) {
      case 'hawk':
        this.tone(ctx, { from: 1900, to: 3100, dur: 0.11, gain: 0.09, type: 'sawtooth', attack: 0.02 });
        this.tone(ctx, { from: 3150, to: 1750, dur: 0.42, gain: 0.1, type: 'sawtooth', delay: 0.09, attack: 0.02 });
        this.burst(ctx, { dur: 0.4, freq: 3400, q: 3, gain: 0.16, delay: 0.08 });
        break;
      case 'open':
        this.tone(ctx, { from: 41, to: 58, dur: 1.5, gain: 0.75, attack: 0.18 });
        this.tone(ctx, { from: 87, to: 82, dur: 1.4, gain: 0.3, type: 'triangle', attack: 0.12 });
        for (const [i, f] of [233, 349, 494, 740].entries()) this.tone(ctx, { from: f, to: f * 1.03, dur: 1.2, gain: 0.05, type: 'triangle', delay: i * 0.05, attack: 0.2 });
        this.burst(ctx, { dur: 0.7, freq: 220, q: 0.5, gain: 0.5, type: 'lowpass' });
        break;
      case 'gaze':
        this.tone(ctx, { from: 160, to: 620, dur: 0.44, gain: 0.13, type: 'sawtooth', attack: 0.03 });
        this.tone(ctx, { from: 2400, to: 3600, dur: 0.42, gain: 0.05, attack: 0.03 });
        this.burst(ctx, { dur: 0.46, freq: 2800, q: 0.7, gain: 0.3 });
        break;
      case 'shut':
        this.burst(ctx, { dur: 0.05, freq: 900, q: 1, gain: 0.7 });
        this.tone(ctx, { from: 120, to: 30, dur: 0.3, gain: 0.6 });
        break;
      case 'cut':
        this.burst(ctx, { dur: 0.09, freq: 6800, q: 0.7, gain: 0.26, type: 'highpass' });
        this.tone(ctx, { from: 3520, to: 3490, dur: 0.75, gain: 0.05, type: 'triangle' });
        this.tone(ctx, { from: 5274, to: 5250, dur: 0.5, gain: 0.025 });
        break;
      case 'thunder':
        this.burst(ctx, { dur: 0.06, freq: 3800, q: 0.7, gain: 0.8 });
        for (let i = 0; i < 4; i++) this.burst(ctx, { dur: 0.07, freq: 900 + Math.random() * 1600, q: 1.4, gain: 0.42, delay: 0.05 + i * 0.055 + Math.random() * 0.03 });
        this.tone(ctx, { from: 78, to: 24, dur: 1.1, gain: 0.85 });
        this.burst(ctx, { dur: 0.9, freq: 190, q: 0.5, gain: 0.6, type: 'lowpass' });
        break;
      case 'ray':
        this.burst(ctx, { dur: 0.08, freq: 5200, q: 0.8, gain: 0.3, type: 'highpass' });
        this.tone(ctx, { from: 2500, to: 700, dur: 0.17, gain: 0.12, type: 'sawtooth' });
        this.tone(ctx, { from: 180, to: 60, dur: 0.16, gain: 0.35 });
        break;
      case 'grow':
        this.tone(ctx, { from: 46, to: 92, dur: 0.8, gain: 0.6, attack: 0.1 });
        for (const [i, f] of [110, 165, 220].entries()) this.tone(ctx, { from: f * 0.97, to: f, dur: 1.1, gain: 0.12, type: 'sawtooth', delay: i * 0.06, attack: 0.09 });
        this.burst(ctx, { dur: 0.8, freq: 260, q: 0.5, gain: 0.55, type: 'lowpass' });
        break;
      case 'sweep':
        this.burst(ctx, { dur: 0.32, freq: 620, q: 0.6, gain: 0.5 });
        this.burst(ctx, { dur: 0.2, freq: 3200, q: 0.7, gain: 0.14, type: 'highpass', delay: 0.05 });
        this.tone(ctx, { from: 190, to: 66, dur: 0.3, gain: 0.26 });
        break;
      case 'chain':
        for (let i = 0; i < 9; i++) {
          const at = i * 0.032 + Math.random() * 0.014, f = 1500 + Math.random() * 1500;
          this.burst(ctx, { dur: 0.035, freq: f * 1.6, q: 2.4, gain: 0.34, delay: at });
          this.tone(ctx, { from: f, to: f * 0.97, dur: 0.09, gain: 0.05, type: 'triangle', delay: at });
        }
        this.tone(ctx, { from: 96, to: 44, dur: 0.4, gain: 0.5, delay: 0.24 });
        break;
      case 'yank':
        this.tone(ctx, { from: 70, to: 260, dur: 0.17, gain: 0.2, type: 'sawtooth', attack: 0.02 });
        for (let i = 0; i < 5; i++) this.burst(ctx, { dur: 0.03, freq: 2400 + i * 500, q: 2.2, gain: 0.32, delay: i * 0.028 });
        this.tone(ctx, { from: 1320, to: 1290, dur: 0.4, gain: 0.05, type: 'triangle', delay: 0.15 });
        break;
      case 'howl':
        // Tru lên cao, giữ một nhịp rồi rơi xuống. Hai giọng lệch nhau để nghe như cả bầy.
        for (const [k, g, late] of [[1, 0.13, 0], [1.5, 0.05, 0.03], [0.5, 0.12, 0]] as const) {
          this.tone(ctx, { from: 230 * k, to: 540 * k, dur: 0.36, gain: g, type: 'sawtooth', attack: 0.08, delay: late });
          this.tone(ctx, { from: 545 * k, to: 330 * k, dur: 0.75, gain: g, type: 'sawtooth', attack: 0.03, delay: 0.3 + late });
        }
        this.burst(ctx, { dur: 0.9, freq: 700, q: 0.8, gain: 0.16 });
        break;
      case 'gulp':
        this.burst(ctx, { dur: 0.05, freq: 1300, q: 1.4, gain: 0.8 });
        this.tone(ctx, { from: 340, to: 24, dur: 0.75, gain: 0.95 });
        this.burst(ctx, { dur: 0.5, freq: 240, q: 0.6, gain: 0.7, type: 'lowpass' });
        break;
      case 'growl':
        for (let i = 0; i < 13; i++) this.burst(ctx, { dur: 0.05, freq: 150 + Math.random() * 90, q: 1.6, gain: 0.5 - Math.abs(i - 6) * 0.045, type: 'lowpass', delay: i * 0.036 });
        this.tone(ctx, { from: 62, to: 48, dur: 0.55, gain: 0.3, type: 'sawtooth', attack: 0.09 });
        break;
      case 'crunch':
        for (const [i, f] of [2900, 1700, 2300, 1200].entries()) this.burst(ctx, { dur: 0.045, freq: f, q: 1.6, gain: 0.8, delay: i * 0.022 });
        this.tone(ctx, { from: 210, to: 27, dur: 0.95, gain: 0.95, delay: 0.02 });
        this.burst(ctx, { dur: 0.75, freq: 260, q: 0.5, gain: 0.7, type: 'lowpass', delay: 0.02 });
        break;
      case 'write':
        this.burst(ctx, { dur: 0.16, freq: 3600, q: 0.8, gain: 0.12, type: 'highpass' });
        this.tone(ctx, { from: 587, to: 587, dur: 0.6, gain: 0.08, type: 'triangle', delay: 0.3, attack: 0.008 });
        this.tone(ctx, { from: 880, to: 880, dur: 0.5, gain: 0.05, type: 'triangle', delay: 0.36, attack: 0.008 });
        break;
      case 'ward':
        this.tone(ctx, { from: 440, to: 436, dur: 0.4, gain: 0.12, type: 'triangle' });
        this.tone(ctx, { from: 1108, to: 1100, dur: 0.24, gain: 0.05 });
        this.burst(ctx, { dur: 0.07, freq: 1500, q: 1.4, gain: 0.3 });
        break;
    }
  }

  // ------------------------------------------------------------ làng và học tập

  /** Thu hoạch. Thu tất cả phát nhiều sự kiện một lúc nên giãn cách để nghe như đồng xu rơi liên tiếp. */
  coin(): void {
    const ctx = this.ready('coin', 70);
    if (!ctx) return;
    this.tone(ctx, { from: 1318, to: 1318, dur: 0.09, gain: 0.12, type: 'triangle' });
    this.tone(ctx, { from: 1976, to: 1976, dur: 0.28, gain: 0.12, type: 'triangle', delay: 0.06 });
  }

  /** Đặt móng: hai nhát búa. */
  build(): void {
    const ctx = this.ready('build', 120);
    if (!ctx) return;
    for (const d of [0, 0.16]) {
      this.burst(ctx, { dur: 0.06, freq: 1500, q: 2.5, gain: 0.6, delay: d });
      this.tone(ctx, { from: 190, to: 80, dur: 0.1, gain: 0.4, delay: d });
    }
  }

  private chime(ctx: AudioContext, notes: number[], step: number, dur: number, gain: number): void {
    notes.forEach((f, i) => {
      this.tone(ctx, { from: f, to: f, dur, gain, type: 'triangle', delay: i * step, attack: 0.01 });
      this.tone(ctx, { from: f * 2, to: f * 2, dur: dur * 0.6, gain: gain * 0.3, delay: i * step, attack: 0.01 });
    });
  }

  /** Ngôi sao rơi vào chỗ ở bảng kết quả: ngôi sau cao hơn ngôi trước. */
  star(index = 0): void {
    const ctx = this.ready('star', 60);
    if (ctx) this.chime(ctx, [784 * 2 ** (index / 3)], 0, 0.5, 0.15);
  }

  /** Xây hoặc nâng cấp xong. */
  done(): void {
    const ctx = this.ready('done', 250);
    if (ctx) this.chime(ctx, [587, 740, 880], 0.09, 0.4, 0.13);
  }

  /** Công trình tiến hóa, tướng thức tỉnh. */
  fanfare(): void {
    const ctx = this.ready('fanfare', 600);
    if (!ctx) return;
    this.chime(ctx, [392, 494, 587, 784, 988, 1175], 0.11, 0.75, 0.14);
    this.tone(ctx, { from: 98, to: 96, dur: 1.2, gain: 0.35, type: 'triangle' });
  }

  /** Người chơi lên cấp. */
  levelUp(): void {
    const ctx = this.ready('levelUp', 400);
    if (!ctx) return;
    this.chime(ctx, [523, 659, 784, 1046, 1318], 0.075, 0.6, 0.13);
  }

  /** Tiếng nền ngắn của từng cảnh phim mở đầu. */
  story(kind: 'chime' | 'storm' | 'ember' | 'dawn'): void {
    const ctx = this.ready('story', 300);
    if (!ctx) return;
    if (kind === 'storm') {
      this.burst(ctx, { dur: 2.6, freq: 120, q: 0.6, gain: 0.7, type: 'lowpass' });
      this.tone(ctx, { from: 73, to: 49, dur: 3.2, gain: 0.3, type: 'triangle', attack: 0.5 });
      this.burst(ctx, { dur: 1.2, freq: 2600, q: 0.5, gain: 0.05, delay: 0.7 });
    } else if (kind === 'ember') {
      for (let i = 0; i < 9; i++) this.burst(ctx, { dur: 0.07, freq: 1500 + Math.random() * 1800, q: 3, gain: 0.09, delay: 0.3 + i * (0.16 + Math.random() * 0.2) });
      this.tone(ctx, { from: 196, to: 220, dur: 2.8, gain: 0.07, attack: 0.9 });
    } else if (kind === 'dawn') {
      this.chime(ctx, [294, 392, 494, 587, 784], 0.24, 1.7, 0.11);
      this.tone(ctx, { from: 98, to: 98, dur: 3.4, gain: 0.2, type: 'triangle', attack: 0.7 });
    } else {
      this.chime(ctx, [392, 587, 784, 988], 0.3, 1.8, 0.09);
      this.tone(ctx, { from: 131, to: 131, dur: 3.2, gain: 0.1, attack: 0.8 });
    }
  }

  /** Trả lời đúng: chuỗi đúng càng dài thì càng cao. */
  correct(streak = 1): void {
    const ctx = this.ready('answer', 100);
    if (!ctx) return;
    const k = 2 ** (Math.min(7, Math.max(0, streak - 1)) / 12);
    this.chime(ctx, [659 * k, 988 * k], 0.09, 0.4, 0.16);
  }

  /** Trả lời sai: nhẹ, không gắt. */
  wrong(): void {
    const ctx = this.ready('answer', 100);
    if (!ctx) return;
    this.tone(ctx, { from: 294, to: 277, dur: 0.18, gain: 0.16, type: 'triangle', attack: 0.015 });
    this.tone(ctx, { from: 233, to: 208, dur: 0.32, gain: 0.16, type: 'triangle', delay: 0.14, attack: 0.015 });
  }

  // ------------------------------------------------------------ trận đấu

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
    o.connect(f).connect(g).connect(this.master);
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
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    lfo.start(t);
    o.stop(t + 1.25);
    lfo.stop(t + 1.25);
    this.burst(ctx, { dur: 1, freq: 500, q: 0.5, gain: 0.3, type: 'lowpass' });
  }

  /**
   * Hai chiêu cuối của Kael. Bão Quyền: `rush` lao đi, `step` mỗi lần lướt, `coil` nén lại, `blast` cú đấm nổ.
   * Pháp Tướng Quyền: `rise` bật lên, `giant` pháp tướng gầm, `fist` mỗi nắm đấm lửa cắm xuống, `merge` nhập vào người, `crash` cú rơi cuối.
   */
  dragon(kind: 'rush' | 'step' | 'coil' | 'blast' | 'rise' | 'giant' | 'fist' | 'merge' | 'crash', i = 0): void {
    const ctx = this.ready(`dragon:${kind}`, kind === 'fist' ? 45 : 60);
    if (!ctx) return;
    switch (kind) {
      case 'rush':
        this.burst(ctx, { dur: 0.26, freq: 1500, q: 0.5, gain: 0.5 });
        this.burst(ctx, { dur: 0.16, freq: 4200, q: 0.7, gain: 0.16, type: 'highpass' });
        this.tone(ctx, { from: 90, to: 300, dur: 0.18, gain: 0.3 });
        break;
      case 'step':
        this.burst(ctx, { dur: 0.07, freq: 2100 + 190 * i, q: 0.9, gain: 0.34 });
        this.tone(ctx, { from: 420 + 34 * i, to: 150, dur: 0.07, gain: 0.1, type: 'triangle' });
        break;
      case 'coil':
        this.tone(ctx, { from: 46, to: 150, dur: 0.28, gain: 0.5, attack: 0.2 });
        this.tone(ctx, { from: 180, to: 760, dur: 0.27, gain: 0.05, type: 'sawtooth', attack: 0.2 });
        this.burst(ctx, { dur: 0.26, freq: 800, q: 1.4, gain: 0.2 });
        break;
      case 'blast':
        this.tone(ctx, { from: 150, to: 24, dur: 0.95, gain: 1 });
        this.burst(ctx, { dur: 0.55, freq: 260, q: 0.5, gain: 0.95, type: 'lowpass' });
        this.burst(ctx, { dur: 0.08, freq: 2300, q: 0.7, gain: 0.8 });
        for (let k = 0; k < 8; k++) this.burst(ctx, { dur: 0.05, freq: 1300 + 160 * k, q: 1.5, gain: 0.3, delay: k * 0.014 });
        break;
      case 'rise':
        this.tone(ctx, { from: 54, to: 210, dur: 0.42, gain: 0.5, attack: 0.16 });
        this.burst(ctx, { dur: 0.6, freq: 420, q: 0.5, gain: 0.55, type: 'lowpass', delay: 0.12 });
        this.burst(ctx, { dur: 0.7, freq: 2700, q: 0.6, gain: 0.1, delay: 0.2 });
        break;
      case 'giant':
        this.tone(ctx, { from: 74, to: 42, dur: 1.25, gain: 0.42, type: 'sawtooth', attack: 0.07 });
        this.tone(ctx, { from: 112, to: 61, dur: 1.2, gain: 0.22, type: 'sawtooth', attack: 0.07 });
        this.burst(ctx, { dur: 1.1, freq: 340, q: 0.6, gain: 0.75 });
        this.burst(ctx, { dur: 0.9, freq: 1900, q: 0.5, gain: 0.12, delay: 0.05 });
        break;
      case 'fist':
        this.burst(ctx, { dur: 0.16, freq: (i % 2 ? 620 : 820) + Math.random() * 180, q: 0.7, gain: 0.5 });
        this.tone(ctx, { from: i % 2 ? 128 : 156, to: 40, dur: 0.22, gain: 0.55 });
        break;
      case 'merge':
        this.tone(ctx, { from: 82, to: 460, dur: 0.4, gain: 0.3, attack: 0.3 });
        this.burst(ctx, { dur: 0.42, freq: 1300, q: 0.9, gain: 0.3 });
        this.burst(ctx, { dur: 0.3, freq: 3600, q: 0.7, gain: 0.14, type: 'highpass', delay: 0.16 });
        break;
      case 'crash':
        this.tone(ctx, { from: 124, to: 20, dur: 1.9, gain: 1 });
        this.tone(ctx, { from: 86, to: 38, dur: 1.3, gain: 0.24, type: 'sawtooth', attack: 0.05 });
        this.burst(ctx, { dur: 1.4, freq: 190, q: 0.5, gain: 1, type: 'lowpass' });
        this.burst(ctx, { dur: 0.12, freq: 1800, q: 0.7, gain: 0.85 });
        for (let k = 0; k < 8; k++) this.burst(ctx, { dur: 0.1, freq: 480 + Math.random() * 1700, q: 1.3, gain: 0.24, delay: 0.14 + k * 0.08 + Math.random() * 0.05 });
        break;
    }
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

  // ------------------------------------------------------------ đánh làng

  /** Tháp canh bắn. Cả chục tháp bắn cùng lúc nên âm nhỏ và mỗi loại đạn có khoảng nghỉ riêng. */
  shot(kind: 'arrow' | 'ball' | 'stone' | 'frost' | 'bolt' | 'spark' | 'spikes'): void {
    const ctx = this.ready(`shot:${kind}`, kind === 'arrow' ? 110 : 170);
    if (!ctx) return;
    if (kind === 'arrow') this.burst(ctx, { dur: 0.07, freq: 3200, q: 0.8, gain: 0.07, type: 'highpass' });
    else if (kind === 'frost') this.tone(ctx, { from: 1500, to: 720, dur: 0.18, gain: 0.05, type: 'triangle' });
    else if (kind === 'spark') {
      this.burst(ctx, { dur: 0.16, freq: 3600, q: 0.7, gain: 0.14, type: 'highpass' });
      this.tone(ctx, { from: 900, to: 180, dur: 0.12, gain: 0.05, type: 'sawtooth' });
    } else {
      const heavy = kind === 'stone' ? 0.3 : 0.16;
      this.tone(ctx, { from: kind === 'bolt' ? 260 : 150, to: 48, dur: heavy, gain: 0.24 });
      this.burst(ctx, { dur: heavy, freq: kind === 'bolt' ? 1500 : 620, q: 0.7, gain: 0.2, type: kind === 'bolt' ? 'bandpass' : 'lowpass' });
    }
  }

  /** Tường vỡ, nhà sập. */
  crumble(big: boolean): void {
    const ctx = this.ready(big ? 'crumble' : 'crumbs', big ? 120 : 90);
    if (!ctx) return;
    this.burst(ctx, { dur: big ? 0.7 : 0.25, freq: big ? 420 : 800, q: 0.5, gain: big ? 0.55 : 0.2, type: 'lowpass' });
    this.burst(ctx, { dur: big ? 0.3 : 0.12, freq: 1700, q: 0.9, gain: big ? 0.2 : 0.1, delay: 0.03 });
    if (big) this.tone(ctx, { from: 95, to: 34, dur: 0.6, gain: 0.45 });
  }

  /** Một người lính nhảy xuống sân. */
  drop(): void {
    const ctx = this.ready('drop', 70);
    if (!ctx) return;
    this.tone(ctx, { from: 330, to: 150, dur: 0.1, gain: 0.13, type: 'triangle' });
    this.burst(ctx, { dur: 0.08, freq: 900, q: 0.8, gain: 0.09 });
  }

  /** Tù và nổi lên khi người lính đầu tiên xuống sân. */
  horn(): void {
    const ctx = this.ready('horn', 800);
    if (!ctx) return;
    for (const [f, delay, dur] of [[147, 0, 0.5], [220, 0.34, 0.9]] as const) {
      this.tone(ctx, { from: f, to: f * 1.01, dur, gain: 0.16, type: 'sawtooth', delay, attack: 0.07 });
      this.tone(ctx, { from: f * 2, to: f * 2.02, dur, gain: 0.06, type: 'triangle', delay, attack: 0.07 });
    }
  }

  ui(): void {
    const ctx = this.ready('ui', 40);
    if (!ctx) return;
    this.tone(ctx, { from: 900, to: 1200, dur: 0.06, gain: 0.08, type: 'triangle' });
  }
}

export const sfx = new Sfx();
