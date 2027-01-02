import type { HeroId } from '../config/heroes';
import { SUN } from '../config/nhatthuc';

// Chỉ đổi vị trí vẽ. Hai bàn chân trở về điểm neo cuối nhịp, giữ nguyên tầm đánh.
const reach: Record<HeroId, number> = {
  lubu: 0.102, chucuoi: 0.086, diepham: 0.088, megumi: 0.043, vanlong: 0.067, wukong: 0.094, kael: 0,
  nhatthuc: 0.12, nguumavuong: 0.095, nhaiti: 0.1, giacatluong: 0.05, hangnga: 0.05, thanhsuong: 0.045, duongtien: 0.095,
};
const smooth = (u: number) => u * u * (3 - 2 * u);

/**
 * Tướng không chạy bộ, kèm độ cao lúc di chuyển (phần chiều cao người): La Hầu bay, Gia Cát Lượng cưỡi gió, Hằng Nga lướt trên mây.
 * Hai người sau mặc áo dài che chân: vẽ bước chạy thì lúc nào cũng thấy một bàn chân ở trước, nhìn như chạy cà nhắc.
 */
const FLIES: Partial<Record<HeroId, number>> = { nhatthuc: 0.09, giacatluong: 0.06, hangnga: 0.075 };
/** Di chuyển bằng cách bay: không hất bụi, không nhún theo bước chân. */
export const flies = (id: HeroId): boolean => id in FLIES;

/** Bay cách mặt đất bao nhiêu phần chiều cao. La Hầu ở dạng Toàn Thực (`giant`) thì lơ lửng cả lúc đứng. */
export function hover(id: HeroId, pose: string, giant: boolean): number {
  if (id === 'nhatthuc' && giant) return pose === 'run' ? 0.1 : 0.055;
  return pose === 'run' || (id === 'nhatthuc' && pose === 'gulp') ? FLIES[id] ?? 0 : 0;
}

/** Song Hỏa Quyền: người lao tới theo từng cú đấm, tay vàng rồi tay đen. */
function oneTwo(elapsed: number): number {
  return SUN.songhoa.hits.reduce((sum, hit) => {
    const t = elapsed - hit;
    return sum + (t < -110 || t > 190 ? 0 : t < 0 ? smooth((t + 110) / 110) : 1 - smooth(t / 190));
  }, 0);
}

export function stride(id: HeroId, pose: string, elapsed: number, duration: number, hurt = 0, giant = false) {
  let advance = 0;
  let rise = 0;
  const u = Math.min(1, Math.max(0, elapsed / Math.max(1, duration)));
  const floating = id === 'vanlong';
  // Người đang bay thì dập dềnh chậm, không nhún theo bước chân.
  const flying = pose === 'run' ? flies(id) : id === 'nhatthuc' && giant;
  if (flying && (pose === 'run' || pose === 'idle')) {
    rise = 0.016 * Math.sin(elapsed / 300);
    advance = 0.006 * Math.sin(elapsed / 430);
  } else if (flying && pose === 'basic') {
    advance = 0.075 * oneTwo(elapsed);
  } else if (pose === 'run') {
    // Hai lần bật gót trong một chu kỳ bốn khung.
    const beat = elapsed * Math.PI / (id === 'wukong' ? 165 : 190);
    rise = floating ? 0.038 * Math.sin(beat) : 0.031 * Math.sin(beat) ** 2;
    // Nhấp tới lui phải nhỏ: lớn hơn thì tốc độ trên màn lên xuống năm lần mỗi giây, nhìn như game bị khựng.
    advance = 0.004 * Math.sin(2 * beat);
  } else if (pose === 'idle') {
    const phase = elapsed / (floating ? 370 : 320);
    rise = floating ? 0.045 * Math.sin(phase) : 0;
    advance = (floating ? 0.017 : 0.007) * (1 - Math.cos(phase));
  } else if (pose === 'basic' || pose === 'staff' || pose === 'skill2') {
    // Dồn trọng tâm về sau, phóng tới lúc tiếp xúc rồi hãm dần.
    const contact = id === 'diepham' ? 0.36 : 0.55;
    const prep = contact * 0.45;
    const travel = u < prep ? -0.42 * smooth(u / prep)
      : u < contact ? -0.42 + 1.42 * smooth((u - prep) / (contact - prep))
      : 1 - smooth((u - contact) / (1 - contact));
    advance = reach[id] * travel;
    rise = (floating ? 0.046 : 0.016) * Math.sin(Math.PI * u) * travel;
  } else if (pose === 'skill3' && floating) {
    rise = Math.sin(u * Math.PI) * 0.12;
    advance = -0.04 * Math.sin(u * Math.PI * 2);
  }
  // Khựng lại khi trúng đòn.
  advance -= 0.042 * Math.sin(Math.PI * Math.min(1, Math.max(0, hurt)));
  return { advance, rise };
}
