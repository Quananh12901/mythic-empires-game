/** Bộ não tự đánh của tướng ở Đấu trường: tướng địch và tướng người chơi khi bật Tự động. */
import type { BattleSim } from '../BattleSim';
import { isSilenced } from '../../config/counters';
import { FOE_SKILL_RANGE } from './types';
import { arenaKitOf } from '../heroes/arenaKit';
import { dodgesAlone, escapeSpot } from './bosses/zones';

/**
 * AI của tướng địch, chạy trong ngữ cảnh tướng địch: bấm đúng các nút người chơi có (`request*`),
 * nên chỉ dùng được chiêu đã mở theo cấp và phải chờ hồi chiêu, năng lượng như người chơi.
 * Không dùng `rand` để trận không có tướng địch giữ nguyên kết quả.
 */
export function foeThink(sim: BattleSim): void {
  const h = sim.hero;
  if (!h.alive || h.action) return;
  // Câm lặng (trang bị Mộng Hồ Tiêu): không tung chiêu, không biến hình.
  if (isSilenced(h, sim.time)) return;
  const target = sim.nearest(h);
  if (!target) return;
  const near = sim.dist(h, target) <= FOE_SKILL_RANGE;
  arenaKitOf(sim.heroId).foeThink(sim, h, near);
}

/**
 * AI tự động tung chiêu cho tướng người chơi khi bật "Tự chiêu":
 * không gọi `rand`, tối ưu theo tầm đánh từng tướng và giữ nguyên trạng thái hóa rồng / Thánh Thể.
 */
export function playerAutoThink(sim: BattleSim): void {
  const h = sim.hero;
  if (h.alive && h.action?.kind === 'megumiChannel') {
    // Đang Trấn Bóng mà gọi thêm được thức thần thì ngừng để gọi.
    if (sim.canSkill3().ok) sim.requestSkill3();
    else if (sim.canSkill1().ok) sim.requestSkill1();
    return;
  }
  if (!h.alive || h.action) return;
  // Đang đứng trong vùng chiêu của boss thì bước ra trước, ra chiêu sau.
  if (dodgesAlone(sim, h) && sim.time >= h.rootedUntil && escapeSpot(sim, h, h.id)) return;
  const target = sim.nearest(h);
  if (!target) return;
  arenaKitOf(sim.heroId).autoThink(sim, h, sim.dist(h, target));
}
