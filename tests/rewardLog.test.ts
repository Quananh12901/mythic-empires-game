import { describe, expect, it } from 'vitest';
import { trimRewardLog } from '../src/systems/learning/RewardService';
import type { RewardRecord } from '../src/core/types';
import { createDefaultSave } from '../src/systems/SaveManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { PlayerManager } from '../src/systems/PlayerManager';
import { RewardService } from '../src/systems/learning/RewardService';

const rec = (id: string): RewardRecord => ({ id, source: 'test', at: 0, resources: {} });

describe('cắt gọn nhật ký thưởng', () => {
  it('trả lời nhiều câu không làm mất bản ghi thưởng nhiệm vụ ngày và bài thi', () => {
    const data = createDefaultSave(0);
    const rewards = new RewardService(data, new ResourceManager(data), new PlayerManager(data));
    const daily = 'daily:2026-12-15:learn_5';
    const exam = 'exam:ttnh:full:2026-12-15';
    expect(rewards.grant({ id: daily, source: 'daily_quest', resources: { gold: 100 } }).granted).toBe(true);
    expect(rewards.grant({ id: exam, source: 'exam', resources: { gold: 100 } }).granted).toBe(true);
    for (let i = 0; i < 500; i++) rewards.grant({ id: `learn:q${i}`, source: 'quiz', resources: { gold: 1 } });
    expect(rewards.grant({ id: daily, source: 'daily_quest', resources: { gold: 100 } }).granted).toBe(false);
    expect(rewards.grant({ id: exam, source: 'exam', resources: { gold: 100 } }).granted).toBe(false);
    expect(data.rewardLog.filter((r) => r.id.startsWith('learn:'))).toHaveLength(200);
  });

  it('thưởng theo ngày chỉ giữ 100 bản ghi gần nhất, mốc tiến trình giữ hết', () => {
    const log = [rec('tower:1'), ...Array.from({ length: 150 }, (_, i) => rec(`daily:d${i}:learn_5`)), rec('adventure:1')];
    const out = trimRewardLog(log);
    expect(out.filter((r) => r.id.startsWith('daily:'))).toHaveLength(100);
    expect(out.some((r) => r.id === 'daily:d149:learn_5')).toBe(true);
    expect(out.some((r) => r.id === 'daily:d0:learn_5')).toBe(false);
    expect(out.map((r) => r.id)).toEqual(expect.arrayContaining(['tower:1', 'adventure:1']));
  });

  it('bỏ bản ghi hỏng', () => {
    const out = trimRewardLog([rec('tower:1'), null as unknown as RewardRecord, { id: 5 } as unknown as RewardRecord]);
    expect(out.map((r) => r.id)).toEqual(['tower:1']);
  });
});
