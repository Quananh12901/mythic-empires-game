import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleEvent, type EnemySpec } from '../src/battle/BattleSim';
import { KAEL_DRAGON_SKILLS, SKILL_TUNING } from '../src/config/heroes';

type Hit = Extract<BattleEvent, { type: 'hit' }>;
type Fx = Extract<BattleEvent, { type: 'dragonFx' }>;

/** Hình nhân trâu, không gây sát thương (atkMult 0) trừ khi cần. */
const dummies = (n: number, atkMult = 0, hpMult = 100_000): EnemySpec[] =>
  Array.from({ length: n }, (_, i) => ({ name: 'Hình nhân', look: 'shadow', hpMult, atkMult, x: 470 + (i % 2) * 20, y: 420 + i * 22 }));

/** Trận cấp 100 đã hóa rồng xong. */
function dragonBattle(enemies: EnemySpec[], startEnergy = 0, seed = 7): BattleSim {
  const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 400, y: 450 }, enemies, startEnergy, seed });
  sim.requestTransform();
  sim.run(SKILL_TUNING.longhoa.castTime + 30);
  expect(sim.hero.dragon).toBe(true);
  return sim;
}

/** Chạy trận và bấm Cuồng Long Loạn Vũ (phím 1) liên tục, vì chiêu này giờ phải bấm mới dùng. */
function runPressingCombo(sim: BattleSim, ms: number) {
  const end = sim.time + ms;
  while (sim.time < end && !sim.ended) {
    sim.requestCombo();
    sim.run(Math.min(20, end - sim.time));
  }
}

const heroHits = (sim: BattleSim, kind?: string): Hit[] =>
  sim.log.filter((e): e is Hit => e.type === 'hit' && e.attacker === sim.hero.id && (!kind || e.kind === kind));
const dragonFx = (sim: BattleSim, fx: Fx['fx']): Fx[] => sim.log.filter((e): e is Fx => e.type === 'dragonFx' && e.fx === fx);

