import { triSheetScale } from '../config/triSkillHeroes';
import { formatNumber } from '../utils/format';
import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { HitFeel, impactOf } from '../battle/HitFeel';
import { PROLOGUE } from '../config/prologue';
import { ArmyRenderer, preloadArmyAssets, type ArmySource, type TroopView } from '../battle/ArmyRenderer';
import { pickAutoSummonKind } from '../battle/autoBattle';
import { ARENA, BattleSim, clampDrop, type BattleEvent, type Unit } from '../battle/BattleSim';
import { preloadSubHeroes, SubHeroRenderer } from '../battle/SubHeroRenderer';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { EnemyRig } from '../battle/EnemyRig';
import { ensureForestSheets, SheetRig, sheetKey } from '../battle/SheetRig';
import { shakeScreen, SHAKE_PX } from '../battle/screenShake';
import { fightSettings } from '../battle/fightSettings';
import {
  ADVENTURE_MAX_STAGE,
  adventureEnemies,
  adventureStage,
  adventureStageLabel,
  adventureUnits,
} from '../config/campaign';
import { ARENA_ROSTERS, FOREST_UNITS, forestIdOf, rosterUnits, skillDef, type ArenaRosterId, type ForestUnitId } from '../config/forest';
import { FightFx } from '../battle/FightFx';
import { createFightTextures } from '../battle/fightTextures';
import { HeroPerformer, type PerformCtx } from '../battle/HeroPerformer';
import { HERO_VFX_KEYS, HeroSheetRig, isSheetHero, preloadSheetHero, type SheetHeroAnim, type SheetHeroId } from '../battle/HeroSheetRig';
import { preloadShikigami, shikiHeight, ShikigamiRenderer } from '../battle/ShikigamiRenderer';
import { MEGUMI_CHANNEL_POSE, SHIKIGAMI, TAMING_BOSS, type ShikigamiId } from '../config/megumi';
import { KaelRig } from '../battle/KaelRig';
import { WukongPerformer, wukongCues, type WkPerformCtx } from '../battle/WukongPerformer';
import { WukongRig } from '../battle/WukongRig';
import { CHUCUOI_TUNING, chucuoiAscendLift } from '../config/chucuoi';
import { DIEPHAM_TUNING, diephamLeapLift, diephamStompLift } from '../config/diepham';
import { VANLONG_TUNING } from '../config/vanlong';
import { formKey, HEROES, heroTierOf, SKILL_TUNING, type HeroId } from '../config/heroes';
import { LUBU_TUNING, lubuLeapLift } from '../config/lubu';
import { WUKONG_TUNING } from '../config/wukong';
import { allWukongFrames, cloudFlight, preloadWukongFrames, wukongFrameFor, type WukongState } from '../heroes/wukongArt';
import { bus } from '../core/EventBus';
import { actionCues, actionPose, cuesBetween, type HeroActionKind } from '../heroes/actions';
import { restPose, type HitKind } from '../heroes/combo';
import { allFrames, frameMeta, poseFrame, preloadKaelFrames, texKey, type FormKey } from '../heroes/kaelArt';
import { ArenaHud } from '../ui/arena/ArenaHud';
import { SummonMenu } from '../ui/army/SummonMenu';
import { LanePanel } from '../ui/defense/LanePanel';
import { laneTroopCost } from '../config/lane';
import { ARENA_ECONOMY } from '../config/battleGold';
import LANE_ART from '../config/laneArt.json';
import { factionTroops, MAX_TROOPS, troopDef } from '../config/army';
import { game } from '../core/GameContext';
import { adventureBest, adventureNextStage, grantAdventureStage, grantTowerFloor, towerNextFloor } from '../systems/DailyQuestManager';
import { TILE_WAVE_TIME_MS, tileArmy, tileEnemies, tileUnits, tileWaves, type TileArmy, type TileDef } from '../config/territory';
import { TOWER_MAX_FLOOR, towerEnemies, towerFloorLabel, towerLevel, towerUnits } from '../config/tower';
import { toast } from '../ui/Toast';
import { ItemStrip } from '../ui/itemStrip';
import { playItemCast } from '../battle/itemFx';

/**
 * Đấu trường PvE. Dữ liệu trận nằm trong BattleSim, tách khỏi vương quốc: không đọc hay ghi bản lưu
 * ngoài việc đọc cấp tướng lúc vào trận.
 */

export interface ArenaData {
  level: number;
  dev: boolean;
  /** Tướng dẫn đầu đội hình ra trận. Mặc định Kael. */
  heroId?: HeroId;
  /** Các Phó tướng (ô 2–5 trong đội hình) xuất chiến trợ chiến. */
  allies?: TeamMemberSpec[];
  /** Đội hình đối thủ mặc định khi vào từ bản đồ Viễn chinh. */
  roster?: ArenaRosterId;
  /** Bật sẵn chế độ dùng thử kỹ năng. */
  trial?: boolean;
  /** Tầng Tháp thử thách; có giá trị thì bỏ qua `roster`. */
  tower?: number;
  /** Ải của chế độ Vượt ải (1..20). */
  campaign?: number;
  /** Mã ô đất Viễn chinh lãnh thổ đang đánh chiếm; có giá trị thì bỏ qua `roster` và `tower`. */
  tile?: string;
  /** Ải Thu Phục của Megumi: Megumi dẫn đầu đấu với thức thần này (Phó tướng trợ chiến), thắng thì thu phục. */
  taming?: ShikigamiId;
  /** Đối luyện: tướng này của chính người chơi đứng phe đối thủ, máy điều khiển. Một đấu một, không tính thưởng. */
  duel?: { heroId: HeroId; level: number };
  /** Trận mở đầu cho người mới (config/prologue.ts): tướng của phe ở cấp 100, đánh ngay, không lưu gì. */
  prologue?: boolean;
}


const WK_STATES: WukongState[] = ['staff', 'cloud', 'spin', 'clone', 'havoc'];
const WK_FADE_MS = 320;

const BASE = 0.6;
const POST_END_MS = 2600;
/**
 * Lớp tối của Long Thần Nhất Quyền: trên viền tối (4700), dưới thanh máu (4790+) và hiệu ứng (5000).
 * Kael và bóng rồng được vẽ trên lớp này trong lúc dừng hình.
 */
const CINE_DIM_DEPTH = 4740;
const CINE_SPIRIT_DEPTH = 4750;
const CINE_HERO_DEPTH = 4760;
/** Độ cao địch bị đấm móc hất lên (px ở cỡ gốc). */
const UPPER_LIFT = 70;
/**
 * Long Bộ Tá Lực né kiểu boxer: giật đầu vào thế slip thật nhanh (PARRY_SNAP_MS), giữ thế cho tới cú phản,
 * đấm phản (COUNTER_SHOW_MS), rồi về thế thủ. Thứ tự slip luân phiên: ra ngoài, vào trong, cúi luồn.
 */
const PARRY_SNAP_MS = 55;
const PARRY_MS = 320;
const COUNTER_SHOW_MS = 150;
const SLIP_FRAMES = ['dragon_slipOut', 'dragon_slipIn', 'dragon_duck'] as const;
/** Dịch người theo từng kiểu slip (px ở cỡ gốc, dương là về phía trước). */
const SLIP_SHIFT = [-6, 8, 2];
/** Cú phản sau từng kiểu slip: móc ngắn sau slip ra ngoài và sau cúi luồn, đấm thẳng tay sau khi slip vào trong. */
const COUNTER_FRAMES = ['dragon_hook', 'dragon_crossRm', 'dragon_hook'] as const;

/** Bề ngang sàn nhìn thấy trên màn hẹp. */
/** Trộn hai màu #rrggbb theo tỉ lệ k (0: màu a, 1: màu b). */
function mixHex(a: string, b: string, k: number): string {
  const p = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const t = Math.max(0, Math.min(1, k));
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}
/** Màn hẹp chỉ thấy chừng này đơn vị ngang quanh trận (camera đi theo). Nhỏ hơn thì nhân vật to hơn trên điện thoại. */
const NARROW_VIEW_W = 520;
/** Phần đáy màn hẹp (px CSS) dành cho nút kỹ năng và bảng triệu hồi. */
const NARROW_BOTTOM_UI = 170;
/** Phần đáy màn rộng (px CSS) mà sàn đấu không được lấn xuống. */
/** Thời gian quái bật lùi rồi trở lại chỗ cũ (ms trận). */
const KNOCK_MS = 420;
const WIDE_BOTTOM_UI = 150;
const BOSS_INTRO_MS = 1500;
/** Tranh nền đấu trường (gói tranh 06/12) và tỉ lệ phóng để sân đá trong tranh phủ vùng đứng của trận. */
const ARENA_BG = 'bg-arena';
/** Mỏ vàng và thợ mỏ dùng chung tranh với trận thủ thành. */
const LANE_MINE = 'lane-mine';
const LANE_MINER = 'lane-miner';
const ARENA_MINE_H = 112;
const ARENA_MINER_SCALE = 0.62;
/** Nền Chương 2 · Hang Nham Thạch, cùng bố cục với nền đấu trường. */
const LAVA_BG = 'bg-lava';
/** Nền chung của mọi Ải Thu Phục. */
const TAMING_BG = 'bg-taming';
/** Quái thuộc Chương 2: trận có chúng thì dùng nền hang nham thạch. */
const LAVA_UNITS: ReadonlySet<ForestUnitId> = new Set(['salamander', 'lavaGolem', 'infernoLord']);
const ARENA_BG_SCALE = 1.9;

/**
 * Trạng thái vẽ riêng của một tướng. Tướng địch (Viễn chinh) dùng lại toàn bộ hàm vẽ của tướng người chơi:
 * `withFoeView` đổi các trường này sang bản của tướng địch trong lúc vẽ và phát hiệu ứng.
 */
interface HeroView {
  heroId: HeroId;
  level: number;
  heroRig: KaelRig;
  sheetHeroRig: HeroSheetRig | null;
  parryAt: number;
  parrySide: number;
  counterAt: number;
  counterSide: number;
  actionToken: number;
  lastCueT: number;
  saintSince: number;
  shAnimState: { anim: SheetHeroAnim; since: number };
  comboTally: { token: number; hits: number; total: number };
  lastRampageSfx: number;
}
const VIEW_KEYS = [
  'heroId',
  'level',
  'heroRig',
  'sheetHeroRig',
  'parryAt',
  'parrySide',
  'counterAt',
  'counterSide',
  'actionToken',
  'lastCueT',
  'saintSince',
  'shAnimState',
  'comboTally',
  'lastRampageSfx',
] as const;

