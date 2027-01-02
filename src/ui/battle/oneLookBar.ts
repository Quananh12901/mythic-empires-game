/**
 * Ba ô chiêu và huy hiệu trạng thái của các tướng một bộ tranh (`ONE_LOOK_IDS`),
 * dùng chung cho thanh Đấu trường và thanh của các trận trên sân rộng.
 */
import { DUONGTIEN_TUNING, isYang } from '../../config/duongtien';
import type { GiantForm } from '../../config/giant';
import { GIACAT_TUNING } from '../../config/giacatluong';
import { HANGNGA_TUNING } from '../../config/hangnga';
import { heroPortrait, type OneLookId } from '../../config/heroArt';
import { GIANT_NAMES, GIANT_SKILLS, hasSkill, HEROES, type HeroId } from '../../config/heroes';
import { NGUU_TUNING } from '../../config/nguumavuong';
import { NHAITI_TUNING } from '../../config/nhaiti';
import { SUN, sunStage } from '../../config/nhatthuc';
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
  nhatthuc: { cds: [SUN.skills[0].cooldown, SUN.skills[1].cooldown, SUN.skills[2].cooldown], casting: ['Xung Nhật', 'Nhật Luân'] },
  thanhsuong: {
    cds: [THANHSUONG_TUNING.hoiphong.cooldown, THANHSUONG_TUNING.kiemtrieu.cooldown, THANHSUONG_TUNING.vankiem.cooldown],
    casting: ['Nhảy lùi', 'Thả kiếm'],
  },
  duongtien: {
    cds: [DUONGTIEN_TUNING.hoaung.cooldown, DUONGTIEN_TUNING.phachson.cooldown, DUONGTIEN_TUNING.thiennhan.cooldown],
    casting: ['Hóa ưng', 'Bổ núi'],
  },
};

/** Ba chiêu của dạng biến hình. Mã chiêu vẫn là của hình người vì mở khoá tính theo đó. */
const FORM_BAR: Partial<Record<OneLookId, Partial<TriBarSpec>>> = {
  duongtien: {
    cds: [DUONGTIEN_TUNING.thienla.cooldown, DUONGTIEN_TUNING.dison.cooldown, DUONGTIEN_TUNING.thucnhat.cooldown],
    casting: ['Quăng xích', 'Nhổ núi'],
  },
  // Toái Nhật Quyền dùng được bất cứ lúc nào trong dạng này và không tốn năng lượng.
  nhatthuc: { cds: [SUN.hopnhat.cooldown, SUN.cuunhat.cooldown, SUN.toainhat.rest], cost3: 0, casting: ['Ép địch', 'Vây đấm'] },
};

export function oneLookBar(id: OneLookId, form = false): TriBarSpec {
  const def = TRI_SKILL_HEROES[id]!;
  return { ids: def.ids, cost3: def.skill3Cost, ...BAR[id], ...(form && FORM_BAR[id]) };
}

/** Chân dung và ba ô chiêu đổi theo dạng biến hình. `sep`: chữ nối tên chiêu với lời mô tả, mỗi thanh một kiểu. */
export function swapForm(id: OneLookId, form: boolean, face: HTMLImageElement | null, buttons: readonly (HTMLElement | undefined)[], sep: string): void {
  if (face) face.src = heroPortrait(id, form);
  TRI_SKILL_HEROES[id]!.ids.forEach((skill, i) => {
    const b = buttons[i];
    if (!b || b.classList.contains('locked')) return;
    const s = (form && GIANT_SKILLS[id]?.find((k) => k.replaces === skill)) || HEROES[id].skills.find((k) => k.id === skill)!;
    (b.querySelector('img') as HTMLImageElement).src = s.icon;
    b.title = s.name + sep + s.description;
    b.setAttribute('aria-label', s.name);
    b.classList.toggle('giant', form);
  });
}

/** Tải sẵn chân dung và biểu tượng của dạng biến hình, để lúc đổi giữa trận ô chiêu không trống. */
export function warmForm(id: HeroId, level: number): void {
  const form = GIANT_NAMES[id];
  if (form && hasSkill(id, level, form.skillId)) for (const src of [heroPortrait(id, true), ...GIANT_SKILLS[id]!.map((s) => s.icon)]) new Image().src = src;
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
  /** Tầng Kiếm Ý của Thanh Sương, số đòn đã đếm cho mắt thứ ba của Dương Tiễn. */
  stacks: number;
  /** Dạng khổng lồ và phần mặt trời La Hầu đã ăn. */
  form?: GiantForm;
  /** Số địch đang bị Nhai Tí ghi thù. */
  grudges: number;
}

export interface BarChip {
  cls: 'dragon' | 'shield' | 'stack' | 'stack.full' | 'yang' | 'yin';
  text: string;
  title?: string;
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
  } else if (id === 'duongtien') {
    const { thauthi: { every }, amduong, phaptuong } = DUONGTIEN_TUNING, until = s.form?.giantUntil;
    if (s.form && until !== undefined) {
      out.push({ cls: 'dragon', text: `Pháp Tướng ${Math.ceil(Math.max(1, Math.min(phaptuong.ms, until - s.now)) / 1000)}s` });
      out.push(isYang(s.form, s.now)
        ? { cls: 'yang', text: 'Dương', title: `Gây thêm ${Math.round(amduong.dmg * 100)}% sát thương` }
        : { cls: 'yin', text: 'Âm', title: `Hồi máu bằng ${Math.round(amduong.heal * 100)}% sát thương gây ra` });
      return out;
    }
    // Hiện cả lúc bằng 0: ẩn đi thì hàng huy hiệu trống, các nút bên dưới trên điện thoại nhảy lên xuống sau mỗi lần đếm đủ.
    if (hasSkill(id, s.level, 'thauthi')) out.push({ cls: s.stacks >= every - 1 ? 'stack.full' : 'stack', text: `Thần Nhãn ${s.stacks}/${every}` });
  } else if (id === 'nhatthuc' && s.form) {
    const until = s.form.giantUntil;
    if (until !== undefined) out.push({ cls: 'dragon', text: `Toàn Thực ${Math.ceil(Math.max(1, until - s.now) / 1000)}s`, title: 'Không thể gục. Hết giờ thì đập nát mặt trời' });
    else {
      const n = Math.floor(s.form.eaten ?? 0);
      out.push({ cls: sunStage(s.form) >= 2 ? 'stack.full' : 'stack', text: `Nhật thực ${n}%`, title: 'Ra đòn trúng để ăn dần mặt trời. Đủ 100% thì nuốt chửng' });
    }
  }
  return out;
}

/** Số kiếm Kiếm Triều sẽ thả ra với `stacks` tầng Kiếm Ý. */
export const swarmSize = (stacks: number): number => THANHSUONG_TUNING.kiemtrieu.baseSwords + Math.floor(stacks);
