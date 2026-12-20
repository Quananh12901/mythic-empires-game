import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { kill } from '../src/battle/arena/combat';

const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };

function run(sim: BattleSim, ms: number): void {
  for (let t = 0; t < ms && !sim.ended; t += 100) sim.advance(100);
}

describe('Megumi trong Đấu trường', () => {
  it('phím 1 gọi Ngọc Khuyển ra sân, thức thần tự đánh', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 10, drop: { x: 320, y: 470 } });
    run(sim, 300);
    expect(sim.requestSkill1()).toBe(true);
    run(sim, 1200);
    const dogs = sim.units.filter((u) => u.alive && u.shiki === 'divineDogs');
    expect(dogs).toHaveLength(1);
    expect(dogs[0].team).toBe('hero');
    run(sim, 8000);
    expect(sim.log.some((e) => e.type === 'hit' && e.attacker === dogs[0].id)).toBe(true);
  });

  it('chỉ giữ 2 thức thần ở bậc thấp: gọi con thứ 3 thì con ra sớm nhất về bóng', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 10, drop: { x: 320, y: 470 }, shikigami: ALL, enemies: [] , timeLimit: 60000 });
    for (const id of ['divineDogs', 'toad', 'nue'] as const) {
      expect(sim.requestShiki(id)).toBe(true);
      run(sim, 800);
    }
    const alive = sim.units.filter((u) => u.alive && u.shiki).map((u) => u.shiki);
    expect(alive.sort()).toEqual(['nue', 'toad']);
    expect(sim.shikiPanel()!.find((p) => p.id === 'divineDogs')!.status).toBe('stored');
  });

  it('thức thần chết cộng tầng Kế Thừa cho con còn lại, hồi chiêu tính từ lúc chết', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 10, drop: { x: 320, y: 470 }, shikigami: ALL, enemies: [], timeLimit: 60000 });
    sim.requestShiki('divineDogs');
    run(sim, 800);
    sim.requestShiki('toad');
    run(sim, 800);
    const dogs = sim.units.find((u) => u.alive && u.shiki === 'divineDogs')!;
    const toad = sim.units.find((u) => u.alive && u.shiki === 'toad')!;
    const toadHp = toad.maxHp;
    // Không có quái trên sân: cho Ngọc Khuyển gục trực tiếp qua đường chết thường của trận.
    dogs.hp = 0;
    kill(sim, dogs);
    expect(sim.shikiInfo()!.totality).toBe(1);
    expect(toad.maxHp).toBeGreaterThan(toadHp);
    const p = sim.shikiPanel()!.find((x) => x.id === 'divineDogs')!;
    expect(p.status).toBe('cooldown');
    expect(p.readyIn).toBeGreaterThan(5000);
  });
});

describe('Megumi: phím 1 không đẩy thức thần về bóng', () => {
  it('đủ ô thì phím 1 không gọi thêm; Đại Triệu Hồi gọi Mahoraga và giữ nó trên sân', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 81, drop: { x: 320, y: 470 }, shikigami: ALL, startEnergy: 100, autoSkill: true, timeLimit: 60000 });
    expect(sim.requestSkill3()).toBe(true);
    run(sim, 1500);
    const alive = () => sim.units.filter((u) => u.alive && u.shiki).map((u) => u.shiki);
    expect(alive()).toContain('mahoraga');
    expect(alive()).toHaveLength(3);
    expect(sim.canSkill1().ok).toBe(false);
    run(sim, 6000);
    expect(alive()).toContain('mahoraga');
  });
});

describe('Điều khiển Mahoraga', () => {
  function withMahoraga() {
    const sim = new BattleSim({ heroId: 'megumi', level: 81, drop: { x: 320, y: 470 }, shikigami: ALL, timeLimit: 60000 });
    run(sim, 200);
    expect(sim.canPilotMahoraga()).toBe(false);
    sim.requestShiki('mahoraga');
    run(sim, 900);
    return sim;
  }

  it('bấm E nắm quyền: phím di chuyển đi theo Mahoraga, Megumi đứng yên tự đánh', () => {
    const sim = withMahoraga();
    expect(sim.togglePilotMahoraga()).toBe(true);
    const m = sim.pilotUnit()!;
    expect(m.shiki).toBe('mahoraga');
    const mx = m.x;
    const hx = sim.hero.x;
    sim.setMoveVector(-1, 0);
    run(sim, 600);
    sim.setMoveVector(0, 0);
    expect(m.x).toBeLessThan(mx - 50);
    expect(Math.abs(sim.hero.x - hx)).toBeLessThan(60);
  });

  it('phím chiêu tung đúng chiêu Mahoraga và tính hồi chiêu riêng', () => {
    const sim = withMahoraga();
    sim.togglePilotMahoraga();
    expect(sim.requestMahoragaSkill(2)).toBe(true);
    run(sim, 1200);
    const info = sim.mahoragaPilotInfo()!;
    expect(info.skills[1].left).toBeGreaterThan(5000);
    expect(info.skills[1].ok).toBe(false);
    expect(sim.requestMahoragaSkill(2)).toBe(false);
    expect(sim.log.some((e) => e.type === 'shikiFx' && e.fx === 'slam')).toBe(true);
  });

  it('Mahoraga gục hoặc bị thu về thì quyền điều khiển trả về Megumi', () => {
    const sim = withMahoraga();
    sim.togglePilotMahoraga();
    sim.requestShiki('mahoraga');
    expect(sim.pilotingShiki).toBe(false);
    expect(sim.log.some((e) => e.type === 'pilot' && !e.on)).toBe(true);
  });
});

