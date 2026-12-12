/**
 * Chương "Khu rừng bị nguyền rủa": quái, boss Cổ Thụ Ma Thần và bốn kỹ năng của nó.
 *
 * Tranh đặt trong `public/assets/enemies/forest/<mã quái>/`. Thả PNG (hoặc WebP) đúng tên là chạy:
 *   base.png             4 cột × 3 hàng: đứng chờ, chạy, đánh (4 khung mỗi hàng)
 *   extra.png            4 cột × 3 hàng: trúng đòn, gục, xuất hiện
 *   skill_<mã>.png       4 × 3 = 12 khung liền mạch của boss khi tung kỹ năng
 *   vfx_<mã>.png         4 × 4 = 16 khung hiệu ứng vuông, vẽ bằng chế độ cộng sáng
 * Tranh mặc định nhìn sang phải; đối thủ đứng bên phải được lật ngang khi vẽ.
 * Nền đen đặc được tách tự động; PNG nền trong suốt giữ nguyên. Bản WebP do `npm run forest` tạo từ
 * assets-src/enemies/forest/ (đã tách nền sẵn) được ưu tiên hơn PNG cùng tên.
 * Thiếu tranh nào thì trò chơi dùng hình tạm (bóng Kael nhuộm màu, hiệu ứng vẽ bằng code).
 */

export type ForestUnitId =
  | 'wolf'
  | 'alphaWolf'
  | 'treantBoss'
  | 'shadowSoldier'
  | 'shadowRunner'
  | 'shadowBrute'
  | 'salamander'
  | 'lavaGolem'
  | 'infernoLord';
export type ForestSkillId =
  | 'root_prison'
  | 'ancient_root_slam'
  | 'cursed_spore_bloom'
  | 'wrath_of_cursed_forest'
  | 'magma_slam'
  | 'flame_chains'
  | 'meteor_rain';

export const FOREST_DIR = 'assets/enemies/forest';
export const DEFENSE_DIR = 'assets/enemies/defense';
/** Chương 2 · Hang Nham Thạch. */
export const LAVA_DIR = 'assets/enemies/lava';
/** Đuôi tệp được thử, theo thứ tự ưu tiên. */
export const SHEET_EXTS = ['.webp', '.png'] as const;

/** Một tấm sprite sheet chia lưới đều. */
export interface SheetDef {
  /** Đường dẫn tính từ thư mục public, không có đuôi; thử lần lượt SHEET_EXTS. */
  path: string;
  cols: number;
  rows: number;
}

/** Một chuỗi khung liên tiếp trong sheet, đánh số từ 0 theo hàng (trái sang phải, trên xuống dưới). */
export interface ClipDef {
  sheet: string;
  start: number;
  count: number;
  fps: number;
  loop: boolean;
}

export interface ForestSkillDef {
  id: ForestSkillId;
  name: string;
  /** Chuỗi động tác của boss: 12 khung. */
  clip: ClipDef;
  /** Hiệu ứng riêng: 16 khung. */
  vfx: ClipDef;
  /**
   * Khung (đếm từ 0) của chuỗi động tác lúc đòn chạm và hiệu ứng bật lên.
   * Khung 6 là khung thứ 7 của tấm (vfxTriggerFrame trong manifest), khoảng 545ms sau khi vung.
   */
  impactFrame: number;
  /** Nơi hiệu ứng nổ: tại mục tiêu, trước mặt boss, hoặc toàn sân (nổ ở từng mục tiêu). */
  place: 'target' | 'front' | 'field';
  /** Hệ số sát thương so với công của boss, mỗi lần chạm. */
  damage: number;
  /** Số lần chạm và khoảng cách giữa các lần (ms). */
  ticks: number;
  tickGap: number;
  /** Bán kính vùng ảnh hưởng (px thế giới). */
  radius: number;
  /** Khoá di chuyển mục tiêu (ms), 0 nếu không. */
  root: number;
  cooldown: number;
  /** Chỉ dùng khi máu boss dưới tỉ lệ này. */
  belowHp?: number;
  /** Cỡ hiệu ứng so với chiều cao boss. */
  vfxScale: number;
  /** Đặt đáy hiệu ứng ở mặt đất thay vì giữa mục tiêu. Mặc định: mọi kỹ năng trừ loại toàn sân. */
  vfxGround?: boolean;
}

