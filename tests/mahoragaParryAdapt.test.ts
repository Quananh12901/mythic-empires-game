import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { MEGUMI_TUNING } from '../src/config/megumi';
import { parryAdaptNotch, parryAdaptReduction, parryChanceVs } from '../src/systems/shikigami';

describe('Mahoraga thích nghi với Long Bộ Tá Lực', () => {
  it('kẻ đánh khác giữ nguyên tỉ lệ gạt, Mahoraga giảm dần tới trần', () => {
    expect(parryChanceVs(0.6, undefined)).toBe(0.6);
    expect(parryChanceVs(0.6, 0)).toBe(0.6);
    expect(parryChanceVs(0.6, 2)).toBeCloseTo(0.6 * (1 - 2 * MEGUMI_TUNING.parryAdapt.perParry));
    expect(parryAdaptReduction(100)).toBe(MEGUMI_TUNING.parryAdapt.max);
    expect(parryChanceVs(0.6, 100)).toBeCloseTo(0.6 * (1 - MEGUMI_TUNING.parryAdapt.max));
    // Mốc báo "Thích nghi Tá Lực": 30% sau lần gạt thứ 2, 60% sau lần thứ 4, 90% sau lần thứ 6.
    const notches = Array.from({ length: 10 }, (_, n) => parryAdaptNotch(n));
    expect(notches.filter((x) => x !== null)).toEqual([0.3, 0.6, 0.9]);
  });

  it('Đấu trường: Kael dạng rồng gạt Mahoraga ít dần, Mahoraga đánh trúng nhiều hơn', () => {
    const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };
    const s = new BattleSim({
      heroId: 'megumi',
      level: 90,
      drop: { x: 320, y: 470 },
      seed: 4,
      autoSkill: true,
      unlockAllSkills: true,
      startEnergy: 100,
      enemyHero: { heroId: 'kael', level: 90, x: 700, y: 470, hpMult: 8 },
      shikigami: ALL,
    });
    // Megumi sống lâu để Mahoraga có đủ thời gian thích nghi: Kael hóa rồng ngay từ đầu trận đánh rất đau.
    s.hero.hp = s.hero.maxHp = 1e8;
    let at = 0;
    const seq: boolean[] = [];
    let mahoId = -1;
    for (let t = 0; t < 90_000 && !s.ended; t += 50) {
      s.run(50);
      const foe = s.units.find((u) => u.team !== s.hero.team && u.look === 'kael');
      const maho = s.units.find((u) => u.look === 'shiki:mahoraga');
      const evs = s.log.slice(at);
      at = s.log.length;
      if (!foe || !maho) continue;
      mahoId = maho.id;
      foe.dragon = true;
      for (const e of evs) {
        if (e.type === 'hit' && e.attacker === maho.id && e.target === foe.id) seq.push(true);
        if (e.type === 'dodge' && e.parry && e.attacker === maho.id && e.unit === foe.id) seq.push(false);
      }
    }
    expect(mahoId).toBeGreaterThan(0);
    expect(seq.length).toBeGreaterThan(40);
    const parried = seq.filter((x) => !x).length;
    expect(parried).toBeGreaterThan(0);
    const late = seq.slice(-20);
    // Sau khi thích nghi đủ, phần lớn đòn trúng (tỉ lệ gạt còn 6%).
    expect(late.filter((x) => x).length).toBeGreaterThanOrEqual(16);
    const m = s.units.find((u) => u.id === mahoId);
    expect(m?.parryAdapt ?? 0).toBeGreaterThanOrEqual(6);
  });
});

describe('Đòn trúng đối thủ thân to (Kael hóa rồng)', () => {
  it('Mahoraga đứng đúng tầm đánh tới Kael rồng thì cú đấm trúng, không đấm vào khoảng không', async () => {
    const { resolveTarget } = await import('../src/battle/arena/combat');
    const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };
    const s = new BattleSim({
      heroId: 'megumi',
      level: 90,
      drop: { x: 320, y: 470 },
      seed: 4,
      autoSkill: true,
      unlockAllSkills: true,
      enemyHero: { heroId: 'kael', level: 90, x: 900, y: 470, hpMult: 8 },
      shikigami: ALL,
    });
    let maho = s.units.find((u) => u.look === 'shiki:mahoraga');
    for (let t = 0; t < 20_000 && !maho; t += 100) {
      s.run(100);
      maho = s.units.find((u) => u.look === 'shiki:mahoraga');
    }
    const foe = s.units.find((u) => u.team !== s.hero.team && u.look === 'kael')!;
    expect(maho).toBeTruthy();
    // Dạng rồng: thân to gấp 1,8 nên Mahoraga đứng xa hơn mới chạm (reachTo lớn hơn tầm gốc 1,6 lần).
    foe.dragon = true;
    foe.scale = 1.8;
    const stand = s.reachTo(maho!, foe) - 4;
    expect(stand).toBeGreaterThan(s.reach(maho!) * 1.6);
    maho!.x = foe.x - stand;
    maho!.y = foe.y;
    const action = { kind: 'shikiPunch', start: s.time, end: s.time + 400, targetId: foe.id, token: 1 } as unknown as Parameters<typeof resolveTarget>[2];
    expect(resolveTarget(s, maho!, action)).toBe(foe);
  });
});
