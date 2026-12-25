import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { holdSide, pvpSide, villageSide } from '../src/battle/assault/setup';
import { squadFieldStats } from '../src/battle/defense/heroField';
import { DefenseSim } from '../src/battle/DefenseSim';
import { villageSpec } from '../src/config/assault';
import { heroStats } from '../src/config/heroes';
import { holdStage } from '../src/config/hold';
import { buildVillage } from '../src/systems/villageGen';

const NO_LOOT = { gold: 0, wood: 0, stone: 0 };
const KAEL = heroStats('kael', 100);
const squad = [{ heroId: 'kael' as const, level: 100 }];
const base = { army: { 1: 2 }, troopLevels: Array(30).fill(3), loot: NO_LOOT };

describe('tướng ra trận với đúng chỉ số thật', () => {
  it('Đánh làng, Giữ làng, Đấu người chơi: máu, tấn công, phòng thủ bằng bảng Tướng', () => {
    const plan = buildVillage(villageSpec(1, 'tamquoc'));
    const sims = [
      new AssaultSim({ ...villageSide(villageSpec(1, 'longtoc')), ...base, squad }),
      new AssaultSim({ ...pvpSide({ foe: { level: 5, seed: 5 }, name: 'Máy' }), ...base, squad }),
      new AssaultSim({ plan, role: 'hold', ...holdSide(holdStage(1, 'longtoc')), ...base, army: {}, garrison: { level: 1, posts: [] }, squad }),
    ];
    for (const s of sims) expect(s.commander).toMatchObject({ maxHp: KAEL.hp, atk: KAEL.atk, def: KAEL.def });
  });

  it('Thủ thành có công sự cũng vậy', () => {
    const s = new DefenseSim({ mode: 'defense', stage: 1, castleLevel: 1, commander: squad[0], fort: { ally: [] } });
    expect(s.commander).toMatchObject({ maxHp: KAEL.hp, atk: KAEL.atk });
  });

  it('số hiện ở trang chọn trận bằng số trong trận, Phó tướng cũng không bị giảm', () => {
    const team = [...squad, { heroId: 'lubu' as const, level: 60 }, { heroId: 'wukong' as const, level: 40 }];
    const sim = new AssaultSim({ ...villageSide(villageSpec(3, 'longtoc')), ...base, squad: team });
    const [lead, ...subs] = squadFieldStats(team);
    expect([sim.commander!.maxHp, sim.commander!.atk, sim.commander!.def]).toEqual([lead.hp, lead.atk, lead.def]);
    for (const s of subs) {
      expect(sim.reserve.get(s.heroId)).toMatchObject({ maxHp: s.hp, atk: s.atk, def: s.def });
      expect(s.hp).toBeGreaterThanOrEqual(heroStats(s.heroId, s.level).hp);
    }
  });
});
