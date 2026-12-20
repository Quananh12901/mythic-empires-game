import { MAHORAGA_FLURRY, MAHORAGA_FLURRY_MS } from './mahoragaFlurry';
import { MAX_TROOPS, SUMMON_COOLDOWN_MS, TROOP_DEFS, troopDef, troopStats, WEAKEN_ATK_MULT } from '../config/army';
import { ARENA_ECONOMY } from '../config/battleGold';
import { laneTroopCost } from '../config/lane';
import { MineCrew } from './mineCrew';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { enemyBuffFor, type EnemyBuff } from '../config/enemyBuff';
import { DIEPHAM_TUNING } from '../config/diepham';
import { HEROES, hasSkill, heroStats, heroTierOf, SKILL_TUNING, type HeroId } from '../config/heroes';
import { DEFAULT_SHIKIGAMI, MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_SKILLS, MEGUMI_TUNING, SHIKIGAMI, SHIKIGAMI_IDS, TAMING_BOSS, TAMING_BOSS_SCALE, type ShikigamiId } from '../config/megumi';
import {
  activeIds,
  adaptReduction,
  applyAdapt,
  canSummonShiki,
  createRoster,
  mahoragaRegen,
  recallShiki,
  shikiDied,
  slotStatus,
  storedHpFrac,
  summonShiki,
  totalityMult,
  type AdaptState,
  type ShikiRoster,
  type ShikiStatus,
} from '../systems/shikigami';
import { LUBU_TUNING } from '../config/lubu';
import {
  ALLY_SKILL_GAP_MS,
  canSubDragon,
  dragonMods,
  subKitFor,
  allyKitTargets,
  engageOffset,
  settleMoving,
  spreadHeroes,
  type AllyKitSkill,
  type AllyKitSlot,
} from '../config/allyKit';
import { computeTeamSynergy, type TeamMemberSpec, type TeamSynergySummary } from '../config/teamSynergy';
import { triSkillHero } from '../config/triSkillHeroes';
import { vanlongGrow, VANLONG_TUNING } from '../config/vanlong';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from '../config/wukong';
import { BASIC_DURATION, COMBO, type Hand, type HitKind } from '../heroes/combo';
import { absorbWard, adaptedDamage, applyMark, defFactor, exorciseDamageMult, FOE_COUNTERS, healFactor, isSilenced, rallyAspd, rallyDamage, type CounterMarks } from '../config/counters';
import type { ItemId } from '../config/equipment';
import { ItemSquad, type ItemHolder, type ItemSpec, type ItemStatus, type ItemUnitLike } from '../systems/itemSquad';
import { cloudFlight, cloudPlan, type CloudPlan } from '../heroes/wukongArt';
import { clipMs, FOREST_UNITS, forestIdOf, forestLook, impactMs, type ForestSkillDef, type ForestSkillId, type ForestUnitId } from '../config/forest';

/**
 * Mô phỏng trận PvE, không phụ thuộc Phaser và không đọc hay ghi bản lưu.
 *
 * - Đồng hồ mô phỏng tiến theo bước cố định STEP_MS. Khung hình chỉ báo thời gian thực trôi qua,
 *   nhân tốc độ x1 hoặc x2. Khi tụt khung hình, các bước còn thiếu được chạy bù (tối đa MAX_FRAME_MS
 *   mỗi khung) nên sát thương và thời điểm sự kiện không đổi.
 * - Mọi đòn đánh là một sự kiện hẹn giờ trong hàng đợi, gắn mã hành động. Đổi hành động giữa chừng
 *   (tuyệt kỹ, Long Hóa) huỷ mọi sự kiện còn lại của hành động cũ, nên không có đòn nào bị tính hai lần.
 * - Kết thúc trận xoá sạch hàng đợi và hoàn nguyên Long Hóa.
 * - Mỗi tướng một bộ hành động: Kael (đấm, Bách Liệt Quyền, Long Hóa) và Tôn Ngộ Không (gậy, Cân Đẩu Vân,
 *   Thất Thập Nhị Biến, phân thân). Phân thân là đơn vị cùng phe, không bị nhắm tới, tự biến mất khi hết giờ.
 */

/** Bộ chiêu của một tướng dùng 3 kỹ năng bấm. */
interface TriSkillKit {
  /** Mã 3 kỹ năng bấm, theo thứ tự phím 1, 2, 3. */
  ids: [string, string, string];
  /** Năng lượng chiêu 3 trừ một lần. */
  skill3Cost: number;
  basic(h: Unit, target: Unit): void;
  skill1(): void;
  skill2(): void;
  skill3(): void;
}

/** Mã kỹ năng dùng khi tướng không thuộc nhóm 3 chiêu (giữ như trước: bộ của Chú Cuội). */
const TRI_FALLBACK = { ids: ['nguyetanh', 'tramcanhda', 'caydalentrang'] as [string, string, string] };

export const STEP_MS = 10;
export const MAX_FRAME_MS = 250;
export const ARENA = { width: 1200, height: 640, floorTop: 330, floorBottom: 600, dropMaxX: 480 };

export type Team = 'hero' | 'enemy';
export type ActionKind =
  | 'basic'
  | 'combo'
  | 'ultimate'
  | 'transform'
  | 'enemyPunch'
  | 'staff'
  | 'cloud'
  | 'spin'
  | 'clone'
  | 'havoc'
  | 'enemySkill'
  | 'spawn'
  | 'lubuBasic'
  | 'lubuSkill1'
  | 'lubuSkill2'
  | 'lubuSkill3'
  | 'chucuoiBasic'
  | 'chucuoiSkill1'
  | 'chucuoiSkill2'
  | 'chucuoiSkill3'
  | 'diephamBasic'
  | 'diephamSkill1'
  | 'diephamSkill2'
  | 'diephamSkill3'
  | 'diephamStomp'
  | 'diephamFists'
  | 'diephamRevert'
  | 'vanlongBasic'
  | 'vanlongSkill1'
  | 'vanlongSkill2'
  | 'vanlongSkill3'
  | 'megumiBasic'
  | 'megumiSkill1'
  | 'megumiSkill2'
  | 'megumiSkill3'
  | 'megumiChannel'
  | 'shikiSpawn'
  | 'shikiAttack'
  | 'shikiSpecial'
  | 'shikiPunch'
  /** Ba chiêu của Mahoraga, mỗi chiêu một hoạt ảnh riêng: lao húc, nhảy dậm đất, gồng bánh xe rồi đấm. */
  | 'mahoRush'
  | 'mahoSlam'
  | 'mahoJudge'
  | 'shikiFlurry'
  | 'dragonRampage'
  | 'dragonGodFist';
/** Loại đòn của Ngộ Không. */
export type WukongHitKind = 'staff' | 'cloud' | 'spin' | 'slam' | 'havoc';
/** Loại đòn của Lữ Bố và Chú Cuội. */
export type SheetHeroHitKind =
  | 'lubuBasic'
  | 'lubuSkill1'
  | 'lubuSkill2'
  | 'lubuBurn'
  | 'lubuSkill3'
  | 'chucuoiBasic'
  | 'chucuoiSkill1'
  | 'chucuoiSkill2'
  | 'chucuoiSkill3'
  | 'moonDot'
  | 'diephamBasic'
  | 'diephamHeavy'
  | 'diephamSkill1'
  | 'diephamSkill2'
  | 'diephamFinal'
  | 'diephamSkill3'
  | 'diephamSplash'
  | 'diephamStomp'
  | 'diephamFist'
  | 'vanlongBasic'
  | 'vanlongVortex'
  | 'vanlongBolt'
  | 'vanlongStorm'
  | 'megumiOrb'
  | 'shikiBite'
  | 'shikiBleed'
  | 'shikiBolt'
  | 'shikiStomp'
  | 'shikiHit'
  | 'shikiTongue'
  | 'shikiWave'
  | 'shikiWater'
  | 'mahoragaPunch'
  | 'mahoragaFlurry'
  | 'mahoragaRush'
  | 'mahoragaSlam'
  | 'mahoragaJudgement';
/** Hiệu ứng chiêu của thức thần (để cảnh vẽ). */
export type ShikiFxKind = 'howl' | 'tongue' | 'wave' | 'chain' | 'stomp' | 'water' | 'heal' | 'rush' | 'slam' | 'judgement' | 'charge';
/** Loại đòn dạng rồng của Kael: đấm móc, loạn vũ, phản đòn Tá Lực, Long Thần Nhất Quyền và sóng quyền của nó. */
export type DragonHitKind = 'dragonUpper' | 'dragonRampage' | 'dragonCounter' | 'dragonGodFist' | 'dragonGodWave';
export type AnyHitKind = HitKind | 'enemy' | 'ultimate' | 'item' | WukongHitKind | SheetHeroHitKind | DragonHitKind;
/** Các nhịp hiển thị của chiêu dạng rồng. */
export type DragonFxKind = 'godStill' | 'godEyes' | 'godDash' | 'godFreeze' | 'godBurst' | 'godKill' | 'frenzyOn' | 'frenzyOff';

export interface CloudMove {
  plan: CloudPlan;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface DashMove {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startOffset: number;
  endOffset: number;
  /** Lùi lấy đà bao nhiêu px (ngược hướng lao) trước startOffset rồi mới lao tới. */
  windBack?: number;
}

export interface UnitAction {
  kind: ActionKind;
  start: number;
  end: number;
  token: number;
  targetId?: number;
  hand?: Hand;
  /** Cân Đẩu Vân: quãng bay. */
  cloud?: CloudMove;
  /** Đột kích / lướt / nhảy giáng đòn của Lữ Bố & Chú Cuội. */
  dash?: DashMove;
  /** Kỹ năng của boss đang tung. */
  skill?: ForestSkillId;
  /** Cú đánh thường dạng rồng là cú đấm móc (Bá Long Trảo Quyền). */
  variant?: 'upper';
}

export interface Unit extends CounterMarks {
  id: number;
  team: Team;
  name: string;
  /** Kiểu hiển thị: 'kael' hoặc kiểu đối thủ. */
  look: string;
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  range: number;
  moveSpeed: number;
  attackInterval: number;
  /** Cỡ hiển thị (1 bình thường, 1.8 khi Long Hóa). */
  scale: number;
  alive: boolean;
  moving: boolean;
  /** Mốc bắt đầu di chuyển hoặc đứng yên gần nhất, dùng cho nhịp chạy. */
  moveSince: number;
  action: UnitAction | null;
  nextAttack: number;
  hurtAt: number;
  // chỉ tướng
  level: number;
  energy: number;
  shield: number;
  shieldUntil: number;
  passiveStacks: number;
  /** Lữ Bố, nội tại Sát Thần Chiến Ý: số tầng công cộng dồn từ lần hạ địch. */
  killStacks: number;
  /** Chú Cuội: đòn đánh thường đầu tiên trước mốc này (sau Nguyệt Ảnh Lướt) mạnh hơn. */
  empoweredUntil: number;
  /** Diệp Phàm: còn được lướt Hành Tự Bí lần hai trước mốc này; `dashCdEnd` là lúc hồi chiêu đầy đủ kết thúc. */
  dashRecastUntil: number;
  dashCdEnd: number;
  /** Long Hóa đang bật. Là công tắc nên không có hạn giờ, chỉ tắt khi bấm lại hoặc trận kết thúc. */
  dragon: boolean;
  nextHand: Hand;
  /** dragon: lúc được bấm Long Hóa lần tiếp theo (bật hoặc tắt). */
  cooldowns: {
    combo: number;
    shield: number;
    ultimate: number;
    cloud: number;
    spin: number;
    dragon: number;
    skill1: number;
    skill2: number;
  };
  dealt: number;
  hitsLanded: number;
  /** Phân thân: mã của bản thể. */
  ownerId: number | null;
  /** Không bị nhắm tới (phân thân). */
  untargetable: boolean;
  /** Phân thân biến mất lúc này. */
  expireAt: number;
  /** Né mọi đòn trong khoảng này (Thất Thập Nhị Biến, Đại Náo Thiên Cung, nhảy giáng thế, thăng thiên). */
  dodgeFrom: number;
  dodgeUntil: number;
  /** Bị trói chân tới lúc này (Địa Căn Trói Buộc): vẫn đánh được nhưng không di chuyển. */
  rootedUntil: number;
  /** Bị choáng tới lúc này (Ma Thần Giáng Thế): không di chuyển và không ra đòn. */
  stunnedUntil: number;
  /** Đang bị thiêu đốt tới lúc này (Bá Vương Trảm). */
  burnUntil: number;
  /** Đang ướt tới lúc này (Thần Long Chi Uy của Vân Long): sét đánh trúng mạnh hơn. */
  wetUntil: number;
  /** Vân Long: số tầng sấm trong ngọc rồng (Long Châu Lôi Kích). */
  pearl: number;
  /** Đang bị làm chậm tới lúc này (Trảm Cành Đa). */
  slowedUntil: number;
  /** Tăng tốc độ di chuyển tới lúc này (Nguyệt Ảnh Lướt). */
  hasteUntil: number;
  /** Đếm đòn đánh thường (Hơi Thở Cây Đa, chuỗi 3 đấm của Diệp Phàm). */
  basicSwings: number;
  /** Diệp Phàm: dạng Hoang Cổ Thánh Thể Hiển Hóa còn tới lúc này. */
  /** Diệp Phàm đang ở dạng Thánh Thể (công tắc, không có hạn giờ). */
  saint: boolean;
  /** Diệp Phàm: đã dùng Kim Huyết Bất Diệt trong trận này. */
  reviveUsed: boolean;
  /** Kỹ năng boss: mốc dùng lại được của từng kỹ năng, và mốc sớm nhất cho kỹ năng kế tiếp. */
  skillReady: Record<string, number>;
  nextSkill: number;
  /** Dã Long Huyết: đang Cuồng Bạo (rồng, máu dưới ngưỡng). */
  frenzy: boolean;
  /** Lính địch (Viễn chinh): mã loại lính trong TROOP_DEFS. null với mọi đơn vị khác. */
  troopKind: number | null;
  /** Thức thần của Megumi (hoặc boss Ải Thu Phục): mã thức thần. null với mọi đơn vị khác. */
  shiki: ShikigamiId | null;
  /** Thích Nghi (Mahoraga): số lần mỗi chiêu đã trúng. */
  adapt: AdaptState | null;
  /** Chảy máu (Ngọc Khuyển): tới lúc này, nhịp kế tiếp, đơn vị gây ra. */
  bleedUntil: number;
  bleedNext: number;
  bleedBy: number;
  /** Đánh nhanh hơn tới lúc này (Hiệu Lệnh Bóng, tiếng tru của Ngọc Khuyển). */
  buffUntil: number;
  /** Trấn Bóng của Megumi: thức thần được cường hóa tới mốc này. */
  empowerUntil: number;
}

export type BattleEvent =
  | { type: 'hit'; t: number; attacker: number; target: number; damage: number; absorbed: number; heal: number; kind: AnyHitKind; hand?: Hand; index?: number; killed: boolean; crit?: boolean }
  | { type: 'dodge'; t: number; unit: number; attacker: number; parry?: boolean }
  /** Nhịp hiển thị chiêu dạng rồng của Kael. `toX/toY`: điểm đến (lướt) hoặc cuối sóng quyền. */
  | { type: 'dragonFx'; t: number; unit: number; fx: DragonFxKind; x: number; y: number; toX: number; toY: number; facing: 1 | -1; targetId?: number }
  /** Huyết Mạch Long Đế vừa đủ tầng (Long Huyết bùng phát). */
  | { type: 'bloodline'; t: number; unit: number }
  | { type: 'clone'; t: number; unit: number; owner: number; on: boolean }
  | { type: 'whiff'; t: number; attacker: number; kind: HitKind; index?: number }
  | { type: 'action'; t: number; unit: number; action: ActionKind; hand?: Hand }
  | { type: 'cancel'; t: number; unit: number; action: ActionKind; dropped: number }
  | { type: 'shield'; t: number; unit: number; amount: number; on: boolean }
  | { type: 'transform'; t: number; unit: number; on: boolean }
  | { type: 'heroSkill'; t: number; unit: number; heroId: HeroId; slot: 1 | 2 | 3 | 4; x: number; y: number; toX: number; toY: number; facing: 1 | -1 }
  /** `unit`: tướng tạo lãnh địa (thiếu ở bản cũ thì là tướng người chơi). */
  | { type: 'moonDomain'; t: number; on: boolean; duration: number; unit?: number }
  | { type: 'heroHeal'; t: number; unit: number; amount: number }
  /** Diệp Phàm bật hoặc tắt dạng Thánh Thể (công tắc như Long Hóa). */
  | { type: 'saint'; t: number; unit: number; on: boolean }
  /** Chiêu dạng Thánh Thể của Diệp Phàm: sóng đấm, hố vàng, nắm đấm vàng rơi. */
  | { type: 'saintFx'; t: number; unit: number; fx: 'wave' | 'leap' | 'crater' | 'call' | 'fist'; x: number; y: number; toX: number; facing: 1 | -1; delay: number }
  /** Kim Huyết Bất Diệt: tướng gục rồi đứng dậy. */
  | { type: 'revive'; t: number; unit: number; hp: number }
  | { type: 'death'; t: number; unit: number }
  /** Thức thần ra sân (`on`) hoặc rời sân không chết (thu về, nhường ô). */
  | { type: 'shiki'; t: number; unit: number; owner: number; shiki: ShikigamiId; on: boolean }
  | { type: 'shikiFx'; t: number; unit: number; shiki: ShikigamiId; fx: ShikiFxKind; points: { x: number; y: number }[] }
  /** Cầu bóng của Megumi bay từ (x, y) tới (toX, toY) trong `travel` ms. */
  | { type: 'orb'; t: number; unit: number; x: number; y: number; toX: number; toY: number; travel: number }
  /** Kế Thừa: số tầng mới sau khi một thức thần ngã xuống. */
  | { type: 'totality'; t: number; unit: number; stacks: number }
  /** Người chơi bắt đầu (`on`) hoặc thôi điều khiển Mahoraga. */
  | { type: 'pilot'; t: number; unit: number; on: boolean }
  /** Thích Nghi: bánh xe Mahoraga xoay một nấc với chiêu `key`. */
  | { type: 'adapt'; t: number; unit: number; key: string; level: number }
  | { type: 'enemySkill'; t: number; unit: number; skill: ForestSkillId; targetId?: number }
  | { type: 'enemySkillHit'; t: number; unit: number; skill: ForestSkillId; points: { x: number; y: number }[]; tick: number }
  | { type: 'wave'; t: number; wave: number; total: number }
  /** Trang bị đặc biệt của tướng `owner` vừa dùng từ (x, y) lên các mục tiêu (sát thương, máu hồi hoặc khiên). */
  | { type: 'item'; t: number; item: ItemId; owner: HeroId; x: number; y: number; targets: { id: number; x: number; y: number; amount: number }[] }
  | { type: 'end'; t: number; result: BattleResult };

export interface BattleResult {
  outcome: 'victory' | 'defeat' | 'timeout' | 'aborted';
  time: number;
  damage: number;
  hits: number;
  maxComboHits: number;
  enemiesDefeated: number;
}

export interface TroopUnit {
  id: number;
  kind: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /** Chỉ số riêng theo cấp lính, không lấy từ tướng. */
  level: number;
  atk: number;
  def: number;
  heal: number;
  born: number;
  next: number;
  impact: number;
  actionStart: number;
  actionEnd: number;
  target: number;
  aimX: number;
  aimY: number;
  moving: boolean;
  facing: 1 | -1;
  hurtAt: number;
  blockAt: number;
}

export type TroopVisualEvent =
  | { type: 'summon'; t: number; troopId: number; kind: number; x: number; y: number }
  | { type: 'impact'; t: number; troopId: number; kind: number; fromX: number; fromY: number; x: number; y: number; facing: 1 | -1; hitPositions: { x: number; y: number }[] }
  | { type: 'heal'; t: number; troopId: number; fromX: number; fromY: number; x: number; y: number; amount: number }
  | { type: 'block'; t: number; troopId: number; kind: number; x: number; y: number; blocked: number; died: boolean }
  | { type: 'dissolve'; t: number; troopId: number; kind: number; x: number; y: number; facing: 1 | -1 };

/** Phó tướng (ô 2–5 đội hình) trực tiếp xuất chiến cùng Chủ tướng trong Đấu trường. */
export interface AllyHeroUnit extends CounterMarks {
  id: number;
  heroId: HeroId;
  level: number;
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  range: number;
  moveSpeed: number;
  attackInterval: number;
  alive: boolean;
  moving: boolean;
  actionKind: 'basic' | 'assist' | 'skill1' | 'skill2' | 'skill3' | 'transform' | null;
  actionStart: number;
  actionEnd: number;
  impact: number;
  nextAttack: number;
  /** Mốc sớm nhất được ra chiêu kế tiếp (khoảng nghỉ giữa hai chiêu). */
  nextAssist: number;
  /** Phó tướng tự đánh: hồi chiêu theo ô 1..3 và chiêu đang ra. Thiếu ở tướng địch chỉ để hiển thị. */
  skillCd?: number[];
  castSkill?: AllyKitSkill | null;
  /** Số nhịp còn lại của chiêu đánh nhiều nhịp đang ra. */
  hitsLeft?: number;
  /** Kael đang ở dạng rồng (Nguyên Thủy Long Hóa). */
  dragon?: boolean;
  targetId: number;
  hurtAt: number;
  deadAt: number;
  swings: number;
}

export type AllyVisualEvent =
  | { type: 'assist'; t: number; allyId: number; heroId: HeroId; x: number; y: number; toX: number; toY: number; facing: 1 | -1; targets: { x: number; y: number }[]; skillId?: string; slot?: AllyKitSlot }
  | { type: 'hit'; t: number; allyId: number; heroId: HeroId; fromX: number; fromY: number; x: number; y: number; damage: number; isAssist?: boolean }
  | { type: 'heal'; t: number; x: number; y: number; amount: number }
  /** Kael bắt đầu hóa rồng. */
  | { type: 'transform'; t: number; allyId: number; heroId: HeroId; x: number; y: number }
  /** Kael dạng rồng gạt được một đòn (Long Bộ Tá Lực). */
  | { type: 'parry'; t: number; allyId: number; x: number; y: number };

/** Megumi đang làm chủ thức thần: tướng trên sân hoặc Phó tướng. */
type ShikiOwner = Unit | AllyHeroUnit;

export interface EnemySpec {
  name: string;
  look: string;
  /** Quái chương rừng: lấy tầm đánh, tốc độ, nhịp đòn và kỹ năng từ config/forest. */
  forest?: ForestUnitId;
  hpMult: number;
  atkMult: number;
  x: number;
  y: number;
}

export interface BattleConfig {
  heroId: HeroId;
  level: number;
  drop: { x: number; y: number };
  enemies?: EnemySpec[];
  timeLimit?: number;
  seed?: number;
  /** Năng lượng ban đầu (thử nghiệm và trình xem). */
  startEnergy?: number;
  /** Chế độ dùng thử: mở mọi kỹ năng bất kể cấp, năng lượng hồi nhanh. Không ảnh hưởng tiến trình thật. */
  unlockAllSkills?: boolean;
  /** Cấp của 8 loại lính theo mã kind. Thiếu thì coi là cấp 1. */
  troopLevels?: readonly number[];
  /** Phần trăm sức mạnh lính cộng thêm từ Lò rèn. */
  troopPower?: number;
  /**
   * Cấp đề xuất của đối thủ (Tháp thử thách). Khi có, máu và sức đánh quái tính từ chỉ số của chính tướng ở cấp này,
   * nên tướng người chơi cấp cao hơn thì thắng dễ hơn. Khi thiếu, quái quy theo tướng người chơi (Luyện tập).
   */
  enemyLevel?: number;
  /** Lính của phe địch (Viễn chinh lãnh thổ). Có thì không thêm đối thủ tập luyện mặc định. */
  enemyTroops?: { kind: number; level: number; x: number; y: number }[];
  /** Tướng của phe địch (Viễn chinh lãnh thổ): dùng đủ kỹ năng, AI tự tung chiêu. */
  enemyHero?: { heroId: HeroId; level: number; x: number; y: number; hpMult?: number; atkMult?: number };
  /**
   * Các đợt quân tiếp viện (Lãnh thổ): đợt sau ra khi quân của đợt trước đã gục hết, thắng khi hết mọi đợt.
   * Quái và lính địch ở đây cũng được tăng sức theo enemyBuffFor (config/enemyBuff).
   */
  waves?: { enemies?: EnemySpec[]; enemyTroops?: { kind: number; level: number; x: number; y: number }[] }[];
  /** Tự động tung kỹ năng chủ động và biến hình cho tướng người chơi. */
  autoSkill?: boolean;
  /**
   * Độ dao động sát thương (0,08 là ±8%) để số bật ra không giống hệt nhau. Trung bình không đổi. Mặc định 0:
   * kiểm thử và đo cân bằng cần số cố định.
   */
  damageSpread?: number;
  /**
   * Đối luyện: `enemyHero` là tướng của chính người chơi. Hai bên cùng luật: không tăng sức cho phe địch,
   * dùng chung bộ não tự đánh và cùng kho thức thần đã thu phục.
   */
  duel?: boolean;
  /** Các Phó tướng (ô 2–5 trong đội hình) xuất chiến trợ chiến và kích hoạt cộng hưởng đội hình. */
  allies?: readonly TeamMemberSpec[];
  /** Có mỏ vàng trong trận: thợ mỏ đào vàng, hạ địch được thưởng, lính chỉ mua bằng vàng này. */
  goldEconomy?: boolean;
  /** Thức thần Megumi người chơi đã thu phục. Thiếu thì chỉ có Ngọc Khuyển. */
  shikigami?: Partial<Record<ShikigamiId, boolean>>;
  /** Ải Thu Phục: đối thủ duy nhất là thức thần này (boss). */
  taming?: ShikigamiId;
  /** Trang bị đặc biệt của các tướng trong đội (config/equipment.ts). Đối luyện không dùng. */
  items?: readonly ItemSpec[];
}

/**
 * Chiêu đang chờ. `combo` là Bách Liệt Quyền / Cuồng Long Loạn Vũ của Kael: bấm thì giữ lệnh tới `comboUntil`,
 * ra đòn ngay khi Kael áp sát đối thủ (cần đứng trong tầm như đánh thường).
 */
type PendingSkills = {
  ultimate: boolean;
  transform: boolean;
  skill1: boolean;
  skill2: boolean;
  skill3: boolean;
  combo: boolean;
  comboUntil: number;
};
const noPending = (): PendingSkills => ({ ultimate: false, transform: false, skill1: false, skill2: false, skill3: false, combo: false, comboUntil: 0 });

/**
 * Trạng thái riêng của một tướng trong trận. Mã kỹ năng đọc `this.hero`, `this.heroId`… qua ngữ cảnh đang chạy,
 * nên cùng một đoạn mã phục vụ cả tướng người chơi lẫn tướng địch.
 */
interface HeroCtx {
  side: 'player' | 'foe';
  hero: Unit;
  heroId: HeroId;
  trial: boolean;
  pending: PendingSkills;
  comboHitsThisAction: number;
  moonDomainUntil: number;
}

/** Thời gian một trận Đối luyện: dài hơn trận thường vì hai tướng đều hồi máu được. */
export const DUEL_TIME_MS = 180_000;

/** Đối thủ tập luyện mặc định. Chỉ số tính theo tướng để trận luôn kéo dài khoảng nửa phút. */
export const TRAINING_ENEMIES: EnemySpec[] = [
  { name: 'Bóng võ sinh', look: 'shadow', hpMult: 15, atkMult: 0.17, x: 860, y: 420 },
  { name: 'Bóng võ sinh', look: 'shadow', hpMult: 15, atkMult: 0.17, x: 900, y: 540 },
  { name: 'Bóng giáo đầu', look: 'shadowBoss', hpMult: 24, atkMult: 0.22, x: 1040, y: 480 },
];

interface QueuedEvent {
  t: number;
  seq: number;
  token: number;
  fn: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ENEMY_PUNCH = { duration: 620, hitAt: 320, interval: 1250 };
/** Nhịp x1 nhanh hơn thời gian thực một chút cho trận gọn hơn; x2 vẫn là gấp đôi. */
export const X1_TEMPO = 1.15;
/** Chế độ dùng thử: năng lượng hồi nhanh gấp mấy lần. */
const TRIAL_ENERGY_MULT = 6;
/** Chỗ đứng đánh của đối thủ quanh mục tiêu (px). Hàng đầu ngang mục tiêu, hai chỗ lệch sâu ±24. */
const SLOT_DY = 24;
/** Hai thân rộng lồng vào nhau thì mỗi bước mô phỏng đẩy ra tối đa chừng này px. */
const WIDE_PUSH = 4;
/** Đối thủ được đánh khi lệch chiều sâu không quá chừng này (px). */
const ATTACK_DY = 34;
/** Tầm đánh của lính địch cận chiến và đánh xa (px sàn). */
const TROOP_MELEE_RANGE = 70;
const TROOP_RANGED_RANGE = 300;
/** AI tướng địch: tầm tung chiêu, năng lượng tối thiểu để Diệp Phàm biến Thánh Thể, ngưỡng máu Kael hóa rồng. */
const FOE_SKILL_RANGE = 260;
const FOE_SAINT_ENERGY = 70;
const FOE_DRAGON_HP = 0.6;
/**
 * Lính đỡ đòn (Khiên Hầu, Long Vệ…) kéo đối thủ thường trong bán kính này (khoảng cách sàn, chiều sâu nhân 2)
 * về phía mình khi nó đứng gần đối thủ hơn tướng. Boss không bị kéo.
 */
export const TAUNT_RADIUS = 230;

export interface ArenaSquadSlot {
  heroId: HeroId;
  level: number;
  hp: number;
  maxHp: number;
  energy: number;
  alive: boolean;
  active: boolean;
  x: number;
  y: number;
}

interface SavedArenaHeroState {
  energy: number;
  cooldowns: Unit['cooldowns'];
  passiveStacks: number;
  killStacks: number;
  pearl: number;
  dragon: boolean;
  saint: boolean;
  reviveUsed: boolean;
  shield: number;
  shieldUntil: number;
  moonDomainUntil: number;
  savedAt: number;
}

export class BattleSim {
  time = 0;
  speed: 1 | 2 | 3 = 1;
  autoSkill = false;
  readonly units: Unit[] = [];
  readonly allyHeroes: AllyHeroUnit[] = [];
  /** Trang bị đặc biệt của đội: Chủ tướng bấm để dùng, Phó tướng tự dùng. */
  private readonly itemSquad: ItemSquad;
  readonly squadOrder: TeamMemberSpec[] = [];
  readonly synergy: TeamSynergySummary;
  private allyQueue: AllyVisualEvent[] = [];
  private heroBank = new Map<HeroId, SavedArenaHeroState>();
  private moveVec = { x: 0, y: 0 };
  private moveOrder: { x: number; y: number } | null = null;
  private holdUntil = 0;
  private focusTargetId: number | null = null;
  /** Tướng người chơi. */
  readonly player: HeroCtx;
  /** Tướng địch (nếu có). */
  readonly foe: HeroCtx | null = null;
  /** Ngữ cảnh tướng đang chạy. Ngoài bước mô phỏng luôn là tướng người chơi. */
  private cur!: HeroCtx;
  ended = false;
  result: BattleResult | null = null;
  readonly log: BattleEvent[] = [];
  private queue: QueuedEvent[] = [];
  private seq = 0;
  private tokenSeq = 0;
  /** Số đợt tiếp viện đã ra (đợt đầu không tính) và đợt kế tiếp đang chờ ra. */
  private waveIdx = 0;
  private waveLaunching = false;
  private enemyRef: { atk: number; hp: number } = { atk: 0, hp: 0 };
  private enemyDefNorm = 1;
  /** Mức tăng sức quái của trận này, theo cấp đề xuất của màn (hoặc cấp tướng khi màn không có cấp đề xuất). */
  private enemyBuff: EnemyBuff = enemyBuffFor(null);
  private acc = 0;
  private listeners = new Set<(e: BattleEvent) => void>();
  private rand: () => number;
  private spreadRand: () => number;
  private maxComboHits = 0;
  /**
   * Long Thần Nhất Quyền: tới mốc này cả chiến trường đứng yên (đối thủ, lính hai phe), chỉ Kael cử động.
   * Đối thủ bị huỷ đòn đang dở nên không có cú nào trúng trong lúc dừng hình.
   */
  cinematicUntil = 0;
  /** Đơn vị duy nhất còn cử động trong lúc dừng hình. */
  cinematicBy = 0;
  readonly timeLimit: number;

  /** Tướng của ngữ cảnh đang chạy (bên ngoài bước mô phỏng: tướng người chơi). */
  get hero(): Unit {
    return this.cur.hero;
  }
  get heroId(): HeroId {
    return this.cur.heroId;
  }
  /** Chế độ dùng thử toàn bộ kỹ năng (chỉ tướng người chơi). */
  get trial(): boolean {
    return this.cur.trial;
  }
  private get pending(): PendingSkills {
    return this.cur.pending;
  }
  private set pending(p: PendingSkills) {
    this.cur.pending = p;
  }
  private get comboHitsThisAction(): number {
    return this.cur.comboHitsThisAction;
  }
  private set comboHitsThisAction(n: number) {
    this.cur.comboHitsThisAction = n;
    if (this.cur === this.player) this.maxComboHits = Math.max(this.maxComboHits, n);
  }
  /** Lãnh Địa Mặt Trăng (tuyệt kỹ Chú Cuội) của tướng đang chạy còn hiệu lực tới mốc này. */
  get moonDomainUntil(): number {
    return this.cur.moonDomainUntil;
  }
  set moonDomainUntil(t: number) {
    this.cur.moonDomainUntil = t;
  }

