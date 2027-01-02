/** Kiểu dữ liệu, hằng số và hàm nhỏ dùng chung cho Bảo vệ thành và Công thành (DefenseSim và các module trong battle/defense). */
import type { OutpostKind } from '../../config/outposts';
import { type HeroId } from '../../config/heroes';
import type { CivId } from '../../config/civilizations';
import { MEGUMI_TUNING, type ShikigamiId } from '../../config/megumi';
import { type AdaptState } from '../../systems/shikigami';
import { type AllyKitSkill } from '../../config/allyKit';
import { type TeamMemberSpec } from '../../config/teamSynergy';
import type { AllyHeroUnit, ShikiFxKind } from '../BattleSim';
import type { HeroCueKind } from '../arena/types';
import { type CloudPlan } from '../../heroes/wukongArt';
import { FIELD, type DefenseMode, type EnemyType, type WarOrderSlot } from '../../config/defense';
import { type LaneFoe, type LaneOrder } from '../../config/lane';
import { type CounterMarks } from '../../config/counters';
import type { FortBuild, FortEventAct, FortPiece, FortRoute, FortType } from '../../config/fort';
import type { ForestUnitId } from '../../config/forest';
import type { GiantForm } from '../../config/giant';
import type { ItemId } from '../../config/equipment';
import { type ItemSpec } from '../../systems/itemSquad';


export const DEF_STEP_MS = 10;
/** Cỡ vẽ thức thần ở sân này so với Đấu trường. */
export const DEFENSE_SHIKI_SIZE = MEGUMI_TUNING.scale.defense / MEGUMI_TUNING.scale.arena;
export const DEF_MAX_FRAME_MS = 250;
/** Thân quái/lính đã gục được giữ lại để hiển thị mờ dần. */
/** Mã Phó tướng bắt đầu từ số này. */
export const SUB_ID_BASE = 2000;
/** Quái ở trận thủ thành bỏ đường ra đánh phe ta trong bán kính này. */
export const ENEMY_AGGRO_PX = 165;
export const DEAD_KEEP_MS = 900;
/** Mã mục tiêu đặc biệt: thành ta, trụ hộ thành địch và pháo đài chính của địch. */
export const CASTLE_TARGET = 0;
export const BASTION_TARGET = -10;
export const ENEMY_CASTLE_TARGET = -11;
/** Mã mục tiêu đặc biệt: nhà chính phe địch (chế độ công thành). */
export const FOE_CASTLE_TARGET = -5;
/** Mã mục tiêu đặc biệt: trại lính trung lập giữa sân. */
export const CAMP_TARGET = -12;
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
  | 'chase'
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
  /** La Hầu nuốt chửng mặt trời. */
  | 'swallow'
  /** Kael: Bão Quyền (hình người) và Pháp Tướng Quyền (chiêu kết thúc dạng rồng). */
  | 'storm'
  | 'avatar'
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
  /** Chiêu đứng tại chỗ: toX/toY chỉ là hướng nhắm, hết chiêu không dời tướng tới đó. */
  anchored?: boolean;
}

