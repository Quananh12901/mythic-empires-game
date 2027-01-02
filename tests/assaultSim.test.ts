import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { playOut } from '../src/battle/assault/autoRaid';
import { RaidGrid, toField, toTile } from '../src/battle/assault/grid';
import { villageSide } from '../src/battle/assault/setup';
import type { AssaultConfig } from '../src/battle/assault/types';
import { civTroops } from '../src/config/army';
import { armySpace, ASSAULT, suggestArmy, villageLoot, villageSpec } from '../src/config/assault';
import type { CivId } from '../src/config/civilizations';
import { ITEM_IDS, ITEMS } from '../src/config/equipment';
import { HEROES, type HeroId } from '../src/config/heroes';
import type { PlacedBuilding } from '../src/systems/villageGen';

const plan = (buildings: PlacedBuilding[]) => ({ civ: null, name: 'Làng thử', level: 5, buildings });
const HALL: PlacedBuilding = { type: 'townhall', x: 19, y: 19, level: 5 };
const LOOT = { gold: 1000, wood: 500, stone: 500 };

function raid(buildings: PlacedBuilding[], more: Partial<AssaultConfig> = {}): AssaultSim {
  return new AssaultSim({ plan: plan(buildings), army: { 1: 10, 20: 5, 21: 5, 22: 10, 23: 5 }, troopLevels: Array(30).fill(8), squad: [{ heroId: 'kael', level: 20 }], garrison: { level: 5, posts: [] }, loot: LOOT, seed: 5, ...more });
}
const at = (x: number, y: number): [number, number] => {
  const p = toField(x, y);
  return [p.x, p.y];
};
/** Khung tường kín quanh Nhà chính. */
const ring = (x0: number, y0: number, x1: number, y1: number): PlacedBuilding[] => {
  const out: PlacedBuilding[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || y === y0 || y === y1) out.push({ type: 'wall', x, y, level: 5 });
  return out;
};

describe('đổi toạ độ sân trận', () => {
  it('đổi qua lại giữa ô và sân ra đúng chỗ cũ', () => {
    for (const [x, y] of [[0, 0], [12.5, 30], [44, 3]] as const) {
      const p = toField(x, y);
      const t = toTile(p.x, p.y);
      expect(t.x).toBeCloseTo(x);
      expect(t.y).toBeCloseTo(y);
    }
  });
});

describe('đường đi trong làng', () => {
  const walk = (g: RaidGrid, x: number, y: number, now = 0) => {
    const f = g.field(1, { x: 20, y: 20, size: 4 }, 0.8, now, true)!;
    let at = { x, y };
    for (let i = 0; i < 400; i++) {
      const s = g.follow(f, at.x, at.y);
      if (s.wall >= 0) return { at, wall: s.wall };
      if (!s.way) return { at, wall: -1 };
      const d = Math.hypot(s.way.x - at.x, s.way.y - at.y);
      const r = Math.min(1, 0.3 / d);
      at = { x: at.x + (s.way.x - at.x) * r, y: at.y + (s.way.y - at.y) * r };
      expect(g.openAt(at.x, at.y)).toBe(true);
    }
    throw new Error('đi mãi không tới');
  };

  it('không có tường thì đi thẳng tới sát nhà', () => {
    const g = new RaidGrid();
    g.setBuilding({ x: 20, y: 20, size: 4 }, true);
    const r = walk(g, 5, 5);
    expect(r.wall).toBe(-1);
    expect(Math.max(20 - r.at.x, 20 - r.at.y)).toBeLessThan(1);
  });

  it('tường kín thì phải phá, có cửa hở thì đi vòng qua cửa', () => {
    const g = new RaidGrid();
    g.setBuilding({ x: 20, y: 20, size: 4 }, true);
    ring(17, 17, 26, 26).forEach((w, i) => g.setWall(w.x, w.y, i));
    expect(walk(g, 5, 21).wall).toBeGreaterThanOrEqual(0);
    g.setWall(17, 23, -1);
    expect(walk(g, 5, 21, 1000).wall).toBe(-1);
  });

  it('phá dần từng thứ rồi tính lại thì ra đúng như lưới dựng mới từ phần còn đứng', () => {
    const goal = { x: 20, y: 20, size: 4 };
    const houses = [goal, { x: 10, y: 21, size: 3 }, { x: 26, y: 12, size: 2 }];
    const walls = ring(17, 17, 26, 26);
    const live = new RaidGrid();
    houses.forEach((r) => live.setBuilding(r, true));
    walls.forEach((w, i) => live.setWall(w.x, w.y, i));
    live.field(1, goal, 0.8, 0, true);
    const gone = new Set([3, 4, 11, 19]);
    for (const i of gone) live.setWall(walls[i].x, walls[i].y, -1);
    live.setBuilding(houses[1], false);
    const fresh = new RaidGrid();
    [goal, houses[2]].forEach((r) => fresh.setBuilding(r, true));
    walls.forEach((w, i) => !gone.has(i) && fresh.setWall(w.x, w.y, i));
    expect(live.field(1, goal, 0.8, 1000, true)!.next).toEqual(fresh.field(1, goal, 0.8, 0, true)!.next);
  });
});

