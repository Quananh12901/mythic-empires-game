import type { CivId } from '../config/civilizations';
import type { FortPiece } from '../config/fort';
import type { FactionId } from '../config/territory';

export const RESOURCE_TYPES = ['gold', 'wood', 'stone', 'knowledge'] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];
export type Resources = Record<ResourceType, number>;

export type BuildingTypeId =
  | 'townhall'
  | 'house'
  | 'sawmill'
  | 'quarry'
  | 'goldvault'
  | 'farm'
  | 'academy'
  | 'herohall'
  | 'forge'
  | 'barracks'
  | 'archertower'
  | 'cannon'
  | 'mortar'
  | 'frosttower'
  | 'ballista'
  | 'thundertower'
  | 'spiketrap'
  | 'wall';

export interface BuildingTask {
  kind: 'build' | 'upgrade';
  /** Mốc thời gian (ms) bắt đầu và kết thúc. */
  start: number;
  end: number;
}

export interface BuildingInstance {
  id: string;
  type: BuildingTypeId;
  /** Toạ độ ô góc trên (ô nhỏ nhất) của công trình. */
  x: number;
  y: number;
  /** Cấp đã hoàn thành. 0 nghĩa là đang xây lần đầu. */
  level: number;
  task?: BuildingTask;
  /** Lần thu hoạch gần nhất (ms), dùng cho công trình sản xuất. */
  lastCollect: number;
}

export interface PlayerProfile {
  name: string;
  xp: number;
}

/** Kết quả tự luyện và lịch ôn độc lập với điểm kiểm tra chính thức. */
export interface CardProgress {
  level?: number;
  due?: number;
  correct?: boolean;
  starred?: boolean;
}

export interface LearningStats {
  answered: number;
  /** Mọi lần trả lời đúng, kể cả câu lặp lại (dùng cho nhiệm vụ hằng ngày). */
  correct: number;
  /** Mã câu gốc đã từng trả lời đúng ở Học tập, mỗi câu một lần. Mốc Nhà chính đếm theo danh sách này. */
  correctIds: string[];
  streak: number;
  bestStreak: number;
  /** Bài đã học xong (khoá là mã bài, ví dụ "1.3.1"). score là tỉ lệ đúng 0..1 tốt nhất. */
  lessons: Record<string, LessonRecord>;
  /** Kiểm tra cuối chương, khoá là số chương. */
  tests: Record<string, ChapterTestRecord>;
  /** Mức thuộc từng câu: mã câu gốc → hộp 0..4 (0 là hay sai). Mã câu các môn không trùng nhau. */
  qbox: Record<string, number>;
  /** Mã câu gốc hoặc mã câu điền khuyết → lần luyện gần nhất và thời điểm ôn (ms). */
  cards: Record<string, CardProgress>;
  /** Môn đang học. Bản lưu cũ không có trường này là 'ttnh'. */
  subject: SubjectId;
  /** Các lần thi thử gần nhất, tối đa 30, cũ trước mới sau. */
  exams: ExamRecord[];
  /** Đề làm hết theo chương (LMS, Tính toán), khoá là "<loại>:<môn>:<chương>". Bản lưu cũ không có trường này là chưa làm đề nào. */
  drills: Record<string, DrillProgress>;
}

/** Loại đề làm hết theo chương: câu LMS của trường hoặc bài tính toán. */
export type DrillKind = 'lms' | 'calc';

/** Tiến độ một đề. Câu không nằm trong hai danh sách là chưa làm. */
export interface DrillProgress {
  /** Mã các câu đã đúng (kể cả đúng khi làm lại). */
  right: string[];
  /** Mã các câu đang sai, chờ làm lại. */
  wrong: string[];
}

/** Môn học: Tiền tệ, Ngân hàng và Fintech; Kinh tế vĩ mô; Luật Hiến pháp Việt Nam; Triết học Mác - Lênin. */
export type SubjectId = 'ttnh' | 'vimo' | 'lhp' | 'triet';

/** Một lần nộp bài thi thử. `scope` là 'full' (cả môn) hoặc số chương. */
export interface ExamRecord {
  subject: SubjectId;
  scope: 'full' | number;
  correct: number;
  total: number;
  at: number;
}

export interface LessonRecord {
  /** Lúc học xong lần đầu. */
  at: number;
  score: number;
}

export interface ChapterTestRecord {
  /** Số câu đúng cao nhất (trên 15). */
  best: number;
  /** Lúc qua lần đầu; có nghĩa là đã nhận thưởng chương. */
  passedAt?: number;
}

export interface RewardRecord {
  id: string;
  source: string;
  at: number;
  resources: Partial<Resources>;
  heroXp?: number;
}

