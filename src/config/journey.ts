import type { Resources } from '../core/types';
import { STARTER_STEPS, type GuideProgress, type GuideTarget } from './guide';
import { RAID_MIN_HELD } from './territory';

/**
 * Hành trình: chuỗi mục tiêu có quà, chia theo năm kỷ nguyên (config/ages.ts). Chương sau mở khi Nhà chính sang kỷ đó.
 * Quà đi qua RewardService với mã `journey:<id>`, nên bản lưu không cần trường mới. Đã phát hành thì giữ nguyên `id`.
 */

/** Tiến độ mà các mục tiêu đọc. */
export interface JourneyProgress extends GuideProgress {
  /** Tổng sao Vượt ải. */
  stars: number;
  /** Tầng Tháp cao nhất đã qua. */
  tower: number;
  /** Số boss Trí Chiến đã thắng. */
  wits: number;
  /** Màn cao nhất đã qua ở Giữ làng, và ở Thủ thành của lối chơi cũ. */
  hold: number;
  defense: number;
  /** Số pháo đài đã phá ở Công thành của lối chơi cũ. */
  siege: number;
  heroes: number;
  /** Số ô đội hình đang mở. */
  teamSlots: number;
}

type Pay = 'build' | 'fight' | 'learn' | 'age';

export interface JourneyGoal {
  id: string;
  /** Kỷ nguyên chứa mục tiêu này (1..5). */
  chapter: number;
  title: string;
  text: string;
  target: GuideTarget;
  button: string;
  need: number;
  read: (p: JourneyProgress) => number;
  reward: { resources: Partial<Resources>; heroXp: number };
}

/** Mức quà cơ bản của mỗi chương. Việc xây trả gỗ đá, việc đánh trả XP tướng, việc học trả tri thức. */
const PAY = [
  { gold: 150, wood: 80, stone: 60, knowledge: 4, heroXp: 45 },
  { gold: 700, wood: 350, stone: 300, knowledge: 9, heroXp: 160 },
  { gold: 1600, wood: 800, stone: 700, knowledge: 16, heroXp: 420 },
  { gold: 3400, wood: 1700, stone: 1500, knowledge: 28, heroXp: 1000 },
  { gold: 6500, wood: 3300, stone: 2900, knowledge: 45, heroXp: 2200 },
] as const;

export function journeyPay(chapter: number, kind: Pay): JourneyGoal['reward'] {
  const p = PAY[Math.min(PAY.length, Math.max(1, chapter)) - 1];
  switch (kind) {
    case 'build':
      return { resources: { gold: p.gold, wood: p.wood, stone: p.stone }, heroXp: 0 };
    case 'fight':
      return { resources: { gold: p.gold, knowledge: p.knowledge }, heroXp: p.heroXp };
    case 'learn':
      return { resources: { gold: p.gold, knowledge: p.knowledge * 2 }, heroXp: 0 };
    case 'age':
      return { resources: { gold: p.gold * 2, wood: p.wood * 2, stone: p.stone * 2, knowledge: p.knowledge * 2 }, heroXp: p.heroXp };
  }
}

type Row = [id: string, pay: Pay, title: string, text: string, target: GuideTarget, button: string, need: number, read: JourneyGoal['read']];

const chapter = (no: number, rows: readonly Row[]): JourneyGoal[] =>
  rows.map(([id, pay, title, text, target, button, need, read]) => ({ id, chapter: no, title, text, target, button, need, read, reward: journeyPay(no, pay) }));

const STARTER_PAY: Record<string, Pay> = { learn: 'fight', house: 'build', townhall: 'build', hero: 'fight', stage: 'fight', 'raid-1': 'fight', tile: 'build' };

/** Các việc đầu tiên của bảng Hướng dẫn cũng là các mục tiêu mở màn. */
const starters: JourneyGoal[] = STARTER_STEPS.map((s) => ({
  id: s.id,
  chapter: 1,
  title: s.title,
  text: s.text,
  target: s.target,
  button: s.button,
  need: 1,
  read: (p) => (s.done(p) ? 1 : 0),
  reward: journeyPay(1, STARTER_PAY[s.id] ?? 'build'),
}));

