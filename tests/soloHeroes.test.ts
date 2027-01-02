/**
 * Tướng tự đánh (Phó tướng ở mọi sân, tướng địch trên sân làng) mạnh ngang lúc làm thống lĩnh.
 * Chủ game chốt ngày 01/01/2027: không nén sức tướng theo vai. Đổi số liệu chiêu hay nội tại thì bài này báo vai nào bị lệch.
 */
import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import type { FieldSpec } from '../src/battle/assault/field';
import { sandboxField, stageField } from '../src/battle/assault/fieldSides';
import type { AllyVisualEvent } from '../src/battle/arena/types';
import { BattleSim, type EnemySpec } from '../src/battle/BattleSim';
import { stunByGuard } from '../src/battle/defense/guards';
import { ALLY_KIT, beatPrey, kitHits, launchTimes, lingerPrey, pickSkill, subKitFor, type AllyKitSkill } from '../src/config/allyKit';
import { isBossId } from '../src/config/bosses';
import { addWard, wardLeft } from '../src/config/counters';
import { BOSS_HP_PER_MATE, bossTeamHp } from '../src/config/enemyBuff';
import { FIELD, fieldAngle, sandboxFoe, spotTile } from '../src/config/field';
import { FOREST_UNITS, type ForestUnitId } from '../src/config/forest';
import { freshSolo } from '../src/config/giant';
import { HEROES, type HeroId } from '../src/config/heroes';
import { huntSide } from '../src/config/hunt';
import { soloCut, soloFromLead, soloRise, soloSwing, soloTick, soloToLead, type SoloBody, type SoloFoe, type SoloForm, type SoloWorld } from '../src/config/soloTraits';
import { computeTeamSynergy } from '../src/config/teamSynergy';
import { WUKONG_TUNING } from '../src/config/wukong';

const ALL = Object.keys(HEROES) as HeroId[];
const A = fieldAngle(false);
type Role = 'lead' | 'sub';
/** Người đi cùng đứng ngoài, không đánh: hai vai cùng một đội thì thưởng đội hình mới bằng nhau. */
const mateOf = (id: HeroId): HeroId => (id === 'chucuoi' ? 'lubu' : 'chucuoi');

// ------------------------------------------------------------ hai sân tập có bia đứng yên

const dummies = (n: number): FieldSpec => ({
  angle: A,
  level: 1,
  timeMs: 600_000,
  waves: [{ beasts: Array.from({ length: n }, (_, i) => ({ id: 'shadowBrute' as const, hp: 1e9, atk: 0, def: 10, along: 4 + (i % 2) * 1.1, across: (i - (n - 1) / 2) * 0.9 })) }],
});

function field(squad: { heroId: HeroId; level: number }[], spots: { along: number; across: number }[], spec: FieldSpec, o: { auto?: boolean; seed?: number; full?: boolean } = {}): AssaultSim {
  const sim = new AssaultSim({
    role: 'hold',
    field: spec,
    plan: { civ: null, name: '', level: 1, buildings: [] },
    army: {},
    loot: { gold: 0, wood: 0, stone: 0 },
    keeperFullKit: o.full ?? true,
    seed: o.seed ?? 3,
    autoSkill: o.auto ?? false,
    troopLevels: Array<number>(40).fill(1),
    squad,
    posts: squad.map((h, i) => ({ heroId: h.heroId, ...spotTile(A, spots[i]) })),
    garrison: { level: 1, posts: [] },
  });
  sim.begin();
  return sim;
}

