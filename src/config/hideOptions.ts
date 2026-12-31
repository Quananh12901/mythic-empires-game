import type { HideKey } from '../battle/fightSettings';

/** Chữ trên các công tắc ẩn bớt trong bảng Cài đặt (ui/options.ts). */
export interface HideText {
  key: HideKey;
  label: string;
  desc: string;
}

/** Những thứ ẩn được trong trận. */
export const BATTLE_HIDES: readonly HideText[] = [
  { key: 'hideDamage', label: 'Ẩn số sát thương', desc: 'Số bật ra khi trúng đòn' },
  { key: 'hideHeal', label: 'Ẩn số hồi máu và khiên', desc: 'Số xanh bay lên khi được hồi hoặc được chắn' },
  { key: 'hideStats', label: 'Ẩn chỉ số', desc: 'Số máu, số năng lượng trên thẻ tướng và số máu của boss' },
  { key: 'hideBars', label: 'Ẩn thanh máu trên sân', desc: 'Thanh nhỏ theo từng tướng, lính, quái và công trình' },
  { key: 'hideMarks', label: 'Ẩn huy hiệu tướng', desc: 'Chân dung tròn trên đầu tướng địch, và tướng của bạn lúc xếp quân' },
  { key: 'hideCallouts', label: 'Ẩn tên chiêu và chữ lớn', desc: 'Tên chiêu, liên kích, lời báo giữa màn' },
  { key: 'hideClock', label: 'Ẩn đồng hồ và khung điểm', desc: 'Thời gian, số sao, thanh so sức hai bên' },
  { key: 'hideHints', label: 'Ẩn lời nhắc', desc: 'Dòng nhắc thao tác và nhắc đỡ đòn' },
];

/** Những thứ ẩn được trong làng. */
export const VILLAGE_HIDES: readonly HideText[] = [
  { key: 'hideGoal', label: 'Ẩn ô việc cần làm', desc: 'Ô nhắc mục tiêu dưới thẻ người chơi' },
  { key: 'hideCamera', label: 'Ẩn nút phóng to, thu nhỏ', desc: 'Vẫn lăn chuột hoặc chụm hai ngón để phóng' },
  { key: 'hideLife', label: 'Ẩn dân làng, thú và mây', desc: 'Làng vắng hơn, máy yếu chạy nhẹ hơn' },
];
