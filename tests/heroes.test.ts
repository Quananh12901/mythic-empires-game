import { describe, expect, it } from 'vitest';
import { ARENA, BattleSim, MAX_FRAME_MS, X1_TEMPO, type BattleEvent, type EnemySpec } from '../src/battle/BattleSim';
import { DEV_SAVE_KEY, SAVE_KEY } from '../src/config/constants';
import { MAX_LEVEL } from '../src/config/evolution';
import { HERO_MAX_LEVEL, heroStats, heroTierOf, heroXpToNext, isAwakeningLevel, SKILL_TUNING } from '../src/config/heroes';
import { KAEL } from '../src/config/kael';
import { bus } from '../src/core/EventBus';
import type { SaveData } from '../src/core/types';
import { COMBO, COMBO_CONFIG, sampleBasic, sampleCombo } from '../src/heroes/combo';
import { fightFrames, FORMS, frameMeta, hasFrame, hasMotion, poseFrame, selectCombatFrame, shadowFrames, villageFrames } from '../src/heroes/kaelArt';
import { HeroManager } from '../src/heroes/HeroManager';
import { BuildingManager } from '../src/systems/BuildingManager';
import { RewardService } from '../src/systems/learning/RewardService';
import { PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, SaveManager, sanitizeV2 } from '../src/systems/SaveManager';

class FakeStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

function setup(data: SaveData = createDefaultSave(0)) {
  const resources = new ResourceManager(data);
  const buildings = new BuildingManager(data, resources, () => 0);
  const heroes = new HeroManager(data, resources, buildings);
  const player = new PlayerManager(data);
  const rewards = new RewardService(data, resources, player, heroes);
  return { data, resources, buildings, heroes, rewards };
}

const rich = { gold: 1e9, wood: 1e9, stone: 1e9, knowledge: 1e9 };

/** Hình nhân đứng ngay trước mặt, máu rất nhiều và không gây sát thương đáng kể. */
const DUMMY: EnemySpec[] = [{ name: 'Hình nhân', look: 'shadow', hpMult: 100_000, atkMult: 0, x: 460, y: 450 }];

function battle(level: number, extra: Partial<ConstructorParameters<typeof BattleSim>[0]> = {}) {
  return new BattleSim({ heroId: 'kael', level, drop: { x: 400, y: 450 }, enemies: DUMMY, ...extra });
}

/** Chạy trận và bấm Bách Liệt Quyền mỗi khi sẵn sàng (chiêu này phải bấm, không còn tự dùng). */
function runPressingCombo(sim: BattleSim, ms: number) {
  const end = sim.time + ms;
  while (sim.time < end && !sim.ended) {
    sim.requestCombo();
    sim.run(Math.min(20, end - sim.time));
  }
}

const comboHits = (log: BattleEvent[]) => log.filter((e): e is Extract<BattleEvent, { type: 'hit' }> => e.type === 'hit' && e.index !== undefined);