export interface DefenseClone {
  id: number;
  /** Ngộ Không đang làm Phó tướng hoặc tướng địch thả ra. Thiếu: của tướng đang cầm. */
  ownerId?: number;
  /** Cấp của người thả, để vẽ đúng bậc tranh. */
  level: number;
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

export interface CommanderState extends GiantForm {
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
  /** Gia Cát Lượng: số ngọn đèn Thất Tinh còn cháy. */
  lamps?: number;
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
    /** Kael đã bấm Bách Liệt Quyền (Cuồng Long khi là rồng): ra đòn khi có địch trong tầm gọi (`KAEL.flurry`), giữ lệnh tới `comboUntil`. */
    combo: boolean;
    comboUntil: number;
    /** Phím chiêu bấm lúc đang dở chiêu trước (tướng có `queues`): xong chiêu đó thì ra ngay. */
    next?: 1 | 2 | 3;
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
  /** Thợ mỏ ở Bảo vệ thành: quái không nhắm và không gây sát thương được. */
  immune?: boolean;
  /** Quái tinh anh gộp từ nhiều con: hệ số máu/đánh (thưởng vàng nhân theo). */
  eliteMult?: number;
  /** Tướng trấn thủ của địch ở Công thành: ra trận giữ cổng, dùng đủ bộ chiêu và hồi sinh khi thành còn đứng. */
  guard?: GuardState;
  /** Thức thần của Megumi (kind SHIKI_KIND): bộ não riêng, không đi qua act(). */
  shiki?: ShikiBrain;
  /** Công sự trên sân ba ngả (config/fort.ts): đứng yên, không đi qua act(). */
  struct?: FortBuild;
  /** Công trình trên sân làng: đòn của lính và quái nhân chừng này. Tướng, phó tướng, thức thần đánh đúng sức thật. */
  troopTaken?: number;
  /** Sân ba ngả: đường đang đi theo (toạ độ y của ngả). */
  routeY?: number;
  /** Bị Cóc trói chân: đứng yên tới mốc này (vẫn đánh được). */
  rootedUntil?: number;
  /** Quái và boss của Thú triều trên sân làng (config/tide.ts). */
  beast?: ForestUnitId;
  /** Chảy máu do Ngọc Khuyển cắn: mốc hết, mốc tick kế tiếp và thức thần gây ra. */
  bleedUntil?: number;
  bleedNext?: number;
  bleedBy?: number;
}

/** Trạng thái riêng của một thức thần trên sân (Bảo vệ thành, Công thành). */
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
  /** Mahoraga: số lần bị Long Bộ Tá Lực gạt đòn (thích nghi dần, xem MEGUMI_TUNING.parryAdapt). */
  parryAdapt?: number;
}

export interface GuardState extends GiantForm {
  heroId: HeroId;
  slot: number;
  homeX: number;
  homeY: number;
  cd: number[];
  cast: AllyKitSkill | null;
  action: 'basic' | 'skill1' | 'skill2' | 'skill3' | null;
  nextAssist: number;
  reviveAt: number;
  foe: GuardFoe | null;
  /** Kael trấn thủ đã hóa rồng (đấu người chơi). */
  dragon: boolean;
  /** Số nhịp còn lại của chiêu đánh nhiều nhịp. */
  hitsLeft: number;
}

export type GuardFoe = DefenseUnit | (AllyHeroUnit & { reviveAt: number });

/** Tướng trấn thủ: để ý kẻ địch trong chừng này quanh chỗ đứng, hồi sinh sau chừng này. */
export const GUARD_ZONE = 620;
export const GUARD_REVIVE_MS = 35_000;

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
  /** Kẻ đánh đang mờ mắt nên đánh trượt. */
  | 'miss'
  | 'parry'
  | 'transform'
  | 'saint'
  | 'revive'
  | 'moonDomain'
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
  | { type: 'hit'; t: number; attacker: number; target: number; damage: number; fromX: number; fromY: number; x: number; y: number; kind: number; hits: { x: number; y: number }[]; strike?: boolean; crit?: boolean; slot?: 1 | 2 | 3 }
  | { type: 'heal'; t: number; unit: number; target: number; amount: number; fromX: number; fromY: number; x: number; y: number }
  | { type: 'arrow'; t: number; target: number; damage: number; fromX: number; fromY: number; x: number; y: number }
  | { type: 'castle'; t: number; attacker: number; damage: number; hp: number }
  | { type: 'death'; t: number; unit: number; side: DefenseSide; x: number; y: number }
  | { type: 'wave'; t: number; wave: number }
  | { type: 'commander'; t: number; unit: number; state: 'enter' | 'down' | 'revive'; x: number; y: number }
  | { type: 'heroSkill'; t: number; unit: number; heroId: HeroId; kind: CommanderSkillKind; slot?: 1 | 2 | 3 | 4; x: number; y: number; toX: number; toY: number; facing: 1 | -1 }
  | { type: 'heroFx'; t: number; fx: DefenseHeroFxKind; x: number; y: number; toX?: number; toY?: number; amount?: number; on?: boolean; facing?: 1 | -1; delay?: number }
  /** Nhịp riêng trong chiêu của tướng thống lĩnh, ý nghĩa như `heroCue` ở Đấu trường. */
  | { type: 'heroCue'; t: number; unit: number; heroId: HeroId; cue: HeroCueKind; x: number; y: number; toX: number; toY: number; n: number; ms: number }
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
  | { type: 'adapt'; t: number; unit: number; level: number; parry?: boolean }
  | { type: 'totality'; t: number; unit: number; stacks: number }
  | { type: 'pilot'; t: number; unit: number; on: boolean }
  | { type: 'fort'; t: number; act: FortEventAct; site: number; fort: FortType; side: DefenseSide; x: number; y: number; toX?: number; toY?: number; radius?: number }
  | { type: 'engine'; t: number; unit: number; x: number; y: number }
  /** Điểm tranh chấp: chiếm được, mất, trại trúng đòn, trại mở lại, có lính theo phe. */
  | { type: 'outpost'; t: number; kind: OutpostKind; act: 'take' | 'lose' | 'hit' | 'open' | 'troop'; side: DefenseSide; x: number; y: number; amount?: number }
  | { type: 'end'; t: number; result: DefenseResult };