describe('Ải Thu Phục', () => {
  it('boss là thức thần không chủ; hạ được thì thắng', () => {
    const sim = new BattleSim({ heroId: 'megumi', level: 20, enemyLevel: 1, drop: { x: 320, y: 470 }, taming: 'divineDogs', autoSkill: true });
    const boss = sim.enemies();
    expect(boss).toHaveLength(1);
    expect(boss[0].shiki).toBe('divineDogs');
    expect(boss[0].ownerId).toBeNull();
    run(sim, 150_000);
    expect(sim.result?.outcome).toBe('victory');
  });

  it('mang Phó tướng vào trợ chiến: boss giữ nguyên sức, vẫn thắng và thu phục được', () => {
    const cfg = { level: 30, enemyLevel: 20, drop: { x: 320, y: 470 }, taming: 'toad' as const, autoSkill: true, seed: 3 };
    const solo = new BattleSim({ heroId: 'megumi', ...cfg });
    const team = new BattleSim({
      heroId: 'megumi',
      ...cfg,
      allies: [
        { heroId: 'kael', level: 30 },
        { heroId: 'wukong', level: 30 },
      ],
    });
    expect(team.allyHeroes).toHaveLength(2);
    expect(team.enemies()).toHaveLength(1);
    expect(team.enemies()[0].maxHp).toBe(solo.enemies()[0].maxHp);
    expect(team.enemies()[0].atk).toBe(solo.enemies()[0].atk);
    run(team, 150_000);
    expect(team.result?.outcome).toBe('victory');
  });

  it('boss tính theo Megumi dù tướng dẫn đầu là ai', () => {
    const cfg = { level: 30, enemyLevel: 20, drop: { x: 320, y: 470 }, taming: 'nue' as const };
    const a = new BattleSim({ heroId: 'megumi', ...cfg });
    const b = new BattleSim({ heroId: 'kael', ...cfg, allies: [{ heroId: 'megumi', level: 30 }] });
    expect(b.enemies()[0].maxHp).toBe(a.enemies()[0].maxHp);
    expect(b.enemies()[0].atk).toBe(a.enemies()[0].atk);
  });

  it('Megumi gục khi đang là Phó tướng thì thua ải', () => {
    const sim = new BattleSim({
      heroId: 'megumi',
      level: 30,
      enemyLevel: 20,
      drop: { x: 320, y: 470 },
      taming: 'divineDogs',
      allies: [{ heroId: 'kael', level: 30 }],
    });
    run(sim, 300);
    expect(sim.selectHero('kael')).toBe(true);
    const meg = sim.allyHeroes.find((x) => x.heroId === 'megumi')!;
    meg.hp = 1;
    run(sim, 60_000);
    expect(meg.alive).toBe(false);
    expect(sim.hero.alive).toBe(true);
    expect(sim.result?.outcome).toBe('defeat');
  });

  it('Mahoraga hồi 200 máu mỗi giây và thích nghi với chiêu đã trúng', () => {
    const sim = new BattleSim({ heroId: 'kael', level: 80, enemyLevel: 70, drop: { x: 320, y: 470 }, taming: 'mahoraga' });
    const m = sim.enemies()[0];
    m.hp = m.maxHp - 1000;
    m.x = 1100;
    const before = m.hp;
    const t0 = sim.time;
    run(sim, 1000);
    // Hồi theo thời gian mô phỏng: 200 máu mỗi giây (trừ phần nhỏ bị đánh nếu có).
    expect(m.hp - before).toBeCloseTo((200 * (sim.time - t0)) / 1000, 0);
    run(sim, 60_000);
    const levels = sim.log.filter((e) => e.type === 'adapt');
    expect(levels.length).toBeGreaterThan(0);
    expect(sim.adaptLevel(m)).toBeGreaterThan(0);
  });
});