describe('cấp và bậc tướng', () => {
  it('đổi bậc đúng ở 21, 41, 61, 81 và tối đa cấp 100', () => {
    const cases: [number, number][] = [
      [1, 1], [20, 1], [21, 2], [40, 2], [41, 3], [60, 3], [61, 4], [80, 4], [81, 5], [100, 5],
    ];
    for (const [lv, tier] of cases) expect(heroTierOf(lv), `cấp ${lv}`).toBe(tier);
    expect([21, 41, 61, 81].every((l) => isAwakeningLevel(l))).toBe(true);
    expect([1, 20, 22, 100].some((l) => isAwakeningLevel(l))).toBe(false);
    expect(HERO_MAX_LEVEL).toBe(100);
    expect(HERO_MAX_LEVEL).not.toBe(MAX_LEVEL);
  });

  it('cấp tướng không bị giới hạn bởi cấp tối đa công trình', () => {
    const { heroes, resources } = setup();
    resources.add(rich);
    heroes.devSetLevel('kael', 99);
    heroes.addXp(heroXpToNext(99));
    // cấp 100 không phải mốc thức tỉnh nên không cần Đại sảnh
    expect(heroes.levelUp('kael')).toBe(true);
    expect(heroes.level('kael')).toBe(100);
    expect(heroes.check('kael').maxed).toBe(true);
    expect(heroes.levelUp('kael')).toBe(false);
  });

  it('thức tỉnh ở cấp 20 lên 21 cần Đại sảnh và phát sự kiện', () => {
    const { heroes, resources, buildings } = setup();
    resources.add(rich);
    heroes.devSetLevel('kael', 40);
    heroes.addXp(heroXpToNext(40) * 3);
    const hall = buildings.list().find((b) => b.type === 'herohall')!;
    buildings.devSetLevel(hall.id, 5); // bậc I, cần bậc II để thức tỉnh lên bậc III
    expect(heroes.check('kael').awakening).toBe(true);
    expect(heroes.levelUp('kael')).toBe(false);
    expect(heroes.check('kael').reason).toContain('Đại sảnh');
    buildings.devSetLevel(hall.id, 6);
    const seen: number[] = [];
    const off = bus.on('hero:awakened', ({ toTier }) => seen.push(toTier));
    expect(heroes.levelUp('kael')).toBe(true);
    off();
    expect(heroes.level('kael')).toBe(41);
    expect(seen).toEqual([3]);
  });

  it('chỉ số tăng theo cấp và nhảy khi thức tỉnh', () => {
    const a = heroStats('kael', 20);
    const b = heroStats('kael', 21);
    expect(b.atk / a.atk).toBeGreaterThan(1.1);
    expect(heroStats('kael', 100).hp).toBeGreaterThan(heroStats('kael', 99).hp);
  });

  it('đội hình tối đa 5 ô, không trùng tướng, ô mở theo bậc Đại sảnh', () => {
    const { heroes, buildings, data } = setup();
    expect(heroes.teamSlots()).toBe(1);
    expect(heroes.setTeamSlot(1, 'kael')).toBe(false);
    const hall = buildings.list().find((b) => b.type === 'herohall')!;
    buildings.devSetLevel(hall.id, 25);
    expect(heroes.teamSlots()).toBe(5);
    expect(heroes.setTeamSlot(3, 'kael')).toBe(true);
    expect(data.heroes.team.filter((t) => t === 'kael')).toHaveLength(1);
    expect(data.heroes.team[3]).toBe('kael');
  });
});

describe('XP tướng từ học tập', () => {
  it('phần thưởng trùng mã chỉ cộng XP tướng một lần', () => {
    const { rewards, heroes } = setup();
    const grant = { id: 'learn:q-42', source: 'test', resources: { gold: 10 }, heroXp: 15 };
    expect(rewards.grant(grant).granted).toBe(true);
    expect(rewards.grant(grant).granted).toBe(false);
    expect(rewards.grant({ ...grant }).granted).toBe(false);
    expect(heroes.get('kael')!.xp).toBe(15);
  });

  it('bản lưu cũ không có tướng nhận Kael miễn phí ở ô đầu', () => {
    const old = createDefaultSave(0) as unknown as Record<string, unknown>;
    delete old.heroes;
    const fixed = sanitizeV2(old, 0)!;
    expect(fixed.heroes.roster.kael).toEqual({ level: 1, xp: 0 });
    expect(fixed.heroes.team[0]).toBe('kael');
  });

  it('dữ liệu tướng hỏng được sửa: cấp trong khoảng, đội hình không trùng', () => {
    const raw = createDefaultSave(0) as unknown as Record<string, unknown>;
    raw.heroes = { roster: { kael: { level: 999, xp: -5 }, ghost: { level: 3 } }, team: ['kael', 'kael', 'ghost', null, null] };
    const fixed = sanitizeV2(raw, 0)!;
    expect(fixed.heroes.roster.kael).toEqual({ level: 100, xp: 0 });
    expect(fixed.heroes.roster.ghost).toBeUndefined();
    expect(fixed.heroes.team).toEqual(['kael', null, null, null, null]);
  });
});