/** Sát thương mỗi giây của `id` lên bia trên sân làng. */
function fieldDps(role: Role, id: HeroId, level: number, n: number, secs: number): number {
  const me = { heroId: id, level };
  const mate = { heroId: mateOf(id), level };
  const [near, far] = [{ along: -1, across: 0 }, { along: -8, across: 6 }];
  const lead = role === 'lead';
  const sim = field(lead ? [me, mate] : [mate, me], lead ? [near, far] : [far, near], dummies(n), { auto: lead });
  if (lead) {
    sim.autoSub = false;
    for (const a of sim.allyHeroes) Object.assign(a, { atk: 0, moveSpeed: 0, nextAttack: Infinity });
  } else Object.assign(sim.commander!, { atk: 0, speed: 0, next: Infinity });
  const foes = sim.units.filter((u) => u.side === 'enemy' && u.beast);
  const home = foes.map((u) => ({ x: u.x, y: u.y }));
  for (let t = 0; t < secs * 100; t++) {
    foes.forEach((u, i) => Object.assign(u, home[i]));
    if (lead) sim.requestWake();
    sim.tick(10);
    sim.events.length = sim.raidQueue.length = sim.allyQueue.length = 0;
  }
  return foes.reduce((sum, u) => sum + u.maxHp - u.hp, 0) / secs;
}

/** Sát thương mỗi giây của `id` lên bia ở Đấu trường. */
function arenaDps(role: Role, id: HeroId, level: number, n: number, secs: number): number {
  const lead = role === 'lead';
  const sim = new BattleSim({ heroId: lead ? id : mateOf(id), level, allies: [{ heroId: lead ? mateOf(id) : id, level }], drop: { x: 500, y: 470 }, seed: 3, timeLimit: 10_000_000 });
  sim.setAutoSkill(lead);
  sim.advance(250);
  for (const u of sim.units) if (u.team !== 'hero') u.alive = false;
  const home = Array.from({ length: n }, (_, i) => ({ x: 760 + (i % 2) * 75, y: 465 + (i - (n - 1) / 2) * 26 }));
  const foes = home.map((p) => sim.addUnit({ team: 'enemy', name: 'bia', look: 'shadowBrute', ...p, hp: 1e9, atk: 0, def: 10, range: 1, moveSpeed: 0, attackInterval: 1e9, level }));
  for (const u of foes) u.nextAttack = Infinity;
  const idle = lead ? sim.allyHeroes[0] : sim.player.hero;
  Object.assign(idle, { atk: 0, moveSpeed: 0, nextAttack: Infinity, x: 80, y: 340 });
  if (lead) sim.allyHeroes[0].nextAssist = Infinity;
  else Object.assign(sim.allyHeroes[0], { x: 500, y: 470 });
  for (let t = 0; t < secs * 50; t++) {
    foes.forEach((u, i) => Object.assign(u, home[i]));
    if (lead) sim.requestWake();
    sim.run(20);
    sim.log.length = 0;
    sim.consumeAllyEvents();
  }
  return foes.reduce((sum, u) => sum + u.maxHp - u.hp, 0) / secs;
}

describe('làm Phó tướng cũng mạnh như làm thống lĩnh', () => {
  it.each(ALL)('%s: sát thương hai vai bằng nhau trên sân làng', (id) => {
    const k = fieldDps('sub', id, 100, 1, 50) / fieldDps('lead', id, 100, 1, 50);
    expect(k).toBeGreaterThan(0.85);
    expect(k).toBeLessThan(1.18);
  });

  it.each(ALL)('%s: sát thương hai vai bằng nhau ở Đấu trường', (id) => {
    const k = arenaDps('sub', id, 100, 1, 50) / arenaDps('lead', id, 100, 1, 50);
    expect(k).toBeGreaterThan(0.82);
    expect(k).toBeLessThan(1.2);
  });
});

// ------------------------------------------------------------ luật của bộ chiêu, không cần trận đấu

