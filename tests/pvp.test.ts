import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { civTroops, troopStats } from '../src/config/army';
import { castleStats } from '../src/config/defense';
import type { HeroId } from '../src/config/heroes';
import { LANE_FIELD } from '../src/config/lane';
import {
  botDefense,
  buildDefense,
  cellPos,
  checkFormation,
  lootOf,
  PVP,
  pvpLaneFoe,
  pvpSource,
  ratingStakes,
  suggestFormation,
  type PvpDefense,
} from '../src/config/pvp';
import { trimRewardLog } from '../src/systems/learning/RewardService';
import { damageUnit } from '../src/battle/defense/combat';

const save = {
  civ: 'tamquoc',
  heroes: { roster: { lubu: { level: 40, xp: 0 }, chucuoi: { level: 999 }, la: { level: 5 } } },
  army: { levels: {} },
  buildings: [{ type: 'townhall', level: 9 }, { type: 'forge', level: 6 }],
  resources: { gold: 11_000, wood: 900, stone: 1_000_000, knowledge: 9999 },
};
const src = pvpSource(save);

const mk = (d: PvpDefense, seed = 3, level = 40) =>
  new DefenseSim({ mode: 'defense', stage: 1, castleLevel: 10, troopLevels: Array(20).fill(10), commander: { heroId: 'wukong', level }, lane: pvpLaneFoe(d), seed });

describe('Luật đấu người chơi', () => {
  it('đọc cấp từ bản lưu, kẹp số quá lớn và bỏ tướng lạ', () => {
    expect(src.castleLevel).toBe(9);
    expect(src.heroes).toEqual({ lubu: 40, chucuoi: 100 });
    expect(src.troopPower).toBe(23);
    expect(pvpSource(null).castleLevel).toBe(1);
  });

  it('trận hình gợi ý hợp lệ, trận hình sai bị từ chối', () => {
    const f = suggestFormation(src);
    expect(checkFormation(f, src)).toEqual(f);
    expect(checkFormation({ ...f, guards: [{ hero: 'kael', cell: 0 }] }, src)).toBeTypeOf('string');
    expect(checkFormation({ ...f, guards: [f.guards[0], f.guards[0]] }, src)).toBeTypeOf('string');
    expect(checkFormation({ ...f, guards: [{ hero: 'lubu', cell: f.troops[0].cell }] }, src)).toBeTypeOf('string');
    expect(checkFormation({ ...f, guards: [{ hero: 'lubu', cell: 15 }] }, src)).toBeTypeOf('string');
    expect(checkFormation({ ...f, guards: [] }, src)).toBeTypeOf('string');
    expect(checkFormation({ ...f, troops: [{ kind: civTroops('longtoc')[0].kind, cell: 14 }] }, src)).toBeTypeOf('string');
    expect(checkFormation({ ...f, tower: 'toString' }, src)).toMatchObject({ tower: 'mid' });
  });

  it('cướp 10% phần vượt mức an toàn, có trần, không lấy Tri thức', () => {
    expect(lootOf(src.resources)).toEqual({ gold: 1000, stone: PVP.lootCap });
  });

  it('thắng người mạnh hơn được nhiều điểm hơn, không trừ quá số điểm đang có', () => {
    expect(ratingStakes(1000, 1300).gain).toBeGreaterThan(ratingStakes(1000, 1000).gain);
    expect(ratingStakes(1000, 1000, true).gain).toBe(ratingStakes(1000, 1000).gain / 2);
    expect(ratingStakes(2, 1000).loss).toBeLessThanOrEqual(2);
  });

  it('đối thủ máy xác định theo hạt giống và có trận hình hợp lệ ở mọi cấp', () => {
    expect(botDefense(50, 7)).toEqual(botDefense(50, 7));
    for (const lv of [1, 14, 39, 100]) for (let s = 0; s < 12; s++) expect(botDefense(lv, s).defense.guards.length).toBeGreaterThan(0);
  });

  it('nhật ký thưởng chỉ giữ 60 bản ghi đấu người chơi và không đẩy mất loại khác', () => {
    const rec = (id: string) => ({ id, source: 'x', at: 0, resources: {} });
    const out = trimRewardLog([rec('daily:1'), ...Array.from({ length: 90 }, (_, i) => rec(`pvp:${i}`)), rec('tower:floor:1')]);
    expect(out.filter((r) => r.id.startsWith('pvp:'))).toHaveLength(60);
    expect(out.some((r) => r.id === 'daily:1') && out.some((r) => r.id === 'pvp:89')).toBe(true);
  });
});

