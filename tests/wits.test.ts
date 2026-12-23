import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleConfig, type BattleEvent } from '../src/battle/BattleSim';
import { barMs, freshScore, resolveAnswer, tierOf, veilMs, witsDamage, type WitsScore } from '../src/battle/wits/rules';
import { FOREST_UNITS, forestLook } from '../src/config/forest';
import type { HeroId } from '../src/config/heroes';
import { WITS, WITS_STAGES, type WitsStage } from '../src/config/wits';
import { witsTopic } from '../src/systems/wits';

const HEROES: HeroId[] = ['kael', 'wukong', 'lubu', 'chucuoi', 'vanlong', 'diepham', 'megumi'];

const config = (heroId: HeroId, stage: WitsStage, level = stage.level): BattleConfig => {
  const d = FOREST_UNITS[stage.boss];
  return {
    heroId,
    level,
    drop: { x: 446, y: 472 },
    enemies: [{ name: d.name, look: forestLook(stage.boss), forest: stage.boss, hpMult: d.hpMult, atkMult: d.atkMult, x: 752, y: 472 }],
    enemyLevel: stage.level,
    unlockAllSkills: true,
    timeLimit: 3_600_000,
    seed: 11,
    wits: true,
  };
};

/** Chạy một trận: `answers` cho biết câu thứ mấy đúng. Trả nhật ký các lượt. */
function play(heroId: HeroId, stage: WitsStage, answers: (turn: number) => boolean, level?: number) {
  const sim = new BattleSim(config(heroId, stage, level));
  const events: BattleEvent[] = [];
  sim.on((e) => events.push(e));
  const wits = sim.wits!;
  let score: WitsScore = freshScore();
  const turns: { side: 'hero' | 'foe'; ms: number; hits: number; lost: number; planned: number; tier: number }[] = [];
  const step = (ms: number) => {
    for (let t = 0; t < ms && !sim.ended; t += 16) sim.stepTo(sim.time + 16);
  };
  step(1200);
  for (let i = 0; i < 60 && !sim.ended; i++) {
    const r = resolveAnswer(score, { correct: answers(i), speed: 0.5 }, { gap: sim.hero.level - stage.level, trait: stage.trait, bite: stage.bite });
    score = r.score;
    const target = r.turn.side === 'hero' ? wits.foe : sim.hero;
    const before = target.hp;
    const from = events.length;
    const start = sim.time;
    if (r.turn.side === 'hero') wits.heroTurn(r.turn.amount, r.turn.tier);
    else wits.foeTurn(r.turn.amount, r.turn.shieldUsed, r.turn.heal);
    while (wits.phase !== 'wait' && !sim.ended && sim.time - start < 20_000) step(16);
    const mine = events.slice(from);
    turns.push({
      side: r.turn.side,
      ms: sim.time - start,
      hits: mine.filter((e) => e.type === 'hit').length,
      lost: before - target.hp,
      planned: Math.ceil(target.maxHp * r.turn.amount),
      tier: r.turn.tier,
    });
    step(600);
  }
  return { sim, events, turns, score };
}