describe('trận đánh làng', () => {
  it('lúc xem làng đồng hồ trận đứng yên, thả lính đầu tiên thì trận bắt đầu', () => {
    const sim = raid([HALL]);
    for (let i = 0; i < 40; i++) sim.advance(250);
    expect(sim.timeLeftMs).toBe(ASSAULT.timeMs);
    expect(sim.phase).toBe('scout');
    expect(sim.deploy(1, ...at(21, 21))).toBe(false);
    expect(sim.deploy(1, ...at(18.5, 21))).toBe(false);
    expect(sim.deploy(1, ...at(10, 21))).toBe(true);
    expect(sim.phase).toBe('fight');
    expect(sim.left[1]).toBe(9);
    const from = sim.time;
    sim.run(100);
    expect(sim.time).toBe(from + 100);
    expect(sim.timeLeftMs).toBe(ASSAULT.timeMs - 100);
  });

  it('hết giờ thì khép trận, chưa có sao là thua', () => {
    const sim = raid([HALL, { type: 'house', x: 4, y: 4, level: 5 }], { army: { 1: 1 }, troopLevels: Array(30).fill(1), noCharge: true });
    sim.waiting.delete('kael');
    sim.deploy(1, ...at(40, 40));
    sim.units.find((u) => u.kind === 1)!.atk = 0.001;
    sim.run(ASSAULT.timeMs + 5000);
    expect(sim.ended).toBe(true);
    expect(sim.time).toBeLessThanOrEqual(ASSAULT.timeMs + 20);
    expect(sim.result?.outcome).toBe('defeat');
    expect(sim.raidResult?.stars).toBe(0);
  });

  it('phá sạch làng thì đủ ba sao và lấy hết của cải', () => {
    const sim = raid([HALL, { type: 'house', x: 12, y: 20, level: 3 }, { type: 'goldvault', x: 28, y: 20, level: 3 }]);
    sim.waiting.delete('kael');
    for (let i = 0; i < 5; i++) sim.deploy(21, ...at(8, 18 + i));
    for (let i = 0; i < 10; i++) sim.deploy(1, ...at(8, 16 + i));
    sim.run(ASSAULT.timeMs);
    expect(sim.raidResult).toMatchObject({ stars: 3, percent: 100, townhall: true, loot: LOOT, lootShare: 1 });
    expect(sim.result?.outcome).toBe('victory');
  });

  it('hết người trên sân lẫn trong tay thì trận khép sớm', () => {
    const sim = raid([HALL, { type: 'cannon', x: 12, y: 20, level: 20 }], { army: { 22: 1 } });
    sim.waiting.delete('kael');
    sim.deploy(22, ...at(10, 21));
    sim.run(30_000);
    expect(sim.ended).toBe(true);
    expect(sim.time).toBeLessThan(20_000);
    expect(sim.raidResult).toMatchObject({ used: 1, lost: 1 });
  });
});