  /** Chạy `fn` trong ngữ cảnh một tướng rồi trả lại ngữ cảnh cũ. */
  private withCtx<T>(c: HeroCtx, fn: () => T): T {
    const prev = this.cur;
    this.cur = c;
    try {
      return fn();
    } finally {
      this.cur = prev;
    }
  }

  /** Chạy `fn` trong ngữ cảnh tướng một phe (AI và kiểm thử gọi `canSkill*`, `request*` cho tướng địch). */
  ctxRun<T>(side: 'player' | 'foe', fn: () => T): T {
    const c = side === 'foe' ? this.foe : this.player;
    if (!c) throw new Error('Không có tướng địch');
    return this.withCtx(c, fn);
  }

  private get ctxs(): HeroCtx[] {
    return this.foe ? [this.player, this.foe] : [this.player];
  }

  /** Tướng địch, nếu trận có. */
  get foeHero(): Unit | null {
    return this.foe?.hero ?? null;
  }

  /** Ngữ cảnh của tướng hoặc phân thân của tướng. null với quái và lính. */
  private ctxOf(u: Unit): HeroCtx | null {
    for (const c of this.ctxs) if (c.hero === u || (u.ownerId !== null && u.ownerId === c.hero.id)) return c;
    return null;
  }

  /** Ngữ cảnh mà `u` chính là tướng (không tính phân thân). */
  private heroCtx(u: Unit): HeroCtx | null {
    for (const c of this.ctxs) if (c.hero === u) return c;
    return null;
  }

  /** Tướng, phân thân hoặc thức thần có chủ (kể cả của Megumi phó tướng): phía được giữ chỗ khi hai thân chạm nhau. */
  private heroSide(u: Unit): boolean {
    return !!this.ctxOf(u) || (!!u.shiki && u.ownerId !== null);
  }

  /** Mã tướng của đơn vị (tướng hoặc phân thân), để vẽ và hiệu ứng. */
  heroIdOf(u: Unit): HeroId | null {
    return this.ctxOf(u)?.heroId ?? null;
  }

  private canAt(c: HeroCtx, level: number, skillId: string): boolean {
    return c.trial || hasSkill(c.heroId, level, skillId);
  }

  private domainOn(c: HeroCtx): boolean {
    return !this.ended && this.time < c.moonDomainUntil;
  }

  /** Lãnh Địa Mặt Trăng của phe mình đang phủ đơn vị này. */
  private allyDomain(u: Unit): boolean {
    return this.ctxs.some((c) => c.hero.team === u.team && this.domainOn(c));
  }

  /** Lãnh Địa Mặt Trăng của phe kia đang phủ đơn vị này. */
  private hostileDomain(u: Unit): boolean {
    return this.ctxs.some((c) => c.hero.team !== u.team && this.domainOn(c));
  }

  /** Vàng và thợ mỏ trong trận (null khi trận không có mỏ, như chế độ dùng thử). */
  readonly crew: MineCrew | null;

  constructor(readonly cfg: BattleConfig) {
    this.itemSquad = new ItemSquad(cfg.duel ? [] : (cfg.items ?? []), 0);
    this.crew = cfg.goldEconomy ? new MineCrew() : null;
    this.rand = mulberry32(cfg.seed ?? 7);
    // Nguồn ngẫu nhiên riêng: bật dao động không làm đổi nhịp đánh và tỉ lệ chí mạng của cùng một hạt giống.
    this.spreadRand = mulberry32((cfg.seed ?? 7) ^ 0x5bd1e995);
    this.timeLimit = cfg.timeLimit ?? (cfg.duel ? DUEL_TIME_MS : cfg.taming ? 150_000 : 90_000);
    this.autoSkill = !!cfg.autoSkill;
    const s = heroStats(cfg.heroId, cfg.level);
    const syn = computeTeamSynergy([{ heroId: cfg.heroId, level: cfg.level }, ...(cfg.allies ?? [])]);
    this.synergy = syn;
    const drop = clampDrop(cfg.drop);
    const playerHero = this.addUnit({
      team: 'hero',
      name: HEROES[cfg.heroId].name,
      look: cfg.heroId,
      x: drop.x,
      y: drop.y,
      hp: Math.round(s.hp * (1 + syn.hpBonusPct / 100)),
      atk: Math.round(s.atk * (1 + syn.atkBonusPct / 100)),
      def: Math.round(s.def * (1 + syn.defBonusPct / 100)),
      range: s.range,
      moveSpeed: s.moveSpeed,
      attackInterval: s.attackInterval,
      level: cfg.level,
    });
    this.player = {
      side: 'player',
      hero: playerHero,
      heroId: cfg.heroId,
      trial: !!cfg.unlockAllSkills,
      pending: noPending(),
      comboHitsThisAction: 0,
      moonDomainUntil: 0,
    };
    this.cur = this.player;
    const initEnergy = Math.min(SKILL_TUNING.energy.max, (cfg.startEnergy ?? 0) + syn.startEnergyBonus);
    this.hero.energy = initEnergy;
    this.squadOrder = [
      { heroId: cfg.heroId, level: Math.max(1, Math.floor(cfg.level)) },
      ...(cfg.allies ?? []).slice(0, 4).map((m) => ({ heroId: m.heroId, level: Math.max(1, Math.floor(m.level)) })),
    ];
    this.spawnAllyHeroes(drop, cfg.allies ?? []);
    this.hero.cooldowns.combo = SKILL_TUNING.bachliet.firstAt;
    this.hero.cooldowns.spin = WUKONG_TUNING.bienhoa.firstAt;
    for (const m of this.squadOrder) {
      if (!this.heroBank.has(m.heroId)) {
        this.heroBank.set(m.heroId, {
          energy: initEnergy,
          cooldowns: {
            combo: SKILL_TUNING.bachliet.firstAt,
            shield: 0,
            ultimate: 0,
            cloud: 0,
            spin: WUKONG_TUNING.bienhoa.firstAt,
            dragon: 0,
            skill1: 0,
            skill2: 0,
          },
          passiveStacks: 0,
          killStacks: 0,
          pearl: 0,
          dragon: false,
          saint: false,
          reviveUsed: false,
          shield: 0,
          shieldUntil: 0,
          moonDomainUntil: 0,
          savedAt: 0,
        });
      }
    }
    // Đòn của đối thủ quy về cùng tỉ lệ máu dù tướng cấp nào (bù phòng thủ tăng theo cấp).
    // Có cấp đề xuất thì quái cố định theo cấp đó, không đổi khi tướng người chơi lên cấp.
    // Ải Thu Phục: boss luôn tính theo Megumi, dù tướng dẫn đầu là ai.
    const ref = cfg.enemyLevel != null ? heroStats(cfg.taming ? 'megumi' : cfg.heroId, cfg.enemyLevel) : s;
    const defNorm = (100 + ref.def) / 130;
    const hasArmy = !!cfg.enemyTroops?.length || !!cfg.enemyHero;
    this.enemyRef = ref;
    this.enemyDefNorm = defNorm;
    this.enemyBuff = cfg.duel ? { hpMult: 1, atkMult: 1 } : enemyBuffFor(cfg.enemyLevel ?? cfg.level);
    // Quái và quân địch thật được tăng sức theo enemyBuffFor(cấp trận); bù nhìn luyện tập giữ nguyên.
    if (cfg.taming) this.spawnTamingBoss(cfg.taming);
    else this.spawnEnemySpecs(cfg.enemies ?? (hasArmy ? [] : TRAINING_ENEMIES), cfg.enemies ? this.enemyBuff : { hpMult: 1, atkMult: 1 });
    if (cfg.enemyHero) this.foe = this.addFoeHero(cfg.enemyHero);
    for (const t of cfg.enemyTroops ?? []) this.addEnemyTroop(t.kind, t.level, t.x, t.y);
    this.schedule(this.timeLimit, 0, () => this.finish('timeout'));
  }

  /** Ải Thu Phục: một thức thần làm boss, sức mạnh tính theo tướng ở cấp đề xuất của ải. */
  private spawnTamingBoss(id: ShikigamiId): void {
    const d = SHIKIGAMI[id];
    const b = TAMING_BOSS[id];
    const ref = this.enemyRef;
    const u = this.addUnit({
      team: 'enemy',
      name: d.name,
      look: `shiki:${id}`,
      x: 900,
      y: 470,
      hp: Math.round(ref.hp * b.hpMult),
      atk: Math.round(ref.atk * b.atkMult * this.enemyDefNorm * 10) / 10,
      def: d.def + Math.round((this.cfg.enemyLevel ?? this.cfg.level) * 0.3),
      range: d.range,
      moveSpeed: d.moveSpeed,
      attackInterval: d.attackInterval,
      level: this.cfg.enemyLevel ?? this.cfg.level,
    });
    u.shiki = id;
    u.facing = -1;
    if (id === 'mahoraga') u.adapt = new Map();
    u.nextAttack = 900;
    u.skillReady.special = d.specialEveryMs * 0.6;
    this.beginAction(u, 'shikiSpawn', 600);
  }

  /** Đưa một nhóm quái / đối thủ lên sân (đợt đầu và các đợt tiếp viện). */
  private spawnEnemySpecs(list: readonly EnemySpec[], buff: { hpMult: number; atkMult: number }): void {
    const cfg = this.cfg;
    for (const e of list) {
      const fd = e.forest ? FOREST_UNITS[e.forest] : null;
      const u = this.addUnit({
        team: 'enemy',
        name: e.name,
        look: fd ? forestLook(fd.id) : e.look,
        x: e.x,
        y: e.y,
        hp: Math.round(this.enemyRef.atk * e.hpMult * buff.hpMult),
        atk: Math.round(this.enemyRef.atk * e.atkMult * buff.atkMult * this.enemyDefNorm * 10) / 10,
        def: 10,
        range: fd?.range ?? (e.look === 'shadowBoss' ? 80 : 68),
        moveSpeed: fd?.moveSpeed ?? (e.look === 'shadowBoss' ? 95 : 115),
        attackInterval: fd?.attackInterval ?? ENEMY_PUNCH.interval,
        level: cfg.level,
      });
      if (fd) {
        // Quái rừng xuất hiện bằng động tác riêng, đứng yên tới khi xong.
        this.beginAction(u, 'spawn', clipMs(fd.clips.spawn));
        u.nextSkill = 2600 + this.rand() * 800;
        for (const sk of fd.skills) u.skillReady[sk.id] = sk.belowHp ? 0 : 1500 + this.rand() * 2000;
      }
    }
  }

  /** Quân của đợt này gục hết: ra đợt tiếp viện kế tiếp, hoặc thắng nếu đã hết đợt. */
  private nextWaveOrWin(): void {
    const waves = this.cfg.waves ?? [];
    if (this.waveIdx >= waves.length) {
      this.finish('victory');
      return;
    }
    if (this.waveLaunching) return;
    this.waveLaunching = true;
    const w = waves[this.waveIdx];
    this.schedule(this.time + 1500, ++this.tokenSeq, () => {
      if (this.ended) return;
      this.waveIdx++;
      this.waveLaunching = false;
      this.spawnEnemySpecs(w.enemies ?? [], this.enemyBuff);
      for (const t of w.enemyTroops ?? []) this.addEnemyTroop(t.kind, t.level, t.x, t.y);
      this.emit({ type: 'wave', t: this.time, wave: this.waveIdx + 1, total: waves.length + 1 });
      if (!this.enemies().some((e) => e.alive && e.ownerId === null)) this.nextWaveOrWin();
    });
  }

  /** Đợt đang đánh (tính từ 1) và tổng số đợt của trận. */
  get waveInfo(): { wave: number; total: number } {
    return { wave: this.waveIdx + 1, total: (this.cfg.waves?.length ?? 0) + 1 };
  }

  private addFoeHero(e: NonNullable<BattleConfig['enemyHero']>): HeroCtx {
    const st = heroStats(e.heroId, e.level);
    const u = this.addUnit({
      team: 'enemy',
      name: HEROES[e.heroId].name,
      look: e.heroId,
      x: Math.min(ARENA.width - 60, Math.max(60, e.x)),
      y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, e.y)),
      hp: Math.round(st.hp * (e.hpMult ?? 1) * this.enemyBuff.hpMult),
      atk: Math.round(st.atk * (e.atkMult ?? 1) * this.enemyBuff.atkMult * 10) / 10,
      def: st.def,
      range: st.range,
      moveSpeed: st.moveSpeed,
      attackInterval: st.attackInterval,
      level: e.level,
    });
    u.cooldowns.combo = SKILL_TUNING.bachliet.firstAt;
    u.cooldowns.spin = WUKONG_TUNING.bienhoa.firstAt;
    return { side: 'foe', hero: u, heroId: e.heroId, trial: false, pending: noPending(), comboHitsThisAction: 0, moonDomainUntil: 0 };
  }

  /** Lính địch: chỉ số theo cấp lính, tầm và nhịp đòn theo loại lính. */
  private addEnemyTroop(kind: number, level: number, x: number, y: number): Unit {
    const def = troopDef(kind);
    const st = troopStats(kind, level);
    const u = this.addUnit({
      team: 'enemy',
      name: def.name,
      look: `troop:${kind}`,
      x,
      y,
      hp: Math.round(st.hp * this.enemyBuff.hpMult),
      atk: Math.round(st.atk * this.enemyBuff.atkMult),
      def: st.def,
      range: def.melee ? TROOP_MELEE_RANGE : TROOP_RANGED_RANGE,
      moveSpeed: def.melee ? 112 : 100,
      attackInterval: def.cooldownMs,
      level: st.level,
    });
    u.troopKind = kind;
    u.nextAttack = 500 + (this.units.length % 3) * 150;
    return u;
  }

  // ------------------------------------------------------------ vòng lặp

  on(fn: (e: BattleEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setSpeed(speed: 1 | 2 | 3): void {
    this.speed = speed === 3 ? 3 : speed === 2 ? 2 : 1;
  }

  setAutoSkill(on: boolean): void {
    this.autoSkill = on;
  }

  /** Gọi mỗi khung hình với thời gian thực đã trôi (ms). */
  advance(realMs: number): void {
    if (this.ended) return;
    const tempo = this.speed === 3 ? 3 : this.speed === 2 ? 2 : X1_TEMPO;
    this.acc += Math.min(Math.max(0, realMs), MAX_FRAME_MS) * tempo;
    while (this.acc >= STEP_MS && !this.ended) {
      this.acc -= STEP_MS;
      this.stepTo(this.time + STEP_MS);
    }
  }

  /** Chạy thẳng `ms` mô phỏng (dùng cho kiểm thử). */
  run(ms: number): void {
    const target = this.time + ms;
    while (this.time + STEP_MS <= target && !this.ended) this.stepTo(this.time + STEP_MS);
  }

  private stepTo(target: number): void {
    while (this.queue.length && this.queue[0].t <= target && !this.ended) {
      const e = this.queue.shift()!;
      this.time = e.t;
      e.fn();
    }
    if (this.ended) return;
    this.time = target;
    this.tick(STEP_MS);
  }

  private schedule(at: number, token: number, fn: () => void): void {
    // Sự kiện hẹn giờ chạy lại trong ngữ cảnh tướng lúc hẹn (đòn của tướng địch vẫn là của tướng địch).
    const c = this.cur;
    const ev: QueuedEvent = { t: at, seq: this.seq++, token, fn: c === this.player ? fn : () => this.withCtx(c, fn) };
    let i = this.queue.length;
    while (i > 0 && (this.queue[i - 1].t > at || (this.queue[i - 1].t === at && this.queue[i - 1].seq > ev.seq))) i--;
    this.queue.splice(i, 0, ev);
  }

  private cancelToken(token: number): number {
    const before = this.queue.length;
    this.queue = this.queue.filter((e) => e.token !== token);
    return before - this.queue.length;
  }

  /** Số sự kiện còn chờ (kiểm thử). */
  pendingEvents(): number {
    return this.queue.length;
  }

  private emit(e: BattleEvent): void {
    this.log.push(e);
    if (!this.listeners.size) return;
    // Bên ngoài (giao diện, kiểm thử) luôn thấy `sim.hero` là tướng người chơi.
    if (this.cur === this.player) for (const fn of this.listeners) fn(e);
    else this.withCtx(this.player, () => {
      for (const fn of this.listeners) fn(e);
    });
  }

  // ------------------------------------------------------------ lệnh người chơi

  /** Tướng đã mở kỹ năng này chưa. Chế độ dùng thử mở tất cả. */
  private can(level: number, skillId: string): boolean {
    return this.trial || hasSkill(this.heroId, level, skillId);
  }

  /** Bộ kỹ năng của Tôn Ngộ Không. */
  get isWukong(): boolean {
    return this.heroId === 'wukong';
  }

  /** Tướng dùng bộ 3 kỹ năng bấm chủ động (Lữ Bố, Chú Cuội, Diệp Phàm, Vân Long). */
  get isTriSkillHero(): boolean {
    return this.triKit() !== null;
  }

  /**
   * Bộ chiêu của tướng dùng 3 kỹ năng bấm, gom một chỗ cho mỗi tướng.
   * Thêm tướng mới loại này: thêm một nhánh ở đây thay vì sửa từng chỗ gọi chiêu.
   * Trả về null với Kael và Ngộ Không (hai tướng này có bộ chiêu riêng).
   */
  private triKit(): TriSkillKit | null {
    const def = triSkillHero(this.heroId);
    if (!def) return null;
    switch (this.heroId) {
      case 'lubu':
        return {
          ids: def.ids,
          skill3Cost: def.skill3Cost,
          basic: (h, t) => this.startLubuBasic(h, t),
          skill1: () => this.startLubuSkill1(),
          skill2: () => this.startLubuSkill2(),
          skill3: () => this.startLubuSkill3(),
        };
      case 'vanlong':
        return {
          ids: def.ids,
          skill3Cost: def.skill3Cost,
          basic: (h, t) => this.startVanlongBasic(h, t),
          skill1: () => this.startVanlongSkill1(),
          skill2: () => this.startVanlongSkill2(),
          skill3: () => this.startVanlongSkill3(),
        };
      case 'megumi':
        return {
          ids: def.ids,
          skill3Cost: def.skill3Cost,
          basic: (h, t) => this.startMegumiBasic(h, t),
          skill1: () => this.startMegumiSkill1(),
          skill2: () => this.startMegumiSkill2(),
          skill3: () => this.startMegumiSkill3(),
        };
      case 'chucuoi':
        return {
          ids: def.ids,
          skill3Cost: def.skill3Cost,
          basic: (h, t) => this.startChucuoiBasic(h, t),
          skill1: () => this.startChucuoiSkill1(),
          skill2: () => this.startChucuoiSkill2(),
          skill3: () => this.startChucuoiSkill3(),
        };
      case 'diepham': {
        // Diệp Phàm không trừ năng lượng một lần mà tốn dần mỗi giây khi biến hình.
        const saint = this.isSaint();
        return {
          ids: saint && def.saintIds ? def.saintIds : def.ids,
          skill3Cost: def.skill3Cost,
          basic: (h, t) => this.startDiephamBasic(h, t),
          skill1: () => (saint ? this.startDiephamStomp() : this.startDiephamSkill1()),
          skill2: () => (saint ? this.startDiephamFists() : this.startDiephamSkill2()),
          skill3: () => (saint ? this.startDiephamRevert() : this.startDiephamSkill3()),
        };
      }
      default:
        return null;
    }
  }

  /** Vân Long: số tầng sấm đang có trong ngọc rồng. */
  pearlStacks(): number {
    return this.hero.pearl;
  }

  /** Diệp Phàm đang ở dạng Hoang Cổ Thánh Thể Hiển Hóa. */
  isSaint(u: Unit = this.hero): boolean {
    return !this.ended && u.alive && u.saint;
  }

  /** Mã 3 kỹ năng bấm của tướng dùng bộ 3 chiêu. */
  private triSkillIds(): [string, string, string] {
    return (this.triKit() ?? TRI_FALLBACK).ids;
  }

  private unlockText(skillId: string): string {
    const sk = HEROES[this.heroId].skills.find((k) => k.id === skillId);
    return `Mở ở cấp ${sk?.unlockLevel ?? '?'}`;
  }

  /** Lãnh Địa Mặt Trăng đang phủ chiến trường. */
  isMoonDomainActive(): boolean {
    return !this.ended && this.time < this.moonDomainUntil;
  }

  private busyWithHeroSkill(): boolean {
    const k = this.hero.action?.kind;
    return (
      k === 'lubuSkill1' ||
      k === 'lubuSkill2' ||
      k === 'lubuSkill3' ||
      k === 'chucuoiSkill1' ||
      k === 'chucuoiSkill2' ||
      k === 'chucuoiSkill3' ||
      k === 'diephamSkill1' ||
      k === 'diephamSkill2' ||
      k === 'diephamSkill3' ||
      k === 'diephamStomp' ||
      k === 'diephamFists' ||
      k === 'diephamRevert' ||
      k === 'vanlongSkill1' ||
      k === 'vanlongSkill2' ||
      k === 'vanlongSkill3' ||
      k === 'megumiSkill1' ||
      k === 'megumiSkill2' ||
      k === 'megumiSkill3'
    );
  }

  /** Kiểm tra Chiêu 1 của Lữ Bố (Xích Thố Đột Kích) hoặc Chú Cuội (Nguyệt Ảnh Lướt). */
  canSkill1(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (!this.isTriSkillHero) return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    const id = this.triSkillIds()[0];
    if (!this.can(h.level, id)) return { ok: false, reason: this.unlockText(id) };
    if (this.busyWithHeroSkill() || this.time < h.stunnedUntil) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.rootedUntil) return { ok: false, reason: 'Đang bị trói chân' };
    if (this.time < h.cooldowns.skill1) return { ok: false, reason: 'Đang hồi chiêu' };
    if (this.heroId === 'megumi') return this.canMegumiSkill(1);
    return { ok: true };
  }

  /** Kiểm tra Chiêu 2 của Lữ Bố (Bá Vương Trảm) hoặc Chú Cuội (Trảm Cành Đa). */
  canSkill2(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (!this.isTriSkillHero) return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    const id = this.triSkillIds()[1];
    if (!this.can(h.level, id)) return { ok: false, reason: this.unlockText(id) };
    if (this.busyWithHeroSkill() || this.time < h.stunnedUntil) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.skill2) return { ok: false, reason: 'Đang hồi chiêu' };
    if (this.heroId === 'megumi') return this.canMegumiSkill(2);
    return { ok: true };
  }

