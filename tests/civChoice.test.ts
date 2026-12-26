import { describe, expect, it } from 'vitest';
import { HEROES, heroesOfCiv } from '../src/config/heroes';
import { applyCiv, createDefaultSave, migrateV1, sanitizeHeroes, sanitizeV2 } from '../src/systems/SaveManager';

const NOW = 1_700_000_000_000;

describe('Chọn nền văn minh trong bản lưu', () => {
  it('vương quốc mới theo phe: chỉ có tướng phe đó, tướng khởi đầu đứng đầu đội', () => {
    const hqs = createDefaultSave(NOW, 'hoaquason');
    expect(hqs.civ).toBe('hoaquason');
    // Megumi dùng được ở mọi phe nên luôn có thêm.
    expect(Object.keys(hqs.heroes.roster)).toEqual(heroesOfCiv('hoaquason'));
    expect(hqs.heroes.team[0]).toBe('wukong');

    const lt = createDefaultSave(NOW, 'longtoc');
    expect(Object.keys(lt.heroes.roster)).toEqual(['kael', 'vanlong', 'nhaiti']);
    expect(lt.heroes.team[0]).toBe('kael');
  });

  it('bản lưu chưa chọn phe vẫn mở được như cũ, có đủ tướng', () => {
    const old = createDefaultSave(NOW) as unknown as Record<string, unknown>;
    delete old.civ;
    const s = sanitizeV2(old, NOW)!;
    expect(s.civ).toBeNull();
    // Megumi (gachaOnly) không có sẵn, kể cả bản lưu chưa chọn phe.
    expect(Object.keys(s.heroes.roster).sort()).toEqual(Object.keys(HEROES).filter((id) => id !== 'megumi').sort());
    expect(s.heroes.team[0]).toBe('kael');
  });

  it('bản v1 chuyển sang chưa có phe', () => {
    const s = migrateV1({ r: [100, 50, 50, 5], b: [{ t: 0, x: 19, y: 19, l: 2 }] }, NOW)!;
    expect(s.civ).toBeNull();
  });

  it('mã phe lạ bị bỏ, phe hợp lệ lọc tướng phe kia', () => {
    const raw = { ...createDefaultSave(NOW), civ: 'atlantis' };
    expect(sanitizeV2(raw, NOW)!.civ).toBeNull();
    const mixed = { ...createDefaultSave(NOW), civ: 'hoaquason' };
    const s = sanitizeV2(mixed, NOW)!;
    expect(s.heroes.roster.kael).toBeUndefined();
    expect(s.heroes.team).not.toContain('kael');
    expect(s.heroes.team[0]).toBe('wukong');
  });

  it('applyCiv giữ cấp tướng cùng phe, giữ công trình và tài nguyên', () => {
    const s = createDefaultSave(NOW);
    s.heroes.roster.kael = { level: 7, xp: 30 };
    s.heroes.roster.wukong = { level: 4, xp: 0 };
    s.heroes.team = ['kael', 'wukong', null, null, null];
    s.resources.gold = 4321;
    const buildings = s.buildings.length;

    applyCiv(s, 'longtoc');
    expect(s.civ).toBe('longtoc');
    expect(s.heroes.roster).toEqual({ kael: { level: 7, xp: 30 }, vanlong: { level: 1, xp: 0 }, nhaiti: { level: 1, xp: 0 } });
    expect(s.heroes.team).toEqual(['kael', null, null, null, null]);
    expect(s.resources.gold).toBe(4321);
    expect(s.buildings).toHaveLength(buildings);
  });

  it('đội chỉ có tướng phe kia thì tướng khởi đầu của phe mới vào ô đầu', () => {
    const h = sanitizeHeroes({ roster: { kael: { level: 9, xp: 0 } }, team: ['kael', null, null, null, null] }, 'hoaquason');
    expect(h.roster).toEqual({ wukong: { level: 1, xp: 0 }, nguumavuong: { level: 1, xp: 0 } });
    expect(h.team[0]).toBe('wukong');
  });
});
