import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { fielded, type FieldSpec } from '../src/battle/assault/field';
import { toTile } from '../src/battle/assault/grid';
import { conquerField, floorField, sandboxField, stageField } from '../src/battle/assault/fieldSides';
import { civTroops, troopStats } from '../src/config/army';
import { raidTraits } from '../src/config/assault';
import { adventureStage } from '../src/config/campaign';
import { armyOf, cleanLayout, FIELD, fieldAngle, fieldFormation, fieldSpace, HORDE, layoutSpace, mirror, SANDBOX, sideAt, spotTile, tileSpot, type FieldLayout } from '../src/config/field';
import { HEROES, heroStats, type HeroId } from '../src/config/heroes';
import { buildTerritoryMap, tileWaves } from '../src/config/territory';
import { towerLevel } from '../src/config/tower';
import { suggestGuard } from '../src/systems/garrison';

const ANGLES = [fieldAngle(false), fieldAngle(true)];
const LEVELS = Array<number>(40).fill(10);
const EMPTY: FieldLayout = { heroes: [], troops: [] };
const kindsOf = (id: HeroId) => civTroops(HEROES[id].civ).map((d) => d.kind);

function fight(spec: FieldSpec, l: FieldLayout, level = 30, seed = 1): AssaultSim {
  const at = (s: { along: number; across: number }) => spotTile(spec.angle, s);
  // Đội không có tướng vẫn cần một người đứng tên, như cảnh trận làm: `noHero` cất người đó đi.
  const heroes = l.heroes.length ? l.heroes : [{ heroId: 'kael' as HeroId, along: -5, across: 0 }];
  return new AssaultSim({
    role: 'hold',
    field: spec,
    plan: { civ: null, name: '', level: 1, buildings: [] },
    army: {},
    loot: { gold: 0, wood: 0, stone: 0 },
    seed,
    autoSkill: true,
    troopLevels: LEVELS,
    squad: heroes.map((h) => ({ heroId: h.heroId, level })),
    posts: heroes.map((h) => ({ heroId: h.heroId, ...at(h) })),
    garrison: { level: 1, levels: LEVELS, posts: l.troops.map((t) => ({ kind: t.kind, ...at(t) })) },
  });
}

function toEnd(sim: AssaultSim): AssaultSim {
  sim.begin();
  for (let i = 0; !sim.ended && i < 60_000; i++) sim.tick(10);
  expect(sim.ended).toBe(true);
  return sim;
}

const sandbox = (ally: FieldLayout, enemy: FieldLayout, level = 30) => sandboxField({ ally, enemy }, { level: () => level, troopLevels: LEVELS, troopPower: 1 }, ANGLES[0]);

