import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { AutoRaid } from '../src/battle/assault/autoRaid';
import { BattleSim, type EnemySpec } from '../src/battle/BattleSim';
import { DefenseSim, type DefenseEvent } from '../src/battle/DefenseSim';
import { kitHits, launchTimes, subKitFor } from '../src/config/allyKit';
import { civTroops } from '../src/config/army';
import { armySpace, suggestArmy, villageTroopLevel } from '../src/config/assault';
import { HEROES, SKILL_TUNING } from '../src/config/heroes';
import { huntSide } from '../src/config/hunt';
import { flurryHits, flurryPrey, KAEL } from '../src/config/kael';
import { rampageBeats } from '../src/heroes/dragonMoves';

/** Hình nhân trâu, không gây sát thương. */
const dummy = (x: number): EnemySpec[] => [{ name: 'Hình nhân', look: 'shadow', hpMult: 100_000, atkMult: 0, x, y: 450 }];
const comboStarts = (sim: BattleSim) => sim.log.filter((e) => e.type === 'action' && (e.action === 'combo' || e.action === 'dragonRampage'));

describe('Bách Liệt Quyền của Kael phải bấm mới dùng', () => {
  it('không bấm thì không bao giờ tự ra chiêu, chỉ đánh thường', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 60, drop: { x: 400, y: 450 }, enemies: dummy(460) });
    sim.run(20_000);
    expect(comboStarts(sim)).toHaveLength(0);
    expect(sim.log.some((e) => e.type === 'hit' && e.attacker === sim.hero.id)).toBe(true);
    expect(HEROES.kael.skills.find((s) => s.id === 'bachliet')!.kind).toBe('active');
  });

  it('có ngay từ cấp 1, đang hồi chiêu thì không bấm được', () => {
    const low = new BattleSim({ heroId: 'kael', level: 1, drop: { x: 400, y: 450 }, enemies: dummy(460) });
    expect(low.canCombo()).toEqual({ ok: false, reason: 'Đang hồi chiêu' });
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 400, y: 450 }, enemies: dummy(460) });
    expect(sim.canCombo().ok).toBe(false); // hồi chiêu đầu trận
    sim.run(SKILL_TUNING.bachliet.firstAt);
    expect(sim.requestCombo()).toBe(true);
    sim.run(100);
    expect(sim.hero.action?.kind).toBe('combo');
    expect(sim.requestCombo()).toBe(false);
    sim.run(3000);
    expect(sim.canCombo()).toEqual({ ok: false, reason: 'Đang hồi chiêu' });
  });

  /** Trận đã hồi xong chiêu 1, Kael đứng ở `x`, hình nhân ở `foeX`. */
  const ready = (x: number, foeX: number): BattleSim => {
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x, y: 450 }, enemies: dummy(foeX) });
    sim.run(SKILL_TUNING.bachliet.firstAt);
    Object.assign(sim.hero, { x, y: 450 });
    Object.assign(sim.enemies()[0], { x: foeX, y: 450 });
    return sim;
  };

  it('bấm lúc địch còn cách một quãng thì ra chiêu ngay, trượt tới rồi đấm đủ 13 cú', () => {
    const sim = ready(200, 560);
    expect(sim.requestCombo()).toBe(true);
    sim.run(20);
    expect(sim.hero.action?.kind).toBe('combo');
    sim.run(KAEL.flurry.slideMs + 10);
    expect(sim.enemies()[0].x - sim.hero.x).toBeLessThan(KAEL.flurry.human.stand + 20);
    sim.run(3000);
    expect(sim.maxComboHits).toBe(13);
  });

  it('đang lái tướng chạy đi chỗ khác mà bấm thì vẫn ra chiêu ngay', () => {
    const sim = ready(420, 560);
    sim.moveVec = { x: -1, y: 0 };
    sim.run(150);
    expect(sim.requestCombo()).toBe(true);
    sim.run(20);
    expect(sim.hero.action?.kind).toBe('combo');
  });

  it('địch xa quá tầm trượt thì giữ lệnh, chạy tới gần mới ra đòn', () => {
    const sim = ready(100, 720);
    expect(sim.requestCombo()).toBe(true);
    sim.run(50);
    expect(sim.comboQueued()).toBe(true);
    expect(comboStarts(sim)).toHaveLength(0);
    sim.run(SKILL_TUNING.bachliet.queueMs);
    expect(comboStarts(sim)).toHaveLength(1);
    expect(sim.comboQueued()).toBe(false);
  });

  it('lệnh đã bấm hết hạn nếu không tới gần kịp', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 100, y: 450 }, enemies: dummy(900) });
    sim.run(SKILL_TUNING.bachliet.firstAt);
    // Trói chân để không tới kịp.
    sim.hero.rootedUntil = sim.time + SKILL_TUNING.bachliet.queueMs + 500;
    expect(sim.requestCombo()).toBe(true);
    sim.run(SKILL_TUNING.bachliet.queueMs + 100);
    expect(sim.comboQueued()).toBe(false);
    sim.run(3000);
    expect(comboStarts(sim)).toHaveLength(0);
  });

  it('bật Tự chiêu thì AI bấm hộ như các chiêu khác', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 400, y: 450 }, enemies: dummy(460), autoSkill: true });
    sim.run(6000);
    expect(comboStarts(sim).length).toBeGreaterThanOrEqual(1);
  });
});

