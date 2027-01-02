import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { allyKitFor } from '../src/config/allyKit';
import { CHASE_LEGS, KAEL } from '../src/config/kael';
import type { TeamMemberSpec } from '../src/config/teamSynergy';
import { resolveAllyKitSkill } from '../src/battle/arena/allies';

const ALLIES = [
  { heroId: 'lubu', level: 90 },
  { heroId: 'chucuoi', level: 90 },
  { heroId: 'diepham', level: 90 },
  { heroId: 'vanlong', level: 90 },
] as TeamMemberSpec[];

function defense(allies: TeamMemberSpec[] = ALLIES): DefenseSim {
  return new DefenseSim({
    stage: 30,
    castleLevel: 25,
    troopLevels: Array(20).fill(30),
    troopPower: 95,
    commander: { heroId: 'kael', level: 90 },
    allies,
    seed: 3,
    autoSkill: true,
  } as ConstructorParameters<typeof DefenseSim>[0]);
}

describe('Tướng đi cùng', () => {
  it('không chạy tại chỗ: khi đang chạy thì thật sự đổi chỗ', () => {
    const s = defense();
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

  it('dùng cả chiêu cuối ở Thủ thành, và Chú Cuội đi cùng mở Lãnh Địa Mặt Trăng', () => {
    const s = defense();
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
    const ultimate = allyKitFor('chucuoi', 90).find((k) => k.skillId === 'caydalentrang');
    expect(ultimate?.slot).toBe(3);
    resolveAllyKitSkill(b, ally, ultimate!, []);
    expect(b.isMoonDomainActive()).toBe(true);
  });
});

describe('Long Thần Truy Kích trên sân làng', () => {
  it('lướt từ quái này sang quái khác, mỗi cú một chỗ đứng, rồi mọi vết ám kình nổ cùng lúc', () => {
    const s = defense([]);
    for (let i = 0; i < 400 && s.enemies().filter((e) => e.alive).length < 4; i++) s.run(100);
    const st = s.cmdState!;
    s.setAutoSkill(false);
    st.dragon = true;
    st.blood = 100;
    st.energy = 100;
    st.cooldowns.ultimate = 0;
    st.cast = null;
    const near = s.enemies().filter((e) => e.alive);
    for (const e of near) e.hp = e.maxHp = 1e9;
    s.commander!.x = near[0].x - 200;
    s.commander!.y = near[0].y;
    s.consumeEvents();
    expect(s.requestUltimate()).toBe(true);
    s.run(50);
    expect(s.cmdState?.cast?.kind).toBe('chase');
    expect(s.cinematicUntil).toBeLessThanOrEqual(s.time);
    s.run(KAEL.chase.duration);
    const cues = s.consumeEvents().flatMap((e) => (e.type === 'heroCue' ? [e] : []));
    const legs = cues.filter((e) => e.cue === 'chase');
    expect(legs).toHaveLength(CHASE_LEGS.length);
    for (const e of legs.slice(1, KAEL.chase.hops)) expect(Math.hypot(e.toX - e.x, e.toY - e.y)).toBeGreaterThan(20);
    expect(new Set(cues.filter((e) => e.cue === 'brand').map((e) => e.n)).size).toBeGreaterThan(1);
    const burst = cues.filter((e) => e.cue === 'sunder');
    expect(burst.length).toBeGreaterThan(1);
    expect(new Set(burst.map((e) => e.t)).size).toBe(1);
  });

  it('không có địch ở gần thì không bấm được, và không mất năng lượng', () => {
    const s = defense([]);
    s.setAutoSkill(false);
    const st = s.cmdState!;
    st.dragon = true;
    st.blood = st.energy = 100;
    st.cooldowns.ultimate = 0;
    expect(s.enemies().some((e) => e.alive)).toBe(false);
    expect(s.canUltimate().ok).toBe(false);
    s.requestUltimate();
    s.run(100);
    expect(st.cast).toBeNull();
    expect(st.energy).toBe(100);
  });
});
