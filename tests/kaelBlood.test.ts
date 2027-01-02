/** Long Huyết của Kael: đánh để tích, đầy thì tự hóa rồng, là rồng tới khi người chơi tung Pháp Tướng Quyền. Chiêu rồng khác ở kaelDragon.test.ts. */
import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { BattleSim, type BattleEvent, type EnemySpec } from '../src/battle/BattleSim';
import { witsSkill } from '../src/battle/wits/moves';
import { tierOf } from '../src/battle/wits/rules';
import { fieldAngle, spotTile } from '../src/config/field';
import { SKILL_TUNING, type HeroId } from '../src/config/heroes';
import { avatarFists, feedBlood, KAEL, sleepDragon, wakeDragon, type Blooded } from '../src/config/kael';

type Hit = Extract<BattleEvent, { type: 'hit' }>;

const dummies = (n: number, atkMult = 0): EnemySpec[] =>
  Array.from({ length: n }, (_, i) => ({ name: 'Hình nhân', look: 'shadow', hpMult: 1e6, atkMult, x: 520 + (i % 2) * 40, y: 420 + i * 24 }));
const arena = (level = 100, enemies = dummies(3)) => new BattleSim({ heroId: 'kael', level, drop: { x: 380, y: 450 }, enemies, seed: 7, timeLimit: 600_000 });
/** Chạy tới khi `done`. Người chơi bấm hóa rồng ngay khi đủ Long Huyết, trừ khi `press` là false. */
const until = (sim: BattleSim, done: () => boolean, ms = 40_000, press = true): boolean => {
  for (const end = sim.time + ms; sim.time < end && !sim.ended; sim.run(10)) {
    if (press) sim.requestWake();
    if (done()) return true;
  }
  return done();
};
const hits = (sim: BattleSim, kind: string, from = 0): Hit[] => sim.log.filter((e): e is Hit => e.type === 'hit' && e.attacker === sim.player.hero.id && e.kind === kind && e.t >= from);

describe('Long Huyết', () => {
  it('một đòn trúng cả đám chỉ tích một lần, bị đánh dồn dập thì mỗi 0,3 giây tính một lần', () => {
    const f: Blooded = {};
    for (let i = 0; i < 5; i++) feedBlood(f, 'basic', 1000);
    expect(f.blood).toBe(KAEL.blood.feed.basic);
    for (let t = 2000; t < 2300; t += 50) feedBlood(f, 'hurt', t);
    expect(f.blood).toBeCloseTo(KAEL.blood.feed.basic + KAEL.blood.feed.hurt);
  });

  it('hóa rồng là dùng hết Long Huyết, khi là rồng thì chỉ đếm đòn trúng', () => {
    const f: Blooded = { blood: 100 };
    wakeDragon(f, 0);
    expect(f.blood).toBe(0);
    // Tiếng gầm trúng ngay lúc hóa rồng không tính.
    feedBlood(f, 'basic', 0);
    for (let t = 100; t <= 1000; t += 100) feedBlood(f, 'combo', t);
    feedBlood(f, 'kill', 1000);
    feedBlood(f, 'hurt', 1000);
    expect(f).toMatchObject({ dragon: true, blood: 0, dragonHits: 10 });
  });

  it('càng đánh trúng nhiều khi là rồng, pháp tướng lửa càng đấm nhiều cú', () => {
    const f: Blooded = {};
    wakeDragon(f, 0);
    expect(avatarFists(f)).toBe(KAEL.avatar.base);
    f.dragonHits = KAEL.avatar.per * 3;
    expect(avatarFists(f)).toBe(KAEL.avatar.base + 3);
    f.dragonHits = 999;
    expect(avatarFists(f)).toBe(KAEL.avatar.max);
    sleepDragon(f);
    expect(avatarFists(f)).toBe(KAEL.avatar.base);
  });
});