export interface ForestUnitDef {
  id: ForestUnitId;
  name: string;
  hpMult: number;
  atkMult: number;
  range: number;
  moveSpeed: number;
  attackInterval: number;
  /** Chiều cao hiển thị so với Kael (1 = bằng Kael). */
  height: number;
  sheets: Record<string, SheetDef>;
  clips: { idle: ClipDef; run: ClipDef; attack: ClipDef; hurt: ClipDef; defeat: ClipDef; spawn: ClipDef };
  /** Thời điểm cú đánh thường chạm (ms) và tổng thời gian động tác. */
  attack: { duration: number; hitAt: number };
  skills: ForestSkillDef[];
  /** Boss: luôn nhắm tướng, đứng lùi vào trong sân, thanh máu rộng. */
  boss?: boolean;
  /** Hình tạm khi thiếu base.png: dạng bóng Kael và màu nhuộm. */
  fallback: { form: 't5' | 'dragon'; tint: number; scale: number };
}

const sheet = (unit: ForestUnitId, name: string, cols = 4, rows = 3, dir = FOREST_DIR): SheetDef => ({ path: `${dir}/${unit}/${name}`, cols, rows });

/** Tấm base, extra và một cặp skill/vfx cho mỗi kỹ năng của boss. */
function bossSheets(unit: ForestUnitId, skills: ForestSkillDef[], dir: string): Record<string, SheetDef> {
  return {
    ...baseSheets(unit, dir),
    ...Object.fromEntries(
      skills.flatMap((s) => [
        [`skill_${s.id}`, sheet(unit, `skill_${s.id}`, 4, 3, dir)],
        [`vfx_${s.id}`, sheet(unit, `vfx_${s.id}`, 4, 4, dir)],
      ]),
    ),
  };
}

/** Hai tấm cơ bản dùng chung cho mọi quái. */
function baseSheets(unit: ForestUnitId, dir = FOREST_DIR): Record<string, SheetDef> {
  return { base: sheet(unit, 'base', 4, 3, dir), extra: sheet(unit, 'extra', 4, 3, dir) };
}

/** Nhịp khung lấy theo manifest.json của gói tranh. Sói: chạy 10 khung/giây. */
const WOLF_CLIPS = {
  idle: { sheet: 'base', start: 0, count: 4, fps: 6, loop: true },
  run: { sheet: 'base', start: 4, count: 4, fps: 10, loop: true },
  attack: { sheet: 'base', start: 8, count: 4, fps: 10, loop: false },
  hurt: { sheet: 'extra', start: 0, count: 4, fps: 12, loop: false },
  defeat: { sheet: 'extra', start: 4, count: 4, fps: 8, loop: false },
  spawn: { sheet: 'extra', start: 8, count: 4, fps: 10, loop: false },
} satisfies ForestUnitDef['clips'];

/** Boss nặng nề hơn: đi 7, đánh 9, trúng đòn 10, xuất hiện 9 khung/giây. */
const TREANT_CLIPS = {
  idle: { sheet: 'base', start: 0, count: 4, fps: 6, loop: true },
  run: { sheet: 'base', start: 4, count: 4, fps: 7, loop: true },
  attack: { sheet: 'base', start: 8, count: 4, fps: 9, loop: false },
  hurt: { sheet: 'extra', start: 0, count: 4, fps: 10, loop: false },
  defeat: { sheet: 'extra', start: 4, count: 4, fps: 8, loop: false },
  spawn: { sheet: 'extra', start: 8, count: 4, fps: 9, loop: false },
} satisfies ForestUnitDef['clips'];

const skillClip = (id: ForestSkillId): ClipDef => ({ sheet: `skill_${id}`, start: 0, count: 12, fps: 11, loop: false });
const vfxClip = (id: ForestSkillId, fps: number): ClipDef => ({ sheet: `vfx_${id}`, start: 0, count: 16, fps, loop: false });

