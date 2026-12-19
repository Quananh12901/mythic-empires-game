import { fightSettings, onFightSettingChange } from '../battle/fightSettings';

/**
 * Bộ phát âm thanh dùng chung cho tiếng động (Sfx) và nhạc nền (Music).
 * Hai đường riêng để chỉnh âm lượng độc lập, cùng đi qua một bộ nén để không vỡ tiếng khi đánh đông quân.
 */
interface Core {
  ctx: AudioContext;
  sfx: GainNode;
  music: GainNode;
  noise: AudioBuffer;
}

/** Mức gốc của từng đường khi thanh trượt ở 100%. */
const SFX_LEVEL = 0.75;
const MUSIC_LEVEL = 0.5;

let core: Core | null = null;
const onRunning = new Set<() => void>();

export function audioCore(): Core | null {
  if (core) return core;
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 6;
  comp.connect(ctx.destination);
  const sfx = ctx.createGain();
  const music = ctx.createGain();
  sfx.connect(comp);
  music.connect(comp);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  core = { ctx, sfx, music, noise };
  applyVolume();
  onFightSettingChange(applyVolume);
  ctx.addEventListener('statechange', () => ctx.state === 'running' && onRunning.forEach((f) => f()));
  return core;
}

function applyVolume(): void {
  if (!core) return;
  const s = fightSettings();
  const t = core.ctx.currentTime;
  core.sfx.gain.setTargetAtTime(s.sound ? s.sfxVolume * SFX_LEVEL : 0, t, 0.03);
  core.music.gain.setTargetAtTime(s.sound ? s.musicVolume * MUSIC_LEVEL : 0, t, 0.08);
}

/** Gọi trong một thao tác của người chơi để trình duyệt cho phép phát âm thanh. */
export function unlockAudio(): void {
  const c = audioCore();
  if (c && c.ctx.state === 'suspended' && document.visibilityState !== 'hidden') void c.ctx.resume();
}

/** Gọi lại mỗi khi âm thanh bắt đầu chạy (lần chạm đầu tiên, hoặc quay lại thẻ). */
export function whenAudioRuns(fn: () => void): void {
  onRunning.add(fn);
  if (core?.ctx.state === 'running') fn();
}

/** Thẻ bị ẩn: tạm dừng hẳn, không phát nhạc sau lưng người chơi. */
export function suspendAudio(): void {
  if (core?.ctx.state === 'running') void core.ctx.suspend();
}
