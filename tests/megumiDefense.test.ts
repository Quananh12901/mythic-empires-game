import { describe, expect, it } from 'vitest';
import { DefenseSim, SHIKI_KIND, type DefenseEvent } from '../src/battle/DefenseSim';
import { laneFoeOfSiege, type LaneFoeUnit } from '../src/config/lane';
import { MEGUMI_SKILLS } from '../src/config/megumi';
import { damageUnit } from '../src/battle/defense/combat';
import { shikiTarget } from '../src/battle/heroes/megumi/defenseShiki';

const SHADOWS: LaneFoeUnit[] = [{ shadow: 'grunt' }, { shadow: 'runner' }, { shadow: 'brute' }];

function defense(extra: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) {
  return new DefenseSim({ stage: 3, castleLevel: 10, seed: 4, commander: { heroId: 'megumi', level: 60 }, ...extra });
}

function lane(extra: Partial<ConstructorParameters<typeof DefenseSim>[0]> = {}) {
  return new DefenseSim({
    stage: 1,
    castleLevel: 10,
    seed: 3,
    commander: { heroId: 'megumi', level: 60 },
    lane: { level: 5, roster: SHADOWS },
    ...extra,
  });
}

/** Chạy đến khi có quái gần tướng. */
function runUntilFoes(s: DefenseSim, limit = 60_000) {
  while (!s.ended && s.time < limit && s.enemies().length === 0) s.run(100);
}

describe('Megumi ở Bảo vệ thành: thức thần đứng trên sân', () => {
  it('phím Q gọi Chó Ngọc ra sân, là quân phe mình nhưng không tính vào lính', () => {
    const s = defense();
    expect(s.canSkill2().ok).toBe(false); // chưa có thức thần thì chưa ra lệnh được
    expect(s.requestSkill1()).toBe(true);
    s.run(MEGUMI_SKILLS.summon.duration + 100);
    const shikis = s.shikiUnits();
    expect(shikis).toHaveLength(1);
    const dog = shikis[0];
    expect(dog.kind).toBe(SHIKI_KIND);
    expect(dog.shiki?.id).toBe('divineDogs');
    expect(dog.side).toBe('ally');
    expect(s.troops()).toHaveLength(0);
    expect(s.army('ally')).not.toContain(dog);
    expect(s.consumeEvents().some((e) => e.type === 'shiki' && e.on)).toBe(true);
    expect(s.shikiPanel()?.find((p) => p.id === 'divineDogs')?.status).toBe('active');
    expect(s.canSkill2().ok).toBe(true);
  });

  it('thức thần tự đánh quái', () => {
    const s = defense();
    s.setAutoSkill(true);
    runUntilFoes(s);
    const evs: DefenseEvent[] = [];
    for (let t = 0; t < 40_000 && !s.ended; t += 100) {
      s.run(100);
      evs.push(...s.consumeEvents());
    }
    const shikiHits = evs.filter((e) => e.type === 'hit' && e.kind === SHIKI_KIND);
    expect(shikiHits.length).toBeGreaterThan(5);
  });

  it('đổi tướng khác thì thức thần ở lại sân cùng Megumi phó tướng', () => {
    const s = new DefenseSim({
      stage: 3,
      castleLevel: 10,
      seed: 4,
      commander: { heroId: 'megumi', level: 60 },
      allies: [{ heroId: 'kael', level: 60 }],
    });
    s.requestSkill1();
    s.run(1000);
    expect(s.shikiUnits().length).toBe(1);
    s.selectHero('kael');
    s.run(100);
    expect(s.shikiUnits().length).toBe(1);
  });

  it('bấm nút thức thần để gọi đúng con đó, bấm lại để thu về', () => {
    const s = defense({ shikigami: { divineDogs: true, nue: true } });
    expect(s.requestShiki('nue')).toBe(true);
    s.run(1000);
    expect(s.shikiUnits().map((u) => u.shiki?.id)).toEqual(['nue']);
    expect(s.requestShiki('nue')).toBe(true);
    s.run(500);
    expect(s.shikiUnits()).toHaveLength(0);
  });
});

describe('Megumi ở Công thành', () => {
  it('thức thần ra sân và đánh quân địch trên đường', () => {
    const s = lane();
    s.setAutoSkill(true);
    s.setOrder('attack');
    const evs: DefenseEvent[] = [];
    for (let t = 0; t < 90_000 && !s.ended; t += 100) {
      s.run(100);
      evs.push(...s.consumeEvents());
    }
    expect(evs.some((e) => e.type === 'shiki' && e.on)).toBe(true);
    expect(evs.filter((e) => e.type === 'hit' && e.kind === SHIKI_KIND).length).toBeGreaterThan(0);
  });

  it('ở Công thành có tướng trấn thủ, gọi được thức thần ngay từ đầu', () => {
    const s = new DefenseSim({
      mode: 'defense',
      stage: 1,
      castleLevel: 15,
      seed: 5,
      commander: { heroId: 'megumi', level: 60 },
      lane: laneFoeOfSiege(40, 2, null),
    });
    expect(s.requestSkill1()).toBe(true);
    s.run(1000);
    expect(s.shikiUnits()).toHaveLength(1);
  });
});