const body = (o: Partial<SoloBody> = {}): SoloBody => ({ x: 0, y: 0, facing: 1, hp: 1000, maxHp: 1000, level: 100, ...o });
const foe = (x: number, y = 0): SoloFoe => ({ x, y, alive: true, hp: 1000, maxHp: 1000 });
const world = (o: Partial<SoloWorld> = {}): SoloWorld => ({ now: 1000, field: true, moon: false, cds: [0, 0, 0, 0, 0], near: () => 0, mendWeakest: () => undefined, ...o });
const form = (heroId: HeroId): SoloForm => ({ heroId, solo: freshSolo() });
const skill = (o: Partial<AllyKitSkill>): AllyKitSkill => ({ slot: 1, skillId: 'thu', cooldownMs: 1000, range: 300, shape: 'circle', radius: 100, atTarget: true, mult: 1, castMs: 500, impactMs: 200, ...o });
const struck = (sk: AllyKitSkill, foes: SoloFoe[], onField: boolean) => kitHits(sk, form('lubu'), body(), foes[0], foes, 0, { field: onField }).map((h) => foes.indexOf(h.foe));

describe('luật của bộ chiêu tự đánh', () => {
  it('chiêu chỉ trúng một người ở Đấu trường thì trên sân làng vẫn trúng cả vùng', () => {
    const foes = [foe(80), foe(110), foe(140)];
    expect(struck(skill({ solo: true }), foes, false)).toEqual([0]);
    expect(struck(skill({ solo: true }), foes, true)).toEqual([0, 1, 2]);
  });

  it('người đứng lệch hàng né được chiêu đánh theo hàng, chỉ ở Đấu trường', () => {
    const foes = [foe(80), foe(90, 40)];
    expect(struck(skill({ row: 30 }), foes, false)).toEqual([0]);
    expect(struck(skill({ row: 30 }), foes, true)).toEqual([0, 1]);
  });

  it('trúng càng đông càng đau: Đấu trường tính từ người thứ hai, sân làng tính từ người đầu', () => {
    const two = [foe(80), foe(100)];
    const mult = (onField: boolean) => kitHits(skill({ crowdBonus: 0.1, crowdMax: 5 }), form('kael'), body(), two[0], two, 0, { field: onField })[0].mult;
    expect(mult(false)).toBeCloseTo(1.1);
    expect(mult(true)).toBeCloseTo(1.2);
  });

  it('nắm đấm trời của Diệp Phàm bay đi trước lúc trúng, mỗi nắm một người', () => {
    const fists = subKitFor({ heroId: 'diepham', level: 100, solo: { ...freshSolo(), saintUntil: 9000 } }, 1000).find((s) => s.skillId === 'quyenlam')!;
    const fly = launchTimes(fists);
    expect(fly).toHaveLength(fists.hits!);
    expect(fly[0]).toBe(fists.impactMs - fists.flyMs!);
    expect(fly[1] - fly[0]).toBe(fists.hitGapMs);
    const foes = [foe(200), foe(60), foe(120)];
    expect([0, 1, 2, 3].map((i) => foes.indexOf(beatPrey(fists, body(), foes[0], foes, i, { field: true })))).toEqual([1, 2, 0, 1]);
    expect(launchTimes(skill({}))).toEqual([]);
  });

  it('bảy ngôi sao của Gia Cát Lượng lần lượt rơi vào từng người, chỉ nhắm người còn sống', () => {
    const star = ALLY_KIT.giacatluong.find((s) => s.skillId === 'thattinh')!.after!;
    const foes = [foe(60), foe(120), foe(180)];
    const order = () => [0, 1, 2, 3].map((i) => foes.indexOf(lingerPrey(star, body(), foes, i, { field: true })!));
    expect(order()).toEqual([0, 1, 2, 0]);
    foes[1].alive = false;
    expect(order()).toEqual([0, 2, 0, 2]);
  });

  it('Phân Thân tốn năng lượng của Đại Náo: chưa đủ thì không gọi, gần đủ Đại Náo thì để dành', () => {
    const kit = subKitFor({ heroId: 'wukong', level: 100 }).filter((s) => s.slot >= 3);
    const pick = (waitMs: number) => pickSkill(kit, form('wukong'), [0, 0, 0, 0, 1000 + waitMs], { hp: 1, maxHp: 1 }, 50, 1000, () => 1, () => true)?.skillId;
    // Cứ 500 ms hồi chiêu ứng với một điểm năng lượng.
    expect(pick(55 * 500)).toBeUndefined();
    expect(pick(30 * 500)).toBe('phanthan');
    expect(pick(10 * 500)).toBeUndefined();
    expect(pick(0)).toBe('dainao');
  });
});

