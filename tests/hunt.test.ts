/** Săn boss La Hầu: trận đánh hết được, đủ ba giai đoạn, và phần thưởng chỉ được xét một lần mỗi trận thắng. */
import { describe, expect, it, vi } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { playOut } from '../src/battle/assault/autoRaid';
import { civTroops } from '../src/config/army';
import { armySpace, suggestArmy, villageTroopLevel } from '../src/config/assault';
import type { HeroId } from '../src/config/heroes';
import { HUNT, huntSide } from '../src/config/hunt';
import { claimHunt } from '../src/systems/huntReward';

const fight = (team: HeroId[], level: number) => {
  const army = suggestArmy(civTroops('tamquoc').map((d) => d.kind), armySpace([25, 25]));
  return playOut(new AssaultSim({
    ...huntSide('tamquoc', army),
    squad: team.map((heroId) => ({ heroId, level })),
    troopLevels: Array(40).fill(villageTroopLevel(25)),
    autoSkill: true,
    seed: 42,
  }));
};

/** Trận giả: chỉ cần những trường mà `claimHunt` đọc. */
const fakeSim = (outcome: 'victory' | 'defeat', alive = false) =>
  ({ hunt: { unit: { alive } }, result: { outcome } }) as unknown as AssaultSim;

const keepers = () => ({ heroes: { unlock: vi.fn(() => true), addXpTo: vi.fn() }, resources: { add: vi.fn() } });

describe('săn boss La Hầu', () => {
  it('trận kéo dài sáu phút', () => {
    expect(HUNT.timeMs).toBe(6 * 60_000);
  });

  it('đội năm tướng cấp 100 hạ được La Hầu, qua đủ ba giai đoạn, trước khi hết giờ', () => {
    const sim = fight(['kael', 'duongtien', 'megumi', 'hangnga', 'diepham'], 100);
    expect(sim.result?.outcome).toBe('victory');
    expect(sim.hunt?.unit.alive).toBe(false);
    expect(sim.hunt?.phase).toBe(2);
    expect(sim.time).toBeLessThan(HUNT.timeMs);
  });

  it('một mình tướng cấp 80 thì thua', () => {
    const sim = fight(['kael'], 80);
    expect(sim.result?.outcome).toBe('defeat');
    expect(sim.hunt?.unit.alive).toBe(true);
  });

  it('thua hoặc boss còn sống thì không có thưởng', () => {
    const k = keepers();
    expect(claimHunt(fakeSim('defeat', true), k.heroes, k.resources, () => 0)).toBeNull();
    expect(claimHunt(fakeSim('victory', true), k.heroes, k.resources, () => 0)).toBeNull();
    expect(k.resources.add).not.toHaveBeenCalled();
    expect(k.heroes.unlock).not.toHaveBeenCalled();
  });

  it('thắng mà trượt 1%: nhận tài nguyên, không nhận tướng', () => {
    const k = keepers();
    expect(claimHunt(fakeSim('victory'), k.heroes, k.resources, () => 0.5)).toBe('miss');
    expect(k.resources.add).toHaveBeenCalledWith(HUNT.reward);
    expect(k.heroes.unlock).not.toHaveBeenCalled();
  });

  it('trúng 1% lần đầu thì nhận La Hầu, đã có rồi thì nhận XP', () => {
    const fresh = keepers();
    expect(claimHunt(fakeSim('victory'), fresh.heroes, fresh.resources, () => 0.005)).toBe('joined');
    expect(fresh.heroes.unlock).toHaveBeenCalledWith('nhatthuc');
    expect(fresh.heroes.addXpTo).not.toHaveBeenCalled();

    const owned = keepers();
    owned.heroes.unlock.mockReturnValue(false);
    expect(claimHunt(fakeSim('victory'), owned.heroes, owned.resources, () => 0.005)).toBe('duplicate');
    expect(owned.heroes.addXpTo).toHaveBeenCalledWith('nhatthuc', HUNT.duplicateXp);
  });

  it('mỗi trận thắng chỉ xét một lần, gọi lại không tặng thêm', () => {
    const k = keepers();
    const sim = fakeSim('victory');
    const roll = vi.fn(() => 0.005);
    expect(claimHunt(sim, k.heroes, k.resources, roll)).toBe('joined');
    expect(claimHunt(sim, k.heroes, k.resources, roll)).toBe('joined');
    expect(roll).toHaveBeenCalledTimes(1);
    expect(k.resources.add).toHaveBeenCalledTimes(1);
    expect(k.heroes.unlock).toHaveBeenCalledTimes(1);
  });
});
