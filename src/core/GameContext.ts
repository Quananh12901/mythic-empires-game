import { getDef } from '../config/buildings';
import { HeroManager } from '../heroes/HeroManager';
import { BuildingManager } from '../systems/BuildingManager';
import { LearningService } from '../systems/learning/LearningService';
import ttnhBank from '../config/learning/ttnh.json';
import { QuestionBankProvider, type QuestionBank } from '../systems/learning/QuestionBankProvider';
import { RewardService } from '../systems/learning/RewardService';
import { PlayerManager } from '../systems/PlayerManager';
import { ResourceManager } from '../systems/ResourceManager';
import { SaveManager, type LoadResult } from '../systems/SaveManager';
import { TroopManager } from '../systems/TroopManager';
import { bus } from './EventBus';
import type { SaveData } from './types';

/**
 * Gom các hệ thống của một ván chơi. Phaser (thế giới) và giao diện DOM đều đọc qua đây,
 * còn thay đổi được báo bằng EventBus.
 */
export class GameContext {
  readonly data: SaveData;
  readonly resources: ResourceManager;
  readonly buildings: BuildingManager;
  readonly player: PlayerManager;
  readonly rewards: RewardService;
  readonly heroes: HeroManager;
  readonly troops: TroopManager;
  readonly learning: LearningService;

  constructor(
    readonly saves: SaveManager,
    readonly loaded: LoadResult,
  ) {
    this.data = loaded.data;
    this.resources = new ResourceManager(this.data);
    this.buildings = new BuildingManager(this.data, this.resources);
    this.player = new PlayerManager(this.data);
    this.heroes = new HeroManager(this.data, this.resources, this.buildings);
    this.troops = new TroopManager(this.data, this.resources);
    this.rewards = new RewardService(this.data, this.resources, this.player, this.heroes);
    this.learning = new LearningService(
      this.data,
      new QuestionBankProvider(ttnhBank as QuestionBank),
      this.rewards,
      this.buildings,
    );

    // XP khi hoàn thành xây dựng / nâng cấp.
    bus.on('building:taskComplete', ({ building }) => {
      const xp = getDef(building.type).id === 'wall' ? 2 : 15 * building.level;
      this.player.addXp(xp);
    });

    // Tự lưu sau mọi thay đổi.
    const persist = () => this.saves.schedule();
    bus.on('resources:changed', persist);
    bus.on('building:added', persist);
    bus.on('building:updated', persist);
    bus.on('building:removed', persist);
    bus.on('player:changed', persist);
    bus.on('learning:changed', persist);
    bus.on('hero:changed', persist);
    bus.on('army:changed', persist);

    // Hoàn tất các việc đã xong khi trang đóng.
    this.buildings.tick();
  }
}

let current: GameContext | null = null;

export function setGame(ctx: GameContext): void {
  current = ctx;
}

export function game(): GameContext {
  if (!current) throw new Error('GameContext chưa được khởi tạo');
  return current;
}
