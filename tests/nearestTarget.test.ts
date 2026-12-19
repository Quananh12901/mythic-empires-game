import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { FIELD } from '../src/config/defense';
import { LANE } from '../src/config/lane';
import type { TeamMemberSpec } from '../src/config/teamSynergy';

const ALLIES = [
  { heroId: 'lubu', level: 60 },
  { heroId: 'kael', level: 60 },
] as TeamMemberSpec[];

const defense = (extra: object = {}) =>
  new DefenseSim({ stage: 10, castleLevel: 10, commander: { heroId: 'megumi', level: 60 }, allies: ALLIES, seed: 3, ...extra } as ConstructorParameters<typeof DefenseSim>[0]);

/** Chạy tới khi có quái sống trên sân. */
function waitFoe(s: DefenseSim) {
  for (let i = 0; i < 600 && !s.enemies().length; i++) s.run(100);
  return s.enemies()[0];
}

describe('quái đánh đối tượng gần nhất', () => {
  it('Bảo vệ thành: Phó tướng đứng gần hơn thì quái đánh Phó tướng, không đi tìm Megumi', () => {
    const s = defense();
    const foe = waitFoe(s);
    const sub = s.allyHeroes[0];
    const c = s.commander!;
    let aimedSub = 0;
    for (let i = 0; i < 40; i++) {
      foe.hp = foe.maxHp;
      foe.y = sub.y = c.y = FIELD.laneTop + 60;
      foe.x = 900;
      sub.x = 860;
      c.x = 780;
      s.allyHeroes[1].x = 300;
      s.run(100);
      if (foe.target === -sub.id) aimedSub++;
    }
    expect(aimedSub).toBeGreaterThan(20);
    expect(sub.hp).toBeLessThan(sub.maxHp);
    expect(s.aimOf(-sub.id)).toBe(sub);
  });

  it('Đấu trường: quái đánh Phó tướng đứng gần hơn tướng chính', () => {
    const s = new BattleSim({ heroId: 'megumi', level: 60, drop: { x: 100, y: 470 }, allies: [ALLIES[0]], seed: 3 });
    const sub = s.allyHeroes[0];
    const hero = s.player.hero;
    for (let i = 0; i < 160; i++) {
      for (const e of s.enemies()) e.hp = e.maxHp;
      sub.hp = Math.max(sub.hp, sub.maxHp * 0.5);
      sub.x = 600;
      sub.y = 470;
      hero.x = 60;
      s.run(50);
    }
    expect(sub.hp).toBeLessThan(sub.maxHp);
    expect(hero.hp).toBe(hero.maxHp);
  });

  it('Ải Thu Phục: boss đánh Phó tướng đứng sát nó', () => {
    const s = new BattleSim({ heroId: 'megumi', level: 100, drop: { x: 100, y: 470 }, allies: [{ heroId: 'lubu', level: 100 }], taming: 'mahoraga', seed: 3 });
    const sub = s.allyHeroes[0];
    const punches = () => s.log.filter((e) => e.type === 'action' && (e.action === 'shikiPunch' || e.action === 'shikiFlurry')).length;
    for (let i = 0; i < 200 && sub.alive; i++) {
      sub.x = 640;
      sub.y = 470;
      s.player.hero.x = 60;
      s.run(50);
    }
    expect(punches()).toBeGreaterThan(0);
    expect(sub.hp).toBeLessThan(sub.maxHp);
  });
});

describe('Phó tướng tự do đi đánh', () => {
  it('Bảo vệ thành: rời xa tướng thống lĩnh để đánh quái', () => {
    const s = defense({ stage: 1 });
    const c = s.commander!;
    waitFoe(s);
    let far = 0;
    for (let i = 0; i < 150 && !s.ended; i++) {
      c.x = FIELD.gateX + 20;
      for (const e of s.enemies()) e.hp = e.maxHp;
      s.run(100);
      far = Math.max(far, ...s.allyHeroes.map((a) => a.x - c.x));
    }
    expect(far).toBeGreaterThan(600);
  });

  it('Tử Thủ: lệnh Phòng thủ vẫn gọi được Phó tướng về gần cổng', () => {
    const s = defense({ mode: 'endless', stage: 1 });
    s.run(20_000);
    s.setOrder('defend');
    s.run(20_000);
    for (const a of s.allyHeroes) if (a.alive) expect(a.x).toBeLessThan(FIELD.gateX + LANE.defendZonePx + 260);
  });
});