describe('sân trống: chỗ đứng', () => {
  it('đổi qua lại giữa trục của trận và ô lưới không lệch, ở cả màn ngang và màn dọc', () => {
    for (const a of ANGLES) {
      const s = tileSpot(a, spotTile(a, { along: -6.5, across: 3 }));
      expect(s.along).toBeCloseTo(-6.5);
      expect(s.across).toBeCloseTo(3);
    }
  });

  it('địch ở bên phải trên màn ngang và ở phía trên trên màn dọc', () => {
    // Lưới xiên 45 độ: trục ngang của màn hình là x − y, trục dọc là x + y.
    const from = (a: number) => {
      const p = spotTile(a, { along: 6, across: 0 });
      const o = spotTile(a, { along: 0, across: 0 });
      return { right: p.x - o.x - (p.y - o.y), down: p.x - o.x + (p.y - o.y) };
    };
    expect(from(ANGLES[0]).right).toBeGreaterThan(5);
    expect(from(ANGLES[0]).down).toBeCloseTo(0);
    expect(from(ANGLES[1]).down).toBeLessThan(-5);
    expect(from(ANGLES[1]).right).toBeCloseTo(0);
  });

  it('giữa sân và ngoài rìa không thuộc phe nào', () => {
    expect(sideAt({ along: 0, across: 0 })).toBeNull();
    expect(sideAt({ along: -(FIELD.gap + 1), across: 0 })).toBe('ally');
    expect(sideAt({ along: FIELD.gap + 1, across: 0 })).toBe('enemy');
    expect(sideAt({ along: -5, across: FIELD.half + 1 })).toBeNull();
    expect(sideAt({ along: -(FIELD.gap + FIELD.depth + 1), across: 0 })).toBeNull();
  });

  it('đội hình xếp sẵn đủ người và nằm gọn trong vùng của mình, từ đội nhỏ tới đội đầy chỗ', () => {
    const team: HeroId[] = ['lubu', 'vanlong', 'wukong', 'chucuoi', 'kael'];
    for (const id of team) {
      for (const space of [6, 20, SANDBOX.space]) {
        const army = suggestGuard(kindsOf(id), space);
        const l = fieldFormation(team, army);
        expect(armyOf(l)).toEqual(army);
        expect(l.heroes.map((h) => h.heroId).sort()).toEqual([...team].sort());
        for (const s of [...l.heroes, ...l.troops]) expect(sideAt(s), JSON.stringify(s)).toBe('ally');
      }
    }
  });

  it('chỗ quân tăng theo sức chứa và có mức chặn hai đầu', () => {
    expect(fieldSpace(0)).toBe(6);
    expect(fieldSpace(60)).toBe(14);
    expect(fieldSpace(999)).toBe(20);
  });
});

describe('đội hình đã nhớ', () => {
  const kinds = kindsOf('lubu');
  const own: HeroId[] = ['lubu', 'vanlong'];

  it('bỏ tướng chưa có, tướng trùng, lính lạ và chỗ đứng sai bên', () => {
    const l = cleanLayout(
      {
        heroes: [
          { heroId: 'lubu', along: -5, across: 0 },
          { heroId: 'lubu', along: -6, across: 0 },
          { heroId: 'wukong', along: -5, across: 2 },
          { heroId: 'vanlong', along: 5, across: 2 },
          null,
        ],
        troops: [
          { kind: kinds[0], along: -5, across: 3 },
          { kind: 999, along: -5, across: 3 },
          { kind: kinds[0], along: Number.NaN, across: 3 },
          { kind: kinds[0], along: 0, across: 0 },
        ],
      },
      'ally',
      own,
      kinds,
      20,
    )!;
    expect(l.heroes.map((h) => h.heroId)).toEqual(['lubu']);
    expect(l.troops).toHaveLength(1);
  });

  it('không cho vượt chỗ quân và số tướng; dữ liệu hỏng thì trả null', () => {
    const troops = Array.from({ length: 50 }, () => ({ kind: kinds[0], along: -5, across: 0 }));
    const l = cleanLayout({ heroes: own.map((heroId) => ({ heroId, along: -5, across: 0 })), troops }, 'ally', own, kinds, 10, 1)!;
    expect(layoutSpace(l)).toBeLessThanOrEqual(10);
    expect(layoutSpace(l)).toBeGreaterThan(10 - raidTraits(kinds[0]).space);
    expect(l.heroes).toHaveLength(1);
    for (const bad of [null, 3, 'x', {}, { heroes: [] }, { heroes: 1, troops: [] }]) expect(cleanLayout(bad, 'ally', own, kinds, 10)).toBeNull();
  });
});