describe('Kael ở Đấu trường', () => {
  it('dưới cấp 100 không tích Long Huyết, nút thứ ba là Bão Quyền và không hóa rồng', () => {
    const sim = arena(99);
    sim.setAutoSkill(true);
    sim.run(20_000);
    expect(sim.hero.blood ?? 0).toBe(0);
    expect(hits(sim, 'stormLast').length).toBeGreaterThan(0);
    expect(sim.log.some((e) => e.type === 'transform')).toBe(false);
  });

  it('Bão Quyền: chín cú đấm, không trúng đòn từ lúc lao đi, và tích Long Huyết nhanh hơn đánh thường', () => {
    const sim = arena(100, dummies(1, 1));
    sim.setAutoSkill(false);
    sim.hero.nextAttack = 1e9;
    const hp = sim.hero.hp;
    expect(sim.canTransform()).toEqual({ ok: true });
    sim.requestTransform();
    until(sim, () => sim.hero.action?.kind === 'storm', 200);
    const start = sim.time;
    sim.run(KAEL.storm.lastAt + 30);
    expect(hits(sim, 'storm', start)).toHaveLength(KAEL.storm.hits);
    expect(hits(sim, 'stormLast', start)).toHaveLength(1);
    expect(sim.hero.blood).toBeGreaterThan(KAEL.storm.hits * KAEL.blood.feed.storm);
    expect(sim.hero.hp).toBeGreaterThanOrEqual(hp * 0.9);
    expect(sim.canTransform().ok).toBe(false);
  });

  // Chủ game yêu cầu ngày 02/01/2027: không bấm chiêu cuối thì phải giữ dạng rồng.
  it('đủ Long Huyết mà người chơi chưa bấm thì vẫn là người, bấm là hóa rồng', () => {
    for (const auto of [false, true]) {
      const sim = arena();
      sim.setAutoSkill(auto);
      expect(sim.requestWake()).toBe(false);
      expect(until(sim, () => sim.hero.dragon, 60_000, false)).toBe(false);
      expect(sim.hero.blood).toBe(100);
      expect(sim.canWake()).toBe(true);
      expect(sim.requestWake()).toBe(true);
      expect(until(sim, () => sim.hero.dragon, 5000, false)).toBe(true);
    }
  });

  it('bấm hóa rồng xong thì là rồng mãi, dù bật hay tắt tự chiêu', () => {
    for (const auto of [false, true]) {
      const sim = arena();
      sim.setAutoSkill(auto);
      expect(until(sim, () => sim.hero.dragon, 60_000)).toBe(true);
      const turned = sim.time;
      expect(until(sim, () => !sim.hero.dragon, 120_000), auto ? 'bật' : 'tắt').toBe(false);
      expect(sim.time - turned).toBeGreaterThanOrEqual(120_000);
      expect(sim.log.some((e) => e.type === 'action' && e.action === 'dragonAvatar')).toBe(false);
      expect(sim.hero.scale).toBeGreaterThan(1);
    }
  });

  it('sắp gục hay chỉ còn một địch sắp gục thì cũng không tự bấm thay người chơi', () => {
    const sim = arena(100, dummies(1));
    sim.setAutoSkill(true);
    until(sim, () => sim.hero.dragon, 60_000);
    const foe = sim.enemies()[0];
    for (let i = 0; i < 40; i++) {
      sim.hero.hp = 1;
      foe.hp = 500_000;
      sim.run(200);
      if (sim.hero.action) expect(sim.hero.action.kind).not.toBe('dragonAvatar');
    }
    expect(sim.hero.dragon).toBe(true);
  });

  it('người chơi bấm chiêu cuối thì nện xong là về hình người, rồi lại tích từ đầu', () => {
    const sim = arena();
    sim.setAutoSkill(false);
    until(sim, () => sim.hero.dragon, 60_000);
    sim.run(8000);
    const fists = avatarFists(sim.hero);
    expect(fists).toBeGreaterThan(KAEL.avatar.base);
    sim.requestTransform();
    expect(until(sim, () => sim.hero.action?.kind === 'dragonAvatar', 1500)).toBe(true);
    const start = sim.time;
    sim.run(KAEL.avatar.blastAt + 30);
    expect(sim.hero.dragon).toBe(false);
    expect(sim.hero.blood ?? 0).toBe(0);
    expect(new Set(hits(sim, 'dragonMeteor', start - 20).map((h) => h.index)).size).toBeGreaterThanOrEqual(fists);
    expect(hits(sim, 'dragonAvatar', start).length).toBeGreaterThan(0);
    expect(until(sim, () => sim.hero.dragon, 60_000)).toBe(true);
  });

  it('là rồng thì nút thứ ba thành Pháp Tướng Quyền, chờ một quãng mới bấm được', () => {
    const sim = arena();
    sim.setAutoSkill(false);
    sim.hero.blood = 100;
    until(sim, () => sim.hero.dragon);
    expect(sim.canTransform().ok).toBe(false);
    sim.run(KAEL.lockMs);
    expect(sim.canTransform()).toEqual({ ok: true });
    sim.requestTransform();
    expect(until(sim, () => sim.hero.action?.kind === 'dragonAvatar', 1500)).toBe(true);
    expect(until(sim, () => !sim.hero.dragon, 3000)).toBe(true);
  });

  it('bị choáng giữa Bão Quyền hoặc Pháp Tướng Quyền thì chiêu vẫn ra trọn', () => {
    for (const dragon of [false, true]) {
      const sim = arena();
      sim.setAutoSkill(false);
      if (dragon) {
        sim.hero.blood = 100;
        until(sim, () => sim.hero.dragon);
        sim.run(KAEL.lockMs);
      }
      sim.requestTransform();
      const kind = dragon ? 'dragonAvatar' : 'storm';
      until(sim, () => sim.hero.action?.kind === kind, 1500);
      const start = sim.time;
      sim.run(700);
      sim.hero.stunnedUntil = sim.time + 1500;
      sim.run(2000);
      expect(hits(sim, dragon ? 'dragonAvatar' : 'stormLast', start).length).toBeGreaterThan(0);
    }
  });
});

