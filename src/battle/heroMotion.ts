import type { HeroId } from '../config/heroes';

// Chỉ đổi vị trí vẽ. Hai bàn chân trở về điểm neo cuối nhịp, giữ nguyên tầm đánh.
const reach: Record<HeroId, number> = {
  lubu: 0.102, chucuoi: 0.086, diepham: 0.088, megumi: 0.043, vanlong: 0.067, wukong: 0.094, kael: 0,
  nhatthuc: 0.12, nguumavuong: 0.095, nhaiti: 0.1, giacatluong: 0.05, hangnga: 0.05, thanhsuong: 0.045, duongtien: 0.095,
};
const smooth = (u: number) => u * u * (3 - 2 * u);

export function stride(id: HeroId, pose: string, elapsed: number, duration: number, hurt = 0) {
  let advance = 0;
  let rise = 0;
  const u = Math.min(1, Math.max(0, elapsed / Math.max(1, duration)));
  const floating = id === 'vanlong';
  if (pose === 'run') {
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
