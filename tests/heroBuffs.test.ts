import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { CHUCUOI_TUNING } from '../src/config/chucuoi';
import { DIEPHAM_TUNING } from '../src/config/diepham';
import { HEROES, SKILL_TUNING } from '../src/config/heroes';
import { LUBU_TUNING } from '../src/config/lubu';
import { VANLONG_TUNING } from '../src/config/vanlong';

const bia = (x: number, hpMult = 600, atkMult = 0) => ({ name: 'Bia', look: 'shadowBoss', hpMult, atkMult, x, y: 460 });

describe('Tăng sức mạnh các tướng và nội tại cấp 81 mới', () => {
  it('Kael và Lữ Bố có nội tại mới mở ở cấp 81', () => {
    const kael = HEROES.kael.skills.find((s) => s.id === 'longmach');
    const lubu = HEROES.lubu.skills.find((s) => s.id === 'satthan');
    expect(kael?.unlockLevel).toBe(81);
    expect(kael?.kind).toBe('passive');
    expect(lubu?.unlockLevel).toBe(81);
    expect(lubu?.kind).toBe('passive');
  });

  it('Lữ Bố: hạ địch thì hồi năng lượng và cộng tầng công, tối đa 5 tầng; dưới cấp 81 thì không có', () => {
    const run = (level: number) => {
      const sim = new BattleSim({
        heroId: 'lubu',
        level,
        drop: { x: 300, y: 460 },
        enemies: Array.from({ length: 7 }, (_, i) => bia(380 + i * 30, 0.02)),
      });
      sim.run(40_000);
      return sim;
    };
    const strong = run(90);
    expect(strong.hero.killStacks).toBe(LUBU_TUNING.satthan.maxStacks);
    const weak = run(60);
    expect(weak.hero.killStacks).toBe(0);
  });

  it('Chú Cuội: đòn đánh thường ngay sau Nguyệt Ảnh Lướt mạnh hơn 50%, chỉ một lần', () => {
    expect(CHUCUOI_TUNING.nguyetanh.cooldown).toBe(4000);
    const sim = new BattleSim({ heroId: 'chucuoi', level: 100, drop: { x: 300, y: 460 }, enemies: [bia(420, 2000)] });
    expect(sim.requestSkill1()).toBe(true);
    sim.run(CHUCUOI_TUNING.nguyetanh.duration + 20);
    expect(sim.hero.empoweredUntil).toBeGreaterThan(sim.time);
    sim.run(3000);
    expect(sim.hero.empoweredUntil).toBe(0);
    const basics = sim.log.filter((e) => e.type === 'hit' && e.kind === 'chucuoiBasic').map((e) => (e.type === 'hit' ? e.damage : 0));
    expect(basics.length).toBeGreaterThanOrEqual(2);
    expect(basics[0]).toBeGreaterThan(Math.max(...basics.slice(1)) * 1.3);
  });

  it('Diệp Phàm: Hành Tự Bí lướt được hai lần nếu bấm lại trong 2 giây, rồi mới hồi chiêu', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 200, y: 460 }, enemies: [bia(900, 2000)] });
    const c = DIEPHAM_TUNING.hanhtubi;
    expect(sim.requestSkill1()).toBe(true);
    sim.run(c.duration + 100);
    expect(sim.canSkill1().ok).toBe(true);
    expect(sim.requestSkill1()).toBe(true);
    sim.run(c.duration + 100);
    expect(sim.canSkill1().ok).toBe(false);
    const dashes = sim.log.filter((e) => e.type === 'action' && e.action === 'diephamSkill1');
    expect(dashes.length).toBe(2);
  });

  it('Diệp Phàm: không bấm lại thì hết lượt lướt thứ hai sau 2 giây', () => {
    const sim = new BattleSim({ heroId: 'diepham', level: 100, drop: { x: 200, y: 460 }, enemies: [bia(900, 2000)] });
    const c = DIEPHAM_TUNING.hanhtubi;
    expect(sim.requestSkill1()).toBe(true);
    sim.run(c.duration + c.recastMs + 200);
    expect(sim.canSkill1().ok).toBe(false);
  });

  it('Vân Long: Long Châu nảy sét qua 6 đối thủ, đợt sét cuối của Cửu Thiên Lôi Vũ làm choáng', () => {
    expect(VANLONG_TUNING.longchau.chainTargets).toBe(6);
    const sim = new BattleSim({
      heroId: 'vanlong',
      level: 90,
      drop: { x: 200, y: 460 },
      startEnergy: 100,
      enemies: [bia(500), bia(700)],
    });
    expect(sim.requestSkill3()).toBe(true);
    sim.run(VANLONG_TUNING.cuuthienloivu.duration + 50);
    const foes = sim.enemies();
    expect(foes.every((f) => f.stunnedUntil > sim.time)).toBe(true);
  });

  it('Kael cấp 81: đòn đánh thường rút ngắn hồi chiêu Bách Liệt Quyền', () => {
    const make = (level: number) => {
      const sim = new BattleSim({ heroId: 'kael', level, drop: { x: 300, y: 460 }, enemies: [bia(380, 3000)] });
      sim.hero.cooldowns.combo = sim.time + 20_000;
      sim.run(5000);
      return sim.hero.cooldowns.combo - sim.time;
    };
    const withPassive = make(90);
    const without = make(70);
    expect(without).toBeGreaterThan(14_000);
    expect(withPassive).toBeLessThan(without - 4 * SKILL_TUNING.longmach.cdCutMs);
  });
});