describe('quân đổ bộ', () => {
  const aimType = (sim: AssaultSim, kind: number) => {
    sim.run(300);
    const u = sim.units.find((o) => o.kind === kind && o.side === 'ally')!;
    return sim.buildings[sim.mind(u.id).aim].type;
  };
  const mixed: PlacedBuilding[] = [HALL, { type: 'house', x: 10, y: 20, level: 3 }, { type: 'cannon', x: 14, y: 30, level: 3 }, { type: 'academy', x: 10, y: 14, level: 3 }];

  it('Khổng Lồ tìm tháp canh, Đạo Tặc tìm nơi có của, lính thường đánh nhà gần nhất', () => {
    for (const [kind, want] of [[21, 'cannon'], [23, 'cannon'], [22, 'house'], [1, 'academy']] as const) {
      const sim = raid(mixed, { army: { [kind]: 1 } });
      sim.deploy(kind, ...at(7, 15));
      expect(aimType(sim, kind), `lính ${kind}`).toBe(want);
    }
  });

  it('Lính Thuốc Nổ mở được tường rồi hy sinh', () => {
    const sim = raid([HALL, ...ring(16, 16, 27, 27)], { army: { 20: 1 } });
    sim.waiting.delete('kael');
    sim.deploy(20, ...at(9, 21));
    sim.run(6000);
    expect(sim.wallsDown).toBeGreaterThanOrEqual(1);
    expect(sim.troops()).toHaveLength(0);
  });

  it('lính đi bộ phá tường để vào, lính bay bay thẳng qua', () => {
    const walls = ring(16, 16, 27, 27);
    const foot = raid([HALL, ...walls], { army: { 1: 6 } });
    foot.waiting.delete('kael');
    for (let i = 0; i < 6; i++) foot.deploy(1, ...at(10, 19 + i * 0.6));
    foot.run(ASSAULT.timeMs);
    expect(foot.wallsDown).toBeGreaterThanOrEqual(1);
    expect(foot.townhallDown).toBe(true);
    const fly = raid([HALL, ...walls], { army: { 23: 2 } });
    fly.waiting.delete('kael');
    fly.deploy(23, ...at(10, 21));
    fly.deploy(23, ...at(10, 22));
    fly.run(ASSAULT.timeMs);
    expect(fly.townhallDown).toBe(true);
    expect(fly.wallsDown).toBe(0);
  });

  it('không ai đứng lọt vào trong lòng công trình', () => {
    const sim = new AssaultSim({ ...villageSide(villageSpec(10, 'longtoc')), army: { 1: 8, 2: 8, 21: 2, 20: 3 }, troopLevels: Array(30).fill(11), squad: [{ heroId: 'kael', level: 32 }, { heroId: 'lubu', level: 32 }], loot: LOOT, seed: 3, autoSkill: true });
    for (let i = 0; i < 8; i++) sim.deploy(1, ...at(2, 12 + i * 2));
    for (let i = 0; i < 8; i++) sim.deploy(2, ...at(1, 12 + i * 2));
    sim.deploy(21, ...at(2, 20));
    sim.deployHero('kael', ...at(2, 21));
    sim.deployHero('lubu', ...at(2, 23));
    for (let t = 0; t < 40_000 && !sim.ended; t += 250) {
      sim.run(250);
      for (const f of sim.raiders()) {
        if ('kind' in f && f.hero && sim.cmdState!.cast) continue;
        const p = toTile(f.x, f.y);
        expect(sim.grid.solidAt(p.x, p.y), `${'name' in f ? f.name : f.heroId} ở ${p.x.toFixed(1)},${p.y.toFixed(1)}`).toBe(false);
      }
    }
  });
});

