import Phaser from 'phaser';
import { BattleSky } from '../battle/BattleSky';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { HitFeel } from '../battle/HitFeel';
import { COURTS, homeCourt, type Court } from '../config/courts';
import { campaignTerrain, chapterZone, tileZone, towerTerrain, towerZone, type TerrainId } from '../config/terrain';
import { drawTerrainWarning } from './arena/terrainFx';
import { BossActors } from './arena/bossActors';
import { queueBossArt } from './arena/bossArt';
import { BossFloor } from './arena/bossZones';
import { PROLOGUE, showcaseEnemyLevel } from '../config/prologue';
import { ArmyRenderer, preloadArmyAssets } from '../battle/ArmyRenderer';
import { pickAutoSummonKind } from '../battle/autoBattle';
import { ARENA, BattleSim, clampDrop, type BattleEvent, type Unit } from '../battle/BattleSim';
import { smoothView } from '../battle/smoothView';
import { SubHeroRenderer } from '../battle/SubHeroRenderer';
import { preloadFighters } from '../battle/heroArt';
import { loadThen } from '../battle/loadGuard';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { EnemyRig } from '../battle/EnemyRig';
import { ensureForestSheets, SheetRig } from '../battle/SheetRig';
import { shakeScreen, SHAKE_PX } from '../battle/screenShake';
import { fightSettings } from '../battle/fightSettings';
import { ADVENTURE_MAX_STAGE, adventureEnemies, adventureStage, adventureUnits } from '../config/campaign';
import { ARENA_ROSTERS, FOREST_UNITS, rosterUnits, type ArenaRosterId, type ForestUnitId } from '../config/forest';
import { FightFx } from '../battle/FightFx';
import { preloadSpells } from '../battle/SpellArt';
import { HeroSignature } from '../battle/HeroSignature';
import { createFightTextures } from '../battle/fightTextures';
import { HeroPerformer, type PerformCtx } from '../battle/HeroPerformer';
import { HeroSheetRig, isSheetHero, type SheetHeroAnim, type SheetHeroId } from '../battle/HeroSheetRig';
import { preloadShikigami, ShikigamiRenderer } from '../battle/ShikigamiRenderer';
import { SHIKIGAMI, TAMING_BOSS, type ShikigamiId } from '../config/megumi';
import { KaelRig } from '../battle/KaelRig';
import { WukongPerformer } from '../battle/WukongPerformer';
import { WukongRig } from '../battle/WukongRig';
import { type HeroId } from '../config/heroes';
import type { WukongState } from '../heroes/wukongArt';
import { bus } from '../core/EventBus';
import { preloadKaelFrames, shadowFrames } from '../heroes/kaelArt';
import { ArenaHud, type ArenaReward, type ArenaWitsResult } from '../ui/arena/ArenaHud';
import { SummonMenu } from '../ui/army/SummonMenu';
import { LanePanel } from '../ui/defense/LanePanel';
import { laneTroopCost } from '../config/lane';
import { ARENA_ECONOMY } from '../config/battleGold';
import LANE_ART from '../config/laneArt.json';
import { factionTroops, MAX_TROOPS } from '../config/army';
import { game } from '../core/GameContext';
import { adventureBest, adventureNextStage, grantAdventureStage, grantTowerFloor, towerNextFloor } from '../systems/DailyQuestManager';
import { BOSSES, type BossId } from '../config/bosses';
import { standing as bossStanding } from '../battle/arena/bosses/core';
import { TILE_WAVE_TIME_MS, tileArmy, tileOpening, tileReward, tileUnits, tileWaves, type TileArmy, type TileDef } from '../config/territory';
import type { AfterBattle } from '../config/expedition';
import { recordStage } from '../systems/campaignStars';
import { TOWER_MAX_FLOOR, towerEnemies, towerLevel, towerReward, towerUnits } from '../config/tower';
import { toast } from '../ui/Toast';
import { onKael, WakeCue } from './wakeCue';
import { ItemStrip } from '../ui/itemStrip';
import { WITS_STAGES, witsStage } from '../config/wits';
import { WITS_SPOTS } from '../battle/wits/WitsDuel';
import { claimWits, witsOpen } from '../systems/wits';

/**
 * Đấu trường PvE. Dữ liệu trận nằm trong BattleSim, tách khỏi vương quốc: không đọc hay ghi bản lưu
 * ngoài việc đọc cấp tướng lúc vào trận.
 */
import {
  type ArenaData,
  BASE,
  POST_END_MS,
  CINE_DIM_DEPTH,
  NARROW_VIEW_W,
  NARROW_BOTTOM_UI,
  WIDE_BOTTOM_UI,
  BOSS_AGAIN_MS,
  BOSS_INTRO_MS,
  BOSS_MEET_MS,
  LANE_MINE,
  LANE_MINER,
  ARENA_MINE_H,
  type HeroView,
} from './arena/shared';
import * as heroDraw from './arena/heroDraw';
import * as enemyDraw from './arena/enemyDraw';
import * as arenaEvents from './arena/events';
import * as heroFx from './arena/heroFx';
import * as stage from './arena/stage';
import { incoming } from '../battle/arena/Guard';
import { drawSignals } from './arena/deflect';
import { WitsFlow } from './arena/wits';
import { WITS_BOOK } from './arena/witsFx';
export { type ArenaData } from './arena/shared';

/** Trí Chiến không tính giờ: mốc này chỉ để mô phỏng có một giới hạn. */
const WITS_TIME_MS = 6 * 3600_000;
/** Boss Trí Chiến nói một câu lúc ra sân nên màn xuất hiện dài hơn. */
const BOSS_TAUNT_MS = 2600;
/** Boss Đấu trường đã giới thiệu trong phiên này: lần sau màn xuất hiện ngắn lại. */
const bossesMet = new Set<BossId>();

