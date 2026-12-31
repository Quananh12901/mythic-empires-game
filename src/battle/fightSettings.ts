/**
 * Thiết lập hiển thị & tự động chiến đấu. Lưu ở khoá riêng, không nằm trong bản lưu vương quốc
 * (bật tắt khi chơi hoặc thử nghiệm không làm đổi dữ liệu chơi thật).
 */
export type FightSpeed = 1 | 2 | 3;

/** Độ nét hình: tự hạ khi máy chậm (mặc định), hoặc giữ cố định một mức. Cách tính ở systems/sharpness.ts. */
export type SharpnessMode = 'auto' | 'high' | 'medium' | 'low';
export const SHARPNESS_MODES: readonly SharpnessMode[] = ['auto', 'high', 'medium', 'low'];

/**
 * Những thứ người chơi ẩn được, chỉ đổi phần nhìn, không đổi kết quả trận. Mặc định tất cả đều hiện.
 * Phần nằm trên giao diện DOM ẩn bằng lớp CSS trên body (ui/hideParts.ts), phần vẽ trên sân tự hỏi `fightSettings()`.
 */
export const HIDE_KEYS = ['hideDamage', 'hideHeal', 'hideBars', 'hideStats', 'hideClock', 'hideCallouts', 'hideMarks', 'hideHints', 'hideGoal', 'hideCamera', 'hideLife'] as const;
export type HideKey = (typeof HIDE_KEYS)[number];

export interface FightSettings extends Record<HideKey, boolean> {
  sound: boolean;
  /** Âm lượng nhạc nền và tiếng động, 0 đến 1. `sound` tắt thì cả hai im. */
  musicVolume: number;
  sfxVolume: number;
  shake: boolean;
  reducedFx: boolean;
  sharpness: SharpnessMode;
  /** Tốc độ trận (x1, x2, x3), giữ qua các trận. */
  speed: FightSpeed;
  /** Tướng dẫn đầu tự tung chiêu và biến hình, cả khi người chơi đang điều khiển lẫn khi tướng tự đánh. */
  autoSkill: boolean;
  /** Phó tướng tự tung chiêu. Tắt thì Phó tướng chỉ đánh thường. */
  autoSub: boolean;
  /** Tự động triệu hồi quân đoàn theo đội hình cân bằng trong trận. */
  autoSummon: boolean;
  /** Tự động bắt đầu trận và tự chuyển sang ải / tầng / màn / ô kế tiếp sau khi thắng. */
  autoAdvance: boolean;
  /** Thu gọn thanh thức thần của Megumi ở các trận trên sân làng (mặc định: thu gọn trên điện thoại). */
  shikiBarFolded: boolean;
}

const KEY = 'mythicEmpires.fightSettings';
const DEFAULTS: FightSettings = {
  sound: true,
  // Nhạc tắt sẵn: người chơi tự kéo thanh Nhạc nền lên khi muốn nghe.
  musicVolume: 0,
  sfxVolume: 0.8,
  shake: true,
  reducedFx: false,
  sharpness: 'auto',
  hideDamage: false,
  hideHeal: false,
  hideBars: false,
  hideStats: false,
  hideClock: false,
  hideCallouts: false,
  hideMarks: false,
  hideHints: false,
  hideGoal: false,
  hideCamera: false,
  hideLife: false,
  speed: 1,
  autoSkill: true,
  autoSub: true,
  autoSummon: false,
  autoAdvance: false,
  shikiBarFolded: false,
};

let current: FightSettings | null = null;
const listeners = new Set<() => void>();

const volume = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);

/** Báo khi có thiết lập đổi (bộ âm thanh cập nhật âm lượng ngay). Trả về hàm thôi nghe. */
export function onFightSettingChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** Đồ họa và các mục ẩn lúc mới chơi. Máy đang bật "giảm chuyển động" thì tắt rung và giảm hiệu ứng sẵn. */
export function displayDefaults(): Pick<FightSettings, 'sharpness' | 'reducedFx' | 'shake' | HideKey> {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { sharpness, shake, reducedFx } = DEFAULTS;
  return { sharpness, shake: shake && !calm, reducedFx: reducedFx || calm, ...(Object.fromEntries(HIDE_KEYS.map((k) => [k, DEFAULTS[k]])) as Record<HideKey, boolean>) };
}

export function fightSettings(): FightSettings {
  if (current) return current;
  let stored: Partial<FightSettings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FightSettings>;
  } catch {
    stored = {};
  }
  const base = displayDefaults();
  const sp = stored.speed === 3 ? 3 : stored.speed === 2 ? 2 : 1;
  current = {
    sound: typeof stored.sound === 'boolean' ? stored.sound : DEFAULTS.sound,
    musicVolume: volume(stored.musicVolume, DEFAULTS.musicVolume),
    sfxVolume: volume(stored.sfxVolume, DEFAULTS.sfxVolume),
    shake: typeof stored.shake === 'boolean' ? stored.shake : base.shake,
    reducedFx: typeof stored.reducedFx === 'boolean' ? stored.reducedFx : base.reducedFx,
    sharpness: SHARPNESS_MODES.includes(stored.sharpness as SharpnessMode) ? stored.sharpness! : base.sharpness,
    ...(Object.fromEntries(HIDE_KEYS.map((k) => [k, typeof stored[k] === 'boolean' ? stored[k] : base[k]])) as Record<HideKey, boolean>),
    speed: sp,
    autoSkill: typeof stored.autoSkill === 'boolean' ? stored.autoSkill : DEFAULTS.autoSkill,
    autoSub: typeof stored.autoSub === 'boolean' ? stored.autoSub : DEFAULTS.autoSub,
    autoSummon: typeof stored.autoSummon === 'boolean' ? stored.autoSummon : DEFAULTS.autoSummon,
    autoAdvance: typeof stored.autoAdvance === 'boolean' ? stored.autoAdvance : DEFAULTS.autoAdvance,
    shikiBarFolded:
      typeof stored.shikiBarFolded === 'boolean' ? stored.shikiBarFolded : typeof window !== 'undefined' && window.innerWidth <= 760 ? true : DEFAULTS.shikiBarFolded,
  };
  return current;
}

/** Trả đồ họa và các mục ẩn về như lúc mới chơi. Âm thanh, tốc độ và các mục tự động giữ nguyên. */
export function resetDisplay(): void {
  const d = displayDefaults();
  for (const key of Object.keys(d) as (keyof typeof d)[]) setFightSetting(key, d[key]);
}

export function setFightSetting<K extends keyof FightSettings>(key: K, value: FightSettings[K]): void {
  const s = fightSettings();
  s[key] = value;
  listeners.forEach((f) => f());
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // bộ nhớ bị chặn: giữ trong phiên
  }
}

/** Công tắc ẩn của một dòng chữ bay: số sát thương, số hồi máu và khiên, hay lời báo không có số ("Né", "Gạt đòn"). */
export function hiddenBy(kind: 'normal' | 'big' | 'heal' | 'enemy' | 'shield', text: string): HideKey {
  if (kind === 'heal') return 'hideHeal';
  if (kind === 'shield') return /^(Khiên )?[+-]?\d/.test(text) ? 'hideHeal' : 'hideCallouts';
  return 'hideDamage';
}