describe('phòng thủ của làng', () => {
  it('Hỏa Pháo chỉ bắn quân đi bộ, Tháp Tên bắn được cả quân bay', () => {
    for (const [tower, hurt] of [['cannon', false], ['archertower', true]] as const) {
      const sim = raid([HALL, { type: tower, x: 12, y: 20, level: 10 }], { army: { 23: 1 } });
      sim.waiting.delete('kael');
      sim.deploy(23, ...at(8, 21));
      const u = sim.units.find((o) => o.kind === 23)!;
      u.atk = 0.001;
      sim.run(6000);
      expect(u.hp < u.maxHp, tower).toBe(hurt);
    }
  });

  it('Bẫy Chông sập khi quân đi bộ tới gần và chỉ sập một lần', () => {
    const sim = raid([HALL, { type: 'spiketrap', x: 14, y: 21, level: 5 }]);
    sim.waiting.delete('kael');
    sim.deploy(21, ...at(9, 21.5));
    sim.run(6000);
    const u = sim.units.find((o) => o.kind === 21)!;
    expect(sim.traps[0].sprung).toBe(true);
    const hp = u.hp;
    expect(hp).toBeLessThan(u.maxHp);
    sim.run(3000);
    expect(u.hp).toBe(hp);
  });

  it('Trụ Băng làm quân đi chậm lại', () => {
    const sim = raid([HALL, { type: 'frosttower', x: 14, y: 21, level: 5 }]);
    sim.waiting.delete('kael');
    sim.deploy(21, ...at(9, 21.5));
    sim.run(2500);
    expect(sim.units.find((o) => o.kind === 21)!.chillUntil ?? 0).toBeGreaterThan(sim.time);
  });

  it('lính canh đứng sẵn trong làng, xông ra khi địch tới gần rồi đánh trả', () => {
    const sim = raid([HALL], { garrison: { level: 8, posts: [{ kind: 1, x: 14, y: 21 }, { kind: 1, x: 14, y: 22 }, { kind: 2, x: 15, y: 23 }] } });
    sim.waiting.delete('kael');
    expect(sim.defenders()).toHaveLength(3);
    sim.deploy(21, ...at(8, 21));
    sim.run(6000);
    const u = sim.units.find((o) => o.kind === 21 && o.side === 'ally')!;
    expect(u.hp).toBeLessThan(u.maxHp);
  });

  it('địch còn ở xa thì lính canh đứng yên tại chỗ, đuổi xa quá thì quay về', () => {
    const sim = raid([HALL], { garrison: { level: 8, posts: [{ kind: 1, x: 32, y: 21 }] } });
    sim.waiting.delete('kael');
    const guard = sim.defenders()[0];
    const [px, py] = [guard.x, guard.y];
    // Kho chứa ở góc xa để lính thả ra có việc làm mà không đi ngang qua người canh.
    sim.deploy(21, ...at(5, 40));
    sim.run(1500);
    expect(Math.hypot(guard.x - px, guard.y - py)).toBeLessThan(2);
    guard.x -= 500;
    sim.run(200);
    expect(guard.x).toBeGreaterThan(px - 500);
    sim.units.find((o) => o.kind === 21 && o.side === 'ally')!.alive = false;
    sim.run(6000);
    expect(Math.hypot(guard.x - px, guard.y - py)).toBeLessThan(40);
  });

  it('tướng giữ làng ra đón đánh', () => {
    const sim = raid([HALL], { keepers: [{ heroId: 'lubu', level: 20 }] });
    sim.waiting.delete('kael');
    sim.deploy(21, ...at(12, 21));
    sim.run(12_000);
    expect(sim.guardHeroes()[0].heroId).toBe('lubu');
    const u = sim.units.find((o) => o.kind === 21)!;
    expect(u.hp).toBeLessThan(u.maxHp);
  });
});