export class ArenaScene extends Phaser.Scene {
  sim: BattleSim | null = null;
  hud!: ArenaHud;
  fx!: FightFx;
  signature!: HeroSignature;
  perf!: HeroPerformer;
  heroRig!: KaelRig;
  enemyRigs = new Map<number, EnemyRig>();
  /** Quái rừng có tranh sprite sheet. */
  sheetRigs = new Map<number, SheetRig>();
  roster: ArenaRosterId = 'training';
  /** Tầng Tháp thử thách đang đánh, null nếu không phải trận tháp. */
  tower: number | null = null;
  /** Ải của Chiến dịch Vượt ải đang đánh (1..20), null nếu không phải trận vượt ải. */
  campaign: number | null = null;
  tile: TileDef | null = null;
  taming: ShikigamiId | null = null;
  duel: { heroId: HeroId; level: number } | null = null;
  /** Trí Chiến: số thứ tự trận, và phần hỏi đáp trên sân. */
  witsNo: number | null = null;
  wits: WitsFlow | null = null;
  /** Ô trang bị đặc biệt trong trận (ô của Chủ tướng bấm được). */
  itemStrip = new ItemStrip('arena', () => this.useItem());
  shikiR: ShikigamiRenderer | null = null;
  autoStartTimer: Phaser.Time.TimerEvent | null = null;
  availableKinds: number[] = [];
  /** Dùng thử toàn bộ kỹ năng: không lưu, không tốn tài nguyên. */
  trial = false;
  prologue = false;
  showcase = false;
  court: Court = 'dragon';
  /** Trận tập cho người mới: tướng tự chạy và đánh thường, chiêu để người chơi tự bấm. */
  guided = false;
  feel = new HitFeel();
  /** Thời gian còn lại của màn boss xuất hiện (ms thực); trận đứng yên trong lúc này. */
  introLeft = 0;
  hadIntro = false;
  camZoom = 1;
  duelZoom = 0;
  duelOffset = 0;
  private guardCue = false;
  /** Camera phóng vào: mức hiện tại, và điểm đang hướng tới. */
  camKick = 0;
  camLook: { x: number; y: number; k: number } | null = null;
  camLookK = 0;
  /** Thời gian còn lại của một lần lia camera ngắn (ms thực); 0 là không hẹn giờ. */
  private lookLeft = 0;
  vignette!: Phaser.GameObjects.Image;
  bars!: Phaser.GameObjects.Graphics;
  zone!: Phaser.GameObjects.Graphics;
  warning!: Phaser.GameObjects.Graphics;
  terrainGfx!: Phaser.GameObjects.Graphics;
  /** Vùng chiêu của boss trên sàn, và các vật đi theo boss. */
  bossFloor!: BossFloor;
  bossActors!: BossActors;
  deflector!: Phaser.GameObjects.Graphics;
  dropMarker!: Phaser.GameObjects.Image;
  pending: BattleEvent[] = [];
  comboTally = { token: -1, hits: 0, total: 0 };
  phase: 'deploy' | 'fight' | 'result' = 'deploy';
  /** Người chơi đang trực tiếp điều khiển tướng. Tắt thì tướng tự đánh; ấn khung tướng để bật/tắt. */
  piloting = false;
  private readonly wakeCue = new WakeCue();
  narrow = false;
  camX = NARROW_VIEW_W / 2 + 60;
  camY = 0;
  /** Phần cảnh được nâng lên trong lúc bảng chuẩn bị che nửa dưới màn hình điện thoại dọc. */
  prepLift = 0;
  drop = { x: 300, y: 470 };
  level = 1;
  realLevel = 1;
  dev = false;
  vis = 0;
  endedAt = -1;
  actionToken = -1;
  lastCueT = -1;
  knockAt = new Map<number, number>();
  knockAmp = new Map<number, number>();
  /** Bá Long Trảo Quyền: mốc địch bị hất lên không. */
  /** Long Bộ Tá Lực: mốc hiển thị của lần gạt đòn gần nhất. */
  parryAt = -1e9;
  /** Kiểu slip của lần gạt này (chỉ số trong SLIP_FRAMES), luân phiên. */
  parrySide = 2;
  /** Mốc cú đấm phản vừa trúng, và kiểu slip trước nó. */
  counterAt = -1e9;
  counterSide = 0;
  deadAt = new Map<number, number>();
  /** Lớp tối khi dừng hình (tuyệt kỹ của Dương Tiễn) và độ tối đang hướng tới. */
  cineDim!: Phaser.GameObjects.Rectangle;
  cineDimTarget = 0;
  /** Đồng hồ vẽ của đối thủ: đứng yên trong lúc dừng hình nên nhịp thở, bước chạy cũng dừng. */
  enemyVis = 0;
  deployTime = 0;
  heroId: HeroId = 'kael';
  allies: TeamMemberSpec[] = [];
  squadOrder: TeamMemberSpec[] = [];
  playerSheetRigs = new Map<SheetHeroId, HeroSheetRig>();
  cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  wasd: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  } | null = null;
  subHeroes!: SubHeroRenderer;
  wkPerf!: WukongPerformer;
  /** Ngộ Không và phân thân, theo mã đơn vị. */
  wkRigs = new Map<number, WukongRig>();
  /** Trạng thái đứng chờ hoặc chạy và mốc bắt đầu, để chuỗi khung luôn bắt đầu từ tư thế gốc. */
  wkState = new Map<number, { state: WukongState; since: number }>();
  /** Phân thân đã tan: mốc bắt đầu mờ đi. */
  wkGone = new Map<number, number>();
  /** Tướng dùng chuẩn 4×3 (Lữ Bố, Chú Cuội). */
  sheetHeroRig: HeroSheetRig | null = null;
  /** Mốc bắt đầu dạng Thánh Thể để phóng to dần (-1 khi không ở dạng này). */
  saintSince = -1;
  shAnimState: { anim: SheetHeroAnim; since: number } = { anim: 'idle', since: 0 };
  /** Hiệu ứng vòng choáng / cháy / chậm trên đối thủ. */
  statusGfx!: Phaser.GameObjects.Graphics;
  /** Lớp chuyển cảnh Lãnh Địa Mặt Trăng 15 giây (tuyệt kỹ Chú Cuội). */
  arenaFloorImg!: Phaser.GameObjects.Image;
  torchObjs: Phaser.GameObjects.Image[] = [];
  moonBg!: Phaser.GameObjects.Image;
  moonFloorOverlay!: Phaser.GameObjects.Graphics;
  moonAlpha = 0;
  private sky!: BattleSky;
  leafTimer = 0;
  army!: ArmyRenderer;
  /** Quân giữ ô của nền văn minh khác (null: trận quái). */
  tileForce: TileArmy | null = null;
  /** Trạng thái vẽ của tướng địch, và hiệu ứng đòn của nó. */
  foeView: HeroView | null = null;
  foeCtx: PerformCtx | null = null;
  /** Lính địch vẽ bằng bộ vẽ quân đoàn, thanh máu đỏ. */
  foeArmy: ArmyRenderer | null = null;
  foeArmyGone = new Set<number>();
  summonMenu!: SummonMenu;
  /** Vàng trong trận và nút thuê thợ mỏ (không có ở chế độ dùng thử). */
  goldPanel: LanePanel | null = null;
  mineImg: Phaser.GameObjects.Image | null = null;
  minerSprites = new Map<number, Phaser.GameObjects.Sprite>();
  offBus: (() => void)[] = [];

  constructor() {
    super('Arena');
  }

  init(data: ArenaData): void {
    this.realLevel = data.level;
    this.level = data.level;
    this.dev = data.dev;
    this.heroId = data.heroId ?? 'kael';
    this.court = data.court ?? homeCourt(this.heroId);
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
    this.showcase = !!data.showcase;
    if (this.prologue) {
      this.trial = true;
      this.roster = this.showcase && data.roster ? data.roster : PROLOGUE.roster;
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
    this.witsNo = data.wits ?? null;
    if (this.witsNo) {
      // Trí Chiến: tướng dẫn đầu một mình, sân và boss theo trận.
      this.tile = this.duel = null;
      this.tower = this.campaign = this.taming = null;
      this.trial = this.prologue = false;
      this.allies = [];
      this.squadOrder = [{ heroId: this.heroId, level: this.level }];
      this.drop = { x: WITS_SPOTS.left, y: WITS_SPOTS.y };
    }
    // Đối luyện dùng chung bộ vẽ tướng địch của Viễn chinh, chỉ khác là không có lính.
    this.tileForce = this.duel ? { hero: { ...this.duel, x: 860, y: 470, hpMult: 1, atkMult: 1 }, troops: [] } : this.tile ? tileArmy(this.tile) : null;
    this.foeView = null;
    this.foeCtx = null;
    this.foeArmy = null;
    this.foeArmyGone.clear();
  }

  /** Vùng của trận: quyết định tranh nền. Luyện tập, Đối luyện, Ải Thu Phục và ô làng dùng sân nhà. */
  terrainZone(): TerrainId | null {
    if (this.duel || this.taming || this.prologue || this.witsNo) return null;
    if (this.tile) return tileZone(this.tile);
    if (this.campaign) return chapterZone(adventureStage(this.campaign).chapter);
    return this.tower ? towerZone(this.tower) : null;
  }

  /** Địa thế hoạt động trong trận. Hai ải đầu, hai tầng đầu và chế độ dùng thử chưa có. */
  terrainId(): TerrainId | null {
    if (this.trial) return null;
    if (this.campaign) return campaignTerrain(this.campaign, adventureStage(this.campaign).chapter);
    if (this.tower) return towerTerrain(this.tower);
    return this.terrainZone();
  }

  /** Đổi nền theo trận hiện tại, nạp tranh trước nếu chưa có (đi tiếp lên tầng hoặc ải thuộc vùng khác). */
  loadCourt(): void {
    loadThen(this, () => stage.queueCourt(this), () => this.sys.isActive() && stage.applyBg(this));
  }

  /** Quái cần tải tranh cho trận hiện tại. */
  neededUnits(): ForestUnitId[] {
    if (this.duel) return [];
    if (this.witsNo) return [witsStage(this.witsNo).boss];
    if (this.tile) return this.tileForce ? [] : tileUnits(this.tile);
    if (this.campaign) return adventureUnits(this.campaign);
    return this.tower ? towerUnits(this.tower) : rosterUnits(this.roster);
  }

  preload(): void {
    this.load.on(Phaser.Loader.Events.PROGRESS, this.reportLoading, this);
    preloadSpells(this);
    // Lính của mọi phe có tướng trong đội (đổi tướng điều khiển thì đổi phe lính), cộng lính giữ ô đất.
    if (!this.duel && !this.witsNo) {
      preloadArmyAssets(this, [
        ...this.squadOrder.flatMap((m) => factionTroops(m.heroId).map((d) => d.kind)),
        ...(this.tileForce?.troops ?? []).map((t) => t.kind),
      ]);
    }
    stage.queueCourt(this);
    if (this.witsNo && !this.textures.exists(WITS_BOOK)) this.load.image(WITS_BOOK, 'assets/result/book.webp');
    if (this.squadOrder.some((m) => m.heroId === 'megumi') || this.tileForce?.hero.heroId === 'megumi' || this.taming) preloadShikigami(this);
    if (!this.textures.exists(LANE_MINE)) this.load.image(LANE_MINE, 'assets/lane/gold_mine.webp');
    if (!this.textures.exists(LANE_MINER)) {
      this.load.spritesheet(LANE_MINER, 'assets/lane/miner.webp', { frameWidth: LANE_ART.miner.cellW, frameHeight: LANE_ART.miner.cellH });
    }
    preloadFighters(this, [...this.squadOrder, ...(this.tileForce ? [this.tileForce.hero] : [])]);
    // Bóng tập luyện mượn khung của Kael.
    if (!this.neededUnits().length && !this.tileForce && !this.taming) preloadKaelFrames(this, [...shadowFrames('t5'), ...shadowFrames('dragon')]);
  }

  create(): void {
    createFightTextures(this);
    stage.drawArena(this);
    this.fx = new FightFx(this, 5000, 2);
    this.signature = new HeroSignature(this, this.fx);
    this.sky = new BattleSky(this);
    this.fx.presentBanner = (title, detail, hero, form) => this.hud.panel.announce(this.vis, title, detail, hero, form);
    this.perf = new HeroPerformer(this);
    this.bars = this.add.graphics().setDepth(4800);
    this.statusGfx = this.add.graphics().setDepth(4790);
    this.zone = this.add.graphics().setDepth(3);
    this.warning = this.add.graphics().setDepth(1.5);
    this.terrainGfx = this.add.graphics().setDepth(1.4);
    this.bossFloor = new BossFloor(this);
    this.bossActors = new BossActors(this);
    this.deflector = this.add.graphics().setDepth(4770);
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
        onGuard: () => this.guard(),
        onPause: () => this.pauseBattle(),
        onUltimate: () => this.sim?.requestUltimate(),
        onTransform: () => this.sim?.requestTransform(),
        onWake: () => this.wakeKael(),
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
          this.sim?.setAutoSkill(on);
        },
        onAutoSub: (on) => {
          this.sim?.setAutoSub(on);
        },
        onAutoSummon: () => {},
        onAutoAdvance: (on) => {
          if (on && this.phase === 'deploy') this.scheduleAutoStart();
        },
        onSelectHero: (heroId) => this.selectControlledHero(heroId),
        onLeave: (open) => this.leave(open),
        onReplay: () => {
          this.resetDeploy();
          if (this.witsNo) this.startFight();
        },
        onNextWits: () => {
          if (!this.witsNo) return;
          // Boss và sân khác hẳn: dựng lại cảnh để tải đúng tranh.
          // Các câu vừa trả lời đúng đã cho tướng XP, nên lấy lại cấp hiện tại.
          this.scene.restart({ level: game().heroes.level(this.heroId) || this.realLevel, dev: this.dev, heroId: this.heroId, wits: this.witsNo + 1 } satisfies ArenaData);
        },
        onTestLevel: (lv) => {
          const level = lv ?? this.realLevel;
          // Cấp thử có thể thuộc bậc khác: đợi đủ tranh bậc đó rồi mới đổi.
          loadThen(this, () => preloadFighters(this, [{ heroId: this.heroId, level }]), () => {
            if (!this.sys.isActive()) return;
            this.level = level;
            this.hud.setLevel(level, lv !== null);
            this.resetDeploy();
          });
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
          this.loadCourt();
          this.resetDeploy();
          queueBossArt(this, rosterUnits(id));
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
      () => {
        if (this.phase === 'fight' && this.sim?.crew?.hire()) sfx.ui();
      },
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
    this.input.keyboard?.on('keydown-F', (e: KeyboardEvent) => { if (!e.repeat) this.guard(); });
    this.input.keyboard?.on('keydown-P', (e: KeyboardEvent) => { if (!e.repeat) this.pauseBattle(); });
    this.input.keyboard?.on('keydown-ONE', () => {
      if (this.phase !== 'fight' || !this.sim) return;
      if (this.sim.pilotingShiki) this.sim.requestMahoragaSkill(1);
      else if (this.sim.isTriSkillHero) this.sim.requestSkill1();
      else if (this.sim.heroId === 'kael') this.sim.requestCombo();
      else this.sim.requestUltimate();
    });
    // Kael: 1 Bách Liệt Quyền, 2 Thiên Long Phá Giới, 3 Bão Quyền. Ngộ Không: 1 Phân Thân, 2 Đại Náo.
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
    this.input.keyboard?.on('keydown-T', () => this.wakeKael());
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
    this.hud.setPrologue(this.prologue, this.showcase);
    this.hud.setWits(!!this.witsNo);
    this.hud.setSetup(this.trial, this.roster, this.tower, this.campaign);
    this.loadEnemyArt();
    this.wits = this.witsNo ? new WitsFlow(this, this.witsNo) : null;
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => this.cleanup());
    this.resetDeploy();
    // Tranh quái tải sau tranh tướng: đủ cả hai mới mở màn chờ.
    if (!this.witsNo) queueBossArt(this, this.neededUnits());
    ensureForestSheets(this, this.neededUnits(), () => {
      if (!this.sys.isActive()) return;
      bus.emit('battle:loaded');
      if ((this.prologue || this.witsNo) && this.phase === 'deploy') this.startFight();
    });
  }

  /** Phần tranh đã tải, cho thanh tiến độ của màn chờ. */
  private reportLoading(value: number): void {
    bus.emit('battle:loading', { value });
  }

  /** Tải tranh quái của trận hiện tại (nếu chưa có), xong thì dựng lại sân chờ. */
  loadEnemyArt(): void {
    this.loadCourt();
    const units = this.neededUnits();
    if (!units.length) return;
    const tag = `${this.campaign ?? ''}|${this.tower ?? ''}|${this.roster}`;
    if (!this.witsNo) queueBossArt(this, units);
    ensureForestSheets(this, units, () => {
      if (`${this.campaign ?? ''}|${this.tower ?? ''}|${this.roster}` === tag && this.phase === 'deploy' && this.sys.isActive()) this.resetDeploy();
    });
  }

  trySummonKind(kind: number): boolean {
    const sim = this.sim;
    if (this.duel || this.witsNo || this.phase !== 'fight' || !sim || !sim.canSummon(kind)) return false;
    if (!sim.crew && !this.trial && !game().troops.paySummon(kind)) return false;
    const ok = sim.summon(kind);
    if (ok) this.summonMenu.refreshCosts();
    return ok;
  }

  pickNextAttackableTile(): TileDef | null {
    const terr = game().territory;
    const list = Object.values(terr.map.tiles)
      .filter((t) => terr.canAttack(t.id).ok)
      .sort((a, b) => a.level - b.level);
    return list[0] ?? null;
  }

  scheduleAutoStart(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    if (this.duel || this.prologue || this.witsNo) return;
    if (fightSettings().autoAdvance && this.phase === 'deploy') {
      this.autoStartTimer = this.time.delayedCall(380, () => {
        if (this.sys.isActive() && this.phase === 'deploy' && fightSettings().autoAdvance) {
          this.startFight();
        }
      });
    }
  }

  cleanup(): void {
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
    this.wits?.destroy();
    this.wits = null;
    this.hud.destroy();
    this.itemStrip.destroy();
    this.fx.clear();
    this.bossFloor.clear();
    this.bossActors.clear();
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

  fit(): void {
    const cam = this.cameras.main;
    const W = this.scale.width;
    const H = this.scale.height;
    const narrow = window.innerWidth < 760 && window.innerWidth / window.innerHeight < 1.35;
    if (this.wits && this.sim) {
      this.narrow = narrow;
      this.wits.fit(this.sim);
      return;
    }
    // Màn hẹp (điện thoại dọc) theo tướng. Khi xoay ngang, giữ cả sân trong khung hình.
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
    stage.fitBackdrop(this);
  }

  lastLook: { x: number; y: number; k: number } | null = null;

  // ------------------------------------------------------------ chuẩn bị

  resetDeploy(): void {
    if (this.taming && this.heroId !== 'megumi') {
      // Ải Thu Phục: đánh lại thì Megumi dẫn đầu như lúc vào ải, dù trận trước đã đổi sang Phó tướng.
      const lead = this.squadOrder.find((m) => m.heroId === 'megumi');
      if (lead) this.syncActiveHeroVisuals(lead.heroId, lead.level);
    }
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.pending = [];
    this.fx.clear();
    this.signature.clear();
    this.army?.reset();
    this.subHeroes?.reset();
    this.foeArmy?.reset();
    this.foeArmyGone.clear();
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.bossFloor.clear();
    this.bossActors.clear();
    this.knockAt.clear();
    this.knockAmp.clear();
    stage.resetFeel(this);
    this.hud.setHint(null);
    music.play('battle');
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
    heroFx.resetMoonDomainImmediate(this);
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
  useItem(): void {
    if (this.phase !== 'fight' || !this.sim || this.sim.ended) return;
    const r = this.sim.requestItem();
    if (!r.ok) toast(r.reason, 'error');
    else sfx.ui();
  }

  makeSim(): BattleSim {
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
        ? this.showcase ? showcaseEnemyLevel(this.level) : PROLOGUE.enemyLevel
        : this.witsNo
        ? witsStage(this.witsNo).level
        : this.campaign
          ? adventureStage(this.campaign).recommendedLevel
          : this.tower
            ? towerLevel(this.tower)
            : undefined,
      terrain: this.terrainId() ?? undefined,
      // Ô của nền văn minh khác: tướng và lính phe đó. Vùng hoang: đội quái có sẵn.
      enemyHero: this.tileForce?.hero,
      enemyTroops: this.tileForce?.troops,
      enemies: this.tileForce
        ? []
        : this.tile
        ? tileOpening(this.tile)
        : this.witsNo
        ? [this.witsFoe(this.witsNo)]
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
      timeLimit: this.tile ? TILE_WAVE_TIME_MS * (tileWaves(this.tile).length + 1) : this.witsNo ? WITS_TIME_MS : undefined,
      wits: !!this.witsNo,
      // Trí Chiến: câu trả lời đúng gọi thẳng chiêu của tướng, kể cả chiêu chưa mở theo cấp.
      unlockAllSkills: this.trial || !!this.witsNo,
      startEnergy: this.trial || this.witsNo ? 100 : undefined,
      autoSkill: fs.autoSkill && !this.witsNo,
      damageSpread: 0.08,
      goldEconomy: !this.trial && !this.taming && !this.duel && !this.witsNo,
      duel: !!this.duel,
      shikigami: game().heroes.shikigami(),
      // Trang bị đặc biệt: không dùng ở Đối luyện, trận mở đầu và chế độ dùng thử.
      items: this.duel || this.prologue || this.trial || this.witsNo ? [] : game().equipment.specsFor([this.heroId, ...this.allies.map((a) => a.heroId)]),
      ...(this.taming ? { taming: this.taming, enemyLevel: TAMING_BOSS[this.taming].level, enemies: [] } : {}),
    });
    sim.setSpeed(fs.speed);
    sim.on((e) => this.pending.push(e));
    return sim;
  }

  /** Boss của trận Trí Chiến, đứng sẵn ở chỗ của nó. */
  private witsFoe(no: number) {
    const unit = witsStage(no).boss;
    const d = FOREST_UNITS[unit];
    return { name: d.name, look: unit, forest: unit, hpMult: d.hpMult, atkMult: d.atkMult, x: WITS_SPOTS.right, y: WITS_SPOTS.y };
  }

  syncActiveHeroVisuals(nextHeroId: HeroId, nextLevel: number): void {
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
        if (uid === foeId || u?.ownerId === foeId || this.sim?.allyHeroes.some((a) => a.id === u?.ownerId)) continue;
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

  selectControlledHero(heroId: HeroId): void {
    const sim = this.sim;
    if (!sim || sim.ended || this.witsNo) return;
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

  /** Bật hoặc tắt điều khiển Mahoraga. Nắm Mahoraga thì cũng chuyển sang điều khiển tay. */
  togglePilotShiki(): void {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim || this.witsNo) return;
    if (!sim.togglePilotMahoraga()) return;
    sfx.ui();
    if (sim.pilotingShiki && !this.piloting) this.setPiloting(true);
  }

  /** Bật/tắt chế độ điều khiển tay. Tắt: bỏ lệnh di chuyển, tướng tự chạy. Chiêu luôn theo công tắc Tự chiêu; ải hướng dẫn thì để người chơi bấm. */
  setPiloting(on: boolean): void {
    this.piloting = on;
    const sim = this.sim;
    if (sim) {
      if (!on && sim.pilotingShiki) sim.togglePilotMahoraga();
      if (!on) sim.releaseControl();
      sim.setAutoSkill(fightSettings().autoSkill && !this.guided);
      sim.setAutoSub(fightSettings().autoSub);
    }
    this.hud.setPiloting(on);
  }

  cycleControlledHero(): void {
    const sim = this.sim;
    if (!sim || sim.ended || this.witsNo) return;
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

  /** Kael đầy Long Huyết: hóa rồng (phím T, chạm vào Kael hoặc nhãn trên khung tướng). */
  private wakeKael(): boolean {
    if (this.phase !== 'fight' || !this.sim?.requestWake()) return false;
    sfx.ui();
    return true;
  }

  onPointer(p: Phaser.Input.Pointer, isDown = false): void {
    sfx.unlock();
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    const sim = this.sim;
    if (this.witsNo) return;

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
    if (this.introLeft > 0) {
      this.skipBossIntro();
      return;
    }
    if (sim.canWake() && onKael(sim.hero, w.x, w.y) && this.wakeKael()) return;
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

  guard(): void {
    if (this.phase !== 'fight' || this.witsNo || this.scene.isPaused()) return;
    if (this.introLeft > 0) {
      this.skipBossIntro();
      return;
    }
    if (this.sim?.requestGuard()) {
      this.hud.setHint(null);
      sfx.ui();
    }
  }

  pauseBattle(): void {
    if (this.phase !== 'fight' || this.witsNo || !this.sim || this.sim.ended || this.introLeft > 0 || this.scene.isPaused()) return;
    this.hud.panel.pause(this.sim, () => this.scene.resume());
    this.scene.pause();
  }

  startFight(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    sfx.unlock();
    sfx.ui();
    heroFx.resetMoonDomainImmediate(this);
    this.sim = this.makeSim();
    this.pending = [];
    this.bossFloor.clear();
    this.bossActors.clear();
    this.army?.reset();
    this.subHeroes?.reset();
    this.foeArmy?.reset();
    this.foeArmyGone.clear();
    this.comboTally = { token: -1, hits: 0, total: 0 };
    this.phase = 'fight';
    this.signature.clear();
    this.guardCue = false;
    this.vis = 0;
    this.hud.setPhase('fight');
    // Vào trận tướng tự đánh; ấn vào khung tướng để bắt đầu điều khiển.
    // Ải 1 đến 3 lần đầu và trận mở đầu: chiêu để người chơi bấm, không tự tung hộ.
    this.guided = this.prologue || (!!this.campaign && this.campaign <= 3 && this.campaign > adventureBest());
    this.setPiloting(false);
    this.hud.setHint(this.guided ? 'Bấm chiêu sáng để tấn công. Khi vòng chuyển vàng, bấm Đỡ.' : null);
    const met = this.startBossIntro(this.sim);
    this.wits?.start();
    if (this.sim.terrain && !met) {
      const view = this.cameras.main.worldView;
      this.fx.banner(view.centerX, view.top + 150, this.sim.terrain.def.name, this.sim.terrain.def.hint);
    }
  }

  /** Trận có boss: dừng một nhịp, đưa camera tới boss và hiện tên. Đang tự đánh liên tiếp thì chỉ báo tên, không dừng. Trả về đã báo boss hay chưa. */
  startBossIntro(sim: BattleSim): boolean {
    stage.resetFeel(this);
    this.lookLeft = 0;
    const boss = sim.wits?.foe ?? sim.enemies().find((e) => arenaEvents.isBossUnit(e));
    music.play(boss ? 'boss' : 'battle');
    if (!boss) return false;
    const def = boss.boss ? BOSSES[boss.boss.id] : null;
    if (fightSettings().autoAdvance && !this.witsNo) {
      if (!def) return false;
      const view = this.cameras.main.worldView;
      this.fx.banner(view.centerX, view.top + view.height * 0.3, def.name, def.title);
      return true;
    }
    const taunt = def ? def.phases[0].cry : this.witsNo ? witsStage(this.witsNo).taunt : null;
    const ms = def ? (bossesMet.has(def.id) ? BOSS_AGAIN_MS : BOSS_MEET_MS) : taunt ? BOSS_TAUNT_MS : BOSS_INTRO_MS;
    if (def) bossesMet.add(def.id);
    this.introLeft = ms;
    this.hadIntro = true;
    if (!this.fx.reduced) this.camLook = { x: boss.x, y: boss.y - enemyDraw.enemyHeight(boss) * 0.5, k: 0.3 };
    this.hud.showBossIntro(boss.name, ms, taunt, def);
    sfx.roar();
    sfx.rumble();
    shakeScreen(this, SHAKE_PX.heavy, 150);
    return true;
  }

  /** Chạm sân hoặc bấm phím Đỡ trong lúc boss đang ra mắt: vào trận luôn. */
  private skipBossIntro(): void {
    if (this.introLeft <= 350 || this.witsNo) return;
    this.introLeft = 300;
    this.camLook = null;
    this.hud.hideBossIntro();
  }

  /** Lia camera về một chỗ trong chừng `ms` (thời gian thực) rồi tự trả về. */
  lookAt(look: { x: number; y: number; k: number }, ms: number): void {
    this.camLook = look;
    this.lookLeft = ms;
  }

  /** Giữ camera ở một chỗ cho tới khi có lệnh khác (đòn kết liễu). */
  holdLook(look: { x: number; y: number; k: number }): void {
    this.camLook = look;
    this.lookLeft = 0;
  }

  tickAutoSummon(sim: BattleSim): void {
    if (this.duel || this.witsNo || !fightSettings().autoSummon || this.phase !== 'fight' || sim.ended || !sim.hero.alive) return;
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

  /** Về làng và mở lại bảng của chế độ vừa đánh, để chọn trận tiếp mà không phải tìm lại từ đầu. */
  leave(open?: AfterBattle): void {
    this.autoStartTimer?.remove(false);
    if (this.sim && !this.sim.ended) this.sim.abort();
    const here = this.prologue || this.trial ? undefined : this.witsNo ? 'wits' : this.campaign ? 'stages' : this.tower ? 'tower' : this.tile ? 'map' : this.duel ? 'duel' : undefined;
    bus.emit('ui:leaveArena', { open: open ?? here });
  }

  /** Phần máu còn lại của cả đội, 0..1. Tướng đã gục tính là 0. */
  private teamHealth(sim: BattleSim): number {
    const team = [sim.hero, ...sim.allyHeroes];
    const max = team.reduce((sum, u) => sum + u.maxHp, 0);
    return max > 0 ? team.reduce((sum, u) => sum + (u.alive ? Math.max(0, u.hp) : 0), 0) / max : 0;
  }

  // ------------------------------------------------------------ vòng lặp

  update(_t: number, delta: number): void {
    const sim = this.sim;
    if (!sim) return;
    const real = Math.min(250, delta);
    const smooth = smoothView(sim);
    if (this.wits) this.wits.camera(sim, real);
    else stage.followCamera(this, sim, real);
    stage.applyCamera(this, real);
    const intro = this.introLeft > 0;
    if (intro) {
      this.introLeft -= real;
      this.enemyVis += real;
      if (this.introLeft <= 350) this.camLook = null;
    }
    if (this.lookLeft > 0) {
      this.lookLeft -= real;
      if (this.lookLeft <= 0) this.camLook = null;
    }
    // Khựng hình và chậm lại chỉ có trong trận; màn boss xuất hiện thì trận đứng yên.
    // Chậm vừa đủ để nhìn ra đòn mở đầu và các chiêu lớn. Giữ nguyên tốc độ khi tự vượt ải.
    const focus = this.guardCue && sim.speed === 1 && !fightSettings().autoAdvance;
    const dt = intro ? 0 : this.phase === 'fight' ? this.feel.step(real) * (focus ? 0.56 : 1) : real;
    if (this.phase === 'fight') {
      const right = (this.cursors?.right.isDown || this.wasd?.D.isDown) ? 1 : 0;
      const left = (this.cursors?.left.isDown || this.wasd?.A.isDown) ? 1 : 0;
      const down = (this.cursors?.down.isDown || this.wasd?.S.isDown) ? 1 : 0;
      const up = (this.cursors?.up.isDown || this.wasd?.W.isDown) ? 1 : 0;
      if (this.piloting) sim.setMoveVector(right - left, down - up);
      else sim.setMoveVector(0, 0);
      this.tickAutoSummon(sim);
      this.wits?.update(sim, real);
      sim.advance(dt);
      smooth.sync();
      this.vis = smooth.now;
      if (sim.ended) {
        if (this.endedAt < 0) this.endedAt = 0;
        // sau khi kết thúc: tư thế đang dở được vẽ nốt, không còn sự kiện mới
        this.endedAt += dt * sim.speed;
        this.vis = smooth.now + this.endedAt;
        if (this.endedAt > POST_END_MS * 0.45 && this.phase === 'fight') {
          this.phase = 'result';
          const won = sim.result?.outcome === 'victory';
          music.duck(3200);
          sfx.result(won);
          this.camLook = null;
          this.hud.setHint(null);
          let reward: ArenaReward | null = null;
          let nextTile: TileDef | null = null;
          let stars: { mask: number; fresh: number } | null = null;
          let wits: ArenaWitsResult | null = null;
          if (won && !this.trial && this.tile) {
            const cq = game().territory.conquer(this.tile.id);
            if (cq) {
              bus.emit('battle:victory', { source: 'territory' });
              if (cq.firstTime) reward = { firstClear: true, ...tileReward(this.tile) };
            }
            nextTile = this.pickNextAttackableTile();
          } else if (won && !this.trial && this.campaign) {
            bus.emit('battle:victory', { source: 'campaign', stage: this.campaign });
            const st = adventureStage(this.campaign);
            // Ghi sao trước khi cộng ải đã qua: sau đó mốc "Thắng trận" không còn là mới.
            stars = recordStage(this.campaign, { won, seconds: sim.result!.time / 1000, health: this.teamHealth(sim) });
            const gr = grantAdventureStage(this.campaign);
            if (gr.firstClear) {
              reward = { firstClear: true, ...st.reward };
            } else if (gr.repeatReward) {
              reward = { firstClear: false, resources: { gold: gr.repeatReward.gold }, heroXp: gr.repeatReward.heroXp };
            }
          } else if (won && !this.trial && this.tower) {
            bus.emit('battle:victory', { source: 'tower', stage: this.tower });
            if (grantTowerFloor(this.tower)) reward = { firstClear: true, ...towerReward(this.tower) };
          } else if (won && this.taming) {
            const fresh = !game().heroes.shikigami()[this.taming];
            game().heroes.unlockShikigami(this.taming);
            toast(fresh ? `Đã thu phục ${SHIKIGAMI[this.taming].name}! Megumi có thể gọi thức thần này trong trận` : `Thắng lại ${SHIKIGAMI[this.taming].name}`, 'success');
          } else if (this.wits && this.witsNo) {
            if (won) bus.emit('battle:victory', { source: 'wits', stage: this.witsNo });
            const first = won ? claimWits(this.witsNo) : null;
            const next = won && this.witsNo < WITS_STAGES.length && witsOpen(this.witsNo + 1) ? witsStage(this.witsNo + 1) : null;
            wits = { ...this.wits.summary(sim), first, next: next && FOREST_UNITS[next.boss].name };
          } else if (won && !this.trial && !this.duel) {
            bus.emit('battle:victory', { source: 'arena', roster: this.roster });
          }
          this.hud.showResult(sim.result!, {
            stats: sim.guard,
            tower: this.tower,
            tile: this.tile?.name ?? null,
            nextTileLabel: nextTile ? `${nextTile.name} (cấp ${nextTile.level})` : null,
            canClimb: !!this.tower && won && this.tower < TOWER_MAX_FLOOR && this.tower < towerNextFloor(),
            campaign: this.campaign,
            canNextStage: !!this.campaign && won && this.campaign < ADVENTURE_MAX_STAGE && this.campaign < adventureNextStage(),
            reward,
            stars,
            wits,
            boss: won ? null : bossStanding(sim),
          });
        }
      }
    } else if (this.phase === 'result') {
      sim.setMoveVector(0, 0);
      this.endedAt += dt * sim.speed;
      this.vis = smooth.now + this.endedAt;
    } else {
      sim.setMoveVector(0, 0);
      this.deployTime += dt;
      this.vis = this.deployTime;
    }
    if (sim.heroId !== this.heroId) {
      this.syncActiveHeroVisuals(sim.heroId, sim.hero.level);
    }
    smooth.draw(() => this.paint(sim, real, dt, intro));
  }

  /** Vẽ một khung. Trong lúc này chỗ đứng và đồng hồ của `sim` đã được làm mượt (battle/smoothView.ts). */
  private paint(sim: BattleSim, real: number, dt: number, intro: boolean): void {
    this.fx.update(this.vis);
    this.sky.draw(this.vis, this.arenaFloorImg, this.fx.reduced, this.moonAlpha);
    const view = this.cameras.main.worldView;
    this.vignette.setPosition(view.centerX, view.centerY).setDisplaySize(view.width * 1.04, view.height * 1.04);
    const dtVis = dt * (this.phase === 'deploy' ? 1 : sim.speed);
    const cine = this.phase === 'fight' && !sim.ended && sim.time < sim.cinematicUntil;
    if (!cine) this.enemyVis += dtVis;
    if (!cine) this.cineDimTarget = 0;
    const dimA = this.cineDim.alpha + (this.cineDimTarget - this.cineDim.alpha) * Math.min(1, dtVis / (this.cineDimTarget > this.cineDim.alpha ? 90 : 160));
    this.cineDim
      .setPosition(view.centerX, view.centerY)
      .setSize(view.width * 1.1, view.height * 1.1)
      // đổi kích thước xong phải đặt lại tâm, không thì lớp tối lệch xuống góc dưới phải
      .setOrigin(0.5)
      .setAlpha(dimA < 0.01 && this.cineDimTarget === 0 ? 0 : dimA)
      .setVisible(dimA > 0.01 || this.cineDimTarget > 0);
    heroFx.updateMoonDomain(this, sim, dt, dtVis);
    const heroView =
      this.heroId === 'wukong'
        ? heroDraw.drawWukong(this, sim, dtVis)
        : isSheetHero(this.heroId)
          ? heroDraw.drawSheetHero(this, sim, this.heroId, dtVis)
          : heroDraw.drawHero(this, sim, dtVis);
    if (this.foeView && sim.foe) {
      this.foeCtx = arenaEvents.withFoeView(this, sim, () => {
        const { ctx } = this.heroId === 'wukong'
          ? heroDraw.drawWukong(this, sim, dtVis)
          : isSheetHero(this.heroId)
            ? heroDraw.drawSheetHero(this, sim, this.heroId, dtVis)
            : heroDraw.drawHero(this, sim, dtVis);
        heroDraw.drawFoeLayer(this, sim, dtVis);
        return ctx;
      });
    }
    heroDraw.drawSubClones(this, sim, dtVis);
    for (const e of sim.enemies()) {
      // Tướng địch, phân thân và lính địch có bộ vẽ riêng.
      if (sim.heroIdOf(e) || e.troopKind !== null || e.shiki) continue;
      enemyDraw.drawEnemy(this, e, heroView.frozen || cine);
    }
    const bossLive = this.phase === 'fight' && !sim.ended;
    this.bossActors.update(sim, dtVis, bossLive);
    if (this.foeArmy) this.foeArmy.update(arenaEvents.foeArmySource(this, sim), this.vis);
    enemyDraw.drawEnemyStatuses(this, sim, dtVis);
    arenaEvents.handleEvents(this, sim, heroView.ctx);
    this.shikiR?.update(sim, this.vis);
    this.bars.setVisible(!fightSettings().hideBars);
    enemyDraw.drawBars(this, sim);
    this.subHeroes.update(sim.allyHeroes, sim.consumeAllyEvents(), this.bars, this.vis, this.phase !== 'deploy');
    enemyDraw.drawZone(this);
    this.hud.update(sim);
    const risk = this.phase === 'fight' && !this.witsNo ? incoming(sim) : null;
    // Vùng chiêu của boss báo trước khá lâu: chỉ chậm lại ở đoạn cuối, lúc cần quyết định né hay đỡ.
    const late = !risk?.zone || risk.remaining < 700;
    this.guardCue = !!risk && late && sim.guard.readyAt <= sim.time && (risk.skill || (this.guided && sim.guard.readyAt === 0 && sim.time < 5000));
    const body = heroDraw.heroBody(this, sim.hero);
    this.signature.draw(this.heroId, this.vis, sim.hero.alive ? body : undefined, heroDraw.heroHeight(this, sim.hero), sim.hero.y, sim.hero,
      { warning: !!risk, mirror: this.arenaFloorImg.texture.key === COURTS[this.court].key });
    drawTerrainWarning(this, sim);
    this.bossFloor.update(sim, bossLive);
    drawSignals(this, sim, risk);
    if (this.phase === 'fight') this.wakeCue.update(sim, sim.hero, this.fx, this.time.now);
    this.hud.panel.update(sim, risk, this.phase === 'fight' && !intro && !sim.ended);
    this.itemStrip.update(this.phase === 'fight' && !sim.ended ? sim.itemStatus() : [], sim.heroId);
    this.army.update(sim, this.vis);
    enemyDraw.drawGold(this, sim);
    this.wits?.draw(sim, real);
    this.summonMenu.update({
      visible: this.phase === 'fight' && !sim.ended && !this.duel && !this.prologue && !this.witsNo,
      count: sim.troops.length,
      waitMs: Math.max(0, sim.summonAt - sim.time),
      blocked: this.phase !== 'fight' || sim.ended || !sim.hero.alive,
    });
  }

  // ------------------------------------------------------------ Tôn Ngộ Không

  /** Nhịp loạn vũ vừa phát tiếng đấm (mỗi nhịp một tiếng dù trúng nhiều địch). */
  lastRampageSfx = -1;

}
