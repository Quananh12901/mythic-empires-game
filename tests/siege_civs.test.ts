import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import { civTroops } from '../src/config/army';
import { CIV_ORDER } from '../src/config/civilizations';
import { DEFENSE_SUMMON_COOLDOWN_MS, enemyFortressStats } from '../src/config/defense';
import {
  CIV_SIEGE_FORTS,
  CIV_SIEGE_HERO,
  civSiegeFortress,
  civSiegeLevel,
  civSiegeRewardId,
  civSkinFor,
  parseCivLook,
  rivalCivs,
} from '../src/config/siegeCivs';
import { createDefaultSave, sanitizeArmy, sanitizeV2 } from '../src/systems/SaveManager';
import { TroopManager } from '../src/systems/TroopManager';

const civSim = (k: number, seed = 5) =>
  new DefenseSim({
    mode: 'siege',
    stage: k,
    siegeLevel: civSiegeLevel(k),
    foeCiv: 'tamquoc',
    castleLevel: 15,
    troopLevels: Array(20).fill(25),
    troopPower: 60,
    commander: { heroId: 'kael', level: 85, startEnergy: 80 },
    autoSkill: true,
    seed,
  });

describe('Công thành các nền văn minh', () => {
  it('mỗi nền văn minh có 5 pháo đài, tên riêng, độ khó tăng dần', () => {
    for (const civ of CIV_ORDER) {
      const names = new Set<string>();
      for (let k = 1; k <= CIV_SIEGE_FORTS; k++) {
        const f = civSiegeFortress(civ, k);
        names.add(f.name);
        expect(f.heroId).toBe(CIV_SIEGE_HERO[civ]);
        if (k > 1) expect(f.level).toBeGreaterThan(civSiegeFortress(civ, k - 1).level);
      }
      expect(names.size).toBe(CIV_SIEGE_FORTS);
    }
  });

  it('không cho đánh chính nền văn minh của mình', () => {
    expect(rivalCivs('tamquoc')).not.toContain('tamquoc');
    expect(rivalCivs('tamquoc')).toHaveLength(CIV_ORDER.length - 1);
  });

  it('quân thủ thành là lính của đúng phe, boss là tướng trấn thủ', () => {
    const kinds = civTroops('nguyettoc').map((d) => d.kind);
    for (const type of ['grunt', 'runner', 'brute', 'salamander', 'golem'] as const) {
      for (let seq = 0; seq < 4; seq++) {
        const skin = civSkinFor('nguyettoc', type, seq);
        expect('troopKind' in skin && kinds.includes(skin.troopKind)).toBe(true);
      }
    }
    const boss = civSkinFor('nguyettoc', 'treantBoss', 0);
    expect('heroId' in boss && boss.heroId).toBe('chucuoi');
    // Lính chỉ hồi máu (Quân Sư, công 0) không được dùng làm cung thủ thủ thành.
    for (let seq = 0; seq < 6; seq++) {
      const s = civSkinFor('tamquoc', 'salamander', seq);
      expect('troopKind' in s && s.troopKind).not.toBe(11);
    }
  });

  it('trận công thành văn minh dùng độ khó quy đổi và sinh lính phe địch', () => {
    const sim = civSim(2);
    expect(sim.power).toBe(civSiegeLevel(2));
    expect(sim.enemyCastle!.maxHp).toBe(enemyFortressStats(civSiegeLevel(2)).castleHp);
    sim.summon(4);
    sim.run(DEFENSE_SUMMON_COOLDOWN_MS + 2500);
    const foes = sim.units.filter((u) => u.side === 'enemy');
    expect(foes.length).toBeGreaterThan(0);
    for (const u of foes) expect(parseCivLook(u.look)).not.toBeNull();
  });

  it('khi thành địch còn 30% máu chỉ ra đội cấm vệ, không ra tướng thứ hai', () => {
    const sim = civSim(5, 9);
    const ec = sim.enemyCastle!;
    ec.hp = Math.round(ec.maxHp * 0.7);
    const internal = sim as unknown as { spawnSiegeBoss(p: 1 | 2): void };
    internal.spawnSiegeBoss(1);
    internal.spawnSiegeBoss(2);
    sim.run(1500);
    const heroes = sim.units.filter((u) => u.side === 'enemy' && u.look.startsWith('hero:'));
    expect(heroes).toHaveLength(1);
    expect(heroes[0].look).toBe('hero:lubu');
  });

  it('lưu tiến độ từng mặt trận và bản lưu cũ vẫn mở được', () => {
    const save = sanitizeV2(createDefaultSave())!;
    const troops = new TroopManager(save, { highestLevel: () => 5 } as never);
    expect(troops.maxPlayableCivSiege('tamquoc')).toBe(1);
    expect(troops.recordCivSiegeClear('tamquoc', 2)).toBe(false);
    expect(troops.recordCivSiegeClear('tamquoc', 1)).toBe(true);
    expect(troops.recordCivSiegeClear('tamquoc', 1)).toBe(false);
    expect(troops.bestCivSiege('tamquoc')).toBe(1);
    expect(troops.bestCivSiege('hoangco')).toBe(0);
    expect(sanitizeArmy(save.army).civSiege).toEqual({ tamquoc: 1 });
    expect(sanitizeArmy({ levels: {}, bestStage: 2 }).civSiege).toEqual({});
    expect(sanitizeArmy({ levels: {}, bestStage: 2, civSiege: { tamquoc: 99, la: 3 } }).civSiege).toEqual({ tamquoc: 5 });
    expect(civSiegeRewardId('tamquoc', 1)).not.toBe(civSiegeRewardId('nguyettoc', 1));
  });
});