export const TREANT_SKILLS: ForestSkillDef[] = [
  {
    id: 'ancient_root_slam',
    name: 'Bạo Chùy Cổ Mộc',
    clip: skillClip('ancient_root_slam'),
    vfx: vfxClip('ancient_root_slam', 15),
    impactFrame: 6,
    place: 'front',
    damage: 2.1,
    ticks: 1,
    tickGap: 0,
    radius: 150,
    root: 0,
    cooldown: 6500,
    vfxScale: 1.1,
  },
  {
    id: 'root_prison',
    name: 'Địa Căn Trói Buộc',
    clip: skillClip('root_prison'),
    vfx: vfxClip('root_prison', 14),
    impactFrame: 6,
    place: 'target',
    damage: 1.1,
    ticks: 1,
    tickGap: 0,
    radius: 90,
    root: 1400,
    cooldown: 8000,
    vfxScale: 0.8,
  },
  {
    id: 'cursed_spore_bloom',
    name: 'Bào Tử Nguyền Rủa',
    clip: skillClip('cursed_spore_bloom'),
    vfx: vfxClip('cursed_spore_bloom', 14),
    impactFrame: 6,
    place: 'target',
    damage: 0.55,
    ticks: 3,
    tickGap: 380,
    radius: 170,
    root: 0,
    cooldown: 9000,
    vfxScale: 1,
  },
  {
    id: 'wrath_of_cursed_forest',
    name: 'Cơn Thịnh Nộ Đại Ngàn',
    clip: skillClip('wrath_of_cursed_forest'),
    vfx: vfxClip('wrath_of_cursed_forest', 15),
    impactFrame: 6,
    place: 'field',
    damage: 1.7,
    ticks: 1,
    tickGap: 0,
    radius: 9999,
    root: 0,
    cooldown: 16000,
    belowHp: 0.6,
    vfxScale: 1.25,
  },
];

/** Ba kỹ năng của Viêm Ma Vương (Chương 2). */
export const INFERNO_SKILLS: ForestSkillDef[] = [
  {
    id: 'magma_slam',
    name: 'Nham Chùy Phá Địa',
    clip: skillClip('magma_slam'),
    vfx: vfxClip('magma_slam', 15),
    impactFrame: 6,
    place: 'front',
    damage: 2.3,
    ticks: 1,
    tickGap: 0,
    radius: 160,
    root: 0,
    cooldown: 6000,
    vfxScale: 1.1,
  },
  {
    id: 'flame_chains',
    name: 'Hỏa Xích Trói Hồn',
    clip: skillClip('flame_chains'),
    vfx: vfxClip('flame_chains', 14),
    impactFrame: 6,
    place: 'target',
    damage: 0.6,
    ticks: 3,
    tickGap: 420,
    radius: 100,
    root: 1600,
    cooldown: 8500,
    vfxScale: 0.85,
  },
  {
    id: 'meteor_rain',
    name: 'Mưa Thiên Thạch',
    clip: skillClip('meteor_rain'),
    vfx: vfxClip('meteor_rain', 15),
    impactFrame: 6,
    place: 'field',
    damage: 1.8,
    ticks: 1,
    tickGap: 0,
    radius: 9999,
    root: 0,
    cooldown: 15000,
    belowHp: 0.6,
    vfxScale: 1.25,
    vfxGround: true,
  },
];