describe('nội tại đi theo tướng ở mọi vai', () => {
  it('yếu máu thì khiên tự bật, hết thời gian hồi mới bật lại', () => {
    const f = form('lubu');
    const u = body({ hp: 300 });
    expect(soloTick(f, u, world()).map((a) => a.do)).toContain('shield');
    const ward = wardLeft(u, 1000);
    expect(ward).toBeGreaterThan(0);
    u.wardHp = 0;
    expect(soloTick(f, u, world({ now: 2000 }))).toEqual([]);
    const again = f.solo!.guardAt;
    expect(soloTick(f, u, world({ now: again })).map((a) => a.do)).toContain('shield');
    expect(wardLeft(u, again)).toBeCloseTo(ward);
  });

  it('còn khoẻ hoặc đang hóa rồng thì khiên không bật', () => {
    expect(soloTick(form('lubu'), body(), world())).toEqual([]);
    expect(soloTick({ ...form('kael'), dragon: true }, body({ hp: 100 }), world())).toEqual([]);
  });

  it('Diệp Phàm đứng dậy đúng một lần mỗi trận, Gia Cát Lượng đứng dậy bằng đèn', () => {
    const phi = form('diepham');
    expect(soloRise(phi, body({ hp: 0 }), world())).toBeGreaterThan(0);
    expect(soloRise(phi, body({ hp: 0 }), world())).toBe(0);
    const luong = form('giacatluong');
    expect(soloRise(luong, body({ hp: 0 }), world())).toBe(0);
    luong.solo!.lamps = 2;
    expect(soloRise(luong, body({ hp: 0 }), world())).toBeGreaterThan(0);
    expect(luong.solo!.lamps).toBe(1);
  });

  it('Thánh Thể: cú đánh thường quét thêm một đợt sóng lên cả hàng trước mặt', () => {
    const f = form('diepham');
    const foes = [foe(60), foe(160), foe(-80)];
    expect(soloSwing(f, body(), 1, foes[0], foes, world())).toHaveLength(1);
    f.solo!.saintUntil = 5000;
    expect(soloSwing(f, body(), 1, foes[0], foes, world()).map((h) => foes.indexOf(h.foe))).toEqual([0, 1]);
  });

  it('đổi vai giữa trận: tầng nội tại, khiên, hồi khiên và lượt đứng dậy đi theo tướng', () => {
    const lead = { passiveStacks: 0, killStacks: 4, pearl: 0, reviveUsed: true, saint: false, energy: 30, shield: 120, shieldUntil: 4000, cooldowns: { shield: 9000 } };
    const sub: { solo?: ReturnType<typeof freshSolo>; wardHp?: number; wardUntil?: number } = {};
    sub.solo = soloFromLead('lubu', lead, {}, sub, 1000);
    expect(sub.solo).toMatchObject({ stacks: 4, guardAt: 9000, risen: true });
    expect(wardLeft(sub, 1000)).toBe(120);
    expect(lead.shield).toBe(0);
    const next = { passiveStacks: 0, killStacks: 0, pearl: 0, reviveUsed: false, saint: false, energy: 0, shield: 0, shieldUntil: 0, cooldowns: { shield: 0 } };
    soloToLead('lubu', sub, next, 1500);
    expect(next).toMatchObject({ killStacks: 4, reviveUsed: true, shield: 120, shieldUntil: 4000, cooldowns: { shield: 9000 } });
  });

  it('Ngưu Ma Vương càng bị vây càng ít mất máu', () => {
    const f = form('nguumavuong');
    const alone = soloCut(f, body(), world());
    const ringed = soloCut(f, body(), world({ near: () => 4 }));
    expect(alone).toBe(1);
    expect(ringed).toBeLessThan(0.9);
  });

  it('khiên chồng lên nhau thì giữ cái dày hơn', () => {
    const u = body();
    addWard(u, 200, 5000, 1000);
    addWard(u, 80, 6000, 1000);
    expect(wardLeft(u, 1000)).toBe(200);
  });
});

