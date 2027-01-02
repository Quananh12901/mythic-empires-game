import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleEvent, type EnemySpec } from '../src/battle/BattleSim';
import { KAEL_DRAGON_SKILLS, SKILL_TUNING } from '../src/config/heroes';
import { CHASE_LEGS, chaseAt, KAEL, wakeDragon } from '../src/config/kael';

type Hit = Extract<BattleEvent, { type: 'hit' }>;
type Fx = Extract<BattleEvent, { type: 'dragonFx' }>;

/** Hình nhân trâu, không gây sát thương (atkMult 0) trừ khi cần. */
const dummies = (n: number, atkMult = 0, hpMult = 100_000): EnemySpec[] =>
  Array.from({ length: n }, (_, i) => ({ name: 'Hình nhân', look: 'shadow', hpMult, atkMult, x: 470 + (i % 2) * 20, y: 420 + i * 22 }));

/** Cho đầy Long Huyết, bấm hóa rồng rồi chờ. Giữ Long Huyết đầy để bài kiểm thử xem dạng rồng bao lâu tùy ý. */
function wake(sim: BattleSim): void {
  Object.assign(sim.hero, { blood: 100, wake: true });
  sim.run(SKILL_TUNING.longhoa.castTime + 30);
  expect(sim.hero.dragon).toBe(true);
}

/** Trận cấp 100 đã hóa rồng xong. */
function dragonBattle(enemies: EnemySpec[], startEnergy = 0, seed = 7): BattleSim {
  const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 400, y: 450 }, enemies, startEnergy, seed });
  wake(sim);
  return sim;
}

/** Chạy trận và bấm Cuồng Long Loạn Vũ (phím 1) liên tục, vì chiêu này giờ phải bấm mới dùng. */
function runPressingCombo(sim: BattleSim, ms: number) {
  const end = sim.time + ms;
  while (sim.time < end && !sim.ended) {
    sim.requestCombo();
    sim.run(Math.min(20, end - sim.time));
  }
}

const heroHits = (sim: BattleSim, kind?: string): Hit[] =>
  sim.log.filter((e): e is Hit => e.type === 'hit' && e.attacker === sim.hero.id && (!kind || e.kind === kind));
const dragonFx = (sim: BattleSim, fx: Fx['fx']): Fx[] => sim.log.filter((e): e is Fx => e.type === 'dragonFx' && e.fx === fx);

