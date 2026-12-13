import { describe, expect, it } from 'vitest';
import { HEROES, heroesOfCiv, heroTierOf } from '../src/config/heroes';
import { createDefaultSave, sanitizeHeroes } from '../src/systems/SaveManager';

describe('Vân Long (rồng phương Đông, Long Tộc)', () => {
  it('đăng ký Vân Long thuộc Long Tộc, 5 bậc, đủ 6 chiêu', () => {
    expect(HEROES.vanlong.civ).toBe('longtoc');
    expect(heroesOfCiv('longtoc')).toEqual(['kael', 'vanlong']);
    expect(HEROES.vanlong.tierNames).toEqual(['Ấu Long', 'Tiểu Long', 'Thủy Long', 'Lôi Long', 'Thần Long']);
    expect([1, 21, 41, 61, 81].map((lv) => heroTierOf(lv, HEROES.vanlong))).toEqual([1, 2, 3, 4, 5]);
    expect(HEROES.vanlong.skills.map((s) => s.unlockLevel)).toEqual([1, 10, 21, 41, 61, 81]);
    expect(HEROES.vanlong.skills.map((s) => s.id)).toEqual([
      'thuytuc',
      'thuylongquyen',
      'longchau',
      'vanlonghothe',
      'cuuthienloivu',
      'thanlongchiuy',
    ]);
    expect(HEROES.vanlong.base.range).toBeGreaterThanOrEqual(260);
  });

  it('bản lưu Long Tộc cũ có thêm Vân Long, Kael vẫn dẫn đầu', () => {
    const h = sanitizeHeroes({ roster: { kael: { level: 30, xp: 0 } }, team: ['kael', null, null, null, null] }, 'longtoc');
    expect(h.roster.vanlong).toEqual({ level: 1, xp: 0 });
    expect(h.roster.kael.level).toBe(30);
    expect(h.team[0]).toBe('kael');
    expect(createDefaultSave(1000, 'longtoc').heroes.roster.vanlong).toEqual({ level: 1, xp: 0 });
  });
});
