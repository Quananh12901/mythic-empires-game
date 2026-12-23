import Phaser from 'phaser';
import { BattleSky } from '../battle/BattleSky';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { ArmyRenderer, preloadArmyAssets } from '../battle/ArmyRenderer';
import { pickAutoSummonKind } from '../battle/autoBattle';
import type { FortSetup } from '../battle/defense/types';
import { BASTION_TARGET, DefenseSim, ENEMY_CASTLE_TARGET, type DefenseUnit } from '../battle/DefenseSim';
import { EnemyRig } from '../battle/EnemyRig';
import { FightFx } from '../battle/FightFx';
import { preloadSpells } from '../battle/SpellArt';
import { HeroSignature } from '../battle/HeroSignature';
import { preloadShikigami, ShikigamiRenderer } from '../battle/ShikigamiRenderer';
import { MEGUMI_TUNING } from '../config/megumi';
import { fightSettings } from '../battle/fightSettings';
import { createFightTextures } from '../battle/fightTextures';
import { HERO_VFX_KEYS, HeroSheetRig, isSheetHero } from '../battle/HeroSheetRig';
import { KaelRig } from '../battle/KaelRig';
import { ensureForestSheets, SheetRig } from '../battle/SheetRig';
import { SubHeroRenderer } from '../battle/SubHeroRenderer';
import { preloadFighters } from '../battle/heroArt';
import { WukongRig } from '../battle/WukongRig';
import { civTroops, TROOP_DEFS } from '../config/army';
import { CIVS, type CivId } from '../config/civilizations';
import { civSiegeFortress } from '../config/siegeCivs';
import { DEFENSE_MAX_TROOPS, FIELD, SIEGE_FIELD, warOrdersForMode, type DefenseMode, type WarOrderSlot } from '../config/defense';
import type { HeroId } from '../config/heroes';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { LANE, laneTroopCost, type LaneFoe } from '../config/lane';
import LANE_ART from '../config/laneArt.json';
import { pvpFortSetup, type PvpBattle } from '../config/pvp';
import { reportResult } from '../account/pvp';
import { fortOfSiege, fortPos, FORT_FIELD, type FortPiece, type FortRoute } from '../config/fort';
import { raidStage, RAID_WAVES, type TileDef } from '../config/territory';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import type { WukongState } from '../heroes/wukongArt';
import { SummonMenu } from '../ui/army/SummonMenu';
import { DefenseHud } from '../ui/defense/DefenseHud';
import { FortPanel } from '../ui/defense/FortPanel';
import { LanePanel } from '../ui/defense/LanePanel';
import { SiegePanel } from '../ui/defense/SiegePanel';
import { toast } from '../ui/Toast';
import { ItemStrip } from '../ui/itemStrip';
import { BlessingPicker } from '../ui/defense/BlessingPicker';
import { fieldArt, fieldKey, fieldUrl, type FieldArt } from '../config/fields';
import { activeKingdomCiv } from '../world/BuildingArt';

/**
 * Màn bảo vệ thành (Quân đoàn). Dữ liệu trận nằm trong DefenseSim.
 * Tướng dẫn đầu đội hình ra trận làm tướng thống lĩnh với đầy đủ kỹ năng, biến hình, phân thân, hiệu ứng VFX
 * và hỗ trợ Tự động kỹ năng, Tự động gọi lính, Tự động qua màn.
 */
import {
  type DefenseData,
  DEFENSE_UNITS,
  POST_END_MS,
  NARROW_VIEW_W,
  WIDE_VIEW_W,
  CASTLE_GATE,
  CITY_ALLY,
  CITY_FOE,
  SIEGE_BASTION,
  SIEGE_RAM,
  LANE_CASTLE_ALLY,
  LANE_MINE,
  LANE_MINER,
  FIELD_ART_H,
  FIELD_ROAD_MID,
  LANE_BG_SCALE,
  LANE_VIEW_H,
  AUTO_ORDER_GOLD_RESERVE,
  FOE_TINT,
  KAEL_BASE,
  CINE_DIM_DEPTH,
  ArmyAdapter,
} from './defense/shared';
import * as field from './defense/field';
import * as defenseEvents from './defense/events';
import * as heroFx from './defense/heroFx';
import * as unitDraw from './defense/units';
import * as structures from './defense/structures';
import * as fort from './defense/fort';
import * as outposts from './defense/outposts';
import * as result from './defense/result';
import { shikiSource } from './defense/shared';
import type { AfterBattle } from '../config/expedition';
export { type DefenseData } from './defense/shared';

