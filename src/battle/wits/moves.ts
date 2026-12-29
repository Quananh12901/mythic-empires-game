/** Trí Chiến: tướng dùng chiêu nào ở mỗi bậc của chuỗi đúng. */
import { DUONGTIEN_FORM_SKILLS, HEROES, KAEL_DRAGON_SKILLS, type HeroId } from '../../config/heroes';
import { DIEPHAM_SAINT_SKILLS } from '../../config/diepham';
import type { BattleSim } from '../BattleSim';
import type { ActionKind } from '../arena/types';
import type { WitsTier } from './rules';

export interface WitsMove {
  /** Bấm chiêu. Gọi mỗi nhịp cho tới khi một động tác trong `kinds` bắt đầu, nên chưa bấm được thì cứ bỏ qua. */
  press: (sim: BattleSim, dist: number) => void;
  /** Động tác cho biết chiêu của lượt đã ra. */
  kinds: readonly ActionKind[];
  /** Chờ thêm sau động tác cho sóng chiêu, phân thân hoặc thức thần kịp đánh (ms). */
  tail: number;
}

const move = (kinds: ActionKind | readonly ActionKind[], tail: number, press: WitsMove['press']): WitsMove => ({
  kinds: typeof kinds === 'string' ? [kinds] : kinds,
  tail,
  press,
});

/** Bậc 1 là chiêu đầu, bậc 2 là chiêu thứ hai, bậc 3 là tuyệt kỹ. Kael và Diệp Phàm biến hình ở bậc 3. */
const MOVES: Record<HeroId, Record<WitsTier, WitsMove>> = {
  kael: {
    1: move('combo', 250, (s, d) => d <= s.reach(s.hero) * 2 && s.requestCombo()),
    2: move('ultimate', 450, (s, d) => d <= 480 && s.requestUltimate()),
    3: move('dragonGodFist', 500, (s, d) => {
      if (!s.hero.dragon) s.requestTransform();
      else if (d <= 480) s.requestUltimate();
    }),
  },
  // Ngộ Không: hồi chiêu của Biến Hóa và Cân Đẩu Vân đã mở thì tự cưỡi mây lao tới rồi hóa lốc.
  wukong: {
    1: move('spin', 250, () => {}),
    2: move('clone', 2300, (s) => s.requestUltimate()),
    3: move('havoc', 700, (s) => s.requestTransform()),
  },
  lubu: {
    1: move('lubuSkill1', 250, (s, d) => d <= 290 && s.requestSkill1()),
    2: move('lubuSkill2', 250, (s, d) => d <= 200 && s.requestSkill2()),
    3: move('lubuSkill3', 400, (s, d) => d <= 300 && s.requestSkill3()),
  },
  chucuoi: {
    1: move('chucuoiSkill1', 250, (s, d) => d <= 240 && s.requestSkill1()),
    2: move('chucuoiSkill2', 250, (s, d) => d <= 200 && s.requestSkill2()),
    3: move('chucuoiSkill3', 900, (s, d) => d <= 300 && s.requestSkill3()),
  },
  vanlong: {
    // Vân Long đánh xa nên không tự áp sát: ngưỡng phải phủ được chỗ đứng chờ.
    1: move('vanlongSkill1', 400, (s, d) => d <= 345 && s.requestSkill1()),
    2: move('vanlongSkill2', 400, (s) => s.requestSkill2()),
    3: move('vanlongSkill3', 1200, (s) => s.requestSkill3()),
  },
  diepham: {
    1: move('diephamSkill1', 250, (s, d) => d <= 300 && s.requestSkill1()),
    2: move('diephamSkill2', 250, (s, d) => d <= 300 && s.requestSkill2()),
    3: move(['diephamFists', 'diephamStomp'], 900, (s) => {
      if (!s.isSaint()) s.requestSkill3();
      else s.requestSkill2();
    }),
  },
  // Megumi: chưa có thức thần để ra lệnh, hoặc chưa đủ để Đại Triệu Hồi, thì gọi thêm một con.
  megumi: {
    1: move('megumiSkill1', 2200, (s) => s.requestSkill1()),
    2: move(['megumiSkill2', 'megumiSkill1'], 1900, (s) => s.requestSkill2() || s.requestSkill1()),
    3: move(['megumiSkill3', 'megumiSkill1'], 2300, (s) => s.requestSkill3() || s.requestSkill1()),
  },
  nguumavuong: {
    1: move('nguumavuongSkill1', 250, (s, d) => d <= 290 && s.requestSkill1()),
    2: move('nguumavuongSkill2', 250, (s, d) => d <= 240 && s.requestSkill2()),
    3: move('nguumavuongSkill3', 400, (s, d) => d <= 220 && s.requestSkill3()),
  },
  nhaiti: {
    1: move('nhaitiSkill1', 250, (s, d) => d <= 400 && s.requestSkill1()),
    2: move('nhaitiSkill2', 250, (s, d) => d <= 300 && s.requestSkill2()),
    3: move('nhaitiSkill3', 400, (s, d) => d <= 440 && s.requestSkill3()),
  },
  // Trận đồ và bảy ngôi sao đánh theo nhịp sau khi động tác xong nên chờ lâu hơn.
  giacatluong: {
    1: move('giacatluongSkill1', 450, (s, d) => d <= 345 && s.requestSkill1()),
    2: move('giacatluongSkill2', 1400, (s, d) => d <= 430 && s.requestSkill2()),
    3: move('giacatluongSkill3', 4200, (s) => s.requestSkill3()),
  },
  hangnga: {
    1: move('hangngaSkill1', 350, (s, d) => d <= 430 && s.requestSkill1()),
    2: move('hangngaSkill2', 300, (s, d) => d <= 330 && s.requestSkill2()),
    3: move('hangngaSkill3', 500, (s, d) => d <= 330 && s.requestSkill3()),
  },
  nhatthuc: {
    1: move('nhatthucSkill1', 300, (s, d) => d <= 420 && s.requestSkill1()),
    2: move('nhatthucSkill2', 300, (s, d) => d <= 230 && s.requestSkill2()),
    3: move('nhatthucSkill3', 400, (s, d) => d <= 490 && s.requestSkill3()),
  },
  thanhsuong: {
    1: move('thanhsuongSkill1', 300, (s, d) => d <= 440 && s.requestSkill1()),
    2: move('thanhsuongSkill2', 300, (s, d) => d <= 440 && s.requestSkill2()),
    3: move('thanhsuongSkill3', 400, (s, d) => d <= 460 && s.requestSkill3()),
  },
  // Đã hóa Pháp Tướng thì cùng nút đó ra chiêu của dạng mới.
  duongtien: {
    1: move(['duongtienSkill1', 'duongtienGiantSkill1'], 250, (s, d) => d <= 450 && s.requestSkill1()),
    2: move(['duongtienSkill2', 'duongtienGiantSkill2'], 250, (s, d) => d <= 380 && s.requestSkill2()),
    3: move(['duongtienSkill3', 'duongtienGiantSkill3'], 400, (s) => s.requestSkill3()),
  },
};

