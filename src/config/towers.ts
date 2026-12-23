/**
 * Công trình phòng thủ của làng: tầm bắn, sát thương và cách bắn từng loại tháp, cộng Doanh trại.
 * Cùng một bộ số cho làng của người chơi và làng địch ở chế độ Đánh làng. Khoảng cách tính bằng ô lưới.
 * Không import Phaser hay thứ gì chỉ có ở trình duyệt, để máy chủ dùng chung được.
 */
import { tierOf } from './evolution';

export type TowerId = 'archertower' | 'cannon' | 'mortar' | 'frosttower' | 'ballista' | 'thundertower' | 'spiketrap';

/** Kiểu đạn, để vẽ và để biết trúng ngay hay rơi xuống sau một lúc. */
export type TowerShot = 'arrow' | 'ball' | 'stone' | 'frost' | 'bolt' | 'spark' | 'spikes';

export interface TowerDef {
  shot: TowerShot;
  range: number;
  /** Đứng gần hơn mức này thì tháp không bắn tới. */
  minRange?: number;
  /** Sát thương một phát ở cấp 1. */
  dmg: number;
  everyMs: number;
  /** Bán kính nổ quanh điểm trúng (ô). Thiếu thì chỉ trúng một mục tiêu. */
  splash?: number;
  /** Đạn bay trong chừng này ms rồi mới trúng. Đạn có bán kính nổ rơi đúng chỗ đã ngắm nên né được. */
  flightMs: number;
  /** Bắn được quân bay. Mọi tháp đều bắn được quân đi bộ. */
  air: boolean;
  /** Ưu tiên kẻ gần nhất, kẻ nhiều máu nhất hay chỗ đông quân nhất. */
  aim: 'near' | 'strong' | 'crowd';
  /** Làm chậm mục tiêu còn chừng này tốc độ, trong bao lâu. */
  slow?: { mult: number; ms: number };
  /** Bỏ qua chừng này phần phòng thủ của mục tiêu. */
  pierce?: number;
}

export const TOWERS: Record<TowerId, TowerDef> = {
  archertower: { shot: 'arrow', range: 8, dmg: 26, everyMs: 700, flightMs: 260, air: true, aim: 'near' },
  cannon: { shot: 'ball', range: 7, dmg: 62, everyMs: 1200, flightMs: 220, air: false, aim: 'near' },
  mortar: { shot: 'stone', range: 10, minRange: 3, dmg: 74, everyMs: 4200, splash: 1.7, flightMs: 1150, air: false, aim: 'crowd' },
  frosttower: { shot: 'frost', range: 6.5, dmg: 15, everyMs: 1500, splash: 1.6, flightMs: 240, air: true, aim: 'crowd', slow: { mult: 0.55, ms: 2200 } },
  ballista: { shot: 'bolt', range: 10.5, dmg: 170, everyMs: 2800, flightMs: 240, air: true, aim: 'strong', pierce: 0.6 },
  thundertower: { shot: 'spark', range: 6, dmg: 58, everyMs: 1700, splash: 1.4, flightMs: 120, air: true, aim: 'crowd' },
  // Bẫy: chờ kẻ giẫm lên rồi sập một lần. `range` là khoảng cách kích hoạt.
  spiketrap: { shot: 'spikes', range: 1.1, dmg: 150, everyMs: 0, splash: 1.7, flightMs: 350, air: false, aim: 'near' },
};

export const TOWER_IDS = Object.keys(TOWERS) as TowerId[];

export const isTower = (type: string): type is TowerId => Object.hasOwn(TOWERS, type);

/** Mỗi cấp thêm 13% sát thương gốc, mỗi bậc nhân thêm 1,08. Tầm bắn không đổi theo cấp. */
export function towerDamage(id: TowerId, level: number): number {
  const l = Math.max(1, level);
  return Math.round(TOWERS[id].dmg * (1 + 0.13 * (l - 1)) * 1.08 ** (tierOf(l) - 1));
}

export function towerDps(id: TowerId, level: number): number {
  const t = TOWERS[id];
  return t.everyMs ? Math.round((towerDamage(id, level) * 1000) / t.everyMs) : towerDamage(id, level);
}

/** Chỗ quân một Doanh trại cấp `level` cho thêm. */
export function campSpace(level: number): number {
  return level <= 0 ? 0 : 5 + Math.floor((level - 1) / 2) + (tierOf(level) - 1);
}

/** Chỗ quân có sẵn khi chưa xây Doanh trại nào. */
export const BASE_ARMY_SPACE = 12;
