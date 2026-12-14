import type { Resources } from '../core/types';
import { FOREST_UNITS, type ForestUnitId } from './forest';

/**
 * Chế độ Vượt ải (Chiến dịch chính tuyến): 4 chương × 5 ải = 20 ải liên tiếp.
 * - Mỗi ải có cấp đề xuất cố định (`enemyLevel`), quái không tự co giãn theo tướng nên người chơi cảm nhận rõ tiến trình mạnh lên.
 * - Vượt ải N mở khoá ải N+1. Mỗi ải thưởng lớn lần đầu (`campaign:stage:N` qua RewardService).
 * - Đánh lại ải đã qua vẫn cho thưởng cày cuốc nhẹ (vàng + XP tướng) để luyện tướng và thử đội hình.
 */

export const ADVENTURE_MAX_STAGE = 20;

export interface AdventureChapterDef {
  no: 1 | 2 | 3 | 4;
  title: string;
  intro: string;
}

export interface AdventureEnemyPlacement {
  unit: ForestUnitId;
  x: number;
  y: number;
  hpScale?: number;
  atkScale?: number;
}

export interface AdventureStageDef {
  /** Số thứ tự toàn cục (1..20). */
  id: number;
  chapter: 1 | 2 | 3 | 4;
  /** Số thứ tự trong chương (1..5). */
  stageInChapter: number;
  title: string;
  tierLabel: string;
  tierClass: 'common' | 'elite' | 'boss';
  recommendedLevel: number;
  lore: string;
  enemies: AdventureEnemyPlacement[];
  reward: { resources: Partial<Resources>; xp: number; heroXp: number };
}

export const ADVENTURE_CHAPTERS: readonly AdventureChapterDef[] = [
  {
    no: 1,
    title: 'Khu Rừng Bị Nguyền Rủa',
    intro: 'Bầy sói hoang và cổ thụ ngàn năm thức tỉnh ở bìa rừng phía bắc vương quốc.',
  },
  {
    no: 2,
    title: 'Quân Đoàn Bóng Tối',
    intro: 'Đội quân hắc ảnh trỗi dậy từ phế tích cổ, rình rập biên ải trước cổng thành.',
  },
  {
    no: 3,
    title: 'Hang Nham Thạch',
    intro: 'Dưới chân núi lửa rực cháy, Viêm Ma Vương thống lĩnh bầy thằn lằn lửa và người đá dung nham.',
  },
  {
    no: 4,
    title: 'Đại Chiến Thần Thoại',
    intro: 'Các chúa tể rừng sâu, bóng tối và hỏa ngục hợp lực trong thử thách đỉnh cao.',
  },
];

const round10 = (n: number) => Math.round(n / 10) * 10;

function makeReward(id: number, tier: 'common' | 'elite' | 'boss'): AdventureStageDef['reward'] {
  const mult = tier === 'boss' ? 2.1 : tier === 'elite' ? 1.35 : 1;
  return {
    resources: {
      gold: round10((240 + 115 * id) * mult),
      wood: round10((95 + 42 * id) * mult),
      stone: round10((85 + 42 * id) * mult),
      knowledge: Math.round((2 + Math.floor(id / 2)) * (tier === 'boss' ? 1.8 : tier === 'elite' ? 1.25 : 1)),
    },
    xp: Math.round((20 + 8 * id) * mult),
    heroXp: Math.round((35 + 14 * id) * mult),
  };
}

/** Phần thưởng cày lại khi đánh thắng một ải đã từng vượt qua. */
export function adventureRepeatReward(id: number): { gold: number; heroXp: number } {
  const st = adventureStage(id);
  const mult = st.tierClass === 'boss' ? 1.5 : st.tierClass === 'elite' ? 1.2 : 1;
  return {
    gold: round10((40 + 14 * st.id) * mult),
    heroXp: Math.max(8, Math.round((10 + 3 * st.id) * mult)),
  };
}

