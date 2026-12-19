import { bus } from '../../core/EventBus';
import type { RewardRecord, SaveData } from '../../core/types';
import type { HeroManager } from '../../heroes/HeroManager';
import type { PlayerManager } from '../PlayerManager';
import type { ResourceManager } from '../ResourceManager';
import type { RewardGrant } from './types';

/** Số bản ghi thưởng câu hỏi (`learn:`) giữ lại. Mỗi câu có mã riêng nên cắt bớt không mở lại thưởng nào. */
const EPHEMERAL_LOG_LIMIT = 200;
/**
 * Số bản ghi thưởng theo ngày (`daily:`, `exam:`) giữ lại. Một ngày chỉ có vài bản ghi loại này, nên 100 bản ghi
 * gần nhất luôn còn đủ các thưởng của hôm nay. Nếu cắt chung với `learn:`, trả lời 200 câu là nhận lại được thưởng ngày.
 */
const DATED_LOG_LIMIT = 100;

/** Bản ghi thưởng lặp lại (theo câu hỏi, theo ngày), được phép cắt bớt. */
export function isEphemeralRewardId(id: string): boolean {
  return isLearnRewardId(id) || isDatedRewardId(id);
}

/** Kết quả đấu người chơi: máy chủ chỉ gửi lại tối đa 40 trận chưa xác nhận, nên giữ 60 bản ghi là đủ chống cộng trùng. */
const PVP_LOG_LIMIT = 60;
const isPvpRewardId = (id: string) => id.startsWith('pvp:');
const isLearnRewardId = (id: string) => id.startsWith('learn:');
const isDatedRewardId = (id: string) => id.startsWith('daily:') || id.startsWith('exam:');

/** Bỏ những bản ghi cũ nhất thoả `match` cho tới khi chỉ còn `limit` bản ghi loại đó. */
function dropOldest(log: RewardRecord[], match: (id: string) => boolean, limit: number): RewardRecord[] {
  let count = 0;
  for (const r of log) if (r && typeof r.id === 'string' && match(r.id)) count++;
  if (count <= limit) return log;
  let drop = count - limit;
  return log.filter((r) => {
    if (drop > 0 && match(r.id)) {
      drop--;
      return false;
    }
    return true;
  });
}

/**
 * Cắt gọn các bản ghi lặp, luôn giữ toàn bộ mốc tiến trình một lần (tháp, vượt ải, lãnh thổ, phòng thủ, bài học).
 * Thưởng câu hỏi và thưởng theo ngày có hạn mức riêng, để câu hỏi không đẩy mất bản ghi thưởng hôm nay.
 */
export function trimRewardLog(log: RewardRecord[], limit = EPHEMERAL_LOG_LIMIT, datedLimit = DATED_LOG_LIMIT): RewardRecord[] {
  const clean = log.some((r) => !r || typeof r.id !== 'string') ? log.filter((r) => r && typeof r.id === 'string') : log;
  return dropOldest(dropOldest(dropOldest(clean, isLearnRewardId, limit), isDatedRewardId, datedLimit), isPvpRewardId, PVP_LOG_LIMIT);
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
    const trimmed = trimRewardLog(this.data.rewardLog);
    if (trimmed !== this.data.rewardLog) {
      this.data.rewardLog.splice(0, this.data.rewardLog.length, ...trimmed);
    }
    bus.emit('learning:changed');
    return { granted: true, leveledUp };
  }
}