describe('trận trực diện', () => {
  const trio: HeroId[] = ['wukong', 'vanlong', 'lubu'];
  const squad = fieldFormation(trio, suggestGuard(kindsOf('wukong'), 9));

  it('trên sân không có công trình, và hai bên cùng tiến về phía nhau', () => {
    const sim = fight(stageField(8, 'wukong', ANGLES[0]), squad);
    expect(sim.buildings).toHaveLength(0);
    const along = (side: 'ally' | 'enemy') => {
      const all = fielded(sim, side);
      return all.reduce((s, u) => s + Math.abs(tileSpot(ANGLES[0], toTile(u.x, u.y)).along), 0) / all.length;
    };
    const before = [along('ally'), along('enemy')];
    sim.begin();
    for (let i = 0; i < 100; i++) sim.tick(10);
    expect(along('ally')).toBeLessThan(before[0]);
    expect(along('enemy')).toBeLessThan(before[1]);
  });

  it('chưa bấm Bắt đầu thì không ai đi, đồng hồ đứng yên', () => {
    const sim = fight(stageField(3, 'wukong', ANGLES[0]), squad);
    const spots = () => fielded(sim, 'enemy').map((u) => ({ x: u.x, y: u.y }));
    const before = spots();
    for (let i = 0; i < 200; i++) sim.advance(16);
    expect(spots()).toEqual(before);
    sim.begin();
    for (let i = 0; i < 200; i++) sim.advance(16);
    expect(spots()).not.toEqual(before);
  });

  it.each([1, 5, 10, 18, 20, 30])('đội ba tướng đúng cấp đề xuất qua được ải %i', (no) => {
    const sim = toEnd(fight(stageField(no, 'wukong', ANGLES[0]), squad, adventureStage(no).recommendedLevel));
    expect(sim.result?.outcome).toBe('victory');
  });

  it.each([5, 25, 47, 60])('đội ba tướng đúng cấp đề xuất qua được tầng %i', (floor) => {
    const sim = toEnd(fight(floorField(floor, 'wukong', ANGLES[1]), squad, towerLevel(floor)));
    expect(sim.result?.outcome).toBe('victory');
  });

  it('tướng cấp 1 không qua nổi ải cuối', () => {
    const sim = toEnd(fight(stageField(30, 'kael', ANGLES[0]), fieldFormation(['kael'], {}), 1));
    expect(sim.result?.outcome).toBe('defeat');
  });

  it('ô Lãnh thổ ra đủ từng đợt, tướng còn đứng được hồi máu trước đợt sau', () => {
    const tile = Object.values(buildTerritoryMap('longtoc').tiles).find((t) => tileWaves(t).length >= 2 && t.level <= 40)!;
    const spec = conquerField(tile, 'wukong', ANGLES[0]);
    expect(spec.waves).toHaveLength(1 + tileWaves(tile).length);
    const sim = fight(spec, squad, tile.level + 15);
    sim.begin();
    let healed = false;
    for (let i = 0; !sim.ended && i < 60_000; i++) {
      const c = sim.commander!;
      const [hp, wave] = [c.hp, sim.field!.wave];
      if (wave === 1 && c.hp > c.maxHp * 0.5) c.hp = c.maxHp * 0.5;
      sim.tick(10);
      if (sim.field!.wave > wave && c.alive && c.hp > hp + c.maxHp * (FIELD.waveHeal - 0.05)) healed = true;
    }
    expect(sim.field!.wave).toBe(spec.waves.length);
    expect(sim.result?.outcome).toBe('victory');
    expect(healed).toBe(true);
  });
});

