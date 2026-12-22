import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { BattleGuard, GUARD, incoming } from '../src/battle/arena/Guard';
import { dealDamage } from '../src/battle/arena/combat';
import { castSkill, enemyPunch, skillImpact } from '../src/battle/arena/enemies';
import { HEROES, type HeroId } from '../src/config/heroes';
import { FOREST_UNITS, TREANT_SKILLS, impactMs } from '../src/config/forest';

function duel() {
  const boss = FOREST_UNITS.treantBoss;
  return new BattleSim({
    heroId: 'kael', level: 30, seed: 12,
    drop: { x: 300, y: 470 },
    enemies: [{ name: boss.name, look: boss.id, forest: boss.id, x: 405, y: 470, hpMult: boss.hpMult, atkMult: boss.atkMult }],
  });
}

describe('Đỡ đòn chủ động', () => {
  it('mỗi thế đỡ chỉ chặn một đòn, hồi theo thời gian mô phỏng', () => {
    const g = new BattleGuard();
    expect(g.raise(0)).toBe(true);
    expect(g.intercept(GUARD.perfect)).toBe('perfect');
    expect(g.intercept(GUARD.perfect)).toBeNull();
    expect(g.raise(GUARD.cooldown - 1)).toBe(false);
    expect(g.raise(GUARD.cooldown)).toBe(true);
    expect(g.intercept(GUARD.cooldown + GUARD.perfect + 1)).toBe('block');
    expect(g.raise(2 * GUARD.cooldown)).toBe(true);
    expect(g.intercept(2 * GUARD.cooldown + GUARD.duration)).toBeNull();
    expect([g.blocked, g.counters]).toEqual([2, 1]);
  });

  it('vòng báo theo vị trí hiện tại, cùng tâm với vùng gây sát thương', () => {
    const s = duel(), boss = s.enemies()[0], root = TREANT_SKILLS[1];
    castSkill(s, boss, root, s.hero);
    expect(incoming(s)?.remaining).toBe(impactMs(root));
    s.hero.x += 40;
    const warning = incoming(s)!;
    expect(warning.x).toBe(s.hero.x);
    skillImpact(s, boss, root, s.hero.id, 0);
    expect(s.skillPoints.get(boss.id)).toEqual([{ x: warning.x, y: warning.y }]);
    expect(s.hero.rootedUntil).toBeGreaterThan(0);
  });

  it('đỡ đúng lúc chặn cả trói chân và phản công đúng đối thủ', () => {
    const s = duel(), boss = s.enemies()[0], root = TREANT_SKILLS[1];
    castSkill(s, boss, root, s.hero);
    s.run(250);
    expect(incoming(s)?.remaining).toBeLessThan(GUARD.perfect);
    const hp = s.hero.hp;
    expect(s.requestGuard()).toBe(true);
    s.run(500);
    expect(s.hero.hp).toBe(hp);
    expect(s.hero.rootedUntil).toBeLessThanOrEqual(0);
    expect(incoming(s)).toBeNull();
    expect(s.log.filter(e => e.type === 'hit' && e.kind === 'riposte')).toMatchObject([{ attacker: s.hero.id, target: boss.id }]);
    expect(s.guard.counters).toBe(1);
  });

  it('đỡ sớm chặn sát thương mà không tung đòn phản công', () => {
    const s = duel(), boss = s.enemies()[0];
    castSkill(s, boss, TREANT_SKILLS[1], s.hero);
    s.requestGuard();
    s.run(780);
    expect(s.guard.blocked).toBe(1);
    expect(s.guard.counters).toBe(0);
    expect(s.log.some(e => e.type === 'hit' && e.kind === 'riposte')).toBe(false);
  });

  it('cảnh báo biến mất khi tránh khỏi tầm đánh hoặc đối thủ đã gục', () => {
    const s = duel(), boss = s.enemies()[0];
    enemyPunch(s, boss, s.hero);
    expect(incoming(s)?.source).toBe(boss);
    s.hero.x = 40;
    expect(incoming(s)).toBeNull();
    s.hero.x = 310;
    boss.alive = false;
    expect(incoming(s)).toBeNull();
    s.abort();
    expect(s.requestGuard()).toBe(false);
  });

  it('đốt máu không tiêu hao khiên, đổi tướng không làm mới thời gian hồi', () => {
    const s = new BattleSim({ ...duel().cfg, allies: [{ heroId: 'lubu', level: 25 }] });
    s.requestGuard();
    dealDamage(s, s.enemies()[0], s.hero, 1, 'lubuBurn');
    skillImpact(s, s.enemies()[0], TREANT_SKILLS[2], s.hero.id, 1);
    expect(s.guard.until).toBe(GUARD.duration);
    expect(s.selectHero('lubu')).toBe(true);
    expect(s.guard.until).toBe(0);
    expect(s.requestGuard()).toBe(false);
  });

  it('trận dùng thử mở kỹ năng riêng của từng tướng, không cộng Huyết Mạch của Kael cho Vân Long', () => {
    const s = new BattleSim({ ...duel().cfg, heroId: 'vanlong', level: 1, unlockAllSkills: true });
    expect(s.can(1, 'thuylongquyen')).toBe(true);
    expect(s.canAt(s.player, 1, 'huyetmach')).toBe(false);
    dealDamage(s, s.hero, s.enemies()[0], 1, 'vanlongBasic');
    expect(s.hero.passiveStacks).toBe(0);
    expect(new BattleSim({ ...duel().cfg, level: 1, unlockAllSkills: true }).can(1, 'huyetmach')).toBe(true);
  });

  it('mỗi bộ chiêu dùng thử cấp 1 khớp với đúng tướng ở cấp 100', () => {
    const ids = Object.keys(HEROES) as HeroId[];
    const skills = new Set(ids.flatMap(id => HEROES[id].skills.map(s => s.id)));
    for (const heroId of ids) {
      const trial = new BattleSim({ ...duel().cfg, heroId, level: 1, unlockAllSkills: true });
      const max = new BattleSim({ ...duel().cfg, heroId, level: 100 });
      for (const skill of skills) {
        expect(trial.can(1, skill)).toBe(max.can(100, skill));
        expect(trial.canAt(trial.player, 1, skill)).toBe(max.canAt(max.player, 100, skill));
      }
    }
  });

  it('ghi nhận chuỗi đòn liên tiếp và giữ kỷ lục khi chuỗi bị ngắt', () => {
    const g = new BattleGuard();
    for (const t of [0, 200, 400, 400 + GUARD.streak + 1]) g.recordStrike(t);
    expect(g.streak).toBe(1);
    expect(g.best).toBe(3);
  });
});