// ------------------------------------------------------------ trong trận

/** Cho Phó tướng tung đúng chiêu `want` ngay, các ô khác chưa hồi. */
function force(a: { skillCd?: number[]; nextAssist: number }, slot: number, now: number): void {
  a.nextAssist = 0;
  for (let i = 1; i <= 4; i++) a.skillCd![i] = i === slot ? 0 : now + 60_000;
}
const cues = (log: AllyVisualEvent[], kind: string) => log.filter((e) => e.type === 'cue' && e.cue === kind).length;

describe('chiêu của Phó tướng hiện đủ từng nhịp ở cả hai sân', () => {
  const rooms: [string, (id: HeroId) => { sim: AssaultSim | BattleSim; step: () => AllyVisualEvent[] }][] = [
    ['sân làng', (id) => {
      const sim = field([{ heroId: 'kael', level: 100 }, { heroId: id, level: 100 }], [{ along: -8, across: 6 }, { along: -1, across: 0 }], dummies(3));
      return { sim, step: () => { sim.tick(10); return sim.consumeAllyEvents(); } };
    }],
    ['Đấu trường', (id) => {
      const sim = new BattleSim({ heroId: 'kael', level: 100, allies: [{ heroId: id, level: 100 }], drop: { x: 560, y: 470 }, seed: 3, timeLimit: 10_000_000 });
      sim.advance(250);
      return { sim, step: () => { for (const u of sim.units) if (u.team === 'enemy') Object.assign(u, { hp: u.maxHp, atk: 1 }); sim.run(20); return sim.consumeAllyEvents(); } };
    }],
  ];

  it.each(rooms)('%s: trận đồ, bảy ngọn đèn và bảy ngôi sao của Gia Cát Lượng', (_name, open) => {
    const { sim, step } = open('giacatluong');
    const a = sim.allyHeroes[0];
    const log: AllyVisualEvent[] = [];
    for (let i = 0; i < 1200 && !cues(log, 'trap'); i++) {
      if (!a.castSkill || a.castSkill.skillId !== 'battran') force(a, 2, sim.time);
      log.push(...step());
    }
    expect(cues(log, 'trap')).toBe(1);
    for (let i = 0; i < 1200 && !cues(log, 'lamps'); i++) {
      if (!a.castSkill || a.castSkill.skillId !== 'thattinh') force(a, 3, sim.time);
      log.push(...step());
    }
    const from = sim.time;
    while (sim.time < from + 12_000) {
      a.nextAssist = Infinity;
      log.push(...step());
    }
    expect(cues(log, 'lamps')).toBe(1);
    expect(cues(log, 'lampOut')).toBe(7);
    expect(cues(log, 'star')).toBe(7);
  });

  it.each(rooms)('%s: mỗi nắm đấm trời của Diệp Phàm bay vào một người thật', (_name, open) => {
    const { sim, step } = open('diepham');
    const a = sim.allyHeroes[0];
    a.solo = { ...freshSolo(), saintUntil: sim.time + 30_000 };
    const log: AllyVisualEvent[] = [];
    for (let i = 0; i < 1500 && !cues(log, 'fist'); i++) {
      if (!a.castSkill) force(a, 2, sim.time);
      log.push(...step());
    }
    const from = sim.time;
    while (sim.time < from + 2500) {
      a.nextAssist = Infinity;
      log.push(...step());
    }
    const fists = subKitFor(a, sim.time).find((s) => s.skillId === 'quyenlam')!;
    expect(cues(log, 'fist')).toBe(fists.hits);
  });
});