export class ArenaScene extends Phaser.Scene {
  private sim: BattleSim | null = null;
  private hud!: ArenaHud;
  private fx!: FightFx;
  private perf!: HeroPerformer;
  private heroRig!: KaelRig;
  private enemyRigs = new Map<number, EnemyRig>();
  /** Quái rừng có tranh sprite sheet. */
  private sheetRigs = new Map<number, SheetRig>();
  private roster: ArenaRosterId = 'training';
  /** Tầng Tháp thử thách đang đánh, null nếu không phải trận tháp. */
  private tower: number | null = null;
  /** Ải của Chiến dịch Vượt ải đang đánh (1..20), null nếu không phải trận vượt ải. */
  private campaign: number | null = null;
  private tile: TileDef | null = null;
  private taming: ShikigamiId | null = null;
  private duel: { heroId: HeroId; level: number } | null = null;
  /** Ô trang bị đặc biệt trong trận (ô của Chủ tướng bấm được). */
  private itemStrip = new ItemStrip(() => this.useItem());
  private shikiR: ShikigamiRenderer | null = null;
  private autoStartTimer: Phaser.Time.TimerEvent | null = null;
  private availableKinds: number[] = [];
  /** Dùng thử toàn bộ kỹ năng: không lưu, không tốn tài nguyên. */
  private trial = false;
  private prologue = false;
  /** Trận tập cho người mới: tướng tự chạy và đánh thường, chiêu để người chơi tự bấm. */
  private guided = false;
  private feel = new HitFeel();
  /** Thời gian còn lại của màn boss xuất hiện (ms thực); trận đứng yên trong lúc này. */
  private introLeft = 0;
  private hadIntro = false;
  private camZoom = 1;
  /** Camera phóng vào: mức hiện tại, và điểm đang hướng tới. */
  private camKick = 0;
  private camLook: { x: number; y: number; k: number } | null = null;
  private camLookK = 0;
  private vignette!: Phaser.GameObjects.Image;
  private bars!: Phaser.GameObjects.Graphics;
  private zone!: Phaser.GameObjects.Graphics;
  private dropMarker!: Phaser.GameObjects.Image;
  private pending: BattleEvent[] = [];
  private comboTally = { token: -1, hits: 0, total: 0 };
  private phase: 'deploy' | 'fight' | 'result' = 'deploy';
  /** Người chơi đang trực tiếp điều khiển tướng. Tắt thì tướng tự đánh (tự chạy, tự dùng chiêu); ấn khung tướng để bật/tắt. */
  private piloting = false;
  private narrow = false;
  private camX = NARROW_VIEW_W / 2 + 60;
  private camY = 0;
  private drop = { x: 300, y: 470 };
  private level = 1;
  private realLevel = 1;
  private dev = false;
  private vis = 0;
  private endedAt = -1;
  private actionToken = -1;
  private lastCueT = -1;
  private knockAt = new Map<number, number>();
  private knockAmp = new Map<number, number>();
  /** Bá Long Trảo Quyền: mốc địch bị hất lên không. */
  private liftAt = new Map<number, number>();
  /** Long Bộ Tá Lực: mốc hiển thị của lần gạt đòn gần nhất. */
  private parryAt = -1e9;
  /** Kiểu slip của lần gạt này (chỉ số trong SLIP_FRAMES), luân phiên. */
  private parrySide = 2;
  /** Mốc cú đấm phản vừa trúng, và kiểu slip trước nó. */
  private counterAt = -1e9;
  private counterSide = 0;
  private deadAt = new Map<number, number>();
  /** Lớp tối khi dừng hình (Long Thần Nhất Quyền) và độ tối đang hướng tới. */
  private cineDim!: Phaser.GameObjects.Rectangle;
  private cineDimTarget = 0;
  /** Đồng hồ vẽ của đối thủ: đứng yên trong lúc dừng hình nên nhịp thở, bước chạy cũng dừng. */
  private enemyVis = 0;
  private deployTime = 0;
  private heroId: HeroId = 'kael';
  private allies: TeamMemberSpec[] = [];
  private squadOrder: TeamMemberSpec[] = [];
  private playerSheetRigs = new Map<SheetHeroId, HeroSheetRig>();
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private wasd: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  } | null = null;
  private subHeroes!: SubHeroRenderer;
  private wkPerf!: WukongPerformer;
  /** Ngộ Không và phân thân, theo mã đơn vị. */
  private wkRigs = new Map<number, WukongRig>();
  /** Trạng thái đứng chờ hoặc chạy và mốc bắt đầu, để chuỗi khung luôn bắt đầu từ tư thế gốc. */
  private wkState = new Map<number, { state: WukongState; since: number }>();
  /** Phân thân đã tan: mốc bắt đầu mờ đi. */
  private wkGone = new Map<number, number>();
  /** Tướng dùng chuẩn 4×3 (Lữ Bố, Chú Cuội). */
  private sheetHeroRig: HeroSheetRig | null = null;
  /** Mốc bắt đầu dạng Thánh Thể để phóng to dần (-1 khi không ở dạng này). */
  private saintSince = -1;
  private shAnimState: { anim: SheetHeroAnim; since: number } = { anim: 'idle', since: 0 };
  /** Hiệu ứng vòng choáng / cháy / chậm trên đối thủ. */
  private statusGfx!: Phaser.GameObjects.Graphics;
  /** Lớp chuyển cảnh Lãnh Địa Mặt Trăng 15 giây (tuyệt kỹ Chú Cuội). */
  private arenaFloorImg!: Phaser.GameObjects.Image;
  private torchObjs: Phaser.GameObjects.Image[] = [];
  private moonBg!: Phaser.GameObjects.Image;
  private moonFloorOverlay!: Phaser.GameObjects.Graphics;
  private moonAlpha = 0;
  private leafTimer = 0;
  private army!: ArmyRenderer;
  /** Quân giữ ô của nền văn minh khác (null: trận quái). */
  private tileForce: TileArmy | null = null;
  /** Trạng thái vẽ của tướng địch, và hiệu ứng đòn của nó. */
  private foeView: HeroView | null = null;
  private foeCtx: PerformCtx | null = null;
  /** Lính địch vẽ bằng bộ vẽ quân đoàn, thanh máu đỏ. */
  private foeArmy: ArmyRenderer | null = null;
  private foeArmyGone = new Set<number>();
  private summonMenu!: SummonMenu;
  /** Vàng trong trận và nút thuê thợ mỏ (không có ở chế độ dùng thử). */
  private goldPanel: LanePanel | null = null;
  private mineImg: Phaser.GameObjects.Image | null = null;
  private minerSprites = new Map<number, Phaser.GameObjects.Sprite>();
  private offBus: (() => void)[] = [];

  constructor() {
    super('Arena');
  }

  init(data: ArenaData): void {
    this.realLevel = data.level;
    this.level = data.level;
    this.dev = data.dev;
    this.heroId = data.heroId ?? 'kael';
    this.allies = data.allies ?? [];
    this.squadOrder = [
      { heroId: this.heroId, level: this.level },
      ...this.allies.map((m) => ({ heroId: m.heroId, level: m.level })),
    ];
    this.roster = data.roster ?? 'training';
    this.trial = !!data.trial;
    this.tower = data.tower ?? null;
    this.campaign = data.campaign ?? null;
    this.prologue = !!data.prologue;
    if (this.prologue) {
      this.trial = true;
      this.roster = PROLOGUE.roster;
    }
    if (this.campaign) {
      this.tower = null;
      this.trial = false;
    }
    const tile = data.tile ? game().territory.tile(data.tile) : undefined;
    this.tile = tile && game().territory.canAttack(tile.id).ok ? tile : null;
    if (this.tile) {
      this.tower = null;
      this.campaign = null;
      this.trial = false;
    }
    this.taming = data.taming && this.heroId === 'megumi' ? data.taming : null;
    if (this.taming) {
      // Ải Thu Phục: Megumi dẫn đầu, Phó tướng trong đội hình vào trợ chiến.
      this.tile = null;
      this.tower = null;
      this.campaign = null;
      this.trial = false;
    }
    this.duel = data.duel ?? null;
    if (this.duel) {
      this.tile = null;
      this.tower = null;
      this.campaign = null;
      this.taming = null;
      this.trial = false;
      this.roster = 'training';
    }
    // Đối luyện dùng chung bộ vẽ tướng địch của Viễn chinh, chỉ khác là không có lính.
    this.tileForce = this.duel ? { hero: { ...this.duel, x: 860, y: 470, hpMult: 1, atkMult: 1 }, troops: [] } : this.tile ? tileArmy(this.tile) : null;
    this.foeView = null;
    this.foeCtx = null;
    this.foeArmy = null;
    this.foeArmyGone.clear();
  }

  /** Quái cần tải tranh cho trận hiện tại. */
  private neededUnits(): ForestUnitId[] {
    if (this.duel) return [];
    if (this.tile) return this.tileForce ? [] : tileUnits(this.tile);
    if (this.campaign) return adventureUnits(this.campaign);
    return this.tower ? towerUnits(this.tower) : rosterUnits(this.roster);
  }

  preload(): void {
    preloadArmyAssets(this);
    if (!this.textures.exists(ARENA_BG)) this.load.image(ARENA_BG, 'assets/backgrounds/bg_arena.webp');
    if (!this.textures.exists(LAVA_BG)) this.load.image(LAVA_BG, 'assets/backgrounds/bg_lava.webp');
    if (this.taming && !this.textures.exists(TAMING_BG)) this.load.image(TAMING_BG, 'assets/heroes/megumi/bg_taming_arena.webp');
    if (this.squadOrder.some((m) => m.heroId === 'megumi') || this.tileForce?.hero.heroId === 'megumi' || this.taming) preloadShikigami(this);
    if (!this.textures.exists(LANE_MINE)) this.load.image(LANE_MINE, 'assets/lane/gold_mine.webp');
    if (!this.textures.exists(LANE_MINER)) {
      this.load.spritesheet(LANE_MINER, 'assets/lane/miner.webp', { frameWidth: LANE_ART.miner.cellW, frameHeight: LANE_ART.miner.cellH });
    }
    // Đối thủ bóng dùng khung của Kael, nên luôn tải Kael.
    preloadKaelFrames(this, allFrames());
    for (const m of this.squadOrder) {
      if (m.heroId === 'wukong') preloadWukongFrames(this, allWukongFrames());
      if (isSheetHero(m.heroId)) preloadSheetHero(this, m.heroId, [1, 2, 3, 4, 5], true);
    }
    preloadSubHeroes(this, this.allies);
    const foe = this.tileForce?.hero.heroId;
    if (foe === 'wukong' && this.heroId !== 'wukong') preloadWukongFrames(this, allWukongFrames());
    if (foe && foe !== this.heroId && isSheetHero(foe)) preloadSheetHero(this, foe, [1, 2, 3, 4, 5], true);
  }

  create(): void {
    createFightTextures(this);
    this.drawArena();
    this.fx = new FightFx(this, 5000, 2);
    this.perf = new HeroPerformer(this);
    this.bars = this.add.graphics().setDepth(4800);
    this.statusGfx = this.add.graphics().setDepth(4790);
    this.zone = this.add.graphics().setDepth(3);
    this.dropMarker = this.add.image(0, 0, 'fx-ring').setTint(0x7fe0ff).setBlendMode(Phaser.BlendModes.ADD).setDepth(4).setScale(0.55);
    this.cineDim = this.add.rectangle(0, 0, 10, 10, 0x05030a).setOrigin(0.5).setDepth(CINE_DIM_DEPTH).setAlpha(0).setVisible(false);
    this.cineDimTarget = 0;
    this.heroRig = new KaelRig(this, BASE);
    if (this.heroId !== 'kael') this.heroRig.setVisible(false);
    this.wkPerf = new WukongPerformer(this);
    if (isSheetHero(this.heroId)) {
      const srig = new HeroSheetRig(this, this.heroId);
      this.playerSheetRigs.set(this.heroId, srig);
      this.sheetHeroRig = srig;
    } else {
      this.sheetHeroRig = null;
    }
    const triSkill = isSheetHero(this.heroId);
    this.hud = new ArenaHud(
      document.body,
      {
        onStart: () => this.startFight(),
        onUltimate: () => this.sim?.requestUltimate(),
        onTransform: () => this.sim?.requestTransform(),
        onCombo: () => this.sim?.requestCombo(),
        onSkill1: () => this.sim?.requestSkill1(),
        onSkill2: () => this.sim?.requestSkill2(),
        onSkill3: () => this.sim?.requestSkill3(),
        onMahoragaSkill: (slot) => this.sim?.requestMahoragaSkill(slot),
        onPilotShiki: () => this.togglePilotShiki(),
        onChannel: () => {
          if (this.phase === 'fight') this.sim?.requestChannel();
        },
        onShiki: (id) => {
          if (this.phase === 'fight') this.sim?.requestShiki(id);
        },
        onSpeed: (s) => this.sim?.setSpeed(s),
        onAutoSkill: (on) => {
          if (this.piloting || this.guided) this.sim?.setAutoSkill(on);
        },
        onAutoSummon: () => {},
        onAutoAdvance: (on) => {
          if (on && this.phase === 'deploy') this.scheduleAutoStart();
        },
        onSelectHero: (heroId) => this.selectControlledHero(heroId),
        onLeave: () => this.leave(),
        onReplay: () => this.resetDeploy(),
        onTestLevel: (lv) => {
          this.level = lv ?? this.realLevel;
          this.hud.setLevel(this.level, lv !== null);
          this.resetDeploy();
        },
        onNextFloor: () => {
          if (!this.tower) return;
          this.tower = Math.min(TOWER_MAX_FLOOR, this.tower + 1);
          this.hud.setSetup(this.trial, this.roster, this.tower, null);
          this.resetDeploy();
          this.loadEnemyArt();
        },
        onNextStage: () => {
          if (!this.campaign) return;
          this.campaign = Math.min(ADVENTURE_MAX_STAGE, this.campaign + 1);
          this.hud.setSetup(this.trial, this.roster, null, this.campaign);
          this.resetDeploy();
          this.loadEnemyArt();
        },
        onNextTile: () => {
          const next = this.pickNextAttackableTile();
          if (!next) return;
          const team = game().heroes.activeTeam();
          const lead = team[0] ?? game().heroes.leader();
          const allies = team.filter((id) => id !== lead).map((id) => ({ heroId: id, level: game().heroes.level(id) || 1 }));
          this.scene.restart({
            level: game().heroes.level(lead) || 1,
            dev: this.dev,
            heroId: lead,
            allies,
            tile: next.id,
          });
        },
        onRoster: (id) => {
          this.roster = id;
          this.hud.setSetup(this.trial, this.roster, this.tower, this.campaign);
          this.applyBg();
          this.resetDeploy();
          ensureForestSheets(this, rosterUnits(id), () => {
            if (this.roster === id && this.phase === 'deploy' && this.sys.isActive()) this.resetDeploy();
          });
        },
        onTrial: (on) => {
          this.trial = on;
          this.hud.setSetup(this.trial, this.roster, this.tower, this.campaign);
          this.resetDeploy();
        },
      },
      this.level,
      this.dev,
      this.heroId,
      this.squadOrder,
    );
    this.army = new ArmyRenderer(this, this.fx);
    this.subHeroes = new SubHeroRenderer(this, this.fx, 'arena');
    this.shikiR = new ShikigamiRenderer(this, this.fx);
    if (this.tileForce) {
      const f = this.tileForce.hero;
      this.foeView = {
        heroId: f.heroId,
        level: f.level,
        heroRig: f.heroId === 'kael' ? new KaelRig(this, BASE) : this.heroRig,
        sheetHeroRig: isSheetHero(f.heroId) ? new HeroSheetRig(this, f.heroId) : null,
        parryAt: -1e9,
        parrySide: 2,
        counterAt: -1e9,
        counterSide: 0,
        actionToken: -1,
        lastCueT: -1,
        saintSince: -1,
        shAnimState: { anim: 'idle', since: 0 },
        comboTally: { token: -1, hits: 0, total: 0 },
        lastRampageSfx: -1,
      };
      this.foeArmy = new ArmyRenderer(this, this.fx, 0xe0525a);
    }
    // Tướng 3 kỹ năng chủ động dùng phím 1..3 cho kỹ năng nên gọi lính từ phím 4.
    this.availableKinds = factionTroops(this.heroId).map((d) => d.kind);
    this.summonMenu = new SummonMenu(this.hud.root, {
      kinds: this.availableKinds,
      firstKey: triSkill ? 4 : 3,
      collapsible: true,
      cap: MAX_TROOPS,
      // Lính mua bằng vàng đào trong trận; dùng thử thì miễn phí.
      gold: { cost: laneTroopCost, have: () => (this.sim?.crew ? this.sim.crew.gold : this.trial ? Infinity : 0) },
      onSummon: (kind) => this.trySummonKind(kind),
    });
    this.goldPanel = new LanePanel(
      this.hud.root,
      {
        onOrder: () => {},
        onHireMiner: () => {
          if (this.phase === 'fight' && this.sim?.crew?.hire()) sfx.ui();
        },
        onAutoFollow: () => {},
      },
      { gold: true, orders: null, follow: false },
    );
    this.goldPanel.el.classList.add('arena-gold');
    if (this.textures.exists(LANE_MINE)) {
      this.mineImg = this.add
        .image(ARENA_ECONOMY.mineX, ARENA.floorTop - 4, LANE_MINE)
        .setOrigin(0.5, 1 - LANE_ART.mine.groundFromBottom / LANE_ART.mine.h);
      this.mineImg.setScale(ARENA_MINE_H / this.mineImg.height).setDepth(ARENA.floorTop - 40).setVisible(false);
    }
    const refresh = () => this.summonMenu.refreshCosts();
    this.offBus.push(bus.on('resources:changed', refresh), bus.on('army:changed', refresh));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onPointer(p, true));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => p.isDown && this.phase === 'deploy' && this.onPointer(p, false));
    this.input.keyboard?.on('keydown-ONE', () => {
      if (this.phase !== 'fight' || !this.sim) return;
      if (this.sim.pilotingShiki) this.sim.requestMahoragaSkill(1);
      else if (this.sim.isTriSkillHero) this.sim.requestSkill1();
      else if (this.sim.heroId === 'kael') this.sim.requestCombo();
      else this.sim.requestUltimate();
    });
    // Kael: 1 Bách Liệt Quyền, 2 Thiên Long Phá Giới, 3 Long Hóa. Ngộ Không: 1 Phân Thân, 2 Đại Náo.
    this.input.keyboard?.on('keydown-TWO', () => {
      if (this.phase !== 'fight' || !this.sim) return;
      if (this.sim.pilotingShiki) this.sim.requestMahoragaSkill(2);
      else if (this.sim.isTriSkillHero) this.sim.requestSkill2();
      else if (this.sim.heroId === 'kael') this.sim.requestUltimate();
      else this.sim.requestTransform();
    });
    this.input.keyboard?.on('keydown-THREE', () => {
      if (this.phase !== 'fight' || !this.sim) return;
      if (this.sim.pilotingShiki) this.sim.requestMahoragaSkill(3);
      else if (this.sim.isTriSkillHero) this.sim.requestSkill3();
      else if (this.sim.heroId === 'kael') this.sim.requestTransform();
    });
    // Megumi: E nắm quyền điều khiển Mahoraga (khi nó đang trên sân), bấm lại để về Megumi.
    this.input.keyboard?.on('keydown-E', () => this.togglePilotShiki());
    // V: dùng trang bị đặc biệt của tướng đang điều khiển.
    this.input.keyboard?.on('keydown-V', () => this.useItem());
    // Megumi: 4 Trấn Bóng (đứng yên cường hóa thức thần), dùng được cả khi đang điều khiển Mahoraga.
    this.input.keyboard?.on('keydown-FOUR', () => {
      if (this.phase === 'fight') this.sim?.requestChannel();
    });
    this.input.keyboard?.on('keydown-TAB', (ev: KeyboardEvent) => {
      ev.preventDefault();
      this.cycleControlledHero();
    });
    this.cursors = this.input.keyboard?.createCursorKeys() ?? null;
    this.wasd = (this.input.keyboard?.addKeys('W,A,S,D') as {
      W: Phaser.Input.Keyboard.Key;
      A: Phaser.Input.Keyboard.Key;
      S: Phaser.Input.Keyboard.Key;
      D: Phaser.Input.Keyboard.Key;
    }) ?? null;
    this.hud.setTile(this.tile ? { name: this.tile.name, level: this.tile.level } : null);
    this.hud.setTaming(this.taming ? { name: SHIKIGAMI[this.taming].name, level: TAMING_BOSS[this.taming].level, hint: TAMING_BOSS[this.taming].hint } : null);
    this.hud.setDuel(this.duel);
    this.hud.setPrologue(this.prologue);
    this.hud.setSetup(this.trial, this.roster, this.tower, this.campaign);
    this.loadEnemyArt();
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => this.cleanup());
    this.resetDeploy();
    if (this.prologue) {
      ensureForestSheets(this, this.neededUnits(), () => {
        if (this.sys.isActive() && this.phase === 'deploy') this.startFight();
      });
    }
  }

  /** Tải tranh quái của trận hiện tại (nếu chưa có), xong thì dựng lại sân chờ. */
  private loadEnemyArt(): void {
    this.applyBg();
    const units = this.neededUnits();
    if (!units.length) return;
    const tag = `${this.campaign ?? ''}|${this.tower ?? ''}|${this.roster}`;
    ensureForestSheets(this, units, () => {
      if (`${this.campaign ?? ''}|${this.tower ?? ''}|${this.roster}` === tag && this.phase === 'deploy' && this.sys.isActive()) this.resetDeploy();
    });
  }

  private trySummonKind(kind: number): boolean {
    const sim = this.sim;
    if (this.duel || this.phase !== 'fight' || !sim || !sim.canSummon(kind)) return false;
    if (!sim.crew && !this.trial && !game().troops.paySummon(kind)) return false;
    const ok = sim.summon(kind);
    if (ok) this.summonMenu.refreshCosts();
    return ok;
  }

  private pickNextAttackableTile(): TileDef | null {
    const terr = game().territory;
    const list = Object.values(terr.map.tiles)
      .filter((t) => terr.canAttack(t.id).ok)
      .sort((a, b) => a.level - b.level);
    return list[0] ?? null;
  }

  private scheduleAutoStart(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    if (this.duel || this.prologue) return;
    if (fightSettings().autoAdvance && this.phase === 'deploy') {
      this.autoStartTimer = this.time.delayedCall(380, () => {
        if (this.sys.isActive() && this.phase === 'deploy' && fightSettings().autoAdvance) {
          this.startFight();
        }
      });
    }
  }

  private cleanup(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    this.scale.off('resize', this.fit, this);
    // rời cảnh giữa trận: huỷ mọi sự kiện còn lại
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.army?.destroy();
    this.subHeroes?.destroy();
    this.summonMenu?.destroy();
    this.goldPanel?.destroy();
    this.goldPanel = null;
    this.minerSprites.forEach((sp) => sp.destroy());
    this.minerSprites.clear();
    this.mineImg = null;
    this.offBus.forEach((off) => off());
    this.offBus = [];
    this.hud.destroy();
    this.itemStrip.destroy();
    this.fx.clear();
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.wkRigs.forEach((r) => r.destroy());
    this.wkRigs.clear();
    this.playerSheetRigs.forEach((r) => r.destroy());
    this.playerSheetRigs.clear();
    this.sheetHeroRig = null;
    if (this.foeView) {
      this.foeView.sheetHeroRig?.destroy();
      if (this.foeView.heroRig !== this.heroRig) this.foeView.heroRig.destroy();
      this.foeView = null;
    }
    this.foeArmy?.destroy();
    this.foeArmy = null;
    this.shikiR?.destroy();
    this.shikiR = null;
  }

  private fit(): void {
    const cam = this.cameras.main;
    const W = this.scale.width;
    const H = this.scale.height;
    const narrow = window.innerWidth < 760;
    // Màn hẹp (điện thoại dọc): chỉ thấy khoảng 640 đơn vị quanh trận, camera đi theo tướng (followCamera).
    const viewW = narrow ? NARROW_VIEW_W : ARENA.width;
    // chừa chỗ cho thanh trên và nút kỹ năng
    const zoom = Math.min(W / viewW, H / (ARENA.floorBottom - 120 + (narrow ? 260 : 120)));
    cam.setZoom(zoom);
    this.camZoom = zoom;
    this.narrow = narrow;
    this.camY = (ARENA.floorTop + ARENA.floorBottom) / 2 - (narrow ? 30 : 60);
    if (narrow) {
      // Điện thoại dọc: hạ cảnh xuống sát nút kỹ năng để không còn dải đen giữa sân và nút.
      // Mép dưới tranh (ARENA.height) nằm ngay trên phần NARROW_BOTTOM_UI; không kéo cảnh lên cao hơn mặc định.
      const dpr = (this.registry.get('dpr') as number | undefined) ?? 1;
      const fitY = ARENA.height + (NARROW_BOTTOM_UI * dpr) / zoom - H / 2 / zoom;
      this.camY = Math.min(this.camY, fitY);
    }
    if (!narrow) {
      this.camX = ARENA.width / 2;
      // Màn gần vuông (máy tính bảng): kéo cảnh xuống cho tranh phủ tới đáy, nhưng sàn đấu vẫn nằm trên nút kỹ năng.
      const dpr = (this.registry.get('dpr') as number | undefined) ?? 1;
      const cover = ARENA.height - H / 2 / zoom;
      const clear = ARENA.floorBottom - (H / 2 - WIDE_BOTTOM_UI * dpr) / zoom;
      this.camY = Math.min(this.camY, Math.max(cover, clear));
    }
    cam.centerOn(this.camX, this.camY);
  }

  /** Màn hẹp: camera trượt mềm theo điểm giữa tướng và đối thủ gần nhất, không ra ngoài sàn. */
  private followCamera(sim: BattleSim, dt: number): void {
    if (!this.narrow) return;
    let target = NARROW_VIEW_W / 2 + 60;
    if (this.phase !== 'deploy') {
      const h = sim.pilotUnit() ?? sim.hero;
      const foes = sim.enemies().filter((e) => e.alive);
      const near = foes.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      target = near ? (h.x + near.x) / 2 : h.x;
    }
    target = Math.min(ARENA.width - NARROW_VIEW_W / 2, Math.max(NARROW_VIEW_W / 2, target));
    this.camX += (target - this.camX) * Math.min(1, dt / 260);
    this.cameras.main.centerOn(this.camX, this.camY);
  }

  /** Camera phóng vào khi trúng đòn nặng, khi boss xuất hiện và ở đòn kết liễu. */
  private applyCamera(dt: number): void {
    this.camKick *= Math.exp(-dt / 130);
    if (this.camKick < 0.001) this.camKick = 0;
    const want = this.camLook ? 1 : 0;
    this.camLookK += (want - this.camLookK) * Math.min(1, dt / 170);
    if (!want && this.camLookK < 0.004) this.camLookK = 0;
    const look = this.camLook ?? this.lastLook;
    this.lastLook = look;
    const k = look ? this.camLookK : 0;
    const cam = this.cameras.main;
    cam.setZoom(this.camZoom * (1 + this.camKick + (look ? look.k * k : 0)));
    const pull = 0.65 * k;
    cam.centerOn(this.camX + (look ? (look.x - this.camX) * pull : 0), this.camY + (look ? (look.y - this.camY) * pull : 0));
  }
  private lastLook: { x: number; y: number; k: number } | null = null;

  private resetFeel(): void {
    this.feel.reset();
    this.introLeft = 0;
    this.hadIntro = false;
    this.camKick = 0;
    this.camLook = this.lastLook = null;
    this.camLookK = 0;
  }

  /** Lực của đòn phe ta: quái lùi, khựng hình, camera nhích vào. */
  private applyImpact(sim: BattleSim, e: Extract<BattleEvent, { type: 'hit' }>): void {
    const att = sim.unit(e.attacker);
    const tgt = sim.unit(e.target);
    if (!att || !tgt || att.team !== 'hero' || tgt.team === 'hero') return;
    const im = impactOf(e.kind, e.crit);
    const boss = this.isBossUnit(tgt);
    // Đòn nhẹ không cắt ngang cú lùi mạnh đang diễn ra.
    const push = im.push * (boss ? 0.35 : 1);
    const going = this.vis - (this.knockAt.get(tgt.id) ?? -1e9) < KNOCK_MS * 0.6 ? (this.knockAmp.get(tgt.id) ?? 0) : 0;
    if (push > 0 && push >= going) {
      this.knockAt.set(tgt.id, this.vis);
      this.knockAmp.set(tgt.id, push);
    }
    const stop = e.killed ? Math.max(im.stop, 55) : im.stop;
    this.feel.stop(stop / sim.speed);
    if (im.zoom && !this.fx.reduced) this.camKick = Math.max(this.camKick, im.zoom);
  }

  /** Cú hất mạnh của chiêu (boss vẫn chỉ nhích nhẹ). */
  private knock(id: number): void {
    const u = this.sim?.unit(id);
    this.knockAt.set(id, this.vis);
    this.knockAmp.set(id, u && this.isBossUnit(u) ? 13 : 36);
  }

  /** Độ lùi hiện tại của quái: bật nhanh rồi trở về chậm. */
  private knockOf(id: number): number {
    const age = this.vis - (this.knockAt.get(id) ?? -1e9);
    if (age < 0 || age >= KNOCK_MS) return 0;
    const amp = this.knockAmp.get(id) ?? 34;
    const out = KNOCK_MS * 0.18;
    return amp * (age < out ? age / out : (1 - (age - out) / (KNOCK_MS - out)) ** 2);
  }

  private drawArena(): void {
    // Ngoài vùng vẽ là đá tối, không để lộ màu xanh rêu của canvas.
    this.cameras.main.setBackgroundColor(0x0d0b0a);
    if (this.textures.exists(ARENA_BG)) {
      this.drawArenaPainting();
      return;
    }
    // nền: làng phía xa, tối và mờ đi
    const map = this.add.image(ARENA.width / 2, ARENA.floorTop - 40, 'map').setDepth(-20).setTint(0x343b52);
    map.setScale(Math.max((ARENA.width * 1.6) / map.width, 1));
    map.setOrigin(0.5, 0.78);
    const sky = this.add.graphics().setDepth(-19);
    sky.fillGradientStyle(0x0d1222, 0x0d1222, 0x0d1222, 0x0d1222, 0.88, 0.88, 0.5, 0.5);
    sky.fillRect(-800, -900, ARENA.width + 1600, ARENA.floorTop + 900 - 40);
    // Sương sát chân tường che dải cỏ xanh sáng của bản đồ phía xa.
    const fog = this.add.graphics().setDepth(-19);
    fog.fillGradientStyle(0x10141f, 0x10141f, 0x1a1712, 0x1a1712, 0, 0, 0.92, 0.92);
    fog.fillRect(-800, ARENA.floorTop - 190, ARENA.width + 1600, 130);
    // sàn đá
    if (!this.textures.exists('arena-floor')) {
      const W = 1600;
      const Hh = 420;
      const tex = this.textures.createCanvas('arena-floor', W, Hh);
      if (tex) {
        const ctx = tex.getContext();
        const g = ctx.createLinearGradient(0, 0, 0, Hh);
        g.addColorStop(0, '#5a4c3c');
        g.addColorStop(1, '#3a3027');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, Hh);
        // phiến đá theo phối cảnh
        ctx.strokeStyle = 'rgba(20,14,8,0.45)';
        ctx.lineWidth = 2;
        for (let r = 0; r < 9; r++) {
          const y = Math.pow(r / 9, 1.35) * Hh;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
          const step = 90 + r * 14;
          const off = (r % 2) * step * 0.5;
          const y2 = Math.pow((r + 1) / 9, 1.35) * Hh;
          for (let x = -step + off; x < W + step; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + (x - W / 2) * 0.05, y2);
            ctx.stroke();
          }
        }
        for (let i = 0; i < 900; i++) {
          ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,240,210' : '0,0,0'},${Math.random() * 0.06})`;
          ctx.fillRect(Math.random() * W, Math.random() * Hh, 2 + Math.random() * 6, 1 + Math.random() * 3);
        }
        // vòng khắc giữa sàn
        ctx.save();
        ctx.translate(W / 2, Hh * 0.52);
        ctx.scale(1, 0.32);
        for (const [r, a] of [
          [520, 0.22],
          [500, 0.12],
          [300, 0.1],
        ] as const) {
          ctx.strokeStyle = `rgba(242,193,78,${a})`;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        // tối bốn góc
        const v = ctx.createRadialGradient(W / 2, Hh * 0.45, Hh * 0.3, W / 2, Hh * 0.45, W * 0.62);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,0.55)');
        ctx.fillStyle = v;
        ctx.fillRect(0, 0, W, Hh);
        tex.refresh();
      }
    }
    this.arenaFloorImg = this.add.image(ARENA.width / 2, ARENA.floorTop - 60, 'arena-floor').setOrigin(0.5, 0).setDepth(-10);
    // Phần đá dưới mép sàn, nối liền màu đáy sàn rồi tối dần.
    const under = this.add.graphics().setDepth(-10);
    under.fillGradientStyle(0x3a3027, 0x3a3027, 0x0d0b0a, 0x0d0b0a, 1, 1, 1, 1);
    under.fillRect(-800, ARENA.floorTop - 61 + 420, ARENA.width + 1600, 260);
    under.fillStyle(0x0d0b0a, 1).fillRect(-800, ARENA.floorTop - 61 + 680, ARENA.width + 1600, 1200);

    // Lớp chuyển cảnh Lãnh Địa Mặt Trăng (cross-fade mượt khi Chú Cuội tung Cây Đa Lên Trăng)
    const moonKey = this.textures.exists(HERO_VFX_KEYS.moonDomainBg) ? HERO_VFX_KEYS.moonDomainBg : 'map';
    this.moonBg = this.add.image(ARENA.width / 2, ARENA.floorTop + 60, moonKey).setDepth(-8.5).setAlpha(0).setVisible(false);
    this.moonFloorOverlay = this.add.graphics().setDepth(-8.2).setAlpha(0).setVisible(false);
    this.moonFloorOverlay.fillGradientStyle(0x091628, 0x091628, 0x10283f, 0x10283f, 0.35, 0.35, 0.88, 0.88);
    this.moonFloorOverlay.fillRect(-600, ARENA.floorTop - 50, ARENA.width + 1200, 520);
    this.moonFloorOverlay.lineStyle(2.5, 0x4fd1c5, 0.42);
    this.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 760, 190);
    this.moonFloorOverlay.lineStyle(1.5, 0xffd76a, 0.32);
    this.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 520, 130);

    // Tối viền màn hình: một lớp phủ đi theo camera, sáng ở giữa, tối dần ra mép.
    if (!this.textures.exists('arena-vignette')) {
      const tex = this.textures.createCanvas('arena-vignette', 512, 512);
      if (tex) {
        const ctx = tex.getContext();
        const g = ctx.createRadialGradient(256, 236, 120, 256, 256, 362);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.6, 'rgba(4,3,8,0.22)');
        g.addColorStop(1, 'rgba(4,3,8,0.7)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 512);
        tex.refresh();
      }
    }
    this.vignette = this.add.image(0, 0, 'arena-vignette').setDepth(4700);
    // mép sân và đuốc
    const rim = this.add.graphics().setDepth(-9);
    rim.fillStyle(0x2a2119, 1);
    rim.fillRect(-200, ARENA.floorTop - 72, ARENA.width + 400, 14);
    rim.fillStyle(0xf2c14e, 0.25);
    rim.fillRect(-200, ARENA.floorTop - 60, ARENA.width + 400, 2);
    this.torchObjs = [];
    for (const x of [60, 400, 800, 1140]) {
      this.add.rectangle(x, ARENA.floorTop - 100, 10, 60, 0x3b2c1f).setDepth(-8.8);
      const flame = this.add.image(x, ARENA.floorTop - 134, 'fx-dot').setTint(0xff9a2e).setBlendMode(Phaser.BlendModes.ADD).setDepth(-7);
      const halo = this.add.image(x, ARENA.floorTop - 130, 'fx-dot').setTint(0xffb347).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25).setScale(6).setDepth(-8);
      this.torchObjs.push(flame, halo);
      this.tweens.add({ targets: flame, scale: { from: 1.1, to: 1.5 }, alpha: { from: 0.8, to: 1 }, duration: 160 + Math.random() * 120, yoyo: true, repeat: -1 });
      this.tweens.add({ targets: halo, alpha: { from: 0.18, to: 0.3 }, duration: 300, yoyo: true, repeat: -1 });
    }
  }

  /**
   * Nền đấu trường vẽ tay (bg_arena.webp): chân tường vòng cung trong tranh (y = 550) đặt ở mép sau sàn,
   * sân đá trong tranh trùng vùng đứng của trận. Dưới mép tranh nối bằng màu đá tối.
   */
  /** Nền hợp với trận: hang nham thạch nếu đa số quái thuộc Chương 2, còn lại là đấu trường. */
  private bgKey(): string {
    if (this.taming && this.textures.exists(TAMING_BG)) return TAMING_BG;
    const units = this.neededUnits();
    const lava = units.filter((u) => LAVA_UNITS.has(u)).length;
    return lava > 0 && lava * 2 >= units.length && this.textures.exists(LAVA_BG) ? LAVA_BG : ARENA_BG;
  }

  /** Đổi tranh nền khi đổi đối thủ (chỉ khi đang dùng nền vẽ tay). */
  private applyBg(): void {
    const bg = this.arenaFloorImg;
    if (!bg || !this.textures.exists(ARENA_BG) || bg.texture.key === 'arena-floor') return;
    const key = this.bgKey();
    if (bg.texture.key === key) return;
    bg.setTexture(key);
    // Hai tranh cùng khổ 1376 × 768; điểm neo là giữa mép sau của sân.
    bg.setOrigin(688 / bg.width, 550 / bg.height);
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }

  private drawArenaPainting(): void {
    const key = this.bgKey();
    const bg = this.add.image(ARENA.width / 2, ARENA.floorTop - 60, key).setDepth(-20);
    bg.setOrigin(688 / bg.width, 550 / bg.height).setScale(ARENA_BG_SCALE);
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.arenaFloorImg = bg;
    const bottom = ARENA.floorTop - 60 + (bg.height - 550) * ARENA_BG_SCALE;
    // Hạ sáng một chút để hiệu ứng (vẽ kiểu cộng sáng) vẫn nổi trên nền chiều tà.
    const dim = this.add.graphics().setDepth(-19);
    dim.fillStyle(0x0b0a14, 0.2).fillRect(-1200, -1200, ARENA.width + 2400, bottom + 1200);
    // Sàn gần người xem tối dần để thanh nút kỹ năng phía dưới dễ đọc.
    dim.fillGradientStyle(0x0d0b0a, 0x0d0b0a, 0x0d0b0a, 0x0d0b0a, 0, 0, 0.85, 0.85);
    dim.fillRect(-1200, ARENA.floorBottom + 20, ARENA.width + 2400, bottom - ARENA.floorBottom - 18);
    dim.fillStyle(0x0d0b0a, 1).fillRect(-1200, bottom, ARENA.width + 2400, 1400);

    if (!this.textures.exists('arena-vignette')) {
      const tex = this.textures.createCanvas('arena-vignette', 512, 512);
      if (tex) {
        const ctx = tex.getContext();
        const g = ctx.createRadialGradient(256, 236, 120, 256, 256, 362);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.6, 'rgba(4,3,8,0.22)');
        g.addColorStop(1, 'rgba(4,3,8,0.7)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 512);
        tex.refresh();
      }
    }
    this.vignette = this.add.image(0, 0, 'arena-vignette').setDepth(4700);

    const moonKey = this.textures.exists(HERO_VFX_KEYS.moonDomainBg) ? HERO_VFX_KEYS.moonDomainBg : ARENA_BG;
    this.moonBg = this.add.image(ARENA.width / 2, ARENA.floorTop + 60, moonKey).setDepth(-8.5).setAlpha(0).setVisible(false);
    this.moonFloorOverlay = this.add.graphics().setDepth(-8.2).setAlpha(0).setVisible(false);
    this.moonFloorOverlay.fillGradientStyle(0x091628, 0x091628, 0x10283f, 0x10283f, 0.35, 0.35, 0.88, 0.88);
    this.moonFloorOverlay.fillRect(-600, ARENA.floorTop - 50, ARENA.width + 1200, 520);
    this.moonFloorOverlay.lineStyle(2.5, 0x4fd1c5, 0.42);
    this.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 760, 190);
    this.moonFloorOverlay.lineStyle(1.5, 0xffd76a, 0.32);
    this.moonFloorOverlay.strokeEllipse(ARENA.width / 2, (ARENA.floorTop + ARENA.floorBottom) / 2, 520, 130);
    this.torchObjs = [];
  }

  // ------------------------------------------------------------ chuẩn bị

  private resetDeploy(): void {
    if (this.taming && this.heroId !== 'megumi') {
      // Ải Thu Phục: đánh lại thì Megumi dẫn đầu như lúc vào ải, dù trận trước đã đổi sang Phó tướng.
      const lead = this.squadOrder.find((m) => m.heroId === 'megumi');
      if (lead) this.syncActiveHeroVisuals(lead.heroId, lead.level);
    }
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.pending = [];
    this.fx.clear();
    this.army?.reset();
    this.subHeroes?.reset();
    this.foeArmy?.reset();
    this.foeArmyGone.clear();
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.knockAt.clear();
    this.knockAmp.clear();
    this.resetFeel();
    this.hud.setHint(null);
    music.play('battle');
    this.liftAt.clear();
    this.parryAt = -1e9;
    this.counterAt = -1e9;
    this.cineDimTarget = 0;
    this.cineDim?.setAlpha(0).setVisible(false);
    this.deadAt.clear();
    this.wkRigs.forEach((r) => r.destroy());
    this.wkRigs.clear();
    this.wkState.clear();
    this.wkGone.clear();
    this.shAnimState = { anim: 'idle', since: 0 };
    this.resetMoonDomainImmediate();
    this.statusGfx?.clear();
    this.phase = 'deploy';
    this.endedAt = -1;
    this.actionToken = -1;
    this.cameras.main.resetFX();
    this.hud.setPhase('deploy');
    // trận xem trước để vẽ đối thủ đứng chờ
    this.sim = this.makeSim();
    this.vis = 0;
    this.deployTime = 0;
    this.scheduleAutoStart();
  }

  /** Dùng trang bị đặc biệt của tướng đang điều khiển (phím V hoặc chạm ô trang bị). */
  private useItem(): void {
    if (this.phase !== 'fight' || !this.sim || this.sim.ended) return;
    const r = this.sim.requestItem();
    if (!r.ok) toast(r.reason, 'error');
    else sfx.ui();
  }

  private makeSim(): BattleSim {
    const fs = fightSettings();
    const sim = new BattleSim({
      heroId: this.heroId,
      level: this.level,
      allies: this.allies,
      drop: this.drop,
      seed: (Math.random() * 1e9) | 0,
      troopLevels: game().troops.levels(),
      troopPower: game().buildings.bonusTotal('forge', 'troopPower'),
      // Tháp / Vượt ải / Lãnh thổ: quái cố định theo cấp đề xuất. Luyện tập: quy theo tướng nên không đặt.
      enemyLevel: this.tile
        ? this.tile.level
        : this.prologue
        ? PROLOGUE.enemyLevel
        : this.campaign
          ? adventureStage(this.campaign).recommendedLevel
          : this.tower
            ? towerLevel(this.tower)
            : undefined,
      // Ô của nền văn minh khác: tướng và lính phe đó. Vùng hoang: đội quái có sẵn.
      enemyHero: this.tileForce?.hero,
      enemyTroops: this.tileForce?.troops,
      enemies: this.tileForce
        ? []
        : this.tile
        ? tileEnemies(this.tile).enemies.map((e) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y }))
        : this.campaign
        ? adventureEnemies(this.campaign)
        : this.tower
        ? towerEnemies(this.tower).map((e) => ({ name: e.name, look: e.unit, forest: e.unit, hpMult: e.hpMult, atkMult: e.atkMult, x: e.x, y: e.y }))
        : this.roster === 'training'
          ? undefined
          : ARENA_ROSTERS[this.roster].units.map((u) => {
              const d = FOREST_UNITS[u.unit];
              return { name: d.name, look: u.unit, forest: u.unit, hpMult: d.hpMult, atkMult: d.atkMult, x: u.x, y: u.y };
            }),
      // Lãnh thổ: quân giữ ô ra nhiều đợt, đợt sau ra khi đợt trước gục hết.
      waves: this.tile ? tileWaves(this.tile) : undefined,
      timeLimit: this.tile ? TILE_WAVE_TIME_MS * (tileWaves(this.tile).length + 1) : undefined,
      unlockAllSkills: this.trial,
      startEnergy: this.trial ? 100 : undefined,
      autoSkill: fs.autoSkill,
      damageSpread: 0.08,
      goldEconomy: !this.trial && !this.taming && !this.duel,
      duel: !!this.duel,
      shikigami: game().heroes.shikigami(),
      // Trang bị đặc biệt: không dùng ở Đối luyện, trận mở đầu và chế độ dùng thử.
      items: this.duel || this.prologue || this.trial ? [] : game().equipment.specsFor([this.heroId, ...this.allies.map((a) => a.heroId)]),
      ...(this.taming ? { taming: this.taming, enemyLevel: TAMING_BOSS[this.taming].level, enemies: [] } : {}),
    });
    sim.setSpeed(fs.speed);
    sim.on((e) => this.pending.push(e));
    return sim;
  }

  private syncActiveHeroVisuals(nextHeroId: HeroId, nextLevel: number): void {
    if (this.heroId === nextHeroId && this.level === nextLevel) return;
    const prevHero = this.heroId;
    this.heroId = nextHeroId;
    this.level = nextLevel;
    this.realLevel = nextLevel;
    this.allies = this.squadOrder.filter((m) => m.heroId !== nextHeroId);

    this.heroRig.setVisible(nextHeroId === 'kael');
    if (prevHero === 'wukong' && nextHeroId !== 'wukong') {
      const foeId = this.sim?.foeHero?.id ?? -999;
      for (const [uid, rig] of this.wkRigs) {
        const u = this.sim?.unit(uid);
        if (uid === foeId || u?.ownerId === foeId) continue;
        rig.destroy();
        this.wkRigs.delete(uid);
        this.wkState.delete(uid);
        this.wkGone.delete(uid);
      }
    }
    this.playerSheetRigs.forEach((r) => r.setVisible(false));
    if (isSheetHero(nextHeroId)) {
      let srig = this.playerSheetRigs.get(nextHeroId);
      if (!srig) {
        srig = new HeroSheetRig(this, nextHeroId);
        this.playerSheetRigs.set(nextHeroId, srig);
      }
      srig.setVisible(true);
      this.sheetHeroRig = srig;
    } else {
      this.sheetHeroRig = null;
    }

    this.actionToken = -1;
    this.lastCueT = -1;
    this.saintSince = -1;
    this.shAnimState = { anim: 'idle', since: this.vis };

    this.availableKinds = factionTroops(nextHeroId).map((d) => d.kind);
    this.summonMenu.setKinds(this.availableKinds, isSheetHero(nextHeroId) ? 4 : 3);
    this.hud.syncControlledHero(nextHeroId, nextLevel);
  }

  private selectControlledHero(heroId: HeroId): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    if (this.phase === 'deploy') {
      // Ải Thu Phục: Megumi luôn là tướng dẫn đầu lúc vào trận; đổi tướng điều khiển khi đã đánh.
      if (this.taming) return;
      const spec = this.squadOrder.find((m) => m.heroId === heroId);
      if (!spec || spec.heroId === this.heroId) return;
      this.syncActiveHeroVisuals(spec.heroId, spec.level);
      this.resetDeploy();
      sfx.unlock();
      sfx.ui();
      return;
    }
    const prev = sim.heroId;
    // Ấn lại khung của tướng đang điều khiển: thoát chế độ điều khiển, tướng tự đánh.
    if (this.piloting && heroId === prev) {
      this.setPiloting(false);
      sfx.unlock();
      sfx.ui();
      return;
    }
    if (!sim.selectHero(heroId)) return;
    this.syncActiveHeroVisuals(sim.heroId, sim.hero.level);
    this.setPiloting(true);
    this.hud.update(sim);
    sfx.unlock();
    sfx.ui();
    this.fx.groundRing(sim.hero.x, sim.hero.y + 3, 1.5, 0xffd76a, 0, 0.9);
  }

  /** Bật/tắt chế độ điều khiển tay. Tắt: bỏ lệnh di chuyển, tướng tự dùng chiêu. Bật: chiêu theo cài đặt Tự chiêu tướng. */
  /** Bật hoặc tắt điều khiển Mahoraga. Nắm Mahoraga thì cũng chuyển sang điều khiển tay. */
  private togglePilotShiki(): void {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim) return;
    if (!sim.togglePilotMahoraga()) return;
    sfx.ui();
    if (sim.pilotingShiki && !this.piloting) this.setPiloting(true);
  }

  private setPiloting(on: boolean): void {
    this.piloting = on;
    const sim = this.sim;
    if (sim) {
      if (!on && sim.pilotingShiki) sim.togglePilotMahoraga();
      if (!on) sim.releaseControl();
      sim.setAutoSkill(on || this.guided ? fightSettings().autoSkill : true);
    }
    this.hud.setPiloting(on);
  }

  private cycleControlledHero(): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    if (this.phase === 'deploy') {
      if (this.squadOrder.length <= 1) return;
      const idx = this.squadOrder.findIndex((m) => m.heroId === this.heroId);
      const next = this.squadOrder[(idx + 1) % this.squadOrder.length];
      this.selectControlledHero(next.heroId);
      return;
    }
    const next = sim.cycleHero();
    if (!next) return;
    this.syncActiveHeroVisuals(sim.heroId, sim.hero.level);
    this.setPiloting(true);
    this.hud.update(sim);
    sfx.unlock();
    sfx.ui();
    this.fx.groundRing(sim.hero.x, sim.hero.y + 3, 1.5, 0xffd76a, 0, 0.9);
  }

  private onPointer(p: Phaser.Input.Pointer, isDown = false): void {
    sfx.unlock();
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    const sim = this.sim;

    if (this.phase === 'deploy') {
      if (w.x > ARENA.dropMaxX + 80 || w.y < ARENA.floorTop - 60) return;
      this.drop = clampDrop({ x: w.x, y: w.y });
      if (sim) {
        sim.hero.x = this.drop.x;
        sim.hero.y = this.drop.y;
      }
      if (isDown) sfx.ui();
      return;
    }

    if (this.phase !== 'fight' || !isDown || !sim || sim.ended) return;
    // Chưa ấn khung tướng thì tướng đang tự đánh: chạm sân không ra lệnh gì.
    if (!this.piloting) return;

    // Đổi tướng chỉ qua khung chọn tướng (hoặc phím Tab), không ấn vào tướng trên sân nữa (17/12).
    if (!sim.hero.alive) return;

    // 1. Ấn vào kẻ địch -> khóa mục tiêu tấn công
    let bestFoe: Unit | null = null;
    let bestDist = 64;
    for (const e of sim.enemies()) {
      if (!e.alive || e.untargetable) continue;
      const d = Math.min(Math.hypot(e.x - w.x, (e.y - 52 - w.y) * 1.1), Math.hypot(e.x - w.x, (e.y - w.y) * 1.2));
      if (d <= bestDist) {
        bestDist = d;
        bestFoe = e;
      }
    }
    if (bestFoe) {
      sim.commandFocusTarget(bestFoe.id);
      sfx.ui();
      this.fx.groundRing(bestFoe.x, bestFoe.y + 2, 1.15, 0xff4769, 0, 0.85);
      return;
    }

    // 2. Ấn xuống sàn đấu -> điều khiển tướng di chuyển tới điểm đó
    if (w.y >= ARENA.floorTop - 75 && w.y <= ARENA.floorBottom + 75) {
      sim.commandMoveTo(w.x, w.y);
      const dest = sim.manualMoveTarget();
      if (dest) {
        this.fx.groundRing(dest.x, dest.y + 2, 0.95, 0x5ee7ff, 0, 0.85);
      }
    }
  }

  private startFight(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    sfx.unlock();
    sfx.ui();
    this.resetMoonDomainImmediate();
    this.sim = this.makeSim();
    this.pending = [];
    this.army?.reset();
    this.subHeroes?.reset();
    this.foeArmy?.reset();
    this.foeArmyGone.clear();
    this.comboTally = { token: -1, hits: 0, total: 0 };
    this.phase = 'fight';
    this.vis = 0;
    this.hud.setPhase('fight');
    // Vào trận tướng tự đánh; ấn vào khung tướng để bắt đầu điều khiển.
    // Ải 1 đến 3 lần đầu và trận mở đầu: chiêu để người chơi bấm, không tự tung hộ.
    this.guided = this.prologue || (!!this.campaign && this.campaign <= 3 && this.campaign > adventureBest());
    this.setPiloting(false);
    this.hud.setHint(this.guided && !fightSettings().autoSkill ? 'Nút chiêu sáng lên thì bấm để tung đòn' : null);
    this.startBossIntro(this.sim);
  }

  /** Trận có boss: dừng một nhịp, đưa camera tới boss và hiện tên. Đang tự đánh liên tiếp thì bỏ qua cho nhanh. */
  private startBossIntro(sim: BattleSim): void {
    this.resetFeel();
    const boss = sim.enemies().find((e) => this.isBossUnit(e));
    music.play(boss ? 'boss' : 'battle');
    if (!boss || fightSettings().autoAdvance) return;
    this.introLeft = BOSS_INTRO_MS;
    this.hadIntro = true;
    if (!this.fx.reduced) this.camLook = { x: boss.x, y: boss.y - this.enemyHeight(boss) * 0.5, k: 0.3 };
    this.hud.showBossIntro(boss.name, BOSS_INTRO_MS);
    sfx.roar();
    sfx.rumble();
    shakeScreen(this, SHAKE_PX.heavy, 150);
  }

  private tickAutoSummon(sim: BattleSim): void {
    if (this.duel || !fightSettings().autoSummon || this.phase !== 'fight' || sim.ended || !sim.hero.alive) return;
    const crew = sim.crew;
    // Có mỏ vàng: thuê thêm thợ mỏ khi đã có 2 lính, hoặc khi đủ quân mà vàng dư.
    if (crew?.canHire() && ((crew.miners.length < 3 && sim.troops.length >= 2) || (sim.troops.length >= MAX_TROOPS && crew.gold >= crew.minerCost + 120))) {
      crew.hire();
      return;
    }
    if (sim.time < sim.summonAt || sim.troops.length >= MAX_TROOPS) return;
    if (!sim.enemies().some((e) => e.alive)) return;
    const ctx = game();
    const pick = pickAutoSummonKind({
      availableKinds: this.availableKinds,
      aliveKinds: sim.troops.map((t) => t.kind),
      levelOf: (k) => ctx.troops.level(k),
      resources: ctx.resources.all,
      free: this.trial,
      reserveKnowledge: 20,
      reserveGold: 300,
      battleGold: sim.crew ? sim.crew.gold : undefined,
    });
    if (pick !== null) this.trySummonKind(pick);
  }

  private leave(): void {
    this.autoStartTimer?.remove(false);
    if (this.sim && !this.sim.ended) this.sim.abort();
    bus.emit('ui:leaveArena');
  }

  // ------------------------------------------------------------ vòng lặp

  update(_t: number, delta: number): void {
    const sim = this.sim;
    if (!sim) return;
    const real = Math.min(250, delta);
    this.followCamera(sim, real);
    this.applyCamera(real);
    const intro = this.introLeft > 0;
    if (intro) {
      this.introLeft -= real;
      this.enemyVis += real;
      if (this.introLeft <= 350) this.camLook = null;
    }
    // Khựng hình và chậm lại chỉ có trong trận; màn boss xuất hiện thì trận đứng yên.
    const dt = intro ? 0 : this.phase === 'fight' ? this.feel.step(real) : real;
    if (this.phase === 'fight') {
      const right = (this.cursors?.right.isDown || this.wasd?.D.isDown) ? 1 : 0;
      const left = (this.cursors?.left.isDown || this.wasd?.A.isDown) ? 1 : 0;
      const down = (this.cursors?.down.isDown || this.wasd?.S.isDown) ? 1 : 0;
      const up = (this.cursors?.up.isDown || this.wasd?.W.isDown) ? 1 : 0;
      if (this.piloting) sim.setMoveVector(right - left, down - up);
      else sim.setMoveVector(0, 0);
      this.tickAutoSummon(sim);
      sim.advance(dt);
      this.vis = sim.time;
      if (sim.ended) {
        if (this.endedAt < 0) this.endedAt = 0;
        // sau khi kết thúc: tư thế đang dở được vẽ nốt, không còn sự kiện mới
        this.endedAt += dt * sim.speed;
        this.vis = sim.time + this.endedAt;
        if (this.endedAt > POST_END_MS * 0.45 && this.phase === 'fight') {
          this.phase = 'result';
          const won = sim.result?.outcome === 'victory';
          music.duck(3200);
          sfx.result(won);
          this.camLook = null;
          this.hud.setHint(null);
          let campaignReward: { firstClear: boolean; resources?: Partial<Record<'gold' | 'wood' | 'stone' | 'knowledge', number>>; xp?: number; heroXp?: number } | null = null;
          let nextTile: TileDef | null = null;
          if (won && !this.trial && this.tile) {
            const cq = game().territory.conquer(this.tile.id);
            if (cq) {
              bus.emit('battle:victory', { source: 'territory' });
              toast(cq.firstTime ? `Đã chiếm ${this.tile.name}! Đã cộng thưởng lần đầu vào kho` : `Đã chiếm lại ${this.tile.name}`, 'success');
            }
            nextTile = this.pickNextAttackableTile();
          } else if (won && !this.trial && this.campaign) {
            bus.emit('battle:victory', { source: 'campaign', stage: this.campaign });
            const st = adventureStage(this.campaign);
            const gr = grantAdventureStage(this.campaign);
            if (gr.firstClear) {
              campaignReward = { firstClear: true, resources: st.reward.resources, xp: st.reward.xp, heroXp: st.reward.heroXp };
              toast(`Vượt ${adventureStageLabel(this.campaign)}! Đã cộng thưởng vào kho`, 'success');
            } else if (gr.repeatReward) {
              campaignReward = { firstClear: false, resources: { gold: gr.repeatReward.gold }, heroXp: gr.repeatReward.heroXp };
            }
          } else if (won && !this.trial && this.tower) {
            bus.emit('battle:victory', { source: 'tower', stage: this.tower });
            if (grantTowerFloor(this.tower)) toast(`Qua ${towerFloorLabel(this.tower)}! Đã cộng thưởng lần đầu vào kho vương quốc`, 'success');
          } else if (won && this.taming) {
            const fresh = !game().heroes.shikigami()[this.taming];
            game().heroes.unlockShikigami(this.taming);
            toast(fresh ? `Đã thu phục ${SHIKIGAMI[this.taming].name}! Megumi có thể gọi thức thần này trong trận` : `Thắng lại ${SHIKIGAMI[this.taming].name}`, 'success');
          } else if (won && !this.trial && !this.duel) {
            bus.emit('battle:victory', { source: 'arena', roster: this.roster });
          }
          this.hud.showResult(sim.result!, {
            tower: this.tower,
            tile: this.tile?.name ?? null,
            nextTileLabel: nextTile ? `${nextTile.name} (cấp ${nextTile.level})` : null,
            canClimb: !!this.tower && won && this.tower < TOWER_MAX_FLOOR && this.tower < towerNextFloor(),
            campaign: this.campaign,
            canNextStage: !!this.campaign && won && this.campaign < ADVENTURE_MAX_STAGE && this.campaign < adventureNextStage(),
            campaignReward,
          });
        }
      }
    } else if (this.phase === 'result') {
      sim.setMoveVector(0, 0);
      this.endedAt += dt * sim.speed;
      this.vis = sim.time + this.endedAt;
    } else {
      sim.setMoveVector(0, 0);
      this.deployTime += dt;
      this.vis = this.deployTime;
    }
    if (sim.heroId !== this.heroId) {
      this.syncActiveHeroVisuals(sim.heroId, sim.hero.level);
    }

    this.fx.update(this.vis);
    const view = this.cameras.main.worldView;
    this.vignette.setPosition(view.centerX, view.centerY).setDisplaySize(view.width * 1.04, view.height * 1.04);
    const dtVis = dt * (this.phase === 'deploy' ? 1 : sim.speed);
    const cine = this.phase === 'fight' && !sim.ended && sim.time < sim.cinematicUntil;
    if (!cine) this.enemyVis += dtVis;
    if (!cine && sim.hero.action?.kind !== 'dragonGodFist') this.cineDimTarget = 0;
    const dimA = this.cineDim.alpha + (this.cineDimTarget - this.cineDim.alpha) * Math.min(1, dtVis / (this.cineDimTarget > this.cineDim.alpha ? 90 : 160));
    this.cineDim
      .setPosition(view.centerX, view.centerY)
      .setSize(view.width * 1.1, view.height * 1.1)
      // đổi kích thước xong phải đặt lại tâm, không thì lớp tối lệch xuống góc dưới phải
      .setOrigin(0.5)
      .setAlpha(dimA < 0.01 && this.cineDimTarget === 0 ? 0 : dimA)
      .setVisible(dimA > 0.01 || this.cineDimTarget > 0);
    this.updateMoonDomain(sim, dt, dtVis);
    const heroView =
      this.heroId === 'wukong'
        ? this.drawWukong(sim, dtVis)
        : isSheetHero(this.heroId)
          ? this.drawSheetHero(sim, this.heroId, dtVis)
          : this.drawHero(sim, dtVis);
    if (this.foeView && sim.foe) {
      this.foeCtx = this.withFoeView(sim, () =>
        this.heroId === 'wukong'
          ? this.drawWukong(sim, dtVis)
          : isSheetHero(this.heroId)
            ? this.drawSheetHero(sim, this.heroId, dtVis)
            : this.drawHero(sim, dtVis),
      ).ctx;
    }
    for (const e of sim.enemies()) {
      // Tướng địch, phân thân và lính địch có bộ vẽ riêng.
      if (sim.heroIdOf(e) || e.troopKind !== null || e.shiki) continue;
      this.drawEnemy(e, heroView.frozen || cine);
    }
    if (this.foeArmy) this.foeArmy.update(this.foeArmySource(sim), this.vis);
    this.drawEnemyStatuses(sim, dtVis);
    this.handleEvents(sim, heroView.ctx);
    this.shikiR?.update(sim, this.vis);
    this.drawBars(sim);
    this.subHeroes.update(sim.allyHeroes, sim.consumeAllyEvents(), this.bars, this.vis, this.phase !== 'deploy');
    this.drawZone();
    this.hud.update(sim);
    this.itemStrip.update(this.phase === 'deploy' ? [] : sim.itemStatus(), sim.heroId);
    this.army.update(sim, this.vis);
    this.drawGold(sim);
    this.summonMenu.update({
      visible: this.phase === 'fight' && !sim.ended && !this.duel && !this.prologue,
      count: sim.troops.length,
      waitMs: Math.max(0, sim.summonAt - sim.time),
      blocked: this.phase !== 'fight' || sim.ended || !sim.hero.alive,
    });
  }

  /** Mỏ vàng, thợ mỏ, số vàng bay lên và bảng vàng trong trận. */
  private drawGold(sim: BattleSim): void {
    const crew = sim.crew;
    const fighting = this.phase === 'fight' && !sim.ended;
    this.mineImg?.setVisible(!!crew);
    const seen = new Set<number>();
    if (crew && this.textures.exists(LANE_MINER)) {
      for (const m of crew.miners) {
        seen.add(m.id);
        let sp = this.minerSprites.get(m.id);
        if (!sp) {
          sp = this.add.sprite(m.x, m.y, LANE_MINER, 0).setOrigin(LANE_ART.miner.anchorX / LANE_ART.miner.cellW, LANE_ART.miner.anchorY / LANE_ART.miner.cellH);
          sp.setScale(ARENA_MINER_SCALE);
          this.minerSprites.set(m.id, sp);
        }
        const row = m.state === 'mining' ? 2 : m.state === 'toBase' ? 3 : m.moving ? 1 : 0;
        const fps = row === 2 ? 5 : row === 0 ? 4 : 8;
        const frame = row * 4 + (Math.floor((this.vis + m.id * 211) / (1000 / fps)) % 4);
        sp.setFrame(frame).setPosition(m.x, m.y).setFlipX(m.facing < 0).setDepth(m.y);
      }
    }
    for (const [id, sp] of this.minerSprites) {
      if (!seen.has(id)) {
        sp.destroy();
        this.minerSprites.delete(id);
      }
    }
    if (crew) {
      for (const d of crew.consumeDrops()) this.fx.number(d.x, d.y - 70, `+${Math.round(d.amount)}`, 'normal', '#ffd86b');
      this.goldPanel?.update(
        { gold: crew.gold, miners: crew.miners.length, maxMiners: crew.maxMiners, minerCost: crew.minerCost, canHire: crew.canHire() },
        fighting,
      );
    } else this.goldPanel?.update({ gold: 0, miners: 0, maxMiners: 0, minerCost: 0, canHire: false }, false);
  }

  private heroLook(sim: BattleSim): { form: FormKey; scale: number; aura: boolean } {
    const h = sim.hero;
    const tierForm = formKey(heroTierOf(h.level));
    if (h.action?.kind === 'transform') {
      const p = actionPose('transform', this.vis - h.action.start);
      return { form: p.swapped ? 'dragon' : tierForm, scale: 1 + (SKILL_TUNING.longhoa.scale - 1) * (p.grow ?? 0), aura: !!p.swapped };
    }
    if (h.dragon) return { form: 'dragon', scale: h.scale, aura: true };
    return { form: tierForm, scale: 1, aura: false };
  }

  private drawHero(sim: BattleSim, dtVis: number): { frozen: boolean; ctx: PerformCtx } {
    const h = sim.hero;
    const look = this.heroLook(sim);
    const a = h.action;
    let kind: HeroActionKind = h.moving ? 'run' : 'idle';
    let t = 0;
    if (a && h.alive && this.vis < a.end + (sim.ended ? 0 : 1)) {
      kind =
        a.kind === 'basic'
          ? a.variant === 'upper'
            ? 'upper'
            : 'basic'
          : a.kind === 'combo' || a.kind === 'ultimate' || a.kind === 'transform'
            ? a.kind
            : a.kind === 'dragonRampage'
              ? 'rampage'
              : a.kind === 'dragonGodFist'
                ? 'godfist'
                : 'idle';
      t = this.vis - a.start;
    }
    let pose = kind === 'idle' || kind === 'run' ? restPose() : actionPose(kind, t, a?.hand);
    // Long Bộ Tá Lực né kiểu boxer: giật vào thế slip (ra ngoài, vào trong, cúi luồn, luân phiên), giữ thế,
    // rồi đấm phản. Đang Loạn Vũ thì giữ khung đấm loạn, chỉ cộng nhịp lắc người.
    let heroFrame: string | undefined;
    const parryAge = this.vis - this.parryAt;
    const counterAge = this.vis - this.counterAt;
    if (h.dragon && h.alive && kind !== 'godfist' && kind !== 'transform') {
      const own = kind !== 'rampage';
      if (counterAge >= 0 && counterAge < COUNTER_SHOW_MS && own) {
        heroFrame = COUNTER_FRAMES[this.counterSide];
        const k = Math.sin((counterAge / COUNTER_SHOW_MS) * Math.PI);
        pose = { ...restPose(), phase: 'basic', a: 'crossR', b: 'crossR', ext: 1, hand: 'R', lunge: 18 * k };
      } else if (parryAge >= 0 && parryAge < PARRY_MS) {
        // vào thế gắt (ease out), giữ, 25% cuối thả về
        const inK = Math.min(1, parryAge / PARRY_SNAP_MS);
        const outK = parryAge > PARRY_MS * 0.75 ? 1 - (parryAge - PARRY_MS * 0.75) / (PARRY_MS * 0.25) : 1;
        const k = (1 - Math.pow(1 - inK, 3)) * outK;
        const shift = SLIP_SHIFT[this.parrySide] * k;
        if (own) {
          heroFrame = k > 0.3 ? SLIP_FRAMES[this.parrySide] : 'dragon_punch3';
          pose = { ...restPose(), phase: 'basic', lunge: shift };
        } else pose = { ...pose, lunge: pose.lunge + shift, lean: pose.lean + 0.06 * k * (this.parrySide === 0 ? -1 : 1) };
      }
    }
    const hurtAge = this.vis - h.hurtAt;
    // Đang ra đòn: vẽ tướng trên các đối thủ đứng sát, để tay đấm luôn rõ.
    let depthY = h.y;
    if (kind !== 'idle' && kind !== 'run')
      for (const e of sim.enemies()) if (e.alive && Math.abs(e.x - h.x) < 170 * look.scale) depthY = Math.max(depthY, e.y + 0.5);
    // Long Thần Nhất Quyền: Kael sáng rõ trên lớp tối suốt chiêu.
    if (kind === 'godfist' && (this.cineDimTarget > 0 || this.cineDim.alpha > 0.02)) depthY = CINE_HERO_DEPTH;
    this.heroRig.update({
      depthY,
      form: look.form,
      pose,
      frame: heroFrame,
      x: h.x,
      y: h.y,
      facing: h.facing,
      scale: look.scale,
      time: this.vis,
      moving: h.moving && !a,
      hurt: hurtAge < 120 ? 0.4 * (1 - hurtAge / 120) : 0,
      shield: h.shield > 0 ? 1 : 0,
      dragonAura: look.aura,
      // Cuồng Bạo (Dã Long Huyết): quầng huyết khí đập mạnh như đủ tầng.
      blood: h.frenzy ? 1 : h.passiveStacks / SKILL_TUNING.huyetmach.maxStacks,
      tint: h.frenzy ? 0xffc8b8 : undefined,
      alpha: h.alive ? 1 : Math.max(0, 1 - (this.vis - (this.deadAt.get(h.id) ?? this.vis)) / 900),
    });
    const target = a?.targetId ? sim.unit(a.targetId) : null;
    const size = BASE * look.scale;
    const ctx: PerformCtx = {
      rig: this.heroRig,
      fx: this.fx,
      form: look.form,
      facing: h.facing,
      size,
      x: h.x,
      y: h.y,
      target: target ? { x: target.x, y: target.y - 100 * BASE, groundY: target.y } : null,
    };
    // mốc hiển thị không gây sát thương: vệt gió, tụ lực, dư chấn, gầm, rồng lao
    if (a && kind !== 'idle' && kind !== 'run') {
      if (a.token !== this.actionToken) {
        this.actionToken = a.token;
        this.lastCueT = -1;
      }
      for (const c of cuesBetween(actionCues(kind, a.hand), this.lastCueT, Math.min(t, a.end - a.start))) {
        if (c.type === 'hit' || c.type === 'impact') continue;
        if (sim.ended && c.type !== 'aftershock') continue;
        this.perf.cue(c, ctx);
      }
      this.lastCueT = Math.max(this.lastCueT, t);
    }
    if (pose.glow > 0.05) {
      const f = poseFrame(look.form, 'charge', 0);
      const m = frameMeta(f);
      if (m.glowX !== undefined && m.glowY !== undefined) {
        const gp = this.heroRig.framePoint(f, m.glowX, m.glowY);
        if (gp) this.fx.gather(gp.x, gp.y, pose.glow, dtVis);
      }
    }
    if (look.aura) {
      this.fx.scales(h.x, h.y, 190 * size, dtVis);
      if (h.moving && Math.random() < dtVis * 0.012) this.fx.dust(h.x - h.facing * 20, h.y, 1, 1, h.facing);
    }
    return { frozen: pose.frozen, ctx };
  }

  // ------------------------------------------------------------ Tôn Ngộ Không

  private wkScale(): number {
    return WUKONG_TUNING.scale.arena;
  }

  /** Bối cảnh hiệu ứng cho một đơn vị phe Ngộ Không. */
  private wkCtx(sim: BattleSim, u: Unit): WkPerformCtx {
    const v = this.cameras.main.worldView;
    const target = u.action?.targetId ? sim.unit(u.action.targetId) : null;
    return {
      fx: this.fx,
      x: u.x,
      y: u.y,
      facing: u.facing,
      scale: this.wkScale(),
      target: target ? { x: target.x, groundY: target.y } : null,
      view: { left: v.x, right: v.x + v.width, centerX: v.centerX, top: v.y + Math.min(140, v.height * 0.22), groundY: (ARENA.floorTop + ARENA.floorBottom) / 2 },
      foes: sim.enemies().filter((e) => e.alive).map((e) => ({ x: e.x, y: e.y })),
    };
  }

  /** Vẽ Ngộ Không và các phân thân. Mỗi đơn vị một lớp hình đặc, khung chọn theo nhịp trong config/wukong.ts. */
  private drawWukong(sim: BattleSim, dtVis: number): { frozen: boolean; ctx: PerformCtx | null } {
    const scale = this.wkScale();
    for (const u of sim.units) {
      // Chỉ Ngộ Không của tướng đang vẽ và phân thân của nó (hai phe có thể cùng là Ngộ Không).
      if (u !== sim.hero && u.ownerId !== sim.hero.id) continue;
      const isClone = u.ownerId !== null;
      // phân thân tan khi hết giờ hoặc khi trận kết thúc: khói vàng rồi mờ dần
      if (isClone && (!u.alive || sim.ended) && !this.wkGone.has(u.id)) {
        this.wkGone.set(u.id, this.vis);
        this.fx.goldSmoke(u.x, u.y, 0.8);
      }
      const goneAt = this.wkGone.get(u.id);
      const fade = goneAt === undefined ? 1 : Math.max(0, 1 - (this.vis - goneAt) / WK_FADE_MS);
      let rig = this.wkRigs.get(u.id);
      if (fade <= 0) {
        if (rig) {
          rig.destroy();
          this.wkRigs.delete(u.id);
        }
        continue;
      }
      if (!rig) {
        rig = new WukongRig(this);
        this.wkRigs.set(u.id, rig);
      }
      const a = u.action;
      let state: WukongState = u.moving ? 'run' : 'idle';
      let t = 0;
      if (a && (u.alive || isClone) && WK_STATES.includes(a.kind as WukongState) && this.vis < a.end + (sim.ended ? 0 : 1)) {
        state = a.kind as WukongState;
        t = this.vis - a.start;
      } else {
        const st = this.wkState.get(u.id);
        if (!st || st.state !== state) this.wkState.set(u.id, { state, since: this.vis });
        t = this.vis - (this.wkState.get(u.id)?.since ?? this.vis);
      }
      if (a && state === a.kind) this.wkState.set(u.id, { state, since: this.vis });
      const plan = state === 'cloud' ? a?.cloud?.plan : undefined;
      const lift = plan ? cloudFlight(plan, t).lift : 0;
      let depthY = u.y;
      if (state !== 'idle' && state !== 'run')
        for (const e of sim.enemies()) if (e.alive && Math.abs(e.x - u.x) < 170) depthY = Math.max(depthY, e.y + 0.5);
      const hurtAge = this.vis - u.hurtAt;
      const heroDead = !isClone && !u.alive;
      rig.update({
        frame: wukongFrameFor(state, t, plan),
        // phân thân dùng cùng bộ tranh với bản thể
        tier: heroTierOf(this.level),
        x: u.x,
        y: u.y,
        facing: u.facing,
        scale,
        lift,
        alpha: (heroDead ? Math.max(0, 1 - (this.vis - (this.deadAt.get(u.id) ?? this.vis)) / 900) : 1) * (isClone ? WUKONG_TUNING.clone.alpha : 1) * fade,
        hurt: !isClone && hurtAge < 120 ? 1 - hurtAge / 120 : 0,
        tint: isClone ? WUKONG_TUNING.clone.tint : undefined,
        aura: isClone ? 1 : state === 'havoc' ? 1 : 0,
        time: this.vis + u.id * 211,
        depthY,
      });
      if (plan && t > plan.takeoff && t < plan.takeoff + plan.ride) this.fx.cloudTrail(u.x, u.y - lift + 4, u.facing, dtVis, 1);
      // mốc nghe nhìn của bản thể (phân thân không phát tiếng để trận đỡ ồn)
      if (!isClone && a && state === a.kind && !sim.ended) {
        if (a.token !== this.actionToken) {
          this.actionToken = a.token;
          this.lastCueT = -1;
        }
        const now = Math.min(t, a.end - a.start);
        for (const c of wukongCues(state, plan)) if (c.at > this.lastCueT && c.at <= now) this.wkPerf.cue(c, this.wkCtx(sim, u));
        this.lastCueT = Math.max(this.lastCueT, now);
      }
    }
    return { frozen: false, ctx: null };
  }

  private heroHeight(u: Unit): number {
    if (u.shiki) return shikiHeight(u);
    if (this.heroId === 'wukong') return 205 * this.wkScale();
    if (this.sheetHeroRig) {
      return this.sheetHeroRig.height(this.sheetScale() * u.scale);
    }
    return this.heroRig.height(u.scale);
  }

  /** Tỉ lệ vẽ tướng chuẩn lưới 4×3 trên sân đấu. */
  private sheetScale(): number {
    return triSheetScale(this.heroId, 'arena', this.level);
  }

  private resetMoonDomainImmediate(): void {
    this.moonAlpha = 0;
    this.leafTimer = 0;
    if (this.moonBg) this.moonBg.setAlpha(0).setVisible(false);
    if (this.moonFloorOverlay) this.moonFloorOverlay.setAlpha(0).setVisible(false);
    if (this.arenaFloorImg) this.arenaFloorImg.clearTint();
    for (const t of this.torchObjs) t.setVisible(true);
  }

  /** Cross-fade mượt nền đấu trường sang Lãnh Địa Mặt Trăng trong suốt thời gian lãnh địa kèm lá đa vàng rơi nhẹ. */
  private updateMoonDomain(sim: BattleSim, realDt: number, dtVis: number): void {
    const active = this.phase === 'fight' && (sim.isMoonDomainActive() || (!!sim.foe && sim.ctxRun('foe', () => sim.isMoonDomainActive())));
    const target = active ? 1 : 0;
    if (this.moonAlpha === target && target === 0) return;
    const step = realDt / CHUCUOI_TUNING.caydalentrang.fadeMs;
    if (this.moonAlpha < target) this.moonAlpha = Math.min(target, this.moonAlpha + step);
    else if (this.moonAlpha > target) this.moonAlpha = Math.max(target, this.moonAlpha - step);

    if (this.moonAlpha <= 0.005) {
      this.resetMoonDomainImmediate();
      return;
    }

    if (this.textures.exists(HERO_VFX_KEYS.moonDomainBg) && this.moonBg.texture.key !== HERO_VFX_KEYS.moonDomainBg) {
      this.moonBg.setTexture(HERO_VFX_KEYS.moonDomainBg);
      this.textures.get(HERO_VFX_KEYS.moonDomainBg).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    const view = this.cameras.main.worldView;
    const w = Math.max(ARENA.width + 260, view.width * 1.06);
    const h = Math.max(760, view.height * 1.06);
    const scale = Math.max(w / Math.max(1, this.moonBg.width), h / Math.max(1, this.moonBg.height));
    this.moonBg
      .setPosition(view.centerX, view.centerY - 10)
      .setScale(scale)
      .setAlpha(this.moonAlpha)
      .setVisible(true);

    this.moonFloorOverlay.setAlpha(this.moonAlpha * 0.72).setVisible(true);
    for (const t of this.torchObjs) t.setVisible(this.moonAlpha < 0.55);

    // Chuyển nhẹ sắc thái sàn đá sang đá bạc ánh trăng
    const k = this.moonAlpha;
    const cr = Math.round(255 - 115 * k);
    const cg = Math.round(255 - 55 * k);
    const cb = 255;
    this.arenaFloorImg.setTint((cr << 16) | (cg << 8) | cb);

    // Lá đa vàng rơi nhẹ trong Lãnh Địa Mặt Trăng
    if (this.moonAlpha > 0.25 && !this.fx.reduced) {
      this.leafTimer += dtVis;
      while (this.leafTimer >= 135) {
        this.leafTimer -= 135;
        const lx = view.x + Math.random() * view.width;
        const ly = view.y + 30 + Math.random() * 90;
        this.fx.banyanLeaf(lx, ly, -45 + Math.random() * 90, 210 + Math.random() * 120, 2100);
      }
    }
  }

  /** Dựng hình Lữ Bố hoặc Chú Cuội theo đúng bậc tiến hóa 1..5 và chuỗi khung kỹ năng. */
  private drawSheetHero(sim: BattleSim, id: SheetHeroId, dtVis: number): { frozen: boolean; ctx: PerformCtx | null } {
    const rig = this.sheetHeroRig;
    if (!rig) return { frozen: false, ctx: null };
    const h = sim.hero;
    const saint = id === 'diepham' && sim.isSaint(h);
    // Dạng Thánh Thể lớn dần trong 300ms đầu thay vì bật cỡ đột ngột.
    if (saint && this.saintSince < 0) this.saintSince = this.vis;
    if (!saint) this.saintSince = -1;
    const grow = saint ? 1 + (DIEPHAM_TUNING.hienhoa.sizeMult - 1) * Math.min(1, (this.vis - this.saintSince) / 300) : 1;
    const scale = this.sheetScale() * grow;
    const tier = heroTierOf(this.level, HEROES[id]);
    const a = h.action;
    let anim: SheetHeroAnim = h.moving ? 'run' : 'idle';
    let elapsed = 0;
    let duration = 540;

    if (a && h.alive && this.vis < a.end + (sim.ended ? 0 : 1)) {
      if (a.kind === 'lubuBasic' || a.kind === 'chucuoiBasic' || a.kind === 'diephamBasic' || a.kind === 'vanlongBasic' || a.kind === 'megumiBasic') anim = 'basic';
      else if (a.kind === 'lubuSkill1' || a.kind === 'chucuoiSkill1' || a.kind === 'diephamSkill1' || a.kind === 'vanlongSkill1' || a.kind === 'megumiSkill1') anim = 'skill1';
      else if (a.kind === 'lubuSkill2' || a.kind === 'chucuoiSkill2' || a.kind === 'diephamSkill2' || a.kind === 'vanlongSkill2' || a.kind === 'megumiSkill2') anim = 'skill2';
      else if (a.kind === 'lubuSkill3' || a.kind === 'chucuoiSkill3' || a.kind === 'diephamSkill3' || a.kind === 'vanlongSkill3' || a.kind === 'megumiSkill3') anim = 'skill3';
      else if (a.kind === 'megumiChannel') anim = 'skill3';
      else if (a.kind === 'diephamStomp') anim = 'saint1';
      else if (a.kind === 'diephamFists') anim = 'saint2';
      else if (a.kind === 'diephamRevert') anim = 'saint3';
      if (anim !== 'idle' && anim !== 'run') {
        elapsed = Math.max(0, this.vis - a.start);
        duration = a.end - a.start;
        this.shAnimState = { anim, since: this.vis };
        if (a.kind === 'megumiChannel') {
          // Trấn Bóng: giữ thế chắp tay, vòng bóng loang đều dưới chân.
          if (Math.floor(elapsed / 700) !== Math.floor((elapsed - dtVis) / 700)) this.fx.groundRing(h.x, h.y + 2, 1.5, 0x7a5cff, 0, 0.7);
          elapsed = MEGUMI_CHANNEL_POSE;
          duration = 1;
        }
      }
    }
    if (anim === 'idle' || anim === 'run') {
      if (this.shAnimState.anim !== anim) this.shAnimState = { anim, since: this.vis };
      elapsed = this.vis - this.shAnimState.since;
    }

    let lift = 0;
    if (a?.kind === 'lubuSkill3') lift = lubuLeapLift(elapsed);
    else if (a?.kind === 'chucuoiSkill3') lift = chucuoiAscendLift(elapsed);
    else if (a?.kind === 'diephamBasic' && (h.basicSwings + 2) % 3 === 2) lift = diephamLeapLift(elapsed) * grow;
    else if (a?.kind === 'diephamStomp') lift = diephamStompLift(elapsed) * grow;
    else if (id === 'chucuoi' && sim.isMoonDomainActive() && h.alive) {
      lift = 5 + 3.5 * Math.sin(this.vis / 260);
    }

    let depthY = h.y;
    if (anim !== 'idle' && anim !== 'run') {
      for (const e of sim.enemies()) if (e.alive && Math.abs(e.x - h.x) < 175) depthY = Math.max(depthY, e.y + 0.5);
    }
    const hurtAge = this.vis - h.hurtAt;
    const inHaste = sim.time < h.hasteUntil;
    if (inHaste && h.moving && Math.random() < dtVis * 0.03) {
      this.fx.groundRing(h.x - h.facing * 12, h.y + 2, 0.45, 0x4fd1c5, 0, 0.4);
    }

    rig.update({
      tier,
      anim,
      elapsedMs: elapsed,
      durationMs: duration,
      x: h.x,
      y: h.y,
      facing: h.facing,
      scale,
      lift,
      alpha: h.alive ? 1 : Math.max(0, 1 - (this.vis - (this.deadAt.get(h.id) ?? this.vis)) / 900),
      hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
      shield: h.shield > 0 ? 1 : 0,
      aura: anim === 'skill3' || saint || (id === 'chucuoi' && sim.isMoonDomainActive()) ? 1 : inHaste ? 0.55 : 0,
      time: this.vis,
      depthY,
      saint,
      comboStep: a?.kind === 'diephamBasic' ? (h.basicSwings + 2) % 3 : 0,
    });
    if (saint && h.alive && !this.fx.reduced && Math.random() < dtVis * 0.012) {
      // Khói huyết vàng bốc lên quanh Thánh Thể.
      this.fx.goldSmoke(h.x + (Math.random() - 0.5) * 40, h.y, 0.55);
    }
    return { frozen: false, ctx: null };
  }

  /** Vẽ hiệu ứng choáng, thiêu đốt, làm chậm và lơ lửng trọng lực thấp trên kẻ địch. */
  private drawEnemyStatuses(sim: BattleSim, dtVis: number): void {
    const g = this.statusGfx;
    g.clear();
    if (this.phase === 'deploy') return;
    const moon = sim.isMoonDomainActive();
    for (const e of sim.enemies()) {
      if (!e.alive) continue;
      const eh = this.enemyHeight(e);
      // 1) Lơ lửng giảm trọng lực hoặc làm chậm: vòng ánh trăng xanh ngọc dưới chân
      if (moon || sim.time < e.slowedUntil) {
        const pulse = 0.5 + 0.25 * Math.sin(this.vis * 0.01 + e.id);
        g.lineStyle(2.2, 0x4fd1c5, pulse);
        g.strokeEllipse(e.x, e.y + 2, 58, 18);
      }
      // 2) Thiêu đốt (Bá Vương Trảm): vòng lửa đỏ cam + tàn lửa bốc lên
      if (sim.time < e.burnUntil) {
        g.lineStyle(2.4, 0xff5a28, 0.65 + 0.2 * Math.sin(this.vis * 0.018 + e.id));
        g.strokeEllipse(e.x, e.y + 2, 54, 16);
        if (!this.fx.reduced && Math.random() < dtVis * 0.018) {
          this.fx.spark(e.x + (Math.random() - 0.5) * 24, e.y - eh * 0.45, 'R', 0.45, 1);
        }
      }
      // 3) Choáng (Ma Thần Giáng Thế): 3 ngôi sao vàng quay quanh đỉnh đầu
      if (sim.time < e.stunnedUntil) {
        const cy = e.y - eh - 26;
        for (let k = 0; k < 3; k++) {
          const ang = this.vis * 0.008 + (k * Math.PI * 2) / 3;
          const sx = e.x + Math.cos(ang) * 22;
          const sy = cy + Math.sin(ang) * 6;
          g.fillStyle(0xffde6a, 0.95).fillCircle(sx, sy, 3.5);
          g.lineStyle(1.2, 0xc8322b, 0.85).strokeCircle(sx, sy, 4.5);
        }
      }
    }
  }

  /** Chiều cao hiển thị của đối thủ (px thế giới), dùng cho thanh máu và số sát thương. */
  private enemyHeight(u: Unit): number {
    if (u.shiki) return shikiHeight(u);
    const fid = forestIdOf(u.look);
    if (fid) return 185 * BASE * (SheetRig.available(fid) ? FOREST_UNITS[fid].height : FOREST_UNITS[fid].fallback.scale);
    return 185 * BASE * (u.look === 'shadowBoss' ? 1.12 : 1);
  }

  private drawEnemy(e: Unit, heroFrozen: boolean): void {
    const moonLift = e.alive && this.moonAlpha > 0.05 ? this.moonAlpha * (10 + 5 * Math.sin(this.vis / 250 + e.id * 1.7)) : 0;
    const fid = forestIdOf(e.look);
    if (fid && SheetRig.available(fid)) {
      this.drawSheetEnemy(e, fid, moonLift);
      return;
    }
    let rig = this.enemyRigs.get(e.id);
    if (!rig) {
      rig = new EnemyRig(this, BASE);
      this.enemyRigs.set(e.id, rig);
    }
    const hurtAge = this.vis - e.hurtAt;
    const hurt = heroFrozen && hurtAge < 120 ? 1 : Math.max(0, 1 - hurtAge / 140);
    const knock = this.knockOf(e.id);
    const punchT = e.action?.kind === 'enemyPunch' && this.vis < e.action.end ? this.vis - e.action.start : -1;
    rig.update({
      look: e.look,
      x: e.x,
      y: e.y - moonLift - this.upperLift(e),
      facing: e.facing,
      time: this.enemyVis + e.id * 137,
      moving: e.moving,
      punchT,
      hurt,
      knock,
      alive: e.alive,
      deadT: e.alive ? 0 : this.vis - (this.deadAt.get(e.id) ?? this.vis),
    });
  }

  /** Bá Long Trảo Quyền: địch bị móc bay lên rồi rơi xuống trong thời gian bị hất. */
  private upperLift(e: Unit): number {
    const at = this.liftAt.get(e.id);
    if (at === undefined) return 0;
    const u = (this.vis - at) / SKILL_TUNING.balongtrao.airMs;
    if (u < 0 || u >= 1) return 0;
    return UPPER_LIFT * Math.sin(u * Math.PI) * (u < 0.5 ? 1 : 1 - 0.15 * (u - 0.5));
  }

  private drawSheetEnemy(e: Unit, fid: ForestUnitId, moonLift = 0): void {
    // Tranh vừa tải xong giữa chừng: bỏ hình tạm đang vẽ.
    const temp = this.enemyRigs.get(e.id);
    if (temp) {
      temp.destroy();
      this.enemyRigs.delete(e.id);
    }
    let rig = this.sheetRigs.get(e.id);
    if (!rig) {
      rig = new SheetRig(this, fid, 185 * BASE * FOREST_UNITS[fid].height);
      this.sheetRigs.set(e.id, rig);
    }
    const a = e.action && this.vis < e.action.end ? e.action : null;
    const knock = this.knockOf(e.id);
    rig.update({
      x: e.x,
      y: e.y - moonLift - this.upperLift(e),
      facing: e.facing,
      time: this.enemyVis + e.id * 137,
      moving: e.moving,
      alive: e.alive,
      attackT: a?.kind === 'enemyPunch' ? this.vis - a.start : -1,
      skill: a?.kind === 'enemySkill' && a.skill ? { id: a.skill, t: this.vis - a.start, duration: a.end - a.start } : null,
      hurtAge: this.vis - e.hurtAt,
      spawnT: this.phase === 'deploy' || this.hadIntro ? 1e9 : this.vis,
      deadT: e.alive ? 0 : this.vis - (this.deadAt.get(e.id) ?? this.vis),
      knock,
    });
  }

  /** Hiệu ứng kỹ năng boss: sprite sheet 16 khung nếu có, không thì vẽ tạm bằng hiệu ứng có sẵn. */
  private forestSkillFx(unitId: number, skillId: string, points: { x: number; y: number }[], tick: number, sim: BattleSim): void {
    const u = sim.unit(unitId);
    const fid = u ? forestIdOf(u.look) : null;
    const sk = skillDef(skillId);
    if (!u || !fid || !sk) return;
    const key = sheetKey(fid, sk.vfx.sheet);
    const size = 185 * BASE * FOREST_UNITS[fid].height * sk.vfxScale;
    const has = this.textures.exists(key);
    if (tick === 0 || !has) {
      for (const p of points) {
        if (has && tick === 0) this.fx.sheetBurst(key, sk.vfx.count, sk.vfx.fps, p.x, p.y, size, { ground: sk.vfxGround ?? sk.place !== 'field' });
        else if (!has) {
          // Hình tạm khi chưa có tranh hiệu ứng.
          const lava = sk.id === 'magma_slam' || sk.id === 'flame_chains' || sk.id === 'meteor_rain';
          const tint = lava ? (sk.id === 'flame_chains' ? 0xff7a2a : 0xff4a1a) : sk.id === 'cursed_spore_bloom' ? 0x9be36a : sk.id === 'root_prison' ? 0x7a5a2e : 0xb7e05a;
          this.fx.groundRing(p.x, p.y, (sk.radius / 60) * 0.9, tint, 0, 0.7);
          this.fx.dust(p.x, p.y, this.fx.reduced ? 2 : 6, 1.2, 0);
          if (sk.id === 'ancient_root_slam' || sk.id === 'wrath_of_cursed_forest' || sk.id === 'magma_slam' || sk.id === 'meteor_rain') this.fx.rocks(p.x, p.y, this.fx.reduced ? 2 : 5, u.facing, 1);
        }
      }
    }
    if (tick === 0) {
      const heavy = sk.id === 'ancient_root_slam' || sk.id === 'wrath_of_cursed_forest' || sk.id === 'magma_slam' || sk.id === 'meteor_rain';
      shakeScreen(this, heavy ? SHAKE_PX.heavy : SHAKE_PX.medium, heavy ? 150 : 130);
    }
  }

  private handleEvents(sim: BattleSim, ctx: PerformCtx | null): void {
    const events = this.pending;
    this.pending = [];
    for (const e of events) {
      if (this.foeView && sim.foe && this.isFoeEvent(sim, e)) this.withFoeView(sim, () => this.handleEvent(sim, e, this.foeCtx));
      else this.handleEvent(sim, e, ctx);
    }
  }

  /** Sự kiện do tướng địch hoặc phân thân của nó gây ra: phát hiệu ứng bằng bộ vẽ của tướng địch. */
  private isFoeEvent(sim: BattleSim, e: BattleEvent): boolean {
    const id = e.type === 'hit' ? e.attacker : e.type === 'death' || e.type === 'heroHeal' ? -1 : 'unit' in e && typeof e.unit === 'number' ? e.unit : -1;
    const u = id >= 0 ? sim.unit(id) : undefined;
    return !!u && !!sim.foeHero && (u === sim.foeHero || u.ownerId === sim.foeHero.id);
  }

  /** Đổi trạng thái vẽ sang tướng địch (và mô phỏng sang ngữ cảnh tướng địch) trong lúc chạy `fn`. */
  private withFoeView<T>(sim: BattleSim, fn: () => T): T {
    const foe = this.foeView!;
    const self = this as unknown as Record<string, unknown>;
    const mine: Record<string, unknown> = {};
    const theirs = foe as unknown as Record<string, unknown>;
    for (const k of VIEW_KEYS) {
      mine[k] = self[k];
      self[k] = theirs[k];
    }
    try {
      return sim.ctxRun('foe', fn);
    } finally {
      for (const k of VIEW_KEYS) {
        theirs[k] = self[k];
        self[k] = mine[k];
      }
    }
  }

  /** Lính địch dưới dạng bộ vẽ quân đoàn đọc được: nhịp ra đòn, điểm ngắm và lúc tan biến. */
  private foeArmySource(sim: BattleSim): ArmySource {
    const t = sim.time;
    const troops: TroopView[] = [];
    const events: ReturnType<ArmySource['consumeTroopEvents']> = [];
    for (const u of sim.units) {
      if (u.troopKind === null) continue;
      if (!u.alive) {
        if (!this.foeArmyGone.has(u.id)) {
          this.foeArmyGone.add(u.id);
          events.push({ type: 'dissolve', t, troopId: u.id, kind: u.troopKind, x: u.x, y: u.y, facing: u.facing });
        }
        continue;
      }
      const def = troopDef(u.troopKind);
      const a = u.action?.kind === 'enemyPunch' && t < u.action.end ? u.action : null;
      const heals = def.base.heal > 0 && def.base.atk === 0;
      let aim: { x: number; y: number } | undefined = a?.targetId ? sim.unit(a.targetId) : undefined;
      if (heals) {
        let best: Unit | undefined;
        for (const o of sim.units) if (o.alive && o.team === u.team && !o.untargetable && (!best || o.hp / o.maxHp < best.hp / best.maxHp)) best = o;
        aim = best;
      }
      troops.push({
        id: u.id,
        kind: u.troopKind,
        x: u.x,
        y: u.y,
        hp: u.hp,
        maxHp: u.maxHp,
        born: -1e6,
        impact: a && t < a.start + def.windupMs ? a.start + def.windupMs : 0,
        actionStart: a ? a.start : -1e9,
        actionEnd: a ? a.end : 0,
        aimX: aim?.x ?? u.x + u.facing * 120,
        aimY: aim?.y ?? u.y,
        moving: u.moving,
        facing: u.facing,
        hurtAt: u.hurtAt,
        blockAt: -1e9,
      });
    }
    return {
      time: t,
      troops,
      enemies: () => sim.units.filter((o) => o.team === 'hero'),
      weakened: new Map(),
      consumeTroopEvents: () => events,
    };
  }

  private handleEvent(sim: BattleSim, e: BattleEvent, ctx: PerformCtx | null): void {
    {
      switch (e.type) {
        case 'action':
          if (e.unit === sim.hero.id && /Skill|combo|ultimate|transform|clone|havoc/.test(e.action)) this.hud.setHint(null);
          break;
        case 'hit': {
          this.applyImpact(sim, e);
          // Đòn của trang bị: số và hiệu ứng vẽ ở sự kiện 'item'.
          if (e.kind === 'item') break;
          const att = sim.unit(e.attacker)!;
          const tgt = sim.unit(e.target)!;
          const top = tgt.y - (sim.heroIdOf(tgt) ? this.heroHeight(tgt) : this.enemyHeight(tgt));
          // Đòn của tướng (người chơi hoặc địch, đã đổi bộ vẽ ở handleEvents) dùng hiệu ứng riêng của tướng đó.
          const heroHit = !!sim.heroIdOf(att);
          if (att.shiki && att.team === 'hero' && !heroHit) {
            // Thức thần của Megumi phó tướng: đòn của phe ta, không dùng hiệu ứng của tướng đang điều khiển.
            this.fx.spark(tgt.x, tgt.y - 90 * BASE, 'R', 0.9, att.facing);
            this.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, formatNumber(e.damage), 'normal');
            if (e.kind === 'mahoragaFlurry') sfx.punch(e.hand ?? 'R', 'flurry', e.index ?? 0);
            else sfx.punch('R', 'cross');
          } else if (heroHit && isSheetHero(this.heroId)) {
            const k = e.kind;
            const isMoon = this.heroId === 'chucuoi';
            if (this.heroId === 'diepham') {
              this.diephamHitFx(sim, att, tgt, k, e.damage, top, e.hand);
            } else if (this.heroId === 'vanlong') {
              this.vanlongHitFx(tgt, k, e.damage, top);
            } else if (k === 'moonDot') {
              // Cột sáng ánh trăng giáng xuống kẻ địch mỗi giây trong Lãnh Địa Mặt Trăng
              this.fx.sheetBurst(HERO_VFX_KEYS.chucuoiPillar, 15, 22, tgt.x, tgt.y + 8, 220, { ground: true });
              this.fx.number(tgt.x + (Math.random() - 0.5) * 18, top - 4, formatNumber(e.damage), 'shield');
            } else if (k === 'lubuBurn') {
              this.fx.spark(tgt.x, tgt.y - 72 * BASE, 'R', 0.65, 1);
              this.fx.number(tgt.x + (Math.random() - 0.5) * 18, top - 4, `${formatNumber(e.damage)} cháy`, 'normal');
            } else {
              this.fx.spark(tgt.x, tgt.y - 90 * BASE, isMoon ? 'L' : 'R', k === 'lubuSkill3' ? 1.8 : 1.05, att.facing);
              if (k === 'lubuSkill1' || k === 'lubuSkill3' || k === 'chucuoiSkill2') {
                this.knock(tgt.id);
              }
              const big = k === 'lubuSkill3' || k === 'chucuoiSkill3' || k === 'lubuSkill2' || k === 'chucuoiSkill2';
              const suffix = k === 'lubuSkill3' ? ' · Choáng' : k === 'chucuoiSkill2' ? ' · Chậm' : '';
              this.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, `${formatNumber(e.damage)}${suffix}`, big ? 'big' : 'normal');
              if (big) sfx.boom();
              else sfx.strike(this.heroId);
            }
          } else if (heroHit && this.heroId === 'wukong') {
            const k = e.kind;
            if (k === 'staff' || k === 'cloud' || k === 'spin' || k === 'slam' || k === 'havoc') {
              this.wkPerf.hit(this.wkCtx(sim, att), { x: tgt.x, y: tgt.y - 100 * BASE, groundY: tgt.y }, k, !!e.crit);
              if (k === 'cloud' || k === 'slam' || k === 'havoc') this.knock(tgt.id);
            }
            const big = !!e.crit || k === 'havoc';
            this.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, e.crit ? `${formatNumber(e.damage)} chí mạng` : formatNumber(e.damage), big ? 'big' : 'normal');
          } else if (heroHit && ctx) {
            const local = { ...ctx, target: { x: tgt.x, y: tgt.y - 100 * BASE, groundY: tgt.y } };
            const k = e.kind;
            if (k === 'ultimate') {
              this.fx.spark(tgt.x, tgt.y - 90 * BASE, 'R', 1.6, att.facing);
              this.knock(tgt.id);
            } else if (k === 'dragonUpper') {
              // Đấm móc: vệt tay, tia lớn, địch bay lên.
              this.perf.hit(local, 'R', 'cross', 0);
              this.fx.spark(tgt.x, tgt.y - 70 * BASE, 'R', 1.5, att.facing);
              this.fx.dust(tgt.x, tgt.y, 4, 1, att.facing);
              if (!this.isBossUnit(tgt)) this.liftAt.set(tgt.id, this.vis);
              else this.knock(tgt.id);
              sfx.boom();
            } else if (k === 'dragonRampage') {
              // Loạn vũ trúng nhiều địch một lúc: tia ở từng địch, chỉ một tiếng đấm mỗi nhịp.
              this.fx.spark(tgt.x - att.facing * 10, tgt.y - (80 + Math.random() * 40) * BASE * tgt.scale, e.hand ?? 'R', 1.05, att.facing);
              if (tgt.id === att.action?.targetId || this.lastRampageSfx !== e.index) {
                this.lastRampageSfx = e.index ?? -1;
                sfx.punch(e.hand ?? 'R', 'flurry', e.index ?? 0);
                const fist = this.heroRig.fist();
                const sh = this.heroRig.shoulder();
                if (fist && sh) this.fx.trail(sh.x, sh.y, fist.x, fist.y, e.hand ?? 'R', local.size / 0.62);
              }
            } else if (k === 'dragonCounter') {
              this.counterAt = this.vis;
              this.counterSide = this.parrySide;
              this.perf.hit(local, e.hand ?? 'R', 'cross', 0);
              this.knock(tgt.id);
            } else if (k === 'dragonGodFist' || k === 'dragonGodWave') {
              this.fx.spark(tgt.x, tgt.y - 90 * BASE * tgt.scale, 'R', k === 'dragonGodFist' ? 2.4 : 1.4, att.facing);
              this.knock(tgt.id);
            } else if (k !== 'enemy') {
              this.perf.hit(local, e.hand ?? 'R', k as HitKind, e.index ?? 0);
              if (k === 'finisher') this.knock(tgt.id);
            }
            const big = k === 'finisher' || k === 'ultimate' || k === 'dragonUpper' || k === 'dragonGodFist';
            const act = att.action;
            // Huyết Mạch: số sát thương ngả dần sang đỏ theo tầng.
            const blood = att.passiveStacks / SKILL_TUNING.huyetmach.maxStacks;
            const tint = blood > 0 ? mixHex(big ? '#ffd76a' : '#ffffff', big ? '#ff6a3a' : '#ff8a7a', blood) : undefined;
            const label = e.crit
              ? `${formatNumber(e.damage)} chí mạng`
              : k === 'dragonCounter'
                ? `${formatNumber(e.damage)} phản đòn`
                : formatNumber(e.damage);
            if ((act?.kind === 'combo' || act?.kind === 'dragonRampage') && k !== 'ultimate' && k !== 'dragonCounter') {
              // Đánh liên hoàn: cộng dồn vào bảng đếm, chỉ cú Long Quyền bung số lớn riêng.
              if (this.comboTally.token !== act.token) this.comboTally = { token: act.token, hits: 0, total: 0 };
              this.comboTally.hits += 1;
              this.comboTally.total += e.damage;
              this.fx.comboCounter(att.x + att.facing * 70 * BASE, att.y - this.heroRig.height(att.scale) - 84, this.comboTally.hits, this.comboTally.total, e.kind === 'finisher');
              if (big) this.fx.number(tgt.x, top - 6, label, 'big', tint);
            } else {
              this.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, label, big ? 'big' : 'normal', tint);
            }
            if (e.heal > 0) this.fx.number(att.x, att.y - this.heroRig.height(att.scale) - 10, `+${e.heal}`, 'heal');
          } else {
            this.fx.spark(tgt.x - tgt.facing * 4, tgt.y - 95 * BASE * tgt.scale, 'enemy', 0.7, att.facing);
            sfx.enemyHit();
            if (e.absorbed > 0) this.fx.number(tgt.x, top - 4, `-${e.absorbed}`, 'shield');
            if (e.damage - e.absorbed > 0) this.fx.number(tgt.x + 14, top + 10, `-${e.damage - e.absorbed}`, 'enemy');
          }
          break;
        }
        case 'heroSkill': {
          this.playHeroSkillFx(e);
          break;
        }
        case 'saintFx': {
          this.playSaintFx(e);
          break;
        }
        case 'saint': {
          const u = sim.unit(e.unit)!;
          if (e.on) {
            this.fx.banner(u.x, u.y - this.heroHeight(u) - 40, 'Hoang Cổ Thánh Thể', 'Tốn 1 năng lượng mỗi giây · Phím 3 để trở về');
          } else {
            // Hết dạng Thánh Thể: ánh vàng tan ra.
            this.fx.transformBurst(u.x, u.y, 120);
            sfx.shield(false);
          }
          break;
        }
        case 'revive': {
          const u = sim.unit(e.unit)!;
          // Kim Huyết Bất Diệt: máu vàng hồi sinh tại chỗ.
          sfx.roar();
          this.fx.groundRing(u.x, u.y + 2, 2.2, 0xffc23a, 0, 0.95);
          this.fx.goldSmoke(u.x, u.y, 1.1);
          this.fx.banner(u.x, u.y - this.heroHeight(u) - 40, 'Kim Huyết Bất Diệt', `Hồi ${formatNumber(e.hp)} máu`);
          if (!this.fx.reduced) this.cameras.main.flash(220, 255, 214, 120);
          break;
        }
        case 'item':
          playItemCast(this, this.fx, e, (id) => {
            const u = sim.unit(id);
            return u ? u.y - (sim.heroIdOf(u) ? this.heroHeight(u) : this.enemyHeight(u)) : null;
          });
          break;
        case 'heroHeal': {
          const u = sim.unit(e.unit);
          if (u && e.amount > 0) {
            this.fx.groundRing(u.x, u.y + 2, 1.1, 0x4fd1c5, 0, 0.8);
            this.fx.number(u.x, u.y - this.heroHeight(u) - 8, `+${formatNumber(e.amount)}`, 'heal');
          }
          break;
        }
        case 'moonDomain': {
          if (e.on) {
            sfx.shield(true);
            shakeScreen(this, SHAKE_PX.medium, 140);
          }
          break;
        }
        case 'enemySkill': {
          const u = sim.unit(e.unit)!;
          const sk = skillDef(e.skill);
          if (sk) {
            // Giữ cả dòng chữ trong khung nhìn khi boss đứng sát mép.
            const view = this.cameras.main.worldView;
            const half = Math.min(300, view.width / 2);
            const bx = Math.min(view.right - half, Math.max(view.left + half, u.x));
            // Đặt cao hơn thanh máu và chỗ bật số sát thương để tên chiêu không đè lên số.
            this.fx.banner(bx, Math.max(view.top + 150, u.y - this.enemyHeight(u) - 120), sk.name);
          }
          break;
        }
        case 'enemySkillHit':
          this.forestSkillFx(e.unit, e.skill, e.points, e.tick, sim);
          break;
        case 'bloodline': {
          // Long Huyết bùng phát: hai vòng sóng đỏ, lóe đỏ, tên nội tại dưới chân (trên đầu là bảng đếm combo).
          const u = sim.unit(e.unit);
          if (u) {
            const sc = u.scale;
            this.fx.groundRing(u.x, u.y + 2, 2.6 * sc, 0xff3a3a, 0, 0.95);
            this.fx.groundRing(u.x, u.y + 2, 3.6 * sc, 0xff7a4a, 140, 0.8);
            this.fx.banner(u.x, u.y + 70, 'Huyết Mạch Thức Tỉnh', 'Long Quyền kết combo luôn chí mạng');
            sfx.roar();
            if (!this.fx.reduced) this.cameras.main.flash(200, 255, 70, 60);
          }
          break;
        }
        case 'dodge': {
          const u = sim.unit(e.unit)!;
          if (sim.heroIdOf(u) && e.parry) {
            // Long Bộ Tá Lực: gạt đòn ra trước mặt.
            this.fx.parryFlash(u.x + u.facing * 60 * BASE * u.scale, u.y - 95 * BASE * u.scale, u.facing, u.scale * 0.9);
            // tàn ảnh xanh ở chỗ đầu vừa rời đi, thân thật đã slip (xem PARRY_MS trong drawHero)
            this.parrySide = (this.parrySide + 1) % SLIP_FRAMES.length;
            if (this.vis - this.parryAt > PARRY_SNAP_MS * 2) {
              const frame = 'dragon_punch3';
              const m = frameMeta(frame);
              const size = BASE * u.scale;
              this.fx.ghost(texKey(frame), u.x, u.y, size * u.facing, size, (m.anchorX ?? m.w / 2) / m.w, (m.anchorY ?? m.h) / m.h, 0x9fe3ff, 0.4, 240, u.y - 0.5);
            }
            this.parryAt = this.vis;
            this.fx.number(u.x, u.y - this.heroHeight(u) - 4, 'Gạt', 'shield');
            sfx.whoosh();
          } else if (sim.heroIdOf(u) && u.action?.kind !== 'dragonGodFist') this.fx.number(u.x, u.y - this.heroHeight(u) - 4, 'Né', 'shield');
          break;
        }
        case 'dragonFx':
          this.playDragonFx(sim, e);
          break;
        case 'clone': {
          const u = sim.unit(e.unit)!;
          if (e.on) this.fx.goldSmoke(u.x, u.y, 0.8);
          break;
        }
        case 'pilot': {
          const u = sim.unit(e.unit);
          if (u && e.on) this.fx.banner(u.x, u.y - 300 * BASE, 'Điều khiển Mahoraga', 'Phím 1, 2, 3 · E để về Megumi');
          break;
        }
        case 'shiki':
        case 'shikiFx':
        case 'orb':
        case 'adapt':
        case 'totality':
          this.shikiR?.handleEvent(sim, e);
          break;
        case 'death': {
          const u = sim.unit(e.unit)!;
          if (u.shiki) this.shikiR?.markDead(u.id);
          this.deadAt.set(u.id, this.vis);
          this.fx.deathPoof(u.x, u.y);
          sfx.death();
          break;
        }
        case 'shield': {
          const u = sim.unit(e.unit)!;
          if (e.on) this.fx.shieldPop(u.x, u.y - 80 * BASE * u.scale, BASE / 0.62);
          sfx.shield(e.on);
          break;
        }
        case 'transform': {
          const u = sim.unit(e.unit)!;
          if (!e.on) {
            this.fx.transformBurst(u.x, u.y, 120);
            sfx.shield(false);
          } else this.fx.groundRing(u.x, u.y, 3, 0xffc94a);
          break;
        }
        case 'wave': {
          const view = this.cameras.main.worldView;
          this.fx.banner(view.centerX, view.top + 150, `Đợt ${e.wave}/${e.total}`, 'Quân tiếp viện kéo tới');
          break;
        }
        case 'end': {
          if (e.result.outcome !== 'victory') break;
          // Đòn kết liễu: chậm lại và camera hướng về kẻ địch vừa gục.
          const last = [...sim.enemies()].filter((u) => !u.alive).sort((a, b) => (this.deadAt.get(b.id) ?? 0) - (this.deadAt.get(a.id) ?? 0))[0];
          if (sim.speed === 1) this.feel.slow(700, 0.25);
          if (last && !this.fx.reduced) this.camLook = { x: last.x, y: last.y - 50, k: 0.16 };
          break;
        }
        default:
          break;
      }
    }
  }

  /** Nhịp loạn vũ vừa phát tiếng đấm (mỗi nhịp một tiếng dù trúng nhiều địch). */
  private lastRampageSfx = -1;

  private isBossUnit(u: Unit): boolean {
    const fid = forestIdOf(u.look);
    return u.look === 'shadowBoss' || (!!fid && !!FOREST_UNITS[fid].boss);
  }

  /** Các nhịp hiển thị chiêu dạng rồng: năm nhịp Long Thần Nhất Quyền, Cuồng Bạo. */
  private playDragonFx(sim: BattleSim, e: Extract<BattleEvent, { type: 'dragonFx' }>): void {
    const u = sim.unit(e.unit);
    if (!u) return;
    const size = BASE * u.scale;
    const height = this.heroRig.height(u.scale);
    const shake = (px: number, ms: number) => shakeScreen(this, px, ms);
    switch (e.fx) {
      case 'godStill': {
        // Tĩnh: chiến trường tối lại, chỉ còn Kael sáng.
        this.cineDimTarget = this.fx.reduced ? 0.45 : 0.7;
        this.fx.groundRing(u.x, u.y + 2, 2.2 * u.scale * 0.6, 0xffc94a, 0, 0.6);
        break;
      }
      case 'godEyes': {
        // Mở mắt: hai đốm đỏ, tiếng tim đập, đất rung nhẹ.
        const head = { x: u.x + u.facing * 34 * size, y: u.y - height * 0.9 };
        this.fx.dragonEyes(head.x, head.y, 16 * size, size / 0.62);
        sfx.rumble();
        shake(SHAKE_PX.medium, 160);
        break;
      }
      case 'godDash': {
        // Lướt: tàn ảnh dọc đường, mặt đất nứt theo.
        this.fx.groundCrack(e.x, e.toX, e.y, e.toY, u.scale * 0.6);
        const frame = 'dragon_punch3';
        const m = frameMeta(frame);
        const ox = (m.anchorX ?? m.w / 2) / m.w;
        const oy = (m.anchorY ?? m.h) / m.h;
        const n = this.fx.reduced ? 2 : 4;
        for (let i = 0; i < n; i++) {
          const k = i / n;
          this.fx.ghost(texKey(frame), e.x + (e.toX - e.x) * k, e.y + (e.toY - e.y) * k, size * u.facing, size, ox, oy, 0xffc94a, 0.5 - 0.08 * i, 420, CINE_SPIRIT_DEPTH, 40 * i);
        }
        sfx.whoosh();
        break;
      }
      case 'godFreeze': {
        // Ngưng: nắm đấm chạm ngực, im lặng, tên chiêu, bóng rồng nguyên thủy khổng lồ cùng tư thế sau lưng.
        const frame = poseFrame('dragon', 'crossR', 0);
        const m = frameMeta(frame);
        const ox = (m.anchorX ?? m.w / 2) / m.w;
        const oy = (m.anchorY ?? m.h) / m.h;
        const big = size * 2.6;
        this.fx.dragonSpirit(texKey(frame), u.x - u.facing * 70 * size, u.y + 8, big * u.facing, big, ox, oy, u.facing, SKILL_TUNING.longthan.freeze, CINE_SPIRIT_DEPTH);
        const fist = this.heroRig.fist();
        if (fist) this.fx.spark(fist.x, fist.y, 'R', 1.2, u.facing);
        this.fx.banner(u.x, u.y + 70, 'Long Thần Nhất Quyền');
        break;
      }
      case 'godBurst': {
        // Bùng: sóng quyền xuyên qua đích, màn hình loé trắng, rung mạnh, lớp tối tan.
        this.cineDimTarget = 0;
        const fist = this.heroRig.fist() ?? { x: e.x - u.facing * 20, y: u.y - 100 * size };
        const view = this.cameras.main.worldView;
        const room = u.facing > 0 ? view.right - fist.x : fist.x - view.x;
        this.fx.fistWave(fist.x, fist.y, u.facing, Math.max(260, Math.min(SKILL_TUNING.longthan.waveLength, room + 80)), e.y, size / 0.62);
        sfx.ultimate();
        sfx.boom();
        shake(SHAKE_PX.heavy, 320);
        if (!this.fx.reduced) this.cameras.main.flash(200, 255, 250, 235);
        break;
      }
      case 'godKill': {
        // Đòn kết liễu: dừng thêm một nhịp, Kael gầm.
        sfx.roar();
        this.fx.groundRing(u.x, u.y + 2, 2.8 * u.scale * 0.6, 0xff4a3a, 0, 0.9);
        if (!this.fx.reduced) this.cameras.main.flash(160, 255, 90, 60);
        break;
      }
      case 'frenzyOn': {
        this.fx.groundRing(u.x, u.y + 2, 2.6 * u.scale * 0.6, 0xff3a3a, 0, 0.95);
        this.fx.banner(u.x, u.y + 70, 'Cuồng Bạo', 'Không bị khống chế');
        sfx.roar();
        if (!this.fx.reduced) this.cameras.main.flash(180, 255, 60, 50);
        break;
      }
      case 'frenzyOff':
        break;
    }
  }

  /** Tia lửa, số sát thương và tiếng đấm cho đòn của Diệp Phàm. */
  private diephamHitFx(sim: BattleSim, att: Unit, tgt: Unit, k: string, damage: number, top: number, hand?: 'L' | 'R'): void {
    const saint = sim.isSaint(att);
    const heavy = k === 'diephamHeavy' || k === 'diephamFinal' || k === 'diephamSkill3' || k === 'diephamStomp' || k === 'diephamFist';
    const power = k === 'diephamSplash' ? 0.6 : heavy ? 1.6 : k === 'diephamSkill2' ? 0.85 : 1.05;
    this.fx.spark(tgt.x, tgt.y - 90 * BASE, hand ?? 'R', saint ? power * 1.25 : power, att.facing);
    if (heavy || k === 'diephamSkill1') this.knock(tgt.id);
    if (saint && k === 'diephamBasic') this.fx.groundRing(tgt.x, tgt.y + 2, 0.9, 0xffc23a, 0, 0.7);
    if (saint && k === 'diephamHeavy') this.fx.groundRing(tgt.x, tgt.y + 2, 1.5, 0xffc23a, 0, 0.85);
    if (k === 'diephamFinal') shakeScreen(this, SHAKE_PX.medium, 140);
    const suffix = k === 'diephamFinal' || k === 'diephamStomp' ? ' · Choáng' : '';
    this.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, `${formatNumber(damage)}${suffix}`, heavy ? 'big' : 'normal');
    if (heavy) sfx.boom();
    else sfx.punch(hand ?? 'R', k === 'diephamBasic' ? 'jab' : 'cross');
  }

  /** Hiệu ứng trúng đòn của Vân Long: nước bắn tung, sét giáng xuống, mưa sấm. */
  private vanlongHitFx(tgt: Unit, k: string, damage: number, top: number): void {
    const reduced = this.fx.reduced;
    if (k === 'vanlongBolt') {
      // Sét Long Châu nhảy từ mục tiêu này sang mục tiêu khác
      this.fx.sheetBurst(HERO_VFX_KEYS.vanlongLightning, 16, 32, tgt.x, tgt.y + 6, 240, { ground: true });
      this.knock(tgt.id);
      sfx.boom();
    } else if (k === 'vanlongStorm') {
      this.fx.sheetBurst(HERO_VFX_KEYS.vanlongStorm, 16, 30, tgt.x, tgt.y + 8, 260, { ground: true });
      this.knock(tgt.id);
    } else if (k === 'vanlongBasic') {
      this.fx.spark(tgt.x, tgt.y - 90 * BASE, 'L', 0.8, 1);
      if (!reduced) this.fx.groundRing(tgt.x, tgt.y + 2, 0.7, 0x3fd0c9, 0, 0.6);
      sfx.strike('vanlong');
    }
    const big = k === 'vanlongBolt' || k === 'vanlongStorm';
    this.fx.number(tgt.x + (Math.random() - 0.5) * 20, top - 6, formatNumber(damage), big ? 'big' : 'normal');
  }

  /** Hiệu ứng bộ chiêu dạng Thánh Thể của Diệp Phàm. */
  private playSaintFx(e: Extract<BattleEvent, { type: 'saintFx' }>): void {
    const reduced = this.fx.reduced;
    if (e.fx === 'wave') {
      // Thánh Quyền Băng Thiên: sóng vàng bay về trước theo cú đấm.
      const w = DIEPHAM_TUNING.bangthien;
      this.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, (8 / w.waveMs) * 1000, e.x, e.y - 78, e.toX, 120, e.facing, {
        blend: Phaser.BlendModes.SCREEN,
      });
    } else if (e.fx === 'leap') {
      // Thánh Hư Đạp Bộ: khuỵu gối tụ lực rồi bật lên, đất dưới chân vỡ bụi.
      this.fx.groundRing(e.x, e.y + 2, 1.2, 0xffc23a, 0, 0.8);
      this.time.delayedCall(e.delay, () => {
        if (!this.sys.isActive()) return;
        sfx.whoosh();
        this.fx.dust(e.x, e.y, reduced ? 3 : 8, 1.2, e.facing);
      });
    } else if (e.fx === 'crater') {
      // Đáp xuống: hố vàng, đá văng, rung màn hình.
      const c = DIEPHAM_TUNING.thanhhu;
      // Vành hố chiếm ~70% bề ngang ô, tâm hố ở ~74% chiều cao ô: đặt tâm ô cao hơn chân 24% cỡ ô.
      const size = (c.radius * 2) / 0.7;
      this.fx.sheetBurst(HERO_VFX_KEYS.diephamCrater, 16, 20, e.x, e.y - size * 0.24, size, { blend: Phaser.BlendModes.SCREEN, depth: 5 });
      this.fx.groundRing(e.x, e.y + 2, 2.6, 0xffc23a, 0, 0.95);
      sfx.boom();
      sfx.rumble();
      if (!reduced) this.fx.rocks(e.x, e.y, 9, e.facing, 1.1);
      shakeScreen(this, SHAKE_PX.heavy, 200);
    } else if (e.fx === 'call') {
      // Lục Đạo Thánh Quyền Lâm: tụ khí vàng quanh người trước khi tung chuỗi đấm.
      sfx.roar();
      this.fx.groundRing(e.x, e.y + 2, 1.8, 0xffd76a, 0, 0.9);
      this.fx.goldSmoke(e.x, e.y, 1.0);
    } else if (e.fx === 'fist') {
      // Nắm đấm vàng khổng lồ hiện trên cao sau đầu Diệp Phàm, bay chéo xuống chỗ địch, chạm đất nổ sóng vàng.
      const c = DIEPHAM_TUNING.quyenlam;
      const d = Math.max(0, e.delay);
      const hero = this.sim?.unit(e.unit);
      const hx = hero?.x ?? e.x - e.facing * 200;
      const hy = hero?.y ?? e.y;
      const hh = hero ? this.heroHeight(hero) : 230;
      // Mỗi nắm hiện ở chỗ hơi khác nhau phía trên vai sau để chuỗi đấm không chồng khít lên nhau.
      const jitter = ((Math.round(d / c.interval) % 3) - 1) * 34;
      const fromX = hx - e.facing * (50 + jitter * 0.5);
      const fromY = hy - hh * 1.25 + jitter;
      this.fx.flyingSheetBurst(HERO_VFX_KEYS.diephamFist, 16, 6, 24, fromX, fromY, e.x, e.y + 14, c.radius * 2.1, c.flyMs, { delay: d });
      this.fx.groundRing(e.x, e.y + 2, 2.0, 0xffc23a, d + c.flyMs, 0.9);
      this.time.delayedCall(d + c.flyMs, () => {
        if (!this.sys.isActive()) return;
        sfx.boom();
        if (!reduced) this.fx.rocks(e.x, e.y, 4, e.facing, 0.8);
        shakeScreen(this, SHAKE_PX.medium, 110);
      });
    }
  }

  private playHeroSkillFx(e: Extract<BattleEvent, { type: 'heroSkill' }>): void {
    if (e.heroId === 'megumi') {
      // Kết ấn: vũng bóng tím loang dưới chân hoặc chỗ thức thần sắp hiện ra.
      sfx.whoosh();
      this.fx.groundRing(e.toX, e.toY + 2, e.slot === 3 ? 2.2 : 1.2, 0x2a1d55, 0, 0.95);
      this.fx.groundRing(e.toX, e.toY + 2, e.slot === 3 ? 1.6 : 0.8, 0x7a5cff, 80, 0.8);
      if (e.slot === 3) this.fx.banner(e.x, e.y - 260 * BASE, 'Đại Triệu Hồi', 'Thập Chủng Ảnh Pháp');
      if (e.slot === 4) this.fx.number(e.x, e.y - 130, 'Trấn Bóng', 'shield', '#b9a3ff');
      return;
    }
    if (e.heroId === 'vanlong') {
      if (e.slot === 1) {
        // Thủy Long Quyển: vòi rồng nước dựng lên tại tâm xoáy rồi cuốn đối thủ về phía rồng
        const c = VANLONG_TUNING.thuylongquyen;
        sfx.whoosh();
        this.fx.groundRing(e.toX, e.toY + 2, 1.4, 0x3fd0c9, 0, 0.8);
        this.fx.sheetBurst(HERO_VFX_KEYS.vanlongVortex, 16, (16 / c.duration) * 1000, e.toX, e.toY + 10, c.radius * 2.6, { ground: true });
      } else if (e.slot === 2) {
        // Long Châu Lôi Kích: ngọc rồng loé sáng trước khi phóng sét
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.1, 0xb69cff, 0, 0.85);
      } else {
        // Cửu Thiên Lôi Vũ: rồng gầm, trời tối lại, sấm trút xuống cả chiến trường
        sfx.roar();
        this.fx.banner(e.x, e.y - 260 * BASE, 'Cửu Thiên Lôi Vũ', 'Sấm trút khắp chiến trường');
        this.cameras.main.flash(260, 120, 110, 220);
        shakeScreen(this, SHAKE_PX.medium, 300);
      }
      return;
    }
    if (e.heroId === 'diepham') {
      if (e.slot === 1) {
        // Hành Tự Bí: chớp người lướt xuyên hàng địch, để lại vệt sáng vàng
        const c = DIEPHAM_TUNING.hanhtubi;
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.1, 0xffc23a, 0, 0.85);
        this.fx.dust(e.x, e.y, this.fx.reduced ? 3 : 7, 1, e.facing);
        const midX = (e.x + e.toX) / 2;
        const midY = (e.y + e.toY) / 2;
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamDash, 16, 26, midX, midY - 70, Math.abs(e.toX - e.x) + 140, {
          delay: c.dashStart - 40,
          flipX: e.facing < 0,
        });
        this.fx.groundRing(e.toX, e.toY + 2, 1.0, 0xffc23a, c.dashEnd, 0.8);
        shakeScreen(this, SHAKE_PX.light, 110);
      } else if (e.slot === 2) {
        // Lục Đạo Luân Hồi Quyền: 5 vòng xoáy nhỏ bay về trước, cú cuối luân bàn lớn nổ tung
        const c = DIEPHAM_TUNING.lucdao;
        const last = c.punchTimes.length - 1;
        c.punchTimes.forEach((at, i) => {
          if (i === last) return;
          const off = i % 2 === 0 ? -8 : 8;
          this.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, 30, e.x + e.facing * 48, e.y - 70 + off, e.toX, 90, e.facing, {
            delay: at - 40,
            blend: Phaser.BlendModes.SCREEN,
          });
        });
        const fin = c.punchTimes[last];
        const cx = e.x + e.facing * c.range * 0.55;
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamWheel, 16, 22, cx, e.y - 40, 300, { delay: fin - 120, blend: Phaser.BlendModes.SCREEN });
        this.fx.groundRing(cx, e.y + 2, 2.2, 0xffc23a, fin, 0.9);
        sfx.whoosh();
        this.time.delayedCall(fin, () => {
          if (!this.sys.isActive()) return;
          sfx.boom();
          if (!this.fx.reduced) this.fx.rocks(cx, e.y, 6, e.facing, 0.9);
        });
      } else if (e.slot === 3) {
        // Hiển Hóa: khựng tụ khí, vân vàng, bóng thánh nhân khổng lồ sau lưng, lóe vàng và rung màn hình
        const c = DIEPHAM_TUNING.hienhoa;
        sfx.roar();
        this.fx.groundRing(e.x, e.y + 2, 1.6, 0xffc23a, 0, 0.95);
        this.fx.goldSmoke(e.x, e.y, 1.2);
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamAwaken, 16, 15, e.x - e.facing * 10, e.y + 20, 460, {
          ground: true,
          blend: Phaser.BlendModes.SCREEN,
        });
        this.fx.groundRing(e.x, e.y + 2, 3.2, 0xffd76a, c.burstAt, 0.95);
        this.time.delayedCall(c.burstAt, () => {
          if (!this.sys.isActive()) return;
          sfx.boom();
          sfx.rumble();
          if (!this.fx.reduced) this.cameras.main.flash(260, 255, 214, 120);
          shakeScreen(this, SHAKE_PX.heavy, 180);
        });
      }
      return;
    }

    if (e.heroId === 'lubu') {
      if (e.slot === 1) {
        // Xích Thố Đột Kích: vệt thương đỏ rực xuyên tuyến + bụi lửa
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.2, 0xc8322b, 0, 0.85);
        this.fx.dust(e.x, e.y, this.fx.reduced ? 3 : 7, 1.1, e.facing);
        this.fx.trail(e.x, e.y - 68, e.toX + e.facing * 50, e.toY - 68, 'R', 1.5);
        shakeScreen(this, SHAKE_PX.light, 110);
      } else if (e.slot === 2) {
        // Bá Vương Trảm: sóng trăng khuyết lửa (vfx_lubu_crescent_4x4) phóng rộng về trước
        sfx.whoosh();
        this.fx.groundRing(e.x + e.facing * 24, e.y + 2, 1.55, 0xff5a28, LUBU_TUNING.bavuong.slashAt - 80, 0.9);
        this.fx.travelingSheetWave(
          HERO_VFX_KEYS.lubuCrescent,
          15,
          22,
          e.x + e.facing * 56,
          e.y - 74,
          e.toX,
          255,
          e.facing,
          { delay: 210, blend: Phaser.BlendModes.SCREEN },
        );
        shakeScreen(this, SHAKE_PX.medium, 130);
      } else if (e.slot === 3) {
        // Ma Thần Giáng Thế: tụ hắc-huyết khí -> nhảy cao -> nện xuống kích nổ vfx_lubu_ultimate_4x4
        sfx.roar();
        this.fx.groundRing(e.x, e.y + 2, 1.8, 0xc8322b, 0, 0.95);
        this.fx.dust(e.x, e.y, this.fx.reduced ? 4 : 9, 1.25, 0);
        const slamDelay = LUBU_TUNING.mathan.slamAt - 60;
        this.fx.sheetBurst(HERO_VFX_KEYS.lubuUltimate, 15, 20, e.toX, e.toY + 12, 370, {
          delay: slamDelay,
          ground: true,
          blend: Phaser.BlendModes.SCREEN,
        });
        this.fx.groundRing(e.toX, e.toY + 2, 2.5, 0xff4b2b, LUBU_TUNING.mathan.slamAt, 0.95);
        this.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
          if (!this.sys.isActive()) return;
          sfx.boom();
          sfx.rumble();
          if (!this.fx.reduced) this.fx.rocks(e.toX, e.toY, 9, e.facing, 1.15);
          shakeScreen(this, SHAKE_PX.heavy, 165);
        });
      }
      return;
    }

    if (e.heroId === 'chucuoi') {
      if (e.slot === 1) {
        // Nguyệt Ảnh Lướt: vệt trăng ngọc lam lướt nhanh + lá đa bay theo
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.15, 0x4fd1c5, 0, 0.85);
        this.fx.trail(e.x, e.y - 64, e.toX + e.facing * 45, e.toY - 64, 'L', 1.35);
        for (let i = 0; i < (this.fx.reduced ? 2 : 5); i++) {
          this.fx.banyanLeaf(e.x + (e.toX - e.x) * (i / 5), e.y - 54, e.facing * 35, 36, 900);
        }
      } else if (e.slot === 2) {
        // Trảm Cành Đa: sóng ánh trăng lá đa (vfx_chucuoi_crescent_4x4) toả rộng hình quạt
        sfx.whoosh();
        this.fx.groundRing(e.x + e.facing * 20, e.y + 2, 1.5, 0x4fd1c5, 190, 0.88);
        this.fx.travelingSheetWave(
          HERO_VFX_KEYS.chucuoiCrescent,
          15,
          22,
          e.x + e.facing * 52,
          e.y - 72,
          e.toX,
          260,
          e.facing,
          { delay: 200, blend: Phaser.BlendModes.SCREEN },
        );
        for (let i = 0; i < (this.fx.reduced ? 3 : 8); i++) {
          this.fx.banyanLeaf(
            e.x + e.facing * (60 + i * 28),
            e.y - 90 + (i % 3 - 1) * 26,
            e.facing * (50 + Math.random() * 40),
            65 + Math.random() * 40,
            1300,
          );
        }
        shakeScreen(this, SHAKE_PX.light, 120);
      } else if (e.slot === 3) {
        // Cây Đa Lên Trăng: phát vfx_chucuoi_moon_ascension_4x4 ở giữa chiến trường
        sfx.roar();
        this.fx.groundRing(e.x, e.y + 2, 1.9, 0xffd76a, 0, 0.9);
        this.fx.groundRing(e.toX, e.toY + 2, 2.7, 0x4fd1c5, 160, 0.85);
        this.fx.sheetBurst(HERO_VFX_KEYS.chucuoiAscension, 15, 14, e.toX, e.toY + 24, 430, {
          ground: true,
          blend: Phaser.BlendModes.SCREEN,
        });
      }
    }
  }

  private drawBars(sim: BattleSim): void {
    const g = this.bars;
    g.clear();
    if (this.phase === 'deploy') return;
    for (const u of sim.units) {
      // Lính địch: thanh máu do bộ vẽ quân đoàn vẽ.
      if (!u.alive || u.untargetable || u.troopKind !== null) continue;
      const isHero = !!sim.heroIdOf(u);
      const height = !isHero ? this.enemyHeight(u) : u.team === 'hero' ? this.heroHeight(u) : this.withFoeView(sim, () => this.heroHeight(u));
      const fid = forestIdOf(u.look);
      const big = fid ? FOREST_UNITS[fid] : null;
      const w = isHero ? 64 : big?.boss && big.skills.length ? 96 : u.look === 'shadowBoss' || (big && big.hpMult >= 20) ? 70 : 54;
      const x = u.x - w / 2;
      const y = u.y - height - 16;
      g.fillStyle(0x0b0806, 0.75).fillRoundedRect(x - 2, y - 2, w + 4, 9, 3);
      g.fillStyle(u.team === 'hero' ? 0x4be37a : 0xe0525a, 1).fillRoundedRect(x, y, Math.max(0, (w * u.hp) / u.maxHp), 5, 2);
      if (u.shield > 0) g.fillStyle(0x7fd8ff, 0.9).fillRect(x, y - 3, Math.min(w, (w * u.shield) / u.maxHp), 2);
      if (isHero) {
        g.fillStyle(0xf2c14e, 1).fillRect(x, y + 6, (w * u.energy) / SKILL_TUNING.energy.max, 2);
      }
    }
  }

  private drawZone(): void {
    const z = this.zone;
    z.clear();
    this.dropMarker.setVisible(this.phase === 'deploy');
    if (this.phase === 'deploy') {
      const pulse = 0.5 + 0.5 * Math.sin(this.deployTime / 320);
      z.fillStyle(0x7fe0ff, 0.06 + 0.04 * pulse);
      z.fillRect(60 - 30, ARENA.floorTop - 20, ARENA.dropMaxX - 60 + 60, ARENA.floorBottom - ARENA.floorTop + 40);
      z.lineStyle(2, 0x7fe0ff, 0.45 + 0.3 * pulse);
      z.strokeRect(60 - 30, ARENA.floorTop - 20, ARENA.dropMaxX - 60 + 60, ARENA.floorBottom - ARENA.floorTop + 40);
      this.dropMarker.setPosition(this.drop.x, this.drop.y + 2).setAlpha(0.6 + 0.4 * pulse);
      if (this.sim) {
        for (const sub of this.sim.allyHeroes) {
          z.lineStyle(1.6, 0x7ef4e6, 0.35 + 0.2 * pulse).strokeEllipse(sub.x, sub.y + 3, 52, 16);
        }
      }
      return;
    }

    if (this.phase !== 'fight' || !this.sim) return;
    const sim = this.sim;
    const pulse = 0.5 + 0.5 * Math.sin(this.vis / 220);

    for (const sub of sim.allyHeroes) {
      if (!sub.alive) continue;
      z.lineStyle(1.6, 0x7ef4e6, 0.28 + 0.15 * pulse).strokeEllipse(sub.x, sub.y + 4, 52, 16);
    }

    if (sim.hero.alive) {
      z.fillStyle(0xffd76a, 0.1 + 0.05 * pulse).fillEllipse(sim.hero.x, sim.hero.y + 4, 68, 22);
      z.lineStyle(2.5, 0xffe38a, 0.78 + 0.2 * pulse).strokeEllipse(sim.hero.x, sim.hero.y + 4, 68, 22);

      const dest = sim.manualMoveTarget();
      if (dest) {
        z.lineStyle(1.8, 0x6ce8ff, 0.45).lineBetween(sim.hero.x, sim.hero.y + 3, dest.x, dest.y + 3);
        z.lineStyle(2.4, 0x6ce8ff, 0.85).strokeEllipse(dest.x, dest.y + 3, 40 + 8 * pulse, 13 + 3 * pulse);
        z.fillStyle(0xbff6ff, 0.8).fillCircle(dest.x, dest.y + 3, 3.5);
      }
    }

    const focusId = sim.focusedTargetId();
    if (focusId !== null) {
      const foe = sim.unit(focusId);
      if (foe?.alive) {
        z.lineStyle(2.5, 0xff4769, 0.75 + 0.22 * pulse).strokeEllipse(foe.x, foe.y + 4, 62 + 6 * pulse, 20 + 2 * pulse);
      }
    }
  }
}
