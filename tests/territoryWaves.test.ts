import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { enemyBuffFor } from '../src/config/enemyBuff';
import { heroStats } from '../src/config/heroes';
import { buildTerritoryMap, TILE_WAVES, tileArmy, tileEnemies, tileUnits, tileWaves } from '../src/config/territory';

const map = buildTerritoryMap('longtoc');
const tiles = Object.values(map.tiles);

describe('Lãnh thổ: quân giữ ô ra nhiều đợt', () => {
  it('số đợt theo loại ô, đợt sau mạnh hơn đợt trước', () => {
    for (const t of tiles) {
      const w = tileWaves(t);
      expect(w.length + 1).toBe(TILE_WAVES[t.kind]);
    }
    const wild = tiles.find((t) => t.faction === 'wild' && t.kind === 'normal')!;
    const [a, b] = tileWaves(wild);
    expect(b.enemies![0].hpMult).toBeGreaterThan(a.enemies![0].hpMult);
    // Ảnh quái của các đợt sau đã được nạp trước.
    for (const w of tileWaves(wild)) for (const e of w.enemies!) expect(tileUnits(wild)).toContain(e.forest);
    const civ = tiles.find((t) => t.faction !== 'wild' && t.kind === 'elite')!;
    const cw = tileWaves(civ);
    const kinds = new Set(tileArmy(civ)!.troops.map((x) => x.kind));
    expect(cw[1].enemyTroops!.length).toBeGreaterThan(cw[0].enemyTroops!.length);
    for (const w of cw) for (const tr of w.enemyTroops!) expect(kinds.has(tr.kind)).toBe(true);
  });

  it('chỉ thắng khi đã hạ hết mọi đợt', () => {
    const tile = tiles.find((t) => t.faction === 'wild' && t.kind === 'normal')!;
    const enemies = tileEnemies(tile).enemies.map((e) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y }));
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 320, y: 470 }, seed: 9, enemyLevel: tile.level, enemies, waves: tileWaves(tile), timeLimit: 999_000 });
    const waves: number[] = [];
    sim.on((e) => {
      if (e.type === 'wave') waves.push(e.wave);
    });
    const killAll = () => {
      for (const e of sim.enemies()) if (e.alive) (sim as unknown as { kill: (u: unknown) => void }).kill?.(e);
    };
    expect(typeof (sim as unknown as { kill?: unknown }).kill).toBe('function');
    for (let round = 0; round < 3; round++) {
      killAll();
      sim.run(2000);
    }
    expect(waves).toEqual([2, 3]);
    expect(sim.result?.outcome).toBe('victory');
  });

  it('quái của ô được tăng sức theo cấp ô (enemyBuffFor)', () => {
    const tile = tiles.find((t) => t.faction === 'wild')!;
    const e = tileEnemies(tile).enemies[0];
    const spec = { name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y };
    const sim = new BattleSim({ heroId: 'kael', level: 50, drop: { x: 320, y: 470 }, seed: 1, enemyLevel: tile.level, enemies: [spec] });
    const u = sim.enemies()[0];
    expect(u.maxHp).toBe(Math.round(heroStats('kael', tile.level).atk * e.hpMult * enemyBuffFor(tile.level).hpMult));
  });
});