const correct = (p: JourneyProgress) => p.correct;
const hall = (p: JourneyProgress) => p.townhallLevel;
const hero = (p: JourneyProgress) => p.bestHeroLevel;
const stage = (p: JourneyProgress) => p.bestStage;

export const JOURNEY: readonly JourneyGoal[] = [
  ...starters,
  ...chapter(1, [
    ['wits-1', 'fight', 'Thắng trận Trí Chiến đầu tiên', 'Boss gốc cây hỏi, bạn chọn đáp án. Đúng thì tướng ra đòn, sai thì boss đánh.', 'wits', 'Trí Chiến', 1, (p) => p.wits],
    ['learn-10', 'learn', 'Trả lời đúng 10 câu hỏi', 'Nhà chính cần bạn học đủ mới lên bậc được. Câu trong Trí Chiến cũng được tính.', 'learning', 'Học tập', 10, correct],
    ['age-2', 'age', 'Đưa Nhà chính lên cấp 6', 'Cấp 6 mở Kỷ Bộ Lạc: Nhà chính đổi hình, làng đông dân hơn và có thêm chương mục tiêu mới.', 'townhall', 'Nhà chính', 6, hall],
  ]),
  ...chapter(2, [
    ['hero-10', 'fight', 'Nâng một tướng lên cấp 10', 'Tướng lên cấp nhờ XP học tập. Dồn cho một tướng trước để qua ải nhanh hơn.', 'heroes', 'Tướng', 10, hero],
    ['stage-3', 'fight', 'Qua ải 3 ở Vượt ải', 'Ải 3 vừa sức tướng cấp 10. Né khi quái giơ tay, đánh khi nó hụt đòn.', 'stages', 'Vượt ải', 3, stage],
    ['tower-5', 'fight', 'Qua tầng 5 của Tháp', 'Tầng 5 có boss đầu tiên. Mỗi tầng thưởng một lần.', 'tower', 'Tháp', 5, (p) => p.tower],
    ['slots-2', 'build', 'Mở ô đội hình thứ hai', 'Nâng Đại sảnh anh hùng lên bậc II để có Phó tướng đánh cùng.', 'heroes', 'Đội hình', 2, (p) => p.teamSlots],
    ['raid-3', 'fight', 'Đánh thắng 3 làng địch', 'Thả lính ở phía ít tháp canh. Khổng Lồ đi trước chịu đòn, cung thủ đứng sau bắn.', 'assault', 'Đánh làng', 3, (p) => p.villages],
    ['defense-1', 'fight', 'Qua màn 1 ở Giữ làng', 'Xếp lính quanh Nhà chính rồi đỡ ba đợt địch. Nhà chính còn đứng khi hết địch là thắng.', 'hold', 'Giữ làng', 1, (p) => Math.max(p.hold, p.defense)],
    ['tiles-3', 'build', 'Giữ 3 ô lãnh thổ cùng lúc', `Ô đã chiếm tạo tài nguyên mỗi giờ. Giữ từ ${RAID_MIN_HELD} ô thì địch bắt đầu phản công.`, 'map', 'Lãnh thổ', 3, (p) => p.heldTiles],
    ['stars-5', 'fight', 'Gom 5 sao Vượt ải', 'Mỗi ải có ba sao: thắng, còn nửa máu, thắng nhanh. Đủ 5 sao mở được rương trên bản đồ.', 'stages', 'Vượt ải', 5, (p) => p.stars],
    ['learn-50', 'learn', 'Trả lời đúng 50 câu hỏi', 'Mỗi ngày vài câu là đủ. Ôn lại câu sai cũng được tính.', 'learning', 'Học tập', 50, correct],
    ['age-3', 'age', 'Đưa Nhà chính lên cấp 11', 'Kỷ Vương Quốc dựng tường đá, cờ xanh và đài phun nước giữa làng.', 'townhall', 'Nhà chính', 11, hall],
  ]),
  ...chapter(3, [
    ['wits-2', 'fight', 'Thắng 2 boss Trí Chiến', 'Kẻ gác hầm mỏ làm thanh tốc độ cạn gấp đôi. Chọn chắc trước, nhanh sau.', 'wits', 'Trí Chiến', 2, (p) => p.wits],
    ['hero-25', 'fight', 'Nâng một tướng lên cấp 25', 'Cấp 21 là lúc tướng thức tỉnh bậc II và mở thêm chiêu.', 'heroes', 'Tướng', 25, hero],
    ['stage-5', 'fight', 'Hạ boss ở ải 5', 'Cổ Thụ Ma Thần giữ cửa chương đầu. Phá Tâm Rễ trước, để sót thì nó hồi máu.', 'stages', 'Vượt ải', 5, stage],
    ['tower-15', 'fight', 'Qua tầng 15 của Tháp', 'Từ tầng 6 có quái tinh anh. Đánh con yếu trước để bớt bị vây.', 'tower', 'Tháp', 15, (p) => p.tower],
    ['raid-7', 'fight', 'Đánh thắng 7 làng địch', 'Hỏa Pháo và Máy Ném Đá không bắn được quân bay. Mang Khinh Khí Cầu khi làng ít Tháp Tên.', 'assault', 'Đánh làng', 7, (p) => p.villages],
    ['hold-5', 'fight', 'Qua màn 5 ở Giữ làng', 'Tướng lĩnh địch tới ở đợt cuối. Đặt tướng của bạn gần Nhà chính để kịp chặn.', 'hold', 'Giữ làng', 5, (p) => p.hold],
    // Mỗi phe có sẵn hai tướng từ bản 0.17.0, nên mục này cần tướng thứ ba. Mã giữ nguyên để ai đã nhận quà không nhận lại.
    ['heroes-2', 'fight', 'Có tướng thứ ba', 'Quay ở Giếng Ước bằng gỗ, đá hoặc vàng. Gom đủ mảnh của một tướng là mở được tướng đó.', 'wish', 'Giếng Ước', 3, (p) => p.heroes],
    ['stars-12', 'fight', 'Gom 12 sao Vượt ải', 'Quay lại ải cũ khi tướng đã mạnh để lấy nốt sao còn thiếu.', 'stages', 'Vượt ải', 12, (p) => p.stars],
    ['learn-120', 'learn', 'Trả lời đúng 120 câu hỏi', 'Thử môn khác nếu thấy chán. Môn nào cũng cho phần thưởng như nhau.', 'learning', 'Học tập', 120, correct],
    ['age-4', 'age', 'Đưa Nhà chính lên cấp 16', 'Kỷ Đế Chế có sư tử vàng canh cửa và đuốc cháy suốt đêm.', 'townhall', 'Nhà chính', 16, hall],
  ]),
  ...chapter(4, [
    ['hero-45', 'fight', 'Nâng một tướng lên cấp 45', 'Cấp 41 mở bậc III. Trang bị đúng tướng giúp mạnh hơn nhiều cấp.', 'heroes', 'Tướng', 45, hero],
    ['wits-4', 'fight', 'Thắng 4 boss Trí Chiến', 'Boss băng che đáp án trong 3 giây đầu. Đọc kỹ câu hỏi trong lúc chờ.', 'wits', 'Trí Chiến', 4, (p) => p.wits],
    ['stage-10', 'fight', 'Qua ải 10 ở Vượt ải', 'Hết ải 10 là xong chương Quân Đoàn Bóng Tối.', 'stages', 'Vượt ải', 10, stage],
    ['tower-25', 'fight', 'Qua tầng 25 của Tháp', 'Từ tầng 21 mỗi tầng có hai quái tinh anh.', 'tower', 'Tháp', 25, (p) => p.tower],
    ['raid-13', 'fight', 'Đánh thắng 13 làng địch', 'Làng ở vùng này nhiều tường. Mang Lính Thuốc Nổ để mở lối cho cả quân.', 'assault', 'Đánh làng', 13, (p) => p.villages],
    ['hold-10', 'fight', 'Qua màn 10 ở Giữ làng', 'Xây tháp canh gần Nhà chính và tường ở vòng ngoài. Địch dừng lại phá tường thì tháp bắn được lâu hơn.', 'hold', 'Giữ làng', 10, (p) => p.hold],
    ['tiles-8', 'build', 'Giữ 8 ô lãnh thổ cùng lúc', 'Chiếm Thủ phủ của một vùng thì cả vùng thu thêm một nửa.', 'map', 'Lãnh thổ', 8, (p) => p.heldTiles],
    ['stars-25', 'fight', 'Gom 25 sao Vượt ải', 'Đủ 15 sao trong một chương là mở được cả ba rương của chương đó.', 'stages', 'Vượt ải', 25, (p) => p.stars],
    ['learn-250', 'learn', 'Trả lời đúng 250 câu hỏi', 'Đề thi thử có thưởng riêng, mỗi ngày một lần cho mỗi đề.', 'learning', 'Học tập', 250, correct],
    ['age-5', 'age', 'Đưa Nhà chính lên cấp 21', 'Kỷ Thần Thoại, thời đại cuối: tinh thể tri thức sáng giữa trời.', 'townhall', 'Nhà chính', 21, hall],
  ]),
  ...chapter(5, [
    ['hero-80', 'fight', 'Nâng một tướng lên cấp 80', 'Cấp 61 mở bậc IV, cấp 81 mở bậc V là bậc cuối.', 'heroes', 'Tướng', 80, hero],
    ['siege-1', 'fight', 'Đánh thắng 20 làng địch', 'Xem trước làng có tháp gì và lính gì, rồi chọn quân khắc lại. Phá một pháo đài ở Công thành cũng tính.', 'assault', 'Đánh làng', 20, (p) => (p.siege > 0 ? 20 : p.villages)],
    ['stage-15', 'fight', 'Hạ boss ở ải 15', 'Nhiệt đầy thì Viêm Ma Vương phun trào. Né xong thì dồn chiêu lúc nó nguội đá.', 'stages', 'Vượt ải', 15, stage],
    ['wits-6', 'fight', 'Thắng cả 6 boss Trí Chiến', 'Boss cuối phủ sương lên đáp án và hồi máu khi bạn sai.', 'wits', 'Trí Chiến', 6, (p) => p.wits],
    ['tower-40', 'fight', 'Qua tầng 40 của Tháp', 'Tháp có 60 tầng. Qua tầng 40 là đã đi hai phần ba đường.', 'tower', 'Tháp', 40, (p) => p.tower],
    ['heroes-3', 'fight', 'Có ba tướng', 'Tướng cùng phe hoặc đủ ba phe trong đội được cộng thêm chỉ số.', 'wish', 'Giếng Ước', 3, (p) => p.heroes],
    ['stars-50', 'fight', 'Gom 50 sao Vượt ải', 'Mỗi chương có 15 sao.', 'stages', 'Vượt ải', 50, (p) => p.stars],
    ['learn-500', 'learn', 'Trả lời đúng 500 câu hỏi', 'Ngọn Lửa Tri Thức cháy lại trên đỉnh tháp.', 'learning', 'Học tập', 500, correct],
    ['stage-30', 'fight', 'Qua ải 30, ải cuối cùng', 'Pharaoh Bất Tử hồi sinh một lần. Đập ba bình linh hồn trước, giữ chiêu lớn cho lượt sau.', 'stages', 'Vượt ải', 30, stage],
    ['hall-25', 'age', 'Đưa Nhà chính lên cấp 25', 'Cấp cao nhất. Vương quốc của bạn đã hoàn thành.', 'townhall', 'Nhà chính', 25, hall],
  ]),
];

export const journeyRewardId = (id: string): string => `journey:${id}`;
