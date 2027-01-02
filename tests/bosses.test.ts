import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleConfig, type BattleEvent, type EnemySpec, type Unit } from '../src/battle/BattleSim';
import * as bosses from '../src/battle/arena/bosses/core';
import { FROST } from '../src/battle/arena/bosses/frost';
import { INFERNO } from '../src/battle/arena/bosses/inferno';
import { PHARAOH } from '../src/battle/arena/bosses/pharaoh';
import { SHADOW } from '../src/battle/arena/bosses/shadow';
import { TREANT } from '../src/battle/arena/bosses/treant';
import { makeRiddle, VO_MINH } from '../src/battle/arena/bosses/vominh';
import { escapeSpot, floorDist, inZone } from '../src/battle/arena/bosses/zones';
import { dealDamage } from '../src/battle/arena/combat';
import { startLubuSkill3 } from '../src/battle/heroes/lubu/arena';
import { LUBU_TUNING } from '../src/config/lubu';
import { BOSS_HEX, BOSS_IDS, BOSS_RULES, BOSSES, bossMove, type BossId, type BossSkillId } from '../src/config/bosses';
import { FOREST_UNITS } from '../src/config/forest';

const spec = (unit: BossId, x = 760, y = 470): EnemySpec => {
  const d = FOREST_UNITS[unit];
  return { name: d.name, look: unit, forest: unit, hpMult: d.hpMult, atkMult: d.atkMult, x, y };
};

/** Trận với một tướng rất trâu, đánh gần như không đau, để xem boss làm gì. */
function watch(unit: BossId, more: Partial<BattleConfig> = {}) {
  const sim = new BattleSim({ heroId: 'kael', level: 50, drop: { x: 420, y: 470 }, enemies: [spec(unit)], seed: 5, ...more });
  sim.hero.hp = sim.hero.maxHp = 1e9;
  sim.hero.atk = 0.001;
  const boss = sim.enemies()[0];
  // Qua động tác xuất hiện và khoảng chờ chiêu đầu.
  while (boss.action) sim.run(20);
  return { sim, boss, hero: sim.hero, b: boss.boss! };
}

const only = <T extends BattleEvent['type']>(sim: BattleSim, type: T) => sim.log.filter((e): e is Extract<BattleEvent, { type: T }> => e.type === type);

function until(sim: BattleSim, ok: () => boolean, ms = 30_000): boolean {
  for (let t = 0; t < ms && !sim.ended; t += 10) {
    if (ok()) return true;
    sim.run(10);
  }
  return ok();
}

/** Cho boss tung đúng một chiêu, bỏ qua mọi thứ khác. */
function cast(sim: BattleSim, boss: Unit, id: BossSkillId, target: Unit = sim.hero): void {
  sim.bossZones = [];
  boss.action = null;
  boss.boss!.nextMove = 1e12;
  boss.boss!.memo.stepAt = 1e12;
  boss.nextAttack = 1e12;
  bosses.startMove(sim, boss, bossMove(id)!, target);
  boss.boss!.nextMove = 1e12;
  boss.nextAttack = 1e12;
}

/** Giữ tướng đứng yên ở một chỗ. */
const pin = (u: Unit, x: number, y: number) => {
  u.x = x;
  u.y = y;
  u.rootedUntil = 1e12;
  u.nextAttack = 1e12;
};

const lost = (sim: BattleSim, from: number) => only(sim, 'hit').filter((e) => e.target === sim.hero.id && e.t >= from).reduce((s, e) => s + e.damage, 0);

