import { MAHORAGA_FLURRY, MAHORAGA_FLURRY_MS } from './mahoragaFlurry';
import { TROOP_DEFS, troopDef, troopStats, WEAKEN_ATK_MULT } from '../config/army';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { enemyBuffFor, type EnemyBuff } from '../config/enemyBuff';
import { DIEPHAM_TUNING } from '../config/diepham';
import { hasSkill, HEROES, heroStats, heroTierOf, SKILL_TUNING, type HeroId } from '../config/heroes';
import type { CivId } from '../config/civilizations';
import { civLook, civSkinFor } from '../config/siegeCivs';
import { basicHitAt, triSkillHero } from '../config/triSkillHeroes';
import { LUBU_TUNING } from '../config/lubu';
import { DEFAULT_SHIKIGAMI, MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_SKILLS, MEGUMI_TUNING, SHIKIGAMI, SHIKIGAMI_IDS, type ShikigamiId } from '../config/megumi';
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
import {
  ALLY_SKILL_GAP_MS,
  allyKitFor,
  canSubDragon,
  dragonMods,
  subKitFor,
  allyKitTargets,
  engageOffset,
  settleMoving,
  spreadHeroes,
  type AllyKitSkill,
} from '../config/allyKit';
import { computeTeamSynergy, type TeamMemberSpec, type TeamSynergySummary } from '../config/teamSynergy';
import { VANLONG_TUNING } from '../config/vanlong';
import type { AllyHeroUnit, AllyVisualEvent, ShikiFxKind } from './BattleSim';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from '../config/wukong';
import { COMBO } from '../heroes/combo';
import { godFistBeats } from '../heroes/dragonMoves';
import { cloudFlight, cloudPlan, type CloudPlan } from '../heroes/wukongArt';
import {
  castleStats,
  COMMANDER,
  COMMANDER_KIND,
  DEFENSE_MAX_TROOPS,
  DEFENSE_SUMMON_COOLDOWN_MS,
  DEFENSE_WAVES,
  ENDLESS_UNLIMITED,
  endlessWaveAffix,
  endlessWaveEnemies,
  ENDLESS_FIELD_CAP,
  packEndlessWave,
  endlessWaveMult,
  ENEMY_TYPES,
  enemyFortressStats,
  FIELD,
  FIRST_WAVE_AT_MS,
  SIEGE_FIELD,
  SIEGE_RAM_KIND,
  siegeFortress,
  siegeGarrisonWave,
  siegeMult,
  SPAWN_INTERVAL_MS,
  stageMult,
  TROOP_FIELD,
  WAR_ORDER_TUNING,
  WAVE_GAP_MS,
  WAVE_MAX_MS,
  waveEnemies,
  type DefenseMode,
  type EndlessAffixDef,
  type EnemyType,
  type WarOrderSlot,
} from '../config/defense';
import {
  MINER_KIND,
  LANE,
  LANE_FIELD,
  laneFoeAi,
  laneFoeCastle,
  laneFoeTroopLevel,
  laneFoeUnitCost,
  laneSide,
  laneTroopCost,
  type LaneFoe,
  type LaneFoeUnit,
  type LaneOrder,
} from '../config/lane';
import { DEFENSE_ECONOMY, KILL_GOLD, WAR_ORDER_GOLD, type BattleEconomy } from '../config/battleGold';
import { absorbWard, adaptedDamage, applyMark, defFactor, exorciseDamageMult, FOE_COUNTERS, healFactor, isSilenced, rallyAspd, rallyDamage, type CounterMarks } from '../config/counters';
import type { ItemId } from '../config/equipment';
import { ItemSquad, type ItemHolder, type ItemSpec, type ItemStatus, type ItemUnitLike } from '../systems/itemSquad';

/**
 * Mô phỏng màn bảo vệ thành (Quân đoàn), không phụ thuộc Phaser và không đọc hay ghi bản lưu.
 * Đồng hồ tiến theo bước cố định như BattleSim nên kết quả chỉ phụ thuộc hạt giống và thao tác người chơi.
 *
 * - Quái xuất hiện bên phải theo đợt, đi sang trái. Gặp lính trong tầm để ý thì đánh lính (ưu tiên lính đỡ đòn),
 *   không thì đi thẳng tới cổng và đánh thành.
 * - Lính ra từ cổng thành, đánh quái gần nhất; hết quái thì về điểm tập kết trước cổng.
 * - Tháp tên trên thành tự bắn quái gần nhất trong tầm.
 * - Tướng thống lĩnh (nếu có) ra trận từ đầu cùng bộ kỹ năng, nội tại, năng lượng, biến hình và phân thân theo cấp mở khoá
 *   (có thể bấm tay Q/W/E hoặc bật Tự động kỹ năng).
 */

export const DEF_STEP_MS = 10;
/** Cỡ vẽ thức thần ở sân này so với Đấu trường. */
const DEFENSE_SHIKI_SIZE = MEGUMI_TUNING.scale.defense / MEGUMI_TUNING.scale.arena;
export const DEF_MAX_FRAME_MS = 250;
/** Thân quái/lính đã gục được giữ lại để hiển thị mờ dần. */
/** Mã Phó tướng bắt đầu từ số này. */
const SUB_ID_BASE = 2000;
/** Quái ở trận thủ thành bỏ đường ra đánh phe ta trong bán kính này. */
const ENEMY_AGGRO_PX = 165;
const DEAD_KEEP_MS = 900;
/** Mã mục tiêu đặc biệt: thành ta, trụ hộ thành địch và pháo đài chính của địch. */
export const CASTLE_TARGET = 0;
export const BASTION_TARGET = -10;
export const ENEMY_CASTLE_TARGET = -11;
/** Mã mục tiêu đặc biệt: nhà chính phe địch (chế độ công thành). */
export const FOE_CASTLE_TARGET = -5;
/** Mã kind của thức thần Megumi đứng trên sân (phe ta, không tính vào lính). */
export const SHIKI_KIND = -6;

/** Việc của thợ mỏ: đi tới mỏ, đào, mang vàng về cổng. */
export interface MinerJob {
  state: 'toMine' | 'mining' | 'toBase';
  until: number;
  carry: number;
}

export type DefenseSide = 'ally' | 'enemy';

export type CommanderSkillKind =
  | 'combo'
  | 'ultimate'
  | 'transform'
  | 'upper'
  | 'rampage'
  | 'godfist'
  | 'cloud'
  | 'spin'
  | 'clone'
  | 'havoc'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'saint1'
  | 'saint2'
  | 'saint3'
  | 'channel';

export interface CommanderSkillCast {
  kind: CommanderSkillKind;
  start: number;
  end: number;
  token: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  dashStart?: number;
  dashEnd?: number;
  cloud?: CloudPlan;
}

export interface DefenseClone {
  id: number;
  x: number;
  y: number;
  facing: 1 | -1;
  atk: number;
  range: number;
  speed: number;
  cooldownMs: number;
  windupMs: number;
  actionMs: number;
  born: number;
  expireAt: number;
  next: number;
  impact: number;
  actionStart: number;
  actionEnd: number;
  target: number;
  moving: boolean;
}

export interface CommanderState {
  heroId: HeroId;
  level: number;
  unlockAll: boolean;
  energy: number;
  shield: number;
  shieldUntil: number;
  dragon: boolean;
  saint: boolean;
  reviveUsed: boolean;
  invulnUntil: number;
  dodgeUntil: number;
  hasteUntil: number;
  passiveStacks: number;
  /** Lữ Bố, nội tại Sát Thần Chiến Ý: số tầng công cộng dồn từ lần hạ quái. */
  killStacks: number;
  /** Chú Cuội: đòn đánh thường đầu tiên trước mốc này (sau Nguyệt Ảnh Lướt) mạnh hơn. */
  empoweredUntil: number;
  /** Diệp Phàm: còn được lướt Hành Tự Bí lần hai trước mốc này; `dashCdEnd` là lúc hồi chiêu đầy đủ kết thúc. */
  dashRecastUntil: number;
  dashCdEnd: number;
  pearl: number;
  frenzy: boolean;
  moonDomainUntil: number;
  moonTickAt: number;
  cooldowns: {
    combo: number;
    shield: number;
    skill1: number;
    skill2: number;
    ultimate: number;
    transform: number;
    cloud: number;
    spin: number;
  };
  cast: CommanderSkillCast | null;
  pending: {
    skill1: boolean;
    skill2: boolean;
    skill3: boolean;
    ultimate: boolean;
    transform: boolean;
    /** Kael đã bấm Bách Liệt Quyền (Cuồng Long khi là rồng): ra đòn khi áp sát, giữ lệnh tới `comboUntil`. */
    combo: boolean;
    comboUntil: number;
  };
}

export interface DefenseUnit extends CounterMarks {
  id: number;
  side: DefenseSide;
  /** Loại lính (0..19) với phe ta, -1 với quái, COMMANDER_KIND với tướng thống lĩnh. */
  kind: number;
  /** Tướng thống lĩnh: mã tướng; lính và quái là null. */
  hero: HeroId | null;
  enemyType: EnemyType | null;
  look: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  heal: number;
  level: number;
  speed: number;
  range: number;
  cooldownMs: number;
  windupMs: number;
  actionMs: number;
  aoeRadius: number;
  weakenMs: number;
  taunt: boolean;
  born: number;
  next: number;
  /** Mốc tác động của đòn đang ra, 0 nếu không có. */
  impact: number;
  actionStart: number;
  actionEnd: number;
  target: number;
  moving: boolean;
  facing: 1 | -1;
  hurtAt: number;
  alive: boolean;
  deadAt: number;
  weakenUntil: number;
  /** Hiệu ứng khống chế / nguyên tố do kỹ năng tướng gây ra. */
  stunnedUntil: number;
  burnUntil: number;
  burnTickAt: number;
  burnDmg: number;
  slowedUntil: number;
  wetUntil: number;
  /** Tướng thống lĩnh đang gục: lúc hồi sinh. */
  reviveAt: number;
  /** Số đòn đã ra, để đếm tới đòn thống lĩnh / chuỗi 3 đấm. */
  swings: number;
  /** Đòn đang ra là đòn thống lĩnh. */
  strike: boolean;
  /** Thợ mỏ (chế độ công thành). */
  job?: MinerJob;
  /** Thợ mỏ ở Bảo vệ thành / Tử Thủ: quái không nhắm và không gây sát thương được. */
  immune?: boolean;
  /** Quái tinh anh gộp từ nhiều con: hệ số máu/đánh (thưởng vàng nhân theo). */
  eliteMult?: number;
  /** Tướng trấn thủ của địch ở Công thành: ra trận giữ cổng, dùng đủ bộ chiêu và hồi sinh khi thành còn đứng. */
  guard?: GuardState;
  /** Lính đóng sẵn theo trận hình (đấu người chơi): giữ quanh chỗ này, hết kẻ địch thì quay về. */
  post?: { x: number; y: number };
  /** Thức thần của Megumi (kind SHIKI_KIND): bộ não riêng, không đi qua act(). */
  shiki?: ShikiBrain;
  /** Bị Cóc trói chân: đứng yên tới mốc này (vẫn đánh được). */
  rootedUntil?: number;
  /** Chảy máu do Ngọc Khuyển cắn: mốc hết, mốc tick kế tiếp và thức thần gây ra. */
  bleedUntil?: number;
  bleedNext?: number;
  bleedBy?: number;
}

/** Trạng thái riêng của một thức thần trên sân (Bảo vệ thành, Tử Thủ, Công thành). */
export interface ShikiBrain {
  id: ShikigamiId;
  ownerId: number;
  /** Động tác đang làm (tên giống Đấu trường để dùng chung tranh): shikiSpawn, shikiAttack, shikiSpecial, shikiPunch, shikiFlurry, mahoRush, mahoSlam, mahoJudge. */
  action: { kind: string; start: number; end: number; token: number; hand?: 'L' | 'R'; targetId: number } | null;
  moveSince: number;
  nextAttack: number;
  attackInterval: number;
  specialAt: number;
  /** Hồi chiêu ba chiêu tự đánh của Mahoraga (lao húc, dậm đất, đấm phán xét). */
  mReady: [number, number, number];
  cycle: number;
  swings: number;
  /** Hiệu Lệnh / tiếng hú: tăng tốc đánh tới mốc này. */
  buffUntil: number;
  /** Trấn Bóng của Megumi: được cường hóa tới mốc này. */
  empowerUntil: number;
  adapt: AdaptState | null;
}

export interface GuardState {
  heroId: HeroId;
  slot: number;
  homeX: number;
  homeY: number;
  cd: number[];
  cast: AllyKitSkill | null;
  action: 'basic' | 'skill1' | 'skill2' | 'skill3' | 'transform' | null;
  nextAssist: number;
  reviveAt: number;
  foe: GuardFoe | null;
  /** Kael trấn thủ đã hóa rồng (đấu người chơi). */
  dragon: boolean;
  /** Số nhịp còn lại của chiêu đánh nhiều nhịp. */
  hitsLeft: number;
}

type GuardFoe = DefenseUnit | (AllyHeroUnit & { reviveAt: number });

/** Tướng trấn thủ: để ý kẻ địch trong chừng này quanh chỗ đứng, hồi sinh sau chừng này. */
const GUARD_ZONE = 620;
const GUARD_REVIVE_MS = 35_000;
/** Lính đóng theo trận hình chỉ đánh kẻ địch trong chừng này quanh chỗ đứng. */
const POST_ZONE = 420;

export interface DefenseResult {
  outcome: 'victory' | 'defeat' | 'aborted';
  mode?: DefenseMode;
  stage: number;
  /** Tổng số đợt của trận (0 nếu Vô Tận hoặc Công Thành). */
  totalWaves: number;
  /** Đợt đã dọn sạch. */
  wavesCleared: number;
  time: number;
  castleHp: number;
  castleMaxHp: number;
  enemyCastleHp?: number;
  enemyCastleMaxHp?: number;
  bastionDestroyed?: boolean;
  summoned: number;
  defeated: number;
  /** Chế độ công thành: máu nhà chính địch và tổng vàng phe ta đào được. */
  foeCastleHp?: number;
  foeCastleMaxHp?: number;
  goldMined?: number;
}

export type DefenseHeroFxKind =
  | 'shield'
  | 'heal'
  | 'dodge'
  | 'parry'
  | 'transform'
  | 'saint'
  | 'revive'
  | 'moonDomain'
  | 'godStill'
  | 'godEyes'
  | 'godDash'
  | 'godFreeze'
  | 'bloodline'
  | 'bolt'
  | 'storm'
  | 'crater'
  | 'fist'
  | 'wave'
  | 'waterJet'
  | 'dragonWave'
  | 'havocSlam';

export type DefenseEvent =
  | { type: 'summon'; t: number; unit: number; kind: number; x: number; y: number }
  | { type: 'spawn'; t: number; unit: number; enemyType: EnemyType; x: number; y: number }
  | { type: 'hit'; t: number; attacker: number; target: number; damage: number; fromX: number; fromY: number; x: number; y: number; kind: number; hits: { x: number; y: number }[]; strike?: boolean; crit?: boolean }
  | { type: 'heal'; t: number; unit: number; target: number; amount: number; fromX: number; fromY: number; x: number; y: number }
  | { type: 'arrow'; t: number; target: number; damage: number; fromX: number; fromY: number; x: number; y: number }
  | { type: 'castle'; t: number; attacker: number; damage: number; hp: number }
  | { type: 'death'; t: number; unit: number; side: DefenseSide; x: number; y: number }
  | { type: 'wave'; t: number; wave: number }
  | { type: 'commander'; t: number; unit: number; state: 'enter' | 'down' | 'revive'; x: number; y: number }
  | { type: 'heroSkill'; t: number; unit: number; heroId: HeroId; kind: CommanderSkillKind; slot?: 1 | 2 | 3 | 4; x: number; y: number; toX: number; toY: number; facing: 1 | -1 }
  | { type: 'heroFx'; t: number; fx: DefenseHeroFxKind; x: number; y: number; toX?: number; toY?: number; amount?: number; on?: boolean; facing?: 1 | -1; delay?: number }
  /** Trang bị đặc biệt của tướng `owner` vừa dùng từ (x, y) lên các mục tiêu (sát thương, máu hồi hoặc khiên). */
  | { type: 'item'; t: number; item: ItemId; owner: HeroId; x: number; y: number; targets: { id: number; x: number; y: number; amount: number }[] }
  | { type: 'enemyArrow'; t: number; target: number; damage: number; fromX: number; fromY: number; x: number; y: number }
  | { type: 'cannon'; t: number; phase: 'fire' | 'boom'; fromX: number; fromY: number; x: number; y: number; radius: number; flightMs: number; damage?: number }
  | { type: 'enemyStructure'; t: number; target: 'bastion' | 'castle'; damage: number; hp: number; maxHp: number; x: number; y: number; shielded?: boolean; ram?: boolean }
  | { type: 'bastionFall'; t: number; x: number; y: number }
  | { type: 'bossAlert'; t: number; enemyType: EnemyType; name: string; x: number; y: number }
  | { type: 'warOrder'; t: number; slot: WarOrderSlot; kind: 'ram' | 'fortify' | 'volley' | 'drum'; x: number; y: number; radius?: number }
  | { type: 'foeSummon'; t: number; unit: number; kind: number; x: number; y: number }
  | { type: 'miner'; t: number; unit: number; side: DefenseSide; x: number; y: number }
  | { type: 'gold'; t: number; side: DefenseSide; amount: number; x: number; y: number }
  | { type: 'foeCastle'; t: number; attacker: number; damage: number; hp: number }
  | { type: 'order'; t: number; side: DefenseSide; order: LaneOrder }
  | { type: 'shiki'; t: number; unit: number; shiki: ShikigamiId; on: boolean }
  | { type: 'shikiFx'; t: number; unit: number; shiki: ShikigamiId; fx: ShikiFxKind; points: { x: number; y: number }[] }
  | { type: 'adapt'; t: number; unit: number; level: number }
  | { type: 'totality'; t: number; unit: number; stacks: number }
  | { type: 'pilot'; t: number; unit: number; on: boolean }
  | { type: 'end'; t: number; result: DefenseResult };

export interface DefenseConfig {
  /** Chế độ trận: 'defense' (Bảo vệ thành 5 đợt), 'endless' (Tử thủ vô tận), 'siege' (Công thành chiến 2 thành). */
  mode?: DefenseMode;
  stage: number;
  /** Cấp Thành chính, quyết định máu thành và tháp tên. */
  castleLevel: number;
  /** Cấp các loại lính theo mã kind. */
  troopLevels?: readonly number[];
  /** Phần trăm sức mạnh lính cộng thêm từ Lò rèn. */
  troopPower?: number;
  /** Tướng thống lĩnh theo đội hình. Bỏ trống thì chỉ có lính. */
  commander?: { heroId: HeroId; level: number; unlockAllSkills?: boolean; startEnergy?: number };
  seed?: number;
  /** Số đợt quái. Mặc định DEFENSE_WAVES (5); trận giữ ô bị phản công rút gọn còn 3. */
  waves?: number;
  /** Tự động tung kỹ năng chủ động của tướng thống lĩnh. */
  autoSkill?: boolean;
  /** Các Phó tướng (ô 2–5 đội hình) xuất chiến trợ chiến và cộng hưởng đội hình. */
  allies?: readonly TeamMemberSpec[];
  /** Công Thành Chiến vào nền văn minh này: quân thủ thành là lính và tướng của phe đó. */
  foeCiv?: CivId;
  /** Độ khó công thành theo thang Pháo Đài Hắc Ám (mặc định bằng `stage`). */
  siegeLevel?: number;
  /**
   * Chế độ công thành: không có đợt quái; phe địch có nhà chính bên phải, thợ mỏ và tự mua quân.
   * Hai bên đào vàng trong trận để mua lính, trận chỉ kết thúc khi một nhà chính bị phá.
   */
  lane?: LaneFoe;
  /**
   * Bảo vệ thành và Tử Thủ có mỏ vàng: thợ mỏ đào vàng, quái gục thưởng vàng,
   * lính và Quân lệnh chỉ mua bằng vàng trong trận. Công thành (lane) luôn có mỏ.
   */
  economy?: boolean;
  /** Thức thần Megumi đã thu phục (bỏ trống: chỉ có Ngọc Khuyển). */
  shikigami?: Partial<Record<ShikigamiId, boolean>>;
  /** Trang bị đặc biệt của các tướng trong đội (config/equipment.ts). */
  items?: readonly ItemSpec[];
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

const LANE_MID = (FIELD.laneTop + FIELD.laneBottom) / 2;
/** Khoảng quân ta phải dừng trước Trụ Hộ Thành / cổng thành địch khi công trình còn đứng. */
const SIEGE_WALL_GAP = 40;
/** Công thành: lính đỡ đòn trong bán kính này kéo đòn của phe kia về mình. */
const TAUNT_PULL = 230;

export interface SquadRosterSlot {
  heroId: HeroId;
  level: number;
  hp: number;
  maxHp: number;
  energy: number;
  alive: boolean;
  reviveLeftMs: number;
  active: boolean;
  x: number;
  y: number;
}

export class DefenseSim {
  readonly mode: DefenseMode;
  readonly fieldWidth: number;
  readonly stage: number;
  /** Độ khó dùng cho chỉ số Công Thành (bằng `stage`, trừ mặt trận văn minh). */
  readonly power: number;
  readonly foeCiv: CivId | null;
  private skinSeq = 0;
  /** Tổng số đợt của trận (Infinity ở chế độ Tử Thủ Vô Tận). */
  readonly totalWaves: number;
  readonly units: DefenseUnit[] = [];
  /** Trang bị đặc biệt của đội: tướng thống lĩnh bấm để dùng, Phó tướng tự dùng. */
  private readonly itemSquad: ItemSquad;
  readonly clones: DefenseClone[] = [];
  readonly allyHeroes: (AllyHeroUnit & { reviveAt: number })[] = [];
  private guardQueue: AllyVisualEvent[] = [];
  /** Chú Cuội trấn thủ đưa trận lên Lãnh Địa Mặt Trăng tới mốc này (đấu người chơi). */
  private foeMoonUntil = 0;
  private foeMoonTickAt = 0;
  readonly squadOrder: TeamMemberSpec[] = [];
  readonly synergy: TeamSynergySummary;
  private allyQueue: AllyVisualEvent[] = [];
  private heroBank = new Map<HeroId, { state: CommanderState; savedAt: number }>();
  /** Điều khiển trực tiếp tướng đang cầm lái: vector phím/joystick, điểm chạm đất, giữ vị trí né đòn và mục tiêu khóa. */
  private moveVec = { x: 0, y: 0 };
  private moveOrder: { x: number; y: number } | null = null;
  private holdUntil = 0;
  /** Chỗ người chơi tự kéo tướng tới (Thủ thành, Tử Thủ): tướng ở lại đó, không tự chạy về cổng. */
  private manualAnchorX: number | null = null;
  private focusTargetId: number | null = null;
  readonly castle: { hp: number; maxHp: number; def: number; hurtAt: number; nextArrow: number };
  /** Trụ Hộ Thành Ngoại Vi (chỉ có trong Công Thành Chiến). Khi còn đứng vững, Pháo Đài Địch giảm 65% sát thương nhận vào. */
  readonly bastion: { hp: number; maxHp: number; def: number; arrowDmg: number; x: number; hurtAt: number; nextArrow: number; alive: boolean } | null = null;
  /** Pháo Đài Chính của địch (chỉ có trong Công Thành Chiến). */
  readonly enemyCastle: {
    hp: number;
    maxHp: number;
    def: number;
    gateX: number;
    castleX: number;
    arrowDmg: number;
    arrowEveryMs: number;
    cannonDmg: number;
    cannonEveryMs: number;
    cannonRadius: number;
    garrisonEveryMs: number;
    hurtAt: number;
    nextArrow: number;
    nextCannon: number;
    nextGarrison: number;
    garrisonWave: number;
    boss65Spawned: boolean;
    boss30Spawned: boolean;
  } | null = null;
  /** Đột biến đợt hiện tại trong chế độ Tử Thủ Vô Tận. */
  currentAffix: EndlessAffixDef | null = null;
  /** Hồi chiêu 3 Quân Lệnh Chiến Thuật (R / T / Y) và thời hạn hiệu lực Gia Cố Thành / Trống Trận. */
  readonly orderCooldowns: [number, number, number] = [0, 0, 0];
  fortifyUntil = 0;
  warDrumUntil = 0;
  time = 0;
  speed = 1;
  autoSkill = false;
  ended = false;
  result: DefenseResult | null = null;
  /** Đợt đang diễn ra (0 là chưa bắt đầu). */
  wave = 0;
  summonAt = 0;
  summoned = 0;
  defeated = 0;
  /** Tướng thống lĩnh đang điều khiển trực tiếp, null nếu trận không có tướng. */
  readonly commander: DefenseUnit | null = null;
  /** Trạng thái kỹ năng, năng lượng và biến hình của tướng đang điều khiển. */
  cmdState: CommanderState | null = null;

  private rand: () => number;
  /** Bộ ngẫu nhiên riêng cho đòn chí mạng/gạt đòn của tướng để không đổi vị trí sinh quái/gọi lính. */
  private heroRand: () => number;
  private seq = 0;
  private tokenSeq = 0;
  private acc = 0;
  /** Long Thần Nhất Quyền dừng thời gian: tới mốc này chỉ tướng thống lĩnh còn cử động (giống Đấu trường). */
  cinematicUntil = 0;
  private events: DefenseEvent[] = [];
  private scheduled: { t: number; token: number; fn: () => void }[] = [];
  /** power: quái tinh anh gộp từ nhiều con (Tử Thủ đợt đông), máu và đánh nhân lên. */
  private spawnQueue: { t: number; type: EnemyType; wave: number; spawnX?: number; power?: number }[] = [];
  private nextWaveAt = FIRST_WAVE_AT_MS;
  private waveCleared = 0;
  /** Đợt sinh ra của từng con quái (mã đơn vị → đợt), để tính đợt nào đã bị dọn sạch dù các đợt sau đã kéo tới. */
  private enemyWaveOf = new Map<number, number>();
  private arrow: ReturnType<typeof castleStats>;

  // ---- chế độ công thành ----
  /** Cấu hình phe địch khi là trận công thành, null với màn bảo vệ thành. */
  readonly lane: LaneFoe | null;
  /** Bề ngang sân (công thành dài hơn bảo vệ thành). */
  /** Vàng trong trận của phe ta và phe địch. */
  gold = 0;
  foeGold = 0;
  goldMined = 0;
  /** Vàng nhận từ quái gục (Bảo vệ thành, Tử Thủ). */
  goldFromKills = 0;
  /** Mỏ vàng của Bảo vệ thành / Tử Thủ (null ở Công thành và khi trận không có mỏ). */
  readonly economy: BattleEconomy | null = null;
  order: LaneOrder = 'defend';
  foeOrder: LaneOrder = 'defend';
  /** Mốc đứng khi Giữ vị trí. */
  holdX = 0;
  foeHoldX = 0;
  /** Nhà chính phe địch (null với màn bảo vệ thành). */
  readonly foeCastle: { hp: number; maxHp: number; def: number; hurtAt: number; nextArrow: number } | null = null;
  private foeArrow: ReturnType<typeof castleStats> | null = null;
  private foeThinkAt = 0;
  private foeSummonAt = 0;
  private foeSaveFor: LaneFoeUnit | null = null;
  /** Hướng bấm di chuyển tướng thống lĩnh (-1..1 mỗi trục); 0,0 là đứng tại chỗ và tự đánh kẻ địch sát bên. */
  private moveX = 0;
  private moveY = 0;
  /** Chỗ tướng đứng giữ khi thả tay: đánh kẻ địch quanh đây rồi quay về. */
  private anchorX = FIELD.gateX + 120;
  private anchorY = LANE_MID;
  /** Tướng tự đi theo quân (không cần bấm). Bấm di chuyển thì vẫn điều khiển tay. */
  commanderAuto = false;

  /**
   * Mức tăng sức quái của trận này. Thủ thành và Công thành theo cấp tướng thống lĩnh (người mới nhận ít hơn),
   * Tử Thủ và Pháo Đài là chế độ cuối game nên nhận đủ.
   */
  private enemyBuff: EnemyBuff;

  constructor(readonly cfg: DefenseConfig) {
    this.itemSquad = new ItemSquad(cfg.items ?? [], 0);
    this.mode = cfg.mode ?? 'defense';
    // Đấu người chơi: hai bên đúng chỉ số của mình, không tăng sức cho bên máy điều khiển.
    this.enemyBuff = cfg.lane?.pvp ? { hpMult: 1, atkMult: 1 } : enemyBuffFor(this.mode === 'defense' ? (cfg.commander?.level ?? 1) : null);
    // Tử Thủ mở trận ở lệnh Tấn công: lính và Phó tướng đánh mọi quái.
    if (this.mode === 'endless') this.order = 'attack';
    // Tử Thủ Vô Tận dùng sân dài như Công Thành: quái ra từ mép phải xa, đường dài hơn để dàn trận.
    this.fieldWidth = this.mode === 'siege' ? SIEGE_FIELD.width : cfg.lane || this.mode === 'endless' ? LANE_FIELD.width : FIELD.width;
    this.stage = Math.max(1, Math.floor(cfg.stage));
    this.foeCiv = this.mode === 'siege' ? (cfg.foeCiv ?? null) : null;
    this.power = this.mode === 'siege' ? Math.max(1, Math.floor(cfg.siegeLevel ?? this.stage)) : this.stage;
    this.totalWaves =
      this.mode === 'endless'
        ? ENDLESS_UNLIMITED
        : this.mode === 'siege'
          ? 0
          : Math.max(1, Math.floor(cfg.waves ?? DEFENSE_WAVES));
    const seed = cfg.seed ?? 11;
    this.rand = mulberry32(seed);
    this.heroRand = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    this.autoSkill = !!cfg.autoSkill;
    this.arrow = castleStats(cfg.castleLevel);
    this.castle = { hp: this.arrow.hp, maxHp: this.arrow.hp, def: this.arrow.def, hurtAt: -1e9, nextArrow: FIRST_WAVE_AT_MS };
    if (this.mode === 'siege') {
      const ef = enemyFortressStats(this.power);
      this.bastion = {
        hp: ef.bastionHp,
        maxHp: ef.bastionHp,
        def: ef.bastionDef,
        arrowDmg: ef.bastionArrowDmg,
        x: SIEGE_FIELD.bastionX,
        hurtAt: -1e9,
        nextArrow: 2200,
        alive: true,
      };
      this.enemyCastle = {
        hp: ef.castleHp,
        maxHp: ef.castleHp,
        def: ef.castleDef,
        gateX: SIEGE_FIELD.enemyGateX,
        castleX: SIEGE_FIELD.enemyCastleX,
        arrowDmg: ef.arrowDmg,
        arrowEveryMs: ef.arrowEveryMs,
        cannonDmg: ef.cannonDmg,
        cannonEveryMs: ef.cannonEveryMs,
        cannonRadius: ef.cannonRadius,
        garrisonEveryMs: ef.garrisonEveryMs,
        hurtAt: -1e9,
        nextArrow: 2400,
        nextCannon: 4800,
        nextGarrison: 1800,
        garrisonWave: 0,
        boss65Spawned: false,
        boss30Spawned: false,
      };
    }
    const syn = cfg.commander
      ? computeTeamSynergy([{ heroId: cfg.commander.heroId, level: cfg.commander.level }, ...(cfg.allies ?? [])])
      : computeTeamSynergy([]);
    this.synergy = syn;
    if (cfg.commander) {
      this.squadOrder = [
        { heroId: cfg.commander.heroId, level: Math.max(1, Math.floor(cfg.commander.level)) },
        ...(cfg.allies ?? []).slice(0, 4).map((m) => ({ heroId: m.heroId, level: Math.max(1, Math.floor(m.level)) })),
      ];
      const initEnergy = Math.max(0, Math.min(SKILL_TUNING.energy.max, (cfg.commander.startEnergy ?? 0) + syn.startEnergyBonus));
      const unlockAll = !!cfg.commander.unlockAllSkills;
      this.commander = this.addCommander(cfg.commander.heroId, cfg.commander.level, syn);
      this.cmdState = this.makeCommanderState(cfg.commander.heroId, cfg.commander.level, initEnergy, unlockAll);
      this.heroBank.set(cfg.commander.heroId, { state: this.cmdState, savedAt: 0 });
      for (const m of this.squadOrder.slice(1)) {
        if (!this.heroBank.has(m.heroId)) {
          this.heroBank.set(m.heroId, { state: this.makeCommanderState(m.heroId, m.level, initEnergy, unlockAll), savedAt: 0 });
        }
      }
      this.spawnSubCommanders(cfg.allies ?? [], syn);
    }
    this.lane = cfg.lane ?? null;
    if (this.lane) {
      this.nextWaveAt = Infinity;
      this.castle.nextArrow = 0;
      this.foeArrow = this.lane.pvp ? castleStats(this.lane.pvp.castleLevel) : laneFoeCastle(this.lane.level);
      this.foeCastle = { hp: this.foeArrow.hp, maxHp: this.foeArrow.hp, def: this.foeArrow.def, hurtAt: -1e9, nextArrow: 0 };
      if (this.lane.tower) {
        const hp = Math.round(this.foeArrow.hp * LANE.towerHpRatio);
        this.bastion = {
          hp,
          maxHp: hp,
          def: this.foeArrow.def,
          arrowDmg: this.foeArrow.arrowDmg,
          x: this.fieldWidth - (this.lane.towerFromEdge ?? LANE.towerFromEdge),
          hurtAt: -1e9,
          nextArrow: 2200,
          alive: true,
        };
      }
      this.gold = LANE.startGold;
      this.foeGold = LANE.startGold;
      this.holdX = FIELD.gateX + LANE.defendRallyPx;
      this.foeHoldX = this.fieldWidth - FIELD.gateX - LANE.defendRallyPx;
      this.foeThinkAt = LANE.foeThinkMs;
      for (let i = 0; i < LANE.startMiners; i++) {
        this.addMiner('ally');
        this.addMiner('enemy');
      }
      this.spawnGuards(this.lane.guards ?? []);
      for (const g of this.lane.pvp?.garrison ?? []) this.foeTroop(g.kind, g.x, g.y).post = { x: g.x, y: g.y };
    } else if (cfg.economy && this.mode !== 'siege') {
      this.economy = DEFENSE_ECONOMY[this.mode];
      this.gold = this.economy.startGold;
      for (let i = 0; i < this.economy.startMiners; i++) this.addMiner('ally');
    }
  }

  /** Trận có vàng trong trận (Công thành, hoặc Bảo vệ thành / Tử Thủ có mỏ). */
  get hasGold(): boolean {
    return !!this.lane || !!this.economy;
  }

  /** Số thợ mỏ tối đa của phe ta. */
  get maxMiners(): number {
    return this.economy ? this.economy.maxMiners : LANE.maxMiners;
  }

  /** Giá một thợ mỏ. */
  get minerCost(): number {
    return this.economy ? this.economy.minerCost : LANE.minerCost;
  }

  /** Giá Quân lệnh bằng vàng trong trận (0 khi trận không có vàng). */
  orderGoldCost(slot: WarOrderSlot): number {
    if (!this.hasGold) return 0;
    if (slot === 1) return this.mode === 'siege' && !this.lane ? WAR_ORDER_GOLD.ram : WAR_ORDER_GOLD.fortify;
    return slot === 2 ? WAR_ORDER_GOLD.volley : WAR_ORDER_GOLD.drum;
  }

  /** Sự kiện hiển thị chiêu của tướng trấn thủ phe địch. */
  consumeGuardEvents(): AllyVisualEvent[] {
    if (!this.guardQueue.length) return [];
    const out = this.guardQueue;
    this.guardQueue = [];
    return out;
  }

