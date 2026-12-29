/** Săn boss La Hầu: trận đánh hết được, đủ ba giai đoạn, và phần thưởng chỉ được xét một lần mỗi trận thắng. */
import { describe, expect, it, vi } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { playOut } from '../src/battle/assault/autoRaid';
import { civTroops } from '../src/config/army';
import { armySpace, suggestArmy, villageTroopLevel } from '../src/config/assault';
import type { HeroId } from '../src/config/heroes';
import { HUNT, huntSide } from '../src/config/hunt';
import { claimHunt } from '../src/systems/huntReward';
import { huntPass, sanitizeHuntPass, spendHunt } from '../src/systems/huntPass';
import { createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';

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

describe('lượt săn La Hầu', () => {
  const fresh = (correct = 0) => {
    const data = createDefaultSave(0);
    data.learning.correct = correct;
    return data;
  };

  it('cứ đúng 10 câu được một lượt, lượt cộng dồn', () => {
    const data = fresh();
    expect(huntPass(data)).toEqual({ left: 0, progress: 0, need: 10 });
    data.learning.correct = 9;
    expect(huntPass(data).left).toBe(0);
    expect(huntPass(data).progress).toBe(9);
    data.learning.correct = 25;
    expect(huntPass(data)).toEqual({ left: 2, progress: 5, need: 10 });
  });

  it('dùng lượt thì trừ một, hết lượt thì không vào được', () => {
    const data = fresh(10);
    expect(spendHunt(data)).toBe(true);
    expect(huntPass(data).left).toBe(0);
    expect(spendHunt(data)).toBe(false);
    data.learning.correct = 20;
    expect(spendHunt(data)).toBe(true);
    expect(data.huntPass).toEqual({ base: 0, used: 2 });
  });

  it('bản lưu cũ chưa có lượt: đếm từ số câu đúng hiện tại, không tặng lượt cho câu cũ', () => {
    const old = { ...fresh(347) } as Record<string, unknown>;
    delete old.huntPass;
    const data = sanitizeV2(JSON.parse(JSON.stringify(old)), 0)!;
    expect(data.huntPass).toEqual({ base: 347, used: 0 });
    expect(huntPass(data).left).toBe(0);
  });

  it('giữ lượt khi lưu rồi mở lại, và sửa số liệu hỏng', () => {
    const data = fresh(42);
    data.huntPass = { base: 0, used: 1 };
    const back = sanitizeV2(JSON.parse(JSON.stringify(data)), 0)!;
    expect(huntPass(back).left).toBe(3);
    expect(sanitizeHuntPass({ base: 999, used: -4 }, 42)).toEqual({ base: 42, used: 0 });
    expect(sanitizeHuntPass({ base: 0, used: 50 }, 42)).toEqual({ base: 0, used: 4 });
    expect(sanitizeHuntPass('rác', 42)).toEqual({ base: 42, used: 0 });
  });
});