export const witsMove = (hero: HeroId, tier: WitsTier): WitsMove => MOVES[hero][tier];

/** Kỹ năng ứng với từng bậc, để báo trước chiêu sắp ra. Bậc 3 của Kael và Diệp Phàm là chiêu sau khi biến hình. */
const SKILL_IDS: Record<HeroId, [string, string, string | null]> = {
  kael: ['bachliet', 'thienlong', null],
  wukong: ['bienhoa', 'phanthan', 'dainao'],
  lubu: ['xichtho', 'bavuong', 'mathan'],
  chucuoi: ['nguyetanh', 'tramcanhda', 'caydalentrang'],
  vanlong: ['thuylongquyen', 'longchau', 'cuuthienloivu'],
  diepham: ['hanhtubi', 'lucdao', null],
  megumi: ['trieuhoi', 'hieulenh', 'daitrieuhoi'],
  nguumavuong: ['manngu', 'binhthienhong', 'bachnguu'],
  nhaiti: ['anhtap', 'lienanh', 'tatbao'],
  giacatluong: ['giodong', 'battran', 'thattinh'],
  hangnga: ['trangram', 'thongoc', 'linhduoc'],
  nhatthuc: ['xungnhat', 'tuphach', 'hacnhat'],
  thanhsuong: ['hoiphong', 'kiemtrieu', 'vankiem'],
  duongtien: ['hoaung', 'phachson', 'thiennhan'],
};

/** `giant`: Dương Tiễn đang hóa Pháp Tướng nên chiêu sắp ra là chiêu của dạng đó. */
export function witsSkill(hero: HeroId, tier: WitsTier, giant = false): { name: string; icon: string } {
  const id = SKILL_IDS[hero][tier - 1];
  const s = id
    ? ((giant && DUONGTIEN_FORM_SKILLS.find((k) => k.replaces === id)) || HEROES[hero].skills.find((k) => k.id === id)!)
    : hero === 'kael'
      ? KAEL_DRAGON_SKILLS.find((k) => k.replaces === 'thienlong')!
      : DIEPHAM_SAINT_SKILLS[1];
  return { name: s.name, icon: s.icon };
}
