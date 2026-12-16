/**
 * Thiết lập hiển thị & tự động chiến đấu. Lưu ở khoá riêng, không nằm trong bản lưu vương quốc
 * (bật tắt khi chơi hoặc thử nghiệm không làm đổi dữ liệu chơi thật).
 */
export type FightSpeed = 1 | 2 | 3;

export interface FightSettings {
  sound: boolean;
  shake: boolean;
  reducedFx: boolean;
  /** Ẩn số sát thương bật ra trong trận (đỡ giật máy khi đánh đông quân). */
  hideDamage: boolean;
  /** Tốc độ trận (x1, x2, x3), giữ qua các trận Đấu trường và Bảo vệ thành. */
  speed: FightSpeed;
  /** Tự động tung kỹ năng chủ động & biến hình cho tướng người chơi. */
  autoSkill: boolean;
  /** Tự động triệu hồi quân đoàn theo đội hình cân bằng trong trận. */
  autoSummon: boolean;
  /** Tự động bắt đầu trận và tự chuyển sang ải / tầng / màn / ô kế tiếp sau khi thắng. */
  autoAdvance: boolean;
}

const KEY = 'mythicEmpires.fightSettings';
const DEFAULTS: FightSettings = {
  sound: true,
  shake: true,
  reducedFx: false,
  hideDamage: false,
  speed: 1,
  autoSkill: false,
  autoSummon: false,
  autoAdvance: false,
};

let current: FightSettings | null = null;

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
    shake: typeof stored.shake === 'boolean' ? stored.shake : DEFAULTS.shake && !reduceMotion,
    reducedFx: typeof stored.reducedFx === 'boolean' ? stored.reducedFx : DEFAULTS.reducedFx || reduceMotion,
    hideDamage: typeof stored.hideDamage === 'boolean' ? stored.hideDamage : DEFAULTS.hideDamage,
    speed: sp,
    autoSkill: typeof stored.autoSkill === 'boolean' ? stored.autoSkill : DEFAULTS.autoSkill,
    autoSummon: typeof stored.autoSummon === 'boolean' ? stored.autoSummon : DEFAULTS.autoSummon,
    autoAdvance: typeof stored.autoAdvance === 'boolean' ? stored.autoAdvance : DEFAULTS.autoAdvance,
  };
  return current;
}

export function setFightSetting<K extends keyof FightSettings>(key: K, value: FightSettings[K]): void {
  const s = fightSettings();
  s[key] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // bộ nhớ bị chặn: giữ trong phiên
  }
}
