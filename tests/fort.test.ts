import { describe, expect, it } from 'vitest';
import { DefenseSim, type DefenseUnit } from '../src/battle/DefenseSim';
import {
  checkFort,
  ENGINE_DEFS,
  ENGINE_KIND,
  FORT,
  FORT_DEFS,
  FORT_FIELD,
  FORT_PLANS,
  fortBudget,
  fortCell,
  fortHeroStats,
  fortOfSiege,
  fortPoints,
  fortPos,
  fortWave,
  MANTLET_COVER,
  planFort,
  routeOf,
  scoutWave,
  type FortPiece,
} from '../src/config/fort';
import { heroStats } from '../src/config/heroes';
import { laneFoeOfSiege } from '../src/config/lane';
import { buildDefense, checkFormation, pvpFortSetup, pvpLaneFoe, pvpSource, suggestFormation, towerCell } from '../src/config/pvp';
import { createDefaultSave, sanitizeArmy, sanitizeV2 } from '../src/systems/SaveManager';

const TROOPS = Array(20).fill(10);

/** Trận Thủ thành với bố phòng cho trước; mặc định không có tướng để chỉ đo công sự. */
const defend = (ally: FortPiece[], more: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) =>
  new DefenseSim({ mode: 'defense', stage: 3, castleLevel: 6, troopLevels: TROOPS, seed: 5, economy: true, fort: { ally }, ...more });

const siege = (enemy: FortPiece[], more: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) => {
  const foe = { ...laneFoeOfSiege(10, 3, null), towerFromEdge: 790 };
  return new DefenseSim({ mode: 'defense', stage: 3, castleLevel: 6, troopLevels: TROOPS, seed: 5, lane: foe, fort: { enemy, enemyLevel: 4 }, ...more });
};

/** Thả một con quái thử đứng yên hoặc đi, không đụng vào đợt quái của trận. */
function foe(sim: DefenseSim, x: number, y: number, over: Partial<DefenseUnit> = {}): DefenseUnit {
  const u = sim.add({
    side: 'enemy', kind: -1, hero: null, enemyType: 'grunt', look: 'shadow', name: 'Quái thử', x, y, hp: 1e6, atk: 10, def: 0, heal: 0, level: 1,
    speed: 0, range: 50, cooldownMs: 1000, windupMs: 200, actionMs: 400, aoeRadius: 0, weakenMs: 0, taunt: false,
  });
  return Object.assign(u, over);
}

const run = (sim: DefenseSim, ms: number) => {
  const evs = [];
  for (let t = 0; t < ms; t += 50) {
    sim.advance(50);
    evs.push(...sim.consumeEvents());
  }
  return evs;
};

/** Hoãn đợt quái để đo riêng một thứ. */
const quiet = (sim: DefenseSim) => {
  sim.nextWaveAt = 1e9;
  return sim;
};

describe('Luật bố phòng', () => {
  it('bắt lỗi ô trùng, ô bị trụ chiếm, quá số lượng, quá điểm và kiểu lạ', () => {
    const wall = (cell: number) => ({ type: 'wall', cell });
    expect(checkFort([wall(1), wall(1)], 5)).toContain('trùng');
    expect(checkFort([wall(18)], 5)).toContain('ngoài sân');
    expect(checkFort([wall(4)], 5, [4])).toContain('trùng');
    expect(checkFort([0, 1, 2, 3, 4, 5, 6].map(wall), 25)).toContain('Chỉ đặt được');
    expect(checkFort([{ type: 'toString', cell: 0 }], 5)).toContain('lạ');
    expect(checkFort('x', 5)).toContain('định dạng');
    const pricey = [0, 1, 2, 3].map((cell) => ({ type: 'ballista', cell }));
    expect(checkFort(pricey, 1)).toContain('vượt quá');
    expect(checkFort(pricey, 25)).toHaveLength(4);
  });

  it('bỏ kiểu ngắm sai và trường thừa', () => {
    expect(checkFort([{ type: 'arrow', cell: 0, aim: 'weak', hp: 9e9 }, { type: 'wall', cell: 1, aim: 'weak' }], 5)).toEqual([
      { type: 'arrow', cell: 0, aim: 'weak' },
      { type: 'wall', cell: 1 },
    ]);
  });

  it('mọi bộ dựng sẵn đều hợp lệ ở mọi cấp Thành chính', () => {
    for (const p of FORT_PLANS)
      for (let lv = 1; lv <= 25; lv++)
        for (const blocked of [[], [towerCell('near')], [towerCell('mid')], [towerCell('far')]]) {
          const list = planFort(p.id, lv, blocked);
          expect(checkFort(list, lv, blocked)).toEqual(list);
          expect(fortPoints(list)).toBeGreaterThan(fortBudget(lv) * 0.6);
        }
  });

  it('phe địch lật theo mép phải và giữ đúng ngả', () => {
    const cell = fortCell(2, 1);
    const a = fortPos(cell);
    const b = fortPos(cell, 2600);
    expect(a.x + b.x).toBe(2600);
    expect(b.y).toBe(a.y);
    expect([0, 1, 2].map((r) => routeOf(FORT_FIELD.rowY[r]))).toEqual([0, 1, 2]);
  });
});

