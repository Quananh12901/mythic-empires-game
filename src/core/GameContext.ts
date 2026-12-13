import { getDef } from '../config/buildings';
import { HeroManager } from '../heroes/HeroManager';
import { BuildingManager } from '../systems/BuildingManager';
import { ExamService } from '../systems/learning/ExamService';
import { LearningService } from '../systems/learning/LearningService';
import ttnhBank from '../config/learning/ttnh.json';
import curriculumJson from '../config/learning/curriculum.json';
import extraJson from '../config/learning/extraQuestions.json';
import chapterTestsJson from '../config/learning/chapterTests.json';
import { hasLessonFile } from '../config/learning/lessonFiles';
import { SUBJECTS } from '../config/learning/subjects';
import { Curriculum, type ChapterTestDef, type CurriculumDef } from '../systems/learning/Curriculum';
import { LessonService } from '../systems/learning/LessonService';
import { QuestionBankProvider, type BankQuestion, type QuestionBank } from '../systems/learning/QuestionBankProvider';
import { RewardService } from '../systems/learning/RewardService';
import { PlayerManager } from '../systems/PlayerManager';
import { ResourceManager } from '../systems/ResourceManager';
import { SaveManager, type LoadResult } from '../systems/SaveManager';
import { TerritoryManager, type TerritoryEvent } from '../systems/TerritoryManager';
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
  readonly territory: TerritoryManager;
  /** Phản công và ô mất trong lúc đóng trang, để báo cho người chơi khi vào game. */
  readonly startupTerritoryEvents: TerritoryEvent[];
  readonly learning: LearningService;
  readonly lessons: LessonService;
  readonly exams: ExamService;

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
    this.territory = new TerritoryManager(this.data, this.resources, this.rewards);
    const extra = (extraJson as { questions: BankQuestion[] }).questions;
    const curriculum = new Curriculum(
      curriculumJson as CurriculumDef,
      ttnhBank as QuestionBank,
      extra,
      (chapterTestsJson as { chapters: ChapterTestDef[] }).chapters,
      hasLessonFile,
    );
    curriculum.prune(this.data.learning);
    this.lessons = new LessonService(this.data, curriculum, this.rewards, this.buildings);
    // câu hay sai (hộp thấp) ra nhiều hơn: hộp 0 gấp 5 lần hộp 4
    const weight = (id: string) => 5 - (this.data.learning.qbox[id] ?? 0);
    this.learning = new LearningService(
      this.data,
      {
        ttnh: new QuestionBankProvider(ttnhBank as QuestionBank, Math.random, 'bank-ttnh', {
          extra,
          lessonOf: (id) => curriculum.lessonOf(id),
          weight,
          learned: () => curriculum.learnedLessons(this.data.learning),
        }),
        vimo: new QuestionBankProvider(SUBJECTS.vimo.bank, Math.random, 'bank-vimo', { weight }),
      },
      this.rewards,
      this.buildings,
      (sourceId, correct) => this.lessons.recordAnswer(sourceId, correct),
    );

    this.exams = new ExamService(this.data, SUBJECTS, this.rewards, (id, ok) => this.lessons.recordAnswer(id, ok));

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
    bus.on('territory:changed', persist);

    // Hoàn tất các việc đã xong khi trang đóng.
    this.buildings.tick();
    // Phản công đến hẹn hoặc quá hạn trong lúc đóng trang được tính lại ở đây.
    this.startupTerritoryEvents = this.territory.tick();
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
