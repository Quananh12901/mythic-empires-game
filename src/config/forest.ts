/**
 * Chương "Khu rừng bị nguyền rủa": quái, boss Cổ Thụ Ma Thần và bốn kỹ năng của nó.
 *
 * Tranh mới dùng tám tư thế 4×2, một điểm neo dưới chân. Hiệu ứng 4×4 riêng cho mỗi chiêu.
 * Bảng clips vẫn quy định nhịp trận. Bộ vẽ lấy tư thế ứng với thời điểm ra đòn.
 */

export type ForestUnitId =
  | 'wolf'
  | 'alphaWolf'
  | 'treantBoss'
  | 'shadowSoldier'
  | 'shadowRunner'
  | 'shadowBrute'
  | 'shadowLord'
  | 'salamander'
  | 'lavaGolem'
  | 'infernoLord'
  | 'snowWolf'
  | 'iceSprite'
  | 'yeti'
  | 'frostQueen'
  | 'scarab'
  | 'mummy'
  | 'scorpion'
  | 'pharaoh'
  | 'voMinh';
export type ForestSkillId =
  | 'root_prison'
  | 'ancient_root_slam'
  | 'cursed_spore_bloom'
  | 'wrath_of_cursed_forest'
  | 'magma_slam'
  | 'flame_chains'
  | 'meteor_rain'
  | 'ice_wall'
  | 'frost_nova'
  | 'blizzard'
  | 'scarab_call'
  | 'sand_grasp'
  | 'sun_curse'
  | 'mind_orb'
  | 'memory_tide';

export const FOREST_DIR = 'assets/enemies/forest';
export const DEFENSE_DIR = 'assets/enemies/defense';
/** Chương 2 · Hang Nham Thạch. */
export const LAVA_DIR = 'assets/enemies/lava';
/** Chương 5 · Băng Nguyên Vĩnh Cửu. */
export const FROST_DIR = 'assets/enemies/frost';
/** Chương 6 · Lăng Mộ Sa Mạc. */
export const TOMB_DIR = 'assets/enemies/tomb';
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
  clip: ClipDef & { poses: readonly number[] };
  /** Hiệu ứng riêng: 16 khung. */
  vfx: ClipDef;
  /**
   * Khung (đếm từ 0) của chuỗi động tác lúc đòn chạm và hiệu ứng bật lên.
   * Khung 6 là khung thứ 7 của tấm (vfxTriggerFrame trong manifest), khoảng 545ms sau khi vung.
   */
  impactFrame: number;
  /** Nơi hiệu ứng nổ: tại mục tiêu, trước mặt boss, quanh boss, hoặc toàn sân (nổ ở từng mục tiêu). */
  place: 'target' | 'front' | 'self' | 'field';
  /** Hệ số sát thương so với công của boss, mỗi lần chạm. */
  damage: number;
  /** Số lần chạm và khoảng cách giữa các lần (ms). */
  ticks: number;
  tickGap: number;
  /** Bán kính vùng ảnh hưởng (px thế giới). */
  radius: number;
  /** Khoá di chuyển mục tiêu (ms), 0 nếu không. */
  root: number;
  /** Đóng băng (choáng) mục tiêu, làm chậm bước chân, trúng độc: thời gian ms. */
  stun?: number;
  slow?: number;
  poison?: number;
  /** Boss tự dựng khiên bằng phần máu tối đa này trong `ms`. */
  selfShield?: { pct: number; ms: number };
  /** Gọi thêm quái; bỏ qua khi trên sân đã có từ `max` con do boss gọi. */
  summon?: { unit: ForestUnitId; count: number; max: number; hpScale: number };
  cooldown: number;
  /** Chỉ dùng khi máu boss dưới tỉ lệ này. */
  belowHp?: number;
  /** Cỡ hiệu ứng so với chiều cao boss. */
  vfxScale: number;
  /** Đặt đáy hiệu ứng ở mặt đất thay vì giữa mục tiêu. Mặc định: mọi kỹ năng trừ loại toàn sân. */
  vfxGround?: boolean;
  /** Khung bắt đầu của tranh hiệu ứng khi trúng đòn (mặc định 0). */
  vfxFrom?: number;
  /** Màu vòng đất khi thiếu tranh hiệu ứng, và chiêu nặng (rung mạnh). */
  tint?: number;
  heavy?: boolean;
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
  attack: {
    duration: number;
    hitAt: number;
    /** Quái đánh xa: lúc phóng đạn. Đạn bay từ mốc này tới `hitAt`. */
    releaseAt?: number;
  };
  /** Tác dụng kèm theo đòn đánh thường lên tướng: làm chậm bước chân, trúng độc (mất máu dần). */
  onHit?: { slowMs?: number; poisonMs?: number };
  /** Gục lần đầu thì đứng dậy sau `delayMs` với phần máu này. Mỗi trận một lần. */
  rise?: { hpPct: number; delayMs: number };
  /** Đòn thường dùng tư thế giáng nặng (ô thứ 7 của tấm). */
  slam?: boolean;
  /** Chiều cao thân trong ô tranh (px) khi khác mức chuẩn, và màu quầng sáng sau lưng boss. */
  artHeight?: number;
  glow?: number;
  skills: ForestSkillDef[];
  /** Boss: luôn nhắm tướng, đứng lùi vào trong sân, thanh máu rộng. */
  boss?: boolean;
  /** Quái boss gọi ra ở Đấu trường (config/bosses.ts), để tranh của chúng được tải sẵn. */
  calls?: readonly ForestUnitId[];
  /** Hình tạm khi thiếu base.png: dạng bóng Kael và màu nhuộm. */
  fallback: { form: 't5' | 'dragon'; tint: number; scale: number };
}

