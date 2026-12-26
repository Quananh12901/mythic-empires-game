import { describe, expect, it } from 'vitest';
import { civTroops, factionTroops, troopUpgradeCost, TROOP_DEFS } from '../src/config/army';
import { CIV_ORDER, CIVS } from '../src/config/civilizations';
import { HEROES, heroesOfCiv, type HeroId } from '../src/config/heroes';

describe('nền văn minh', () => {
  it('Ngộ Không thuộc Hoa Quả Sơn, Kael thuộc Long Tộc', () => {
    expect(HEROES.wukong.civ).toBe('hoaquason');
    expect(CIVS[HEROES.wukong.civ].name).toBe('Hoa Quả Sơn');
    expect(HEROES.kael.civ).toBe('longtoc');
    expect(heroesOfCiv('hoaquason')).toEqual(['wukong', 'nguumavuong']);
    expect(heroesOfCiv('longtoc')).toEqual(['kael', 'vanlong', 'nhaiti']);
  });

  it('mỗi nền văn minh có tướng và 4 loại lính, mọi lính đều có nền văn minh hợp lệ', () => {
    for (const civ of CIV_ORDER) {
      expect(heroesOfCiv(civ).length).toBeGreaterThan(0);
      expect(civTroops(civ)).toHaveLength(4);
    }
    for (const d of TROOP_DEFS) expect(CIV_ORDER).toContain(d.civ);
  });

  it('tướng chỉ gọi được lính cùng nền văn minh', () => {
    for (const id of Object.keys(HEROES) as HeroId[]) {
      for (const d of factionTroops(id)) expect(d.civ).toBe(HEROES[id].civ);
    }
  });

  it('giá nâng cấp lính dùng tài nguyên của nền văn minh', () => {
    expect(troopUpgradeCost(0, 1)).toHaveProperty('wood');
    expect(troopUpgradeCost(4, 1)).toHaveProperty('stone');
  });
});
