/**
 * Thông số kỹ năng của La Hầu (Thần Nhật Thực), tướng Thần thoại chỉ theo người thắng trận Săn boss.
 *
 * Chủ game yêu cầu: mạnh nhờ nội tại và chiêu độc quyền, không nhờ chỉ số cao. Ở cấp 100 chỉ đứng sau Kael,
 * tests/nhatthuc.test.ts cho đấu tay đôi với từng tướng để giữ mốc này.
 *
 * Lối đánh là nuốt rồi nhả. Mỗi đòn trúng ăn dần mặt trời sau lưng, ăn càng nhiều thì đòn càng thêm lửa.
 * Ăn hết thì nuốt chửng mặt trời; từ cấp 100 cú nuốt đó mở dạng Toàn Thực (`form`): bỏ lưỡi hái, đánh bằng hai nắm đấm lửa, có bộ chiêu riêng.
 */
import type { CounterMarks } from './counters';
import type { GiantForm } from './giant';

export const SUN = {
  scale: { arena: 0.52, defense: 0.49, village: 0.178 },
  /** Đánh thường: lưỡi hái quét cả hàng trước mặt. */
  basic: { duration: 520, hitAt: 240, mult: 1.15, sideMult: 0.7, halfY: 78 },
  cost: 55,
  /**
   * Ba chiêu hình người. Nhật Luân vừa xoay vừa đi được (`spin`), Xung Nhật để mặt trời lại phía sau rồi nó đuổi theo (`trail`),
   * Hắc Nhật hút kẻ địch vào tâm trước khi nổ (`pull`).
   */
  skills: [
    { id: 'xungnhat', cooldown: 5000, range: 420, radius: 155, duration: 650, at: 370, hits: 1, gap: 0, mult: 2, stun: 550 },
    { id: 'tuphach', cooldown: 7500, range: 260, radius: 215, duration: 1500, at: 240, hits: 6, gap: 200, mult: 0.72, stun: 0 },
    { id: 'hacnhat', cooldown: 13500, range: 490, radius: 300, duration: 1800, at: 800, hits: 3, gap: 325, mult: 1.9, stun: 950 },
  ],
  /** Xung Nhật: mặt trời đứng lại ở chỗ cũ, tới `at` thì bay về sau lưng chủ, đốt mọi kẻ trên đường. */
  trail: { at: 760, ms: 260, halfY: 64, mult: 1.3 },
  /** Nhật Luân: tốc độ trôi khi đang xoay so với lúc chạy, và đứng cách đích chừng này thì thôi trôi. */
  spin: { move: 0.92, near: 84 },
  /** Hắc Nhật: hút kẻ địch vào tâm trong `ms` tính từ `from`, còn cách tâm chừng `spread` px theo chiều sâu. */
  pull: { from: 430, ms: 340, spread: 26 },

  /** Nhật thực: mỗi lần ra đòn trúng ai đó thì ăn thêm chừng này (không nhân theo số kẻ trúng). Đủ 100 là nuốt chửng. */
  feed: { basic: 5, xungnhat: 11, trail: 5, tuphach: 3.5, hacnhat: 8, kill: 6 },
  /** Trí Chiến chỉ có vài lượt nên ăn nhanh gấp bấy nhiêu. */
  witsFeed: 2.4,
  /** Các nấc: một phần, hình khuyên. */
  stages: [35, 70],
  /** Từ nhật thực một phần: mỗi nhát đánh thường ném thêm một lưỡi lửa bay thẳng. */
  crescent: { reach: 300, ms: 230, halfY: 50, mult: 0.6 },
  /** Từ nhật thực hình khuyên: vòng lửa quanh người. */
  halo: { every: 500, radius: 150, mult: 0.13 },
  /** Ăn đủ: nuốt chửng mặt trời, lửa bung ra quanh người. Đang nuốt thì không trúng đòn. */
  swallow: { duration: 980, at: 640, radius: 250, mult: 3.4, stun: 700, heal: 0.08 },

  /** Khiên cấp 41: Nhật Giáp. Vỡ hoặc hết giờ thì nổ ra đúng phần sát thương đã chặn, nhân `back`. */
  guard: { hpThreshold: 0.6, shieldPct: 0.24, duration: 5200, cooldown: 15000, radius: 230, back: 1, stun: 400 },

  /** Nội tại cấp 100: Toàn Thực. Nuốt chửng mặt trời xong thì hóa dạng này, đổi sang bộ chiêu bên dưới. */
  form: {
    ms: 16000,
    growMs: 520,
    size: 2.05,
    reach: 1.5,
    aspd: 0.15,
    dmg: 0.35,
    /** Cam Lộ: đòn chí tử không hạ được, mỗi 1% máu tối đa vượt quá máu đang có thì mất chừng này thời gian. */
    msPerPct: 130,
    /** Bị ép hết giờ thì vẫn còn chừng này để kịp đập mặt trời. */
    lastBreath: 700,
    /** Máy tự đánh thì đập mặt trời khi chỉ còn chừng này. */
    breakUnder: 2600,
  },
  /**
   * Toàn Thực, đánh thường: Song Hỏa Quyền. Một lần đánh đấm đủ hai tay, tay vàng trước tay đen sau (`hits`), nhịp đều nhau.
   * Mỗi cú phóng một nắm đấm lửa bay xuyên cả hàng, kẻ nó lướt qua chịu `sideMult`.
   */
  songhoa: { duration: 580, hits: [150, 450], mult: 0.6, sideMult: 0.48, reach: 330, ms: 170, halfY: 84 },
  /**
   * Toàn Thực, nội tại Giao Thực: tay vàng đóng ấn mặt trời, tay đen đóng ấn đêm. Kẻ mang đủ hai ấn thì sau `delay` nổ thành nhật thực,
   * lan `splash` sang kẻ đứng trong `radius`. Một người nổ nhiều nhất một lần mỗi `every`, trừ khi trúng cả hai tay một lúc.
   */
  giaothuc: { ms: 5000, every: 450, delay: 90, mult: 0.85, splash: 0.35, radius: 130 },
  /** Toàn Thực, chiêu 1: Hợp Nhật Quyền. Hai nắm đấm khổng lồ từ hai phía ép cả đám vào giữa (từ `from`) rồi đập vào nhau. */
  hopnhat: { cooldown: 5500, duration: 1080, from: 280, hitAt: 600, range: 470, radius: 205, mult: 2.4, stun: 700, spread: 24 },
  /** Toàn Thực, chiêu 2: Cửu Nhật Quyền. Tám mặt trời đen vây kín đám địch, tám nắm đấm lần lượt đấm vào giữa, mặt trời thứ chín giáng cú cuối. */
  cuunhat: { cooldown: 8000, duration: 1720, openAt: 180, from: 420, fists: 8, gap: 95, range: 500, radius: 210, mult: 0.32, lastAt: 1360, lastMult: 1.8, stun: 1000 },
  /** Toàn Thực, chiêu 3: Toái Nhật Quyền. Moi mặt trời ra đập nát rồi trở về hình người. Đập càng sớm càng mạnh. Hết giờ thì tự đập. */
  toainhat: { duration: 2100, at: 1320, radius: 600, mult: 4, perSec: 0.2, stun: 1300, heal: 0.14, rest: 5000 },
} as const;