describe('luật Trí Chiến', () => {
  it('đúng liên tiếp thì đòn mạnh dần rồi dừng ở mức trần', () => {
    const at = (streak: number) => witsDamage(streak, 0, 0);
    expect(at(1)).toBeCloseTo(WITS.hit);
    for (let s = 2; s <= WITS.streakCap + 1; s++) expect(at(s)).toBeGreaterThan(at(s - 1));
    expect(at(WITS.streakCap + 5)).toBeCloseTo(at(WITS.streakCap + 1));
    expect([1, 2, 3, 9].map(tierOf)).toEqual([1, 2, 3, 3]);
  });

  it('trả lời nhanh và tướng cấp cao thì đánh mạnh hơn, tướng cấp cao cũng mất ít máu hơn', () => {
    expect(witsDamage(1, 1, 0)).toBeGreaterThan(witsDamage(1, 0, 0));
    expect(witsDamage(1, 0, 20)).toBeGreaterThan(witsDamage(1, 0, 0));
    expect(witsDamage(1, 0, -99)).toBeGreaterThan(0);
    const hurt = (gap: number) => resolveAnswer(freshScore(), { correct: false, speed: 0 }, { gap, trait: null, bite: 0.2 }).turn.amount;
    expect(hurt(20)).toBeLessThan(hurt(0));
    expect(hurt(-20)).toBeGreaterThan(hurt(0));
  });

  it('bốn câu đúng liền thì có khiên, khiên đỡ một câu sai rồi mất', () => {
    let score = freshScore();
    const fight = { gap: 0, trait: 'regen' as const, bite: 0.2 };
    for (let i = 0; i < 4; i++) score = resolveAnswer(score, { correct: true, speed: 0 }, fight).score;
    expect(score).toMatchObject({ streak: 4, best: 4, shield: true });
    const saved = resolveAnswer(score, { correct: false, speed: 0 }, fight);
    expect(saved.turn).toMatchObject({ side: 'foe', amount: 0, shieldUsed: true, heal: 0 });
    expect(saved.score).toMatchObject({ streak: 0, best: 4, shield: false, wrong: 1 });
    const hurt = resolveAnswer(saved.score, { correct: false, speed: 0 }, fight);
    expect(hurt.turn).toMatchObject({ amount: 0.2, shieldUsed: false, heal: WITS.regen });
  });

  it('giáp chặn đòn cho tới khi đúng hai câu liền', () => {
    expect(witsDamage(1, 0, 0, 'armor')).toBeLessThan(witsDamage(1, 0, 0));
    expect(witsDamage(2, 0, 0, 'armor')).toBeCloseTo(witsDamage(2, 0, 0));
  });

  it('câu dài có nhiều thời gian hơn, boss Áp sát cắt một nửa', () => {
    const short = barMs('12 × 7 = ?', ['84', '74', '86', '94']);
    const long = barMs('x'.repeat(240), ['y'.repeat(80), 'z'.repeat(80), 'a'.repeat(80), 'b'.repeat(80)]);
    expect(short).toBe(WITS.bar.min);
    expect(long).toBeGreaterThan(short);
    expect(long).toBeLessThanOrEqual(WITS.bar.max);
    expect(barMs('x'.repeat(240), [], 'quick')).toBe(barMs('x'.repeat(240), []) / 2);
    expect(veilMs('frost')).toBeGreaterThan(0);
    expect(veilMs('regen')).toBe(0);
  });

  it('biết bài thì thắng, đoán bừa thì thua', () => {
    // Bộ sinh số cố định để kết quả không đổi giữa các lần chạy.
    let seed = 5;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rate = (stage: WitsStage, p: number) => {
      let won = 0;
      for (let i = 0; i < 1500; i++) {
        let score = freshScore();
        let hero = 1;
        let foe = 1;
        while (hero > 0 && foe > 1e-9) {
          const r = resolveAnswer(score, { correct: rand() < p, speed: 0.4 }, { gap: 0, trait: stage.trait, bite: stage.bite });
          score = r.score;
          if (r.turn.side === 'hero') foe -= r.turn.amount;
          else {
            hero -= r.turn.amount;
            foe = Math.min(1, foe + r.turn.heal);
          }
        }
        if (foe <= 1e-9) won++;
      }
      return won / 1500;
    };
    for (const stage of WITS_STAGES) {
      expect(rate(stage, 0.25), `trận ${stage.no}, đoán bừa`).toBeLessThan(0.03);
      expect(rate(stage, 0.85), `trận ${stage.no}, đúng 85%`).toBeGreaterThan(0.85);
    }
  });
});