describe('Megumi: điều khiển Mahoraga ở Bảo vệ thành và Công thành', () => {
  const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };

  function withMahoraga(sim: DefenseSim) {
    expect(sim.requestShiki('mahoraga')).toBe(true);
    sim.run(1000);
    const m = sim.shikiUnits().find((u) => u.shiki?.id === 'mahoraga');
    expect(m).toBeTruthy();
    return m!;
  }

  it('nắm Mahoraga thì phím di chuyển đi Mahoraga, Megumi đứng yên tự đánh', () => {
    const s = defense({ shikigami: ALL });
    expect(s.canPilotMahoraga()).toBe(false);
    const m = withMahoraga(s);
    expect(s.canPilotMahoraga()).toBe(true);
    expect(s.togglePilotMahoraga()).toBe(true);
    expect(s.pilotingShiki).toBe(true);
    expect(s.pilotUnit()).toBe(m);
    expect(s.consumeEvents().some((e) => e.type === 'pilot' && e.on)).toBe(true);
    const cx = s.commander!.x;
    const mx = m.x;
    s.setMoveVector(1, 0);
    s.run(600);
    s.setMoveVector(0, 0);
    expect(m.x).toBeGreaterThan(mx + 40);
    expect(Math.abs(s.commander!.x - cx)).toBeLessThan(20);
    expect(s.togglePilotMahoraga()).toBe(true);
    expect(s.pilotingShiki).toBe(false);
  });

  it('chiêu Mahoraga theo phím, có hồi chiêu', () => {
    const s = defense({ shikigami: ALL });
    withMahoraga(s);
    s.togglePilotMahoraga();
    expect(s.requestMahoragaSkill(2)).toBe(true);
    s.run(1200);
    expect(s.consumeEvents().some((e) => e.type === 'shikiFx' && e.fx === 'slam')).toBe(true);
    expect(s.canMahoragaSkill(2).ok).toBe(false);
    expect(s.mahoragaPilotInfo()?.skills[1].left).toBeGreaterThan(0);
  });

  it('Mahoraga về bóng thì thôi điều khiển', () => {
    const s = defense({ shikigami: ALL });
    withMahoraga(s);
    s.togglePilotMahoraga();
    s.requestShiki('mahoraga');
    s.run(200);
    expect(s.pilotingShiki).toBe(false);
    expect(s.pilotUnit()).toBeNull();
  });

  function downMegumi(sim: DefenseSim) {
    damageUnit(sim, sim.commander!, 1e9);
    expect(sim.commander!.alive).toBe(false);
  }

  it('Megumi gục thì Mahoraga ở lại sân, các thức thần khác về bóng', () => {
    const s = defense({ shikigami: ALL });
    const m = withMahoraga(s);
    expect(s.requestShiki('divineDogs')).toBe(true);
    s.run(1000);
    expect(s.shikiUnits()).toHaveLength(2);
    s.togglePilotMahoraga();
    downMegumi(s);
    s.run(300);
    expect(m.alive).toBe(true);
    expect(s.shikiUnits().map((u) => u.shiki?.id)).toEqual(['mahoraga']);
    expect(s.pilotUnit()).toBe(m);
    const mx = m.x;
    s.setMoveVector(1, 0);
    s.run(600);
    s.setMoveVector(0, 0);
    expect(m.x).toBeGreaterThan(mx + 40);
  });

  it('Megumi hồi sinh mà Mahoraga còn sống thì không gọi thêm Mahoraga', () => {
    const s = defense({ shikigami: ALL });
    withMahoraga(s);
    downMegumi(s);
    for (let t = 0; t < 60_000 && !s.commander!.alive && !s.ended; t += 250) s.run(250);
    expect(s.commander!.alive).toBe(true);
    const mahoragas = () => s.shikiUnits().filter((u) => u.shiki?.id === 'mahoraga').length;
    expect(mahoragas()).toBe(1);
    expect(s.shikiPanel()?.find((p) => p.id === 'mahoraga')?.status).toBe('active');
    s.cmdState!.energy = 100;
    expect(s.requestSkill3()).toBe(true);
    s.run(1500);
    expect(mahoragas()).toBe(1);
  });

  it('Công thành: nắm Mahoraga thì Megumi đứng giữ chỗ', () => {
    const s = lane({ shikigami: ALL });
    const m = withMahoraga(s);
    s.togglePilotMahoraga();
    const cx = s.commander!.x;
    const mx = m.x;
    s.setMoveVector(1, 0);
    s.run(600);
    s.setMoveVector(0, 0);
    expect(m.x).toBeGreaterThan(mx + 40);
    expect(s.commanderMoving).toBe(false);
    expect(Math.abs(s.commander!.x - cx)).toBeLessThan(30);
  });
});

