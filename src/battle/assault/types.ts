/** Kiểu dữ liệu của trận Đánh làng (AssaultSim và các module trong battle/assault). */
import type { BuildingRole, RaidArmy, RaidLoot } from '../../config/assault';
import type { BossId, BossSkillId } from '../../config/bosses';
import type { HeroId } from '../../config/heroes';
import type { ShikigamiId } from '../../config/megumi';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import type { TowerDef, TowerId } from '../../config/towers';
import type { BuildingTypeId } from '../../core/types';
import type { GuardPost, HeroPost } from '../../systems/garrison';
import type { ItemSpec } from '../../systems/itemSquad';
import type { VillagePlan } from '../../systems/villageGen';
import type { DefenseSide, DefenseUnit, GuardFoe } from '../defense/types';
import type { FieldSpec } from './field';
import type { Pt, Rect } from './grid';
import type { ReliefWave } from './relief';
import type { ZoneShape } from './tideTypes';

export type Loot = RaidLoot;

/** Một đợt địch đổ bộ ở màn Giữ làng. `angle`: hướng tới, tính từ tâm làng (radian, theo ô lưới). */
export interface RaidWave {
  angle: number;
  army: RaidArmy;
  heroes?: readonly TeamMemberSpec[];
}

export interface AssaultConfig {
  /** 'attack': người chơi đi đánh làng. 'hold': người chơi giữ làng mình, địch đổ bộ theo `waves`. */
  role?: 'attack' | 'hold';
  /** Sân săn La Hầu, chỉ hạ được boss mới thắng. */
  hunt?: true;
  plan: VillagePlan;
  /** Quân mang theo: mã loại lính → số lính. */
  army: RaidArmy;
  troopLevels: readonly number[];
  /** Phần trăm sức mạnh lính cộng thêm từ Lò rèn. */
  troopPower?: number;
  /** Đội tướng, người đầu là tướng thống lĩnh. */
  squad: readonly TeamMemberSpec[];
  /** Quân giữ làng và chỗ đứng của từng người. `levels`: cấp theo mã loại lính, thiếu thì dùng `level`. */
  garrison: { level: number; levels?: readonly number[]; power?: number; posts: readonly GuardPost[] };
  /** Tướng giữ làng của làng địch. */
  keepers?: readonly (TeamMemberSpec & { x?: number; y?: number })[];
  /** Nhân máu và sức đánh của tướng địch. */
  keeperPower?: number;
  /** Làng của người chơi: tướng giữ làng dùng đúng bộ chiêu thật (hóa rồng, thức thần, Lãnh Địa Mặt Trăng). */
  keeperFullKit?: boolean;
  /** Thức thần của Megumi khi Megumi giữ làng địch. Bỏ trống: chỉ có Ngọc Khuyển. */
  keeperShiki?: readonly ShikigamiId[];
  /** Giữ làng: chỗ đứng của các tướng trong đội. */
  posts?: readonly HeroPost[];
  waves?: readonly RaidWave[];
  waveLevel?: number;
  wavePower?: number;
  /** Thú triều (đi cùng role 'hold'): quái và boss tới từng đợt, không có đợt cuối. `seed` đổi hướng quái tới. */
  tide?: { seed: number; from?: number };
  /** Trận trực diện trên sân trống (đi cùng role 'hold'): quân hai bên đứng sẵn, vào trận là lao vào nhau. Xem field.ts. */
  field?: FieldSpec;
  /** Đánh làng máy: quân các làng bên kéo tới khi làng hết người giữ. Xem relief.ts. */
  relief?: readonly ReliefWave[];
  /**
   * Đấu người chơi và đánh thử làng mình: không ai có Khí thế, vì chủ làng vắng mặt không tự bấm Xung phong được. Làng cũng không
   * vỡ khi hết người giữ.
   */
  noCharge?: true;
  loot: Loot;
  seed?: number;
  autoSkill?: boolean;
  shikigami?: Partial<Record<ShikigamiId, boolean>>;
  items?: readonly ItemSpec[];
}

export interface TowerBrain {
  id: TowerId;
  def: TowerDef;
  dmg: number;
  next: number;
  /** Phát bắn gần nhất: lúc bắn và hướng ngắm (toạ độ sân), để vẽ nòng giật và tia lửa. */
  shotAt: number;
  aimX: number;
  aimY: number;
}

export interface RaidBuilding {
  /** Máu và trạng thái. x, y của đơn vị này là mép gần kẻ đang đánh nhất, không phải tâm công trình. */
  unit: DefenseUnit;
  type: BuildingTypeId;
  role: BuildingRole;
  level: number;
  rect: Rect;
  /** Tâm theo ô lưới. */
  cx: number;
  cy: number;
  /** Tâm theo toạ độ sân. */
  x: number;
  y: number;
  loot: Loot;
  tower: TowerBrain | null;
  gone: boolean;
}

export interface RaidWall {
  unit: DefenseUnit;
  rect: Rect;
  level: number;
  gone: boolean;
}

