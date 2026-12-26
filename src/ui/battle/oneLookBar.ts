/**
 * Ba ô chiêu và huy hiệu trạng thái của các tướng một bộ tranh (`ONE_LOOK_IDS`),
 * dùng chung cho thanh Đấu trường và thanh của các trận trên sân rộng.
 */
import { GIACAT_TUNING } from '../../config/giacatluong';
import { HANGNGA_TUNING } from '../../config/hangnga';
import type { OneLookId } from '../../config/heroArt';
import { hasSkill } from '../../config/heroes';
import { NGUU_TUNING } from '../../config/nguumavuong';
import { NHAITI_TUNING } from '../../config/nhaiti';
import { THANHSUONG_TUNING } from '../../config/thanhsuong';
import { TRI_SKILL_HEROES } from '../../config/triSkillHeroes';

export interface TriBarSpec {
  ids: [string, string, string];
  /** Thời gian hồi của ba chiêu (ms). */
  cds: [number, number, number];
  /** Năng lượng của chiêu 3. */
  cost3: number;
  /** Chữ trên ô chiêu 1 và 2 trong lúc đang tung. */
  casting: [string, string];
}

const BAR: Record<OneLookId, Pick<TriBarSpec, 'cds' | 'casting'>> = {
  nguumavuong: {
    cds: [NGUU_TUNING.manngu.cooldown, NGUU_TUNING.binhthienhong.cooldown, NGUU_TUNING.bachnguu.cooldown],
    casting: ['Đang húc', 'Đang gầm'],
  },
  nhaiti: {
    cds: [NHAITI_TUNING.anhtap.cooldown, NHAITI_TUNING.lienanh.cooldown, NHAITI_TUNING.tatbao.cooldown],
    casting: ['Đang ẩn', 'Đang chém'],
  },
  giacatluong: {
    cds: [GIACAT_TUNING.giodong.cooldown, GIACAT_TUNING.battran.cooldown, GIACAT_TUNING.thattinh.cooldown],
    casting: ['Gọi gió', 'Bày trận'],
  },
  hangnga: {
    cds: [HANGNGA_TUNING.trangram.cooldown, HANGNGA_TUNING.thongoc.cooldown, HANGNGA_TUNING.linhduoc.cooldown],
    casting: ['Gọi trăng', 'Giã thuốc'],
  },
  thanhsuong: {
    cds: [THANHSUONG_TUNING.hoiphong.cooldown, THANHSUONG_TUNING.kiemtrieu.cooldown, THANHSUONG_TUNING.vankiem.cooldown],
    casting: ['Nhảy lùi', 'Thả kiếm'],
  },
};

export function oneLookBar(id: OneLookId): TriBarSpec {
  const def = TRI_SKILL_HEROES[id]!;
  return { ids: def.ids, cost3: def.skill3Cost, ...BAR[id] };
}

/** Những thứ tướng đang tích, hai loại trận đưa vào giống nhau. */
export interface OneLookState {
  now: number;
  level: number;
  /** Số đòn đã chịu, dồn cho cú côn nứt đất của Ngưu Ma Vương. */
  hits: number;
  braceUntil?: number;
  /** Số đèn Thất Tinh còn cháy. */
  lamps?: number;
  /** Tầng Kiếm Ý của Thanh Sương. */
  stacks: number;
  /** Số địch đang bị Nhai Tí ghi thù. */
  grudges: number;
}

export interface BarChip {
  cls: 'dragon' | 'shield' | 'stack' | 'stack.full';
  text: string;
}

/** Huy hiệu riêng của từng tướng. Chữ ngắn để vừa cả khung tướng hẹp ở sân rộng. */
export function oneLookChips(id: OneLookId, s: OneLookState): BarChip[] {
  const out: BarChip[] = [];
  if (id === 'nguumavuong') {
    const left = (s.braceUntil ?? 0) - s.now;
    if (left > 0) out.push({ cls: 'shield', text: `Dội đòn ${Math.ceil(left / 1000)}s` });
    const need = NGUU_TUNING.binhthien.hits;
    if (hasSkill(id, s.level, 'binhthien')) out.push(s.hits >= need ? { cls: 'stack.full', text: 'Nộ đầy' } : { cls: 'stack', text: `Nộ ${s.hits}/${need}` });
  } else if (id === 'nhaiti') {
    if (s.grudges > 0) out.push({ cls: 'stack', text: `Thù Ấn ×${s.grudges}` });
  } else if (id === 'giacatluong') {
    if (s.lamps) out.push({ cls: 'dragon', text: `Đèn ${s.lamps}/${GIACAT_TUNING.thattinh.lamps}` });
  } else if (id === 'thanhsuong') {
    const max = THANHSUONG_TUNING.kiemy.max;
    const n = Math.floor(s.stacks);
    if (n > 0) out.push({ cls: n >= max ? 'stack.full' : 'stack', text: `Kiếm Ý ${n}/${max}` });
  }
  return out;
}

/** Số kiếm Kiếm Triều sẽ thả ra với `stacks` tầng Kiếm Ý. */
export const swarmSize = (stacks: number): number => THANHSUONG_TUNING.kiemtrieu.baseSwords + Math.floor(stacks);
