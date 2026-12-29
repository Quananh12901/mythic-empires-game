import { SUN } from './nhatthuc';
/**
 * Số liệu chung của các tướng dùng 3 kỹ năng bấm (mọi tướng trừ Kael và Ngộ Không).
 * Đấu trường (`BattleSim`), Bảo vệ thành (`DefenseSim`) và hai cảnh vẽ đều đọc từ đây,
 * nên thêm một tướng loại này chỉ cần thêm một mục vào `TRI_SKILL_HEROES`
 * (cộng các hàm tung chiêu riêng của tướng trong hai mô phỏng).
 * Chỉ có số liệu và hàm thuần, không import Phaser.
 */
import { CHUCUOI_TUNING, chucuoiAscendLift } from './chucuoi';
import { DIEPHAM_TUNING, diephamLeapLift, diephamStompLift } from './diepham';
import { DUONGTIEN_TUNING, hoaungFade, hoaungLift } from './duongtien';
import { GIACAT_TUNING } from './giacatluong';
import { HANGNGA_TUNING, hangngaLift } from './hangnga';
import { HEROES, heroTierOf, SKILL_TUNING, type HeroId } from './heroes';
import { LUBU_TUNING, lubuLeapLift } from './lubu';
import { MEGUMI_SKILLS, MEGUMI_TUNING } from './megumi';
import { NGUU_TUNING } from './nguumavuong';
import { anhtapFade, NHAITI_TUNING } from './nhaiti';
import { THANHSUONG_TUNING } from './thanhsuong';
import { VANLONG_TUNING, vanlongGrow } from './vanlong';
import { WUKONG_TUNING } from './wukong';

export interface TriSkillHeroDef {
  /** Mã 3 kỹ năng bấm, theo thứ tự phím 1, 2, 3. */
  ids: [string, string, string];
  /** Mã kỹ năng khi đang biến hình (Diệp Phàm dạng Thánh Thể), chỉ Đấu trường dùng. */
  saintIds?: [string, string, string];
  /** Năng lượng chiêu 3 trừ một lần (0: tốn dần, như Diệp Phàm khi biến hình). */
  skill3Cost: number;
  /** Thời điểm trúng đòn của đánh thường, tính từ lúc vung (ms). */
  basicHitAt: number;
  /** Tỉ lệ vẽ tấm 4×3 trên sân đấu, sân Bảo vệ thành và lúc đi dạo trong làng. */
  scale: { arena: number; defense: number; village: number };
  /** Hệ số phóng to theo bậc tướng (Vân Long lớn dần). */
  grow?: (tier: number) => number;
  /** Hệ số phóng to thêm ở Bảo vệ thành khi đang biến hình. */
  saintDefenseScale?: number;
  /** Độ nhấc khỏi mặt đất (px) theo hoạt ảnh, 0 nếu đứng trên đất. */
  lift?: (anim: string, elapsedMs: number, swings: number) => number;
  /** Độ hiện của thân (0..1) theo hoạt ảnh, thiếu thì luôn hiện rõ. `hidden`: tướng đang né mọi đòn. */
  fade?: (anim: string, elapsedMs: number, hidden: boolean) => number;
}