export const ADVENTURE_STAGES: readonly AdventureStageDef[] = [
  // ---- Chương 1: Khu Rừng Bị Nguyền Rủa (Cấp 1..25) ----
  {
    id: 1,
    chapter: 1,
    stageInChapter: 1,
    title: 'Bầy Sói Rìa Rừng',
    tierLabel: 'Ải thường',
    tierClass: 'common',
    recommendedLevel: 1,
    lore: 'Ba con sói rừng hung dữ tuần tra lối mòn dẫn vào Khu rừng bị nguyền rủa.',
    enemies: [
      { unit: 'wolf', x: 860, y: 420 },
      { unit: 'wolf', x: 920, y: 535 },
      { unit: 'wolf', x: 1010, y: 475 },
    ],
    reward: makeReward(1, 'common'),
  },
  {
    id: 2,
    chapter: 1,
    stageInChapter: 2,
    title: 'Đêm Sói Săn Mồi',
    tierLabel: 'Ải thường',
    tierClass: 'common',
    recommendedLevel: 5,
    lore: 'Đàn sói đông hơn bao vây từ hai cánh rừng sương mù.',
    enemies: [
      { unit: 'wolf', x: 840, y: 405 },
      { unit: 'wolf', x: 860, y: 545 },
      { unit: 'wolf', x: 970, y: 455 },
      { unit: 'wolf', x: 1040, y: 515 },
    ],
    reward: makeReward(2, 'common'),
  },
  {
    id: 3,
    chapter: 1,
    stageInChapter: 3,
    title: 'Thủ Lĩnh Sói Chúa',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 10,
    lore: 'Sói Chúa mang tinh thể lục bảo trên lưng dẫn đầu bầy sói thiện chiến.',
    enemies: [
      { unit: 'alphaWolf', x: 1010, y: 480 },
      { unit: 'wolf', x: 875, y: 410 },
      { unit: 'wolf', x: 895, y: 550 },
    ],
    reward: makeReward(3, 'elite'),
  },
  {
    id: 4,
    chapter: 1,
    stageInChapter: 4,
    title: 'Song Sói Hộ Lâm',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 18,
    lore: 'Hai Sói Chúa canh giữ cổ mộc trung tâm, sẵn sàng xé xác kẻ xâm nhập.',
    enemies: [
      { unit: 'alphaWolf', x: 960, y: 425 },
      { unit: 'alphaWolf', x: 990, y: 535 },
      { unit: 'wolf', x: 860, y: 480 },
    ],
    reward: makeReward(4, 'elite'),
  },
  {
    id: 5,
    chapter: 1,
    stageInChapter: 5,
    title: 'Boss Cổ Thụ Ma Thần',
    tierLabel: 'Boss chương 1',
    tierClass: 'boss',
    recommendedLevel: 25,
    lore: 'Cổ thụ nghìn năm thức tỉnh với bốn kỹ năng đại ngàn và lồng rễ trói buộc.',
    enemies: [{ unit: 'treantBoss', x: 1020, y: 480 }],
    reward: makeReward(5, 'boss'),
  },

  // ---- Chương 2: Quân Đoàn Bóng Tối (Cấp 28..50) ----
  {
    id: 6,
    chapter: 2,
    stageInChapter: 1,
    title: 'Tiền Đồn Hắc Ảnh',
    tierLabel: 'Ải thường',
    tierClass: 'common',
    recommendedLevel: 28,
    lore: 'Toán lính bóng tối chốt chặn con đèo dẫn sang vùng phế tích cổ.',
    enemies: [
      { unit: 'shadowSoldier', x: 860, y: 425 },
      { unit: 'shadowSoldier', x: 890, y: 535 },
      { unit: 'shadowRunner', x: 1000, y: 480 },
    ],
    reward: makeReward(6, 'common'),
  },
  {
    id: 7,
    chapter: 2,
    stageInChapter: 2,
    title: 'Phục Kích Tốc Ảnh',
    tierLabel: 'Ải thường',
    tierClass: 'common',
    recommendedLevel: 33,
    lore: 'Đội hình Bóng tốc lao tới chớp nhoáng từ mọi hướng.',
    enemies: [
      { unit: 'shadowRunner', x: 840, y: 405 },
      { unit: 'shadowRunner', x: 855, y: 550 },
      { unit: 'shadowRunner', x: 960, y: 475 },
      { unit: 'shadowSoldier', x: 1045, y: 480 },
    ],
    reward: makeReward(7, 'common'),
  },
  {
    id: 8,
    chapter: 2,
    stageInChapter: 3,
    title: 'Cự Nhân Bóng Tối',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 38,
    lore: 'Bóng khổng lồ vung trọng quyền nghiền nát mặt đất, có lính hộ vệ hai bên.',
    enemies: [
      { unit: 'shadowBrute', x: 1000, y: 480 },
      { unit: 'shadowSoldier', x: 875, y: 415 },
      { unit: 'shadowRunner', x: 885, y: 545 },
    ],
    reward: makeReward(8, 'elite'),
  },
  {
    id: 9,
    chapter: 2,
    stageInChapter: 4,
    title: 'Thiết Giáp Song Ảnh',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 44,
    lore: 'Hai Bóng khổng lồ song hành tạo thành bức tường hắc ám bất khả xâm phạm.',
    enemies: [
      { unit: 'shadowBrute', x: 965, y: 425 },
      { unit: 'shadowBrute', x: 995, y: 540 },
      { unit: 'shadowRunner', x: 865, y: 480 },
    ],
    reward: makeReward(9, 'elite'),
  },
  {
    id: 10,
    chapter: 2,
    stageInChapter: 5,
    title: 'Boss Chúa Tể Hắc Ám',
    tierLabel: 'Boss chương 2',
    tierClass: 'boss',
    recommendedLevel: 50,
    lore: 'Đại thống lĩnh hắc ám mang sức mạnh khổng lồ cùng đội thân binh tốc ảnh tinh nhuệ.',
    enemies: [
      { unit: 'shadowBrute', x: 1030, y: 480, hpScale: 1.85, atkScale: 1.2 },
      { unit: 'shadowSoldier', x: 880, y: 410, hpScale: 1.2 },
      { unit: 'shadowSoldier', x: 890, y: 550, hpScale: 1.2 },
      { unit: 'shadowRunner', x: 950, y: 480, hpScale: 1.2 },
    ],
    reward: makeReward(10, 'boss'),
  },

  // ---- Chương 3: Hang Nham Thạch (Cấp 54..78) ----
  {
    id: 11,
    chapter: 3,
    stageInChapter: 1,
    title: 'Ổ Thằn Lằn Hỏa Ngục',
    tierLabel: 'Ải thường',
    tierClass: 'common',
    recommendedLevel: 54,
    lore: 'Bốn con thằn lằn vảy hắc thạch canh cửa hang núi lửa, phun lửa thiêu đốt kẻ lạ.',
    enemies: [
      { unit: 'salamander', x: 850, y: 405 },
      { unit: 'salamander', x: 880, y: 550 },
      { unit: 'salamander', x: 990, y: 440 },
      { unit: 'salamander', x: 1020, y: 525 },
    ],
    reward: makeReward(11, 'common'),
  },
  {
    id: 12,
    chapter: 3,
    stageInChapter: 2,
    title: 'Người Đá Dung Nham',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 60,
    lore: 'Khối đá núi lửa khổng lồ tự đứng dậy, mỗi cú đập tay làm dung nham bắn tung.',
    enemies: [
      { unit: 'lavaGolem', x: 1000, y: 480 },
      { unit: 'salamander', x: 870, y: 410 },
      { unit: 'salamander', x: 890, y: 550 },
    ],
    reward: makeReward(12, 'elite'),
  },
  {
    id: 13,
    chapter: 3,
    stageInChapter: 3,
    title: 'Lò Luyện Hỏa Sơn',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 66,
    lore: 'Đội quân dung nham và hắc ảnh giao thoa dưới lòng khe vực rực lửa.',
    enemies: [
      { unit: 'lavaGolem', x: 980, y: 440 },
      { unit: 'shadowBrute', x: 1010, y: 535 },
      { unit: 'salamander', x: 865, y: 485 },
    ],
    reward: makeReward(13, 'elite'),
  },
  {
    id: 14,
    chapter: 3,
    stageInChapter: 4,
    title: 'Song Cự Thạch Nham',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 72,
    lore: 'Hai Người Đá Dung Nham trấn giữ tế đàn nham thạch trước điện Viêm Ma.',
    enemies: [
      { unit: 'lavaGolem', x: 960, y: 420, hpScale: 1.15 },
      { unit: 'lavaGolem', x: 995, y: 540, hpScale: 1.15 },
      { unit: 'salamander', x: 870, y: 475 },
      { unit: 'salamander', x: 1065, y: 480 },
    ],
    reward: makeReward(14, 'elite'),
  },
  {
    id: 15,
    chapter: 3,
    stageInChapter: 5,
    title: 'Boss Viêm Ma Vương',
    tierLabel: 'Boss chương 3',
    tierClass: 'boss',
    recommendedLevel: 78,
    lore: 'Chúa tể lửa cầm búa nham thạch: đập vỡ mặt đất, trói hồn bằng xích lửa và gọi mưa thiên thạch.',
    enemies: [{ unit: 'infernoLord', x: 1020, y: 480 }],
    reward: makeReward(15, 'boss'),
  },

  // ---- Chương 4: Đại Chiến Thần Thoại (Cấp 82..100) ----
  {
    id: 16,
    chapter: 4,
    stageInChapter: 1,
    title: 'Liên Minh Rừng & Hắc Ảnh',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 82,
    lore: 'Sói Chúa và Cự Nhân Bóng Tối đồng loạt xuất kích trong cơn bão hắc ma.',
    enemies: [
      { unit: 'alphaWolf', x: 890, y: 415, hpScale: 1.2 },
      { unit: 'shadowBrute', x: 995, y: 480, hpScale: 1.2 },
      { unit: 'alphaWolf', x: 910, y: 545, hpScale: 1.2 },
    ],
    reward: makeReward(16, 'elite'),
  },
  {
    id: 17,
    chapter: 4,
    stageInChapter: 2,
    title: 'Tam Hùng Tinh Anh',
    tierLabel: 'Tinh anh',
    tierClass: 'elite',
    recommendedLevel: 86,
    lore: 'Ba thủ lĩnh tinh anh của ba vùng đất cùng hội quân cản bước anh hùng.',
    enemies: [
      { unit: 'alphaWolf', x: 885, y: 410, hpScale: 1.25 },
      { unit: 'lavaGolem', x: 985, y: 480, hpScale: 1.25 },
      { unit: 'shadowBrute', x: 940, y: 550, hpScale: 1.25 },
    ],
    reward: makeReward(17, 'elite'),
  },
  {
    id: 18,
    chapter: 4,
    stageInChapter: 3,
    title: 'Cổ Thụ Tái Thế',
    tierLabel: 'Boss hộ pháp',
    tierClass: 'boss',
    recommendedLevel: 90,
    lore: 'Cổ Thụ Ma Thần hồi sinh mạnh mẽ hơn xưa cùng cặp Sói Chúa hộ vệ.',
    enemies: [
      { unit: 'treantBoss', x: 1030, y: 480, hpScale: 1.2 },
      { unit: 'alphaWolf', x: 880, y: 415 },
      { unit: 'alphaWolf', x: 895, y: 545 },
    ],
    reward: makeReward(18, 'boss'),
  },
  {
    id: 19,
    chapter: 4,
    stageInChapter: 4,
    title: 'Viêm Ngục Cuồng Nộ',
    tierLabel: 'Boss hộ pháp',
    tierClass: 'boss',
    recommendedLevel: 95,
    lore: 'Viêm Ma Vương thức tỉnh hoả nộ tối thượng bên cạnh Người Đá Dung Nham.',
    enemies: [
      { unit: 'infernoLord', x: 1030, y: 480, hpScale: 1.2 },
      { unit: 'lavaGolem', x: 890, y: 430 },
      { unit: 'salamander', x: 900, y: 545 },
    ],
    reward: makeReward(19, 'boss'),
  },
  {
    id: 20,
    chapter: 4,
    stageInChapter: 5,
    title: 'Song Ma Vương Chung Cuộc',
    tierLabel: 'Boss tối thượng',
    tierClass: 'boss',
    recommendedLevel: 100,
    lore: 'Cổ Thụ Ma Thần và Viêm Ma Vương cùng giáng lâm trong trận quyết chiến cuối cùng!',
    enemies: [
      { unit: 'treantBoss', x: 970, y: 425, hpScale: 0.92, atkScale: 0.95 },
      { unit: 'infernoLord', x: 1045, y: 530, hpScale: 0.92, atkScale: 0.95 },
    ],
    reward: makeReward(20, 'boss'),
  },
];

