/**
 * Thiết lập hiển thị trận đấu. Lưu ở khoá riêng, không nằm trong bản lưu vương quốc
 * (bật tắt khi thử không làm đổi dữ liệu chơi thật).
 */
export interface FightSettings {
  sound: boolean;
  shake: boolean;
  reducedFx: boolean;
  /** Tốc độ trận lần chơi trước, giữ qua Chơi lại và lần vào sau. */
  speed: 1 | 2;
}

const KEY = 'mythicEmpires.fightSettings';
const DEFAULTS: FightSettings = { sound: true, shake: true, reducedFx: false, speed: 1 };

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
  current = {
    sound: typeof stored.sound === 'boolean' ? stored.sound : DEFAULTS.sound,
    shake: typeof stored.shake === 'boolean' ? stored.shake : DEFAULTS.shake && !reduceMotion,
    reducedFx: typeof stored.reducedFx === 'boolean' ? stored.reducedFx : DEFAULTS.reducedFx || reduceMotion,
    speed: stored.speed === 2 ? 2 : 1,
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
