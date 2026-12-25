/**
 * Thiết lập hiển thị & tự động chiến đấu. Lưu ở khoá riêng, không nằm trong bản lưu vương quốc
 * (bật tắt khi chơi hoặc thử nghiệm không làm đổi dữ liệu chơi thật).
 */
export type FightSpeed = 1 | 2 | 3;

export interface FightSettings {
  sound: boolean;
  /** Âm lượng nhạc nền và tiếng động, 0 đến 1. `sound` tắt thì cả hai im. */
  musicVolume: number;
  sfxVolume: number;
  shake: boolean;
  reducedFx: boolean;
  /** Ẩn số sát thương bật ra trong trận (đỡ giật máy khi đánh đông quân). */
  hideDamage: boolean;
  /** Tốc độ trận (x1, x2, x3), giữ qua các trận Đấu trường và Bảo vệ thành. */
  speed: FightSpeed;
  /** Tướng dẫn đầu tự tung chiêu và biến hình, cả khi người chơi đang điều khiển lẫn khi tướng tự đánh. */
  autoSkill: boolean;
  /** Phó tướng tự tung chiêu. Tắt thì Phó tướng chỉ đánh thường. */
  autoSub: boolean;
  /** Tự động triệu hồi quân đoàn theo đội hình cân bằng trong trận. */
  autoSummon: boolean;
  /** Tự động bắt đầu trận và tự chuyển sang ải / tầng / màn / ô kế tiếp sau khi thắng. */
  autoAdvance: boolean;
  /** Thu gọn thanh thức thần của Megumi ở Bảo vệ thành và Công thành (mặc định: thu gọn trên điện thoại). */
  shikiBarFolded: boolean;
  /** Megumi giữ thành ở Bảo vệ thành và Công thành: đứng trước cổng, gọi thức thần, giữ Trấn Bóng. */
  megumiHold: boolean;
}

const KEY = 'mythicEmpires.fightSettings';
const DEFAULTS: FightSettings = {
  sound: true,
  // Nhạc tắt sẵn: người chơi tự kéo thanh Nhạc nền lên khi muốn nghe.
  musicVolume: 0,
  sfxVolume: 0.8,
  shake: true,
  reducedFx: false,
  hideDamage: false,
  speed: 1,
  autoSkill: true,
  autoSub: true,
  autoSummon: false,
  autoAdvance: false,
  shikiBarFolded: false,
  megumiHold: false,
};

let current: FightSettings | null = null;
const listeners = new Set<() => void>();

const volume = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);

/** Báo khi có thiết lập đổi (bộ âm thanh cập nhật âm lượng ngay). */
export function onFightSettingChange(fn: () => void): void {
  listeners.add(fn);
}

export function fightSettings(): FightSettings {
  if (current) return current;
  let stored: Partial<FightSettings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<FightSettings>;
  } catch {
    stored = {};
  }
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sp = stored.speed === 3 ? 3 : stored.speed === 2 ? 2 : 1;
  current = {
    sound: typeof stored.sound === 'boolean' ? stored.sound : DEFAULTS.sound,
    musicVolume: volume(stored.musicVolume, DEFAULTS.musicVolume),
    sfxVolume: volume(stored.sfxVolume, DEFAULTS.sfxVolume),
    shake: typeof stored.shake === 'boolean' ? stored.shake : DEFAULTS.shake && !reduceMotion,
    reducedFx: typeof stored.reducedFx === 'boolean' ? stored.reducedFx : DEFAULTS.reducedFx || reduceMotion,
    hideDamage: typeof stored.hideDamage === 'boolean' ? stored.hideDamage : DEFAULTS.hideDamage,
    speed: sp,
    autoSkill: typeof stored.autoSkill === 'boolean' ? stored.autoSkill : DEFAULTS.autoSkill,
    autoSub: typeof stored.autoSub === 'boolean' ? stored.autoSub : DEFAULTS.autoSub,
    autoSummon: typeof stored.autoSummon === 'boolean' ? stored.autoSummon : DEFAULTS.autoSummon,
    autoAdvance: typeof stored.autoAdvance === 'boolean' ? stored.autoAdvance : DEFAULTS.autoAdvance,
    shikiBarFolded:
      typeof stored.shikiBarFolded === 'boolean' ? stored.shikiBarFolded : typeof window !== 'undefined' && window.innerWidth <= 760 ? true : DEFAULTS.shikiBarFolded,
    megumiHold: typeof stored.megumiHold === 'boolean' ? stored.megumiHold : DEFAULTS.megumiHold,
  };
  return current;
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
