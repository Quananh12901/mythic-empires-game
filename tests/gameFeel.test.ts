import { describe, expect, it } from 'vitest';
import { barCount, compile, noteFreq, SCORES, scoreBeats, type MusicId } from '../src/audio/score';
import { BattleSim } from '../src/battle/BattleSim';
import { HitFeel, impactOf } from '../src/battle/HitFeel';
import { ARENA_ROSTERS, FOREST_UNITS } from '../src/config/forest';
import { HEROES, type HeroId } from '../src/config/heroes';
import { PROLOGUE, shouldOfferPrologue, showcaseEnemyLevel } from '../src/config/prologue';
import { createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';

const HERO_IDS = Object.keys(HEROES) as HeroId[];

describe('Nhạc nền', () => {
  it('nốt đúng tần số', () => {
    expect(noteFreq('A4')).toBeCloseTo(440);
    expect(noteFreq('Bb3')).toBeCloseTo(233.08, 1);
    expect(() => noteFreq('H2')).toThrow();
  });

  it.each(Object.keys(SCORES) as MusicId[])('bản %s: mọi bè lặp khớp độ dài bài, nốt nằm trong bài', (id) => {
    const s = SCORES[id];
    const total = scoreBeats(s);
    for (const p of s.parts) expect((total / 4) % barCount(p)).toBe(0);
    const notes = compile(s);
    expect(notes.length).toBeGreaterThan(50);
    for (const n of notes) {
      expect(n.beat).toBeGreaterThanOrEqual(0);
      expect(n.beat + n.len).toBeLessThanOrEqual(total + 1e-6);
    }
  });
});

describe('Lực đòn đánh', () => {
  it('khựng hình giữ lại đúng số ms rồi chạy tiếp, không khựng dồn khi trúng nhiều địch', () => {
    const f = new HitFeel(240);
    f.stop(80);
    f.stop(80);
    let t = 0;
    for (let i = 0; i < 20; i++) t += f.step(16);
    expect(t).toBeCloseTo(320 - 80);
  });

  it('chậm lại theo tỉ lệ rồi trở về bình thường', () => {
    const f = new HitFeel();
    f.slow(100, 0.25);
    expect(f.step(100)).toBeCloseTo(25);
    expect(f.step(16)).toBe(16);
  });

  it('đòn nặng mạnh hơn đòn thường, sát thương theo nhịp không gây lùi', () => {
    expect(impactOf('finisher').push).toBeGreaterThan(impactOf('jab').push);
    expect(impactOf('jab').stop).toBe(0);
    expect(impactOf('lubuBurn')).toEqual({ stop: 0, push: 0, zoom: 0 });
  });
});

describe('Dao động sát thương', () => {
  const dealt = (damageSpread?: number) => {
    const sim = new BattleSim({ heroId: 'kael', level: 1, drop: { x: 300, y: 470 }, seed: 3, damageSpread });
    sim.run(20_000);
    return sim.log.flatMap((e) => (e.type === 'hit' && e.attacker === sim.hero.id && !e.killed && e.kind !== 'finisher' ? [e.damage] : []));
  };
  it('mặc định số cố định, bật lên thì số lệch nhau trong khoảng cho phép', () => {
    const flat = dealt();
    const spread = dealt(0.08);
    expect(new Set(spread).size).toBeGreaterThan(new Set(flat).size);
    const top = Math.max(...flat);
    for (const d of spread) expect(d).toBeLessThanOrEqual(Math.ceil(top * 1.08) + 1);
  });
});

describe('Trận mở đầu', () => {
  it.each(HERO_IDS)('%s luôn thắng kể cả khi không bấm chiêu nào, có chiêu thì dưới 30 giây', (heroId) => {
    const run = (autoSkill: boolean) => {
      const sim = new BattleSim({
        heroId,
        level: PROLOGUE.heroLevel,
        drop: { x: 300, y: 470 },
        seed: 5,
        unlockAllSkills: true,
        startEnergy: 100,
        autoSkill,
        enemyLevel: PROLOGUE.enemyLevel,
        enemies: ARENA_ROSTERS[PROLOGUE.roster as 'treantBoss'].units.map((u) => {
          const d = FOREST_UNITS[u.unit];
          return { name: d.name, look: u.unit, forest: u.unit, hpMult: d.hpMult, atkMult: d.atkMult, x: u.x, y: u.y };
        }),
      });
      sim.run(90_000);
      return sim.result;
    };
    expect(run(false)?.outcome).toBe('victory');
    const r = run(true);
    expect(r?.outcome).toBe('victory');
    expect(r!.time).toBeLessThan(30_000);
  });

  it.each([
    ['kael', 'shadowLord', 100],
    ['vanlong', 'pharaoh', 100],
    ['lubu', 'voMinh', 60],
  ] as const)('Thử chiêu: %s gặp %s thì boss đi hết ba giai đoạn rồi mới gục', (heroId, foe, level) => {
    const sim = new BattleSim({
      heroId,
      level,
      drop: { x: 300, y: 470 },
      seed: 5,
      unlockAllSkills: true,
      startEnergy: 100,
      autoSkill: true,
      enemyLevel: showcaseEnemyLevel(level),
      enemies: ARENA_ROSTERS[foe].units.map((u) => {
        const d = FOREST_UNITS[u.unit];
        return { name: d.name, look: u.unit, forest: u.unit, hpMult: d.hpMult, atkMult: d.atkMult, x: u.x, y: u.y };
      }),
    });
    sim.run(120_000);
    expect(sim.result?.outcome).toBe('victory');
    expect(sim.result!.time).toBeGreaterThan(25_000);
    expect(sim.log.filter((e) => e.type === 'bossPhase').map((e) => e.phase)).toEqual([2, 3]);
  });

  it('chỉ mời người chưa chơi gì, và nhớ là đã xem sau khi lưu', () => {
    const d = createDefaultSave(1, 'longtoc');
    expect(shouldOfferPrologue(d)).toBe(true);
    expect(shouldOfferPrologue({ ...d, player: { ...d.player, xp: 5 } })).toBe(false);
    const seen = sanitizeV2(JSON.parse(JSON.stringify({ ...d, prologueSeen: true })))!;
    expect(shouldOfferPrologue(seen)).toBe(false);
    expect(sanitizeV2(JSON.parse(JSON.stringify(d)))!.prologueSeen).toBeUndefined();
  });

  it('mọi tướng có ít nhất một chiêu bấm được từ cấp 1', () => {
    const first: Record<HeroId, string> = { kael: 'bachliet', wukong: 'phanthan', lubu: 'xichtho', chucuoi: 'nguyetanh', diepham: 'hanhtubi', vanlong: 'thuylongquyen', megumi: 'trieuhoi', nguumavuong: 'manngu', nhaiti: 'anhtap', giacatluong: 'giodong', hangnga: 'trangram', thanhsuong: 'hoiphong', nhatthuc: 'xungnhat', duongtien: 'hoaung' };
    for (const id of HERO_IDS) expect(HEROES[id].skills.find((s) => s.id === first[id])!.unlockLevel).toBe(1);
  });
});