const sheet = (unit: ForestUnitId, name: string, cols = 4, rows = 3, dir = FOREST_DIR): SheetDef => ({ path: `${dir}/${unit}/${name}`, cols, rows });

/** Không nạp lại cả bộ tranh chuyển động khi chỉ đổi kỹ năng. */
function bossSheets(unit: ForestUnitId, skills: ForestSkillDef[], dir: string): Record<string, SheetDef> {
  return {
    ...baseSheets(unit),
    ...Object.fromEntries(skills.map(s => [s.vfx.sheet, sheet(unit, s.vfx.sheet, 4, 4, dir)])),
  };
}

function baseSheets(unit: ForestUnitId): Record<string, SheetDef> {
  return { base: { path: 'assets/hero-art/units/' + unit, cols: 4, rows: 2 } };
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

// Mười hai nhịp, tái dùng tám tư thế. Khung chạm ở nhịp 6, cùng thời điểm với sát thương.
const gestures: Record<ForestSkillId, readonly number[]> = {
  ancient_root_slam: [0, 3, 3, 4, 6, 6, 7, 7, 7, 3, 3, 0],
  root_prison: [0, 0, 4, 4, 5, 6, 7, 7, 3, 3, 0, 0],
  cursed_spore_bloom: [0, 3, 3, 3, 4, 4, 6, 6, 6, 4, 0, 0],
  wrath_of_cursed_forest: [3, 4, 6, 6, 6, 6, 5, 5, 7, 7, 3, 0],
  magma_slam: [0, 3, 4, 4, 6, 6, 7, 7, 7, 3, 3, 0],
  flame_chains: [0, 0, 3, 4, 4, 4, 5, 5, 5, 3, 0, 0],
  meteor_rain: [0, 3, 3, 4, 4, 6, 6, 6, 6, 4, 0, 0],
  ice_wall: [0, 3, 3, 4, 6, 6, 7, 7, 7, 3, 3, 0],
  frost_nova: [0, 0, 3, 4, 4, 4, 5, 5, 5, 3, 0, 0],
  blizzard: [0, 3, 3, 4, 4, 6, 6, 6, 6, 4, 0, 0],
  scarab_call: [0, 3, 3, 4, 6, 6, 7, 7, 7, 3, 3, 0],
  sand_grasp: [0, 0, 3, 4, 4, 4, 5, 5, 5, 3, 0, 0],
  sun_curse: [0, 3, 3, 4, 4, 6, 6, 6, 6, 4, 0, 0],
  mind_orb: [0, 7, 7, 4, 4, 4, 5, 5, 5, 1, 0, 0],
  memory_tide: [0, 1, 7, 7, 4, 4, 6, 6, 5, 5, 1, 0],
};
const skillClip = (id: ForestSkillId): ForestSkillDef['clip'] =>
  ({ sheet: 'base', start: 0, count: gestures[id].length, poses: gestures[id], fps: 11, loop: false });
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

/** Ba kỹ năng của Nữ Hoàng Băng (Chương 5). */
export const FROST_SKILLS: ForestSkillDef[] = [
  {
    id: 'ice_wall',
    name: 'Tường Băng Vĩnh Cửu',
    clip: skillClip('ice_wall'),
    vfx: vfxClip('ice_wall', 14),
    impactFrame: 6,
    place: 'front',
    damage: 1.7,
    ticks: 1,
    tickGap: 0,
    radius: 150,
    root: 0,
    selfShield: { pct: 0.05, ms: 6000 },
    cooldown: 9500,
    vfxFrom: 4,
    vfxScale: 1.05,
    tint: 0x8fdcff,
    heavy: true,
  },
  {
    id: 'frost_nova',
    name: 'Băng Hoa Phong Ấn',
    clip: skillClip('frost_nova'),
    vfx: vfxClip('frost_nova', 14),
    impactFrame: 6,
    place: 'target',
    damage: 1.2,
    ticks: 1,
    tickGap: 0,
    radius: 95,
    root: 0,
    stun: 1100,
    cooldown: 8500,
    vfxFrom: 4,
    vfxScale: 0.8,
    tint: 0xa8ecff,
  },
  {
    id: 'blizzard',
    name: 'Bão Tuyết Vĩnh Hằng',
    clip: skillClip('blizzard'),
    vfx: vfxClip('blizzard', 12),
    impactFrame: 6,
    place: 'field',
    damage: 0.65,
    ticks: 3,
    tickGap: 450,
    radius: 9999,
    root: 0,
    slow: 3000,
    cooldown: 16000,
    belowHp: 0.6,
    vfxFrom: 4,
    vfxScale: 2.1,
    vfxGround: true,
    tint: 0xdff6ff,
    heavy: true,
  },
];

/** Ba kỹ năng của Pharaoh Bất Tử (Chương 6). */
export const PHARAOH_SKILLS: ForestSkillDef[] = [
  {
    id: 'scarab_call',
    name: 'Hiệu Lệnh Bọ Hung',
    clip: skillClip('scarab_call'),
    vfx: vfxClip('scarab_call', 14),
    impactFrame: 6,
    place: 'self',
    damage: 0.9,
    ticks: 1,
    tickGap: 0,
    radius: 130,
    root: 0,
    summon: { unit: 'scarab', count: 2, max: 4, hpScale: 0.55 },
    cooldown: 13000,
    vfxFrom: 4,
    vfxScale: 0.95,
    tint: 0xe0a83c,
  },
  {
    id: 'sand_grasp',
    name: 'Lưu Sa Trói Chân',
    clip: skillClip('sand_grasp'),
    vfx: vfxClip('sand_grasp', 14),
    impactFrame: 6,
    place: 'target',
    damage: 0.6,
    ticks: 3,
    tickGap: 420,
    radius: 100,
    root: 1500,
    cooldown: 8500,
    vfxFrom: 4,
    vfxScale: 0.85,
    tint: 0xffc766,
  },
  {
    id: 'sun_curse',
    name: 'Lời Nguyền Mặt Trời',
    clip: skillClip('sun_curse'),
    vfx: vfxClip('sun_curse', 15),
    impactFrame: 6,
    place: 'field',
    damage: 1.6,
    ticks: 1,
    tickGap: 0,
    radius: 9999,
    root: 0,
    poison: 4000,
    cooldown: 16000,
    belowHp: 0.6,
    vfxFrom: 4,
    vfxScale: 1.45,
    vfxGround: true,
    tint: 0xffd84a,
    heavy: true,
  },
];

/** Nhịp chung của quái hai dòng Băng Nguyên và Lăng Mộ. Tranh chỉ có tấm base nên các chuỗi khác chỉ quy định thời gian. */
const packClips = (idle: number, run: number, attack: number): ForestUnitDef['clips'] => ({
  idle: { sheet: 'base', start: 0, count: 4, fps: idle, loop: true },
  run: { sheet: 'base', start: 4, count: 4, fps: run, loop: true },
  attack: { sheet: 'base', start: 8, count: 4, fps: attack, loop: false },
  hurt: { sheet: 'extra', start: 0, count: 4, fps: 10, loop: false },
  defeat: { sheet: 'extra', start: 4, count: 4, fps: 8, loop: false },
  spawn: { sheet: 'extra', start: 8, count: 4, fps: 10, loop: false },
});

/** Hai chiêu của Vô Minh (Trí Chiến). Không có tấm hiệu ứng riêng nên phần vẽ dùng vòng sóng màu `tint`. */
export const VOID_SKILLS: ForestSkillDef[] = [
  {
    id: 'mind_orb',
    name: 'Cầu Mê',
    clip: skillClip('mind_orb'),
    vfx: vfxClip('mind_orb', 15),
    impactFrame: 6,
    place: 'target',
    damage: 1.6,
    ticks: 1,
    tickGap: 0,
    radius: 110,
    root: 0,
    cooldown: 7000,
    vfxScale: 0.9,
    tint: 0x9d8cff,
  },
  {
    id: 'memory_tide',
    name: 'Triều Quên Lãng',
    clip: skillClip('memory_tide'),
    vfx: vfxClip('memory_tide', 15),
    impactFrame: 6,
    place: 'field',
    damage: 1.9,
    ticks: 1,
    tickGap: 0,
    radius: 150,
    root: 0,
    cooldown: 9000,
    vfxScale: 1.2,
    tint: 0x6fd6ff,
    heavy: true,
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
    sheets: baseSheets('shadowSoldier'),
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
    sheets: baseSheets('shadowRunner'),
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
    sheets: baseSheets('shadowBrute'),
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
  // Boss chương bóng tối. Chỉ có ở Đấu trường nên bộ chiêu nằm trong config/bosses.ts, không có chiêu Trí Chiến.
  shadowLord: {
    id: 'shadowLord',
    name: 'Chúa Tể Hắc Ám',
    hpMult: 80,
    atkMult: 0.29,
    range: 106,
    moveSpeed: 86,
    attackInterval: 1600,
    height: 1.72,
    sheets: baseSheets('shadowLord'),
    clips: TREANT_CLIPS,
    attack: { duration: 444, hitAt: 222 },
    skills: [],
    calls: ['shadowSoldier'],
    boss: true,
    glow: 0xb08cff,
    fallback: { form: 'dragon', tint: 0x4b2b63, scale: 1.5 },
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
    sheets: baseSheets('salamander'),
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
    sheets: baseSheets('lavaGolem'),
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
  // ---- Dòng Băng Nguyên (Chương 5) ----
  snowWolf: {
    id: 'snowWolf',
    name: 'Sói Tuyết',
    hpMult: 11,
    atkMult: 0.15,
    range: 64,
    moveSpeed: 155,
    attackInterval: 1100,
    height: 0.72,
    artHeight: 170,
    sheets: baseSheets('snowWolf'),
    clips: WOLF_CLIPS,
    attack: { duration: 400, hitAt: 200 },
    onHit: { slowMs: 1200 },
    skills: [],
    fallback: { form: 't5', tint: 0xbfe6ff, scale: 0.9 },
  },
  iceSprite: {
    id: 'iceSprite',
    name: 'Tinh Linh Băng',
    hpMult: 8,
    atkMult: 0.15,
    range: 290,
    moveSpeed: 105,
    attackInterval: 1700,
    height: 0.82,
    sheets: baseSheets('iceSprite'),
    clips: packClips(6, 8, 8),
    // Vung tay 240ms rồi mảnh băng bay 280ms tới đích.
    attack: { duration: 640, hitAt: 520, releaseAt: 240 },
    onHit: { slowMs: 1600 },
    skills: [],
    fallback: { form: 't5', tint: 0x8fdcff, scale: 0.85 },
  },
  yeti: {
    id: 'yeti',
    name: 'Người Tuyết Khổng Lồ',
    hpMult: 32,
    atkMult: 0.25,
    range: 86,
    moveSpeed: 88,
    attackInterval: 1550,
    height: 1.28,
    slam: true,
    sheets: baseSheets('yeti'),
    clips: packClips(5, 7, 8),
    attack: { duration: 520, hitAt: 270 },
    onHit: { slowMs: 1500 },
    skills: [],
    fallback: { form: 'dragon', tint: 0xcfe9ff, scale: 1.25 },
  },
  frostQueen: {
    id: 'frostQueen',
    name: 'Nữ Hoàng Băng',
    hpMult: 100,
    atkMult: 0.3,
    range: 112,
    moveSpeed: 82,
    attackInterval: 1600,
    height: 1.7,
    sheets: bossSheets('frostQueen', FROST_SKILLS, FROST_DIR),
    clips: TREANT_CLIPS,
    attack: { duration: 444, hitAt: 222 },
    onHit: { slowMs: 1200 },
    skills: FROST_SKILLS,
    boss: true,
    glow: 0x9fdcff,
    fallback: { form: 'dragon', tint: 0x9fdcff, scale: 1.45 },
  },
  // ---- Dòng Lăng Mộ Sa Mạc (Chương 6) ----
  scarab: {
    id: 'scarab',
    name: 'Bọ Hung',
    hpMult: 6,
    atkMult: 0.11,
    range: 62,
    moveSpeed: 165,
    attackInterval: 950,
    height: 0.52,
    artHeight: 130,
    sheets: baseSheets('scarab'),
    clips: packClips(7, 12, 11),
    attack: { duration: 360, hitAt: 180 },
    skills: [],
    fallback: { form: 't5', tint: 0x2f8f8a, scale: 0.7 },
  },
  mummy: {
    id: 'mummy',
    name: 'Xác Ướp',
    hpMult: 11,
    atkMult: 0.17,
    range: 70,
    moveSpeed: 95,
    attackInterval: 1300,
    height: 1.0,
    sheets: baseSheets('mummy'),
    clips: packClips(5, 7, 9),
    attack: { duration: 440, hitAt: 220 },
    rise: { hpPct: 0.45, delayMs: 1500 },
    skills: [],
    fallback: { form: 't5', tint: 0xcbb68a, scale: 1.0 },
  },
  scorpion: {
    id: 'scorpion',
    name: 'Bọ Cạp Độc',
    hpMult: 28,
    atkMult: 0.21,
    range: 88,
    moveSpeed: 115,
    attackInterval: 1400,
    height: 1.0,
    artHeight: 170,
    slam: true,
    sheets: baseSheets('scorpion'),
    clips: packClips(5, 9, 9),
    attack: { duration: 480, hitAt: 240 },
    onHit: { poisonMs: 3000 },
    skills: [],
    fallback: { form: 'dragon', tint: 0x7a5a9a, scale: 1.05 },
  },
  pharaoh: {
    id: 'pharaoh',
    name: 'Pharaoh Bất Tử',
    hpMult: 85,
    atkMult: 0.3,
    range: 112,
    moveSpeed: 80,
    attackInterval: 1600,
    height: 1.72,
    sheets: bossSheets('pharaoh', PHARAOH_SKILLS, TOMB_DIR),
    clips: TREANT_CLIPS,
    attack: { duration: 444, hitAt: 222 },
    rise: { hpPct: 0.3, delayMs: 2200 },
    skills: PHARAOH_SKILLS,
    boss: true,
    glow: 0xffd45c,
    fallback: { form: 'dragon', tint: 0xe0b040, scale: 1.45 },
  },
  // ---- Boss cuối của Trí Chiến: bóng mờ nuốt ký ức. Hiệu ứng chiêu vẽ bằng code (enemyDraw.forestSkillFx). ----
  voMinh: {
    id: 'voMinh',
    name: 'Vô Minh',
    hpMult: 110,
    atkMult: 0.3,
    range: 116,
    moveSpeed: 92,
    attackInterval: 1600,
    height: 1.78,
    sheets: baseSheets('voMinh'),
    clips: TREANT_CLIPS,
    attack: { duration: 444, hitAt: 222 },
    skills: VOID_SKILLS,
    boss: true,
    glow: 0x9d8cff,
    fallback: { form: 'dragon', tint: 0x6d5bd0, scale: 1.5 },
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
export type ArenaRosterId = 'training' | 'wolves' | 'alphaWolf' | 'treantBoss' | 'shadowLord' | 'salamanders' | 'lavaGolem' | 'infernoLord' | 'snowPack' | 'yeti' | 'frostQueen' | 'tombGuards' | 'scorpion' | 'pharaoh' | 'voMinh';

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
  shadowLord: {
    label: 'Boss Chúa Tể Hắc Ám',
    units: [{ unit: 'shadowLord', x: 1000, y: 480 }],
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
  snowPack: {
    label: 'Sói Tuyết và Tinh Linh Băng',
    units: [
      { unit: 'snowWolf', x: 860, y: 410 },
      { unit: 'snowWolf', x: 880, y: 550 },
      { unit: 'iceSprite', x: 1030, y: 480 },
    ],
  },
  yeti: {
    label: 'Người Tuyết Khổng Lồ',
    units: [
      { unit: 'yeti', x: 990, y: 480 },
      { unit: 'iceSprite', x: 1060, y: 410 },
      { unit: 'snowWolf', x: 880, y: 550 },
    ],
  },
  frostQueen: {
    label: 'Boss Nữ Hoàng Băng',
    units: [{ unit: 'frostQueen', x: 1020, y: 480 }],
  },
  tombGuards: {
    label: 'Xác Ướp và Bọ Hung',
    units: [
      { unit: 'mummy', x: 940, y: 480 },
      { unit: 'scarab', x: 850, y: 405 },
      { unit: 'scarab', x: 860, y: 555 },
      { unit: 'scarab', x: 1040, y: 480 },
    ],
  },
  scorpion: {
    label: 'Bọ Cạp Độc',
    units: [
      { unit: 'scorpion', x: 990, y: 480 },
      { unit: 'mummy', x: 870, y: 415 },
      { unit: 'scarab', x: 880, y: 550 },
    ],
  },
  pharaoh: {
    label: 'Boss Pharaoh Bất Tử',
    units: [{ unit: 'pharaoh', x: 1020, y: 480 }],
  },
  voMinh: {
    label: 'Boss Vô Minh',
    units: [{ unit: 'voMinh', x: 1000, y: 480 }],
  },
};

export const ROSTER_LABELS: Record<ArenaRosterId, string> = {
  training: 'Bóng luyện tập',
  wolves: ARENA_ROSTERS.wolves.label,
  alphaWolf: ARENA_ROSTERS.alphaWolf.label,
  treantBoss: ARENA_ROSTERS.treantBoss.label,
  shadowLord: ARENA_ROSTERS.shadowLord.label,
  salamanders: ARENA_ROSTERS.salamanders.label,
  lavaGolem: ARENA_ROSTERS.lavaGolem.label,
  infernoLord: ARENA_ROSTERS.infernoLord.label,
  snowPack: ARENA_ROSTERS.snowPack.label,
  yeti: ARENA_ROSTERS.yeti.label,
  frostQueen: ARENA_ROSTERS.frostQueen.label,
  tombGuards: ARENA_ROSTERS.tombGuards.label,
  scorpion: ARENA_ROSTERS.scorpion.label,
  pharaoh: ARENA_ROSTERS.pharaoh.label,
  voMinh: ARENA_ROSTERS.voMinh.label,
};

/** Kiểu hiển thị của quái rừng trong mô phỏng: 'forest:<mã>'. */
export const forestLook = (id: ForestUnitId): string => `forest:${id}`;
export const forestIdOf = (look: string): ForestUnitId | null => {
  if (!look.startsWith('forest:')) return null;
  const id = look.slice(7) as ForestUnitId;
  return id in FOREST_UNITS ? id : null;
};

/** Thêm những con boss có thể gọi ra giữa trận, để tranh của chúng được tải sẵn. */
export function withSummons(units: readonly ForestUnitId[]): ForestUnitId[] {
  const called = units.flatMap((u) => [...FOREST_UNITS[u].skills.flatMap((s) => (s.summon ? [s.summon.unit] : [])), ...(FOREST_UNITS[u].calls ?? [])]);
  return [...new Set([...units, ...called])];
}

/** Mã quái cần tải cho một đội hình. */
export function rosterUnits(id: ArenaRosterId): ForestUnitId[] {
  if (id === 'training') return [];
  return withSummons(ARENA_ROSTERS[id].units.map((u) => u.unit));
}