describe('Megumi ở Bảo vệ thành: dùng chiêu đứng yên tại chỗ', () => {
  it('gọi thức thần, ra lệnh và Đại Triệu Hồi không đẩy Megumi lên trước', () => {
    const s = defense();
    const c = s.commander!;
    // Trước đây hết chiêu Megumi bị dời 80–120px tới điểm nhắm. Giờ chỉ còn bước đi thường (vài px).
    let x0 = c.x;
    expect(s.requestSkill1()).toBe(true);
    s.run(MEGUMI_SKILLS.summon.duration + 20);
    expect(Math.abs(c.x - x0)).toBeLessThan(20);
    x0 = c.x;
    expect(s.requestSkill2()).toBe(true);
    s.run(MEGUMI_SKILLS.command.duration + 20);
    expect(Math.abs(c.x - x0)).toBeLessThan(20);
  });
});

describe('Megumi giữ thành', () => {
  const ALL = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };

  it('đứng trước cổng thành, tự gọi thức thần, giữ Trấn Bóng, thức thần lên đánh (kể cả khi tắt Tự chiêu tướng)', () => {
    const s = defense({ megumiHold: true, shikigami: ALL });
    const c = s.commander!;
    const evs: DefenseEvent[] = [];
    let maxX = 0;
    let channelSeen = false;
    for (let t = 0; t < 50_000 && !s.ended; t += 100) {
      s.run(100);
      evs.push(...s.consumeEvents());
      if (t > 8000) maxX = Math.max(maxX, c.x);
      if (s.cmdState?.cast?.kind === 'channel') channelSeen = true;
    }
    expect(s.shikiUnits().length).toBeGreaterThanOrEqual(2);
    expect(channelSeen).toBe(true);
    // Không tiến quá chỗ đứng (chỉ nhích khi đánh kẻ đã vào tầm).
    expect(maxX).toBeLessThan(s.megumiHomeX() + 40);
    const shikiHits = evs.filter((e) => e.type === 'hit' && e.kind === SHIKI_KIND);
    expect(shikiHits.length).toBeGreaterThan(5);
  });

  it('tắt giữ thành thì Megumi đi đánh như cũ', () => {
    const s = defense({ autoSkill: true, shikigami: ALL });
    const c = s.commander!;
    let maxX = 0;
    for (let t = 0; t < 30_000 && !s.ended; t += 100) {
      s.run(100);
      maxX = Math.max(maxX, c.x);
    }
    expect(maxX).toBeGreaterThan(s.megumiHomeX() + 100);
  });

  it('Công thành: thức thần nhắm tướng trấn thủ trước, Megumi vẫn đứng trước cổng', () => {
    const mk = (hold: boolean) =>
      new DefenseSim({
        stage: 1,
        castleLevel: 15,
        seed: 5,
        commander: { heroId: 'megumi', level: 90 },
        lane: laneFoeOfSiege(60, 6, 'tamquoc'),
        megumiHold: hold,
        autoSkill: !hold,
        shikigami: ALL,
      });
    const s = mk(true);
    expect(s.enemies().some((e) => e.guard)).toBe(true);
    while (!s.shikiUnits().length && s.time < 10_000) s.run(100);
    const dog = s.shikiUnits()[0];
    const t = shikiTarget(s, dog, s.commander!);
    expect(t && 'guard' in t && !!t.guard).toBe(true);
    // Tắt giữ thành: thức thần chỉ đánh quanh Megumi nên chưa với tới tướng trấn thủ ở cuối đường.
    const off = mk(false);
    off.requestSkill1();
    off.run(MEGUMI_SKILLS.summon.duration + 100);
    const t2 = shikiTarget(off, off.shikiUnits()[0], off.commander!);
    expect(!!t2 && 'guard' in t2 && !!t2.guard).toBe(false);

    const c = s.commander!;
    let maxX = 0;
    for (let t = 0; t < 60_000 && !s.ended; t += 100) {
      s.run(100);
      maxX = Math.max(maxX, c.x);
    }
    expect(maxX).toBeLessThan(s.megumiHomeX() + 40);
  });
});