describe('Kael trên sân làng', () => {
  const A = fieldAngle(false);
  const field = (squad: { heroId: HeroId; level: number }[], foes = 3) => {
    const sim = new AssaultSim({
      role: 'hold',
      field: { angle: A, level: 1, timeMs: 400_000, waves: [{ beasts: Array.from({ length: foes }, (_, i) => ({ id: 'shadowBrute' as const, hp: 1e9, atk: 1, def: 10, along: 4, across: (i - 1) * 1.3 })) }] },
      plan: { civ: null, name: '', level: 1, buildings: [] },
      army: {},
      loot: { gold: 0, wood: 0, stone: 0 },
      seed: 3,
      autoSkill: true,
      troopLevels: Array<number>(40).fill(1),
      squad,
      posts: squad.map((h, i) => ({ heroId: h.heroId, ...spotTile(A, { along: -4, across: i * 2 }) })),
      garrison: { level: 1, posts: [] },
    });
    sim.begin();
    return sim;
  };
  const until = (sim: AssaultSim, done: () => boolean, ms = 60_000, press = true): boolean => {
    for (const end = sim.time + ms; sim.time < end && !sim.ended; sim.tick(10)) {
      if (press) sim.requestWake();
      if (done()) return true;
    }
    return done();
  };

  it('tướng chỉ huy chờ người chơi bấm mới hóa rồng, kể cả khi địch còn ở xa', () => {
    const sim = field([{ heroId: 'kael', level: 100 }]);
    const st = sim.cmdState!;
    expect(until(sim, () => st.dragon, 60_000, false)).toBe(false);
    expect(sim.canWake()).toBe(true);
    for (const e of sim.enemies()) e.x += 900;
    expect(sim.requestWake()).toBe(true);
    expect(until(sim, () => st.dragon, 3000, false)).toBe(true);
  });

  it('tướng chỉ huy hóa rồng xong là rồng tới khi bấm Pháp Tướng Quyền, dù bật hay tắt tự chiêu', () => {
    for (const auto of [false, true]) {
      const sim = field([{ heroId: 'kael', level: 100 }]);
      sim.setAutoSkill(auto);
      const st = sim.cmdState!;
      expect(until(sim, () => st.dragon)).toBe(true);
      expect(until(sim, () => !st.dragon || st.cast?.kind === 'avatar', 120_000), auto ? 'bật' : 'tắt').toBe(false);
      until(sim, () => sim.requestTransform(), 5000);
      expect(until(sim, () => st.cast?.kind === 'avatar', 1500)).toBe(true);
      expect(until(sim, () => !st.dragon, 4000)).toBe(true);
      expect(st.blood ?? 0).toBe(0);
    }
  });

  it('Phó tướng cũng giữ dạng rồng khi địch còn khỏe hay còn đợt sau, chỉ tung Pháp Tướng Quyền để hạ kẻ cuối cùng', () => {
    const sim = field([{ heroId: 'lubu', level: 100 }, { heroId: 'kael', level: 100 }], 2);
    const sub = sim.allyHeroes[0];
    const used: string[] = [];
    const watch = (done: () => boolean, ms: number) =>
      until(sim, () => {
        for (const e of sim.consumeAllyEvents()) if (e.type === 'assist' && e.skillId) used.push(e.skillId);
        return done();
      }, ms);
    expect(watch(() => !!sub.dragon, 60_000)).toBe(true);
    expect(watch(() => !sub.dragon, 60_000)).toBe(false);
    const [a, b] = sim.enemies();
    sim.commander!.atk = 0;
    a.def = b.def = 0;
    // Máu vừa đủ để Pháp Tướng Quyền hạ được, mà không đòn nào khác hạ nổi trong một nhịp.
    const weak = (e: typeof a) => (e.hp = sub.atk * (1 + SKILL_TUNING.longhoa.dmg) * 7);
    watch(() => !weak(a) || !weak(b), 8000);
    expect(used, 'còn hai kẻ').not.toContain('phaptuongquyen');
    b.hp = 1;
    b.speed = 0;
    expect(watch(() => !weak(a) || used.includes('phaptuongquyen'), 15_000)).toBe(true);
    expect(b.alive).toBe(false);
  });

  it('tướng dưới cấp 100 thì không', () => {
    const sim = field([{ heroId: 'kael', level: 99 }]);
    until(sim, () => false, 30_000);
    expect(sim.cmdState!.dragon).toBe(false);
  });

  it('Long Huyết đi theo Kael khi đổi người điều khiển', () => {
    const sim = field([{ heroId: 'kael', level: 100 }, { heroId: 'lubu', level: 100 }]);
    sim.setAutoSkill(false);
    until(sim, () => (sim.cmdState!.blood ?? 0) >= 40);
    const blood = sim.cmdState!.blood!;
    expect(sim.selectHero('lubu')).toBe(true);
    const sub = sim.allyHeroes.find((a) => a.heroId === 'kael')!;
    expect(sub.blood).toBe(blood);
    expect(sim.cmdState!.blood ?? 0).toBe(0);
    expect(sim.selectHero('kael')).toBe(true);
    expect(sim.cmdState!.blood).toBeCloseTo(blood, 0);
  });

  it('đang là rồng thì đổi người điều khiển vẫn là rồng và giữ số đòn đã trúng, đổi về cũng vậy', () => {
    const sim = field([{ heroId: 'kael', level: 100 }, { heroId: 'lubu', level: 100 }]);
    until(sim, () => sim.cmdState!.dragon);
    until(sim, () => (sim.cmdState!.dragonHits ?? 0) >= KAEL.avatar.per * 2);
    until(sim, () => !sim.cmdState!.cast);
    const landed = sim.cmdState!.dragonHits!;
    expect(sim.selectHero('lubu')).toBe(true);
    const sub = sim.allyHeroes.find((a) => a.heroId === 'kael')!;
    expect(sub).toMatchObject({ dragon: true, dragonHits: landed });
    expect(until(sim, () => !sub.dragon, 30_000)).toBe(false);
    expect(sim.selectHero('kael')).toBe(true);
    expect(sim.cmdState!.dragon).toBe(true);
    expect(sim.cmdState!.dragonHits).toBeGreaterThan(landed);
  });
});

