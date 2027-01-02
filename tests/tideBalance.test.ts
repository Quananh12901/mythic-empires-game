import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { toField, toTile } from '../src/battle/assault/grid';
import { tideSide } from '../src/battle/assault/setup';
import { escapeTile } from '../src/battle/assault/zones';
import { civTroops } from '../src/config/army';
import { villageHeroLevel, villageSpec, villageTroopLevel } from '../src/config/assault';
import type { HeroId } from '../src/config/heroes';
import { arrangeGuard, suggestGuard } from '../src/systems/garrison';
import { guardSpace } from '../src/systems/ownVillage';
import { buildVillage } from '../src/systems/villageGen';

/** Người lái giả: thấy vùng đỏ dưới chân thì 350 ms sau cho tướng dẫn đầu bước ra. */
const REACT = 350;

/** Đánh Thú triều tới khi thua, ở ngôi làng cỡ làng số `no`, lấy thẻ Ân Điển đầu tiên mỗi lần. */
function run(no: number, team: HeroId[]): { cleared: number; minutes: number } {
  const plan = buildVillage(villageSpec(no, 'tamquoc'));
  const level = villageHeroLevel(no);
  const kinds = civTroops('tamquoc').map((d) => d.kind);
  const layout = arrangeGuard(plan.buildings, suggestGuard(kinds, guardSpace(plan.buildings)), team);
  const sim = new AssaultSim({
    plan,
    role: 'hold',
    ...tideSide(1),
    army: {},
    loot: { gold: 0, wood: 0, stone: 0 },
    garrison: { level: villageTroopLevel(no), posts: layout.troops },
    troopLevels: Array(30).fill(villageTroopLevel(no)),
    squad: team.map((heroId) => ({ heroId, level })),
    posts: layout.heroes,
    autoSkill: true,
  });
  sim.begin();
  const from = sim.time;
  while (!sim.ended && sim.time - from < 25 * 60_000) {
    sim.run(100);
    if (sim.blessings!.offer) sim.pickBlessing(sim.blessings!.offer[0]);
    const c = sim.commander!;
    const to = c.alive ? escapeTile(sim, toTile(c.x, c.y), c.id, REACT) : null;
    if (to) {
      const p = toField(to.x, to.y);
      sim.commandMoveTo(p.x, p.y);
    }
    sim.consumeRaidEvents();
    sim.consumeEvents();
    sim.consumeAllyEvents();
    sim.consumeGuardEvents();
  }
  expect(sim.ended, `làng ${no} phải có lúc thua`).toBe(true);
  return { cleared: sim.tide!.cleared, minutes: (sim.time - from) / 60_000 };
}

// Mỗi bài đánh trọn một trận dài hơn mười phút, máy bận thì tính mất hơn nửa phút.
describe('độ khó của Thú triều', { timeout: 90_000 }, () => {
  it('làng mới dựng trụ được vài đợt, trận ngắn', () => {
    const r = run(1, ['kael']);
    expect(r.cleared).toBeGreaterThanOrEqual(3);
    expect(r.cleared).toBeLessThanOrEqual(7);
    expect(r.minutes).toBeLessThan(6);
  });

  it('làng tầm trung qua được hai tới bốn boss', () => {
    const r = run(9, ['kael', 'lubu', 'wukong']);
    expect(r.cleared).toBeGreaterThanOrEqual(10);
    expect(r.cleared).toBeLessThan(25);
  });

  it('làng cuối game trụ lâu nhất mà vẫn có lúc thua', () => {
    const r = run(25, ['kael', 'lubu', 'wukong']);
    expect(r.cleared).toBeGreaterThanOrEqual(23);
    expect(r.cleared).toBeLessThanOrEqual(38);
  });
});