describe('Bách Liệt Quyền ở Bảo vệ thành', () => {
  const casts = (evs: DefenseEvent[]) => evs.filter((e) => e.type === 'heroSkill' && (e.kind === 'combo' || e.kind === 'rampage'));
  const collect = (sim: DefenseSim, ms: number, press: boolean): DefenseEvent[] => {
    const out: DefenseEvent[] = [];
    const end = sim.time + ms;
    while (sim.time < end && !sim.ended) {
      if (press) sim.requestCombo();
      sim.run(50);
      out.push(...sim.consumeEvents());
    }
    return out;
  };

  it('không bấm thì tướng Kael chỉ đánh thường', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, seed: 3, commander: { heroId: 'kael', level: 60 } });
    expect(s.isKaelCommander()).toBe(true);
    expect(casts(collect(s, 40_000, false))).toHaveLength(0);
  });

  it('bấm thì ra chiêu khi quái vào tầm', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, seed: 3, commander: { heroId: 'kael', level: 60 } });
    expect(casts(collect(s, 40_000, true)).length).toBeGreaterThanOrEqual(1);
  });

  it('tướng khác không dùng được nút này', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'wukong', level: 60 } });
    expect(s.canCombo().ok).toBe(false);
    expect(s.requestCombo()).toBe(false);
    expect(s.isKaelCommander()).toBe(false);
  });
});

