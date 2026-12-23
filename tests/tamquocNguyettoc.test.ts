import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { pickSheetHeroFrame } from '../src/battle/HeroSheetRig';
import { civTroops, factionTroops } from '../src/config/army';
import { textureFor } from '../src/config/buildings';
import { chucuoiAscendLift } from '../src/config/chucuoi';
import { CIVS } from '../src/config/civilizations';
import { HEROES, heroTierOf } from '../src/config/heroes';
import { LUBU_TUNING, lubuLeapLift } from '../src/config/lubu';
import spriteMeta from '../src/config/spriteMeta.json';
import { createDefaultSave } from '../src/systems/SaveManager';

describe('Tam Quốc (Lữ Bố) & Nguyệt Tộc (Chú Cuội)', () => {
  it('đăng ký đúng 2 nền văn minh mới, màu chủ đạo và 5 bậc Nhà chính riêng', () => {
    expect(CIVS.tamquoc.color).toBe('#c8322b');
    expect(CIVS.nguyettoc.color).toBe('#4fd1c5');
    expect(HEROES.lubu.civ).toBe('tamquoc');
    expect(HEROES.chucuoi.civ).toBe('nguyettoc');

    const meta = spriteMeta as Record<string, { file?: string; baseWidth?: number }>;
    for (const [civ, prefix] of [
      ['tamquoc', 'tamquoc_townhall'],
      ['nguyettoc', 'nguyettoc_townhall'],
    ] as const) {
      for (let tier = 1; tier <= 5; tier++) {
        const lv = (tier - 1) * 5 + 1;
        const key = textureFor('townhall', lv, civ);
        expect(key).toBe(`${prefix}_t${tier}`);
        expect(meta[key]?.file).toBe(`${key}.webp`);
        expect(meta[key]?.baseWidth).toBeGreaterThan(300);
      }
    }

    expect(createDefaultSave(1000, 'tamquoc').heroes.team[0]).toBe('lubu');
    expect(createDefaultSave(1000, 'nguyettoc').heroes.team[0]).toBe('chucuoi');
  });

  it('cả Lữ Bố và Chú Cuội đều đổi đúng 5 bậc tiến hóa và chọn khung kỹ năng riêng', () => {
    for (const id of ['lubu', 'chucuoi'] as const) {
      const tiers = [1, 21, 41, 61, 81].map((lv) => heroTierOf(lv, HEROES[id]));
      expect(tiers).toEqual([1, 2, 3, 4, 5]);
      for (let t = 1; t <= 5; t++) {
        expect(pickSheetHeroFrame(id, t, 'idle', 0).texKey).toBe(`sh-${id}-t${t}`);
        expect(pickSheetHeroFrame(id, t, 'run', 120).frame).toBeGreaterThanOrEqual(4);
        expect(pickSheetHeroFrame(id, t, 'basic', 300, 520).frame).toBeGreaterThanOrEqual(8);
        expect(pickSheetHeroFrame(id, t, 'skill1', 200, 550).texKey).toBe(t === 3 ? `sh-${id}-skills` : `sh-${id}-skills-t${t}`);
      }
      // Ô 3 là thế thủ khom người: không được lẫn vào vòng đứng thở.
      const breath = new Set(Array.from({ length: 200 }, (_, i) => pickSheetHeroFrame(id, 5, 'idle', i * 37).frame));
      expect([...breath].sort()).toEqual([0, 1, 2]);
      expect(pickSheetHeroFrame(id, 5, 'skill2', 350, 700).frame).toBeGreaterThanOrEqual(4);
      expect(pickSheetHeroFrame(id, 5, 'skill3', 600, 1120).frame).toBeGreaterThanOrEqual(8);
    }
  });

  it('Lữ Bố: Chiêu 1 đẩy lùi, Chiêu 2 thiêu đốt theo giây, Chiêu 3 nhảy nện làm choáng và không tạo phân thân', () => {
    const sim = new BattleSim({
      heroId: 'lubu',
      level: 100,
      drop: { x: 300, y: 460 },
      startEnergy: 100,
      enemies: [{ name: 'Bia Thử', look: 'shadowBoss', hpMult: 500, atkMult: 0.05, x: 460, y: 460 }],
    });
    const foe = sim.enemies()[0];

    // 1. Xích Thố Đột Kích: lao tới + đẩy lùi kẻ địch
    const startFoeX = foe.x;
    expect(sim.requestSkill1()).toBe(true);
    sim.run(650);
    expect(sim.hero.x).toBeGreaterThan(380);
    expect(foe.x).toBeGreaterThan(startFoeX);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'lubuSkill1')).toBe(true);

    // 2. Bá Vương Trảm: gây sát thương rộng + thiêu đốt nhiều nhịp
    expect(sim.requestSkill2()).toBe(true);
    sim.run(800);
    expect(foe.burnUntil).toBeGreaterThan(sim.time);
    sim.run(2200);
    const burnHits = sim.log.filter((e) => e.type === 'hit' && e.kind === 'lubuBurn');
    expect(burnHits.length).toBeGreaterThanOrEqual(2);

    // 3. Ma Thần Giáng Thế: nhảy cao + làm choáng địch 2,2 giây
    expect(lubuLeapLift(LUBU_TUNING.mathan.leapPeakAt)).toBeGreaterThan(80);
    sim.hero.energy = 100;
    expect(sim.requestSkill3()).toBe(true);
    sim.run(800);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'lubuSkill3')).toBe(true);
    expect(foe.stunnedUntil).toBeGreaterThan(sim.time + 1500);
    expect(sim.activeClones()).toHaveLength(0);
  });

  it('Chú Cuội: Chiêu 1 tăng tốc chạy, Chiêu 2 làm chậm, Chiêu 3 mở Lãnh Địa Mặt Trăng đúng 15 giây rồi tắt sạch', () => {
    const sim = new BattleSim({
      heroId: 'chucuoi',
      level: 100,
      drop: { x: 300, y: 460 },
      startEnergy: 100,
      enemies: [{ name: 'Mộc Nhân', look: 'shadowBoss', hpMult: 600, atkMult: 0.1, x: 470, y: 460 }],
    });
    const foe = sim.enemies()[0];

    // 1. Nguyệt Ảnh Lướt: lướt + tăng tốc chạy
    expect(sim.requestSkill1()).toBe(true);
    sim.run(600);
    expect(sim.hero.hasteUntil).toBeGreaterThan(sim.time);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'chucuoiSkill1')).toBe(true);

    // 2. Trảm Cành Đa: làm chậm địch
    expect(sim.requestSkill2()).toBe(true);
    sim.run(760);
    expect(foe.slowedUntil).toBeGreaterThan(sim.time);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'chucuoiSkill2')).toBe(true);

    // 3. Cây Đa Lên Trăng: bay lơ lửng + mở Lãnh Địa Mặt Trăng 15 giây, sát thương trăng + hồi máu đồng minh
    expect(chucuoiAscendLift(580)).toBeGreaterThan(30);
    sim.hero.hp = Math.floor(sim.hero.maxHp * 0.6);
    const hpBefore = sim.hero.hp;
    sim.hero.energy = 100;
    expect(sim.requestSkill3()).toBe(true);
    sim.run(500);
    expect(sim.isMoonDomainActive()).toBe(true);

    // Chạy 3,2 giây trong Lãnh Địa Mặt Trăng: có sát thương ánh trăng và hồi máu Chú Cuội
    sim.run(3200);
    expect(sim.isMoonDomainActive()).toBe(true);
    expect(sim.log.filter((e) => e.type === 'hit' && e.kind === 'moonDot').length).toBeGreaterThanOrEqual(3);
    expect(sim.hero.hp).toBeGreaterThan(hpBefore);

    // Còn mở trước mốc 15 giây, chạy qua mốc thì Lãnh Địa Mặt Trăng tự tắt hoàn toàn, không kẹt state
    sim.run(10_000);
    expect(sim.isMoonDomainActive()).toBe(true);
    expect(sim.log.some((e) => e.type === 'moonDomain' && e.on === false)).toBe(false);
    sim.run(2400);
    expect(sim.isMoonDomainActive()).toBe(false);
    expect(sim.log.some((e) => e.type === 'moonDomain' && e.on === false)).toBe(true);
  });

  it('4 loại lính Nguyệt Tộc hoạt động ở cả Đấu trường và Thủ thành; Tiên Nữ Quảng Hàn vừa đánh xa vừa hồi máu', () => {
    const moonTroops = civTroops('nguyettoc');
    expect(moonTroops.map((d) => d.id)).toEqual(['codahove', 'thongockiem', 'nguyetcungthu', 'tiennuquanghan']);
    expect(factionTroops('chucuoi')).toHaveLength(4);

    // Đấu trường: gọi Tiên Nữ Quảng Hàn (kind = 15), vừa gây sát thương vừa hồi máu tướng đang mất máu
    const arena = new BattleSim({
      heroId: 'chucuoi',
      level: 20,
      drop: { x: 300, y: 460 },
      enemies: [{ name: 'Bia', look: 'shadow', hpMult: 200, atkMult: 0, x: 520, y: 460 }],
    });
    arena.hero.hp = Math.floor(arena.hero.maxHp * 0.5);
    const prevHeroHp = arena.hero.hp;
    const prevEnemyHp = arena.enemies()[0].hp;
    expect(arena.summon(15)).toBe(true);
    arena.run(2500);
    expect(arena.hero.hp).toBeGreaterThan(prevHeroHp);
    expect(arena.enemies()[0].hp).toBeLessThan(prevEnemyHp);

    // Thủ thành: Lữ Bố và Chú Cuội đều làm Tướng thống lĩnh và gọi được lính phe mình
    const defSim = new DefenseSim({
      stage: 1,
      castleLevel: 5,
      commander: { heroId: 'lubu', level: 45 },
    });
    expect(defSim.commander?.hero).toBe('lubu');
    expect(defSim.summon(8)).toBe(true);
    defSim.run(4000);
    expect(defSim.commander?.alive).toBe(true);
  });
});
