import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { pickSheetHeroFrame } from '../src/battle/HeroSheetRig';
import { civTroops, factionTroops } from '../src/config/army';
import armyFrames from '../src/config/armyFrames.json';
import { textureFor } from '../src/config/buildings';
import { CIVS } from '../src/config/civilizations';
import { DIEPHAM_TUNING } from '../src/config/diepham';
import { HEROES, heroTierOf } from '../src/config/heroes';
import sheetHeroes from '../src/config/sheetHeroes.json';
import spriteMeta from '../src/config/spriteMeta.json';
import { createDefaultSave } from '../src/systems/SaveManager';

const target = (hpMult = 600, atkMult = 0.05) => [{ name: 'Bia Thử', look: 'shadowBoss', hpMult, atkMult, x: 440, y: 460 }];

describe('Thánh Địa Hoang Cổ (Diệp Phàm)', () => {
  it('chiêu dùng tấm kỹ năng của đúng bậc, đang Hiển Hóa thì dùng tấm bậc V', () => {
    for (let t = 1; t <= 5; t++) {
      const key = pickSheetHeroFrame('diepham', t, 'skill2', 300, 1500).texKey;
      expect(key).toBe(t === 3 ? 'sh-diepham-skills' : `sh-diepham-skills-t${t}`);
      expect(pickSheetHeroFrame('diepham', t, 'skill1', 200, 520, { saint: true }).texKey).toBe('sh-diepham-skills-t5');
    }
  });

  it('có đủ tranh: Nhà chính 5 bậc, 4 tấm lính, tấm tướng 5 bậc và dạng Hiển Hóa', () => {
    const meta = spriteMeta as Record<string, { file?: string; baseWidth?: number }>;
    for (let tier = 1; tier <= 5; tier++) {
      const key = textureFor('townhall', (tier - 1) * 5 + 1, 'hoangco');
      expect(key).toBe(`hoangco_townhall_t${tier}`);
      expect(meta[key]?.file).toBe(`${key}.webp`);
      expect(meta[key]?.baseWidth).toBeGreaterThan(300);
    }
    const troops = (armyFrames as { troops: Record<string, { name: string }> }).troops;
    for (const d of civTroops('hoangco')) expect(troops[String(d.kind)]?.name).toBe(d.name);
    const dp = (sheetHeroes as Record<string, { tiers: Record<string, unknown>; transform?: { refHeight: number } }>).diepham;
    expect(Object.keys(dp.tiers)).toEqual(['1', '2', '3', '4', '5']);
    expect(dp.transform?.refHeight).toBeGreaterThan(200);
  });

  it('đăng ký nền văn minh tu tiên, tướng 5 bậc và 4 loại lính', () => {
    expect(CIVS.hoangco.name).toBe('Thánh Địa Hoang Cổ');
    expect(CIVS.hoangco.troopResource).toBe('stone');
    expect(HEROES.diepham.civ).toBe('hoangco');
    expect([1, 21, 41, 61, 81].map((lv) => heroTierOf(lv, HEROES.diepham))).toEqual([1, 2, 3, 4, 5]);
    expect(createDefaultSave(1000, 'hoangco').heroes.team[0]).toBe('diepham');
    expect(civTroops('hoangco').map((d) => d.id)).toEqual(['thetuhophap', 'kiemtu', 'phusu', 'dansu']);
    expect(factionTroops('diepham')).toHaveLength(4);
    expect(HEROES.diepham.skills.map((s) => s.unlockLevel)).toEqual([1, 10, 21, 41, 61, 81]);
  });

  it('chuỗi đấm luân phiên trái, phải, chưởng nặng; dạng Thánh Thể dùng tấm riêng', () => {
    // Đòn 1 đấm trái (khung 8), đòn 2 đấm phải (9); đòn 3 lùi lấy đà (10) rồi lao tới đấm (11)
    for (const step of [0, 1]) {
      expect(pickSheetHeroFrame('diepham', 1, 'basic', 200, 470, { comboStep: step }).frame).toBe(8 + step);
    }
    expect(pickSheetHeroFrame('diepham', 1, 'basic', 100, 700, { comboStep: 2 }).frame).toBe(10);
    expect(pickSheetHeroFrame('diepham', 1, 'basic', 300, 700, { comboStep: 2 }).frame).toBe(11);
    expect(pickSheetHeroFrame('diepham', 3, 'idle', 0).texKey).toBe('sh-diepham-t3');
    expect(pickSheetHeroFrame('diepham', 3, 'idle', 0, 540, { saint: true }).texKey).toBe('sh-diepham-tf');
    expect(pickSheetHeroFrame('diepham', 5, 'run', 120, 540, { saint: true }).frame).toBeGreaterThanOrEqual(4);
    expect(pickSheetHeroFrame('diepham', 5, 'skill3', 1000, 1050).frame).toBe(11);
  });

  it('đánh thường đủ 3 đòn và đòn thứ 3 đẩy lùi', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 1, drop: { x: 360, y: 460 }, enemies: [{ name: 'Bia', look: 'shadow', hpMult: 400, atkMult: 0, x: 430, y: 460 }] });
    sim.run(2600);
    const hits = sim.log.filter((e) => e.type === 'hit' && (e.kind === 'diephamBasic' || e.kind === 'diephamHeavy'));
    expect(hits.length).toBeGreaterThanOrEqual(3);
    expect(hits.slice(0, 3).map((e) => (e.type === 'hit' ? e.kind : ''))).toEqual(['diephamBasic', 'diephamBasic', 'diephamHeavy']);
  });

  it('cú đấm thứ 3 lùi lấy đà rồi lao tới trước khi trúng đòn', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 1, drop: { x: 360, y: 460 }, enemies: [{ name: 'Bia', look: 'shadow', hpMult: 400, atkMult: 0, x: 470, y: 460 }] });
    sim.hero.basicSwings = 2;
    let start = -1;
    let minX = Infinity;
    let atHit = 0;
    sim.on((e) => {
      if (e.type === 'action' && e.action === 'diephamBasic' && start < 0) start = sim.hero.x;
      if (e.type === 'hit' && e.kind === 'diephamHeavy' && !atHit) atHit = sim.hero.x;
    });
    for (let i = 0; i < 60 && !atHit; i++) {
      sim.run(20);
      if (start >= 0) minX = Math.min(minX, sim.hero.x);
    }
    expect(start).toBeGreaterThan(0);
    expect(minX).toBeLessThan(start - 20);
    expect(atHit).toBeGreaterThan(minX + 20);
  });

  it('Hành Tự Bí lướt xuyên địch, Lục Đạo 6 đòn rồi choáng', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 300, y: 460 }, enemies: target() });
    const foe = sim.enemies()[0];
    expect(sim.requestSkill1()).toBe(true);
    sim.run(600);
    expect(sim.hero.x).toBeGreaterThan(foe.x);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'diephamSkill1')).toBe(true);

    expect(sim.requestSkill2()).toBe(true);
    sim.run(DIEPHAM_TUNING.lucdao.duration + 50);
    expect(sim.log.filter((e) => e.type === 'hit' && e.kind === 'diephamSkill2').length).toBe(5);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'diephamFinal')).toBe(true);
    expect(foe.stunnedUntil).toBeGreaterThan(sim.time - 50);
  });

  it('Hiển Hóa là công tắc: tốn 2 năng lượng mỗi 3 giây, không hồi năng lượng, bấm lại thì trở về', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 300, y: 460 }, startEnergy: 60, enemies: target(5000, 0) });
    expect(sim.requestSkill3()).toBe(true);
    sim.run(DIEPHAM_TUNING.hienhoa.castDuration + 50);
    expect(sim.isSaint()).toBe(true);
    expect(sim.hero.scale).toBeCloseTo(1.4);
    const e0 = sim.hero.energy;
    const hp0 = sim.hero.hp;
    sim.run(10000);
    // Đánh trúng liên tục nhưng năng lượng vẫn chỉ giảm đều theo energyPerSec; máu không bị đốt.
    expect(sim.hero.energy).toBeCloseTo(e0 - 10 * DIEPHAM_TUNING.hienhoa.energyPerSec, 0);
    expect(sim.hero.hp).toBeGreaterThan(hp0 - sim.hero.maxHp * 0.01);
    expect(sim.requestSkill3()).toBe(true);
    sim.run(DIEPHAM_TUNING.hienhoa.revertDuration + 50);
    expect(sim.isSaint()).toBe(false);
    expect(sim.hero.scale).toBe(1);
    expect(sim.log.filter((e) => e.type === 'saint').map((e) => (e.type === 'saint' ? e.on : null))).toEqual([true, false]);
  });

  it('hết năng lượng thì tự trở về hình người, không có năng lượng thì không bật được', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 300, y: 460 }, startEnergy: 0, enemies: target(5000, 0) });
    expect(sim.canSkill3().ok).toBe(false);
    expect(sim.canSkill3().reason).toBe('Hết năng lượng');
    sim.hero.energy = 3;
    expect(sim.requestSkill3()).toBe(true);
    sim.run(DIEPHAM_TUNING.hienhoa.castDuration + 50);
    expect(sim.isSaint()).toBe(true);
    // Năng lượng còn khoảng 5 (hồi thêm trong lúc tụ khí): hết sau ~7,5 giây rồi diễn cảnh trở về.
    sim.run(10_000);
    expect(sim.isSaint()).toBe(false);
    // Trở về lúc năng lượng chạm 0 (sau đó ở hình người thì hồi lại bình thường).
    const off = sim.log.find((e) => e.type === 'saint' && !e.on);
    expect(off && off.t).toBeLessThan(DIEPHAM_TUNING.hienhoa.castDuration + 9500);
    expect(sim.hero.scale).toBe(1);
  });

  it('Thánh Thể dùng bộ chiêu riêng: Thánh Hư Đạp Bộ choáng cả cụm, Thánh Quyền Lâm rơi nhiều nắm đấm', () => {
    const cluster = [0, 1, 2].map((i) => ({ name: `Bia ${i}`, look: 'shadowBoss' as const, hpMult: 1e5, atkMult: 0, x: 560 + i * 25, y: 440 + i * 18 }));
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 300, y: 460 }, startEnergy: 100, enemies: cluster });
    expect(sim.requestSkill3()).toBe(true);
    sim.run(DIEPHAM_TUNING.hienhoa.castDuration + 2000);
    expect(sim.requestSkill1()).toBe(true);
    sim.run(DIEPHAM_TUNING.thanhhu.duration + 50);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'diephamStomp')).toBe(true);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'diephamSkill1')).toBe(false);
    expect(sim.log.some((e) => e.type === 'saintFx' && e.fx === 'crater')).toBe(true);
    expect(sim.requestSkill2()).toBe(true);
    const q = DIEPHAM_TUNING.quyenlam;
    sim.run(q.firstImpact + q.interval * q.fists + 100);
    expect(sim.log.filter((e) => e.type === 'saintFx' && e.fx === 'fist').length).toBe(q.fists);
    expect(sim.log.filter((e) => e.type === 'hit' && e.kind === 'diephamFist').length).toBeGreaterThanOrEqual(3);
    // Đòn thường dạng Thánh Thể phóng sóng vàng.
    expect(sim.log.some((e) => e.type === 'saintFx' && e.fx === 'wave')).toBe(true);
  });

  it('hết trận thì Thánh Thể tự trở về hình người', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 300, y: 460 }, startEnergy: 100, enemies: target(40, 0) });
    sim.requestSkill3();
    sim.run(60000);
    expect(sim.ended).toBe(true);
    expect(sim.hero.saint).toBe(false);
    expect(sim.log.filter((e) => e.type === 'saint').map((e) => (e.type === 'saint' ? e.on : null))).toEqual([true, false]);
  });

  it('Kim Huyết Bất Diệt hồi sinh một lần với 30% máu; Khí Huyết hồi máu khi dưới 50%', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 380, y: 460 }, enemies: target(5000, 0) });
    const h = sim.hero;
    h.hp = Math.floor(h.maxHp * 0.3);
    const low = h.hp;
    sim.run(1500);
    expect(h.hp).toBeGreaterThan(low);

    // Ép tướng gục: lần đầu đứng dậy, lần sau thua trận.
    h.hp = 1;
    (sim as unknown as { kill(u: unknown): void }).kill(h);
    expect(h.alive).toBe(true);
    expect(h.hp).toBe(Math.round(h.maxHp * DIEPHAM_TUNING.kimhuyet.reviveHpPct));
    expect(sim.log.some((e) => e.type === 'revive')).toBe(true);
    (sim as unknown as { kill(u: unknown): void }).kill(h);
    expect(h.alive).toBe(false);
  });

  it('Diệp Phàm làm Tướng thống lĩnh ở Thủ thành', () => {
    const defSim = new DefenseSim({ stage: 1, castleLevel: 5, commander: { heroId: 'diepham', level: 45 } });
    expect(defSim.commander?.hero).toBe('diepham');
    defSim.run(4000);
    expect(defSim.commander?.alive).toBe(true);
  });
});