describe('bầy địch kéo theo số Phó tướng', () => {
  const FIVE: HeroId[] = ['lubu', 'vanlong', 'chucuoi', 'wukong', 'nhaiti'];
  const mates = (n: number, level: number) => FIVE.slice(1, 1 + n).map((heroId) => ({ heroId, level }));
  const foes = (spec: FieldSpec) => spec.waves.flatMap((w) => w.beasts ?? []);
  const hp = (spec: FieldSpec) => foes(spec).reduce((s, b) => s + b.hp, 0);
  const tiles = Object.values(buildTerritoryMap('longtoc').tiles);
  const stage = (no: number, n: number, level = adventureStage(no).recommendedLevel) => stageField(no, 'lubu', ANGLES[0], mates(n, level));

  it('đi một mình: ải có boss giữ nguyên, ải thường chỉ thêm một bầy nhỏ đi trước', () => {
    expect(stage(10, 0).waves).toHaveLength(1);
    const spec = stage(12, 0);
    expect(spec.waves).toHaveLength(2);
    expect(spec.waves[0].beasts!.length).toBeLessThanOrEqual(8);
    expect(spec.waves[1].beasts!.map((b) => b.id)).toEqual(expect.arrayContaining(['lavaGolem', 'salamander']));
  });

  it('thêm Phó tướng thì địch thêm máu, thêm đợt, nhưng mỗi đợt không quá đông', () => {
    for (const no of [2, 12, 20, 29]) {
      const specs = [0, 1, 2, 4].map((n) => stage(no, n));
      for (let i = 1; i < specs.length; i++) {
        expect(hp(specs[i]), `ải ${no}`).toBeGreaterThan(hp(specs[i - 1]) * 1.2);
        expect(specs[i].waves.length).toBeGreaterThanOrEqual(specs[i - 1].waves.length);
      }
      expect(specs[3].waves).toHaveLength(4);
      for (const w of specs[3].waves) expect(w.beasts!.length).toBeLessThanOrEqual(HORDE.max + HORDE.leads + 5);
    }
  });

  it('Phó tướng còn non hầu như không kéo thêm địch', () => {
    expect(hp(stage(22, 4, 10))).toBeLessThan(hp(stage(22, 0)) * 1.25);
    expect(hp(stage(22, 4, 100))).toBeGreaterThan(hp(stage(22, 0)) * 3);
  });

  it('đợt sau kéo tới khi đợt trước chưa bị quét sạch', () => {
    const l = fieldFormation(FIVE, suggestGuard(kindsOf('lubu'), 12));
    const sim = fight(stage(22, 4), l, 100);
    sim.begin();
    const left: number[] = [];
    for (let i = 0; !sim.ended && i < 60_000; i++) {
      const [n, wave] = [fielded(sim, 'enemy').length, sim.field!.wave];
      sim.tick(10);
      if (sim.field!.wave > wave) left.push(n);
    }
    expect(left).toHaveLength(3);
    for (const n of left) expect(n).toBeGreaterThan(0);
  });

  it('ô đất: quái hoang và lính giữ ô đều kéo thêm, và lính ở ô cấp cao vẫn đủ dai', () => {
    const wild = tiles.find((t) => t.faction === 'wild' && t.level > 20)!;
    const size = (spec: FieldSpec) => spec.waves.map((w) => (w.beasts?.length ?? 0) + (w.troops?.length ?? 0));
    const more = (t: typeof wild) => [0, 4].map((n) => conquerField(t, 'lubu', ANGLES[0], mates(n, t.level)));
    for (const t of [wild, tiles.find((x) => x.faction !== 'wild' && x.level > 20)!]) {
      const [solo, five] = more(t).map(size);
      expect(five).toHaveLength(solo.length);
      five.forEach((n, i) => expect(n, t.name).toBeGreaterThan(solo[i] + 3));
    }
    for (const lv of [20, 95]) {
      const t = tiles.filter((x) => x.faction !== 'wild').sort((a, b) => Math.abs(a.level - lv) - Math.abs(b.level - lv))[0];
      const last = more(t)[1].waves[1].troops!.at(-1)!;
      const blows = (troopStats(last.kind, last.level).hp * last.hp!) / heroStats('lubu', t.level).atk;
      expect(blows, t.name).toBeGreaterThan(5);
      expect(blows, t.name).toBeLessThan(40);
    }
  });

  it.each([2, 12, 22, 30])('đội năm tướng đúng cấp đề xuất qua được ải %i mà không nhàn', (no) => {
    const level = adventureStage(no).recommendedLevel;
    const sim = toEnd(fight(stage(no, 4), fieldFormation(FIVE, suggestGuard(kindsOf('lubu'), 12)), level));
    expect(sim.result?.outcome).toBe('victory');
    expect(sim.time).toBeGreaterThan(25_000);
  });
});