describe('phân thân của Ngộ Không', () => {
  it('Phó tướng gọi thì phân thân là của Phó tướng, đứng vây quanh địch chứ không chồng lên nhau, hết giờ thì tan', () => {
    const sim = field([{ heroId: 'kael', level: 100 }, { heroId: 'wukong', level: 100 }], [{ along: -8, across: 6 }, { along: -1, across: 0 }], dummies(1));
    const a = sim.allyHeroes[0];
    for (let i = 0; i < 1500 && !sim.clones.length; i++) {
      a.nextAssist = 0;
      a.skillCd = [0, sim.time + 9000, sim.time + 9000, 0, sim.time + 15_000];
      sim.tick(10);
    }
    expect(sim.clones.length).toBeGreaterThan(3);
    expect(sim.clones.every((c) => c.ownerId === a.id)).toBe(true);
    a.nextAssist = Infinity;
    for (let i = 0; i < 250; i++) sim.tick(10);
    const gaps = sim.clones.flatMap((p, i) => sim.clones.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
    expect(Math.min(...gaps)).toBeGreaterThan(30);
    for (let i = 0; i < WUKONG_TUNING.phanthan.life / 10; i++) sim.tick(10);
    expect(sim.clones).toHaveLength(0);
  });

  it('tướng địch gọi thì phân thân đánh bên mình', () => {
    const spec: FieldSpec = { angle: A, level: 100, timeMs: 600_000, waves: [{ heroes: [{ heroId: 'wukong', level: 100, hp: 50, atk: 0.01, along: 3, across: 0 }] }] };
    const sim = field([{ heroId: 'lubu', level: 100 }], [{ along: -2, across: 0 }], spec);
    const g = sim.units.find((u) => u.guard)!;
    for (let i = 0; i < 1500 && !sim.foeClones.length; i++) {
      g.guard!.nextAssist = 0;
      g.guard!.cd = [0, sim.time + 9000, sim.time + 9000, 0, sim.time + 15_000];
      sim.tick(10);
    }
    expect(sim.foeClones.length).toBeGreaterThan(3);
    expect(sim.clones).toHaveLength(0);
    const hp = sim.commander!.hp;
    for (let i = 0; i < 300; i++) {
      g.guard!.nextAssist = Infinity;
      g.next = Infinity;
      sim.tick(10);
    }
    expect(sim.commander!.hp).toBeLessThan(hp);
  });
});

const beast = (unit: ForestUnitId, x: number): EnemySpec => {
  const d = FOREST_UNITS[unit];
  return { name: d.name, look: unit, forest: unit, hpMult: d.hpMult, atkMult: d.atkMult, x, y: 470 };
};

describe('boss trâu hơn theo số Phó tướng', () => {
  it('đi một mình thì giữ nguyên, mỗi người đi cùng thêm 14%, tối đa bốn người', () => {
    expect(bossTeamHp(0)).toBe(1);
    expect(bossTeamHp(2)).toBeCloseTo(1 + 2 * BOSS_HP_PER_MATE);
    expect(bossTeamHp(9)).toBe(bossTeamHp(4));
  });

  it('Đấu trường: chỉ boss được cộng máu, lính đi cùng thì không', () => {
    const hp = (allies: HeroId[]) => {
      const s = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 420, y: 470 }, enemies: [beast('treantBoss', 760), beast('wolf', 900)], allies: allies.map((heroId) => ({ heroId, level: 100 })), seed: 1 });
      return s.units.filter((u) => u.team === 'enemy').map((u) => u.maxHp);
    };
    const [solo, trio] = [hp([]), hp(['lubu', 'hangnga'])];
    expect(trio[0] / solo[0]).toBeCloseTo(bossTeamHp(2), 2);
    expect(trio[1]).toBe(solo[1]);
  });
});