describe('tướng trong trận đánh làng', () => {
  const heroes = Object.keys(HEROES) as HeroId[];

  it('tướng nào cũng ra sân, tung được từng chiêu và làm công trình mất máu', () => {
    for (const id of heroes) {
      const sim = raid([HALL, { type: 'house', x: 14, y: 20, level: 25 }, { type: 'academy', x: 26, y: 20, level: 25 }], { squad: [{ heroId: id, level: 100 }], noCharge: true });
      expect(sim.deployHero(id, ...at(12.4, 21.5))).toBe(true);
      sim.run(800);
      const casts = new Set<string>();
      for (const ask of ['requestSkill1', 'requestSkill2', 'requestSkill3', 'requestTransform', 'requestUltimate', 'requestCombo', 'requestSkill1', 'requestSkill2'] as const) {
        sim.cmdState!.energy = 100;
        for (const k of Object.keys(sim.cmdState!.cooldowns) as (keyof NonNullable<typeof sim.cmdState>['cooldowns'])[]) sim.cmdState!.cooldowns[k] = 0;
        sim[ask]();
        sim.run(3200);
        for (const e of sim.consumeEvents()) if (e.type === 'heroSkill') casts.add(`${e.kind}${e.slot ?? ''}`);
      }
      // Kael và Ngộ Không có 2 tới 3 chiêu bấm tay, các tướng khác đủ bộ 3 chiêu.
      expect(casts.size, `${id}: ${[...casts].join(' ')}`).toBeGreaterThanOrEqual(3);
      const lost = sim.buildings.reduce((s, b) => s + b.unit.maxHp - Math.max(0, b.unit.hp), 0);
      expect(lost, id).toBeGreaterThan(0);
      expect(sim.commander!.alive, id).toBe(true);
    }
  });

  it('chiêu của tướng quét vỡ được tường', () => {
    const sim = raid([HALL, ...ring(16, 16, 27, 27)], { squad: [{ heroId: 'lubu', level: 40 }] });
    sim.deployHero('lubu', ...at(14.6, 21.5));
    sim.run(300);
    const hp = () => sim.walls.reduce((s, w) => s + Math.max(0, w.unit.hp), 0);
    const before = hp();
    sim.cmdState!.energy = 100;
    sim.requestSkill1();
    sim.commander!.atk = 1000;
    sim.run(1500);
    expect(hp()).toBeLessThan(before);
  });

  it('chạm đất thì tướng chạy vòng qua cửa tường tới đúng chỗ, bấm phím thì đi theo hướng bấm', () => {
    const walls = ring(16, 16, 27, 27).filter((w) => !(w.x === 16 && w.y > 19 && w.y < 23));
    const sim = raid([HALL, ...walls]);
    sim.deployHero('kael', ...at(10, 30));
    sim.run(100);
    const goal = at(18, 26);
    sim.commandMoveTo(...goal);
    sim.run(16_000);
    const p = toTile(sim.commander!.x, sim.commander!.y);
    expect(Math.hypot(p.x - 18, p.y - 26)).toBeLessThan(1.5);
    expect(sim.wallsDown).toBe(0);
    const x = sim.commander!.x;
    sim.setMoveVector(-1, 0);
    sim.run(400);
    expect(sim.commander!.x).toBeLessThan(x);
  });

  it('thả tướng nào trước thì cầm tướng đó, tướng đang cầm gục thì chuyển sang người còn lại', () => {
    const sim = raid([HALL], { squad: [{ heroId: 'kael', level: 20 }, { heroId: 'lubu', level: 20 }, { heroId: 'vanlong', level: 20 }] });
    expect(sim.squadRoster().every((s) => s.waiting)).toBe(true);
    sim.deployHero('lubu', ...at(10, 20));
    expect(sim.cmdState!.heroId).toBe('lubu');
    sim.run(200);
    expect(sim.deployHero('lubu', ...at(10, 20))).toBe(false);
    sim.deployHero('kael', ...at(10, 24));
    expect(sim.allyHeroes.map((a) => a.heroId)).toEqual(['kael']);
    expect(sim.squadRoster().find((s) => s.heroId === 'vanlong')!.waiting).toBe(true);
    sim.commander!.hp = 0;
    sim.commander!.alive = false;
    sim.commander!.deadAt = sim.time;
    sim.run(1500);
    expect(sim.cmdState!.heroId).toBe('kael');
    expect(sim.commander!.alive).toBe(true);
    sim.run(30_000);
    expect(sim.squadRoster().find((s) => s.heroId === 'lubu')!.alive).toBe(false);
  });

  it('tướng gục thì nằm lại, trang bị hồi sinh dựng dậy đúng chỗ vừa gục', () => {
    const revive = ITEM_IDS.find((i) => ITEMS[i].effect === 'revive')!;
    const fall = (sim: AssaultSim) => {
      sim.deployHero('kael', ...at(10, 20));
      sim.deployHero('lubu', ...at(8, 24));
      sim.run(200);
      const c = sim.commander!;
      c.hp = 0;
      c.alive = false;
      c.deadAt = sim.time;
      return { x: c.x, y: c.y };
    };
    const squad = [{ heroId: 'kael' as const, level: 20 }, { heroId: 'lubu' as const, level: 20 }];
    const plain = raid([HALL], { squad });
    fall(plain);
    plain.run(30_000);
    expect(plain.squadRoster().find((s) => s.heroId === 'kael')!.alive).toBe(false);
    const sim = raid([HALL], { squad, items: [{ id: revive, stars: 3, owner: 'lubu' }] });
    const spot = fall(sim);
    let back: { x: number; y: number } | undefined;
    for (let i = 0; i < 3000 && !back; i++) {
      // Lữ Bố đã thành tướng đang cầm nên trang bị chờ người chơi bấm.
      if (sim.cmdState!.heroId === 'lubu') sim.requestItem();
      sim.run(10);
      back = sim.consumeRaidEvents().find((e) => e.type === 'hero' && e.state === 'back') as typeof back;
    }
    expect(back).toMatchObject(spot);
  });
});