  /** Tướng trấn thủ phe địch, ở dạng bộ vẽ tướng dùng được (kể cả vừa gục để kịp diễn cảnh ngã). */
  guardHeroes(): AllyHeroUnit[] {
    const out: AllyHeroUnit[] = [];
    for (const u of this.units) {
      const g = u.guard;
      if (!g) continue;
      if (!u.alive && this.time - u.deadAt > 1200) continue;
      out.push({
        id: u.id,
        heroId: g.heroId,
        level: u.level,
        x: u.x,
        y: u.y,
        facing: u.facing,
        hp: u.hp,
        maxHp: u.maxHp,
        atk: u.atk,
        def: u.def,
        range: u.range,
        moveSpeed: u.speed,
        attackInterval: u.cooldownMs,
        alive: u.alive,
        moving: u.moving,
        actionKind: this.time < u.actionEnd ? g.action : null,
        actionStart: u.actionStart,
        actionEnd: u.actionEnd,
        impact: u.impact,
        nextAttack: u.next,
        nextAssist: g.nextAssist,
        targetId: u.target,
        hurtAt: u.hurtAt,
        deadAt: u.deadAt,
        swings: u.swings,
        dragon: g.dragon,
        castSkill: g.cast,
      });
    }
    return out;
  }

  consumeAllyEvents(): AllyVisualEvent[] {
    if (!this.allyQueue.length) return [];
    const out = this.allyQueue;
    this.allyQueue = [];
    return out;
  }

  /** Lấy và xoá hàng đợi sự kiện hiển thị. */
  consumeEvents(): DefenseEvent[] {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Phe ta còn sống, kể cả tướng thống lĩnh. */
  allies(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'ally' && u.alive);
  }

  /** Lính thường còn sống (không tính tướng thống lĩnh và Xe Công Thành). Giới hạn số lính và hình lính dùng danh sách này. */
  troops(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'ally' && u.alive && !u.hero && u.kind >= 0);
  }