describe('Đợt quái theo ngả', () => {
  it('cùng màn và đợt thì luôn giống nhau, khớp bảng trinh sát', () => {
    for (const stage of [1, 4, 9, 20])
      for (let w = 1; w <= 5; w++) {
        const list = fortWave(stage, w, 5);
        expect(fortWave(stage, w, 5)).toEqual(list);
        const seen = scoutWave(stage, w, 5).flatMap((r) => Object.values(r)).reduce((a, b) => a + b, 0);
        expect(seen).toBe(list.reduce((n, u) => n + u.power, 0));
      }
  });

  it('hướng đánh chính thay đổi giữa các đợt và cả ba ngả đều có lúc bị đánh', () => {
    const used = new Set<number>();
    for (let stage = 1; stage <= 6; stage++) for (let w = 1; w <= 5; w++) for (const u of fortWave(stage, w, 5)) used.add(u.route);
    expect([...used].sort()).toEqual([0, 1, 2]);
  });
});

describe('Công sự trong trận', () => {
  it('tường chặn kín ngả của nó, ngả khác vẫn qua được', () => {
    const sim = quiet(defend([{ type: 'wall', cell: fortCell(3, 0) }]));
    const w = fortPos(fortCell(3, 0));
    const stuck = foe(sim, w.x + 200, FORT_FIELD.rowY[0], { speed: 0.1, routeY: FORT_FIELD.rowY[0], atk: 0 });
    const free = foe(sim, w.x + 200, FORT_FIELD.rowY[2], { speed: 0.1, routeY: FORT_FIELD.rowY[2], atk: 0 });
    run(sim, 5000);
    expect(stuck.x).toBeGreaterThan(w.x);
    expect(free.x).toBeLessThan(w.x);
  });

  it('Nỏ Thần chỉ bắn trong ngả, xuyên cả hàng', () => {
    const sim = quiet(defend([{ type: 'ballista', cell: fortCell(0, 1) }]));
    const [y0, y1] = FORT_FIELD.rowY;
    const a = foe(sim, 650, y1, { atk: 0 });
    const b = foe(sim, 800, y1, { atk: 0 });
    const other = foe(sim, 650, y0, { atk: 0 });
    run(sim, 3000);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(other.hp).toBe(other.maxHp);
  });

  it('Trụ Băng làm quái đi chậm', () => {
    const gone = (list: FortPiece[]) => {
      const sim = quiet(defend(list));
      const u = foe(sim, 1000, FORT_FIELD.rowY[1], { speed: 0.05, atk: 0, routeY: FORT_FIELD.rowY[1], enemyType: 'runner' });
      run(sim, 6000);
      return 1000 - u.x;
    };
    expect(gone([{ type: 'frost', cell: fortCell(4, 1) }])).toBeLessThan(gone([]) * 0.75);
  });

  it('bẫy sập đủ số lần rồi biến mất', () => {
    const sim = quiet(defend([{ type: 'trap', cell: fortCell(4, 1) }]));
    const p = fortPos(fortCell(4, 1));
    const u = foe(sim, p.x, p.y, { atk: 0 });
    const evs = run(sim, FORT_DEFS.trap.everyMs * FORT.trapCharges + 1000);
    expect(evs.filter((e) => e.type === 'fort' && e.act === 'trap')).toHaveLength(FORT.trapCharges);
    expect(sim.forts).toHaveLength(0);
    expect(u.hp).toBeLessThan(u.maxHp);
  });

  it('Bóng tốc chạy qua tháp, quái thường dừng lại phá', () => {
    const at = (enemyType: 'runner' | 'grunt') => {
      const sim = quiet(defend([{ type: 'frost', cell: fortCell(3, 1) }]));
      const p = fortPos(fortCell(3, 1));
      const u = foe(sim, p.x + 160, p.y, { enemyType, speed: 0.12, atk: 1, routeY: p.y });
      run(sim, 5000);
      return u.x - p.x;
    };
    expect(at('grunt')).toBeGreaterThan(0);
    expect(at('runner')).toBeLessThan(0);
  });

  it('dựng, nâng bậc, sửa, đổi ngắm và gỡ đều tính vàng', () => {
    const sim = quiet(defend([]));
    sim.gold = 1000;
    const cell = fortCell(1, 1);
    expect(sim.buildFort('arrow', cell)).toBe(true);
    expect(sim.gold).toBe(1000 - FORT_DEFS.arrow.gold);
    expect(sim.buildBlock('arrow', fortCell(2, 1))).toContain('Thợ đang');
    const b = sim.fortAt(cell)!;
    const u = sim.unit(b.unitId)!;
    const hp1 = u.maxHp;
    const up = sim.fortCosts(b).upgrade;
    expect(sim.upgradeFort(b.id)).toBe(true);
    expect(sim.gold).toBe(1000 - FORT_DEFS.arrow.gold - up);
    expect(u.maxHp).toBeGreaterThan(hp1);
    expect(sim.fortCosts(b).repair).toBe(0);
    expect(sim.repairFort(b.id)).toBe(false);
    u.hp = u.maxHp / 2;
    expect(sim.repairFort(b.id)).toBe(true);
    expect(u.hp).toBe(u.maxHp);
    expect(sim.aimFort(b.id, 'weak')).toBe(true);
    expect(b.aim).toBe('weak');
    const before = sim.gold;
    expect(sim.removeFort(b.id)).toBe(true);
    expect(sim.gold).toBeGreaterThan(before);
    expect(sim.fortAt(cell)).toBeUndefined();
  });

  it('không dựng được khi thiếu vàng, ô đã có, hoặc địch đứng sát', () => {
    const cell = fortCell(2, 1);
    const sim = quiet(defend([{ type: 'wall', cell }]));
    sim.gold = 0;
    expect(sim.buildBlock('arrow')).toContain('vàng');
    sim.gold = 999;
    expect(sim.buildBlock('arrow', cell)).toContain('đã có');
    const p = fortPos(fortCell(4, 0));
    foe(sim, p.x, p.y);
    expect(sim.buildBlock('arrow', fortCell(4, 0))).toContain('Địch');
  });

  it('không có tướng: có bố phòng thì thành giữ tốt hơn hẳn để trống', () => {
    const play = (ally: FortPiece[]) => {
      const sim = defend(ally, { stage: 1 });
      sim.setSpeed(1);
      for (let i = 0; i < 6000 && !sim.ended; i++) {
        sim.advance(50);
        sim.consumeEvents();
      }
      return sim;
    };
    const bare = play([]);
    const held = play(planFort(0, 6));
    expect(bare.result?.outcome).toBe('defeat');
    expect(held.waveCleared).toBeGreaterThan(bare.waveCleared);
  });
});

