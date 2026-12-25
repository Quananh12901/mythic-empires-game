import type { BuildingInstance } from '../core/types';

/** Khoảng cách (ô) giữa hai đoạn tường cùng hiện giờ. Gần hơn thì chữ đè lên nhau. */
const GAP = 8;

/**
 * Nâng tường hàng loạt thì cả dải xong cùng một lúc: chỉ vài đoạn cách đều nhau hiện thanh đếm giờ.
 * Trả về id các đoạn tường được hiện. Đoạn nâng riêng lẻ luôn có thanh của mình.
 */
export function wallsShowingTimer(list: Iterable<BuildingInstance>): Set<string> {
  const chosen = new Map<number, BuildingInstance[]>();
  const ids = new Set<string>();
  for (const b of list) {
    if (b.type !== 'wall' || !b.task) continue;
    const near = chosen.get(b.task.end) ?? [];
    if (near.some((o) => Math.max(Math.abs(o.x - b.x), Math.abs(o.y - b.y)) < GAP)) continue;
    near.push(b);
    chosen.set(b.task.end, near);
    ids.add(b.id);
  }
  return ids;
}