export class DefenseScene extends Phaser.Scene {
  sim: DefenseSim | null = null;
  mode: DefenseMode = 'defense';
  foeCiv: CivId | null = null;
  foeArmy: ArmyRenderer | null = null;
  foeHeroes: SubHeroRenderer | null = null;
  foeGone = new Set<number>();
  stage = 1;
  tile: TileDef | null = null;
  holdResolved = false;
  pvp: PvpBattle | null = null;
  /** Ô trang bị đặc biệt trong trận (ô của tướng thống lĩnh bấm được). */
  itemStrip = new ItemStrip('defense', () => this.useItem());
  /** Đã báo kết quả trận đấu người chơi cho máy chủ. */
  pvpReported = false;
  castleLevel = 1;
  leader: { heroId: HeroId; level: number } | null = null;
  allies: TeamMemberSpec[] = [];
  subHeroes!: SubHeroRenderer;
  /** Tướng trấn thủ của địch ở Công thành. */
  guardHeroes: SubHeroRenderer | null = null;
  kaelRig: KaelRig | null = null;
  wkRig: WukongRig | null = null;
  cloneRigs = new Map<number, WukongRig>();
  cloneStates = new Map<number, { state: WukongState; since: number }>();
  shRig: HeroSheetRig | null = null;
  shRigs = new Map<HeroId, HeroSheetRig>();
  activeRigHero: HeroId | null = null;
  ctrlGfx!: Phaser.GameObjects.Graphics;
  cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  auraRing!: Phaser.GameObjects.Image;
  moonOverlay!: Phaser.GameObjects.Graphics;
  /** Nền Lãnh Địa Mặt Trăng phủ cả trận khi Chú Cuội mở lãnh địa (giống Đấu trường). */
  moonBg: Phaser.GameObjects.Image | null = null;
  moonAlpha = 0;
  private sky!: BattleSky;
  cineDim!: Phaser.GameObjects.Rectangle;
  cineDimTarget = 0;
  leafTimer = 0;
  cmdState: { state: string; since: number } = { state: 'idle', since: 0 };
  phase: 'deploy' | 'fight' | 'result' = 'deploy';
  /** Người chơi đang trực tiếp điều khiển tướng. Tắt thì tướng tự đánh; ấn khung tướng để bật/tắt. */
  piloting = false;
  /** Nút "Tướng theo quân" của trận đường thẳng (người chơi tự bật/tắt), dùng lại khi điều khiển tay. */
  followAuto = true;
  /** Tranh nền của trận. */
  art: FieldArt = 'valley-lanes-field';
  blessing: BlessingPicker | null = null;
  hud!: DefenseHud;
  menu!: SummonMenu;
  availableKinds: number[] = [];
  fx!: FightFx;
  signature!: HeroSignature;
  /** Thức thần của Megumi đứng trên sân (vẽ bằng bộ vẽ của Đấu trường). */
  shikiR: ShikigamiRenderer | null = null;
  army!: ArmyRenderer;
  adapter = new ArmyAdapter();
  enemyRigs = new Map<number, EnemyRig>();
  sheetRigs = new Map<number, SheetRig>();
  bars!: Phaser.GameObjects.Graphics;
  statusGfx!: Phaser.GameObjects.Graphics;
  arrowsGfx!: Phaser.GameObjects.Graphics;
  siegeGfx!: Phaser.GameObjects.Graphics;
  ramGfx!: Phaser.GameObjects.Graphics;
  arrows: { t: number; fromX: number; fromY: number; x: number; y: number; enemy?: boolean; fire?: boolean }[] = [];
  cannonBalls: { t: number; fromX: number; fromY: number; x: number; y: number; radius: number; flightMs: number }[] = [];
  waterBolts: { t: number; fromX: number; fromY: number; x: number; y: number }[] = [];
  castleImg!: Phaser.GameObjects.Image;
  gateRing!: Phaser.GameObjects.Image;
  enemyCastleImg: Phaser.GameObjects.Image | null = null;
  bastionImg: Phaser.GameObjects.Image | null = null;
  ramImgs = new Map<number, Phaser.GameObjects.Image>();
  enemyGateRing: Phaser.GameObjects.Image | null = null;
  endedAt = -1;
  autoStartTimer: Phaser.Time.TimerEvent | null = null;
  startAtOnce = false;
  narrow = false;
  camX = 0;
  camY = 0;
  dragFrom: { x: number; y: number; camX: number; moved: boolean; downAt: number } | null = null;
  manualCamUntil = 0;
  offBus: (() => void)[] = [];
  /** Công Thành Chiến: phe địch đào vàng, mua quân và giữ nhà chính ở cuối đường. */
  laneFoe: LaneFoe | null = null;
  lanePanel: LanePanel | null = null;
  foeAdapter = new ArmyAdapter('enemy');
  foeCastleImg: Phaser.GameObjects.Image | null = null;
  minerSprites = new Map<number, Phaser.GameObjects.Sprite>();
  // ---- sân ba ngả có công sự ----
  fortImgs = new Map<number, Phaser.GameObjects.Image>();
  engineImgs = new Map<number, Phaser.GameObjects.Image>();
  outpostImgs = new Map<string, { base: Phaser.GameObjects.Image; flag: Phaser.GameObjects.Image }>();
  bolts: { t: number; x: number; y: number; toX: number }[] = [];
  plotGfx!: Phaser.GameObjects.Graphics;
  boltGfx!: Phaser.GameObjects.Graphics;
  fortPanel: FortPanel | null = null;
  siegePanel: SiegePanel | null = null;
  /** Bố phòng của thành mình ở Thủ thành. */
  fortLayout: FortPiece[] = [];
  /** Ngả đánh đã chọn, giữ lại khi đánh lại trận. */
  route: FortRoute | null = null;
  hoverCell: number | null = null;
  private wantCamY = 0;
  private camYCheckAt = 0;

  constructor() {
    super('Defense');
  }

  init(data: DefenseData): void {
    const t = game().troops;
    const tile = data?.tile ? game().territory.tile(data.tile) : undefined;
    const raided = !!tile && game().territory.isRaided(tile.id);
    this.pvp = data?.pvp ?? null;
    this.pvpReported = false;
    this.startAtOnce = !!data?.start;
    this.tile = raided && !this.pvp ? tile! : null;
    this.holdResolved = false;
    this.mode = this.pvp ? 'siege' : this.tile ? 'defense' : (data?.mode ?? 'defense');
    this.foeCiv = this.mode === 'siege' && !this.pvp && data?.foeCiv && CIVS[data.foeCiv] ? data.foeCiv : null;
    const maxPlayable =
      this.mode === 'siege' ? (this.foeCiv ? t.maxPlayableCivSiege(this.foeCiv) : t.maxPlayableSiegeStage) : t.maxPlayableStage;
    this.stage = this.tile
      ? raidStage(this.tile.level)
      : this.mode === 'endless'
        ? 1
        : Math.min(maxPlayable, Math.max(1, Math.floor(data?.stage ?? 1)));
    const raider = this.tile && this.tile.faction !== 'wild' ? this.tile.faction : null;
    this.art = fieldArt(this.mode, this.foeCiv ?? raider, !!this.pvp);
    this.laneFoe = this.mode === 'siege' ? field.siegeLaneFoe(this) : null;
    this.castleLevel = Math.max(1, game().buildings.highestLevel('townhall'));
    this.fortLayout = t.fortLayout(this.castleLevel);
    this.route = null;
    this.hoverCell = null;
    const heroes = game().heroes;
    const active = heroes.activeTeam();
    const lead = active[0];
    this.leader = lead ? { heroId: lead, level: heroes.level(lead) } : null;
    this.allies = active.slice(1).map((id) => ({ heroId: id, level: heroes.level(id) || 1 }));
  }

  preload(): void {
    this.load.on(Phaser.Loader.Events.PROGRESS, this.reportLoading, this);
    preloadSpells(this);
    this.preloadArmies();
    if (!this.textures.exists(fieldKey(this.art))) this.load.image(fieldKey(this.art), fieldUrl(this.art));
    if (!this.textures.exists(CASTLE_GATE)) this.load.image(CASTLE_GATE, 'assets/backgrounds/castle_gate.webp');
    if (this.fortField) fort.preloadFort(this);
    if (this.laneFoe) outposts.preloadOutposts(this);
    if (this.mode === 'siege') {
      if (!this.textures.exists(SIEGE_BASTION)) this.load.image(SIEGE_BASTION, 'assets/siege/bastion.webp');
      if (!this.textures.exists(SIEGE_RAM)) this.load.image(SIEGE_RAM, 'assets/siege/ram.webp');
    }
    if (this.fortField) {
      if (!this.textures.exists(CITY_ALLY)) this.load.image(CITY_ALLY, 'assets/lane/city_ally.webp');
      if (this.laneFoe && !this.textures.exists(CITY_FOE)) this.load.image(CITY_FOE, 'assets/lane/city_foe.webp');
    } else if (this.wideField) {
      if (!this.textures.exists(LANE_CASTLE_ALLY)) this.load.image(LANE_CASTLE_ALLY, 'assets/lane/castle_ally_night.webp');
    }
    // Thủ thành và Tử Thủ có mỏ vàng; Công thành và Đấu người chơi dùng điểm tranh chấp.
    if (!this.laneFoe && !this.textures.exists(LANE_MINE)) this.load.image(LANE_MINE, 'assets/lane/gold_mine.webp');
    if (!this.laneFoe && !this.textures.exists(LANE_MINER)) {
      this.load.spritesheet(LANE_MINER, 'assets/lane/miner.webp', { frameWidth: LANE_ART.miner.cellW, frameHeight: LANE_ART.miner.cellH });
    }
    const squad = [...(this.leader ? [this.leader] : []), ...this.allies];
    preloadFighters(this, [...squad, ...(this.laneFoe?.guards ?? [])]);
    if (squad.some((m) => m.heroId === 'megumi')) preloadShikigami(this);
    else if (this.pvp?.defense.guards.some((g) => g.heroId === 'megumi')) preloadShikigami(this, this.pvp.defense.shikigami);
  }