describe('Trận đấu người chơi', () => {
  const def = buildDefense(suggestFormation(src), src);

  it('dựng đúng chỗ, đúng cấp, không tăng sức bên thủ', () => {
    const sim = mk(def);
    expect(sim.foeCastle!.maxHp).toBe(castleStats(9).hp);
    expect(sim.bastion!.x).toBe(LANE_FIELD.width - 790);
    expect(sim.army('enemy')).toHaveLength(def.troops.length);
    const t = def.troops[0];
    const u = sim.army('enemy')[0];
    expect({ x: u.x, y: u.y }).toEqual(cellPos(t.cell));
    expect(u.maxHp).toBe(Math.round(troopStats(t.kind, t.level, def.troopPower).hp));
    expect(sim.guardHeroes().map((g) => g.x)).toEqual(def.guards.map((g) => cellPos(g.cell).x));
  });

  it('lính đóng trận đứng yên khi chưa có địch, đánh khi địch tới gần', () => {
    const sim = mk(def);
    const u = sim.army('enemy')[0];
    const home = { ...u.post! };
    sim.run(3000);
    expect(Math.hypot(u.x - home.x, u.y - home.y)).toBeLessThan(10);
    const c = sim.units.find((x) => x.hero)!;
    c.x = home.x - 60;
    c.y = home.y;
    const hp = c.hp;
    sim.run(4000);
    expect(c.hp).toBeLessThan(hp);
  });

  // Mô phỏng trọn 6 phút, chạy chung cả bộ trên máy bận có thể quá 5 giây mặc định.
  it('hết giờ thì bên công thua, phá thành thì thắng', { timeout: 20_000 }, () => {
    const sim = mk(def);
    sim.castle.hp = sim.castle.maxHp = 1e9;
    sim.foeCastle!.hp = sim.foeCastle!.maxHp = 1e9;
    sim.run(PVP.timeLimitMs + 1000);
    expect(sim.result?.outcome).toBe('defeat');
    const win = mk(def);
    win.foeCastle!.hp = 0;
    win.run(100);
    expect(win.result?.outcome).toBe('victory');
  });

  it('tướng nào cũng trấn thủ được, kể cả Megumi', () => {
    const d: PvpDefense = { ...def, guards: [{ heroId: 'megumi', level: 80, cell: 6 }] };
    const sim = mk(d, 5, 30);
    const g = sim.enemies().find((u) => u.guard)!;
    const c = sim.units.find((x) => x.hero)!;
    c.hp = c.maxHp = 1e8;
    const skills = new Set<string>();
    for (let i = 0; i < 400; i++) {
      c.x = g.x - 100;
      c.y = g.y;
      sim.run(50);
      for (const e of sim.consumeGuardEvents()) if (e.type === 'assist') skills.add(e.skillId ?? '');
    }
    expect(skills.size).toBeGreaterThan(1);
  });
});

