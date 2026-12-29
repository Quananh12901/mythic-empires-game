import type { CivId } from './civilizations';
import { HEROES, heroTierOf, type HeroId } from './heroes';

export interface TeamMemberSpec {
  heroId: HeroId;
  level: number;
}

export interface TeamSynergySummary {
  /** Danh sách Phó tướng trợ chiến (ô 2..5). */
  subHeroes: TeamMemberSpec[];
  /** Phần trăm Máu cộng thêm cho Chủ tướng & toàn đội. */
  hpBonusPct: number;
  /** Phần trăm Tấn công cộng thêm cho Chủ tướng & toàn đội. */
  atkBonusPct: number;
  /** Phần trăm Phòng thủ cộng thêm cho Chủ tướng & toàn đội. */
  defBonusPct: number;
  /** Năng lượng khởi đầu cộng thêm đầu trận. */
  startEnergyBonus: number;
  /** Có kích hoạt Cộng hưởng Đồng Tộc (>= 2 tướng cùng nền văn minh) hay không. */
  sameCivResonance: CivId | null;
  /** Có kích hoạt Liên Minh Đa Tộc (>= 3 nền văn minh khác nhau) hay không. */
  multiCivAlliance: boolean;
}

export const ASSIST_SKILL_INFO: Record<HeroId, { name: string; desc: string; cooldownMs: number }> = {
  kael: {
    name: 'Long Quyền Xung Kích',
    desc: 'Mỗi 6,5 giây tung sóng quyền rồng xuyên qua hàng địch phía trước.',
    cooldownMs: 6500,
  },
  wukong: {
    name: 'Lốc Gậy Như Ý',
    desc: 'Mỗi 6,5 giây xoay lốc vàng đánh lan quanh thân và miễn nhiễm sát thương ngắn.',
    cooldownMs: 6500,
  },
  lubu: {
    name: 'Họa Kích Trảm Viêm',
    desc: 'Mỗi 6,5 giây chém sóng trăng khuyết lửa gây sát thương rộng và thiêu đốt 3 giây.',
    cooldownMs: 6500,
  },
  chucuoi: {
    name: 'Ánh Trăng Cội Đa',
    desc: 'Mỗi 6,5 giây phóng sóng trăng làm chậm địch và hồi máu cho Chủ tướng cùng đồng minh.',
    cooldownMs: 6500,
  },
  diepham: {
    name: 'Thánh Quyền Chấn Địa',
    desc: 'Mỗi 6,5 giây tung luân bàn quyền vàng diện rộng, đẩy lùi và làm choáng 1 giây.',
    cooldownMs: 6500,
  },
  vanlong: {
    name: 'Lôi Châu Giáng Thế',
    desc: 'Đánh xa 300px; mỗi 6,5 giây phóng sét chuỗi nhảy qua tối đa 3 kẻ địch và làm ướt.',
    cooldownMs: 6500,
  },
  megumi: {
    name: 'Bầy Sói Bóng',
    desc: 'Mỗi 6,5 giây gọi Ngọc Khuyển từ bóng cắn đối thủ gần nhất và gây chảy máu.',
    cooldownMs: 6500,
  },
  nguumavuong: {
    name: 'Man Ngưu Mở Đường',
    desc: 'Mỗi 6,5 giây húc vào hàng địch, đẩy lùi và làm choáng kẻ trúng đòn.',
    cooldownMs: 6500,
  },
  nhaiti: {
    name: 'Bóng Sau Lưng',
    desc: 'Mỗi 6,5 giây tan vào bóng rồi hiện ra sau lưng mục tiêu, chém một nhát nặng.',
    cooldownMs: 6500,
  },
  giacatluong: {
    name: 'Gió Đông Trợ Trận',
    desc: 'Đánh xa 300px; mỗi 6,5 giây thổi gió đẩy lùi và làm chậm cả hàng địch.',
    cooldownMs: 6500,
  },
  hangnga: {
    name: 'Trăng Rằm Soi Bạn',
    desc: 'Đánh xa 280px; mỗi 6,5 giây gọi trăng rằm trúng địch và hồi máu cho cả đội.',
    cooldownMs: 6500,
  },
  nhatthuc: { name: 'Hắc Nhật Trấn Trận', desc: 'Lao vào giữa địch, xoay lưỡi hái rồi thả Hắc Nhật.', cooldownMs: 4800 },
  thanhsuong: {
    name: 'Phi Kiếm Hộ Trận',
    desc: 'Đánh xa 330px; mỗi 6,5 giây phóng ba thanh kiếm xuyên hàng địch và làm chậm.',
    cooldownMs: 6500,
  },
  duongtien: {
    name: 'Thiên Nhãn Trợ Trận',
    desc: 'Hóa chim ưng bổ nhào, bổ nứt đất, rồi mở Thiên Nhãn chém ngang hàng địch và hóa khổng lồ.',
    cooldownMs: 6500,
  },
};

/**
 * Tính hiệu ứng cộng hưởng và trợ chiến của đội hình 5 ô:
 * - Ô 1 là Chủ tướng điều khiển chính.
 * - Ô 2..5 là các Phó tướng trực tiếp xuất chiến cùng Chủ tướng trên sân Đấu trường & Quân đoàn,
 *   đồng thời cộng % chỉ số và Năng lượng khởi đầu theo cấp & bậc tiến hóa.
 */
export function computeTeamSynergy(team: readonly TeamMemberSpec[]): TeamSynergySummary {
  if (team.length <= 1) {
    return {
      subHeroes: [],
      hpBonusPct: 0,
      atkBonusPct: 0,
      defBonusPct: 0,
      startEnergyBonus: 0,
      sameCivResonance: null,
      multiCivAlliance: false,
    };
  }

  const subs = team.slice(1);
  let hpPct = 0;
  let atkPct = 0;
  let defPct = 0;

  for (const m of subs) {
    const lv = Math.max(1, Math.min(100, Math.floor(m.level)));
    const tier = heroTierOf(lv, HEROES[m.heroId]);
    const bonus = 4 + 0.15 * lv + 2 * (tier - 1);
    hpPct += bonus;
    atkPct += bonus;
    defPct += 3 + 0.1 * lv + 1.5 * (tier - 1);
  }

  const civCounts = new Map<CivId, number>();
  for (const m of team) {
    const c = HEROES[m.heroId].civ;
    civCounts.set(c, (civCounts.get(c) ?? 0) + 1);
  }

  let sameCiv: CivId | null = null;
  for (const [civ, cnt] of civCounts) {
    if (cnt >= 2) {
      sameCiv = civ;
      hpPct += 10;
      atkPct += 10;
      break;
    }
  }

  const multiCiv = civCounts.size >= 3;
  let energyBonus = subs.length * 6;
  if (multiCiv) {
    atkPct += 12;
    energyBonus += 12;
  }

  return {
    subHeroes: [...subs],
    hpBonusPct: Math.round(hpPct),
    atkBonusPct: Math.round(atkPct),
    defBonusPct: Math.round(defPct),
    startEnergyBonus: Math.min(50, energyBonus),
    sameCivResonance: sameCiv,
    multiCivAlliance: multiCiv,
  };
}