  /** Các Thiết Giáp Công Thành Xa đang hoạt động trên sân. */
  rams(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'ally' && u.alive && u.kind === SIEGE_RAM_KIND);
  }

  private maxUnitX(): number {
    if (this.lane) return this.fieldWidth - FIELD.gateX + 20;
    return this.mode === 'siege' ? SIEGE_FIELD.enemyGateX - 18 : this.fieldWidth - 10;
  }

  // ------------------------------------------------------------ 3 Quân Lệnh Chiến Thuật (R / T / Y)

  isFortified(): boolean {
    return !this.ended && this.time < this.fortifyUntil;
  }

  isWarDrumActive(): boolean {
    return !this.ended && this.time < this.warDrumUntil;
  }

  /** Thời gian còn lại của trận Công Thành (ms); 0 ở chế độ khác. */
  siegeTimeLeftMs(): number {
    return this.mode === 'siege' ? Math.max(0, SIEGE_FIELD.timeLimitMs - this.time) : 0;
  }

  orderLeftMs(slot: WarOrderSlot): number {
    return Math.max(0, this.orderCooldowns[slot - 1] - this.time);
  }

  canOrder(slot: WarOrderSlot): boolean {
    if (this.ended || this.time < this.orderCooldowns[slot - 1]) return false;
    if (slot === 1 && this.mode === 'siege' && this.rams().length >= 2) return false;
    if (slot === 2 && !this.enemies().length && this.mode !== 'siege') return false;
    if (this.gold < this.orderGoldCost(slot)) return false;
    return true;
  }

  triggerOrder(slot: WarOrderSlot): boolean {
    if (!this.canOrder(slot)) return false;
    const L = Math.max(1, Math.floor(this.cfg.castleLevel));
    this.gold -= this.orderGoldCost(slot);

    if (slot === 1) {
      if (this.mode === 'siege') {
        const cfg = WAR_ORDER_TUNING.ram;
        this.orderCooldowns[0] = this.time + cfg.orderCooldownMs;
        const hp = cfg.baseHp + cfg.hpPerCastleLv * (L - 1);
        const atk = cfg.baseAtk + cfg.atkPerCastleLv * (L - 1);
        const ram = this.add({
          side: 'ally',
          kind: SIEGE_RAM_KIND,
          hero: null,
          enemyType: null,
          look: 'siegeRam',
          name: 'Xe Công Thành',
          x: FIELD.gateX + 24,
          y: LANE_MID + (this.rams().length ? 26 : -10),
          hp,
          atk,
          def: cfg.def,
          heal: 0,
          level: L,
          speed: cfg.speed,
          range: cfg.range,
          cooldownMs: cfg.cooldownMs,
          windupMs: 420,
          actionMs: 760,
          aoeRadius: 0,
          weakenMs: 0,
          taunt: true,
        });
        ram.next = this.time + 250;
        this.events.push({ type: 'warOrder', t: this.time, slot: 1, kind: 'ram', x: ram.x, y: ram.y });
        return true;
      }
      const cfg = WAR_ORDER_TUNING.fortify;
      this.orderCooldowns[0] = this.time + cfg.orderCooldownMs;
      this.fortifyUntil = this.time + cfg.durationMs;
      const heal = Math.round(this.castle.maxHp * cfg.healPct);
      this.castle.hp = Math.min(this.castle.maxHp, this.castle.hp + heal);
      this.events.push({ type: 'warOrder', t: this.time, slot: 1, kind: 'fortify', x: FIELD.gateX, y: LANE_MID });
      return true;
    }

    if (slot === 2) {
      const cfg = WAR_ORDER_TUNING.volley;
      this.orderCooldowns[1] = this.time + cfg.orderCooldownMs;
      const foes = this.enemies();
      let bestX = this.mode === 'siege' ? (this.bastion?.alive ? this.bastion.x : SIEGE_FIELD.enemyGateX) : FIELD.gateX + 420;
      if (foes.length) {
        let bestCnt = -1;
        for (const f of foes) {
          const cnt = foes.filter((o) => Math.abs(o.x - f.x) <= cfg.radius).length;
          if (cnt > bestCnt) {
            bestCnt = cnt;
            bestX = f.x;
          }
        }
      }
      const dmg = cfg.baseDmg + cfg.dmgPerCastleLv * (L - 1);
      this.events.push({ type: 'warOrder', t: this.time, slot: 2, kind: 'volley', x: bestX, y: LANE_MID, radius: cfg.radius });
      this.schedule(360, ++this.tokenSeq, () => {
        for (const e of this.enemies()) {
          if (Math.abs(e.x - bestX) <= cfg.radius) {
            this.damage(e, dmg);
            e.burnUntil = Math.max(e.burnUntil, this.time + cfg.burnMs);
            e.burnTickAt = this.time + 1000;
            e.burnDmg = Math.max(1, Math.round(dmg * 0.2));
          }
        }
        if (this.mode === 'siege') {
          if (this.bastion?.alive && Math.abs(this.bastion.x - bestX) <= cfg.radius + 30) {
            this.damageEnemyStructure(BASTION_TARGET, dmg * 0.75);
          } else if (this.enemyCastle && Math.abs(this.enemyCastle.gateX - bestX) <= cfg.radius + 45) {
            this.damageEnemyStructure(ENEMY_CASTLE_TARGET, dmg * 0.75);
          }
        }
      });
      return true;
    }

    const cfg = WAR_ORDER_TUNING.drum;
    this.orderCooldowns[2] = this.time + cfg.orderCooldownMs;
    this.warDrumUntil = this.time + cfg.durationMs;
    for (const a of this.allies()) {
      if (a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.round(a.maxHp * cfg.healPct)));
    }
    for (const sub of this.allyHeroes) {
      if (sub.alive && sub.hp < sub.maxHp) {
        sub.hp = Math.min(sub.maxHp, sub.hp + Math.max(1, Math.round(sub.maxHp * cfg.healPct)));
      }
    }
    const cx = this.commander?.alive ? this.commander.x : FIELD.gateX + 120;
    this.events.push({ type: 'warOrder', t: this.time, slot: 3, kind: 'drum', x: cx, y: LANE_MID });
    return true;
  }

  /** Thợ mỏ còn sống của một phe. */
  miners(side: DefenseSide): DefenseUnit[] {
    return this.units.filter((u) => u.side === side && u.alive && u.kind === MINER_KIND);
  }

  /** Quân chiến của một phe (không tính tướng thống lĩnh và thợ mỏ). */
  army(side: DefenseSide): DefenseUnit[] {
    return this.units.filter((u) => u.side === side && u.alive && !u.hero && !u.guard && u.kind !== MINER_KIND && !u.shiki);
  }

  enemies(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'enemy' && u.alive);
  }

  /** Chỗ đứng của mục tiêu một đơn vị đang nhắm, kể cả khi đó là Phó tướng. */
  aimOf(target: number): { x: number; y: number } | undefined {
    return this.subByTarget(target) ?? this.unit(target);
  }

  unit(id: number): DefenseUnit | undefined {
    return this.units.find((u) => u.id === id);
  }

  /** Số quái còn chờ xuất hiện trong đợt hiện tại. */
  get pendingSpawns(): number {
    return this.spawnQueue.length;
  }

  setSpeed(s: number): void {
    this.speed = s === 3 ? 3 : s === 2 ? 2 : 1;
  }

  setAutoSkill(on: boolean): void {
    this.autoSkill = on;
  }

  // ------------------------------------------------------------ truy vấn & kích hoạt kỹ năng tướng

  hasCommanderSkill(skillId: string): boolean {
    const st = this.cmdState;
    if (!st) return false;
    return st.unlockAll || hasSkill(st.heroId, st.level, skillId);
  }

  /** Tướng đang điều khiển là Kael (phím Q/W/E: Bách Liệt Quyền, Thiên Long, Long Hóa). */
  isKaelCommander(): boolean {
    return this.cmdState?.heroId === 'kael';
  }

  isTriSkillCommander(): boolean {
    return !!triSkillHero(this.cmdState?.heroId);
  }

  /** Lãnh Địa Mặt Trăng do Chú Cuội trấn thủ phe địch mở. */
  isFoeMoonActive(): boolean {
    return this.time < this.foeMoonUntil;
  }

  isMoonDomainActive(): boolean {
    return !!this.cmdState && this.time < this.cmdState.moonDomainUntil;
  }

  isSaint(): boolean {
    return !!this.cmdState?.saint;
  }

  pearlStacks(): number {
    return this.cmdState?.pearl ?? 0;
  }

  activeClones(): readonly DefenseClone[] {
    return this.clones;
  }

  private cmdReady(): boolean {
    const c = this.commander;
    const st = this.cmdState;
    return !!c && !!st && !this.ended && c.alive && (!st.cast || st.cast.kind === 'channel') && this.time >= c.stunnedUntil;
  }

  canSkill1(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || !this.isTriSkillCommander()) return { ok: false };
    const id = triSkillHero(st.heroId)!.ids[0];
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!this.cmdReady()) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.skill1) return { ok: false, reason: 'Đang hồi chiêu' };
    if (st.heroId === 'megumi') return this.canMegumiSkill(1);
    return { ok: true };
  }

  canSkill2(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || !this.isTriSkillCommander()) return { ok: false };
    const id = triSkillHero(st.heroId)!.ids[1];
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!this.cmdReady()) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.skill2) return { ok: false, reason: 'Đang hồi chiêu' };
    if (st.heroId === 'megumi') return this.canMegumiSkill(2);
    return { ok: true };
  }

  canSkill3(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || !this.isTriSkillCommander()) return { ok: false };
    const def = triSkillHero(st.heroId)!;
    const id = def.ids[2];
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!this.cmdReady()) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    if (st.heroId === 'diepham') {
      if (!st.saint && st.energy < DIEPHAM_TUNING.hienhoa.minEnergy) return { ok: false, reason: 'Chưa đủ năng lượng' };
      return { ok: true };
    }
    if (st.energy < def.skill3Cost) return { ok: false, reason: 'Chưa đủ năng lượng' };
    return { ok: true };
  }

  canUltimate(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st) return { ok: false };
    if (this.isTriSkillCommander()) return this.canSkill3();
    const id = st.heroId === 'wukong' ? 'phanthan' : 'thienlong';
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!this.cmdReady()) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    const cost = st.heroId === 'wukong' ? WUKONG_TUNING.phanthan.cost : st.dragon ? SKILL_TUNING.longthan.cost : SKILL_TUNING.thienlong.cost;
    if (st.energy < cost) return { ok: false, reason: 'Chưa đủ năng lượng' };
    return { ok: true };
  }

  /**
   * Bách Liệt Quyền của Kael (Cuồng Long Loạn Vũ khi là rồng). Phải bấm mới ra chiêu như các chiêu khác;
   * bấm khi chưa áp sát thì giữ lệnh `SKILL_TUNING.bachliet.queueMs` để Kael chạy tới.
   */
  canCombo(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || st.heroId !== 'kael') return { ok: false };
    if (!this.hasCommanderSkill('bachliet')) return { ok: false, reason: 'Chưa mở khoá' };
    if (!this.cmdReady()) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.combo) return { ok: false, reason: 'Đang hồi chiêu' };
    return { ok: true };
  }

  requestCombo(): boolean {
    const st = this.cmdState;
    if (!st || !this.canCombo().ok) return false;
    st.pending.combo = true;
    st.pending.comboUntil = this.time + SKILL_TUNING.bachliet.queueMs;
    return true;
  }

  /** Đã bấm Bách Liệt Quyền và đang chờ áp sát quái. */
  comboQueued(): boolean {
    return !!this.cmdState?.pending.combo;
  }

  canTransform(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || this.isTriSkillCommander()) return { ok: false };
    const id = st.heroId === 'wukong' ? 'dainao' : 'longhoa';
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!this.cmdReady()) return { ok: false, reason: 'Đang bận' };
    if (st.heroId === 'wukong') {
      if (st.energy < WUKONG_TUNING.dainao.cost) return { ok: false, reason: 'Cần 100 năng lượng' };
      return { ok: true };
    }
    if (this.time < st.cooldowns.transform) return { ok: false, reason: 'Đang hồi chiêu' };
    return { ok: true };
  }

  requestSkill1(): boolean {
    if (!this.cmdState) return false;
    this.cmdState.pending.skill1 = true;
    return true;
  }

  requestSkill2(): boolean {
    if (!this.cmdState) return false;
    this.cmdState.pending.skill2 = true;
    return true;
  }

  requestSkill3(): boolean {
    if (!this.cmdState) return false;
    this.cmdState.pending.skill3 = true;
    return true;
  }

  requestUltimate(): boolean {
    if (!this.cmdState) return false;
    if (this.isTriSkillCommander()) this.cmdState.pending.skill3 = true;
    else this.cmdState.pending.ultimate = true;
    return true;
  }

  requestTransform(): boolean {
    if (!this.cmdState) return false;
    this.cmdState.pending.transform = true;
    return true;
  }

  // ------------------------------------------------------------ gọi lính

  canSummon(kind: number): boolean {
    if (this.lane) {
      return (
        !this.ended &&
        Number.isInteger(kind) &&
        kind >= 0 &&
        kind < TROOP_DEFS.length &&
        this.time >= this.summonAt &&
        this.army('ally').length < LANE.maxArmy &&
        this.gold >= laneTroopCost(kind)
      );
    }
    return (
      !this.ended &&
      Number.isInteger(kind) &&
      kind >= 0 &&
      kind < TROOP_DEFS.length &&
      this.time >= this.summonAt &&
      this.troops().length < DEFENSE_MAX_TROOPS &&
      (!this.economy || this.gold >= laneTroopCost(kind))
    );
  }

  summon(kind: number): boolean {
    if (!this.canSummon(kind)) return false;
    const def = troopDef(kind);
    const st = troopStats(kind, this.cfg.troopLevels?.[kind] ?? 1, this.cfg.troopPower ?? 0);
    const y = LANE_MID + (this.rand() - 0.5) * (FIELD.laneBottom - FIELD.laneTop) * 0.8;
    const pureHeal = def.base.heal > 0 && def.base.atk === 0;
    const range = pureHeal ? TROOP_FIELD.healRange : def.melee ? TROOP_FIELD.meleeRange : def.flying ? TROOP_FIELD.flyingRange : TROOP_FIELD.rangedRange;
    const u = this.add({
      side: 'ally',
      kind,
      hero: null,
      enemyType: null,
      look: '',
      name: def.name,
      x: FIELD.gateX + 10,
      y,
      hp: st.hp,
      atk: st.atk,
      def: st.def,
      heal: st.heal,
      level: st.level,
      speed: TROOP_FIELD.speed,
      range,
      cooldownMs: def.cooldownMs,
      windupMs: def.windupMs,
      actionMs: def.actionMs,
      aoeRadius: def.aoeRadius ?? 0,
      weakenMs: def.weakenMs ?? 0,
      taunt: !!def.taunt,
    });
    u.next = this.time + 300;
    this.summonAt = this.time + (this.lane ? LANE.summonCooldownMs : DEFENSE_SUMMON_COOLDOWN_MS);
    if (this.hasGold) this.gold -= laneTroopCost(kind);
    this.summoned++;
    this.events.push({ type: 'summon', t: this.time, unit: u.id, kind, x: u.x, y: u.y });
    return true;
  }

  private heroWindupMs(heroId: HeroId): number {
    return basicHitAt(heroId);
  }


  private makeCommanderState(heroId: HeroId, level: number, energy: number, unlockAll: boolean): CommanderState {
    return {
      heroId,
      level: Math.max(1, Math.floor(level)),
      unlockAll,
      energy,
      shield: 0,
      shieldUntil: 0,
      dragon: false,
      saint: false,
      reviveUsed: false,
      invulnUntil: 0,
      dodgeUntil: 0,
      hasteUntil: 0,
      passiveStacks: 0,
      killStacks: 0,
      empoweredUntil: 0,
      dashRecastUntil: 0,
      dashCdEnd: 0,
      pearl: 0,
      frenzy: false,
      moonDomainUntil: 0,
      moonTickAt: 0,
      cooldowns: {
        combo: SKILL_TUNING.bachliet.firstAt,
        shield: 0,
        skill1: 0,
        skill2: 0,
        ultimate: 0,
        transform: 0,
        cloud: 0,
        spin: WUKONG_TUNING.bienhoa.firstAt,
      },
      cast: null,
      pending: { skill1: false, skill2: false, skill3: false, ultimate: false, transform: false, combo: false, comboUntil: 0 },
    };
  }

  /** Danh sách tối đa 5 tướng trong đội hình để hiển thị thanh chọn tướng nhanh & click trên sân. */
  squadRoster(): SquadRosterSlot[] {
    const out: SquadRosterSlot[] = [];
    for (const spec of this.squadOrder) {
      if (this.commander && this.cmdState?.heroId === spec.heroId) {
        out.push({
          heroId: spec.heroId,
          level: this.cmdState.level,
          hp: Math.max(0, this.commander.hp),
          maxHp: this.commander.maxHp,
          energy: this.cmdState.energy,
          alive: this.commander.alive,
          reviveLeftMs: this.commander.alive ? 0 : Math.max(0, this.commander.reviveAt - this.time),
          active: true,
          x: this.commander.x,
          y: this.commander.y,
        });
      } else {
        const sub = this.allyHeroes.find((a) => a.heroId === spec.heroId);
        if (!sub) continue;
        const bank = this.heroBank.get(spec.heroId);
        const awayMs = bank ? Math.max(0, this.time - bank.savedAt) : 0;
        const energy = bank
          ? bank.state.saint
            ? Math.max(0, bank.state.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * awayMs) / 1000)
            : Math.min(SKILL_TUNING.energy.max, bank.state.energy + (SKILL_TUNING.energy.perSecond * 0.75 * awayMs) / 1000)
          : 0;
        out.push({
          heroId: spec.heroId,
          level: sub.level,
          hp: Math.max(0, sub.hp),
          maxHp: sub.maxHp,
          energy,
          alive: sub.alive,
          reviveLeftMs: sub.alive ? 0 : Math.max(0, sub.reviveAt - this.time),
          active: false,
          x: sub.x,
          y: sub.y,
        });
      }
    }
    return out;
  }

  /** Chuyển quyền điều khiển trực tiếp (cả di chuyển lẫn toàn bộ kỹ năng Q/W/E) sang một tướng khác trong đội hình. */
  selectHero(targetId: HeroId): boolean {
    const c = this.commander;
    const outSt = this.cmdState;
    if (!c || !outSt || this.ended) return false;
    if (outSt.heroId === targetId) return c.alive;
    const subIdx = this.allyHeroes.findIndex((a) => a.heroId === targetId && a.alive);
    if (subIdx < 0) return false;

    const outId = outSt.heroId;
    if (outSt.cast) {
      this.cancelToken(outSt.cast.token);
      outSt.cast = null;
    }
    outSt.pending = { skill1: false, skill2: false, skill3: false, ultimate: false, transform: false, combo: false, comboUntil: 0 };
    if (outId === 'wukong') this.clones.length = 0;
    if (outId === 'megumi') this.setPilot(null);
    const outStats = { atk: c.atk, maxHp: c.maxHp };
    this.heroBank.set(outId, { state: outSt, savedAt: this.time });

    const outAlive = c.alive;
    const outRatio = outAlive ? Math.max(0.02, Math.min(1, c.hp / Math.max(1, c.maxHp))) : 0;
    const outX = c.x;
    const outY = c.y;
    const outFacing = c.facing;
    const outReviveAt = c.reviveAt;
    const outDeadAt = c.deadAt;

    const sub = this.allyHeroes[subIdx];
    const inRatio = Math.max(0.02, Math.min(1, sub.hp / Math.max(1, sub.maxHp)));
    const inX = sub.x;
    const inY = sub.y;
    const inFacing = sub.facing;
    const inLv = sub.level;

    const outBase = heroStats(outId, outSt.level);
    const subMaxHp = Math.round(outBase.hp * COMMANDER.hpMult * 0.8 * (1 + this.synergy.hpBonusPct / 100));
    this.allyHeroes[subIdx] = {
      id: sub.id,
      heroId: outId,
      level: outSt.level,
      x: outX,
      y: outY,
      facing: outFacing,
      hp: outAlive ? Math.max(1, Math.round(subMaxHp * outRatio)) : 0,
      maxHp: subMaxHp,
      atk: Math.round(outBase.atk * COMMANDER.atkMult * 0.78 * (1 + this.synergy.atkBonusPct / 100)),
      def: Math.round(outBase.def * (1 + this.synergy.defBonusPct / 100)),
      range: outBase.range,
      moveSpeed: outBase.moveSpeed * COMMANDER.speedMult,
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
      deadAt: outAlive ? 0 : outDeadAt,
      swings: 0,
      reviveAt: outAlive ? 0 : outReviveAt,
      dragon: outAlive && outId === 'kael' && outSt.dragon,
    };

    const inBase = heroStats(targetId, inLv);
    const cmdMaxHp = Math.round(inBase.hp * COMMANDER.hpMult * (1 + this.synergy.hpBonusPct / 100));
    c.hero = targetId;
    c.level = inLv;
    c.x = inX;
    c.y = inY;
    c.facing = inFacing;
    c.maxHp = cmdMaxHp;
    c.hp = Math.max(1, Math.round(cmdMaxHp * inRatio));
    c.atk = Math.round(inBase.atk * COMMANDER.atkMult * (1 + this.synergy.atkBonusPct / 100));
    c.def = Math.round(inBase.def * (1 + this.synergy.defBonusPct / 100));
    c.speed = inBase.moveSpeed * COMMANDER.speedMult;
    c.range = inBase.range;
    c.cooldownMs = inBase.attackInterval;
    c.windupMs = this.heroWindupMs(targetId);
    c.actionMs = Math.min(COMMANDER.actionMs, inBase.attackInterval);
    c.alive = true;
    c.reviveAt = 0;
    c.impact = 0;
    c.actionStart = -1e9;
    c.actionEnd = 0;
    c.target = -1;
    c.moving = false;
    c.swings = 0;
    c.strike = false;
    c.stunnedUntil = 0;

    const saved = this.heroBank.get(targetId);
    const nextSt = saved ? saved.state : this.makeCommanderState(targetId, inLv, this.synergy.startEnergyBonus, outSt.unlockAll);
    if (saved) {
      const awayMs = Math.max(0, this.time - saved.savedAt);
      if (nextSt.saint) {
        nextSt.energy = Math.max(0, nextSt.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * awayMs) / 1000);
        if (nextSt.energy <= 0) nextSt.saint = false;
      } else {
        nextSt.energy = Math.min(SKILL_TUNING.energy.max, nextSt.energy + (SKILL_TUNING.energy.perSecond * 0.75 * awayMs) / 1000);
      }
    }
    nextSt.cast = null;
    // Kael phó tướng đã hóa rồng thì vào tay người chơi vẫn là rồng.
    nextSt.dragon = !!sub.dragon;
    this.cmdState = nextSt;
    // Thức thần ở lại sân, đi theo Megumi sang vai mới.
    if (outId === 'megumi') this.transferShikis(outStats, this.allyHeroes[subIdx]);
    else if (targetId === 'megumi') this.transferShikis(sub, c);
    this.heroBank.set(targetId, { state: nextSt, savedAt: this.time });

    this.moveOrder = null;
    this.focusTargetId = null;
    this.holdUntil = this.time + 500;
    this.events.push({ type: 'commander', t: this.time, unit: c.id, state: 'enter', x: c.x, y: c.y });
    return true;
  }

  /** Tìm và chọn tướng đồng minh gần tọa độ click `(x, y)` trên sân. */
  selectHeroAt(x: number, y: number, radius = 66): HeroId | null {
    let bestId: HeroId | null = null;
    let bestDist = radius;
    for (const slot of this.squadRoster()) {
      if (!slot.alive) continue;
      const dTorso = Math.hypot(slot.x - x, (slot.y - 48 - y) * 1.1);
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

  /** Gán vector di chuyển liên tục (phím mũi tên / joystick ảo). */
  setMoveVector(dx: number, dy: number): void {
    this.moveVec.x = Math.abs(dx) < 0.05 ? 0 : dx;
    this.moveVec.y = Math.abs(dy) < 0.05 ? 0 : dy;
    if (this.moveVec.x !== 0 || this.moveVec.y !== 0) {
      this.moveOrder = null;
    }
    if (this.pilotShikiId !== null) {
      if (this.moveVec.x !== 0 || this.moveVec.y !== 0) this.pilotMoveOrder = null;
      return;
    }
    // Trận đường thẳng: thả tay thì tướng đứng giữ chỗ vừa dừng (mốc của laneCommanderGoal).
    if (this.lane) this.setCommanderMove(this.moveVec.x, this.moveVec.y);
  }

  /** Người chơi thôi điều khiển (ấn lại khung tướng): bỏ mọi lệnh tay để tướng tự đánh như trước khi bị kéo đi. */
  releaseControl(): void {
    this.moveVec.x = 0;
    this.moveVec.y = 0;
    this.moveOrder = null;
    this.focusTargetId = null;
    this.holdUntil = 0;
    this.manualAnchorX = null;
    if (this.pilotShikiId !== null) this.setPilot(null);
    if (this.lane) this.setCommanderMove(0, 0);
  }

  /** Ra lệnh cho tướng đang điều khiển chạy tới điểm `(x, y)` trên sân. */
  commandMoveTo(x: number, y: number): void {
    if (this.pilotShikiId !== null) {
      // Đang điều khiển Mahoraga: chạm đất là cho Mahoraga chạy tới đó, Megumi vẫn tự đánh.
      this.pilotMoveOrder = { x: this.clampFieldX(x), y: Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, y)) };
      this.focusTargetId = null;
      this.pilotHoldUntil = this.time + 1500;
      return;
    }
    const maxX = Math.min(this.maxUnitX(), this.siegeWallX());
    this.moveOrder = {
      x: Math.max(FIELD.gateX - 30, Math.min(maxX, x)),
      y: Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, y)),
    };
    this.focusTargetId = null;
    this.holdUntil = this.time + 1600;
    if (this.lane) {
      // Chạm đất để chạy tới: chỗ đó thành mốc đứng mới của tướng.
      this.commanderAuto = false;
      this.anchorX = this.moveOrder.x;
      this.anchorY = this.moveOrder.y;
    }
  }

  /** Ra lệnh cho tướng đang điều khiển ưu tiên truy kích một mục tiêu (quái, Trụ Hộ Thành hoặc Pháo Đài Địch). */
  commandFocusTarget(targetId: number | null): void {
    this.focusTargetId = targetId;
    this.moveOrder = null;
    this.holdUntil = 0;
  }

  manualMoveTarget(): { x: number; y: number } | null {
    if (this.pilotShikiId !== null) return this.pilotMoveOrder;
    return this.moveOrder;
  }

  focusedTargetId(): number | null {
    if (this.focusTargetId === null) return null;
    if (this.focusTargetId === BASTION_TARGET) return this.bastion?.alive ? BASTION_TARGET : null;
    if (this.focusTargetId === ENEMY_CASTLE_TARGET) {
      if (this.lane) return this.foeCastle && this.foeCastle.hp > 0 ? ENEMY_CASTLE_TARGET : null;
      return this.enemyCastle && this.enemyCastle.hp > 0 ? ENEMY_CASTLE_TARGET : null;
    }
    const f = this.unit(this.focusTargetId);
    return f && f.alive && f.side === 'enemy' ? f.id : null;
  }

  // ------------------------------------------------------------ công thành: thợ mỏ, lệnh, điều khiển tướng

  canHireMiner(): boolean {
    return this.hasGold && !this.ended && this.miners('ally').length < this.maxMiners && this.gold >= this.minerCost;
  }

  /** Mua một thợ mỏ cho phe ta. */
  hireMiner(): boolean {
    if (!this.canHireMiner()) return false;
    this.gold -= this.minerCost;
    this.addMiner('ally');
    return true;
  }

  /** Tử Thủ Vô Tận cũng có ba lệnh chung Phòng thủ / Giữ vị trí / Tấn công như Công Thành. */
  get ordersEnabled(): boolean {
    return this.mode === 'endless';
  }

  /**
   * Quân ta (lính và tướng phụ) có được đánh kẻ địch này theo lệnh hiện tại ở Tử Thủ không.
   * Phòng thủ: chỉ quái đã vào gần cổng. Giữ vị trí: chỉ quái tới gần hàng đang giữ. Tấn công: mọi quái.
   */
  private orderAllows(e: DefenseUnit, range: number): boolean {
    if (!this.ordersEnabled) return true;
    if (this.order === 'defend') return e.x <= FIELD.gateX + LANE.defendZonePx;
    if (this.order === 'hold') return Math.abs(e.x - this.holdX) <= LANE.holdAggroPx + range;
    return true;
  }

  /** Chỗ đứng chờ của lính theo lệnh ở Tử Thủ (null: dùng chỗ chờ mặc định). */
  private orderRestX(u: DefenseUnit): number | null {
    if (!this.ordersEnabled) return null;
    if (this.order === 'hold') return Math.max(FIELD.gateX + 40, this.holdX - (u.id % 4) * 30);
    if (this.order === 'defend') return FIELD.gateX + 150 + (u.id % 4) * 34;
    return null;
  }

  /** Lệnh chung cho quân phe ta. Giữ vị trí thì đứng ở hàng đầu hiện tại. */
  setOrder(order: LaneOrder): void {
    if ((!this.lane && !this.ordersEnabled) || this.ended) return;
    if (order === 'hold') this.holdX = this.holdLine('ally');
    this.order = order;
    this.events.push({ type: 'order', t: this.time, side: 'ally', order });
  }

  /**
   * Bấm di chuyển tướng thống lĩnh (chỉ chế độ công thành). x, y trong khoảng -1..1; (0, 0) là thả tay:
   * tướng đứng tại chỗ và tự đánh kẻ địch ở sát bên hoặc nhà chính địch nếu trong tầm.
   */
  setCommanderMove(x: number, y: number): void {
    const wasMoving = this.commanderMoving;
    this.moveX = Math.max(-1, Math.min(1, x || 0));
    this.moveY = Math.max(-1, Math.min(1, y || 0));
    const c = this.commander;
    if (wasMoving && !this.commanderMoving && c) {
      this.anchorX = c.x;
      this.anchorY = c.y;
    }
  }

  setCommanderAuto(on: boolean): void {
    this.commanderAuto = on;
    const c = this.commander;
    if (!on && c) {
      this.anchorX = c.x;
      this.anchorY = c.y;
    }
  }

  get commanderMoving(): boolean {
    return this.moveX !== 0 || this.moveY !== 0;
  }

  /** Mốc đứng khi Giữ vị trí: lính đi đầu (theo hướng tiến của phe), chưa có lính thì trước cổng. */
  private holdLine(side: DefenseSide): number {
    const me = laneSide(side, this.fieldWidth);
    const fighters = this.army(side).filter((u) => !(u.heal > 0 && u.atk === 0));
    const front = fighters.length ? (me.dir === 1 ? Math.max(...fighters.map((u) => u.x)) : Math.min(...fighters.map((u) => u.x))) : me.gateX + me.dir * LANE.defendRallyPx;
    return Math.max(FIELD.gateX + 60, Math.min(this.fieldWidth - FIELD.gateX - 60, front));
  }

  private addMiner(side: DefenseSide): DefenseUnit {
    const me = laneSide(side, this.fieldWidth);
    const u = this.add({
      side,
      kind: MINER_KIND,
      hero: null,
      enemyType: null,
      look: 'miner',
      name: 'Thợ mỏ',
      x: me.gateX + me.dir * 10,
      y: FIELD.laneTop + 8 + (this.seq % 3) * 10,
      hp: LANE.minerHp,
      atk: 0,
      def: LANE.minerDef,
      heal: 0,
      level: 1,
      speed: LANE.minerSpeed,
      range: 0,
      cooldownMs: 1000,
      windupMs: 0,
      actionMs: 0,
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    u.job = { state: 'toMine', until: 0, carry: 0 };
    if (!this.lane) u.immune = true;
    this.events.push({ type: 'miner', t: this.time, unit: u.id, side, x: u.x, y: u.y });
    return u;
  }

  /** Quân phe địch ra từ cổng nhà chính địch. */
  private foeSummon(pick: LaneFoeUnit): void {
    const lane = this.lane!;
    const me = laneSide('enemy', this.fieldWidth);
    const y = LANE_MID + (this.rand() - 0.5) * (FIELD.laneBottom - FIELD.laneTop) * 0.8;
    if ('shadow' in pick) {
      const d = ENEMY_TYPES[pick.shadow];
      const m = stageMult(1 + Math.floor((lane.level - 1) / 5));
      const u = this.add({
        side: 'enemy',
        kind: -1,
        hero: null,
        enemyType: pick.shadow,
        look: d.look,
        name: d.name,
        x: me.gateX - 10,
        y,
        hp: Math.round(d.hp * m * this.enemyBuff.hpMult),
        atk: Math.round(d.atk * m * this.enemyBuff.atkMult),
        def: d.def,
        heal: 0,
        level: lane.level,
        speed: d.speed,
        range: d.range,
        cooldownMs: d.cooldownMs,
        windupMs: d.windupMs,
        actionMs: d.actionMs,
        aoeRadius: 0,
        weakenMs: 0,
        taunt: false,
      });
      u.next = this.time + 300;
      this.events.push({ type: 'spawn', t: this.time, unit: u.id, enemyType: pick.shadow, x: u.x, y: u.y });
      return;
    }
    const u = this.foeTroop(pick.troop, me.gateX - 10, y);
    u.next = this.time + 300;
    this.events.push({ type: 'foeSummon', t: this.time, unit: u.id, kind: pick.troop, x: u.x, y: u.y });
  }

  /** Thêm một lính phe địch tại (x, y). Đấu người chơi dùng cấp lính và Lò rèn của người thủ. */
  private foeTroop(kind: number, x: number, y: number): DefenseUnit {
    const lane = this.lane!;
    const def = troopDef(kind);
    const st = lane.pvp ? troopStats(kind, lane.pvp.troopLevels[kind] ?? 1, lane.pvp.troopPower) : troopStats(kind, laneFoeTroopLevel(lane.level));
    const pureHeal = def.base.heal > 0 && def.base.atk === 0;
    const range = pureHeal ? TROOP_FIELD.healRange : def.melee ? TROOP_FIELD.meleeRange : def.flying ? TROOP_FIELD.flyingRange : TROOP_FIELD.rangedRange;
    return this.add({
      side: 'enemy',
      kind,
      hero: null,
      enemyType: null,
      look: `troop:${kind}`,
      name: def.name,
      x,
      y,
      hp: Math.round(st.hp * this.enemyBuff.hpMult),
      atk: Math.round(st.atk * this.enemyBuff.atkMult),
      def: st.def,
      heal: st.heal,
      level: st.level,
      speed: TROOP_FIELD.speed,
      range,
      cooldownMs: def.cooldownMs,
      windupMs: def.windupMs,
      actionMs: def.actionMs,
      aoeRadius: def.aoeRadius ?? 0,
      weakenMs: def.weakenMs ?? 0,
      taunt: !!def.taunt,
    });
  }

  /** Thu nhập đều, AI phe địch mua thợ mỏ, mua quân và ra lệnh. */
  /** Trụ Hộ Thành của phe địch bắn tên vào quân ta gần nhất trong tầm. */
  private laneTower(): void {
    const b = this.bastion;
    if (!b?.alive || this.time < b.nextArrow) return;
    const victim = this.allies()
      .filter((a) => Math.abs(a.x - b.x) <= LANE.towerRange)
      .sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
    if (!victim) return;
    b.nextArrow = this.time + LANE.towerArrowMs;
    const dealt = this.damage(victim, b.arrowDmg);
    this.events.push({ type: 'enemyArrow', t: this.time, target: victim.id, damage: dealt, fromX: b.x, fromY: FIELD.laneTop - 115, x: victim.x, y: victim.y });
  }

  /** Quân ta (lính hoặc tướng) đứng đủ gần để đánh Trụ Hộ Thành của phe địch (tính từ mép trụ, không phải tâm trụ). */
  private towerInReach(u: { x: number }, range: number): boolean {
    const b = this.bastion;
    return !!this.lane && !!b?.alive && Math.abs(b.x - u.x) <= range + LANE.towerHalfWidth;
  }

  /** Trận đường thẳng: công trình địch trước mặt quân ta (Trụ Hộ Thành còn đứng thì là trụ, rồi tới nhà chính địch). */
  private laneStructure(): { id: number; x: number } | null {
    if (!this.lane) return null;
    if (this.bastion?.alive) return { id: BASTION_TARGET, x: this.bastion.x };
    if (this.foeCastle && this.foeCastle.hp > 0) return { id: ENEMY_CASTLE_TARGET, x: this.fieldWidth - FIELD.gateX };
    return null;
  }

  /** Trận đường thẳng: đứng ở `x` với tầm `range` thì với tới công trình địch trước mặt không. */
  private laneStructureInReach(x: number, range: number): { id: number; x: number } | null {
    const st = this.laneStructure();
    if (!st) return null;
    if (st.id === BASTION_TARGET) return this.towerInReach({ x }, range) ? st : null;
    return st.x - x <= range + 10 ? st : null;
  }

  private laneEconomy(dt: number): void {
    const lane = this.lane!;
    const ai = laneFoeAi(lane.level);
    this.gold += (LANE.passiveGoldPerSec * dt) / 1000;
    this.foeGold += (LANE.passiveGoldPerSec * ai.goldMult * dt) / 1000;
    if (this.time < this.foeThinkAt) return;
    this.foeThinkAt = this.time + LANE.foeThinkMs;
    const me = laneSide('enemy', this.fieldWidth);
    const army = this.army('enemy').filter((u) => !u.post);
    const fighters = army.filter((u) => !(u.heal > 0 && u.atk === 0));
    // Kẻ địch (phe ta) đã vào sát nhà chính: dồn hết về phòng thủ.
    const threat = this.allies().some((a) => (a.x - me.gateX) * me.dir <= LANE.defendZonePx);
    const miners = this.miners('enemy').length;
    const roster = lane.roster.length ? lane.roster : [{ shadow: 'grunt' as const }];

    // Mua: thợ mỏ trước khi đủ (trừ lúc bị dồn), rồi quân. Có lúc để dành mua loại đắt.
    if (!threat && miners < ai.maxMiners && army.length >= miners - 1 && this.foeGold >= LANE.minerCost) {
      this.foeGold -= LANE.minerCost;
      this.addMiner('enemy');
    } else if (this.time >= this.foeSummonAt && army.length < LANE.maxArmy) {
      if (!this.foeSaveFor) this.foeSaveFor = roster[Math.floor(this.rand() * roster.length)];
      const cost = laneFoeUnitCost(this.foeSaveFor);
      if (this.foeGold >= cost) {
        this.foeGold -= cost;
        this.foeSummon(this.foeSaveFor);
        this.foeSaveFor = null;
        this.foeSummonAt = this.time + LANE.summonCooldownMs;
      }
    }

    let next: LaneOrder = this.foeOrder;
    if (threat || fighters.length <= 1) next = 'defend';
    else if (fighters.length >= ai.attackAt) next = 'attack';
    if (next !== this.foeOrder) {
      this.foeOrder = next;
      this.events.push({ type: 'order', t: this.time, side: 'enemy', order: next });
    }
  }

  /** Thợ mỏ: đi tới mỏ của phe mình, đào, mang vàng về cổng. Không đánh ai. */
  private minerAct(u: DefenseUnit, dt: number): void {
    const job = u.job!;
    const me = laneSide(u.side, this.fieldWidth);
    const lane = FIELD.laneTop + 8 + (u.id % 3) * 10;
    const mineX = me.mineX + ((u.id % 4) - 1.5) * 22;
    if (job.state === 'mining') {
      if (this.time >= job.until) {
        job.state = 'toBase';
        job.carry = LANE.minerLoad;
      }
      return;
    }
    const goalX = job.state === 'toMine' ? mineX : me.gateX + me.dir * 6;
    const dx = goalX - u.x;
    const dy = lane - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 4) {
      const r = Math.min(1, (u.speed * dt) / dist);
      u.x += dx * r;
      u.y += dy * r;
      u.moving = true;
      if (Math.abs(dx) > 1) u.facing = dx >= 0 ? 1 : -1;
      return;
    }
    if (job.state === 'toMine') {
      job.state = 'mining';
      job.until = this.time + LANE.mineMs;
      u.actionStart = this.time;
      u.actionEnd = job.until;
      u.facing = me.dir;
      return;
    }
    // về tới cổng: nộp vàng
    const amount = u.side === 'ally' || !this.lane ? job.carry : Math.round(job.carry * laneFoeAi(this.lane.level).goldMult);
    if (u.side === 'ally') {
      this.gold += amount;
      this.goldMined += amount;
    } else this.foeGold += amount;
    this.events.push({ type: 'gold', t: this.time, side: u.side, amount, x: u.x, y: u.y });
    job.carry = 0;
    job.state = 'toMine';
  }

  /** Lính và quái trong trận công thành (cả hai phe), theo lệnh chung của phe mình. */
  private laneAct(u: DefenseUnit, dt: number): void {
    const foeSide: DefenseSide = u.side === 'ally' ? 'enemy' : 'ally';
    const me = laneSide(u.side, this.fieldWidth);
    const them = laneSide(foeSide, this.fieldWidth);
    const post = u.post;
    const order = u.side === 'ally' ? this.order : post ? 'hold' : this.foeOrder;
    const holdX = u.side === 'ally' ? this.holdX : this.foeHoldX;
    const opp = this.units.filter((o) => o.side === foeSide && o.alive);
    const pureHealer = u.heal > 0 && u.atk === 0;
    const near = (o: DefenseUnit) => Math.hypot(o.x - u.x, (o.y - u.y) * 1.4);

    let target: DefenseUnit | null = null;
    let castle = false;
    let tower = false;
    if (pureHealer) {
      target =
        this.units
          .filter((o) => o.side === u.side && o.alive && o !== u && o.hp < o.maxHp && !(o.heal > 0 && o.atk === 0) && near(o) <= u.range * 1.6)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] ?? null;
    } else {
      let pool: DefenseUnit[];
      if (post) pool = opp.filter((o) => Math.hypot(o.x - post.x, (o.y - post.y) * 1.4) <= POST_ZONE || near(o) <= u.range);
      else if (order === 'defend') pool = opp.filter((o) => (o.x - me.gateX) * me.dir <= LANE.defendZonePx);
      else pool = opp.filter((o) => near(o) <= (order === 'hold' ? LANE.holdAggroPx : LANE.attackAggroPx) + u.range);
      const taunts = pool.filter((o) => o.taunt && near(o) <= TAUNT_PULL);
      target = this.nearest(u, taunts.length ? taunts : pool) ?? null;
      if (!target && u.side === 'ally' && order === 'attack' && this.towerInReach(u, u.range)) tower = true;
      else if (!target && order === 'attack') castle = (them.gateX - u.x) * me.dir <= u.range;
    }

    const subT = this.nearerSub(u, target, order === 'defend' ? LANE.defendZonePx : (order === 'hold' ? LANE.holdAggroPx : LANE.attackAggroPx) + u.range);
    if (subT) castle = false;

    let goalX: number;
    let goalY: number;
    let inRange = false;
    if (subT) {
      inRange = this.sdist(u, subT) <= u.range;
      goalX = subT.x + (Math.sign(u.x - subT.x) || -me.dir) * Math.min(u.range * 0.8, u.range - 8);
      goalY = subT.y;
      if (Math.abs(subT.x - u.x) > 2) u.facing = subT.x >= u.x ? 1 : -1;
    } else if (target) {
      const d = near(target);
      const pad = this.shikiPad(target);
      inRange = d <= u.range + pad;
      const s = Math.sign(u.x - target.x) || -me.dir;
      goalX = target.x + s * (Math.min(u.range * 0.8, u.range - 8) + pad);
      goalY = target.y;
      if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
    } else if (castle || tower) {
      inRange = true;
      goalX = u.x;
      goalY = u.y;
      u.facing = tower ? (this.bastion!.x >= u.x ? 1 : -1) : me.dir;
    } else {
      const slot = (u.id % 4) * 34;
      const fighters = this.army(u.side).filter((o) => !(o.heal > 0 && o.atk === 0));
      const front = fighters.sort((a, b) => (b.x - a.x) * me.dir)[0];
      if (post) {
        goalX = post.x;
        goalY = post.y;
      } else if (pureHealer && front) {
        goalX = front.x - me.dir * 140;
        goalY = front.y;
      } else if (order === 'attack') {
        const b = this.bastion;
        goalX = u.side === 'ally' && this.lane && b?.alive ? b.x - u.range * 0.6 : them.gateX - me.dir * u.range * 0.5;
        goalY = u.y;
      } else {
        const base = order === 'hold' ? holdX : me.gateX + me.dir * LANE.defendRallyPx;
        goalX = base - me.dir * slot;
        goalY = LANE_MID + ((u.id % 5) - 2) * 30;
      }
    }

    if (inRange) {
      if (this.time >= u.next) {
        u.target = subT ? -subT.id : target ? target.id : tower ? BASTION_TARGET : u.side === 'ally' ? FOE_CASTLE_TARGET : CASTLE_TARGET;
        u.actionStart = this.time;
        let cd = u.cooldownMs;
        if (this.isMoonDomainActive()) {
          cd = u.side === 'ally' ? Math.round(u.cooldownMs / (1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus)) : Math.round(u.cooldownMs / CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult);
        }
        if (this.isFoeMoonActive()) {
          cd = Math.round(cd / (u.side === 'enemy' ? 1 + CHUCUOI_TUNING.caydalentrang.allyAspdBonus : CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult));
        }
        cd = Math.round(cd / rallyAspd(u, this.time));
        u.impact = this.time + u.windupMs;
        u.actionEnd = this.time + Math.min(u.actionMs, cd);
        u.next = this.time + cd;
      }
      return;
    }

    let sp = u.speed;
    if (u.side === 'enemy') {
      if (this.time < u.slowedUntil) sp *= CHUCUOI_TUNING.tramcanhda.slowFactor;
      if (this.isMoonDomainActive()) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
    } else if (this.isFoeMoonActive()) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
    this.stepToward(u, goalX, goalY, sp, dt);
  }

  /** Đi về phía (goalX, goalY), giữ trong sân giữa hai cổng. */
  private stepToward(u: DefenseUnit, goalX: number, goalY: number, sp: number, dt: number): void {
    if (u.rootedUntil !== undefined && this.time < u.rootedUntil) return;
    const dx = goalX - u.x;
    const dy = goalY - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      const r = Math.min(1, (sp * dt) / dist);
      u.x = Math.max(FIELD.gateX - 20, Math.min(this.maxUnitX(), u.x + dx * r));
      u.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, u.y + dy * r));
      u.moving = true;
      if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
    }
  }

  /** Mép phải đi được: cuối sân (bảo vệ thành) hoặc trước cổng nhà chính địch (công thành). */
  /** Tướng thống lĩnh trong trận công thành: đi theo phím bấm, thả tay thì đánh kẻ địch sát bên hoặc nhà chính địch. */
  private laneCommanderGoal(u: DefenseUnit, effRange: number): { target: DefenseUnit | null; castle: boolean; tower?: boolean; goalX: number; goalY: number } {
    if (this.commanderMoving) {
      return { target: null, castle: false, goalX: u.x + this.moveX * 200, goalY: u.y + this.moveY * 200 };
    }
    // Người chơi chạm vào kẻ địch, Trụ Hộ Thành hoặc nhà chính địch: tướng đi tới đánh đúng mục tiêu đó.
    const fId = this.focusedTargetId();
    if (fId === BASTION_TARGET || fId === ENEMY_CASTLE_TARGET) {
      const st = this.laneStructure();
      const want = fId === BASTION_TARGET ? BASTION_TARGET : st?.id;
      if (st && st.id === want) {
        if (this.laneStructureInReach(u.x, effRange)) {
          this.anchorX = u.x;
          this.anchorY = u.y;
          return { target: null, castle: true, tower: st.id === BASTION_TARGET, goalX: u.x, goalY: u.y };
        }
        const side = st.id === BASTION_TARGET && u.x > st.x ? 1 : -1;
        const pad = st.id === BASTION_TARGET ? LANE.towerHalfWidth : 0;
        const gx = st.x + side * (pad + effRange * 0.6);
        return { target: null, castle: false, goalX: gx, goalY: LANE_MID };
      }
    } else if (fId !== null) {
      const f = this.unit(fId);
      if (f?.alive) {
        this.anchorX = u.x;
        this.anchorY = u.y;
        return { target: f, castle: false, goalX: f.x, goalY: f.y };
      }
    }
    if (this.commanderAuto) {
      // Đi theo quân: ngay sau lính đi đầu, theo lệnh Tấn công thì tiến tới nhà chính địch.
      const front = Math.max(-Infinity, ...this.troops().filter((t) => !(t.heal > 0 && t.atk === 0)).map((t) => t.x));
      const gate = this.fieldWidth - FIELD.gateX;
      const stopAt = this.bastion?.alive ? this.bastion.x - LANE.towerHalfWidth : gate;
      this.anchorX = this.order === 'attack' ? stopAt - effRange * 0.6 : Number.isFinite(front) ? Math.max(FIELD.gateX + 120, front - 60) : FIELD.gateX + 240;
      this.anchorY = LANE_MID;
    }
    const reach = effRange + (this.commanderAuto ? LANE.attackAggroPx : LANE.commanderEngagePx);
    const target =
      this.nearest(u, this.enemies().filter((e) => Math.hypot(e.x - this.anchorX, (e.y - this.anchorY) * 1.4) <= reach)) ?? null;
    if (target) return { target, castle: false, goalX: u.x, goalY: u.y };
    const inReach = this.laneStructureInReach(u.x, effRange);
    if (inReach) return { target: null, castle: true, tower: inReach.id === BASTION_TARGET, goalX: u.x, goalY: u.y };
    return { target: null, castle: false, goalX: this.anchorX, goalY: this.anchorY };
  }

  /** Tướng thống lĩnh đứng trước cổng ngay từ đầu trận. */
  private addCommander(heroId: HeroId, level: number, syn: TeamSynergySummary): DefenseUnit {
    const st = heroStats(heroId, level);
    const u = this.add({
      side: 'ally',
      kind: COMMANDER_KIND,
      hero: heroId,
      enemyType: null,
      look: '',
      name: '',
      x: FIELD.gateX + 120,
      y: LANE_MID,
      hp: Math.round(st.hp * COMMANDER.hpMult * (1 + syn.hpBonusPct / 100)),
      atk: Math.round(st.atk * COMMANDER.atkMult * (1 + syn.atkBonusPct / 100)),
      def: Math.round(st.def * (1 + syn.defBonusPct / 100)),
      heal: 0,
      level: Math.max(1, Math.floor(level)),
      speed: st.moveSpeed * COMMANDER.speedMult,
      range: st.range,
      cooldownMs: st.attackInterval,
      windupMs: this.heroWindupMs(heroId),
      actionMs: Math.min(COMMANDER.actionMs, st.attackInterval),
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    this.events.push({ type: 'commander', t: this.time, unit: u.id, state: 'enter', x: u.x, y: u.y });
    return u;
  }

  /** Mốc xa nhất tướng thống lĩnh được đuổi quái tới: ở Công Thành Chiến được mở toàn chiến trường tới cổng thành địch. */
  commanderLeashX(): number {
    if (this.mode === 'siege') return Math.min(SIEGE_FIELD.enemyGateX + 40, this.siegeWallX());
    if (this.lane) {
      const c = this.commander;
      const front = Math.max(c?.alive ? c.x : FIELD.gateX, ...this.troops().map((t) => t.x));
      return Math.min(this.fieldWidth - 20, front + COMMANDER.aheadOfTroops);
    }
    const front = Math.max(-Infinity, ...this.troops().map((t) => t.x));
    return Math.max(FIELD.gateX + COMMANDER.leash, front + COMMANDER.aheadOfTroops);
  }

  /** Tướng tự đi đánh tới đâu: giới hạn đuổi, hoặc chỗ người chơi đã tự kéo tướng tới nếu xa hơn. */
  commanderReachX(): number {
    return Math.max(this.commanderLeashX(), this.manualAnchorX ?? -Infinity);
  }

  /**
   * Bức tường chắn quân ta ở Công Thành: Trụ Hộ Thành còn đứng thì không ai đi qua trụ,
   * trụ sập thì dừng trước cổng thành địch. Ngoài Công Thành không có tường (Infinity).
   */
  siegeWallX(): number {
    if (this.mode !== 'siege') return Infinity;
    if (this.bastion?.alive) return this.bastion.x - SIEGE_WALL_GAP;
    if (this.enemyCastle && this.enemyCastle.hp > 0) return this.enemyCastle.gateX - SIEGE_WALL_GAP;
    return Infinity;
  }

  /** Đẩy mọi quân ta (tướng, phó tướng, lính, xe, phân thân) về trước bức tường, kể cả khi đang lướt bằng kỹ năng. */
  private clampToSiegeWall(): void {
    const wall = this.siegeWallX();
    if (wall === Infinity) return;
    for (const u of this.units) if (u.side === 'ally' && u.x > wall) u.x = wall;
    for (const a of this.allyHeroes) if (a.x > wall) a.x = wall;
    for (const c of this.clones) if (c.x > wall) c.x = wall;
  }

  /** Chỗ tướng đứng khi rảnh: ở Công Thành tự động dẫn quân áp sát Trụ Hộ Thành hoặc Cổng Thành Địch. */
  commanderIdleX(): number {
    if (this.mode === 'siege') {
      return this.bastion?.alive ? SIEGE_FIELD.bastionX - 74 : SIEGE_FIELD.enemyGateX - 76;
    }
    if (this.lane && this.commander?.alive) return this.commander.x;
    if (this.manualAnchorX !== null) return this.manualAnchorX;
    const front = Math.max(-Infinity, ...this.troops().filter((t) => !t.heal).map((t) => t.x));
    return Math.max(FIELD.gateX + 240, front - 60);
  }

  /** Lính đứng trong hào quang của tướng thống lĩnh còn sống. */
  inAura(u: DefenseUnit): boolean {
    const c = this.commander;
    return !!c && c.alive && u !== c && u.side === 'ally' && Math.hypot(u.x - c.x, u.y - c.y) <= COMMANDER.auraRadius;
  }

  private add(
    p: Omit<
      DefenseUnit,
      | 'id'
      | 'maxHp'
      | 'born'
      | 'next'
      | 'impact'
      | 'actionStart'
      | 'actionEnd'
      | 'target'
      | 'moving'
      | 'facing'
      | 'hurtAt'
      | 'alive'
      | 'deadAt'
      | 'weakenUntil'
      | 'stunnedUntil'
      | 'burnUntil'
      | 'burnTickAt'
      | 'burnDmg'
      | 'slowedUntil'
      | 'wetUntil'
      | 'reviveAt'
      | 'swings'
      | 'strike'
    >,
  ): DefenseUnit {
    const u: DefenseUnit = {
      ...p,
      id: ++this.seq,
      maxHp: p.hp,
      born: this.time,
      next: this.time,
      impact: 0,
      actionStart: -1e9,
      actionEnd: 0,
      target: -1,
      moving: false,
      facing: p.side === 'ally' ? 1 : -1,
      hurtAt: -1e9,
      alive: true,
      deadAt: 0,
      weakenUntil: 0,
      stunnedUntil: 0,
      burnUntil: 0,
      burnTickAt: 0,
      burnDmg: 0,
      slowedUntil: 0,
      wetUntil: 0,
      reviveAt: 0,
      swings: 0,
      strike: false,
    };
    this.units.push(u);
    return u;
  }

  /** Số quái phe địch còn sống trên sân (không tính tướng trấn thủ). */
  private livingEnemyCount(): number {
    let n = 0;
    for (const u of this.units) if (u.side === 'enemy' && u.alive && !u.guard) n++;
    return n;
  }

  private spawnEnemy(type: EnemyType, spawnXOverride?: number, power = 1, fromWave = this.wave): DefenseUnit {
    const d = ENEMY_TYPES[type];
    const affix = this.mode === 'endless' ? (fromWave === this.wave ? this.currentAffix : endlessWaveAffix(fromWave)) : null;
    const baseMult =
      this.mode === 'endless'
        ? endlessWaveMult(Math.max(1, fromWave))
        : this.mode === 'siege'
          ? siegeMult(this.power)
          : stageMult(this.stage);
    const hpMult = baseMult * (affix ? affix.hpMult : 1);
    const spdMult = affix ? affix.speedMult : 1;
    const defBonus = affix ? affix.defBonus : 0;
    const y = d.boss
      ? LANE_MID + (this.rand() - 0.5) * 36
      : FIELD.laneTop + 10 + this.rand() * (FIELD.laneBottom - FIELD.laneTop - 20);
    const sx = spawnXOverride ?? (this.mode === 'siege' ? SIEGE_FIELD.enemyGateX - 20 : this.fieldWidth - (FIELD.width - FIELD.spawnX));
    const skin = this.foeCiv ? civSkinFor(this.foeCiv, type, this.skinSeq++) : null;
    const u = this.add({
      side: 'enemy',
      kind: -1,
      hero: null,
      enemyType: type,
      look: skin ? civLook(skin) : d.look,
      name: `${skin ? skin.name : d.name}${power > 1 ? ' tinh anh' : ''}`,
      x: sx,
      y,
      hp: Math.round(d.hp * hpMult * this.enemyBuff.hpMult * power),
      atk: Math.round(d.atk * baseMult * this.enemyBuff.atkMult * power),
      def: d.def + defBonus + (this.mode === 'siege' ? this.power * 4 : 0),
      heal: 0,
      level: this.mode === 'endless' ? this.wave : this.power,
      speed: d.speed * spdMult,
      range: d.range,
      cooldownMs: d.cooldownMs,
      windupMs: d.windupMs,
      actionMs: d.actionMs,
      aoeRadius: d.aoeRadius ?? 0,
      weakenMs: 0,
      taunt: !!d.boss,
    });
    if (power > 1) u.eliteMult = power;
    this.events.push({ type: 'spawn', t: this.time, unit: u.id, enemyType: type, x: u.x, y: u.y });
    if (d.boss) {
      this.events.push({ type: 'bossAlert', t: this.time, enemyType: type, name: u.name, x: u.x, y: u.y });
    }
    return u;
  }

  // ------------------------------------------------------------ vòng lặp

  /** Báo thời gian thực trôi qua (ms); mô phỏng chạy bù theo bước cố định, nhân tốc độ. */
  advance(realMs: number): void {
    if (this.ended) return;
    this.acc += Math.min(DEF_MAX_FRAME_MS, Math.max(0, realMs)) * this.speed;
    while (this.acc >= DEF_STEP_MS && !this.ended) {
      this.acc -= DEF_STEP_MS;
      this.tick(DEF_STEP_MS);
    }
  }

  /** Chạy thẳng `ms` mô phỏng (kiểm thử). */
  run(ms: number): void {
    const end = this.time + ms;
    while (this.time < end && !this.ended) this.tick(DEF_STEP_MS);
  }

  abort(): void {
    if (!this.ended) this.finish('aborted');
  }

  private schedule(delayMs: number, token: number, fn: () => void): void {
    this.scheduled.push({ t: this.time + Math.max(0, delayMs), token, fn });
  }

  private cancelToken(token: number): void {
    for (let i = this.scheduled.length - 1; i >= 0; i--) {
      if (this.scheduled[i].token === token) this.scheduled.splice(i, 1);
    }
  }

  private runScheduled(): void {
    if (!this.scheduled.length) return;
    this.scheduled.sort((a, b) => a.t - b.t);
    while (this.scheduled.length && this.scheduled[0].t <= this.time && !this.ended) {
      const item = this.scheduled.shift()!;
      item.fn();
    }
  }

  private tick(dt: number): void {
    this.time += dt;
    const frozen = this.time < this.cinematicUntil;
    if (frozen) {
      // Thời gian ngưng lại: lùi các mốc ra quân/bắn tên để sau đó không dồn một lượt.
      for (const q of this.spawnQueue) q.t += dt;
      this.nextWaveAt += dt;
      this.castle.nextArrow += dt;
      if (this.foeCastle) this.foeCastle.nextArrow += dt;
      if (this.bastion) this.bastion.nextArrow += dt;
      if (this.enemyCastle) {
        this.enemyCastle.nextArrow += dt;
        this.enemyCastle.nextGarrison += dt;
      }
    } else {
      if (this.mode === 'siege') this.siegeTick();
      if (this.lane) {
        this.laneEconomy(dt);
        this.laneTower();
      }
      else this.waves();
      if (this.economy) this.gold += (this.economy.passiveGoldPerSec * dt) / 1000;
      this.towers();
    }
    this.reviveCommander();
    this.commanderTick(dt);
    if (!frozen) this.itemTick();
    this.runScheduled();
    if (!frozen) {
      this.tickStatuses(dt);
      this.tickClones(dt);
      this.tickSubCommanders(dt);
      this.tickGuards(dt);
      this.tickShiki(dt);
    }
    for (const u of this.units) {
      if (!u.alive) continue;
      if (frozen && u !== this.commander) {
        u.moving = false;
        continue;
      }
      if (u.guard || u.shiki) continue;
      this.act(u, dt);
    }
    this.clampToSiegeWall();
    // dọn thân đã mờ hết (tướng thống lĩnh ở lại để hồi sinh)
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (!u.alive && !u.hero && !u.guard && this.time - u.deadAt > DEAD_KEEP_MS) {
        this.units.splice(i, 1);
        this.enemyWaveOf.delete(u.id);
      }
    }
    if (this.ended) return;
    if (this.castle.hp <= 0) {
      this.finish('defeat');
    } else if (this.mode === 'siege') {
      if (this.enemyCastle && this.enemyCastle.hp <= 0) this.finish('victory');
      else if (this.time >= SIEGE_FIELD.timeLimitMs) this.finish('defeat');
    } else if (this.foeCastle && this.foeCastle.hp <= 0) {
      this.finish('victory');
    } else if (this.lane?.pvp && this.time >= this.lane.pvp.timeLimitMs) {
      this.finish('defeat');
    } else if (this.mode === 'defense' && !this.lane && this.wave >= this.totalWaves && !this.spawnQueue.length && !this.enemies().length) {
      this.waveCleared = this.totalWaves;
      this.finish('victory');
    }
  }

  private waves(): void {
    // Tử Thủ: sân đã đủ ENDLESS_FIELD_CAP con thì quái chờ ra và đợt kế tiếp tạm hoãn tới khi sân thưa bớt.
    let room = this.mode === 'endless' ? ENDLESS_FIELD_CAP - this.livingEnemyCount() : Infinity;
    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.time && room > 0) {
      const item = this.spawnQueue.shift()!;
      const u = this.spawnEnemy(item.type, item.spawnX, item.power ?? 1, item.wave);
      this.enemyWaveOf.set(u.id, item.wave);
      room--;
    }
    if (room <= 0) {
      for (const q of this.spawnQueue) if (q.t < this.time) q.t = this.time;
      if (this.nextWaveAt <= this.time) this.nextWaveAt = this.time + 600;
    }
    if (this.wave > 0 && this.waveCleared < this.wave) {
      // Đợt kế tiếp có thể kéo tới (sau WAVE_MAX_MS) khi đợt trước còn sót quái. Một đợt được tính là đã chặn
      // khi nó và mọi đợt trước đều đã ra hết quái và không còn con nào sống, để kỷ lục Tử Thủ không kẹt lại.
      const pendingWaves = new Set(this.spawnQueue.map((q) => q.wave));
      const aliveWaves = new Set<number>();
      for (const u of this.units) {
        if (u.side === 'enemy' && u.alive) aliveWaves.add(this.enemyWaveOf.get(u.id) ?? this.wave);
      }
      let w = this.waveCleared;
      while (w < this.wave && !pendingWaves.has(w + 1) && !aliveWaves.has(w + 1)) w++;
      if (w > this.waveCleared) {
        this.waveCleared = w;
        if (w === this.wave) this.nextWaveAt = Math.min(this.nextWaveAt, this.time + WAVE_GAP_MS);
      }
    }
    if (this.wave < this.totalWaves && this.time >= this.nextWaveAt) {
      this.wave++;
      if (this.mode === 'endless') {
        this.currentAffix = endlessWaveAffix(this.wave);
        const list = packEndlessWave(endlessWaveEnemies(this.wave));
        const gap = Math.max(620, SPAWN_INTERVAL_MS - this.wave * 18);
        list.forEach((e, i) => this.spawnQueue.push({ t: this.time + i * gap, type: e.type, power: e.power, wave: this.wave }));
        this.nextWaveAt = this.time + WAVE_MAX_MS;
        this.events.push({ type: 'wave', t: this.time, wave: this.wave });
      } else {
        const list = waveEnemies(this.stage, this.wave, this.totalWaves);
        list.forEach((type, i) => this.spawnQueue.push({ t: this.time + i * SPAWN_INTERVAL_MS, type, wave: this.wave }));
        this.nextWaveAt = this.time + WAVE_MAX_MS;
        this.events.push({ type: 'wave', t: this.time, wave: this.wave });
      }
    }
  }

  /** Nhịp hoạt động của Pháo Đài Địch & Trụ Hộ Thành trong chế độ Công Thành Chiến. */
  private siegeTick(): void {
    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.time) {
      const item = this.spawnQueue.shift()!;
      this.spawnEnemy(item.type, item.spawnX);
    }
    const ec = this.enemyCastle;
    if (!ec) return;

    // 1. Đợt viện binh thủ thành định kỳ xuất phát từ Pháo Đài Địch (đợt 1 có lính gác ngay trước Trụ Hộ Thành)
    if (this.time >= ec.nextGarrison && this.enemies().length < 18) {
      ec.garrisonWave++;
      this.wave = ec.garrisonWave;
      const list = siegeGarrisonWave(this.power, ec.garrisonWave);
      const originX = ec.garrisonWave === 1 && this.bastion?.alive ? this.bastion.x - 30 : ec.gateX - 18;
      list.forEach((type, i) => this.spawnQueue.push({ t: this.time + i * 760, type, wave: ec.garrisonWave, spawnX: originX }));
      ec.nextGarrison = this.time + ec.garrisonEveryMs;
      this.events.push({ type: 'wave', t: this.time, wave: ec.garrisonWave });
    }

    const allies = this.allies();
    if (!allies.length) return;

    // 2. Trụ Hộ Thành Ngoại Vi bắn tiễn hắc ám vào quân tiên phong
    const b = this.bastion;
    if (b?.alive && this.time >= b.nextArrow) {
      const victim = allies
        .filter((a) => Math.abs(a.x - b.x) <= 470)
        .sort((p, q) => Math.abs(p.x - b.x) - Math.abs(q.x - b.x))[0];
      if (victim) {
        b.nextArrow = this.time + 1150;
        const dealt = this.damage(victim, b.arrowDmg);
        this.events.push({ type: 'enemyArrow', t: this.time, target: victim.id, damage: dealt, fromX: b.x, fromY: FIELD.laneTop - 115, x: victim.x, y: victim.y });
      }
    }

    // 3. Tháp tiễn trên Pháo Đài Địch
    if (this.time >= ec.nextArrow) {
      const victim = allies
        .filter((a) => ec.gateX - a.x <= 560)
        .sort((p, q) => q.x - p.x)[0];
      if (victim) {
        ec.nextArrow = this.time + ec.arrowEveryMs;
        const dealt = this.damage(victim, ec.arrowDmg);
        this.events.push({ type: 'enemyArrow', t: this.time, target: victim.id, damage: dealt, fromX: ec.castleX - 24, fromY: FIELD.laneTop - 155, x: victim.x, y: victim.y });
      }
    }

    // 4. Đại Pháo Hắc Hỏa nã đạn cầu vồng diện rộng xuống cụm quân công thành
    if (this.time >= ec.nextCannon) {
      const inRange = allies.filter((a) => ec.castleX - a.x <= 1120);
      if (inRange.length) {
        ec.nextCannon = this.time + ec.cannonEveryMs;
        let pick = inRange[0];
        let bestCnt = -1;
        for (const cand of inRange) {
          const cnt = inRange.filter((o) => Math.hypot(o.x - cand.x, o.y - cand.y) <= ec.cannonRadius).length;
          if (cnt > bestCnt || (cnt === bestCnt && cand.x > pick.x)) {
            bestCnt = cnt;
            pick = cand;
          }
        }
        const tx = pick.x;
        const ty = pick.y;
        const flightMs = 620;
        const fromX = ec.castleX - 28;
        const fromY = FIELD.laneTop - 170;
        this.events.push({ type: 'cannon', t: this.time, phase: 'fire', fromX, fromY, x: tx, y: ty, radius: ec.cannonRadius, flightMs });
        this.schedule(flightMs, ++this.tokenSeq, () => {
          if (this.ended) return;
          this.events.push({ type: 'cannon', t: this.time, phase: 'boom', fromX, fromY, x: tx, y: ty, radius: ec.cannonRadius, flightMs, damage: ec.cannonDmg });
          for (const a of this.allies()) {
            if (Math.hypot(a.x - tx, (a.y - ty) * 1.25) <= ec.cannonRadius) {
              this.damage(a, ec.cannonDmg);
              if (a.kind !== SIEGE_RAM_KIND && !a.hero) {
                a.burnUntil = Math.max(a.burnUntil, this.time + 2200);
                a.burnTickAt = this.time + 1000;
                a.burnDmg = Math.max(1, Math.round(ec.cannonDmg * 0.18));
              }
            }
          }
          for (const sub of this.allyHeroes) {
            if (sub.alive && Math.hypot(sub.x - tx, (sub.y - ty) * 1.25) <= ec.cannonRadius) {
              const loss = Math.min(sub.hp, Math.max(1, Math.round((ec.cannonDmg * 100) / (100 + sub.def * dragonMods(sub).def))));
              sub.hp -= loss;
              sub.hurtAt = this.time;
              if (sub.hp <= 0) this.subDown(sub);
            }
          }
        });
      }
    }
  }

  private spawnSiegeBoss(phase: 1 | 2): void {
    const ec0 = this.enemyCastle!;
    if (this.foeCiv && phase === 2) {
      // Mặt trận văn minh chỉ có một tướng trấn thủ; lần hai là đội cấm vệ tinh nhuệ.
      const gx = ec0.gateX - 18;
      this.spawnQueue.push(
        { t: this.time, type: 'golem', wave: this.wave, spawnX: gx },
        { t: this.time + 300, type: 'grunt', wave: this.wave, spawnX: gx },
        { t: this.time + 600, type: 'salamander', wave: this.wave, spawnX: gx },
        { t: this.time + 900, type: 'grunt', wave: this.wave, spawnX: gx },
      );
      this.spawnQueue.sort((a, b) => a.t - b.t);
      return;
    }
    const def = siegeFortress(this.power);
    const bossType: EnemyType =
      def.bossGuard === 'dual'
        ? phase === 1
          ? 'treantBoss'
          : 'infernoBoss'
        : def.bossGuard;
    const ec = this.enemyCastle!;
    this.spawnEnemy(bossType, ec.gateX - 24);
    // Cận vệ tinh anh hộ tống Đại Boss
    this.spawnQueue.push(
      { t: this.time + 350, type: 'golem', wave: this.wave, spawnX: ec.gateX - 18 },
      { t: this.time + 700, type: 'salamander', wave: this.wave, spawnX: ec.gateX - 18 },
    );
  }

  /** Trừ máu Trụ Hộ Thành hoặc Pháo Đài Chính của địch trong Công Thành Chiến. */
  private damageEnemyStructure(targetId: number, raw: number, attacker?: DefenseUnit): number {
    if ((this.mode !== 'siege' && !this.lane) || this.ended || raw <= 0) return 0;
    const isRam = attacker?.kind === SIEGE_RAM_KIND;
    if (isRam) raw *= WAR_ORDER_TUNING.ram.buildingMult;

    if (targetId === BASTION_TARGET && this.bastion?.alive) {
      const b = this.bastion;
      const dmg = Math.min(b.hp, Math.max(1, Math.round((raw * 100) / (100 + b.def))));
      b.hp -= dmg;
      b.hurtAt = this.time;
      this.events.push({ type: 'enemyStructure', t: this.time, target: 'bastion', damage: dmg, hp: b.hp, maxHp: b.maxHp, x: b.x, y: LANE_MID, ram: isRam });
      if (b.hp <= 0) {
        b.alive = false;
        this.waveCleared = Math.max(this.waveCleared, 1);
        this.events.push({ type: 'bastionFall', t: this.time, x: b.x, y: LANE_MID });
      }
      return dmg;
    }

    if (targetId === ENEMY_CASTLE_TARGET && this.lane) return this.hitFoeCastle(attacker ?? this.commander, raw);

    if (targetId === ENEMY_CASTLE_TARGET && this.enemyCastle && this.enemyCastle.hp > 0) {
      const ec = this.enemyCastle;
      const shielded = !!this.bastion?.alive;
      if (shielded) raw *= 1 - SIEGE_FIELD.bastionShieldReduce;
      const dmg = Math.min(ec.hp, Math.max(1, Math.round((raw * 100) / (100 + ec.def))));
      ec.hp -= dmg;
      ec.hurtAt = this.time;
      this.events.push({
        type: 'enemyStructure',
        t: this.time,
        target: 'castle',
        damage: dmg,
        hp: ec.hp,
        maxHp: ec.maxHp,
        x: ec.gateX,
        y: LANE_MID,
        shielded,
        ram: isRam,
      });
      const ratio = ec.hp / ec.maxHp;
      if (!ec.boss65Spawned && ratio <= 0.65 && ec.hp > 0) {
        ec.boss65Spawned = true;
        this.spawnSiegeBoss(1);
      }
      if (!ec.boss30Spawned && ratio <= 0.3 && ec.hp > 0) {
        ec.boss30Spawned = true;
        this.spawnSiegeBoss(2);
      }
      if (ec.hp <= 0) {
        this.waveCleared = Math.max(this.waveCleared, 2);
        this.finish('victory');
      }
      return dmg;
    }
    return 0;
  }

  /** Kỹ năng diện rộng của Tướng thống lĩnh nếu nổ trùm lên Trụ Hộ Thành hoặc Cổng Thành Địch cũng gây sát thương phá thành. */
  private splashEnemyStructures(minX: number, maxX: number, rawMult: number): void {
    if ((this.mode !== 'siege' && !this.lane) || !this.commander) return;
    const raw = this.commanderAtk() * rawMult;
    if (this.lane) {
      // Trận đường thẳng: kỹ năng nổ trùm lên Trụ Hộ Thành (cả thân trụ) hoặc cổng nhà chính địch.
      const b = this.bastion;
      if (b?.alive && b.x + LANE.towerHalfWidth >= minX && b.x - LANE.towerHalfWidth <= maxX) {
        this.damageEnemyStructure(BASTION_TARGET, raw, this.commander);
      }
      const gate = this.fieldWidth - FIELD.gateX;
      if (gate >= minX - 10 && gate <= maxX + 60) this.hitFoeCastle(this.commander, raw);
      return;
    }
    if (this.bastion?.alive && this.bastion.x >= minX && this.bastion.x <= maxX) {
      this.damageEnemyStructure(BASTION_TARGET, raw, this.commander);
    }
    if (this.enemyCastle && this.enemyCastle.hp > 0 && this.enemyCastle.gateX >= minX && this.enemyCastle.gateX <= maxX) {
      this.damageEnemyStructure(ENEMY_CASTLE_TARGET, raw, this.commander);
    }
  }

  private reviveCommander(): void {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || c.alive || this.time < c.reviveAt) return;
    c.alive = true;
    c.hp = c.maxHp;
    c.x = FIELD.gateX + 10;
    c.y = LANE_MID;
    this.manualAnchorX = null;
    this.anchorX = FIELD.gateX + 120;
    this.anchorY = LANE_MID;
    c.impact = 0;
    c.actionEnd = 0;
    c.target = -1;
    c.next = this.time + 300;
    c.facing = 1;
    if (st) {
      st.cast = null;
      st.shield = 0;
    }
    this.events.push({ type: 'commander', t: this.time, unit: c.id, state: 'revive', x: c.x, y: c.y });
  }

  // ------------------------------------------------------------ kỹ năng, nội tại & AI tướng thống lĩnh

  private commanderAtk(): number {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st) return 0;
    let atk = c.atk;
    if (st.dragon) atk *= 1 + SKILL_TUNING.longhoa.dmg;
    if (st.saint) atk *= 1 + DIEPHAM_TUNING.hienhoa.dmg;
    if (st.heroId === 'kael' && !st.dragon && st.passiveStacks > 0) {
      atk *= 1 + st.passiveStacks * SKILL_TUNING.huyetmach.perStack;
    }
    if (st.heroId === 'lubu' && st.killStacks > 0 && this.hasCommanderSkill('satthan')) {
      atk *= 1 + st.killStacks * LUBU_TUNING.satthan.atkPerStack;
    }
    atk *= rallyDamage(c, this.time);
    return atk;
  }

  private commanderDef(): number {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st) return 0;
    let d = c.def;
    if (st.dragon) d *= 1 + SKILL_TUNING.longhoa.def;
    if (st.saint) d *= 1 + DIEPHAM_TUNING.hienhoa.def;
    return d;
  }

  private commanderAspd(): number {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st) return 1;
    let aspd = 1;
    if (st.dragon) {
      const missing = Math.max(0, 1 - c.hp / c.maxHp);
      aspd += SKILL_TUNING.longhoa.aspd + (this.hasCommanderSkill('huyetmach') ? SKILL_TUNING.dalong.aspdMax * missing : 0);
    }
    if (this.isMoonDomainActive()) aspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
    if (this.isWarDrumActive()) aspd += WAR_ORDER_TUNING.drum.aspdBonus;
    return aspd;
  }

  private gainEnergy(amount: number): void {
    const st = this.cmdState;
    if (!st || st.saint || amount <= 0) return;
    st.energy = Math.min(SKILL_TUNING.energy.max, st.energy + amount);
  }

  private healCommander(amount: number): void {
    const c = this.commander;
    if (!c || !c.alive || amount <= 0) return;
    // Trọng thương (đòn của boss, quái tinh anh) giảm mọi lượng hồi của tướng thống lĩnh.
    const real = Math.min(c.maxHp - c.hp, Math.round(amount * healFactor(c, this.time)));
    if (real <= 0) return;
    c.hp += real;
    this.events.push({ type: 'heroFx', t: this.time, fx: 'heal', x: c.x, y: c.y, amount: real });
  }

  private applyHeroLifesteal(dealt: number): void {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st || dealt <= 0) return;
    let steal = 0;
    if (st.dragon) {
      const low = this.hasCommanderSkill('huyetmach') && c.hp / c.maxHp < SKILL_TUNING.dalong.frenzyHp;
      steal += low ? SKILL_TUNING.dalong.lowHpLifesteal : SKILL_TUNING.longhoa.lifesteal;
    }
    if (st.heroId === 'diepham' && this.hasCommanderSkill('khihuyet') && c.hp / c.maxHp < DIEPHAM_TUNING.khihuyet.hpThreshold) {
      steal += DIEPHAM_TUNING.khihuyet.lifesteal;
    }
    if (steal > 0) this.healCommander(dealt * steal);
  }

  /** Tính sát thương từ tướng thống lĩnh lên quái (kèm chí mạng, xuyên giáp, cộng thưởng nguyên tố). */
  private dealHeroDamage(foe: DefenseUnit, rawMult: number, opts: { forceCrit?: boolean; isLightning?: boolean; isWater?: boolean; gainPearl?: boolean } = {}): number {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st || !foe.alive) return 0;
    let raw = this.commanderAtk() * rawMult;
    let crit = !!opts.forceCrit;

    if (st.heroId === 'wukong' && this.hasCommanderSkill('hoanhan')) {
      // Mọi quái Bảo vệ thành đều là quái Bóng tối -> cộng sát thương Hỏa Nhãn Kim Tinh.
      raw *= 1 + WUKONG_TUNING.hoanhan.illusionBonus;
      if (!crit && this.heroRand() < WUKONG_TUNING.hoanhan.critChance) {
        crit = true;
        raw *= WUKONG_TUNING.hoanhan.critMult;
      }
    } else if (crit) {
      raw *= 1.5;
    }

    let effDef = foe.def;
    if (st.heroId === 'lubu' && this.hasCommanderSkill('vosong')) {
      effDef *= 1 - LUBU_TUNING.vosong.armorIgnore;
      if (this.time < foe.burnUntil || this.time < foe.stunnedUntil) raw *= 1 + LUBU_TUNING.vosong.debuffBonus;
    }
    if (st.heroId === 'chucuoi' && this.hasCommanderSkill('quanghan')) {
      if (this.time < foe.slowedUntil || this.isMoonDomainActive()) raw *= 1 + CHUCUOI_TUNING.quanghan.moonBonus;
    }
    if (st.heroId === 'vanlong') {
      if (opts.isWater && this.hasCommanderSkill('thanlongchiuy')) foe.wetUntil = this.time + VANLONG_TUNING.thanlongchiuy.wetMs;
      if (opts.isLightning && this.time < foe.wetUntil && this.hasCommanderSkill('thanlongchiuy')) {
        raw *= 1 + VANLONG_TUNING.thanlongchiuy.shockBonus;
      }
      if (opts.gainPearl && this.hasCommanderSkill('longchau')) {
        st.pearl = Math.min(VANLONG_TUNING.longchau.maxPearl, st.pearl + 1);
      }
    }

    const dealt = this.damage(foe, raw, effDef, c, `${st.heroId}:${st.cast?.kind ?? 'basic'}`);
    if (dealt <= 0) return 0;
    this.applyHeroLifesteal(dealt);
    if (!foe.alive && st.heroId === 'lubu' && this.hasCommanderSkill('satthan')) {
      // Sát Thần Chiến Ý: hạ một quái thì hồi năng lượng và cộng một tầng công.
      const cfg = LUBU_TUNING.satthan;
      this.gainEnergy(cfg.energyPerKill);
      st.killStacks = Math.min(cfg.maxStacks, st.killStacks + 1);
    }
    this.events.push({
      type: 'hit',
      t: this.time,
      attacker: c.id,
      target: foe.id,
      damage: dealt,
      fromX: c.x,
      fromY: c.y,
      x: foe.x,
      y: foe.y,
      kind: COMMANDER_KIND,
      hits: [{ x: foe.x, y: foe.y }],
      strike: rawMult >= 1.8 || crit,
      crit,
    });
    return dealt;
  }

  private commanderTick(dt: number): void {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st) return;

    if (st.shield > 0 && this.time >= st.shieldUntil) {
      st.shield = 0;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'shield', x: c.x, y: c.y, on: false });
    }

    if (!c.alive) return;

    // Năng lượng mỗi giây
    if (st.saint) {
      st.energy = Math.max(0, st.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * dt) / 1000);
      if (st.energy <= 0 && st.cast?.kind !== 'saint3') {
        st.saint = false;
        this.events.push({ type: 'heroFx', t: this.time, fx: 'saint', x: c.x, y: c.y, on: false });
      }
    } else {
      st.energy = Math.min(SKILL_TUNING.energy.max, st.energy + (SKILL_TUNING.energy.perSecond * dt) / 1000);
    }

    st.frenzy = st.dragon && this.hasCommanderSkill('huyetmach') && c.hp / c.maxHp <= SKILL_TUNING.dalong.frenzyHp;

    // Khiên tự động theo ngưỡng máu
    this.checkAutoShield();

    // Cập nhật vị trí nếu đang trong chiêu lướt / nhảy / Cân Đẩu Vân
    if (st.cast) {
      const cast = st.cast;
      if (this.time >= cast.end) {
        c.x = Math.max(FIELD.gateX + 10, Math.min(this.maxUnitX(), cast.toX));
        c.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, cast.toY));
        st.cast = null;
        c.next = Math.max(c.next, this.time + 120);
      } else if (cast.cloud) {
        const fl = cloudFlight(cast.cloud, this.time - cast.start);
        c.x = cast.fromX + (cast.toX - cast.fromX) * fl.u;
        c.y = cast.fromY + (cast.toY - cast.fromY) * fl.u;
      } else if (cast.dashStart !== undefined && cast.dashEnd !== undefined) {
        const el = this.time - cast.start;
        const u = el <= cast.dashStart ? 0 : el >= cast.dashEnd ? 1 : (el - cast.dashStart) / Math.max(1, cast.dashEnd - cast.dashStart);
        c.x = cast.fromX + (cast.toX - cast.fromX) * u;
        c.y = cast.fromY + (cast.toY - cast.fromY) * u;
      }
    }

    // AI tự động dùng chiêu chủ động nếu bật autoSkill
    if (st.cast?.kind === 'channel') {
      const moving = this.pilotShikiId === null && (Math.hypot(this.moveVec.x, this.moveVec.y) > 0.05 || !!this.moveOrder);
      if (this.time < c.stunnedUntil || (moving && this.time - st.cast.start > MEGUMI_CHANNEL.moveGraceMs)) this.stopChannel();
      else if (!this.shikiUnits().length) this.stopChannel();
      else this.empowerShikis(100);
      // Tự đánh: đang Trấn Bóng mà gọi thêm được thức thần thì ngừng để gọi.
      if (this.autoSkill && st.cast) {
        if (this.canSkill3().ok) this.requestSkill3();
        else if (this.canSkill1().ok) this.requestSkill1();
      }
    }
    if (this.autoSkill && !st.cast) this.commanderAutoThink();

    // Xử lý yêu cầu chiêu chủ động
    if (st.pending.combo && this.time > st.pending.comboUntil) st.pending.combo = false;
    // Hết lượt lướt Hành Tự Bí lần hai: tính hồi chiêu đầy đủ từ lần lướt đầu.
    if (st.dashRecastUntil > 0 && this.time >= st.dashRecastUntil) {
      st.dashRecastUntil = 0;
      st.cooldowns.skill1 = Math.max(st.cooldowns.skill1, st.dashCdEnd);
    }
    if (st.pending.skill3) {
      st.pending.skill3 = false;
      if (this.canSkill3().ok) this.castTriSkill(3);
    }
    if (st.pending.skill2) {
      st.pending.skill2 = false;
      if (this.canSkill2().ok) this.castTriSkill(2);
    }
    if (st.pending.skill1) {
      st.pending.skill1 = false;
      if (this.canSkill1().ok) this.castTriSkill(1);
    }
    if (st.pending.transform) {
      st.pending.transform = false;
      if (this.canTransform().ok) {
        if (st.heroId === 'wukong') this.castWukongHavoc();
        else this.castKaelTransform();
      }
    }
    if (st.pending.ultimate) {
      st.pending.ultimate = false;
      if (this.canUltimate().ok) {
        if (st.heroId === 'wukong') this.castWukongClone();
        else if (st.dragon) this.castKaelGodFist();
        else this.castKaelUltimate();
      }
    }
  }

  private commanderAutoThink(): void {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st || !this.cmdReady()) return;
    const foes = this.enemies().filter((e) => e.x <= this.commanderReachX() + 260);
    const structX = this.mode === 'siege' ? (this.bastion?.alive ? this.bastion.x : SIEGE_FIELD.enemyGateX) : (this.laneStructure()?.x ?? null);
    const near = this.nearest(c, foes);
    const dist = near ? Math.hypot(near.x - c.x, (near.y - c.y) * 1.4) : structX !== null ? Math.abs(structX - c.x) : Infinity;
    if (!near && (structX === null || dist > 280)) return;

    if (this.isTriSkillCommander()) {
      if (st.heroId === 'diepham') {
        if (!st.saint && st.energy >= 35 && this.canSkill3().ok) this.requestSkill3();
        else if (dist <= 380 && this.canSkill2().ok) this.requestSkill2();
        else if (dist <= 340 && this.canSkill1().ok) this.requestSkill1();
        return;
      }
      if (st.heroId === 'megumi') {
        // Megumi: gọi thức thần trước, Đại Triệu Hồi khi quái đông hoặc đã áp sát, Hiệu Lệnh khi thức thần đang đánh.
        if ((foes.length >= 3 || dist <= 300) && this.canSkill3().ok) this.requestSkill3();
        else if (this.canSkill1().ok) this.requestSkill1();
        else if (dist <= 420 && this.canSkill2().ok) this.requestSkill2();
        else if (dist <= 600 && this.canChannel().ok) this.startChannel();
        return;
      }
      if (st.heroId === 'vanlong') {
        if (this.canSkill3().ok) this.requestSkill3();
        else if (dist <= VANLONG_TUNING.longchau.range && (st.pearl >= 2 || foes.length >= 2) && this.canSkill2().ok) this.requestSkill2();
        else if (dist <= VANLONG_TUNING.thuylongquyen.reach + 130 && this.canSkill1().ok) this.requestSkill1();
        return;
      }
      if ((st.heroId === 'chucuoi' || dist <= 360) && this.canSkill3().ok) this.requestSkill3();
      else if (dist <= 380 && this.canSkill2().ok) this.requestSkill2();
      else if (dist <= 300 && this.canSkill1().ok) this.requestSkill1();
      return;
    }

    if (st.heroId === 'wukong') {
      if (this.canTransform().ok) this.requestTransform();
      else if ((!this.hasCommanderSkill('dainao') || st.energy < 78) && !this.clones.length && this.canUltimate().ok) {
        this.requestUltimate();
      }
      return;
    }

    // Kael: tự bật Long Hóa ngay khi mở khoá, dùng tuyệt kỹ khi có quái trong tầm sóng quyền,
    // bấm Bách Liệt Quyền khi quái ở gần.
    if (!st.dragon && this.canTransform().ok) this.requestTransform();
    else if (dist <= 520 && this.canUltimate().ok) this.requestUltimate();
    else if (near && dist <= c.range * 2.5 && this.canCombo().ok) this.requestCombo();
  }

  private checkAutoShield(): void {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st || !c.alive || this.time < st.cooldowns.shield) return;
    const ratio = c.hp / c.maxHp;
    if (st.heroId === 'kael' && !st.dragon && this.hasCommanderSkill('longlan') && ratio <= SKILL_TUNING.longlan.hpThreshold) {
      st.shield = Math.round(c.maxHp * SKILL_TUNING.longlan.shieldPct);
      st.shieldUntil = this.time + SKILL_TUNING.longlan.duration;
      st.cooldowns.shield = this.time + SKILL_TUNING.longlan.cooldown;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
    } else if (st.heroId === 'lubu' && this.hasCommanderSkill('chienthan') && ratio <= LUBU_TUNING.chienthan.hpThreshold) {
      st.shield = Math.round(c.maxHp * LUBU_TUNING.chienthan.shieldPct);
      st.shieldUntil = this.time + LUBU_TUNING.chienthan.duration;
      st.cooldowns.shield = this.time + LUBU_TUNING.chienthan.cooldown;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
    } else if (st.heroId === 'vanlong' && this.hasCommanderSkill('vanlonghothe') && ratio <= VANLONG_TUNING.vanlonghothe.hpThreshold) {
      st.shield = Math.round(c.maxHp * VANLONG_TUNING.vanlonghothe.shieldPct);
      st.shieldUntil = this.time + VANLONG_TUNING.vanlonghothe.duration;
      st.cooldowns.shield = this.time + VANLONG_TUNING.vanlonghothe.cooldown;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'shield', x: c.x, y: c.y, amount: st.shield, on: true });
    }
  }

  private beginCast(
    kind: CommanderSkillKind,
    duration: number,
    toX?: number,
    toY?: number,
    extra: Partial<Pick<CommanderSkillCast, 'dashStart' | 'dashEnd' | 'cloud'>> = {},
    slot?: 1 | 2 | 3 | 4,
  ): CommanderSkillCast {
    const c = this.commander!;
    const st = this.cmdState!;
    c.impact = 0;
    c.moving = false;
    const tx = toX ?? c.x;
    const ty = toY ?? c.y;
    if (Math.abs(tx - c.x) > 4) c.facing = tx >= c.x ? 1 : -1;
    const token = ++this.tokenSeq;
    const cast: CommanderSkillCast = {
      kind,
      start: this.time,
      end: this.time + duration,
      token,
      fromX: c.x,
      fromY: c.y,
      toX: tx,
      toY: ty,
      ...extra,
    };
    st.cast = cast;
    c.actionStart = this.time;
    c.actionEnd = this.time + duration;
    this.events.push({
      type: 'heroSkill',
      t: this.time,
      unit: c.id,
      heroId: st.heroId,
      kind,
      slot,
      x: c.x,
      y: c.y,
      toX: tx,
      toY: ty,
      facing: c.facing,
    });
    return cast;
  }

  // ---- Kael ----

  private castKaelCombo(target: DefenseUnit): void {
    const c = this.commander!;
    const st = this.cmdState!;
    c.facing = target.x >= c.x ? 1 : -1;
    if (st.dragon) {
      const cfg = SKILL_TUNING.cuonglong;
      st.cooldowns.combo = this.time + cfg.cooldown;
      const cast = this.beginCast('rampage', cfg.duration, c.x, c.y);
      for (let i = 0; i < cfg.hits; i++) {
        this.schedule(cfg.firstAt + i * cfg.gap, cast.token, () => {
          const around = this.enemies().filter((e) => Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= c.range * 1.75);
          const bonus = 1 + Math.min(cfg.crowdMax, around.length) * cfg.crowdBonus;
          for (const foe of around) this.dealHeroDamage(foe, cfg.mult * bonus);
          this.gainEnergy(2);
        });
      }
      return;
    }
    st.cooldowns.combo = this.time + SKILL_TUNING.bachliet.cooldown;
    const cast = this.beginCast('combo', COMBO.duration, c.x, c.y);
    for (const h of COMBO.hits) {
      this.schedule(h.at, cast.token, () => {
        const foes = this.enemies().filter((e) => Math.abs(e.x - c.x) <= c.range + 65 && Math.abs(e.y - c.y) <= 75);
        const primary = this.nearest(c, foes);
        if (!primary) return;
        const fullBlood = h.kind === 'finisher' && this.hasCommanderSkill('huyetmach') && st.passiveStacks >= SKILL_TUNING.huyetmach.maxStacks;
        if (h.kind === 'finisher') {
          for (const f of foes) this.dealHeroDamage(f, h.mult, { forceCrit: fullBlood });
        } else {
          this.dealHeroDamage(primary, h.mult);
        }
        this.gainKaelStack();
        this.gainEnergy(1.5);
      });
    }
  }

  private gainKaelStack(): void {
    const c = this.commander;
    const st = this.cmdState;
    if (!c || !st || st.dragon || !this.hasCommanderSkill('huyetmach')) return;
    const prev = st.passiveStacks;
    st.passiveStacks = Math.min(SKILL_TUNING.huyetmach.maxStacks, st.passiveStacks + 1);
    if (prev < SKILL_TUNING.huyetmach.maxStacks && st.passiveStacks >= SKILL_TUNING.huyetmach.maxStacks) {
      this.events.push({ type: 'heroFx', t: this.time, fx: 'bloodline', x: c.x, y: c.y });
      // Long Mạch Tuần Hoàn: Huyết Mạch đầy tầng thì Bách Liệt Quyền hồi xong ngay.
      if (this.hasCommanderSkill('longmach')) st.cooldowns.combo = Math.min(st.cooldowns.combo, this.time);
    }
  }

  /** Long Mạch Tuần Hoàn (Kael cấp 81): đòn đánh thường trúng rút ngắn hồi chiêu Bách Liệt Quyền và Thiên Long. */
  private kaelLongMachHit(): void {
    const st = this.cmdState;
    if (!st || st.heroId !== 'kael' || !this.hasCommanderSkill('longmach')) return;
    const cut = SKILL_TUNING.longmach.cdCutMs;
    st.cooldowns.combo = Math.max(Math.min(st.cooldowns.combo, this.time), st.cooldowns.combo - cut);
    st.cooldowns.ultimate = Math.max(Math.min(st.cooldowns.ultimate, this.time), st.cooldowns.ultimate - cut);
  }

  private castKaelUltimate(): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const cfg = SKILL_TUNING.thienlong;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = this.time + cfg.cooldown;
    const foe = this.nearest(c, this.enemies());
    if (foe) c.facing = foe.x >= c.x ? 1 : -1;
    const cast = this.beginCast('ultimate', cfg.castTime, c.x, c.y);
    this.schedule(cfg.hitAt, cast.token, () => {
      const endX = c.x + c.facing * cfg.length;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'dragonWave', x: c.x, y: c.y, toX: endX, toY: c.y, facing: c.facing });
      for (const e of this.enemies()) {
        const forward = (e.x - c.x) * c.facing;
        if (forward >= -30 && forward <= cfg.length && Math.abs(e.y - c.y) <= cfg.width * 0.75) {
          this.dealHeroDamage(e, cfg.mult);
        }
      }
      this.splashEnemyStructures(Math.min(c.x, endX) - 20, Math.max(c.x, endX) + 20, cfg.mult);
    });
  }

  private castKaelGodFist(): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const cfg = SKILL_TUNING.longthan;
    const beats = godFistBeats();
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = this.time + cfg.cooldown;
    st.dodgeUntil = this.time + beats.end;
    const limit = this.commanderReachX() + 180;
    const pool = this.enemies().filter((e) => e.x <= limit);
    const tgt = (pool.length ? pool : this.enemies()).sort((a, b) => b.hp - a.hp)[0];
    const toX = tgt ? Math.max(FIELD.gateX + 40, Math.min(limit, tgt.x - 68)) : c.x;
    const toY = tgt ? tgt.y : c.y;
    const cast = this.beginCast('godfist', beats.end, toX, toY, { dashStart: beats.dash, dashEnd: beats.contact });
    // Dừng thời gian: cả chiến trường đứng yên, chỉ Kael tụ lực, lướt tới và đấm (như ở Đấu trường).
    this.cinematicUntil = this.time + beats.burst;
    const fx = (kind: DefenseHeroFxKind, x: number, y: number, tx: number, ty: number) =>
      this.events.push({ type: 'heroFx', t: this.time, fx: kind, x, y, toX: tx, toY: ty, facing: c.facing });
    fx('godStill', c.x, c.y, c.x, c.y);
    this.schedule(beats.eyes, cast.token, () => fx('godEyes', c.x, c.y, c.x, c.y));
    this.schedule(beats.dash, cast.token, () => fx('godDash', c.x, c.y, toX, toY));
    this.schedule(beats.contact, cast.token, () => fx('godFreeze', c.x, c.y, tgt?.x ?? c.x, tgt?.y ?? c.y));
    this.schedule(beats.burst, cast.token, () => {
      this.events.push({
        type: 'heroFx',
        t: this.time,
        fx: 'dragonWave',
        x: c.x,
        y: c.y,
        toX: c.x + c.facing * cfg.waveLength,
        toY: c.y,
        facing: c.facing,
      });
      if (tgt && tgt.alive) {
        this.dealHeroDamage(tgt, cfg.mult, { forceCrit: true });
        tgt.stunnedUntil = Math.max(tgt.stunnedUntil, this.time + cfg.stunMs);
      }
      for (const e of this.enemies()) {
        if (e === tgt) continue;
        const forward = (e.x - c.x) * c.facing;
        if (forward >= -30 && forward <= cfg.waveLength && Math.abs(e.y - c.y) <= cfg.waveWidth * 0.8) {
          this.dealHeroDamage(e, cfg.waveMult);
          e.stunnedUntil = Math.max(e.stunnedUntil, this.time + cfg.stunMs);
        }
      }
      this.splashEnemyStructures(c.x - 30, c.x + c.facing * cfg.waveLength + 40, cfg.mult);
    });
  }

  private castKaelTransform(): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const cfg = SKILL_TUNING.longhoa;
    st.cooldowns.transform = this.time + cfg.toggleCooldown;
    if (st.dragon) {
      st.dragon = false;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'transform', x: c.x, y: c.y, on: false });
      return;
    }
    const cast = this.beginCast('transform', cfg.castTime, c.x, c.y);
    this.schedule(Math.round(cfg.castTime * 0.5), cast.token, () => {
      st.dragon = true;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'transform', x: c.x, y: c.y, on: true });
    });
  }

  // ---- Tôn Ngộ Không ----

  private castWukongCloud(target: DefenseUnit): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const cfg = WUKONG_TUNING.candau;
    st.cooldowns.cloud = this.time + cfg.cooldown;
    const toX = Math.max(FIELD.gateX + 30, Math.min(this.commanderReachX() + 90, target.x - 64));
    const toY = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, target.y));
    const plan = cloudPlan(Math.hypot(toX - c.x, toY - c.y));
    const cast = this.beginCast('cloud', plan.total, toX, toY, { cloud: plan });
    this.schedule(plan.takeoff + plan.ride + cfg.landHitAt, cast.token, () => {
      const hitFoe = target.alive ? target : this.nearest(c, this.enemies());
      if (hitFoe && Math.hypot(hitFoe.x - c.x, (hitFoe.y - c.y) * 1.4) <= c.range + 85) {
        this.dealHeroDamage(hitFoe, cfg.landMult);
        this.gainEnergy(6);
      }
    });
  }

  private castWukongSpin(): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const cfg = WUKONG_TUNING.bienhoa;
    const dur = animDuration(WUKONG_ANIMS.spin);
    st.cooldowns.spin = this.time + cfg.cooldown;
    st.dodgeUntil = Math.max(st.dodgeUntil, this.time + cfg.dodgeTo);
    const cast = this.beginCast('spin', dur, c.x, c.y);
    for (const at of cfg.spinHits) {
      this.schedule(at, cast.token, () => {
        for (const e of this.enemies()) {
          if (Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= cfg.radius) this.dealHeroDamage(e, cfg.spinMult);
        }
      });
    }
    this.schedule(cfg.slamAt, cast.token, () => {
      for (const e of this.enemies()) {
        if (Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= cfg.slamRadius) this.dealHeroDamage(e, cfg.slamMult);
      }
      this.gainEnergy(8);
    });
  }

  private spawnWukongClones(count: number, lifeMs: number): void {
    const c = this.commander!;
    const cl = WUKONG_TUNING.clone;
    for (let i = 0; i < count; i++) {
      const offY = (i - (count - 1) / 2) * 38;
      this.clones.push({
        id: ++this.seq,
        x: Math.max(FIELD.gateX + 20, c.x - 24 + (i % 2) * 32),
        y: Math.max(FIELD.laneTop + 8, Math.min(FIELD.laneBottom - 8, c.y + offY)),
        facing: c.facing,
        atk: Math.max(1, Math.round(this.commanderAtk() * cl.atkPct)),
        range: cl.range,
        speed: cl.moveSpeed * COMMANDER.speedMult,
        cooldownMs: cl.attackInterval,
        windupMs: WUKONG_TUNING.basic.hitAt,
        actionMs: Math.min(540, cl.attackInterval),
        born: this.time,
        expireAt: this.time + lifeMs,
        next: this.time + 150 + i * 90,
        impact: 0,
        actionStart: -1e9,
        actionEnd: 0,
        target: -1,
        moving: false,
      });
    }
  }

  private castWukongClone(): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const cfg = WUKONG_TUNING.phanthan;
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.cooldowns.ultimate = this.time + cfg.cooldown;
    const cast = this.beginCast('clone', animDuration(WUKONG_ANIMS.clone), c.x, c.y);
    this.schedule(cfg.spawnAt, cast.token, () => this.spawnWukongClones(cfg.count, cfg.life));
  }

  private castWukongHavoc(): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const cfg = WUKONG_TUNING.dainao;
    const dur = animDuration(WUKONG_ANIMS.havoc);
    st.energy = Math.max(0, st.energy - cfg.cost);
    st.dodgeUntil = Math.max(st.dodgeUntil, this.time + dur);
    const cast = this.beginCast('havoc', dur, c.x, c.y);
    this.schedule(cfg.spawnAt, cast.token, () => this.spawnWukongClones(cfg.count, cfg.life));
    this.schedule(cfg.hitAt, cast.token, () => {
      this.events.push({ type: 'heroFx', t: this.time, fx: 'havocSlam', x: c.x + c.facing * 260, y: LANE_MID, facing: c.facing });
      for (const e of this.enemies()) {
        this.dealHeroDamage(e, cfg.mult);
        e.stunnedUntil = Math.max(e.stunnedUntil, this.time + 1200);
      }
      this.splashEnemyStructures(c.x - 160, c.x + 420, cfg.mult);
    });
  }

  // ---- Tướng 3 chiêu chủ động (Lữ Bố, Chú Cuội, Diệp Phàm, Vân Long) ----

  private castTriSkill(slot: 1 | 2 | 3): void {
    const cast: Partial<Record<HeroId, (slot: 1 | 2 | 3) => void>> = {
      lubu: (s) => this.castLubuSkill(s),
      chucuoi: (s) => this.castChucuoiSkill(s),
      diepham: (s) => this.castDiephamSkill(s),
      vanlong: (s) => this.castVanlongSkill(s),
      megumi: (s) => this.castMegumiSkill(s),
    };
    const heroId = this.cmdState!.heroId;
    const before = this.cmdState!.cast?.token;
    cast[heroId]?.(slot);
    // Trận đường thẳng: kỹ năng của tướng 3 chiêu trúng cả Trụ Hộ Thành và nhà chính địch nếu nổ gần đó
    // (Cửu Thiên Lôi Vũ của Vân Long đã tự đánh công trình nên bỏ qua).
    const now = this.cmdState?.cast;
    if (!this.lane || !now || now.token === before || (heroId === 'vanlong' && slot === 3) || heroId === 'megumi') return;
    const c = this.commander!;
    const pad = Math.max(140, c.range + 20);
    this.schedule(Math.round((now.end - now.start) * 0.45), now.token, () => {
      const minX = Math.min(now.fromX, now.toX, c.x) - pad;
      const maxX = Math.max(now.fromX, now.toX, c.x) + pad;
      this.splashEnemyStructures(minX, maxX, LANE.skillStructMult[slot - 1]);
    });
  }

  // ------------------------------------------------------------ Megumi và thức thần

  /**
   * Megumi ở Bảo vệ thành, Tử Thủ và Công thành dùng đúng bộ chiêu Vượt ải: thức thần đứng trên sân.
   * Phím 1 gọi thức thần sẵn sàng kế tiếp, phím 2 Hiệu Lệnh Bóng, phím 3 Đại Triệu Hồi (gọi Mahoraga nếu đã thu phục,
   * lấp đầy ô và hồi máu thức thần). Thanh bóng gọi ra / thu về từng con. Logic thức thần chép theo BattleSim,
   * chỉ thay khoảng cách và mục tiêu theo sân này. Người chơi nắm được Mahoraga bằng phím F như ở Vượt ải.
   * Megumi gục thì Mahoraga vẫn ở lại sân đánh tiếp (và vẫn điều khiển được), các con khác về bóng.
   */
  private castMegumiSkill(slot: 1 | 2 | 3): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const foe = this.nearest(c, this.enemies());
    if (foe) c.facing = foe.x >= c.x ? 1 : -1;
    if (slot === 1) {
      const cfg = MEGUMI_SKILLS.summon;
      const id = this.nextShiki();
      if (!id) return;
      st.cooldowns.skill1 = this.time + cfg.cooldown;
      const cast = this.beginCast('skill1', cfg.duration, c.x + c.facing * 80, c.y, {}, 1);
      this.schedule(cfg.at, cast.token, () => this.summonShikiUnit(id));
    } else if (slot === 2) {
      const cfg = MEGUMI_SKILLS.command;
      st.cooldowns.skill2 = this.time + cfg.cooldown;
      const cast = this.beginCast('skill2', cfg.duration, c.x + c.facing * 120, c.y, {}, 2);
      this.schedule(cfg.at, cast.token, () => {
        this.commandShikis();
      });
    } else {
      const cfg = MEGUMI_SKILLS.grand;
      st.energy = Math.max(0, st.energy - cfg.cost);
      st.cooldowns.ultimate = this.time + cfg.cooldown;
      const cast = this.beginCast('skill3', cfg.duration, c.x + c.facing * 120, c.y, {}, 3);
      this.schedule(cfg.at, cast.token, () => {
        this.grandSummon(c);
      });
    }
  }

  /** Hiệu Lệnh Bóng: thức thần tung ngay chiêu riêng và đánh nhanh hơn. */
  private commandShikis(side: DefenseSide = 'ally'): void {
    for (const u of this.shikiUnits(side)) {
      u.shiki!.buffUntil = this.time + MEGUMI_SKILLS.command.buffMs;
      u.shiki!.specialAt = this.time;
    }
  }

  // ---- Trấn Bóng: đứng yên kết ấn, cường hóa thức thần (cùng luật với BattleSim)

  private empowerShikis(ms: number, side: DefenseSide = 'ally'): void {
    for (const u of this.shikiUnits(side)) u.shiki!.empowerUntil = Math.max(u.shiki!.empowerUntil, this.time + ms);
  }

  private channelReadyAt = 0;

  canChannel(): { ok: boolean; reason?: string } {
    if (!this.isMegumiCommander()) return { ok: false };
    if (!this.hasCommanderSkill(MEGUMI_CHANNEL.skillId)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!this.cmdReady() || this.cmdState?.cast) return { ok: false, reason: 'Đang bận' };
    if (this.time < this.channelReadyAt) return { ok: false, reason: 'Đang hồi chiêu' };
    if (!this.shikiUnits().length) return { ok: false, reason: 'Chưa có thức thần trên sân' };
    return { ok: true };
  }

  /** Bấm Trấn Bóng: bắt đầu, hoặc ngừng nếu đang kết ấn. Đang điều khiển Mahoraga vẫn bấm được. */
  requestChannel(): boolean {
    if (this.cmdState?.cast?.kind === 'channel') {
      this.stopChannel();
      return true;
    }
    if (!this.canChannel().ok) return false;
    this.startChannel();
    return true;
  }

  private startChannel(): void {
    const c = this.commander!;
    this.channelReadyAt = this.time + MEGUMI_CHANNEL.cooldown;
    if (this.pilotShikiId === null) this.moveOrder = null;
    this.beginCast('channel', MEGUMI_CHANNEL.duration, c.x, c.y, {}, 4);
  }

  private stopChannel(): void {
    const st = this.cmdState;
    if (st?.cast?.kind !== 'channel') return;
    this.cancelToken(st.cast.token);
    st.cast = null;
    if (this.commander) this.commander.actionEnd = this.time;
  }

  /** Trạng thái nút Trấn Bóng (null khi không điều khiển Megumi). */
  channelInfo(): { active: boolean; left: number; total: number; ok: boolean } | null {
    if (!this.isMegumiCommander()) return null;
    const cast = this.cmdState?.cast;
    const active = cast?.kind === 'channel';
    return { active, left: active ? 0 : Math.max(0, this.channelReadyAt - this.time), total: MEGUMI_CHANNEL.cooldown, ok: active || this.canChannel().ok };
  }

  /** Đại Triệu Hồi: gọi Mahoraga nếu được, lấp đầy các ô, hồi máu mọi thức thần. */
  private grandSummon(from: DefenseUnit | AllyHeroUnit, side: DefenseSide = 'ally'): void {
    const r = this.shikiRoster(side);
    slotStatus(r, 'mahoraga', this.time);
    if (canSummonShiki(r, 'mahoraga', this.time).ok) this.summonShikiUnit('mahoraga', side);
    while (activeIds(r).length < r.maxActive) {
      const id = this.nextShiki(side);
      if (!id || !this.summonShikiUnit(id, side)) break;
    }
    for (const u of this.shikiUnits(side)) this.healShiki(from, u, Math.round(u.maxHp * MEGUMI_SKILLS.grand.healPct));
  }

  /** Megumi của một phe: tướng thống lĩnh hoặc Phó tướng bên ta, tướng trấn thủ bên địch. */
  private megumiBody(side: DefenseSide = 'ally'): DefenseUnit | AllyHeroUnit | undefined {
    if (side === 'enemy') return this.units.find((u) => u.guard?.heroId === 'megumi');
    return this.isMegumiCommander() ? (this.commander ?? undefined) : this.allyHeroes.find((a) => a.heroId === 'megumi');
  }

  /** Megumi đổi vai: thức thần theo chủ mới, chỉnh máu và công theo chỉ số vai mới. */
  private transferShikis(from: { atk: number; maxHp: number }, to: DefenseUnit | AllyHeroUnit): void {
    const kAtk = to.atk / Math.max(1, from.atk);
    const kHp = to.maxHp / Math.max(1, from.maxHp);
    for (const u of this.shikiUnits()) {
      const frac = u.hp / u.maxHp;
      u.shiki!.ownerId = to.id;
      u.atk = Math.round(u.atk * kAtk * 10) / 10;
      u.maxHp = Math.max(1, Math.round(u.maxHp * kHp));
      u.hp = Math.max(1, Math.round(u.maxHp * frac));
    }
  }

  private canSubSummon(kind: 'next' | 'command' | 'grand' | 'channel', side: DefenseSide = 'ally'): boolean {
    if (kind === 'next') return this.canMegumiSkill(1, side).ok;
    if (kind === 'command' || kind === 'channel') return this.canMegumiSkill(2, side).ok;
    const r = this.shikiRoster(side);
    slotStatus(r, 'mahoraga', this.time);
    return canSummonShiki(r, 'mahoraga', this.time).ok || this.canMegumiSkill(1, side).ok;
  }

  /** Megumi phó tướng hoặc trấn thủ ra chiêu: cùng luật với khi tự điều khiển, chỉ khác là máy tự bấm. */
  private subSummon(a: AllyHeroUnit | DefenseUnit, sk: AllyKitSkill, side: DefenseSide = 'ally'): void {
    if (sk.summon === 'next') {
      const id = this.nextShiki(side);
      if (id) this.summonShikiUnit(id, side);
    } else if (sk.summon === 'command') this.commandShikis(side);
    else if (sk.summon === 'channel') this.empowerShikis(MEGUMI_CHANNEL.subMs, side);
    else this.grandSummon(a, side);
    const toX = a.x + a.facing * 80;
    const queue = side === 'ally' ? this.allyQueue : this.guardQueue;
    queue.push({ type: 'assist', t: this.time, allyId: a.id, heroId: 'megumi', x: a.x, y: a.y, toX, toY: a.y, facing: a.facing, targets: [{ x: toX, y: a.y }], skillId: sk.skillId, slot: sk.slot });
  }

  /** Bộ thức thần của Megumi, giữ nguyên khi đổi tướng điều khiển rồi đổi lại. */
  private megumiRoster: ShikiRoster | null = null;

  /** Bộ thức thần của Megumi trấn thủ phe địch. */
  private foeRoster: ShikiRoster | null = null;

  private shikiRoster(side: DefenseSide = 'ally'): ShikiRoster {
    if (side === 'enemy') {
      const tier = heroTierOf(this.megumiBody('enemy')?.level ?? 1, HEROES.megumi);
      const owned = this.lane?.pvp?.shikigami ?? [DEFAULT_SHIKIGAMI];
      return (this.foeRoster ??= createRoster(Object.fromEntries(owned.map((id) => [id, true])), tier));
    }
    if (!this.megumiRoster) {
      const lv = this.megumiBody()?.level ?? 1;
      this.megumiRoster = createRoster(this.cfg.shikigami ?? { [DEFAULT_SHIKIGAMI]: true }, heroTierOf(lv, HEROES.megumi));
    }
    return this.megumiRoster;
  }

  private isMegumiCommander(): boolean {
    return this.cmdState?.heroId === 'megumi';
  }

  /** Thức thần đang đứng trên sân. */
  shikiUnits(side: DefenseSide = 'ally'): DefenseUnit[] {
    return this.units.filter((u) => u.alive && !!u.shiki && u.side === side);
  }

  private shikiUnitOf(id: ShikigamiId, side: DefenseSide = 'ally'): DefenseUnit | undefined {
    return this.units.find((u) => u.alive && u.side === side && u.shiki?.id === id);
  }

  /** Thức thần sẵn sàng kế tiếp cho phím 1 (Mahoraga để dành cho Đại Triệu Hồi hoặc bấm riêng). */
  private nextShiki(side: DefenseSide = 'ally'): ShikigamiId | null {
    const r = this.shikiRoster(side);
    for (const id of SHIKIGAMI_IDS) {
      if (id === 'mahoraga') continue;
      slotStatus(r, id, this.time);
      if (canSummonShiki(r, id, this.time).ok) return id;
    }
    return null;
  }

  private canMegumiSkill(slot: 1 | 2, side: DefenseSide = 'ally'): { ok: boolean; reason?: string } {
    if (slot === 1) {
      const r = this.shikiRoster(side);
      // Đủ ô thì phím 1 (và tự đánh) không gọi thêm, để không đẩy con đang đánh về bóng. Đổi con thì bấm ở thanh bóng.
      if (activeIds(r).length >= r.maxActive) return { ok: false, reason: 'Đã đủ thức thần trên sân' };
      if (!this.nextShiki(side)) return { ok: false, reason: activeIds(r).length ? 'Không còn thức thần sẵn sàng' : 'Thức thần đang hồi' };
    }
    if (slot === 2 && !this.shikiUnits(side).length) return { ok: false, reason: 'Chưa có thức thần trên sân' };
    return { ok: true };
  }

  private summonShikiUnit(id: ShikigamiId, side: DefenseSide = 'ally'): DefenseUnit | null {
    const c = this.megumiBody(side);
    if (!c || !c.alive || this.ended) return null;
    const r = this.shikiRoster(side);
    slotStatus(r, id, this.time);
    const res = summonShiki(r, id, this.time, (rid) => {
      const u = this.shikiUnitOf(rid, side);
      return u ? u.hp / u.maxHp : 1;
    });
    if (!res) return null;
    if (res.recalled) {
      const old = this.shikiUnitOf(res.recalled, side);
      if (old) this.vanishShiki(old);
    }
    const d = SHIKIGAMI[id];
    const tm = totalityMult(r.totality);
    const ds = MEGUMI_TUNING.defenseShiki;
    const maxHp = Math.max(1, Math.round(c.maxHp * d.hpMult * tm.hp * ds.hp));
    const n = activeIds(r).length;
    const offsets = [
      [c.facing * 80, -40],
      [c.facing * 80, 44],
      [c.facing * 130, 0],
    ];
    const [ox, oy] = offsets[(n - 1) % offsets.length];
    const u = this.add({
      side,
      kind: SHIKI_KIND,
      hero: null,
      enemyType: null,
      look: `shiki:${id}`,
      name: d.name,
      x: Math.max(FIELD.gateX - 20, Math.min(this.maxUnitX(), c.x + ox)),
      y: Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, c.y + oy)),
      hp: maxHp,
      atk: Math.round(c.atk * d.atkMult * tm.atk * ds.atk * 10) / 10,
      def: d.def + Math.round(c.level * 0.25),
      heal: 0,
      level: c.level,
      speed: d.moveSpeed * COMMANDER.speedMult,
      range: d.range,
      cooldownMs: d.attackInterval,
      windupMs: d.hitAt,
      actionMs: d.attackMs,
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    u.hp = Math.max(1, Math.round(maxHp * res.hpFrac));
    u.facing = c.facing;
    u.shiki = {
      id,
      ownerId: c.id,
      action: null,
      moveSince: this.time,
      nextAttack: this.time + 450,
      attackInterval: d.attackInterval,
      specialAt: this.time + d.specialEveryMs * 0.5,
      mReady: [0, 0, 0],
      cycle: 0,
      swings: 0,
      buffUntil: 0,
      empowerUntil: 0,
      adapt: id === 'mahoraga' ? new Map() : null,
    };
    this.beginShikiAction(u, 'shikiSpawn', 450);
    this.events.push({ type: 'shiki', t: this.time, unit: u.id, shiki: id, on: true });
    return u;
  }

  /** Thức thần rời sân mà không chết (thu về bóng, nhường ô, đổi tướng, Megumi gục). */
  private vanishShiki(u: DefenseUnit): void {
    const b = u.shiki;
    if (!u.alive || !b) return;
    if (u.id === this.pilotShikiId) this.setPilot(null);
    if (b.action) this.cancelToken(b.action.token);
    b.action = null;
    u.alive = false;
    u.deadAt = this.time;
    u.moving = false;
    u.impact = 0;
    this.events.push({ type: 'shiki', t: this.time, unit: u.id, shiki: b.id, on: false });
  }

  /** Thu một thức thần về bóng, giữ máu. */
  private recallShikiUnit(u: DefenseUnit): void {
    if (u.shiki) recallShiki(this.shikiRoster(u.side), u.shiki.id, this.time, u.hp / u.maxHp);
    this.vanishShiki(u);
  }

  private recallAllShiki(keep?: ShikigamiId, side: DefenseSide = 'ally'): void {
    for (const u of this.shikiUnits(side)) if (u.shiki?.id !== keep) this.recallShikiUnit(u);
  }

  /** Thức thần chết: hồi chiêu bắt đầu, cộng tầng Kế Thừa cho các con còn lại. */
  private onShikiDeath(u: DefenseUnit): void {
    const b = u.shiki;
    if (!b) return;
    if (u.id === this.pilotShikiId) this.setPilot(null);
    if (b.action) this.cancelToken(b.action.token);
    b.action = null;
    const r = this.shikiRoster(u.side);
    const before = totalityMult(r.totality);
    shikiDied(r, b.id, this.time);
    const after = totalityMult(r.totality);
    if (after.atk === before.atk) return;
    for (const o of this.shikiUnits(u.side)) {
      const add = Math.round((o.maxHp * after.hp) / before.hp) - o.maxHp;
      o.maxHp += add;
      o.hp += add;
      o.atk = Math.round(((o.atk * after.atk) / before.atk) * 10) / 10;
    }
    this.events.push({ type: 'totality', t: this.time, unit: b.ownerId, stacks: r.totality });
  }

  /** Bảng thức thần cho thanh bóng (null khi tướng đang điều khiển không phải Megumi). */
  shikiPanel(): { id: ShikigamiId; status: ShikiStatus; readyIn: number; hpFrac: number }[] | null {
    if (!this.isMegumiCommander()) return null;
    const r = this.shikiRoster();
    return SHIKIGAMI_IDS.map((id) => {
      const status = slotStatus(r, id, this.time);
      const u = status === 'active' ? this.shikiUnitOf(id) : undefined;
      return {
        id,
        status,
        readyIn: Math.max(0, r.slots[id].readyAt - this.time),
        hpFrac: u ? u.hp / u.maxHp : storedHpFrac(r.slots[id], this.time),
      };
    });
  }

  /** Số tầng Kế Thừa và số ô thức thần. */
  shikiInfo(): { totality: number; maxActive: number; active: number } | null {
    if (!this.isMegumiCommander()) return null;
    const r = this.shikiRoster();
    return { totality: r.totality, maxActive: r.maxActive, active: activeIds(r).length };
  }

  /** Bấm nút một thức thần: gọi ra, hoặc thu về nếu nó đang trên sân. */
  requestShiki(id: ShikigamiId): boolean {
    const c = this.commander;
    const st = this.cmdState;
    if (this.ended || !c || !st || !this.isMegumiCommander() || !c.alive || this.time < c.stunnedUntil) return false;
    const live = this.shikiUnitOf(id);
    if (live) {
      this.recallShikiUnit(live);
      return true;
    }
    const r = this.shikiRoster();
    slotStatus(r, id, this.time);
    if (!canSummonShiki(r, id, this.time).ok) return false;
    if (st.cast) {
      this.cancelToken(st.cast.token);
      st.cast = null;
    }
    const cfg = MEGUMI_SKILLS.summon;
    const cast = this.beginCast('skill1', cfg.duration, c.x + c.facing * 80, c.y, {}, 1);
    this.schedule(cfg.at, cast.token, () => this.summonShikiUnit(id));
    return true;
  }

  /** Mức giảm sát thương Thích Nghi hiện tại của một thức thần (bánh xe Mahoraga), 0 nếu không có. */
  adaptLevel(u: DefenseUnit): number {
    const a = u.shiki?.adapt;
    if (!a) return 0;
    let best = 0;
    for (const n of a.values()) best = Math.max(best, adaptReduction(n));
    return best;
  }

  private beginShikiAction(u: DefenseUnit, kind: string, duration: number, targetId = -1, hand?: 'L' | 'R'): NonNullable<ShikiBrain['action']> {
    const b = u.shiki!;
    if (b.action) this.cancelToken(b.action.token);
    const a = { kind, start: this.time, end: this.time + duration, token: ++this.tokenSeq, targetId, hand };
    b.action = a;
    u.actionStart = a.start;
    u.actionEnd = a.end;
    u.moving = false;
    return a;
  }

  private shikiFx(u: DefenseUnit, fx: ShikiFxKind, points: { x: number; y: number }[]): void {
    this.events.push({ type: 'shikiFx', t: this.time, unit: u.id, shiki: u.shiki!.id, fx, points });
  }

  private isBossUnit(e: DefenseUnit): boolean {
    return !!e.guard || (!!e.enemyType && !!ENEMY_TYPES[e.enemyType].boss);
  }

  /** Đối thủ của một thức thần: quái và quân địch, hoặc quân ta (kể cả Phó tướng) khi là thức thần phe địch. */
  private shikiFoes(u: DefenseUnit): GuardFoe[] {
    return u.side === 'enemy' ? this.guardFoes() : this.enemies();
  }

  /** Đơn vị bị thức thần khống chế được. Tướng của người chơi và tướng trấn thủ thì không, để tay điều khiển vẫn chạy. */
  private controllable(e: GuardFoe): e is DefenseUnit {
    return e.alive && 'kind' in e && !e.hero && !this.isBossUnit(e);
  }

  private sdist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    return Math.hypot(b.x - a.x, (b.y - a.y) * 1.4);
  }

  private clampFieldX(x: number): number {
    return Math.max(FIELD.gateX - 20, Math.min(this.maxUnitX(), x));
  }

  private shikiSpeed(u: DefenseUnit): number {
    return u.speed * (this.time < u.shiki!.empowerUntil ? 1 + MEGUMI_CHANNEL.move : 1);
  }

  private shikiAtk(u: DefenseUnit): number {
    return u.atk * (u.shiki && this.time < u.shiki.empowerUntil ? 1 + MEGUMI_CHANNEL.dmg : 1);
  }

  /**
   * Phần thân thức thần rộng hơn người thường (px ở sân này). Cả thức thần lẫn kẻ đánh nó cộng phần này vào tầm,
   * nên hai bên dừng lại xa hơn và hình không đè lên nhau. Đơn vị thường: 0.
   */
  private shikiPad(u: DefenseUnit): number {
    return u.shiki ? Math.max(0, SHIKIGAMI[u.shiki.id].body * DEFENSE_SHIKI_SIZE - 29) : 0;
  }

  private shikiAspd(u: DefenseUnit): number {
    let aspd = 1;
    if (this.time < u.shiki!.buffUntil) aspd += MEGUMI_SKILLS.command.aspd;
    if (this.time < u.shiki!.empowerUntil) aspd += MEGUMI_CHANNEL.aspd;
    if (u.side === 'enemy' ? this.isFoeMoonActive() : this.isMoonDomainActive()) aspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
    if (u.side === 'ally' && this.isWarDrumActive()) aspd += WAR_ORDER_TUNING.drum.aspdBonus;
    return aspd;
  }

  /** Đòn của thức thần lên một đối thủ (hiện số sát thương như đòn tướng). */
  private shikiDamage(u: DefenseUnit, tgt: GuardFoe, mult: number): number {
    if (!tgt.alive || mult <= 0) return 0;
    const dealt = this.hurtGuardFoe(tgt, this.shikiAtk(u) * mult, u);
    this.events.push({
      type: 'hit',
      t: this.time,
      attacker: u.id,
      target: tgt.id,
      damage: dealt,
      fromX: u.x,
      fromY: u.y,
      x: tgt.x,
      y: tgt.y,
      kind: SHIKI_KIND,
      hits: [{ x: tgt.x, y: tgt.y }],
    });
    return dealt;
  }

  private healShiki(from: DefenseUnit | AllyHeroUnit, o: DefenseUnit | AllyHeroUnit, amount: number): void {
    if (!o.alive || amount <= 0) return;
    if (!('kind' in o)) {
      // Megumi phó tướng không nằm trong danh sách đơn vị: báo hồi máu qua hàng đợi của Phó tướng.
      const gain = Math.min(o.maxHp - o.hp, Math.round(amount));
      if (gain <= 0) return;
      o.hp += gain;
      this.allyQueue.push({ type: 'heal', t: this.time, x: o.x, y: o.y, amount: gain });
      return;
    }
    if (o === this.commander) {
      this.healCommander(amount);
      return;
    }
    const real = Math.min(o.maxHp - o.hp, Math.round(amount));
    if (real <= 0) return;
    o.hp += real;
    this.events.push({ type: 'heal', t: this.time, unit: from.id, target: o.id, amount: real, fromX: from.x, fromY: from.y, x: o.x, y: o.y });
  }

  private cleanseUnit(o: DefenseUnit | AllyHeroUnit): void {
    if (!('kind' in o)) return;
    o.stunnedUntil = Math.min(o.stunnedUntil, this.time);
    o.slowedUntil = Math.min(o.slowedUntil, this.time);
    o.burnUntil = Math.min(o.burnUntil, this.time);
    if (o.rootedUntil !== undefined) o.rootedUntil = Math.min(o.rootedUntil, this.time);
    if (o.bleedUntil !== undefined) o.bleedUntil = Math.min(o.bleedUntil, this.time);
  }

  /** Mỗi bước: máu chảy (Ngọc Khuyển), hồi máu Mahoraga và bộ não từng thức thần. */
  private tickShiki(dt: number): void {
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.bleedUntil !== undefined && u.bleedUntil > this.time && this.time >= (u.bleedNext ?? 0)) {
        u.bleedNext = this.time + 500;
        const src = this.unit(u.bleedBy ?? -1);
        if (src && src.alive) this.shikiDamage(src, u, MEGUMI_TUNING.bleed.pctAtkPerSec * 0.5);
        if (!u.alive) continue;
      }
      if (!u.shiki) continue;
      // Hồi máu cố định của Mahoraga theo tỉ lệ máu tướng ở sân này (tướng thống lĩnh có COMMANDER.hpMult máu so với Đấu trường).
      const regen = healFactor(u, this.time, true);
      if (this.time < u.shiki.empowerUntil) u.hp = Math.min(u.maxHp, u.hp + (u.maxHp * MEGUMI_CHANNEL.regenPerSec * dt * regen) / 1000);
      if (u.shiki.id === 'mahoraga' && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + mahoragaRegen(dt) * COMMANDER.hpMult * regen);
      const was = u.moving;
      u.moving = false;
      this.shikiAct(u, dt);
      if (u.moving && !was) u.shiki.moveSince = this.time;
    }
  }

  /** Quái thức thần được đuổi: theo giới hạn đuổi của tướng (Bảo vệ thành), quanh Megumi (Công thành) hoặc trước tường. */
  private shikiTarget(u: DefenseUnit, owner: DefenseUnit | AllyHeroUnit | undefined): GuardFoe | null {
    let pool = this.shikiFoes(u);
    if (this.mode === 'siege') {
      const wall = this.siegeWallX();
      pool = pool.filter((e) => e.x <= wall + u.range);
    } else if (this.lane) {
      const ox = owner?.alive ? owner.x : u.x;
      pool = pool.filter((e) => Math.abs(e.x - ox) <= 520 || this.sdist(u, e) <= u.range + 60);
    } else {
      const limit = this.commanderReachX() + 180;
      pool = pool.filter((e) => e.x <= limit);
    }
    return this.nearest(u, pool) ?? null;
  }

  /** Công trình địch thức thần đánh khi hết quái và Megumi đã tới gần (Công thành, Công Thành Chiến). */
  private shikiStructure(u: DefenseUnit, owner: DefenseUnit | AllyHeroUnit | undefined): { id: number; x: number; inReach: boolean } | null {
    if (u.side === 'enemy') return null;
    const ox = owner?.alive ? owner.x : u.x;
    if (this.lane) {
      const s = this.laneStructure();
      if (!s || s.x - ox > 420) return null;
      return { ...s, inReach: !!this.laneStructureInReach(u.x, u.range) };
    }
    if (this.mode === 'siege') {
      const id = this.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
      const x = this.bastion?.alive ? this.bastion.x : SIEGE_FIELD.enemyGateX;
      if (x - ox > 420) return null;
      return { id, x, inReach: x - u.x <= u.range + 14 };
    }
    return null;
  }

  /** Bộ não một thức thần. */
  private shikiAct(u: DefenseUnit, dt: number): void {
    const b = u.shiki!;
    if (b.action && this.time >= b.action.end) b.action = null;
    if (b.action || this.time < u.stunnedUntil) return;
    if (u.id === this.pilotShikiId) {
      this.pilotShikiAct(u, dt);
      return;
    }
    const owner = this.megumiBody(u.side);
    const d = SHIKIGAMI[b.id];
    if (b.id === 'roundDeer') {
      this.deerAct(u, owner, dt);
      return;
    }
    const target = this.shikiTarget(u, owner);
    if (!target) {
      const s = this.shikiStructure(u, owner);
      if (s) {
        u.facing = s.x >= u.x ? 1 : -1;
        if (!s.inReach) {
          this.stepToward(u, s.x - Math.min(u.range * 0.8, u.range - 8), u.y, this.shikiSpeed(u), dt);
          return;
        }
        if (this.time < b.nextAttack) return;
        const mahoraga = b.id === 'mahoraga';
        const step = b.swings++ % 2;
        const a = this.beginShikiAction(u, mahoraga ? 'shikiPunch' : 'shikiAttack', d.attackMs, -1, mahoraga ? (step ? 'L' : 'R') : undefined);
        b.nextAttack = this.time + b.attackInterval / this.shikiAspd(u);
        this.schedule(d.hitAt, a.token, () => {
          if (u.alive) this.damageEnemyStructure(s.id, this.shikiAtk(u), u);
        });
        return;
      }
      if (owner && owner.alive && this.sdist(u, owner) > 140) this.stepToward(u, owner.x + owner.facing * 60, owner.y, this.shikiSpeed(u), dt);
      return;
    }
    if (this.time >= b.specialAt && this.shikiSpecial(u, target)) {
      b.specialAt = this.time + d.specialEveryMs;
      return;
    }
    if (this.sdist(u, target) > u.range + this.shikiPad(u) - 4) {
      const side = Math.sign(u.x - target.x) || -1;
      this.stepToward(u, target.x + side * (Math.min(u.range * 0.8, u.range - 8) + this.shikiPad(u)), target.y, this.shikiSpeed(u), dt);
      return;
    }
    if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
    if (this.time < b.nextAttack) return;
    if (b.id === 'mahoraga') this.mahoragaPunch(u, target);
    else this.shikiAttack(u, target);
  }

  private shikiAttack(u: DefenseUnit, target: GuardFoe): void {
    const b = u.shiki!;
    const d = SHIKIGAMI[b.id];
    const a = this.beginShikiAction(u, 'shikiAttack', d.attackMs, target.id);
    b.nextAttack = this.time + b.attackInterval / this.shikiAspd(u);
    this.schedule(d.hitAt, a.token, () => {
      if (!u.alive || !target.alive) return;
      switch (b.id) {
        case 'divineDogs':
          this.shikiDamage(u, target, 1);
          if (target.alive && 'kind' in target) {
            target.bleedUntil = this.time + MEGUMI_TUNING.bleed.durationMs;
            target.bleedBy = u.id;
            if ((target.bleedNext ?? 0) < this.time) target.bleedNext = this.time + 500;
          }
          break;
        case 'nue':
          this.chainLightning(u, target, 1, 0);
          break;
        case 'maxElephant': {
          const r = MEGUMI_TUNING.elephant.slamRadius;
          this.shikiFx(u, 'stomp', [{ x: target.x, y: target.y }]);
          for (const e of this.shikiFoes(u)) if (Math.hypot(e.x - target.x, (e.y - target.y) * 1.6) <= r) this.shikiDamage(u, e, 1);
          break;
        }
        default:
          this.shikiDamage(u, target, 1);
      }
    });
  }

  /** Sét lan của Nue: trúng mục tiêu rồi nhảy sang quái gần nhất chưa trúng. */
  private chainLightning(u: DefenseUnit, first: GuardFoe, mult: number, stunMs: number): void {
    const cfg = MEGUMI_TUNING.chain;
    const hit = new Set<number>();
    const pts = [{ x: u.x, y: u.y - 120 }];
    let cur: GuardFoe | undefined = first;
    let m = mult;
    for (let k = 0; k <= cfg.jumps && cur; k++) {
      hit.add(cur.id);
      pts.push({ x: cur.x, y: cur.y - 60 });
      this.shikiDamage(u, cur, m);
      if (stunMs > 0 && this.controllable(cur)) cur.stunnedUntil = Math.max(cur.stunnedUntil, this.time + stunMs);
      m *= cfg.falloff;
      const from: GuardFoe = cur;
      cur = this.shikiFoes(u)
        .filter((e) => !hit.has(e.id) && this.sdist(from, e) <= cfg.radius)
        .sort((a, b) => this.sdist(from, a) - this.sdist(from, b))[0];
    }
    this.shikiFx(u, 'chain', pts);
  }

  /** Chiêu riêng tự tung khi hồi xong. Trả về false nếu chưa có lý do dùng (giữ lại). */
  private shikiSpecial(u: DefenseUnit, target: GuardFoe): boolean {
    const b = u.shiki!;
    const dist = this.sdist(u, target);
    const face = () => {
      if (Math.abs(target.x - u.x) > 1) u.facing = target.x >= u.x ? 1 : -1;
    };
    if (b.id === 'divineDogs') {
      const a = this.beginShikiAction(u, 'shikiSpecial', 700);
      this.schedule(350, a.token, () => {
        this.shikiFx(u, 'howl', [{ x: u.x, y: u.y }]);
        for (const o of this.shikiUnits(u.side)) o.shiki!.buffUntil = Math.max(o.shiki!.buffUntil, this.time + 4000);
      });
      return true;
    }
    if (b.id === 'toad') {
      if (dist > 340) return false;
      const t = MEGUMI_TUNING.toadPull;
      face();
      const a = this.beginShikiAction(u, 'shikiSpecial', 760, target.id);
      this.schedule(300, a.token, () => {
        if (!target.alive) return;
        this.shikiFx(u, 'tongue', [{ x: u.x + u.facing * 30, y: u.y - 50 }, { x: target.x, y: target.y - 50 }]);
        this.shikiDamage(u, target, 1.2);
        if (!target.alive) return;
        if (this.controllable(target)) {
          const side = Math.sign(target.x - u.x) || u.facing;
          const gap = Math.max(70, Math.abs(target.x - u.x) - t.distance);
          target.x = this.clampFieldX(u.x + side * gap);
        }
        if ('kind' in target && !target.hero) target.rootedUntil = Math.max(target.rootedUntil ?? 0, this.time + t.rootMs);
      });
      this.schedule(620, a.token, () => {
        this.shikiFx(u, 'wave', [{ x: u.x, y: u.y }]);
        for (const e of this.shikiFoes(u)) {
          if (this.sdist(u, e) > t.waveRadius) continue;
          this.shikiDamage(u, e, 0.8);
          if (this.controllable(e)) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + t.stunMs);
        }
      });
      return true;
    }
    if (b.id === 'nue') {
      if (dist > 420) return false;
      face();
      const a = this.beginShikiAction(u, 'shikiSpecial', 720, target.id);
      this.schedule(380, a.token, () => {
        if (target.alive) this.chainLightning(u, target, 1.8, MEGUMI_TUNING.chain.stunMs);
      });
      return true;
    }
    if (b.id === 'maxElephant') {
      if (dist > 380) return false;
      const t = MEGUMI_TUNING.elephant;
      face();
      const dir = u.facing;
      const a = this.beginShikiAction(u, 'shikiSpecial', 1000, target.id);
      this.schedule(500, a.token, () => {
        this.shikiFx(u, 'water', [{ x: u.x + dir * 60, y: u.y - 60 }, { x: u.x + dir * 380, y: u.y - 60 }]);
        for (const e of this.shikiFoes(u)) {
          const fwd = (e.x - u.x) * dir;
          if (fwd < -10 || fwd > 380 || Math.abs(e.y - u.y) > 70) continue;
          this.shikiDamage(u, e, t.waveMult);
          if (this.controllable(e)) e.x = this.clampFieldX(e.x + dir * t.knockback);
        }
      });
      return true;
    }
    if (b.id === 'mahoraga') return this.mahoragaSkill(u, target);
    return false;
  }

  /** Viên Lộc: đứng sau, hồi máu và giải hiệu ứng xấu cho Megumi và thức thần yếu nhất; sóng hồi máu khi hồi xong. */
  private deerAct(u: DefenseUnit, owner: DefenseUnit | AllyHeroUnit | undefined, dt: number): void {
    const b = u.shiki!;
    const t = MEGUMI_TUNING.deer;
    const d = SHIKIGAMI.roundDeer;
    const team = [...(owner && owner.alive ? [owner] : []), ...this.shikiUnits(u.side)];
    const hurt = team.filter((o) => o.hp < o.maxHp * 0.95).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
    const base = owner ? owner.maxHp : u.maxHp;
    if (this.time >= b.specialAt && team.filter((o) => o.hp < o.maxHp * 0.8).length >= 2) {
      b.specialAt = this.time + d.specialEveryMs;
      const a = this.beginShikiAction(u, 'shikiSpecial', 900);
      this.schedule(450, a.token, () => {
        this.shikiFx(u, 'heal', [{ x: u.x, y: u.y }]);
        for (const o of team) {
          if (!o.alive || this.sdist(u, o) > t.waveRadius * 2) continue;
          this.healShiki(u, o, Math.round(o.maxHp * t.waveHealPct));
          this.cleanseUnit(o);
        }
      });
      return;
    }
    if (hurt) {
      if (this.sdist(u, hurt) > u.range) {
        this.stepToward(u, hurt.x - (hurt.facing || 1) * Math.min(u.range * 0.6, 160), hurt.y, this.shikiSpeed(u), dt);
        return;
      }
      if (Math.abs(hurt.x - u.x) > 2) u.facing = hurt.x >= u.x ? 1 : -1;
      if (this.time < b.nextAttack) return;
      const a = this.beginShikiAction(u, 'shikiAttack', d.attackMs, hurt.id);
      b.nextAttack = this.time + b.attackInterval / this.shikiAspd(u);
      this.schedule(d.hitAt, a.token, () => {
        if (!hurt.alive) return;
        this.healShiki(u, hurt, Math.round(base * t.healPctOfMegumi));
        this.cleanseUnit(hurt);
        this.shikiFx(u, 'heal', [{ x: hurt.x, y: hurt.y }]);
      });
      return;
    }
    // Không ai cần hồi: đứng sau lưng Megumi.
    if (owner && owner.alive) {
      const gx = owner.x - owner.facing * 90;
      if (Math.hypot(gx - u.x, owner.y - u.y) > 30) this.stepToward(u, gx, owner.y, this.shikiSpeed(u), dt);
    }
  }

  /** Mahoraga đấm chuỗi 3 đòn: tay phải, tay trái, rồi đấm liên hoàn luân phiên hai tay. */
  private mahoragaPunch(u: DefenseUnit, target: GuardFoe): void {
    const b = u.shiki!;
    const d = SHIKIGAMI.mahoraga;
    const cfg = MEGUMI_TUNING.mahoragaCombo;
    const step = b.swings % 3;
    b.swings++;
    if (step < 2) {
      const a = this.beginShikiAction(u, 'shikiPunch', d.attackMs, target.id, step === 0 ? 'R' : 'L');
      b.nextAttack = this.time + b.attackInterval / this.shikiAspd(u);
      this.schedule(d.hitAt, a.token, () => {
        if (u.alive && target.alive) this.shikiDamage(u, target, cfg.punchMult);
      });
      return;
    }
    const dur = MAHORAGA_FLURRY_MS;
    const a = this.beginShikiAction(u, 'shikiFlurry', dur, target.id);
    b.nextAttack = this.time + dur + b.attackInterval / this.shikiAspd(u);
    for (const hit of MAHORAGA_FLURRY) {
      this.schedule(hit.at, a.token, () => {
        if (u.alive && target.alive) this.shikiDamage(u, target, cfg.flurryMult);
      });
    }
  }

  /** Mahoraga tự đánh: thử lần lượt lao húc, dậm đất, đấm phán xét; chiêu nào hồi xong và hợp khoảng cách thì dùng. */
  private mahoragaSkill(u: DefenseUnit, target: GuardFoe): boolean {
    const b = u.shiki!;
    const c = MAHORAGA_SKILLS;
    const dist = this.sdist(u, target);
    for (let k = 0; k < 3; k++) {
      const slot = (((b.cycle + k) % 3) + 1) as 1 | 2 | 3;
      if (this.time < b.mReady[slot - 1]) continue;
      const fits = slot === 1 ? dist >= 120 && dist <= c.rush.maxDist : slot === 2 ? dist <= c.slam.radius + 10 : dist <= u.range + 30;
      if (!fits) continue;
      this.castMahoraga(u, slot, target);
      b.cycle = slot % 3;
      return true;
    }
    return false;
  }

  private castMahoraga(u: DefenseUnit, slot: 1 | 2 | 3, target: GuardFoe | null): void {
    const b = u.shiki!;
    const c = MAHORAGA_SKILLS;
    if (slot === 1) {
      const t = c.rush;
      b.mReady[0] = this.time + t.cooldown;
      const side = (target ? Math.sign(target.x - u.x) : 0) || u.facing;
      u.facing = side >= 0 ? 1 : -1;
      const a = this.beginShikiAction(u, 'mahoRush', 760, target?.id ?? -1);
      const fromX = u.x;
      const fromY = u.y;
      let toX = u.x;
      let toY = u.y;
      // Gồng thấp người (0..300 ms), lao đi trong 160 ms (8 bước), húc trúng ở 460 ms.
      this.schedule(300, a.token, () => {
        toX = this.clampFieldX(target?.alive ? target.x - side * (70 + this.shikiPad(u)) : u.x + side * t.freeDist);
        toY = target?.alive ? target.y : u.y;
        this.shikiFx(u, 'rush', [{ x: fromX, y: fromY }, { x: toX, y: toY }]);
      });
      for (let i = 1; i <= 8; i++) {
        this.schedule(300 + i * 20, a.token, () => {
          u.x = fromX + (toX - fromX) * (i / 8);
          u.y = fromY + (toY - fromY) * (i / 8);
        });
      }
      this.schedule(460, a.token, () => {
        const goal = target?.alive && this.sdist(u, target) < 160 ? target : null;
        const hits = goal ? [goal] : this.shikiFoes(u).filter((e) => Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) <= 100);
        for (const e of hits) {
          this.shikiDamage(u, e, t.mult);
          if (this.controllable(e)) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + t.stunMs);
        }
      });
    } else if (slot === 2) {
      const t = c.slam;
      b.mReady[1] = this.time + t.cooldown;
      if (target && Math.abs(target.x - u.x) > 1) u.facing = target.x >= u.x ? 1 : -1;
      const a = this.beginShikiAction(u, 'mahoSlam', 960, target?.id ?? -1);
      this.schedule(560, a.token, () => {
        this.shikiFx(u, 'slam', [{ x: u.x + u.facing * 50, y: u.y }]);
        for (const e of this.shikiFoes(u)) {
          if (Math.hypot(e.x - u.x, (e.y - u.y) * 1.6) > t.radius) continue;
          this.shikiDamage(u, e, t.mult);
          if (this.controllable(e)) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + t.stunMs);
        }
      });
    } else {
      const t = c.judgement;
      b.mReady[2] = this.time + t.cooldown;
      if (target && Math.abs(target.x - u.x) > 1) u.facing = target.x >= u.x ? 1 : -1;
      const a = this.beginShikiAction(u, 'mahoJudge', 1150, target?.id ?? -1);
      this.shikiFx(u, 'charge', [{ x: u.x, y: u.y }]);
      this.schedule(720, a.token, () => {
        if (!target?.alive) {
          this.shikiFx(u, 'judgement', [{ x: u.x + u.facing * 80, y: u.y }]);
          return;
        }
        this.shikiFx(u, 'judgement', [{ x: target.x, y: target.y }]);
        this.shikiDamage(u, target, t.mult);
      });
    }
  }

  // ---- Người chơi điều khiển Mahoraga (giống Vượt ải)

  /** Mahoraga đang được người chơi điều khiển (mã đơn vị); null khi đang điều khiển Megumi. */
  private pilotShikiId: number | null = null;
  private pilotPending: 1 | 2 | 3 | null = null;
  private pilotMoveOrder: { x: number; y: number } | null = null;
  private pilotHoldUntil = 0;

  private playerMahoraga(): DefenseUnit | undefined {
    if (!this.isMegumiCommander()) return undefined;
    return this.shikiUnitOf('mahoraga');
  }

  /** Đơn vị người chơi đang trực tiếp điều khiển nếu không phải tướng (Mahoraga), để camera và vòng chọn bám theo. */
  pilotUnit(): DefenseUnit | null {
    if (this.pilotShikiId === null) return null;
    const u = this.unit(this.pilotShikiId);
    return u && u.alive ? u : null;
  }

  get pilotingShiki(): boolean {
    return this.pilotShikiId !== null;
  }

  /** Có Mahoraga của Megumi trên sân để nắm quyền điều khiển. */
  canPilotMahoraga(): boolean {
    return !this.ended && !!this.playerMahoraga();
  }

  /** Chuyển sang điều khiển Mahoraga, gọi lại để về Megumi. */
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

  private setPilot(m: DefenseUnit | null): void {
    const was = this.pilotShikiId;
    this.pilotShikiId = m ? m.id : null;
    this.pilotPending = null;
    this.pilotMoveOrder = null;
    this.pilotHoldUntil = 0;
    this.moveOrder = null;
    this.holdUntil = 0;
    // Công thành: nắm Mahoraga thì Megumi đứng giữ chỗ hiện tại và tự đánh.
    if (m && this.lane) this.setCommanderMove(0, 0);
    if (was !== this.pilotShikiId) this.events.push({ type: 'pilot', t: this.time, unit: m?.id ?? was ?? 0, on: !!m });
  }

  canMahoragaSkill(slot: 1 | 2 | 3): { ok: boolean; reason?: string } {
    const u = this.pilotUnit();
    if (!u || !u.shiki) return { ok: false, reason: 'Chưa điều khiển Mahoraga' };
    if (this.time < u.stunnedUntil) return { ok: false, reason: 'Đang bị choáng' };
    if (this.time < u.shiki.mReady[slot - 1]) return { ok: false, reason: 'Đang hồi chiêu' };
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
    if (!u || !u.shiki) return null;
    const c = MAHORAGA_SKILLS;
    const totals = [c.rush.cooldown, c.slam.cooldown, c.judgement.cooldown];
    const ready = u.shiki.mReady;
    return {
      hp: u.hp,
      maxHp: u.maxHp,
      adapt: this.adaptLevel(u),
      skills: ([1, 2, 3] as const).map((slot) => ({
        slot,
        left: Math.max(0, ready[slot - 1] - this.time),
        total: totals[slot - 1],
        ok: this.canMahoragaSkill(slot).ok,
      })),
    };
  }

  /** Mahoraga theo tay người chơi: di chuyển bằng phím hoặc chạm sân, tự đấm khi đứng yên cạnh địch. */
  private pilotShikiAct(u: DefenseUnit, dt: number): void {
    const b = u.shiki!;
    if (this.pilotPending) {
      const slot = this.pilotPending;
      this.pilotPending = null;
      if (this.time >= b.mReady[slot - 1]) {
        this.castMahoraga(u, slot, this.pilotTarget(u));
        return;
      }
    }
    const rooted = u.rootedUntil !== undefined && this.time < u.rootedUntil;
    const hasVec = Math.hypot(this.moveVec.x, this.moveVec.y) > 0.05;
    const sp = this.shikiSpeed(u) * 1.12 * (this.isWarDrumActive() ? 1 + WAR_ORDER_TUNING.drum.moveBonus : 1);
    if (hasVec && !rooted) {
      const len = Math.hypot(this.moveVec.x, this.moveVec.y) || 1;
      u.x = this.clampFieldX(u.x + (this.moveVec.x / len) * sp * dt);
      u.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, u.y + (this.moveVec.y / len) * sp * dt));
      if (Math.abs(this.moveVec.x) > 0.08) u.facing = this.moveVec.x >= 0 ? 1 : -1;
      u.moving = true;
      this.pilotHoldUntil = this.time + 1500;
      return;
    }
    if (this.pilotMoveOrder && !rooted) {
      const dx = this.pilotMoveOrder.x - u.x;
      const dy = this.pilotMoveOrder.y - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        const r = Math.min(1, (sp * dt) / dist);
        u.x += dx * r;
        u.y += dy * r;
        if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
        u.moving = true;
        this.pilotHoldUntil = this.time + 1500;
        return;
      }
      this.pilotMoveOrder = null;
      this.pilotHoldUntil = this.time + 1500;
    }
    const target = this.pilotTarget(u);
    if (this.autoSkill && target && this.time >= b.specialAt && this.mahoragaSkill(u, target)) {
      b.specialAt = this.time + SHIKIGAMI.mahoraga.specialEveryMs;
      return;
    }
    if (!target) return;
    if (this.sdist(u, target) > u.range + this.shikiPad(u) - 4) {
      // Vừa tự đi tới chỗ khác thì đứng yên chờ, hết lúc đó mới tự lao vào địch gần nhất (giống tướng).
      if (rooted || (this.time < this.pilotHoldUntil && this.focusTargetId === null)) return;
      const side = Math.sign(u.x - target.x) || -1;
      this.stepToward(u, target.x + side * (Math.min(u.range * 0.8, u.range - 8) + this.shikiPad(u)), target.y, this.shikiSpeed(u) * 1.12, dt);
      return;
    }
    if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
    if (this.time >= b.nextAttack) this.mahoragaPunch(u, target);
  }

  /** Mục tiêu của Mahoraga đang điều khiển: địch người chơi chạm chọn, không thì địch gần nhất. */
  private pilotTarget(u: DefenseUnit): DefenseUnit | null {
    if (this.focusTargetId !== null && this.focusTargetId >= 0) {
      const f = this.unit(this.focusTargetId);
      if (f && f.alive && f.side === 'enemy') return f;
    }
    return this.nearest(u, this.enemies()) ?? null;
  }

  private castLubuSkill(slot: 1 | 2 | 3): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const foe = this.nearest(c, this.enemies());
    if (foe) c.facing = foe.x >= c.x ? 1 : -1;
    const limit = this.commanderReachX() + 140;

    if (slot === 1) {
      const cfg = LUBU_TUNING.xichtho;
      st.cooldowns.skill1 = this.time + cfg.cooldown;
      const toX = Math.max(FIELD.gateX + 20, Math.min(limit, c.x + c.facing * cfg.dashDist));
      const cast = this.beginCast('skill1', cfg.duration, toX, c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
      this.schedule(cfg.hitAt, cast.token, () => {
        const minX = Math.min(cast.fromX, cast.toX) - 36;
        const maxX = Math.max(cast.fromX, cast.toX) + 56;
        let hitAny = false;
        for (const e of this.enemies()) {
          if (e.x >= minX && e.x <= maxX && Math.abs(e.y - c.y) <= cfg.corridorHalfY + 24) {
            this.dealHeroDamage(e, cfg.mult);
            e.x = Math.min(this.maxUnitX(), e.x + c.facing * cfg.knockbackPx);
            hitAny = true;
          }
        }
        if (hitAny) this.gainEnergy(cfg.energyGain);
      });
    } else if (slot === 2) {
      const cfg = LUBU_TUNING.bavuong;
      st.cooldowns.skill2 = this.time + cfg.cooldown;
      const endX = c.x + c.facing * cfg.waveRange;
      const cast = this.beginCast('skill2', cfg.duration, endX, c.y, {}, 2);
      // Giữ Lữ Bố đứng trụ tại chỗ khi vung kích
      cast.toX = c.x;
      this.schedule(cfg.hitAt, cast.token, () => {
        let hitAny = false;
        for (const e of this.enemies()) {
          const forward = (e.x - c.x) * c.facing;
          if (forward >= -24 && forward <= cfg.waveRange && Math.abs(e.y - c.y) <= cfg.waveHalfY + 24) {
            this.dealHeroDamage(e, cfg.mult);
            e.burnUntil = this.time + cfg.burnDuration;
            e.burnTickAt = this.time + cfg.burnTickMs;
            e.burnDmg = Math.max(1, Math.round(this.commanderAtk() * cfg.burnMultPerTick));
            hitAny = true;
          }
        }
        if (hitAny) this.gainEnergy(cfg.energyGain);
      });
    } else {
      const cfg = LUBU_TUNING.mathan;
      st.energy = Math.max(0, st.energy - cfg.cost);
      st.cooldowns.ultimate = this.time + cfg.cooldown;
      st.dodgeUntil = Math.max(st.dodgeUntil, this.time + cfg.slamAt + 80);
      const tgt = foe ?? this.enemies()[0];
      const toX = tgt ? Math.max(FIELD.gateX + 30, Math.min(limit, c.x + Math.sign(tgt.x - c.x) * Math.min(cfg.maxLeapDist, Math.abs(tgt.x - c.x)))) : c.x;
      const toY = tgt ? Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, tgt.y)) : c.y;
      const cast = this.beginCast('skill3', cfg.duration, toX, toY, { dashStart: cfg.chargeEnd, dashEnd: cfg.slamAt }, 3);
      this.schedule(cfg.slamAt, cast.token, () => {
        for (const e of this.enemies()) {
          if (Math.hypot(e.x - toX, (e.y - toY) * 1.25) <= cfg.radius) {
            this.dealHeroDamage(e, cfg.mult);
            e.stunnedUntil = Math.max(e.stunnedUntil, this.time + cfg.stunMs);
          }
        }
        this.splashEnemyStructures(toX - cfg.radius, toX + cfg.radius, cfg.mult);
      });
    }
  }

  private castChucuoiSkill(slot: 1 | 2 | 3): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const foe = this.nearest(c, this.enemies());
    if (foe) c.facing = foe.x >= c.x ? 1 : -1;
    const limit = this.commanderReachX() + 140;

    if (slot === 1) {
      const cfg = CHUCUOI_TUNING.nguyetanh;
      st.cooldowns.skill1 = this.time + cfg.cooldown;
      st.hasteUntil = this.time + cfg.hasteMs;
      st.empoweredUntil = this.time + cfg.duration + cfg.empoweredMs;
      const toX = Math.max(FIELD.gateX + 20, Math.min(limit, c.x + c.facing * cfg.dashDist));
      const cast = this.beginCast('skill1', cfg.duration, toX, c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
      this.schedule(cfg.hitAt, cast.token, () => {
        const minX = Math.min(cast.fromX, cast.toX) - 36;
        const maxX = Math.max(cast.fromX, cast.toX) + 54;
        let hitAny = false;
        for (const e of this.enemies()) {
          if (e.x >= minX && e.x <= maxX && Math.abs(e.y - c.y) <= cfg.corridorHalfY + 24) {
            this.dealHeroDamage(e, cfg.mult);
            hitAny = true;
          }
        }
        if (hitAny) this.gainEnergy(cfg.energyGain);
      });
    } else if (slot === 2) {
      const cfg = CHUCUOI_TUNING.tramcanhda;
      st.cooldowns.skill2 = this.time + cfg.cooldown;
      const cast = this.beginCast('skill2', cfg.duration, c.x + c.facing * cfg.fanRange, c.y, {}, 2);
      cast.toX = c.x;
      this.schedule(cfg.hitAt, cast.token, () => {
        let hitAny = false;
        for (const e of this.enemies()) {
          const forward = (e.x - c.x) * c.facing;
          if (forward < -20 || forward > cfg.fanRange) continue;
          const u = Math.max(0, forward / cfg.fanRange);
          const halfY = cfg.fanNearHalfY + (cfg.fanFarHalfY - cfg.fanNearHalfY) * u + 20;
          if (Math.abs(e.y - c.y) <= halfY) {
            this.dealHeroDamage(e, cfg.mult);
            e.slowedUntil = Math.max(e.slowedUntil, this.time + cfg.slowMs);
            hitAny = true;
          }
        }
        if (hitAny) this.gainEnergy(cfg.energyGain);
      });
    } else {
      const cfg = CHUCUOI_TUNING.caydalentrang;
      st.energy = Math.max(0, st.energy - cfg.cost);
      st.cooldowns.ultimate = this.time + cfg.cooldown;
      st.dodgeUntil = Math.max(st.dodgeUntil, this.time + cfg.castDuration);
      const cast = this.beginCast('skill3', cfg.castDuration, c.x, c.y, {}, 3);
      this.schedule(cfg.ascendStartAt, cast.token, () => {
        st.moonDomainUntil = this.time + cfg.domainDuration;
        st.moonTickAt = this.time + cfg.tickEveryMs;
        this.events.push({ type: 'heroFx', t: this.time, fx: 'moonDomain', x: c.x, y: c.y, on: true });
        for (const e of this.enemies()) {
          if (Math.abs(e.x - c.x) <= 520) {
            this.dealHeroDamage(e, cfg.openBurstMult);
            e.slowedUntil = Math.max(e.slowedUntil, this.time + cfg.domainDuration);
          }
        }
      });
    }
  }

  private castDiephamSkill(slot: 1 | 2 | 3): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const foe = this.nearest(c, this.enemies());
    if (foe) c.facing = foe.x >= c.x ? 1 : -1;
    const limit = this.commanderReachX() + 150;

    if (slot === 3) {
      const cfg = DIEPHAM_TUNING.hienhoa;
      st.cooldowns.ultimate = this.time + cfg.cooldown;
      if (st.saint) {
        const cast = this.beginCast('saint3', cfg.revertDuration, c.x, c.y, {}, 3);
        this.schedule(cfg.revertDuration - 40, cast.token, () => {
          st.saint = false;
          this.events.push({ type: 'heroFx', t: this.time, fx: 'saint', x: c.x, y: c.y, on: false });
        });
        return;
      }
      st.dodgeUntil = Math.max(st.dodgeUntil, this.time + cfg.castDuration);
      const cast = this.beginCast('skill3', cfg.castDuration, c.x, c.y, {}, 3);
      this.schedule(cfg.burstAt, cast.token, () => {
        st.saint = true;
        this.events.push({ type: 'heroFx', t: this.time, fx: 'saint', x: c.x, y: c.y, on: true });
        for (const e of this.enemies()) {
          if (Math.hypot(e.x - c.x, (e.y - c.y) * 1.3) <= cfg.burstRadius) {
            this.dealHeroDamage(e, cfg.burstMult);
            e.x = Math.min(this.maxUnitX(), e.x + c.facing * cfg.knockbackPx);
          }
        }
      });
      return;
    }

    if (st.saint && slot === 1) {
      const cfg = DIEPHAM_TUNING.thanhhu;
      st.cooldowns.skill1 = this.time + cfg.cooldown;
      st.dashRecastUntil = 0;
      st.dodgeUntil = Math.max(st.dodgeUntil, this.time + cfg.landAt + 60);
      // Tìm cụm đông quái nhất trong tầm nhảy
      const candidates = this.enemies().filter((e) => Math.abs(e.x - c.x) <= cfg.reach && e.x <= limit);
      let best = foe;
      let bestScore = -1;
      for (const cand of candidates) {
        const cnt = candidates.filter((o) => Math.hypot(o.x - cand.x, o.y - cand.y) <= cfg.clusterRadius).length;
        if (cnt > bestScore) {
          bestScore = cnt;
          best = cand;
        }
      }
      const toX = best ? Math.max(FIELD.gateX + 30, Math.min(limit, best.x)) : c.x;
      const toY = best ? Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, best.y)) : c.y;
      const cast = this.beginCast('saint1', cfg.duration, toX, toY, { dashStart: cfg.jumpAt, dashEnd: cfg.landAt }, 1);
      this.schedule(cfg.landAt, cast.token, () => {
        this.events.push({ type: 'heroFx', t: this.time, fx: 'crater', x: toX, y: toY, facing: c.facing });
        for (const e of this.enemies()) {
          if (Math.hypot(e.x - toX, (e.y - toY) * 1.25) <= cfg.radius) {
            this.dealHeroDamage(e, cfg.mult);
            e.stunnedUntil = Math.max(e.stunnedUntil, this.time + cfg.stunMs);
          }
        }
      });
      return;
    }

    if (st.saint && slot === 2) {
      const cfg = DIEPHAM_TUNING.quyenlam;
      st.cooldowns.skill2 = this.time + cfg.cooldown;
      const totalDur = cfg.firstImpact + (cfg.fists - 1) * cfg.interval + 180;
      const cast = this.beginCast('saint2', totalDur, c.x, c.y, {}, 2);
      for (let i = 0; i < cfg.fists; i++) {
        const impactAt = cfg.firstImpact + i * cfg.interval;
        const launchAt = Math.max(0, impactAt - cfg.flyMs);
        this.schedule(launchAt, cast.token, () => {
          const pool = this.enemies().filter((e) => Math.abs(e.x - c.x) <= cfg.range + 120);
          const pick = pool.length ? pool[i % pool.length] : null;
          const tx = pick ? pick.x : c.x + c.facing * (180 + (i % 3) * 80);
          const ty = pick ? pick.y : LANE_MID + ((i % 3) - 1) * 40;
          this.events.push({ type: 'heroFx', t: this.time, fx: 'fist', x: tx, y: ty, toX: c.x, toY: c.y, facing: c.facing, delay: 0 });
          this.schedule(cfg.flyMs, cast.token, () => {
            for (const e of this.enemies()) {
              if (Math.hypot(e.x - tx, (e.y - ty) * 1.25) <= cfg.radius) this.dealHeroDamage(e, cfg.mult);
            }
          });
        });
      }
      return;
    }

    if (slot === 1) {
      const cfg = DIEPHAM_TUNING.hanhtubi;
      if (this.time < st.dashRecastUntil) {
        // Lướt lần hai: hết lượt, chờ hồi chiêu tính từ lần lướt đầu.
        st.dashRecastUntil = 0;
        st.cooldowns.skill1 = Math.max(this.time + cfg.duration, st.dashCdEnd);
      } else {
        // Lướt lần đầu: được bấm lại trong recastMs sau khi lướt xong.
        st.dashCdEnd = this.time + cfg.cooldown;
        st.dashRecastUntil = this.time + cfg.duration + cfg.recastMs;
        st.cooldowns.skill1 = this.time + cfg.duration;
      }
      const toX = Math.max(FIELD.gateX + 20, Math.min(limit, c.x + c.facing * cfg.dashDist));
      const cast = this.beginCast('skill1', cfg.duration, toX, c.y, { dashStart: cfg.dashStart, dashEnd: cfg.dashEnd }, 1);
      this.schedule(cfg.hitAt, cast.token, () => {
        const minX = Math.min(cast.fromX, cast.toX) - 34;
        const maxX = Math.max(cast.fromX, cast.toX) + 52;
        let hitAny = false;
        for (const e of this.enemies()) {
          if (e.x >= minX && e.x <= maxX && Math.abs(e.y - c.y) <= cfg.corridorHalfY + 24) {
            this.dealHeroDamage(e, cfg.mult);
            hitAny = true;
          }
        }
        if (hitAny) this.gainEnergy(cfg.energyGain);
      });
    } else {
      const cfg = DIEPHAM_TUNING.lucdao;
      st.cooldowns.skill2 = this.time + cfg.cooldown;
      const endX = c.x + c.facing * cfg.range;
      const cast = this.beginCast('skill2', cfg.duration, endX, c.y, {}, 2);
      cast.toX = c.x;
      cfg.punchTimes.forEach((at, idx) => {
        const isLast = idx === cfg.punchTimes.length - 1;
        this.schedule(at, cast.token, () => {
          let hitAny = false;
          for (const e of this.enemies()) {
            const forward = (e.x - c.x) * c.facing;
            if (forward >= -20 && forward <= cfg.range && Math.abs(e.y - c.y) <= (isLast ? cfg.finalRadius : cfg.halfY + 24)) {
              this.dealHeroDamage(e, isLast ? cfg.finalMult : cfg.smallMult);
              if (isLast) {
                e.stunnedUntil = Math.max(e.stunnedUntil, this.time + cfg.stunMs);
                e.x = Math.min(this.maxUnitX(), e.x + c.facing * cfg.launchPx);
              }
              hitAny = true;
            }
          }
          if (isLast && hitAny) this.gainEnergy(cfg.energyGain);
        });
      });
    }
  }

  private castVanlongSkill(slot: 1 | 2 | 3): void {
    const c = this.commander!;
    const st = this.cmdState!;
    const foe = this.nearest(c, this.enemies());
    if (foe) c.facing = foe.x >= c.x ? 1 : -1;

    if (slot === 1) {
      const cfg = VANLONG_TUNING.thuylongquyen;
      st.cooldowns.skill1 = this.time + cfg.cooldown;
      const centerX = foe ? Math.min(c.x + c.facing * cfg.reach, foe.x) : c.x + c.facing * cfg.reach;
      const centerY = foe ? foe.y : c.y;
      const cast = this.beginCast('skill1', cfg.duration, centerX, centerY, {}, 1);
      cast.toX = c.x;
      cast.toY = c.y;
      for (let i = 0; i < cfg.ticks; i++) {
        this.schedule(cfg.firstTickAt + i * cfg.tickEvery, cast.token, () => {
          let hitAny = false;
          for (const e of this.enemies()) {
            if (Math.hypot(e.x - centerX, (e.y - centerY) * 1.25) <= cfg.radius + 24) {
              this.dealHeroDamage(e, cfg.multPerTick, { isWater: true, gainPearl: i === 0 });
              const dx = centerX - e.x;
              if (Math.abs(dx) > 10) e.x += Math.sign(dx) * Math.min(cfg.pullPx, Math.abs(dx));
              hitAny = true;
            }
          }
          if (i === 0 && hitAny) this.gainEnergy(cfg.energyGain);
        });
      }
    } else if (slot === 2) {
      const cfg = VANLONG_TUNING.longchau;
      st.cooldowns.skill2 = this.time + cfg.cooldown;
      const stacks = st.pearl;
      st.pearl = 0;
      const cast = this.beginCast('skill2', cfg.duration, c.x, c.y, {}, 2);
      this.schedule(cfg.hitAt, cast.token, () => {
        const pool = this.enemies().filter((e) => Math.hypot(e.x - c.x, e.y - c.y) <= cfg.range + 60);
        if (!pool.length) return;
        let cur = this.nearest(c, pool)!;
        const hitIds = new Set<number>();
        let mult = cfg.baseMult + cfg.perPearl * stacks;
        for (let k = 0; k < cfg.chainTargets && cur; k++) {
          hitIds.add(cur.id);
          this.events.push({ type: 'heroFx', t: this.time, fx: 'bolt', x: cur.x, y: cur.y });
          this.dealHeroDamage(cur, mult, { isLightning: true });
          mult *= cfg.chainFalloff;
          const next = this.enemies()
            .filter((e) => !hitIds.has(e.id) && Math.hypot(e.x - cur.x, e.y - cur.y) <= cfg.chainRadius)
            .sort((a, b) => Math.hypot(a.x - cur.x, a.y - cur.y) - Math.hypot(b.x - cur.x, b.y - cur.y))[0];
          cur = next!;
        }
        this.gainEnergy(cfg.energyGain);
      });
    } else {
      const cfg = VANLONG_TUNING.cuuthienloivu;
      st.energy = Math.max(0, st.energy - cfg.cost);
      st.cooldowns.ultimate = this.time + cfg.cooldown;
      const cast = this.beginCast('skill3', cfg.duration, c.x, c.y, {}, 3);
      for (let i = 0; i < cfg.strikes; i++) {
        const last = i === cfg.strikes - 1;
        this.schedule(cfg.firstStrikeAt + i * cfg.strikeEvery, cast.token, () => {
          for (const e of this.enemies()) {
            this.events.push({ type: 'heroFx', t: this.time, fx: 'storm', x: e.x, y: e.y });
            this.dealHeroDamage(e, cfg.multPerStrike, { isLightning: true });
            // Đợt sấm cuối làm choáng.
            if (last && e.alive) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + cfg.lastStrikeStunMs);
          }
          this.splashEnemyStructures(0, this.fieldWidth, cfg.multPerStrike * 0.65);
        });
      }
    }
  }

  private tickStatuses(_dt: number): void {
    // Thiêu đốt theo giây (áp dụng cho cả quái trúng lửa lẫn quân ta trúng Hỏa Tích Xà / Đại Pháo Hắc Hỏa)
    for (const u of this.units) {
      if (!u.alive || u.burnUntil <= this.time || u.burnTickAt <= 0 || this.time < u.burnTickAt) continue;
      u.burnTickAt += 1000;
      const dealt = this.damage(u, u.burnDmg);
      if (u.side === 'enemy' && this.commander) {
        this.events.push({
          type: 'hit',
          t: this.time,
          attacker: this.commander.id,
          target: u.id,
          damage: dealt,
          fromX: u.x,
          fromY: u.y,
          x: u.x,
          y: u.y,
          kind: COMMANDER_KIND,
          hits: [{ x: u.x, y: u.y }],
        });
      }
    }

    // Lãnh Địa Mặt Trăng của Chú Cuội: hồi máu lính & tướng, gây sát thương ánh trăng mỗi giây
    const st = this.cmdState;
    const c = this.commander;
    if (st && c && this.isMoonDomainActive() && this.time >= st.moonTickAt) {
      const cfg = CHUCUOI_TUNING.caydalentrang;
      st.moonTickAt += cfg.tickEveryMs;
      if (c.alive) this.healCommander(c.maxHp * cfg.heroHealPctPerSec);
      for (const tr of this.troops()) {
        if (tr.hp < tr.maxHp) {
          const amt = Math.min(tr.maxHp - tr.hp, Math.max(1, Math.round(tr.maxHp * cfg.troopHealPctPerSec)));
          tr.hp += amt;
          this.events.push({ type: 'heal', t: this.time, unit: c.id, target: tr.id, amount: amt, fromX: c.x, fromY: c.y, x: tr.x, y: tr.y });
        }
      }
      for (const e of this.enemies()) {
        this.dealHeroDamage(e, cfg.moonDotMult);
      }
    }
  }

  private tickClones(dt: number): void {
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const cl = this.clones[i];
      if (this.time >= cl.expireAt) {
        this.clones.splice(i, 1);
        continue;
      }
      cl.moving = false;
      if (cl.impact && this.time >= cl.impact) {
        cl.impact = 0;
        if (cl.target === BASTION_TARGET || cl.target === ENEMY_CASTLE_TARGET) {
          this.damageEnemyStructure(cl.target, cl.atk);
          continue;
        }
        const tgt = this.unit(cl.target);
        if (tgt && tgt.alive) {
          const dealt = this.damage(tgt, cl.atk);
          this.events.push({
            type: 'hit',
            t: this.time,
            attacker: this.commander?.id ?? cl.id,
            target: tgt.id,
            damage: dealt,
            fromX: cl.x,
            fromY: cl.y,
            x: tgt.x,
            y: tgt.y,
            kind: COMMANDER_KIND,
            hits: [{ x: tgt.x, y: tgt.y }],
          });
        }
        continue;
      }
      if (this.time < cl.actionEnd) continue;
      const limit = this.commanderReachX() + 180;
      const foes = this.enemies().filter((e) => e.x <= limit);
      const tgt = foes.sort((a, b) => Math.hypot(a.x - cl.x, a.y - cl.y) - Math.hypot(b.x - cl.x, b.y - cl.y))[0];
      if (!tgt) {
        const laneSt = this.lane ? this.laneStructureInReach(cl.x, cl.range) : null;
        if (laneSt) {
          // Trận đường thẳng: phân thân đứng sát Trụ Hộ Thành hoặc cổng nhà chính địch thì đánh luôn.
          cl.facing = laneSt.x >= cl.x ? 1 : -1;
          if (this.time >= cl.next) {
            cl.target = laneSt.id;
            cl.actionStart = this.time;
            cl.impact = this.time + cl.windupMs;
            cl.actionEnd = this.time + cl.actionMs;
            cl.next = this.time + cl.cooldownMs;
          }
          continue;
        }
        if (this.mode === 'siege') {
          const sId = this.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
          const sX = this.bastion?.alive ? this.bastion.x : SIEGE_FIELD.enemyGateX;
          cl.facing = 1;
          if (sX - cl.x <= cl.range + 14) {
            if (this.time >= cl.next) {
              cl.target = sId;
              cl.actionStart = this.time;
              cl.impact = this.time + cl.windupMs;
              cl.actionEnd = this.time + cl.actionMs;
              cl.next = this.time + cl.cooldownMs;
            }
          } else {
            const dx = sX - cl.range * 0.8 - cl.x;
            const dy = LANE_MID - cl.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 6) {
              const r = Math.min(1, (cl.speed * dt) / dist);
              cl.x = Math.max(FIELD.gateX, Math.min(this.maxUnitX(), cl.x + dx * r));
              cl.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, cl.y + dy * r));
              cl.moving = true;
            }
          }
        }
        continue;
      }
      const d = Math.hypot(tgt.x - cl.x, (tgt.y - cl.y) * 1.4);
      if (Math.abs(tgt.x - cl.x) > 2) cl.facing = tgt.x >= cl.x ? 1 : -1;
      if (d <= cl.range) {
        if (this.time >= cl.next) {
          cl.target = tgt.id;
          cl.actionStart = this.time;
          cl.impact = this.time + cl.windupMs;
          cl.actionEnd = this.time + cl.actionMs;
          cl.next = this.time + cl.cooldownMs;
        }
      } else {
        const goalX = tgt.x - Math.min(cl.range * 0.8, cl.range - 8);
        const dx = goalX - cl.x;
        const dy = tgt.y - cl.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          const r = Math.min(1, (cl.speed * dt) / dist);
          cl.x = Math.max(FIELD.gateX, Math.min(this.maxUnitX(), cl.x + dx * r));
          cl.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, cl.y + dy * r));
          cl.moving = true;
        }
      }
    }
  }

  /** Công thành: tướng trấn thủ đứng sau cổng địch, ra đánh khi quân ta tới gần. */
  private spawnGuards(list: readonly { heroId: HeroId; level: number; x?: number; y?: number }[]): void {
    const me = laneSide('enemy', this.fieldWidth);
    const dy = [0, -50, 50];
    list.slice(0, 3).forEach((g, i) => {
      const st = heroStats(g.heroId, g.level);
      const homeX = g.x ?? me.gateX - 150 - i * 70;
      const homeY = g.y ?? LANE_MID + (dy[i] ?? 0);
      const u = this.add({
        side: 'enemy',
        kind: -1,
        hero: null,
        enemyType: null,
        look: `hero:${g.heroId}`,
        name: `${HEROES[g.heroId].name} trấn thủ`,
        x: homeX,
        y: homeY,
        hp: Math.round(st.hp * COMMANDER.hpMult * 0.8 * this.enemyBuff.hpMult),
        atk: Math.round(st.atk * COMMANDER.atkMult * 0.78 * this.enemyBuff.atkMult),
        def: st.def,
        heal: 0,
        level: g.level,
        speed: st.moveSpeed * COMMANDER.speedMult,
        range: st.range,
        cooldownMs: st.attackInterval,
        windupMs: 260,
        actionMs: 520,
        aoeRadius: 0,
        weakenMs: 0,
        taunt: false,
      });
      u.guard = {
        heroId: g.heroId,
        slot: i,
        homeX,
        homeY,
        cd: [0, 1600 + i * 500, 4200 + i * 700, 7000 + i * 900],
        cast: null,
        action: null,
        nextAssist: 1800 + i * 500,
        reviveAt: 0,
        foe: null,
        dragon: false,
        hitsLeft: 0,
      };
    });
  }

  /** Mọi thứ của phe ta mà tướng trấn thủ đánh được: tướng thống lĩnh, lính, thợ mỏ và Phó tướng. */
  private guardFoes(): GuardFoe[] {
    const out: GuardFoe[] = this.allies();
    for (const sub of this.allyHeroes) if (sub.alive) out.push(sub);
    return out;
  }

  private hurtGuardFoe(f: GuardFoe, raw: number, by: DefenseUnit): number {
    if ('kind' in f) return this.damage(f, raw, undefined, by);
    if (!f.alive) return 0;
    const taluc = SKILL_TUNING.taluc;
    if (f.dragon && this.heroRand() < taluc.chance) {
      // Long Bộ Tá Lực: gạt đòn rồi phản một cú nếu kẻ đánh còn trong tầm.
      this.allyQueue.push({ type: 'parry', t: this.time, allyId: f.id, x: f.x, y: f.y });
      this.schedule(taluc.counterDelay, 0, () => {
        if (f.alive && f.dragon && by.alive && this.sdist(f, by) <= f.range * dragonMods(f).range * 1.8) this.subStrike(f, by, taluc.counterMult, false);
      });
      return 0;
    }
    const loss = Math.min(f.hp, absorbWard(f, Math.max(1, Math.round((raw * 100) / (100 + f.def * dragonMods(f).def))), this.time));
    f.hp -= loss;
    f.hurtAt = this.time;
    if (f.hp <= 0) this.subDown(f);
    return loss;
  }

  /** Phó tướng gục: chờ hồi sinh, Kael hết dạng rồng, thức thần của Megumi về bóng (trừ Mahoraga). */
  private subDown(a: AllyHeroUnit & { reviveAt: number }): void {
    a.alive = false;
    a.deadAt = this.time;
    a.reviveAt = this.time + 14_000;
    a.dragon = false;
    if (a.heroId === 'megumi') this.recallAllShiki('mahoraga');
  }

  /** Một đòn của Phó tướng lên một quái (kèm hệ số và hút máu dạng rồng). */
  private subStrike(a: AllyHeroUnit, e: DefenseUnit, mult: number, isAssist: boolean): void {
    const m = dragonMods(a);
    const dealt = this.damage(e, a.atk * m.atk * mult * rallyDamage(a, this.time), undefined, undefined, `${a.heroId}:${a.castSkill?.skillId ?? 'basic'}`);
    if (m.lifesteal > 0) a.hp = Math.min(a.maxHp, a.hp + Math.round(dealt * m.lifesteal * healFactor(a, this.time)));
    this.allyQueue.push({ type: 'hit', t: this.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dealt, isAssist });
  }

  private tickGuards(dt: number): void {
    if (!this.lane || this.ended) return;
    const guards = this.units.filter((u) => u.guard);
    if (!guards.length) return;
    const before = guards.map((u) => ({ x: u.x, y: u.y }));
    const castleUp = (this.foeCastle?.hp ?? 0) > 0;
    const me = laneSide('enemy', this.fieldWidth);
    // Đấu người chơi: tướng trấn thủ dùng bộ chiêu thật như Phó tướng (hóa rồng, thức thần, Lãnh Địa Mặt Trăng).
    const real = !!this.lane.pvp;
    this.tickFoeMoon(guards);
    for (const u of guards) {
      const g = u.guard!;
      if (!u.alive) {
        if (!g.reviveAt) g.reviveAt = this.time + GUARD_REVIVE_MS;
        if (castleUp && this.time >= g.reviveAt) {
          u.alive = true;
          u.hp = u.maxHp;
          u.x = g.homeX;
          u.y = g.homeY;
          u.impact = 0;
          u.actionEnd = 0;
          u.born = this.time;
          u.stunnedUntil = 0;
          u.burnUntil = 0;
          u.slowedUntil = 0;
          u.wetUntil = 0;
          u.weakenUntil = 0;
          g.action = null;
          g.cast = null;
          g.foe = null;
          g.reviveAt = 0;
          g.nextAssist = this.time + 1200;
        }
        continue;
      }
      u.moving = false;
      if (u.impact && this.time >= u.impact) {
        u.impact = 0;
        this.resolveGuardAction(u);
      }
      if (this.time < u.stunnedUntil) {
        u.impact = 0;
        u.actionEnd = 0;
        g.action = null;
        continue;
      }
      if (this.time < u.actionEnd) continue;
      if (g.action === 'transform') g.dragon = true;
      g.action = null;
      g.cast = null;
      const body = { heroId: g.heroId, level: u.level, dragon: g.dragon, hp: u.hp, maxHp: u.maxHp };
      const mods = dragonMods(body);
      const range = u.range * mods.range;

      const foes = this.guardFoes().filter(
        (f) => Math.hypot(f.x - g.homeX, (f.y - g.homeY) * 1.4) <= GUARD_ZONE || Math.hypot(f.x - u.x, (f.y - u.y) * 1.4) <= range + 60,
      );
      const spd = u.speed * mods.move * (this.time < u.slowedUntil ? 0.55 : 1);
      const moveTo = (gx: number, gy: number, stop: number) => {
        const dx = gx - u.x;
        const dy = gy - u.y;
        const d = Math.hypot(dx, dy);
        if (d <= stop) return;
        const r = Math.min(1, (spd * dt) / d);
        u.x += dx * r;
        u.y += dy * r;
        u.moving = true;
        if (Math.abs(dx) > 3) u.facing = dx >= 0 ? 1 : -1;
      };
      if (!foes.length) {
        moveTo(g.homeX, g.homeY, 8);
        if (!u.moving) u.facing = -1;
        continue;
      }
      const target = foes.sort((p, q) => Math.hypot(p.x - u.x, (p.y - u.y) * 1.4) - Math.hypot(q.x - u.x, (q.y - u.y) * 1.4))[0];
      const dist = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
      if (Math.abs(target.x - u.x) > 3) u.facing = target.x >= u.x ? 1 : -1;
      g.foe = target;

      // Câm lặng (trang bị Mộng Hồ Tiêu): tướng trấn thủ chỉ đánh thường.
      const silenced = isSilenced(u, this.time);
      if (real && !silenced && canSubDragon(body)) {
        g.action = 'transform';
        u.actionStart = this.time;
        u.actionEnd = this.time + SKILL_TUNING.longhoa.castTime;
        this.guardQueue.push({ type: 'transform', t: this.time, allyId: u.id, heroId: g.heroId, x: u.x, y: u.y });
        continue;
      }

      if (!silenced && this.time >= g.nextAssist) {
        const kit = real ? subKitFor(body) : allyKitFor(g.heroId, u.level);
        const sk = kit.find((k) => this.time >= (g.cd[k.slot] ?? 0) && dist <= k.range && (!k.summon || this.canSubSummon(k.summon, 'enemy')));
        if (sk) {
          g.cast = sk;
          g.hitsLeft = sk.hits ?? 1;
          g.action = sk.slot === 1 ? 'skill1' : sk.slot === 2 ? 'skill2' : 'skill3';
          u.actionStart = this.time;
          u.impact = this.time + sk.impactMs;
          u.actionEnd = this.time + sk.castMs;
          g.cd[sk.slot] = this.time + sk.cooldownMs;
          g.nextAssist = this.time + sk.castMs + ALLY_SKILL_GAP_MS;
          if (sk.dash) {
            const gap = Math.max(40, Math.abs(target.x - u.x) - sk.dash);
            u.x = Math.max(g.homeX - GUARD_ZONE - 40, Math.min(me.gateX + 20, target.x - u.facing * gap));
            u.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, u.y + (target.y - u.y) * 0.5));
          }
          continue;
        }
      }

      if (dist <= range + 14) {
        if (this.time >= u.next) {
          g.action = 'basic';
          u.actionStart = this.time;
          u.impact = this.time + u.windupMs;
          u.actionEnd = this.time + u.actionMs;
          u.next = this.time + Math.round(u.cooldownMs / (mods.aspd + (this.isFoeMoonActive() ? CHUCUOI_TUNING.caydalentrang.allyAspdBonus : 0)));
          u.swings++;
        }
      } else {
        const off = engageOffset(range, g.slot);
        const side = u.x <= target.x ? -1 : 1;
        const gx = Math.max(g.homeX - GUARD_ZONE - 40, Math.min(me.gateX + 20, target.x + side * off.dx));
        const gy = Math.max(FIELD.laneTop + 10, Math.min(FIELD.laneBottom - 10, target.y + off.dy));
        moveTo(gx, gy, 6);
      }
    }
    spreadHeroes(null, guards, { minX: FIELD.gateX, maxX: me.gateX + 20, minY: FIELD.laneTop, maxY: FIELD.laneBottom });
    settleMoving(guards, before, 0.012 * dt);
  }

  /** Lãnh Địa Mặt Trăng của Chú Cuội trấn thủ: mỗi giây hồi máu bên thủ, ánh trăng làm mất máu quân công (trừ thợ mỏ). */
  private tickFoeMoon(guards: readonly DefenseUnit[]): void {
    if (!this.isFoeMoonActive() || this.time < this.foeMoonTickAt) return;
    const cfg = CHUCUOI_TUNING.caydalentrang;
    this.foeMoonTickAt += cfg.tickEveryMs;
    const heal = (o: DefenseUnit, pct: number) => {
      if (o.alive) o.hp = Math.min(o.maxHp, o.hp + Math.max(1, Math.round(o.maxHp * pct)));
    };
    for (const o of guards) heal(o, cfg.heroHealPctPerSec);
    for (const o of this.army('enemy')) heal(o, cfg.troopHealPctPerSec);
    const caster = guards.find((o) => o.guard!.heroId === 'chucuoi');
    if (!caster) return;
    for (const f of this.guardFoes()) {
      if ('kind' in f && f.kind === MINER_KIND) continue;
      const dealt = this.hurtGuardFoe(f, caster.atk * cfg.moonDotMult, caster);
      if (dealt > 0) this.guardQueue.push({ type: 'hit', t: this.time, allyId: caster.id, heroId: 'chucuoi', fromX: f.x, fromY: f.y, x: f.x, y: f.y, damage: dealt });
    }
  }

  /** Đòn của tướng trấn thủ chạm mục tiêu: đánh thường hoặc một chiêu trong bộ chiêu. */
  private resolveGuardAction(u: DefenseUnit): void {
    const g = u.guard!;
    const mods = dragonMods({ dragon: g.dragon, hp: u.hp, maxHp: u.maxHp });
    const atk = u.atk * mods.atk * (u.weakenUntil > this.time ? WEAKEN_ATK_MULT : 1);
    const strike = (f: GuardFoe, raw: number): number => {
      const dealt = this.hurtGuardFoe(f, raw, u);
      if (mods.lifesteal > 0) u.hp = Math.min(u.maxHp, u.hp + Math.round(dealt * mods.lifesteal * healFactor(u, this.time)));
      return dealt;
    };
    if (g.cast?.summon && g.action !== 'basic') {
      this.subSummon(u, g.cast, 'enemy');
      return;
    }
    const foes = this.guardFoes();
    const primary = g.foe?.alive ? g.foe : foes.sort((p, q) => Math.abs(p.x - u.x) - Math.abs(q.x - u.x))[0];
    if (!primary) return;
    const sk = g.cast;
    if (!sk || g.action === 'basic') {
      if (Math.hypot(primary.x - u.x, (primary.y - u.y) * 1.4) > u.range * mods.range + 60) return;
      const dealt = strike(primary, atk);
      this.guardQueue.push({ type: 'hit', t: this.time, allyId: u.id, heroId: g.heroId, fromX: u.x, fromY: u.y, x: primary.x, y: primary.y, damage: dealt });
      return;
    }
    if (sk.shape !== 'field') u.facing = primary.x >= u.x ? 1 : -1;
    const first = !sk.hits || g.hitsLeft === sk.hits;
    if (g.hitsLeft > 1) {
      g.hitsLeft--;
      u.impact = this.time + (sk.hitGapMs ?? 200);
    }
    if (this.lane?.pvp && sk.skillId === 'caydalentrang') {
      const cfg = CHUCUOI_TUNING.caydalentrang;
      if (!this.isFoeMoonActive()) this.foeMoonTickAt = this.time + cfg.tickEveryMs;
      this.foeMoonUntil = this.time + cfg.domainDuration;
      this.events.push({ type: 'heroFx', t: this.time, fx: 'moonDomain', x: u.x, y: u.y, on: true });
    }
    const hitTargets: { x: number; y: number }[] = [];
    for (const f of allyKitTargets(sk, u, primary, foes)) {
      if (!f.alive) continue;
      if ('kind' in f) {
        if (sk.wetMs) f.wetUntil = Math.max(f.wetUntil, this.time + sk.wetMs);
        if (sk.burnMs && !f.hero) {
          f.burnUntil = this.time + sk.burnMs;
          f.burnTickAt = this.time + 1000;
          f.burnDmg = Math.max(1, Math.round(atk * 0.35));
        }
        if (sk.slowMs) f.slowedUntil = Math.max(f.slowedUntil, this.time + sk.slowMs);
        // Không làm choáng tướng thống lĩnh của người chơi để tay điều khiển vẫn chạy.
        if (sk.stunMs && !f.hero) f.stunnedUntil = Math.max(f.stunnedUntil, this.time + sk.stunMs);
      }
      const dealt = strike(f, atk * (f === primary ? sk.mult : (sk.splashMult ?? sk.mult)));
      hitTargets.push({ x: f.x, y: f.y });
      this.guardQueue.push({ type: 'hit', t: this.time, allyId: u.id, heroId: g.heroId, fromX: u.x, fromY: u.y, x: f.x, y: f.y, damage: dealt, isAssist: true });
    }
    // Chiêu nhiều nhịp: tên chiêu và hiệu ứng mở đầu chỉ hiện ở nhịp đầu.
    if (!first) return;
    const healPct = (sk.selfHealPct ?? 0) + (sk.teamHealPct ?? 0);
    if (healPct > 0 && u.hp < u.maxHp) {
      const gain = Math.min(u.maxHp - u.hp, Math.max(1, Math.round(u.maxHp * healPct)));
      u.hp += gain;
      this.guardQueue.push({ type: 'heal', t: this.time, x: u.x, y: u.y, amount: gain });
    }
    if (sk.teamHealPct) {
      for (const e of this.army('enemy')) {
        if (e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + Math.max(1, Math.round(e.maxHp * sk.teamHealPct)));
      }
    }
    this.guardQueue.push({
      type: 'assist',
      t: this.time,
      allyId: u.id,
      heroId: g.heroId,
      x: u.x,
      y: u.y,
      toX: primary.x,
      toY: primary.y,
      facing: u.facing,
      targets: hitTargets.length ? hitTargets : [{ x: primary.x, y: primary.y }],
      skillId: sk.skillId,
      slot: sk.slot,
    });
  }

  private spawnSubCommanders(list: readonly TeamMemberSpec[], syn: TeamSynergySummary): void {
    const offsetsY = [-44, 46, -24, 28];
    list.slice(0, 4).forEach((m, idx) => {
      const st = heroStats(m.heroId, m.level);
      const hp = Math.round(st.hp * COMMANDER.hpMult * 0.8 * (1 + syn.hpBonusPct / 100));
      this.allyHeroes.push({
        id: SUB_ID_BASE + idx,
        heroId: m.heroId,
        level: Math.max(1, Math.floor(m.level)),
        x: FIELD.gateX + 86 - (idx >= 2 ? 28 : 0),
        y: Math.max(FIELD.laneTop + 12, Math.min(FIELD.laneBottom - 12, LANE_MID + (offsetsY[idx] ?? 0))),
        facing: 1,
        hp,
        maxHp: hp,
        atk: Math.round(st.atk * COMMANDER.atkMult * 0.78 * (1 + syn.atkBonusPct / 100)),
        def: Math.round(st.def * (1 + syn.defBonusPct / 100)),
        range: st.range,
        moveSpeed: st.moveSpeed * COMMANDER.speedMult,
        attackInterval: st.attackInterval,
        alive: true,
        moving: false,
        actionKind: null,
        actionStart: -1e9,
        actionEnd: 0,
        impact: 0,
        nextAttack: 400 + idx * 160,
        nextAssist: 1400 + idx * 450,
        skillCd: [0, 1400 + idx * 500, 3800 + idx * 700, 5500 + idx * 700],
        castSkill: null,
        targetId: -1,
        hurtAt: -1e9,
        deadAt: 0,
        swings: 0,
        reviveAt: 0,
      });
    });
  }

  private tickSubCommanders(dt: number): void {
    if (!this.allyHeroes.length || this.ended) return;
    // Phó tướng tự do đi đánh khắp sân, không bám tướng thống lĩnh. Lệnh Phòng thủ và Giữ vị trí vẫn giữ họ lại.
    const limit = this.maxUnitX();
    const order: LaneOrder = this.ordersEnabled || this.lane ? this.order : 'attack';
    const moonBuff = this.isMoonDomainActive();
    const before = this.allyHeroes.map((a) => ({ x: a.x, y: a.y }));

    for (let idx = 0; idx < this.allyHeroes.length; idx++) {
      const a = this.allyHeroes[idx];
      if (!a.alive) {
        if (this.time >= a.reviveAt) {
          a.alive = true;
          a.hp = a.maxHp;
          a.x = FIELD.gateX + 40;
          a.y = LANE_MID + (idx % 2 === 0 ? -32 : 32);
          a.actionKind = null;
          a.impact = 0;
        }
        continue;
      }

      if (moonBuff && a.hp < a.maxHp && this.time % 1000 < dt) {
        a.hp = Math.min(a.maxHp, a.hp + Math.max(1, Math.round(a.maxHp * 0.05)));
      }
      a.moving = false;

      if (a.impact && this.time >= a.impact) {
        a.impact = 0;
        if (a.targetId === BASTION_TARGET || a.targetId === ENEMY_CASTLE_TARGET) {
          const sX = a.targetId === BASTION_TARGET && this.bastion ? this.bastion.x : this.lane ? this.fieldWidth - FIELD.gateX : SIEGE_FIELD.enemyGateX;
          const dealt = this.damageEnemyStructure(a.targetId, a.atk * dragonMods(a).atk * (this.commander?.alive ? 1 + COMMANDER.auraAtk : 1));
          if (dealt > 0) {
            this.allyQueue.push({ type: 'hit', t: this.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: sX, y: LANE_MID, damage: dealt });
          }
        } else {
          const curFoes = this.enemies();
          if (a.actionKind === 'assist') {
            this.resolveSubCommanderAssist(a, curFoes);
          } else if (a.castSkill && a.actionKind !== 'basic') {
            const sk = a.castSkill;
            this.resolveSubCommanderKitSkill(a, sk, curFoes);
            if ((a.hitsLeft ?? 0) > 1) {
              a.hitsLeft!--;
              a.impact = this.time + (sk.hitGapMs ?? 200);
            }
          } else {
            const victim = this.unit(a.targetId) ?? curFoes[0];
            if (victim?.alive) this.subStrike(a, victim, this.commander?.alive ? 1 + COMMANDER.auraAtk : 1, false);
          }
        }
      }

      if (this.time < a.actionEnd) continue;
      if (a.actionKind === 'transform') a.dragon = true;
      a.actionKind = null;
      a.castSkill = null;
      // Kael đủ cấp thì hóa rồng khi trận đã có địch, giữ dạng rồng tới khi gục.
      if (canSubDragon(a) && (this.mode === 'siege' || this.enemies().length > 0)) {
        a.actionKind = 'transform';
        a.actionStart = this.time;
        a.actionEnd = this.time + SKILL_TUNING.longhoa.castTime;
        this.allyQueue.push({ type: 'transform', t: this.time, allyId: a.id, heroId: a.heroId, x: a.x, y: a.y });
        continue;
      }

      const mods = dragonMods(a);
      const range = a.range * mods.range;
      const drumOn = this.isWarDrumActive();
      const moveSpd = a.moveSpeed * mods.move * (drumOn ? 1 + WAR_ORDER_TUNING.drum.moveBonus : 1);
      const aspdBonus = (moonBuff ? CHUCUOI_TUNING.caydalentrang.allyAspdBonus : 0) + (drumOn ? WAR_ORDER_TUNING.drum.aspdBonus : 0) + (mods.aspd - 1);

      const foes = this.enemies().filter((e) => {
        if (order === 'defend') return e.x <= FIELD.gateX + LANE.defendZonePx;
        if (order === 'hold') return Math.abs(e.x - this.holdX) <= LANE.holdAggroPx + range;
        // Trận đường thẳng: như lính, đánh địch quanh mình rồi tiến tiếp tới công trình địch.
        if (this.lane) return this.sdist(a, e) <= LANE.attackAggroPx + range;
        if (this.mode === 'siege') return e.x <= Math.min(a.x + 480, this.siegeWallX() + range);
        return true;
      });
      if (!foes.length) {
        const laneSt = this.lane && order === 'attack' ? this.laneStructureInReach(a.x, range) : null;
        if (laneSt) {
          // Trận đường thẳng: tướng phụ đứng gần Trụ Hộ Thành hoặc cổng nhà chính địch thì đánh luôn.
          a.facing = laneSt.x >= a.x ? 1 : -1;
          if (this.time >= a.nextAttack) {
            a.targetId = laneSt.id;
            a.actionKind = 'basic';
            a.actionStart = this.time;
            a.impact = this.time + 260;
            a.actionEnd = this.time + 520;
            a.nextAttack = this.time + Math.round(a.attackInterval / (1 + aspdBonus));
            a.swings++;
          }
          continue;
        }
        if (this.mode === 'siege') {
          const sId = this.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
          const sX = this.bastion?.alive ? this.bastion.x : SIEGE_FIELD.enemyGateX;
          a.facing = 1;
          if (sX - a.x <= range + 16) {
            if (this.time >= a.nextAttack) {
              a.targetId = sId;
              a.actionKind = 'basic';
              a.actionStart = this.time;
              a.impact = this.time + 260;
              a.actionEnd = this.time + 520;
              a.nextAttack = this.time + Math.round(a.attackInterval / (1 + aspdBonus));
              a.swings++;
            }
          } else {
            const goalX = Math.min(this.maxUnitX(), sX - Math.min(range * 0.8, range - 8));
            const goalY = LANE_MID + (idx % 2 === 0 ? -28 : 28);
            const dx = goalX - a.x;
            const dy = goalY - a.y;
            const d = Math.hypot(dx, dy);
            if (d > 6) {
              const r = Math.min(1, (moveSpd * dt) / d);
              a.x += dx * r;
              a.y += dy * r;
              a.moving = true;
            }
          }
          continue;
        }
        const slotOff = engageOffset(120, idx);
        // Hết địch: đứng sau hàng lính đầu, hoặc tiến tới công trình địch ở trận đường thẳng.
        const front = Math.max(-Infinity, ...this.troops().filter((t) => !t.heal).map((t) => t.x));
        let idleX = Math.max(FIELD.gateX + 240, front - 60) - (idx >= 2 ? 92 : 42);
        let idleY = LANE_MID + slotOff.dy * 1.2;
        const st = this.laneStructure();
        if (order === 'defend') {
          idleX = FIELD.gateX + 190 + (idx >= 2 ? 50 : 0);
        } else if (order === 'attack' && st) {
          idleX = st.x - range * 0.6;
        } else if (order === 'hold') {
          idleX = Math.max(FIELD.gateX + 60, this.holdX - 30 - (idx >= 2 ? 50 : 0));
        }
        idleX = Math.max(FIELD.gateX - 20, Math.min(this.maxUnitX(), idleX));
        idleY = Math.max(FIELD.laneTop + 10, Math.min(FIELD.laneBottom - 10, idleY));
        const dx = idleX - a.x;
        const dy = idleY - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 8) {
          const r = Math.min(1, (moveSpd * dt) / d);
          a.x += dx * r;
          a.y += dy * r;
          a.moving = true;
          a.facing = dx >= 0 ? 1 : -1;
        } else {
          a.facing = 1;
        }
        continue;
      }

      const target = foes.sort((p, q) => Math.hypot(p.x - a.x, (p.y - a.y) * 1.4) - Math.hypot(q.x - a.x, (q.y - a.y) * 1.4))[0];
      const dist = Math.hypot(target.x - a.x, (target.y - a.y) * 1.4);
      if (Math.abs(target.x - a.x) > 3) a.facing = target.x >= a.x ? 1 : -1;

      // Tướng phụ tự dùng đủ bộ chiêu của mình (tuyệt chiêu trước), cách nhau một khoảng nghỉ ngắn.
      if (this.time >= a.nextAssist && this.startSubCommanderKitSkill(a, target, dist, limit)) continue;

      if (dist <= range + 14) {
        if (this.time >= a.nextAttack) {
          a.targetId = target.id;
          a.actionKind = 'basic';
          a.actionStart = this.time;
          a.impact = this.time + 260;
          a.actionEnd = this.time + 520;
          a.nextAttack = this.time + Math.round(a.attackInterval / (1 + aspdBonus));
          a.swings++;
        }
      } else {
        // Đứng trong tầm đánh của mục tiêu, phía đang đứng, lệch dọc theo ô để không chồng lên nhau.
        const off = engageOffset(range, idx);
        const side = a.x <= target.x ? -1 : 1;
        const cap = limit;
        const goalX = Math.max(FIELD.gateX + 20, Math.min(cap, target.x + side * off.dx));
        const goalY = Math.max(FIELD.laneTop + 10, Math.min(FIELD.laneBottom - 10, target.y + off.dy));
        const dx = goalX - a.x;
        const dy = goalY - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          const r = Math.min(1, (moveSpd * dt) / d);
          a.x += dx * r;
          a.y += dy * r;
          a.moving = true;
        }
      }
    }
    // Giữ khoảng cách giữa các tướng cùng phe để hình không đè lên nhau.
    spreadHeroes(this.commander ?? null, this.allyHeroes, {
      minX: FIELD.gateX - 30,
      maxX: Math.max(FIELD.gateX - 30, Math.min(this.maxUnitX(), this.mode === 'siege' ? this.siegeWallX() : this.maxUnitX())),
      minY: FIELD.laneTop,
      maxY: FIELD.laneBottom,
    });
    settleMoving(this.allyHeroes, before, 0.012 * dt);
  }

  /** Chọn và bắt đầu một chiêu trong bộ chiêu của tướng phụ. Trả true nếu đã ra chiêu. */
  private startSubCommanderKitSkill(a: AllyHeroUnit, target: DefenseUnit, dist: number, limit: number): boolean {
    const cds = a.skillCd;
    if (!cds) return false;
    const sk = subKitFor(a).find((k) => this.time >= (cds[k.slot] ?? 0) && dist <= k.range && (!k.summon || this.canSubSummon(k.summon)));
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
      // Lướt tới gần mục tiêu, chừa khoảng trống và không vượt quá giới hạn tiến quân.
      const gap = Math.max(40, Math.abs(target.x - a.x) - sk.dash);
      const maxX = Math.min(this.maxUnitX(), this.mode === 'siege' ? this.siegeWallX() : limit + 80);
      a.x = Math.max(FIELD.gateX - 30, Math.min(maxX, target.x - a.facing * gap));
      a.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, a.y + (target.y - a.y) * 0.5));
    }
    return true;
  }

  private resolveSubCommanderKitSkill(a: AllyHeroUnit, sk: AllyKitSkill, foes: DefenseUnit[]): void {
    if (sk.summon) {
      this.subSummon(a, sk);
      return;
    }
    // Chú Cuội đi cùng cũng đưa cả trận lên Lãnh Địa Mặt Trăng như khi tự điều khiển.
    const st = this.cmdState;
    if (sk.skillId === 'caydalentrang' && st) {
      const cfg = CHUCUOI_TUNING.caydalentrang;
      if (!this.isMoonDomainActive()) st.moonTickAt = this.time + cfg.tickEveryMs;
      st.moonDomainUntil = Math.max(st.moonDomainUntil, this.time + cfg.domainDuration);
      this.events.push({ type: 'heroFx', t: this.time, fx: 'moonDomain', x: a.x, y: a.y, on: true });
    }
    const primary = (this.unit(a.targetId)?.alive ? this.unit(a.targetId) : undefined) ?? foes[0];
    if (!primary) return;
    if (sk.shape !== 'field') a.facing = primary.x >= a.x ? 1 : -1;
    const hitTargets: { x: number; y: number }[] = [];
    for (const e of allyKitTargets(sk, a, primary, foes)) {
      if (!e.alive) continue;
      if (sk.wetMs) e.wetUntil = Math.max(e.wetUntil, this.time + sk.wetMs);
      if (sk.burnMs) {
        e.burnUntil = this.time + sk.burnMs;
        e.burnTickAt = this.time + 1000;
        e.burnDmg = Math.max(1, Math.round(a.atk * 0.35));
      }
      if (sk.slowMs) e.slowedUntil = Math.max(e.slowedUntil, this.time + sk.slowMs);
      if (sk.stunMs) e.stunnedUntil = Math.max(e.stunnedUntil, this.time + sk.stunMs);
      hitTargets.push({ x: e.x, y: e.y });
      this.subStrike(a, e, e === primary ? sk.mult : (sk.splashMult ?? sk.mult), true);
    }
    // Chiêu nhiều nhịp: tên chiêu và hiệu ứng mở đầu chỉ hiện ở nhịp đầu.
    if (sk.hits && (a.hitsLeft ?? sk.hits) < sk.hits) return;
    if (sk.selfHealPct && a.hp < a.maxHp) {
      const gain = Math.min(a.maxHp - a.hp, Math.max(1, Math.round(a.maxHp * sk.selfHealPct)));
      a.hp += gain;
      this.allyQueue.push({ type: 'heal', t: this.time, x: a.x, y: a.y, amount: gain });
    }
    if (sk.teamHealPct) {
      if (this.commander?.alive) this.healCommander(this.commander.maxHp * sk.teamHealPct);
      for (const tr of this.troops()) {
        if (tr.hp < tr.maxHp) tr.hp = Math.min(tr.maxHp, tr.hp + Math.max(1, Math.round(tr.maxHp * sk.teamHealPct)));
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
      skillId: sk.skillId,
      slot: sk.slot,
    });
  }

  private resolveSubCommanderAssist(a: AllyHeroUnit, foes: DefenseUnit[]): void {
    if (!foes.length) return;
    const primary = (this.unit(a.targetId)?.alive ? this.unit(a.targetId) : undefined) ?? foes[0];
    a.facing = primary.x >= a.x ? 1 : -1;
    const hitTargets: { x: number; y: number }[] = [];
    const hitFoe = (e: DefenseUnit, mult: number) => {
      if (!e.alive) return;
      const dealt = this.damage(e, a.atk * mult);
      hitTargets.push({ x: e.x, y: e.y });
      this.allyQueue.push({ type: 'hit', t: this.time, allyId: a.id, heroId: a.heroId, fromX: a.x, fromY: a.y, x: e.x, y: e.y, damage: dealt, isAssist: true });
    };

    if (a.heroId === 'vanlong') {
      const chain = [...foes].sort((p, q) => Math.hypot(p.x - primary.x, p.y - primary.y) - Math.hypot(q.x - primary.x, q.y - primary.y)).slice(0, 3);
      for (const e of chain) {
        e.wetUntil = Math.max(e.wetUntil, this.time + VANLONG_TUNING.thanlongchiuy.wetMs);
        hitFoe(e, 1.9);
      }
    } else if (a.heroId === 'lubu') {
      for (const e of foes) {
        const fwd = (e.x - a.x) * a.facing;
        if (fwd >= -25 && fwd <= 410 && Math.abs(e.y - a.y) <= 110) {
          e.burnUntil = this.time + 3000;
          e.burnTickAt = this.time + 1000;
          e.burnDmg = Math.max(1, Math.round(a.atk * 0.35));
          hitFoe(e, 2.0);
        }
      }
    } else if (a.heroId === 'chucuoi') {
      for (const e of foes) {
        const fwd = (e.x - a.x) * a.facing;
        if (fwd >= -25 && fwd <= 390 && Math.abs(e.y - a.y) <= 115) {
          e.slowedUntil = Math.max(e.slowedUntil, this.time + 3000);
          hitFoe(e, 1.8);
        }
      }
      if (this.commander?.alive) this.healCommander(this.commander.maxHp * 0.06);
      for (const tr of this.troops()) {
        if (tr.hp < tr.maxHp) tr.hp = Math.min(tr.maxHp, tr.hp + Math.max(1, Math.round(tr.maxHp * 0.06)));
      }
    } else if (a.heroId === 'diepham') {
      for (const e of foes) {
        const fwd = (e.x - a.x) * a.facing;
        if (fwd >= -25 && fwd <= 340 && Math.abs(e.y - a.y) <= 105) {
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
        if (fwd >= -25 && fwd <= 460 && Math.abs(e.y - a.y) <= 100) hitFoe(e, 2.05);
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

  private towers(): void {
    this.foeTower();
    if (this.time < this.castle.nextArrow) return;
    const fromX = FIELD.castleX + 20;
    const fromY = FIELD.laneTop - 150;
    const foe = this.enemies()
      .filter((e) => e.x - FIELD.castleX <= this.arrow.arrowRange)
      .sort((a, b) => a.x - b.x)[0];
    if (!foe) return;
    const every = this.isFortified() ? Math.round(this.arrow.arrowEveryMs / WAR_ORDER_TUNING.fortify.arrowSpeedMult) : this.arrow.arrowEveryMs;
    this.castle.nextArrow = this.time + every;
    const damage = this.damage(foe, this.arrow.arrowDmg);
    this.events.push({ type: 'arrow', t: this.time, target: foe.id, damage, fromX, fromY, x: foe.x, y: foe.y });
  }

  /** Tháp tên trên nhà chính địch bắn phe ta (kể cả tướng và thợ mỏ) đứng gần. */
  private foeTower(): void {
    const fc = this.foeCastle;
    const arrow = this.foeArrow;
    if (!fc || !arrow || this.time < fc.nextArrow) return;
    const castleX = this.fieldWidth - FIELD.castleX;
    const tgt = this.allies()
      .filter((a) => castleX - a.x <= arrow.arrowRange)
      .sort((a, b) => b.x - a.x)[0];
    if (!tgt) return;
    fc.nextArrow = this.time + arrow.arrowEveryMs;
    const damage = this.damage(tgt, arrow.arrowDmg);
    this.events.push({ type: 'arrow', t: this.time, target: tgt.id, damage, fromX: castleX - 20, fromY: FIELD.laneTop - 150, x: tgt.x, y: tgt.y });
  }

  /** Đơn vị bị thương nặng nhất của một phe (trừ người chỉ biết hồi máu). */
  private weakestOf(side: DefenseSide): DefenseUnit | undefined {
    return this.units
      .filter((a) => a.side === side && a.alive && a.hp < a.maxHp && !(a.heal > 0 && a.atk === 0))
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  }

  private weakestAlly(): DefenseUnit | undefined {
    return this.allies()
      .filter((a) => a.hp < a.maxHp && !(a.heal > 0 && a.atk === 0))
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  }

  private nearest<T extends { x: number; y: number }>(u: DefenseUnit, list: readonly T[]): T | undefined {
    let best: T | undefined;
    let bd = Infinity;
    for (const o of list) {
      const d = Math.hypot(o.x - u.x, (o.y - u.y) * 1.4);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  /**
   * Phó tướng còn sống trong `radius` và gần quái `u` hơn mục tiêu `target` nó vừa chọn: quái luôn đánh đối tượng gần nhất.
   * Mục tiêu có Khiêu khích (lính khiên, xe công thành) vẫn được ưu tiên như trước.
   */
  private nearerSub(u: DefenseUnit, target: DefenseUnit | null, radius: number): AllyHeroUnit | null {
    if (u.side !== 'enemy' || u.kind === SIEGE_RAM_KIND || target?.taunt || (u.heal > 0 && u.atk === 0)) return null;
    let best: AllyHeroUnit | null = null;
    let bd = target ? this.sdist(u, target) : radius;
    for (const a of this.allyHeroes) {
      if (!a.alive) continue;
      const d = this.sdist(u, a);
      if (d <= radius && d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  /** Mã mục tiêu của một Phó tướng trong `DefenseUnit.target`: số âm để không trùng mã đơn vị. */
  private subByTarget(target: number): (AllyHeroUnit & { reviveAt: number }) | undefined {
    return target <= -SUB_ID_BASE ? this.allyHeroes.find((a) => a.id === -target) : undefined;
  }

  /** Chọn mục tiêu: trả về đơn vị, hoặc null nếu quái đi đánh thành / quân ta tiến đánh Trụ & Thành Địch. */
  private pickTarget(u: DefenseUnit): DefenseUnit | null {
    if (u.kind === SIEGE_RAM_KIND) return null;
    if (u.side === 'enemy') {
      const near = this.allies().filter((a) => !a.immune && Math.hypot(a.x - u.x, a.y - u.y) <= (a.taunt ? 240 : ENEMY_AGGRO_PX));
      const taunts = near.filter((a) => a.taunt);
      return this.nearest(u, taunts.length ? taunts : near) ?? null;
    }
    if (u.heal && u.atk === 0) return this.weakestAlly() ?? null;
    if (u.hero) {
      const fId = this.focusedTargetId();
      if (fId === BASTION_TARGET || fId === ENEMY_CASTLE_TARGET) return null;
      if (fId !== null) {
        const focused = this.unit(fId);
        if (focused && focused.alive && focused.x <= this.siegeWallX() + u.range) return focused;
      }
    }
    if (this.mode === 'siege') {
      // Chỉ nhắm quân địch với tới được từ phía trước bức tường.
      const reach = Math.min(u.x + 480, this.siegeWallX() + u.range);
      return this.nearest(u, this.enemies().filter((e) => e.x <= reach)) ?? null;
    }
    if (u.hero) {
      // Trận đường thẳng: tướng tiến theo mặt trận. Thủ thành / Tử Thủ: chỉ đánh quái với tới được từ giới hạn đuổi,
      // không lấy chỗ mình đang đứng làm mốc, để tướng không nhích dần ra xa cổng.
      const limit = this.lane ? Math.max(this.commanderLeashX(), u.x + 260) : Math.max(this.commanderReachX(), u.x) + u.range;
      return this.nearest(u, this.enemies().filter((e) => e.x <= limit)) ?? null;
    }
    if (this.ordersEnabled) return this.nearest(u, this.enemies().filter((e) => this.orderAllows(e, u.range))) ?? null;
    return this.nearest(u, this.enemies()) ?? null;
  }

  private act(u: DefenseUnit, dt: number): void {
    u.moving = false;
    const isRam = u.kind === SIEGE_RAM_KIND;

    if (!isRam && this.time < u.stunnedUntil && !(u.hero && this.cmdState?.frenzy)) {
      u.impact = 0;
      return;
    }

    // Tướng thống lĩnh đang thi triển kỹ năng: vị trí và sát thương do commanderTick/scheduled điều khiển.
    if (u.hero && this.cmdState?.cast) return;

    // Điều khiển di chuyển trực tiếp (phím mũi tên / joystick / chạm đất) của người chơi: ngắt đòn đánh thường đang vung để lách né ngay.
    // Đang điều khiển Mahoraga thì phím di chuyển dành cho Mahoraga, Megumi tự đánh.
    if (u.hero && this.pilotShikiId === null) {
      const hasVec = Math.hypot(this.moveVec.x, this.moveVec.y) > 0.05;
      if (hasVec || this.moveOrder) {
        let sp = u.speed * 1.12;
        if (this.cmdState?.dragon) sp *= SKILL_TUNING.longhoa.moveMult;
        if (this.cmdState && this.time < this.cmdState.hasteUntil) sp *= CHUCUOI_TUNING.nguyetanh.hasteMult;
        if (this.isWarDrumActive()) sp *= 1 + WAR_ORDER_TUNING.drum.moveBonus;
        const maxX = Math.min(this.maxUnitX(), this.siegeWallX());
        if (hasVec) {
          u.impact = 0;
          u.actionEnd = 0;
          this.moveOrder = null;
          const len = Math.hypot(this.moveVec.x, this.moveVec.y) || 1;
          u.x = Math.max(FIELD.gateX - 30, Math.min(maxX, u.x + (this.moveVec.x / len) * sp * dt));
          u.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, u.y + (this.moveVec.y / len) * sp * dt));
          u.moving = true;
          if (Math.abs(this.moveVec.x) > 0.08) u.facing = this.moveVec.x >= 0 ? 1 : -1;
          this.holdUntil = this.time + 1600;
          this.manualAnchorX = u.x;
          return;
        }
        if (this.moveOrder) {
          const gx = Math.max(FIELD.gateX - 30, Math.min(maxX, this.moveOrder.x));
          const gy = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, this.moveOrder.y));
          const dx = gx - u.x;
          const dy = gy - u.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 8) {
            u.impact = 0;
            u.actionEnd = 0;
            const r = Math.min(1, (sp * dt) / dist);
            u.x += dx * r;
            u.y += dy * r;
            u.moving = true;
            if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
            this.holdUntil = this.time + 1600;
            this.manualAnchorX = u.x;
            return;
          }
          u.x = gx;
          u.y = gy;
          this.moveOrder = null;
          this.holdUntil = this.time + 1600;
          this.manualAnchorX = u.x;
        }
      }
    }

    if (u.impact) {
      if (this.time >= u.impact) {
        u.impact = 0;
        this.resolve(u);
      }
      return;
    }
    if (u.kind === MINER_KIND) {
      this.minerAct(u, dt);
      return;
    }
    if (this.time < u.actionEnd) return;
    if (this.lane && !u.hero) {
      this.laneAct(u, dt);
      return;
    }

    const effRangeS = u.hero && this.cmdState ? u.range * (this.cmdState.dragon ? 1.35 : this.cmdState.saint ? 1.2 : 1) : u.range;
    const sc = this.lane && u.hero ? this.laneCommanderGoal(u, effRangeS) : null;
    const target = sc ? sc.target : this.pickTarget(u);
    const subT = this.nearerSub(u, target, ENEMY_AGGRO_PX);
    const holdingManualPos = u.hero && this.time < this.holdUntil && this.focusedTargetId() === null;

    // Kỹ năng tự động vốn có của Ngộ Không (Cân Đẩu Vân / Thất Thập Nhị Biến).
    // Bách Liệt Quyền / Cuồng Long của Kael chỉ ra khi đã bấm (requestCombo), không tự dùng nữa.
    if (u.hero && target && this.cmdState && !holdingManualPos) {
      const st = this.cmdState;
      const d = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
      if (st.heroId === 'wukong' && this.hasCommanderSkill('candau') && d > WUKONG_TUNING.candau.minDistance && this.time >= st.cooldowns.cloud) {
        this.castWukongCloud(target);
        return;
      }
      if (st.heroId === 'wukong' && this.hasCommanderSkill('bienhoa') && d <= WUKONG_TUNING.bienhoa.radius && this.time >= st.cooldowns.spin) {
        this.castWukongSpin();
        return;
      }
      if (st.heroId === 'kael' && st.pending.combo && this.hasCommanderSkill('bachliet') && d <= u.range * (st.dragon ? 1.55 : 1.15) && this.time >= st.cooldowns.combo) {
        st.pending.combo = false;
        this.castKaelCombo(target);
        return;
      }
    }

    let goalX: number;
    let goalY: number;
    let inRange: boolean;
    let structureTarget: number | null = null;
    const effRange = u.hero && this.cmdState ? u.range * (this.cmdState.dragon ? 1.35 : this.cmdState.saint ? 1.2 : 1) : u.range;
    if (sc && !target) {
      goalX = sc.goalX;
      goalY = sc.goalY;
      inRange = sc.castle;
      if (sc.castle) u.facing = sc.tower && this.bastion ? (this.bastion.x >= u.x ? 1 : -1) : 1;
    } else if (subT) {
      inRange = this.sdist(u, subT) <= effRange;
      goalX = subT.x + Math.min(effRange * 0.8, effRange - 8);
      goalY = subT.y;
      if (Math.abs(subT.x - u.x) > 2) u.facing = subT.x >= u.x ? 1 : -1;
    } else if (target) {
      const d = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
      const pad = this.shikiPad(target);
      inRange = d <= effRange + pad;
      const side = sc ? Math.sign(u.x - target.x) || -1 : u.side === 'ally' ? -1 : 1;
      goalX = target.x + side * (Math.min(effRange * 0.8, effRange - 8) + pad);
      // Tướng tự đi đánh thì không bước quá giới hạn đuổi (trừ khi người chơi vừa tự kéo tướng đi).
      if (u.hero && !this.lane && this.mode !== 'siege' && !holdingManualPos) goalX = Math.min(goalX, Math.max(this.commanderReachX(), FIELD.gateX));
      goalY = target.y;
      if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
    } else if (u.side === 'enemy') {
      goalX = FIELD.gateX + u.range * 0.5;
      goalY = u.y;
      inRange = u.x <= FIELD.gateX + u.range;
      u.facing = -1;
    } else {
      const pureHealer = u.heal > 0 && u.atk === 0;
      if (this.mode === 'siege' && !pureHealer) {
        structureTarget = this.bastion?.alive ? BASTION_TARGET : ENEMY_CASTLE_TARGET;
        const structX = this.bastion?.alive ? this.bastion.x : SIEGE_FIELD.enemyGateX;
        goalX = structX - Math.min(effRange * 0.82, effRange - 8);
        goalY = u.hero || isRam ? LANE_MID : LANE_MID + ((u.id % 5) - 2) * 26;
        inRange = structX - u.x <= effRange + 14;
        u.facing = 1;
      } else {
        const front = this.allies().filter((a) => !(a.heal > 0 && a.atk === 0)).sort((a, b) => b.x - a.x)[0];
        const restX = u.hero || pureHealer ? null : this.orderRestX(u);
        goalX = u.hero ? this.commanderIdleX() : pureHealer && front ? Math.max(FIELD.gateX + 60, front.x - 140) : (restX ?? FIELD.gateX + 150 + (u.id % 4) * 34);
        goalY = u.hero ? LANE_MID : pureHealer && front ? front.y : LANE_MID + ((u.id % 5) - 2) * 30;
        inRange = false;
      }
    }

    if (inRange) {
      if (this.time >= u.next) {
        u.target = subT ? -subT.id : target ? target.id : sc ? (sc.tower ? BASTION_TARGET : FOE_CASTLE_TARGET) : structureTarget !== null ? structureTarget : CASTLE_TARGET;
        u.actionStart = this.time;
        let cd = u.cooldownMs;
        if (u.hero) {
          const aspd = this.commanderAspd();
          cd = Math.max(240, Math.round(u.cooldownMs / aspd));
          u.swings++;
          if (target && this.cmdState?.dragon && u.swings % SKILL_TUNING.balongtrao.every === 0) {
            // Bá Long Trảo Quyền: cú thứ 4 là đấm móc hất tung quái
            const cast = this.beginCast('upper', SKILL_TUNING.balongtrao.duration, u.x, u.y);
            this.schedule(SKILL_TUNING.balongtrao.hitAt, cast.token, () => {
              if (!target) this.hitFoeCastle(u, u.atk * SKILL_TUNING.balongtrao.mult);
              if (target && target.alive) {
                this.dealHeroDamage(target, SKILL_TUNING.balongtrao.mult);
                target.stunnedUntil = Math.max(target.stunnedUntil, this.time + SKILL_TUNING.balongtrao.airMs);
              }
            });
            u.next = this.time + cd;
            return;
          }
          u.strike = u.swings % (COMMANDER.strikeEvery + 1) === 0;
        } else if (u.side === 'ally') {
          let allyAspd = 1;
          if (this.isMoonDomainActive()) allyAspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
          if (this.isWarDrumActive()) allyAspd += WAR_ORDER_TUNING.drum.aspdBonus;
          if (allyAspd > 1) cd = Math.max(220, Math.round(u.cooldownMs / allyAspd));
        } else if (u.side === 'enemy' && this.isMoonDomainActive()) {
          cd = Math.round(u.cooldownMs / CHUCUOI_TUNING.caydalentrang.enemyAtkSpeedMult);
        }
        u.impact = this.time + u.windupMs;
        u.actionEnd = this.time + Math.min(u.actionMs, cd);
        u.next = this.time + cd;
      }
      return;
    }

    if (holdingManualPos) return;

    let sp = u.speed;
    if (u.hero && this.cmdState?.dragon) sp *= SKILL_TUNING.longhoa.moveMult;
    if (u.hero && this.cmdState && this.time < this.cmdState.hasteUntil) sp *= CHUCUOI_TUNING.nguyetanh.hasteMult;
    if (u.side === 'ally' && this.isWarDrumActive()) sp *= 1 + WAR_ORDER_TUNING.drum.moveBonus;
    if (u.side === 'enemy') {
      if (this.time < u.slowedUntil) sp *= CHUCUOI_TUNING.tramcanhda.slowFactor;
      if (this.isMoonDomainActive()) sp *= CHUCUOI_TUNING.caydalentrang.enemyMoveMult;
    }

    this.stepToward(u, goalX, goalY, sp, dt);
  }

  /** Đòn trúng nhà chính phe địch (chế độ công thành). */
  private hitFoeCastle(u: DefenseUnit | null, raw: number): number {
    const fc = this.foeCastle;
    if (!fc || fc.hp <= 0 || raw <= 0) return 0;
    if (this.bastion?.alive) raw *= LANE.towerShieldTake;
    const dmg = Math.min(fc.hp, Math.max(1, Math.round((raw * 100) / (100 + fc.def))));
    fc.hp -= dmg;
    fc.hurtAt = this.time;
    this.events.push({ type: 'foeCastle', t: this.time, attacker: u?.id ?? -1, damage: dmg, hp: fc.hp });
    return dmg;
  }

  private resolve(u: DefenseUnit): void {
    if (u.target === FOE_CASTLE_TARGET) {
      let raw = u.atk;
      if (u.hero) {
        raw = this.commanderAtk() * (u.strike ? 1.45 : 1);
        this.gainEnergy(SKILL_TUNING.energy.perHit);
      } else {
        if (u.weakenUntil > this.time) raw *= WEAKEN_ATK_MULT;
        if (this.inAura(u)) raw *= 1 + COMMANDER.auraAtk;
      }
      if (raw > 0) this.hitFoeCastle(u, raw);
      return;
    }
    if (u.side === 'enemy' && u.target === CASTLE_TARGET) {
      let raw = u.atk;
      if (u.weakenUntil > this.time) raw *= WEAKEN_ATK_MULT;
      if (this.isFortified()) raw *= 1 - WAR_ORDER_TUNING.fortify.dmgReduce;
      const dmg = Math.min(this.castle.hp, Math.max(1, Math.round((raw * 100) / (100 + this.castle.def))));
      this.castle.hp -= dmg;
      this.castle.hurtAt = this.time;
      this.events.push({ type: 'castle', t: this.time, attacker: u.id, damage: dmg, hp: this.castle.hp });
      return;
    }
    if (u.side === 'ally' && (u.target === BASTION_TARGET || u.target === ENEMY_CASTLE_TARGET)) {
      const sX = u.target === BASTION_TARGET && this.bastion ? this.bastion.x : SIEGE_FIELD.enemyGateX;
      let raw = u.atk;
      if (u.hero && this.cmdState) {
        this.gainEnergy(SKILL_TUNING.energy.perHit);
        this.gainKaelStack();
        this.kaelLongMachHit();
        raw = this.commanderAtk() * (u.strike ? 1.45 : 1);
        if (this.cmdState.heroId === 'vanlong') {
          this.events.push({ type: 'heroFx', t: this.time, fx: 'waterJet', x: u.x, y: u.y, toX: sX, toY: LANE_MID, facing: 1 });
        }
      } else if (this.inAura(u)) {
        raw *= 1 + COMMANDER.auraAtk;
      }
      const dealt = this.damageEnemyStructure(u.target, raw, u);
      if (dealt > 0 && u.kind >= 0) {
        this.events.push({
          type: 'hit',
          t: this.time,
          attacker: u.id,
          target: u.target,
          damage: dealt,
          fromX: u.x,
          fromY: u.y,
          x: sX,
          y: LANE_MID,
          kind: u.kind,
          hits: [{ x: sX, y: LANE_MID }],
        });
      }
      return;
    }
    const sub = this.subByTarget(u.target);
    if (sub) {
      if (sub.alive) this.strikeSub(u, sub);
      return;
    }
    const tgt = this.unit(u.target);
    if (!tgt || !tgt.alive) return;

    // Đòn đánh thường của Tướng thống lĩnh: áp dụng nội tại, năng lượng, sóng Thánh Thể, ngọc Vân Long
    if (u.hero && this.cmdState) {
      const st = this.cmdState;
      this.gainEnergy(SKILL_TUNING.energy.perHit);
      let mult = 1;
      if (st.heroId === 'kael') {
        mult = u.swings % 2 === 1 ? SKILL_TUNING.basic.jabMult : SKILL_TUNING.basic.crossMult;
        this.gainKaelStack();
        this.kaelLongMachHit();
      } else if (st.heroId === 'lubu') mult = LUBU_TUNING.basic.mult;
      else if (st.heroId === 'chucuoi') {
        mult = CHUCUOI_TUNING.basic.mult;
        // Đòn đầu tiên sau Nguyệt Ảnh Lướt mạnh hơn.
        if (this.time <= st.empoweredUntil) {
          mult *= 1 + CHUCUOI_TUNING.nguyetanh.empoweredBonus;
          st.empoweredUntil = 0;
        }
        if (this.hasCommanderSkill('hoithocayda') && u.swings % CHUCUOI_TUNING.hoithocayda.everyHits === 0) {
          this.healCommander(u.maxHp * CHUCUOI_TUNING.hoithocayda.healPct);
        }
      } else if (st.heroId === 'diepham') {
        const step = (u.swings - 1) % 3;
        mult = DIEPHAM_TUNING.basic.mults[step];
        if (step === 2) tgt.x = Math.min(this.maxUnitX(), tgt.x + u.facing * DIEPHAM_TUNING.basic.knockbackPx);
      } else if (st.heroId === 'vanlong') {
        mult = VANLONG_TUNING.basic.mult;
        this.events.push({ type: 'heroFx', t: this.time, fx: 'waterJet', x: u.x, y: u.y, toX: tgt.x, toY: tgt.y, facing: u.facing });
      }

      if (u.strike) mult *= 1.45;
      this.dealHeroDamage(tgt, mult, { isWater: st.heroId === 'vanlong', gainPearl: st.heroId === 'vanlong' });

      // Đòn thống lĩnh lan hoặc sóng quyền Thánh Thể của Diệp Phàm
      if (st.heroId === 'diepham' && st.saint) {
        const w = DIEPHAM_TUNING.bangthien;
        this.events.push({ type: 'heroFx', t: this.time, fx: 'wave', x: u.x, y: u.y, toX: u.x + u.facing * w.waveRange, facing: u.facing });
        for (const o of this.enemies()) {
          if (o !== tgt && (o.x - u.x) * u.facing > 0 && Math.abs(o.x - u.x) <= w.waveRange && Math.abs(o.y - u.y) <= w.waveHalfY + 24) {
            this.dealHeroDamage(o, w.waveMult);
          }
        }
      } else if (u.strike) {
        for (const o of this.enemies()) {
          if (o !== tgt && Math.hypot(o.x - tgt.x, o.y - tgt.y) <= COMMANDER.strikeRadius) {
            this.dealHeroDamage(o, 0.85);
          }
        }
      }
      return;
    }

    if (u.heal && u.atk === 0) {
      const amount = Math.min(tgt.maxHp - tgt.hp, u.heal);
      tgt.hp += amount;
      this.events.push({ type: 'heal', t: this.time, unit: u.id, target: tgt.id, amount, fromX: u.x, fromY: u.y, x: tgt.x, y: tgt.y });
      return;
    }
    if (u.heal > 0 && u.atk > 0) {
      const ally = u.side === 'ally' ? this.weakestAlly() : this.weakestOf(u.side);
      if (ally) {
        const amount = Math.min(ally.maxHp - ally.hp, u.heal);
        ally.hp += amount;
        if (amount > 0) {
          this.events.push({ type: 'heal', t: this.time, unit: u.id, target: ally.id, amount, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y });
        }
      }
    }
    let raw = u.atk;
    if ((u.side === 'enemy' || this.lane) && u.weakenUntil > this.time) raw *= WEAKEN_ATK_MULT;
    if (this.inAura(u)) raw *= 1 + COMMANDER.auraAtk;
    const radius = u.aoeRadius;
    const victims = radius
      ? this.units.filter((o) => o.alive && o.side === tgt.side && Math.hypot(o.x - tgt.x, o.y - tgt.y) <= radius)
      : [tgt];
    let total = 0;
    const hits: { x: number; y: number }[] = [];
    const ed = u.enemyType ? ENEMY_TYPES[u.enemyType] : null;
    for (const v of victims) {
      total += this.damage(v, raw, undefined, u);
      hits.push({ x: v.x, y: v.y });
      if (u.weakenMs && v.side !== u.side) v.weakenUntil = this.time + u.weakenMs;
      if (ed && v.alive && v.kind !== SIEGE_RAM_KIND) {
        if (ed.stunMs) v.stunnedUntil = Math.max(v.stunnedUntil, this.time + ed.stunMs);
        if (ed.burnMs) {
          v.burnUntil = Math.max(v.burnUntil, this.time + ed.burnMs);
          v.burnTickAt = this.time + 1000;
          v.burnDmg = Math.max(1, Math.round(raw * 0.22));
        }
      }
    }
    if (total > 0) {
      this.events.push({ type: 'hit', t: this.time, attacker: u.id, target: tgt.id, damage: total, fromX: u.x, fromY: u.y, x: tgt.x, y: tgt.y, kind: u.kind, hits });
    }
  }

  /** Đòn của quái trúng Phó tướng; đòn lan trúng cả quân ta đứng quanh đó. */
  private strikeSub(u: DefenseUnit, sub: AllyHeroUnit & { reviveAt: number }): void {
    const raw = u.atk * (u.weakenUntil > this.time ? WEAKEN_ATK_MULT : 1);
    const { x, y } = sub;
    const near = (o: { x: number; y: number }) => u.aoeRadius > 0 && Math.hypot(o.x - x, o.y - y) <= u.aoeRadius;
    const victims: GuardFoe[] = u.aoeRadius > 0 ? this.guardFoes().filter((f) => f === sub || near(f)) : [sub];
    let total = 0;
    const hits: { x: number; y: number }[] = [];
    for (const f of victims) {
      total += this.hurtGuardFoe(f, raw, u);
      hits.push({ x: f.x, y: f.y });
    }
    if (total > 0) this.events.push({ type: 'hit', t: this.time, attacker: u.id, target: u.target, damage: total, fromX: u.x, fromY: u.y, x, y, kind: u.kind, hits });
  }

  /** Trừ máu theo phòng thủ của mục tiêu (kèm né/gạt/khiên/bất tử của tướng), gục thì phát sự kiện. */
  private damage(v: DefenseUnit, raw: number, overrideDef?: number, attacker?: DefenseUnit, move?: string): number {
    if (!v.alive || v.immune) return 0;
    if (v.guard?.dragon) {
      // Kael trấn thủ dạng rồng: giáp của Long Hóa, và Long Bộ Tá Lực gạt đòn rồi phản khi kẻ đánh ở gần.
      const m = dragonMods({ dragon: true, hp: v.hp, maxHp: v.maxHp });
      const taluc = SKILL_TUNING.taluc;
      if (attacker && this.heroRand() < taluc.chance) {
        this.guardQueue.push({ type: 'parry', t: this.time, allyId: v.id, x: v.x, y: v.y });
        this.schedule(taluc.counterDelay, 0, () => {
          if (!v.alive || !attacker.alive || this.sdist(v, attacker) > v.range * m.range * 1.8) return;
          const dealt = this.hurtGuardFoe(attacker, v.atk * m.atk * taluc.counterMult, v);
          this.guardQueue.push({ type: 'hit', t: this.time, allyId: v.id, heroId: 'kael', fromX: v.x, fromY: v.y, x: attacker.x, y: attacker.y, damage: dealt });
        });
        return 0;
      }
      overrideDef = (overrideDef ?? v.def) * m.def;
    }

    if (attacker && attacker.side !== v.side) {
      // Chiến ý (Chiến Cổ): lính, thức thần phe ta gây thêm sát thương. Công tướng thống lĩnh đã tính ở commanderAtk.
      if (!attacker.hero) raw *= rallyDamage(attacker, this.time);
      // Trừ tà: thức thần bị đánh mạnh hơn. Boss và quái tinh anh khắc chế thức thần và hút máu.
      raw *= exorciseDamageMult(v, this.time, !!v.shiki);
      if (FOE_COUNTERS.enabled && !attacker.shiki && attacker.side === 'enemy' && (this.isBossUnit(attacker) || (attacker.eliteMult ?? 1) > 1)) {
        if (v.shiki) raw *= 1 + FOE_COUNTERS.shikiBonus;
        applyMark(v, 'grievous', this.time + FOE_COUNTERS.grievousMs);
      }
    }

    // Phòng vệ đặc biệt của Tướng thống lĩnh
    if (v.hero && this.cmdState) {
      const st = this.cmdState;
      if (this.time < st.invulnUntil || this.time < st.dodgeUntil) {
        this.events.push({ type: 'heroFx', t: this.time, fx: 'dodge', x: v.x, y: v.y });
        return 0;
      }
      // Long Bộ Tá Lực: Kael dạng rồng có 60% gạt đòn và phản quyền ngay lập tức
      if (st.dragon && this.hasCommanderSkill('longlan') && this.heroRand() < SKILL_TUNING.taluc.chance) {
        this.events.push({ type: 'heroFx', t: this.time, fx: 'parry', x: v.x, y: v.y, facing: v.facing });
        if (attacker && attacker.alive) {
          this.dealHeroDamage(attacker, SKILL_TUNING.taluc.counterMult);
        }
        return 0;
      }
      if (st.heroId === 'chucuoi' && this.hasCommanderSkill('hoithocayda')) {
        raw *= 1 - CHUCUOI_TUNING.hoithocayda.dmgReduce;
      }
      this.gainEnergy(SKILL_TUNING.energy.perHurt);
      const effDef = overrideDef ?? this.commanderDef();
      let dmg = absorbWard(v, Math.max(1, Math.round((raw * 100) / (100 + effDef))), this.time);
      if (dmg <= 0) return 0;
      if (st.shield > 0) {
        const absorbed = Math.min(st.shield, dmg);
        st.shield -= absorbed;
        dmg -= absorbed;
        if (st.shield <= 0) this.events.push({ type: 'heroFx', t: this.time, fx: 'shield', x: v.x, y: v.y, on: false });
        if (dmg <= 0) return 0;
      }
      dmg = Math.min(v.hp, dmg);
      v.hp -= dmg;
      v.hurtAt = this.time;
      if (v.hp <= 0) {
        // Kim Huyết Bất Diệt của Diệp Phàm: hồi sinh ngay tại chỗ 1 lần mỗi trận với 30% máu
        if (st.heroId === 'diepham' && !st.reviveUsed && this.hasCommanderSkill('kimhuyet')) {
          st.reviveUsed = true;
          v.hp = Math.max(1, Math.round(v.maxHp * DIEPHAM_TUNING.kimhuyet.reviveHpPct));
          st.invulnUntil = this.time + DIEPHAM_TUNING.kimhuyet.invulnMs;
          this.events.push({ type: 'heroFx', t: this.time, fx: 'revive', x: v.x, y: v.y, amount: v.hp });
          return dmg;
        }
        if (st.cast) {
          this.cancelToken(st.cast.token);
          st.cast = null;
        }
        st.dragon = false;
        st.saint = false;
        // Megumi gục: các thức thần khác về bóng, riêng Mahoraga ở lại sân đánh tiếp (vẫn chiếm ô, Megumi hồi sinh không gọi thêm được).
        if (st.heroId === 'megumi') this.recallAllShiki('mahoraga');
        v.alive = false;
        v.deadAt = this.time;
        v.impact = 0;
        v.reviveAt = this.time + COMMANDER.reviveMs;
        this.events.push({ type: 'death', t: this.time, unit: v.id, side: v.side, x: v.x, y: v.y });
        this.events.push({ type: 'commander', t: this.time, unit: v.id, state: 'down', x: v.x, y: v.y });
      }
      return dmg;
    }

    const def = (overrideDef ?? v.def) * defFactor(v, this.time);
    let dmg = Math.max(1, Math.round((raw * 100) / (100 + def)));
    if (v.shiki?.adapt) {
      // Thích Nghi của Mahoraga: mỗi loại kẻ đánh trúng nhiều lần thì giảm dần sát thương của loại đó.
      const ad = applyAdapt(v.shiki.adapt, move ?? attacker?.enemyType ?? attacker?.look ?? 'other', dmg);
      dmg = adaptedDamage(v, this.time, dmg, ad.damage);
      if (ad.notch !== null) this.events.push({ type: 'adapt', t: this.time, unit: v.id, level: ad.notch });
    }
    dmg = absorbWard(v, dmg, this.time);
    if (dmg <= 0) return 0;
    dmg = Math.min(v.hp, dmg);
    v.hp -= dmg;
    v.hurtAt = this.time;
    if (v.hp <= 0) {
      v.alive = false;
      v.deadAt = this.time;
      v.impact = 0;
      if (v.side === 'enemy') {
        this.defeated++;
        this.killBounty(v);
      }
      this.events.push({ type: 'death', t: this.time, unit: v.id, side: v.side, x: v.x, y: v.y });
      if (v.shiki) this.onShikiDeath(v);
      if (v.guard) {
        v.guard.dragon = false;
        if (v.guard.heroId === 'megumi') this.recallAllShiki('mahoraga', 'enemy');
      }
    }
    return dmg;
  }

  /** Trang bị đặc biệt: tướng thống lĩnh dùng khi bấm (hoặc tự động), Phó tướng hồi xong là dùng. */
  private itemTick(): void {
    if (!this.itemSquad.size) return;
    const c = this.commander;
    const world = {
      holder: (owner: HeroId): ItemHolder<ItemUnitLike> | null => {
        if (c && this.cmdState?.heroId === owner) return c.alive ? { unit: c, atk: this.commanderAtk(), lead: true } : null;
        const a = this.allyHeroes.find((x) => x.heroId === owner && x.alive);
        return a ? { unit: a, atk: a.atk * dragonMods(a).atk, lead: false } : null;
      },
      foes: () => this.units.filter((u) => u.alive && u.side === 'enemy' && !u.immune),
      friends: (): ItemUnitLike[] => [...this.units.filter((u) => u.alive && u.side === 'ally' && !u.immune), ...this.allyHeroes.filter((a) => a.alive)],
      isShiki: (u: ItemUnitLike) => !!(u as DefenseUnit).shiki,
      isBoss: (u: ItemUnitLike) => this.isBossUnit(u as DefenseUnit),
      hurt: (u: ItemUnitLike, raw: number) => this.damage(u as DefenseUnit, raw, undefined, undefined, 'item'),
      stun: (u: ItemUnitLike, until: number) => {
        const t = u as DefenseUnit;
        t.stunnedUntil = Math.max(t.stunnedUntil, until);
      },
      slow: (u: ItemUnitLike, until: number) => {
        const t = u as DefenseUnit;
        t.slowedUntil = Math.max(t.slowedUntil, until);
      },
      heal: (u: ItemUnitLike, amount: number) => {
        const got = Math.max(0, Math.min(u.maxHp - u.hp, Math.round(amount * healFactor(u, this.time))));
        u.hp += got;
        return got;
      },
      revive: (pct: number) => {
        // Tướng thống lĩnh đang gục đứng dậy trước, sau đó tới Phó tướng gục gần nhất.
        if (c && !c.alive && this.cmdState) {
          c.reviveAt = this.time;
          this.reviveCommander();
          c.hp = Math.max(1, Math.round(c.maxHp * pct));
          return { id: c.id, x: c.x, y: c.y, amount: c.hp };
        }
        const down = this.allyHeroes.filter((a) => !a.alive).sort((p, q) => q.deadAt - p.deadAt)[0];
        if (!down) return null;
        down.alive = true;
        down.hp = Math.max(1, Math.round(down.maxHp * pct));
        down.actionKind = null;
        down.impact = 0;
        return { id: down.id, x: down.x, y: down.y, amount: down.hp };
      },
      auto: this.autoSkill,
    };
    for (const cast of this.itemSquad.tick(this.time, world)) {
      this.events.push({ type: 'item', t: this.time, item: cast.item, owner: cast.owner, x: cast.x, y: cast.y, targets: cast.targets });
    }
  }

  /** Hồi chiêu các trang bị (giao diện). */
  itemStatus(): ItemStatus[] {
    return this.itemSquad.status(this.time);
  }

  /** Trang bị của tướng thống lĩnh, null nếu chưa gắn. */
  leadItem(): ItemStatus | null {
    const id = this.cmdState?.heroId;
    return id ? (this.itemStatus().find((s) => s.owner === id) ?? null) : null;
  }

  /** Người chơi bấm dùng trang bị của tướng thống lĩnh (phím V). */
  requestItem(): { ok: true } | { ok: false; reason: string } {
    const c = this.commander;
    const id = this.cmdState?.heroId;
    if (!c || !id) return { ok: false, reason: 'Chưa có tướng thống lĩnh' };
    if (!c.alive) return { ok: false, reason: 'Tướng đang gục' };
    return this.itemSquad.trigger(id, this.time);
  }

  /** Bảo vệ thành / Tử Thủ có mỏ: quái gục thưởng vàng (tinh anh gộp nhiều con thì nhân lên). */
  private killBounty(v: DefenseUnit): void {
    if (!this.economy || !v.enemyType) return;
    const amount = Math.round(KILL_GOLD[v.enemyType] * (v.eliteMult ?? 1));
    if (amount <= 0) return;
    this.gold += amount;
    this.goldFromKills += amount;
    this.events.push({ type: 'gold', t: this.time, side: 'ally', amount, x: v.x, y: v.y });
  }

  private finish(outcome: DefenseResult['outcome']): void {
    this.ended = true;
    this.spawnQueue = [];
    this.scheduled = [];
    this.clones.length = 0;
    const base: DefenseResult = {
      outcome,
      stage: this.stage,
      totalWaves: this.mode === 'endless' ? this.wave : this.totalWaves,
      wavesCleared: this.waveCleared,
      time: this.time,
      castleHp: Math.max(0, this.castle.hp),
      castleMaxHp: this.castle.maxHp,
      summoned: this.summoned,
      defeated: this.defeated,
      ...(this.foeCastle ? { foeCastleHp: Math.max(0, this.foeCastle.hp), foeCastleMaxHp: this.foeCastle.maxHp, goldMined: this.goldMined } : {}),
    };
    if (this.mode !== 'defense') {
      base.mode = this.mode;
      if (this.enemyCastle) {
        base.enemyCastleHp = Math.max(0, this.enemyCastle.hp);
        base.enemyCastleMaxHp = this.enemyCastle.maxHp;
        base.bastionDestroyed = !this.bastion?.alive;
      }
    }
    this.result = base;
    this.events.push({ type: 'end', t: this.time, result: this.result });
  }
}
