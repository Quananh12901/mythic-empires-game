import { audioCore, whenAudioRuns } from './audioCore';
import { compile, SCORES, scoreBeats, type MusicId, type NoteEvent } from './score';

/** Xếp sẵn các nốt trong khoảng này (giây), nên khung hình giật cũng không làm nhạc khựng. */
const LOOKAHEAD = 0.6;
const FADE = 0.9;

interface Playing {
  id: MusicId;
  notes: NoteEvent[];
  beats: number;
  spb: number;
  out: GainNode;
  /** Mốc AudioContext của đầu vòng hiện tại và nốt kế tiếp phải xếp. */
  loopAt: number;
  next: number;
}

/** Nhạc nền: phát một bản, đổi bản thì mờ dần bản cũ. */
class Music {
  private want: MusicId | null = null;
  private cur: Playing | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    whenAudioRuns(() => this.sync());
  }

  play(id: MusicId): void {
    this.want = id;
    this.sync();
  }

  /** Hạ nhạc một lúc để tiếng thắng, thua hoặc tiếng boss xuất hiện nổi lên. */
  duck(ms: number, level = 0.25): void {
    const c = audioCore();
    const g = this.cur?.out.gain;
    if (!c || !g) return;
    const t = c.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(level, t, 0.06);
    g.setTargetAtTime(1, t + ms / 1000, 0.5);
  }

  get current(): MusicId | null {
    return this.cur?.id ?? null;
  }

  private sync(): void {
    const c = audioCore();
    if (!c || c.ctx.state !== 'running' || !this.want || this.cur?.id === this.want) return;
    const t = c.ctx.currentTime;
    if (this.cur) {
      const old = this.cur.out;
      old.gain.cancelScheduledValues(t);
      old.gain.setTargetAtTime(0, t, FADE / 3);
      setTimeout(() => old.disconnect(), FADE * 1000 + 2500);
    }
    const score = SCORES[this.want];
    const out = c.ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.setTargetAtTime(1, t + 0.05, FADE / 3);
    out.connect(c.music);
    this.cur = { id: this.want, notes: compile(score), beats: scoreBeats(score), spb: 60 / score.bpm, out, loopAt: t + 0.15, next: 0 };
    this.timer ??= setInterval(() => this.pump(), 120);
    this.pump();
  }

  private pump(): void {
    const c = audioCore();
    const p = this.cur;
    if (!c || !p || c.ctx.state !== 'running') return;
    const now = c.ctx.currentTime;
    const until = now + LOOKAHEAD;
    for (let guard = 0; guard < 400; guard++) {
      if (p.next >= p.notes.length) {
        p.next = 0;
        p.loopAt += p.beats * p.spb;
      }
      const n = p.notes[p.next];
      const at = p.loopAt + n.beat * p.spb;
      if (at > until) break;
      // Nốt đã lỡ (trình duyệt ngắt bộ hẹn giờ quá lâu) thì bỏ, không dồn lại phát một lúc.
      if (at >= now - 0.05) this.voice(c.ctx, c.noise, p.out, n, Math.max(at, now), n.len * p.spb);
      p.next++;
    }
  }

  private voice(ctx: AudioContext, noise: AudioBuffer, out: AudioNode, n: NoteEvent, t: number, dur: number): void {
    const g = ctx.createGain();
    g.connect(out);
    const env = (a: number, peak: number, end: number) => {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0006, t + end);
    };
    const osc = (type: OscillatorType, freq: number, end: number, to: AudioNode = g, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      o.detune.value = detune;
      o.connect(to);
      o.start(t);
      o.stop(t + end + 0.03);
      return o;
    };
    const lowpass = (freq: number, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(freq, t);
      f.Q.value = q;
      f.connect(g);
      return f;
    };
    switch (n.inst) {
      case 'pluck': {
        const end = Math.max(0.7, dur * 1.6);
        env(0.004, n.gain, end);
        const f = lowpass(Math.min(9000, n.freq * 9));
        f.frequency.exponentialRampToValueAtTime(Math.max(200, n.freq * 1.6), t + 0.35);
        osc('sawtooth', n.freq, end, f, -4);
        osc('triangle', n.freq, end, f, 5);
        break;
      }
      case 'flute': {
        const end = dur + 0.12;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(n.gain, t + 0.09);
        g.gain.setValueAtTime(n.gain, t + Math.max(0.1, dur - 0.05));
        g.gain.linearRampToValueAtTime(0.0001, t + end);
        const o = osc('sine', n.freq, end);
        osc('triangle', n.freq * 2, end, lowpass(n.freq * 2.2), 3);
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = 5;
        lg.gain.setValueAtTime(0, t);
        lg.gain.linearRampToValueAtTime(n.freq * 0.008, t + 0.4);
        lfo.connect(lg).connect(o.frequency);
        lfo.start(t);
        lfo.stop(t + end + 0.03);
        break;
      }
      case 'pad': {
        const end = dur + 0.6;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(n.gain, t + dur * 0.35);
        g.gain.linearRampToValueAtTime(0.0001, t + end);
        const f = lowpass(900);
        osc('sawtooth', n.freq, end, f, -7);
        osc('sawtooth', n.freq, end, f, 7);
        break;
      }
      case 'bass': {
        const end = Math.max(0.22, dur * 0.95);
        env(0.008, n.gain, end);
        osc('triangle', n.freq, end);
        osc('square', n.freq, end, lowpass(420), 0);
        break;
      }
      case 'brass': {
        const end = dur + 0.08;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(n.gain, t + 0.05);
        g.gain.linearRampToValueAtTime(n.gain * 0.7, t + dur * 0.7);
        g.gain.linearRampToValueAtTime(0.0001, t + end);
        const f = lowpass(500, 1.2);
        f.frequency.linearRampToValueAtTime(2200, t + 0.09);
        f.frequency.linearRampToValueAtTime(900, t + end);
        osc('sawtooth', n.freq, end, f, -6);
        osc('sawtooth', n.freq, end, f, 6);
        break;
      }
      case 'taiko': {
        env(0.003, n.gain, 0.34);
        const o = osc('sine', 150, 0.34);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
        this.hiss(ctx, noise, g, t, 0.05, 900, 'lowpass');
        break;
      }
      case 'tick':
        env(0.002, n.gain, 0.05);
        this.hiss(ctx, noise, g, t, 0.05, 7000, 'highpass');
        break;
    }
  }

  private hiss(ctx: AudioContext, noise: AudioBuffer, to: AudioNode, t: number, dur: number, freq: number, type: BiquadFilterType): void {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    s.connect(f).connect(to);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur);
  }
}

export const music = new Music();