describe('Thử trận', () => {
  const team: HeroId[] = ['lubu', 'vanlong'];
  const side = fieldFormation(team, suggestGuard(kindsOf('lubu'), 16));
  const flip = (l: FieldLayout): FieldLayout => ({ heroes: l.heroes.map(mirror), troops: l.troops.map(mirror) });

  it('hai phe ra sân đúng số người đã xếp', () => {
    const sim = fight(sandbox(side, flip(side)), side);
    const n = side.heroes.length + side.troops.length;
    expect(fielded(sim, 'ally')).toHaveLength(n);
    expect(fielded(sim, 'enemy')).toHaveLength(n);
  });

  it('hai đội giống hệt nhau thì không bên nào luôn thắng', () => {
    const wins = [30, 55, 80].flatMap((lv) => [1, 2, 3, 4].map((seed) => toEnd(fight(sandbox(side, flip(side), lv), side, lv, seed)).result?.outcome));
    expect(wins).toContain('victory');
    expect(wins).toContain('defeat');
  });

  it('bên đông hơn hẳn thì thắng, dù là phe xanh hay phe đỏ', () => {
    const few: FieldLayout = { heroes: [], troops: side.troops.slice(0, 2) };
    expect(toEnd(fight(sandbox(side, flip(few)), side)).result?.outcome).toBe('victory');
    expect(toEnd(fight(sandbox(few, flip(side)), few)).result?.outcome).toBe('defeat');
  });

  it('chỉ có lính vẫn đánh được, tướng đứng tên không ra sân', () => {
    const troops: FieldLayout = { heroes: [], troops: side.troops };
    const sim = fight(sandbox(troops, flip(troops)), troops);
    expect(fielded(sim, 'ally')).toHaveLength(troops.troops.length);
    toEnd(sim);
    expect(sim.result).toBeTruthy();
  });
});

describe('hai thân không dính vào nhau', () => {
  const flip = (l: FieldLayout): FieldLayout => ({ heroes: l.heroes.map(mirror), troops: [] });
  const vs = (a: HeroId[], b: HeroId[], level: number) => {
    const [ally, enemy] = [fieldFormation(a, {}), fieldFormation(b, {})];
    return fight(sandbox(ally, flip(enemy), level), ally, level);
  };

  it.each<[HeroId[], HeroId[], number]>([
    [['kael'], ['lubu'], 100],
    [['lubu'], ['lubu'], 80],
    [['wukong', 'lubu', 'kael'], ['lubu', 'kael'], 100],
  ])('%s gặp %s: lướt vào thân nhau thì tách ra ngay', (a, b, level) => {
    const sim = vs(a, b, level);
    sim.begin();
    const since = new Map<string, number>();
    let longest = 0;
    let near = 0;
    let stuck = 0;
    for (let i = 0; !sim.ended && i < 60_000; i++) {
      sim.tick(10);
      for (const u of fielded(sim, 'ally')) {
        for (const t of fielded(sim, 'enemy')) {
          const d = sim.sdist(u, t);
          const key = `${u.id}:${t.id}`;
          if (d < 200) near++;
          if (d >= 60) {
            since.delete(key);
            continue;
          }
          stuck++;
          if (!since.has(key)) since.set(key, sim.time);
          longest = Math.max(longest, sim.time - since.get(key)!);
        }
      }
    }
    expect(near).toBeGreaterThan(300);
    expect(stuck / near).toBeLessThan(0.12);
    expect(longest).toBeLessThan(900);
  });

  it('Kael hóa rồng đứng cách xa hơn lúc còn hình người, và vẫn đánh tới nhau', () => {
    const sim = vs(['kael'], ['lubu'], 100);
    sim.begin();
    const [c, foe] = [sim.commander!, fielded(sim, 'enemy')[0]];
    const gaps: number[] = [];
    let [hurt, dealt] = [false, false];
    for (let i = 0; !sim.ended && i < 60_000; i++) {
      const [hp, his] = [c.hp, foe.hp];
      sim.requestWake();
      sim.tick(10);
      const d = sim.sdist(c, foe);
      if (!sim.cmdState!.dragon || !foe.alive || d > 200) continue;
      gaps.push(d);
      hurt ||= c.hp < hp;
      dealt ||= foe.hp < his;
    }
    gaps.sort((x, y) => x - y);
    expect(gaps[Math.floor(gaps.length / 2)]).toBeGreaterThan(110);
    expect([hurt, dealt]).toEqual([true, true]);
  });

  it('chỉ tách trên sân trống: trận trong làng không cộng thêm tầm', () => {
    const sim = vs(['kael'], ['lubu'], 100);
    const foe = fielded(sim, 'enemy')[0];
    sim.cmdState!.dragon = true;
    expect(sim.bulkReach(foe, sim.commander!)).toBeGreaterThan(0);
    const village = new AssaultSim({ role: 'attack', plan: { civ: null, name: '', level: 1, buildings: [] }, army: {}, loot: { gold: 0, wood: 0, stone: 0 }, seed: 1, troopLevels: LEVELS, squad: [{ heroId: 'kael', level: 100 }], garrison: { level: 1, posts: [] } });
    village.cmdState!.dragon = true;
    expect(village.bulkReach(village.commander!, village.commander!)).toBe(0);
  });
});

