import { bus } from '../../core/EventBus';
import type { RewardRecord, SaveData } from '../../core/types';
import type { HeroManager } from '../../heroes/HeroManager';
import type { PlayerManager } from '../PlayerManager';
import type { ResourceManager } from '../ResourceManager';
import type { RewardGrant } from './types';

const LOG_LIMIT = 200;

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
    if (this.data.rewardLog.length > LOG_LIMIT) this.data.rewardLog.splice(0, this.data.rewardLog.length - LOG_LIMIT);
    bus.emit('learning:changed');
    return { granted: true, leveledUp };
  }
}
