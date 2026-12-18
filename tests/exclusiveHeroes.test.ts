import { afterEach, describe, expect, it } from 'vitest';
import { heroAllowedFor, setHeroViewer, stripExclusiveHeroes } from '../src/config/exclusive';
import { createDefaultSave, sanitizeHeroes, sanitizeV2 } from '../src/systems/SaveManager';

afterEach(() => setHeroViewer('all'));

describe('tướng độc quyền Kael', () => {
  it('chỉ tài khoản Quananh12901 (không phân biệt hoa thường) được dùng Kael', () => {
    expect(heroAllowedFor('kael', 'Quananh12901')).toBe(true);
    expect(heroAllowedFor('kael', 'quananh12901')).toBe(true);
    expect(heroAllowedFor('kael', 'nguoikhac')).toBe(false);
    expect(heroAllowedFor('kael', null)).toBe(false);
    expect(heroAllowedFor('vanlong', 'nguoikhac')).toBe(true);
  });

  it('gỡ Kael khỏi bản lưu thô, đội trống thì tướng còn lại lên đầu', () => {
    const s = { heroes: { roster: { kael: { level: 3 }, vanlong: { level: 1 } }, team: ['kael', null, null, null, null] } };
    expect(stripExclusiveHeroes(s, 'ai_do')).toBe(true);
    expect(s.heroes.roster).toEqual({ vanlong: { level: 1 } });
    expect(s.heroes.team[0]).toBe('vanlong');
    expect(stripExclusiveHeroes(s, 'ai_do')).toBe(false);
    expect(stripExclusiveHeroes(null, 'ai_do')).toBe(false);
    expect(stripExclusiveHeroes({ heroes: 'hỏng' }, 'ai_do')).toBe(false);
  });

  it('người chơi Long Tộc khác bắt đầu với Vân Long dẫn đầu, bản lưu cũ có Kael thì Kael biến mất', () => {
    setHeroViewer('nguoikhac');
    const fresh = createDefaultSave(1000, 'longtoc');
    expect(Object.keys(fresh.heroes.roster)).toEqual(['vanlong', 'megumi']);
    expect(fresh.heroes.team[0]).toBe('vanlong');
    const h = sanitizeHeroes({ roster: { kael: { level: 40, xp: 0 }, vanlong: { level: 2, xp: 0 } }, team: ['kael', null, null, null, null] }, 'longtoc');
    expect(h.roster.kael).toBeUndefined();
    expect(h.team[0]).toBe('vanlong');
    const raw = { ...createDefaultSave(1000, 'longtoc'), heroes: { roster: { kael: { level: 40, xp: 0 } }, team: ['kael'] } };
    expect(sanitizeV2(JSON.parse(JSON.stringify(raw)), 2000)!.heroes.roster.kael).toBeUndefined();
  });

  it('chủ tài khoản giữ nguyên Kael dẫn đầu', () => {
    setHeroViewer('Quananh12901');
    const h = sanitizeHeroes({ roster: { kael: { level: 40, xp: 0 } }, team: ['kael', null, null, null, null] }, 'longtoc');
    expect(h.roster.kael).toEqual({ level: 40, xp: 0 });
    expect(h.team[0]).toBe('kael');
  });
});