describe('máy tự đánh', () => {
  it('người mới ở phe nào cũng thắng được làng đầu, làng khó thì trận vẫn khép lại đàng hoàng', () => {
    const run = (own: CivId, heroId: HeroId, no: number, lv: number, heroLevel: number) =>
      playOut(
        new AssaultSim({
          ...villageSide(villageSpec(no, own)),
          army: suggestArmy(civTroops(own).map((d) => d.kind), armySpace([1])),
          troopLevels: Array(30).fill(lv),
          squad: [{ heroId, level: heroLevel }],
          loot: villageLoot(no),
          autoSkill: true,
        }),
      );
    for (const [own, heroId] of [['longtoc', 'vanlong'], ['hoaquason', 'wukong'], ['tamquoc', 'lubu'], ['nguyettoc', 'chucuoi'], ['hoangco', 'diepham']] as const) {
      expect(run(own, heroId, 1, 1, 1).raidResult!.stars, own).toBeGreaterThanOrEqual(2);
    }
    for (const no of [10, 25]) expect(run('longtoc', 'vanlong', no, no, 2 + 3 * no).ended).toBe(true);
  });

  it('cùng một trận chạy lại ra cùng kết quả', () => {
    const once = () => {
      const spec = villageSpec(6, 'longtoc');
      return playOut(new AssaultSim({ ...villageSide(spec), army: { 21: 3, 1: 8 }, troopLevels: Array(30).fill(6), squad: [{ heroId: 'megumi', level: 20 }, { heroId: 'chucuoi', level: 20 }], loot: LOOT, seed: 9, autoSkill: true })).raidResult;
    };
    expect(once()).toEqual(once());
  });
});