describe('Kael dạng rồng: bộ chiêu riêng', () => {
  it('danh sách chiêu rồng thay đúng 5 chiêu hình người', () => {
    expect(KAEL_DRAGON_SKILLS.map((s) => s.replaces)).toEqual(['longquyen', 'bachliet', 'longlan', 'huyetmach', 'thienlong']);
  });

  it('Bá Long Trảo Quyền: cú đánh thường thứ 4 là đấm móc, hất địch thường lên không', () => {
    const sim = dragonBattle(dummies(1));
    sim.hero.cooldowns.combo = Infinity; // chỉ xem đánh thường
    sim.run(6000);
    const basics = heroHits(sim).filter((h) => h.kind === 'jab' || h.kind === 'cross' || h.kind === 'dragonUpper');
    expect(basics.length).toBeGreaterThanOrEqual(8);
    const kinds = basics.slice(0, 8).map((h) => h.kind);
    expect(kinds[3]).toBe('dragonUpper');
    expect(kinds[7]).toBe('dragonUpper');
    expect(kinds.filter((k) => k === 'dragonUpper')).toHaveLength(2);
    // đích bị hất lên (đứng yên) ngay sau cú móc
    const up = basics[3];
    const dummy = sim.enemies()[0];
    expect(dummy.stunnedUntil).toBeGreaterThan(up.t);
  });

  it('Cuồng Long Loạn Vũ thay Bách Liệt Quyền và đánh mọi địch quanh thân, đông địch thì nặng hơn', () => {
    const one = dragonBattle(dummies(1));
    runPressingCombo(one, 4000);
    const three = dragonBattle(dummies(3));
    runPressingCombo(three, 4000);
    for (const sim of [one, three]) {
      expect(sim.log.some((e) => e.type === 'action' && e.action === 'combo' && e.t > 700)).toBe(false);
      expect(sim.log.some((e) => e.type === 'action' && e.action === 'dragonRampage')).toBe(true);
    }
    const r1 = heroHits(one, 'dragonRampage');
    const r3 = heroHits(three, 'dragonRampage');
    // cùng một nhịp trúng cả 3 hình nhân
    const beat = r3[0].index;
    expect(new Set(r3.filter((h) => h.index === beat).map((h) => h.target)).size).toBe(3);
    // một nhịp với 3 địch nặng hơn với 1 địch (cùng nội tại ở nhịp đầu)
    expect(r3[0].damage).toBeGreaterThan(r1[0].damage * 1.2);
  });

  it('Long Bộ Tá Lực luôn bật khi là rồng: đầy máu vẫn gạt đòn và phản đòn, không tạo khiên', () => {
    // Né theo xác suất nên gộp vài trận cho chắc.
    let parries = 0;
    let taken = 0;
    let counters = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const sim = dragonBattle(dummies(3, 0.6, 100_000), 0, seed);
      const from = sim.time;
      // chạy lâu hơn hẳn 2,5 giây hiệu lực cũ: nửa sau trận vẫn gạt đều
      sim.run(16_000);
      expect(sim.hero.dragon).toBe(true);
      expect(sim.parryActive(sim.hero)).toBe(true);
      expect(sim.log.some((e) => e.type === 'shield' && e.on)).toBe(false);
      expect(sim.log.some((e) => e.type === 'dodge' && e.parry && e.t > from + 8_000)).toBe(true);
      parries += sim.log.filter((e) => e.type === 'dodge' && e.parry).length;
      taken += sim.log.filter((e) => e.type === 'hit' && e.target === sim.hero.id && e.t > from).length;
      counters += heroHits(sim, 'dragonCounter').length;
    }
    expect(parries).toBeGreaterThan(0);
    expect(counters).toBeGreaterThan(0);
    // khoảng 60% đòn bị gạt
    expect(parries / (parries + taken)).toBeGreaterThan(0.35);
    expect(parries / (parries + taken)).toBeLessThan(0.85);
  });

  it('dạng người vẫn dùng Long Lân Hộ Thể', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 400, y: 450 }, enemies: dummies(1) });
    sim.hero.hp = sim.hero.maxHp * 0.6;
    sim.run(100);
    expect(sim.log.some((e) => e.type === 'shield' && e.on)).toBe(true);
    expect(sim.parryActive(sim.hero)).toBe(false);
    expect(sim.log.some((e) => e.type === 'dodge' && e.parry)).toBe(false);
  });

  it('Dã Long Huyết: dưới 30% máu thì Cuồng Bạo, gỡ trói chân; trở về người thì tắt', () => {
    const sim = dragonBattle(dummies(1));
    sim.hero.rootedUntil = 1e9;
    sim.hero.hp = sim.hero.maxHp * 0.2;
    sim.run(50);
    expect(sim.hero.frenzy).toBe(true);
    expect(sim.hero.rootedUntil).toBe(0);
    expect(dragonFx(sim, 'frenzyOn')).toHaveLength(1);
    sim.hero.hp = sim.hero.maxHp * 10; // không để hình nhân hạ gục trong lúc chờ
    sim.hero.hp = sim.hero.maxHp * 0.2;
    sim.run(SKILL_TUNING.longhoa.toggleCooldown);
    expect(sim.requestTransform()).toBe(true);
    sim.run(50);
    expect(sim.hero.frenzy).toBe(false);
    expect(dragonFx(sim, 'frenzyOff')).toHaveLength(1);
  });

  const stealRatios = (hpPct: number) => {
    const sim = dragonBattle(dummies(1));
    sim.hero.hp = sim.hero.maxHp * hpPct;
    const from = sim.time;
    sim.run(1500);
    const hits = heroHits(sim).filter((h) => h.t > from && h.heal > 0 && h.damage >= 100);
    expect(hits.length).toBeGreaterThan(0);
    return hits.map((h) => h.heal / h.damage);
  };

  it('hút máu dạng rồng 5% sát thương khi máu từ 30% trở lên', () => {
    for (const r of stealRatios(0.6)) {
      expect(r).toBeGreaterThan(0.04);
      expect(r).toBeLessThan(0.06);
    }
  });

  it('Dã Long Huyết: máu dưới 30% thì hút máu 15% sát thương', () => {
    for (const r of stealRatios(0.2)) {
      expect(r).toBeGreaterThan(0.14);
      expect(r).toBeLessThan(0.16);
    }
  });

  it('dạng rồng chạy nhanh hơn dạng người', () => {
    const far = (dragon: boolean) => {
      const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 200, y: 450 }, enemies: dummies(1), seed: 3 });
      if (dragon) {
        sim.requestTransform();
        sim.run(SKILL_TUNING.longhoa.castTime + 30);
        expect(sim.hero.dragon).toBe(true);
      } else {
        sim.run(SKILL_TUNING.longhoa.castTime + 30);
      }
      const x0 = sim.hero.x;
      sim.setMoveVector(0, 1);
      sim.run(400);
      return Math.hypot(sim.hero.x - x0, sim.hero.y - 450);
    };
    const human = far(false);
    const dragon = far(true);
    expect(human).toBeGreaterThan(10);
    expect(dragon / human).toBeGreaterThan(1.15);
  });

  it('dạng rồng đánh nhanh hơn trước (+45% tốc đánh)', () => {
    expect(SKILL_TUNING.longhoa.aspd).toBeCloseTo(0.45);
    expect(SKILL_TUNING.longhoa.moveMult).toBeGreaterThan(1);
  });

  it('Long Thần Nhất Quyền thay Thiên Long Phá Giới khi là rồng', () => {
    const human = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 400, y: 450 }, enemies: dummies(1), startEnergy: 100 });
    human.requestUltimate();
    human.run(50);
    expect(human.hero.action?.kind).toBe('ultimate');

    const sim = dragonBattle(dummies(1), 100);
    expect(sim.requestUltimate()).toBe(true);
    sim.run(20);
    expect(sim.hero.action?.kind).toBe('dragonGodFist');
    expect(sim.hero.energy).toBeLessThanOrEqual(100 - SKILL_TUNING.longthan.cost + 5);
    // đang thi triển thì không bấm lại, không tắt Long Hóa được
    expect(sim.canUltimate().ok).toBe(false);
    expect(sim.canTransform().ok).toBe(false);
  });

  it('Long Thần Nhất Quyền: chiến trường đứng yên tới nhịp Bùng, đấm chí mạng đối thủ mạnh nhất, sóng quyền làm choáng', () => {
    const g = SKILL_TUNING.longthan;
    const enemies: EnemySpec[] = [
      { name: 'Võ sinh', look: 'shadow', hpMult: 100_000, atkMult: 1, x: 520, y: 450 },
      { name: 'Giáo đầu', look: 'shadowBoss', hpMult: 200_000, atkMult: 1, x: 700, y: 455 },
      { name: 'Võ sinh', look: 'shadow', hpMult: 100_000, atkMult: 1, x: 820, y: 450 },
    ];
    const sim = dragonBattle(enemies, 100);
    // máu cao để chắc sống; không vượt máu tối đa vì phản đòn Tá Lực hút máu sẽ kéo về mức tối đa
    sim.hero.maxHp *= 10;
    sim.hero.hp = sim.hero.maxHp * 0.6;
    sim.requestUltimate();
    sim.run(20);
    const start = sim.hero.action!.start;
    const burstAt = start + g.still + g.eyes + g.dash + g.freeze;
    const before = sim.enemies().map((e) => ({ x: e.x, y: e.y }));
    const hpBefore = sim.hero.hp;
    sim.run(burstAt - sim.time - 20);
    // đối thủ không nhúc nhích, không đòn nào trúng Kael trong lúc dừng hình
    sim.enemies().forEach((e, i) => {
      expect(e.x).toBeCloseTo(before[i].x, 0);
      expect(e.y).toBeCloseTo(before[i].y, 0);
    });
    // không mất máu (có thể tăng nhẹ nếu một cú phản đòn Tá Lực từ trước đó vừa trúng)
    expect(sim.hero.hp).toBeGreaterThanOrEqual(hpBefore);
    expect(sim.log.some((e) => e.type === 'hit' && e.target === sim.hero.id && e.t > start)).toBe(false);
    // đã lướt tới sát đích (giáo đầu, máu nhiều nhất)
    const boss = sim.enemies()[1];
    expect(Math.abs(sim.hero.x - boss.x)).toBeLessThan(260);
    expect(['godStill', 'godEyes', 'godDash', 'godFreeze'].every((k) => dragonFx(sim, k as Fx['fx']).length === 1)).toBe(true);

    sim.run(60);
    const fist = heroHits(sim, 'dragonGodFist');
    expect(fist).toHaveLength(1);
    expect(fist[0].target).toBe(boss.id);
    expect(fist[0].crit).toBe(true);
    expect(dragonFx(sim, 'godBurst')).toHaveLength(1);
    // võ sinh phía sau đích nằm trên đường sóng quyền, võ sinh phía trước thì không
    const wave = heroHits(sim, 'dragonGodWave');
    expect(wave.map((h) => h.target)).toContain(sim.enemies()[2].id);
    expect(sim.enemies()[2].stunnedUntil).toBeGreaterThanOrEqual(burstAt + g.stunMs - 20);
    expect(boss.stunnedUntil).toBeGreaterThanOrEqual(burstAt + g.stunMs - 20);
    // hết chiêu thì trận chạy tiếp bình thường
    sim.run(g.recover + g.stunMs + 500);
    expect(sim.hero.action?.kind).not.toBe('dragonGodFist');
    // địch đánh lại Kael (trúng hoặc bị Tá Lực gạt). Bách Liệt giờ phải bấm, Kael chỉ đánh thường nên
    // cú đấm của địch hay bị đòn của Kael cắt ngang: chờ thêm một lúc cho địch kịp ra đòn.
    sim.run(2000);
    expect(sim.log.some((e) => e.t > burstAt && ((e.type === 'hit' && e.target === sim.hero.id) || (e.type === 'dodge' && e.parry)))).toBe(true);
  });

  it('Long Thần Nhất Quyền hạ gục đích thì dừng thêm một nhịp', () => {
    const enemies: EnemySpec[] = [{ name: 'Võ sinh', look: 'shadow', hpMult: 1, atkMult: 0, x: 620, y: 450 }, ...dummies(1)];
    enemies[1] = { ...enemies[1], hpMult: 0.5, x: 900 };
    const sim = new BattleSim({ heroId: 'kael', level: 100, drop: { x: 300, y: 450 }, enemies, startEnergy: 100 });
    sim.requestTransform();
    sim.run(SKILL_TUNING.longhoa.castTime + 30);
    // Hai đối thủ máu bằng nhau: lấy đứa gần hơn. Nâng máu tối đa đứa đầu để chắc là đích.
    sim.enemies()[0].maxHp += 1;
    sim.requestUltimate();
    sim.run(3000);
    expect(dragonFx(sim, 'godKill').length).toBe(1);
  });

  it('kết thúc trận giữa Long Thần Nhất Quyền không để lại dừng hình hay Long Hóa', () => {
    const sim = dragonBattle(dummies(1), 100);
    sim.requestUltimate();
    sim.run(500);
    sim.abort();
    expect(sim.hero.dragon).toBe(false);
    expect(sim.pendingEvents()).toBe(0);
  });
});

describe('Kael dạng rồng trong màn bảo vệ thành', () => {
  it('tướng thống lĩnh hóa rồng chạy nhanh hơn', async () => {
    const { DefenseSim } = await import('../src/battle/DefenseSim');
    const far = (dragon: boolean) => {
      const sim = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'kael', level: 100 } });
      if (dragon) expect(sim.requestTransform()).toBe(true);
      sim.run(1000);
      expect(!!sim.cmdState?.dragon).toBe(dragon);
      const c = sim.commander!;
      const x0 = c.x;
      const y0 = c.y;
      sim.setMoveVector(0, 1);
      sim.run(300);
      return Math.hypot(c.x - x0, c.y - y0);
    };
    const human = far(false);
    const dragon = far(true);
    expect(human).toBeGreaterThan(5);
    expect(dragon / human).toBeGreaterThan(1.15);
  });
});