describe('Tướng trấn thủ dùng bộ chiêu thật', () => {
  const solo = (heroId: HeroId, extra: Partial<PvpDefense> = {}): PvpDefense => ({
    castleLevel: 20,
    guards: [{ heroId, level: 100, cell: 7 }],
    troops: [],
    troopPower: 0,
    tower: 'near',
    ...extra,
  });
  /** Thả lính ta cạnh tướng trấn thủ rồi chạy trận, gọi `look` sau mỗi bước. */
  const run = (sim: DefenseSim, look: () => void, ms = 25_000) => {
    const g = sim.units.find((u) => u.guard)!;
    sim.setOrder('attack');
    for (let t = 0; t < ms && !sim.ended; t += 50) {
      if (t % 5000 === 0) {
        sim.gold = 99_999;
        for (let i = 0; i < 4; i++) sim.summon(0);
        for (const u of sim.troops()) Object.assign(u, { x: g.x - 130, y: g.y, hp: u.maxHp * 50, maxHp: u.maxHp * 50 });
      }
      sim.run(50);
      look();
    }
    return g;
  };

  it('Kael hóa rồng khi có địch, gục thì hết dạng rồng', () => {
    const sim = mk(solo('kael'), 3, 100);
    const seen = new Set<string>();
    const g = run(sim, () => sim.consumeGuardEvents().forEach((e) => seen.add(e.type === 'assist' ? e.skillId! : e.type)));
    expect(g.guard!.dragon).toBe(true);
    expect(sim.guardHeroes()[0].dragon).toBe(true);
    for (const k of ['transform', 'longthan', 'cuonglong', 'parry']) expect(seen).toContain(k);
    damageUnit(sim, g, 1e9);
    expect(g.alive).toBe(false);
    expect(g.guard!.dragon).toBe(false);
  });

  it('Megumi gọi đúng thức thần đã thu phục, thức thần đánh quân công, Megumi gục thì về bóng', () => {
    const sim = mk(solo('megumi', { shikigami: ['divineDogs', 'nue'] }), 3, 100);
    const ids = new Set<string>();
    let hits = 0;
    const g = run(sim, () => {
      for (const u of sim.shikiUnits('enemy')) ids.add(u.shiki!.id);
      for (const e of sim.consumeEvents()) if (e.type === 'hit' && sim.unit(e.attacker)?.shiki) {
        hits++;
        expect(sim.unit(e.target)?.side ?? 'ally').toBe('ally');
      }
    });
    expect([...ids].sort()).toEqual(['divineDogs', 'nue']);
    expect(hits).toBeGreaterThan(0);
    expect(sim.shikiUnits()).toHaveLength(0);
    damageUnit(sim, g, 1e9);
    expect(sim.shikiUnits('enemy')).toHaveLength(0);
  });

  it('cả sáu thức thần và Mahoraga chạy được ở phe thủ, kể cả khi hai bên cùng có Megumi', () => {
    const all = ['divineDogs', 'toad', 'nue', 'maxElephant', 'roundDeer', 'mahoraga'] as const;
    const owned = Object.fromEntries(all.map((id) => [id, true]));
    const sim = new DefenseSim({
      mode: 'defense', stage: 1, castleLevel: 25, troopLevels: Array(20).fill(25), commander: { heroId: 'kael', level: 100 },
      allies: [{ heroId: 'megumi', level: 100 }], shikigami: owned, lane: pvpLaneFoe(solo('megumi', { shikigami: [...all] })), seed: 9,
    });
    sim.setOrder('attack');
    const foe = new Set<string>();
    const mine = new Set<string>();
    run(sim, () => {
      for (const u of sim.shikiUnits('enemy')) foe.add(u.shiki!.id);
      for (const u of sim.shikiUnits()) mine.add(u.shiki!.id);
    }, 90_000);
    expect(foe).toContain('mahoraga');
    expect(mine.size).toBeGreaterThan(0);
    for (const u of sim.units) expect(Number.isFinite(u.hp) && Number.isFinite(u.x)).toBe(true);
  });

  it('Chú Cuội đưa trận lên Lãnh Địa Mặt Trăng, hồi máu bên thủ', () => {
    const sim = mk(solo('chucuoi'), 3, 100);
    let moon = false;
    let fx = false;
    run(sim, () => {
      moon ||= sim.isFoeMoonActive();
      for (const e of sim.consumeEvents()) if (e.type === 'heroFx' && e.fx === 'moonDomain') fx = true;
    });
    expect(moon && fx).toBe(true);
    expect(sim.isMoonDomainActive()).toBe(false);
  });

  it('trận thủ mang theo thức thần trong bản lưu, chỉ khi có Megumi', () => {
    const own = pvpSource({ ...save, heroes: { roster: { megumi: { level: 50 }, lubu: { level: 9 } }, shikigami: { nue: true, la: true } } });
    const f = (hero: HeroId) => ({ guards: [{ hero, cell: 7 }], troops: [], tower: 'mid' as const });
    expect(buildDefense(f('megumi'), own).shikigami).toEqual(['divineDogs', 'nue']);
    expect(buildDefense(f('lubu'), own).shikigami).toBeUndefined();
  });
});