describe('Kael dạng rồng: bộ chiêu riêng', () => {
  it('danh sách chiêu rồng thay đúng 6 chiêu hình người', () => {
    expect(KAEL_DRAGON_SKILLS.map((s) => s.replaces)).toEqual(['longquyen', 'bachliet', 'longlan', 'huyetmach', 'thienlong', 'baoquyen']);
  });

  it('Bá Long Trảo Quyền: cú đánh thường thứ 4 là đấm móc, hất địch thường lên không', () => {
    const sim = dragonBattle(dummies(1));
    sim.hero.cooldowns.combo = Infinity; // chỉ xem đánh thường
    sim.run(6000);
    const basics = heroHits(sim).filter((h) => h.kind === 'jab' || h.kind === 'cross' || h.kind === 'dragonUpper');
    expect(basics.length).toBeGreaterThanOrEqual(8);
    const kinds = basics.slice(0, 8).map((h) => h.kind);
    expect(kinds[3]).toBe('dragonUpper');
    expect(kinds[7]).toBe('dragonUpper');
    expect(kinds.filter((k) => k === 'dragonUpper')).toHaveLength(2);
    // đích bị hất lên (đứng yên) ngay sau cú móc
    const up = basics[3];
    const dummy = sim.enemies()[0];
    expect(dummy.stunnedUntil).toBeGreaterThan(up.t);
  });

  it('Cuồng Long Loạn Vũ thay Bách Liệt Quyền và đánh mọi địch quanh thân, đông địch thì nặng hơn', () => {
    const one = dragonBattle(dummies(1));
    runPressingCombo(one, 4000);
    const three = dragonBattle(dummies(3));
    runPressingCombo(three, 4000);
    for (const sim of [one, three]) {
      expect(sim.log.some((e) => e.type === 'action' && e.action === 'combo' && e.t > 700)).toBe(false);
      expect(sim.log.some((e) => e.type === 'action' && e.action === 'dragonRampage')).toBe(true);
    }
    const r1 = heroHits(one, 'dragonRampage');
    const r3 = heroHits(three, 'dragonRampage');
    // cùng một nhịp trúng cả 3 hình nhân
    const beat = r3[0].index;
    expect(new Set(r3.filter((h) => h.index === beat).map((h) => h.target)).size).toBe(3);
    // một nhịp với 3 địch nặng hơn với 1 địch (cùng nội tại ở nhịp đầu)
    expect(r3[0].damage).toBeGreaterThan(r1[0].damage * 1.2);
  });

  it('Long Bộ Tá Lực luôn bật khi là rồng: đầy máu vẫn gạt đòn và phản đòn, không tạo khiên', () => {
    // Né theo xác suất nên gộp vài trận cho chắc.
    let parries = 0;
    let taken = 0;
    let counters = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = dragonBattle(dummies(3, 0.6, 100_000), 0, seed);
      const from = sim.time;
      // chạy lâu hơn hẳn 2,5 giây hiệu lực cũ: nửa sau trận vẫn gạt đều
      sim.run(16_000);
      expect(sim.hero.dragon).toBe(true);
      expect(sim.parryActive(sim.hero)).toBe(true);
      expect(sim.log.some((e) => e.type === 'shield' && e.on)).toBe(false);
      expect(sim.log.some((e) => e.type === 'dodge' && e.parry && e.t > from + 8_000)).toBe(true);
      parries += sim.log.filter((e) => e.type === 'dodge' && e.parry).length;
      taken += sim.log.filter((e) => e.type === 'hit' && e.target === sim.hero.id && e.t > from).length;
      counters += heroHits(sim, 'dragonCounter').length;
    }
    expect(parries).toBeGreaterThan(0);
    expect(counters).toBeGreaterThan(0);
    // khoảng 60% đòn bị gạt
    expect(parries / (parries + taken)).toBeGreaterThan(0.35);
    expect(parries / (parries + taken)).toBeLessThan(0.85);
  });

  it('dạng người vẫn dùng Long Lân Hộ Thể', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 400, y: 450 }, enemies: dummies(1) });
    sim.hero.hp = sim.hero.maxHp * 0.6;
    sim.run(100);
    expect(sim.log.some((e) => e.type === 'shield' && e.on)).toBe(true);
    expect(sim.parryActive(sim.hero)).toBe(false);
    expect(sim.log.some((e) => e.type === 'dodge' && e.parry)).toBe(false);
  });

  it('Dã Long Huyết: dưới 30% máu thì Cuồng Bạo, gỡ trói chân; trở về người thì tắt', () => {
    const sim = dragonBattle(dummies(1));
    sim.hero.rootedUntil = 1e9;
    sim.hero.hp = sim.hero.maxHp * 0.2;
    sim.run(50);
    expect(sim.hero.frenzy).toBe(true);
    expect(sim.hero.rootedUntil).toBe(0);
    expect(dragonFx(sim, 'frenzyOn')).toHaveLength(1);
    sim.run(KAEL.lockMs);
    expect(sim.requestTransform()).toBe(true); // Pháp Tướng Quyền: đánh xong thì về hình người
    sim.run(KAEL.avatar.duration);
    expect(sim.hero.dragon).toBe(false);
    expect(sim.hero.frenzy).toBe(false);
    expect(dragonFx(sim, 'frenzyOff')).toHaveLength(1);
  });

  const stealRatios = (hpPct: number) => {
    const sim = dragonBattle(dummies(1));
    sim.hero.hp = sim.hero.maxHp * hpPct;
    const from = sim.time;
    sim.run(1500);
    const hits = heroHits(sim).filter((h) => h.t > from && h.heal > 0 && h.damage >= 100);
    expect(hits.length).toBeGreaterThan(0);
    return hits.map((h) => h.heal / h.damage);
  };

  it('hút máu dạng rồng 5% sát thương khi máu từ 30% trở lên', () => {
    for (const r of stealRatios(0.6)) {
      expect(r).toBeGreaterThan(0.04);
      expect(r).toBeLessThan(0.06);
    }
  });

  it('Dã Long Huyết: máu dưới 30% thì hút máu 15% sát thương', () => {
    for (const r of stealRatios(0.2)) {
      expect(r).toBeGreaterThan(0.14);
      expect(r).toBeLessThan(0.16);
    }
  });

  it('dạng rồng chạy nhanh hơn dạng người', () => {
    const far = (dragon: boolean) => {
      const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 200, y: 450 }, enemies: dummies(1), seed: 3 });
      if (dragon) wake(sim);
      else {
        sim.run(SKILL_TUNING.longhoa.castTime + 30);
      }
      const x0 = sim.hero.x;
      sim.setMoveVector(0, 1);
      sim.run(400);
      return Math.hypot(sim.hero.x - x0, sim.hero.y - 450);
    };
    const human = far(false);
    const dragon = far(true);
    expect(human).toBeGreaterThan(10);
    expect(dragon / human).toBeGreaterThan(1.15);
  });

  it('dạng rồng đánh nhanh hơn trước (+45% tốc đánh)', () => {
    expect(SKILL_TUNING.longhoa.aspd).toBeCloseTo(0.45);
    expect(SKILL_TUNING.longhoa.moveMult).toBeGreaterThan(1);
  });

  it('Long Thần Truy Kích thay Thiên Long Phá Giới khi là rồng', () => {
    const human = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 400, y: 450 }, enemies: dummies(1), startEnergy: 100 });
    human.requestUltimate();
    human.run(50);
    expect(human.hero.action?.kind).toBe('ultimate');

    const sim = dragonBattle(dummies(1), 100);
    expect(sim.requestUltimate()).toBe(true);
    sim.run(20);
    expect(sim.hero.action?.kind).toBe('dragonChase');
    expect(sim.hero.energy).toBeLessThanOrEqual(100 - SKILL_TUNING.longthan.cost + 5);
    // đang thi triển thì không bấm lại, không tung Pháp Tướng Quyền được
    expect(sim.canUltimate().ok).toBe(false);
    expect(sim.canTransform().ok).toBe(false);
  });

  it('kết thúc trận giữa Long Thần Truy Kích không để lại sự kiện hay dạng rồng', () => {
    const sim = dragonBattle(dummies(1), 100);
    sim.requestUltimate();
    sim.run(500);
    sim.abort();
    expect(sim.hero.dragon).toBe(false);
    expect(sim.pendingEvents()).toBe(0);
  });
});