/** Tiến độ của một tướng đã sở hữu. */
export interface HeroProgress {
  level: number;
  /** XP đang có, chưa dùng để nâng cấp. */
  xp: number;
}

export interface HeroesSave {
  roster: Record<string, HeroProgress>;
  /** Đội hình 5 vị trí, mỗi tướng chỉ xuất hiện một lần. */
  team: (string | null)[];
  /**
   * Thức thần Megumi đã thu phục ở Ải Thu Phục (khoá là ShikigamiId trong config/megumi.ts).
   * Ngọc Khuyển luôn có. Bản lưu cũ không có trường này sẽ chỉ có Ngọc Khuyển.
   */
  shikigami?: Record<string, boolean>;
}

/** Quân đoàn: cấp từng loại lính (khoá là TroopId) và kỷ lục Thủ thành / Tử thủ / Công thành. */
export interface ArmySave {
  levels: Record<string, number>;
  /** 0 nghĩa là chưa qua màn Thủ thành nào. */
  bestStage: number;
  /** Đợt cao nhất ở chế độ Tử thủ đã gỡ (bản 0.12.0 thay bằng Thú triều). Chỉ giữ lại trong bản lưu. */
  bestEndlessWave?: number;
  /** Pháo đài Công Thành Chiến cao nhất đã đạp đổ (0..15). */
  bestSiegeStage?: number;
  /** Pháo đài cao nhất đã đạp đổ ở mặt trận từng nền văn minh (0..5), khoá là CivId. */
  civSiege?: Record<string, number>;
  /** Bố phòng công sự của thành mình (config/fort.ts). Thiếu nghĩa là chưa bày, lúc vào trận dùng bộ dựng sẵn. */
  fort?: FortPiece[];
  /** Đánh làng, Giữ làng và Thú triều (config/assault.ts, hold.ts, tide.ts). Bản lưu cũ thiếu mục này thì coi như chưa đánh làng nào. */
  assault?: AssaultSave;
}

/** Tiến độ Đánh làng, Giữ làng và Thú triều. Khoá của `stars` và `taken` là số thứ tự làng ('1'..'25'). */
export interface AssaultSave {
  /** Số sao cao nhất từng đạt ở làng đó (1..3). */
  stars: Record<string, number>;
  /** Phần của cải đã cướp (0..1). Làng bị cướp sạch vẫn còn một ít cho những lần sau. */
  taken: Record<string, number>;
  /** Đội quân tự xếp: TroopId → số lính. Trống nghĩa là dùng đội xếp sẵn. */
  army: Record<string, number>;
  /** Bố trí quân giữ làng tự xếp. Thiếu nghĩa là dùng cách xếp sẵn. */
  guard?: GuardSave;
  /** Màn Giữ làng cao nhất đã qua. Thiếu nghĩa là chưa qua màn nào. Không dính tới `bestStage` của Thủ thành. */
  hold?: number;
  /** Số đợt Thú triều nhiều nhất đã quét sạch trong một trận. Thiếu nghĩa là chưa quét sạch đợt nào. */
  tide?: number;
}

/** Ai đứng gác ở ô nào của làng (toạ độ ô lưới, chia tới nửa ô). Máy chủ Đấu người chơi cũng đọc phần này. */
export interface GuardSave {
  heroes: { id: string; x: number; y: number }[];
  /** `id` là TroopId. */
  troops: { id: string; x: number; y: number }[];
}

/** Ô đất đang giữ. Mốc thời gian tuyệt đối (ms) để sản xuất chạy cả khi đóng trang. */
export interface HeldTile {
  since: number;
  lastCollect: number;
}

/** Phản công đang chờ: một ô biên bị tấn công, phải giữ trước `expiresAt`. */
export interface RaidState {
  tileId: string;
  /** Phe tấn công (phe giữ ô kề chưa chiếm). Bước sau dùng để chọn quân địch. */
  from: FactionId;
  startedAt: number;
  expiresAt: number;
}

/** Viễn chinh lãnh thổ: ô đã chiếm và phản công. Cấu trúc bản đồ sinh bằng code (config/territory.ts), không lưu. */
export interface TerritorySave {
  held: Record<string, HeldTile>;
  raid: RaidState | null;
  /** Mốc sớm nhất cho phản công kế tiếp (0: chưa đặt). */
  nextRaidAt: number;
  /** Số phản công đã sinh, dùng làm hạt giống nên kết quả xác định. */
  raidSeq: number;
  /** Ô mất gần nhất, để báo cho người chơi lần mở game sau. */
  lastLoss: { tileId: string; at: number } | null;
}