describe('phạm vi câu hỏi mặc định', () => {
  const topic = (id: string, count: number) => ({ id, label: id, title: id, count });

  it('chỉ lấy riêng bài đã học khi đủ câu cho một trận', () => {
    expect(witsTopic([])).toBeNull();
    expect(witsTopic([topic('1', 40), topic('2', 30)])).toBeNull();
    expect(witsTopic([topic('learned', 3), topic('1', 40)])).toBeNull();
    expect(witsTopic([topic('learned', 12), topic('1', 40)])).toBe('learned');
  });
});

describe('danh sách trận Trí Chiến', () => {
  it('đánh số liền nhau, cấp và thưởng tăng dần', () => {
    WITS_STAGES.forEach((s, i) => {
      expect(s.no).toBe(i + 1);
      expect(s.boss in FOREST_UNITS).toBe(true);
      if (!i) return;
      expect(s.level).toBeGreaterThan(WITS_STAGES[i - 1].level);
      expect(s.bite).toBeGreaterThan(WITS_STAGES[i - 1].bite);
      expect(s.reward.resources.gold!).toBeGreaterThan(WITS_STAGES[i - 1].reward.resources.gold!);
    });
  });
});

describe('trận Trí Chiến trên sân', () => {
  it.each(HEROES)('%s: mỗi bậc chiêu đều trúng boss, và máu mất đúng bằng con số của luật', (hero) => {
    const { sim, turns } = play(hero, WITS_STAGES[0], () => true);
    expect(sim.result?.outcome).toBe('victory');
    for (const tier of [1, 2, 3]) {
      const t = turns.find((x) => x.tier === tier)!;
      expect(t.hits, `bậc ${tier} không trúng cú nào`).toBeGreaterThan(0);
      expect(t.lost, `bậc ${tier}`).toBe(t.planned);
      expect(t.ms, `bậc ${tier} quá lâu`).toBeLessThan(7600);
    }
  });

  it.each(WITS_STAGES.map((s) => [s.no, s] as const))('trận %i: sai mãi thì tướng gục, mỗi lượt mất đúng con số của luật', (_no, stage) => {
    const { sim, turns } = play('lubu', stage, () => false);
    expect(sim.result?.outcome).toBe('defeat');
    expect(turns.length).toBe(Math.ceil(1 / stage.bite - 1e-9));
    for (const t of turns.slice(0, -1)) {
      expect(t.hits).toBeGreaterThan(0);
      expect(t.lost).toBe(t.planned);
      expect(t.ms).toBeLessThan(6000);
    }
  });

  it('khiên đỡ câu sai: tướng không mất máu', () => {
    const { turns, events } = play('lubu', WITS_STAGES[1], (i) => i !== 4);
    expect(turns[4]).toMatchObject({ side: 'foe', lost: 0, planned: 0, hits: 0 });
    expect(events.some((e) => e.type === 'wits' && e.fx === 'shield')).toBe(true);
  });

  it('boss Nhựa sống hồi máu khi trả lời sai', () => {
    const { events } = play('lubu', WITS_STAGES[0], (i) => i !== 1);
    expect(events.some((e) => e.type === 'wits' && e.fx === 'heal' && e.amount > 0)).toBe(true);
  });

  it('Pharaoh đứng dậy một lần rồi mới thua', () => {
    const stage = WITS_STAGES.find((s) => s.trait === 'rise')!;
    const { sim, events } = play('lubu', stage, () => true);
    expect(events.filter((e) => e.type === 'revive')).toHaveLength(1);
    expect(sim.result?.outcome).toBe('victory');
  });

  it('chờ trả lời lâu thì không ai mất máu và không ai ra đòn', () => {
    const sim = new BattleSim(config('megumi', WITS_STAGES[2]));
    const hits: BattleEvent[] = [];
    sim.on((e) => e.type === 'hit' && hits.push(e));
    const [hero, foe] = [sim.hero.hp, sim.wits!.foe.hp];
    for (let t = 0; t < 120_000; t += 16) sim.stepTo(sim.time + 16);
    expect(sim.ended).toBe(false);
    expect([sim.hero.hp, sim.wits!.foe.hp]).toEqual([hero, foe]);
    expect(hits).toHaveLength(0);
  });
});