  /** Kiểm tra Chiêu 3 (Tuyệt kỹ) của Lữ Bố (Ma Thần Giáng Thế) hoặc Chú Cuội (Cây Đa Lên Trăng). */
  canSkill3(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (!this.isTriSkillHero) return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    const id = this.triSkillIds()[2];
    const cost = this.skill3Cost();
    if (!this.can(h.level, id)) return { ok: false, reason: this.unlockText(id) };
    const k = h.action?.kind;
    if (k === 'lubuSkill3' || k === 'chucuoiSkill3' || k === 'diephamSkill3' || k === 'diephamRevert' || k === 'vanlongSkill3' || k === 'megumiSkill3' || this.time < h.stunnedUntil) {
      return { ok: false, reason: 'Đang thi triển' };
    }
    // Diệp Phàm: phím 3 là công tắc, đang tung chiêu Thánh Thể thì chờ chiêu xong mới trở về.
    if (this.heroId === 'diepham' && (k === 'diephamStomp' || k === 'diephamFists')) return { ok: false, reason: 'Đang thi triển' };
    if (this.heroId === 'diepham' && !this.isSaint(h) && h.energy < DIEPHAM_TUNING.hienhoa.minEnergy) return { ok: false, reason: 'Hết năng lượng' };
    if (this.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    if (h.energy < cost) return { ok: false, reason: `Cần ${cost} năng lượng` };
    return { ok: true };
  }

  /** Năng lượng cần cho chiêu 3 (Diệp Phàm không trừ một lần mà tốn dần mỗi giây khi biến hình). */
  skill3Cost(): number {
    return this.triKit()?.skill3Cost ?? CHUCUOI_TUNING.caydalentrang.cost;
  }

  requestSkill1(): boolean {
    if (!this.canSkill1().ok) return false;
    this.pending.skill1 = true;
    return true;
  }

  requestSkill2(): boolean {
    if (!this.canSkill2().ok) return false;
    this.pending.skill2 = true;
    return true;
  }

  requestSkill3(): boolean {
    if (!this.canSkill3().ok) return false;
    this.pending.skill3 = true;
    return true;
  }

  /**
   * Bách Liệt Quyền (Kael), hoặc Cuồng Long Loạn Vũ khi đang là rồng. Phải bấm mới ra chiêu như các chiêu khác
   * (trước đây tự dùng khi hết hồi chiêu). Bấm khi chưa áp sát thì giữ lệnh `SKILL_TUNING.bachliet.queueMs` để chạy tới.
   */
  canCombo(): { ok: boolean; reason?: string } {
    if (this.isTriSkillHero || this.isWukong) return { ok: false };
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'bachliet')) return { ok: false, reason: this.unlockText('bachliet') };
    const k = h.action?.kind;
    if (k === 'combo' || k === 'dragonRampage') return { ok: false, reason: 'Đang đánh' };
    if (k === 'ultimate' || k === 'transform' || k === 'dragonGodFist') return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.combo) return { ok: false, reason: 'Đang hồi chiêu' };
    return { ok: true };
  }

  requestCombo(): boolean {
    if (!this.canCombo().ok) return false;
    this.pending.combo = true;
    this.pending.comboUntil = this.time + SKILL_TUNING.bachliet.queueMs;
    return true;
  }

  /** Đã bấm Bách Liệt Quyền và đang chờ áp sát đối thủ. */
  comboQueued(): boolean {
    return this.pending.combo;
  }

  /** Nút Thiên Long Phá Giới (Kael) hoặc Phân Thân Thuật (Ngộ Không). */
  canUltimate(): { ok: boolean; reason?: string } {
    if (this.isTriSkillHero) return this.canSkill3();
    if (this.isWukong) return this.canPhanThan();
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'thienlong')) return { ok: false, reason: this.unlockText('thienlong') };
    if (h.action?.kind === 'ultimate' || h.action?.kind === 'transform' || h.action?.kind === 'dragonGodFist') return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    // Dạng rồng: Long Thần Nhất Quyền thay Thiên Long Phá Giới, cần có đối thủ để lướt tới.
    const cost = h.dragon ? SKILL_TUNING.longthan.cost : SKILL_TUNING.thienlong.cost;
    if (h.energy < cost) return { ok: false, reason: `Cần ${cost} năng lượng` };
    if (h.dragon && !this.strongestFoe(h)) return { ok: false, reason: 'Không có đối thủ' };
    return { ok: true };
  }

  /**
   * Nút kỹ năng thứ hai: Long Hóa (Kael) hoặc Đại Náo Thiên Cung (Ngộ Không).
   * Long Hóa là công tắc: khi đang là rồng, bấm lần nữa để trở về hình người.
   */
  canTransform(): { ok: boolean; reason?: string } {
    if (this.isWukong) return this.canDaiNao();
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'longhoa')) return { ok: false, reason: this.unlockText('longhoa') };
    if (h.action?.kind === 'transform') return { ok: false, reason: 'Đang biến hình' };
    if (h.action?.kind === 'ultimate' || h.action?.kind === 'dragonGodFist') return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.dragon) return { ok: false, reason: 'Chờ một chút' };
    return { ok: true };
  }

  private canPhanThan(): { ok: boolean; reason?: string } {
    const h = this.hero;
    const t = WUKONG_TUNING.phanthan;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'phanthan')) return { ok: false, reason: this.unlockText('phanthan') };
    if (h.action?.kind === 'clone' || h.action?.kind === 'havoc') return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    if (h.energy < t.cost) return { ok: false, reason: `Cần ${t.cost} năng lượng` };
    return { ok: true };
  }

  private canDaiNao(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'dainao')) return { ok: false, reason: this.unlockText('dainao') };
    if (h.action?.kind === 'havoc') return { ok: false, reason: 'Đang thi triển' };
    if (h.energy < WUKONG_TUNING.dainao.cost) return { ok: false, reason: 'Cần đầy 100 năng lượng' };
    return { ok: true };
  }

  /** Số phân thân đang có mặt. */
  activeClones(): Unit[] {
    return this.units.filter((u) => u.ownerId !== null && u.alive);
  }

  /** Người chơi bấm tuyệt kỹ. Thực hiện ở bước mô phỏng kế tiếp. */
  requestUltimate(): boolean {
    if (this.isTriSkillHero) return this.requestSkill3();
    if (!this.canUltimate().ok) return false;
    this.pending.ultimate = true;
    return true;
  }

  requestTransform(): boolean {
    if (!this.canTransform().ok) return false;
    this.pending.transform = true;
    return true;
  }

  /** Người chơi rời trận giữa chừng. */
  abort(): void {
    this.finish('aborted');
  }

  // ------------------------------------------------------------ đơn vị

  private addUnit(p: { team: Team; name: string; look: string; x: number; y: number; hp: number; atk: number; def: number; range: number; moveSpeed: number; attackInterval: number; level: number }): Unit {
    const u: Unit = {
      id: this.units.length + 1,
      ...p,
      maxHp: p.hp,
      facing: p.team === 'hero' ? 1 : -1,
      scale: 1,
      alive: true,
      moving: false,
      moveSince: 0,
      action: null,
      nextAttack: 0,
      hurtAt: -1e9,
      energy: 0,
      shield: 0,
      shieldUntil: 0,
      passiveStacks: 0,
      killStacks: 0,
      empoweredUntil: 0,
      dashRecastUntil: 0,
      dashCdEnd: 0,
      dragon: false,
      nextHand: 'L',
      cooldowns: { combo: 0, shield: 0, ultimate: 0, cloud: 0, spin: 0, dragon: 0, skill1: 0, skill2: 0 },
      dealt: 0,
      hitsLanded: 0,
      ownerId: null,
      untargetable: false,
      expireAt: 0,
      dodgeFrom: 0,
      dodgeUntil: 0,
      rootedUntil: 0,
      stunnedUntil: 0,
      burnUntil: 0,
      wetUntil: 0,
      pearl: 0,
      slowedUntil: 0,
      hasteUntil: 0,
      basicSwings: 0,
      saint: false,
      reviveUsed: false,
      skillReady: {},
      frenzy: false,
      nextSkill: 0,
      troopKind: null,
      shiki: null,
      adapt: null,
      bleedUntil: 0,
      bleedNext: 0,
      bleedBy: 0,
      buffUntil: 0,
      empowerUntil: 0,
    };
    this.units.push(u);
    return u;
  }

  unit(id: number): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  enemies(): Unit[] {
    return this.units.filter((u) => u.team === 'enemy');
  }

  private foes(u: Unit): Unit[] {
    return this.units.filter((o) => o.alive && o.team !== u.team && !o.untargetable);
  }

  /** Khoảng cách trên sàn: chiều sâu (y) nén lại nên cần đứng gần hàng hơn. */
  private dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    const dx = b.x - a.x;
    const dy = (b.y - a.y) * 2;
    return Math.sqrt(dx * dx + dy * dy);
  }

  private nearest(u: Unit): Unit | null {
    if (u === this.player.hero && this.focusTargetId !== null) {
      const f = this.unit(this.focusTargetId);
      if (f && f.alive && f.team !== u.team && !f.untargetable) return f;
    }
    let best: Unit | null = null;
    let bd = Infinity;
    for (const o of this.foes(u)) {
      const d = this.dist(u, o);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  /** Danh sách đội hình tối đa 5 tướng để hiển thị dải chọn tướng & nhận click trên sân. */
  squadRoster(): ArenaSquadSlot[] {
    const out: ArenaSquadSlot[] = [];
    const ph = this.player.hero;
    for (const spec of this.squadOrder) {
      if (this.player.heroId === spec.heroId) {
        out.push({
          heroId: spec.heroId,
          level: ph.level,
          hp: Math.max(0, ph.hp),
          maxHp: ph.maxHp,
          energy: ph.energy,
          alive: ph.alive,
          active: true,
          x: ph.x,
          y: ph.y,
        });
      } else {
        const sub = this.allyHeroes.find((a) => a.heroId === spec.heroId);
        if (!sub) continue;
        const bank = this.heroBank.get(spec.heroId);
        const awayMs = bank ? Math.max(0, this.time - bank.savedAt) : 0;
        const regen = SKILL_TUNING.energy.perSecond * (this.player.trial ? TRIAL_ENERGY_MULT : 0.75);
        const energy = bank
          ? bank.saint
            ? Math.max(0, bank.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * awayMs) / 1000)
            : Math.min(SKILL_TUNING.energy.max, bank.energy + (regen * awayMs) / 1000)
          : 0;
        out.push({
          heroId: spec.heroId,
          level: sub.level,
          hp: Math.max(0, sub.hp),
          maxHp: sub.maxHp,
          energy,
          alive: sub.alive,
          active: false,
          x: sub.x,
          y: sub.y,
        });
      }
    }
    return out;
  }

  /** Chuyển quyền điều khiển trực tiếp (di chuyển + toàn bộ bộ kỹ năng) sang một tướng khác trong đội hình. */
  selectHero(targetId: HeroId): boolean {
    if (this.ended) return false;
    const ph = this.player.hero;
    const outId = this.player.heroId;
    if (outId === targetId) return ph.alive;
    const subIdx = this.allyHeroes.findIndex((a) => a.heroId === targetId && a.alive);
    if (subIdx < 0) return false;

    if (ph.action) {
      this.cancelToken(ph.action.token);
      ph.action = null;
    }
    this.player.pending = noPending();
    for (const cl of [...this.units]) {
      if (cl.ownerId === ph.id && cl.alive && !cl.shiki) this.dismissClone(cl);
    }
    if (outId === 'megumi') this.setPilot(null);
    const outStats = { atk: ph.atk, maxHp: ph.maxHp };

    this.heroBank.set(outId, {
      energy: ph.energy,
      cooldowns: { ...ph.cooldowns },
      passiveStacks: ph.passiveStacks,
      killStacks: ph.killStacks,
      pearl: ph.pearl,
      dragon: ph.dragon,
      saint: ph.saint,
      reviveUsed: ph.reviveUsed,
      shield: ph.shield,
      shieldUntil: ph.shieldUntil,
      moonDomainUntil: this.player.moonDomainUntil,
      savedAt: this.time,
    });

    const outAlive = ph.alive;
    const outRatio = outAlive ? Math.max(0.02, Math.min(1, ph.hp / Math.max(1, ph.maxHp))) : 0;
    const outX = ph.x;
    const outY = ph.y;
    const outFacing = ph.facing;
    const outLv = ph.level;

    const sub = this.allyHeroes[subIdx];
    const inRatio = Math.max(0.02, Math.min(1, sub.hp / Math.max(1, sub.maxHp)));
    const inX = sub.x;
    const inY = sub.y;
    const inFacing = sub.facing;
    const inLv = sub.level;

    const outBase = heroStats(outId, outLv);
    const subMaxHp = Math.round(outBase.hp * 0.72 * (1 + this.synergy.hpBonusPct / 100));
    this.allyHeroes[subIdx] = {
      id: sub.id,
      heroId: outId,
      level: outLv,
      x: outX,
      y: outY,
      facing: outFacing,
      hp: outAlive ? Math.max(1, Math.round(subMaxHp * outRatio)) : 0,
      maxHp: subMaxHp,
      atk: Math.round(outBase.atk * 0.56 * (1 + this.synergy.atkBonusPct / 100)),
      def: Math.round(outBase.def * (1 + this.synergy.defBonusPct / 100)),
      range: outBase.range,
      moveSpeed: outBase.moveSpeed,
      attackInterval: outBase.attackInterval,
      alive: outAlive,
      moving: false,
      actionKind: null,
      actionStart: -1e9,
      actionEnd: 0,
      impact: 0,
      nextAttack: this.time + 240,
      nextAssist: this.time + 1500,
      skillCd: [0, this.time + 1500, this.time + 3500, this.time + 5000],
      castSkill: null,
      targetId: -1,
      hurtAt: -1e9,
      deadAt: outAlive ? 0 : this.time,
      swings: 0,
      dragon: outAlive && outId === 'kael' && ph.dragon,
    };

    const inBase = heroStats(targetId, inLv);
    const heroMaxHp = Math.round(inBase.hp * (1 + this.synergy.hpBonusPct / 100));
    const saved = this.heroBank.get(targetId);
    const awayMs = saved ? Math.max(0, this.time - saved.savedAt) : 0;
    const regen = SKILL_TUNING.energy.perSecond * (this.player.trial ? TRIAL_ENERGY_MULT : 0.75);
    let nextEnergy = saved ? saved.energy : this.synergy.startEnergyBonus;
    let nextSaint = saved ? saved.saint : false;
    if (saved) {
      if (nextSaint) {
        nextEnergy = Math.max(0, nextEnergy - (DIEPHAM_TUNING.hienhoa.energyPerSec * awayMs) / 1000);
        if (nextEnergy <= 0) nextSaint = false;
      } else {
        nextEnergy = Math.min(SKILL_TUNING.energy.max, nextEnergy + (regen * awayMs) / 1000);
      }
    }

    this.player.heroId = targetId;
    this.player.comboHitsThisAction = 0;
    this.player.moonDomainUntil = saved?.moonDomainUntil ?? 0;

    ph.name = HEROES[targetId].name;
    ph.look = targetId;
    ph.level = inLv;
    ph.x = inX;
    ph.y = inY;
    ph.facing = inFacing;
    ph.maxHp = heroMaxHp;
    ph.hp = Math.max(1, Math.round(heroMaxHp * inRatio));
    ph.atk = Math.round(inBase.atk * (1 + this.synergy.atkBonusPct / 100));
    ph.def = Math.round(inBase.def * (1 + this.synergy.defBonusPct / 100));
    ph.range = inBase.range;
    ph.moveSpeed = inBase.moveSpeed;
    ph.attackInterval = inBase.attackInterval;
    ph.energy = nextEnergy;
    ph.cooldowns = saved
      ? { ...saved.cooldowns }
      : {
          combo: SKILL_TUNING.bachliet.firstAt,
          shield: 0,
          ultimate: 0,
          cloud: 0,
          spin: WUKONG_TUNING.bienhoa.firstAt,
          dragon: 0,
          skill1: 0,
          skill2: 0,
        };
    ph.passiveStacks = saved?.passiveStacks ?? 0;
    ph.killStacks = saved?.killStacks ?? 0;
    ph.empoweredUntil = 0;
    ph.dashRecastUntil = 0;
    ph.dashCdEnd = 0;
    ph.pearl = saved?.pearl ?? 0;
    // Kael phó tướng đã hóa rồng thì vào tay người chơi vẫn là rồng.
    ph.dragon = !!sub.dragon;
    ph.saint = nextSaint;
    ph.reviveUsed = saved?.reviveUsed ?? false;
    ph.shield = saved && this.time < saved.shieldUntil ? saved.shield : 0;
    ph.shieldUntil = saved?.shieldUntil ?? 0;
    ph.scale = ph.dragon ? SKILL_TUNING.longhoa.scale : 1;
    ph.basicSwings = 0;
    ph.stunnedUntil = 0;
    ph.rootedUntil = 0;
    ph.dodgeFrom = 0;
    ph.dodgeUntil = 0;
    ph.nextAttack = Math.max(ph.nextAttack, this.time + 150);
    this.setMoving(ph, false);
    // Thức thần ở lại sân, đi theo Megumi sang vai mới.
    if (outId === 'megumi') this.transferShikis(ph.id, outStats, this.allyHeroes[subIdx]);
    else if (targetId === 'megumi') this.transferShikis(sub.id, sub, ph);

    this.moveOrder = null;
    this.focusTargetId = null;
    this.holdUntil = this.time + 500;
    return true;
  }

  /** Chọn tướng đồng minh gần điểm chạm `(x, y)` trên sân đấu. */
  selectHeroAt(x: number, y: number, radius = 66): HeroId | null {
    let bestId: HeroId | null = null;
    let bestDist = radius;
    for (const slot of this.squadRoster()) {
      if (!slot.alive) continue;
      const dTorso = Math.hypot(slot.x - x, (slot.y - 52 - y) * 1.1);
      const dFeet = Math.hypot(slot.x - x, (slot.y - y) * 1.2);
      const d = Math.min(dTorso, dFeet);
      if (d <= bestDist) {
        bestDist = d;
        bestId = slot.heroId;
      }
    }
    if (bestId) this.selectHero(bestId);
    return bestId;
  }

  /** Đổi vòng tròn sang tướng còn sống kế tiếp trong đội hình (phím Tab). */
  cycleHero(): HeroId | null {
    const roster = this.squadRoster().filter((s) => s.alive);
    if (roster.length <= 1) return roster[0]?.heroId ?? null;
    const curIdx = roster.findIndex((s) => s.active);
    const next = roster[(curIdx + 1) % roster.length];
    return this.selectHero(next.heroId) ? next.heroId : null;
  }

  setMoveVector(dx: number, dy: number): void {
    this.moveVec.x = Math.abs(dx) < 0.05 ? 0 : dx;
    this.moveVec.y = Math.abs(dy) < 0.05 ? 0 : dy;
    if (this.moveVec.x !== 0 || this.moveVec.y !== 0) {
      this.moveOrder = null;
    }
  }

  /** Người chơi thôi điều khiển (ấn lại khung tướng): bỏ mọi lệnh tay để tướng tự đánh. */
  releaseControl(): void {
    this.moveVec.x = 0;
    this.moveVec.y = 0;
    this.moveOrder = null;
    this.focusTargetId = null;
    this.holdUntil = 0;
  }

  commandMoveTo(x: number, y: number): void {
    const edge = this.edge(this.player.hero);
    this.moveOrder = {
      x: Math.max(edge, Math.min(ARENA.width - edge, x)),
      y: Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, y)),
    };
    this.focusTargetId = null;
    this.holdUntil = this.time + 1500;
  }

  commandFocusTarget(unitId: number | null): void {
    this.focusTargetId = unitId;
    this.moveOrder = null;
    this.holdUntil = 0;
  }

  manualMoveTarget(): { x: number; y: number } | null {
    return this.moveOrder;
  }

  focusedTargetId(): number | null {
    if (this.focusTargetId === null) return null;
    const f = this.unit(this.focusTargetId);
    return f && f.alive && f.team === 'enemy' && !f.untargetable ? f.id : null;
  }

  /** Bề ngang thân so với người thường: tướng theo cỡ hiển thị (hóa rồng 1,8), quái theo chiều cao tranh. */
  private bodySize(u: Unit): number {
    if (this.heroSide(u)) return u.scale;
    const fid = forestIdOf(u.look);
    return Math.max(1, fid ? FOREST_UNITS[fid].height : 1);
  }

  /** Nửa bề ngang thân của những hình vẽ rộng hơn người thường nhiều (thức thần, Vân Long); null nếu không thuộc loại này. */
  private wideHalf(u: Unit): number | null {
    if (u.shiki) return SHIKIGAMI[u.shiki].body * (u.ownerId === null ? TAMING_BOSS_SCALE : 1);
    if (this.heroIdOf(u) === 'vanlong') return 52 * vanlongGrow(heroTierOf(u.level, HEROES.vanlong));
    return null;
  }

  private plainHalf(u: Unit): number {
    return this.heroSide(u) ? 30 + 55 * (u.scale - 1) : 28 * this.bodySize(u);
  }

  /** Phần thân thừa ra của một đối thủ to, để Phó tướng và lính đứng lùi lại đúng bấy nhiêu. */
  private wideExtra(u: Unit): number {
    return Math.max(0, (this.wideHalf(u) ?? 0) - 29);
  }

  /**
   * Khoảng cách ngang tối thiểu giữa hai đơn vị khác phe để tranh không đè lên nhau.
   * Hai thân thường: 58. Rồng hay boss to thì giãn ra tương ứng.
   */
  private bodyGap(a: Unit, b: Unit): number {
    const wa = this.wideHalf(a);
    const wb = this.wideHalf(b);
    if (wa !== null || wb !== null) return Math.max(58, Math.round((wa ?? this.plainHalf(a)) + (wb ?? this.plainHalf(b))));
    const mine = this.heroSide(a) && (a.team === 'hero' || !this.heroSide(b)) ? a : b;
    const foe = mine === a ? b : a;
    // Tranh rồng rộng hơn tỉ lệ 1,8 (móng và đuôi xoè ngang), nên phần thân to hơn bình thường tính 55 mỗi đơn vị.
    return Math.round(30 + 55 * (this.bodySize(mine) - 1) + 28 * this.bodySize(foe));
  }

  /** Tầm đánh tới một mục tiêu cụ thể: cộng phần thân to hơn bình thường để vẫn đánh tới khi bị giãn ra. */
  private reachTo(u: Unit, target: Unit): number {
    return this.reach(u) + (u.team === target.team ? 0 : Math.max(0, this.bodyGap(u, target) - 58));
  }

  private reach(u: Unit): number {
    return u.range * (u.dragon ? 1.35 : this.isSaint(u) ? 1.2 : 1);
  }

  private attackSpeed(u: Unit): number {
    let aspd = 1 + (u.dragon ? SKILL_TUNING.longhoa.aspd + SKILL_TUNING.dalong.aspdMax * this.missingHp(u) : 0);
    if (this.allyDomain(u)) {
      aspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
    }
    if (this.time < u.buffUntil) aspd += MEGUMI_SKILLS.command.aspd;
    if (this.time < u.empowerUntil) aspd += MEGUMI_CHANNEL.aspd;
    return aspd * rallyAspd(u, this.time);
  }

  private effectiveMoveSpeed(u: Unit): number {
    let sp = u.moveSpeed;
    if (u.dragon) sp *= SKILL_TUNING.longhoa.moveMult;
    if (this.time < u.empowerUntil) sp *= 1 + MEGUMI_CHANNEL.move;
    if (this.time < u.hasteUntil) sp *= CHUCUOI_TUNING.nguyetanh.hasteMult;
    if (this.hostileDomain(u)) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
    if (this.time < u.slowedUntil) sp *= CHUCUOI_TUNING.tramcanhda.slowFactor;
    return sp;
  }

  // ------------------------------------------------------------ quân đoàn triệu hồi

  readonly troops: TroopUnit[] = [];
  readonly weakened = new Map<number, number>();
  private troopSeq = 0;
  private troopQueue: TroopVisualEvent[] = [];
  summonAt = 0;

  /** Lấy và xoá hàng đợi sự kiện hiển thị của Phó tướng trợ chiến. */
  consumeAllyEvents(): AllyVisualEvent[] {
    if (!this.allyQueue.length) return [];
    const out = this.allyQueue;
    this.allyQueue = [];
    return out;
  }

  private spawnAllyHeroes(drop: { x: number; y: number }, list: readonly TeamMemberSpec[]): void {
    const offsets = [
      { dx: -48, dy: -46 },
      { dx: -48, dy: 48 },
      { dx: -86, dy: -24 },
      { dx: -86, dy: 28 },
    ];
    list.slice(0, 4).forEach((m, idx) => {
      const st = heroStats(m.heroId, m.level);
      const off = offsets[idx] ?? { dx: -54, dy: 0 };
      const hp = Math.round(st.hp * 0.72 * (1 + this.synergy.hpBonusPct / 100));
      this.allyHeroes.push({
        id: 1000 + idx,
        heroId: m.heroId,
        level: Math.max(1, Math.floor(m.level)),
        x: Math.max(46, Math.min(ARENA.dropMaxX, drop.x + off.dx)),
        y: Math.max(ARENA.floorTop + 12, Math.min(ARENA.floorBottom - 12, drop.y + off.dy)),
        facing: 1,
        hp,
        maxHp: hp,
        atk: Math.round(st.atk * 0.56 * (1 + this.synergy.atkBonusPct / 100)),
        def: Math.round(st.def * (1 + this.synergy.defBonusPct / 100)),
        range: st.range,
        moveSpeed: st.moveSpeed,
        attackInterval: st.attackInterval,
        alive: true,
        moving: false,
        actionKind: null,
        actionStart: -1e9,
        actionEnd: 0,
        impact: 0,
        nextAttack: 300 + idx * 140,
        nextAssist: 1200 + idx * 450,
        skillCd: [0, 1200 + idx * 500, 3500 + idx * 700, 5000 + idx * 700],
        castSkill: null,
        targetId: -1,
        hurtAt: -1e9,
        deadAt: 0,
        swings: 0,
      });
    });
  }

  private hurtAllyHero(a: AllyHeroUnit, incoming: number, att: Unit): number {
    if (!a.alive || incoming <= 0) return 0;
    const taluc = SKILL_TUNING.taluc;
    if (a.dragon && this.rand() < taluc.chance) {
      // Long Bộ Tá Lực: gạt đòn rồi phản một cú nếu kẻ đánh còn trong tầm.
      this.allyQueue.push({ type: 'parry', t: this.time, allyId: a.id, x: a.x, y: a.y });
      this.schedule(this.time + taluc.counterDelay, 0, () => {
        if (!a.alive || !a.dragon || !att.alive) return;
        if (Math.hypot(att.x - a.x, (att.y - a.y) * 1.4) <= a.range * dragonMods(a).range * 1.8) this.allyStrike(a, att, taluc.counterMult, false);
      });
      return incoming;
    }
    const dmg = Math.min(a.hp, absorbWard(a, Math.max(1, Math.round((incoming * 100) / (100 + a.def * dragonMods(a).def))), this.time));
    a.hp -= dmg;
    a.hurtAt = this.time;
    if (a.hp <= 0) {
      a.alive = false;
      a.deadAt = this.time;
      a.impact = 0;
      a.actionKind = null;
      a.dragon = false;
      if (a.heroId === 'megumi') {
        // Megumi gục: thức thần về bóng, riêng Mahoraga ở lại sân đánh tiếp.
        for (const u of this.units) if (u.alive && u.shiki && u.shiki !== 'mahoraga' && u.ownerId === a.id) this.recallShikiUnit(u);
      }
      // Ải Thu Phục là nghi lễ của Megumi: Megumi gục (kể cả khi đang là Phó tướng) thì thua.
      if (this.cfg.taming && a.heroId === 'megumi') this.finish('defeat');
    }
    return incoming;
  }

  /** Một đòn của Phó tướng lên một đối thủ (kèm hệ số và hút máu dạng rồng). */
  private allyStrike(a: AllyHeroUnit, e: Unit, mult: number, isAssist: boolean): void {
    if (!e.alive) return;
    const m = dragonMods(a);
    const dmg = Math.min(e.hp, Math.max(1, Math.round((a.atk * m.atk * mult * rallyDamage(a, this.time) * 100) / (100 + e.def * defFactor(e, this.time)))));
    e.hp -= dmg;
    this.player.hero.dealt += dmg;
    e.hurtAt = this.time;
    if (m.lifesteal > 0) a.hp = Math.min(a.maxHp, a.hp + Math.round(dmg * m.lifesteal * healFactor(a, this.time)));
    this.allyQueue.push({ type: 'hit', t: this.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dmg, isAssist });
    if (e.hp <= 0) this.kill(e);
  }

  private marchAllyHeroes(dt: number): void {
    if (!this.allyHeroes.length || this.ended) return;
    const foes = this.enemies().filter((e) => e.alive);
    if (!foes.length) {
      for (const a of this.allyHeroes) a.moving = false;
      return;
    }
    const h = this.player.hero;
    const moonBuff = this.isMoonDomainActive();
    const before = this.allyHeroes.map((a) => ({ x: a.x, y: a.y }));

    for (let idx = 0; idx < this.allyHeroes.length; idx++) {
      const a = this.allyHeroes[idx];
      if (!a.alive) continue;
      if (moonBuff && a.hp < a.maxHp && this.time % 1000 < dt) {
        a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.round(a.maxHp * 0.05)));
      }
      a.moving = false;

      if (a.impact && this.time >= a.impact) {
        a.impact = 0;
        const curFoes = this.enemies().filter((e) => e.alive);
        if (a.actionKind === 'assist') {
          this.resolveAllyAssist(a, curFoes);
        } else if (a.castSkill && a.actionKind !== 'basic') {
          const sk = a.castSkill;
          this.resolveAllyKitSkill(a, sk, curFoes);
          if ((a.hitsLeft ?? 0) > 1) {
            a.hitsLeft!--;
            a.impact = this.time + (sk.hitGapMs ?? 200);
          }
        } else {
          const victim = this.unit(a.targetId) ?? curFoes[0];
          if (victim) this.allyStrike(a, victim, 1, false);
        }
      }

      if (this.time < a.actionEnd) continue;
      if (a.actionKind === 'transform') a.dragon = true;
      a.actionKind = null;
      a.castSkill = null;

      const liveFoes = this.enemies().filter((e) => e.alive);
      if (!liveFoes.length) continue;
      // Kael đủ cấp thì hóa rồng ngay khi gặp địch, giữ dạng rồng tới hết trận.
      if (canSubDragon(a)) {
        a.actionKind = 'transform';
        a.actionStart = this.time;
        a.actionEnd = this.time + SKILL_TUNING.longhoa.castTime;
        this.allyQueue.push({ type: 'transform', t: this.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y });
        continue;
      }
      const mods = dragonMods(a);
      const baseRange = a.range * mods.range;
      const target = liveFoes.sort((p, q) => Math.hypot(p.x - a.x, (p.y - a.y) * 1.4) - Math.hypot(q.x - a.x, (q.y - a.y) * 1.4))[0];
      const range = baseRange + this.wideExtra(target);
      const dist = Math.hypot(target.x - a.x, (target.y - a.y) * 1.4);
      if (Math.abs(target.x - a.x) > 3) a.facing = target.x >= a.x ? 1 : -1;

      // Phó tướng tự dùng đủ bộ chiêu của mình (tuyệt chiêu trước), cách nhau một khoảng nghỉ ngắn.
      if (this.time >= a.nextAssist && this.startAllyKitSkill(a, target, dist)) continue;

      if (dist <= range + 16) {
        if (this.time >= a.nextAttack) {
          const cdMult = moonBuff ? 1 / (1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus) : 1;
          a.targetId = target.id;
          a.actionKind = 'basic';
          a.actionStart = this.time;
          a.impact = this.time + 260;
          a.actionEnd = this.time + 520;
          a.nextAttack = this.time + Math.round((a.attackInterval * cdMult) / (mods.aspd * rallyAspd(a, this.time)));
          a.swings++;
        }
      } else {
        const side = a.x <= target.x ? -1 : 1;
        const off = engageOffset(range, idx);
        const goalX = target.x + side * off.dx;
        const goalY = Math.max(ARENA.floorTop + 10, Math.min(ARENA.floorBottom - 10, target.y + off.dy));
        const dx = goalX - a.x;
        const dy = goalY - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 8) {
          const step = (a.moveSpeed * mods.move * dt) / 1000;
          const r = Math.min(1, step / d);
          a.x = Math.max(30, Math.min(ARENA.width - 30, a.x + dx * r));
          a.y = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, a.y + dy * r));
          a.moving = true;
        }
      }
    }
    // Giữ khoảng cách giữa các tướng cùng phe để hình không đè lên nhau.
    spreadHeroes(h, this.allyHeroes, { minX: 30, maxX: ARENA.width - 30, minY: ARENA.floorTop, maxY: ARENA.floorBottom });
    settleMoving(this.allyHeroes, before, 0.012 * dt);
  }

  /** Chọn và bắt đầu một chiêu trong bộ chiêu của Phó tướng. Trả true nếu đã ra chiêu. */
  private startAllyKitSkill(a: AllyHeroUnit, target: Unit, dist: number): boolean {
    const cds = a.skillCd;
    if (!cds) return false;
    const sk = subKitFor(a).find((k) => this.time >= (cds[k.slot] ?? 0) && dist <= k.range && (!k.summon || this.canSubSummon(a, k.summon)));
    if (!sk) return false;
    a.hitsLeft = sk.hits ?? 1;
    a.targetId = target.id;
    a.castSkill = sk;
    a.actionKind = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
    a.actionStart = this.time;
    a.impact = this.time + sk.impactMs;
    a.actionEnd = this.time + sk.castMs;
    cds[sk.slot] = this.time + sk.cooldownMs;
    a.nextAssist = this.time + sk.castMs + ALLY_SKILL_GAP_MS;
    a.facing = target.x >= a.x ? 1 : -1;
    if (sk.dash) {
      // Lướt tới sát mục tiêu nhưng chừa một khoảng để không đứng chồng lên nó.
      const gap = Math.max(40, Math.abs(target.x - a.x) - sk.dash);
      a.x = Math.max(30, Math.min(ARENA.width - 30, target.x - a.facing * gap));
      a.y = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, a.y + (target.y - a.y) * 0.5));
    }
    return true;
  }

  private resolveAllyKitSkill(a: AllyHeroUnit, sk: AllyKitSkill, foes: Unit[]): void {
    const h = this.player.hero;
    if (sk.summon) {
      this.subSummon(a, sk);
      return;
    }
    // Chú Cuội đi cùng cũng đưa cả trận lên Lãnh Địa Mặt Trăng như khi tự điều khiển.
    if (sk.skillId === 'caydalentrang') {
      this.player.moonDomainUntil = Math.max(this.player.moonDomainUntil, this.time + CHUCUOI_TUNING.caydalentrang.domainDuration);
    }
    const primary = this.unit(a.targetId)?.alive ? this.unit(a.targetId)! : foes[0];
    if (!primary) return;
    if (sk.shape !== 'field') a.facing = primary.x >= a.x ? 1 : -1;
    const hitTargets: { x: number; y: number }[] = [];
    for (const e of allyKitTargets(sk, a, primary, foes)) {
      if (!e.alive) continue;
      if (sk.wetMs) e.wetUntil = Math.max(e.wetUntil, this.time + sk.wetMs);
      if (sk.burnMs) e.burnUntil = Math.max(e.burnUntil, this.time + sk.burnMs);
      if (sk.slowMs) e.slowedUntil = Math.max(e.slowedUntil, this.time + sk.slowMs);
      if (sk.stunMs) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + sk.stunMs);
      hitTargets.push({ x: e.x, y: e.y });
      this.allyStrike(a, e, e === primary ? sk.mult : (sk.splashMult ?? sk.mult), true);
    }
    // Chiêu nhiều nhịp: tên chiêu và hiệu ứng mở đầu chỉ hiện ở nhịp đầu.
    if (sk.hits && (a.hitsLeft ?? sk.hits) < sk.hits) return;
    if (sk.selfHealPct && a.hp < a.maxHp) {
      const gain = Math.min(a.maxHp - a.hp, Math.max(1, Math.round(a.maxHp * sk.selfHealPct)));
      a.hp += gain;
      this.allyQueue.push({ type: 'heal', t: this.time, x: a.x, y: a.y, amount: gain });
    }
    if (sk.teamHealPct && h.alive && h.hp < h.maxHp) {
      const gain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * sk.teamHealPct)));
      h.hp += gain;
      this.allyQueue.push({ type: 'heal', t: this.time, x: h.x, y: h.y, amount: gain });
    }
    this.allyQueue.push({
      type: 'assist',
      t: this.time,
      allyId: a.id,
      heroId: a.heroId,
      x: a.x,
      y: a.y,
      toX: primary.x,
      toY: primary.y,
      facing: a.facing,
      targets: hitTargets.length ? hitTargets : [{ x: primary.x, y: primary.y }],
      skillId: sk.skillId,
      slot: sk.slot,
    });
  }

  private resolveAllyAssist(a: AllyHeroUnit, foes: Unit[]): void {
    if (!foes.length) return;
    const h = this.player.hero;
    const primary = this.unit(a.targetId) && this.unit(a.targetId)!.alive ? this.unit(a.targetId)! : foes[0];
    a.facing = primary.x >= a.x ? 1 : -1;
    const hitTargets: { x: number; y: number }[] = [];

    const hitFoe = (e: Unit, mult: number) => {
      if (!e.alive) return;
      const dmg = Math.min(e.hp, Math.max(1, Math.round((a.atk * mult * 100) / (100 + e.def))));
      e.hp -= dmg;
      h.dealt += dmg;
      e.hurtAt = this.time;
      hitTargets.push({ x: e.x, y: e.y });
      this.allyQueue.push({ type: 'hit', t: this.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dmg, isAssist: true });
      if (e.hp <= 0) this.kill(e);
    };

    if (a.heroId === 'vanlong') {
      const chain = [...foes].sort((p, q) => Math.hypot(p.x - primary.x, p.y - primary.y) - Math.hypot(q.x - primary.x, q.y - primary.y)).slice(0, 3);
      for (const e of chain) {
        e.wetUntil = Math.max(e.wetUntil, this.time + VANLONG_TUNING.thanlongchiuy.wetMs);
        hitFoe(e, 1.85);
      }
    } else if (a.heroId === 'lubu') {
      for (const e of foes) {
        const fwd = (e.x - a.x) * a.facing;
        if (fwd >= -25 && fwd <= 410 && Math.abs(e.y - a.y) <= 105) {
          e.burnUntil = Math.max(e.burnUntil, this.time + 3000);
          hitFoe(e, 2.0);
        }
      }
    } else if (a.heroId === 'chucuoi') {
      for (const e of foes) {
        const fwd = (e.x - a.x) * a.facing;
        if (fwd >= -25 && fwd <= 390 && Math.abs(e.y - a.y) <= 115) {
          e.slowedUntil = Math.max(e.slowedUntil, this.time + 3000);
          hitFoe(e, 1.75);
        }
      }
      if (h.alive && h.hp < h.maxHp) {
        const gain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * 0.06)));
        h.hp += gain;
        this.allyQueue.push({ type: 'heal', t: this.time, x: h.x, y: h.y, amount: gain });
      }
    } else if (a.heroId === 'diepham') {
      for (const e of foes) {
        const fwd = (e.x - a.x) * a.facing;
        if (fwd >= -25 && fwd <= 340 && Math.abs(e.y - a.y) <= 100) {
          e.stunnedUntil = Math.max(e.stunnedUntil, this.time + 1000);
          hitFoe(e, 1.95);
        }
      }
    } else if (a.heroId === 'wukong') {
      for (const e of foes) {
        if (Math.hypot(e.x - a.x, (e.y - a.y) * 1.3) <= 190) hitFoe(e, 1.95);
      }
    } else {
      for (const e of foes) {
        const fwd = (e.x - a.x) * a.facing;
        if (fwd >= -25 && fwd <= 460 && Math.abs(e.y - a.y) <= 95) hitFoe(e, 2.05);
      }
    }

    this.allyQueue.push({
      type: 'assist',
      t: this.time,
      allyId: a.id,
      heroId: a.heroId,
      x: a.x,
      y: a.y,
      toX: primary.x,
      toY: primary.y,
      facing: a.facing,
      targets: hitTargets.length ? hitTargets : [{ x: primary.x, y: primary.y }],
    });
  }

  /** Lấy và xoá hàng đợi sự kiện hiển thị của quân đoàn (không ảnh hưởng nhật ký tất định của tướng). */
  consumeTroopEvents(): TroopVisualEvent[] {
    if (!this.troopQueue.length) return [];
    const out = this.troopQueue;
    this.troopQueue = [];
    return out;
  }

  /** Kiểm tra được gọi lính này lúc này không (đúng phe đội hình, hết hồi, chưa đủ quân). Không đổi trạng thái. */
  canSummon(kind: number): boolean {
    const h = this.hero;
    const allowedCiv =
      TROOP_DEFS[kind]?.civ === HEROES[this.heroId].civ ||
      this.squadOrder.some((m) => HEROES[m.heroId].civ === TROOP_DEFS[kind]?.civ);
    return !(
      this.ended ||
      !h.alive ||
      !Number.isInteger(kind) ||
      kind < 0 ||
      kind >= TROOP_DEFS.length ||
      !allowedCiv ||
      this.time < this.summonAt ||
      this.troops.length >= MAX_TROOPS ||
      (!!this.crew && this.crew.gold < laneTroopCost(kind))
    );
  }

  summon(kind: number): boolean {
    if (!this.canSummon(kind)) return false;
    this.crew?.spend(laneTroopCost(kind));
    const h = this.hero;
    const st = troopStats(kind, this.cfg.troopLevels?.[kind] ?? 1, this.cfg.troopPower ?? 0);
    const hp = st.hp;
    const id = ++this.troopSeq;
    const foe = this.enemies().find((e) => e.alive);
    const facing: 1 | -1 = foe ? (foe.x >= h.x ? 1 : -1) : h.facing;
    this.troops.push({
      id,
      kind,
      x: h.x,
      y: h.y,
      hp,
      maxHp: hp,
      level: st.level,
      atk: st.atk,
      def: st.def,
      heal: st.heal,
      born: this.time,
      next: this.time + 350,
      impact: 0,
      actionStart: -1e9,
      actionEnd: 0,
      target: -1,
      aimX: foe?.x ?? h.x + facing * 120,
      aimY: foe?.y ?? h.y,
      moving: false,
      facing,
      hurtAt: -1e9,
      blockAt: -1e9,
    });
    this.summonAt = this.time + SUMMON_COOLDOWN_MS;
    this.troopQueue.push({ type: 'summon', t: this.time, troopId: id, kind, x: h.x, y: h.y });
    return true;
  }

  /** Đồng minh (tướng chính hoặc lính quân đoàn) đang có tỉ lệ máu thấp nhất để Linh Hầu hồi máu. */
  private weakestAlly(): { x: number; y: number; hp: number; maxHp: number } {
    const allies: { x: number; y: number; hp: number; maxHp: number }[] = [this.hero, ...this.troops];
    allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    return allies[0];
  }

  private march(dt: number): void {
    const h = this.hero;
    const moonBuff = this.domainOn(this.player);
    for (const [i, u] of this.troops.entries()) {
      if (this.ended) return;
      const def = troopDef(u.kind);
      const pureHeal = def.base.heal > 0 && def.base.atk === 0;
      const melee = def.melee;
      const foes = this.enemies().filter((e) => e.alive);
      const distance = (p: { x: number; y: number }) => Math.hypot(p.x - u.x, p.y - u.y);
      const posTarget = pureHeal ? h : foes.sort((a, b) => distance(a) - distance(b))[0];
      if (!posTarget) continue;
      u.moving = false;

      if (u.impact) {
        const liveAim = pureHeal ? this.weakestAlly() : this.unit(u.target);
        if (liveAim) {
          u.aimX = liveAim.x;
          u.aimY = liveAim.y;
          if (Math.abs(liveAim.x - u.x) > 2) u.facing = liveAim.x >= u.x ? 1 : -1;
        }
        if (this.time < u.impact) continue;
        u.impact = 0;
        if (pureHeal) {
          const ally = this.weakestAlly();
          const gain = Math.min(ally.maxHp - ally.hp, u.heal);
          ally.hp = Math.min(ally.maxHp, ally.hp + gain);
          u.aimX = ally.x;
          u.aimY = ally.y;
          this.troopQueue.push({ type: 'heal', t: this.time, troopId: u.id, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y, amount: gain });
        } else {
          if (u.heal > 0) {
            // Tiên Nữ Quảng Hàn: vừa đánh xa vừa hồi máu nhẹ cho đồng minh yếu nhất
            const ally = this.weakestAlly();
            const gain = Math.min(ally.maxHp - ally.hp, u.heal);
            if (gain > 0) {
              ally.hp = Math.min(ally.maxHp, ally.hp + gain);
              this.troopQueue.push({ type: 'heal', t: this.time, troopId: u.id, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y, amount: gain });
            }
          }
          const victim = this.unit(u.target);
          if (victim?.alive) {
            if (def.weakenMs) this.weakened.set(victim.id, this.time + def.weakenMs);
            const hitPositions: { x: number; y: number }[] = [];
            for (const e of foes) {
              if (e !== victim && (!def.aoeRadius || Math.hypot(e.x - victim.x, e.y - victim.y) > def.aoeRadius)) continue;
              const dmg = Math.min(e.hp, Math.max(1, Math.round((u.atk * 100) / (100 + e.def))));
              e.hp -= dmg;
              h.dealt += dmg;
              e.hurtAt = this.time;
              hitPositions.push({ x: e.x, y: e.y });
              if (!e.hp) this.kill(e);
            }
            this.troopQueue.push({
              type: 'impact',
              t: this.time,
              troopId: u.id,
              kind: u.kind,
              fromX: u.x,
              fromY: u.y,
              x: victim.x,
              y: victim.y,
              facing: u.facing,
              hitPositions,
            });
          }
        }
        continue;
      }

      const wide = 'shiki' in posTarget && posTarget !== h ? this.wideExtra(posTarget) : 0;
      const dx = posTarget.x + (h.x <= posTarget.x ? -1 : 1) * ((melee ? 50 : 160 + (i % 2) * 52) + wide) - u.x;
      const dy = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, posTarget.y + ((i % 3) - 1) * 46 + (i >= 3 ? 20 : 0))) - u.y;
      const d = Math.hypot(dx, dy);
      if (this.time >= u.actionEnd && d > 14) {
        const r = Math.min(1, (dt * 0.29) / d);
        u.x = Math.max(24, Math.min(ARENA.width - 24, u.x + dx * r));
        u.y += dy * r;
        u.moving = true;
        if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
      } else if (!pureHeal && Math.abs(posTarget.x - u.x) > 2) {
        u.facing = posTarget.x >= u.x ? 1 : -1;
      }

      if (this.time >= u.next && distance(posTarget) < (melee ? 113 : 335) + wide) {
        const aim = pureHeal ? this.weakestAlly() : posTarget;
        const cdMult = moonBuff ? 1 / (1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus) : 1;
        u.target = posTarget.id;
        u.aimX = aim.x;
        u.aimY = aim.y;
        if (Math.abs(aim.x - u.x) > 2) u.facing = aim.x >= u.x ? 1 : -1;
        u.actionStart = this.time;
        u.impact = this.time + def.windupMs;
        u.actionEnd = this.time + def.actionMs;
        u.next = this.time + Math.round(def.cooldownMs * cdMult);
        u.moving = false;
      }
    }
  }

  // ------------------------------------------------------------ mỗi bước

  /** Năng lượng, khiên tự động và chiêu đang chờ của tướng trong ngữ cảnh đang chạy. */
  private heroTick(dt: number): void {
    const h = this.hero;
    if (h.alive) {
      this.updateFrenzy();
      const regen = SKILL_TUNING.energy.perSecond * (this.trial ? TRIAL_ENERGY_MULT : 1);
      if (h.saint) {
        // Dạng Thánh Thể: không tự hồi năng lượng mà tốn dần; hết thì tự trở về hình người.
        h.energy = Math.max(0, h.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * dt) / 1000);
        if (h.energy <= 0) this.saintOutOfEnergy();
      } else {
        h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + (regen * dt) / 1000);
      }
      this.autoShield();
      if (this.pending.combo && (this.time > this.pending.comboUntil || !this.can(h.level, 'bachliet'))) this.pending.combo = false;
      // Hết lượt lướt Hành Tự Bí lần hai: tính hồi chiêu đầy đủ từ lần lướt đầu.
      if (h.dashRecastUntil > 0 && this.time >= h.dashRecastUntil) {
        h.dashRecastUntil = 0;
        h.cooldowns.skill1 = Math.max(h.cooldowns.skill1, h.dashCdEnd);
      }
      if (this.pending.skill3) {
        this.pending.skill3 = false;
        if (this.canSkill3().ok) this.triKit()?.skill3();
      }
      if (this.pending.skill2) {
        this.pending.skill2 = false;
        if (this.canSkill2().ok) this.triKit()?.skill2();
      }
      if (this.pending.skill1) {
        this.pending.skill1 = false;
        if (this.canSkill1().ok) this.triKit()?.skill1();
      }
      if (this.pending.transform) {
        this.pending.transform = false;
        if (this.canTransform().ok) {
          if (this.isWukong) this.startDaiNao();
          else if (h.dragon) this.toggleOffDragon();
          else this.startTransform();
        }
      }
      if (this.pending.ultimate) {
        this.pending.ultimate = false;
        if (this.canUltimate().ok) {
          const kit = this.triKit();
          if (this.isWukong) this.startPhanThan();
          else if (kit) kit.skill3();
          else if (h.dragon) this.startGodFist();
          else this.startUltimate();
        }
      }
    }
  }

  private tick(dt: number): void {
    const frozen = this.time < this.cinematicUntil;
    // Dừng hình của Long Thần Nhất Quyền: lính hai phe và Phó tướng cũng đứng yên.
    if (!frozen) {
      this.march(dt);
      this.marchAllyHeroes(dt);
      this.shikiStatusTick(dt);
    }
    if (this.ended) return;
    if (this.crew && !frozen) this.crew.tick(dt, this.time);
    if (this.autoSkill && (!frozen || this.cinematicBy === this.hero.id)) this.playerAutoThink();
    this.heroTick(dt);
    if (!frozen && !this.ended) this.itemTick();
    if (this.foe && !this.ended) {
      const foe = this.foe;
      // Tướng địch không suy tính khi chiến trường đang dừng hình vì chiêu của người khác.
      if (!frozen || this.cinematicBy === foe.hero.id) this.withCtx(foe, () => (this.cfg.duel ? this.playerAutoThink() : this.foeThink()));
      this.withCtx(foe, () => this.heroTick(dt));
    }
    if (this.ended) return;
    for (const u of this.units) {
      if (!u.alive) continue;
      if (frozen && u.id !== this.cinematicBy) {
        // Dừng hình không phá thế Trấn Bóng.
        if (u.action && u.action.kind !== 'megumiChannel') {
          this.cancelToken(u.action.token);
          u.action = null;
        }
        this.setMoving(u, false);
        continue;
      }
      if (u.action && this.time >= u.action.end) {
        if (u.action.cloud) this.cloudPosition(u, u.action.cloud, u.action.end - u.action.start);
        if (u.action.dash) this.dashPosition(u, u.action.dash, u.action.end - u.action.start);
        u.action = null;
      }
      if (this.time < u.stunnedUntil) {
        if (u.action) {
          this.cancelToken(u.action.token);
          u.action = null;
        }
        this.setMoving(u, false);
        continue;
      }
      if (u.shiki) {
        this.shikiAct(u, dt);
        continue;
      }
      // Đang điều khiển Mahoraga: phím di chuyển dành cho Mahoraga, Megumi tự đánh.
      if (u === this.player.hero && this.pilotShikiId === null) {
        const hasVec = Math.hypot(this.moveVec.x, this.moveVec.y) > 0.05;
        const actKind = u.action?.kind;
        const isBasicAct =
          actKind === 'basic' ||
          actKind === 'staff' ||
          actKind === 'lubuBasic' ||
          actKind === 'chucuoiBasic' ||
          actKind === 'diephamBasic' ||
          actKind === 'vanlongBasic' ||
          actKind === 'megumiBasic';
        if (u.action?.kind === 'megumiChannel' && (hasVec || this.moveOrder) && this.time - u.action.start > MEGUMI_CHANNEL.moveGraceMs) this.stopMegumiChannel(u);
        if ((hasVec || this.moveOrder) && (!u.action || isBasicAct)) {
          if (this.time < u.rootedUntil && !u.frenzy) {
            this.setMoving(u, false);
            continue;
          }
          if (u.action && isBasicAct) {
            this.cancelToken(u.action.token);
            u.action = null;
          }
          const edge = this.edge(u);
          const spd = (this.effectiveMoveSpeed(u) * 1.12 * dt) / 1000;
          if (hasVec) {
            this.moveOrder = null;
            const len = Math.hypot(this.moveVec.x, this.moveVec.y) || 1;
            u.x = Math.min(ARENA.width - edge, Math.max(edge, u.x + (this.moveVec.x / len) * spd));
            u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y + (this.moveVec.y / len) * spd * 0.85));
            this.face(u, this.moveVec.x, 0.08);
            this.setMoving(u, true);
            this.holdUntil = this.time + 1500;
            continue;
          }
          if (this.moveOrder) {
            const gx = Math.min(ARENA.width - edge, Math.max(edge, this.moveOrder.x));
            const gy = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, this.moveOrder.y));
            const dx = gx - u.x;
            const dy = gy - u.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 8) {
              const r = Math.min(1, spd / dist);
              u.x += dx * r;
              u.y += dy * r;
              this.face(u, dx, 1.5);
              this.setMoving(u, true);
              this.holdUntil = this.time + 1500;
              continue;
            }
            u.x = gx;
            u.y = gy;
            this.moveOrder = null;
            this.holdUntil = this.time + 1500;
          }
        }
      }
      if (u.action) {
        if (u.action.cloud) this.cloudPosition(u, u.action.cloud, this.time - u.action.start);
        if (u.action.dash) this.dashPosition(u, u.action.dash, this.time - u.action.start);
        this.setMoving(u, false);
        continue;
      }
      const target = this.nearest(u);
      if (!target) {
        this.setMoving(u, false);
        continue;
      }
      const d = this.dist(u, target);
      const uc = this.ctxOf(u);
      const hc = this.heroCtx(u);
      const holdingManualPos = u === this.player.hero && this.pilotShikiId === null && this.time < this.holdUntil && this.focusedTargetId() === null;
      if (!holdingManualPos && hc && hc.heroId === 'wukong' && d > WUKONG_TUNING.candau.minDistance && this.withCtx(hc, () => this.canCloud())) {
        this.withCtx(hc, () => this.startCloud(u, target));
        continue;
      }
      if (!uc) {
        if (u.troopKind !== null) {
          this.enemyTroopAct(u, target, dt);
          continue;
        }
        const ally = this.nearerAlly(u, target);
        if (this.bossSkill(u, ally ?? target)) continue;
        const guard = this.tauntGuardFor(u, ally ?? target);
        if (guard) {
          this.fightGuard(u, guard, dt);
          continue;
        }
        if (ally) {
          if (this.closeInOn(u, ally, dt) && this.time >= u.nextAttack) this.enemyStrikeAlly(u, ally);
          continue;
        }
        // Đối thủ đi tới chỗ đứng riêng quanh mục tiêu, không dồn vào một điểm.
        const slot = this.slotFor(u, target);
        const inReach = Math.abs(target.x - u.x) <= this.reachTo(u, target) + 8 && Math.abs(target.y - u.y) <= ATTACK_DY;
        if (inReach && Math.hypot(slot.x - u.x, (slot.y - u.y) * 1.4) < 22) {
          this.setMoving(u, false);
          this.face(u, target.x - u.x, 1);
          if (this.time >= u.nextAttack) this.enemyPunch(u, target);
        } else this.moveTo(u, slot.x, slot.y, target, dt);
        continue;
      }
      this.withCtx(uc, () => {
        if (d > this.reachTo(u, target) - 4) {
          if (holdingManualPos || (this.time < u.rootedUntil && !u.frenzy)) {
            this.setMoving(u, false);
            return;
          }
          this.moveToward(u, target, dt);
        } else {
          this.setMoving(u, false);
          this.face(u, target.x - u.x, 1);
          this.heroAttack(u, target);
        }
      });
    }
    this.separate();
  }

  /**
   * AI của tướng địch, chạy trong ngữ cảnh tướng địch: bấm đúng các nút người chơi có (`request*`),
   * nên chỉ dùng được chiêu đã mở theo cấp và phải chờ hồi chiêu, năng lượng như người chơi.
   * Không dùng `rand` để trận không có tướng địch giữ nguyên kết quả.
   */
  private foeThink(): void {
    const h = this.hero;
    if (!h.alive || h.action) return;
    // Câm lặng (trang bị Mộng Hồ Tiêu): không tung chiêu, không biến hình.
    if (isSilenced(h, this.time)) return;
    const target = this.nearest(h);
    if (!target) return;
    const near = this.dist(h, target) <= FOE_SKILL_RANGE;
    if (this.isTriSkillHero) {
      // Diệp Phàm: chiêu 3 là công tắc Thánh Thể; đã biến thì để tự trở về khi cạn năng lượng.
      const ult = this.heroId === 'diepham' ? !this.isSaint(h) && h.energy >= FOE_SAINT_ENERGY : true;
      if (ult && this.canSkill3().ok) this.requestSkill3();
      else if (near && this.canSkill1().ok) this.requestSkill1();
      else if (near && this.canSkill2().ok) this.requestSkill2();
      return;
    }
    if (this.isWukong) {
      if (this.canTransform().ok) this.requestTransform();
      else if (!this.units.some((o) => o.alive && o.ownerId === h.id) && this.canUltimate().ok) this.requestUltimate();
      return;
    }
    // Kael: hóa rồng khi máu xuống thấp, tuyệt kỹ khi đủ năng lượng, Bách Liệt Quyền khi đối thủ ở gần.
    if (!h.dragon && h.hp / h.maxHp < FOE_DRAGON_HP && this.canTransform().ok) this.requestTransform();
    else if (near && this.canUltimate().ok) this.requestUltimate();
    else if (near && this.canCombo().ok) this.requestCombo();
  }

  /**
   * AI tự động tung chiêu cho tướng người chơi khi bật "Tự chiêu":
   * không gọi `rand`, tối ưu theo tầm đánh từng tướng và giữ nguyên trạng thái hóa rồng / Thánh Thể.
   */
  private playerAutoThink(): void {
    const h = this.hero;
    if (h.alive && h.action?.kind === 'megumiChannel') {
      // Đang Trấn Bóng mà gọi thêm được thức thần thì ngừng để gọi.
      if (this.canSkill3().ok) this.requestSkill3();
      else if (this.canSkill1().ok) this.requestSkill1();
      return;
    }
    if (!h.alive || h.action) return;
    const target = this.nearest(h);
    if (!target) return;
    const d = this.dist(h, target);
    if (this.isTriSkillHero) {
      if (this.heroId === 'diepham') {
        if (!this.isSaint(h) && h.energy >= 35 && this.canSkill3().ok) this.requestSkill3();
        else if (d <= 360 && this.canSkill2().ok) this.requestSkill2();
        else if (d <= 320 && this.canSkill1().ok) this.requestSkill1();
        return;
      }
      if (this.heroId === 'vanlong') {
        if (this.canSkill3().ok) this.requestSkill3();
        else if (d <= VANLONG_TUNING.longchau.range && (this.pearlStacks() >= 2 || d <= 320) && this.canSkill2().ok) this.requestSkill2();
        else if (d <= VANLONG_TUNING.thuylongquyen.reach + 130 && this.canSkill1().ok) this.requestSkill1();
        return;
      }
      if ((this.heroId === 'chucuoi' || d <= 350) && this.canSkill3().ok) this.requestSkill3();
      else if (d <= 380 && this.canSkill2().ok) this.requestSkill2();
      else if (d <= 290 && this.canSkill1().ok) this.requestSkill1();
      else if (this.heroId === 'megumi' && !this.canSkill1().ok && d <= 600 && this.canChannel().ok) this.startMegumiChannel();
      return;
    }
    if (this.isWukong) {
      if (this.canTransform().ok) this.requestTransform();
      else if ((!this.can(h.level, 'dainao') || h.energy < 78) && !this.units.some((o) => o.alive && o.ownerId === h.id) && this.canUltimate().ok) {
        this.requestUltimate();
      }
      return;
    }
    // Kael: bật Long Hóa ngay khi mở khoá (không tự tắt), tung tuyệt kỹ khi địch trong tầm,
    // bấm Bách Liệt Quyền khi đối thủ ở gần.
    if (!h.dragon && this.canTransform().ok) this.requestTransform();
    else if (d <= 480 && this.canUltimate().ok) this.requestUltimate();
    else if (d <= this.reach(h) * 2 && this.canCombo().ok) this.requestCombo();
  }

  private setMoving(u: Unit, moving: boolean): void {
    if (u.moving !== moving) {
      u.moving = moving;
      u.moveSince = this.time;
    }
  }

  /** Chỉ quay mặt khi đổi hướng vượt ngưỡng để không lật người qua lại lúc đang chạy. */
  private face(u: Unit, dx: number, deadzone = 6): void {
    if (Math.abs(dx) > deadzone) u.facing = dx > 0 ? 1 : -1;
  }

  /**
   * Chỗ đứng đánh của đối thủ quanh mục tiêu. Các đối thủ cùng nhắm một mục tiêu chia nhau chỗ theo
   * thứ tự mã: ngang hàng phía mình, hai chỗ lệch sâu ±24, rồi sang phía bên kia.
   * Khoảng cách ngang theo tầm đánh: quái thường khoảng 58 đến 64px, boss xa hơn.
   */
  private slotFor(u: Unit, target: Unit): { x: number; y: number } {
    const crowd = this.units.filter((o) => o.alive && o.team === u.team && !this.ctxOf(o) && o.action?.kind !== 'spawn' && this.nearest(o) === target);
    crowd.sort((a, b) => a.id - b.id);
    const i = Math.max(0, crowd.indexOf(u));
    const pad = Math.max(0, this.bodyGap(u, target) - 58);
    const near = Math.max(56, Math.min(this.reach(u) - 6, 96)) + pad;
    const sideOf = (x: number) => (x >= target.x ? 1 : -1);
    let side = crowd.length ? sideOf(crowd[0].x) : sideOf(u.x);
    const ring = [
      { dx: near, dy: 0 },
      { dx: near + 6, dy: -SLOT_DY },
      { dx: near + 6, dy: SLOT_DY },
    ];
    let k = i;
    if (k >= ring.length) {
      side = -side;
      k = (k - ring.length) % ring.length;
    }
    let x = target.x + side * ring[k].dx;
    // Sát mép sân thì sang phía bên kia; chiều sâu ra ngoài sàn thì lật lại.
    if (x < 40 || x > ARENA.width - 40) x = target.x - side * ring[k].dx;
    let y = target.y + ring[k].dy;
    if (y < ARENA.floorTop || y > ARENA.floorBottom) y = target.y - ring[k].dy;
    return { x, y };
  }

  /** Khoảng cách tối thiểu tới mép sân. Boss to nên đứng lùi vào trong để không tràn ra ngoài khung hình. */
  private edge(u: Unit): number {
    const fid = forestIdOf(u.look);
    // Boss cầm vũ khí dài (búa, gậy) nên phần tranh rộng hơn thân nhiều: 130 vẫn để lộ búa ra ngoài mép phải.
    return 40 + (fid && FOREST_UNITS[fid].boss && FOREST_UNITS[fid].skills.length ? 150 : 0);
  }

  private moveTo(u: Unit, gx: number, gy: number, target: { x: number }, dt: number): void {
    const dx = gx - u.x;
    const dy = gy - u.y;
    const len = Math.hypot(dx, dy * 1.4) || 1;
    const step = Math.min(len, (this.effectiveMoveSpeed(u) * dt) / 1000);
    u.x += (dx / len) * step;
    u.y += ((dy * 1.4) / len) * step * 0.7;
    u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y));
    u.x = Math.min(ARENA.width - this.edge(u), Math.max(this.edge(u), u.x));
    this.face(u, target.x - u.x);
    this.setMoving(u, step > 0.01);
  }

  private moveToward(u: Unit, target: Unit, dt: number): void {
    // đứng lệch sang bên của mục tiêu, ngang hàng với nó
    const side = u.x <= target.x ? -1 : 1;
    const gx = target.x + side * (this.reachTo(u, target) - 14);
    const gy = target.y;
    const dx = gx - u.x;
    const dy = gy - u.y;
    const len = Math.hypot(dx, dy * 1.4) || 1;
    const step = Math.min(len, (this.effectiveMoveSpeed(u) * dt) / 1000);
    u.x += (dx / len) * step;
    u.y += ((dy * 1.4) / len) * step * 0.7;
    u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y));
    u.x = Math.min(ARENA.width - 40, Math.max(40, u.x));
    this.face(u, target.x - u.x);
    this.setMoving(u, step > 0.01);
  }

  /**
   * Địch đã bị dồn sát mép sân nên không lùi được nữa: tướng lùi dần ra cho đủ khoảng cách.
   * Không có bước này thì tướng lướt vào địch ở mép sân sẽ đứng trùng lên nó tới hết trận.
   */
  private backOff(hero: Unit, foe: Unit, side: number, gap: number): void {
    if (hero.action?.dash || hero.action?.cloud) return;
    const missing = gap - Math.abs(foe.x - hero.x);
    if (missing <= 0.01) return;
    const x = hero.x - side * Math.min(missing, WIDE_PUSH);
    hero.x = Math.min(ARENA.width - this.edge(hero), Math.max(this.edge(hero), x));
  }

  /** Đẩy các đơn vị cùng phe ra khỏi nhau để không chồng hình. */
  private separate(): void {
    const alive = this.units.filter((u) => u.alive);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        if (a.team !== b.team) {
          // Đối thủ không được đứng đè hay đi xuyên qua tướng: giữ khoảng cách ngang tối thiểu, chỉ đẩy đối thủ.
          const hero = this.heroSide(a) && (a.team === 'hero' || !this.heroSide(b)) ? a : b;
          const foe = hero === a ? b : a;
          // Hành Tự Bí lướt xuyên qua hàng địch: không đẩy địch theo trong lúc lướt.
          const passing = (w: Unit) =>
            (w.action?.kind === 'diephamSkill1' && !!w.action.dash && this.time < w.action.start + w.action.dash.endOffset) ||
            // Long Thần Nhất Quyền lướt xuyên qua hàng địch trong lúc chiến trường đứng yên: không xô ai.
            w.action?.kind === 'dragonGodFist' ||
            // Lao Húc tự đặt vị trí từng bước, dừng sẵn ở đúng khoảng cách.
            w.action?.kind === 'mahoRush';
          if (passing(a) || passing(b)) continue;
          // Hai thân thường 58, nhỏ hơn tầm đánh 68 - 4. Rồng hay boss to thì giãn thêm, và reachTo cộng đúng phần đó.
          const gap = this.bodyGap(hero, foe);
          const dxh = foe.x - hero.x;
          if (this.wideHalf(hero) !== null || this.wideHalf(foe) !== null) {
            // Thân rộng thì khoảng phải giãn lớn: đẩy dần mỗi bước để hình không nhảy, thức thần và địch cùng lùi.
            const need = gap - Math.abs(dxh);
            if (Math.abs(foe.y - hero.y) < 30 && need > 0) {
              const side = dxh !== 0 ? Math.sign(dxh) : -foe.facing;
              const step = Math.min(need, WIDE_PUSH);
              const share = hero.shiki ? 0.5 : 1;
              const at = (w: Unit, x: number) => Math.min(ARENA.width - this.edge(w), Math.max(this.edge(w), x));
              foe.x = at(foe, foe.x + side * step * share);
              if (share < 1) hero.x = at(hero, hero.x - side * step * (1 - share));
              else this.backOff(hero, foe, side, gap - need + step);
            }
            continue;
          }
          if (Math.abs((foe.y - hero.y) * 2) < 44 && Math.abs(dxh) < gap) {
            const side = dxh !== 0 ? Math.sign(dxh) : -foe.facing;
            foe.x = Math.min(ARENA.width - this.edge(foe), Math.max(this.edge(foe), hero.x + side * gap));
            this.backOff(hero, foe, side, gap);
          }
          continue;
        }
        const dx = b.x - a.x;
        const dy = (b.y - a.y) * 2;
        const d = Math.hypot(dx, dy);
        // Hai thức thần cùng phe: con to cần chỗ rộng hơn để không đứng lồng vào nhau.
        const min = a.shiki && b.shiki ? Math.max(54, 0.6 * (SHIKIGAMI[a.shiki].body + SHIKIGAMI[b.shiki].body)) : 54;
        if (d > 0 && d < min) {
          const push = (min - d) / 2 / d;
          a.x -= dx * push * 0.5;
          b.x += dx * push * 0.5;
          a.y -= (dy / 2) * push * 0.5;
          b.y += (dy / 2) * push * 0.5;
        }
      }
    }
  }

  // ------------------------------------------------------------ hành động tướng

  private heroAttack(h: Unit, target: Unit): void {
    if (h.ownerId !== null) {
      // phân thân: chỉ đánh thường
      if (this.time >= h.nextAttack) this.startStaff(h, target);
      return;
    }
    if (this.isWukong) {
      if (this.can(h.level, 'bienhoa') && this.time >= h.cooldowns.spin) this.startSpin(h);
      else if (this.time >= h.nextAttack) this.startStaff(h, target);
      return;
    }
    const kit = this.triKit();
    if (kit) {
      if (this.time >= h.nextAttack) kit.basic(h, target);
      return;
    }
    // Bách Liệt Quyền chỉ ra khi người chơi (hoặc AI) đã bấm, không còn tự dùng khi hết hồi chiêu.
    if (this.pending.combo && this.can(h.level, 'bachliet') && this.time >= h.cooldowns.combo) {
      this.pending.combo = false;
      // Dạng rồng: Cuồng Long Loạn Vũ thay Bách Liệt Quyền, cùng hồi chiêu.
      if (h.dragon) this.startRampage(h, target);
      else this.startCombo(h, target);
      return;
    }
    if (this.time >= h.nextAttack) this.startBasic(h, target);
  }

  private beginAction(u: Unit, kind: ActionKind, duration: number, targetId?: number, hand?: Hand): UnitAction {
    if (u.action) {
      const dropped = this.cancelToken(u.action.token);
      if (dropped > 0) this.emit({ type: 'cancel', t: this.time, unit: u.id, action: u.action.kind, dropped });
    }
    const a: UnitAction = { kind, start: this.time, end: this.time + duration, token: ++this.tokenSeq, targetId, hand };
    u.action = a;
    this.setMoving(u, false);
    this.emit({ type: 'action', t: this.time, unit: u.id, action: kind, hand });
    return a;
  }

  private startBasic(h: Unit, target: Unit): void {
    if (h.dragon) {
      h.basicSwings++;
      if (h.basicSwings % SKILL_TUNING.balongtrao.every === 0) {
        this.startUppercut(h, target);
        return;
      }
    }
    const hand = h.nextHand;
    h.nextHand = hand === 'L' ? 'R' : 'L';
    const tune = SKILL_TUNING.basic;
    const a = this.beginAction(h, 'basic', BASIC_DURATION, target.id, hand);
    h.nextAttack = this.time + h.attackInterval / this.attackSpeed(h);
    const at = hand === 'L' ? tune.jabHitAt : tune.crossHitAt;
    const mult = hand === 'L' ? tune.jabMult : tune.crossMult;
    this.schedule(a.start + at, a.token, () => {
      const t = this.resolveTarget(h, a);
      if (t) this.dealDamage(h, t, mult, hand === 'L' ? 'jab' : 'cross', hand);
      else this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: hand === 'L' ? 'jab' : 'cross' });
    });
  }

  private startCombo(h: Unit, target: Unit): void {
    const a = this.beginAction(h, 'combo', COMBO.duration, target.id);
    this.comboHitsThisAction = 0;
    for (const hit of COMBO.hits) {
      this.schedule(a.start + hit.at, a.token, () => {
        const t = this.resolveTarget(h, a);
        if (t) {
          this.dealDamage(h, t, hit.mult, hit.kind, hit.hand, hit.index);
          this.comboHitsThisAction++;
          this.maxComboHits = Math.max(this.maxComboHits, this.comboHitsThisAction);
        } else {
          this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: hit.kind, index: hit.index });
        }
      });
    }
    // hồi chiêu tính từ lúc chuỗi kết thúc
    h.cooldowns.combo = a.end + SKILL_TUNING.bachliet.cooldown;
    h.nextAttack = a.end + 200;
  }

  /** Mục tiêu ban đầu nếu còn sống và trong tầm; nếu mục tiêu cũ đã gục thì xoay mặt sang đối thủ gần nhất. */
  private resolveTarget(u: Unit, a: UnitAction): Unit | null {
    const first = a.targetId ? this.unit(a.targetId) : undefined;
    const reach = this.reach(u) * 1.6;
    if (first && first.alive && this.dist(u, first) <= reach) return first;
    const n = this.nearest(u);
    if (!n || this.dist(u, n) > reach) return null;
    if (n.id !== a.targetId) {
      a.targetId = n.id;
      this.face(u, n.x - u.x, 1);
    }
    return n;
  }

  private startUltimate(): void {
    const h = this.hero;
    const tune = SKILL_TUNING.thienlong;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    h.energy -= tune.cost;
    h.cooldowns.ultimate = this.time + tune.cooldown;
    const a = this.beginAction(h, 'ultimate', tune.castTime, target?.id);
    this.schedule(a.start + tune.hitAt, a.token, () => {
      // rồng vàng lao theo hướng mặt, trúng mọi đối thủ trong dải phía trước, mỗi đối thủ một lần
      for (const e of this.foes(h)) {
        const dx = (e.x - h.x) * h.facing;
        if (dx > -30 && dx < tune.length && Math.abs(e.y - h.y) < tune.width / 2 + 30) this.dealDamage(h, e, tune.mult, 'ultimate');
      }
    });
    h.nextAttack = a.end;
  }

  private startTransform(): void {
    const h = this.hero;
    const tune = SKILL_TUNING.longhoa;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    const a = this.beginAction(h, 'transform', tune.castTime);
    h.cooldowns.dragon = a.end + tune.toggleCooldown;
    // hiệu lực bắt đầu khi biến hình xong; mã riêng để huỷ hành động không làm mất hiệu lực
    const buffToken = ++this.tokenSeq;
    this.schedule(a.end, buffToken, () => {
      // Đổi sang tướng khác giữa lúc biến hình thì bỏ, đừng biến tướng mới thành rồng.
      if (this.ended || !h.alive || this.heroId !== 'kael') return;
      h.dragon = true;
      h.scale = tune.scale;
      this.emit({ type: 'transform', t: this.time, unit: h.id, on: true });
    });
    h.nextAttack = a.end;
  }

  /** Bấm Long Hóa khi đang là rồng: trở về hình người ngay, chờ một nhịp ngắn mới bấm lại được. */
  private toggleOffDragon(): void {
    this.revertTransform();
    this.hero.cooldowns.dragon = this.time + SKILL_TUNING.longhoa.toggleCooldown;
  }

  private revertTransform(): void {
    const h = this.hero;
    if (!h.dragon) return;
    h.dragon = false;
    h.scale = 1;
    h.basicSwings = 0;
    if (h.frenzy) {
      h.frenzy = false;
      this.emit({ type: 'dragonFx', t: this.time, unit: h.id, fx: 'frenzyOff', x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });
    }
    if (h.action?.kind === 'dragonRampage') {
      this.cancelToken(h.action.token);
      h.action = null;
    }
    this.emit({ type: 'transform', t: this.time, unit: h.id, on: false });
  }

  // ------------------------------------------------------------ Kael dạng rồng

  /** Phần máu đã mất, 0 đến 1 (Dã Long Huyết). */
  private missingHp(u: Unit): number {
    return Math.max(0, Math.min(1, 1 - u.hp / u.maxHp));
  }

  /** Dã Long Huyết: rồng dưới ngưỡng máu thì Cuồng Bạo, gỡ mọi khống chế đang dính. */
  private updateFrenzy(): void {
    const h = this.hero;
    const on = h.dragon && this.can(h.level, 'huyetmach') && h.hp / h.maxHp < SKILL_TUNING.dalong.frenzyHp;
    if (on === h.frenzy) return;
    h.frenzy = on;
    if (on) {
      h.rootedUntil = 0;
      h.stunnedUntil = 0;
    }
    this.emit({ type: 'dragonFx', t: this.time, unit: h.id, fx: on ? 'frenzyOn' : 'frenzyOff', x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });
  }

  /** Đối thủ mạnh nhất (máu tối đa lớn nhất, bằng nhau thì gần hơn): đích của Long Thần Nhất Quyền. */
  private strongestFoe(h: Unit): Unit | null {
    let best: Unit | null = null;
    for (const o of this.foes(h)) {
      if (!best || o.maxHp > best.maxHp || (o.maxHp === best.maxHp && this.dist(h, o) < this.dist(h, best))) best = o;
    }
    return best;
  }

  /** Bá Long Trảo Quyền: cú thứ 4 là đấm móc tay phải, hất địch thường lên không. */
  private startUppercut(h: Unit, target: Unit): void {
    const tune = SKILL_TUNING.balongtrao;
    const a = this.beginAction(h, 'basic', tune.duration, target.id, 'R');
    a.variant = 'upper';
    h.nextHand = 'L';
    h.nextAttack = this.time + tune.duration + 60;
    this.schedule(a.start + tune.hitAt, a.token, () => {
      const t = this.resolveTarget(h, a);
      if (!t) {
        this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: 'cross' });
        return;
      }
      this.dealDamage(h, t, tune.mult, 'dragonUpper', 'R');
      // Boss nặng quá, không hất lên được.
      if (t.alive && !this.isBoss(t)) t.stunnedUntil = Math.max(t.stunnedUntil, this.time + tune.airMs);
    });
  }

  /** Cuồng Long Loạn Vũ: mỗi nhịp đánh mọi địch quanh thân, càng đông càng nặng. */
  private startRampage(h: Unit, target: Unit): void {
    const tune = SKILL_TUNING.cuonglong;
    const a = this.beginAction(h, 'dragonRampage', tune.duration, target.id);
    this.comboHitsThisAction = 0;
    for (let i = 0; i < tune.hits; i++) {
      const hand: Hand = i % 2 === 0 ? 'L' : 'R';
      this.schedule(a.start + tune.firstAt + i * tune.gap, a.token, () => {
        const radius = this.reach(h) * tune.radius;
        const near = this.foes(h).filter((e) => Math.abs(e.x - h.x) <= radius + Math.max(0, this.bodyGap(h, e) - 58) && Math.abs(e.y - h.y) <= ATTACK_DY * 1.6);
        if (!near.length) {
          this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: 'flurry', index: i + 1 });
          return;
        }
        const crowd = Math.min(near.length, tune.crowdMax);
        const mult = tune.mult * (1 + tune.crowdBonus * (crowd - 1));
        // Quay mặt về phía đông địch hơn cho cú kế tiếp.
        const right = near.filter((e) => e.x >= h.x).length;
        this.face(h, right * 2 >= near.length ? 1 : -1, 0);
        for (const e of near) this.dealDamage(h, e, mult, 'dragonRampage', hand, i + 1);
        this.comboHitsThisAction++;
        this.maxComboHits = Math.max(this.maxComboHits, this.comboHitsThisAction);
      });
    }
    h.cooldowns.combo = a.end + tune.cooldown;
    h.nextAttack = a.end + 150;
  }

  /**
   * Long Thần Nhất Quyền. Mốc (ms từ lúc bấm): Tĩnh 0, Mở mắt `still`, Lướt tới `still+eyes`, chạm ngực ở `contact`,
   * Ngưng tới `burst` (sát thương và sóng quyền), rồi hồi thế. Chiến trường đứng yên tới `burst`;
   * nếu cú đấm hạ gục đích thì dừng thêm `killPause`.
   */
  private startGodFist(): void {
    const h = this.hero;
    const g = SKILL_TUNING.longthan;
    const target = this.strongestFoe(h);
    if (!target) return;
    h.energy -= g.cost;
    h.cooldowns.ultimate = this.time + g.cooldown;
    const dashAt = g.still + g.eyes;
    const contact = dashAt + g.dash;
    const burst = contact + g.freeze;
    const total = burst + g.recover;
    const facing: 1 | -1 = target.x >= h.x ? 1 : -1;
    h.facing = facing;
    const a = this.beginAction(h, 'dragonGodFist', total, target.id);
    // Đứng sát trước mặt đích, phía Kael đang đứng; sát mép sân thì sang phía bên kia.
    const stand = this.reachTo(h, target) - 18;
    let toX = target.x - facing * stand;
    if (toX < 40 || toX > ARENA.width - 40) toX = target.x + facing * stand;
    toX = Math.min(ARENA.width - 40, Math.max(40, toX));
    const toY = target.y;
    a.dash = { fromX: h.x, fromY: h.y, toX, toY, startOffset: dashAt, endOffset: contact };
    h.dodgeFrom = this.time;
    h.dodgeUntil = a.end;
    this.cinematicUntil = a.start + burst;
    this.cinematicBy = h.id;
    const fx = (kind: DragonFxKind, x: number, y: number, tx: number, ty: number) =>
      this.emit({ type: 'dragonFx', t: this.time, unit: h.id, fx: kind, x, y, toX: tx, toY: ty, facing: h.facing, targetId: target.id });
    fx('godStill', h.x, h.y, h.x, h.y);
    this.schedule(a.start + g.still, a.token, () => fx('godEyes', h.x, h.y, h.x, h.y));
    this.schedule(a.start + dashAt, a.token, () => {
      const f: 1 | -1 = target.x >= h.x ? 1 : -1;
      h.facing = f;
      fx('godDash', h.x, h.y, toX, toY);
    });
    this.schedule(a.start + contact, a.token, () => {
      h.facing = target.x >= h.x ? 1 : -1;
      fx('godFreeze', h.x, h.y, target.x, target.y);
    });
    this.schedule(a.start + burst, a.token, () => {
      const f = h.facing;
      const ox = target.alive ? target.x : h.x + f * stand;
      const oy = target.alive ? target.y : h.y;
      fx('godBurst', ox, oy, ox + f * g.waveLength, oy);
      const struck: Unit[] = [];
      if (target.alive) {
        this.dealDamage(h, target, g.mult, 'dragonGodFist', 'R');
        struck.push(target);
      }
      for (const e of this.foes(h)) {
        if (e === target) continue;
        const dx = (e.x - ox) * f;
        if (dx > -40 && dx < g.waveLength && Math.abs(e.y - oy) < g.waveWidth / 2 + 30) {
          this.dealDamage(h, e, g.waveMult, 'dragonGodWave', 'R');
          struck.push(e);
        }
      }
      for (const e of struck) if (e.alive) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + g.stunMs);
      if (!target.alive) {
        this.cinematicUntil = this.time + g.killPause;
        this.cinematicBy = h.id;
        fx('godKill', h.x, h.y, ox, oy);
      }
    });
    h.nextAttack = a.end;
  }

  private autoShield(): void {
    const h = this.hero;
    if (h.shield > 0 && this.time >= h.shieldUntil) {
      h.shield = 0;
      this.emit({ type: 'shield', t: this.time, unit: h.id, amount: 0, on: false });
    }
    if (this.heroId === 'vanlong') {
      // Vân Long Hộ Thể: máu dưới ngưỡng thì cuộn mây che thân.
      if (!this.can(h.level, 'vanlonghothe')) return;
      const vt = VANLONG_TUNING.vanlonghothe;
      if (this.time < h.cooldowns.shield || h.hp / h.maxHp >= vt.hpThreshold) return;
      h.shield = Math.round(h.maxHp * vt.shieldPct);
      h.shieldUntil = this.time + vt.duration;
      h.cooldowns.shield = this.time + vt.cooldown;
      this.emit({ type: 'shield', t: this.time, unit: h.id, amount: h.shield, on: true });
      return;
    }
    if (this.heroId === 'lubu') {
      if (!this.can(h.level, 'chienthan')) return;
      const ct = LUBU_TUNING.chienthan;
      if (this.time < h.cooldowns.shield || h.hp / h.maxHp >= ct.hpThreshold) return;
      h.shield = Math.round(h.maxHp * ct.shieldPct);
      h.shieldUntil = this.time + ct.duration;
      h.cooldowns.shield = this.time + ct.cooldown;
      this.emit({ type: 'shield', t: this.time, unit: h.id, amount: h.shield, on: true });
      return;
    }
    // Dạng rồng không có khiên: Long Bộ Tá Lực thay Long Lân Hộ Thể và luôn bật (xem parryActive).
    if (h.dragon) return;
    const tune = SKILL_TUNING.longlan;
    if (!this.can(h.level, 'longlan')) return;
    if (this.time < h.cooldowns.shield || h.hp / h.maxHp >= tune.hpThreshold) return;
    h.shield = Math.round(h.maxHp * tune.shieldPct);
    h.shieldUntil = this.time + tune.duration;
    h.cooldowns.shield = this.time + tune.cooldown;
    this.emit({ type: 'shield', t: this.time, unit: h.id, amount: h.shield, on: true });
  }

  // ------------------------------------------------------------ Lữ Bố & Chú Cuội

  private dashPosition(u: Unit, d: DashMove, elapsed: number): void {
    const back = d.windBack ?? 0;
    const dir = Math.sign(d.toX - d.fromX) || u.facing;
    const startX = d.fromX - dir * back;
    if (elapsed <= d.startOffset) {
      // Lùi lấy đà (nếu có), giảm tốc dần ở cuối pha.
      const k = back > 0 ? 1 - Math.pow(1 - Math.min(1, elapsed / Math.max(1, d.startOffset)), 2) : 0;
      u.x = d.fromX - dir * back * k;
      u.y = d.fromY;
      return;
    }
    if (elapsed >= d.endOffset) {
      u.x = d.toX;
      u.y = d.toY;
      return;
    }
    const raw = (elapsed - d.startOffset) / Math.max(1, d.endOffset - d.startOffset);
    const e = 1 - Math.pow(1 - raw, 2.4);
    u.x = startX + (d.toX - startX) * e;
    u.y = d.fromY + (d.toY - d.fromY) * e;
  }

  private startLubuBasic(h: Unit, target: Unit): void {
    const t = LUBU_TUNING.basic;
    const a = this.beginAction(h, 'lubuBasic', t.duration, target.id);
    h.nextAttack = this.time + h.attackInterval / this.attackSpeed(h);
    this.schedule(a.start + t.hitAt, a.token, () => {
      const tgt = this.resolveTarget(h, a);
      if (tgt) this.dealDamage(h, tgt, t.mult, 'lubuBasic');
      else this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: 'jab' });
    });
  }

  // ------------------------------------------------------------ Vân Long

  /** Đánh thường Thủy Tức: phun tia nước, trúng ở hitAt (tầm xa nên không lướt tới). */
  private startVanlongBasic(h: Unit, target: Unit): void {
    const t = VANLONG_TUNING.basic;
    const a = this.beginAction(h, 'vanlongBasic', t.duration, target.id);
    h.nextAttack = this.time + h.attackInterval / this.attackSpeed(h);
    this.schedule(a.start + t.hitAt, a.token, () => {
      const tgt = this.resolveTarget(h, a);
      if (tgt) this.dealDamage(h, tgt, t.mult, 'vanlongBasic');
      else this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: 'jab' });
    });
  }

  /** Chiêu 1 Vân Long: Thủy Long Quyển. Vòi nước xoáy trước mặt, mỗi nhịp gây sát thương và kéo đối thủ về phía rồng. */
  private startVanlongSkill1(): void {
    const h = this.hero;
    const c = VANLONG_TUNING.thuylongquyen;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    // Tâm xoáy luôn cách rồng ít nhất một bán kính để vòi nước không đè lên chính rồng khi đối thủ đứng sát;
    // vùng trúng đòn vẫn phủ từ trước mặt rồng tới tâm xoáy nên đối thủ đứng sát vẫn bị cuốn.
    const gap = target && Math.abs(target.x - h.x) <= c.reach + c.radius ? Math.max(c.radius, Math.abs(target.x - h.x)) : c.reach;
    const cx = Math.min(ARENA.width - 40, Math.max(40, h.x + h.facing * gap));
    const cy = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, target.y)) : h.y;

    h.cooldowns.skill1 = this.time + c.cooldown;
    const a = this.beginAction(h, 'vanlongSkill1', c.duration, target?.id);
    h.nextAttack = a.end + 80;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'vanlong', slot: 1, x: h.x, y: h.y, toX: cx, toY: cy, facing: h.facing });

    let hitAny = false;
    // Giữ hướng lúc thi triển: rồng có quay người giữa chừng thì vòi nước vẫn ở chỗ cũ.
    const dir = h.facing;
    for (let k = 0; k < c.ticks; k++) {
      this.schedule(a.start + c.firstTickAt + k * c.tickEvery, a.token, () => {
        for (const e of this.foes(h)) {
          // Vòi nước quét cả vùng trước mặt rồng (tới tâm xoáy + bán kính), nên đối thủ bị kéo lại gần vẫn còn trong xoáy.
          const fwd = (e.x - h.x) * dir;
          if (fwd < -20 || fwd > Math.abs(cx - h.x) + c.radius || Math.abs(e.y - cy) > c.radius * 0.6) continue;
          hitAny = true;
          this.dealDamage(h, e, c.multPerTick, 'vanlongVortex');
          if (!e.alive) continue;
          // Kéo về phía rồng nhưng không kéo qua rồng và không gần hơn minGap.
          const side = Math.sign(e.x - h.x) || dir;
          const gap = Math.abs(e.x - h.x);
          const pulled = Math.max(c.minGap, gap - c.pullPx);
          if (pulled < gap) e.x = Math.min(ARENA.width - this.edge(e), Math.max(this.edge(e), h.x + side * pulled));
        }
        if (k === c.ticks - 1 && hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
      });
    }
  }

  /** Sát thương một tia Long Châu Lôi Kích với `pearl` tầng sấm (0 tầng vẫn bắn được, mạnh thấp nhất). */
  static longchauMult(pearl: number): number {
    const c = VANLONG_TUNING.longchau;
    const p = Math.max(0, Math.min(c.maxPearl, Math.floor(pearl) || 0));
    return c.baseMult + c.perPearl * p;
  }

  /** Chiêu 2 Vân Long: Long Châu Lôi Kích. Ngọc phóng sét nhảy qua các đối thủ gần nhau, mạnh theo số tầng đã nạp. */
  private startVanlongSkill2(): void {
    const h = this.hero;
    const c = VANLONG_TUNING.longchau;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.cooldowns.skill2 = this.time + c.cooldown;
    const a = this.beginAction(h, 'vanlongSkill2', c.duration, target?.id);
    h.nextAttack = a.end + 80;
    const toX = target ? target.x : h.x + h.facing * c.range;
    const toY = target ? target.y : h.y;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'vanlong', slot: 2, x: h.x, y: h.y, toX, toY, facing: h.facing });

    this.schedule(a.start + c.hitAt, a.token, () => {
      let mult = BattleSim.longchauMult(h.pearl);
      h.pearl = 0;
      let from: Unit = h;
      const struck = new Set<number>();
      for (let i = 0; i < c.chainTargets; i++) {
        let next: Unit | null = null;
        let bd = Infinity;
        for (const e of this.foes(h)) {
          if (struck.has(e.id)) continue;
          const d = this.dist(from, e);
          if (d <= (i === 0 ? c.range : c.chainRadius) && d < bd) {
            bd = d;
            next = e;
          }
        }
        if (!next) break;
        struck.add(next.id);
        this.dealDamage(h, next, mult, 'vanlongBolt');
        mult *= c.chainFalloff;
        from = next;
      }
      if (struck.size) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  }

  /** Chiêu 3 (Tuyệt kỹ) Vân Long: Cửu Thiên Lôi Vũ. Mưa sấm trút từng đợt xuống mọi đối thủ trên chiến trường. */
  private startVanlongSkill3(): void {
    const h = this.hero;
    const c = VANLONG_TUNING.cuuthienloivu;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.energy = Math.max(0, h.energy - c.cost);
    h.cooldowns.ultimate = this.time + c.cooldown;
    const a = this.beginAction(h, 'vanlongSkill3', c.duration, target?.id);
    h.nextAttack = a.end + 100;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'vanlong', slot: 3, x: h.x, y: h.y, toX: ARENA.width / 2, toY: h.y, facing: h.facing });

    for (let k = 0; k < c.strikes; k++) {
      // Hẹn giờ không gắn token: mây sấm đã gọi thì vẫn trút xuống dù rồng bị ngắt động tác.
      this.schedule(a.start + c.firstStrikeAt + k * c.strikeEvery, 0, () => {
        if (this.ended || !h.alive) return;
        const last = k === c.strikes - 1;
        for (const e of this.foes(h)) {
          this.dealDamage(h, e, c.multPerStrike, 'vanlongStorm');
          // Đợt sấm cuối làm choáng.
          if (last && e.alive) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + c.lastStrikeStunMs);
        }
      });
    }
  }

  /** Chiêu 1 Lữ Bố: Xích Thố Đột Kích — lao nhanh đâm xuyên Phương Thiên Họa Kích + đẩy lùi nhẹ. */
  private startLubuSkill1(): void {
    const h = this.hero;
    const c = LUBU_TUNING.xichtho;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    const fromX = h.x;
    const fromY = h.y;
    const toX = Math.min(ARENA.width - 44, Math.max(44, fromX + h.facing * c.dashDist));
    const toY = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, fromY + Math.max(-55, Math.min(55, target.y - fromY)))) : fromY;

    h.cooldowns.skill1 = this.time + c.cooldown;
    const a = this.beginAction(h, 'lubuSkill1', c.duration, target?.id);
    a.dash = { fromX, fromY, toX, toY, startOffset: c.dashStart, endOffset: c.dashEnd };
    h.nextAttack = a.end + 80;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'lubu', slot: 1, x: fromX, y: fromY, toX, toY, facing: h.facing });

    this.schedule(a.start + c.hitAt, a.token, () => {
      const minX = Math.min(fromX, toX) - 42;
      const maxX = Math.max(fromX, toX) + 68;
      let hitAny = false;
      for (const e of this.foes(h)) {
        const midY = (fromY + toY) * 0.5;
        if (e.x >= minX && e.x <= maxX && Math.abs(e.y - midY) <= c.corridorHalfY) {
          hitAny = true;
          this.dealDamage(h, e, c.mult, 'lubuSkill1');
          if (e.alive) {
            e.x = Math.min(ARENA.width - this.edge(e), Math.max(this.edge(e), e.x + h.facing * c.knockbackPx));
          }
        }
      }
      if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  }

  /** Chiêu 2 Lữ Bố: Bá Vương Trảm — đứng đất vung kích phóng sóng trăng khuyết lửa + thiêu đốt. */
  private startLubuSkill2(): void {
    const h = this.hero;
    const c = LUBU_TUNING.bavuong;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.cooldowns.skill2 = this.time + c.cooldown;
    const a = this.beginAction(h, 'lubuSkill2', c.duration, target?.id);
    h.nextAttack = a.end + 80;
    const endWaveX = Math.min(ARENA.width - 30, Math.max(30, h.x + h.facing * c.waveRange));
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'lubu', slot: 2, x: h.x, y: h.y, toX: endWaveX, toY: h.y, facing: h.facing });

    this.schedule(a.start + c.hitAt, a.token, () => {
      let hitAny = false;
      const ticks = Math.floor(c.burnDuration / c.burnTickMs);
      for (const e of this.foes(h)) {
        const dx = (e.x - h.x) * h.facing;
        if (dx >= -25 && dx <= c.waveRange && Math.abs(e.y - h.y) <= c.waveHalfY) {
          hitAny = true;
          this.dealDamage(h, e, c.mult, 'lubuSkill2');
          if (e.alive) {
            e.burnUntil = Math.max(e.burnUntil, this.time + c.burnDuration);
            for (let k = 1; k <= ticks; k++) {
              this.schedule(this.time + k * c.burnTickMs, 0, () => {
                if (!this.ended && h.alive && e.alive) this.dealDamage(h, e, c.burnMultPerTick, 'lubuBurn');
              });
            }
          }
        }
      }
      if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  }

  /** Chiêu 3 (Tuyệt kỹ) Lữ Bố: Ma Thần Giáng Thế — tụ hắc-huyết khí -> nhảy cao -> nện xuống gây choáng. */
  private startLubuSkill3(): void {
    const h = this.hero;
    const c = LUBU_TUNING.mathan;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.energy = Math.max(0, h.energy - c.cost);
    h.cooldowns.ultimate = this.time + c.cooldown;
    const fromX = h.x;
    const fromY = h.y;
    let toX = fromX + h.facing * 150;
    let toY = fromY;
    if (target) {
      const rawDx = target.x - h.facing * 42 - fromX;
      const clampedDx = Math.max(-c.maxLeapDist, Math.min(c.maxLeapDist, rawDx));
      toX = Math.min(ARENA.width - 48, Math.max(48, fromX + clampedDx));
      toY = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, target.y));
    }

    const a = this.beginAction(h, 'lubuSkill3', c.duration, target?.id);
    a.dash = { fromX, fromY, toX, toY, startOffset: c.chargeEnd, endOffset: c.slamAt };
    h.dodgeFrom = a.start;
    h.dodgeUntil = a.start + c.slamAt + 80;
    h.nextAttack = a.end + 100;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'lubu', slot: 3, x: fromX, y: fromY, toX, toY, facing: h.facing });

    this.schedule(a.start + c.slamAt, a.token, () => {
      for (const e of this.foes(h)) {
        if (this.dist(h, e) <= c.radius) {
          this.dealDamage(h, e, c.mult, 'lubuSkill3');
          if (e.alive) {
            e.stunnedUntil = Math.max(e.stunnedUntil, this.time + c.stunMs);
            if (e.action) {
              this.cancelToken(e.action.token);
              e.action = null;
            }
            this.setMoving(e, false);
          }
        }
      }
    });
  }

  // ------------------------------------------------------------ Diệp Phàm

  /** Thánh Thể Quyền: chuỗi 3 đấm luân phiên hai tay, đòn 3 nặng và đẩy lùi. Ở dạng Thánh Thể mỗi cú có sóng vàng đánh lan. */
  private startDiephamBasic(h: Unit, target: Unit): void {
    const t = DIEPHAM_TUNING.basic;
    const step = h.basicSwings % 3;
    h.basicSwings++;
    const heavy = step === 2;
    const dur = heavy ? t.heavyDuration : t.duration;
    const hitAt = heavy ? t.heavyHitAt : t.hitAt;
    const a = this.beginAction(h, 'diephamBasic', dur, target.id, step === 0 ? 'L' : 'R');
    if (heavy) {
      // Cú 3: lùi lấy đà rồi bật người lao tới, dừng ngay trước mục tiêu.
      this.face(h, target.x - h.x, 1);
      const stopX = target.x - h.facing * Math.min(h.range * 0.72, 64);
      const dist = Math.max(0, Math.min(t.lungeMax, (stopX - h.x) * h.facing));
      const toX = Math.min(ARENA.width - 44, Math.max(44, h.x + h.facing * dist));
      a.dash = { fromX: h.x, fromY: h.y, toX, toY: h.y, startOffset: t.backEnd, endOffset: t.heavyHitAt - 20, windBack: t.backPx };
    }
    // Khung hình biết đòn thứ mấy qua basicSwings (đã tăng ở trên).
    h.nextAttack = this.time + (heavy ? h.attackInterval * 1.25 : h.attackInterval * 0.78) / this.attackSpeed(h);
    this.schedule(a.start + hitAt, a.token, () => {
      const tgt = this.resolveTarget(h, a);
      if (!tgt) {
        this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: heavy ? 'cross' : 'jab' });
        return;
      }
      this.dealDamage(h, tgt, t.mults[step], heavy ? 'diephamHeavy' : 'diephamBasic', step === 0 ? 'L' : 'R', step);
      if (heavy && tgt.alive && !this.isBoss(tgt)) {
        tgt.x = Math.min(ARENA.width - this.edge(tgt), Math.max(this.edge(tgt), tgt.x + h.facing * t.knockbackPx));
      }
      if (this.isSaint(h)) {
        // Thánh Quyền Băng Thiên: sóng vàng bay tiếp về phía trước, trúng mọi địch khác trên đường.
        const w = DIEPHAM_TUNING.bangthien;
        const fromX = h.x + h.facing * 40;
        const toX = Math.min(ARENA.width - 20, Math.max(20, fromX + h.facing * w.waveRange));
        this.emit({ type: 'saintFx', t: this.time, unit: h.id, fx: 'wave', x: fromX, y: h.y, toX, facing: h.facing, delay: 0 });
        for (const e of this.foes(h)) {
          if (e === tgt) continue;
          const dx = (e.x - fromX) * h.facing;
          if (dx >= -30 && dx <= w.waveRange && Math.abs(e.y - h.y) <= w.waveHalfY) this.dealDamage(h, e, w.waveMult, 'diephamSplash');
        }
      }
    });
  }

  /** Chiêu 1: Hành Tự Bí — lướt chớp xuyên hàng địch, trúng mọi kẻ trên đường. */
  private startDiephamSkill1(): void {
    const h = this.hero;
    const c = DIEPHAM_TUNING.hanhtubi;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    const fromX = h.x;
    const fromY = h.y;
    const toX = Math.min(ARENA.width - 44, Math.max(44, fromX + h.facing * c.dashDist));
    const toY = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, fromY + Math.max(-60, Math.min(60, target.y - fromY)))) : fromY;

    if (this.time < h.dashRecastUntil) {
      // Lướt lần hai: hết lượt, chờ hồi chiêu tính từ lần lướt đầu.
      h.dashRecastUntil = 0;
      h.cooldowns.skill1 = Math.max(this.time + c.duration, h.dashCdEnd);
    } else {
      // Lướt lần đầu: được bấm lại trong recastMs sau khi lướt xong.
      h.dashCdEnd = this.time + c.cooldown;
      h.dashRecastUntil = this.time + c.duration + c.recastMs;
      h.cooldowns.skill1 = this.time + c.duration;
    }
    const a = this.beginAction(h, 'diephamSkill1', c.duration, target?.id);
    a.dash = { fromX, fromY, toX, toY, startOffset: c.dashStart, endOffset: c.dashEnd };
    h.dodgeFrom = a.start + c.dashStart;
    h.dodgeUntil = a.start + c.dashEnd;
    h.nextAttack = a.end + 60;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'diepham', slot: 1, x: fromX, y: fromY, toX, toY, facing: h.facing });

    this.schedule(a.start + c.hitAt, a.token, () => {
      const minX = Math.min(fromX, toX) - 30;
      const maxX = Math.max(fromX, toX) + 40;
      const midY = (fromY + toY) * 0.5;
      let hitAny = false;
      for (const e of this.foes(h)) {
        if (e.x >= minX && e.x <= maxX && Math.abs(e.y - midY) <= c.corridorHalfY) {
          hitAny = true;
          this.dealDamage(h, e, c.mult, 'diephamSkill1');
        }
      }
      if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  }

  /** Chiêu 2: Lục Đạo Luân Hồi Quyền — 6 cú đấm tại chỗ, cú cuối luân bàn lớn hất tung và choáng. */
  private startDiephamSkill2(): void {
    const h = this.hero;
    const c = DIEPHAM_TUNING.lucdao;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.cooldowns.skill2 = this.time + c.cooldown;
    const a = this.beginAction(h, 'diephamSkill2', c.duration, target?.id);
    h.nextAttack = a.end + 80;
    const endX = Math.min(ARENA.width - 30, Math.max(30, h.x + h.facing * c.range));
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'diepham', slot: 2, x: h.x, y: h.y, toX: endX, toY: h.y, facing: h.facing });

    const last = c.punchTimes.length - 1;
    c.punchTimes.forEach((at, i) => {
      this.schedule(a.start + at, a.token, () => {
        let hitAny = false;
        if (i < last) {
          for (const e of this.foes(h)) {
            const dx = (e.x - h.x) * h.facing;
            if (dx >= -20 && dx <= c.range && Math.abs(e.y - h.y) <= c.halfY) {
              hitAny = true;
              this.dealDamage(h, e, c.smallMult, 'diephamSkill2', i % 2 === 0 ? 'L' : 'R', i);
            }
          }
        } else {
          // Luân bàn lớn nổ ở mục tiêu gần nhất phía trước (hoặc giữa tầm đánh).
          const front = this.foes(h).filter((e) => (e.x - h.x) * h.facing >= -20 && (e.x - h.x) * h.facing <= c.range && Math.abs(e.y - h.y) <= c.halfY);
          front.sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x));
          const cx = front[0]?.x ?? h.x + h.facing * c.range * 0.5;
          const cy = front[0]?.y ?? h.y;
          for (const e of this.foes(h)) {
            if (Math.hypot(e.x - cx, (e.y - cy) * 2) <= c.finalRadius) {
              hitAny = true;
              this.dealDamage(h, e, c.finalMult, 'diephamFinal', 'R', i);
              if (e.alive) {
                e.stunnedUntil = Math.max(e.stunnedUntil, this.time + c.stunMs);
                if (!this.isBoss(e)) e.x = Math.min(ARENA.width - this.edge(e), Math.max(this.edge(e), e.x + h.facing * c.launchPx));
                if (e.action) {
                  this.cancelToken(e.action.token);
                  e.action = null;
                }
                this.setMoving(e, false);
              }
            }
          }
        }
        if (hitAny && i === last) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
      });
    });
  }

  /** Chiêu 3: Hoang Cổ Thánh Thể Hiển Hóa — khựng tụ khí, bùng sóng vàng, rồi ở dạng Thánh Thể tới khi bấm lại phím 3. */
  private startDiephamSkill3(): void {
    const h = this.hero;
    const c = DIEPHAM_TUNING.hienhoa;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.cooldowns.ultimate = this.time + c.cooldown;
    const a = this.beginAction(h, 'diephamSkill3', c.castDuration, target?.id);
    h.dodgeFrom = a.start;
    h.dodgeUntil = a.end;
    h.nextAttack = a.end + 60;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'diepham', slot: 3, x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });

    this.schedule(a.start + c.burstAt, a.token, () => {
      h.saint = true;
      h.scale = c.sizeMult;
      h.cooldowns.skill1 = Math.min(h.cooldowns.skill1, this.time);
      h.cooldowns.skill2 = Math.min(h.cooldowns.skill2, this.time);
      this.emit({ type: 'saint', t: this.time, unit: h.id, on: true });
      for (const e of this.foes(h)) {
        if (this.dist(h, e) <= c.burstRadius) {
          this.dealDamage(h, e, c.burstMult, 'diephamSkill3');
          if (e.alive && !this.isBoss(e)) {
            const dir = e.x >= h.x ? 1 : -1;
            e.x = Math.min(ARENA.width - this.edge(e), Math.max(this.edge(e), e.x + dir * c.knockbackPx));
          }
        }
      }
    });
  }

  /** Hết năng lượng ở dạng Thánh Thể: chờ chiêu đang tung xong rồi tự trở về hình người. */
  private saintOutOfEnergy(): void {
    const h = this.hero;
    const k = h.action?.kind;
    if (k === 'diephamRevert' || k === 'diephamStomp' || k === 'diephamFists' || this.time < h.stunnedUntil) return;
    this.startDiephamRevert();
  }

  /** Phím 3 lúc đang là Thánh Thể: hào quang tan dần rồi trở lại hình người. */
  private startDiephamRevert(): void {
    const h = this.hero;
    const c = DIEPHAM_TUNING.hienhoa;
    h.cooldowns.ultimate = this.time + c.cooldown;
    const a = this.beginAction(h, 'diephamRevert', c.revertDuration);
    h.nextAttack = Math.max(h.nextAttack, a.end + 40);
    this.schedule(a.end - 1, a.token, () => this.endSaint());
  }

  /** Phím 1 dạng Thánh Thể: Thánh Hư Đạp Bộ — bật lên, dậm xuống chỗ đông địch nhất, hố vàng gây choáng. */
  private startDiephamStomp(): void {
    const h = this.hero;
    const c = DIEPHAM_TUNING.thanhhu;
    // Thánh Hư Đạp Bộ dùng chung ô phím 1: bỏ lượt lướt Hành Tự Bí lần hai còn chờ.
    h.dashRecastUntil = 0;
    // Chọn điểm đáp: kẻ địch có nhiều đồng đội đứng quanh nhất, trong tầm nhảy.
    const foes = this.foes(h).filter((e) => Math.hypot(e.x - h.x, e.y - h.y) <= c.reach);
    let best: Unit | null = null;
    let bestCount = -1;
    for (const e of foes) {
      const n = foes.filter((o) => Math.hypot(o.x - e.x, (o.y - e.y) * 2) <= c.clusterRadius).length;
      if (n > bestCount || (n === bestCount && best && this.dist(h, e) < this.dist(h, best))) {
        best = e;
        bestCount = n;
      }
    }
    const fromX = h.x;
    const fromY = h.y;
    let toX = best ? best.x - Math.sign(best.x - h.x || h.facing) * 30 : h.x + h.facing * 160;
    toX = Math.min(ARENA.width - 44, Math.max(44, toX));
    const toY = best ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, best.y)) : fromY;
    this.face(h, (best ? best.x : toX) - h.x, 1);

    h.cooldowns.skill1 = this.time + c.cooldown;
    const a = this.beginAction(h, 'diephamStomp', c.duration, best?.id);
    a.dash = { fromX, fromY, toX, toY, startOffset: c.jumpAt, endOffset: c.landAt };
    h.dodgeFrom = a.start + c.jumpAt;
    h.dodgeUntil = a.start + c.landAt;
    h.nextAttack = a.end + 60;
    this.emit({ type: 'saintFx', t: this.time, unit: h.id, fx: 'leap', x: fromX, y: fromY, toX, facing: h.facing, delay: c.jumpAt });

    this.schedule(a.start + c.landAt, a.token, () => {
      const cx = toX + h.facing * 20;
      this.emit({ type: 'saintFx', t: this.time, unit: h.id, fx: 'crater', x: cx, y: toY, toX: cx, facing: h.facing, delay: 0 });
      for (const e of this.foes(h)) {
        if (Math.hypot(e.x - cx, (e.y - toY) * 2) > c.radius) continue;
        this.dealDamage(h, e, c.mult, 'diephamStomp');
        if (e.alive) {
          e.stunnedUntil = Math.max(e.stunnedUntil, this.time + c.stunMs);
          if (e.action) {
            this.cancelToken(e.action.token);
            e.action = null;
          }
          this.setMoving(e, false);
        }
      }
    });
  }

  /** Phím 2 dạng Thánh Thể: Lục Đạo Thánh Quyền Lâm — đứng đấm thẳng, mỗi cú phóng một nắm đấm vàng khổng lồ bay chéo xuống chỗ địch. */
  private startDiephamFists(): void {
    const h = this.hero;
    const c = DIEPHAM_TUNING.quyenlam;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.cooldowns.skill2 = this.time + c.cooldown;
    const a = this.beginAction(h, 'diephamFists', c.duration, target?.id);
    h.nextAttack = a.end + 80;
    this.emit({ type: 'saintFx', t: this.time, unit: h.id, fx: 'call', x: h.x, y: h.y, toX: h.x + h.facing * c.range, facing: h.facing, delay: 0 });

    // Điểm rơi: lần lượt nhắm vào các kẻ địch trong tầm (gần trước), thiếu thì rải đều về phía trước.
    const inRange = this.foes(h)
      .filter((e) => (e.x - h.x) * h.facing >= -40 && (e.x - h.x) * h.facing <= c.range)
      .sort((p, q) => Math.abs(p.x - h.x) - Math.abs(q.x - h.x));
    const spots: { x: number; y: number }[] = [];
    for (let i = 0; i < c.fists; i++) {
      const e = inRange[i % Math.max(1, inRange.length)];
      if (e && i < inRange.length * 2) spots.push({ x: e.x + (i >= inRange.length ? h.facing * 26 : 0), y: e.y });
      else spots.push({ x: h.x + h.facing * (110 + (i * (c.range - 110)) / Math.max(1, c.fists - 1)), y: h.y + ((i % 3) - 1) * 40 });
    }
    spots.forEach((p, i) => {
      const x = Math.min(ARENA.width - 30, Math.max(30, p.x));
      const y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, p.y));
      const at = c.firstImpact + i * c.interval;
      this.emit({ type: 'saintFx', t: this.time, unit: h.id, fx: 'fist', x, y, toX: x, facing: h.facing, delay: at - c.flyMs });
      // Nắm đấm đã gọi ra thì vẫn rơi dù tướng bị ngắt chiêu (token 0).
      this.schedule(a.start + at, 0, () => {
        if (this.ended || !h.alive) return;
        for (const e of this.foes(h)) {
          if (Math.hypot(e.x - x, (e.y - y) * 2) <= c.radius) this.dealDamage(h, e, c.mult, 'diephamFist', undefined, i);
        }
      });
    });
  }

  /** Hết dạng Thánh Thể: trở lại hình người. */
  private endSaint(): void {
    const h = this.hero;
    if (!h.saint) return;
    h.saint = false;
    h.scale = 1;
    this.emit({ type: 'saint', t: this.time, unit: h.id, on: false });
  }

  private startChucuoiBasic(h: Unit, target: Unit): void {
    const t = CHUCUOI_TUNING.basic;
    const a = this.beginAction(h, 'chucuoiBasic', t.duration, target.id);
    h.nextAttack = this.time + h.attackInterval / this.attackSpeed(h);
    this.schedule(a.start + t.hitAt, a.token, () => {
      const tgt = this.resolveTarget(h, a);
      if (tgt) {
        h.basicSwings += 1;
        // Đòn đầu tiên sau Nguyệt Ảnh Lướt mạnh hơn.
        const empowered = this.time <= h.empoweredUntil;
        if (empowered) h.empoweredUntil = 0;
        this.dealDamage(h, tgt, t.mult * (empowered ? 1 + CHUCUOI_TUNING.nguyetanh.empoweredBonus : 1), 'chucuoiBasic');
        if (h.alive && this.can(h.level, 'hoithocayda') && h.basicSwings % CHUCUOI_TUNING.hoithocayda.everyHits === 0) {
          const gain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * CHUCUOI_TUNING.hoithocayda.healPct)));
          if (gain > 0) {
            h.hp += gain;
            this.emit({ type: 'heroHeal', t: this.time, unit: h.id, amount: gain });
          }
        }
      } else {
        this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: 'jab' });
      }
    });
  }

  /** Chiêu 1 Chú Cuội: Nguyệt Ảnh Lướt — lướt nhanh về trước chém Nguyệt Phủ + tăng tốc chạy ngắn. */
  private startChucuoiSkill1(): void {
    const h = this.hero;
    const c = CHUCUOI_TUNING.nguyetanh;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    const fromX = h.x;
    const fromY = h.y;
    const toX = Math.min(ARENA.width - 44, Math.max(44, fromX + h.facing * c.dashDist));
    const toY = target ? Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, fromY + Math.max(-52, Math.min(52, target.y - fromY)))) : fromY;

    h.cooldowns.skill1 = this.time + c.cooldown;
    h.hasteUntil = Math.max(h.hasteUntil, this.time + c.hasteMs);
    h.empoweredUntil = this.time + c.duration + c.empoweredMs;
    const a = this.beginAction(h, 'chucuoiSkill1', c.duration, target?.id);
    a.dash = { fromX, fromY, toX, toY, startOffset: c.dashStart, endOffset: c.dashEnd };
    h.nextAttack = a.end + 70;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'chucuoi', slot: 1, x: fromX, y: fromY, toX, toY, facing: h.facing });

    this.schedule(a.start + c.hitAt, a.token, () => {
      const minX = Math.min(fromX, toX) - 38;
      const maxX = Math.max(fromX, toX) + 64;
      const midY = (fromY + toY) * 0.5;
      let hitAny = false;
      for (const e of this.foes(h)) {
        if (e.x >= minX && e.x <= maxX && Math.abs(e.y - midY) <= c.corridorHalfY) {
          hitAny = true;
          this.dealDamage(h, e, c.mult, 'chucuoiSkill1');
        }
      }
      if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  }

  /** Chiêu 2 Chú Cuội: Trảm Cành Đa — vung rìu phóng sóng ánh trăng lá đa hình quạt + làm chậm địch. */
  private startChucuoiSkill2(): void {
    const h = this.hero;
    const c = CHUCUOI_TUNING.tramcanhda;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.cooldowns.skill2 = this.time + c.cooldown;
    const a = this.beginAction(h, 'chucuoiSkill2', c.duration, target?.id);
    h.nextAttack = a.end + 80;
    const endFanX = Math.min(ARENA.width - 30, Math.max(30, h.x + h.facing * c.fanRange));
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'chucuoi', slot: 2, x: h.x, y: h.y, toX: endFanX, toY: h.y, facing: h.facing });

    this.schedule(a.start + c.hitAt, a.token, () => {
      let hitAny = false;
      for (const e of this.foes(h)) {
        const dx = (e.x - h.x) * h.facing;
        if (dx < -20 || dx > c.fanRange) continue;
        const tSpan = Math.max(0, Math.min(1, dx / c.fanRange));
        const halfY = c.fanNearHalfY + (c.fanFarHalfY - c.fanNearHalfY) * tSpan;
        if (Math.abs(e.y - h.y) <= halfY) {
          hitAny = true;
          this.dealDamage(h, e, c.mult, 'chucuoiSkill2');
          if (e.alive) e.slowedUntil = Math.max(e.slowedUntil, this.time + c.slowMs);
        }
      }
      if (hitAny) h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + c.energyGain);
    });
  }

  /** Chiêu 3 (Tuyệt kỹ) Chú Cuội: Cây Đa Lên Trăng — mở Lãnh Địa Mặt Trăng điện ảnh 15 giây. */
  private startChucuoiSkill3(): void {
    const h = this.hero;
    const c = CHUCUOI_TUNING.caydalentrang;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);

    h.energy = Math.max(0, h.energy - c.cost);
    h.cooldowns.ultimate = this.time + c.cooldown;
    const a = this.beginAction(h, 'chucuoiSkill3', c.castDuration, target?.id);
    h.dodgeFrom = a.start;
    h.dodgeUntil = a.end;
    h.nextAttack = a.end + 60;
    const centerX = target ? (h.x + target.x) * 0.5 : ARENA.width * 0.5;
    const centerY = (ARENA.floorTop + ARENA.floorBottom) * 0.5;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'chucuoi', slot: 3, x: h.x, y: h.y, toX: centerX, toY: centerY, facing: h.facing });

    // Mở Lãnh Địa Mặt Trăng kéo dài đủ thời gian bất kể Chú Cuội đổi động tác sau khi đáp đất
    const domainToken = ++this.tokenSeq;
    this.schedule(a.start + c.ascendStartAt, domainToken, () => {
      if (this.ended || !h.alive) return;
      for (const e of this.foes(h)) {
        if (this.dist(h, e) <= 320 || Math.hypot(e.x - centerX, (e.y - centerY) * 1.6) <= 320) {
          this.dealDamage(h, e, c.openBurstMult, 'chucuoiSkill3');
        }
      }
      if (this.ended) return;
      const endAt = this.time + c.domainDuration;
      this.moonDomainUntil = endAt;
      this.emit({ type: 'moonDomain', t: this.time, on: true, duration: c.domainDuration, unit: h.id });

      for (let k = 1; k <= c.ticks; k++) {
        this.schedule(this.time + k * c.tickEveryMs, 0, () => {
          // Lãnh địa dài hơn hồi chiêu: mở lãnh địa mới thì các nhịp của lãnh địa cũ dừng, không đánh hai lần.
          if (this.ended || !h.alive || this.time > endAt + 5 || this.moonDomainUntil !== endAt) return;
          // 1) Kẻ địch chịu sát thương ánh trăng mỗi giây
          for (const foe of this.foes(h)) {
            this.dealDamage(h, foe, c.moonDotMult, 'moonDot');
          }
          if (this.ended) return;
          // 2) Chú Cuội và quân đoàn đồng minh được hồi máu mỗi giây
          const heroGain = Math.min(h.maxHp - h.hp, Math.max(1, Math.round(h.maxHp * c.heroHealPctPerSec)));
          if (heroGain > 0) {
            h.hp += heroGain;
            this.emit({ type: 'heroHeal', t: this.time, unit: h.id, amount: heroGain });
          }
          // Lính phe địch là đơn vị thường: hồi như đồng minh cùng phe.
          if (this.cur !== this.player) {
            for (const o of this.units) {
              if (!o.alive || o.team !== h.team || o === h || o.untargetable) continue;
              const g = Math.min(o.maxHp - o.hp, Math.max(1, Math.round(o.maxHp * c.troopHealPctPerSec)));
              if (g > 0) {
                o.hp += g;
                this.emit({ type: 'heroHeal', t: this.time, unit: o.id, amount: g });
              }
            }
          }
          for (const tr of this.cur === this.player ? this.troops : []) {
            const trGain = Math.min(tr.maxHp - tr.hp, Math.max(1, Math.round(tr.maxHp * c.troopHealPctPerSec)));
            if (trGain > 0) {
              tr.hp += trGain;
              this.troopQueue.push({ type: 'heal', t: this.time, troopId: tr.id, fromX: h.x, fromY: h.y, x: tr.x, y: tr.y, amount: trGain });
            }
          }
        });
      }

      this.schedule(endAt, 0, () => {
        if (!this.ended && this.moonDomainUntil <= this.time + 5) {
          this.moonDomainUntil = 0;
          this.emit({ type: 'moonDomain', t: this.time, on: false, duration: 0, unit: h.id });
        }
      });
    });
  }

  // ------------------------------------------------------------ Tôn Ngộ Không

  /** Đánh thường bằng gậy (bản thể và phân thân). */
  private startStaff(u: Unit, target: Unit): void {
    const tune = WUKONG_TUNING.basic;
    const a = this.beginAction(u, 'staff', animDuration(WUKONG_ANIMS.attack), target.id);
    u.nextAttack = this.time + u.attackInterval / this.attackSpeed(u);
    this.schedule(a.start + tune.hitAt, a.token, () => {
      const t = this.resolveTarget(u, a);
      if (t) this.dealDamage(u, t, tune.mult, 'staff');
      else this.emit({ type: 'whiff', t: this.time, attacker: u.id, kind: 'jab' });
    });
  }

  private canCloud(): boolean {
    const h = this.hero;
    return this.can(h.level, 'candau') && this.time >= h.cooldowns.cloud && !h.action;
  }

  /** Cân Đẩu Vân: bay tới cạnh đối thủ rồi đáp xuống đánh. Vị trí tính theo kế hoạch bay, không theo tốc độ chạy. */
  private startCloud(h: Unit, target: Unit): void {
    const c = WUKONG_TUNING.candau;
    const side = h.x <= target.x ? -1 : 1;
    const toX = Math.min(ARENA.width - 40, Math.max(40, target.x + side * (this.reach(h) - 16)));
    const toY = target.y;
    const plan = cloudPlan(Math.hypot(toX - h.x, (toY - h.y) * 2));
    this.face(h, target.x - h.x, 1);
    const a = this.beginAction(h, 'cloud', plan.total, target.id);
    a.cloud = { plan, fromX: h.x, fromY: h.y, toX, toY };
    h.cooldowns.cloud = a.end + c.cooldown;
    h.nextAttack = a.end + 120;
    this.schedule(a.start + plan.takeoff + plan.ride + c.landHitAt, a.token, () => {
      const t = this.resolveTarget(h, a);
      if (t) this.dealDamage(h, t, c.landMult, 'cloud');
    });
  }

  private cloudPosition(u: Unit, c: CloudMove, t: number): void {
    const f = cloudFlight(c.plan, t);
    u.x = c.fromX + (c.toX - c.fromX) * f.u;
    u.y = c.fromY + (c.toY - c.fromY) * f.u;
  }

  /** Thất Thập Nhị Biến: hóa lốc vàng, né đòn, đánh lan rồi nện xuống. */
  private startSpin(h: Unit): void {
    const b = WUKONG_TUNING.bienhoa;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    const a = this.beginAction(h, 'spin', animDuration(WUKONG_ANIMS.spin), target?.id);
    h.dodgeFrom = a.start + b.dodgeFrom;
    h.dodgeUntil = a.start + b.dodgeTo;
    h.cooldowns.spin = a.end + b.cooldown;
    h.nextAttack = a.end + 100;
    const area = (radius: number, mult: number, kind: WukongHitKind) => {
      for (const e of this.foes(h)) if (this.dist(h, e) <= radius) this.dealDamage(h, e, mult, kind);
    };
    for (const at of b.spinHits) this.schedule(a.start + at, a.token, () => area(b.radius, b.spinMult, 'spin'));
    this.schedule(a.start + b.slamAt, a.token, () => area(b.slamRadius, b.slamMult, 'slam'));
  }

  private startPhanThan(): void {
    const h = this.hero;
    const p = WUKONG_TUNING.phanthan;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    h.energy -= p.cost;
    h.cooldowns.ultimate = this.time + p.cooldown;
    const a = this.beginAction(h, 'clone', animDuration(WUKONG_ANIMS.clone), target?.id);
    // phân thân xuất hiện kể cả khi hành động bị Đại Náo cắt ngang: dùng mã riêng
    const token = ++this.tokenSeq;
    this.schedule(a.start + p.spawnAt, token, () => {
      for (let i = 0; i < p.count; i++) this.spawnClone(i, p.count, p.life);
    });
    h.nextAttack = a.end;
  }

  private startDaiNao(): void {
    const h = this.hero;
    const d = WUKONG_TUNING.dainao;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    h.energy -= d.cost;
    const a = this.beginAction(h, 'havoc', animDuration(WUKONG_ANIMS.havoc), target?.id);
    // Đang thi triển thì không trúng đòn.
    h.dodgeFrom = a.start;
    h.dodgeUntil = a.end;
    const token = ++this.tokenSeq;
    this.schedule(a.start + d.spawnAt, token, () => {
      for (let i = 0; i < d.count; i++) this.spawnClone(i, d.count, d.life);
    });
    this.schedule(a.start + d.hitAt, a.token, () => {
      for (const e of this.foes(h)) this.dealDamage(h, e, d.mult, 'havoc');
    });
    h.nextAttack = a.end;
  }

  /** Phân thân đứng quanh bản thể, đánh cùng, tự biến mất khi hết `life`. */
  private spawnClone(i: number, total: number, life: number): void {
    const h = this.hero;
    if (!h.alive || this.ended) return;
    const c = WUKONG_TUNING.clone;
    const slots =
      total === 1
        ? [[-h.facing * 46, -34]]
        : [
            [-h.facing * 50, -46],
            [-h.facing * 50, 46],
            [h.facing * 34, -64],
            [h.facing * 34, 64],
            [-h.facing * 96, 0],
          ];
    const [ox, oy] = slots[i % slots.length];
    const u = this.addUnit({
      team: h.team,
      name: 'Phân thân',
      look: 'wukongClone',
      x: Math.min(ARENA.width - 40, Math.max(40, h.x + ox)),
      y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, h.y + oy)),
      hp: 1,
      atk: Math.round(h.atk * c.atkPct),
      def: 0,
      range: c.range,
      moveSpeed: c.moveSpeed,
      attackInterval: c.attackInterval,
      level: h.level,
    });
    u.facing = h.facing;
    u.ownerId = h.id;
    u.untargetable = true;
    u.expireAt = this.time + life;
    u.nextAttack = this.time + 150 + i * 120;
    this.emit({ type: 'clone', t: this.time, unit: u.id, owner: h.id, on: true });
    this.schedule(u.expireAt, ++this.tokenSeq, () => this.dismissClone(u));
  }

  // ------------------------------------------------------------ Megumi và thức thần

  /** Bộ thức thần của từng Megumi, khoá là mã đơn vị tướng (giữ nguyên khi đổi tướng điều khiển rồi đổi lại). */
  private shikiRosters = new Map<number, ShikiRoster>();

  /** Megumi làm chủ một thức thần: đơn vị tướng trên sân, hoặc Phó tướng. */
  private shikiOwner(u: Unit): ShikiOwner | undefined {
    if (u.ownerId === null) return undefined;
    return this.unit(u.ownerId) ?? this.allyHeroes.find((a) => a.id === u.ownerId);
  }

  /** Đổi chủ thức thần khi Megumi chuyển giữa tướng chính và Phó tướng, chỉnh máu và công theo chỉ số vai mới. */
  private transferShikis(fromId: number, from: { atk: number; maxHp: number }, to: ShikiOwner): void {
    const kAtk = to.atk / Math.max(1, from.atk);
    const kHp = to.maxHp / Math.max(1, from.maxHp);
    for (const u of this.units) {
      if (!u.alive || !u.shiki || u.ownerId !== fromId) continue;
      const frac = u.hp / u.maxHp;
      u.ownerId = to.id;
      u.atk = Math.round(u.atk * kAtk * 10) / 10;
      u.maxHp = Math.max(1, Math.round(u.maxHp * kHp));
      u.hp = Math.max(1, Math.round(u.maxHp * frac));
    }
  }

  private canSubSummon(a: AllyHeroUnit, kind: 'next' | 'command' | 'grand' | 'channel'): boolean {
    const r = this.rosterOf(a);
    const full = activeIds(r).length >= r.maxActive;
    if (kind === 'next') return !full && !!this.nextShiki(a);
    if (kind === 'command' || kind === 'channel') return activeIds(r).length > 0;
    slotStatus(r, 'mahoraga', this.time);
    return canSummonShiki(r, 'mahoraga', this.time).ok || (!full && !!this.nextShiki(a));
  }

  /** Megumi phó tướng ra chiêu: cùng luật với khi tự điều khiển, chỉ khác là máy tự bấm. */
  private subSummon(a: AllyHeroUnit, sk: AllyKitSkill): void {
    if (sk.summon === 'next') {
      const id = this.nextShiki(a);
      if (id) this.summonShikiUnit(a, id);
    } else if (sk.summon === 'command') this.commandShikis(a);
    else if (sk.summon === 'channel') this.empowerShikis(a, MEGUMI_CHANNEL.subMs);
    else this.grandSummon(a);
    const toX = a.x + a.facing * 80;
    this.allyQueue.push({ type: 'assist', t: this.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y, toX, toY: a.y, facing: a.facing, targets: [{ x: toX, y: a.y }], skillId: sk.skillId, slot: sk.slot });
  }

  private rosterOf(h: ShikiOwner): ShikiRoster {
    // Megumi phe ta chỉ có một bộ, dùng chung khi là tướng chính lẫn khi là Phó tướng.
    const key = 'team' in h ? h.id : this.player.hero.id;
    let r = this.shikiRosters.get(key);
    if (!r) {
      const tier = heroTierOf(h.level, HEROES.megumi);
      let unlocked: Partial<Record<ShikigamiId, boolean>>;
      if (this.trial) unlocked = Object.fromEntries(SHIKIGAMI_IDS.map((id) => [id, true]));
      else if (this.cur === this.player || this.cfg.duel) unlocked = this.cfg.shikigami ?? { [DEFAULT_SHIKIGAMI]: true };
      // Megumi phe địch: thu phục theo bậc, không có Mahoraga.
      else unlocked = Object.fromEntries(SHIKIGAMI_IDS.slice(0, Math.min(5, tier + 1)).map((id) => [id, true]));
      r = createRoster(unlocked, tier);
      this.shikiRosters.set(key, r);
    }
    return r;
  }

  private shikiUnitOf(owner: ShikiOwner, id: ShikigamiId): Unit | undefined {
    return this.units.find((u) => u.alive && u.shiki === id && u.ownerId === owner.id);
  }

  /** Thức thần sẵn sàng kế tiếp cho phím 1 (Mahoraga để dành cho Đại Triệu Hồi hoặc bấm riêng). */
  private nextShiki(h: ShikiOwner): ShikigamiId | null {
    const r = this.rosterOf(h);
    for (const id of SHIKIGAMI_IDS) {
      if (id === 'mahoraga') continue;
      slotStatus(r, id, this.time);
      if (canSummonShiki(r, id, this.time).ok) return id;
    }
    return null;
  }

  private summonShikiUnit(h: ShikiOwner, id: ShikigamiId): Unit | null {
    if (!h.alive || this.ended) return null;
    const r = this.rosterOf(h);
    slotStatus(r, id, this.time);
    const res = summonShiki(r, id, this.time, (rid) => {
      const u = this.shikiUnitOf(h, rid);
      return u ? u.hp / u.maxHp : 1;
    });
    if (!res) return null;
    if (res.recalled) {
      const old = this.shikiUnitOf(h, res.recalled);
      if (old) this.vanishShiki(old);
    }
    const d = SHIKIGAMI[id];
    const tm = totalityMult(r.totality);
    const maxHp = Math.max(1, Math.round(h.maxHp * d.hpMult * tm.hp));
    const n = activeIds(r).length;
    const offsets = [
      [h.facing * 80, -40],
      [h.facing * 80, 44],
      [h.facing * 130, 0],
    ];
    const [ox, oy] = offsets[(n - 1) % offsets.length];
    const u = this.addUnit({
      team: 'team' in h ? h.team : 'hero',
      name: d.name,
      look: `shiki:${id}`,
      x: Math.min(ARENA.width - 40, Math.max(40, h.x + ox)),
      y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, h.y + oy)),
      hp: maxHp,
      atk: Math.round(h.atk * d.atkMult * tm.atk * 10) / 10,
      def: d.def + Math.round(h.level * 0.25),
      range: d.range,
      moveSpeed: d.moveSpeed,
      attackInterval: d.attackInterval,
      level: h.level,
    });
    u.hp = Math.max(1, Math.round(maxHp * res.hpFrac));
    u.ownerId = h.id;
    u.shiki = id;
    u.facing = h.facing;
    if (id === 'mahoraga') u.adapt = new Map();
    u.nextAttack = this.time + 450;
    u.skillReady.special = this.time + d.specialEveryMs * 0.5;
    this.beginAction(u, 'shikiSpawn', 450);
    this.emit({ type: 'shiki', t: this.time, unit: u.id, owner: h.id, shiki: id, on: true });
    return u;
  }

  /** Thức thần rời sân mà không chết (thu về bóng, nhường ô, đổi tướng). */
  private vanishShiki(u: Unit): void {
    if (!u.alive) return;
    if (u.id === this.pilotShikiId) this.setPilot(null);
    if (u.action) this.cancelToken(u.action.token);
    u.action = null;
    u.alive = false;
    u.moving = false;
    this.emit({ type: 'shiki', t: this.time, unit: u.id, owner: u.ownerId ?? 0, shiki: u.shiki!, on: false });
  }

  /** Thu một thức thần đang trên sân về bóng, giữ máu. */
  private recallShikiUnit(u: Unit): void {
    const owner = this.shikiOwner(u);
    if (owner && u.shiki) recallShiki(this.rosterOf(owner), u.shiki, this.time, u.hp / u.maxHp);
    this.vanishShiki(u);
  }

  /** Thức thần chết: hồi chiêu bắt đầu, cộng tầng Kế Thừa cho các con còn lại. */
  private onShikiDeath(u: Unit): void {
    if (u.id === this.pilotShikiId) this.setPilot(null);
    const owner = this.shikiOwner(u);
    if (!owner || !u.shiki) return;
    const r = this.rosterOf(owner);
    const before = totalityMult(r.totality);
    shikiDied(r, u.shiki, this.time);
    const after = totalityMult(r.totality);
    if (after.atk === before.atk) return;
    for (const o of this.units) {
      if (!o.alive || o.ownerId !== owner.id || !o.shiki) continue;
      const add = Math.round((o.maxHp * after.hp) / before.hp) - o.maxHp;
      o.maxHp += add;
      o.hp += add;
      o.atk = Math.round(((o.atk * after.atk) / before.atk) * 10) / 10;
    }
    this.emit({ type: 'totality', t: this.time, unit: owner.id, stacks: r.totality });
  }

  /** Đánh thường của Megumi: bắn cầu bóng bay tới mục tiêu. */
  private startMegumiBasic(h: Unit, target: Unit): void {
    const t = MEGUMI_TUNING.basic;
    const a = this.beginAction(h, 'megumiBasic', t.duration, target.id);
    h.nextAttack = this.time + h.attackInterval / this.attackSpeed(h);
    this.schedule(a.start + t.hitAt, a.token, () => {
      const tgt = this.resolveTarget(h, a);
      if (!tgt) return;
      const fromX = h.x + h.facing * 40;
      const fromY = h.y - 90;
      const travel = Math.round((Math.hypot(tgt.x - fromX, tgt.y - 70 - fromY) / t.projectileSpeed) * 1000);
      this.emit({ type: 'orb', t: this.time, unit: h.id, x: fromX, y: fromY, toX: tgt.x, toY: tgt.y - 70, travel });
      // Cầu bóng đã bay thì vẫn tới đích dù Megumi bị ngắt động tác.
      this.schedule(this.time + travel, 0, () => {
        if (tgt.alive && h.alive) this.dealDamage(h, tgt, t.mult, 'megumiOrb');
      });
    });
  }

  private startMegumiSkill1(): void {
    const h = this.hero;
    const c = MEGUMI_SKILLS.summon;
    const id = this.nextShiki(h);
    if (!id) return;
    h.cooldowns.skill1 = this.time + c.cooldown;
    const a = this.beginAction(h, 'megumiSkill1', c.duration);
    h.nextAttack = a.end + 60;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'megumi', slot: 1, x: h.x, y: h.y, toX: h.x + h.facing * 80, toY: h.y, facing: h.facing });
    this.schedule(a.start + c.at, a.token, () => this.summonShikiUnit(h, id));
  }

  private startMegumiSkill2(): void {
    const h = this.hero;
    const c = MEGUMI_SKILLS.command;
    h.cooldowns.skill2 = this.time + c.cooldown;
    const a = this.beginAction(h, 'megumiSkill2', c.duration);
    h.nextAttack = a.end + 60;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'megumi', slot: 2, x: h.x, y: h.y, toX: h.x + h.facing * 120, toY: h.y, facing: h.facing });
    this.schedule(a.start + c.at, a.token, () => {
      this.commandShikis(h);
    });
  }

  /** Hiệu Lệnh Bóng: thức thần tung ngay chiêu riêng và đánh nhanh hơn. */
  private commandShikis(h: ShikiOwner): void {
    for (const u of this.units) {
      if (!u.alive || u.ownerId !== h.id || !u.shiki) continue;
      u.buffUntil = this.time + MEGUMI_SKILLS.command.buffMs;
      u.skillReady.special = this.time;
    }
  }

  // ---- Trấn Bóng: đứng yên kết ấn, cường hóa thức thần

  /** Cường hóa mọi thức thần của `h` thêm `ms`. Trả về số con được cường hóa. */
  private empowerShikis(h: ShikiOwner, ms: number): number {
    let n = 0;
    for (const u of this.units) {
      if (!u.alive || u.ownerId !== h.id || !u.shiki) continue;
      u.empowerUntil = Math.max(u.empowerUntil, this.time + ms);
      n++;
    }
    return n;
  }

  canChannel(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (this.heroId !== 'megumi') return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, MEGUMI_CHANNEL.skillId)) return { ok: false, reason: this.unlockText(MEGUMI_CHANNEL.skillId) };
    if (this.busyWithHeroSkill() || this.time < h.stunnedUntil) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < (h.skillReady.channel ?? 0)) return { ok: false, reason: 'Đang hồi chiêu' };
    if (!this.units.some((u) => u.alive && u.ownerId === h.id && u.shiki)) return { ok: false, reason: 'Chưa có thức thần trên sân' };
    return { ok: true };
  }

  /** Bấm Trấn Bóng: bắt đầu, hoặc ngừng nếu đang kết ấn. Đang điều khiển Mahoraga vẫn bấm được. */
  requestChannel(): boolean {
    if (this.player.heroId !== 'megumi') return false;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      if (h.alive && h.action?.kind === 'megumiChannel') {
        this.stopMegumiChannel(h);
        return true;
      }
      if (!this.canChannel().ok) return false;
      this.startMegumiChannel();
      return true;
    });
  }

  private startMegumiChannel(): void {
    const h = this.hero;
    h.skillReady.channel = this.time + MEGUMI_CHANNEL.cooldown;
    if (h === this.player.hero && this.pilotShikiId === null) this.moveOrder = null;
    this.beginAction(h, 'megumiChannel', MEGUMI_CHANNEL.duration);
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'megumi', slot: 4, x: h.x, y: h.y, toX: h.x, toY: h.y, facing: h.facing });
  }

  private stopMegumiChannel(h: Unit): void {
    if (h.action?.kind !== 'megumiChannel') return;
    this.cancelToken(h.action.token);
    h.action = null;
  }

  /** Trạng thái nút Trấn Bóng (null khi không điều khiển Megumi). */
  channelInfo(): { active: boolean; left: number; total: number; ok: boolean } | null {
    if (this.player.heroId !== 'megumi') return null;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      const active = h.alive && h.action?.kind === 'megumiChannel';
      return { active, left: active ? 0 : Math.max(0, (h.skillReady.channel ?? 0) - this.time), total: MEGUMI_CHANNEL.cooldown, ok: active || this.canChannel().ok };
    });
  }

  private startMegumiSkill3(): void {
    const h = this.hero;
    const c = MEGUMI_SKILLS.grand;
    h.energy -= c.cost;
    h.cooldowns.ultimate = this.time + c.cooldown;
    const a = this.beginAction(h, 'megumiSkill3', c.duration);
    h.nextAttack = a.end + 60;
    this.emit({ type: 'heroSkill', t: this.time, unit: h.id, heroId: 'megumi', slot: 3, x: h.x, y: h.y, toX: h.x + h.facing * 120, toY: h.y, facing: h.facing });
    this.schedule(a.start + c.at, a.token, () => {
      this.grandSummon(h);
    });
  }

  /** Đại Triệu Hồi: gọi Mahoraga nếu được, lấp đầy các ô, hồi máu mọi thức thần. */
  private grandSummon(h: ShikiOwner): void {
    const r = this.rosterOf(h);
    slotStatus(r, 'mahoraga', this.time);
    if (canSummonShiki(r, 'mahoraga', this.time).ok) this.summonShikiUnit(h, 'mahoraga');
    while (activeIds(r).length < r.maxActive) {
      const id = this.nextShiki(h);
      if (!id || !this.summonShikiUnit(h, id)) break;
    }
    for (const u of this.units) {
      if (!u.alive || u.ownerId !== h.id || !u.shiki) continue;
      const heal = Math.min(u.maxHp - u.hp, Math.round(u.maxHp * MEGUMI_SKILLS.grand.healPct));
      if (heal > 0) {
        u.hp += heal;
        this.emit({ type: 'heroHeal', t: this.time, unit: u.id, amount: heal });
      }
    }
  }

  private canMegumiSkill(slot: 1 | 2): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (slot === 1) {
      const r = this.rosterOf(h);
      // Đủ ô thì phím 1 (và tự đánh) không gọi thêm, để không đẩy con đang đánh về bóng. Đổi con thì bấm ở thanh bóng.
      if (activeIds(r).length >= r.maxActive) return { ok: false, reason: 'Đã đủ thức thần trên sân' };
      if (!this.nextShiki(h)) return { ok: false, reason: activeIds(r).length ? 'Không còn thức thần sẵn sàng' : 'Thức thần đang hồi' };
    }
    if (slot === 2 && !this.units.some((u) => u.alive && u.ownerId === h.id && u.shiki)) return { ok: false, reason: 'Chưa có thức thần trên sân' };
    return { ok: true };
  }

  /** Bảng thức thần của tướng người chơi (null khi không điều khiển Megumi). */
  shikiPanel(): { id: ShikigamiId; status: ShikiStatus; readyIn: number; hpFrac: number }[] | null {
    if (this.player.heroId !== 'megumi') return null;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      const r = this.rosterOf(h);
      return SHIKIGAMI_IDS.map((id) => {
        const status = slotStatus(r, id, this.time);
        const u = status === 'active' ? this.shikiUnitOf(h, id) : undefined;
        return {
          id,
          status,
          readyIn: Math.max(0, r.slots[id].readyAt - this.time),
          hpFrac: u ? u.hp / u.maxHp : storedHpFrac(r.slots[id], this.time),
        };
      });
    });
  }

  /** Số tầng Kế Thừa và số ô thức thần của tướng người chơi. */
  shikiInfo(): { totality: number; maxActive: number; active: number } | null {
    if (this.player.heroId !== 'megumi') return null;
    return this.withCtx(this.player, () => {
      const r = this.rosterOf(this.hero);
      return { totality: r.totality, maxActive: r.maxActive, active: activeIds(r).length };
    });
  }

  /** Bấm nút một thức thần: gọi ra, hoặc thu về nếu nó đang trên sân. */
  requestShiki(id: ShikigamiId): boolean {
    if (this.ended || this.player.heroId !== 'megumi') return false;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      if (!h.alive || this.time < h.stunnedUntil) return false;
      const live = this.shikiUnitOf(h, id);
      if (live) {
        this.recallShikiUnit(live);
        return true;
      }
      const r = this.rosterOf(h);
      slotStatus(r, id, this.time);
      if (!canSummonShiki(r, id, this.time).ok) return false;
      if (h.action) {
        this.cancelToken(h.action.token);
        h.action = null;
      }
      const a = this.beginAction(h, 'megumiSkill1', MEGUMI_SKILLS.summon.duration);
      h.nextAttack = a.end + 60;
      this.schedule(a.start + MEGUMI_SKILLS.summon.at, a.token, () => this.summonShikiUnit(h, id));
      return true;
    });
  }

  /** Mức giảm sát thương Thích Nghi hiện tại của một đơn vị (để hiện bánh xe), 0 nếu không có. */
  adaptLevel(u: Unit): number {
    if (!u.adapt) return 0;
    let best = 0;
    for (const n of u.adapt.values()) best = Math.max(best, adaptReduction(n));
    return best;
  }

  /** Trang bị đặc biệt: Chủ tướng dùng khi bấm (hoặc tự động), Phó tướng hồi xong là dùng. */
  private itemTick(): void {
    if (!this.itemSquad.size) return;
    const lead = this.player.hero;
    const world = {
      holder: (owner: HeroId): ItemHolder<ItemUnitLike> | null => {
        if (this.heroId === owner) return lead.alive ? { unit: lead, atk: lead.atk, lead: true } : null;
        const a = this.allyHeroes.find((x) => x.heroId === owner && x.alive);
        return a ? { unit: a, atk: a.atk * dragonMods(a).atk, lead: false } : null;
      },
      foes: () => this.foes(lead),
      friends: (): ItemUnitLike[] => [...this.units.filter((u) => u.alive && u.team === lead.team), ...this.allyHeroes.filter((a) => a.alive)],
      isShiki: (u: ItemUnitLike) => !!(u as Unit).shiki,
      isBoss: (u: ItemUnitLike) => this.isBoss(u as Unit),
      hurt: (u: ItemUnitLike, raw: number) => this.itemHurt(lead, u as Unit, raw),
      stun: (u: ItemUnitLike, until: number) => {
        const t = u as Unit;
        t.stunnedUntil = Math.max(t.stunnedUntil, until);
      },
      slow: (u: ItemUnitLike, until: number) => {
        const t = u as Unit;
        t.slowedUntil = Math.max(t.slowedUntil, until);
      },
      heal: (u: ItemUnitLike, amount: number) => {
        const got = Math.max(0, Math.min(u.maxHp - u.hp, Math.round(amount * healFactor(u, this.time))));
        u.hp += got;
        return got;
      },
      revive: (pct: number) => {
        // Phó tướng gục gần nhất đứng dậy tại chỗ.
        const down = this.allyHeroes.filter((a) => !a.alive).sort((p, q) => q.deadAt - p.deadAt)[0];
        if (!down) return null;
        down.alive = true;
        down.hp = Math.max(1, Math.round(down.maxHp * pct));
        down.hurtAt = this.time;
        down.actionKind = null;
        return { id: down.id, x: down.x, y: down.y, amount: down.hp };
      },
      auto: this.autoSkill,
    };
    for (const c of this.itemSquad.tick(this.time, world)) {
      this.emit({ type: 'item', t: this.time, item: c.item, owner: c.owner, x: c.x, y: c.y, targets: c.targets });
    }
  }

  /** Sát thương của trang bị: không cộng năng lượng, tầng nội tại hay hút máu cho tướng mang. */
  private itemHurt(att: Unit, tgt: Unit, raw: number): number {
    if (!tgt.alive || (this.time >= tgt.dodgeFrom && this.time < tgt.dodgeUntil)) return 0;
    const def = tgt.def * (tgt.dragon ? 1 + SKILL_TUNING.longhoa.def : 1) * (this.isSaint(tgt) ? 1 + DIEPHAM_TUNING.hienhoa.def : 1) * defFactor(tgt, this.time);
    let dmg = Math.max(1, Math.round((raw * 100) / (100 + def)));
    dmg = Math.round(dmg * exorciseDamageMult(tgt, this.time, !!tgt.shiki));
    if (tgt.adapt) dmg = adaptedDamage(tgt, this.time, dmg, applyAdapt(tgt.adapt, 'item', dmg).damage);
    dmg = absorbWard(tgt, dmg, this.time);
    const absorbed = Math.min(tgt.shield, dmg);
    tgt.shield -= absorbed;
    const hpLoss = Math.min(tgt.hp, dmg - absorbed);
    tgt.hp -= hpLoss;
    tgt.hurtAt = this.time;
    const killed = tgt.hp <= 0;
    this.emit({ type: 'hit', t: this.time, attacker: att.id, target: tgt.id, damage: hpLoss + absorbed, absorbed, heal: 0, kind: 'item', killed });
    if (killed) this.kill(tgt);
    return hpLoss + absorbed;
  }

  /** Hồi chiêu các trang bị (giao diện). */
  itemStatus(): ItemStatus[] {
    return this.itemSquad.status(this.time);
  }

  /** Trang bị của tướng đang điều khiển, null nếu chưa gắn. */
  leadItem(): ItemStatus | null {
    return this.itemStatus().find((s) => s.owner === this.heroId) ?? null;
  }

  /** Người chơi bấm dùng trang bị của tướng đang điều khiển (phím V). */
  requestItem(): { ok: true } | { ok: false; reason: string } {
    if (!this.hero.alive) return { ok: false, reason: 'Tướng đang gục' };
    return this.itemSquad.trigger(this.heroId, this.time);
  }

  /** Hồi máu Mahoraga và máu chảy (Ngọc Khuyển) mỗi bước. */
  private shikiStatusTick(dt: number): void {
    for (const c of this.ctxs) if (c.hero.alive && c.hero.action?.kind === 'megumiChannel' && !this.empowerShikis(c.hero, 100)) this.stopMegumiChannel(c.hero);
    for (const u of this.units) {
      if (!u.alive) continue;
      if (this.time < u.empowerUntil) u.hp = Math.min(u.maxHp, u.hp + (u.maxHp * MEGUMI_CHANNEL.regenPerSec * dt * healFactor(u, this.time, true)) / 1000);
      if (u.shiki === 'mahoraga' && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + mahoragaRegen(dt) * healFactor(u, this.time, true));
      if (u.bleedUntil > this.time && this.time >= u.bleedNext) {
        u.bleedNext = this.time + 500;
        const src = this.unit(u.bleedBy);
        if (src && src.alive) this.dealDamage(src, u, MEGUMI_TUNING.bleed.pctAtkPerSec * 0.5, 'shikiBleed');
      }
    }
  }

  private shikiFx(u: Unit, fx: ShikiFxKind, points: { x: number; y: number }[]): void {
    this.emit({ type: 'shikiFx', t: this.time, unit: u.id, shiki: u.shiki!, fx, points });
  }

  /** Bộ não của một thức thần (cả thức thần của Megumi lẫn boss ở Ải Thu Phục). */
  private shikiAct(u: Unit, dt: number): void {
    if (u.action) {
      this.setMoving(u, false);
      return;
    }
    const id = u.shiki!;
    const d = SHIKIGAMI[id];
    const owner = this.shikiOwner(u);
    if (u.id === this.pilotShikiId) {
      this.pilotShikiAct(u, dt);
      return;
    }
    if (id === 'roundDeer' && owner) {
      this.deerAct(u, owner, dt);
      return;
    }
    const target = this.nearest(u);
    if (!target) {
      if (owner && owner.alive && this.dist(u, owner) > 140) this.moveTo(u, owner.x - owner.facing * 60, owner.y, owner, dt);
      else this.setMoving(u, false);
      return;
    }
    if (this.time >= (u.skillReady.special ?? 0) && this.shikiSpecial(u, target)) {
      u.skillReady.special = this.time + d.specialEveryMs;
      return;
    }
    const ally = this.nearerAlly(u, target);
    if (ally) {
      if (this.closeInOn(u, ally, dt) && this.time >= u.nextAttack) this.shikiStrikeAlly(u, ally);
      return;
    }
    if (this.dist(u, target) > this.reachTo(u, target) - 4) {
      if (this.time < u.rootedUntil) this.setMoving(u, false);
      else this.moveToward(u, target, dt);
      return;
    }
    this.setMoving(u, false);
    this.face(u, target.x - u.x, 1);
    if (this.time < u.nextAttack) return;
    if (id === 'mahoraga') this.mahoragaPunch(u, target);
    else this.shikiAttack(u, target);
  }

  private shikiAttack(u: Unit, target: Unit): void {
    const d = SHIKIGAMI[u.shiki!];
    const a = this.beginAction(u, 'shikiAttack', d.attackMs, target.id);
    u.nextAttack = this.time + u.attackInterval / this.attackSpeed(u);
    this.schedule(a.start + d.hitAt, a.token, () => {
      const tgt = this.resolveTarget(u, a);
      if (!tgt) return;
      switch (u.shiki) {
        case 'divineDogs':
          this.dealDamage(u, tgt, 1, 'shikiBite');
          if (tgt.alive) {
            tgt.bleedUntil = this.time + MEGUMI_TUNING.bleed.durationMs;
            tgt.bleedBy = u.id;
            if (tgt.bleedNext < this.time) tgt.bleedNext = this.time + 500;
          }
          break;
        case 'nue':
          this.chainLightning(u, tgt, 1, 0);
          break;
        case 'maxElephant': {
          const r = MEGUMI_TUNING.elephant.slamRadius;
          this.shikiFx(u, 'stomp', [{ x: tgt.x, y: tgt.y }]);
          for (const e of this.foes(u)) if (Math.hypot(e.x - tgt.x, (e.y - tgt.y) * 1.6) <= r) this.dealDamage(u, e, 1, 'shikiStomp');
          break;
        }
        default:
          this.dealDamage(u, tgt, 1, 'shikiHit');
      }
    });
  }

  /** Sét lan của Nue: trúng mục tiêu rồi nhảy sang địch gần nhất chưa trúng. */
  private chainLightning(u: Unit, first: Unit, mult: number, stunMs: number): void {
    const c = MEGUMI_TUNING.chain;
    const hit = new Set<number>();
    const pts = [{ x: u.x, y: u.y - 120 }];
    let cur: Unit | undefined = first;
    let m = mult;
    for (let k = 0; k <= c.jumps && cur; k++) {
      hit.add(cur.id);
      pts.push({ x: cur.x, y: cur.y - 60 });
      this.dealDamage(u, cur, m, 'shikiBolt');
      if (stunMs > 0 && cur.alive && !this.isBoss(cur)) cur.stunnedUntil = Math.max(cur.stunnedUntil, this.time + stunMs);
      m *= c.falloff;
      const from: Unit = cur;
      cur = this.foes(u)
        .filter((e) => !hit.has(e.id) && this.dist(from, e) <= c.radius)
        .sort((a, b) => this.dist(from, a) - this.dist(from, b))[0];
    }
    this.shikiFx(u, 'chain', pts);
  }

  /** Chiêu riêng tự tung khi hồi xong. Trả về false nếu chưa có lý do dùng (giữ lại). */
  private shikiSpecial(u: Unit, target: Unit): boolean {
    const id = u.shiki!;
    const d = SHIKIGAMI[id];
    const dist = this.dist(u, target);
    if (id === 'divineDogs') {
      const a = this.beginAction(u, 'shikiSpecial', 700);
      this.schedule(a.start + 350, a.token, () => {
        this.shikiFx(u, 'howl', [{ x: u.x, y: u.y }]);
        for (const o of this.units) if (o.alive && o.shiki && o.team === u.team && o.ownerId === u.ownerId) o.buffUntil = Math.max(o.buffUntil, this.time + 4000);
      });
      return true;
    }
    if (id === 'toad') {
      if (dist > 340) return false;
      const t = MEGUMI_TUNING.toadPull;
      this.face(u, target.x - u.x, 1);
      const a = this.beginAction(u, 'shikiSpecial', 760, target.id);
      this.schedule(a.start + 300, a.token, () => {
        if (!target.alive) return;
        this.shikiFx(u, 'tongue', [{ x: u.x + u.facing * 30, y: u.y - 50 }, { x: target.x, y: target.y - 50 }]);
        this.dealDamage(u, target, 1.2, 'shikiTongue');
        if (!target.alive) return;
        if (!this.isBoss(target)) {
          const side = Math.sign(target.x - u.x) || u.facing;
          const gap = Math.max(70, Math.abs(target.x - u.x) - t.distance);
          target.x = Math.min(ARENA.width - this.edge(target), Math.max(this.edge(target), u.x + side * gap));
        }
        target.rootedUntil = Math.max(target.rootedUntil, this.time + t.rootMs);
      });
      this.schedule(a.start + 620, a.token, () => {
        this.shikiFx(u, 'wave', [{ x: u.x, y: u.y }]);
        for (const e of this.foes(u)) {
          if (this.dist(u, e) > t.waveRadius) continue;
          this.dealDamage(u, e, 0.8, 'shikiWave');
          if (e.alive && !this.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + t.stunMs);
        }
      });
      return true;
    }
    if (id === 'nue') {
      if (dist > 420) return false;
      this.face(u, target.x - u.x, 1);
      const a = this.beginAction(u, 'shikiSpecial', 720, target.id);
      this.schedule(a.start + 380, a.token, () => {
        if (!target.alive) return;
        this.chainLightning(u, target, 1.8, MEGUMI_TUNING.chain.stunMs);
      });
      return true;
    }
    if (id === 'maxElephant') {
      if (dist > 380) return false;
      const t = MEGUMI_TUNING.elephant;
      this.face(u, target.x - u.x, 1);
      const dir = u.facing;
      const a = this.beginAction(u, 'shikiSpecial', 1000, target.id);
      this.schedule(a.start + 500, a.token, () => {
        this.shikiFx(u, 'water', [{ x: u.x + dir * 60, y: u.y - 60 }, { x: u.x + dir * 380, y: u.y - 60 }]);
        for (const e of this.foes(u)) {
          const fwd = (e.x - u.x) * dir;
          if (fwd < -10 || fwd > 380 || Math.abs(e.y - u.y) > 70) continue;
          this.dealDamage(u, e, t.waveMult, 'shikiWater');
          if (e.alive && !this.isBoss(e)) e.x = Math.min(ARENA.width - this.edge(e), Math.max(this.edge(e), e.x + dir * t.knockback));
        }
      });
      return true;
    }
    if (id === 'mahoraga') return this.mahoragaSkill(u, target);
    if (id === 'roundDeer') {
      // Viên Lộc làm boss (không có chủ): tự hồi máu khi yếu.
      if (u.hp > u.maxHp * 0.85) return false;
      const a = this.beginAction(u, 'shikiSpecial', 900);
      this.schedule(a.start + 450, a.token, () => {
        const heal = Math.min(u.maxHp - u.hp, Math.round(u.maxHp * MEGUMI_TUNING.deer.waveHealPct));
        u.hp += heal;
        this.cleanse(u);
        this.shikiFx(u, 'heal', [{ x: u.x, y: u.y }]);
        if (heal > 0) this.emit({ type: 'heroHeal', t: this.time, unit: u.id, amount: heal });
      });
      return true;
    }
    void d;
    return false;
  }

  /** Viên Lộc: đứng sau, hồi máu và giải hiệu ứng xấu cho đồng đội yếu nhất; sóng hồi máu khi hồi xong. */
  private deerAct(u: Unit, owner: ShikiOwner | undefined, dt: number): void {
    const allies: ShikiOwner[] = this.units.filter((o) => o.alive && o.team === u.team && !o.untargetable && (o === owner || (o.shiki && o.ownerId === u.ownerId)));
    if (owner?.alive && !('team' in owner)) allies.push(owner);
    const healed = (o: ShikiOwner, amount: number) => {
      if (amount <= 0) return;
      if ('team' in o) this.emit({ type: 'heroHeal', t: this.time, unit: o.id, amount });
      else this.allyQueue.push({ type: 'heal', t: this.time, x: o.x, y: o.y, amount });
    };
    const hurt = allies.filter((o) => o.hp < o.maxHp * 0.95).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    const t = MEGUMI_TUNING.deer;
    const base = owner ? owner.maxHp : u.maxHp;
    if (this.time >= (u.skillReady.special ?? 0) && allies.filter((o) => o.hp < o.maxHp * 0.8).length >= 2) {
      u.skillReady.special = this.time + SHIKIGAMI.roundDeer.specialEveryMs;
      const a = this.beginAction(u, 'shikiSpecial', 900);
      this.schedule(a.start + 450, a.token, () => {
        this.shikiFx(u, 'heal', [{ x: u.x, y: u.y }]);
        for (const o of allies) {
          if (!o.alive || this.dist(u, o) > t.waveRadius * 2) continue;
          const heal = Math.min(o.maxHp - o.hp, Math.round(o.maxHp * t.waveHealPct));
          o.hp += heal;
          if ('team' in o) this.cleanse(o);
          healed(o, heal);
        }
      });
      return;
    }
    if (hurt) {
      if (this.dist(u, hurt) > u.range) {
        this.moveTo(u, hurt.x + (u.x <= hurt.x ? -1 : 1) * (u.range * 0.6), hurt.y, hurt, dt);
        return;
      }
      this.setMoving(u, false);
      this.face(u, hurt.x - u.x, 1);
      if (this.time < u.nextAttack) return;
      const a = this.beginAction(u, 'shikiAttack', SHIKIGAMI.roundDeer.attackMs, hurt.id);
      u.nextAttack = this.time + u.attackInterval / this.attackSpeed(u);
      this.schedule(a.start + SHIKIGAMI.roundDeer.hitAt, a.token, () => {
        if (!hurt.alive) return;
        const heal = Math.min(hurt.maxHp - hurt.hp, Math.round(base * t.healPctOfMegumi));
        hurt.hp += heal;
        if ('team' in hurt) this.cleanse(hurt);
        this.shikiFx(u, 'heal', [{ x: hurt.x, y: hurt.y }]);
        healed(hurt, heal);
      });
      return;
    }
    // Không ai cần hồi: đứng sau lưng Megumi.
    if (owner && owner.alive) {
      const gx = owner.x - owner.facing * 90;
      if (Math.hypot(gx - u.x, owner.y - u.y) > 30) this.moveTo(u, gx, owner.y, owner, dt);
      else this.setMoving(u, false);
    } else this.setMoving(u, false);
  }

  private cleanse(o: Unit): void {
    o.stunnedUntil = Math.min(o.stunnedUntil, this.time);
    o.rootedUntil = Math.min(o.rootedUntil, this.time);
    o.slowedUntil = Math.min(o.slowedUntil, this.time);
    o.burnUntil = Math.min(o.burnUntil, this.time);
    o.bleedUntil = Math.min(o.bleedUntil, this.time);
  }

  /** Mahoraga đấm chuỗi 3 đòn: tay phải gồng ra sau, tay trái, rồi đấm liên hoàn luân phiên hai tay. */
  private mahoragaPunch(u: Unit, target: Unit): void {
    const d = SHIKIGAMI.mahoraga;
    const c = MEGUMI_TUNING.mahoragaCombo;
    const step = u.basicSwings % 3;
    u.basicSwings++;
    if (step < 2) {
      const a = this.beginAction(u, 'shikiPunch', d.attackMs, target.id, step === 0 ? 'R' : 'L');
      u.nextAttack = this.time + u.attackInterval / this.attackSpeed(u);
      this.schedule(a.start + d.hitAt, a.token, () => {
        const tgt = this.resolveTarget(u, a);
        if (tgt) this.dealDamage(u, tgt, c.punchMult, 'mahoragaPunch', step === 0 ? 'R' : 'L');
      });
      return;
    }
    const dur = MAHORAGA_FLURRY_MS;
    const a = this.beginAction(u, 'shikiFlurry', dur, target.id);
    u.nextAttack = this.time + dur + u.attackInterval / this.attackSpeed(u);
    MAHORAGA_FLURRY.forEach((hit, k) => {
      this.schedule(a.start + hit.at, a.token, () => {
        const tgt = this.resolveTarget(u, a);
        if (tgt) this.dealDamage(u, tgt, c.flurryMult, 'mahoragaFlurry', hit.hand, k);
      });
    });
  }

  /**
   * Mahoraga tự đánh: thử lần lượt ba chiêu (lao húc, dậm đất, đấm phán xét), chiêu nào hồi xong và hợp khoảng cách
   * thì dùng. Khi người chơi điều khiển thì không qua đây mà bấm từng chiêu (`requestMahoragaSkill`).
   */
  private mahoragaSkill(u: Unit, target: Unit): boolean {
    const start = (u.skillReady.cycle ?? 0) % 3;
    const dist = this.dist(u, target);
    for (let k = 0; k < 3; k++) {
      const slot = (((start + k) % 3) + 1) as 1 | 2 | 3;
      if (!this.mahoragaReady(u, slot)) continue;
      const c = MAHORAGA_SKILLS;
      const fits = slot === 1 ? dist >= 120 && dist <= c.rush.maxDist : slot === 2 ? dist <= c.slam.radius + 10 : dist <= this.reachTo(u, target) + 30;
      if (!fits) continue;
      this.castMahoraga(u, slot, target);
      u.skillReady.cycle = slot;
      return true;
    }
    return false;
  }

  private mahoragaReady(u: Unit, slot: 1 | 2 | 3): boolean {
    return this.time >= (u.skillReady[`m${slot}`] ?? 0);
  }

  /** Tung một chiêu của Mahoraga. `target` có thể null (người chơi bấm khi chưa có ai gần): chiêu vẫn ra. */
  private castMahoraga(u: Unit, slot: 1 | 2 | 3, target: Unit | null): void {
    const c = MAHORAGA_SKILLS;
    if (slot === 1) {
      const t = c.rush;
      u.skillReady.m1 = this.time + t.cooldown;
      const inRange = target && this.dist(u, target) <= t.maxDist ? target : null;
      const side = inRange ? Math.sign(inRange.x - u.x) || u.facing : u.facing;
      this.face(u, side, 0);
      const a = this.beginAction(u, 'mahoRush', 760, inRange?.id);
      const fromX = u.x;
      const fromY = u.y;
      // Gồng thấp người (0..300 ms), lao đi trong 160 ms (8 bước), húc trúng ở 460 ms.
      let toX = u.x;
      let toY = u.y;
      this.schedule(a.start + 300, a.token, () => {
        const goal = inRange && inRange.alive ? inRange : null;
        toX = Math.min(ARENA.width - 40, Math.max(40, goal ? goal.x - side * Math.max(70, this.bodyGap(u, goal)) : u.x + side * t.freeDist));
        toY = goal ? goal.y : u.y;
        this.shikiFx(u, 'rush', [{ x: fromX, y: fromY }, { x: toX, y: toY }]);
      });
      for (let i = 1; i <= 8; i++) {
        this.schedule(a.start + 300 + i * 20, a.token, () => {
          u.x = fromX + (toX - fromX) * (i / 8);
          u.y = fromY + (toY - fromY) * (i / 8);
        });
      }
      this.schedule(a.start + 460, a.token, () => {
        const goal = inRange && inRange.alive && this.dist(u, inRange) < Math.max(160, this.bodyGap(u, inRange) + 60) ? inRange : null;
        // Húc trúng mục tiêu, hoặc mọi địch quanh điểm dừng khi lao vào khoảng trống.
        const hits = goal ? [goal] : this.foes(u).filter((e) => Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) <= 100);
        for (const e of hits) {
          this.dealDamage(u, e, t.mult, 'mahoragaRush');
          if (e.alive && !this.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + t.stunMs);
        }
      });
    } else if (slot === 2) {
      const t = c.slam;
      u.skillReady.m2 = this.time + t.cooldown;
      if (target) this.face(u, target.x - u.x, 1);
      const a = this.beginAction(u, 'mahoSlam', 960, target?.id);
      this.schedule(a.start + 560, a.token, () => {
        this.shikiFx(u, 'slam', [{ x: u.x + u.facing * 50, y: u.y }]);
        for (const e of this.foes(u)) {
          if (Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) > t.radius) continue;
          this.dealDamage(u, e, t.mult, 'mahoragaSlam');
          if (e.alive && !this.isBoss(e)) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + t.stunMs);
        }
      });
    } else {
      const t = c.judgement;
      u.skillReady.m3 = this.time + t.cooldown;
      if (target) this.face(u, target.x - u.x, 1);
      const a = this.beginAction(u, 'mahoJudge', 1150, target?.id);
      this.shikiFx(u, 'charge', [{ x: u.x, y: u.y }]);
      this.schedule(a.start + 720, a.token, () => {
        const tgt = this.resolveTarget(u, a);
        if (!tgt) {
          this.shikiFx(u, 'judgement', [{ x: u.x + u.facing * 80, y: u.y }]);
          return;
        }
        this.shikiFx(u, 'judgement', [{ x: tgt.x, y: tgt.y }]);
        this.dealDamage(u, tgt, t.mult, 'mahoragaJudgement');
      });
    }
  }

  // ---- Người chơi điều khiển Mahoraga

  /** Mahoraga đang được người chơi điều khiển (mã đơn vị); null khi đang điều khiển Megumi. */
  private pilotShikiId: number | null = null;
  private pilotPending: 1 | 2 | 3 | null = null;

  private playerMahoraga(): Unit | undefined {
    if (this.player.heroId !== 'megumi') return undefined;
    return this.shikiUnitOf(this.player.hero, 'mahoraga');
  }

  /** Đơn vị người chơi đang trực tiếp điều khiển nếu không phải tướng (Mahoraga), để camera và vòng chọn bám theo. */
  pilotUnit(): Unit | null {
    if (this.pilotShikiId === null) return null;
    const u = this.unit(this.pilotShikiId);
    return u && u.alive ? u : null;
  }

  get pilotingShiki(): boolean {
    return this.pilotShikiId !== null;
  }

  /** Có Mahoraga của Megumi trên sân để nắm quyền điều khiển. */
  canPilotMahoraga(): boolean {
    return !this.ended && this.player.hero.alive && !!this.playerMahoraga();
  }

  /** Bấm E: chuyển sang điều khiển Mahoraga, bấm lại để về Megumi. */
  togglePilotMahoraga(): boolean {
    if (this.pilotShikiId !== null) {
      this.setPilot(null);
      return true;
    }
    const m = this.playerMahoraga();
    if (!m || this.ended) return false;
    this.setPilot(m);
    return true;
  }

  private setPilot(m: Unit | null): void {
    const was = this.pilotShikiId;
    this.pilotShikiId = m ? m.id : null;
    this.pilotPending = null;
    this.moveOrder = null;
    this.holdUntil = 0;
    if (was !== this.pilotShikiId) this.emit({ type: 'pilot', t: this.time, unit: m?.id ?? was ?? 0, on: !!m });
  }

  canMahoragaSkill(slot: 1 | 2 | 3): { ok: boolean; reason?: string } {
    const u = this.pilotUnit();
    if (!u) return { ok: false, reason: 'Chưa điều khiển Mahoraga' };
    if (this.time < u.stunnedUntil) return { ok: false, reason: 'Đang bị choáng' };
    if (!this.mahoragaReady(u, slot)) return { ok: false, reason: 'Đang hồi chiêu' };
    return { ok: true };
  }

  /** Bấm chiêu của Mahoraga (đang điều khiển). Đang ra đòn thì chiêu chờ đòn xong mới tung. */
  requestMahoragaSkill(slot: 1 | 2 | 3): boolean {
    if (!this.canMahoragaSkill(slot).ok) return false;
    this.pilotPending = slot;
    return true;
  }

  /** Thông tin hàng chiêu Mahoraga cho giao diện (null khi không điều khiển). */
  mahoragaPilotInfo(): { hp: number; maxHp: number; adapt: number; skills: { slot: 1 | 2 | 3; left: number; total: number; ok: boolean }[] } | null {
    const u = this.pilotUnit();
    if (!u) return null;
    const c = MAHORAGA_SKILLS;
    const totals = [c.rush.cooldown, c.slam.cooldown, c.judgement.cooldown];
    return {
      hp: u.hp,
      maxHp: u.maxHp,
      adapt: this.adaptLevel(u),
      skills: ([1, 2, 3] as const).map((slot) => ({
        slot,
        left: Math.max(0, (u.skillReady[`m${slot}`] ?? 0) - this.time),
        total: totals[slot - 1],
        ok: this.canMahoragaSkill(slot).ok,
      })),
    };
  }

  /** Mahoraga theo tay người chơi: di chuyển bằng phím hoặc chạm sân, tự đấm khi đứng yên cạnh địch. */
  private pilotShikiAct(u: Unit, dt: number): void {
    if (this.pilotPending) {
      const slot = this.pilotPending;
      this.pilotPending = null;
      if (this.mahoragaReady(u, slot)) {
        this.castMahoraga(u, slot, this.pilotTarget(u));
        return;
      }
    }
    const rooted = this.time < u.rootedUntil;
    const hasVec = Math.hypot(this.moveVec.x, this.moveVec.y) > 0.05;
    const spd = (this.effectiveMoveSpeed(u) * 1.12 * dt) / 1000;
    const edge = this.edge(u);
    if (hasVec && !rooted) {
      const len = Math.hypot(this.moveVec.x, this.moveVec.y) || 1;
      u.x = Math.min(ARENA.width - edge, Math.max(edge, u.x + (this.moveVec.x / len) * spd));
      u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y + (this.moveVec.y / len) * spd * 0.85));
      this.face(u, this.moveVec.x, 0.08);
      this.setMoving(u, true);
      this.holdUntil = this.time + 1500;
      return;
    }
    if (this.moveOrder && !rooted) {
      const dx = this.moveOrder.x - u.x;
      const dy = this.moveOrder.y - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        const r = Math.min(1, spd / dist);
        u.x += dx * r;
        u.y += dy * r;
        this.face(u, dx, 1.5);
        this.setMoving(u, true);
        this.holdUntil = this.time + 1500;
        return;
      }
      this.moveOrder = null;
      this.holdUntil = this.time + 1500;
    }
    if (this.autoSkill && this.time >= (u.skillReady.special ?? 0)) {
      const t = this.pilotTarget(u);
      if (t && this.mahoragaSkill(u, t)) {
        u.skillReady.special = this.time + SHIKIGAMI.mahoraga.specialEveryMs;
        return;
      }
    }
    const target = this.pilotTarget(u);
    if (!target) {
      this.setMoving(u, false);
      return;
    }
    if (this.dist(u, target) > this.reachTo(u, target) - 4) {
      // Vừa tự đi tới chỗ khác thì đứng yên chờ, hết lúc đó mới tự lao vào địch gần nhất (giống tướng).
      if (rooted || (this.time < this.holdUntil && this.focusTargetId === null)) this.setMoving(u, false);
      else this.moveToward(u, target, dt);
      return;
    }
    this.setMoving(u, false);
    this.face(u, target.x - u.x, 1);
    if (this.time >= u.nextAttack) this.mahoragaPunch(u, target);
  }

  /** Mục tiêu của Mahoraga đang điều khiển: địch người chơi chạm chọn, không thì địch gần nhất. */
  private pilotTarget(u: Unit): Unit | null {
    if (this.focusTargetId !== null) {
      const f = this.unit(this.focusTargetId);
      if (f && f.alive && f.team !== u.team && !f.untargetable) return f;
    }
    return this.nearest(u);
  }

  private dismissClone(u: Unit): void {
    if (!u.alive) return;
    if (u.shiki) {
      this.recallShikiUnit(u);
      return;
    }
    if (u.action) this.cancelToken(u.action.token);
    u.action = null;
    u.alive = false;
    u.moving = false;
    this.emit({ type: 'clone', t: this.time, unit: u.id, owner: u.ownerId ?? 0, on: false });
  }

  // ------------------------------------------------------------ đối thủ

  private isBoss(u: Unit): boolean {
    const fid = forestIdOf(u.look);
    // Boss Ải Thu Phục (thức thần không có chủ) không bị choáng, kéo hay đẩy lùi.
    return u.look === 'shadowBoss' || (!!fid && !!FOREST_UNITS[fid].boss) || (!!u.shiki && u.ownerId === null);
  }

  /**
   * Lính đỡ đòn gần nhất kéo đối thủ thường về phía mình: phải trong `TAUNT_RADIUS` và gần đối thủ hơn
   * mục tiêu nó đang nhắm (tướng hoặc phân thân). Boss luôn nhắm tướng.
   */
  private tauntGuardFor(u: Unit, target: { x: number; y: number }): TroopUnit | null {
    if (this.isBoss(u)) return null;
    const floor = (p: { x: number; y: number }) => Math.hypot(p.x - u.x, (p.y - u.y) * 2);
    const toTarget = this.dist(u, target);
    let best: TroopUnit | null = null;
    let bd = Infinity;
    for (const g of this.troops) {
      if (g.hp <= 0 || !troopDef(g.kind).taunt) continue;
      const d = floor(g);
      if (d <= TAUNT_RADIUS && d < toTarget && d < bd) {
        bd = d;
        best = g;
      }
    }
    return best;
  }

  /** Phó tướng còn sống đứng gần kẻ địch `u` hơn mục tiêu nó đang nhắm: quái luôn đánh đối tượng gần nhất. */
  private nearerAlly(u: Unit, target: { x: number; y: number }): AllyHeroUnit | null {
    if (u.team !== 'enemy') return null;
    let best: AllyHeroUnit | null = null;
    let bd = this.dist(u, target);
    for (const a of this.allyHeroes) {
      if (!a.alive) continue;
      const d = this.dist(u, a);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  /** Đi tới đứng cạnh Phó tướng, lệch sâu theo mã để cả nhóm không dồn vào một điểm. Trả true khi đã vào tầm. */
  private closeInOn(u: Unit, a: AllyHeroUnit, dt: number): boolean {
    const pad = Math.max(0, (this.wideHalf(u) ?? 28 * this.bodySize(u)) - 28);
    const side = u.x >= a.x ? 1 : -1;
    const inReach = Math.abs(a.x - u.x) <= this.reach(u) + pad + 8 && Math.abs(a.y - u.y) <= ATTACK_DY;
    if (!inReach) {
      if (this.time < u.rootedUntil) this.setMoving(u, false);
      else this.moveTo(u, a.x + side * (Math.max(52, this.reach(u) - 10) + pad), a.y + ((u.id % 3) - 1) * 20, a, dt);
      return false;
    }
    this.setMoving(u, false);
    this.face(u, a.x - u.x, 1);
    return true;
  }

  /** Quái đánh thường Phó tướng. */
  private enemyStrikeAlly(u: Unit, g: AllyHeroUnit): void {
    const fid = forestIdOf(u.look);
    const p = fid ? FOREST_UNITS[fid].attack : ENEMY_PUNCH;
    const a = this.beginAction(u, 'enemyPunch', p.duration);
    u.nextAttack = this.time + this.enemyAttackGap(u);
    this.schedule(a.start + p.hitAt, a.token, () => this.hitAlly(u, g, 1, this.reach(u) * 1.7));
  }

  /** Nhịp nghỉ giữa hai đòn của quái, dài ra khi bị làm chậm. */
  private enemyAttackGap(u: Unit): number {
    let aspdDiv = 1;
    if (this.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
    if (this.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
    return (u.attackInterval / aspdDiv) * (0.9 + this.rand() * 0.3);
  }

  /** Một đòn của địch trúng Phó tướng nếu còn trong tầm `maxDist`. */
  private hitAlly(u: Unit, g: AllyHeroUnit, mult: number, maxDist = Infinity): void {
    if (!u.alive || !g.alive || this.dist(u, g) > maxDist) return;
    let raw = u.atk * mult;
    if ((this.weakened.get(u.id) ?? 0) > this.time) raw *= WEAKEN_ATK_MULT;
    this.hurtAllyHero(g, raw, u);
  }

  /** Thức thần phe địch (boss Ải Thu Phục hoặc của Megumi địch) đánh thường Phó tướng. */
  private shikiStrikeAlly(u: Unit, g: AllyHeroUnit): void {
    const d = SHIKIGAMI[u.shiki!];
    const far = this.reach(u) * 1.7 + this.wideExtra(u);
    const gap = u.attackInterval / this.attackSpeed(u);
    if (u.shiki !== 'mahoraga') {
      const a = this.beginAction(u, 'shikiAttack', d.attackMs);
      u.nextAttack = this.time + gap;
      this.schedule(a.start + d.hitAt, a.token, () => this.hitAlly(u, g, 1, far));
      return;
    }
    const c = MEGUMI_TUNING.mahoragaCombo;
    const step = u.basicSwings++ % 3;
    if (step < 2) {
      const a = this.beginAction(u, 'shikiPunch', d.attackMs, undefined, step === 0 ? 'R' : 'L');
      u.nextAttack = this.time + gap;
      this.schedule(a.start + d.hitAt, a.token, () => this.hitAlly(u, g, c.punchMult, far));
      return;
    }
    const a = this.beginAction(u, 'shikiFlurry', MAHORAGA_FLURRY_MS);
    u.nextAttack = this.time + MAHORAGA_FLURRY_MS + gap;
    for (const hit of MAHORAGA_FLURRY) this.schedule(a.start + hit.at, a.token, () => this.hitAlly(u, g, c.flurryMult, far));
  }

  /** Đối thủ đi tới đứng cạnh lính đỡ đòn rồi đánh nó. */
  private fightGuard(u: Unit, g: TroopUnit, dt: number): void {
    const side = u.x >= g.x ? 1 : -1;
    const gx = g.x + side * Math.max(48, this.reach(u) - 10);
    const gy = g.y;
    const inReach = Math.abs(g.x - u.x) <= this.reach(u) + 8 && Math.abs(g.y - u.y) <= ATTACK_DY;
    if (inReach) {
      this.setMoving(u, false);
      this.face(u, g.x - u.x, 1);
      if (this.time >= u.nextAttack) this.enemyStrikeGuard(u, g);
    } else this.moveTo(u, gx, gy, g, dt);
  }

  private enemyStrikeGuard(u: Unit, g: TroopUnit): void {
    const fid = forestIdOf(u.look);
    const p = fid ? FOREST_UNITS[fid].attack : ENEMY_PUNCH;
    const a = this.beginAction(u, 'enemyPunch', p.duration);
    let aspdDiv = 1;
    if (this.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
    if (this.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
    u.nextAttack = this.time + (u.attackInterval / aspdDiv) * (0.9 + this.rand() * 0.3);
    this.schedule(a.start + p.hitAt, a.token, () => {
      if (!u.alive || !this.troops.includes(g)) return;
      if (Math.abs(g.x - u.x) > this.reach(u) * 1.7 || Math.abs(g.y - u.y) > ATTACK_DY * 2) return;
      let raw = u.atk;
      if ((this.weakened.get(u.id) ?? 0) > this.time) raw *= WEAKEN_ATK_MULT;
      this.hurtTroop(g, raw);
    });
  }

  /**
   * Lính nhận `raw` sát thương, giảm theo phòng thủ riêng. Trả về phần sát thương gốc đã đỡ được.
   * Lính hết máu thì tan biến và rời trận.
   */
  private hurtTroop(g: TroopUnit, raw: number): number {
    if (raw <= 0) return 0;
    const loss = Math.min(g.hp, Math.max(1, Math.round((raw * 100) / (100 + g.def))));
    const blocked = Math.min(raw, Math.ceil((loss * (100 + g.def)) / 100));
    g.hp -= loss;
    g.hurtAt = this.time;
    if (troopDef(g.kind).taunt) g.blockAt = this.time;
    const died = g.hp <= 0;
    this.troopQueue.push({ type: 'block', t: this.time, troopId: g.id, kind: g.kind, x: g.x, y: g.y, blocked, died });
    if (died) {
      this.troopQueue.push({ type: 'dissolve', t: this.time, troopId: g.id, kind: g.kind, x: g.x, y: g.y, facing: g.facing });
      this.troops.splice(this.troops.indexOf(g), 1);
    }
    return blocked;
  }

  /** Đồng minh cùng phe (không tính phân thân) đang có tỉ lệ máu thấp nhất. */
  private weakestTeammate(u: Unit): Unit | null {
    let best: Unit | null = null;
    for (const o of this.units) {
      if (!o.alive || o.team !== u.team || o.untargetable) continue;
      if (!best || o.hp / o.maxHp < best.hp / best.maxHp) best = o;
    }
    return best;
  }

  /** Lính địch hồi máu cho đồng minh yếu nhất cùng phe. */
  private troopHeal(u: Unit, amount: number): void {
    const ally = this.weakestTeammate(u);
    if (!ally) return;
    const gain = Math.min(ally.maxHp - ally.hp, Math.round(amount));
    if (gain <= 0) return;
    ally.hp += gain;
    this.emit({ type: 'heroHeal', t: this.time, unit: ally.id, amount: gain });
  }

  /**
   * Lính địch: cận chiến đứng vào chỗ quanh mục tiêu như quái thường, đánh xa giữ cự ly gần hết tầm,
   * lính chỉ hồi máu đứng sau và hồi cho đồng minh yếu nhất. Nhịp đòn và lúc chạm theo loại lính.
   */
  private enemyTroopAct(u: Unit, target: Unit, dt: number): void {
    const def = troopDef(u.troopKind!);
    const pureHeal = def.base.heal > 0 && def.base.atk === 0;
    const ally = this.nearerAlly(u, target);
    if (def.melee) {
      const guard = this.tauntGuardFor(u, ally ?? target);
      if (guard) {
        this.fightGuard(u, guard, dt);
        return;
      }
      if (ally) {
        if (this.closeInOn(u, ally, dt) && this.time >= u.nextAttack) this.troopStrike(u, ally, def, false);
        return;
      }
      const slot = this.slotFor(u, target);
      const inReach = Math.abs(target.x - u.x) <= this.reachTo(u, target) + 8 && Math.abs(target.y - u.y) <= ATTACK_DY;
      if (inReach && Math.hypot(slot.x - u.x, (slot.y - u.y) * 1.4) < 22) {
        this.setMoving(u, false);
        this.face(u, target.x - u.x, 1);
        if (this.time >= u.nextAttack) this.troopStrike(u, target, def, false);
      } else this.moveTo(u, slot.x, slot.y, target, dt);
      return;
    }
    // Đánh xa và hồi máu: đứng phía mình, cách mục tiêu gần hết tầm, mỗi lính một hàng sâu khác nhau.
    const aim = ally ?? target;
    const side = u.x >= aim.x ? 1 : -1;
    const stand = pureHeal ? u.range * 0.8 : u.range - 40;
    const gx = Math.min(ARENA.width - 40, Math.max(40, aim.x + side * stand));
    const gy = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, aim.y + ((u.id % 3) - 1) * 40));
    const inRange = Math.abs(aim.x - u.x) <= u.range + 8 && Math.abs(aim.y - u.y) <= 90;
    if (inRange && Math.abs(gx - u.x) < 60) {
      this.setMoving(u, false);
      this.face(u, aim.x - u.x, 1);
      if (this.time >= u.nextAttack) this.troopStrike(u, aim, def, pureHeal);
    } else this.moveTo(u, gx, gy, aim, dt);
  }

  private troopStrike(u: Unit, target: Unit | AllyHeroUnit, def: ReturnType<typeof troopDef>, pureHeal: boolean): void {
    const a = this.beginAction(u, 'enemyPunch', def.actionMs, target.id);
    let aspdDiv = 1;
    if (this.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
    if (this.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
    u.nextAttack = this.time + (u.attackInterval / aspdDiv) * (0.9 + this.rand() * 0.3);
    const heal = troopStats(u.troopKind!, u.level).heal;
    this.schedule(a.start + def.windupMs, a.token, () => {
      if (!u.alive) return;
      if (heal > 0) this.troopHeal(u, heal);
      if (pureHeal) return;
      const t = target;
      if (!t.alive) return;
      if (def.melee && this.dist(u, t) > this.reach(u) * 1.7) return;
      const victims = def.aoeRadius
        ? this.foes(u).filter((o) => o === t || Math.hypot(o.x - t.x, o.y - t.y) <= def.aoeRadius!)
        : 'team' in t
          ? [t]
          : [];
      for (const v of victims) this.dealDamage(u, v, 1, 'enemy');
      for (const a of this.allyHeroes) if (a === t || (def.aoeRadius && a.alive && Math.hypot(a.x - t.x, a.y - t.y) <= def.aoeRadius)) this.hitAlly(u, a, 1);
      if (def.aoeRadius) {
        for (const g of [...this.troops]) if (Math.hypot(g.x - t.x, g.y - t.y) <= def.aoeRadius) this.hurtTroop(g, u.atk);
      }
    });
  }

  private enemyPunch(u: Unit, target: Unit): void {
    const fid = forestIdOf(u.look);
    const p = fid ? FOREST_UNITS[fid].attack : ENEMY_PUNCH;
    const a = this.beginAction(u, 'enemyPunch', p.duration, target.id);
    let aspdDiv = 1;
    if (this.hostileDomain(u)) aspdDiv *= CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult;
    if (this.time < u.slowedUntil) aspdDiv *= CHUCUOI_TUNING.tramcanhda.slowFactor;
    u.nextAttack = this.time + (u.attackInterval / aspdDiv) * (0.9 + this.rand() * 0.3);
    this.schedule(a.start + p.hitAt, a.token, () => {
      const t = this.unit(target.id);
      if (t && t.alive && this.dist(u, t) <= this.reach(u) * 1.7) this.dealDamage(u, t, 1, 'enemy');
    });
  }

  /**
   * Boss tung kỹ năng khi tới lượt: chọn kỹ năng đã hồi theo thứ tự trong config (Bạo Chùy Cổ Mộc cần
   * mục tiêu ở gần, Cơn Thịnh Nộ Đại Ngàn chỉ khi máu thấp). Đòn chạm và hiệu ứng ở khung 7 đến 8.
   */
  private bossSkill(u: Unit, target: Unit | AllyHeroUnit): boolean {
    const fid = forestIdOf(u.look);
    if (!fid || this.time < u.nextSkill || isSilenced(u, this.time)) return false;
    const skills = FOREST_UNITS[fid].skills;
    if (!skills.length) return false;
    const hpRate = u.hp / u.maxHp;
    const near = Math.abs(target.x - u.x) <= this.reach(u) + 70 && Math.abs(target.y - u.y) <= 60;
    const ok = (sk: ForestSkillDef) =>
      this.time >= (u.skillReady[sk.id] ?? 0) && (!sk.belowHp || hpRate <= sk.belowHp) && (sk.place !== 'front' || near);
    // Cơn thịnh nộ ưu tiên khi đủ điều kiện, còn lại theo thứ tự.
    const pick = skills.find((sk) => sk.belowHp && ok(sk)) ?? skills.find((sk) => !sk.belowHp && ok(sk));
    if (!pick) return false;
    this.castSkill(u, pick, target);
    return true;
  }

  private castSkill(u: Unit, sk: ForestSkillDef, target: Unit | AllyHeroUnit): void {
    const a = this.beginAction(u, 'enemySkill', clipMs(sk.clip), target.id);
    a.skill = sk.id;
    this.face(u, target.x - u.x, 1);
    u.skillReady[sk.id] = this.time + sk.cooldown;
    u.nextSkill = this.time + clipMs(sk.clip) + 2200 + this.rand() * 900;
    u.nextAttack = Math.max(u.nextAttack, this.time + clipMs(sk.clip) + 300);
    this.emit({ type: 'enemySkill', t: this.time, unit: u.id, skill: sk.id, targetId: target.id });
    const hitAt = a.start + impactMs(sk);
    for (let k = 0; k < sk.ticks; k++) {
      // Lần chạm đầu gắn với động tác (bị huỷ nếu boss gục); các lần sau là vùng độc còn lại trên sân.
      this.schedule(hitAt + k * sk.tickGap, k === 0 ? a.token : 0, () => this.skillImpact(u, sk, target.id, k));
    }
  }

  /** Điểm nổ của kỹ năng và các mục tiêu trong vùng. Lưu điểm của lần chạm đầu cho các lần sau. */
  private skillPoints = new Map<number, { x: number; y: number }[]>();

  private skillImpact(u: Unit, sk: ForestSkillDef, targetId: number, tick: number): void {
    if (tick > 0 && !u.alive) return;
    if (tick === 0 && !u.alive) return;
    let points = tick > 0 ? this.skillPoints.get(u.id) : undefined;
    if (!points) {
      const t = this.unit(targetId) ?? this.allyHeroes.find((a) => a.id === targetId);
      const heroes = this.units.filter((o) => o.alive && o.team !== u.team && !o.untargetable);
      if (sk.place === 'front') points = [{ x: u.x + u.facing * this.reach(u) * 0.85, y: u.y }];
      else if (sk.place === 'field') points = heroes.map((o) => ({ x: o.x, y: o.y }));
      else points = t && t.alive ? [{ x: t.x, y: t.y }] : heroes.slice(0, 1).map((o) => ({ x: o.x, y: o.y }));
      this.skillPoints.set(u.id, points);
    }
    this.emit({ type: 'enemySkillHit', t: this.time, unit: u.id, skill: sk.id, points, tick });
    for (const o of this.units) {
      if (!o.alive || o.team === u.team || o.untargetable) continue;
      const hit = points.some((p) => Math.hypot(o.x - p.x, (o.y - p.y) * 2) <= sk.radius);
      if (!hit) continue;
      this.dealDamage(u, o, sk.damage, 'enemy');
      if (sk.root && tick === 0) o.rootedUntil = Math.max(o.rootedUntil, this.time + sk.root);
    }
    for (const a of this.allyHeroes) {
      if (a.alive && points.some((p) => Math.hypot(a.x - p.x, (a.y - p.y) * 2) <= sk.radius)) this.hitAlly(u, a, sk.damage);
    }
  }

  // ------------------------------------------------------------ sát thương

  /** Long Bộ Tá Lực: luôn bật suốt thời gian Kael ở dạng rồng, không hồi chiêu, không cần máu thấp. */
  parryActive(u: Unit): boolean {
    const c = this.heroCtx(u);
    return !!c && u.dragon && this.canAt(c, u.level, 'longlan');
  }

  /** Sát thương được tính đúng lúc sự kiện trúng chạy, theo trạng thái hiện tại (đã Long Hóa hay chưa). */
  private dealDamage(att: Unit, tgt: Unit, mult: number, kind: AnyHitKind, hand?: Hand, index?: number): void {
    if (!tgt.alive || !att.alive) return;
    if (this.time >= tgt.dodgeFrom && this.time < tgt.dodgeUntil) {
      this.emit({ type: 'dodge', t: this.time, unit: tgt.id, attacker: att.id });
      return;
    }
    // Ngữ cảnh của người ra đòn và của tướng bị đánh: không phụ thuộc ngữ cảnh đang chạy.
    const ac = this.ctxOf(att);
    const tc = this.heroCtx(tgt);
    if (att.team !== tgt.team && this.parryActive(tgt) && this.rand() < SKILL_TUNING.taluc.chance) {
      // Long Bộ Tá Lực: gạt đòn, rồi phản một cú vào kẻ vừa đánh nếu nó còn trong tầm.
      this.emit({ type: 'dodge', t: this.time, unit: tgt.id, attacker: att.id, parry: true });
      this.schedule(this.time + SKILL_TUNING.taluc.counterDelay, 0, () => {
        if (!tgt.alive || !att.alive || !tgt.dragon) return;
        if (this.dist(tgt, att) > this.reachTo(tgt, att) * 1.8) return;
        this.face(tgt, att.x - tgt.x, 1);
        this.dealDamage(tgt, att, SKILL_TUNING.taluc.counterMult, 'dragonCounter', tgt.nextHand);
      });
      return;
    }
    const tune = SKILL_TUNING;
    let raw = att.atk * mult * rallyDamage(att, this.time);
    if (this.time < att.empowerUntil) raw *= 1 + MEGUMI_CHANNEL.dmg;
    if (tc && att.team !== tgt.team) {
      if ((this.weakened.get(att.id) ?? 0) > this.time) raw *= WEAKEN_ATK_MULT;
      if (tc.heroId === 'chucuoi' && this.canAt(tc, tgt.level, 'hoithocayda')) {
        raw *= 1 - CHUCUOI_TUNING.hoithocayda.dmgReduce;
      }
      const myTroops = tc === this.player ? this.troops : [];
      const guard = myTroops.find((u) => troopDef(u.kind).taunt) ?? myTroops[0];
      if (guard) {
        // Lính đỡ một phần đòn đánh tướng; phần đỡ được giảm theo phòng thủ riêng của lính.
        raw -= this.hurtTroop(guard, Math.floor(raw * troopDef(guard.kind).guardShare));
      } else if (tc === this.player) {
        const allyGuard = this.allyHeroes.find((a) => a.alive);
        if (allyGuard && raw > 4) {
          const share = Math.floor(raw * 0.22);
          raw -= this.hurtAllyHero(allyGuard, share, att);
        }
      }
    }
    let crit = false;
    let armorFactor = 1;
    if (ac) {
      if (this.canAt(ac, att.level, 'huyetmach')) {
        raw *= 1 + att.passiveStacks * tune.huyetmach.perStack;
        // Long Huyết bùng phát: cú Long Quyền kết combo luôn chí mạng.
        if (kind === 'finisher' && att.passiveStacks >= tune.huyetmach.maxStacks) {
          raw *= tune.huyetmach.finisherCrit;
          crit = true;
        }
      }
      if (att.dragon) raw *= 1 + tune.longhoa.dmg;
      // Long Thần Nhất Quyền luôn chí mạng.
      if (kind === 'dragonGodFist') {
        raw *= tune.longthan.critMult;
        crit = true;
      }
      if (this.isSaint(att)) raw *= 1 + DIEPHAM_TUNING.hienhoa.dmg;
      if (ac.heroId === 'lubu' && att.killStacks > 0 && this.canAt(ac, att.level, 'satthan')) {
        raw *= 1 + att.killStacks * LUBU_TUNING.satthan.atkPerStack;
      }
      if (ac.heroId === 'lubu' && this.canAt(ac, att.level, 'vosong')) {
        armorFactor = 1 - LUBU_TUNING.vosong.armorIgnore;
        if (tgt.burnUntil > this.time || tgt.stunnedUntil > this.time) raw *= 1 + LUBU_TUNING.vosong.debuffBonus;
      }
      if (ac.heroId === 'vanlong' && this.canAt(ac, att.level, 'thanlongchiuy')) {
        // Thần Long Chi Uy: sét đánh trúng đối thủ đang ướt mạnh hơn.
        const shock = kind === 'vanlongBolt' || kind === 'vanlongStorm';
        if (shock && tgt.wetUntil > this.time) raw *= 1 + VANLONG_TUNING.thanlongchiuy.shockBonus;
      }
      if (ac.heroId === 'chucuoi' && this.canAt(ac, att.level, 'quanghan')) {
        if (tgt.slowedUntil > this.time || this.domainOn(ac)) raw *= 1 + CHUCUOI_TUNING.quanghan.moonBonus;
      }
      if (this.canAt(ac, att.level, 'hoanhan')) {
        const hn = WUKONG_TUNING.hoanhan;
        if (tgt.look.startsWith('shadow')) raw *= 1 + hn.illusionBonus;
        if (this.rand() < hn.critChance) {
          raw *= hn.critMult;
          crit = true;
        }
      }
    }
    const def = tgt.def * (tgt.dragon ? 1 + tune.longhoa.def : 1) * (this.isSaint(tgt) ? 1 + DIEPHAM_TUNING.hienhoa.def : 1) * armorFactor * defFactor(tgt, this.time);
    const spread = this.cfg.damageSpread ? 1 + (this.spreadRand() * 2 - 1) * this.cfg.damageSpread : 1;
    let dmg = Math.max(1, Math.round((raw * spread * 100) / (100 + def)));
    if (att.team !== tgt.team) {
      // Trừ tà: thức thần bị đánh mạnh hơn. Boss và tinh anh (không phải thức thần) khắc chế thức thần và hút máu.
      dmg = Math.round(dmg * exorciseDamageMult(tgt, this.time, !!tgt.shiki));
      if (FOE_COUNTERS.enabled && !att.shiki && this.isBoss(att)) {
        if (tgt.shiki) dmg = Math.round(dmg * (1 + FOE_COUNTERS.shikiBonus));
        applyMark(tgt, 'grievous', this.time + FOE_COUNTERS.grievousMs);
      }
    }
    if (tgt.adapt && att.team !== tgt.team) {
      // Thích Nghi của Mahoraga: mỗi chiêu bị giảm dần theo số lần đã trúng (Trừ tà làm giảm một nửa tác dụng).
      const ad = applyAdapt(tgt.adapt, kind, dmg);
      dmg = adaptedDamage(tgt, this.time, dmg, ad.damage);
      if (ad.notch !== null) this.emit({ type: 'adapt', t: this.time, unit: tgt.id, key: kind, level: ad.notch });
    }
    // Khiên trang bị (Kim Thuẫn) chặn trước khiên của tướng.
    if (att.team !== tgt.team) dmg = absorbWard(tgt, dmg, this.time);
    const absorbed = Math.min(tgt.shield, dmg);
    tgt.shield -= absorbed;
    const hpLoss = Math.min(tgt.hp, dmg - absorbed);
    tgt.hp -= hpLoss;
    const isDot = kind === 'lubuBurn' || kind === 'moonDot' || kind === 'shikiBleed';
    if (!isDot) tgt.hurtAt = this.time;
    const actual = hpLoss + absorbed;
    let heal = 0;
    // Thức thần của Megumi phó tướng: tính thành tích cho tướng chính như mọi Phó tướng khác.
    const owner = att.ownerId !== null ? (this.unit(att.ownerId) ?? (att.shiki ? this.player.hero : undefined)) : undefined;
    if (owner) {
      // phân thân: cộng vào thành tích của bản thể, không cho năng lượng
      owner.dealt += actual;
      owner.hitsLanded++;
    } else if (ac) {
      att.dealt += actual;
      if (!isDot) {
        att.hitsLanded++;
        // Mưa sấm của tuyệt kỹ đánh trúng cả sân nhiều lần: không cho nó hoàn năng lượng hay nạp ngọc,
        // nếu không tuyệt kỹ tự trả giá của chính nó khi đánh đông đối thủ.
        const ultStorm = kind === 'vanlongStorm';
        if (!att.saint && !ultStorm) att.energy = Math.min(tune.energy.max, att.energy + tune.energy.perHit);
        if (ac.heroId === 'vanlong') {
          // Long Châu: mỗi đòn trúng (trừ tia sét và mưa sấm) nạp một tầng sấm vào ngọc.
          if (kind !== 'vanlongBolt' && !ultStorm && this.canAt(ac, att.level, 'longchau')) att.pearl = Math.min(VANLONG_TUNING.longchau.maxPearl, att.pearl + 1);
          // Thần Long Chi Uy: đòn nước làm đối thủ ướt.
          if ((kind === 'vanlongBasic' || kind === 'vanlongVortex') && this.canAt(ac, att.level, 'thanlongchiuy')) {
            tgt.wetUntil = Math.max(tgt.wetUntil, this.time + VANLONG_TUNING.thanlongchiuy.wetMs);
          }
        }
        if (this.canAt(ac, att.level, 'huyetmach') && att.passiveStacks < tune.huyetmach.maxStacks) {
          att.passiveStacks += 1;
          if (att.passiveStacks === tune.huyetmach.maxStacks) {
            this.emit({ type: 'bloodline', t: this.time, unit: att.id });
            // Long Mạch Tuần Hoàn: Huyết Mạch đầy tầng thì Bách Liệt Quyền hồi xong ngay.
            if (this.canAt(ac, att.level, 'longmach')) att.cooldowns.combo = Math.min(att.cooldowns.combo, this.time);
          }
        }
        if (ac.heroId === 'kael' && this.canAt(ac, att.level, 'longmach')) {
          // Long Mạch Tuần Hoàn: đòn trúng ngoài chuỗi Bách Liệt / Cuồng Long rút ngắn hồi chiêu Bách Liệt và Thiên Long.
          const ak = att.action?.kind;
          if (ak !== 'combo' && ak !== 'dragonRampage') {
            const cut = tune.longmach.cdCutMs;
            att.cooldowns.combo = Math.max(Math.min(att.cooldowns.combo, this.time), att.cooldowns.combo - cut);
            att.cooldowns.ultimate = Math.max(Math.min(att.cooldowns.ultimate, this.time), att.cooldowns.ultimate - cut);
          }
        }
      }
      if (att.dragon && !isDot) {
        const low = this.canAt(ac, att.level, 'huyetmach') && att.hp / att.maxHp < tune.dalong.frenzyHp;
        const steal = low ? tune.dalong.lowHpLifesteal : tune.longhoa.lifesteal;
        heal = Math.min(att.maxHp - att.hp, Math.round(actual * steal * healFactor(att, this.time)));
        att.hp += heal;
      }
      if (ac.heroId === 'diepham' && !isDot && this.canAt(ac, att.level, 'khihuyet') && att.hp / att.maxHp < DIEPHAM_TUNING.khihuyet.hpThreshold) {
        // Khí Huyết Như Long: máu dưới 50% thì hồi theo sát thương gây ra.
        const kh = Math.min(att.maxHp - att.hp, Math.round(actual * DIEPHAM_TUNING.khihuyet.lifesteal * healFactor(att, this.time)));
        att.hp += kh;
        heal += kh;
      }
    }
    if (tc && att.team !== tgt.team && !tgt.saint) tgt.energy = Math.min(tune.energy.max, tgt.energy + tune.energy.perHurt);
    const killed = tgt.hp <= 0;
    this.emit({ type: 'hit', t: this.time, attacker: att.id, target: tgt.id, damage: actual, absorbed, heal, kind, hand, index, killed, crit });
    if (killed) {
      this.kill(tgt);
      if (!tgt.alive && ac && !owner && ac.heroId === 'lubu' && att.alive && att.team !== tgt.team && this.canAt(ac, att.level, 'satthan')) {
        // Sát Thần Chiến Ý: hạ một kẻ địch thì hồi năng lượng và cộng một tầng công.
        const st = LUBU_TUNING.satthan;
        att.energy = Math.min(tune.energy.max, att.energy + st.energyPerKill);
        att.killStacks = Math.min(st.maxStacks, att.killStacks + 1);
      }
    }
  }

  private kill(u: Unit): void {
    const kc = this.heroCtx(u);
    if (kc && kc.heroId === 'diepham' && !u.reviveUsed && !this.ended && this.canAt(kc, u.level, 'kimhuyet')) {
      // Kim Huyết Bất Diệt: mỗi trận một lần, gục thì đứng dậy với 30% máu và bất tử thoáng chốc.
      const kh = DIEPHAM_TUNING.kimhuyet;
      u.reviveUsed = true;
      u.hp = Math.max(1, Math.round(u.maxHp * kh.reviveHpPct));
      u.dodgeFrom = this.time;
      u.dodgeUntil = this.time + kh.invulnMs;
      if (u.action) {
        this.cancelToken(u.action.token);
        u.action = null;
      }
      this.emit({ type: 'revive', t: this.time, unit: u.id, hp: u.hp });
      return;
    }
    u.alive = false;
    u.hp = 0;
    if (u.action) this.cancelToken(u.action.token);
    u.action = null;
    u.moving = false;
    this.emit({ type: 'death', t: this.time, unit: u.id });
    if (u.shiki) this.onShikiDeath(u);
    if (this.crew && u.team === 'enemy' && u.ownerId === null) {
      this.crew.bounty(this.foe?.hero === u ? ARENA_ECONOMY.heroKillGold : ARENA_ECONOMY.killGold, u.x, u.y);
    }
    if (u === this.player.hero) {
      this.finish('defeat');
      return;
    }
    if (kc) {
      // Tướng địch gục: phân thân tan, lãnh địa tắt, công tắc biến hình trả về.
      for (const o of this.units) if (o.ownerId === u.id) this.dismissClone(o);
      this.withCtx(kc, () => this.endHeroState());
    }
    if (!this.enemies().some((e) => e.alive && e.ownerId === null)) this.nextWaveOrWin();
  }

  /** Tắt lãnh địa và trả tướng đang chạy về hình thường (hết trận hoặc tướng địch gục). */
  private endHeroState(): void {
    if (this.moonDomainUntil > 0) {
      this.moonDomainUntil = 0;
      this.emit({ type: 'moonDomain', t: this.time, on: false, duration: 0, unit: this.hero.id });
    }
    this.revertTransform();
    this.endSaint();
  }

  private finish(outcome: BattleResult['outcome']): void {
    if (this.ended) return;
    this.ended = true;
    // huỷ mọi sự kiện còn lại: đòn chưa trúng, hết hạn Long Hóa, giới hạn thời gian
    this.queue = [];
    for (const c of this.ctxs) {
      c.pending = noPending();
      this.withCtx(c, () => this.endHeroState());
      c.hero.shield = 0;
    }
    // Tư thế đang dở vẫn được vẽ nốt theo đồng hồ hiển thị, nhưng không còn sự kiện nào xảy ra.
    for (const u of this.units) u.moving = false;
    this.result = {
      outcome,
      time: this.time,
      damage: this.player.hero.dealt,
      hits: this.player.hero.hitsLanded,
      maxComboHits: this.maxComboHits,
      enemiesDefeated: this.enemies().filter((e) => !e.alive && e.ownerId === null).length,
    };
    this.emit({ type: 'end', t: this.time, result: this.result });
  }
}

export function clampDrop(p: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.min(ARENA.dropMaxX, Math.max(60, p.x)),
    y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, p.y)),
  };
}
