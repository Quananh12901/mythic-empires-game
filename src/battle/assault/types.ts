/** Kiểu dữ liệu của trận Đánh làng (AssaultSim và các module trong battle/assault). */
import type { BuildingRole, RaidArmy, RaidLoot } from '../../config/assault';
import type { HeroId } from '../../config/heroes';
import type { ShikigamiId } from '../../config/megumi';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import type { TowerDef, TowerId } from '../../config/towers';
import type { BuildingTypeId } from '../../core/types';
import type { ItemSpec } from '../../systems/itemSquad';
import type { VillagePlan } from '../../systems/villageGen';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { Pt, Rect } from './grid';

export type Loot = RaidLoot;

export interface AssaultConfig {
  plan: VillagePlan;
  /** Cấp tướng hợp với trận; tướng cao hơn hay thấp hơn mức này chỉ mạnh yếu hơn một phần. */
  heroRef: number;
  /** Quân mang theo: mã loại lính → số lính. */
  army: RaidArmy;
  troopLevels: readonly number[];
  /** Phần trăm sức mạnh lính cộng thêm từ Lò rèn. */
  troopPower?: number;
  /** Đội tướng, người đầu là tướng thống lĩnh. */
  squad: readonly TeamMemberSpec[];
  /** Lính giữ làng chạy ra từ Doanh trại. */
  garrison: { level: number; power?: number; kinds: readonly number[] };
  /** Tướng giữ làng. */
  keepers?: readonly TeamMemberSpec[];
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
  /** Doanh trại: số lính còn chờ bên trong và lúc thả người kế tiếp. */
  camp: number;
  campAt: number;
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
  /** Lính giữ làng: chỗ đứng gác. */
  home: Pt | null;
  /** Kẻ đang bị nhắm (lính, tướng); lính hồi máu thì là đồng đội đang được chữa. */
  foe: GuardFoe | null;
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
  | { type: 'garrison'; t: number; x: number; y: number; n: number }
  | { type: 'star'; t: number; stars: number }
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
}