export interface DefenseConfig {
  /** Chế độ trận: 'defense' (Bảo vệ thành 5 đợt), 'siege' (Công thành chiến 2 thành). */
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
  /** Megumi giữ thành: đứng gần thành mình, tự gọi thức thần và giữ Trấn Bóng, thức thần lên đánh. */
  megumiHold?: boolean;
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
   * Bảo vệ thành có mỏ vàng: thợ mỏ đào vàng, quái gục thưởng vàng,
   * lính và Quân lệnh chỉ mua bằng vàng trong trận. Công thành (lane) luôn có mỏ.
   */
  economy?: boolean;
  /** Có Ân Điển giữa trận (config/blessings.ts). Trận đứng yên khi đang chờ chọn. */
  blessings?: boolean;
  /** Thức thần Megumi đã thu phục (bỏ trống: chỉ có Ngọc Khuyển). */
  shikigami?: Partial<Record<ShikigamiId, boolean>>;
  /** Tướng bên địch dùng đúng bộ chiêu thật như Phó tướng: Kael hóa rồng, Megumi gọi thức thần, Chú Cuội mở Lãnh Địa Mặt Trăng. */
  foeFullKit?: boolean;
  /** Thức thần của Megumi bên địch (bỏ trống: chỉ có Ngọc Khuyển). */
  foeShikigami?: readonly ShikigamiId[];
  /** Trang bị đặc biệt của các tướng trong đội (config/equipment.ts). */
  items?: readonly ItemSpec[];
  /**
   * Sân ba ngả có công sự (config/fort.ts). Thủ thành: `ally` là công sự phe ta và quái đi theo ngả.
   * Trận có `lane`: `enemy` là công sự phe địch, phe ta chọn ngả và gọi khí tài. Bỏ trống là luật cũ.
   */
  fort?: FortSetup;
}

export interface FortSetup {
  ally?: readonly FortPiece[];
  enemy?: readonly FortPiece[];
  /** Cấp Thành chính quyết định sức công sự phe địch. */
  enemyLevel?: number;
  /** Ngả quân ta đi lúc mở trận (bỏ trống: chia đều ba ngả). */
  route?: FortRoute | null;
  /** Loại lính theo phe ta khi giữ làng hoặc hạ trại (mã kind, lấy lần lượt). */
  militia?: readonly number[];
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LANE_MID = (FIELD.laneTop + FIELD.laneBottom) / 2;
/** Khoảng quân ta phải dừng trước Trụ Hộ Thành / cổng thành địch khi công trình còn đứng. */
export const SIEGE_WALL_GAP = 40;
/** Công thành: lính đỡ đòn trong bán kính này kéo đòn của phe kia về mình. */
export const TAUNT_PULL = 230;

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
  /** Đánh làng: tướng còn ở ngoài, chưa được thả vào sân. */
  waiting?: boolean;
}
