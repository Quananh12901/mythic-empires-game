import type { BuildingTypeId } from '../core/types';

/** Dân làng đi lại trong vương quốc: mỗi nghề có tranh, tốc độ và nơi hay lui tới riêng. */
export type VillagerRole = 'farmer' | 'woman' | 'porter' | 'guard' | 'child' | 'scholar';

export interface VillagerDef {
  role: VillagerRole;
  /** Khung bước đi trong tấm `folk`, chạy lặp lại. Khung đứng yên là `stand`. */
  walk: readonly number[];
  stand: number;
  /** Chiều cao cả người trên bản đồ (px thế giới). */
  height: number;
  /** Tốc độ đi (px thế giới mỗi giây) và thời gian mỗi khung bước (ms). */
  speed: number;
  stepMs: number;
  /** Nơi hay tới. Danh sách trống thì đi loanh quanh. */
  visits: readonly BuildingTypeId[];
  /** Chỉ xuất hiện khi làng đã có công trình này. */
  needs?: BuildingTypeId;
}

const cycle = (first: number): readonly number[] => [first, first + 1, first + 2, first + 1];

export const VILLAGERS: Record<VillagerRole, VillagerDef> = {
  farmer: { role: 'farmer', walk: cycle(0), stand: 1, height: 33, speed: 19, stepMs: 190, visits: ['farm', 'house', 'townhall'], needs: 'farm' },
  woman: { role: 'woman', walk: cycle(4), stand: 5, height: 32, speed: 18, stepMs: 190, visits: ['house', 'farm', 'townhall', 'goldvault'] },
  porter: { role: 'porter', walk: cycle(8), stand: 9, height: 33, speed: 17, stepMs: 210, visits: ['sawmill', 'quarry', 'goldvault', 'forge', 'townhall'] },
  guard: { role: 'guard', walk: cycle(12), stand: 13, height: 35, speed: 21, stepMs: 180, visits: ['townhall', 'herohall', 'goldvault', 'forge'] },
  child: { role: 'child', walk: cycle(16), stand: 17, height: 25, speed: 36, stepMs: 120, visits: ['academy', 'house', 'farm', 'townhall'] },
  scholar: { role: 'scholar', walk: cycle(20), stand: 21, height: 33, speed: 14, stepMs: 240, visits: ['academy', 'townhall'], needs: 'academy' },
};

/** Thứ tự dân tới ở khi làng đông lên. */
const ARRIVAL: readonly VillagerRole[] = [
  'woman', 'porter', 'child', 'farmer', 'guard', 'scholar', 'child', 'woman', 'guard', 'porter', 'farmer', 'child', 'woman', 'guard',
];

/** Dân có mặt trong làng: càng nhiều nhà và Nhà chính càng cao thì càng đông. `limit` giảm bớt cho máy yếu. */
export function villagerRoster(built: ReadonlyMap<BuildingTypeId, number>, townhallLevel: number, limit = ARRIVAL.length): VillagerRole[] {
  const houses = built.get('house') ?? 0;
  const count = Math.min(limit, ARRIVAL.length, 3 + houses * 2 + Math.floor(townhallLevel / 4));
  return ARRIVAL.filter((r) => {
    const need = VILLAGERS[r].needs;
    return !need || (built.get(need) ?? 0) > 0;
  }).slice(0, count);
}

/** Tình hình trong làng mà dân nhìn thấy được, để câu nói ăn khớp với việc đang diễn ra. */
export interface VillageNews {
  /** Có công trình đang chờ thu hoạch. */
  harvest: boolean;
  /** Có công trình đang xây hoặc nâng cấp. */
  building: boolean;
  /** Lãnh thổ đang bị đánh. */
  raid: boolean;
  /** Rương sao Vượt ải chờ mở. */
  chests: boolean;
  night: boolean;
  /** Số câu đã trả lời đúng. */
  correct: number;
}

const ROLE_LINES: Record<VillagerRole, readonly string[]> = {
  farmer: ['Vụ này lúa tốt lắm!', 'Bù nhìn canh ruộng giỏi hơn con chó nhà tôi.', 'Đất màu mỡ, trồng gì cũng lên.'],
  woman: ['Trứng còn ấm đây, lãnh chúa lấy vài quả không?', 'Tối nay nhà tôi nấu canh nấm.', 'Bọn trẻ mê đọc sách từ khi có lãnh chúa.'],
  porter: ['Nặng thế này mới gọi là làm việc!', 'Kho sắp đầy, tôi còn vác được vài chuyến nữa.', 'Đường đi êm chân thật.'],
  guard: ['Làng yên ổn, thưa lãnh chúa.', 'Tôi canh cổng, lãnh chúa cứ yên tâm học.', 'Có Kho vàng thì phải có người gác.'],
  child: ['Em vừa đọc xong một trang nữa!', 'Lớn lên em sẽ làm tướng!', 'Đố lãnh chúa đuổi kịp em!'],
  scholar: ['Mỗi câu trả lời đúng là một viên gạch của vương quốc.', 'Sai một câu thì đọc lời giải, câu ấy sẽ quay lại.', 'Ngọn Lửa Tri Thức cháy nhờ người chịu học.'],
};

/** Câu nói khi chạm vào dân làng. Có chuyện đáng báo thì dân nhắc chuyện đó trước. */
export function villagerLine(role: VillagerRole, news: VillageNews, rand: () => number = Math.random): string {
  const hot: string[] = [];
  if (news.raid) hot.push('Có địch đánh vào lãnh thổ! Mở Viễn chinh mau!');
  if (news.harvest) hot.push('Hàng chất đầy kho rồi, lãnh chúa thu đi thôi.');
  if (news.chests) hot.push('Nghe nói có rương thưởng Vượt ải đang chờ mở.');
  if (news.building) hot.push('Thợ đang làm việc, sắp xong rồi!');
  if (hot.length && rand() < 0.6) return hot[Math.floor(rand() * hot.length)];
  const lines = [...ROLE_LINES[role]];
  if (news.night) lines.push('Khuya rồi, lãnh chúa nhớ ngủ sớm.');
  if (news.correct >= 20) lines.push(`Nghe nói lãnh chúa trả lời đúng ${news.correct} câu rồi!`);
  return lines[Math.floor(rand() * lines.length)];
}
