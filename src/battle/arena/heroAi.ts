/** Bộ não tự đánh của tướng ở Đấu trường: tướng địch và tướng người chơi khi bật Tự động. */
import type { BattleSim } from '../BattleSim';
import * as megumiArena from '../heroes/megumi/arena';
import { VANLONG_TUNING } from '../../config/vanlong';
import { isSilenced } from '../../config/counters';
import { FOE_SKILL_RANGE, FOE_SAINT_ENERGY, FOE_DRAGON_HP } from './types';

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
  if (sim.isTriSkillHero) {
    // Diệp Phàm: chiêu 3 là công tắc Thánh Thể; đã biến thì để tự trở về khi cạn năng lượng.
    const ult = sim.heroId === 'diepham' ? !sim.isSaint(h) && h.energy >= FOE_SAINT_ENERGY : true;
    if (ult && sim.canSkill3().ok) sim.requestSkill3();
    else if (near && sim.canSkill1().ok) sim.requestSkill1();
    else if (near && sim.canSkill2().ok) sim.requestSkill2();
    return;
  }
  if (sim.isWukong) {
    if (sim.canTransform().ok) sim.requestTransform();
    else if (!sim.units.some((o) => o.alive && o.ownerId === h.id) && sim.canUltimate().ok) sim.requestUltimate();
    return;
  }
  // Kael: hóa rồng khi máu xuống thấp, tuyệt kỹ khi đủ năng lượng, Bách Liệt Quyền khi đối thủ ở gần.
  if (!h.dragon && h.hp / h.maxHp < FOE_DRAGON_HP && sim.canTransform().ok) sim.requestTransform();
  else if (near && sim.canUltimate().ok) sim.requestUltimate();
  else if (near && sim.canCombo().ok) sim.requestCombo();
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
  const target = sim.nearest(h);
  if (!target) return;
  const d = sim.dist(h, target);
  if (sim.isTriSkillHero) {
    if (sim.heroId === 'diepham') {
      if (!sim.isSaint(h) && h.energy >= 35 && sim.canSkill3().ok) sim.requestSkill3();
      else if (d <= 360 && sim.canSkill2().ok) sim.requestSkill2();
      else if (d <= 320 && sim.canSkill1().ok) sim.requestSkill1();
      return;
    }
    if (sim.heroId === 'vanlong') {
      if (sim.canSkill3().ok) sim.requestSkill3();
      else if (d <= VANLONG_TUNING.longchau.range && (sim.pearlStacks() >= 2 || d <= 320) && sim.canSkill2().ok) sim.requestSkill2();
      else if (d <= VANLONG_TUNING.thuylongquyen.reach + 130 && sim.canSkill1().ok) sim.requestSkill1();
      return;
    }
    if ((sim.heroId === 'chucuoi' || d <= 350) && sim.canSkill3().ok) sim.requestSkill3();
    else if (d <= 380 && sim.canSkill2().ok) sim.requestSkill2();
    else if (d <= 290 && sim.canSkill1().ok) sim.requestSkill1();
    else if (sim.heroId === 'megumi' && !sim.canSkill1().ok && d <= 600 && sim.canChannel().ok) megumiArena.startMegumiChannel(sim);
    return;
  }
  if (sim.isWukong) {
    if (sim.canTransform().ok) sim.requestTransform();
    else if ((!sim.can(h.level, 'dainao') || h.energy < 78) && !sim.units.some((o) => o.alive && o.ownerId === h.id) && sim.canUltimate().ok) {
      sim.requestUltimate();
    }
    return;
  }
  // Kael: bật Long Hóa ngay khi mở khoá (không tự tắt), tung tuyệt kỹ khi địch trong tầm,
  // bấm Bách Liệt Quyền khi đối thủ ở gần.
  if (!h.dragon && sim.canTransform().ok) sim.requestTransform();
  else if (d <= 480 && sim.canUltimate().ok) sim.requestUltimate();
  else if (d <= sim.reach(h) * 2 && sim.canCombo().ok) sim.requestCombo();
}