export interface RaidTrap {
  level: number;
  /** Tâm theo ô lưới và theo toạ độ sân. */
  cx: number;
  cy: number;
  x: number;
  y: number;
  /** Lúc sập (0: còn giấu). */
  fireAt: number;
  sprung: boolean;
}

/** Đạn đang bay từ tháp. */
export interface RaidShot {
  at: number;
  from: RaidBuilding;
  target: GuardFoe;
  /** Chỗ đã ngắm (ô), dùng cho đạn có bán kính nổ. */
  aim: Pt;
}

/** Việc một đơn vị đang làm. Toạ độ tính theo ô. */
export interface Mind {
  thinkAt: number;
  /** Số thứ tự công trình đang nhắm trong AssaultSim.buildings; -1 chưa có. */
  aim: number;
  /** Điểm đang đi thẳng tới. */
  way: Pt | null;
  /** Đoạn tường chắn đường (số thứ tự trong AssaultSim.walls); -1 không có. */
  wall: number;
  /** Người giữ làng: chỗ đứng gác. */
  home: Pt | null;
  /** Kẻ đang bị nhắm (lính, tướng); lính hồi máu thì là đồng đội đang được chữa. */
  foe: GuardFoe | null;
  /** Đang bị khiêu khích: bỏ công trình, chạy về phía tướng vừa gầm. */
  lured?: boolean;
  /** Viện binh: đuổi địch khắp nơi chứ không đứng gác quanh chỗ của mình. */
  hunts?: boolean;
  /** Điểm đòn đang nhắm tới (toạ độ sân), để vẽ đạn. */
  hitX: number;
  hitY: number;
}

export type RaidEvent =
  | { type: 'shot'; t: number; tower: TowerId; level: number; x: number; y: number; toX: number; toY: number; flightMs: number }
  | { type: 'land'; t: number; tower: TowerId; x: number; y: number; splash: number }
  | { type: 'trap'; t: number; x: number; y: number }
  | { type: 'blast'; t: number; x: number; y: number }
  | { type: 'wallDown'; t: number; index: number; x: number; y: number }
  | { type: 'down'; t: number; index: number; role: BuildingRole; x: number; y: number; size: number }
  /** `relief`: đợt viện binh của ngôi làng đang bị đánh. */
  | { type: 'waveSoon'; t: number; n: number; of: number; x: number; y: number; inMs: number; heroes: HeroId[]; relief?: true }
  | { type: 'wave'; t: number; n: number; of: number; x: number; y: number }
  | { type: 'captain'; t: number; heroId: HeroId; x: number; y: number }
  /** Làng vỡ: hết người giữ, hết viện binh. (x, y) là giữa làng. */
  | { type: 'rout'; t: number; x: number; y: number }
  /** Phe `side` vừa Xung phong; (x, y) là giữa đội hình. */
  | { type: 'charge'; t: number; side: DefenseSide; x: number; y: number }
  | { type: 'star'; t: number; stars: number }
  // ---- Thú triều
  | { type: 'tideSoon'; t: number; n: number; leg: string; bosses: BossId[]; points: Pt[]; inMs: number }
  | { type: 'tideWave'; t: number; n: number; points: Pt[] }
  /** Đợt `n` đã sạch. `rest`: vừa hạ boss, được nghỉ lâu hơn. */
  | { type: 'tideClear'; t: number; n: number; rest: boolean }
  | { type: 'mend'; t: number; x: number; y: number; amount: number }
  | { type: 'guardBack' | 'rise' | 'bossShow' | 'bossHide' | 'bossCall'; t: number; unit: number; x: number; y: number }
  | { type: 'venom'; t: number; x: number; y: number; amount: number }
  | { type: 'bossEnter' | 'bossDown'; t: number; unit: number; boss: BossId; x: number; y: number }
  | { type: 'bossPhase'; t: number; unit: number; boss: BossId; phase: number; x: number; y: number }
  | { type: 'bossMove'; t: number; unit: number; boss: BossId; move: BossSkillId; inMs: number }
  /** Một vùng vừa nổ; `tick` từ 1 trở lên là nhịp của vùng đọng. */
  | { type: 'bossStrike'; t: number; unit: number; boss: BossId; move: BossSkillId; tick: number; hits: number; zone: ZoneShape }
  | { type: 'pulled'; t: number; x: number; y: number; toX: number; toY: number }
  | { type: 'hero'; t: number; heroId: HeroId; state: 'enter' | 'down' | 'back'; x: number; y: number };

export interface RaidResult {
  stars: number;
  percent: number;
  townhall: boolean;
  loot: Loot;
  /** Phần của cải đã lấy so với tổng của cải mang ra trận (0..1). */
  lootShare: number;
  timeMs: number;
  /** Số lính đã thả và số lính đã mất. */
  used: number;
  lost: number;
  /** Thú triều: số đợt đã quét sạch, số quái và boss đã hạ. */
  tide?: { cleared: number; kills: number; bosses: number };
}