/** Chủ game báo ngày 02/01/2027: đánh La Hầu thì chiêu 1 của rồng cứ đòi áp sát dù đang đánh giáp lá cà. Từ đó bấm là phải ra, không cần đứng sát. */
describe('chiêu 1 của Kael dạng rồng bấm là ra, đánh được từ xa', () => {
  /** Trận Săn boss, La Hầu đang đứng dưới đất, Kael là rồng và chiêu 1 đã hồi. */
  const hunt = (): AssaultSim => {
    const army = suggestArmy(civTroops('tamquoc').map((d) => d.kind), armySpace([25, 25]));
    const s = new AssaultSim({ ...huntSide('tamquoc', army), squad: [{ heroId: 'kael', level: 100 }], troopLevels: Array<number>(40).fill(villageTroopLevel(25)), autoSkill: false, seed: 2 });
    for (const ai = new AutoRaid(s); !ai.done; s.tick(10)) ai.tick();
    while (s.time < 40_000 && (s.hunt!.aloft || !s.canCombo().ok)) run(s, 50);
    return s;
  };
  /** Chạy từng bước, giữ Kael và boss sống, giữ Kael ở dạng rồng. */
  const run = (s: AssaultSim, ms: number): void => {
    for (let t = 0; t < ms; t += 10) {
      const c = s.commander!;
      c.hp = c.maxHp;
      if (s.hunt) s.hunt.unit.hp = s.hunt.unit.maxHp;
      Object.assign(s.cmdState!, { dragon: true, blood: 90, bloodAt: s.time });
      s.tick(10);
    }
  };
  const boss = (s: AssaultSim) => s.hunt!.unit;

  it.each([150, 420, 800])('đứng cách La Hầu %i px: bấm là ra chiêu, và trúng boss', (gap) => {
    const s = hunt(), c = s.commander!;
    Object.assign(c, { x: boss(s).x - gap, y: boss(s).y });
    expect(s.requestCombo()).toBe(true);
    s.events.length = 0;
    run(s, 20);
    expect(s.cmdState!.cast?.kind).toBe('rampage');
    run(s, SKILL_TUNING.cuonglong.finalAt + 20);
    const beats = new Set(s.events.filter((e) => e.type === 'hit' && e.attacker === c.id && e.target === boss(s).id).map((e) => e.t));
    expect(beats.size).toBeGreaterThanOrEqual(SKILL_TUNING.cuonglong.hits - 2);
  });

  it('đang lái Kael chạy ra xa mà bấm thì ra chiêu ngay', () => {
    const s = hunt(), c = s.commander!;
    s.commandMoveTo(c.x - 400, c.y);
    run(s, 200);
    expect(s.requestCombo()).toBe(true);
    run(s, 20);
    expect(s.cmdState!.cast?.kind).toBe('rampage');
  });

  it('đang dở cú đấm thứ tư mà bấm thì cắt ngang ra chiêu luôn', () => {
    const s = hunt();
    s.cmdState!.cooldowns.combo = s.time;
    for (let t = 0; t < 12_000 && s.cmdState!.cast?.kind !== 'upper'; t += 10) run(s, 10);
    expect(s.cmdState!.cast?.kind).toBe('upper');
    expect(s.requestCombo()).toBe(true);
    run(s, 20);
    expect(s.cmdState!.cast?.kind).toBe('rampage');
  });

  it('vừa bấm hóa rồng vừa bấm chiêu 1 thì hóa rồng trước, rồi ra chiêu của rồng chứ không ra chiêu hình người', () => {
    const s = hunt();
    Object.assign(s.cmdState!, { dragon: false, blood: 100, wake: true, cast: null });
    s.cmdState!.cooldowns.combo = s.time;
    s.commander!.impact = 0;
    expect(s.requestCombo()).toBe(true);
    const casts: string[] = [];
    s.events.length = 0;
    for (let t = 0; t < SKILL_TUNING.longhoa.castTime + 60; t += 10) {
      s.commander!.hp = s.commander!.maxHp;
      s.tick(10);
    }
    for (const e of s.events) if (e.type === 'heroSkill') casts.push(e.kind);
    expect(casts).toEqual(['transform', 'rampage']);
  });

  const g = { flat: 1, bulk: () => 0 };
  const by = { x: 0, y: 0, facing: 1 as const };
  const spot = (x: number, y = 0) => ({ x, y });

  it('kẻ bị nhắm và kẻ đứng sát ăn đủ, kẻ chỉ nằm trên đường bay ăn một nửa, kẻ đứng lệch không trúng', () => {
    const [close, path, prey, aside, far] = [spot(-60), spot(200, 30), spot(380), spot(200, 200), spot(600)];
    const hits = flurryHits(by, prey, [close, path, prey, aside, far], (e) => Math.abs(e.x) < 100, g);
    expect(hits).toEqual([{ foe: close, share: 1 }, { foe: path, share: KAEL.flurry.dragon.spill }, { foe: prey, share: 1 }]);
  });

  it('bám một kẻ tới khi nó gục hoặc ra khỏi tầm, rồi chuyển sang kẻ gần nhất, công trình xếp sau cùng', () => {
    const [near, held, wall] = [spot(120), spot(300), { x: 60, y: 0, struct: true }];
    expect(flurryPrey(by, held, [near, held, wall], g)).toBe(held);
    expect(flurryPrey(by, held, [near, wall], g)).toBe(near);
    held.x = KAEL.flurry.dragon.reach + 50;
    expect(flurryPrey(by, held, [near, held, wall], g)).toBe(near);
    expect(flurryPrey(by, undefined, [held, wall], g)).toBe(wall);
  });

  it('Kael làm Phó tướng theo cùng một luật, nắm đấm bay đi trước từng nhịp trúng', () => {
    const kit = subKitFor({ heroId: 'kael', level: 100, dragon: true, blood: 90 }, 1000).find((s) => s.skillId === 'cuonglong')!;
    const foe = (x: number, y = 0) => ({ x, y, alive: true, hp: 1000, maxHp: 1000 });
    const foes = [foe(380), foe(250, 20), foe(250, 300)];
    const hits = kitHits(kit, { blood: 90 }, by, foes[0], foes, 0, { field: true });
    expect(hits.map((h) => foes.indexOf(h.foe))).toEqual([0, 1]);
    expect(hits[1].mult / hits[0].mult).toBeCloseTo(KAEL.flurry.dragon.spill);
    expect(launchTimes(kit)).toEqual(rampageBeats().map((b) => b.at - KAEL.flurry.dragon.flyMs));
  });
});