describe('Long Thần Truy Kích', () => {
  const C = KAEL.chase;
  /** Bia đứng rải theo `xs`, máu dày, không đánh lại. */
  const row = (...xs: number[]): EnemySpec[] => xs.map((x, i) => ({ name: 'Bia', look: 'shadow', hpMult: 100_000, atkMult: 0, x, y: 440 + (i % 2) * 30 }));
  type Cue = Extract<BattleEvent, { type: 'heroCue' }>;
  const cues = (sim: BattleSim, kind: string, from: number): Cue[] => sim.log.filter((e): e is Cue => e.type === 'heroCue' && e.cue === kind && e.t >= from);

  /** Tung chiêu rồi chạy tới hết. Trả về lúc bắt đầu chiêu và chỗ Kael đứng ở mỗi cú đấm. */
  function chase(sim: BattleSim) {
    // Long Mạch và đòn phản của Tá Lực cũng đánh vào bia: chỉ xem đúng chiêu này.
    for (let i = 0; i < 200 && !sim.canUltimate().ok; i++) sim.run(10);
    sim.hero.energy = 100;
    expect(sim.requestUltimate()).toBe(true);
    sim.run(10);
    const start = sim.hero.action!.start;
    const at = Array.from({ length: C.hops }, (_, i) => {
      sim.run(start + chaseAt(i) - sim.time);
      return { x: sim.hero.x, y: sim.hero.y };
    });
    sim.run(10);
    return { start, at };
  }

  it('một đối thủ: đấm nhiều cú, cú nào cũng từ một chỗ khác, qua lại hai bên', () => {
    const sim = dragonBattle(row(620), 100);
    const foe = sim.enemies()[0];
    const { start, at } = chase(sim);
    expect(cues(sim, 'brand', start)).toHaveLength(C.hops);
    at.slice(1).forEach((p, i) => expect(Math.hypot(p.x - at[i].x, p.y - at[i].y), `cú ${i + 2}`).toBeGreaterThan(C.minHop));
    const sides = at.map((p) => Math.sign(p.x - foe.x));
    expect(new Set(sides).size).toBe(2);
    expect(sides.slice(1).filter((s, i) => s !== sides[i]).length).toBeGreaterThanOrEqual(C.hops - 2);
  });

  it('đông đối thủ: mỗi người một cú rồi mới quay vòng', () => {
    const sim = dragonBattle(row(300, 460, 620, 780), 100);
    const { start } = chase(sim);
    const struck = cues(sim, 'brand', start).map((e) => e.n);
    expect(struck).toHaveLength(C.hops);
    expect(new Set(struck.slice(0, 4)).size).toBe(4);
    expect(new Set(struck.slice(4, 8)).size).toBe(4);
  });

  it('mọi vết ám kình nổ cùng lúc: chí mạng, choáng, càng nhiều vết càng nặng', () => {
    const sim = dragonBattle(row(300, 620, 780), 100);
    const { start } = chase(sim);
    sim.run(start + C.burstAt - sim.time - 10);
    expect(heroHits(sim, 'dragonBurst')).toHaveLength(0);
    sim.run(20);
    const burst = heroHits(sim, 'dragonBurst');
    expect(burst).toHaveLength(3);
    expect(new Set(burst.map((h) => h.t)).size).toBe(1);
    expect(burst.every((h) => h.crit)).toBe(true);
    for (const e of sim.enemies()) expect(e.stunnedUntil).toBeGreaterThanOrEqual(start + C.burstAt + C.stun);
    const marks = new Map(cues(sim, 'sunder', start).map((e) => [Math.round(e.x), e.n]));
    const total = [...marks.values()].reduce((a, b) => a + b, 0);
    expect(total).toBe(C.hops);
    const by = burst.map((h) => ({ n: marks.get(Math.round(sim.unit(h.target)!.x))!, damage: h.damage })).sort((a, b) => a.n - b.n);
    expect(by.at(-1)!.n).toBeGreaterThan(by[0].n);
    expect(by.at(-1)!.damage).toBeGreaterThan(by[0].damage);
  });

  it('từ lúc bứt tốc tới lúc ám kình nổ thì không đòn nào trúng Kael, và trận không bị dừng', () => {
    const sim = dragonBattle(dummies(6, 1), 100);
    sim.hero.maxHp *= 10;
    sim.hero.hp = sim.hero.maxHp * 0.6;
    const { start } = chase(sim);
    expect(sim.cinematicUntil).toBeLessThan(start);
    sim.run(start + C.burstAt - sim.time + 20);
    expect(sim.log.some((e) => e.type === 'hit' && e.target === sim.hero.id && e.t > start + CHASE_LEGS[0].at)).toBe(false);
  });

  it('hạ hết đối thủ quanh mình thì thu quyền ngay, không đấm vào khoảng không', () => {
    const sim = dragonBattle(row(330, 1150), 100);
    const [near, far] = sim.enemies();
    for (let i = 0; i < 200 && !sim.canUltimate().ok; i++) sim.run(10);
    far.x = 1150;
    expect(sim.requestUltimate()).toBe(true);
    sim.run(10);
    expect(sim.hero.action?.kind).toBe('dragonChase');
    near.hp = 1;
    sim.run(C.from + C.gap);
    expect(near.alive).toBe(false);
    expect(sim.hero.action?.kind).not.toBe('dragonChase');
  });
});

describe('Kael dạng rồng trong màn bảo vệ thành', () => {
  it('tướng thống lĩnh hóa rồng chạy nhanh hơn', async () => {
    const { DefenseSim } = await import('../src/battle/DefenseSim');
    const far = (dragon: boolean) => {
      const sim = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'kael', level: 100 } });
      if (dragon) wakeDragon(sim.cmdState!, sim.time);
      sim.run(1000);
      expect(!!sim.cmdState?.dragon).toBe(dragon);
      const c = sim.commander!;
      const x0 = c.x;
      const y0 = c.y;
      sim.setMoveVector(0, 1);
      sim.run(300);
      return Math.hypot(c.x - x0, c.y - y0);
    };
    const human = far(false);
    const dragon = far(true);
    expect(human).toBeGreaterThan(5);
    expect(dragon / human).toBeGreaterThan(1.15);
  });
});
