import { describe, expect, it } from 'vitest';
import { DefenseSim } from '../src/battle/DefenseSim';
import {
  DEFENSE_SUMMON_COOLDOWN_MS,
  endlessWaveAffix,
  endlessWaveEnemies,
  endlessWaveRewardId,
  SIEGE_FORTRESSES,
  SIEGE_MAX_STAGE,
  SIEGE_RAM_KIND,
  siegeRewardId,
} from '../src/config/defense';
import { RewardService } from '../src/systems/learning/RewardService';
import { PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';
import { TroopManager } from '../src/systems/TroopManager';

describe('Công Thành Chiến (mode: siege) — 15 Pháo Đài Hắc Ám', () => {
  it('có đủ 15 Pháo Đài chia 3 mặt trận, cấp đề xuất tăng từ 55 lên 100', () => {
    expect(SIEGE_FORTRESSES).toHaveLength(SIEGE_MAX_STAGE);
    expect(SIEGE_FORTRESSES[0].recommendedLevel).toBe(55);
    expect(SIEGE_FORTRESSES[SIEGE_MAX_STAGE - 1].recommendedLevel).toBe(100);
    for (let i = 1; i < SIEGE_FORTRESSES.length; i++) {
      expect(SIEGE_FORTRESSES[i].recommendedLevel).toBeGreaterThanOrEqual(SIEGE_FORTRESSES[i - 1].recommendedLevel);
    }
  });

  it('khởi tạo Trụ Hộ Thành, Pháo Đài Địch, bắn Đại Pháo Hắc Hỏa và triệu hồi được Xe Công Thành', () => {
    const sim = new DefenseSim({
      mode: 'siege',
      stage: 1,
      castleLevel: 15,
      troopLevels: Array(20).fill(25),
      troopPower: 60,
      commander: { heroId: 'kael', level: 85, startEnergy: 80 },
      allies: [
        { heroId: 'vanlong', level: 80 },
        { heroId: 'chucuoi', level: 80 },
      ],
      autoSkill: true,
      seed: 17,
    });

    expect(sim.bastion?.alive).toBe(true);
    expect(sim.enemyCastle).not.toBeNull();

    // Triệu hồi Thiết Giáp Công Thành Xa (Quân lệnh 1 ở chế độ Công Thành)
    expect(sim.canOrder(1)).toBe(true);
    expect(sim.triggerOrder(1)).toBe(true);
    expect(sim.rams()).toHaveLength(1);
    expect(sim.rams()[0].kind).toBe(SIEGE_RAM_KIND);
    // Hồi chiêu chặn gọi trùng ngay lập tức
    expect(sim.canOrder(1)).toBe(false);

    // Gọi thêm quân đoàn hộ tống và chạy mô phỏng để kiểm tra giao tranh công thành
    sim.summon(4);
    sim.run(DEFENSE_SUMMON_COOLDOWN_MS + 50);
    sim.summon(5);
    sim.run(DEFENSE_SUMMON_COOLDOWN_MS + 50);
    sim.summon(6);

    let cannonFired = false;
    let bastionDamaged = false;
    for (let step = 0; step < 120 && !sim.ended; step++) {
      sim.run(200);
      for (const ev of sim.consumeEvents()) {
        if (ev.type === 'cannon') cannonFired = true;
        if (ev.type === 'enemyStructure' && ev.target === 'bastion') bastionDamaged = true;
      }
    }

    expect(cannonFired).toBe(true);
    expect(bastionDamaged).toBe(true);
    expect(sim.bastion!.hp).toBeLessThan(sim.bastion!.maxHp);
  });

  it('đội hình Endgame mạnh kèm Xe Công Thành phá sập Trụ Hộ Thành, kích hoạt Đại Boss giữ cổng và giành chiến thắng', () => {
    const sim = new DefenseSim({
      mode: 'siege',
      stage: 1,
      castleLevel: 25,
      troopLevels: Array(20).fill(30),
      troopPower: 95,
      commander: { heroId: 'lubu', level: 100, startEnergy: 100 },
      allies: [
        { heroId: 'kael', level: 100 },
        { heroId: 'wukong', level: 100 },
        { heroId: 'diepham', level: 100 },
        { heroId: 'vanlong', level: 100 },
      ],
      autoSkill: true,
      seed: 29,
    });

    const troopCycle = [4, 5, 6, 7];
    let pick = 0;
    let bossAlerted = false;
    let bastionFell = false;

    while (!sim.ended && sim.time < 240_000) {
      if (sim.canSummon(troopCycle[pick % troopCycle.length])) {
        sim.summon(troopCycle[pick % troopCycle.length]);
        pick++;
      }
      if (sim.canOrder(1)) sim.triggerOrder(1);
      if (sim.canOrder(2)) sim.triggerOrder(2);
      if (sim.canOrder(3)) sim.triggerOrder(3);
      sim.run(200);
      for (const ev of sim.consumeEvents()) {
        if (ev.type === 'bossAlert') bossAlerted = true;
        if (ev.type === 'bastionFall') bastionFell = true;
      }
    }

    expect(bastionFell).toBe(true);
    expect(bossAlerted).toBe(true);
    expect(sim.result?.outcome).toBe('victory');
    expect(sim.result?.enemyCastleHp).toBe(0);
    expect(sim.result?.bastionDestroyed).toBe(true);
  });
});

describe('Huyết Chiến Tử Thủ (mode: endless) & 3 Quân Lệnh Chiến Thuật', () => {
  it('mỗi 5 đợt có Huyết Nguyệt Đại Boss, trận vượt qua mốc 5 đợt mà không tự dừng như màn thường', () => {
    expect(endlessWaveAffix(5).id).toBe('bloodmoon');
    expect(endlessWaveEnemies(5)).toContain('treantBoss');
    expect(endlessWaveEnemies(10)).toContain('infernoBoss');

    const sim = new DefenseSim({
      mode: 'endless',
      stage: 1,
      castleLevel: 25,
      troopLevels: Array(20).fill(30),
      troopPower: 95,
      commander: { heroId: 'chucuoi', level: 100, startEnergy: 100 },
      allies: [
        { heroId: 'kael', level: 100 },
        { heroId: 'vanlong', level: 100 },
        { heroId: 'diepham', level: 100 },
      ],
      autoSkill: true,
      seed: 13,
    });

    // Kiểm tra Quân lệnh Gia Cố Thành (1) và Trống Trận (3)
    sim.castle.hp = Math.floor(sim.castle.maxHp * 0.5);
    const hpBefore = sim.castle.hp;
    expect(sim.triggerOrder(1)).toBe(true);
    expect(sim.isFortified()).toBe(true);
    expect(sim.castle.hp).toBeGreaterThan(hpBefore);

    expect(sim.triggerOrder(3)).toBe(true);
    expect(sim.isWarDrumActive()).toBe(true);

    const troopCycle = [12, 13, 14, 15];
    let idx = 0;
    while (!sim.ended && sim.wave < 6 && sim.time < 220_000) {
      if (sim.canSummon(troopCycle[idx % troopCycle.length])) {
        sim.summon(troopCycle[idx % troopCycle.length]);
        idx++;
      }
      if (sim.canOrder(2)) sim.triggerOrder(2);
      sim.run(250);
      sim.consumeEvents();
    }

    // Không tự kết thúc ở đợt 5 như Bảo vệ thành thường — tiếp tục sang đợt 6!
    expect(sim.wave).toBeGreaterThanOrEqual(6);
  });

  it('lưu kỷ lục bestSiegeStage & bestEndlessWave trong SaveData và bảo toàn mốc thưởng vĩnh viễn', () => {
    const save = createDefaultSave(1000, 'longtoc');
    const resources = new ResourceManager(save);
    const troops = new TroopManager(save, resources);
    const rewards = new RewardService(save, resources, new PlayerManager(save));

    expect(troops.bestSiegeStage).toBe(0);
    expect(troops.maxPlayableSiegeStage).toBe(1);
    expect(troops.recordSiegeClear(1)).toBe(true);
    expect(troops.bestSiegeStage).toBe(1);
    expect(troops.maxPlayableSiegeStage).toBe(2);

    const rec = troops.recordEndlessWave(7);
    expect(rec).toEqual({ prevBest: 0, newBest: 7 });
    expect(troops.recordEndlessWave(5)).toBeNull();

    // Đảm bảo mã thưởng Công Thành & Tử Thủ không bị trimRewardLog cắt mất khi học hơn 250 câu
    rewards.grant({ id: siegeRewardId(1), source: 'siege', resources: { gold: 1000 } });
    rewards.grant({ id: endlessWaveRewardId(7), source: 'endless', resources: { gold: 500 } });
    for (let i = 0; i < 250; i++) {
      rewards.grant({ id: `learn:q_${i}`, source: 'learn', resources: { gold: 5 } });
    }

    const sanitized = sanitizeV2(JSON.parse(JSON.stringify(save)), 2000)!;
    expect(sanitized.army.bestSiegeStage).toBe(1);
    expect(sanitized.army.bestEndlessWave).toBe(7);
    expect(sanitized.rewardLog.some((r) => r.id === siegeRewardId(1))).toBe(true);
    expect(sanitized.rewardLog.some((r) => r.id === endlessWaveRewardId(7))).toBe(true);
  });
});

describe('Kỷ lục Tử Thủ Vô Tận', () => {
  it('đợt sau kéo tới khi đợt trước còn sót quái thì kỷ lục vẫn tính các đợt đã dọn sạch, không kẹt ở đợt cũ', () => {
    const sim = new DefenseSim({
      mode: 'endless',
      stage: 1,
      castleLevel: 25,
      troopLevels: Array(20).fill(30),
      troopPower: 95,
      commander: { heroId: 'kael', level: 100, startEnergy: 100 },
      allies: [
        { heroId: 'vanlong', level: 100 },
        { heroId: 'diepham', level: 100 },
      ],
      autoSkill: true,
      seed: 3,
    });
    const cycle = [12, 13, 14, 15];
    let i = 0;
    let overlapped = false;
    const cleared = () => (sim as unknown as { waveCleared: number }).waveCleared;
    while (!sim.ended && sim.wave < 14 && sim.time < 600_000) {
      if (sim.canSummon(cycle[i % cycle.length])) {
        sim.summon(cycle[i % cycle.length]);
        i++;
      }
      sim.requestCombo();
      sim.run(250);
      sim.consumeEvents();
      // Có lúc đợt mới tới khi đợt trước chưa bị dọn hết.
      if (sim.wave >= 2 && cleared() < sim.wave - 1) overlapped = true;
    }
    expect(overlapped).toBe(true);
    expect(sim.wave).toBeGreaterThanOrEqual(14);
    // Trước khi sửa, kỷ lục kẹt ở đợt 9 vì sân chưa lúc nào trống hẳn sau khi các đợt sau kéo tới.
    sim.abort();
    expect(sim.result?.wavesCleared).toBeGreaterThanOrEqual(11);
    // Mô phỏng 14 đợt, riêng bài này cho 20 giây vì máy đang bận có thể vượt mức 5 giây mặc định.
  }, 20_000);
});
