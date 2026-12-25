/** Chỉ số tướng khi ra sân làng và sân ba ngả. Trận đấu và trang chuẩn bị cùng dùng chỗ này nên số hiện ra luôn đúng số trong trận. */
import { heroStats, type HeroId, type HeroStats } from '../../config/heroes';
import { computeTeamSynergy, type TeamMemberSpec, type TeamSynergySummary } from '../../config/teamSynergy';

export interface FieldStats {
  hp: number;
  atk: number;
  def: number;
}

/** Đúng chỉ số ở bảng Tướng cộng thưởng đội hình. Thống lĩnh và Phó tướng tính như nhau. */
export function fieldHeroStats(base: Pick<HeroStats, 'hp' | 'atk' | 'def'>, syn: TeamSynergySummary): FieldStats {
  return {
    hp: Math.round(base.hp * (1 + syn.hpBonusPct / 100)),
    atk: Math.round(base.atk * (1 + syn.atkBonusPct / 100)),
    def: Math.round(base.def * (1 + syn.defBonusPct / 100)),
  };
}

/** Chỉ số cả đội trong một trận trên sân làng. */
export function squadFieldStats(squad: readonly TeamMemberSpec[]): (FieldStats & { heroId: HeroId; level: number })[] {
  const syn = computeTeamSynergy([...squad]);
  return squad.map((m) => ({ heroId: m.heroId, level: m.level, ...fieldHeroStats(heroStats(m.heroId, m.level), syn) }));
}