describe('boss trên sân làng', () => {
  it('ải có boss: boss thêm máu theo số Phó tướng ra sân, quái đi cùng thì không', () => {
    const team = (ids: HeroId[]) => {
      const sim = field(ids.map((heroId) => ({ heroId, level: 60 })), ids.map((_, i) => ({ along: -5, across: i * 2 - 2 })), stageField(30, ids[0], A));
      return sim.units.filter((u) => u.beast).map((u) => ({ id: u.beast!, hp: u.maxHp }));
    };
    const [solo, trio] = [team(['lubu']), team(['lubu', 'hangnga', 'nhaiti'])];
    expect(trio).toHaveLength(solo.length);
    expect(solo.some((u) => isBossId(u.id))).toBe(true);
    solo.forEach((u, i) => expect(trio[i].hp / u.hp, u.id).toBeCloseTo(isBossId(u.id) ? 1 + 2 * FIELD.bossPerMate : 1, 2));
  });

  it('Săn boss: La Hầu thêm máu theo số Phó tướng', () => {
    const hp = (ids: HeroId[]) => new AssaultSim({ ...huntSide('tamquoc', {}), squad: ids.map((heroId) => ({ heroId, level: 100 })), troopLevels: [], seed: 1 }).hunt!.unit.maxHp;
    expect(hp(['kael', 'lubu', 'hangnga', 'nhaiti', 'vanlong']) / hp(['kael'])).toBeCloseTo(bossTeamHp(4), 2);
  });
});

describe('Thử trận công bằng', () => {
  it('chiêu của tướng đỏ làm choáng được Phó tướng xanh, như Phó tướng xanh làm choáng quân đỏ. Tướng thống lĩnh không bị', () => {
    const spec: FieldSpec = { angle: A, level: 100, timeMs: 600_000, waves: [{ heroes: [{ heroId: 'nguumavuong', level: 100, hp: 50, atk: 0.01, along: 3, across: 0 }] }] };
    for (const full of [true, false]) {
      const sim = field([{ heroId: 'lubu', level: 100 }, { heroId: 'kael', level: 100 }], [{ along: -3, across: 0 }, { along: -3, across: 3 }], spec, { full });
      stunByGuard(sim, sim.allyHeroes[0], 1000);
      stunByGuard(sim, sim.commander!, 1000);
      expect((sim.allyHeroes[0].stunnedUntil ?? 0) > sim.time).toBe(full);
      expect(sim.commander!.stunnedUntil).toBeLessThanOrEqual(sim.time);
    }
  });

  it('tướng phe đỏ được cộng đủ máu, công và giáp của đội hình như phe xanh', () => {
    const heroes = (['lubu', 'hangnga', 'nhaiti'] as HeroId[]).map((heroId, i) => ({ heroId, along: 4, across: i * 2 }));
    const own = { level: () => 45, troopLevels: [], troopPower: 1 };
    const spec = sandboxField({ ally: { heroes: [], troops: [] }, enemy: { heroes, troops: [] } }, own, A);
    const syn = computeTeamSynergy(heroes.map((h) => ({ heroId: h.heroId, level: 45 })));
    expect(syn.defBonusPct).toBeGreaterThan(0);
    for (const h of spec.waves[0].heroes!) expect(h).toMatchObject({ hp: 1 + syn.hpBonusPct / 100, atk: 1 + syn.atkBonusPct / 100, def: 1 + syn.defBonusPct / 100 });
  });

  it('tướng phe đỏ chỉ được bù sức từ cấp 55, tối đa 7% ở cấp 65', () => {
    expect(sandboxFoe(30)).toBe(1);
    expect(sandboxFoe(60)).toBe(1);
    expect(sandboxFoe(63)).toBeCloseTo(1.07);
    expect(sandboxFoe(100)).toBeCloseTo(1.07);
  });
});
