/** Huy hiệu Long Huyết và nút thứ ba của Kael, dùng chung cho bảng Đấu trường và bảng trận trên sân làng. Số liệu ở config/kael.ts. */
import { avatarFists, KAEL, type Blooded } from '../../config/kael';
import type { Chip } from './write';

/** Hình người: đã tích bao nhiêu phần trăm, hiện cả lúc bằng 0 để hàng nút bên dưới không nhảy. Dạng rồng không có giờ nên chỉ ghi tên dạng. */
export function bloodChip(f: Blooded, ready = false): Chip {
  if (f.dragon) return { cls: 'dragon', text: 'Long Hóa', title: 'Kael là rồng tới khi bạn bấm Pháp Tướng Quyền, tới khi gục hoặc hết trận' };
  if (ready) return { cls: 'stack full wake', text: 'Bấm để hóa rồng', title: 'Bấm vào đây, vào Kael trên sân hoặc phím T' };
  const n = Math.floor(f.blood ?? 0);
  return { cls: n >= 70 ? 'stack full' : 'stack', text: `Long Huyết ${n}%`, title: 'Đánh trúng, bị đánh và hạ địch để tích. Đủ 100% thì bấm vào Kael để hóa rồng' };
}

/** Nút thứ ba: Bão Quyền, hoặc Pháp Tướng Quyền khi là rồng. `left`, `total`: hồi chiêu còn lại và cả quãng (ms). `label`: chữ trên nút, trống thì ghi tên phím. */
export function thirdSkill(f: Blooded, act: string | undefined, readyAt: number, now: number): { left: number; total: number; label: string | null } {
  const total = f.dragon ? KAEL.lockMs : KAEL.storm.cooldown;
  if (act === 'transform') return { left: 0, total, label: 'Hóa rồng' };
  if (act === 'storm') return { left: 0, total, label: 'Đang đánh' };
  if (act === 'dragonAvatar' || act === 'avatar') return { left: 0, total, label: 'Đang tung' };
  const left = readyAt - now;
  const fists = avatarFists(f);
  return { left, total, label: left > 0 ? 'Hồi chiêu' : !f.dragon ? null : fists >= KAEL.avatar.max ? `Đủ ${fists} cú` : `${fists} cú đấm` };
}