export function adventureStage(id: number): AdventureStageDef {
  const idx = Math.max(1, Math.min(ADVENTURE_MAX_STAGE, Math.floor(id))) - 1;
  return ADVENTURE_STAGES[idx];
}

export function adventureStagesOfChapter(chapterNo: 1 | 2 | 3 | 4): AdventureStageDef[] {
  return ADVENTURE_STAGES.filter((s) => s.chapter === chapterNo);
}

/** Danh sách quái đưa vào BattleSim cho một ải. */
export function adventureEnemies(id: number): { name: string; look: ForestUnitId; forest: ForestUnitId; hpMult: number; atkMult: number; x: number; y: number }[] {
  const st = adventureStage(id);
  return st.enemies.map((e) => {
    const d = FOREST_UNITS[e.unit];
    return {
      name: d.name,
      look: e.unit,
      forest: e.unit,
      hpMult: d.hpMult * (e.hpScale ?? 1),
      atkMult: d.atkMult * (e.atkScale ?? 1),
      x: e.x,
      y: e.y,
    };
  });
}

/** Các loại quái cần tải sprite sheet cho ải. */
export function adventureUnits(id: number): ForestUnitId[] {
  return [...new Set(adventureStage(id).enemies.map((e) => e.unit))];
}

export const adventureRewardId = (id: number): string => `campaign:stage:${Math.max(1, Math.min(ADVENTURE_MAX_STAGE, Math.floor(id)))}`;

/** Ải cao nhất đã vượt qua (0 nếu chưa qua ải nào). */
export function highestAdventureStage(hasClaimed: (id: string) => boolean): number {
  let n = 0;
  while (n < ADVENTURE_MAX_STAGE && hasClaimed(adventureRewardId(n + 1))) n++;
  return n;
}

export function adventureStageLabel(id: number): string {
  const st = adventureStage(id);
  return `Ải ${st.id} (Chương ${st.chapter}-${st.stageInChapter}) · ${st.title}`;
}
