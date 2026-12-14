import { bus } from '../../core/EventBus';
import type { RewardRecord, SaveData } from '../../core/types';
import type { HeroManager } from '../../heroes/HeroManager';
import type { PlayerManager } from '../PlayerManager';
import type { ResourceManager } from '../ResourceManager';
import type { RewardGrant } from './types';

const EPHEMERAL_LOG_LIMIT = 200;

/** Bản ghi thưởng một lần gắn với tiến trình (tháp, vượt ải, lãnh thổ, phòng thủ, bài học) cần giữ lâu dài. */
export function isEphemeralRewardId(id: string): boolean {
  return id.startsWith('learn:') || id.startsWith('daily:') || id.startsWith('exam:');
}

/** Cắt gọn các bản ghi lặp hằng ngày/câu hỏi, luôn giữ toàn bộ mốc tiến trình một lần. */
export function trimRewardLog(log: RewardRecord[], limit = EPHEMERAL_LOG_LIMIT): RewardRecord[] {
  let ephemeralCount = 0;
  for (const r of log) {
    if (r && typeof r.id === 'string' && isEphemeralRewardId(r.id)) ephemeralCount++;
  }
  if (ephemeralCount <= limit) return log;
  let drop = ephemeralCount - limit;
  return log.filter((r) => {
    if (!r || typeof r.id !== 'string') return false;
    if (drop > 0 && isEphemeralRewardId(r.id)) {
      drop--;
      return false;
    }
    return true;
  });
}

/**
 * Điểm duy nhất cộng phần thưởng vào vương quốc. Mọi nguồn (học tập, nhiệm vụ, API) đều đi qua đây.
 * Mỗi phần thưởng có `id`; id đã nhận sẽ bị từ chối để tránh cộng trùng.
 */
export class RewardService {
  constructor(
    private data: SaveData,
    private resources: ResourceManager,
    private player: PlayerManager,
    private heroes?: Pick<HeroManager, 'addXp'>,
  ) {}

  hasClaimed(id: string): boolean {
    return this.data.rewardLog.some((r) => r.id === id);
  }

  grant(reward: RewardGrant): { granted: boolean; leveledUp: boolean } {
    if (!reward.id || this.hasClaimed(reward.id)) return { granted: false, leveledUp: false };
    this.resources.add(reward.resources);
    const leveledUp = reward.xp ? this.player.addXp(reward.xp) : false;
    if (reward.heroXp && this.heroes) this.heroes.addXp(reward.heroXp);
    const record: RewardRecord = { id: reward.id, source: reward.source, at: Date.now(), resources: reward.resources };
    if (reward.heroXp) record.heroXp = reward.heroXp;
    this.data.rewardLog.push(record);
    const trimmed = trimRewardLog(this.data.rewardLog, EPHEMERAL_LOG_LIMIT);
    if (trimmed !== this.data.rewardLog) {
      this.data.rewardLog.splice(0, this.data.rewardLog.length, ...trimmed);
    }
    bus.emit('learning:changed');
    return { granted: true, leveledUp };
  }
}