describe('dữ liệu boss', () => {
  it.each(BOSS_IDS)('%s có ba giai đoạn, hai nội tại và một chiêu lớn dạy cách né', (id) => {
    const d = BOSSES[id];
    expect(d.name).toBe(FOREST_UNITS[id].name);
    expect(FOREST_UNITS[id].boss).toBe(true);
    expect(d.phases).toHaveLength(3);
    expect(d.phases[0].at).toBe(1);
    expect(d.phases[1].at).toBeLessThan(1);
    expect(d.phases[2].at).toBeLessThan(d.phases[1].at);
    expect(d.passives).toHaveLength(2);
    expect(d.moves.some((m) => m.big)).toBe(true);
    // Từ giai đoạn 1 đã có ít nhất hai chiêu thường.
    expect(d.moves.filter((m) => m.phase === 1 && !m.passive).length).toBeGreaterThanOrEqual(2);
    for (const m of d.moves) {
      expect(m.text.length).toBeGreaterThan(15);
      // Báo trước đủ lâu để kịp bước ra.
      if (!m.passive) expect(m.windup).toBeGreaterThanOrEqual(500);
      for (const p of m.poses) expect(p >= 0 && p <= 7).toBe(true);
    }
  });

  it('mỗi mã chiêu chỉ thuộc một boss', () => {
    const all = BOSS_IDS.flatMap((id) => BOSSES[id].moves.map((m) => m.id));
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('luật chung', () => {
  it.each(BOSS_IDS)('%s dùng hết chiêu của giai đoạn 1 trong 40 giây', (id) => {
    const { sim } = watch(id);
    sim.run(40_000);
    const used = new Set(only(sim, 'bossMove').map((e) => e.move));
    for (const m of BOSSES[id].moves) if (m.phase === 1 && !m.passive) expect(used.has(m.id), m.id).toBe(true);
    // Giai đoạn 1 không lộ chiêu của giai đoạn sau.
    for (const m of BOSSES[id].moves) if (m.phase > 1) expect(used.has(m.id), m.id).toBe(false);
  });

  it('đứng yên thì trúng, bước ra trước khi nổ thì không', () => {
    for (const leave of [false, true]) {
      const { sim, boss, hero } = watch('treantBoss');
      pin(hero, 660, 470);
      const t = sim.time;
      cast(sim, boss, 'rootSlam');
      sim.run(200);
      if (leave) hero.y = 580;
      sim.run(1000);
      expect(lost(sim, t) > 0).toBe(!leave);
    }
  });

  it('vùng khoá chỗ từ lúc cảnh báo, không chạy theo tướng', () => {
    const { sim, boss, hero } = watch('treantBoss');
    pin(hero, 420, 470);
    cast(sim, boss, 'rootCage');
    const z = sim.bossZones[0];
    hero.x = 700;
    sim.run(500);
    expect([z.x, z.y]).toEqual([420, 470]);
  });

  it('choáng không khoá được boss mà bào Thế, Thế cạn thì boss quỵ', () => {
    const { sim, boss, b } = watch('treantBoss');
    boss.stunnedUntil = sim.time + 1000;
    sim.run(10);
    expect(boss.stunnedUntil).toBe(0);
    expect(b.poise).toBeCloseTo(b.poiseMax - 1000, -2);
    boss.stunnedUntil = sim.time + b.poiseMax;
    sim.run(10);
    expect(b.brokenUntil).toBeGreaterThan(sim.time);
    expect(boss.stunnedUntil).toBe(b.brokenUntil);
    expect(only(sim, 'bossBreak').at(-1)!.on).toBe(true);
    // Hết quỵ thì Thế đầy lại và chưa bị bào ngay.
    sim.run(BOSS_RULES.breakMs + 50);
    expect(b.poise).toBe(b.poiseMax);
    boss.stunnedUntil = sim.time + 2000;
    sim.run(10);
    expect(b.poise).toBe(b.poiseMax);
  });

  it('vỡ thế thì chiêu đang dở tan theo', () => {
    const { sim, boss, hero } = watch('treantBoss');
    pin(hero, 660, 470);
    cast(sim, boss, 'rootSlam');
    sim.run(300);
    bosses.breakPoise(sim, boss, 3000);
    const t = sim.time;
    sim.run(1500);
    expect(sim.bossZones).toHaveLength(0);
    expect(lost(sim, t)).toBe(0);
  });

  it('cú nện gây choáng của Lữ Bố bào Thế chứ không cắt chiêu boss đang tung', () => {
    const { sim, boss, hero, b } = watch('voMinh', { heroId: 'lubu', level: 100, startEnergy: 100 });
    hero.x = 660;
    cast(sim, boss, 'riddle');
    const { action } = boss;
    const poise = b.poise;
    startLubuSkill3(sim);
    sim.run(LUBU_TUNING.mathan.slamAt + 50);
    expect(b.poise).toBeLessThan(poise);
    expect(boss.action).toBe(action);
    expect(sim.bossZones).toHaveLength(1);
  });

  it('Đỡ chuẩn trừ Thế và xoá tầng lạnh', () => {
    const { sim, boss, hero, b } = watch('frostQueen');
    pin(hero, 660, 470);
    bosses.chill(sim, boss, { kind: 'unit', u: hero }, 3);
    expect(hero.hex!.cold).toBe(3);
    bosses.parried(sim, boss, hero);
    expect(b.poise).toBe(b.poiseMax - BOSS_RULES.parryPoise);
    expect(hero.hex!.cold).toBe(0);
  });

  it('bảng boss biết lúc giáp Thế đang cản đòn', () => {
    const { sim, boss } = watch('treantBoss');
    expect(bosses.hiding(sim, boss)).toBe(false);
    bosses.armor(sim, boss, boss.maxHp * 0.1);
    expect(bosses.hiding(sim, boss)).toBe(true);
    sim.run(3000);
    expect(bosses.hiding(sim, boss)).toBe(false);
    bosses.armor(sim, boss, boss.maxHp * 0.1);
    bosses.breakPoise(sim, boss, 3000);
    expect(bosses.hiding(sim, boss)).toBe(false);
  });

  it('giáp Thế giảm phần sát thương dồn quá nhanh, vỡ thế thì hết giáp', () => {
    const { sim, boss } = watch('infernoLord');
    const huge = boss.maxHp * 0.2;
    const armoured = bosses.armor(sim, boss, huge);
    const { room, over } = BOSS_RULES.hide;
    expect(armoured).toBeCloseTo(boss.maxHp * (room + (0.2 - room) * over), -1);
    bosses.breakPoise(sim, boss, 3000);
    expect(bosses.armor(sim, boss, huge)).toBeCloseTo(huge * (1 + BOSS_RULES.breakTaken), -1);
    // Đòn nhẹ, đều tay thì giáp không giảm gì.
    const calm = watch('infernoLord');
    calm.sim.run(1000);
    expect(bosses.armor(calm.sim, calm.boss, calm.boss.maxHp * 0.01)).toBeCloseTo(calm.boss.maxHp * 0.01, -1);
  });

  it('tới mốc máu thì sang giai đoạn: đẩy tướng ra, gồng, mạnh lên và mở chiêu mới', () => {
    const { sim, boss, hero, b } = watch('treantBoss');
    pin(hero, 660, 470);
    const atk = boss.atk;
    boss.hp = Math.round(boss.maxHp * 0.55);
    sim.run(10);
    expect(b.phase).toBe(2);
    const e = only(sim, 'bossPhase')[0];
    expect(e.cry).toBe(BOSSES.treantBoss.phases[1].cry);
    expect(bosses.armor(sim, boss, 1000)).toBeLessThan(1000 * BOSS_RULES.braceTaken + 2);
    sim.run(400);
    expect(hero.x).toBeLessThan(560);
    expect(boss.atk).toBeCloseTo((atk * BOSS_RULES.power[1]) / BOSS_RULES.power[0], 0);
    expect(until(sim, () => only(sim, 'bossMove').some((m) => m.move === 'forestWrath'), 6000)).toBe(true);
  });

  it('tụt thẳng qua nhiều mốc máu thì vào luôn giai đoạn cuối', () => {
    const { sim, boss, b } = watch('shadowLord');
    boss.hp = Math.round(boss.maxHp * 0.1);
    sim.run(10);
    expect(b.phase).toBe(3);
    expect(only(sim, 'bossPhase')).toHaveLength(1);
  });

  it('Trí Chiến không dùng bộ chiêu Đấu trường', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 50, drop: { x: 420, y: 470 }, enemies: [spec('treantBoss')], seed: 5, wits: true, unlockAllSkills: true });
    expect(sim.enemies()[0].boss).toBeUndefined();
    expect(sim.hasBoss).toBe(false);
  });

  it('dừng hình của tuyệt kỹ thì vùng chiêu cũng chờ', () => {
    const { sim, boss, hero } = watch('treantBoss');
    pin(hero, 660, 470);
    cast(sim, boss, 'sporeField');
    sim.run(1200);
    const z = sim.bossZones[0];
    const left = z.endAt - sim.time;
    sim.cinematicUntil = sim.time + 800;
    sim.cinematicBy = hero.id;
    sim.run(700);
    expect(z.endAt - sim.time).toBeCloseTo(left, -2);
  });

  it('dừng hình không làm mất chiêu: boss chờ rồi tung tiếp', () => {
    const { sim, boss, hero } = watch('voMinh');
    const freeze = (ms: number) => {
      sim.cinematicUntil = sim.time + ms;
      sim.cinematicBy = hero.id;
      sim.run(ms);
    };
    cast(sim, boss, 'riddle');
    sim.run(1000);
    const left = sim.bossZones[0].hitAt - sim.time;
    freeze(1500);
    expect(boss.action?.move).toBe('riddle');
    expect(sim.bossZones[0].hitAt - sim.time).toBeCloseTo(left, -2);
    sim.run(left + 50);
    expect(only(sim, 'bossStrike').some((e) => e.move === 'riddle')).toBe(true);

    // Mốc hẹn trong chiêu cũng lùi theo: đang tan trong bóng tối thì hết dừng hình mới hiện ra.
    const dark = watch('shadowLord');
    cast(dark.sim, dark.boss, 'shadowStep');
    dark.sim.run(200);
    dark.sim.cinematicUntil = dark.sim.time + 900;
    dark.sim.cinematicBy = dark.hero.id;
    dark.sim.run(900);
    expect(dark.b.hiddenUntil).toBeGreaterThan(dark.sim.time);
    dark.sim.run(SHADOW.stepHideMs);
    expect(dark.b.hiddenUntil).toBeLessThanOrEqual(dark.sim.time);
    expect(dark.sim.bossZones).toHaveLength(1);
  });
});

describe('tự né', () => {
  it.each([false, true])('tướng dẫn đầu không tự né (Tự động: %s)', (autoSkill) => {
    const { sim, boss, hero } = watch('infernoLord', { autoSkill });
    hero.x = 660;
    hero.y = 470;
    cast(sim, boss, 'lavaHammer');
    const z = sim.bossZones[0];
    sim.run(z.hitAt - sim.time - 20);
    expect(inZone(z, hero)).toBe(true);
    const from = sim.time;
    sim.run(100);
    expect(lost(sim, from)).toBeGreaterThan(0);
  });

  it('người chơi lái ra rồi thả tay thì tướng không tự đi vào lại vùng đó', () => {
    const { sim, boss, hero } = watch('infernoLord', { autoSkill: true });
    hero.x = 660;
    hero.y = 470;
    cast(sim, boss, 'lavaHammer');
    const z = sim.bossZones[0];
    sim.commandMoveTo(z.x - z.r - 40, 470);
    sim.run(1200);
    expect(inZone(z, hero)).toBe(false);
    for (let i = 0; i < 40; i++) {
      sim.run(100);
      for (const o of sim.bossZones) if (o.skill === 'lavaHammer') expect(inZone(o, hero)).toBe(false);
    }
  });

  it('bật Tự chiêu mà người chơi cho tướng chạy khỏi vùng đỏ thì máy khoan tung chiêu, không lướt ngược vào', () => {
    for (const [heroId, level] of [['kael', 100], ['lubu', 50], ['diepham', 100], ['vanlong', 60]] as const) {
      const { sim, boss, hero } = watch('infernoLord', { heroId, level, autoSkill: true });
      hero.x = 660;
      hero.y = 470;
      hero.action = null;
      cast(sim, boss, 'lavaHammer');
      const z = sim.bossZones[0];
      // Chiêu đang dở thì làm nốt, sau đó tướng phải chạy ra.
      sim.commandMoveTo(z.x - z.r - 60, 470);
      sim.run(2400);
      expect(inZone(z, hero), heroId).toBe(false);
      while (sim.bossZones.includes(z)) {
        sim.run(20);
        if (sim.bossZones.includes(z)) expect(inZone(z, hero), heroId).toBe(false);
      }
      // Vùng tan thì máy lại tung chiêu như thường.
      expect(until(sim, () => !!hero.action, 6000), heroId).toBe(true);
    }
  });

  it('Phó tướng chọn hướng né một lần rồi giữ, không giật qua giật lại', () => {
    const { sim, boss, hero } = watch('infernoLord', { allies: [{ heroId: 'lubu', level: 50 }] });
    const a = sim.allyHeroes[0];
    pin(hero, 660, 470);
    cast(sim, boss, 'lavaHammer');
    sim.run(500);
    a.x = 660;
    a.y = 470;
    sim.fleeing.clear();
    const first = escapeSpot(sim, a, a.id)!;
    a.y += Math.sign(first.y - a.y) * 2;
    expect(escapeSpot(sim, a, a.id)).toEqual(first);
  });

  it('Phó tướng cũng chạy khỏi vùng', () => {
    const { sim, boss } = watch('treantBoss', { allies: [{ heroId: 'lubu', level: 50 }] });
    const a = sim.allyHeroes[0];
    a.hp = a.maxHp = 1e9;
    a.x = 600;
    a.y = 470;
    cast(sim, boss, 'rootCage');
    const z = sim.bossZones.find((o) => floorDist(o, a) < 60)!;
    sim.run(980);
    expect(inZone(z, a)).toBe(false);
  });

  it('ra khỏi vùng rồi thì Phó tướng thôi chạy, dù đang đứng sát tướng', () => {
    const { sim, boss, hero } = watch('infernoLord', { allies: [{ heroId: 'lubu', level: 50 }] });
    const a = sim.allyHeroes[0];
    pin(hero, 660, 470);
    cast(sim, boss, 'lavaHammer');
    sim.run(500);
    pin(hero, 300, 470);
    a.x = 320;
    a.y = 470;
    expect(sim.bossZones.some((z) => inZone(z, a))).toBe(false);
    sim.fleeing.set(a.id, { x: 200, y: 470 });
    expect(escapeSpot(sim, a, a.id)).toBeNull();
  });
});

describe('Cổ Thụ Ma Thần', () => {
  it('còn 75% máu thì mọc hai Tâm Rễ: hồi máu, đỡ đòn, vỡ hết thì thôi', () => {
    const { sim, boss, b } = watch('treantBoss');
    boss.hp = Math.round(boss.maxHp * 0.74);
    sim.run(20);
    const hearts = bosses.propsOf(sim, boss);
    expect(hearts).toHaveLength(TREANT.hearts);
    expect(b.gauge).toBe(2);
    const hp = boss.hp;
    sim.run(3000);
    expect(boss.hp).toBeGreaterThan(hp + boss.maxHp * TREANT.heartHeal * 2 * 2);
    const tap = Math.round(boss.maxHp * 0.004);
    expect(bosses.armor(sim, boss, tap)).toBe(Math.round(tap * (1 - 2 * TREANT.heartGuard)));
    for (const o of hearts) dealDamage(sim, sim.hero, o, 1e9, 'jab');
    sim.run(20);
    expect(b.gauge).toBe(0);
    expect(only(sim, 'bossFx').filter((e) => e.fx === 'heartBreak')).toHaveLength(2);
    expect(bosses.armor(sim, boss, tap)).toBe(tap);
  });

  it('Tâm Rễ không tính là địch còn lại: hạ boss là thắng', () => {
    const { sim, boss } = watch('treantBoss');
    boss.hp = Math.round(boss.maxHp * 0.74);
    sim.run(20);
    boss.hp = 1;
    boss.boss!.phase = 3;
    boss.boss!.braceUntil = 0;
    dealDamage(sim, sim.hero, boss, 1e9, 'jab');
    expect(sim.result?.outcome).toBe('victory');
    expect(sim.result?.enemiesDefeated).toBe(1);
  });

  it('gai chỉ đâm lại khi còn Tâm Rễ', () => {
    const { sim, boss, hero, b } = watch('treantBoss');
    pin(hero, 660, 470);
    b.phase = 2;
    b.gauge = 0;
    const t = sim.time;
    dealDamage(sim, hero, boss, 1, 'jab');
    expect(lost(sim, t)).toBe(0);
    b.gauge = 2;
    dealDamage(sim, hero, boss, 1, 'jab');
    expect(lost(sim, t)).toBeGreaterThan(0);
  });

  it('Cơn Thịnh Nộ Đại Ngàn chừa các vòng lá', () => {
    for (const inside of [true, false]) {
      const { sim, boss, hero } = watch('treantBoss');
      pin(hero, 420, 470);
      const t = sim.time;
      cast(sim, boss, 'forestWrath');
      const { safe } = sim.bossZones[0];
      expect(safe!.length).toBeGreaterThanOrEqual(2);
      if (inside) pin(hero, safe![0].x, safe![0].y);
      sim.run(2700);
      expect(lost(sim, t) > 0).toBe(!inside);
    }
  });

  it('Địa Căn Trói Buộc giữ chân tướng', () => {
    const { sim, boss, hero } = watch('treantBoss');
    hero.nextAttack = 1e12;
    cast(sim, boss, 'rootCage');
    hero.x = sim.bossZones[0].x;
    hero.y = sim.bossZones[0].y;
    hero.stunnedUntil = sim.time + 1100;
    sim.run(1050);
    expect(hero.rootedUntil).toBeGreaterThan(sim.time + 1000);
  });
});

describe('Chúa Tể Hắc Ám', () => {
  it('nhặt linh hồn của người gục, tối đa 8, và mất hết khi vỡ thế', () => {
    const { sim, boss, b } = watch('shadowLord');
    const atk = boss.atk;
    for (let i = 0; i < 3; i++) bosses.deathNear(sim, { x: 500, y: 470 });
    expect(b.gauge).toBe(3);
    expect(boss.atk).toBeCloseTo(atk * (1 + 3 * SHADOW.soulPower), 0);
    for (let i = 0; i < 20; i++) bosses.deathNear(sim, { x: 500, y: 470 });
    expect(b.gauge).toBe(SHADOW.maxSouls);
    bosses.breakPoise(sim, boss, 2000);
    expect(b.gauge).toBe(0);
    expect(boss.atk).toBeCloseTo(atk, 0);
  });

  it('Bước Bóng: tan biến, không nhắm được, rồi hiện ra cạnh tướng', () => {
    const { sim, boss, hero } = watch('shadowLord');
    pin(hero, 420, 470);
    cast(sim, boss, 'shadowStep');
    sim.run(100);
    expect(boss.untargetable).toBe(true);
    const hp = boss.hp;
    dealDamage(sim, hero, boss, 1e6, 'jab');
    expect(boss.hp).toBe(hp);
    sim.run(500);
    expect(boss.untargetable).toBe(false);
    expect(Math.abs(boss.x - hero.x)).toBeLessThan(130);
  });

  it('Dạ Hành Sát Trận giáng đủ số búa rồi mới hiện ra', () => {
    const { sim, boss, hero, b } = watch('shadowLord');
    pin(hero, 420, 470);
    b.phase = 3;
    cast(sim, boss, 'nightHunt');
    expect(until(sim, () => !boss.untargetable && sim.time > 0 && only(sim, 'bossFx').some((e) => e.fx === 'appear'), 8000)).toBe(true);
    expect(only(sim, 'bossStrike').filter((e) => e.move === 'nightHunt')).toHaveLength(SHADOW.huntHits[2]);
  });

  it('Hố Đen kéo tướng vào giữa', () => {
    const { sim, boss, hero } = watch('shadowLord');
    pin(hero, 420, 470);
    cast(sim, boss, 'blackHole');
    const z = sim.bossZones[0];
    hero.x = z.x - 260;
    hero.y = z.y;
    sim.run(1500);
    expect(floorDist(hero, z)).toBeLessThan(170);
  });

  it('gọi lính bóng nhưng không quá bốn con cùng lúc', () => {
    const { sim } = watch('shadowLord');
    let most = 0;
    for (let i = 0; i < 80; i++) {
      sim.run(1000);
      most = Math.max(most, sim.units.filter((u) => u.alive && u.calledBy !== undefined).length);
    }
    expect(most).toBeGreaterThanOrEqual(2);
    expect(most).toBeLessThanOrEqual(SHADOW.legion.max);
  });
});

describe('Viêm Ma Vương', () => {
  it('nhiệt đầy thì Phun Trào rồi nguội đá: đứng im và hở sườn', () => {
    const { sim, boss, hero, b } = watch('infernoLord');
    pin(hero, 200, 470);
    b.gauge = 99.9;
    expect(until(sim, () => only(sim, 'bossMove').some((e) => e.move === 'eruption'), 8000)).toBe(true);
    expect(b.gauge).toBe(0);
    expect(until(sim, () => only(sim, 'bossFx').some((e) => e.fx === 'cool'), 6000)).toBe(true);
    const x = boss.x;
    expect(bosses.exposed(sim, boss)).toBe(true);
    expect(bosses.armor(sim, boss, 1000)).toBe(Math.round(1000 * (1 + INFERNO.coolTaken)));
    sim.run(INFERNO.coolMs - 200);
    expect(boss.x).toBe(x);
    expect(b.gauge).toBe(0);
  });

  it('đang ướt thì nhiệt tụt', () => {
    const { sim, boss, b } = watch('infernoLord');
    b.gauge = 60;
    b.nextMove = 1e12;
    boss.wetUntil = sim.time + 3000;
    sim.run(2000);
    expect(b.gauge).toBeLessThan(45);
  });

  it('nóng từ 50 trở lên thì đốt người đánh cận chiến, không đốt người đánh xa', () => {
    const { sim, boss, hero, b } = watch('infernoLord');
    pin(hero, 660, 470);
    const t = sim.time;
    b.gauge = 40;
    dealDamage(sim, hero, boss, 1, 'jab');
    expect(lost(sim, t)).toBe(0);
    b.gauge = 60;
    dealDamage(sim, hero, boss, 1, 'jab');
    const burned = lost(sim, t);
    expect(burned).toBeGreaterThan(0);
    hero.x = 200;
    b.sting = {};
    dealDamage(sim, hero, boss, 1, 'jab');
    expect(lost(sim, t)).toBe(burned);
  });

  it('Hỏa Xích kéo tướng về sát nó và giữ chân', () => {
    const { sim, boss, hero } = watch('infernoLord');
    hero.x = 380;
    hero.y = 470;
    hero.nextAttack = 1e12;
    hero.stunnedUntil = sim.time + 900;
    cast(sim, boss, 'fireChain');
    expect(until(sim, () => hero.rootedUntil > sim.time, 2000)).toBe(true);
    sim.run(400);
    expect(Math.abs(hero.x - boss.x)).toBeLessThan(150);
  });

  it('Vòng Lửa Khép: đứng ở vòng ngoài rồi bước vào chỗ vừa nổ là không trúng', () => {
    const { sim, boss, hero } = watch('infernoLord');
    pin(hero, boss.x - 235, 470);
    const t = sim.time;
    cast(sim, boss, 'fireRings');
    // Đang đứng ở vòng giữa: chờ vòng ngoài nổ xong thì lùi ra.
    sim.run(1000);
    hero.x = boss.x - 380;
    sim.run(2000);
    expect(lost(sim, t)).toBe(0);
  });
});

describe('Nữ Hoàng Băng', () => {
  it('đủ tầng lạnh thì đóng băng, tan băng thì một lúc sau mới lạnh lại', () => {
    const { sim, boss, hero } = watch('frostQueen');
    for (let i = 0; i < BOSS_HEX.cold.max; i++) bosses.chill(sim, boss, { kind: 'unit', u: hero }, 1);
    expect(hero.stunnedUntil).toBeCloseTo(sim.time + BOSS_HEX.cold.freezeMs, -1);
    bosses.chill(sim, boss, { kind: 'unit', u: hero }, 3);
    expect(hero.hex!.cold).toBe(0);
  });

  it('đứng sát Nữ Hoàng thì dính lạnh dần, đứng xa thì không', () => {
    for (const near of [true, false]) {
      const { sim, boss, hero, b } = watch('frostQueen');
      b.nextMove = boss.nextAttack = 1e12;
      // Chờ tan hết lạnh từ các đòn mở màn, và giữ Nữ Hoàng đứng yên để đo đúng khoảng cách.
      pin(hero, 200, 470);
      boss.moveSpeed = 0;
      sim.run(BOSS_HEX.cold.lastMs + 100);
      if (near) pin(hero, boss.x - 100, boss.y);
      sim.run(FROST.auraEvery * 2);
      expect(hero.hex?.cold ?? 0).toBe(near ? 2 : 0);
    }
  });

  it('sang giai đoạn thì vào kén: phá kịp thì vỡ thế, đứng dậy là phản công ngay', () => {
    const { sim, boss, b } = watch('frostQueen');
    boss.hp = Math.round(boss.maxHp * 0.6);
    expect(until(sim, () => (b.memo.cocoonUntil ?? 0) > 0, 5000)).toBe(true);
    expect(boss.shield).toBeGreaterThan(0);
    sim.run(800);
    bosses.soak(sim, boss, boss.shield + 10);
    expect(b.memo.cocoonUntil).toBe(0);
    expect(b.brokenUntil).toBeGreaterThan(sim.time + 3000);
    const up = b.brokenUntil;
    expect(until(sim, () => only(sim, 'bossMove').some((e) => e.t >= up), 8000)).toBe(true);
    expect(only(sim, 'bossMove').find((e) => e.t >= up)!.t).toBeLessThan(up + 1500);
  });

  it('không phá kịp thì cả sân bị đóng băng', () => {
    const { sim, boss, hero, b } = watch('frostQueen');
    pin(hero, 200, 470);
    boss.hp = Math.round(boss.maxHp * 0.6);
    until(sim, () => (b.memo.cocoonUntil ?? 0) > 0, 5000);
    expect(until(sim, () => b.memo.cocoonUntil === 0, FROST.cocoonMs + 2000)).toBe(true);
    const t = sim.time;
    sim.run(30);
    expect(lost(sim, t - 20)).toBeGreaterThan(0);
    expect(hero.stunnedUntil).toBeGreaterThan(sim.time + 1000);
    expect(boss.shield).toBe(0);
  });

  it('bão chừa vòng sát bên Nữ Hoàng', () => {
    for (const near of [true, false]) {
      const { sim, boss, hero } = watch('frostQueen');
      pin(hero, near ? boss.x - 90 : 300, 470);
      const t = sim.time;
      cast(sim, boss, 'blizzardEye');
      sim.run(4300);
      expect(lost(sim, t) > 0).toBe(!near);
    }
  });

  it('Tường Băng dựng khiên, đánh cận chiến vào khiên bị dội lại', () => {
    const { sim, boss, hero } = watch('frostQueen');
    pin(hero, 660, 470);
    cast(sim, boss, 'iceWall');
    sim.run(1000);
    expect(boss.shield).toBeGreaterThan(0);
    const t = sim.time;
    dealDamage(sim, hero, boss, 1, 'jab');
    expect(lost(sim, t)).toBeGreaterThan(0);
    sim.run(FROST.wallMs + 50);
    expect(boss.shield).toBe(0);
  });
});

describe('Pharaoh Bất Tử', () => {
  const rise = (jarsLeft: number) => {
    const { sim, boss, b } = watch('pharaoh');
    boss.hp = Math.round(boss.maxHp * 0.5);
    sim.run(20);
    const jars = bosses.propsOf(sim, boss);
    expect(jars).toHaveLength(PHARAOH.jars);
    for (const o of jars.slice(jarsLeft)) dealDamage(sim, sim.hero, o, 1e9, 'jab');
    sim.run(BOSS_RULES.braceMs + 50);
    boss.shield = 0;
    boss.hp = 1;
    dealDamage(sim, sim.hero, boss, 1e9, 'jab');
    expect(only(sim, 'revive')).toHaveLength(1);
    return { sim, boss, b };
  };

  it('bình còn nguyên càng nhiều thì đứng dậy càng khoẻ, vào giai đoạn cuối', () => {
    const none = rise(0);
    const all = rise(3);
    expect(none.boss.hp).toBe(Math.round(none.boss.maxHp * PHARAOH.riseBase));
    expect(all.boss.hp).toBe(Math.round(all.boss.maxHp * (PHARAOH.riseBase + 3 * PHARAOH.risePerJar)));
    expect(all.sim.ended).toBe(false);
    all.sim.run(FOREST_UNITS.pharaoh.rise!.delayMs + 50);
    expect(all.b.phase).toBe(3);
    expect(bosses.propsOf(all.sim, all.boss)).toHaveLength(0);
    expect(until(all.sim, () => only(all.sim, 'bossMove').some((e) => e.move === 'raBeam'), 6000)).toBe(true);
  });

  it('chỉ hồi sinh một lần', () => {
    const { sim, boss, b } = rise(0);
    sim.run(FOREST_UNITS.pharaoh.rise!.delayMs + BOSS_RULES.braceMs + 100);
    boss.hp = 1;
    b.braceUntil = 0;
    dealDamage(sim, sim.hero, boss, 1e9, 'jab');
    expect(sim.result?.outcome).toBe('victory');
  });

  it('mỗi ấn nguyền làm tướng chịu thêm sát thương', () => {
    const { sim, boss, hero } = watch('pharaoh');
    pin(hero, 200, 470);
    const who = { kind: 'unit', u: hero } as const;
    expect(bosses.outgoing(sim, boss, who)).toBe(1);
    bosses.curse(sim, who, 2);
    expect(bosses.outgoing(sim, boss, who)).toBeCloseTo(1 + 2 * BOSS_HEX.curse.taken, 5);
    bosses.curse(sim, who, 9);
    expect(hero.hex!.curse).toBe(BOSS_HEX.curse.max);
    sim.run(BOSS_HEX.curse.lastMs + 1000);
    bosses.parried(sim, boss, hero);
    expect(bosses.outgoing(sim, boss, who)).toBe(1);
  });

  it('Lời Nguyền Mặt Trời bám theo tướng tới lúc nổ', () => {
    const { sim, boss, hero } = watch('pharaoh');
    pin(hero, 420, 470);
    cast(sim, boss, 'sunMark');
    const z = sim.bossZones[0];
    sim.run(1500);
    hero.x = 250;
    hero.y = 380;
    sim.run(200);
    expect([Math.round(z.x), Math.round(z.y)]).toEqual([250, 380]);
  });

  it('Thần Phạt đuổi theo nhưng chậm hơn tướng đang chạy', () => {
    const { sim } = watch('pharaoh');
    expect(PHARAOH.beamSpeed).toBeLessThan(sim.hero.moveSpeed);
  });
});

describe('Vô Minh', () => {
  it('phép tính nào cũng có đúng một đáp án đúng trong ba đáp án khác nhau', () => {
    let s = 1;
    const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 400; i++) {
      const q = makeRiddle(rand);
      const [a, op, b] = q.text.split(' ');
      const real = op === '×' ? Number(a) * Number(b) : op === '+' ? Number(a) + Number(b) : Number(a) - Number(b);
      expect(q.answer).toBe(real);
      expect(new Set(q.options).size).toBe(3);
      expect(q.options).toContain(real);
      for (const o of q.options) expect(o).toBeGreaterThan(0);
    }
  });

  it('mất 20% máu thì ra câu hỏi, đứng ở vòng đúng là an toàn', () => {
    for (const right of [true, false]) {
      const { sim, boss, hero, b } = watch('voMinh');
      pin(hero, 420, 470);
      b.nextMove = 1e12;
      boss.nextAttack = 1e12;
      boss.hp = Math.round(boss.maxHp * 0.79);
      sim.run(20);
      expect(only(sim, 'bossRiddle')).toHaveLength(1);
      const { safe } = sim.bossZones[0];
      const s = safe!.find((o) => !!o.right === right)!;
      pin(hero, s.x, s.y);
      const t = sim.time;
      sim.run(bossMove('riddle')!.windup + 50);
      expect(lost(sim, t) > 0).toBe(!right);
      expect(only(sim, 'bossFx').some((e) => e.fx === (right ? 'riddleRight' : 'riddleWrong'))).toBe(true);
    }
  });

  /** Vô Minh vừa ra câu hỏi, chưa làm gì khác. */
  const asked = (more: Partial<BattleConfig>) => {
    const w = watch('voMinh', more);
    w.b.nextMove = 1e12;
    w.boss.nextAttack = 1e12;
    w.boss.hp = Math.round(w.boss.maxHp * 0.79);
    w.sim.run(20);
    return { ...w, zone: w.sim.bossZones[0] };
  };

  it('bật Tự động thì tướng không tự chạy vào vòng nào', () => {
    const { sim, boss, hero, zone } = asked({ autoSkill: true });
    // Đứng sát boss, ngoài mọi vòng: tướng chỉ đứng đánh tiếp.
    hero.x = boss.x - 60;
    hero.y = zone.safe!.some((s) => floorDist(s, { x: boss.x - 60, y: boss.y }) <= s.r) ? boss.y - 60 : boss.y;
    const x = hero.x;
    sim.run(3000);
    expect(Math.abs(hero.x - x)).toBeLessThan(120);
    expect(sim.fleeing.has(hero.id)).toBe(false);
  });

  it('người chơi đưa tướng vào một vòng thì tướng ở lại vòng đó, đúng hay sai', () => {
    for (const right of [true, false]) {
      const { sim, hero, zone } = asked({ autoSkill: true });
      const s = zone.safe!.find((o) => !!o.right === right)!;
      hero.x = s.x;
      hero.y = s.y;
      sim.commandMoveTo(s.x + 12, s.y);
      sim.run(4000);
      expect(floorDist(s, hero)).toBeLessThanOrEqual(s.r);
    }
  });

  it('Phó tướng chạy theo tướng, không để lộ đáp án', () => {
    for (const right of [true, false]) {
      const { sim, hero, zone } = asked({ allies: [{ heroId: 'lubu', level: 50 }] });
      const a = sim.allyHeroes[0];
      a.hp = a.maxHp = 1e9;
      const s = zone.safe!.find((o) => !!o.right === right)!;
      pin(hero, s.x, s.y);
      sim.run(4000);
      expect(floorDist(s, a)).toBeLessThanOrEqual(s.r);
    }
  });

  it('tướng đứng chắn ở mép vòng thì cả đội Phó tướng vẫn vòng vào được', () => {
    for (const side of [-1, 1]) {
      const { sim, hero, zone } = asked({ allies: [{ heroId: 'lubu', level: 50 }, { heroId: 'chucuoi', level: 50 }, { heroId: 'wukong', level: 50 }] });
      const s = zone.safe!.find((o) => o.right)!;
      pin(hero, s.x + side * 88, s.y - 12);
      sim.allyHeroes.forEach((a, i) => {
        a.hp = a.maxHp = 1e9;
        a.x = hero.x + side * (52 + 40 * i);
        a.y = hero.y + 30 - 25 * i;
      });
      sim.run(5000);
      for (const a of sim.allyHeroes) expect(floorDist(s, a)).toBeLessThanOrEqual(s.r);
    }
  });

  it('đòn trúng lấy năng lượng của tướng và hồi máu cho nó', () => {
    const { sim, boss, hero } = watch('voMinh');
    pin(hero, 660, 470);
    boss.hp = Math.round(boss.maxHp * 0.9);
    hero.energy = 50;
    const hp = boss.hp;
    cast(sim, boss, 'mindOrbs');
    sim.run(950);
    expect(hero.energy).toBeLessThanOrEqual(50 - VO_MINH.drainEnergy + 5);
    expect(boss.hp).toBeGreaterThan(hp);
  });

  it('Chuông Lặng khoá chiêu của tướng trong chốc lát', () => {
    const { sim, boss, hero } = watch('voMinh', { heroId: 'lubu', level: 100, startEnergy: 100 });
    hero.x = 660;
    hero.nextAttack = 1e12;
    expect(sim.canSkill1().reason).not.toBe('Đang bị câm lặng');
    cast(sim, boss, 'hushBell');
    sim.run(1020);
    expect(sim.canSkill1()).toEqual({ ok: false, reason: 'Đang bị câm lặng' });
    sim.run(VO_MINH.silenceMs + 50);
    expect(sim.canSkill1().reason).not.toBe('Đang bị câm lặng');
  });
});

