import { levelReward, levelRewardId } from '../config/playerLevels';
import { HeroManager } from '../heroes/HeroManager';
import { BuildingManager } from '../systems/BuildingManager';
import { ExamService } from '../systems/learning/ExamService';
import { LearningService } from '../systems/learning/LearningService';
import { hasLessonFile } from '../config/learning/lessonFiles';
import { SUBJECT_IDS, SUBJECTS } from '../config/learning/subjects';
import { Curriculum, pruneLearning } from '../systems/learning/Curriculum';
import { LessonService } from '../systems/learning/LessonService';
import { DrillService } from '../systems/learning/DrillService';
import { QuestionBankProvider, type QuestionBank } from '../systems/learning/QuestionBankProvider';
import { RewardService } from '../systems/learning/RewardService';
import { PlayerManager } from '../systems/PlayerManager';
import { ResourceManager } from '../systems/ResourceManager';
import { SaveManager, type LoadResult } from '../systems/SaveManager';
import { TerritoryManager, type TerritoryEvent } from '../systems/TerritoryManager';
import { TroopManager } from '../systems/TroopManager';
import { AssaultManager } from '../systems/AssaultManager';
import { GachaManager } from '../systems/GachaManager';
import { EquipmentManager } from '../systems/EquipmentManager';
import type { LayoutEditor } from '../systems/layoutEditor';
import { bus } from './EventBus';
import { RESOURCE_TYPES, type Resources, type SaveData, type SubjectId } from './types';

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
  /** Đánh làng: sao, của cải còn lại ở từng làng, đội quân mang theo. */
  readonly assault: AssaultManager;
  readonly territory: TerritoryManager;
  /** Bản nháp đang xếp ở chế độ Sửa làng. null: không sửa. Còn nguyên khi rời sang trận Đánh thử rồi quay lại. */
  layout: LayoutEditor | null = null;
  /** Giếng Ước và Chợ đổi. */
  readonly gacha: GachaManager;
  /** Trang bị đặc biệt và Bảo Khố. */
  readonly equipment: EquipmentManager;
  /** Phản công và ô mất trong lúc đóng trang, để báo cho người chơi khi vào game. */
  readonly startupTerritoryEvents: TerritoryEvent[];
  readonly learning: LearningService;
  /** Bài học theo môn. Dùng `lessons` để lấy môn đang chọn. */
  readonly lessonsBySubject: Record<SubjectId, LessonService>;
  readonly exams: ExamService;
  /** Đề LMS và bài Tính toán, làm hết theo chương. */
  readonly drills: DrillService;

  /** Bài học của môn đang chọn. */
  get lessons(): LessonService {
    return this.lessonsBySubject[this.data.learning.subject] ?? this.lessonsBySubject.ttnh;
  }

  constructor(
    readonly saves: SaveManager,
    readonly loaded: LoadResult,
  ) {
    this.data = loaded.data;
    this.resources = new ResourceManager(this.data);
    this.buildings = new BuildingManager(this.data, this.resources);
    this.player = new PlayerManager(this.data);
    this.heroes = new HeroManager(this.data, this.resources, this.buildings);
    this.troops = new TroopManager(this.data, this.resources, this.buildings);
    this.rewards = new RewardService(this.data, this.resources, this.player, this.heroes);
    this.assault = new AssaultManager(this.data, this.resources, this.buildings, this.heroes, this.rewards);
    this.territory = new TerritoryManager(this.data, this.resources, this.rewards);
    this.gacha = new GachaManager(this.data, this.resources, this.heroes);
    this.equipment = new EquipmentManager(this.data, this.resources, this.heroes);
    const curricula = Object.fromEntries(
      SUBJECT_IDS.map((id) => {
        const { curriculum, extra, tests } = SUBJECTS[id].lessons;
        return [id, new Curriculum(curriculum, SUBJECTS[id].bank, extra, tests, hasLessonFile, SUBJECTS[id].drills?.calc)];
      }),
    ) as Record<SubjectId, Curriculum>;
    // phải gom lộ trình của mọi môn, nếu không tiến độ môn kia bị xoá
    pruneLearning(this.data.learning, Object.values(curricula));
    this.lessonsBySubject = Object.fromEntries(
      SUBJECT_IDS.map((id) => [id, new LessonService(this.data, curricula[id], this.rewards, this.buildings)]),
    ) as Record<SubjectId, LessonService>;
    // mức thuộc (qbox) dùng chung các môn vì mã câu không trùng
    const record = (sourceId: string, correct: boolean) => this.lessonsBySubject.ttnh.recordAnswer(sourceId, correct);
    // câu hay sai (hộp thấp) ra nhiều hơn: hộp 0 gấp 5 lần hộp 4
    const weight = (id: string) => 5 - (this.data.learning.qbox[id] ?? 0);
    const provider = (id: SubjectId) =>
      new QuestionBankProvider(SUBJECTS[id].bank as QuestionBank, Math.random, `bank-${id}`, {
        extra: SUBJECTS[id].lessons.extra,
        lessonOf: (q) => curricula[id].lessonOf(q),
        weight,
        learned: () => curricula[id].learnedLessons(this.data.learning),
      });
    this.learning = new LearningService(
      this.data,
      { ttnh: provider('ttnh'), vimo: provider('vimo'), lhp: provider('lhp'), triet: provider('triet') },
      this.rewards,
      this.buildings,
      record,
    );

    this.exams = new ExamService(this.data, SUBJECTS, this.rewards, record);
    this.drills = new DrillService(this.data, SUBJECTS, this.rewards, (id, mult) => this.lessonsBySubject.ttnh.rewardFor(id, mult), record);

    // Quà lên cấp: mỗi cấp một lần, cộng dồn khi nhảy nhiều cấp.
    this.player.onLevelUp = (from, level) => {
      const sum: Partial<Resources> = {};
      for (let l = from + 1; l <= level; l++) {
        const resources = levelReward(l);
        if (!this.rewards.grant({ id: levelRewardId(l), source: 'level', resources }).granted) continue;
        for (const t of RESOURCE_TYPES) sum[t] = (sum[t] ?? 0) + resources[t];
      }
      return sum;
    };

    // XP khi hoàn thành xây dựng / nâng cấp.
    bus.on('building:taskComplete', ({ building }) => {
      const xp = building.type === 'wall' ? 2 : (building.type === 'spiketrap' ? 3 : 15) * building.level;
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
    bus.on('quest:changed', persist);
    bus.on('gacha:changed', persist);
    bus.on('equipment:changed', persist);
    bus.on('layouts:changed', persist);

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