  /** Lính của làng mình và lính phe địch có mặt trong trận. */
  private preloadArmies(): void {
    const own = activeKingdomCiv();
    const foe = (this.laneFoe?.roster ?? []).flatMap((u) => ('troop' in u ? [u.troop] : []));
    const garrison = (this.laneFoe?.pvp?.garrison ?? []).map((g) => g.kind);
    preloadArmyAssets(this, [...(own ? civTroops(own) : TROOP_DEFS).map((d) => d.kind), ...foe, ...garrison]);
  }

  /** Phần tranh đã tải, cho thanh tiến độ của màn chờ. */
  private reportLoading(value: number): void {
    bus.emit('battle:loading', { value });
  }

  /** Tướng trấn thủ của mặt trận văn minh; cấp theo cấp đề xuất của pháo đài. */
  foeHeroSpec(): { heroId: HeroId; level: number } {
    const f = civSiegeFortress(this.foeCiv!, this.stage);
    return { heroId: f.heroId, level: f.recommendedLevel };
  }

  create(): void {
    createFightTextures(this);
    field.drawField(this);
    this.fx = new FightFx(this, 5000, 2);
    this.signature = new HeroSignature(this);
    this.sky = new BattleSky(this);
    this.shikiR = new ShikigamiRenderer(this, this.fx, MEGUMI_TUNING.scale.defense / MEGUMI_TUNING.scale.arena);
    this.bars = this.add.graphics().setDepth(4800);
    this.statusGfx = this.add.graphics().setDepth(4785);
    this.arrowsGfx = this.add.graphics().setDepth(4700);
    this.siegeGfx = this.add.graphics().setDepth(FIELD.laneTop - 8);
    this.plotGfx = this.add.graphics().setDepth(4);
    this.boltGfx = this.add.graphics().setDepth(4690);
    this.ramGfx = this.add.graphics().setDepth(FIELD.laneBottom + 4);
    this.moonOverlay = this.add.graphics().setDepth(-5).setAlpha(0);
    this.moonOverlay.fillStyle(0x0b223d, 0.42).fillRect(-1000, -800, field.fieldMaxX(this) + 2000, 2200);
    this.cineDim = this.add.rectangle(0, 0, 10, 10, 0x05030a).setOrigin(0.5).setDepth(CINE_DIM_DEPTH).setAlpha(0).setVisible(false);
    this.moonBg = this.textures.exists(HERO_VFX_KEYS.moonDomainBg)
      ? this.add.image(0, 0, HERO_VFX_KEYS.moonDomainBg).setDepth(-9).setAlpha(0).setVisible(false)
      : null;
    this.army = new ArmyRenderer(this, this.fx);
    if (this.laneFoe) this.foeArmy = new ArmyRenderer(this, this.fx, FOE_TINT);
    this.subHeroes = new SubHeroRenderer(this, this.fx, 'defense');
    if (this.laneFoe?.guards?.length) this.guardHeroes = new SubHeroRenderer(this, this.fx, 'defense');
    this.auraRing = this.add.image(0, 0, 'fx-shock').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(3);
    this.ctrlGfx = this.add.graphics().setDepth(4);
    this.activeRigHero = null;
    if (this.leader) this.ensureCommanderRig(this.leader.heroId);

    const troops = game().troops;
    const civ = this.foeCiv;
    const maxStageForHud =
      this.mode === 'siege' ? (civ ? troops.maxPlayableCivSiege(civ) : troops.maxPlayableSiegeStage) : troops.maxPlayableStage;
    const bestRec =
      this.mode === 'siege'
        ? civ
          ? troops.bestCivSiege(civ)
          : troops.bestSiegeStage
        : this.mode === 'endless'
          ? troops.bestEndlessWave
          : troops.bestStage;
    const squadSpecs = [...(this.leader ? [this.leader] : []), ...this.allies];
    this.hud = new DefenseHud(
      document.body,
      {
        onStart: () => this.startFight(),
        onFort: () => this.fortPanel?.setOpen(true),
        onSpeed: (s) => this.sim?.setSpeed(s),
        onAutoSkill: (on) => {
          if (this.piloting) this.sim?.setAutoSkill(on);
        },
        onAutoSummon: () => {},
        onMegumiHold: (on) => this.sim?.setMegumiHold(on),
        onAutoAdvance: (on) => {
          if (on && this.phase === 'deploy') this.scheduleAutoStart();
        },
        onSelectHero: (heroId) => this.selectControlledHero(heroId),
        onJumpCameraRatio: (r) => {
          const targetX = FIELD.gateX + r * (SIEGE_FIELD.enemyGateX - FIELD.gateX);
          this.camX = field.clampCam(this, targetX);
          this.manualCamUntil = this.time.now + 3800;
        },
        onCombo: () => this.sim?.requestCombo(),
        onSkill1: () => this.sim?.requestSkill1(),
        onSkill2: () => this.sim?.requestSkill2(),
        onSkill3: () => this.sim?.requestSkill3(),
        onUltimate: () => this.sim?.requestUltimate(),
        onTransform: () => this.sim?.requestTransform(),
        onWarOrder: (slot) => this.tryWarOrder(slot, false),
        onShiki: (id) => {
          if (this.phase === 'fight') this.sim?.requestShiki(id);
        },
        onPilotShiki: () => this.togglePilotShiki(),
        onChannel: () => {
          if (this.phase === 'fight') this.sim?.requestChannel();
        },
        onMahoragaSkill: (slot) => this.sim?.requestMahoragaSkill(slot),
        onLeave: (open) => this.leave(open),
        onReplay: () => this.resetDeploy(),
        onStage: (s) => this.scene.restart({ stage: s, mode: this.mode, foeCiv: this.foeCiv ?? undefined }),
      },
      this.stage,
      maxStageForHud,
      this.castleLevel,
      this.leader,
      this.tile ? { tileName: this.tile.name, waves: RAID_WAVES } : null,
      this.mode,
      bestRec,
      this.foeCiv,
      squadSpecs,
      field.laneInfo(this),
    );

    if (this.mode !== 'siege') this.blessing = new BlessingPicker(this.hud.root, (id) => this.sim?.pickBlessing(id));

    const activeCiv = activeKingdomCiv();
    this.availableKinds = (activeCiv ? civTroops(activeCiv) : TROOP_DEFS).map((d) => d.kind);
    this.menu = new SummonMenu(this.hud.summonSlot, {
      kinds: this.availableKinds,
      firstKey: 1,
      collapsible: false,
      hideable: true,
      cap: this.laneFoe ? LANE.maxArmy : DEFENSE_MAX_TROOPS,
      gold: { cost: laneTroopCost, have: () => this.sim?.gold ?? 0 },
      onSummon: (kind) => this.trySummonKind(kind),
    });
    // Vàng trong trận và thợ mỏ ở mọi chế độ. Công thành thêm lệnh quân và nút tướng theo quân;
    // Tử Thủ thêm ba lệnh Phòng thủ (Z), Giữ vị trí (X), Tấn công (C) để chỉ huy tướng đi cùng và quân.
    this.lanePanel = new LanePanel(
      this.hud.root,
      {
        onOrder: (o) => this.phase === 'fight' && this.sim?.setOrder(o),
        onHireMiner: () => {
          if (this.phase === 'fight' && this.sim?.hireMiner()) sfx.ui();
        },
        onAutoFollow: (on) => {
          this.followAuto = on;
          if (this.piloting) this.sim?.setCommanderAuto(on);
        },
      },
      {
        gold: true,
        miners: !this.laneFoe,
        orders: this.laneFoe ? 'lane' : this.mode === 'endless' ? 'endless' : null,
        follow: !!this.laneFoe && !!this.leader,
        autoFollow: true,
      },
    );
    if (this.fortField && !this.laneFoe) {
      this.fortPanel = new FortPanel(this.hud.root, this.castleLevel, this.fortLayout, {
        onLayout: (list) => this.setFortLayout(list),
        onToggle: (open) => this.onFortToggle(open),
      });
    }
    if (this.laneFoe) {
      this.siegePanel = new SiegePanel(this.hud.root, (r) => {
        this.route = r;
        this.sim?.setRoute(r);
      });
    }
    const refresh = () => this.menu.refreshCosts();
    this.offBus.push(bus.on('resources:changed', refresh), bus.on('army:changed', refresh));

    // Phím Q/W/E động theo tướng đang điều khiển (hỗ trợ đổi tướng giữa trận!)
    this.input.keyboard?.on('keydown-Q', () => {
      if (this.phase !== 'fight' || !this.sim) return;
      if (this.sim.pilotingShiki) this.sim.requestMahoragaSkill(1);
      else if (this.sim.isTriSkillCommander()) this.sim.requestSkill1();
      else if (this.sim.isKaelCommander()) this.sim.requestCombo();
      else this.sim.requestUltimate();
    });
    // Kael: Q Bách Liệt Quyền, W Thiên Long Phá Giới, E Long Hóa. Ngộ Không: Q Phân Thân, W Đại Náo.
    this.input.keyboard?.on('keydown-W', () => {
      if (this.phase !== 'fight' || !this.sim) return;
      if (this.sim.pilotingShiki) this.sim.requestMahoragaSkill(2);
      else if (this.sim.isTriSkillCommander()) this.sim.requestSkill2();
      else if (this.sim.isKaelCommander()) this.sim.requestUltimate();
      else this.sim.requestTransform();
    });
    this.input.keyboard?.on('keydown-E', () => {
      if (this.phase !== 'fight' || !this.sim) return;
      if (this.sim.pilotingShiki) this.sim.requestMahoragaSkill(3);
      else if (this.sim.isTriSkillCommander()) this.sim.requestSkill3();
      else if (this.sim.isKaelCommander()) this.sim.requestTransform();
    });
    // Megumi: phím F nắm quyền Mahoraga (Q/W/E thành chiêu của Mahoraga), bấm lại để về Megumi.
    this.input.keyboard?.on('keydown-F', () => this.togglePilotShiki());
    // V: dùng trang bị đặc biệt của tướng thống lĩnh.
    this.input.keyboard?.on('keydown-V', () => this.useItem());
    // Megumi: phím G Trấn Bóng (đứng yên cường hóa thức thần), dùng được cả khi đang điều khiển Mahoraga.
    this.input.keyboard?.on('keydown-G', () => {
      if (this.phase === 'fight') this.sim?.requestChannel();
    });
    this.input.keyboard?.on('keydown-TAB', (ev: KeyboardEvent) => {
      ev.preventDefault();
      this.cycleControlledHero();
    });
    this.cursors = this.input.keyboard?.createCursorKeys() ?? null;

    // Phím R / T / Y cho 3 Quân Lệnh Chiến Thuật
    this.input.keyboard?.on('keydown-R', () => this.tryWarOrder(1, false));
    this.input.keyboard?.on('keydown-T', () => this.tryWarOrder(2, false));
    this.input.keyboard?.on('keydown-Y', () => this.tryWarOrder(3, false));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragFrom = { x: p.x, y: p.y, camX: this.camX, moved: false, downAt: this.time.now };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.fortPanel?.open) {
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        this.hoverCell = fort.cellAtPoint(w.x, w.y);
      }
      if (!this.dragFrom || !p.isDown) return;
      if (!this.dragFrom.moved && Math.hypot(p.x - this.dragFrom.x, p.y - this.dragFrom.y) > 9) {
        this.dragFrom.moved = true;
      }
      if (!this.dragFrom.moved) return;
      const zoom = this.cameras.main.zoom;
      this.camX = field.clampCam(this, this.dragFrom.camX - (p.x - this.dragFrom.x) / zoom);
      this.manualCamUntil = this.time.now + 4000;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const drag = this.dragFrom;
      this.dragFrom = null;
      if (drag && !drag.moved && this.time.now - drag.downAt < 450) {
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        this.handleFieldTap(w.x, w.y);
      }
    });

    ensureForestSheets(this, DEFENSE_UNITS, () => this.sys.isActive() && bus.emit('battle:loaded'));
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => this.cleanup());
    this.resetDeploy();
  }

  ensureCommanderRig(heroId: HeroId): void {
    if (this.activeRigHero === heroId) return;
    this.kaelRig?.setVisible(false);
    this.wkRig?.setVisible(false);
    this.shRig?.setVisible(false);
    if (this.activeRigHero === 'wukong' && heroId !== 'wukong') {
      this.cloneRigs.forEach((r) => r.destroy());
      this.cloneRigs.clear();
      this.cloneStates.clear();
    }
    if (heroId === 'kael') {
      if (!this.kaelRig) this.kaelRig = new KaelRig(this, KAEL_BASE);
    } else if (heroId === 'wukong') {
      if (!this.wkRig) this.wkRig = new WukongRig(this);
    } else if (isSheetHero(heroId)) {
      let rig = this.shRigs.get(heroId);
      if (!rig) {
        rig = new HeroSheetRig(this, heroId);
        this.shRigs.set(heroId, rig);
      }
      this.shRig = rig;
    }
    this.activeRigHero = heroId;
    this.cmdState = { state: 'idle', since: this.sim?.time ?? 0 };
  }

  selectControlledHero(heroId: HeroId): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    const prev = sim.cmdState?.heroId;
    // Ấn lại khung của tướng đang điều khiển: thoát chế độ điều khiển, tướng tự đánh.
    if (this.phase === 'fight' && this.piloting && heroId === prev) {
      this.setPiloting(false);
      sfx.unlock();
      sfx.ui();
      return;
    }
    if (!sim.selectHero(heroId)) return;
    if (this.phase === 'fight') this.setPiloting(true);
    const st = sim.cmdState;
    if (!st) return;
    this.leader = { heroId: st.heroId, level: st.level };
    this.ensureCommanderRig(st.heroId);
    this.hud.syncControlledHero(st.heroId, st.level);
    this.hud.update(sim);
    sfx.unlock();
    sfx.ui();
    if (prev !== st.heroId && sim.commander) {
      this.fx.groundRing(sim.commander.x, sim.commander.y + 3, 1.5, unitDraw.leaderColor(this), 0, 0.9);
      this.manualCamUntil = 0;
    }
  }

  /** Bật hoặc tắt điều khiển Mahoraga. Nắm Mahoraga thì cũng chuyển sang điều khiển tay. */
  togglePilotShiki(): void {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim) return;
    if (!sim.togglePilotMahoraga()) return;
    sfx.unlock();
    sfx.ui();
    if (sim.pilotingShiki && !this.piloting) this.setPiloting(true);
    this.manualCamUntil = 0;
  }

  /** Bật/tắt chế độ điều khiển tay. Tắt: bỏ lệnh tay, tướng tự dùng chiêu và (trận đường thẳng) tự theo quân. */
  setPiloting(on: boolean): void {
    this.piloting = on;
    const sim = this.sim;
    if (sim) {
      if (!on) sim.releaseControl();
      sim.setAutoSkill(on ? fightSettings().autoSkill : true);
      if (sim.lane) sim.setCommanderAuto(on ? this.followAuto : true);
    }
    this.hud.setPiloting(on);
  }

  cycleControlledHero(): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    const next = sim.cycleHero();
    if (!next || !sim.cmdState) return;
    if (this.phase === 'fight') this.setPiloting(true);
    this.leader = { heroId: sim.cmdState.heroId, level: sim.cmdState.level };
    this.ensureCommanderRig(sim.cmdState.heroId);
    this.hud.syncControlledHero(sim.cmdState.heroId, sim.cmdState.level);
    this.hud.update(sim);
    sfx.unlock();
    sfx.ui();
    if (sim.commander) {
      this.fx.groundRing(sim.commander.x, sim.commander.y + 3, 1.5, unitDraw.leaderColor(this), 0, 0.9);
      this.manualCamUntil = 0;
    }
  }

  /** Xử lý chạm trực tiếp lên chiến trường: ấn địch/trụ để khóa mục tiêu, ấn đất để di chuyển. Đổi tướng chỉ qua khung chọn tướng (17/12). */
  handleFieldTap(wx: number, wy: number): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;

    // Đang mở Bố phòng thì chạm sân là chọn ô. Trong trận, chạm thẳng công sự của mình cũng mở Bố phòng.
    if (this.fortPanel) {
      const cell = fort.cellAtPoint(wx, wy);
      if (this.fortPanel.open || (this.phase === 'fight' && !this.piloting && cell !== null && sim.fortAt(cell))) {
        if (cell === null) return;
        this.hoverCell = cell;
        this.fortPanel.setOpen(true, true);
        this.fortPanel.tapCell(cell);
        return;
      }
    }

    // Chưa ấn khung tướng thì tướng đang tự đánh: chạm sân không ra lệnh gì.
    // Megumi gục mà vẫn đang nắm Mahoraga thì chạm sân vẫn ra lệnh cho Mahoraga.
    if (this.phase !== 'fight' || !this.piloting || !(sim.commander?.alive || sim.pilotUnit())) return;

    // 1. Ấn vào quân địch để khóa mục tiêu tấn công
    let bestFoe: DefenseUnit | null = null;
    let bestDist = 62;
    for (const e of sim.enemies()) {
      const d = Math.min(Math.hypot(e.x - wx, (e.y - 46 - wy) * 1.1), Math.hypot(e.x - wx, (e.y - wy) * 1.2));
      if (d <= bestDist) {
        bestDist = d;
        bestFoe = e;
      }
    }
    if (bestFoe) {
      sim.commandFocusTarget(bestFoe.id);
      sfx.unlock();
      sfx.ui();
      this.fx.groundRing(bestFoe.x, bestFoe.y + 2, 1.15, 0xff4769, 0, 0.85);
      return;
    }

    // 2. Ở Công Thành: ấn vào Trụ Hộ Thành hoặc Cổng Pháo Đài Địch để tập trung phá công trình
    if (this.mode === 'siege') {
      const bastionHalf = this.laneFoe ? LANE.towerHalfWidth + 10 : 72;
      if (sim.bastion?.alive && Math.abs(wx - sim.bastion.x) <= bastionHalf && wy >= FIELD.laneTop - 220 && wy <= FIELD.laneBottom + 36) {
        sim.commandFocusTarget(BASTION_TARGET);
        sfx.unlock();
        sfx.ui();
        this.fx.groundRing(sim.bastion.x, structures.bastionBaseY() + 2, 1.6, 0xff4769, 0, 0.88);
        return;
      }
      // Trận đường thẳng: ấn vào nhà chính địch ở cuối đường.
      const foeGateX = this.fieldW - FIELD.gateX;
      if (this.laneFoe && sim.foeCastle && sim.foeCastle.hp > 0 && wx >= foeGateX - 60 && wy >= FIELD.laneTop - 250 && wy <= FIELD.laneBottom + 36) {
        sim.commandFocusTarget(ENEMY_CASTLE_TARGET);
        sfx.unlock();
        sfx.ui();
        this.fx.groundRing(foeGateX, (FIELD.laneTop + FIELD.laneBottom) / 2, 1.8, 0xff4769, 0, 0.88);
        return;
      }
      if (sim.enemyCastle && sim.enemyCastle.hp > 0 && Math.abs(wx - sim.enemyCastle.gateX) <= 130 && wy >= FIELD.laneTop - 250 && wy <= FIELD.laneBottom + 36) {
        sim.commandFocusTarget(ENEMY_CASTLE_TARGET);
        sfx.unlock();
        sfx.ui();
        this.fx.groundRing(sim.enemyCastle.gateX, (FIELD.laneTop + FIELD.laneBottom) / 2, 1.8, 0xff4769, 0, 0.88);
        return;
      }
    }

    // 3. Ấn xuống mặt đất trong làn đường để ra lệnh cho tướng đang điều khiển di chuyển tới đó
    if (wy >= sim.laneTop - 60 && wy <= sim.laneBottom + 60) {
      sim.commandMoveTo(wx, wy);
      const dest = sim.manualMoveTarget();
      if (dest) {
        sfx.unlock();
        this.fx.groundRing(dest.x, dest.y + 2, 0.95, 0x5ee7ff, 0, 0.85);
      }
    }
  }

  trySummonKind(kind: number): boolean {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim || !sim.canSummon(kind)) return false;
    if (!sim.hasGold && !game().troops.paySummon(kind)) return false;
    const ok = sim.summon(kind);
    if (ok) this.menu.refreshCosts();
    return ok;
  }

  tryWarOrder(slot: WarOrderSlot, fromAuto: boolean): boolean {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim || !sim.canOrder(slot)) return false;
    const spec = warOrdersForMode(this.laneFoe ? 'defense' : this.mode)[slot - 1];
    if (sim.hasGold) {
      // Quân lệnh trả bằng vàng trong trận; máy tự phát thì chừa vàng gọi thêm một lính.
      if (fromAuto && sim.gold - sim.orderGoldCost(slot) < AUTO_ORDER_GOLD_RESERVE) return false;
      return sim.triggerOrder(slot);
    }
    const res = game().resources;
    if (fromAuto) {
      // Giữ quỹ dự phòng an toàn khi máy tự phát Quân lệnh
      const cur = res.all;
      if (cur.gold - (spec.cost.gold ?? 0) < 900) return false;
      if (cur.wood - (spec.cost.wood ?? 0) < 350) return false;
      if (cur.stone - (spec.cost.stone ?? 0) < 350) return false;
    }
    if (!res.canAfford(spec.cost)) {
      if (!fromAuto) toast('Không đủ tài nguyên phát Quân lệnh', 'error');
      return false;
    }
    if (!res.spend(spec.cost)) return false;
    return sim.triggerOrder(slot);
  }

  scheduleAutoStart(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    const atOnce = this.startAtOnce;
    this.startAtOnce = false;
    if (!this.tile && !this.pvp && (atOnce || fightSettings().autoAdvance) && this.phase === 'deploy') {
      this.autoStartTimer = this.time.delayedCall(380, () => {
        if (this.sys.isActive() && this.phase === 'deploy' && (atOnce || fightSettings().autoAdvance)) {
          this.startFight();
        }
      });
    }
  }

  /** Dùng trang bị đặc biệt của tướng thống lĩnh (phím V hoặc chạm ô trang bị). */
  useItem(): void {
    if (this.phase !== 'fight' || !this.sim || this.sim.ended) return;
    const r = this.sim.requestItem();
    if (!r.ok) toast(r.reason, 'error');
    else sfx.ui();
  }

  cleanup(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    this.scale.off('resize', this.fit, this);
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.itemStrip.destroy();
    this.blessing?.destroy();
    this.blessing = null;
    this.offBus.forEach((off) => off());
    this.offBus = [];
    this.army?.destroy();
    this.subHeroes?.destroy();
    this.foeArmy?.destroy();
    this.foeHeroes?.destroy();
    this.guardHeroes?.destroy();
    this.guardHeroes = null;
    this.foeArmy = null;
    this.foeHeroes = null;
    this.foeGone.clear();
    this.menu?.destroy();
    this.lanePanel?.destroy();
    this.fortPanel?.destroy();
    this.fortPanel = null;
    this.siegePanel?.destroy();
    this.siegePanel = null;
    fort.clearFort(this);
    outposts.clearOutposts(this);
    this.lanePanel = null;
    this.minerSprites.forEach((sp) => sp.destroy());
    this.minerSprites.clear();
    this.hud?.destroy();
    this.fx?.clear();
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.cloneRigs.forEach((r) => r.destroy());
    this.cloneRigs.clear();
    this.cloneStates.clear();
    this.kaelRig?.destroy();
    this.wkRig?.destroy();
    this.shRigs.forEach((r) => r.destroy());
    this.shRigs.clear();
    this.shikiR?.destroy();
    this.shikiR = null;
    this.kaelRig = null;
    this.wkRig = null;
    this.shRig = null;
    this.activeRigHero = null;
    this.enemyCastleImg = null;
    this.enemyGateRing = null;
    this.bastionImg = null;
    this.ramImgs.forEach((r) => r.destroy());
    this.ramImgs.clear();
  }

  resolveHold(victory: boolean): void {
    if (!this.tile || this.holdResolved) return;
    this.holdResolved = true;
    const t = game().territory;
    const name = this.tile.name;
    if (!t.resolveRaid(victory, this.tile.id)) return;
    toast(victory ? `Giữ được ${name}!` : `Đã mất ${name}`, victory ? 'success' : 'error');
  }

  /** Về làng và mở lại bảng của chế độ vừa đánh. */
  leave(open?: AfterBattle): void {
    this.autoStartTimer?.remove(false);
    if (this.tile && !this.holdResolved && this.sim) {
      if (this.sim.ended) this.resolveHold(this.sim.result?.outcome === 'victory');
      else if (this.phase === 'fight') this.resolveHold(false);
    }
    // Trận đấu người chơi đã tính lượt từ lúc chọn đối thủ: rời khi chưa xong là thua, thành địch đã vỡ thì vẫn là thắng.
    if (this.pvp?.id && !this.pvpReported) {
      this.pvpReported = true;
      void reportResult(this.pvp, this.sim?.result?.outcome === 'victory').then((o) => toast(`Đấu người chơi: ${o.text}`));
    }
    bus.emit('ui:leaveArena', { open: open ?? (this.pvp ? 'pvp' : this.tile ? 'map' : this.mode) });
  }

  // ------------------------------------------------------------ camera

  /** Bề ngang sân đang nhìn thấy. Màn hình càng dài thì càng rộng hơn mức tối thiểu WIDE_VIEW_W. */
  viewW = WIDE_VIEW_W;

  /** Sân dài kiểu Công Thành: trận Công Thành và Tử Thủ Vô Tận. */
  get wideField(): boolean {
    return !!this.laneFoe || this.mode === 'endless';
  }

  /** Trận dùng luật công sự và sân ba ngả: Thủ thành, Công thành, Đấu người chơi. Tử Thủ giữ sân cũ. */
  get fortField(): boolean {
    return this.mode !== 'endless';
  }

  fortSetup(): FortSetup | undefined {
    if (!this.fortField) return undefined;
    if (!this.laneFoe) return { ally: this.fortLayout };
    if (this.pvp) return { ...pvpFortSetup(this.pvp.defense), route: this.route, militia: this.availableKinds };
    const f = field.siegeFort(this);
    const { enemy, enemyLevel } = fortOfSiege(f.level, f.power);
    return { enemy, enemyLevel, route: this.route, militia: this.availableKinds };
  }

  /** Lưu bố phòng vừa bày rồi dựng lại sân để người chơi thấy ngay. */
  setFortLayout(list: FortPiece[]): string | null {
    const err = game().troops.saveFort(list, this.castleLevel);
    if (err) return err;
    this.fortLayout = list;
    if (this.phase === 'deploy') {
      this.sim?.abort();
      this.sim = this.makeSim();
      this.hud.update(this.sim);
    }
    return null;
  }

  private onFortToggle(open: boolean): void {
    this.hud.root.classList.toggle('fort-editing', open);
    this.hoverCell = null;
    if (open) {
      this.autoStartTimer?.remove(false);
      this.autoStartTimer = null;
      if (this.phase === 'deploy') this.camX = field.clampCam(this, this.narrow ? 640 : fortPos(3).x);
      this.manualCamUntil = this.time.now + (this.phase === 'deploy' ? 1e9 : 4000);
    } else this.manualCamUntil = 0;
  }

  /** Phần đáy màn bị bảng điều khiển che, tính theo px CSS. */
  private bottomInset(): number {
    // Màn hẹp: bảng khí tài, bảng vàng, nút Bố phòng trải gần hết bề ngang nên cũng tính là che. Bảng chuẩn bị thì màn nào cũng tính, trừ màn quá thấp.
    const els = this.fortPanel?.open
      ? [this.fortPanel.el]
      : [...(this.hud?.root.querySelectorAll<HTMLElement>(this.narrow ? '.d-bottom-dock, .siege-panel, .lane-panel, .fort-open, .prep' : window.innerHeight >= 600 ? '.d-bottom-dock, .prep' : '.d-bottom-dock') ?? [])];
    let inset = 0;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.height) inset = Math.max(inset, window.innerHeight - r.top);
    }
    return inset;
  }

  /** Độ cao máy quay: đáy tranh nền chạm đáy màn, riêng sân ba ngả thì đẩy ngả dưới lên khỏi các bảng điều khiển. */
  private aimCamY(): void {
    const zoom = this.cameras.main.zoom;
    const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
    const groundBottom = laneMid + FIELD_ART_H * (1 - FIELD_ROAD_MID) * LANE_BG_SCALE + (this.narrow ? 100 : 6);
    const lift = this.fortField || this.phase === 'deploy';
    const laneBottom = this.fortField ? FORT_FIELD.laneBottom : FIELD.laneBottom;
    const lifted = lift ? laneBottom + 14 + ((this.bottomInset() + 6) * (this.registry.get('dpr') ?? 1)) / zoom : 0;
    this.wantCamY = Math.max(groundBottom, lifted) - this.scale.height / zoom / 2;
    this.camYCheckAt = this.time.now + 300;
  }

  fit(recenter: unknown = true): void {
    const cam = this.cameras.main;
    const W = this.scale.width;
    const H = this.scale.height;
    // Máy tính bảng dựng đứng cũng tính là màn hẹp: giữ góc rộng thì sân chỉ còn một dải, nửa trên màn hình bỏ đen.
    // Điện thoại nhỏ xoay ngang thì không: màn thấp cần góc rộng, bảng nút cũng xếp theo lối nằm ngang (main.css).
    const narrow = window.innerWidth < window.innerHeight || (window.innerWidth <= 760 && window.innerHeight > 500);
    this.narrow = narrow;
    const viewH = LANE_VIEW_H + (narrow ? 100 : 0);
    const { from, to } = field.viewSpan(this);
    // Màn siêu rộng thì phóng to thêm cho sân phủ hết bề ngang, không lộ mép tranh thành.
    const zoom = Math.max(Math.min(W / (narrow ? NARROW_VIEW_W : WIDE_VIEW_W), H / viewH), W / (to - from));
    this.viewW = W / zoom;
    cam.setZoom(zoom);
    this.aimCamY();
    if (recenter) this.camY = this.wantCamY;
    if (recenter) this.camX = field.restCam(this, 0);
    cam.centerOn(this.camX, this.camY);
  }

  // ------------------------------------------------------------ sân

  /** Chiều dài sân: công thành dài hơn màn bảo vệ thành. */
  get fieldW(): number {
    return field.fieldMaxX(this);
  }

  // ------------------------------------------------------------ luồng trận

  resetDeploy(): void {
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.fx.clear();
    this.signature.clear();
    this.army.reset();
    this.subHeroes.reset();
    this.foeArmy?.reset();
    this.foeHeroes?.reset();
    this.guardHeroes?.reset();
    this.foeGone.clear();
    this.ramImgs.forEach((r) => r.destroy());
    this.ramImgs.clear();
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.cloneRigs.forEach((r) => r.destroy());
    this.cloneRigs.clear();
    this.cloneStates.clear();
    this.shikiR?.destroy();
    fort.clearFort(this);
    outposts.clearOutposts(this);
    this.arrows = [];
    this.cannonBalls = [];
    this.waterBolts = [];
    this.arrowsGfx.clear();
    this.siegeGfx.clear();
    this.ramGfx.clear();
    this.ctrlGfx?.clear();
    this.foeArmy?.reset();
    this.minerSprites.forEach((sp) => sp.destroy());
    this.minerSprites.clear();
    this.foeCastleImg?.clearTint().setAlpha(1).setAngle(0);
    this.bars.clear();
    this.statusGfx.clear();
    this.moonOverlay.setAlpha(0);
    this.moonAlpha = 0;
    this.moonBg?.setAlpha(0).setVisible(false);
    this.cineDimTarget = 0;
    this.cineDim.setAlpha(0).setVisible(false);
    this.endedAt = -1;
    const heroes = game().heroes;
    const active = heroes.activeTeam();
    const lead = active[0];
    this.leader = lead ? { heroId: lead, level: heroes.level(lead) } : null;
    this.allies = active.slice(1).map((id) => ({ heroId: id, level: heroes.level(id) || 1 }));
    if (this.leader) {
      this.ensureCommanderRig(this.leader.heroId);
      this.hud.syncControlledHero(this.leader.heroId, this.leader.level);
    }
    this.sim = this.makeSim();
    this.phase = 'deploy';
    this.hud.setPhase('deploy');
    this.fortPanel?.setPhase('deploy');
    this.fit(false);
    this.hud.update(this.sim);
    this.castleImg.clearTint();
    field.tintEnemyCastle(this, false);
    this.scheduleAutoStart();
  }

  makeSim(): DefenseSim {
    const fs = fightSettings();
    const sim = new DefenseSim({
      mode: this.laneFoe ? 'defense' : this.mode,
      stage: this.stage,
      castleLevel: this.castleLevel,
      troopLevels: game().troops.levels(),
      troopPower: game().buildings.bonusTotal('forge', 'troopPower'),
      commander: this.leader ?? undefined,
      allies: this.allies,
      seed: (Math.random() * 1e9) | 0,
      waves: this.tile ? RAID_WAVES : undefined,
      autoSkill: fs.autoSkill,
      megumiHold: fs.megumiHold,
      lane: this.laneFoe ?? undefined,
      fort: this.fortSetup(),
      economy: true,
      blessings: true,
      shikigami: game().heroes.shikigami(),
      items: game().equipment.specsFor([...(this.leader ? [this.leader.heroId] : []), ...this.allies.map((a) => a.heroId)]),
    });
    if (this.laneFoe) sim.setCommanderAuto(true);
    sim.setSpeed(fs.speed);
    return sim;
  }

  startFight(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    sfx.unlock();
    sfx.ui();
    if (!this.sim || this.sim.ended) this.resetDeploy();
    if (this.sim) {
      this.sim.setSpeed(fightSettings().speed);
      this.sim.setAutoSkill(fightSettings().autoSkill);
      this.sim.setMegumiHold(fightSettings().megumiHold);
    }
    this.phase = 'fight';
    music.play('battle');
    this.hud.setPhase('fight');
    this.fortPanel?.setPhase('fight');
    // Vào trận tướng tự đánh; ấn vào khung tướng để bắt đầu điều khiển.
    this.setPiloting(false);
  }

  /**
   * Tự lính trong công thành: mua loại lính đang ít nhất mà đủ vàng,
   * đủ 6 lính thì ra lệnh Tấn công (quân chiếm điểm trên đường rồi mới tiến tiếp), còn 1 lính thì lui về Phòng thủ.
   */
  tickLaneAutoSummon(sim: DefenseSim): void {
    const n = sim.army('ally').length;
    if (n >= 6 && sim.order !== 'attack') sim.setOrder('attack');
    else if (n <= 1 && sim.order === 'attack') sim.setOrder('defend');
    const alive = sim.troops().map((t) => t.kind);
    const kinds = this.availableKinds.filter((k) => sim.canSummon(k));
    if (!kinds.length) return;
    kinds.sort((a, b) => alive.filter((k) => k === a).length - alive.filter((k) => k === b).length);
    this.trySummonKind(kinds[0]);
  }

  tickAutoSummon(sim: DefenseSim): void {
    const fs = fightSettings();
    // Đang mở Bố phòng thì máy ngừng tiêu vàng, để dành cho người chơi xây.
    if (!fs.autoSummon || this.phase !== 'fight' || sim.ended || this.fortPanel?.open) return;

    // Khi bật cả Tự chiêu & Tự lính, máy hỗ trợ phát Quân lệnh chiến thuật thông minh (vẫn giữ quỹ dự phòng)
    if (fs.autoSkill && sim.time > 2500) {
      if (sim.castle.hp < sim.castle.maxHp * 0.68 && sim.canOrder(1)) this.tryWarOrder(1, true);
      if (sim.enemies().filter((e) => !e.struct).length >= 4 && sim.canOrder(2)) this.tryWarOrder(2, true);
      if (sim.troops().length >= 3 && sim.canOrder(3)) this.tryWarOrder(3, true);
    }

    if (this.laneFoe) {
      this.tickLaneAutoSummon(sim);
      return;
    }

    // Có mỏ vàng: giữ 3 thợ mỏ trước khi đủ 4 lính, rồi mua tiếp thợ mỏ khi vàng dư.
    if (sim.economy && sim.canHireMiner()) {
      const miners = sim.miners('ally').length;
      const troops = sim.troops().length;
      if ((miners < 3 && troops >= 2) || (troops >= 6 && sim.gold >= sim.minerCost + 160)) {
        sim.hireMiner();
        return;
      }
    }
    if (sim.time < sim.summonAt || sim.troops().length >= DEFENSE_MAX_TROOPS) return;
    if (this.mode !== 'siege' && !sim.enemies().length && !sim.pendingSpawns && sim.wave === 0 && sim.time < 1200) return;
    const ctx = game();
    const pick = pickAutoSummonKind({
      availableKinds: this.availableKinds,
      aliveKinds: sim.troops().map((t) => t.kind),
      levelOf: (k) => ctx.troops.level(k),
      resources: ctx.resources.all,
      reserveKnowledge: 20,
      reserveGold: 0,
      battleGold: sim.hasGold ? sim.gold : undefined,
    });
    if (pick !== null) this.trySummonKind(pick);
  }

  update(_t: number, delta: number): void {
    const sim = this.sim;
    if (!sim) return;
    const dt = Math.min(250, delta);
    if (this.phase === 'fight') {
      const dx = (this.cursors?.right.isDown ? 1 : 0) - (this.cursors?.left.isDown ? 1 : 0);
      const dy = (this.cursors?.down.isDown ? 1 : 0) - (this.cursors?.up.isDown ? 1 : 0);
      if (this.piloting) {
        sim.setMoveVector(dx, dy);
        if (dx !== 0 || dy !== 0) this.manualCamUntil = 0;
      } else {
        sim.setMoveVector(0, 0);
      }
      this.tickAutoSummon(sim);
      sim.advance(dt);
      if (sim.ended && this.endedAt < 0) this.endedAt = this.time.now;
      if (this.endedAt >= 0 && this.time.now - this.endedAt > POST_END_MS) result.onEnd(this, sim);
    } else {
      sim.setMoveVector(0, 0);
    }
    if (sim.cmdState && sim.cmdState.heroId !== this.activeRigHero) {
      this.ensureCommanderRig(sim.cmdState.heroId);
    }

    // Lãnh Địa Mặt Trăng: cả trận được đưa lên cung trăng (nền trăng + lá đa rơi) như ở Đấu trường
    heroFx.updateMoonDomain(this, sim, dt);
    heroFx.updateCineDim(this, sim, dt);

    if (this.time.now >= this.camYCheckAt) this.aimCamY();
    this.camY += (this.wantCamY - this.camY) * Math.min(1, dt / 160);
    field.followCamera(this, sim, dt);
    this.fx.update(sim.time);
    this.sky.draw(sim.time, undefined, this.fx.reduced, this.moonAlpha, true);

    const events = sim.consumeEvents();
    defenseEvents.handleEvents(this, sim, events);
    this.adapter.sync(sim, events);
    this.army.update(this.adapter, sim.time);
    if (this.laneFoe && this.foeArmy) {
      this.foeAdapter.sync(sim, events);
      this.foeArmy.update(this.foeAdapter, sim.time);
    }
    unitDraw.drawEnemies(this, sim);
    fort.drawFort(this, sim);
    outposts.drawOutposts(this, sim);
    structures.drawSiegeStructures(this, sim);
    structures.drawRams(this, sim);
    structures.drawMiners(this, sim);
    unitDraw.drawCommander(this, sim);
    unitDraw.drawControlIndicators(this, sim);
    this.subHeroes.update(sim.allyHeroes, sim.consumeAllyEvents(), this.bars, sim.time, true);
    this.guardHeroes?.update(sim.guardHeroes(), sim.consumeGuardEvents(), null, sim.time, false);
    unitDraw.drawClones(this, sim);
    this.shikiR?.update(shikiSource(sim), sim.time);
    structures.drawProjectiles(this, sim);
    structures.drawCastle(this, sim);
    this.hud.update(sim);
    this.itemStrip.update(this.phase === 'fight' && !sim.ended ? sim.itemStatus() : [], sim.cmdState?.heroId ?? null);
    this.blessing?.update(sim.blessings?.offer ?? null, sim.blessings?.stacks ?? {}, delta);
    this.fortPanel?.update(sim);
    this.siegePanel?.update(sim, this.phase === 'fight' && !sim.ended);
    this.lanePanel?.update(
      {
        gold: sim.gold,
        miners: sim.miners('ally').length,
        maxMiners: sim.maxMiners,
        minerCost: sim.minerCost,
        canHire: sim.canHireMiner(),
        order: sim.ordersEnabled || this.laneFoe ? sim.order : undefined,
        commanderAuto: sim.commanderAuto,
      },
      this.phase === 'fight' && !sim.ended,
    );
    this.menu.update({
      visible: this.phase === 'fight' && !sim.ended,
      count: sim.troops().length,
      waitMs: Math.max(0, sim.summonAt - sim.time),
      blocked: this.phase !== 'fight' || sim.ended,
    });
  }

  // ------------------------------------------------------------ hiệu ứng & âm thanh kỹ năng

}