describe('combo Bách Liệt Quyền', () => {
  it('đúng 13 đòn trong 2,5 giây theo thứ tự tay trái, phải', () => {
    expect(COMBO.duration).toBe(2500);
    expect(COMBO.hits).toHaveLength(13);
    expect(COMBO.hits.map((h) => h.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(COMBO.hits.map((h) => h.hand).join('')).toBe('LR' + 'LR'.repeat(5) + 'R');
    expect(COMBO.hits.map((h) => h.kind)).toEqual(['jab', 'cross', ...Array(10).fill('flurry'), 'finisher']);
    const [jab, cross] = COMBO.hits;
    expect(jab.at).toBeGreaterThanOrEqual(0);
    expect(jab.at).toBeLessThan(200);
    expect(cross.at).toBeGreaterThanOrEqual(200);
    expect(cross.at).toBeLessThan(400);
    const flurry = COMBO.hits.filter((h) => h.kind === 'flurry');
    expect(flurry.every((h) => h.at >= 400 && h.at < 1400)).toBe(true);
    expect(COMBO_CONFIG.flurry.slots.reduce((a, b) => a + b, 0)).toBe(1000);
    // tăng tốc: khoảng cách giữa các cú không tăng
    const gaps = flurry.slice(1).map((h, i) => h.at - flurry[i].at);
    expect(gaps.every((g, i) => i === 0 || g <= gaps[i - 1])).toBe(true);
    expect(gaps[gaps.length - 1]).toBeLessThan(gaps[0]);
    const fin = COMBO.hits[12];
    expect(fin.at).toBeGreaterThanOrEqual(1800);
    expect(fin.at + COMBO.hitstop.ms).toBeLessThanOrEqual(2100);
    // thời điểm tăng dần
    expect(COMBO.hits.every((h, i) => i === 0 || h.at > COMBO.hits[i - 1].at)).toBe(true);
  });

  it('tư thế luân phiên vai, ngưng nhịp tụ lực, giữ hình va chạm 80 ms', () => {
    for (const h of COMBO.hits.slice(0, 12)) {
      const p = sampleCombo(h.at);
      expect(p.hand).toBe(h.hand);
      expect(p.a).toBe(h.hand === 'L' ? 'jabL' : 'crossR');
      expect(p.ext).toBeGreaterThan(0.95);
    }
    expect(sampleCombo(1600).phase).toBe('charge');
    expect(sampleCombo(1790).glow).toBeGreaterThan(0.9);
    expect(sampleCombo(1890).frozen).toBe(true);
    expect(sampleCombo(1959).frozen).toBe(true);
    expect(sampleCombo(1961).frozen).toBe(false);
    expect(sampleCombo(2499).phase).toBe('recover');
  });

  it('trong trận: 13 sự kiện trúng riêng, đúng thứ tự, sát thương kết thúc chỉ một lần', () => {
    const sim = battle(10);
    runPressingCombo(sim, 6000);
    const start = sim.log.find((e) => e.type === 'action' && e.action === 'combo')!;
    expect(start).toBeTruthy();
    const hits = comboHits(sim.log).filter((e) => e.t >= start.t && e.t < start.t + COMBO.duration);
    expect(hits.map((e) => e.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(hits.map((e) => e.t - start.t)).toEqual(COMBO.hits.map((h) => h.at));
    expect(hits.filter((e) => e.kind === 'finisher')).toHaveLength(1);
    expect(hits[12].damage).toBeGreaterThan(hits[11].damage * 5);
  });

  it('đầy Long Huyết giữa combo: đánh trọn 13 đòn rồi mới hóa rồng', () => {
    const sim = battle(100, { startEnergy: 100 });
    let comboStart = -1;
    sim.on((e) => {
      if (e.type === 'action' && e.action === 'combo' && comboStart < 0) comboStart = e.t;
      if (e.type === 'hit' && e.index === 5) Object.assign(sim.hero, { blood: 100, wake: true });
    });
    runPressingCombo(sim, 1500);
    sim.run(3500);
    const hits = comboHits(sim.log).filter((e) => e.t >= comboStart && e.t < comboStart + COMBO.duration);
    expect(hits.map((e) => e.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    const wake = sim.log.find((e) => e.type === 'transform' && e.on);
    expect(wake!.t).toBeGreaterThanOrEqual(comboStart + COMBO.duration);
  });
});

describe('trận đấu', () => {
  it('kết thúc giữa trận huỷ mọi sự kiện còn chờ', () => {
    const sim = battle(10);
    let aborted = false;
    sim.on((e) => {
      if (e.type === 'hit' && e.index === 4 && !aborted) {
        aborted = true;
        sim.abort();
      }
    });
    runPressingCombo(sim, 8000);
    expect(sim.ended).toBe(true);
    expect(sim.result!.outcome).toBe('aborted');
    expect(sim.pendingEvents()).toBe(0);
    const after = sim.log.filter((e) => e.type === 'hit' && e.t > sim.result!.time);
    expect(after).toHaveLength(0);
    expect(comboHits(sim.log).map((e) => e.index)).toEqual([1, 2, 3, 4]);
    const timeAtEnd = sim.time;
    sim.advance(1000);
    expect(sim.time).toBe(timeAtEnd);
  });

  it('nút thứ ba: hình người là Bão Quyền, không hóa rồng ngay. Đầy Long Huyết rồi bấm thì hóa rồng, Pháp Tướng Quyền đưa về hình người', () => {
    const sim = battle(100, { startEnergy: 0, enemies: [{ name: 'Hình nhân', look: 'shadow', hpMult: 100_000, atkMult: 0, x: 520, y: 450 }] });
    expect(sim.requestTransform()).toBe(true);
    sim.run(20);
    expect(sim.hero.action?.kind).toBe('storm');
    expect(sim.requestTransform()).toBe(false);
    sim.run(KAEL.storm.duration);
    expect(sim.hero.dragon).toBeFalsy();
    // đầy Long Huyết và đã bấm hóa rồng
    Object.assign(sim.hero, { blood: 100, wake: true });
    sim.run(20);
    expect(sim.hero.action?.kind).toBe('transform');
    sim.run(SKILL_TUNING.longhoa.castTime + 20);
    expect(sim.hero.dragon).toBe(true);
    expect(sim.hero.scale).toBe(1.8);
    // mới hóa rồng thì chưa tung được chiêu kết
    expect(sim.canTransform().ok).toBe(false);
    sim.run(KAEL.lockMs);
    expect(sim.requestTransform()).toBe(true);
    sim.run(20);
    expect(sim.hero.action?.kind).toBe('dragonAvatar');
    sim.run(KAEL.avatar.duration);
    expect(sim.hero.dragon).toBe(false);
    expect(sim.hero.scale).toBe(1);
  });

  it('Long Hóa: đối thủ không đứng lọt vào thân rồng nhưng vẫn đánh tới', () => {
    const wolves: EnemySpec[] = [0, 1, 2].map((i) => ({ name: 'Sói', look: 'shadow', hpMult: 100_000, atkMult: 1, x: 520 + i * 30, y: 440 + i * 12 }));
    const sim = battle(100, { startEnergy: 0, enemies: wolves });
    Object.assign(sim.hero, { blood: 100, wake: true });
    sim.run(SKILL_TUNING.longhoa.castTime + 20);
    expect(sim.hero.dragon).toBe(true);
    sim.hero.hp = sim.hero.maxHp * 10;
    const hpStart = sim.hero.hp;
    let closest = Infinity;
    for (let t = 0; t < 8000; t += 100) {
      sim.run(100);
      for (const e of sim.enemies()) {
        if (e.alive && Math.abs((e.y - sim.hero.y) * 2) < 44) closest = Math.min(closest, Math.abs(e.x - sim.hero.x));
      }
    }
    // Thân thường giữ 58; rồng to 1,8 lần phải giãn hơn hẳn.
    expect(closest).toBeGreaterThan(95);
    expect(sim.hero.hp).toBeLessThan(hpStart);
  });

  it('Huyết Mạch: đủ 15 tầng thì báo bùng phát một lần, sau đó Long Quyền luôn chí mạng', () => {
    const sim = battle(41);
    runPressingCombo(sim, 30_000);
    const T = SKILL_TUNING.huyetmach;
    expect(sim.hero.passiveStacks).toBe(T.maxStacks);
    const burst = sim.log.filter((e) => e.type === 'bloodline');
    expect(burst).toHaveLength(1);
    const finishers = sim.log.filter((e): e is Extract<BattleEvent, { type: 'hit' }> => e.type === 'hit' && e.kind === 'finisher');
    const after = finishers.filter((e) => e.t > burst[0].t);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((e) => e.crit)).toBe(true);
    expect(finishers.filter((e) => e.t < burst[0].t).every((e) => !e.crit)).toBe(true);
  });

  it('Huyết Mạch chưa mở dưới cấp 41: không tích tầng, không bùng phát', () => {
    const sim = battle(40);
    sim.run(30_000);
    expect(sim.hero.passiveStacks).toBe(0);
    expect(sim.log.some((e) => e.type === 'bloodline')).toBe(false);
  });

  it('Bão Quyền mở ở cấp 61. Dưới cấp 100 thì không tích Long Huyết, không hóa rồng', () => {
    expect(battle(60).canTransform()).toEqual({ ok: false, reason: 'Mở ở cấp 61' });
    const sim = battle(99, { startEnergy: 100 });
    expect(sim.requestTransform()).toBe(true);
    sim.hero.hp = sim.hero.maxHp * 100;
    runPressingCombo(sim, 20_000);
    expect(sim.hero.blood ?? 0).toBe(0);
    expect(sim.log.some((e) => e.type === 'transform')).toBe(false);
  });

  it('Bách Liệt Quyền hồi chiêu 5 giây', () => {
    expect(SKILL_TUNING.bachliet.cooldown).toBe(5000);
    const sim = battle(10);
    sim.hero.hp = sim.hero.maxHp * 100;
    runPressingCombo(sim, 20_000);
    const starts = sim.log.filter((e) => e.type === 'action' && e.action === 'combo').map((e) => e.t);
    expect(starts.length).toBeGreaterThanOrEqual(2);
    // 2,5 giây ra đòn cộng 5 giây hồi chiêu
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(7500);
    expect(starts[1] - starts[0]).toBeLessThan(8500);
  });

  it('Long Hóa tăng sát thương 70%, máu dưới 30% thì hồi máu 15% sát thương gây ra', () => {
    const sim = battle(100, { startEnergy: 100 });
    Object.assign(sim.hero, { blood: 100, wake: true });
    sim.run(1000);
    sim.hero.hp = 1;
    sim.run(3000);
    const dragonHits = sim.log.filter((e): e is Extract<BattleEvent, { type: 'hit' }> => e.type === 'hit' && e.attacker === sim.hero.id && e.t > 1000);
    expect(dragonHits.length).toBeGreaterThan(3);
    // Máu đang rất thấp (dưới 30%) nên Dã Long Huyết nâng hút máu lên đúng 15% sát thương (17/12).
    for (const h of dragonHits.slice(0, 3)) {
      expect(h.heal).toBeGreaterThanOrEqual(Math.round(h.damage * 0.15) - 1);
      expect(h.heal).toBeLessThanOrEqual(Math.round(h.damage * 0.15) + 1);
    }
    const normal = battle(100);
    normal.run(4000);
    const n = normal.log.find((e) => e.type === 'hit' && e.attacker === normal.hero.id && e.kind === 'jab' && e.index === undefined) as Extract<BattleEvent, { type: 'hit' }>;
    const d = sim.log.find((e) => e.type === 'hit' && e.attacker === sim.hero.id && e.kind === 'jab' && e.index === undefined && e.t > 700) as Extract<BattleEvent, { type: 'hit' }>;
    // cùng là cú thọc thường đầu tiên, nội tại mới 0 đến 1 tầng
    expect(d.damage / n.damage).toBeGreaterThan(1.5);
  });

  it('kết thúc trận khi đang Long Hóa phải hoàn nguyên, không giữ hiệu ứng', () => {
    const sim = battle(100, { startEnergy: 100 });
    Object.assign(sim.hero, { blood: 100, wake: true });
    sim.run(2000);
    expect(sim.hero.dragon).toBe(true);
    sim.abort();
    expect(sim.hero.dragon).toBe(false);
    expect(sim.hero.scale).toBe(1);
    expect(sim.log.filter((e) => e.type === 'transform')).toHaveLength(2);
  });

  it('x2 cho cùng chuỗi sự kiện như x1, kể cả khi khung hình không đều', () => {
    const a = new BattleSim({ heroId: 'kael', level: 61, drop: { x: 200, y: 460 }, seed: 3 });
    const b = new BattleSim({ heroId: 'kael', level: 61, drop: { x: 200, y: 460 }, seed: 3 });
    b.setSpeed(2);
    const frames = [16, 17, 33, 16, 100, 16, 40, 16];
    for (let i = 0; i < 4000 && !a.ended; i++) {
      const f = frames[i % frames.length];
      a.advance(f);
      a.advance(f);
      b.advance(f);
    }
    const key = (e: BattleEvent) => JSON.stringify(e);
    const n = Math.min(a.log.length, b.log.length);
    expect(n).toBeGreaterThan(50);
    expect(b.log.slice(0, n).map(key)).toEqual(a.log.slice(0, n).map(key));
  });

  it('khung hình rất dài chỉ chạy bù tối đa MAX_FRAME_MS mỗi lần', () => {
    const sim = battle(10);
    sim.advance(5000);
    // x1 chạy nhanh hơn thời gian thực một chút (X1_TEMPO), x2 gấp đôi.
    expect(sim.time).toBeLessThanOrEqual(MAX_FRAME_MS * X1_TEMPO);
    sim.setSpeed(2);
    sim.advance(5000);
    expect(sim.time).toBeLessThanOrEqual(MAX_FRAME_MS * (X1_TEMPO + 2));
  });

  it('trận tập luyện mặc định có kết quả trong giới hạn thời gian', () => {
    for (const level of [1, 10, 21, 61, 100]) {
      const sim = new BattleSim({ heroId: 'kael', level, drop: { x: 300, y: 470 }, startEnergy: level === 100 ? 100 : 0 });
      if (level === 100) Object.assign(sim.hero, { blood: 100, wake: true });
      sim.run(90_000);
      expect(sim.ended, `cấp ${level}`).toBe(true);
      expect(['victory', 'defeat', 'timeout']).toContain(sim.result!.outcome);
      expect(sim.hero.dragon).toBe(false);
    }
  });

  it('vị trí thả tướng bị giới hạn trong vùng của phe mình', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 1, drop: { x: 5000, y: -10 } });
    expect(sim.hero.x).toBeLessThanOrEqual(ARENA.dropMaxX);
    expect(sim.hero.y).toBeGreaterThanOrEqual(ARENA.floorTop);
  });

  it('Kael luôn quay mặt về phía đối thủ, kể cả khi mục tiêu đầu gục giữa chuỗi combo', () => {
    const foes: EnemySpec[] = [
      { name: 'Trước mặt', look: 'shadow', hpMult: 0.05, atkMult: 0, x: 540, y: 450 },
      { name: 'Sau lưng', look: 'shadow', hpMult: 50, atkMult: 0, x: 410, y: 450 },
    ];
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 480, y: 450 }, enemies: foes });
    sim.run(250);
    // Đòn đầu đánh mục tiêu bên phải (x=540 > 480) rồi mục tiêu đó gục, tự xoay trái sang mục tiêu x=410
    expect(sim.units[1].alive).toBe(false);
    sim.run(400);
    expect(sim.hero.facing).toBe(-1);
  });

  it('mọi hình thái, kể cả bậc I đến IV, có đủ khung đứng chờ, chạy, đánh và điểm nắm tay, vai, tụ lực', () => {
    for (const form of FORMS) {
      expect(hasMotion(form), form).toBe(true);
      for (const row of ['idle', 'run', 'punch']) for (let i = 0; i < 4; i++) expect(hasFrame(`${form}_${row}${i}`), `${form}_${row}${i}`).toBe(true);
      for (const k of ['punch1', 'crossRm']) {
        const m = frameMeta(`${form}_${k}`);
        expect(m.fistX, `${form}_${k} nắm tay`).toBeGreaterThan(0);
        expect(m.shoulderX, `${form}_${k} vai`).toBeLessThan(m.fistX!);
      }
      expect(frameMeta(`${form}_punch0`).glowX, `${form} tụ lực`).toBeGreaterThan(0);
      // Mọi khung nạp cho làng, cho trận và cho bóng tập luyện đều có trong bộ tranh.
      expect(villageFrames(form)).toContain(`${form}_run0`);
      for (const f of [...villageFrames(form), ...fightFrames(form), ...shadowFrames(form)]) expect(hasFrame(f), f).toBe(true);
    }
    expect(poseFrame('t1', 'jabL', 0)).toBe('t1_punch1');
    expect(poseFrame('t3', 'crossR', 0)).toBe('t3_crossRm');
  });

  it('bậc V và Long Hóa dùng chung bộ khung motion đồng nhất cho đấm trái, đấm thẳng phải và tụ lực', () => {
    expect(poseFrame('t5', 'jabL', 0)).toBe('t5_punch1');
    expect(poseFrame('t5', 'crossR', 0)).toBe('t5_crossRm');
    expect(poseFrame('t5', 'charge', 0)).toBe('t5_punch0');
    expect(poseFrame('t5', 'finisher', 0)).toBe('t5_crossRm');
    expect(poseFrame('dragon', 'jabL', 0)).toBe('dragon_punch1');
    expect(poseFrame('dragon', 'crossR', 0)).toBe('dragon_crossRm');
    expect(poseFrame('dragon', 'charge', 0)).toBe('dragon_punch0');
    expect(poseFrame('dragon', 'finisher', 0)).toBe('dragon_crossRm');
  });

  it('hoạt ảnh ra đòn từng tay: giơ cao thế thủ -> duỗi thẳng từng tay -> rút về thế thủ trước khi đổi tay', () => {
    for (const form of ['t5', 'dragon'] as const) {
      // Đòn thọc thẳng tay trái: vào thế thủ cao (punch3) -> phóng thẳng tay trái (punch1) -> rút về thế thủ (punch3)
      expect(selectCombatFrame(form, sampleBasic(10, 'L', 110), 10)).toBe(`${form}_punch3`);
      expect(selectCombatFrame(form, sampleBasic(110, 'L', 110), 110)).toBe(`${form}_punch1`);
      expect(selectCombatFrame(form, sampleBasic(260, 'L', 110), 260)).toBe(`${form}_punch3`);
      // Đòn đấm thẳng tay phải: vào thế thủ cao (punch3) -> phóng thẳng tay phải (crossRm) -> rút về thế thủ (punch3)
      expect(selectCombatFrame(form, sampleBasic(10, 'R', 130), 10)).toBe(`${form}_punch3`);
      expect(selectCombatFrame(form, sampleBasic(130, 'R', 130), 130)).toBe(`${form}_crossRm`);
      expect(selectCombatFrame(form, sampleBasic(260, 'R', 130), 260)).toBe(`${form}_punch3`);

      // Chuỗi 12 đòn đấm thẳng luân phiên trong Bách Liệt Quyền
      const punches = COMBO.hits.slice(0, 12);
      for (let i = 0; i < punches.length; i++) {
        const h = punches[i];
        expect(selectCombatFrame(form, sampleCombo(h.at), h.at)).toBe(h.hand === 'L' ? `${form}_punch1` : `${form}_crossRm`);
        if (i + 1 < punches.length) {
          // Giữa hai cú liên tiếp luôn có nhịp rút tay về punch3
          let sawGuard = false;
          for (let t = h.at + 5; t < punches[i + 1].at; t += 5) {
            if (selectCombatFrame(form, sampleCombo(t), t) === `${form}_punch3`) sawGuard = true;
          }
          expect(sawGuard, `${form} thu tay giữa đòn ${h.index} và ${punches[i + 1].index}`).toBe(true);
        }
      }
    }
  });
});

