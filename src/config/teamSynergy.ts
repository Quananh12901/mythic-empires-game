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

/**
 * Chỉ số cả đội được cộng thêm theo đội hình 5 ô. Chiêu và nội tại của Phó tướng nằm ở config/allyKit.ts và config/soloTraits.ts.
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
