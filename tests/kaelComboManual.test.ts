import { describe, expect, it } from 'vitest';
import { BattleSim, type EnemySpec } from '../src/battle/BattleSim';
import { DefenseSim, type DefenseEvent } from '../src/battle/DefenseSim';
import { HEROES, SKILL_TUNING } from '../src/config/heroes';

/** Hình nhân trâu, không gây sát thương. */
const dummy = (x: number): EnemySpec[] => [{ name: 'Hình nhân', look: 'shadow', hpMult: 100_000, atkMult: 0, x, y: 450 }];
const comboStarts = (sim: BattleSim) => sim.log.filter((e) => e.type === 'action' && (e.action === 'combo' || e.action === 'dragonRampage'));

describe('Bách Liệt Quyền của Kael phải bấm mới dùng', () => {
  it('không bấm thì không bao giờ tự ra chiêu, chỉ đánh thường', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 60, drop: { x: 400, y: 450 }, enemies: dummy(460) });
    sim.run(20_000);
    expect(comboStarts(sim)).toHaveLength(0);
    expect(sim.log.some((e) => e.type === 'hit' && e.attacker === sim.hero.id)).toBe(true);
    expect(HEROES.kael.skills.find((s) => s.id === 'bachliet')!.kind).toBe('active');
  });

  it('có ngay từ cấp 1, đang hồi chiêu thì không bấm được', () => {
    const low = new BattleSim({ heroId: 'kael', level: 1, drop: { x: 400, y: 450 }, enemies: dummy(460) });
    expect(low.canCombo()).toEqual({ ok: false, reason: 'Đang hồi chiêu' });
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 400, y: 450 }, enemies: dummy(460) });
    expect(sim.canCombo().ok).toBe(false); // hồi chiêu đầu trận
    sim.run(SKILL_TUNING.bachliet.firstAt);
    expect(sim.requestCombo()).toBe(true);
    sim.run(100);
    expect(sim.hero.action?.kind).toBe('combo');
    expect(sim.requestCombo()).toBe(false);
    sim.run(3000);
    expect(sim.canCombo()).toEqual({ ok: false, reason: 'Đang hồi chiêu' });
  });

  it('bấm khi còn xa thì giữ lệnh, chạy tới rồi mới ra đòn', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 200, y: 450 }, enemies: dummy(560) });
    sim.run(SKILL_TUNING.bachliet.firstAt);
    expect(sim.requestCombo()).toBe(true);
    sim.run(50);
    expect(sim.comboQueued()).toBe(true);
    expect(comboStarts(sim)).toHaveLength(0);
    sim.run(SKILL_TUNING.bachliet.queueMs);
    expect(comboStarts(sim)).toHaveLength(1);
    expect(sim.comboQueued()).toBe(false);
  });

  it('lệnh đã bấm hết hạn nếu không áp sát kịp', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 100, y: 450 }, enemies: dummy(900) });
    sim.run(SKILL_TUNING.bachliet.firstAt);
    // Trói chân để không tới kịp.
    sim.hero.rootedUntil = sim.time + SKILL_TUNING.bachliet.queueMs + 500;
    expect(sim.requestCombo()).toBe(true);
    sim.run(SKILL_TUNING.bachliet.queueMs + 100);
    expect(sim.comboQueued()).toBe(false);
    sim.run(3000);
    expect(comboStarts(sim)).toHaveLength(0);
  });

  it('bật Tự chiêu thì AI bấm hộ như các chiêu khác', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 10, drop: { x: 400, y: 450 }, enemies: dummy(460), autoSkill: true });
    sim.run(6000);
    expect(comboStarts(sim).length).toBeGreaterThanOrEqual(1);
  });
});

describe('Bách Liệt Quyền ở Bảo vệ thành', () => {
  const casts = (evs: DefenseEvent[]) => evs.filter((e) => e.type === 'heroSkill' && (e.kind === 'combo' || e.kind === 'rampage'));
  const collect = (sim: DefenseSim, ms: number, press: boolean): DefenseEvent[] => {
    const out: DefenseEvent[] = [];
    const end = sim.time + ms;
    while (sim.time < end && !sim.ended) {
      if (press) sim.requestCombo();
      sim.run(50);
      out.push(...sim.consumeEvents());
    }
    return out;
  };

  it('không bấm thì tướng Kael chỉ đánh thường', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, seed: 3, commander: { heroId: 'kael', level: 60 } });
    expect(s.isKaelCommander()).toBe(true);
    expect(casts(collect(s, 40_000, false))).toHaveLength(0);
  });

  it('bấm thì ra chiêu khi áp sát quái', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, seed: 3, commander: { heroId: 'kael', level: 60 } });
    expect(casts(collect(s, 40_000, true)).length).toBeGreaterThanOrEqual(1);
  });

  it('tướng khác không dùng được nút này', () => {
    const s = new DefenseSim({ stage: 1, castleLevel: 1, commander: { heroId: 'wukong', level: 60 } });
    expect(s.canCombo().ok).toBe(false);
    expect(s.requestCombo()).toBe(false);
    expect(s.isKaelCommander()).toBe(false);
  });
});