/** Xung Nhật: lướt từ lúc nào tới lúc nào trong động tác (ms). */
export const NHATTHUC_DASH = { dashStart: 80, dashEnd: 330 } as const;

/** Nội tại cấp 81 (Phệ Quang, làm mờ mắt và nuốt máu hồi) có số liệu ở COUNTERS.dim trong config/counters.ts. */

/** Phần trạng thái riêng của La Hầu, nằm cùng chỗ với dạng khổng lồ để đi theo tướng khi đổi người điều khiển. */
export interface SunState {
  /** Đã ăn bao nhiêu phần mặt trời (0 tới 100). */
  eaten?: number;
  /** Vòng lửa quanh người nổ nhịp kế lúc nào. */
  haloAt?: number;
  /** Nhật Giáp: khiên còn lại lần xem trước và phần sát thương đã chặn. Thiếu `shell` là không có khiên. */
  shell?: number;
  soaked?: number;
}

export type Bite = keyof typeof SUN.feed;

/** Đang ở dạng Toàn Thực. */
export const isTotal = (f: GiantForm): boolean => f.giantOf === 'nhatthuc' && f.giantUntil !== undefined;

/** Ăn thêm một phần mặt trời. Ở dạng Toàn Thực thì mặt trời đã nằm trong bụng nên không ăn nữa. */
export function eat(f: GiantForm, what: Bite, times = 1): void {
  if (!isTotal(f)) f.eaten = Math.min(100, (f.eaten ?? 0) + SUN.feed[what] * times);
}

