import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { MEGUMI_CHANNEL, SHIKIGAMI, TAMING_BOSS_SCALE } from '../src/config/megumi';

const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };

function run(sim: BattleSim, ms: number): void {
  for (let t = 0; t < ms && !sim.ended; t += 50) sim.advance(50);
}

function arena(shiki: 'divineDogs' | 'mahoraga' = 'divineDogs') {
  const sim = new BattleSim({ heroId: 'megumi', level: 81, drop: { x: 320, y: 470 }, shikigami: ALL, enemies: [], timeLimit: 90_000 });
  expect(sim.canChannel().ok).toBe(false); // chưa có thức thần
  sim.requestShiki(shiki);
  run(sim, 900);
  return { sim, u: sim.units.find((x) => x.alive && x.shiki === shiki)! };
}

describe('Trấn Bóng ở Đấu trường', () => {
  it('đứng yên kết ấn, thức thần được cường hóa và hồi máu suốt lúc đó', () => {
    const { sim, u } = arena();
    u.hp = u.maxHp / 2;
    const x = sim.hero.x;
    const from = sim.time;
    expect(sim.requestChannel()).toBe(true);
    run(sim, 3000);
    expect(sim.channelInfo()!.active).toBe(true);
    expect(sim.hero.x).toBe(x);
    expect(u.empowerUntil).toBeGreaterThan(sim.time);
    expect(u.hp / u.maxHp).toBeCloseTo(0.5 + ((sim.time - from) / 1000) * MEGUMI_CHANNEL.regenPerSec, 2);
    // Không giới hạn thời gian: vẫn giữ sau 60 giây, hết thức thần thì tự ngừng.
    run(sim, 60_000);
    expect(sim.channelInfo()!.active).toBe(true);
    expect(u.empowerUntil).toBeGreaterThan(sim.time);
    u.alive = false;
    run(sim, 200);
    expect(sim.channelInfo()!.active).toBe(false);
  });

  it('máy tự dùng thì giữ 5 giây rồi thả để tướng ra chiêu khác', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 81, drop: { x: 320, y: 470 }, shikigami: ALL, autoSkill: true, timeLimit: 90_000 });
    let start = 0;
    let longest = 0;
    for (let t = 0; t < 60_000 && !sim.ended; t += 50) {
      sim.advance(50);
      for (const u of sim.units) if (u.alive) u.hp = u.maxHp;
      const on = sim.channelInfo()!.active;
      if (on && !start) start = sim.time;
      if (!on) start = 0;
      if (start) longest = Math.max(longest, sim.time - start);
    }
    expect(longest).toBeGreaterThan(MEGUMI_CHANNEL.subMs - 400);
    expect(longest).toBeLessThan(MEGUMI_CHANNEL.subMs + 400);
  });

  it('di chuyển hoặc bấm lại thì ngừng, cường hóa tắt theo', () => {
    for (const stop of ['move', 'press'] as const) {
      const { sim, u } = arena();
      sim.requestChannel();
      run(sim, 600);
      if (stop === 'move') sim.setMoveVector(1, 0);
      else sim.requestChannel();
      run(sim, 300);
      expect(sim.channelInfo()!.active).toBe(false);
      expect(u.empowerUntil).toBeLessThanOrEqual(sim.time);
    }
  });

  it('đang điều khiển Mahoraga thì phím di chuyển không làm ngừng', () => {
    const { sim, u } = arena('mahoraga');
    sim.togglePilotMahoraga();
    expect(sim.requestChannel()).toBe(true);
    const x = u.x;
    sim.setMoveVector(1, 0);
    run(sim, 1000);
    expect(u.x).toBeGreaterThan(x + 50);
    expect(sim.channelInfo()!.active).toBe(true);
  });
});

describe('Trấn Bóng ở Bảo vệ thành', () => {
  it('cường hóa thức thần, di chuyển thì ngừng', () => {
    const s = new DefenseSim({ stage: 3, castleLevel: 10, seed: 4, commander: { heroId: 'megumi', level: 60 } });
    expect(s.requestChannel()).toBe(false);
    s.requestSkill1();
    s.run(900);
    const u = s.shikiUnits()[0];
    u.hp = u.maxHp / 2;
    expect(s.requestChannel()).toBe(true);
    s.run(2000);
    expect(s.channelInfo()!.active).toBe(true);
    expect(u.shiki!.empowerUntil).toBeGreaterThan(s.time);
    expect(u.hp / u.maxHp).toBeGreaterThan(0.52);
    expect(u.hp / u.maxHp).toBeLessThan(0.56);
    s.setMoveVector(1, 0);
    s.run(300);
    expect(s.channelInfo()!.active).toBe(false);
  });

  it('Megumi phó tướng cũng tự dùng', () => {
    const s = new DefenseSim({ stage: 3, castleLevel: 10, seed: 4, commander: { heroId: 'kael', level: 60 }, allies: [{ heroId: 'megumi', level: 60 }] });
    s.setAutoSkill(true);
    let used = false;
    for (let t = 0; t < 60_000 && !s.ended && !used; t += 100) {
      s.run(100);
      used = s.shikiUnits().some((u) => u.shiki!.empowerUntil > s.time);
    }
    expect(used).toBe(true);
  });
});

describe('Thân rộng không đứng đè lên nhau', () => {
  it('hai Mahoraga ở Ải Thu Phục giữ khoảng cách khi đánh', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 100, drop: { x: 320, y: 470 }, taming: 'mahoraga', shikigami: ALL });
    run(sim, 200);
    sim.requestShiki('mahoraga');
    const need = SHIKIGAMI.mahoraga.body * (1 + TAMING_BOSS_SCALE);
    let close = 0;
    let fights = 0;
    for (let t = 0; t < 30_000 && !sim.ended; t += 50) {
      sim.advance(50);
      sim.hero.hp = sim.hero.maxHp;
      const boss = sim.units.find((u) => u.alive && u.ownerId === null && u.shiki)!;
      const mine = sim.units.find((u) => u.alive && u.ownerId !== null && u.shiki === 'mahoraga');
      if (!mine || !boss || mine.action?.kind === 'shikiSpawn') continue;
      mine.hp = mine.maxHp;
      if (Math.abs(mine.y - boss.y) > 25 || Math.abs(mine.x - boss.x) > 300) continue;
      fights++;
      if (Math.abs(mine.x - boss.x) < need * 0.9) close++;
    }
    expect(fights).toBeGreaterThan(100);
    expect(close / fights).toBeLessThan(0.05);
    expect(sim.log.some((e) => e.type === 'hit' && e.kind === 'mahoragaFlurry')).toBe(true);
  });

  it('Lữ Bố lướt vào địch ở mép sân thì lùi ra, không đứng trùng lên nó', () => {
    const sim = new BattleSim({ heroId: 'lubu', level: 100, drop: { x: 320, y: 470 }, autoSkill: true, timeLimit: 60_000 });
    let seen = 0;
    let close = 0;
    for (let t = 0; t < 20_000 && !sim.ended; t += 50) {
      sim.advance(50);
      for (const u of sim.units) if (u.alive) u.hp = u.maxHp;
      const foe = sim.enemies().filter((e) => e.alive && Math.abs(e.y - sim.hero.y) < 20).sort((a, b) => Math.abs(a.x - sim.hero.x) - Math.abs(b.x - sim.hero.x))[0];
      if (!foe || Math.abs(foe.x - sim.hero.x) > 200) continue;
      seen++;
      if (Math.abs(foe.x - sim.hero.x) < 40) close++;
    }
    expect(seen).toBeGreaterThan(50);
    expect(close / seen).toBeLessThan(0.15);
  });
});