export const TRI_SKILL_HEROES: Partial<Record<HeroId, TriSkillHeroDef>> = {
  megumi: {
    ids: ['trieuhoi', 'hieulenh', 'daitrieuhoi'],
    skill3Cost: MEGUMI_SKILLS.grand.cost,
    basicHitAt: MEGUMI_TUNING.basic.hitAt,
    scale: MEGUMI_TUNING.scale,
  },
  lubu: {
    ids: ['xichtho', 'bavuong', 'mathan'],
    skill3Cost: LUBU_TUNING.mathan.cost,
    basicHitAt: LUBU_TUNING.basic.hitAt,
    scale: LUBU_TUNING.scale,
    lift: (anim, elapsed) => (anim === 'skill3' ? lubuLeapLift(elapsed) : 0),
  },
  vanlong: {
    ids: ['thuylongquyen', 'longchau', 'cuuthienloivu'],
    skill3Cost: VANLONG_TUNING.cuuthienloivu.cost,
    basicHitAt: VANLONG_TUNING.basic.hitAt,
    scale: VANLONG_TUNING.scale,
    grow: vanlongGrow,
  },
  chucuoi: {
    ids: ['nguyetanh', 'tramcanhda', 'caydalentrang'],
    skill3Cost: CHUCUOI_TUNING.caydalentrang.cost,
    basicHitAt: CHUCUOI_TUNING.basic.hitAt,
    scale: CHUCUOI_TUNING.scale,
    lift: (anim, elapsed) => (anim === 'skill3' ? chucuoiAscendLift(elapsed) : 0),
  },
  diepham: {
    ids: ['hanhtubi', 'lucdao', 'hienhoa'],
    // Dạng Thánh Thể dùng chung mốc mở khoá của chiêu 3 (đã biến hình được thì dùng được cả bộ chiêu Thánh Thể).
    saintIds: ['hienhoa', 'hienhoa', 'hienhoa'],
    skill3Cost: 0,
    basicHitAt: DIEPHAM_TUNING.basic.hitAt,
    scale: DIEPHAM_TUNING.scale,
    saintDefenseScale: DIEPHAM_TUNING.hienhoa.sizeMult * 0.92,
    lift: (anim, elapsed, swings) =>
      anim === 'saint1' ? diephamStompLift(elapsed) : anim === 'basic' && (swings - 1) % 3 === 2 ? diephamLeapLift(elapsed) : 0,
  },
  nguumavuong: {
    ids: ['manngu', 'binhthienhong', 'bachnguu'],
    skill3Cost: NGUU_TUNING.bachnguu.cost,
    basicHitAt: NGUU_TUNING.basic.hitAt,
    scale: NGUU_TUNING.scale,
  },
  nhaiti: {
    ids: ['anhtap', 'lienanh', 'tatbao'],
    skill3Cost: NHAITI_TUNING.tatbao.cost,
    basicHitAt: NHAITI_TUNING.basic.hitAt,
    scale: NHAITI_TUNING.scale,
    // Ẩn Nanh: thân mờ đi trong khói cho tới khi hết giờ ẩn.
    fade: (anim, elapsed, hidden) => (anim === 'skill1' ? anhtapFade(elapsed) : hidden && !anim.startsWith('skill') ? 0.5 : 1),
  },
  giacatluong: {
    ids: ['giodong', 'battran', 'thattinh'],
    skill3Cost: GIACAT_TUNING.thattinh.cost,
    basicHitAt: GIACAT_TUNING.basic.hitAt,
    scale: GIACAT_TUNING.scale,
  },
  hangnga: {
    ids: ['trangram', 'thongoc', 'linhduoc'],
    skill3Cost: HANGNGA_TUNING.linhduoc.cost,
    basicHitAt: HANGNGA_TUNING.basic.hitAt,
    scale: HANGNGA_TUNING.scale,
    lift: (anim, elapsed) => (anim === 'skill3' ? hangngaLift(elapsed) : 0),
  },
  nhatthuc: { ids: ['xungnhat', 'tuphach', 'hacnhat'], skill3Cost: SUN.cost, basicHitAt: SUN.basic.hitAt, scale: SUN.scale },
  thanhsuong: {
    ids: ['hoiphong', 'kiemtrieu', 'vankiem'],
    skill3Cost: THANHSUONG_TUNING.vankiem.cost,
    basicHitAt: THANHSUONG_TUNING.basic.hitAt,
    scale: THANHSUONG_TUNING.scale,
  },
  duongtien: {
    ids: ['hoaung', 'phachson', 'thiennhan'],
    skill3Cost: DUONGTIEN_TUNING.thiennhan.cost,
    basicHitAt: DUONGTIEN_TUNING.basic.hitAt,
    scale: DUONGTIEN_TUNING.scale,
    // Hóa Ưng: thân tan thành ánh sáng, chim ưng do vfx.ts của tướng vẽ theo đúng độ cao này.
    lift: (anim, elapsed) => (anim === 'skill1' ? hoaungLift(elapsed) : 0),
    fade: (anim, elapsed) => (anim === 'skill1' ? hoaungFade(elapsed) : 1),
  },
};

/** Bộ số liệu của tướng 3 chiêu, hoặc undefined với Kael và Ngộ Không. */
export function triSkillHero(id: HeroId | undefined | null): TriSkillHeroDef | undefined {
  return id ? TRI_SKILL_HEROES[id] : undefined;
}

/** Tướng không thuộc nhóm 3 chiêu thì dùng số liệu Chú Cuội, như trước khi gom. */
const FALLBACK = TRI_SKILL_HEROES.chucuoi!;

/** Tỉ lệ vẽ tấm 4×3 của tướng 3 chiêu ở sân đấu hoặc sân Bảo vệ thành. */
export function triSheetScale(id: HeroId, where: 'arena' | 'defense', level: number, saint = false): number {
  const def = triSkillHero(id) ?? FALLBACK;
  let sc = def.scale[where];
  if (def.grow) sc *= def.grow(heroTierOf(level, HEROES[id]));
  if (where === 'defense' && saint && def.saintDefenseScale) sc *= def.saintDefenseScale;
  return sc;
}

/** Thời điểm trúng đòn đánh thường của mọi tướng (Kael dùng cú đấm nhanh). */
export function basicHitAt(id: HeroId): number {
  if (id === 'wukong') return WUKONG_TUNING.basic.hitAt;
  return triSkillHero(id)?.basicHitAt ?? SKILL_TUNING.basic.jabHitAt;
}