export const FOREST_UNITS: Record<ForestUnitId, ForestUnitDef> = {
  wolf: {
    id: 'wolf',
    name: 'Sói Hoang',
    hpMult: 9,
    atkMult: 0.14,
    range: 62,
    moveSpeed: 140,
    attackInterval: 1150,
    height: 0.68,
    sheets: baseSheets('wolf'),
    clips: WOLF_CLIPS,
    // 4 khung ở 10 khung/giây, đòn chạm ở khung 2 (hitFrame)
    attack: { duration: 400, hitAt: 200 },
    skills: [],
    fallback: { form: 't5', tint: 0x7d8b6c, scale: 0.88 },
  },
  alphaWolf: {
    id: 'alphaWolf',
    name: 'Sói Chúa tinh anh',
    hpMult: 22,
    atkMult: 0.21,
    range: 70,
    moveSpeed: 130,
    attackInterval: 1250,
    height: 0.88,
    sheets: baseSheets('alphaWolf'),
    clips: WOLF_CLIPS,
    attack: { duration: 400, hitAt: 200 },
    skills: [],
    fallback: { form: 't5', tint: 0xa3a9c4, scale: 1.08 },
  },
  treantBoss: {
    id: 'treantBoss',
    name: 'Cổ Thụ Ma Thần',
    hpMult: 70,
    atkMult: 0.26,
    range: 104,
    moveSpeed: 70,
    attackInterval: 1700,
    height: 1.7,
    sheets: bossSheets('treantBoss', TREANT_SKILLS, FOREST_DIR),
    clips: TREANT_CLIPS,
    // 4 khung ở 9 khung/giây, đòn chạm ở khung 2
    attack: { duration: 444, hitAt: 222 },
    skills: TREANT_SKILLS,
    boss: true,
    fallback: { form: 'dragon', tint: 0x7f9a46, scale: 1.45 },
  },
  shadowSoldier: {
    id: 'shadowSoldier',
    name: 'Bóng lính',
    hpMult: 10,
    atkMult: 0.15,
    range: 70,
    moveSpeed: 110,
    attackInterval: 1250,
    height: 1.0,
    sheets: baseSheets('shadowSoldier', DEFENSE_DIR),
    clips: {
      idle: { sheet: 'base', start: 0, count: 4, fps: 6, loop: true },
      run: { sheet: 'base', start: 4, count: 4, fps: 9, loop: true },
      attack: { sheet: 'base', start: 8, count: 4, fps: 9, loop: false },
      hurt: { sheet: 'extra', start: 0, count: 4, fps: 12, loop: false },
      defeat: { sheet: 'extra', start: 4, count: 4, fps: 8, loop: false },
      spawn: { sheet: 'none', start: 0, count: 1, fps: 10, loop: false },
    },
    attack: { duration: 440, hitAt: 220 },
    skills: [],
    fallback: { form: 't5', tint: 0x5d4b7a, scale: 1.0 },
  },
  shadowRunner: {
    id: 'shadowRunner',
    name: 'Bóng tốc',
    hpMult: 7,
    atkMult: 0.12,
    range: 66,
    moveSpeed: 180,
    attackInterval: 1000,
    height: 0.92,
    sheets: baseSheets('shadowRunner', DEFENSE_DIR),
    clips: {
      idle: { sheet: 'base', start: 0, count: 4, fps: 7, loop: true },
      run: { sheet: 'base', start: 4, count: 4, fps: 12, loop: true },
      attack: { sheet: 'base', start: 8, count: 4, fps: 11, loop: false },
      hurt: { sheet: 'extra', start: 0, count: 4, fps: 12, loop: false },
      defeat: { sheet: 'extra', start: 4, count: 4, fps: 8, loop: false },
      spawn: { sheet: 'none', start: 0, count: 1, fps: 10, loop: false },
    },
    attack: { duration: 360, hitAt: 180 },
    skills: [],
    fallback: { form: 't5', tint: 0x8a4fa8, scale: 0.9 },
  },
  shadowBrute: {
    id: 'shadowBrute',
    name: 'Bóng khổng lồ',
    hpMult: 36,
    atkMult: 0.25,
    range: 86,
    moveSpeed: 75,
    attackInterval: 1600,
    height: 1.48,
    sheets: baseSheets('shadowBrute', DEFENSE_DIR),
    clips: {
      idle: { sheet: 'base', start: 0, count: 4, fps: 5, loop: true },
      run: { sheet: 'base', start: 4, count: 4, fps: 6, loop: true },
      attack: { sheet: 'base', start: 8, count: 4, fps: 7, loop: false },
      hurt: { sheet: 'extra', start: 0, count: 4, fps: 10, loop: false },
      defeat: { sheet: 'extra', start: 4, count: 4, fps: 7, loop: false },
      spawn: { sheet: 'none', start: 0, count: 1, fps: 10, loop: false },
    },
    attack: { duration: 560, hitAt: 320 },
    skills: [],
    boss: true,
    fallback: { form: 'dragon', tint: 0x4b2b63, scale: 1.35 },
  },
  salamander: {
    id: 'salamander',
    name: 'Thằn Lằn Hỏa Ngục',
    hpMult: 11,
    atkMult: 0.16,
    range: 66,
    moveSpeed: 150,
    attackInterval: 1100,
    height: 0.62,
    sheets: baseSheets('salamander', LAVA_DIR),
    clips: WOLF_CLIPS,
    attack: { duration: 400, hitAt: 200 },
    skills: [],
    fallback: { form: 't5', tint: 0xc8502a, scale: 0.86 },
  },
  lavaGolem: {
    id: 'lavaGolem',
    name: 'Người Đá Dung Nham',
    hpMult: 30,
    atkMult: 0.24,
    range: 84,
    moveSpeed: 90,
    attackInterval: 1500,
    height: 1.2,
    sheets: baseSheets('lavaGolem', LAVA_DIR),
    clips: {
      idle: { sheet: 'base', start: 0, count: 4, fps: 5, loop: true },
      run: { sheet: 'base', start: 4, count: 4, fps: 7, loop: true },
      attack: { sheet: 'base', start: 8, count: 4, fps: 8, loop: false },
      hurt: { sheet: 'extra', start: 0, count: 4, fps: 10, loop: false },
      defeat: { sheet: 'extra', start: 4, count: 4, fps: 7, loop: false },
      spawn: { sheet: 'extra', start: 8, count: 4, fps: 8, loop: false },
    },
    attack: { duration: 500, hitAt: 250 },
    skills: [],
    fallback: { form: 'dragon', tint: 0x8a3b1e, scale: 1.2 },
  },
  infernoLord: {
    id: 'infernoLord',
    name: 'Viêm Ma Vương',
    hpMult: 95,
    atkMult: 0.3,
    range: 110,
    moveSpeed: 80,
    attackInterval: 1600,
    height: 1.75,
    sheets: bossSheets('infernoLord', INFERNO_SKILLS, LAVA_DIR),
    clips: TREANT_CLIPS,
    attack: { duration: 444, hitAt: 222 },
    skills: INFERNO_SKILLS,
    boss: true,
    fallback: { form: 'dragon', tint: 0xd2401c, scale: 1.5 },
  },
};

