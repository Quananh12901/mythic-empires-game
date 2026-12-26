import { describe, expect, it } from 'vitest';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { villageSide } from '../src/battle/assault/setup';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { SmoothView, smoothView, type Body, type SteppedSim } from '../src/battle/smoothView';
import { villageLoot, villageSpec } from '../src/config/assault';

const HZ60 = 1000 / 60;

const duel = (seed = 4) => new BattleSim({
  heroId: 'lubu', level: 40, drop: { x: 300, y: 460 }, seed, autoSkill: true,
  enemies: [{ name: 'Bia', look: 'shadowGrunt', hpMult: 40, atkMult: 1, x: 1500, y: 460 }],
});

/** Chạy `frames` khung hình, ghi lại một số đọc được trong lúc vẽ. */
function film(sim: SteppedSim & { advance(ms: number): void }, frames: number, ms: number, read: () => number): { drawn: number[]; real: number[] } {
  const view = smoothView(sim);
  const drawn: number[] = [], real: number[] = [];
  for (let i = 0; i < frames; i++) {
    sim.advance(ms);
    view.sync();
    view.draw(() => drawn.push(read()));
    real.push(read());
  }
  return { drawn, real };
}

const steps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);
const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

describe('Vẽ chuyển động liền mạch giữa hai bước mô phỏng', () => {
  it('tướng đi đều từng khung ở mọi tần số quét, còn vị trí thật thì không', () => {
    for (const hz of [60, 90, 120, 144]) {
      const sim = duel();
      sim.setMoveVector(1, 0);
      const { drawn, real } = film(sim, 60, 1000 / hz, () => sim.hero.x);
      // Bỏ vài khung đầu: khung thứ nhất chưa có bước trước để nội suy.
      const smooth = steps(drawn.slice(4)), raw = steps(real.slice(4));
      expect(Math.min(...smooth), `${hz} Hz`).toBeGreaterThan(0);
      expect(spread(smooth), `${hz} Hz`).toBeLessThan(0.02 * smooth[0]);
      expect(spread(raw), `${hz} Hz`).toBeGreaterThan(0.3 * smooth[0]);
    }
  });

  it('đồng hồ vẽ trôi đều ở cả ba kiểu trận, không chạy lùi và không vượt đồng hồ thật', () => {
    const field = new DefenseSim({ stage: 3, castleLevel: 10, seed: 11, commander: { heroId: 'kael', level: 40 } });
    const spec = villageSpec(10, 'longtoc');
    const raid = new AssaultSim({ ...villageSide(spec), army: { 1: 8 }, troopLevels: Array(30).fill(8), squad: [{ heroId: 'kael', level: 32 }], loot: villageLoot(10), seed: 3 });
    for (const [sim, tempo] of [[duel(), 1.15], [field, 1], [raid, 1]] as const) {
      const { drawn, real } = film(sim, 90, HZ60, () => sim.time);
      const dt = steps(drawn.slice(2));
      expect(spread(dt)).toBeLessThan(1e-6);
      expect(dt[0]).toBeCloseTo(HZ60 * tempo, 6);
      drawn.forEach((t, i) => {
        expect(t).toBeLessThanOrEqual(real[i]);
        expect(real[i] - t).toBeLessThanOrEqual(10);
      });
    }
  });

  it('không đổi diễn biến trận', () => {
    const plain = duel(9), watched = duel(9);
    const view = smoothView(watched);
    for (let i = 0; i < 1500; i++) {
      plain.advance(HZ60);
      watched.advance(HZ60);
      view.sync();
      view.draw(() => watched.hero.x + watched.time);
    }
    expect(plain.log.length).toBeGreaterThan(20);
    expect(JSON.stringify(watched.log)).toBe(JSON.stringify(plain.log));
    expect(watched.hero.x).toBe(plain.hero.x);
    expect(watched.time).toBe(plain.time);
  });

  it('dịch chuyển tức thời thì đứng yên chỗ cũ rồi hiện hẳn ở chỗ mới, không vẽ lướt giữa đường', () => {
    const who: Body = { x: 100, y: 50 };
    const sim: SteppedSim = { time: 0, ended: false, paused: false, stepMs: 10, leftover: 4, eachBody: (add) => add(who) };
    const view = new SmoothView(sim);
    const step = (to: number) => {
      sim.beforeStep!();
      sim.time += 10;
      who.x = to;
      view.sync();
      let x = 0;
      view.draw(() => (x = who.x));
      expect(who.x).toBe(to);
      return x;
    };
    expect(step(110)).toBeCloseTo(104);
    expect(step(600)).toBe(110);
    expect(step(610)).toBeCloseTo(604);
  });

  it('vẽ lỗi giữa chừng vẫn trả lại chỗ thật; chỗ được đặt lại trong lúc vẽ thì giữ nguyên', () => {
    const a: Body = { x: 0, y: 0 }, b: Body = { x: 0, y: 0 };
    const sim: SteppedSim = { time: 0, ended: false, paused: false, stepMs: 10, leftover: 5, eachBody: (add) => [a, b].forEach(add) };
    const view = new SmoothView(sim);
    sim.beforeStep!();
    sim.time = 10;
    a.x = b.x = 20;
    view.sync();
    expect(() => view.draw(() => {
      expect([a.x, sim.time]).toEqual([10, 5]);
      b.x = 300;
      throw new Error('hỏng');
    })).toThrow('hỏng');
    expect([a.x, b.x, sim.time]).toEqual([20, 300, 10]);
  });

  it('trận xong hoặc đứng chờ thì vẽ đúng chỗ thật, đồng hồ không lùi', () => {
    const sim = new BattleSim({ heroId: 'lubu', level: 60, drop: { x: 700, y: 460 }, seed: 4, autoSkill: true, enemies: [{ name: 'Bia', look: 'shadowGrunt', hpMult: 0.01, atkMult: 0, x: 900, y: 460 }] });
    const { drawn, real } = film(sim, 600, HZ60, () => sim.hero.x);
    expect(sim.ended).toBe(true);
    expect(drawn.at(-1)).toBe(real.at(-1));
    const view = smoothView(sim), last = view.now;
    view.sync();
    expect(view.now).toBe(last);
  });
});