describe('kho đội hình', () => {
  const box = new Map<string, string>();
  beforeEach(() => {
    box.clear();
    vi.resetModules();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) });
  });
  const load = () => import('../src/systems/fieldStore');

  it('nhớ đội hình qua lần mở sau, tướng mới vào đội đứng ở chỗ xếp sẵn', async () => {
    const kinds = kindsOf('lubu');
    (await load()).saveSquad({ heroes: [{ heroId: 'lubu', along: -9, across: 4 }], troops: [{ kind: kinds[0], along: -4, across: -2 }] });
    vi.resetModules();
    const l = (await load()).squadLayout(['lubu', 'vanlong'], kinds, 9);
    expect(l.heroes.find((h) => h.heroId === 'lubu')).toMatchObject({ along: -9, across: 4 });
    expect(l.heroes.map((h) => h.heroId).sort()).toEqual(['lubu', 'vanlong']);
    expect(l.troops).toEqual([{ kind: kinds[0], along: -4, across: -2 }]);
  });

  it('Thử trận chỉ nhận tướng và lính đang có', async () => {
    const s = await load();
    const spot = { along: -5, across: 0 };
    s.saveSandbox({ ally: { heroes: [{ heroId: 'lubu', ...spot }, { heroId: 'wukong', ...spot }], troops: [] }, enemy: { heroes: [{ heroId: 'lubu', along: 5, across: 0 }], troops: [] } });
    const t = s.sandboxTeams(['lubu'], ['lubu'], kindsOf('lubu'));
    expect(t.ally.heroes.map((h) => h.heroId)).toEqual(['lubu']);
    expect(t.enemy.heroes.map((h) => h.heroId)).toEqual(['lubu']);
    const kinds = s.ownedKinds('tamquoc', ['lubu'], []);
    expect(kinds.sort()).toEqual(kindsOf('lubu').sort());
  });

  it('báo rõ phe nào còn trống', async () => {
    const s = await load();
    const one: FieldLayout = { heroes: [{ heroId: 'lubu', along: -5, across: 0 }], troops: [] };
    expect(s.sandboxGap({ ally: EMPTY, enemy: one })).toContain('Phe xanh');
    expect(s.sandboxGap({ ally: one, enemy: EMPTY })).toContain('Phe đỏ');
    expect(s.sandboxGap({ ally: one, enemy: one })).toBeNull();
  });
});
