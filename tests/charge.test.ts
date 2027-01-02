import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { chargeInfo } from '../src/battle/assault/charge';
import { fielded, type FieldSpec } from '../src/battle/assault/field';
import { sandboxField, stageField } from '../src/battle/assault/fieldSides';
import { tilesBetween } from '../src/battle/assault/grid';
import type { RaidEvent } from '../src/battle/assault/types';
import { CHARGE, fieldAngle, fieldFormation, mirror, spotTile, type FieldLayout } from '../src/config/field';
import type { HeroId } from '../src/config/heroes';
import type { DefenseUnit } from '../src/battle/defense/types';

const A = fieldAngle(false);
const LEVELS = Array<number>(40).fill(10);

function fight(spec: FieldSpec, l: FieldLayout, { level = 30, autoSkill = true } = {}): AssaultSim {
  const at = (s: { along: number; across: number }) => spotTile(spec.angle, s);
  return new AssaultSim({
    role: 'hold',
    field: spec,
    plan: { civ: null, name: '', level: 1, buildings: [] },
    army: {},
    loot: { gold: 0, wood: 0, stone: 0 },
    seed: 1,
    autoSkill,
    troopLevels: LEVELS,
    squad: l.heroes.map((h) => ({ heroId: h.heroId, level })),
    posts: l.heroes.map((h) => ({ heroId: h.heroId, ...at(h) })),
    garrison: { level: 1, levels: LEVELS, posts: l.troops.map((t) => ({ kind: t.kind, ...at(t) })) },
  });
}

const TEAM: HeroId[] = ['lubu', 'wukong', 'kael'];
const side = (army = {}): FieldLayout => fieldFormation(TEAM, army);
const stage = (o?: { level?: number; autoSkill?: boolean }) => fight(stageField(12, TEAM[0], A, TEAM.slice(1).map((heroId) => ({ heroId, level: o?.level ?? 30 }))), side({ 8: 2 }), o);

/** Chạy và gom các lần Xung phong. */
function run(sim: AssaultSim, ms: number): Extract<RaidEvent, { type: 'charge' }>[] {
  const out: Extract<RaidEvent, { type: 'charge' }>[] = [];
  for (let t = 0; t < ms && !sim.ended; t += 50) {
    sim.run(50);
    for (const e of sim.consumeRaidEvents()) if (e.type === 'charge') out.push(e);
  }
  return out;
}

describe('Khí thế và Xung phong', () => {
  it('đánh tới đâu thanh đầy tới đó, chưa đầy thì bấm không ăn', () => {
    const sim = stage({ autoSkill: false });
    sim.begin();
    expect(chargeInfo(sim)!.fill).toBeCloseTo(CHARGE.start / CHARGE.max);
    expect(sim.requestCharge()).toBe(false);
    run(sim, 6000);
    expect(chargeInfo(sim)!.fill).toBeGreaterThan(CHARGE.start / CHARGE.max + 0.06);
  });

  it('tắt Tự chiêu thì thanh đầy vẫn nằm chờ người chơi bấm, bật lên thì máy bấm giúp', () => {
    const manual = stage({ autoSkill: false });
    manual.begin();
    manual.charge!.sides.ally!.gauge = CHARGE.max;
    expect(run(manual, 5000)).toHaveLength(0);
    expect(chargeInfo(manual)!.ready).toBe(true);
    const auto = stage();
    auto.begin();
    auto.charge!.sides.ally!.gauge = CHARGE.max;
    expect(run(auto, 5000)).toHaveLength(1);
  });

  it('cả phe chạy nhanh hơn, đánh nhanh và mạnh hơn trong 6 giây, thống lĩnh và Phó tướng như nhau', () => {
    const sim = stage({ autoSkill: false });
    sim.begin();
    run(sim, 1500);
    sim.charge!.sides.ally!.gauge = CHARGE.max;
    expect(sim.requestCharge()).toBe(true);
    expect(chargeInfo(sim)).toEqual({ fill: 0, ready: false, left: CHARGE.ms });
    expect(sim.rushMove('ally')).toBe(CHARGE.move);
    expect(sim.rushAspd('ally')).toBe(CHARGE.aspd);
    expect(sim.rushMove('enemy')).toBe(1);
    const until = new Set(fielded(sim, 'ally').map((f) => f.rallyUntil));
    expect([...until]).toEqual([sim.time + CHARGE.ms]);
    expect(sim.requestCharge()).toBe(false);
    run(sim, CHARGE.ms + 50);
    expect(sim.rushMove('ally')).toBe(1);
  });

  it('chiêu 1 và chiêu 2 của mọi tướng hồi xong ngay', () => {
    const sim = stage({ autoSkill: false });
    sim.begin();
    const st = sim.cmdState!;
    const far = sim.time + 20_000;
    st.cooldowns.skill1 = st.cooldowns.skill2 = st.cooldowns.ultimate = far;
    for (const a of sim.allyHeroes) a.skillCd = [0, far, far, far, far];
    sim.charge!.sides.ally!.gauge = CHARGE.max;
    sim.requestCharge();
    expect(st.cooldowns.skill1).toBeLessThanOrEqual(sim.time);
    expect(st.cooldowns.skill2).toBeLessThanOrEqual(sim.time);
    expect(st.cooldowns.ultimate).toBe(far);
    for (const a of sim.allyHeroes) expect(a.skillCd!.map((v) => v > sim.time)).toEqual([false, false, false, true, true]);
  });

  it('địch ở sát bên bị hất lùi và choáng, người đang bị choáng thì thoát ra', () => {
    const sim = stage({ autoSkill: false });
    sim.begin();
    const lead = sim.commander!;
    const foe = sim.units.find((u) => u.side === 'enemy' && sim.controllable(u)) as DefenseUnit;
    foe.x = lead.x + 60;
    foe.y = lead.y;
    lead.stunnedUntil = sim.time + 3000;
    const before = tilesBetween(lead.x, lead.y, foe.x, foe.y);
    sim.charge!.sides.ally!.gauge = CHARGE.max;
    sim.requestCharge();
    expect(tilesBetween(lead.x, lead.y, foe.x, foe.y)).toBeGreaterThan(before + 0.4);
    expect(foe.stunnedUntil).toBe(sim.time + CHARGE.stunMs);
    expect(lead.stunnedUntil).toBe(0);
  });

  it('một trận ải được Xung phong từ một tới ba lần, ở cấp thấp lẫn cấp cao', () => {
    for (const level of [20, 60]) {
      const sim = stage({ level });
      sim.begin();
      const n = run(sim, 120_000).length;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(3);
    }
  });

  it('Thử trận: phe đỏ cũng có Khí thế và tự dùng, hai phe như nhau thì đầy như nhau', () => {
    const l = side();
    const spec = sandboxField({ ally: l, enemy: { heroes: l.heroes.map(mirror), troops: [] } }, { level: () => 30, troopLevels: LEVELS, troopPower: 1 }, A);
    const sim = fight(spec, l);
    sim.begin();
    const seen = run(sim, 60_000).map((e) => e.side);
    expect(seen).toContain('ally');
    expect(seen).toContain('enemy');
    expect(stage().charge!.sides.enemy).toBeNull();
  });
});