describe('cách ly bản lưu dev', () => {
  it('nâng cấp tướng trong ?dev không chạm vào bản lưu thật', () => {
    const storage = new FakeStorage();
    const real = createDefaultSave(0);
    real.heroes.roster.kael = { level: 7, xp: 30 };
    storage.setItem(SAVE_KEY, JSON.stringify(real));
    const before = storage.getItem(SAVE_KEY);
    const dev = new SaveManager(storage, { key: DEV_SAVE_KEY, seedFrom: SAVE_KEY, migrateLegacy: false });
    const loaded = dev.load(5);
    expect(loaded.data.heroes.roster.kael.level).toBe(7);
    const { heroes } = setup(loaded.data);
    heroes.devSetLevel('kael', 100);
    heroes.addXp(5000);
    dev.saveNow();
    expect(storage.getItem(SAVE_KEY)).toBe(before);
    const devData = JSON.parse(storage.getItem(DEV_SAVE_KEY)!) as SaveData;
    expect(devData.heroes.roster.kael.level).toBe(100);
    // trận đấu không ghi gì vào bản lưu
    const keys = [...storage.map.keys()].sort();
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 300, y: 470 } });
    sim.run(30_000);
    expect([...storage.map.keys()].sort()).toEqual(keys);
    expect(storage.getItem(SAVE_KEY)).toBe(before);
  });
});
