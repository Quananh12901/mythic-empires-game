import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { BLESSING_IDS, BLESSING_MAX, type BlessingId } from '../src/config/blessings';
import { CIV_ORDER } from '../src/config/civilizations';
import { COURTS } from '../src/config/courts';
import { fieldArt, fieldUrl } from '../src/config/fields';
import { chapterZone, TERRAIN_FIRST_MS, TERRAINS, tileZone, towerTerrain, towerZone, type TerrainId } from '../src/config/terrain';
import { towerEnemies, towerLevel } from '../src/config/tower';

const arena = (terrain?: TerrainId, floor = 12) =>
  new BattleSim({
    heroId: 'kael', level: 30, drop: { x: 300, y: 470 }, seed: 5, enemyLevel: towerLevel(floor), terrain, autoSkill: true,
    enemies: towerEnemies(floor).map((e) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y })),
  });

describe('Địa thế', () => {
  it('mỗi 10 tầng một vùng, hai tầng đầu chưa có hiện tượng', () => {
    expect([1, 11, 21, 31, 41, 51, 60].map(towerZone)).toEqual(['forest', 'mine', 'desert', 'frost', 'inferno', 'sky', 'sky']);
    expect([1, 2, 3, 4, 5, 6].map(chapterZone)).toEqual(['forest', 'shadow', 'inferno', 'sky', 'frost', 'desert']);
    expect(towerTerrain(2)).toBeNull();
    expect(towerTerrain(3)).toBe('forest');
    expect(tileZone({ terrain: 'village', region: 'longtoc' })).toBeNull();
    expect(tileZone({ terrain: 'village', region: 'hang' })).toBe('inferno');
  });

  for (const id of Object.keys(TERRAINS) as TerrainId[]) {
    it(`${id}: báo trước rồi tác động lên người trong vòng, không kết liễu ai`, () => {
      const sim = arena(id);
      const field = sim.terrain!;
      while (!field.spots.length) sim.run(10);
      expect(sim.time).toBeGreaterThanOrEqual(TERRAIN_FIRST_MS);
      const foe = sim.enemies().find((e) => e.alive)!;
      const out: { type: string; hits?: unknown[] }[] = [];
      sim.on((e) => out.push(e as never));
      sim.run(field.strikeAt - sim.time - 10);
      foe.hp = 2;
      Object.assign(foe, { x: field.spots[0].x, y: field.spots[0].y, dodgeUntil: 0 });
      field.tick(Object.assign(sim, { time: field.strikeAt }));
      expect(foe.alive).toBe(true);
      expect(foe.hp).toBeGreaterThanOrEqual(1);
      const ev = out.find((e) => e.type === 'terrain')!;
      expect(ev.hits!.length).toBeGreaterThan(0);
      if (id === 'forest') expect(foe.hp).toBeGreaterThan(2);
      expect(field.spots).toHaveLength(0);
    });
  }

  it('cùng hạt giống cho cùng kết quả, không có địa thế thì không có sự kiện', () => {
    const run = (t?: TerrainId) => {
      const s = arena(t);
      s.run(40_000);
      return s;
    };
    expect(JSON.stringify(run('sky').log)).toBe(JSON.stringify(run('sky').log));
    expect(run().log.some((e) => e.type === 'terrain')).toBe(false);
  });
});

const endless = (blessings = true) =>
  new DefenseSim({ mode: 'endless', stage: 1, castleLevel: 25, commander: { heroId: 'kael', level: 100 }, autoSkill: true, seed: 3, economy: true, blessings });

describe('Ân Điển', () => {
  it('Tử Thủ: sau đợt 2 trận dừng, chọn xong chạy tiếp', () => {
    const sim = endless();
    sim.run(600_000);
    expect(sim.blessings!.offer).toHaveLength(3);
    expect(new Set(sim.blessings!.offer).size).toBe(3);
    const t = sim.time;
    sim.advance(200);
    sim.run(1000);
    expect(sim.time).toBe(t);
    const id = sim.blessings!.offer![0];
    expect(sim.pickBlessing(BLESSING_IDS.find((b) => !sim.blessings!.offer!.includes(b))!)).toBe(false);
    expect(sim.pickBlessing(id)).toBe(true);
    expect(sim.bless(id)).toBe(1);
    sim.run(1000);
    expect(sim.time).toBeGreaterThan(t);
  });

  it('không chồng quá số tầng cho phép, và hết thẻ thì trận vẫn chạy', () => {
    const sim = endless();
    for (const id of BLESSING_IDS) sim.blessings!.stacks[id] = BLESSING_MAX;
    sim.blessings!.onCleared(sim, 0, 9);
    expect(sim.blessings!.offer).toBeNull();
  });

  it('nợ nhiều lượt chọn thì hiện lần lượt', () => {
    const sim = endless();
    sim.blessings!.onCleared(sim, 0, 4);
    sim.pickBlessing(sim.blessings!.offer![0]);
    expect(sim.blessings!.offer).toHaveLength(3);
    sim.pickBlessing(sim.blessings!.offer![0]);
    expect(sim.blessings!.offer).toBeNull();
  });

  it('từng thẻ có hiệu lực', () => {
    const take = (sim: DefenseSim, id: BlessingId) => {
      sim.blessings!.offer = [id];
      expect(sim.pickBlessing(id)).toBe(true);
    };
    const sim = endless();
    const gold = sim.gold;
    take(sim, 'gold');
    expect(sim.gold).toBe(gold + 120);
    sim.castle.hp = 1;
    take(sim, 'wall');
    expect(sim.castle.hp).toBeGreaterThan(sim.castle.maxHp * 0.29);
    sim.run(9000);
    const foe = sim.enemies()[0];
    const speed = foe.speed;
    take(sim, 'frost');
    expect(foe.speed).toBeLessThan(speed);
  });

  it('Thủ thành: đúng một lượt, sau đợt 2; Công thành không có', () => {
    const sim = new DefenseSim({ stage: 1, castleLevel: 10, commander: { heroId: 'kael', level: 40 }, autoSkill: true, seed: 3, blessings: true });
    let picks = 0;
    for (let i = 0; i < 60 && !sim.ended; i++) {
      sim.run(10_000);
      if (sim.blessings!.offer) {
        picks++;
        sim.pickBlessing(sim.blessings!.offer[0]);
      }
    }
    expect(sim.ended).toBe(true);
    expect(picks).toBe(1);
    expect(new DefenseSim({ mode: 'siege', stage: 1, castleLevel: 5, blessings: true }).blessings).toBeNull();
  });
});

describe('Tranh nền', () => {
  it('mọi sân, chiến trường, bản đồ làng và biểu tượng đều có tệp', () => {
    const files = [
      ...Object.values(COURTS).map((c) => `assets/backgrounds/${c.art}.webp`),
      ...Object.values(COURTS).map((c) => `assets/backgrounds/${c.art}-small.webp`),
      ...[...CIV_ORDER, null].flatMap((c) => [fieldUrl(fieldArt('siege', c)), fieldUrl(fieldArt('defense', c)), fieldUrl(fieldArt('endless', c))]),
      ...CIV_ORDER.map((c) => `assets/landing/village-${c}.webp`),
      ...BLESSING_IDS.map((id) => `assets/blessings/${id}.webp`),
    ];
    expect(files.filter((f) => !existsSync(`public/${f}`))).toEqual([]);
  });
});
