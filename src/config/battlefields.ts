/**
 * Mặt đất của các trận trên sân trống (Vượt ải, Tháp, đánh chiếm ô, Thử trận). Mỗi vùng có một tranh chiến trường ở
 * `public/assets/battlefields/` (xuất bằng `tools/cut_battlefields.py`): bãi trống ở giữa, cảnh của vùng ôm quanh bốn mép.
 * Ô của một nền văn minh thì đánh trên nền làng của nền đó.
 */
import { CIVS, type CivId } from './civilizations';
import type { TerrainId } from './terrain';

export type GroundId = TerrainId | CivId;

/** Đất tối: hiệu ứng vẽ kiểu cộng sáng như ở Đấu trường. Đất sáng thì vẽ đè, không thì lửa và ánh vàng ngả xanh chanh. */
const DARK: ReadonlySet<GroundId> = new Set<GroundId>(['inferno', 'shadow', 'mine']);
export const isDarkGround = (id: GroundId | undefined): boolean => !!id && DARK.has(id);

/** Màu bụi tung lên khỏi mặt đất khi có người chạy, ngã hay va vào nhau. */
const DUST: Partial<Record<GroundId, number>> = { inferno: 0xa08470, shadow: 0x9a92b4, mine: 0xa3a09c, frost: 0xf2f7ff, desert: 0xe0bd88, sky: 0xdcdde0, forest: 0xb3a581 };
export const dustOf = (id: GroundId | undefined): number => (id && DUST[id]) ?? 0xc4b08c;

export function groundArt(id: GroundId): { key: string; url: string } {
  // Trùng khoá với nền làng (`groundKey` ở scenes/assault/village.ts) để không tải hai lần cùng một tấm.
  if (id in CIVS) return { key: `raid-ground-${id}`, url: `assets/landing/village-${id}.webp` };
  return { key: `battlefield-${id}`, url: `assets/battlefields/${id}.webp` };
}

/**
 * Bề ngang tranh trên sân (px sân), cao theo tỉ lệ 16:9. Đủ rộng để bầy địch tràn ra từ rìa vẫn nằm trong tranh, mà không to hơn
 * để nét vẽ không nhoè. Màn dọc nhìn theo chiều cao nên cần tranh lớn hơn.
 */
export const GROUND_W = { landscape: 3560, portrait: 5600 } as const;
export const GROUND_RATIO = 9 / 16;