/** Nhật thực tới nấc nào: 0 chưa có gì, 1 một phần, 2 hình khuyên, 3 toàn phần. */
export function sunStage(f: GiantForm): 0 | 1 | 2 | 3 {
  const n = f.eaten ?? 0;
  if (isTotal(f) || n >= 100) return 3;
  return n >= SUN.stages[1] ? 2 : n >= SUN.stages[0] ? 1 : 0;
}

/** Đã ăn đủ và chưa biến hình: tới lúc nuốt chửng. */
export const isFull = (f: GiantForm): boolean => !isTotal(f) && (f.eaten ?? 0) >= 100;

/**
 * Cam Lộ: ở dạng Toàn Thực thì không gục. Phần sát thương vượt quá máu đang có ăn vào thời gian còn lại.
 * Trả về phần thật sự trừ máu. `spare`: khiên còn lại sẽ chặn bớt trước khi tới máu.
 */
export function undying(f: GiantForm, hp: number, maxHp: number, dmg: number, now: number, spare = 0): number {
  const most = hp - 1 + spare;
  if (!isTotal(f) || dmg <= most) return dmg;
  const left = f.giantUntil! - ((dmg - most) / maxHp) * 100 * SUN.form.msPerPct;
  f.giantUntil = Math.max(Math.min(f.giantUntil!, now + SUN.form.lastBreath), left);
  return Math.max(0, most);
}

/** Hệ số của Toái Nhật Quyền: đập lúc còn nhiều thời gian thì mạnh hơn. */
export const breakMult = (f: GiantForm, now: number): number => SUN.toainhat.mult + (SUN.toainhat.perSec * Math.max(0, (f.giantUntil ?? now) - now)) / 1000;

/** Nắm đấm vừa chạm: tay vàng (lửa mặt trời), tay đen (lửa nhật thực), hoặc cả hai tay cùng lúc. */
export type Fist = 'sun' | 'night' | 'both';
/** Thứ tự đấm luân phiên. */
export const FISTS = ['sun', 'night'] as const satisfies readonly Fist[];

/** Giao Thực: đóng ấn của `fist` lên kẻ vừa trúng đòn. Mang đủ hai ấn thì cả hai tan đi và trả về true: tới lúc nổ. */
export function brand(foe: CounterMarks, fist: Fist, now: number): boolean {
  const c = SUN.giaothuc;
  if (fist !== 'night') foe.sunBrandUntil = now + c.ms;
  if (fist !== 'sun') foe.nightBrandUntil = now + c.ms;
  if (fist !== 'both' && justErupted(foe, now)) return false;
  if ((foe.sunBrandUntil ?? 0) <= now || (foe.nightBrandUntil ?? 0) <= now) return false;
  foe.sunBrandUntil = foe.nightBrandUntil = undefined;
  foe.eruptAgainAt = now + c.every;
  return true;
}

/** Vừa nổ nhật thực: chưa nổ tiếp được, và không chịu phần lan của người đứng cạnh. */
export const justErupted = (foe: CounterMarks, now: number): boolean => now < (foe.eruptAgainAt ?? 0);

/** Nhật Giáp vừa bật với chừng này khiên. */
export function armShell(f: SunState, shield: number): void {
  f.shell = shield;
  f.soaked = 0;
}

/**
 * Đếm phần sát thương Nhật Giáp đã chặn, gọi mỗi nhịp. `shield`: khiên đang còn, `over`: khiên đã hết giờ.
 * Khiên vừa vỡ hoặc hết giờ thì trả về tổng đã chặn để nổ ra, còn lại trả 0.
 */
export function soakShell(f: SunState, shield: number, over: boolean): number {
  if (f.shell === undefined) return 0;
  if (shield > 0) {
    f.soaked = (f.soaked ?? 0) + Math.max(0, f.shell - shield);
    f.shell = shield;
    return 0;
  }
  const total = (f.soaked ?? 0) + (over ? 0 : f.shell);
  f.shell = f.soaked = undefined;
  return total;
}
