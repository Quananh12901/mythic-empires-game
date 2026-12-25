/**
 * Làng rộng thêm: lưới tăng từ 44 lên 60 ô mỗi cạnh, thêm 8 ô đất trống ở cả bốn phía.
 * Mã ô tính từ góc trên của làng nên mọi toạ độ trong bản lưu cũ phải dời 8 ô thì công trình mới đứng yên tại chỗ.
 * Dùng cho bản lưu trên máy và bản lưu thô trên máy chủ (Đấu người chơi). Bản đã dời mang dấu `grid`, nên không dời hai lần.
 */
import { MAP_GROW, MAP_TILES } from '../config/constants';

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const moved = (v: unknown): unknown => (typeof v === 'number' && Number.isFinite(v) ? v + MAP_GROW : v);
const movedSpot = (v: unknown): unknown => (isObj(v) ? { ...v, x: moved(v.x), y: moved(v.y) } : v);
const movedList = (v: unknown): unknown => (Array.isArray(v) ? v.map(movedSpot) : v);

function movedLayout(v: unknown): unknown {
  if (!isObj(v) || !isObj(v.pos)) return v;
  return { ...v, pos: Object.fromEntries(Object.entries(v.pos).map(([id, p]) => [id, Array.isArray(p) ? p.map(moved) : p])) };
}

/** Bản lưu theo lưới mới. Bản đã theo lưới mới được trả về nguyên vẹn. Không sửa vào `raw`. */
export function widenSave<T>(raw: T): T {
  if (!isObj(raw) || raw.grid === MAP_TILES) return raw;
  const out: Raw = { ...raw, grid: MAP_TILES, buildings: movedList(raw.buildings) };
  if (Array.isArray(raw.layouts)) out.layouts = raw.layouts.map(movedLayout);
  const army = raw.army;
  if (isObj(army) && isObj(army.assault) && isObj(army.assault.guard)) {
    const { guard } = army.assault;
    out.army = { ...army, assault: { ...army.assault, guard: { ...guard, heroes: movedList(guard.heroes), troops: movedList(guard.troops) } } };
  }
  return out as T;
}