describe('Thẻ thua trận boss', () => {
  it('ghi boss còn bao nhiêu máu và cách đánh nó', () => {
    const { sim, boss } = watch('infernoLord');
    boss.hp = Math.round(boss.maxHp * 0.243);
    expect(bosses.standing(sim)).toEqual({ text: 'Viêm Ma Vương còn 24% máu', tip: BOSSES.infernoLord.tip });
    // Còn một chút máu thì ghi 1%, không ghi 0%.
    boss.hp = 1;
    expect(bosses.standing(sim)!.text).toBe('Viêm Ma Vương còn 1% máu');
  });

  it('hai boss thì ghi cả hai, boss đã hạ thì không nhắc nữa', () => {
    const { sim } = watch('treantBoss', { enemies: [spec('treantBoss', 970, 425), spec('infernoLord', 1045, 530)] });
    const [tree, fire] = sim.enemies().filter((u) => u.boss);
    expect(bosses.standing(sim)!.text).toBe('Cổ Thụ Ma Thần còn 100% máu, Viêm Ma Vương còn 100% máu');
    tree.alive = false;
    expect(bosses.standing(sim)).toEqual({ text: 'Viêm Ma Vương còn 100% máu', tip: BOSSES.infernoLord.tip });
    fire.alive = false;
    expect(bosses.standing(sim)).toBeNull();
  });
});
