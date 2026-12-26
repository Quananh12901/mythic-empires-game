import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim, type DefenseEvent } from '../src/battle/DefenseSim';
import { VANLONG_TUNING, vanlongGrow } from '../src/config/vanlong';
import { HEROES, heroesOfCiv, heroTierOf } from '../src/config/heroes';
import { createDefaultSave, sanitizeHeroes } from '../src/systems/SaveManager';

describe('Vân Long (rồng phương Đông, Long Tộc)', () => {
  it('đăng ký Vân Long thuộc Long Tộc, 5 bậc, đủ 6 chiêu', () => {
    expect(HEROES.vanlong.civ).toBe('longtoc');
    expect(heroesOfCiv('longtoc')).toEqual(['kael', 'vanlong', 'nhaiti']);
    expect(HEROES.vanlong.tierNames).toEqual(['Ấu Long', 'Tiểu Long', 'Thủy Long', 'Lôi Long', 'Thần Long']);
    expect([1, 21, 41, 61, 81].map((lv) => heroTierOf(lv, HEROES.vanlong))).toEqual([1, 2, 3, 4, 5]);
    expect(HEROES.vanlong.skills.map((s) => s.unlockLevel)).toEqual([1, 1, 21, 41, 61, 81]);
    expect(HEROES.vanlong.skills.map((s) => s.id)).toEqual([
      'thuytuc',
      'thuylongquyen',
      'longchau',
      'vanlonghothe',
      'cuuthienloivu',
      'thanlongchiuy',
    ]);
    expect(HEROES.vanlong.base.range).toBeGreaterThanOrEqual(260);
  });

  it('bản lưu Long Tộc cũ có thêm Vân Long, Kael vẫn dẫn đầu', () => {
    const h = sanitizeHeroes({ roster: { kael: { level: 30, xp: 0 } }, team: ['kael', null, null, null, null] }, 'longtoc');
    expect(h.roster.vanlong).toEqual({ level: 1, xp: 0 });
    expect(h.roster.kael.level).toBe(30);
    expect(h.team[0]).toBe('kael');
    expect(createDefaultSave(1000, 'longtoc').heroes.roster.vanlong).toEqual({ level: 1, xp: 0 });
  });

  const foe = (x: number, hpMult = 600) => ({ name: 'Bia', look: 'shadowBoss', hpMult, atkMult: 0, x, y: 460 });

  it('đánh từ xa: đứng cách đối thủ mà vẫn trúng tia nước', () => {
    const sim = new BattleSim({ heroId: 'vanlong', level: 1, drop: { x: 300, y: 460 }, enemies: [foe(560)] });
    const target = sim.enemies()[0];
    let gapAtHit = -1;
    sim.on((e) => {
      if (e.type === 'hit' && e.kind === 'vanlongBasic' && gapAtHit < 0) gapAtHit = Math.abs(target.x - sim.hero.x);
    });
    sim.run(3000);
    expect(gapAtHit).toBeGreaterThan(180);
  });

  it('Thủy Long Quyển kéo đối thủ lại gần nhưng không kéo qua rồng', () => {
    const sim = new BattleSim({ heroId: 'vanlong', level: 90, drop: { x: 300, y: 460 }, enemies: [foe(520)] });
    const target = sim.enemies()[0];
    // Đối thủ đứng yên để chỉ đo lực kéo của vòi nước, không tính bước đi của nó.
    target.moveSpeed = 0;
    const gap0 = Math.abs(target.x - sim.hero.x);
    expect(sim.requestSkill1()).toBe(true);
    sim.run(VANLONG_TUNING.thuylongquyen.duration + 30);
    const gap1 = Math.abs(target.x - sim.hero.x);
    expect(sim.log.filter((e) => e.type === 'hit' && e.kind === 'vanlongVortex').length).toBe(VANLONG_TUNING.thuylongquyen.ticks);
    expect(gap1).toBeLessThan(gap0);
    expect(target.x).toBeGreaterThan(sim.hero.x);
    expect(gap1).toBeGreaterThanOrEqual(VANLONG_TUNING.thuylongquyen.minGap);
  });

  it('Long Châu 0 tầng vẫn gây sát thương hữu hạn, 10 tầng mạnh hơn, bắn xong ngọc về 0', () => {
    expect(BattleSim.longchauMult(0)).toBe(VANLONG_TUNING.longchau.baseMult);
    expect(Number.isFinite(BattleSim.longchauMult(Number.NaN))).toBe(true);
    expect(BattleSim.longchauMult(10)).toBeGreaterThan(BattleSim.longchauMult(0));
    expect(BattleSim.longchauMult(99)).toBe(BattleSim.longchauMult(10));

    const sim = new BattleSim({ heroId: 'vanlong', level: 90, drop: { x: 300, y: 460 }, enemies: [foe(520), foe(600)] });
    sim.hero.pearl = 0;
    expect(sim.requestSkill2()).toBe(true);
    sim.run(VANLONG_TUNING.longchau.duration + 30);
    const bolts = sim.log.filter((e) => e.type === 'hit' && e.kind === 'vanlongBolt');
    expect(bolts.length).toBe(2);
    for (const b of bolts) if (b.type === 'hit') expect(b.damage).toBeGreaterThan(0);
    expect(sim.pearlStacks()).toBe(0);
  });

  it('đòn trúng nạp tầng ngọc khi đã mở Long Châu', () => {
    const sim = new BattleSim({ heroId: 'vanlong', level: 30, drop: { x: 300, y: 460 }, enemies: [foe(560)] });
    sim.run(4000);
    expect(sim.pearlStacks()).toBeGreaterThan(0);
    const low = new BattleSim({ heroId: 'vanlong', level: 15, drop: { x: 300, y: 460 }, enemies: [foe(560)] });
    low.run(4000);
    expect(low.pearlStacks()).toBe(0);
  });

  it('Cửu Thiên Lôi Vũ trúng mọi đối thủ trên chiến trường', () => {
    const sim = new BattleSim({ heroId: 'vanlong', level: 90, drop: { x: 200, y: 460 }, startEnergy: 100, enemies: [foe(500), foe(900), foe(1100)] });
    expect(sim.requestSkill3()).toBe(true);
    sim.run(VANLONG_TUNING.cuuthienloivu.duration + 50);
    const struck = new Set(sim.log.filter((e) => e.type === 'hit' && e.kind === 'vanlongStorm').map((e) => (e.type === 'hit' ? e.target : -1)));
    expect(struck.size).toBe(3);
  });

  it('nội tại cấp 81: sét lên đối thủ ướt mạnh hơn đối thủ khô', () => {
    const bolt = (wet: boolean) => {
      const sim = new BattleSim({ heroId: 'vanlong', level: 90, drop: { x: 300, y: 460 }, enemies: [foe(520, 5000)] });
      sim.hero.pearl = 0;
      if (wet) sim.enemies()[0].wetUntil = 1e9;
      sim.requestSkill2();
      sim.run(VANLONG_TUNING.longchau.duration + 30);
      const h = sim.log.find((e) => e.type === 'hit' && e.kind === 'vanlongBolt');
      return h && h.type === 'hit' ? h.damage : 0;
    };
    expect(bolt(true)).toBeGreaterThan(bolt(false));
  });

  it('rồng con nhỏ, lớn dần tới Thần Long; bậc lạ vẫn ra số hợp lệ', () => {
    const g = [1, 2, 3, 4, 5].map(vanlongGrow);
    for (let i = 1; i < g.length; i++) expect(g[i]).toBeGreaterThan(g[i - 1]);
    expect(vanlongGrow(3)).toBe(1);
    expect(vanlongGrow(0)).toBe(g[0]);
    expect(vanlongGrow(9)).toBe(g[4]);
    expect(Number.isFinite(vanlongGrow(Number.NaN))).toBe(true);
  });

  it('làm tướng thống lĩnh Bảo vệ thành: phun nước trúng quái từ xa', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, seed: 3, commander: { heroId: 'vanlong', level: 40 } });
    const hits: Extract<DefenseEvent, { type: 'hit' }>[] = [];
    const end = s.time + 40_000;
    while (s.time < end && !s.ended) {
      s.run(100);
      for (const e of s.consumeEvents()) if (e.type === 'hit' && e.attacker === s.commander!.id) hits.push(e);
    }
    expect(hits.length).toBeGreaterThan(3);
    // Quái lao vào áp sát sau đó, nhưng phát mở màn phải bắn từ xa chứ không chạy vào đấm.
    expect(Math.abs(hits[0].x - hits[0].fromX)).toBeGreaterThan(200);
  });

  it('Thủy Long Quyển: đối thủ đứng sát vẫn bị cuốn, xoáy dựng trước mặt rồng chứ không đè lên rồng', () => {
    const sim = new BattleSim({ heroId: 'vanlong', level: 90, drop: { x: 300, y: 460 }, enemies: [foe(360)] });
    const seen: { toX: number; x: number }[] = [];
    sim.on((e) => {
      if (e.type === 'heroSkill' && e.slot === 1) seen.push({ toX: e.toX, x: e.x });
    });
    sim.enemies()[0].moveSpeed = 0;
    expect(sim.requestSkill1()).toBe(true);
    sim.run(VANLONG_TUNING.thuylongquyen.duration + 30);
    expect(Math.abs(seen[0].toX - seen[0].x)).toBeGreaterThanOrEqual(VANLONG_TUNING.thuylongquyen.radius);
    expect(sim.log.filter((e) => e.type === 'hit' && e.kind === 'vanlongVortex').length).toBe(VANLONG_TUNING.thuylongquyen.ticks);
  });

  it('Cửu Thiên Lôi Vũ không tự hoàn năng lượng và không nạp đầy ngọc khi đánh đông đối thủ', () => {
    const foes = [500, 560, 620, 680].map((x) => foe(x));
    const sim = new BattleSim({ heroId: 'vanlong', level: 90, drop: { x: 200, y: 460 }, startEnergy: 50, enemies: foes });
    sim.hero.pearl = 0;
    for (const e of sim.enemies()) e.moveSpeed = 0;
    expect(sim.requestSkill3()).toBe(true);
    sim.run(VANLONG_TUNING.cuuthienloivu.duration + 50);
    expect(sim.hero.energy).toBeLessThan(VANLONG_TUNING.cuuthienloivu.cost);
    expect(sim.pearlStacks()).toBeLessThan(VANLONG_TUNING.longchau.maxPearl);
  });

  it('mưa sấm dừng khi trận đã kết thúc', () => {
    const sim = new BattleSim({ heroId: 'vanlong', level: 90, drop: { x: 200, y: 460 }, startEnergy: 100, enemies: [foe(600, 0.001)] });
    sim.requestSkill3();
    sim.run(VANLONG_TUNING.cuuthienloivu.duration + 300);
    expect(sim.log.filter((e) => e.type === 'hit' && e.kind === 'vanlongStorm').length).toBe(1);
  });

  it('dưới cấp 81 không có ướt, sét không được cộng thêm', () => {
    const bolt = (wet: boolean) => {
      const sim = new BattleSim({ heroId: 'vanlong', level: 70, drop: { x: 300, y: 460 }, enemies: [foe(520, 5000)] });
      sim.hero.pearl = 0;
      if (wet) sim.enemies()[0].wetUntil = 1e9;
      sim.requestSkill2();
      sim.run(VANLONG_TUNING.longchau.duration + 30);
      const h = sim.log.find((e) => e.type === 'hit' && e.kind === 'vanlongBolt');
      return h && h.type === 'hit' ? h.damage : 0;
    };
    expect(bolt(true)).toBe(bolt(false));
    const sim = new BattleSim({ heroId: 'vanlong', level: 70, drop: { x: 300, y: 460 }, enemies: [foe(560)] });
    sim.run(3000);
    expect(sim.enemies()[0].wetUntil).toBe(0);
  });
});