describe('Bên công: ngả đánh và khí tài', () => {
  it('chọn ngả thì quân mới và quân đang có đều đi ngả đó', () => {
    const sim = siege([]);
    sim.gold = 5000;
    sim.summon(0);
    sim.setRoute(2);
    run(sim, 1500);
    sim.summon(0);
    const ys = sim.troops().map((u) => u.routeY);
    expect(ys.length).toBe(2);
    expect(new Set(ys)).toEqual(new Set([FORT_FIELD.rowY[2]]));
  });

  it('khí tài trừ vàng, có thời gian chờ và phá được công sự', () => {
    const cell = fortCell(5, 0);
    const sim = siege([{ type: 'wall', cell }], { fort: { enemy: [{ type: 'wall', cell }], enemyLevel: 1, route: 0 } });
    sim.gold = 1000;
    expect(sim.callEngine('trebuchet')).toBe(true);
    expect(sim.gold).toBe(1000 - ENGINE_DEFS.trebuchet.gold);
    expect(sim.engineBlock('ram')).toContain('Xưởng');
    const t = sim.units.find((u) => u.kind === ENGINE_KIND.trebuchet)!;
    const wall = sim.unit(sim.fortAt(cell, 'enemy')!.unitId)!;
    t.x = wall.x - 500;
    t.hp = t.maxHp = 1e7;
    run(sim, 9000);
    expect(wall.hp).toBeLessThan(wall.maxHp);
  });

  it('Xe Khiên giảm sát thương công sự cho quân đi sát', () => {
    const lost = (cover: boolean) => {
      const sim = siege([{ type: 'catapult', cell: fortCell(0, 1) }]);
      const p = sim.fortAt(fortCell(0, 1), 'enemy')!;
      sim.gold = 5000;
      sim.summon(0);
      const u = sim.troops()[0];
      const at = () => Object.assign(u, { x: p.x - 400, y: p.y, routeY: p.y, speed: 0, hp: 1e6, maxHp: 1e6, atk: 0 });
      at();
      if (cover) {
        sim.callEngine('mantlet');
        const m = sim.units.find((o) => o.kind === ENGINE_KIND.mantlet)!;
        Object.assign(m, { x: p.x - 400, y: p.y, speed: 0, hp: 1e7, maxHp: 1e7 });
      }
      const boom: number[] = [];
      let hp = u.hp;
      for (let t = 0; t < 4000 && !boom.length; t += 50) {
        sim.advance(50);
        if (u.hp < hp) boom.push(hp - u.hp);
        hp = u.hp;
      }
      return boom[0];
    };
    expect(lost(true) / lost(false)).toBeCloseTo(MANTLET_COVER.take, 1);
  });

  it('pháo đài máy chừa ô của Trụ Hộ Thành', () => {
    for (let p = 1; p <= 15; p++) {
      const f = fortOfSiege(p * 6, p);
      expect(f.enemy.some((x) => x.cell === fortCell(3, 1))).toBe(false);
      expect(f.towerFromEdge).toBe(790);
    }
  });
});