/** Tiến độ nhiệm vụ hằng ngày trong bản lưu để đồng bộ đám mây giữa các thiết bị. */
export interface DailyQuestsSave {
  date: string;
  learn: number;
  build: number;
  win: number;
}

/** Giếng Ước: mảnh tướng chưa đủ để mở, tướng mở từ giếng (giữ được dù khác phe), lượt quay trong ngày. */
export interface GachaSave {
  /** Mảnh của tướng chưa sở hữu. Tướng đã có thì mảnh đổi ngay thành XP. */
  shards: Record<string, number>;
  /** Tướng mở bằng mảnh. Các tướng này được giữ dù khác nền văn minh của tài khoản. */
  unlocked: string[];
  /** Ngày (YYYY-MM-DD) đã dùng lượt miễn phí. */
  freeDate: string;
  /** Ngày của bộ đếm `spinsToday`. */
  spinDate: string;
  spinsToday: number;
  /** Tổng số lượt đã quay. */
  total: number;
  /** Số lượt đã quay kể từ lần ra Huyền thoại gần nhất (bảo hiểm). */
  sinceLegendary: number;
  /** Bảo hiểm riêng của Rương Vàng: số lượt Rương Vàng kể từ lần ra Huyền thoại (Megumi) gần nhất. */
  goldSinceLegendary: number;
  /** Bảo hiểm Thần thoại: số lượt Rương Vàng kể từ lần ra Dương Tiễn gần nhất. */
  goldSinceMythic: number;
}

/** Trang bị đặc biệt: món đã có (mã → số sao), món gắn cho từng tướng (mã tướng → mã món), bảo hiểm Huyền thoại của Bảo Khố. */
export interface EquipmentSave {
  owned: Record<string, number>;
  gear: Record<string, string>;
  total: number;
  sinceLegendary: number;
}

/** Lượt săn La Hầu: `base` là số câu đúng lúc bắt đầu đếm, `used` là số lượt đã dùng. */
export interface HuntPassSave {
  base: number;
  used: number;
}

export interface SaveData {
  version: 2;
  /** Số ô mỗi cạnh của lưới mà toạ độ trong bản này tính theo. Thiếu là lưới 44 ô cũ (systems/widerVillage.ts). */
  grid?: number;
  createdAt: number;
  updatedAt: number;
  resources: Resources;
  buildings: BuildingInstance[];
  player: PlayerProfile;
  learning: LearningStats;
  /** Các lần nhận thưởng gần nhất, dùng để chống nhận trùng khi nối API. */
  rewardLog: RewardRecord[];
  /** Tướng (giai đoạn 3). Bản lưu cũ không có trường này sẽ nhận Kael miễn phí. */
  heroes: HeroesSave;
  army: ArmySave;
  /** Viễn chinh lãnh thổ. Bản lưu cũ không có trường này sẽ bắt đầu trống. */
  territory: TerritorySave;
  /** Tiến độ nhiệm vụ hằng ngày (đồng bộ qua D1). */
  dailyQuests?: DailyQuestsSave;
  /** Giếng Ước. Bản lưu cũ không có trường này sẽ bắt đầu trống. */
  gacha?: GachaSave;
  /** Lượt săn La Hầu (systems/huntPass.ts). Bản lưu cũ không có trường này sẽ đếm từ số câu đúng lúc mở. */
  huntPass?: HuntPassSave;
  /** Trang bị đặc biệt. Bản lưu cũ không có trường này sẽ bắt đầu trống. */
  equipment?: EquipmentSave;
  /** Đã xem hoặc bỏ qua trận mở đầu (config/prologue.ts). Bản lưu cũ không có trường này. */
  prologueSeen?: boolean;
  /** Sao Vượt ải: số thứ tự ải -> tổng các mốc đã đạt (config/campaignStars.ts). Bản lưu cũ không có trường này. */
  campaignStars?: Record<string, number>;
  /** Các mẫu bố cục làng người chơi đã cất (systems/layoutEditor.ts). Bản lưu cũ không có trường này. */
  layouts?: (LayoutSave | null)[];
  /**
   * Nền văn minh tài khoản đã chọn, cố định từ lúc chọn. Chỉ có tướng và lính của phe này.
   * null: chưa chọn (bản lưu cũ, chế độ nhà phát triển); khi đó có đủ tướng của mọi phe.
   */
  civ: CivId | null;
  /** Ghi lại nguồn dữ liệu: 'new' hoặc 'migrated-v1'. */
  origin: string;
}

/** Một mẫu bố cục làng: mã công trình -> ô đặt. */
export interface LayoutSave {
  at: number;
  pos: Record<string, [number, number]>;
}

export interface GridPoint {
  x: number;
  y: number;
}