/** Mọi kỹ năng boss, tra theo mã. */
export const ALL_SKILLS: ForestSkillDef[] = Object.values(FOREST_UNITS).flatMap((u) => u.skills);
export const skillDef = (id: string): ForestSkillDef | undefined => ALL_SKILLS.find((s) => s.id === id);

/** Thời gian của một chuỗi khung (ms). */
export const clipMs = (c: ClipDef): number => (c.count / c.fps) * 1000;

/** Mốc đòn chạm của kỹ năng tính từ lúc vung (ms). */
export const impactMs = (s: ForestSkillDef): number => (s.impactFrame / s.clip.fps) * 1000;

/** Các đội hình chọn được trong đấu trường. */
export type ArenaRosterId = 'training' | 'wolves' | 'alphaWolf' | 'treantBoss' | 'salamanders' | 'lavaGolem' | 'infernoLord';

export interface RosterEntry {
  unit: ForestUnitId;
  x: number;
  y: number;
}

export const ARENA_ROSTERS: Record<Exclude<ArenaRosterId, 'training'>, { label: string; units: RosterEntry[] }> = {
  wolves: {
    label: 'Sói Hoang',
    units: [
      { unit: 'wolf', x: 860, y: 410 },
      { unit: 'wolf', x: 900, y: 545 },
      { unit: 'wolf', x: 1010, y: 475 },
    ],
  },
  alphaWolf: {
    label: 'Sói Chúa tinh anh',
    units: [
      { unit: 'alphaWolf', x: 1010, y: 480 },
      { unit: 'wolf', x: 880, y: 410 },
      { unit: 'wolf', x: 900, y: 550 },
    ],
  },
  treantBoss: {
    label: 'Boss Cổ Thụ Ma Thần',
    units: [{ unit: 'treantBoss', x: 1020, y: 480 }],
  },
  salamanders: {
    label: 'Thằn Lằn Hỏa Ngục',
    units: [
      { unit: 'salamander', x: 850, y: 405 },
      { unit: 'salamander', x: 880, y: 550 },
      { unit: 'salamander', x: 990, y: 440 },
      { unit: 'salamander', x: 1020, y: 525 },
    ],
  },
  lavaGolem: {
    label: 'Người Đá Dung Nham',
    units: [
      { unit: 'lavaGolem', x: 1000, y: 480 },
      { unit: 'salamander', x: 870, y: 410 },
      { unit: 'salamander', x: 890, y: 550 },
    ],
  },
  infernoLord: {
    label: 'Boss Viêm Ma Vương',
    units: [{ unit: 'infernoLord', x: 1020, y: 480 }],
  },
};

export const ROSTER_LABELS: Record<ArenaRosterId, string> = {
  training: 'Bóng luyện tập',
  wolves: ARENA_ROSTERS.wolves.label,
  alphaWolf: ARENA_ROSTERS.alphaWolf.label,
  treantBoss: ARENA_ROSTERS.treantBoss.label,
  salamanders: ARENA_ROSTERS.salamanders.label,
  lavaGolem: ARENA_ROSTERS.lavaGolem.label,
  infernoLord: ARENA_ROSTERS.infernoLord.label,
};

/** Kiểu hiển thị của quái rừng trong mô phỏng: 'forest:<mã>'. */
export const forestLook = (id: ForestUnitId): string => `forest:${id}`;
export const forestIdOf = (look: string): ForestUnitId | null => {
  if (!look.startsWith('forest:')) return null;
  const id = look.slice(7) as ForestUnitId;
  return id in FOREST_UNITS ? id : null;
};

/** Mã quái cần tải cho một đội hình. */
export function rosterUnits(id: ArenaRosterId): ForestUnitId[] {
  if (id === 'training') return [];
  return [...new Set(ARENA_ROSTERS[id].units.map((u) => u.unit))];
}
