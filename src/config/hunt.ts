import type { RaidArmy } from './assault';
import type { CivId } from './civilizations';
import { MAP_TILES } from './constants';

/** Săn boss: La Hầu, Thần Nhật Thực. */
export const HUNT = {
  hp: 780_000,
  atk: 11_000,
  def: 230,
  /** Giáp lúc kiệt sức: đòn trúng nặng hơn hẳn. */
  openDef: 50,
  /** Sáu phút (người chơi chọn ngày 29/12/2026). */
  timeMs: 360_000,
  chance: 0.01,
  reward: { gold: 12_000, wood: 8000, stone: 5000 },
  duplicateXp: 2000,
  /** Mỗi lượt săn cần trả lời đúng chừng này câu trắc nghiệm (người chơi chọn ngày 29/12/2026). */
  passCorrect: 10,
  /** Ba pha đặt theo ba kiểu nhật thực, càng về sau trời càng tối. */
  phases: ['Một phần', 'Hình khuyên', 'Toàn phần'],
  levels: [0.65, 0.3],
} as const;

export const HUNT_PASS_CORRECT = HUNT.passCorrect;

export type SunMoveId = 'cleave' | 'quick' | 'wheel' | 'rush' | 'drop' | 'flares' | 'blacksun' | 'totality';

/** Tên chiêu và cách tránh, hiện dưới thanh máu của boss. */
export const SUN_MOVES: Record<SunMoveId, { name: string; tip: string }> = {
  cleave: { name: 'Tàn Nhật Trảm', tip: 'Vòng ra sau lưng' },
  quick: { name: 'Nhất Trảm', tip: 'Lùi ra' },
  wheel: { name: 'Phi Nhật Luân', tip: 'Rời đường bay, lưỡi hái còn quay về' },
  rush: { name: 'Xung Nhật', tip: 'Né sang bên' },
  drop: { name: 'Thiên Trụy', tip: 'Chạy khỏi cái bóng' },
  flares: { name: 'Mưa Nhật Hoa', tip: 'Rời các vòng đỏ' },
  blacksun: { name: 'Hắc Nhật', tip: 'Vào sát chân La Hầu' },
  totality: { name: 'Toàn Thực', tip: 'Phá khiên, hoặc vào vòng sáng' },
};

/**
 * Nhịp đánh của La Hầu. Khoảng cách tính bằng ô, góc bằng radian, thời gian bằng ms theo đồng hồ riêng của boss,
 * sát thương là số lần công. `warn` là quãng báo trước, được nhân với `pace` của từng pha.
 */
export const SUN_FIGHT = {
  /** Thân boss chiếm chừng này ô: người đánh gần đứng quanh mép, không chui vào giữa. */
  body: 1.7,
  /** Hình La Hầu che chừng này ô về mỗi bên phía sau lưng: tướng và lính tự đánh không đứng vào đó. */
  hide: 2.15,
  /** Không thả quân trong chừng này ô quanh boss. */
  clear: 5.2,
  /** Boss không rời giữa sân quá chừng này. */
  leash: 13,
  pace: [1, 0.88, 0.78],
  power: [1, 1.14, 1.3],
  rest: 720,
  walk: 3.3,
  /** Phần sát thương Phó tướng, lính và thức thần chịu. Tướng người chơi đang lái chịu đủ. */
  share: { sub: 0.62, soldier: 0.34, shiki: 0.5 },
  awaken: 2100,
  /** Choáng chỉ làm boss khựng chừng này, rồi miễn choáng một quãng. */
  stun: 450,
  stunRest: 5000,
  /** Thứ tự ra chiêu ở mỗi pha, hết thì quay lại từ đầu. */
  decks: [
    ['cleave', 'rush', 'quick', 'flares', 'wheel', 'drop', 'blacksun', 'quick'],
    ['rush', 'cleave', 'flares', 'wheel', 'quick', 'drop', 'cleave', 'blacksun'],
    ['drop', 'flares', 'cleave', 'rush', 'quick', 'wheel', 'blacksun', 'cleave'],
  ],
  cleave: { warn: 940, gap: 580, arc: 1.05, r: 4.5, turn: 0.55, step: 0.8, mult: [1, 1.1], spinGap: 740, spinR: 5, spinMult: 1.4, end: 460, push: 1.1 },
  quick: { warn: 620, arc: 0.85, r: 3.9, mult: 0.75, end: 340, push: 0.7 },
  wheel: { warn: 860, len: 11.5, half: 1.55, out: 560, hover: [260, 420, 520], back: 520, spread: 0.52, blades: [1, 2, 3], mult: 1, spinMult: 0.35, spinEvery: 240, end: 340 },
  rush: { warn: 780, again: 560, dash: 220, past: 2.2, min: 5, max: 13, half: 1.35, times: [1, 2, 3], mult: 1.2, skid: 260, push: 1.4, burn: 2600, burnEvery: 450, burnMult: 0.22, end: 260 },
  drop: { rise: 330, chaseMs: 950, chaseSpeed: 2.5, lock: 680, r: 3.2, mult: 1.9, ring: 7, ringWarn: 640, ringMult: 0.9, times: [1, 1, 2], push: 1.6, end: 760 },
  flares: { cast: 620, r: 1.55, warn: 980, gap: 125, count: [6, 8, 11], mult: 0.85 },
  blacksun: { warn: 2700, r: 10, safe: 3.5, reach: 14, pull: 1.15, mult: 2.7, end: 260, open: 3600 },
  totality: { roar: 1500, push: 3, near: 5, hold: 7600, show: 2900, ward: 0.055, safe: 2.3, lights: 3, ring: [4.4, 6], mult: 3.4, broken: 5000, end: 500 },
} as const;

/** Trận độc lập với làng thật. Giữ nền theo phe và toàn bộ đội hình Đánh làng. */
export const huntSide = (civ: CivId | null, army: RaidArmy) => ({
  hunt: true as const,
  plan: { civ, name: 'La Hầu', level: 25, buildings: [] },
  garrison: { level: 1, posts: [] },
  keepers: [{ heroId: 'nhatthuc' as const, level: 100, x: MAP_TILES / 2, y: MAP_TILES / 2 }],
  army,
  loot: { gold: 0, wood: 0, stone: 0 },
});