describe('Nén sức tướng', () => {
  it('tướng cấp cao vẫn mạnh hơn nhưng chênh lệch nhỏ đi nhiều', () => {
    const lo = fortHeroStats('kael', 10, 30);
    const hi = fortHeroStats('kael', 90, 30);
    const raw = heroStats('kael', 90).atk / heroStats('kael', 10).atk;
    expect(hi.atk).toBeGreaterThan(lo.atk);
    expect(hi.atk / lo.atk).toBeLessThan(raw ** 0.4);
  });

  it('trận không bật công sự giữ nguyên chỉ số cũ', () => {
    const sim = new DefenseSim({ mode: 'defense', stage: 3, castleLevel: 6, seed: 5, commander: { heroId: 'kael', level: 40 } });
    expect(sim.fort).toBe(false);
    expect(sim.heroBase('kael', 40)).toEqual(heroStats('kael', 40));
    expect(sim.buildBlock('arrow')).toBeTruthy();
    expect(sim.engineBlock('ram')).toBeTruthy();
  });
});

describe('Đấu người chơi và bản lưu', () => {
  const src = pvpSource({ civ: 'tamquoc', heroes: { roster: { lubu: { level: 40, xp: 0 } } }, army: { levels: {} }, buildings: [{ type: 'townhall', level: 9 }] });

  it('trận hình có công sự hợp lệ, đè lên trụ thì bị từ chối', () => {
    const f = suggestFormation(src);
    expect(checkFormation(f, src)).toEqual(f);
    expect(typeof checkFormation({ ...f, fort: [{ type: 'wall', cell: towerCell('mid') }] }, src)).toBe('string');
    expect(typeof checkFormation({ ...f, fort: [0, 1, 2, 3].map((cell) => ({ type: 'ballista', cell })).concat([4, 5].map((cell) => ({ type: 'catapult', cell }))) }, src)).toBe('string');
  });

  it('trận hình cũ thiếu công sự vẫn dựng được trận', () => {
    const { fort: _bo, ...old } = suggestFormation(src);
    expect(checkFormation(old, src)).toEqual(old);
    const d = buildDefense(old, src);
    expect(d.fort!.length).toBeGreaterThan(0);
    const { fort: _bo2, ...oldServer } = d;
    const sim = new DefenseSim({ mode: 'defense', stage: 1, castleLevel: 9, troopLevels: TROOPS, seed: 1, lane: pvpLaneFoe(oldServer), fort: pvpFortSetup(oldServer) });
    expect(sim.forts.filter((b) => b.side === 'enemy').length).toBeGreaterThan(0);
  });

  it('bản lưu giữ bố phòng, bỏ bố phòng hỏng, bản cũ không có thì để trống', () => {
    const fort = planFort(2, 10);
    expect(sanitizeArmy({ levels: {}, bestStage: 0, fort }).fort).toEqual(fort);
    expect(sanitizeArmy({ levels: {}, bestStage: 0, fort: [{ type: 'x', cell: 0 }] }).fort).toBeUndefined();
    const save = createDefaultSave();
    expect(sanitizeV2(save)!.army.fort).toBeUndefined();
    save.army.fort = fort;
    expect(sanitizeV2(JSON.parse(JSON.stringify(save)))!.army.fort).toEqual(fort);
  });
});
