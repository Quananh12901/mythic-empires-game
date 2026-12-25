import { describe, expect, it } from 'vitest';
import { pickAutoSummonKind } from '../src/battle/autoBattle';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { BUILDINGS } from '../src/config/buildings';
import {
  ADVENTURE_CHAPTERS,
  ADVENTURE_MAX_STAGE,
  ADVENTURE_STAGES,
  adventureEnemies,
  adventureRewardId,
  adventureStage,
  highestAdventureStage,
} from '../src/config/campaign';
import type { HeroId } from '../src/config/heroes';
import { computeTeamSynergy } from '../src/config/teamSynergy';
import { towerRewardId } from '../src/config/tower';
import { HeroManager } from '../src/heroes/HeroManager';
import { BuildingManager } from '../src/systems/BuildingManager';
import { RewardService } from '../src/systems/learning/RewardService';
import { PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';
import { TroopManager } from '../src/systems/TroopManager';

describe('Chiến dịch Vượt ải (30 ải)', () => {
  it('có đủ 6 chương × 5 ải, cấp đề xuất tăng dần từ 1 đến 100 rồi giữ ở 100', () => {
    expect(ADVENTURE_CHAPTERS).toHaveLength(6);
    expect(ADVENTURE_STAGES).toHaveLength(ADVENTURE_MAX_STAGE);
    expect(adventureStage(1).recommendedLevel).toBe(1);
    expect(adventureStage(ADVENTURE_MAX_STAGE).recommendedLevel).toBe(100);
    for (let i = 2; i <= ADVENTURE_MAX_STAGE; i++) {
      if (i <= 20) expect(adventureStage(i).recommendedLevel).toBeGreaterThan(adventureStage(i - 1).recommendedLevel);
      else expect(adventureStage(i).recommendedLevel).toBe(100);
      expect(adventureEnemies(i).length).toBeGreaterThan(0);
    }
  });

  it('tính đúng ải cao nhất đã vượt qua', () => {
    const claimed = new Set([adventureRewardId(1), adventureRewardId(2), adventureRewardId(3)]);
    expect(highestAdventureStage((id) => claimed.has(id))).toBe(3);
  });
});

describe('Bảo toàn tiến trình Tháp & Vượt ải trong RewardService', () => {
  it('trả lời hơn 250 câu hỏi học tập không làm mất mốc tầng Tháp hay ải Chiến dịch', () => {
    const save = createDefaultSave(1000, 'longtoc');
    const resources = new ResourceManager(save);
    const rewards = new RewardService(save, resources, new PlayerManager(save));

    expect(rewards.grant({ id: towerRewardId(1), source: 'tower', resources: { gold: 100 } }).granted).toBe(true);
    expect(rewards.grant({ id: adventureRewardId(1), source: 'campaign', resources: { gold: 100 } }).granted).toBe(true);

    for (let i = 0; i < 260; i++) {
      rewards.grant({ id: `learn:q_${i}`, source: 'learn', resources: { gold: 5 } });
    }

    expect(rewards.hasClaimed(towerRewardId(1))).toBe(true);
    expect(rewards.hasClaimed(adventureRewardId(1))).toBe(true);

    const sanitized = sanitizeV2(JSON.parse(JSON.stringify(save)), 2000)!;
    expect(sanitized.rewardLog.some((r) => r.id === towerRewardId(1))).toBe(true);
    expect(sanitized.rewardLog.some((r) => r.id === adventureRewardId(1))).toBe(true);
  });

  it('TroopManager phản ánh đúng phần trăm cộng thêm từ Lò rèn', () => {
    const save = createDefaultSave(1000, 'longtoc');
    const resources = new ResourceManager(save);
    const buildings = new BuildingManager(save, resources);
    const baseTroops = new TroopManager(save, resources, buildings);
    const hpBefore = baseTroops.stats(4).hp;

    save.buildings.push({ id: 'forge-1', type: 'forge', x: 5, y: 5, level: 10, lastCollect: 1000 });
    expect(baseTroops.stats(4).hp).toBeGreaterThan(hpBefore);
  });
});

describe('Tự động triệu hồi quân đoàn (pickAutoSummonKind)', () => {
  it('ưu tiên gọi lính đỡ đòn trước, giữ lại Tri thức và Vàng dự phòng', () => {
    // Phe Long Tộc: 4 = Long Vệ (tank), 5 = Long Trảo (cận chiến), 6 = Hỏa Long (tầm xa), 7 = Long Pháp Sư (tốn 1 Tri thức)
    const kinds = [4, 5, 6, 7];
    const first = pickAutoSummonKind({
      availableKinds: kinds,
      aliveKinds: [],
      levelOf: () => 1,
      resources: { gold: 1000, wood: 500, stone: 500, knowledge: 10 },
      reserveKnowledge: 20,
      reserveGold: 300,
    });
    expect(first).toBe(4);

    // Đã có 2 lính nhưng Tri thức = 10 < reserveKnowledge (20) -> không gọi Long Pháp Sư (7) mà gọi lính sát thương
    const next = pickAutoSummonKind({
      availableKinds: kinds,
      aliveKinds: [4, 5],
      levelOf: () => 1,
      resources: { gold: 1000, wood: 500, stone: 500, knowledge: 10 },
      reserveKnowledge: 20,
    });
    expect(next).toBe(6);

    // Khi dư Tri thức (50 >= 20 + 1) và chưa có hỗ trợ -> gọi Long Pháp Sư (7)
    const withSupport = pickAutoSummonKind({
      availableKinds: kinds,
      aliveKinds: [4, 5],
      levelOf: () => 1,
      resources: { gold: 1000, wood: 500, stone: 500, knowledge: 50 },
      reserveKnowledge: 20,
    });
    expect(withSupport).toBe(7);
  });
});

describe('Tự động kỹ năng & tốc độ x3 trong Đấu trường (BattleSim)', () => {
  it('autoSkill tự tung kỹ năng chủ động cho cả 6 tướng và hỗ trợ tốc độ x3', () => {
    const heroes: HeroId[] = ['kael', 'wukong', 'lubu', 'chucuoi', 'diepham', 'vanlong'];
    for (const heroId of heroes) {
      const sim = new BattleSim({
        heroId,
        level: 100,
        drop: { x: 320, y: 470 },
        startEnergy: 100,
        autoSkill: true,
        seed: 19,
      });
      sim.setSpeed(3);
      expect(sim.speed).toBe(3);

      let usedSpecial = false;
      sim.on((e) => {
        if (
          e.type === 'heroSkill' ||
          e.type === 'transform' ||
          e.type === 'clone' ||
          e.type === 'saint' ||
          e.type === 'moonDomain' ||
          (e.type === 'action' && (e.action === 'ultimate' || e.action === 'havoc' || e.action === 'dragonGodFist'))
        ) {
          usedSpecial = true;
        }
      });

      sim.advance(250);
      sim.run(6000);
      expect(usedSpecial, `Tướng ${heroId} phải tự tung chiêu khi bật autoSkill`).toBe(true);
    }
  });
});

describe('Tướng thống lĩnh dùng kỹ năng trong chế độ Quân đoàn (DefenseSim)', () => {
  it('cả 6 tướng đều tự động thi triển kỹ năng chủ động & biến hình trong DefenseSim', () => {
    const heroes: HeroId[] = ['kael', 'wukong', 'lubu', 'chucuoi', 'diepham', 'vanlong'];
    for (const heroId of heroes) {
      const sim = new DefenseSim({
        stage: 2,
        castleLevel: 5,
        commander: { heroId, level: 100, startEnergy: 100 },
        autoSkill: true,
        seed: 7,
      });
      sim.setSpeed(3);
      expect(sim.speed).toBe(3);

      let skillEvents = 0;
      for (let step = 0; step < 220 && !sim.ended; step++) {
        sim.run(100);
        for (const ev of sim.consumeEvents()) {
          if (ev.type === 'heroSkill') skillEvents++;
        }
      }
      expect(skillEvents, `Tướng thống lĩnh ${heroId} phải tung kỹ năng trong Quân đoàn`).toBeGreaterThan(0);
    }
  });

  it('Chú Cuội mở Lãnh Địa Mặt Trăng hồi máu cho quân đoàn, Ngộ Không gọi phân thân, Diệp Phàm hồi sinh Kim Huyết', () => {
    // 1. Chú Cuội mở Lãnh Địa Mặt Trăng hồi máu lính bị thương
    const cuoi = new DefenseSim({
      stage: 1,
      castleLevel: 3,
      commander: { heroId: 'chucuoi', level: 80, startEnergy: 60 },
      seed: 12,
    });
    cuoi.summon(12); // Cổ Đa Hộ Vệ
    const guard = cuoi.troops()[0];
    guard.hp = Math.floor(guard.maxHp * 0.4);
    const hpBefore = guard.hp;
    expect(cuoi.canSkill3().ok).toBe(true);
    cuoi.requestSkill3();
    cuoi.run(2600);
    expect(cuoi.isMoonDomainActive()).toBe(true);
    expect(guard.hp).toBeGreaterThan(hpBefore);

    // 2. Tôn Ngộ Không gọi 3 phân thân với Đại Náo Thiên Cung
    const wk = new DefenseSim({
      stage: 1,
      castleLevel: 3,
      commander: { heroId: 'wukong', level: 100, startEnergy: 100 },
      seed: 15,
    });
    wk.run(4500);
    expect(wk.canTransform().ok).toBe(true);
    wk.requestTransform();
    wk.run(1500);
    expect(wk.activeClones().length).toBe(3);

    // 3. Diệp Phàm bị hạ lần đầu sẽ tự hồi sinh tại chỗ nhờ Kim Huyết Bất Diệt
    const dp = new DefenseSim({
      stage: 25,
      castleLevel: 5,
      commander: { heroId: 'diepham', level: 70 },
      seed: 21,
    });
    dp.commander!.hp = 1;
    // Quái xuất hiện ở cuối đường, mất khoảng 20 giây mới tới chỗ tướng: chạy tới khi bị hạ, tối đa 40 giây.
    for (let t = 0; t < 40_000 && !dp.cmdState!.reviveUsed && !dp.ended; t += 250) dp.run(250);
    expect(dp.cmdState!.reviveUsed).toBe(true);
    expect(dp.commander!.alive).toBe(true);
  });
});

describe('Mục #2: Đội hình 5 tướng — Phó tướng xuất chiến & Cộng hưởng đội hình', () => {
  it('computeTeamSynergy kích hoạt Cộng hưởng Đồng Tộc và Liên Minh Đa Tộc chính xác', () => {
    // Kael + Vân Long cùng Long Tộc -> Cộng hưởng Đồng Tộc
    const sameCiv = computeTeamSynergy([
      { heroId: 'kael', level: 50 },
      { heroId: 'vanlong', level: 40 },
    ]);
    expect(sameCiv.subHeroes).toHaveLength(1);
    expect(sameCiv.sameCivResonance).toBe('longtoc');
    expect(sameCiv.multiCivAlliance).toBe(false);
    expect(sameCiv.atkBonusPct).toBeGreaterThanOrEqual(20);
    expect(sameCiv.startEnergyBonus).toBe(6);

    // Kael (Long Tộc) + Tôn Ngộ Không (Hoa Hạ) + Chú Cuội (Đại Việt) -> Liên Minh Đa Tộc (3 nền văn minh)
    const multiCiv = computeTeamSynergy([
      { heroId: 'kael', level: 60 },
      { heroId: 'wukong', level: 60 },
      { heroId: 'chucuoi', level: 60 },
    ]);
    expect(multiCiv.subHeroes).toHaveLength(2);
    expect(multiCiv.multiCivAlliance).toBe(true);
    expect(multiCiv.startEnergyBonus).toBe(24);
    expect(multiCiv.atkBonusPct).toBeGreaterThan(sameCiv.atkBonusPct);
  });

  it('Phó tướng xuất chiến trong Đấu trường (BattleSim), cộng chỉ số Chủ tướng và tung tuyệt kỹ trợ chiến', () => {
    const solo = new BattleSim({ heroId: 'kael', level: 50, drop: { x: 320, y: 470 }, seed: 33 });
    const team = new BattleSim({
      heroId: 'kael',
      level: 50,
      allies: [
        { heroId: 'vanlong', level: 45 },
        { heroId: 'chucuoi', level: 45 },
      ],
      drop: { x: 320, y: 470 },
      seed: 33,
    });

    expect(team.allyHeroes).toHaveLength(2);
    expect(team.hero.maxHp).toBeGreaterThan(solo.hero.maxHp);
    expect(team.hero.energy).toBeGreaterThan(solo.hero.energy);

    team.advance(250);
    let assistFired = 0;
    for (let step = 0; step < 90 && !team.ended; step++) {
      team.run(100);
      for (const ev of team.consumeAllyEvents()) {
        if (ev.type === 'assist') assistFired++;
      }
    }
    expect(assistFired).toBeGreaterThan(0);
  });

  it('Phó tướng xuất chiến trong Quân đoàn (DefenseSim), tăng sức mạnh Thống lĩnh và tung chiêu trợ chiến', () => {
    const solo = new DefenseSim({
      stage: 3,
      castleLevel: 5,
      commander: { heroId: 'kael', level: 50 },
      seed: 41,
    });
    const team = new DefenseSim({
      stage: 3,
      castleLevel: 5,
      commander: { heroId: 'kael', level: 50 },
      allies: [
        { heroId: 'lubu', level: 50 },
        { heroId: 'vanlong', level: 50 },
      ],
      seed: 41,
    });

    expect(team.allyHeroes).toHaveLength(2);
    expect(team.commander!.maxHp).toBeGreaterThan(solo.commander!.maxHp);

    // Phó tướng chỉ tung chiêu khi quái vào tầm, quái cần khoảng 17 giây để tới: chạy tối đa 40 giây.
    let assistFired = 0;
    for (let step = 0; step < 400 && !team.ended && !assistFired; step++) {
      team.run(100);
      for (const ev of team.consumeAllyEvents()) {
        if (ev.type === 'assist') assistFired++;
      }
    }
    expect(assistFired).toBeGreaterThan(0);
  });
});

describe('Mục #4 & #5: Chỉ số Đại sảnh anh hùng, đồng bộ Nhiệm vụ ngày, Thu tất cả & Nâng nhanh tướng', () => {
  it('Đại sảnh anh hùng hiển thị đúng giới hạn cấp tướng tối đa 100 (thay vì 50 cũ)', () => {
    const lv1Bonuses = BUILDINGS.herohall.bonuses!(1);
    expect(lv1Bonuses.find((b) => b.key === 'heroSlots')?.value).toBe(1);
    expect(lv1Bonuses.find((b) => b.key === 'heroLevel')?.value).toBe(40);

    const lv25Bonuses = BUILDINGS.herohall.bonuses!(25);
    expect(lv25Bonuses.find((b) => b.key === 'heroSlots')?.value).toBe(5);
    expect(lv25Bonuses.find((b) => b.key === 'heroTierMax')?.value).toBe(5);
    expect(lv25Bonuses.find((b) => b.key === 'heroLevel')?.value).toBe(100);
  });

  it('SaveData lưu và chuẩn hoá tiến độ dailyQuests để đồng bộ qua SaveManager & đám mây', () => {
    const save = createDefaultSave(1000, 'longtoc');
    expect(save.dailyQuests).toBeDefined();
    save.dailyQuests = { date: '2026-12-14', learn: 4, build: 1, win: 2 };

    const loaded = sanitizeV2(JSON.parse(JSON.stringify(save)), 2000)!;
    expect(loaded.dailyQuests).toEqual({ date: '2026-12-14', learn: 4, build: 1, win: 2 });
  });

  it('BuildingManager.collectAll thu hoạch toàn bộ mỏ tài nguyên trong một lượt', () => {
    let clock = 1_000_000;
    const save = createDefaultSave(clock, 'longtoc');
    save.buildings.push(
      { id: 'h-test', type: 'house', x: 2, y: 2, level: 3, lastCollect: clock },
      { id: 's-test', type: 'sawmill', x: 6, y: 2, level: 3, lastCollect: clock },
    );
    const resources = new ResourceManager(save);
    const buildings = new BuildingManager(save, resources, () => clock);

    const goldBefore = resources.get('gold');
    const woodBefore = resources.get('wood');
    clock += 2 * 3_600_000; // Tua 2 giờ sản xuất

    expect(buildings.readyCount()).toBeGreaterThanOrEqual(2);
    const res = buildings.collectAll();
    expect(res.count).toBeGreaterThanOrEqual(2);
    expect(resources.get('gold')).toBeGreaterThan(goldBefore);
    expect(resources.get('wood')).toBeGreaterThan(woodBefore);
    expect(buildings.readyCount()).toBe(0);
  });

  it('HeroManager.levelUpMany nâng liên tiếp +5 cấp cho tướng khi đủ XP và tài nguyên', () => {
    const save = createDefaultSave(1000, 'longtoc');
    const resources = new ResourceManager(save);
    resources.add({ gold: 50_000, knowledge: 500 });
    const buildings = new BuildingManager(save, resources);
    const heroes = new HeroManager(save, resources, buildings);

    heroes.addXp(20_000);
    const before = heroes.level('kael');
    const gained = heroes.levelUpMany('kael', 5);
    expect(gained).toBe(5);
    expect(heroes.level('kael')).toBe(before + 5);
  });
});