describe('Kael ở Trí Chiến', () => {
  const config = { heroId: 'kael' as HeroId, level: 100, drop: { x: 446, y: 472 }, wits: true, unlockAllSkills: true, seed: 3, timeLimit: 3_600_000, enemies: [{ name: 'Boss', look: 'forest:boss', hpMult: 400, atkMult: 0, x: 752, y: 472 }] };

  /** Trả lời lần lượt: '1' đúng, '0' sai. Mỗi lượt ghi những động tác lớn của Kael và có phải rồng lúc xong lượt. */
  const answer = (marks: string) => {
    const sim = new BattleSim(config);
    const w = sim.wits!;
    const h = sim.player.hero;
    let streak = 0;
    return [...marks].map((m) => {
      const acts = new Set<string>();
      let told = '';
      if (m === '1') {
        const tier = tierOf(++streak);
        told = witsSkill('kael', tier, h, true).name;
        w.heroTurn(0.01, tier);
      } else {
        streak = 0;
        w.foeTurn(0.01, false);
      }
      for (const end = sim.time + 20_000; w.phase !== 'wait' && sim.time < end; sim.run(10)) if (h.action) acts.add(h.action.kind);
      for (let i = 0; i < 30; i++) sim.run(10);
      return { told, acts: [...acts], dragon: h.dragon };
    });
  };

  it('ba câu đúng liên tiếp ra Bão Quyền, câu sau hóa rồng và ra Long Thần Truy Kích, câu sau nữa là Pháp Tướng Quyền rồi về hình người', () => {
    const turns = answer('11111');
    expect(turns[2].acts).toContain('storm');
    expect(turns[3].acts).toEqual(expect.arrayContaining(['transform', 'dragonChase']));
    expect(turns[3].dragon).toBe(true);
    expect(turns[4].acts).toContain('dragonAvatar');
    expect(turns[4].dragon).toBe(false);
    expect(turns.slice(2).map((t) => t.told)).toEqual(['Bão Quyền', 'Long Thần Truy Kích', 'Pháp Tướng Quyền']);
  });

  it('đang là rồng mà trả lời sai thì về hình người', () => {
    const turns = answer('11110');
    expect(turns[3].dragon).toBe(true);
    expect(turns[4].dragon).toBe(false);
  });
});
