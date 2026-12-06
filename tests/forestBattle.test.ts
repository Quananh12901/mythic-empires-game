import { describe, expect, it } from 'vitest';
import { BattleSim, X1_TEMPO, type BattleEvent, type EnemySpec } from '../src/battle/BattleSim';
import { ARENA_ROSTERS, FOREST_UNITS, impactMs, TREANT_SKILLS } from '../src/config/forest';

const spec = (unit: keyof typeof FOREST_UNITS, x: number, y: number): EnemySpec => {
  const d = FOREST_UNITS[unit];
  return { name: d.name, look: unit, forest: unit, hpMult: d.hpMult, atkMult: d.atkMult, x, y };
};

describe('giãn cách đối thủ', () => {
  it('ba con sói vây tướng ở ba chỗ khác nhau, không chồng lên nhau', () => {
    const enemies = ARENA_ROSTERS.wolves.units.map((u) => spec(u.unit, u.x, u.y));
    // tướng thật trâu để trận kéo dài
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 380, y: 470 }, enemies, seed: 3 });
    sim.hero.hp = sim.hero.maxHp = 1e9;
    sim.hero.atk = 0.001;
    sim.run(6000);
    const foes = sim.enemies().filter((e) => e.alive);
    expect(foes.length).toBe(3);
    for (let i = 0; i < foes.length; i++)
      for (let j = i + 1; j < foes.length; j++) {
        const a = foes[i];
        const b = foes[j];
        expect(Math.hypot(a.x - b.x, (a.y - b.y) * 2)).toBeGreaterThan(36);
      }
    // ai cũng đánh tới được tướng
    const hitters = new Set(sim.log.filter((e): e is Extract<BattleEvent, { type: 'hit' }> => e.type === 'hit' && e.target === sim.hero.id).map((e) => e.attacker));
    expect(hitters.size).toBe(3);
    for (const f of foes) {
      expect(Math.abs(f.x - sim.hero.x)).toBeGreaterThanOrEqual(50);
      expect(Math.abs(f.x - sim.hero.x)).toBeLessThanOrEqual(80);
    }
  });
});

describe('boss Cổ Thụ Ma Thần', () => {
  it('xuất hiện bằng động tác riêng rồi tung kỹ năng, đòn chạm đúng khung 7 đến 8', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 500, y: 470 }, enemies: [spec('treantBoss', 760, 470)], seed: 5 });
    sim.hero.hp = sim.hero.maxHp = 1e9;
    sim.hero.atk = 1;
    const boss = sim.enemies()[0];
    expect(boss.action?.kind).toBe('spawn');
    sim.run(20000);
    const casts = sim.log.filter((e): e is Extract<BattleEvent, { type: 'enemySkill' }> => e.type === 'enemySkill');
    const hits = sim.log.filter((e): e is Extract<BattleEvent, { type: 'enemySkillHit' }> => e.type === 'enemySkillHit');
    expect(casts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(casts.map((c) => c.skill)).size).toBeGreaterThanOrEqual(3);
    const first = casts[0];
    const firstHit = hits.find((h) => h.skill === first.skill && h.tick === 0)!;
    const sk = TREANT_SKILLS.find((s) => s.id === first.skill)!;
    expect(firstHit.t - first.t).toBeCloseTo(impactMs(sk), 0);
    expect(firstHit.points.length).toBeGreaterThan(0);
  });

  it('Địa Căn Trói Buộc giữ chân tướng', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 30, drop: { x: 300, y: 470 }, enemies: [spec('treantBoss', 900, 470)], seed: 9 });
    sim.hero.hp = sim.hero.maxHp = 1e9;
    sim.hero.atk = 1;
    let rootAt = -1;
    sim.on((e) => {
      if (e.type === 'enemySkillHit' && e.skill === 'root_prison' && rootAt < 0) rootAt = e.t;
    });
    for (let i = 0; i < 2000 && rootAt < 0; i++) sim.run(10);
    expect(rootAt).toBeGreaterThan(0);
    expect(sim.hero.rootedUntil).toBeGreaterThan(sim.time);
  });
});

describe('chế độ dùng thử toàn bộ kỹ năng', () => {
  it('cấp 1 vẫn tung được tuyệt kỹ và Long Hóa, năng lượng bắt đầu đầy', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 1, drop: { x: 300, y: 470 }, startEnergy: 100, unlockAllSkills: true });
    expect(sim.canUltimate().ok).toBe(true);
    expect(sim.canTransform().ok).toBe(true);
    const normal = new BattleSim({ heroId: 'kael', level: 1, drop: { x: 300, y: 470 }, startEnergy: 100 });
    expect(normal.canUltimate().ok).toBe(false);
  });

  it('nhịp x1 nhanh hơn thời gian thực một chút và vẫn khác rõ x2', () => {
    expect(X1_TEMPO).toBeGreaterThan(1);
    expect(X1_TEMPO).toBeLessThan(1.4);
  });
});
