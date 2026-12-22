/** Giữ các lỗi tìm thấy khi rà lại cơ chế chiến đấu (22/12/2026) không quay lại. */
import { describe, expect, it } from 'vitest';
import { BattleSim } from '../src/battle/BattleSim';
import { ARENA } from '../src/battle/arena/types';
import { separate } from '../src/battle/arena/movement';
import { CHUCUOI_TUNING } from '../src/config/chucuoi';
import type { HeroId } from '../src/config/heroes';

const duel = (me: HeroId, foe: HeroId, level: number) =>
  new BattleSim({ heroId: me, level, drop: { x: 320, y: 470 }, duel: true, autoSkill: true, enemyHero: { heroId: foe, level, x: 860, y: 470 }, seed: 5 });

describe('rà cơ chế chiến đấu', () => {
  it('đồng đội đứng sát mép không đẩy nhau ra ngoài sân', () => {
    const s = duel('wukong', 'lubu', 60);
    const h = s.player.hero;
    const spec = { team: 'hero' as const, name: 'Phân thân', look: 'wukongClone', hp: 1, atk: 1, def: 0, range: 96, moveSpeed: 210, attackInterval: 900, level: 60 };
    h.x = 60;
    h.y = ARENA.floorTop + 4;
    const c = s.addUnit({ ...spec, x: 41, y: ARENA.floorTop });
    c.ownerId = h.id;
    for (let i = 0; i < 30; i++) separate(s);
    for (const u of [h, c]) {
      expect(u.x).toBeGreaterThanOrEqual(40);
      expect(u.y).toBeGreaterThanOrEqual(ARENA.floorTop);
    }
  });

  it('Lãnh Địa Mặt Trăng có lúc tắt: hồi chiêu dài hơn hẳn thời gian lãnh địa', () => {
    const c = CHUCUOI_TUNING.caydalentrang;
    expect(c.domainDuration / c.cooldown).toBeLessThan(0.65);
  });

  it('Vân Long hạ được ít nhất một tướng ở mọi mốc cấp trước Long Hóa', () => {
    const foes: HeroId[] = ['kael', 'wukong', 'chucuoi', 'megumi'];
    for (const lv of [5, 25, 45, 65, 85]) {
      const wins = foes.filter((f) => {
        const s = duel('vanlong', f, lv);
        s.run(181_000);
        return s.result?.outcome === 'victory';
      });
      expect(wins.length, `cấp ${lv}`).toBeGreaterThan(0);
    }
  });
});
