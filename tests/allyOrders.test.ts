import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { allyKitFor } from '../src/config/allyKit';
import { FIELD } from '../src/config/defense';
import { LANE } from '../src/config/lane';
import type { TeamMemberSpec } from '../src/config/teamSynergy';

const ALLIES = [
  { heroId: 'lubu', level: 90 },
  { heroId: 'chucuoi', level: 90 },
  { heroId: 'diepham', level: 90 },
  { heroId: 'vanlong', level: 90 },
] as TeamMemberSpec[];

function endless(allies: TeamMemberSpec[] = ALLIES): DefenseSim {
  return new DefenseSim({
    mode: 'endless',
    stage: 1,
    castleLevel: 25,
    troopLevels: Array(20).fill(30),
    troopPower: 95,
    commander: { heroId: 'kael', level: 90 },
    allies,
    seed: 3,
    autoSkill: true,
  } as ConstructorParameters<typeof DefenseSim>[0]);
}

describe('Tử Thủ: ba lệnh cho quân và tướng đi cùng', () => {
  it('mặc định là Tấn công và đổi lệnh được', () => {
    const s = endless();
    expect(s.ordersEnabled).toBe(true);
    expect(s.order).toBe('attack');
    s.setOrder('defend');
    expect(s.order).toBe('defend');
    s.setOrder('hold');
    expect(s.order).toBe('hold');
  });

  it('Phòng thủ giữ quân và tướng đi cùng ở gần cổng thành', () => {
    const s = endless();
    s.setOrder('defend');
    for (let i = 0; i < 400 && !s.ended; i++) {
      if (s.canSummon(12)) s.summon(12);
      s.run(100);
      s.consumeEvents();
      s.consumeAllyEvents();
    }
    const limit = FIELD.gateX + LANE.defendZonePx + 260;
    for (const t of s.troops()) expect(t.x).toBeLessThanOrEqual(limit);
    for (const a of s.allyHeroes) if (a.alive) expect(a.x).toBeLessThanOrEqual(limit);
  });
});

describe('Tướng đi cùng', () => {
  it('không chạy tại chỗ: khi đang chạy thì thật sự đổi chỗ', () => {
    const s = endless();
    const last = new Map<number, { x: number; y: number }>();
    let samples = 0;
    let stuck = 0;
    for (let i = 0; i < 1200 && !s.ended; i++) {
      if (s.canSummon(12)) s.summon(12);
      s.run(100);
      s.consumeEvents();
      s.consumeAllyEvents();
      for (const a of s.allyHeroes) {
        const p = last.get(a.id);
        if (a.alive && a.moving && p) {
          samples++;
          if (Math.hypot(a.x - p.x, a.y - p.y) < 2) stuck++;
        }
        last.set(a.id, { x: a.x, y: a.y });
      }
    }
    expect(samples).toBeGreaterThan(0);
    expect(stuck / samples).toBeLessThan(0.1);
  });

  it('dùng cả chiêu cuối ở Tử Thủ, và Chú Cuội đi cùng mở Lãnh Địa Mặt Trăng', () => {
    const s = endless();
    const ult = new Set<string>();
    let moonSeen = false;
    for (let i = 0; i < 1200 && !s.ended; i++) {
      if (s.canSummon(12)) s.summon(12);
      s.run(100);
      s.consumeEvents();
      for (const ev of s.consumeAllyEvents()) {
        if (ev.type !== 'assist' || ev.slot !== 3) continue;
        ult.add(ev.heroId);
        if (ev.skillId === 'caydalentrang' && s.isMoonDomainActive()) moonSeen = true;
      }
    }
    expect(ult.size).toBeGreaterThanOrEqual(3);
    expect(moonSeen).toBe(true);
  });

  it('Chú Cuội đi cùng mở Lãnh Địa Mặt Trăng ở Đấu trường/Vượt ải', () => {
    const b = new BattleSim({ heroId: 'kael', level: 90, allies: [{ heroId: 'chucuoi', level: 90 }], drop: { x: 320, y: 470 }, seed: 33 } as ConstructorParameters<typeof BattleSim>[0]);
    const ally = b.allyHeroes[0];
    expect(ally).toBeTruthy();
    expect(b.isMoonDomainActive()).toBe(false);
    // Gọi thẳng chiêu cuối của Chú Cuội đi cùng
    const kit = (b as unknown as { resolveAllyKitSkill: (a: unknown, sk: unknown, foes: unknown[]) => void });
    const ultimate = allyKitFor('chucuoi', 90).find((k) => k.skillId === 'caydalentrang');
    expect(ultimate?.slot).toBe(3);
    kit.resolveAllyKitSkill(ally, ultimate, []);
    expect(b.isMoonDomainActive()).toBe(true);
  });
});

describe('Long Thần Nhất Quyền ở Tử Thủ', () => {
  it('dừng thời gian: quái đứng yên tới lúc cú đấm bùng ra', () => {
    const s = endless([]);
    for (let i = 0; i < 400 && s.enemies().filter((e) => e.alive).length < 3; i++) s.run(100);
    const st = s.cmdState!;
    s.setAutoSkill(false);
    st.dragon = true;
    st.energy = 100;
    st.cooldowns.ultimate = 0;
    st.cast = null;
    expect(s.requestUltimate()).toBe(true);
    s.run(50);
    expect(s.cmdState?.cast?.kind).toBe('godfist');
    expect(s.cinematicUntil).toBeGreaterThan(s.time);
    const before = s.enemies().filter((e) => e.alive).map((e) => ({ id: e.id, x: e.x, y: e.y }));
    expect(before.length).toBeGreaterThan(0);
    s.run(Math.max(0, s.cinematicUntil - s.time - 20));
    for (const b of before) {
      const e = s.enemies().find((u) => u.id === b.id);
      if (!e) continue;
      expect(e.x).toBeCloseTo(b.x, 3);
      expect(e.y).toBeCloseTo(b.y, 3);
    }
    const events = s.consumeEvents();
    const kinds = events.filter((e) => e.type === 'heroFx').map((e) => (e as { fx: string }).fx);
    expect(kinds).toEqual(expect.arrayContaining(['godStill', 'godEyes', 'godDash', 'godFreeze']));
  });
});
