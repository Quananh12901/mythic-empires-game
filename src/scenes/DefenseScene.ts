import { triSheetScale, triSkillHero } from '../config/triSkillHeroes';
import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { ArmyRenderer, preloadArmyAssets, type ArmySource, type TroopView } from '../battle/ArmyRenderer';
import { pickAutoSummonKind } from '../battle/autoBattle';
import type { AllyHeroUnit, TroopVisualEvent } from '../battle/BattleSim';
import {
  BASTION_TARGET,
  DefenseSim,
  ENEMY_CASTLE_TARGET,
  SHIKI_KIND,
  type CommanderSkillKind,
  type DefenseEvent,
  type DefenseUnit,
} from '../battle/DefenseSim';
import { EnemyRig } from '../battle/EnemyRig';
import { FightFx } from '../battle/FightFx';
import { preloadShikigami, ShikigamiRenderer, type ShikiSource, type ShikiUnitLike } from '../battle/ShikigamiRenderer';
import { MEGUMI_CHANNEL_POSE, MEGUMI_TUNING } from '../config/megumi';
import { fightSettings } from '../battle/fightSettings';
import { createFightTextures } from '../battle/fightTextures';
import { HERO_VFX_KEYS, HeroSheetRig, isSheetHero, preloadSheetHero, type SheetHeroAnim } from '../battle/HeroSheetRig';
import { KaelRig } from '../battle/KaelRig';
import { SHAKE_PX, shakeScreen } from '../battle/screenShake';
import { ensureForestSheets, SheetRig } from '../battle/SheetRig';
import { preloadSubHeroes, SubHeroRenderer } from '../battle/SubHeroRenderer';
import { WukongRig } from '../battle/WukongRig';
import { civTroops, TROOP_DEFS } from '../config/army';
import { textureFor } from '../config/buildings';
import { CIVS, type CivId } from '../config/civilizations';
import { civSiegeFortress, civSiegeLevel, civSiegeRepeatReward, civSiegeReward, civSiegeRewardId, parseCivLook } from '../config/siegeCivs';
import {
  COMMANDER,
  COMMANDER_KIND,
  DEFENSE_MAX_TROOPS,
  defenseReward,
  endlessBattleLoot,
  endlessWaveMilestoneReward,
  endlessWaveRewardId,
  FIELD,
  SIEGE_FIELD,
  SIEGE_MAX_STAGE,
  siegeRepeatReward,
  siegeReward,
  siegeRewardId,
  siegeFortress,
  warOrdersForMode,
  type DefenseMode,
  type EnemyType,
  type WarOrderSlot,
} from '../config/defense';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import type { ForestUnitId } from '../config/forest';
import { formKey, HEROES, heroTierOf, SKILL_TUNING, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { MINER_KIND, LANE, LANE_FIELD, laneFoeOfSiege, laneSide, laneTroopCost, type LaneFoe } from '../config/lane';
import LANE_ART from '../config/laneArt.json';
import { pvpLaneFoe, type PvpBattle } from '../config/pvp';
import { reportResult } from '../account/pvp';
import { raidStage, RAID_WAVES, type TileDef } from '../config/territory';
import { VANLONG_TUNING } from '../config/vanlong';
import { WUKONG_TUNING } from '../config/wukong';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { actionPose, type HeroActionKind } from '../heroes/actions';
import { restPose } from '../heroes/combo';
import { allFrames, frameMeta, poseFrame, preloadKaelFrames, texKey } from '../heroes/kaelArt';
import { allWukongFrames, cloudFlight, preloadWukongFrames, wukongFrameFor, type WukongState } from '../heroes/wukongArt';
import { SummonMenu } from '../ui/army/SummonMenu';
import { DefenseHud, type DefenseRewardSummary, type LaneHudInfo } from '../ui/defense/DefenseHud';
import type { Resources } from '../core/types';
import { RESOURCE_TYPES } from '../core/types';
import { LanePanel } from '../ui/defense/LanePanel';
import { toast } from '../ui/Toast';
import { ItemStrip } from '../ui/itemStrip';
import { playItemCast } from '../battle/itemFx';
import { formatNumber } from '../utils/format';
import { activeKingdomCiv } from '../world/BuildingArt';

/**
 * Màn bảo vệ thành (Quân đoàn). Dữ liệu trận nằm trong DefenseSim.
 * Tướng dẫn đầu đội hình ra trận làm tướng thống lĩnh với đầy đủ kỹ năng, biến hình, phân thân, hiệu ứng VFX
 * và hỗ trợ Tự động kỹ năng, Tự động gọi lính, Tự động qua màn.
 */

export interface DefenseData {
  stage: number;
  /** Mã ô đang bị phản công: trận giữ ô 3 đợt, thắng thì giữ ô, thua hoặc rút lui thì mất ô. */
  tile?: string;
  /** Chế độ trận: 'defense' (Bảo vệ thành 5 đợt), 'endless' (Tử thủ vô tận), 'siege' (Công thành chiến 2 thành). */
  mode?: DefenseMode;
  /** Công thành vào nền văn minh này (stage là pháo đài 1..5 của mặt trận đó). Bỏ trống là Pháo Đài Hắc Ám. */
  foeCiv?: CivId;
  /** Đấu người chơi: đánh vào trận hình của người khác. */
  pvp?: PvpBattle;
}

const ENEMY_BASE = 0.55;
const DEFENSE_UNITS: ForestUnitId[] = ['shadowSoldier', 'shadowRunner', 'shadowBrute', 'salamander', 'lavaGolem', 'treantBoss', 'infernoLord'];
const ENEMY_SHEET: Record<EnemyType, { id: ForestUnitId; heightPx: number }> = {
  grunt: { id: 'shadowSoldier', heightPx: 118 },
  runner: { id: 'shadowRunner', heightPx: 106 },
  brute: { id: 'shadowBrute', heightPx: 175 },
  salamander: { id: 'salamander', heightPx: 112 },
  golem: { id: 'lavaGolem', heightPx: 186 },
  treantBoss: { id: 'treantBoss', heightPx: 235 },
  infernoBoss: { id: 'infernoLord', heightPx: 245 },
};
const POST_END_MS = 1400;
const NARROW_VIEW_W = 580;
const WIDE_VIEW_W = 1250;
const ARROW_FLIGHT_MS = 260;
const WATER_BOLT_MS = 240;
const DEFENSE_BG = 'bg-defense';
const DEFENSE_BG_SCALE = 1.66;
const CASTLE_GATE = 'castle-gate';
const SIEGE_BASTION = 'siege-bastion';
const SIEGE_RAM = 'siege-ram';
/** Chiều cao hiển thị Trụ Hộ Thành và vị trí viên pha lê trên tranh (tỉ lệ theo khung ảnh). */
const BASTION_H = 300;
const BASTION_CRYSTAL = { x: 0.58, y: 0.51 };
/** Bề ngang hiển thị Xe Công Thành. */
const RAM_W = 160;
const LANE_BG = 'lane-bg';
const LANE_CASTLE_ALLY = 'lane-castle-ally';
const LANE_CASTLE_FOE = 'lane-castle-foe';
const LANE_MINE = 'lane-mine';
const LANE_MINER = 'lane-miner';
/** Nền công thành 2048×768: dải đường đất nằm ở khoảng hàng 560–715, giữa đường ở hàng 637. */
const LANE_BG_ROAD_MID_Y = 637;
/** Tỉ lệ tranh nền: đường đất trong tranh vừa khít dải lính đi, núi và trời vẫn hiện đủ cho thoáng. */
const LANE_BG_SCALE = 1.2;
/** Chiều cao khung nhìn (đơn vị sân) ở trận đường thẳng: thấy cả núi phía xa lẫn hết mặt đường. */
const LANE_VIEW_H = 780;
/** Cổng trong ảnh thành (tỉ lệ theo chiều ngang ảnh). */
const LANE_GATE_ALLY = 0.8;
const LANE_GATE_FOE = 0.25;
const LANE_CASTLE_H = 390;
const LANE_MINE_H = 150;
const LANE_MINER_SCALE = 0.86;
/** Máy tự phát Quân lệnh thì vẫn chừa chừng này vàng trong trận để gọi lính. */
const AUTO_ORDER_GOLD_RESERVE = 120;
const FOE_TINT = 0xe0525a;
const KAEL_BASE = 0.55;
/** Lớp tối dừng thời gian của Long Thần Nhất Quyền: tối cả sân, bóng rồng và Kael vẽ trên nó. */
const CINE_DIM_DEPTH = 4740;
const CINE_SPIRIT_DEPTH = 4750;
const CINE_HERO_DEPTH = 4760;
const WUKONG_SCALE = WUKONG_TUNING.scale.arena * 0.92;

/** Chuyển trạng thái DefenseSim sang dạng ArmyRenderer đọc được (dùng chung hình lính với đấu trường). */
class ArmyAdapter implements ArmySource {
  /** 'ally': lính phe ta; 'enemy': lính phe địch trong chế độ công thành (vẽ bằng bộ vẽ quân đoàn tô đỏ). */
  constructor(private side: 'ally' | 'enemy' = 'ally') {}
  time = 0;
  troops: TroopView[] = [];
  readonly weakened = new Map<number, number>();
  private foes: DefenseUnit[] = [];
  private evs: TroopVisualEvent[] = [];

  enemies(): readonly DefenseUnit[] {
    return this.foes;
  }

  consumeTroopEvents(): TroopVisualEvent[] {
    const out = this.evs;
    this.evs = [];
    return out;
  }

  sync(sim: DefenseSim, events: DefenseEvent[]): void {
    this.time = sim.time;
    const mine = this.side;
    const list = mine === 'ally' ? sim.troops() : sim.units.filter((u) => u.side === 'enemy' && u.alive && !u.hero && u.kind >= 0);
    this.troops = list.map((u) => {
      const tgt = sim.aimOf(u.target);
      return {
        id: u.id,
        kind: u.kind,
        x: u.x,
        y: u.y,
        hp: u.hp,
        maxHp: u.maxHp,
        born: u.born,
        impact: u.impact,
        actionStart: u.actionStart,
        actionEnd: u.actionEnd,
        aimX: tgt ? tgt.x : u.x + u.facing * 120,
        aimY: tgt ? tgt.y : u.y,
        moving: u.moving,
        facing: u.facing,
        hurtAt: u.hurtAt,
        blockAt: -1e9,
      };
    });
    this.foes = mine === 'ally' ? sim.enemies() : sim.allies();
    this.weakened.clear();
    for (const e of this.foes) if (e.weakenUntil > sim.time) this.weakened.set(e.id, e.weakenUntil);
    const sideOf = (id: number) => sim.unit(id)?.side;
    for (const ev of events) {
      if (ev.type === (mine === 'ally' ? 'summon' : 'foeSummon')) {
        const e = ev as Extract<DefenseEvent, { type: 'summon' | 'foeSummon' }>;
        this.evs.push({ type: 'summon', t: e.t, troopId: e.unit, kind: e.kind, x: e.x, y: e.y });
      } else if (ev.type === 'hit' && ev.kind >= 0 && sideOf(ev.attacker) === mine) {
        const a = sim.unit(ev.attacker);
        this.evs.push({ type: 'impact', t: ev.t, troopId: ev.attacker, kind: ev.kind, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, facing: a?.facing ?? 1, hitPositions: ev.hits });
      } else if (ev.type === 'heal' && sideOf(ev.unit) === mine) this.evs.push({ type: 'heal', t: ev.t, troopId: ev.unit, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, amount: ev.amount });
      else if (ev.type === 'death' && ev.side === mine) {
        const u = sim.unit(ev.unit);
        if (u && !u.hero && u.kind >= 0) this.evs.push({ type: 'dissolve', t: ev.t, troopId: u.id, kind: u.kind, x: ev.x, y: ev.y, facing: u.facing });
      }
    }
  }
}

export class DefenseScene extends Phaser.Scene {
  private sim: DefenseSim | null = null;
  private mode: DefenseMode = 'defense';
  private foeCiv: CivId | null = null;
  private foeArmy: ArmyRenderer | null = null;
  private foeHeroes: SubHeroRenderer | null = null;
  private foeGone = new Set<number>();
  private stage = 1;
  private tile: TileDef | null = null;
  private holdResolved = false;
  private pvp: PvpBattle | null = null;
  /** Ô trang bị đặc biệt trong trận (ô của tướng thống lĩnh bấm được). */
  private itemStrip = new ItemStrip(() => this.useItem());
  /** Đã báo kết quả trận đấu người chơi cho máy chủ. */
  private pvpReported = false;
  private castleLevel = 1;
  private leader: { heroId: HeroId; level: number } | null = null;
  private allies: TeamMemberSpec[] = [];
  private subHeroes!: SubHeroRenderer;
  /** Tướng trấn thủ của địch ở Công thành. */
  private guardHeroes: SubHeroRenderer | null = null;
  private kaelRig: KaelRig | null = null;
  private wkRig: WukongRig | null = null;
  private cloneRigs = new Map<number, WukongRig>();
  private cloneStates = new Map<number, { state: WukongState; since: number }>();
  private shRig: HeroSheetRig | null = null;
  private shRigs = new Map<HeroId, HeroSheetRig>();
  private activeRigHero: HeroId | null = null;
  private ctrlGfx!: Phaser.GameObjects.Graphics;
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private auraRing!: Phaser.GameObjects.Image;
  private moonOverlay!: Phaser.GameObjects.Graphics;
  /** Nền Lãnh Địa Mặt Trăng phủ cả trận khi Chú Cuội mở lãnh địa (giống Đấu trường). */
  private moonBg: Phaser.GameObjects.Image | null = null;
  private moonAlpha = 0;
  private cineDim!: Phaser.GameObjects.Rectangle;
  private cineDimTarget = 0;
  private leafTimer = 0;
  private cmdState: { state: string; since: number } = { state: 'idle', since: 0 };
  private phase: 'deploy' | 'fight' | 'result' = 'deploy';
  /** Người chơi đang trực tiếp điều khiển tướng. Tắt thì tướng tự đánh; ấn khung tướng để bật/tắt. */
  private piloting = false;
  /** Nút "Tướng theo quân" của trận đường thẳng (người chơi tự bật/tắt), dùng lại khi điều khiển tay. */
  private followAuto = true;
  private hud!: DefenseHud;
  private menu!: SummonMenu;
  private availableKinds: number[] = [];
  private fx!: FightFx;
  /** Thức thần của Megumi đứng trên sân (vẽ bằng bộ vẽ của Đấu trường). */
  private shikiR: ShikigamiRenderer | null = null;
  private army!: ArmyRenderer;
  private adapter = new ArmyAdapter();
  private enemyRigs = new Map<number, EnemyRig>();
  private sheetRigs = new Map<number, SheetRig>();
  private bars!: Phaser.GameObjects.Graphics;
  private statusGfx!: Phaser.GameObjects.Graphics;
  private arrowsGfx!: Phaser.GameObjects.Graphics;
  private siegeGfx!: Phaser.GameObjects.Graphics;
  private ramGfx!: Phaser.GameObjects.Graphics;
  private arrows: { t: number; fromX: number; fromY: number; x: number; y: number; enemy?: boolean; fire?: boolean }[] = [];
  private cannonBalls: { t: number; fromX: number; fromY: number; x: number; y: number; radius: number; flightMs: number }[] = [];
  private waterBolts: { t: number; fromX: number; fromY: number; x: number; y: number }[] = [];
  private castleImg!: Phaser.GameObjects.Image;
  private gateRing!: Phaser.GameObjects.Image;
  private enemyCastleImg: Phaser.GameObjects.Image | null = null;
  private bastionImg: Phaser.GameObjects.Image | null = null;
  private ramImgs = new Map<number, Phaser.GameObjects.Image>();
  private enemyGateRing: Phaser.GameObjects.Image | null = null;
  private endedAt = -1;
  private autoStartTimer: Phaser.Time.TimerEvent | null = null;
  private narrow = false;
  private camX = 0;
  private camY = 0;
  private dragFrom: { x: number; y: number; camX: number; moved: boolean; downAt: number } | null = null;
  private manualCamUntil = 0;
  private offBus: (() => void)[] = [];
  /** Công Thành Chiến: phe địch đào vàng, mua quân và giữ nhà chính ở cuối đường. */
  private laneFoe: LaneFoe | null = null;
  private lanePanel: LanePanel | null = null;
  private foeAdapter = new ArmyAdapter('enemy');
  private foeCastleImg: Phaser.GameObjects.Image | null = null;
  private minerSprites = new Map<number, Phaser.GameObjects.Sprite>();

  constructor() {
    super('Defense');
  }

  init(data: DefenseData): void {
    const t = game().troops;
    const tile = data?.tile ? game().territory.tile(data.tile) : undefined;
    const raided = !!tile && game().territory.isRaided(tile.id);
    this.pvp = data?.pvp ?? null;
    this.pvpReported = false;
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
    this.laneFoe = this.mode === 'siege' ? this.siegeLaneFoe() : null;
    this.castleLevel = Math.max(1, game().buildings.highestLevel('townhall'));
    const heroes = game().heroes;
    const active = heroes.activeTeam();
    const lead = active[0];
    this.leader = lead ? { heroId: lead, level: heroes.level(lead) } : null;
    this.allies = active.slice(1).map((id) => ({ heroId: id, level: heroes.level(id) || 1 }));
  }

  preload(): void {
    preloadArmyAssets(this);
    if (!this.textures.exists(DEFENSE_BG)) this.load.image(DEFENSE_BG, 'assets/backgrounds/bg_defense.webp');
    if (!this.textures.exists(CASTLE_GATE)) this.load.image(CASTLE_GATE, 'assets/backgrounds/castle_gate.webp');
    if (this.mode === 'siege') {
      if (!this.textures.exists(SIEGE_BASTION)) this.load.image(SIEGE_BASTION, 'assets/siege/bastion.webp');
      if (!this.textures.exists(SIEGE_RAM)) this.load.image(SIEGE_RAM, 'assets/siege/ram.webp');
    }
    if (this.wideField) {
      if (!this.textures.exists(LANE_BG)) this.load.image(LANE_BG, 'assets/lane/bg_lane.webp');
      if (!this.textures.exists(LANE_CASTLE_ALLY)) this.load.image(LANE_CASTLE_ALLY, 'assets/lane/castle_ally.webp');
    }
    if (this.laneFoe && !this.textures.exists(LANE_CASTLE_FOE)) this.load.image(LANE_CASTLE_FOE, 'assets/lane/castle_foe.webp');
    // Mọi chế độ thủ thành đều có mỏ vàng và thợ mỏ.
    if (!this.textures.exists(LANE_MINE)) this.load.image(LANE_MINE, 'assets/lane/gold_mine.webp');
    if (!this.textures.exists(LANE_MINER)) {
      this.load.spritesheet(LANE_MINER, 'assets/lane/miner.webp', { frameWidth: LANE_ART.miner.cellW, frameHeight: LANE_ART.miner.cellH });
    }
    preloadKaelFrames(
      this,
      allFrames().filter((f) => f.startsWith('t5_') || f.startsWith('dragon_')),
    );
    const squad = [...(this.leader ? [this.leader] : []), ...this.allies];
    for (const m of squad) {
      if (m.heroId === 'kael') {
        const form = formKey(heroTierOf(m.level));
        preloadKaelFrames(this, allFrames().filter((f) => f.startsWith(`${form}_`) || f.startsWith('dragon_')));
      } else if (m.heroId === 'wukong') {
        preloadWukongFrames(this, allWukongFrames(), [heroTierOf(m.level, HEROES.wukong)]);
      } else if (isSheetHero(m.heroId)) {
        const tier = heroTierOf(m.level, HEROES[m.heroId]);
        const tiers = m.heroId === 'diepham' ? [...new Set([tier, 3, 5])] : [...new Set([tier, 3])];
        preloadSheetHero(this, m.heroId, tiers, true);
      }
    }
    preloadSubHeroes(this, this.allies);
    if (squad.some((m) => m.heroId === 'megumi')) preloadShikigami(this);
    else if (this.pvp?.defense.guards.some((g) => g.heroId === 'megumi')) preloadShikigami(this, this.pvp.defense.shikigami);
    if (this.laneFoe?.guards?.length) preloadSubHeroes(this, this.laneFoe.guards);
  }

  /** Lớp tối của Long Thần Nhất Quyền: hiện khi thời gian ngưng, tan khi cú đấm bùng ra. */
  private updateCineDim(sim: DefenseSim, dt: number): void {
    const cast = sim.cmdState?.cast;
    if (sim.time >= sim.cinematicUntil && cast?.kind !== 'godfist') this.cineDimTarget = 0;
    const cur = this.cineDim.alpha;
    const a = cur + (this.cineDimTarget - cur) * Math.min(1, dt / (this.cineDimTarget > cur ? 90 : 160));
    const view = this.cameras.main.worldView;
    this.cineDim
      .setPosition(view.centerX, view.centerY)
      .setSize(view.width * 1.1, view.height * 1.1)
      .setOrigin(0.5)
      .setAlpha(a < 0.01 && this.cineDimTarget === 0 ? 0 : a)
      .setVisible(a > 0.01 || this.cineDimTarget > 0);
  }

  /** Tỉ lệ thân Kael hiện tại (Long Hóa to hơn). */
  private kaelDragonScale(): number {
    return this.sim?.cmdState?.dragon ? SKILL_TUNING.longhoa.scale * 0.85 : 1;
  }

  /** Cross-fade nền sân sang Lãnh Địa Mặt Trăng trong suốt thời gian lãnh địa, kèm lá đa vàng rơi. */
  private updateMoonDomain(sim: DefenseSim, dt: number): void {
    const target = sim.isMoonDomainActive() || sim.isFoeMoonActive() ? 1 : 0;
    if (target === 0 && this.moonAlpha === 0) {
      this.moonOverlay.setAlpha(0);
      return;
    }
    const step = dt / CHUCUOI_TUNING.caydalentrang.fadeMs;
    if (this.moonAlpha < target) this.moonAlpha = Math.min(target, this.moonAlpha + step);
    else if (this.moonAlpha > target) this.moonAlpha = Math.max(target, this.moonAlpha - step);
    if (this.moonAlpha <= 0.005) this.moonAlpha = 0;
    this.moonOverlay.setAlpha(this.moonAlpha * (this.moonBg ? 0.35 : 1));
    if (!this.moonBg && this.textures.exists(HERO_VFX_KEYS.moonDomainBg)) {
      this.moonBg = this.add.image(0, 0, HERO_VFX_KEYS.moonDomainBg).setDepth(-9).setAlpha(0);
    }
    const bg = this.moonBg;
    if (!bg) return;
    if (this.moonAlpha === 0) {
      bg.setAlpha(0).setVisible(false);
      return;
    }
    const view = this.cameras.main.worldView;
    const scale = Math.max((view.width * 1.08) / Math.max(1, bg.width), (view.height * 1.08) / Math.max(1, bg.height));
    bg.setPosition(view.centerX, view.centerY - 10).setScale(scale).setAlpha(this.moonAlpha).setVisible(true);
    if (this.moonAlpha > 0.25 && !this.fx.reduced) {
      this.leafTimer += dt;
      while (this.leafTimer >= 135) {
        this.leafTimer -= 135;
        const lx = view.x + Math.random() * view.width;
        const ly = view.y + 30 + Math.random() * 90;
        this.fx.banyanLeaf(lx, ly, -45 + Math.random() * 90, 210 + Math.random() * 120, 2100);
      }
    }
  }

  /** Pháo đài đang đánh: tên, phe giữ thành, cấp đề xuất và bậc khó. */
  private siegeFort(): { name: string; foe: string; level: number; power: number } {
    if (this.pvp) {
      const level = Math.max(1, ...this.pvp.defense.guards.map((g) => g.level));
      return { name: `Thành của ${this.pvp.name}`, foe: this.pvp.name, level, power: 1 };
    }
    const civ = this.foeCiv;
    if (civ) {
      const f = civSiegeFortress(civ, this.stage);
      return { name: f.name, foe: CIVS[civ].name, level: f.recommendedLevel, power: civSiegeLevel(this.stage) };
    }
    const f = siegeFortress(this.stage);
    return { name: f.name, foe: 'Quân Hắc Ám', level: f.recommendedLevel, power: this.stage };
  }

  private siegeLaneFoe(): LaneFoe {
    if (this.pvp) return pvpLaneFoe(this.pvp.defense);
    const f = this.siegeFort();
    return laneFoeOfSiege(f.level, f.power, this.foeCiv);
  }

  /** Tướng trấn thủ của mặt trận văn minh; cấp theo cấp đề xuất của pháo đài. */
  private foeHeroSpec(): { heroId: HeroId; level: number } {
    const f = civSiegeFortress(this.foeCiv!, this.stage);
    return { heroId: f.heroId, level: f.recommendedLevel };
  }

  create(): void {
    createFightTextures(this);
    this.drawField();
    this.fx = new FightFx(this, 5000, 2);
    this.shikiR = new ShikigamiRenderer(this, this.fx, MEGUMI_TUNING.scale.defense / MEGUMI_TUNING.scale.arena);
    this.bars = this.add.graphics().setDepth(4800);
    this.statusGfx = this.add.graphics().setDepth(4785);
    this.arrowsGfx = this.add.graphics().setDepth(4700);
    this.siegeGfx = this.add.graphics().setDepth(FIELD.laneTop - 8);
    this.ramGfx = this.add.graphics().setDepth(FIELD.laneBottom + 4);
    this.moonOverlay = this.add.graphics().setDepth(-5).setAlpha(0);
    this.moonOverlay.fillStyle(0x0b223d, 0.42).fillRect(-1000, -800, this.fieldMaxX() + 2000, 2200);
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
        onSpeed: (s) => this.sim?.setSpeed(s),
        onAutoSkill: (on) => {
          if (this.piloting) this.sim?.setAutoSkill(on);
        },
        onAutoSummon: () => {},
        onAutoAdvance: (on) => {
          if (on && this.phase === 'deploy') this.scheduleAutoStart();
        },
        onSelectHero: (heroId) => this.selectControlledHero(heroId),
        onJumpCameraRatio: (r) => {
          const targetX = FIELD.gateX + r * (SIEGE_FIELD.enemyGateX - FIELD.gateX);
          this.camX = this.clampCam(targetX);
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
        onLeave: () => this.leave(),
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
      this.laneInfo(),
    );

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
        orders: this.laneFoe ? 'lane' : this.mode === 'endless' ? 'endless' : null,
        follow: !!this.laneFoe && !!this.leader,
        autoFollow: true,
      },
    );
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
      if (!this.dragFrom || !p.isDown) return;
      if (!this.dragFrom.moved && Math.hypot(p.x - this.dragFrom.x, p.y - this.dragFrom.y) > 9) {
        this.dragFrom.moved = true;
      }
      if (!this.dragFrom.moved) return;
      const zoom = this.cameras.main.zoom;
      this.camX = this.clampCam(this.dragFrom.camX - (p.x - this.dragFrom.x) / zoom);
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

    ensureForestSheets(this, DEFENSE_UNITS, () => {});
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => this.cleanup());
    this.resetDeploy();
  }

  private ensureCommanderRig(heroId: HeroId): void {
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

  private selectControlledHero(heroId: HeroId): void {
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
      this.fx.groundRing(sim.commander.x, sim.commander.y + 3, 1.5, this.leaderColor(), 0, 0.9);
      this.manualCamUntil = 0;
    }
  }

  /** Bật hoặc tắt điều khiển Mahoraga. Nắm Mahoraga thì cũng chuyển sang điều khiển tay. */
  private togglePilotShiki(): void {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim) return;
    if (!sim.togglePilotMahoraga()) return;
    sfx.unlock();
    sfx.ui();
    if (sim.pilotingShiki && !this.piloting) this.setPiloting(true);
    this.manualCamUntil = 0;
  }

  /** Bật/tắt chế độ điều khiển tay. Tắt: bỏ lệnh tay, tướng tự dùng chiêu và (trận đường thẳng) tự theo quân. */
  private setPiloting(on: boolean): void {
    this.piloting = on;
    const sim = this.sim;
    if (sim) {
      if (!on) sim.releaseControl();
      sim.setAutoSkill(on ? fightSettings().autoSkill : true);
      if (sim.lane) sim.setCommanderAuto(on ? this.followAuto : true);
    }
    this.hud.setPiloting(on);
  }

  private cycleControlledHero(): void {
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
      this.fx.groundRing(sim.commander.x, sim.commander.y + 3, 1.5, this.leaderColor(), 0, 0.9);
      this.manualCamUntil = 0;
    }
  }

  /** Xử lý chạm trực tiếp lên chiến trường: ấn địch/trụ để khóa mục tiêu, ấn đất để di chuyển. Đổi tướng chỉ qua khung chọn tướng (17/12). */
  private handleFieldTap(wx: number, wy: number): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;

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
        this.fx.groundRing(sim.bastion.x, this.bastionBaseY() + 2, 1.6, 0xff4769, 0, 0.88);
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
    if (wy >= FIELD.laneTop - 85 && wy <= FIELD.laneBottom + 85) {
      sim.commandMoveTo(wx, wy);
      const dest = sim.manualMoveTarget();
      if (dest) {
        sfx.unlock();
        this.fx.groundRing(dest.x, dest.y + 2, 0.95, 0x5ee7ff, 0, 0.85);
      }
    }
  }

  private trySummonKind(kind: number): boolean {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim || !sim.canSummon(kind)) return false;
    if (!sim.hasGold && !game().troops.paySummon(kind)) return false;
    const ok = sim.summon(kind);
    if (ok) this.menu.refreshCosts();
    return ok;
  }

  private tryWarOrder(slot: WarOrderSlot, fromAuto: boolean): boolean {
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

  private scheduleAutoStart(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    if (!this.tile && !this.pvp && fightSettings().autoAdvance && this.phase === 'deploy') {
      this.autoStartTimer = this.time.delayedCall(380, () => {
        if (this.sys.isActive() && this.phase === 'deploy' && fightSettings().autoAdvance) {
          this.startFight();
        }
      });
    }
  }

  /** Dùng trang bị đặc biệt của tướng thống lĩnh (phím V hoặc chạm ô trang bị). */
  private useItem(): void {
    if (this.phase !== 'fight' || !this.sim || this.sim.ended) return;
    const r = this.sim.requestItem();
    if (!r.ok) toast(r.reason, 'error');
    else sfx.ui();
  }

  private cleanup(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    this.scale.off('resize', this.fit, this);
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.itemStrip.destroy();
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

  private resolveHold(victory: boolean): void {
    if (!this.tile || this.holdResolved) return;
    this.holdResolved = true;
    const t = game().territory;
    const name = this.tile.name;
    if (!t.resolveRaid(victory, this.tile.id)) return;
    toast(victory ? `Giữ được ${name}!` : `Đã mất ${name}`, victory ? 'success' : 'error');
  }

  private leave(): void {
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
    bus.emit('ui:leaveArena');
  }

  // ------------------------------------------------------------ camera

  private viewW = WIDE_VIEW_W;

  /** Sân dài kiểu Công Thành: trận Công Thành và Tử Thủ Vô Tận. */
  private get wideField(): boolean {
    return !!this.laneFoe || this.mode === 'endless';
  }

  private fieldMaxX(): number {
    return this.wideField ? LANE_FIELD.width : FIELD.width;
  }

  private clampCam(x: number): number {
    const half = this.viewW / 2;
    const left = this.wideField ? half - 260 : half - 40;
    return Math.min(this.fieldMaxX() + (this.wideField ? 260 : 100) - half, Math.max(left, x));
  }

  private fit(): void {
    const cam = this.cameras.main;
    const W = this.scale.width;
    const H = this.scale.height;
    const narrow = window.innerWidth < 760;
    this.narrow = narrow;
    const viewW = (this.viewW = narrow ? NARROW_VIEW_W : WIDE_VIEW_W);
    const viewH = this.wideField ? LANE_VIEW_H + (narrow ? 100 : 0) : FIELD.laneBottom - FIELD.laneTop + (narrow ? 560 : 460);
    const zoom = Math.min(W / viewW, H / viewH);
    cam.setZoom(zoom);
    const visibleH = H / zoom;
    if (this.wideField) {
      // Đáy khung nhìn sát mép dưới tranh nền để phần còn lại dành cho núi và trời.
      const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
      const groundBottom = laneMid + (768 - LANE_BG_ROAD_MID_Y) * LANE_BG_SCALE + (narrow ? 100 : 6);
      this.camY = groundBottom - visibleH / 2;
    } else {
      this.camY = (FIELD.laneTop + FIELD.laneBottom) / 2 - visibleH * (narrow ? 0.14 : 0.08);
    }
    this.camX = this.clampCam(0);
    cam.centerOn(this.camX, this.camY);
  }

  private followCamera(sim: DefenseSim, dt: number): void {
    if (this.time.now > this.manualCamUntil) {
      const foes = sim.enemies();
      const allies = sim.allies();
      const fighters = this.laneFoe ? foes.filter((e) => e.kind !== MINER_KIND) : foes;
      const enemyFront = fighters.length ? Math.min(...fighters.map((e) => e.x)) : this.laneFoe ? this.fieldW - FIELD.gateX : FIELD.gateX + 400;
      const allyFront = allies.length ? Math.max(...allies.map((a) => a.x)) : FIELD.gateX;
      let target = Math.min(enemyFront, allyFront + 200) - this.viewW * (this.narrow ? 0.2 : 0.15);
      const c = sim.pilotUnit() ?? sim.commander;
      if (c?.alive) {
        const margin = this.viewW / 2 - (this.narrow ? 70 : 110);
        target = Math.min(c.x + margin, Math.max(c.x - margin, target));
      }
      target = this.clampCam(target);
      this.camX += (target - this.camX) * Math.min(1, dt / 400);
    }
    this.cameras.main.centerOn(this.camX, this.camY);
  }

  // ------------------------------------------------------------ sân

  /** Chiều dài sân: công thành dài hơn màn bảo vệ thành. */
  private get fieldW(): number {
    return this.fieldMaxX();
  }

  private laneInfo(): LaneHudInfo | null {
    if (!this.laneFoe) return null;
    const f = this.siegeFort();
    return {
      name: f.name,
      foe: f.foe,
      level: this.laneFoe.level,
      towerFromEdge: this.laneFoe.towerFromEdge,
      timeLimitMs: this.laneFoe.pvp?.timeLimitMs,
      pvp: this.pvp ? { practice: !this.pvp.id, raid: this.pvp.mode === 'raid', gain: this.pvp.gain, loss: this.pvp.loss } : undefined,
    };
  }

  /** Sân công thành: nền dài, hai thành ở hai đầu, mỗi bên một mỏ vàng. */
  private drawLaneField(): void {
    const W = this.fieldW;
    const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
    this.cameras.main.setBackgroundColor(0x2a2116);
    if (this.textures.exists(LANE_BG)) {
      const tex = this.textures.get(LANE_BG);
      tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const src = tex.getSourceImage() as { width: number; height: number };
      const originY = LANE_BG_ROAD_MID_Y / src.height;
      const tileW = src.width * LANE_BG_SCALE;
      // Tranh gốc ở giữa sân, hai bên nối thêm bản lật gương (mép trái là rừng, mép phải là đất hoang nên nối liền).
      this.add.image(W / 2, laneMid, LANE_BG).setOrigin(0.5, originY).setScale(LANE_BG_SCALE).setDepth(-20);
      for (const dir of [-1, 1]) {
        this.add
          .image(W / 2 + dir * tileW, laneMid, LANE_BG)
          .setOrigin(0.5, originY)
          .setScale(LANE_BG_SCALE)
          .setFlipX(true)
          .setDepth(-20);
      }
      const top = laneMid - LANE_BG_ROAD_MID_Y * LANE_BG_SCALE;
      const bottom = laneMid + (src.height - LANE_BG_ROAD_MID_Y) * LANE_BG_SCALE;
      const g = this.add.graphics().setDepth(-19);
      g.fillStyle(0x524729, 1).fillRect(-3000, bottom - 2, W + 6000, 1600);
      g.fillStyle(0x816281, 1).fillRect(-3000, top - 1600, W + 6000, 1602);
    } else {
      this.drawFieldFallback();
    }
    for (const side of this.laneFoe ? (['ally', 'enemy'] as const) : (['ally'] as const)) this.placeMine(side);
    const allyKey = this.textures.exists(LANE_CASTLE_ALLY) ? LANE_CASTLE_ALLY : CASTLE_GATE;
    this.castleImg = this.add.image(FIELD.gateX - 10, FIELD.laneBottom - 30, allyKey).setOrigin(allyKey === CASTLE_GATE ? 0.67 : LANE_GATE_ALLY, 1);
    this.castleImg.setScale(LANE_CASTLE_H / this.castleImg.height).setDepth(FIELD.laneTop - 20);
    const foeX = W - FIELD.gateX + 10;
    if (!this.laneFoe) {
      // Tử Thủ Vô Tận: chỉ có thành ta, quái kéo đến từ cuối đường.
    } else if (this.textures.exists(LANE_CASTLE_FOE)) {
      this.foeCastleImg = this.add.image(foeX, FIELD.laneBottom - 30, LANE_CASTLE_FOE).setOrigin(LANE_GATE_FOE, 1);
    } else {
      this.foeCastleImg = this.add.image(foeX, FIELD.laneBottom - 30, allyKey).setOrigin(LANE_GATE_ALLY, 1).setFlipX(true).setTint(0x9a7ab8);
    }
    if (this.foeCastleImg) this.foeCastleImg.setScale(LANE_CASTLE_H / this.foeCastleImg.height).setDepth(FIELD.laneTop - 20);
    if (this.laneFoe?.tower && this.textures.exists(SIEGE_BASTION)) {
      // Trụ Hộ Thành của phe địch giữa đường, cùng tranh với Công Thành Chiến cũ.
      this.bastionImg = this.add.image(W - (this.laneFoe.towerFromEdge ?? LANE.towerFromEdge), this.bastionBaseY(), SIEGE_BASTION).setOrigin(0.5, 0.96);
      this.bastionImg.setScale(BASTION_H / this.bastionImg.height).setDepth(this.bastionBaseY() - 40);
    }
    this.gateRing = this.add
      .image(FIELD.gateX + 10, laneMid, 'fx-shock')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffd86b)
      .setAlpha(0.18)
      .setScale(0.9, 0.32)
      .setDepth(2);
  }

  private drawField(): void {
    if (this.wideField) {
      this.drawLaneField();
      return;
    }
    if (this.textures.exists(DEFENSE_BG)) this.drawFieldPainting();
    else this.drawFieldFallback();
    this.placeCastle();
    this.placeMine('ally');
  }

  /** Mỏ vàng của một bên, cách mép sân bên đó LANE_FIELD.mineFromEdge. */
  private placeMine(side: 'ally' | 'enemy'): void {
    if (!this.textures.exists(LANE_MINE)) return;
    const me = laneSide(side, this.fieldW);
    const img = this.add.image(me.mineX, FIELD.laneTop + 34, LANE_MINE).setOrigin(0.5, 1 - LANE_ART.mine.groundFromBottom / LANE_ART.mine.h);
    img.setScale(LANE_MINE_H / img.height).setDepth(FIELD.laneTop - 30);
    if (side === 'enemy') img.setFlipX(true).setTint(0xd8c4ff);
  }

  private drawFieldPainting(): void {
    this.cameras.main.setBackgroundColor(0x1b2414);
    const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
    const bg = this.add.image(0, laneMid, DEFENSE_BG).setOrigin(560 / 1584, 545 / 672).setScale(DEFENSE_BG_SCALE).setDepth(-20);
    this.textures.get(DEFENSE_BG).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const bottom = laneMid + (bg.height - 545) * DEFENSE_BG_SCALE;
    const under = this.add.graphics().setDepth(-19);
    under.fillGradientStyle(0x1b2414, 0x1b2414, 0x1b2414, 0x1b2414, 0, 0, 0.9, 0.9);
    under.fillRect(-1200, FIELD.laneBottom + 30, this.fieldMaxX() + 2400, bottom - FIELD.laneBottom - 28);
    under.fillStyle(0x1b2414, 1).fillRect(-1200, bottom, this.fieldMaxX() + 2400, 1400);

    // Công Thành Chiến dài hơn tranh nền: đặt thêm bản lật gương nối liền ở mép phải (mép tranh là rừng tối nên khớp liền mạch).
    if (this.mode === 'siege') {
      const rightEdge = bg.x + bg.displayWidth * (1 - bg.originX);
      this.add
        .image(rightEdge, laneMid, DEFENSE_BG)
        .setOrigin(0, 545 / 672)
        .setScale(DEFENSE_BG_SCALE)
        .setFlipX(true)
        .setDepth(-20);
    }
  }

  private drawFieldFallback(): void {
    const top = FIELD.laneTop - 70;
    const map = this.add.image(FIELD.width / 2, top, 'map').setDepth(-20).setTint(0x56607a);
    map.setScale(Math.max((FIELD.width * 1.5) / map.width, 1));
    map.setOrigin(0.5, 0.8);
    const sky = this.add.graphics().setDepth(-19);
    sky.fillGradientStyle(0x0d1222, 0x0d1222, 0x0d1222, 0x0d1222, 0.8, 0.8, 0.1, 0.1);
    sky.fillRect(-900, -1000, FIELD.width + 1800, top + 1000);

    if (!this.textures.exists('defense-floor')) {
      const W = 1800;
      const Hh = 820;
      const tex = this.textures.createCanvas('defense-floor', W, Hh);
      if (tex) {
        const ctx = tex.getContext();
        const g = ctx.createLinearGradient(0, 0, 0, Hh);
        g.addColorStop(0, 'rgba(42, 66, 30, 0)');
        g.addColorStop(0.11, 'rgba(61, 90, 44, 0.96)');
        g.addColorStop(0.22, '#3d5a2c');
        g.addColorStop(1, '#25381c');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, Hh);
        const road = ctx.createLinearGradient(0, 78, 0, 286);
        road.addColorStop(0, 'rgba(120,96,64,0)');
        road.addColorStop(0.16, 'rgba(120,96,64,0.85)');
        road.addColorStop(0.84, 'rgba(98,76,50,0.85)');
        road.addColorStop(1, 'rgba(98,76,50,0)');
        ctx.fillStyle = road;
        ctx.fillRect(0, 78, W, 208);
        for (let i = 0; i < 1400; i++) {
          const light = Math.random() < 0.5;
          ctx.fillStyle = `rgba(${light ? '220,240,170' : '0,0,0'},${Math.random() * 0.08})`;
          ctx.fillRect(Math.random() * W, Math.random() * Hh, 2 + Math.random() * 7, 1 + Math.random() * 3);
        }
        tex.refresh();
      }
    }
    this.add.image(-100, top - 36, 'defense-floor').setOrigin(0, 0).setDepth(-10);
  }

  private placeCastle(): void {
    if (this.textures.exists(CASTLE_GATE)) {
      this.castleImg = this.add.image(FIELD.gateX - 40, FIELD.laneBottom - 34, CASTLE_GATE).setOrigin(0.67, 1);
      this.castleImg.setScale(360 / this.castleImg.height);
    } else {
      const key = textureFor('townhall', this.castleLevel, activeKingdomCiv());
      const texKey = this.textures.exists(key) ? key : 'townhall';
      this.castleImg = this.add.image(FIELD.castleX, FIELD.laneBottom - 40, texKey).setOrigin(0.5, 1);
      if (this.castleImg.height > 0) this.castleImg.setScale(330 / this.castleImg.height);
    }
    this.castleImg.setDepth(FIELD.laneTop - 20);
    this.gateRing = this.add
      .image(FIELD.gateX + 10, (FIELD.laneTop + FIELD.laneBottom) / 2, 'fx-shock')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffd86b)
      .setAlpha(0.18)
      .setScale(0.9, 0.32)
      .setDepth(2);

    if (this.mode === 'siege') {
      if (this.foeCiv) {
        // Thành địch là Nhà chính bậc cao nhất của nền văn minh đó (cầu thang quay về phía quân ta).
        const key = textureFor('townhall', 25, this.foeCiv);
        const texKey = this.textures.exists(key) ? key : 'townhall';
        this.enemyCastleImg = this.add.image(SIEGE_FIELD.enemyCastleX - 10, FIELD.laneBottom - 20, texKey).setOrigin(0.5, 1);
        if (this.enemyCastleImg.height > 0) this.enemyCastleImg.setScale(360 / this.enemyCastleImg.height);
      } else if (this.textures.exists(CASTLE_GATE)) {
        this.enemyCastleImg = this.add
          .image(SIEGE_FIELD.enemyGateX + 44, FIELD.laneBottom - 34, CASTLE_GATE)
          .setOrigin(0.33, 1)
          .setFlipX(true);
        this.enemyCastleImg.setScale(375 / this.enemyCastleImg.height);
      } else {
        const key = textureFor('townhall', 25, 'longtoc');
        const texKey = this.textures.exists(key) ? key : 'townhall';
        this.enemyCastleImg = this.add
          .image(SIEGE_FIELD.enemyCastleX, FIELD.laneBottom - 40, texKey)
          .setOrigin(0.5, 1)
          .setFlipX(true);
        if (this.enemyCastleImg.height > 0) this.enemyCastleImg.setScale(345 / this.enemyCastleImg.height);
      }
      this.enemyCastleImg.setDepth(FIELD.laneTop - 20);
      if (this.textures.exists(SIEGE_BASTION)) {
        // Trụ Hộ Thành đứng giữa đường: quân phía sau (y nhỏ hơn) bị trụ che, quân phía trước đè lên trụ.
        this.bastionImg = this.add.image(SIEGE_FIELD.bastionX, this.bastionBaseY(), SIEGE_BASTION).setOrigin(0.5, 0.96);
        this.bastionImg.setScale(BASTION_H / this.bastionImg.height).setDepth(this.bastionBaseY() - 40);
      }
      this.tintEnemyCastle(false);
      this.enemyGateRing = this.add
        .image(SIEGE_FIELD.enemyGateX - 10, (FIELD.laneTop + FIELD.laneBottom) / 2, 'fx-shock')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xff3b5c)
        .setAlpha(0.24)
        .setScale(1.0, 0.35)
        .setDepth(2);
    }
  }

  /** Pháo Đài Hắc Ám nhuộm đá tối; thành của nền văn minh giữ màu gốc. Trúng đòn thì loé đỏ. */
  private tintEnemyCastle(hurt: boolean): void {
    const img = this.enemyCastleImg;
    if (!img) return;
    if (hurt) img.setTint(0xffb3c1);
    else if (this.foeCiv) img.clearTint();
    else img.setTint(0x8a7c9c);
  }

  // ------------------------------------------------------------ luồng trận

  private resetDeploy(): void {
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.fx.clear();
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
    const fs = fightSettings();
    this.sim = new DefenseSim({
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
      lane: this.laneFoe ?? undefined,
      economy: true,
      shikigami: game().heroes.shikigami(),
      items: game().equipment.specsFor([...(this.leader ? [this.leader.heroId] : []), ...this.allies.map((a) => a.heroId)]),
    });
    if (this.laneFoe) this.sim.setCommanderAuto(true);
    this.sim.setSpeed(fs.speed);
    this.phase = 'deploy';
    this.hud.setPhase('deploy');
    this.hud.update(this.sim);
    this.castleImg.clearTint();
    this.tintEnemyCastle(false);
    this.scheduleAutoStart();
  }

  private startFight(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    sfx.unlock();
    sfx.ui();
    if (!this.sim || this.sim.ended) this.resetDeploy();
    if (this.sim) {
      this.sim.setSpeed(fightSettings().speed);
      this.sim.setAutoSkill(fightSettings().autoSkill);
    }
    this.phase = 'fight';
    music.play('battle');
    this.hud.setPhase('fight');
    // Vào trận tướng tự đánh; ấn vào khung tướng để bắt đầu điều khiển.
    this.setPiloting(false);
  }

  private onEnd(sim: DefenseSim): void {
    music.duck(3200);
    const r = sim.result!;
    const ctx = game();
    if (this.tile) {
      this.resolveHold(r.outcome === 'victory');
      this.hud.showResult(r, null, ctx.troops.maxPlayableStage);
      this.phase = 'result';
      return;
    }

    if (this.pvp) {
      const won = r.outcome === 'victory';
      this.hud.showResult(r, this.pvp.id ? { label: 'Đang ghi kết quả...', resources: {} } : null, 1);
      this.phase = 'result';
      if (this.pvp.id && !this.pvpReported) {
        this.pvpReported = true;
        if (won) bus.emit('battle:victory', { source: 'pvp' });
        const hud = this.hud;
        void reportResult(this.pvp, won).then((o) => hud.setReward({ label: o.text, resources: o.resources }));
      }
      return;
    }

    if (this.mode === 'siege' && this.foeCiv) {
      const civ = this.foeCiv;
      let summary: DefenseRewardSummary | null = null;
      if (r.outcome === 'victory') {
        bus.emit('battle:victory', { source: 'siege', stage: civSiegeLevel(r.stage) });
        if (ctx.troops.recordCivSiegeClear(civ, r.stage)) {
          const rw = civSiegeReward(r.stage);
          const g = ctx.rewards.grant({ id: civSiegeRewardId(civ, r.stage), source: 'siege', resources: rw.resources, xp: rw.xp, heroXp: rw.heroXp });
          if (g.granted) {
            summary = {
              label: `Thưởng lần đầu chiếm ${civSiegeFortress(civ, r.stage).name}: +${rw.xp} XP, +${rw.heroXp} XP tướng`,
              resources: rw.resources,
              xp: rw.xp,
              heroXp: rw.heroXp,
            };
          }
        } else {
          const rep = civSiegeRepeatReward(r.stage);
          ctx.resources.add(rep.resources);
          ctx.heroes.addXp(rep.heroXp);
          summary = { label: `Chiến lợi phẩm chinh phạt lại: +${rep.heroXp} XP tướng`, resources: rep.resources, heroXp: rep.heroXp };
        }
      }
      this.hud.showResult(r, summary, ctx.troops.maxPlayableCivSiege(civ));
      this.phase = 'result';
      return;
    }

    if (this.mode === 'siege') {
      let summary: DefenseRewardSummary | null = null;
      if (r.outcome === 'victory') {
        bus.emit('battle:victory', { source: 'siege', stage: r.stage });
        if (ctx.troops.recordSiegeClear(r.stage)) {
          const rw = siegeReward(r.stage);
          const g = ctx.rewards.grant({
            id: siegeRewardId(r.stage),
            source: 'siege',
            resources: rw.resources,
            xp: rw.xp,
            heroXp: rw.heroXp,
          });
          if (g.granted) {
            summary = {
              label: `Thưởng phá đảo Pháo Đài ${r.stage}: +${rw.xp} XP, +${rw.heroXp} XP tướng`,
              resources: rw.resources,
              xp: rw.xp,
              heroXp: rw.heroXp,
            };
          }
        } else {
          const rep = siegeRepeatReward(r.stage);
          ctx.resources.add(rep.resources);
          ctx.heroes.addXp(rep.heroXp);
          summary = {
            label: `Chiến lợi phẩm chinh phạt lại: +${rep.heroXp} XP tướng`,
            resources: rep.resources,
            heroXp: rep.heroXp,
          };
        }
      }
      this.hud.showResult(r, summary, Math.min(SIEGE_MAX_STAGE, ctx.troops.maxPlayableSiegeStage));
      this.phase = 'result';
      return;
    }

    if (this.mode === 'endless') {
      let summary: DefenseRewardSummary | null = null;
      let newBest: number | undefined;
      if (r.wavesCleared > 0) {
        bus.emit('battle:victory', { source: 'endless', stage: r.wavesCleared });
        const totalRes: Partial<Resources> = {};
        let totalXp = 0;
        let totalHeroXp = 0;
        const addRes = (src: Partial<Resources>) => {
          for (const k of RESOURCE_TYPES) {
            const v = src[k];
            if (v) totalRes[k] = (totalRes[k] ?? 0) + v;
          }
        };
        const rec = ctx.troops.recordEndlessWave(r.wavesCleared);
        if (rec) {
          newBest = rec.newBest;
          for (let w = rec.prevBest + 1; w <= rec.newBest; w++) {
            const mr = endlessWaveMilestoneReward(w);
            const g = ctx.rewards.grant({
              id: endlessWaveRewardId(w),
              source: 'endless',
              resources: mr.resources,
              xp: mr.xp,
              heroXp: mr.heroXp,
            });
            if (g.granted) {
              addRes(mr.resources);
              totalXp += mr.xp;
              totalHeroXp += mr.heroXp;
            }
          }
        }
        const loot = endlessBattleLoot(r.wavesCleared);
        if (loot) {
          ctx.resources.add(loot.resources);
          ctx.heroes.addXp(loot.heroXp);
          addRes(loot.resources);
          totalHeroXp += loot.heroXp;
        }
        summary = {
          label: newBest
            ? `Thưởng Kỷ Lục Mới (${newBest} đợt) + Chiến lợi phẩm: +${totalXp} XP, +${totalHeroXp} XP tướng`
            : `Chiến lợi phẩm Tử Thủ ${r.wavesCleared} đợt: +${totalHeroXp} XP tướng`,
          resources: totalRes,
          xp: totalXp,
          heroXp: totalHeroXp,
        };
      }
      this.hud.showResult(r, summary, ctx.troops.maxPlayableStage, newBest);
      this.phase = 'result';
      return;
    }

    let summary: DefenseRewardSummary | null = null;
    if (r.outcome === 'victory') {
      bus.emit('battle:victory', { source: 'defense', stage: r.stage });
      if (ctx.troops.recordClear(r.stage)) {
        const rw = defenseReward(r.stage);
        const g = ctx.rewards.grant({ id: `defense:stage:${r.stage}`, source: 'defense', resources: rw.resources, xp: rw.xp, heroXp: rw.heroXp });
        if (g.granted) {
          summary = {
            label: `Thưởng lần đầu qua màn ${r.stage}: +${rw.xp} XP, +${rw.heroXp} XP tướng`,
            resources: rw.resources,
            xp: rw.xp,
            heroXp: rw.heroXp,
          };
        }
      }
    }
    this.hud.showResult(r, summary, ctx.troops.maxPlayableStage);
    this.phase = 'result';
  }

  /**
   * Tự lính trong công thành: giữ 4 thợ mỏ, mua loại lính đang ít nhất mà đủ vàng,
   * đủ 8 lính thì ra lệnh Tấn công, còn 2 lính thì lui về Phòng thủ.
   */
  private tickLaneAutoSummon(sim: DefenseSim): void {
    const n = sim.army('ally').length;
    if (n >= 8 && sim.order !== 'attack') sim.setOrder('attack');
    else if (n <= 2 && sim.order === 'attack') sim.setOrder('defend');
    if (sim.miners('ally').length < 4) {
      if (sim.canHireMiner()) sim.hireMiner();
      return;
    }
    const alive = sim.troops().map((t) => t.kind);
    const kinds = this.availableKinds.filter((k) => sim.canSummon(k));
    if (!kinds.length) return;
    kinds.sort((a, b) => alive.filter((k) => k === a).length - alive.filter((k) => k === b).length);
    this.trySummonKind(kinds[0]);
  }

  private tickAutoSummon(sim: DefenseSim): void {
    const fs = fightSettings();
    if (!fs.autoSummon || this.phase !== 'fight' || sim.ended) return;

    // Khi bật cả Tự chiêu & Tự lính, máy hỗ trợ phát Quân lệnh chiến thuật thông minh (vẫn giữ quỹ dự phòng)
    if (fs.autoSkill && sim.time > 2500) {
      if (sim.castle.hp < sim.castle.maxHp * 0.68 && sim.canOrder(1)) this.tryWarOrder(1, true);
      if (sim.enemies().length >= 4 && sim.canOrder(2)) this.tryWarOrder(2, true);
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
      if (this.endedAt >= 0 && this.time.now - this.endedAt > POST_END_MS) this.onEnd(sim);
    } else {
      sim.setMoveVector(0, 0);
    }
    if (sim.cmdState && sim.cmdState.heroId !== this.activeRigHero) {
      this.ensureCommanderRig(sim.cmdState.heroId);
    }

    // Lãnh Địa Mặt Trăng: cả trận được đưa lên cung trăng (nền trăng + lá đa rơi) như ở Đấu trường
    this.updateMoonDomain(sim, dt);
    this.updateCineDim(sim, dt);

    this.followCamera(sim, dt);
    this.fx.update(sim.time);

    const events = sim.consumeEvents();
    this.handleEvents(sim, events);
    this.adapter.sync(sim, events);
    this.army.update(this.adapter, sim.time);
    if (this.laneFoe && this.foeArmy) {
      this.foeAdapter.sync(sim, events);
      this.foeArmy.update(this.foeAdapter, sim.time);
    }
    this.drawEnemies(sim);
    this.drawSiegeStructures(sim);
    this.drawRams(sim);
    this.drawMiners(sim);
    this.drawCommander(sim);
    this.drawControlIndicators(sim);
    this.subHeroes.update(sim.allyHeroes, sim.consumeAllyEvents(), this.bars, sim.time, true);
    this.guardHeroes?.update(sim.guardHeroes(), sim.consumeGuardEvents(), null, sim.time, false);
    this.drawClones(sim);
    this.shikiR?.update(shikiSource(sim), sim.time);
    this.drawProjectiles(sim);
    this.drawCastle(sim);
    this.hud.update(sim);
    this.itemStrip.update(this.phase === 'deploy' ? [] : sim.itemStatus(), sim.cmdState?.heroId ?? null);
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

  private handleEvents(sim: DefenseSim, events: DefenseEvent[]): void {
    let shikiSrc: ShikiSource | null = null;
    for (const ev of events) {
      switch (ev.type) {
        case 'shiki':
        case 'shikiFx':
        case 'adapt':
        case 'totality':
          shikiSrc ??= shikiSource(sim);
          this.shikiR?.handleEvent(shikiSrc, ev);
          break;
        case 'item':
          playItemCast(this, this.fx, ev, (id) => {
            const u = sim.unit(id);
            return u ? u.y - 110 : null;
          });
          break;
        case 'pilot': {
          const u = sim.unit(ev.unit);
          if (u && ev.on) this.fx.banner(u.x, u.y - 260, 'Điều khiển Mahoraga', 'Q, W, E · F để về Megumi');
          break;
        }
        case 'hit': {
          if (ev.kind === COMMANDER_KIND) {
            this.fx.number(
              ev.x,
              ev.y - 96,
              ev.crit ? `${formatNumber(ev.damage)}!` : formatNumber(ev.damage),
              ev.crit || ev.strike ? 'big' : 'normal',
              ev.crit ? '#ff9a5a' : undefined,
            );
            this.fx.spark(ev.x, ev.y - 52, ev.fromX <= ev.x ? 'R' : 'L', ev.strike ? 1.35 : 0.85, ev.fromX <= ev.x ? 1 : -1);
            if (ev.strike) {
              this.fx.groundRing(ev.x, ev.y + 2, 1.4, this.leaderColor());
              sfx.punch('R', 'cross');
            } else {
              sfx.punch('L', 'jab');
            }
            break;
          }
          const ally = ev.kind === SHIKI_KIND ? sim.unit(ev.attacker)?.side !== 'enemy' : (this.laneFoe ? sim.unit(ev.attacker)?.side === 'ally' : ev.kind >= 0);
          this.fx.number(ev.x, ev.y - (ally ? 96 : 70), formatNumber(ev.damage), ally ? 'normal' : 'enemy');
          if (!ally) this.fx.spark(ev.x, ev.y - 40, 'enemy', 0.6, -1);
          break;
        }
        case 'heroSkill':
          this.playCommanderSkillFx(ev);
          break;
        case 'heroFx':
          this.playCommanderSubFx(ev);
          break;
        case 'commander':
          if (ev.state === 'down') this.fx.groundRing(ev.x, ev.y + 2, 1.2, 0x8a6cc4, 0, 0.7);
          else this.fx.groundRing(ev.x, ev.y + 2, 1.4, this.leaderColor());
          break;
        case 'arrow':
          this.arrows.push({ t: ev.t, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y - 50 });
          break;
        case 'enemyArrow':
          this.arrows.push({ t: ev.t, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y - 52, enemy: true });
          break;
        case 'cannon':
          if (ev.phase === 'fire') {
            this.cannonBalls.push({ t: ev.t, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, radius: ev.radius, flightMs: ev.flightMs });
            sfx.whoosh();
          } else {
            this.fx.groundRing(ev.x, ev.y + 2, 2.2, 0xff3b5c, 0, 0.95);
            this.fx.spark(ev.x, ev.y - 24, 'enemy', 1.6, -1);
            if (ev.damage) this.fx.number(ev.x, ev.y - 105, `-${formatNumber(ev.damage)}`, 'enemy');
            sfx.boom();
            shakeScreen(this, SHAKE_PX.medium, 170);
          }
          break;
        case 'enemyStructure':
          this.fx.number(
            ev.x,
            FIELD.laneTop - (ev.target === 'bastion' ? 120 : 175),
            ev.shielded ? `${formatNumber(ev.damage)} (Khiên)` : ev.ram ? `💥 ${formatNumber(ev.damage)}!` : formatNumber(ev.damage),
            ev.ram ? 'big' : 'normal',
            ev.ram ? '#ffd76a' : ev.shielded ? '#9ad8ff' : '#ff9a8a',
          );
          this.fx.spark(ev.x - 16, ev.y - 55, 'R', ev.ram ? 1.55 : 0.9, 1);
          if (ev.ram) {
            sfx.boom();
            shakeScreen(this, SHAKE_PX.medium, 140);
          }
          break;
        case 'bastionFall':
          this.fx.banner(ev.x, FIELD.laneTop - 95, 'Trụ Hộ Thành Sụp Đổ!');
          this.fx.groundRing(ev.x, ev.y + 4, 3.0, 0xff5a36, 0, 0.95);
          this.fx.goldSmoke(ev.x, ev.y, 1.35);
          sfx.rumble();
          shakeScreen(this, SHAKE_PX.heavy, 260);
          break;
        case 'bossAlert':
          music.play('boss');
          this.fx.banner(ev.x - 80, FIELD.laneTop - 92, `⚠️ ${ev.name} Xuất Kích!`);
          this.fx.groundRing(ev.x, ev.y + 4, 2.6, 0xff3b5c, 0, 0.95);
          sfx.roar();
          shakeScreen(this, SHAKE_PX.medium, 200);
          break;
        case 'warOrder':
          if (ev.kind === 'ram') {
            this.fx.banner(ev.x + 80, ev.y - 110, '🔨 Xe Công Thành Xuất Kích!');
            this.fx.groundRing(ev.x, ev.y + 4, 1.9, 0xffc94a, 0, 0.9);
            sfx.rumble();
          } else if (ev.kind === 'fortify') {
            this.fx.banner(FIELD.gateX + 60, FIELD.laneTop - 95, '🛡️ Gia Cố Thành Trì!');
            this.fx.groundRing(FIELD.gateX, ev.y + 4, 2.5, 0x6ce0ff, 0, 0.92);
            sfx.shield(true);
          } else if (ev.kind === 'volley') {
            this.fx.banner(ev.x, FIELD.laneTop - 95, '🏹 Mưa Hỏa Tiễn!');
            sfx.whoosh();
            const rad = ev.radius ?? 220;
            for (let i = 0; i < 14; i++) {
              const ox = ev.x + ((i / 13) - 0.5) * rad * 1.75;
              const oy = FIELD.laneTop + 18 + ((i * 47) % (FIELD.laneBottom - FIELD.laneTop - 32));
              this.arrows.push({ t: ev.t + (i % 4) * 28, fromX: FIELD.castleX + 30, fromY: FIELD.laneTop - 170, x: ox, y: oy, fire: true });
            }
            this.time.delayedCall(360, () => {
              if (!this.sys.isActive()) return;
              this.fx.groundRing(ev.x, ev.y + 4, 2.8, 0xff6a2b, 0, 0.92);
              sfx.boom();
              shakeScreen(this, SHAKE_PX.light, 150);
            });
          } else if (ev.kind === 'drum') {
            this.fx.banner(ev.x, ev.y - 155, '🎺 Trống Trận Tổng Công!');
            this.fx.groundRing(ev.x, ev.y + 4, 3.0, 0xffd76a, 0, 0.95);
            sfx.roar();
          }
          break;
        case 'castle':
          this.fx.number(FIELD.castleX + 40, FIELD.laneTop - 170, formatNumber(ev.damage), 'enemy');
          break;
        case 'wave':
          sfx.ui();
          break;
        case 'foeCastle':
          this.fx.number(this.fieldW - FIELD.castleX - 40, FIELD.laneTop - 170, formatNumber(ev.damage), 'normal');
          break;
        case 'gold':
          if (ev.side === 'ally') this.fx.number(ev.x, ev.y - 90, `+${Math.round(ev.amount)}`, 'normal', '#ffd86b');
          break;
        case 'order':
          if (ev.side === 'enemy' && ev.order === 'attack') {
            this.fx.banner(Math.min(this.fieldW - 500, Math.max(500, this.camX)), FIELD.laneTop - 150, 'Địch tấn công!');
            sfx.ui();
          }
          break;
        case 'death':
          if (sim.unit(ev.unit)?.shiki) this.shikiR?.markDead(ev.unit);
          else if (ev.side === 'enemy') this.fx.groundRing(ev.x, ev.y + 2, 0.7, 0x8a6cc4, 0, 0.6);
          break;
        default:
          break;
      }
    }
  }

  private playCommanderSkillFx(e: Extract<DefenseEvent, { type: 'heroSkill' }>): void {
    const reduced = this.fx.reduced;
    if (e.heroId === 'kael') {
      if (e.kind === 'ultimate') {
        this.fx.banner(e.x, e.y - 165, 'Thiên Long Phá Giới');
        this.fx.groundRing(e.x, e.y + 2, 2.2, 0xffc94a, 0, 0.9);
        sfx.roar();
      } else if (e.kind === 'godfist') {
        // Tên chiêu hiện ở nhịp Ngưng (godFreeze) cùng bóng rồng, như ở Đấu trường.
        sfx.rumble();
      } else if (e.kind === 'transform') {
        this.fx.banner(e.x, e.y - 175, 'Nguyên Thủy Long Hóa');
        sfx.roar();
      } else if (e.kind === 'rampage') {
        sfx.roar();
        this.fx.groundRing(e.x, e.y + 2, 1.8, 0xff6a3a, 0, 0.85);
      }
      return;
    }

    if (e.heroId === 'wukong') {
      if (e.kind === 'cloud') {
        sfx.whoosh();
        this.fx.goldSmoke(e.x, e.y, 0.85);
      } else if (e.kind === 'spin') {
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.7, 0xffd76a, 0, 0.85);
      } else if (e.kind === 'clone') {
        this.fx.banner(e.x, e.y - 155, 'Phân Thân Thuật');
        this.fx.goldSmoke(e.x, e.y, 1.0);
        sfx.whoosh();
      } else if (e.kind === 'havoc') {
        this.fx.banner(e.x, e.y - 165, 'Đại Náo Thiên Cung');
        this.fx.goldSmoke(e.x, e.y, 1.35);
        sfx.roar();
      }
      return;
    }

    if (e.heroId === 'vanlong') {
      if (e.slot === 1) {
        const c = VANLONG_TUNING.thuylongquyen;
        sfx.whoosh();
        this.fx.groundRing(e.toX, e.toY + 2, 1.4, 0x3fd0c9, 0, 0.8);
        this.fx.sheetBurst(HERO_VFX_KEYS.vanlongVortex, 16, (16 / c.duration) * 1000, e.toX, e.toY + 10, c.radius * 2.5, { ground: true });
      } else if (e.slot === 2) {
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.1, 0xb69cff, 0, 0.85);
      } else if (e.slot === 3) {
        sfx.roar();
        this.fx.banner(e.x, e.y - 150, 'Cửu Thiên Lôi Vũ');
        if (!reduced) this.cameras.main.flash(220, 120, 110, 220);
        shakeScreen(this, SHAKE_PX.medium, 260);
      }
      return;
    }

    if (e.heroId === 'diepham') {
      if (e.kind === 'saint1') {
        this.fx.groundRing(e.x, e.y + 2, 1.3, 0xffc23a, 0, 0.85);
        sfx.whoosh();
      } else if (e.kind === 'saint2') {
        this.fx.banner(e.x, e.y - 175, 'Lục Đạo Thánh Quyền Lâm');
        this.fx.groundRing(e.x, e.y + 2, 1.8, 0xffd76a, 0, 0.9);
        this.fx.goldSmoke(e.x, e.y, 1.0);
        sfx.roar();
      } else if (e.slot === 1) {
        const c = DIEPHAM_TUNING.hanhtubi;
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.1, 0xffc23a, 0, 0.85);
        const midX = (e.x + e.toX) / 2;
        const midY = (e.y + e.toY) / 2;
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamDash, 16, 26, midX, midY - 66, Math.abs(e.toX - e.x) + 140, {
          delay: c.dashStart - 40,
          flipX: e.facing < 0,
        });
      } else if (e.slot === 2) {
        const c = DIEPHAM_TUNING.lucdao;
        const last = c.punchTimes.length - 1;
        c.punchTimes.forEach((at, i) => {
          if (i === last) return;
          this.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, 30, e.x + e.facing * 46, e.y - 66 + (i % 2 ? 8 : -8), e.toX, 88, e.facing, {
            delay: at - 40,
            blend: Phaser.BlendModes.SCREEN,
          });
        });
        const fin = c.punchTimes[last];
        const cx = e.x + e.facing * c.range * 0.55;
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamWheel, 16, 22, cx, e.y - 38, 280, { delay: fin - 120, blend: Phaser.BlendModes.SCREEN });
        this.fx.groundRing(cx, e.y + 2, 2.1, 0xffc23a, fin, 0.9);
        sfx.whoosh();
      } else if (e.kind === 'skill3') {
        const c = DIEPHAM_TUNING.hienhoa;
        this.fx.banner(e.x, e.y - 165, 'Hoang Cổ Thánh Thể');
        sfx.roar();
        this.fx.goldSmoke(e.x, e.y, 1.2);
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamAwaken, 16, 15, e.x - e.facing * 10, e.y + 20, 420, {
          ground: true,
          blend: Phaser.BlendModes.SCREEN,
        });
        this.fx.groundRing(e.x, e.y + 2, 3.0, 0xffd76a, c.burstAt, 0.95);
      }
      return;
    }

    if (e.heroId === 'lubu') {
      if (e.slot === 1) {
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.2, 0xc8322b, 0, 0.85);
        this.fx.trail(e.x, e.y - 64, e.toX + e.facing * 48, e.toY - 64, 'R', 1.45);
      } else if (e.slot === 2) {
        sfx.whoosh();
        this.fx.groundRing(e.x + e.facing * 24, e.y + 2, 1.5, 0xff5a28, LUBU_TUNING.bavuong.slashAt - 80, 0.9);
        this.fx.travelingSheetWave(HERO_VFX_KEYS.lubuCrescent, 15, 22, e.x + e.facing * 54, e.y - 70, e.toX, 240, e.facing, {
          delay: 200,
          blend: Phaser.BlendModes.SCREEN,
        });
      } else if (e.slot === 3) {
        this.fx.banner(e.x, e.y - 165, 'Ma Thần Giáng Thế');
        sfx.roar();
        this.fx.groundRing(e.x, e.y + 2, 1.7, 0xc8322b, 0, 0.95);
        this.fx.sheetBurst(HERO_VFX_KEYS.lubuUltimate, 15, 20, e.toX, e.toY + 12, 350, {
          delay: LUBU_TUNING.mathan.slamAt - 60,
          ground: true,
          blend: Phaser.BlendModes.SCREEN,
        });
        this.time.delayedCall(LUBU_TUNING.mathan.slamAt, () => {
          if (!this.sys.isActive()) return;
          sfx.boom();
          shakeScreen(this, SHAKE_PX.heavy, 150);
        });
      }
      return;
    }

    if (e.heroId === 'chucuoi') {
      if (e.slot === 1) {
        sfx.whoosh();
        this.fx.groundRing(e.x, e.y + 2, 1.15, 0x4fd1c5, 0, 0.85);
        this.fx.trail(e.x, e.y - 62, e.toX + e.facing * 44, e.toY - 62, 'L', 1.35);
      } else if (e.slot === 2) {
        sfx.whoosh();
        this.fx.travelingSheetWave(HERO_VFX_KEYS.chucuoiCrescent, 15, 22, e.x + e.facing * 50, e.y - 68, e.toX, 245, e.facing, {
          delay: 190,
          blend: Phaser.BlendModes.SCREEN,
        });
      } else if (e.slot === 3) {
        this.fx.banner(e.x, e.y - 165, 'Lãnh Địa Mặt Trăng');
        sfx.roar();
        this.fx.groundRing(e.x, e.y + 2, 2.5, 0x4fd1c5, 120, 0.9);
        this.fx.sheetBurst(HERO_VFX_KEYS.chucuoiAscension, 15, 14, e.x, e.y + 22, 400, {
          ground: true,
          blend: Phaser.BlendModes.SCREEN,
        });
      }
    }
  }

  private playCommanderSubFx(e: Extract<DefenseEvent, { type: 'heroFx' }>): void {
    switch (e.fx) {
      case 'shield':
        if (e.on) this.fx.shieldPop(e.x, e.y - 54, 0.92);
        sfx.shield(!!e.on);
        break;
      case 'heal':
        if (e.amount) {
          this.fx.groundRing(e.x, e.y + 2, 1.0, 0x4fd1c5, 0, 0.8);
          this.fx.number(e.x, e.y - 118, `+${formatNumber(e.amount)}`, 'heal');
        }
        break;
      case 'dodge':
        this.fx.number(e.x, e.y - 115, 'Né', 'shield');
        break;
      case 'parry':
        this.fx.parryFlash(e.x + (e.facing ?? 1) * 44, e.y - 68, e.facing ?? 1, 1.1);
        this.fx.number(e.x, e.y - 125, 'Gạt', 'shield');
        sfx.whoosh();
        break;
      case 'transform':
        this.fx.transformBurst(e.x, e.y, 120);
        if (e.on) shakeScreen(this, SHAKE_PX.medium, 150);
        break;
      case 'saint':
        if (e.on && !this.fx.reduced) this.cameras.main.flash(200, 255, 214, 120);
        this.fx.groundRing(e.x, e.y + 2, 2.2, 0xffc23a, 0, 0.9);
        break;
      case 'revive':
        this.fx.banner(e.x, e.y - 150, 'Kim Huyết Bất Diệt');
        this.fx.goldSmoke(e.x, e.y, 1.2);
        this.fx.groundRing(e.x, e.y + 2, 2.4, 0xffd76a, 0, 0.95);
        sfx.roar();
        break;
      case 'bloodline':
        this.fx.banner(e.x, e.y - 150, 'Huyết Mạch Thức Tỉnh');
        this.fx.groundRing(e.x, e.y + 2, 2.4, 0xff3a3a, 0, 0.95);
        sfx.roar();
        break;
      case 'godStill':
        // Tĩnh: chiến trường tối lại và đứng yên, chỉ còn Kael sáng.
        this.cineDimTarget = this.fx.reduced ? 0.45 : 0.7;
        this.fx.groundRing(e.x, e.y + 2, 1.3, 0xffc94a, 0, 0.6);
        break;
      case 'godEyes': {
        const size = KAEL_BASE * this.kaelDragonScale();
        const height = this.kaelRig?.height(this.kaelDragonScale()) ?? 180;
        this.fx.dragonEyes(e.x + (e.facing ?? 1) * 34 * size, e.y - height * 0.9, 16 * size, size / 0.62);
        sfx.rumble();
        shakeScreen(this, SHAKE_PX.medium, 160);
        break;
      }
      case 'godDash': {
        // Lướt: tàn ảnh dọc đường, mặt đất nứt theo.
        const f = e.facing ?? 1;
        const size = KAEL_BASE * this.kaelDragonScale();
        const toX = e.toX ?? e.x;
        const toY = e.toY ?? e.y;
        this.fx.groundCrack(e.x, toX, e.y, toY, this.kaelDragonScale() * 0.6);
        const frame = 'dragon_punch3';
        if (this.textures.exists(texKey(frame))) {
          const m = frameMeta(frame);
          const ox = (m.anchorX ?? m.w / 2) / m.w;
          const oy = (m.anchorY ?? m.h) / m.h;
          const n = this.fx.reduced ? 2 : 4;
          for (let i = 0; i < n; i++) {
            const k = i / n;
            this.fx.ghost(texKey(frame), e.x + (toX - e.x) * k, e.y + (toY - e.y) * k, size * f, size, ox, oy, 0xffc94a, 0.5 - 0.08 * i, 420, CINE_SPIRIT_DEPTH, 40 * i);
          }
        }
        sfx.whoosh();
        break;
      }
      case 'godFreeze': {
        // Ngưng: nắm đấm chạm ngực, im lặng, tên chiêu, bóng rồng nguyên thủy khổng lồ sau lưng.
        const f = e.facing ?? 1;
        const size = KAEL_BASE * this.kaelDragonScale();
        const frame = poseFrame('dragon', 'crossR', 0);
        if (this.textures.exists(texKey(frame))) {
          const m = frameMeta(frame);
          const ox = (m.anchorX ?? m.w / 2) / m.w;
          const oy = (m.anchorY ?? m.h) / m.h;
          const big = size * 2.6;
          this.fx.dragonSpirit(texKey(frame), e.x - f * 70 * size, e.y + 8, big * f, big, ox, oy, f, SKILL_TUNING.longthan.freeze, CINE_SPIRIT_DEPTH);
        }
        const fist = this.kaelRig?.fist();
        if (fist) this.fx.spark(fist.x, fist.y, 'R', 1.2, f);
        this.fx.banner(e.x, e.y + 70, 'Long Thần Nhất Quyền');
        break;
      }
      case 'moonDomain':
        sfx.shield(true);
        shakeScreen(this, SHAKE_PX.light, 140);
        break;
      case 'bolt':
        this.fx.sheetBurst(HERO_VFX_KEYS.vanlongLightning, 16, 32, e.x, e.y + 6, 230, { ground: true });
        sfx.boom();
        break;
      case 'storm':
        this.fx.sheetBurst(HERO_VFX_KEYS.vanlongStorm, 16, 30, e.x, e.y + 8, 240, { ground: true });
        break;
      case 'crater': {
        const size = (DIEPHAM_TUNING.thanhhu.radius * 2) / 0.7;
        this.fx.sheetBurst(HERO_VFX_KEYS.diephamCrater, 16, 20, e.x, e.y - size * 0.24, size, { blend: Phaser.BlendModes.SCREEN, depth: 5 });
        this.fx.groundRing(e.x, e.y + 2, 2.4, 0xffc23a, 0, 0.95);
        sfx.boom();
        shakeScreen(this, SHAKE_PX.heavy, 180);
        break;
      }
      case 'fist': {
        const c = DIEPHAM_TUNING.quyenlam;
        const fromX = (e.toX ?? e.x - 180) - (e.facing ?? 1) * 50;
        const fromY = (e.toY ?? e.y) - 220;
        this.fx.flyingSheetBurst(HERO_VFX_KEYS.diephamFist, 16, 6, 24, fromX, fromY, e.x, e.y + 14, c.radius * 2.0, c.flyMs);
        this.fx.groundRing(e.x, e.y + 2, 1.9, 0xffc23a, c.flyMs, 0.9);
        this.time.delayedCall(c.flyMs, () => {
          if (this.sys.isActive()) sfx.boom();
        });
        break;
      }
      case 'wave':
        this.fx.travelingSheetWave(HERO_VFX_KEYS.diephamWheel, 8, 25, e.x, e.y - 72, e.toX ?? e.x + 260, 115, e.facing ?? 1, {
          blend: Phaser.BlendModes.SCREEN,
        });
        break;
      case 'waterJet':
        this.waterBolts.push({ t: e.t, fromX: e.x + (e.facing ?? 1) * 34, fromY: e.y - 54, x: e.toX ?? e.x + 200, y: (e.toY ?? e.y) - 44 });
        break;
      case 'dragonWave':
        // Bùng: lớp tối tan, sóng quyền xuyên qua hàng quái.
        if (this.cineDimTarget > 0 && !this.fx.reduced) this.cameras.main.flash(200, 255, 250, 235);
        this.cineDimTarget = 0;
        this.fx.fistWave(e.x, e.y - 68, e.facing ?? 1, Math.abs((e.toX ?? e.x + 520) - e.x), e.y, 1.15);
        sfx.ultimate();
        sfx.boom();
        shakeScreen(this, SHAKE_PX.heavy, 220);
        break;
      case 'havocSlam':
        this.fx.groundRing(e.x, e.y + 2, 3.4, 0xffd76a, 0, 0.95);
        if (!this.fx.reduced) this.cameras.main.flash(200, 255, 224, 130);
        sfx.boom();
        shakeScreen(this, SHAKE_PX.heavy, 240);
        break;
    }
  }

  private drawEnemies(sim: DefenseSim): void {
    const t = sim.time;
    const seen = new Set<number>();
    this.bars.clear();
    this.statusGfx.clear();
    for (const u of sim.units) {
      if (u.side !== 'enemy' || u.kind === MINER_KIND) continue;
      const civLook = parseCivLook(u.look);
      if (civLook) {
        // Lính đã có thanh máu đỏ của bộ vẽ quân đoàn; tướng trấn thủ cần thanh máu riêng dưới chân.
        this.drawEnemyStatus(u, t, 'heroId' in civLook ? 72 : 0);
        continue;
      }
      if (u.shiki) {
        this.drawEnemyStatus(u, t, 60);
        continue;
      }
      if (u.kind >= 0) continue;
      seen.add(u.id);
      const acting = t >= u.actionStart && t < u.actionEnd && t >= u.stunnedUntil;
      const spec = u.enemyType ? ENEMY_SHEET[u.enemyType] : null;
      if (spec && SheetRig.available(spec.id)) {
        const old = this.enemyRigs.get(u.id);
        if (old) {
          old.destroy();
          this.enemyRigs.delete(u.id);
        }
        let srig = this.sheetRigs.get(u.id);
        if (!srig) {
          srig = new SheetRig(this, spec.id, spec.heightPx);
          this.sheetRigs.set(u.id, srig);
        }
        srig.update({
          x: u.x,
          y: u.y,
          facing: u.facing,
          time: t + u.id * 137,
          moving: u.moving,
          alive: u.alive,
          attackT: acting ? t - u.actionStart : -1,
          skill: null,
          hurtAge: t - u.hurtAt,
          spawnT: t - u.born,
          deadT: u.alive ? 0 : t - u.deadAt,
          knock: 0,
        });
      } else {
        let rig = this.enemyRigs.get(u.id);
        if (!rig) {
          rig = new EnemyRig(this, ENEMY_BASE);
          this.enemyRigs.set(u.id, rig);
        }
        rig.update({
          look: u.look,
          x: u.x,
          y: u.y,
          facing: u.facing,
          time: t + u.id * 137,
          moving: u.moving,
          punchT: acting ? t - u.actionStart : -1,
          hurt: Math.max(0, 1 - (t - u.hurtAt) / 180),
          knock: 0,
          alive: u.alive,
          deadT: u.alive ? 0 : t - u.deadAt,
        });
      }
      this.drawEnemyStatus(u, t, u.enemyType === 'brute' ? 60 : 40);
    }
    this.drawFoeCiv(sim);
    for (const [id, rig] of this.enemyRigs) {
      if (!seen.has(id)) {
        rig.destroy();
        this.enemyRigs.delete(id);
      }
    }
    for (const [id, rig] of this.sheetRigs) {
      if (!seen.has(id)) {
        rig.destroy();
        this.sheetRigs.delete(id);
      }
    }
  }

  private drawClones(sim: DefenseSim): void {
    if (!this.leader || this.leader.heroId !== 'wukong') {
      if (this.cloneRigs.size) {
        this.cloneRigs.forEach((r) => r.destroy());
        this.cloneRigs.clear();
        this.cloneStates.clear();
      }
      return;
    }
    const t = sim.time;
    const tier = heroTierOf(this.leader.level, HEROES.wukong);
    const seen = new Set<number>();
    for (const cl of sim.clones) {
      seen.add(cl.id);
      let rig = this.cloneRigs.get(cl.id);
      if (!rig) {
        rig = new WukongRig(this);
        this.cloneRigs.set(cl.id, rig);
      }
      const acting = t >= cl.actionStart && t < cl.actionEnd;
      const state: WukongState = acting ? 'staff' : cl.moving ? 'run' : 'idle';
      const prev = this.cloneStates.get(cl.id);
      if (!prev || prev.state !== state || (acting && prev.since !== cl.actionStart)) {
        this.cloneStates.set(cl.id, { state, since: acting ? cl.actionStart : t });
      }
      const st = this.cloneStates.get(cl.id)!;
      const lifeLeft = cl.expireAt - t;
      const fade = lifeLeft < 400 ? Math.max(0.15, lifeLeft / 400) : 1;
      rig.update({
        frame: wukongFrameFor(state, t - st.since),
        tier,
        x: cl.x,
        y: cl.y,
        facing: cl.facing,
        scale: WUKONG_SCALE * 0.94,
        alpha: WUKONG_TUNING.clone.alpha * fade,
        tint: WUKONG_TUNING.clone.tint,
        hurt: 0,
        time: t,
        depthY: cl.y,
      });
      rig.setVisible(true);
    }
    for (const [id, rig] of this.cloneRigs) {
      if (!seen.has(id)) {
        rig.destroy();
        this.cloneRigs.delete(id);
        this.cloneStates.delete(id);
      }
    }
  }

  private leaderColor(): number {
    if (this.leader?.heroId === 'vanlong') return 0x3fd0c9;
    const civ = this.leader ? HEROES[this.leader.heroId].civ : 'longtoc';
    return parseInt(CIVS[civ].color.slice(1), 16);
  }

  private mapKaelKind(kind?: CommanderSkillKind): HeroActionKind {
    if (kind === 'combo' || kind === 'ultimate' || kind === 'transform' || kind === 'upper' || kind === 'rampage' || kind === 'godfist') return kind;
    return 'basic';
  }

  private mapWukongState(kind: CommanderSkillKind | undefined, acting: boolean, moving: boolean): WukongState {
    if (kind === 'cloud' || kind === 'spin' || kind === 'clone' || kind === 'havoc') return kind;
    if (acting) return 'staff';
    return moving ? 'run' : 'idle';
  }

  private mapSheetAnim(kind: CommanderSkillKind | undefined, acting: boolean, moving: boolean): SheetHeroAnim {
    if (kind === 'channel') return 'skill3';
    if (kind === 'skill1' || kind === 'skill2' || kind === 'skill3' || kind === 'saint1' || kind === 'saint2' || kind === 'saint3') return kind;
    if (acting) return 'basic';
    return moving ? 'run' : 'idle';
  }

  /** Tướng thống lĩnh: hình đúng bậc & biến hình, hoạt ảnh kỹ năng đầy đủ, hào quang và thanh máu/năng lượng. */
  private drawCommander(sim: DefenseSim): void {
    const c = sim.commander;
    const st = sim.cmdState;
    const lead = this.leader;
    if (!c || !st || !lead) return;
    const t = sim.time;
    const cast = st.cast;
    const acting = c.alive && (!!cast || (t >= c.actionStart && t < c.actionEnd));
    const fadeOut = c.alive ? 1 : Math.max(0, 1 - (t - c.deadAt) / 700);
    const hurtAge = t - c.hurtAt;
    let depthY = c.y;
    // Kael Long Hóa to gấp rưỡi: luôn vẽ trên quái đứng sát (cả lúc đứng yên) và tầm xét nở theo thân rồng,
    // để rồng không lúc bị quái đè lúc đè quái như ở màn Vượt ải.
    const dragonLead = lead.heroId === 'kael' && !!st.dragon;
    const lift = dragonLead ? 170 * SKILL_TUNING.longhoa.scale * 0.85 : 160;
    if (acting || dragonLead) for (const e of sim.enemies()) if (Math.abs(e.x - c.x) < lift) depthY = Math.max(depthY, e.y + 0.5);
    if (cast?.kind === 'godfist' && (this.cineDimTarget > 0 || this.cineDim.alpha > 0.02)) depthY = CINE_HERO_DEPTH;
    let top: number;

    if (this.kaelRig && lead.heroId === 'kael') {
      const hand = c.swings % 2 ? 'L' : 'R';
      const actionKind = cast ? this.mapKaelKind(cast.kind) : 'basic';
      const elapsed = cast ? t - cast.start : t - c.actionStart;
      const pose = acting ? actionPose(actionKind, elapsed, hand) : restPose();
      const dragonScale = st.dragon ? SKILL_TUNING.longhoa.scale * 0.85 : 1;
      this.kaelRig.update({
        depthY,
        form: st.dragon ? 'dragon' : formKey(heroTierOf(lead.level)),
        pose,
        x: c.x,
        y: c.y,
        facing: c.facing,
        scale: dragonScale,
        time: t,
        moving: c.moving && !cast,
        hurt: hurtAge < 120 ? 0.4 * (1 - hurtAge / 120) : 0,
        alpha: fadeOut,
      });
      this.kaelRig.setVisible(fadeOut > 0);
      top = this.kaelRig.height(dragonScale);
    } else if (this.wkRig && lead.heroId === 'wukong') {
      const state = this.mapWukongState(cast?.kind, acting, c.moving);
      const startRef = cast ? cast.start : acting ? c.actionStart : t;
      if (this.cmdState.state !== state || (acting && this.cmdState.since !== startRef)) {
        this.cmdState = { state, since: startRef };
      }
      const elapsed = t - this.cmdState.since;
      const lift = cast?.cloud ? cloudFlight(cast.cloud, elapsed).lift : 0;
      this.wkRig.update({
        frame: wukongFrameFor(state, elapsed, cast?.cloud),
        tier: heroTierOf(lead.level, HEROES.wukong),
        x: c.x,
        y: c.y - lift,
        facing: c.facing,
        scale: WUKONG_SCALE,
        alpha: fadeOut,
        hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
        time: t,
        depthY,
      });
      this.wkRig.setVisible(fadeOut > 0);
      top = this.wkRig.height(WUKONG_SCALE) + lift;
    } else if (this.shRig && isSheetHero(lead.heroId)) {
      const anim = this.mapSheetAnim(cast?.kind, acting, c.moving);
      const startRef = cast ? cast.start : acting ? c.actionStart : t;
      if (this.cmdState.state !== anim || (acting && this.cmdState.since !== startRef)) {
        this.cmdState = { state: anim, since: startRef };
      }
      const elapsed = t - this.cmdState.since;
      const dur = cast ? cast.end - cast.start : Math.max(240, c.actionEnd - c.actionStart);
      const sc = triSheetScale(lead.heroId, 'defense', lead.level, st.saint);
      const lift = triSkillHero(lead.heroId)?.lift?.(anim, elapsed, c.swings) ?? 0;

      this.shRig.update({
        tier: heroTierOf(lead.level, HEROES[lead.heroId]),
        anim,
        elapsedMs: cast?.kind === 'channel' ? MEGUMI_CHANNEL_POSE : elapsed,
        durationMs: cast?.kind === 'channel' ? 1 : dur,
        x: c.x,
        y: c.y,
        facing: c.facing,
        scale: sc,
        lift,
        alpha: fadeOut,
        hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
        shield: st.shield,
        saint: st.saint,
        comboStep: (c.swings - 1 + 3) % 3,
        time: t,
        depthY,
      });
      this.shRig.setVisible(fadeOut > 0);
      top = this.shRig.height(sc) + lift;
    } else return;

    const color = this.leaderColor();
    const ringW = this.auraRing.width || 1;
    this.auraRing
      .setPosition(c.x, c.y + 4)
      .setTint(color)
      .setScale((COMMANDER.auraRadius * 2) / ringW, (COMMANDER.auraRadius * 0.7) / ringW)
      .setAlpha(c.alive && this.phase !== 'result' ? 0.1 + 0.04 * Math.sin(t / 260) : 0);
    if (c.alive) {
      const bw = 66;
      const bx = c.x - bw / 2;
      const by = c.y - top - 16;
      this.bars.fillStyle(0x100d18, 0.85).fillRoundedRect(bx - 1, by - 1, bw + 2, 10, 2);
      this.bars.fillStyle(0x4be37a, 1).fillRoundedRect(bx, by, bw * Math.max(0, c.hp / c.maxHp), 5, 2);
      if (st.shield > 0) this.bars.fillStyle(0x7fd8ff, 0.95).fillRect(bx, by - 2, Math.min(bw, (bw * st.shield) / c.maxHp), 2);
      this.bars.fillStyle(0xffc94a, 1).fillRect(bx, by + 6, (bw * st.energy) / SKILL_TUNING.energy.max, 2);
    }
  }

  /** Vòng sáng dưới chân tướng đang điều khiển, vòng gợi ý tướng đồng minh có thể ấn chọn, điểm đến di chuyển & tâm khóa mục tiêu. */
  private drawControlIndicators(sim: DefenseSim): void {
    const g = this.ctrlGfx;
    g.clear();
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 220);

    // Vòng mảnh dưới chân các Phó tướng còn sống báo hiệu có thể ấn chọn
    for (const sub of sim.allyHeroes) {
      if (!sub.alive) continue;
      g.lineStyle(1.6, 0x7ef4e6, 0.28 + 0.14 * pulse);
      g.strokeEllipse(sub.x, sub.y + 4, 52, 16);
    }

    // Vòng vàng nổi bật dưới chân tướng đang trực tiếp cầm lái
    const c = sim.commander;
    if (c?.alive) {
      const col = this.leaderColor();
      g.fillStyle(col, 0.12 + 0.06 * pulse).fillEllipse(c.x, c.y + 4, 68, 22);
      g.lineStyle(2.6, 0xffe38a, 0.78 + 0.2 * pulse).strokeEllipse(c.x, c.y + 4, 68, 22);

      const dest = sim.manualMoveTarget();
      const mover = sim.pilotUnit() ?? c;
      if (dest && this.phase === 'fight') {
        g.lineStyle(1.8, 0x6ce8ff, 0.48).lineBetween(mover.x, mover.y + 3, dest.x, dest.y + 3);
        g.lineStyle(2.4, 0x6ce8ff, 0.85).strokeEllipse(dest.x, dest.y + 3, 40 + 8 * pulse, 13 + 3 * pulse);
        g.fillStyle(0xbff6ff, 0.8).fillCircle(dest.x, dest.y + 3, 3.5);
      }
    }

    const focusId = sim.focusedTargetId();
    if (focusId !== null && this.phase === 'fight') {
      let fx = 0;
      let fy = 0;
      let rw = 62;
      if (focusId === BASTION_TARGET && sim.bastion?.alive) {
        fx = sim.bastion.x;
        fy = this.bastionBaseY() + 4;
        rw = 96;
      } else if (focusId === ENEMY_CASTLE_TARGET && this.laneFoe) {
        fx = this.fieldW - FIELD.gateX;
        fy = (FIELD.laneTop + FIELD.laneBottom) / 2 + 8;
        rw = 120;
      } else if (focusId === ENEMY_CASTLE_TARGET && sim.enemyCastle) {
        fx = sim.enemyCastle.gateX;
        fy = (FIELD.laneTop + FIELD.laneBottom) / 2 + 8;
        rw = 110;
      } else {
        const foe = sim.unit(focusId);
        if (foe?.alive) {
          fx = foe.x;
          fy = foe.y + 4;
        }
      }
      if (fx > 0) {
        g.lineStyle(2.5, 0xff4769, 0.75 + 0.22 * pulse).strokeEllipse(fx, fy, rw + 6 * pulse, (rw * 0.32) + 2 * pulse);
      }
    }
  }

  /** Thanh máu dưới chân và vòng trạng thái (choáng, cháy, chậm) của quân địch. */
  private drawEnemyStatus(u: DefenseUnit, t: number, bw: number): void {
    if (!u.alive) return;
    if (bw > 0) {
      const bx = u.x - bw / 2;
      const by = u.y + 6;
      this.bars.fillStyle(0x100d18, 0.82).fillRoundedRect(bx - 1, by - 1, bw + 2, 6, 2);
      this.bars.fillStyle(0xe0566a, 1).fillRoundedRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 4, 1.5);
    }
    if (t < u.stunnedUntil) {
      this.statusGfx.lineStyle(2, 0xffe066, 0.85).strokeEllipse(u.x, u.y - (u.enemyType === 'brute' ? 140 : 95), 34, 11);
    }
    if (t < u.burnUntil) {
      this.statusGfx.lineStyle(2, 0xff5a28, 0.75).strokeEllipse(u.x, u.y + 2, 42, 14);
    } else if (t < u.slowedUntil) {
      this.statusGfx.lineStyle(2, 0x4fd1c5, 0.7).strokeEllipse(u.x, u.y + 2, 42, 14);
    }
  }

  /** Lính và tướng trấn thủ của nền văn minh bị công thành: vẽ bằng sprite lính và bộ dựng tướng sẵn có. */
  private drawFoeCiv(sim: DefenseSim): void {
    if (!this.foeArmy || !this.foeHeroes) return;
    const t = sim.time;
    const troops: TroopView[] = [];
    const events: TroopVisualEvent[] = [];
    const heroes: AllyHeroUnit[] = [];
    const heroSpec = this.foeHeroSpec();
    for (const u of sim.units) {
      if (u.side !== 'enemy') continue;
      const look = parseCivLook(u.look);
      if (!look) continue;
      const acting = t >= u.actionStart && t < u.actionEnd && t >= u.stunnedUntil;
      const target = u.target ? sim.aimOf(u.target) : undefined;
      if ('heroId' in look) {
        if (!u.alive && t - u.deadAt > 700) continue;
        heroes.push({
          id: u.id,
          heroId: look.heroId,
          level: heroSpec.level,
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
          actionKind: acting ? (u.swings % 3 === 2 ? 'assist' : 'basic') : null,
          actionStart: u.actionStart,
          actionEnd: u.actionEnd,
          impact: u.impact,
          nextAttack: u.next,
          nextAssist: 0,
          targetId: u.target,
          hurtAt: u.hurtAt,
          deadAt: u.deadAt,
          swings: u.swings,
        });
        continue;
      }
      if (!u.alive) {
        if (!this.foeGone.has(u.id)) {
          this.foeGone.add(u.id);
          events.push({ type: 'dissolve', t, troopId: u.id, kind: look.troopKind, x: u.x, y: u.y, facing: u.facing });
        }
        continue;
      }
      troops.push({
        id: u.id,
        kind: look.troopKind,
        x: u.x,
        y: u.y,
        hp: u.hp,
        maxHp: u.maxHp,
        born: u.born,
        impact: acting ? u.impact : 0,
        actionStart: acting ? u.actionStart : -1e9,
        actionEnd: acting ? u.actionEnd : 0,
        aimX: target?.x ?? u.x + u.facing * 120,
        aimY: target?.y ?? u.y,
        moving: u.moving,
        facing: u.facing,
        hurtAt: u.hurtAt,
        blockAt: -1e9,
      });
    }
    this.foeArmy.update(
      {
        time: t,
        troops,
        enemies: () => sim.allies(),
        weakened: new Map(),
        consumeTroopEvents: () => events,
      },
      t,
    );
    this.foeHeroes.update(heroes, [], null, t, false);
  }

  /** Xe Công Thành bằng tranh: nhún khi lăn bánh, giật tới khi húc, loé đỏ khi trúng đòn. */
  private drawRamSprites(rams: readonly DefenseUnit[], t: number): void {
    const seen = new Set<number>();
    for (const r of rams) {
      seen.add(r.id);
      let img = this.ramImgs.get(r.id);
      if (!img) {
        img = this.add.image(r.x, r.y, SIEGE_RAM).setOrigin(0.5, 0.9);
        img.setScale(RAM_W / img.width);
        this.ramImgs.set(r.id, img);
      }
      const acting = t >= r.actionStart && t < r.actionEnd;
      const swing = acting ? Math.sin(((t - r.actionStart) / Math.max(1, r.actionEnd - r.actionStart)) * Math.PI) : 0;
      const bob = r.moving ? Math.abs(Math.sin(t / 110)) * 3 : 0;
      img
        .setPosition(r.x + swing * 16, r.y - bob)
        .setDepth(r.y)
        .setTint(t - r.hurtAt < 140 ? 0xff9a8a : 0xffffff);
      const bw = 78;
      const bx = r.x - bw / 2;
      const by = r.y - img.displayHeight * 0.9 - 12;
      this.bars.fillStyle(0x0d0a08, 0.86).fillRoundedRect(bx - 1.5, by - 1.5, bw + 3, 8, 2);
      this.bars.fillStyle(0xffb84a, 1).fillRoundedRect(bx, by, bw * Math.max(0, r.hp / r.maxHp), 5, 1.5);
    }
    for (const [id, img] of this.ramImgs) {
      if (!seen.has(id)) {
        img.destroy();
        this.ramImgs.delete(id);
      }
    }
  }

  private bastionBaseY(): number {
    return (FIELD.laneTop + FIELD.laneBottom) / 2 + 40;
  }

  private drawSiegeStructures(sim: DefenseSim): void {
    const g = this.siegeGfx;
    g.clear();
    if (this.mode !== 'siege') return;
    const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
    const b = sim.bastion;
    const ec = sim.enemyCastle;
    // Tia khiên nối từ trụ về cổng thành địch (Pháo Đài cũ hoặc nhà chính cuối đường).
    const shieldX = ec ? ec.gateX : this.laneFoe ? this.fieldW - FIELD.gateX : null;

    const img = this.bastionImg;
    if (b && img) {
      const hurt = sim.time - b.hurtAt < 140;
      if (b.alive) {
        img.setCrop().setTint(hurt ? 0xff9a9a : 0xffffff).setAlpha(1);
        const cx = img.x + (BASTION_CRYSTAL.x - img.originX) * img.displayWidth;
        const cy = img.y + (BASTION_CRYSTAL.y - img.originY) * img.displayHeight;
        const pulse = 0.5 + 0.3 * Math.sin(sim.time / 210);
        g.fillStyle(0xff355e, pulse * 0.45).fillCircle(cx, cy, 22);
        if (shieldX !== null) {
          g.lineStyle(5, 0xff3b6b, 0.3 + 0.14 * Math.sin(sim.time / 180));
          g.lineBetween(cx, cy, shieldX + 10, FIELD.laneTop - 60);
        }
        const bw = 96;
        const hpx = img.x - bw / 2;
        const hpy = img.y - img.displayHeight * img.originY - 14;
        this.bars.fillStyle(0x0f0a14, 0.88).fillRoundedRect(hpx - 1.5, hpy - 1.5, bw + 3, 9, 3);
        this.bars.fillStyle(0xff4769, 1).fillRoundedRect(hpx, hpy, bw * Math.max(0, b.hp / b.maxHp), 6, 2);
      } else {
        // Trụ sập: chỉ còn chân tháp phủ tối.
        const keep = img.height * 0.3;
        img.setCrop(0, img.height - keep, img.width, keep).setTint(0x5e5466);
      }
      return;
    }

    if (b) {
      const bx = b.x;
      const baseY = FIELD.laneBottom - 16;
      if (b.alive) {
        const hurt = sim.time - b.hurtAt < 140;
        // Đế đá & thân Trụ Hộ Thành Hắc Thạch
        g.fillStyle(0x0b070e, 0.55).fillEllipse(bx, baseY + 6, 118, 34);
        g.fillStyle(hurt ? 0xa3495d : 0x2c1f33, 1).fillRoundedRect(bx - 38, baseY - 168, 76, 168, 8);
        g.lineStyle(3, 0x6b3a52, 0.95).strokeRoundedRect(bx - 38, baseY - 168, 76, 168, 8);
        // Mái tháp gai & lõi tinh thể huyết nguyệt
        g.fillStyle(0x1a1121, 1).fillTriangle(bx - 48, baseY - 164, bx + 48, baseY - 164, bx, baseY - 222);
        const pulse = 0.72 + 0.25 * Math.sin(sim.time / 210);
        g.fillStyle(0xff355e, pulse).fillCircle(bx, baseY - 122, 16);
        g.fillStyle(0xffb8c9, 0.95).fillCircle(bx, baseY - 122, 7);

        // Tia Khiên Hộ Thành nối từ Trụ về Pháo Đài Chính
        if (ec) {
          g.lineStyle(5, 0xff3b6b, 0.36 + 0.16 * Math.sin(sim.time / 180));
          g.lineBetween(bx + 18, baseY - 122, ec.gateX + 10, baseY - 165);
          g.lineStyle(3, 0xff85a3, 0.45);
          g.strokeEllipse(ec.gateX + 16, laneMid - 20, 120, 220);
        }

        // Thanh máu trên đỉnh Trụ Hộ Thành
        const bw = 96;
        const hpx = bx - bw / 2;
        const hpy = baseY - 238;
        this.bars.fillStyle(0x0f0a14, 0.88).fillRoundedRect(hpx - 1.5, hpy - 1.5, bw + 3, 9, 3);
        this.bars.fillStyle(0xff4769, 1).fillRoundedRect(hpx, hpy, bw * Math.max(0, b.hp / b.maxHp), 6, 2);
      } else {
        // Phế tích Trụ Hộ Thành đã sập
        g.fillStyle(0x140d18, 0.6).fillEllipse(bx, baseY + 4, 108, 28);
        g.fillStyle(0x2a1f2d, 1).fillRoundedRect(bx - 36, baseY - 34, 72, 34, 6);
        g.fillStyle(0x3a2a3d, 1).fillTriangle(bx - 28, baseY - 34, bx + 12, baseY - 34, bx - 8, baseY - 56);
      }
    }
  }

  /** Vẽ Thiết Giáp Công Thành Xa (Xe Công Thành) đang lăn bánh tiến đánh Trụ & Pháo Đài Địch. */
  private drawRams(sim: DefenseSim): void {
    const g = this.ramGfx;
    g.clear();
    const rams = sim.rams();
    const t = sim.time;
    if (this.textures.exists(SIEGE_RAM)) {
      this.drawRamSprites(rams, t);
      return;
    }
    if (!rams.length) return;

    for (const r of rams) {
      const acting = t >= r.actionStart && t < r.actionEnd;
      const swingP = acting ? Math.sin(((t - r.actionStart) / Math.max(1, r.actionEnd - r.actionStart)) * Math.PI) : 0;
      const thrust = swingP * 22;
      const hurt = t - r.hurtAt < 140;
      const x = r.x;
      const y = r.y;

      // Bóng đổ dưới gầm xe
      g.fillStyle(0x090806, 0.52).fillEllipse(x, y + 6, 134, 34);

      // Trục đồng & đầu trùy công thành húc về phía trước
      g.fillStyle(0x52361e, 1).fillRect(x - 48 + thrust * 0.5, y - 40, 102, 14);
      g.fillStyle(0xf0b84a, 1).fillRoundedRect(x + 42 + thrust, y - 45, 28, 24, 5);
      g.fillStyle(0xfff0b8, 0.95).fillTriangle(x + 68 + thrust, y - 44, x + 68 + thrust, y - 22, x + 86 + thrust, y - 33);

      // Khung gỗ bọc giáp sắt nghiêng chống tên
      g.fillStyle(hurt ? 0xb55d4c : 0x4a2e18, 1).fillRoundedRect(x - 54, y - 68, 102, 46, 8);
      g.fillStyle(hurt ? 0xd98068 : 0x2d3545, 1).fillTriangle(x - 58, y - 64, x + 52, y - 64, x - 3, y - 96);
      g.lineStyle(3, 0xd8a248, 0.95).strokeRoundedRect(x - 54, y - 68, 102, 46, 8);
      g.lineStyle(2.5, 0xd8a248, 0.9).strokeTriangle(x - 58, y - 64, x + 52, y - 64, x - 3, y - 96);

      // 2 bánh xe bọc sắt phía trước nhìn ngang
      const ang = (x * 0.045) % (Math.PI * 2);
      for (const wx of [x - 32, x + 26]) {
        const wy = y - 8;
        g.fillStyle(0x2a1b10, 1).fillCircle(wx, wy, 15);
        g.lineStyle(3, 0xc49545, 1).strokeCircle(wx, wy, 15);
        g.lineStyle(2, 0x9c7230, 0.9);
        g.lineBetween(wx - Math.cos(ang) * 13, wy - Math.sin(ang) * 13, wx + Math.cos(ang) * 13, wy + Math.sin(ang) * 13);
        g.lineBetween(wx + Math.sin(ang) * 13, wy - Math.cos(ang) * 13, wx - Math.sin(ang) * 13, wy + Math.cos(ang) * 13);
      }

      // Thanh máu cam-vàng của Xe Công Thành
      const bw = 78;
      const bx = x - bw / 2;
      const by = y - 110;
      this.bars.fillStyle(0x0d0a08, 0.86).fillRoundedRect(bx - 1.5, by - 1.5, bw + 3, 8, 2);
      this.bars.fillStyle(0xffb84a, 1).fillRoundedRect(bx, by, bw * Math.max(0, r.hp / r.maxHp), 5, 1.5);
    }
  }

  private drawProjectiles(sim: DefenseSim): void {
    const g = this.arrowsGfx;
    g.clear();
    const t = sim.time;
    this.arrows = this.arrows.filter((a) => t - a.t < (a.fire ? 360 : ARROW_FLIGHT_MS));
    for (const a of this.arrows) {
      if (t < a.t) continue;
      const dur = a.fire ? 360 : ARROW_FLIGHT_MS;
      const arc = a.fire ? 135 : 60;
      const p = Math.max(0, Math.min(1, (t - a.t) / dur));
      const x = a.fromX + (a.x - a.fromX) * p;
      const y = a.fromY + (a.y - a.fromY) * p - Math.sin(p * Math.PI) * arc;
      const ang = Math.atan2(a.y - a.fromY - Math.cos(p * Math.PI) * arc * Math.PI, a.x - a.fromX);
      const col = a.enemy ? 0xff4d79 : a.fire ? 0xff7b29 : 0xfff1c4;
      const tipCol = a.enemy ? 0xffa3be : a.fire ? 0xffe47a : 0xffd86b;
      g.lineStyle(a.fire ? 3.5 : 3, col, 0.95);
      g.lineBetween(x - Math.cos(ang) * 17, y - Math.sin(ang) * 17, x, y);
      g.fillStyle(tipCol, 1).fillCircle(x, y, a.fire ? 3.8 : 2.6);
    }

    // Đạn Đại Pháo Hắc Hỏa bay cầu vồng từ Pháo Đài Địch kèm vòng cảnh báo vùng nổ trên mặt đất
    this.cannonBalls = this.cannonBalls.filter((c) => t - c.t < c.flightMs);
    for (const c of this.cannonBalls) {
      const p = Math.max(0, Math.min(1, (t - c.t) / c.flightMs));
      // Vòng đỏ cảnh báo điểm rơi
      g.lineStyle(2.5, 0xff355e, 0.3 + 0.5 * p).strokeEllipse(c.x, c.y + 4, c.radius * 1.5, c.radius * 0.55);
      const x = c.fromX + (c.x - c.fromX) * p;
      const y = c.fromY + (c.y - c.fromY) * p - Math.sin(p * Math.PI) * 155;
      g.fillStyle(0xff2e5f, 0.45).fillCircle(x + 8, y - 4, 15);
      g.fillStyle(0x28091a, 1).fillCircle(x, y, 10.5);
      g.lineStyle(2.5, 0xff6b8b, 0.95).strokeCircle(x, y, 10.5);
      g.fillStyle(0xffc266, 0.95).fillCircle(x - 2, y - 2, 4);
    }

    // Đạn thủy tức tầm xa của Vân Long
    this.waterBolts = this.waterBolts.filter((b) => t - b.t < WATER_BOLT_MS);
    for (const b of this.waterBolts) {
      const p = Math.max(0, Math.min(1, (t - b.t) / WATER_BOLT_MS));
      const x = b.fromX + (b.x - b.fromX) * p;
      const y = b.fromY + (b.y - b.fromY) * p - Math.sin(p * Math.PI) * 18;
      const ang = Math.atan2(b.y - b.fromY, b.x - b.fromX);
      g.lineStyle(5, 0x3fd0c9, 0.85);
      g.lineBetween(x - Math.cos(ang) * 24, y - Math.sin(ang) * 24, x, y);
      g.fillStyle(0xc8fffb, 0.95).fillCircle(x, y, 5);
    }
  }

  /** Thợ mỏ hai bên: đi tới mỏ, đào, vác vàng về (khung vẽ 4×4: đứng, đi, đào, vác). */
  private drawMiners(sim: DefenseSim): void {
    const t = sim.time;
    const seen = new Set<number>();
    const has = this.textures.exists(LANE_MINER);
    for (const u of sim.units) {
      if (u.kind !== MINER_KIND) continue;
      const fade = u.alive ? 1 : Math.max(0, 1 - (t - u.deadAt) / 600);
      if (fade <= 0) continue;
      seen.add(u.id);
      if (!has) continue;
      let sp = this.minerSprites.get(u.id);
      if (!sp) {
        sp = this.add.sprite(u.x, u.y, LANE_MINER, 0).setOrigin(LANE_ART.miner.anchorX / LANE_ART.miner.cellW, LANE_ART.miner.anchorY / LANE_ART.miner.cellH);
        sp.setScale(LANE_MINER_SCALE);
        if (u.side === 'enemy') sp.setTint(0xc8a6ff);
        this.minerSprites.set(u.id, sp);
      }
      const job = u.job?.state;
      const row = !u.alive ? 0 : job === 'mining' ? 2 : job === 'toBase' ? 3 : u.moving ? 1 : 0;
      const fps = row === 2 ? 5 : row === 0 ? 4 : 8;
      const frame = row * 4 + (Math.floor((t + u.id * 211) / (1000 / fps)) % 4);
      sp.setFrame(frame).setPosition(u.x, u.y).setFlipX(u.facing < 0).setDepth(u.y).setAlpha(fade);
      const hurt = t - u.hurtAt;
      if (u.alive && hurt >= 0 && hurt < 140) sp.setTintFill(0xffffff);
      else if (u.side === 'enemy') sp.setTint(0xc8a6ff);
      else sp.clearTint();
      if (u.alive && u.hp < u.maxHp) {
        const bw = 30;
        this.bars.fillStyle(0x100d18, 0.82).fillRoundedRect(u.x - bw / 2 - 1, u.y + 5, bw + 2, 5, 2);
        this.bars.fillStyle(u.side === 'ally' ? 0x69e3a2 : 0xe0566a, 1).fillRoundedRect(u.x - bw / 2, u.y + 6, bw * Math.max(0, u.hp / u.maxHp), 3, 1.5);
      }
    }
    for (const [id, sp] of this.minerSprites) {
      if (!seen.has(id)) {
        sp.destroy();
        this.minerSprites.delete(id);
      }
    }
  }

  private drawCastle(sim: DefenseSim): void {
    const age = sim.time - sim.castle.hurtAt;
    if (age >= 0 && age < 160) this.castleImg.setTint(0xff9a8a);
    else if (sim.isFortified()) this.castleImg.setTint(0xb5f0ff);
    else this.castleImg.clearTint();
    const fc = sim.foeCastle;
    if (fc && this.foeCastleImg) {
      const fage = sim.time - fc.hurtAt;
      if (fc.hp <= 0) {
        // nhà chính địch sụp: chìm và tối dần
        this.foeCastleImg.setTint(0x6a5a5a).setAlpha(Math.max(0.35, this.foeCastleImg.alpha - 0.01)).setAngle(-3);
      } else if (fage >= 0 && fage < 160) this.foeCastleImg.setTint(0xff9a8a);
      else if (this.textures.exists(LANE_CASTLE_FOE)) this.foeCastleImg.clearTint();
    }
    const pulse = 0.14 + 0.06 * Math.sin(sim.time / 300);
    this.gateRing
      .setTint(sim.isFortified() ? 0x5ee7ff : sim.isWarDrumActive() ? 0xff9d3b : 0xffd86b)
      .setAlpha(this.phase === 'fight' ? (sim.isFortified() || sim.isWarDrumActive() ? pulse + 0.16 : pulse) : 0.1);

    if (this.enemyCastleImg && sim.enemyCastle) {
      const eAge = sim.time - sim.enemyCastle.hurtAt;
      this.tintEnemyCastle(eAge >= 0 && eAge < 150);
      this.enemyGateRing?.setAlpha(this.phase === 'fight' ? 0.22 + 0.08 * Math.sin(sim.time / 240) : 0.12);
    }
  }
}

/** Thức thần của DefenseSim theo dạng bộ vẽ thức thần của Đấu trường cần (phe ta là 'hero', vòng chân tím; phe địch vòng đỏ). */
function shikiView(u: DefenseUnit): ShikiUnitLike {
  const b = u.shiki!;
  return {
    id: u.id,
    shiki: b.id,
    ownerId: b.ownerId,
    team: u.side === 'ally' ? 'hero' : 'enemy',
    x: u.x,
    y: u.y,
    facing: u.facing,
    alive: u.alive,
    moving: u.moving,
    moveSince: b.moveSince,
    hurtAt: u.hurtAt,
    empowerUntil: b.empowerUntil,
    action: b.action,
  };
}

function shikiSource(sim: DefenseSim): ShikiSource {
  const units = sim.units.filter((u) => !!u.shiki).map(shikiView);
  return {
    units,
    unit: (id) => units.find((v) => v.id === id),
    pilotUnit: () => {
      const p = sim.pilotUnit();
      return p ? (units.find((v) => v.id === p.id) ?? null) : null;
    },
    adaptLevel: (v) => {
      const u = sim.unit(v.id);
      return u ? sim.adaptLevel(u) : 0;
    },
  };
}
