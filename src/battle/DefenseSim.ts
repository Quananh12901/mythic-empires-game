import { TROOP_DEFS, troopDef, troopStats } from '../config/army';
import { BlessingState } from './defense/blessings';
import { BLESSING_TUNING, type BlessingId } from '../config/blessings';
import { enemyBuffFor, type EnemyBuff } from '../config/enemyBuff';
import { DIEPHAM_TUNING } from '../config/diepham';
import { isBloodFull } from '../config/kael';
import { hasSkill, heroStats, SKILL_TUNING, type HeroId } from '../config/heroes';
import type { CivId } from '../config/civilizations';
import { triSkillHero } from '../config/triSkillHeroes';
import { MAHORAGA_SKILLS, MEGUMI_CHANNEL, MEGUMI_HOLD, MEGUMI_SKILLS, SHIKIGAMI_IDS, type ShikigamiId } from '../config/megumi';
import {
  activeIds,
  adaptReduction,
  canSummonShiki,
  slotStatus,
  storedHpFrac,
  type ShikiRoster,
  type ShikiStatus,
} from '../systems/shikigami';
import { formMods } from '../config/allyKit';
import { soloFromLead, soloToLead } from '../config/soloTraits';
import { fieldHeroStats } from './defense/heroField';
import { computeTeamSynergy, type TeamMemberSpec, type TeamSynergySummary } from '../config/teamSynergy';
import type { AllyHeroUnit, AllyVisualEvent } from './BattleSim';
import {
  castleStats,
  COMMANDER,
  DEFENSE_MAX_TROOPS,
  DEFENSE_SUMMON_COOLDOWN_MS,
  DEFENSE_WAVES,
  ENEMY_TYPES,
  enemyFortressStats,
  FIELD,
  FIRST_WAVE_AT_MS,
  SIEGE_FIELD,
  SIEGE_RAM_KIND,
  TROOP_FIELD,
  WAR_ORDER_TUNING,
  type DefenseMode,
  type EnemyType,
  type WarOrderSlot,
} from '../config/defense';
import { MINER_KIND, LANE, LANE_FIELD, laneFoeCastle, laneTroopCost, type LaneFoe, type LaneFoeUnit, type LaneOrder } from '../config/lane';
import { DEFENSE_ECONOMY, WAR_ORDER_GOLD, type BattleEconomy } from '../config/battleGold';
import { mend } from '../config/counters';
import { FORT, FORT_FIELD, fortFoeBuff, type EngineType, type FortAim, type FortBuild, type FortRoute, type FortType } from '../config/fort';
import { ItemSquad, type ItemHolder, type ItemStatus, type ItemUnitLike } from '../systems/itemSquad';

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
import {
  DEF_STEP_MS,
  DEF_MAX_FRAME_MS,
  DEAD_KEEP_MS,
  BASTION_TARGET,
  ENEMY_CASTLE_TARGET,
  type DefenseSide,
  type DefenseClone,
  type CommanderState,
  type DefenseUnit,
  type GuardFoe,
  type DefenseResult,
  type DefenseEvent,
  type DefenseConfig,
  mulberry32,
  LANE_MID,
  SIEGE_WALL_GAP,
  type SquadRosterSlot,
} from './defense/types';
import * as wukongDef from './heroes/wukong/defense';
import * as megumiDef from './heroes/megumi/defense';
import * as shikiDef from './heroes/megumi/defenseShiki';
import * as guards from './defense/guards';
import * as subCmd from './defense/subCommanders';
import * as laneMode from './defense/lane';
import * as siegeMode from './defense/siege';
import * as waveMode from './defense/waves';
import * as cmd from './defense/commander';
import * as combat from './defense/combat';
import * as fortMode from './defense/fort';
import * as outpostMode from './defense/outposts';
import { makeOutposts, OUTPOST, type Outpost } from '../config/outposts';
import { defenseKitOf } from './heroes/defenseKit';
import type { Body } from './smoothView';
export {
  DEF_STEP_MS,
  DEF_MAX_FRAME_MS,
  CASTLE_TARGET,
  BASTION_TARGET,
  ENEMY_CASTLE_TARGET,
  FOE_CASTLE_TARGET,
  SHIKI_KIND,
  type MinerJob,
  type DefenseSide,
  type CommanderSkillKind,
  type CommanderSkillCast,
  type DefenseClone,
  type CommanderState,
  type DefenseUnit,
  type ShikiBrain,
  type GuardState,
  type DefenseResult,
  type DefenseHeroFxKind,
  type DefenseEvent,
  type DefenseConfig,
  type SquadRosterSlot,
} from './defense/types';

export class DefenseSim {
  readonly mode: DefenseMode;
  /** Bề ngang và dải đi được của sân. Đánh làng (AssaultSim) đặt lại theo sân riêng của nó. */
  fieldWidth: number;
  readonly stage: number;
  /** Độ khó dùng cho chỉ số Công Thành (bằng `stage`, trừ mặt trận văn minh). */
  readonly power: number;
  readonly foeCiv: CivId | null;
  skinSeq = 0;
  /** Tổng số đợt của trận. */
  readonly totalWaves: number;
  readonly units: DefenseUnit[] = [];
  /** Trang bị đặc biệt của đội: tướng thống lĩnh bấm để dùng, Phó tướng tự dùng. */
  readonly itemSquad: ItemSquad;
  readonly clones: DefenseClone[] = [];
  /** Phân thân của Ngộ Không phe địch. Để riêng nên không tính là quân ta còn trên sân. */
  readonly foeClones: DefenseClone[] = [];
  readonly allyHeroes: (AllyHeroUnit & { reviveAt: number })[] = [];
  guardQueue: AllyVisualEvent[] = [];
  /** Chú Cuội trấn thủ đưa trận lên Lãnh Địa Mặt Trăng tới mốc này (đấu người chơi). */
  foeMoonUntil = 0;
  foeMoonTickAt = 0;
  readonly squadOrder: TeamMemberSpec[] = [];
  readonly synergy: TeamSynergySummary;
  allyQueue: AllyVisualEvent[] = [];
  heroBank = new Map<HeroId, { state: CommanderState; savedAt: number }>();
  /** Điều khiển trực tiếp tướng đang cầm lái: vector phím/joystick, điểm chạm đất, giữ vị trí né đòn và mục tiêu khóa. */
  moveVec = { x: 0, y: 0 };
  moveOrder: { x: number; y: number } | null = null;
  holdUntil = 0;
  /** Chỗ người chơi tự kéo tướng tới (Thủ thành): tướng ở lại đó, không tự chạy về cổng. */
  manualAnchorX: number | null = null;
  focusTargetId: number | null = null;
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
  /** Hồi chiêu 3 Quân Lệnh Chiến Thuật (R / T / Y) và thời hạn hiệu lực Gia Cố Thành / Trống Trận. */
  readonly orderCooldowns: [number, number, number] = [0, 0, 0];
  fortifyUntil = 0;
  warDrumUntil = 0;
  time = 0;
  speed = 1;
  autoSkill = false;
  /** Phó tướng tự tung chiêu và tự hóa rồng. Tắt thì chỉ đánh thường. */
  autoSub = true;
  /** Megumi giữ thành (chỉ có tác dụng khi tướng thống lĩnh đang là Megumi). */
  megumiHold = false;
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

  rand: () => number;
  /** Bộ ngẫu nhiên riêng cho đòn chí mạng/gạt đòn của tướng để không đổi vị trí sinh quái/gọi lính. */
  heroRand: () => number;
  seq = 0;
  tokenSeq = 0;
  acc = 0;
  /** Dương Tiễn dừng thời gian: tới mốc này chỉ tướng thống lĩnh còn cử động (giống Đấu trường). */
  cinematicUntil = 0;
  events: DefenseEvent[] = [];
  scheduled: { t: number; token: number; fn: () => void }[] = [];
  /** power: quái tinh anh gộp từ nhiều con (đợt đông), máu và đánh nhân lên. */
  spawnQueue: { t: number; type: EnemyType; wave: number; spawnX?: number; power?: number; route?: FortRoute }[] = [];
  nextWaveAt = FIRST_WAVE_AT_MS;
  waveCleared = 0;
  /** Đợt sinh ra của từng con quái (mã đơn vị → đợt), để tính đợt nào đã bị dọn sạch dù các đợt sau đã kéo tới. */
  enemyWaveOf = new Map<number, number>();
  arrow: ReturnType<typeof castleStats>;

  // ---- chế độ công thành ----
  /** Cấu hình phe địch khi là trận công thành, null với màn bảo vệ thành. */
  readonly lane: LaneFoe | null;
  /** Bề ngang sân (công thành dài hơn bảo vệ thành). */
  /** Vàng trong trận của phe ta và phe địch. */
  gold = 0;
  foeGold = 0;
  /** Quân ta đã vào sát nhà chính địch ở lần máy địch suy nghĩ gần nhất. */
  foeThreat = false;
  goldMined = 0;
  /** Điểm tranh chấp giữa sân (Công thành và Đấu người chơi có công sự). Rỗng thì trận dùng mỏ vàng. */
  outposts: Outpost[] = [];
  militiaSeq = 0;
  foeMilitiaSeq = 0;
  /** Vàng nhận từ quái gục (Bảo vệ thành). */
  goldFromKills = 0;
  /** Mỏ vàng của Bảo vệ thành (null ở Công thành và khi trận không có mỏ). */
  readonly economy: BattleEconomy | null = null;
  order: LaneOrder = 'defend';
  foeOrder: LaneOrder = 'defend';
  /** Mốc đứng khi Giữ vị trí. */
  holdX = 0;
  foeHoldX = 0;
  /** Nhà chính phe địch (null với màn bảo vệ thành). */
  readonly foeCastle: { hp: number; maxHp: number; def: number; hurtAt: number; nextArrow: number } | null = null;
  foeArrow: ReturnType<typeof castleStats> | null = null;
  foeThinkAt = 0;
  foeSummonAt = 0;
  foeSaveFor: LaneFoeUnit | null = null;
  /** Hướng bấm di chuyển tướng thống lĩnh (-1..1 mỗi trục); 0,0 là đứng tại chỗ và tự đánh kẻ địch sát bên. */
  moveX = 0;
  moveY = 0;
  /** Chỗ tướng đứng giữ khi thả tay: đánh kẻ địch quanh đây rồi quay về. */
  anchorX = FIELD.gateX + 120;
  anchorY = LANE_MID;
  /** Tướng tự đi theo quân (không cần bấm). Bấm di chuyển thì vẫn điều khiển tay. */
  commanderAuto = false;

  /**
   * Mức tăng sức quái của trận này. Thủ thành và Công thành theo cấp tướng thống lĩnh (người mới nhận ít hơn),
   * Pháo Đài là chế độ cuối game nên nhận đủ.
   */
  enemyBuff: EnemyBuff;
  /** Ân Điển của trận; null khi chế độ này không có. */
  readonly blessings: BlessingState | null;

  // ---- sân ba ngả có công sự (config/fort.ts) ----
  /** Trận dùng luật công sự. Tắt thì mọi thứ như cũ. */
  readonly fort: boolean;
  /** Dải đi được của sân. */
  laneTop: number;
  laneBottom: number;
  readonly forts: FortBuild[] = [];
  fortSeq = 0;
  /** Chỗ đứng của mỗi đơn vị ở nhịp trước, để tường biết ai vừa vượt qua. */
  readonly fortPrevX = new Map<number, number>();
  fortBuildAt = 0;
  engineAt = 0;
  /** Ngả quân ta đang đi; null là chia đều ba ngả. */
  route: FortRoute | null = null;
  routeSeq = 0;

  constructor(readonly cfg: DefenseConfig) {
    this.fort = !!cfg.fort;
    this.laneTop = this.fort ? FORT_FIELD.laneTop : FIELD.laneTop;
    this.laneBottom = this.fort ? FORT_FIELD.laneBottom : FIELD.laneBottom;
    this.itemSquad = new ItemSquad(cfg.items ?? [], 0);
    this.mode = cfg.mode ?? 'defense';
    // Sân có công sự: sức địch theo màn, không theo cấp tướng thống lĩnh.
    this.enemyBuff = this.fort ? fortFoeBuff(cfg.lane ? null : Math.max(1, Math.floor(cfg.stage))) : enemyBuffFor(this.mode === 'defense' ? (cfg.commander?.level ?? 1) : null);
    this.fieldWidth = this.mode === 'siege' ? SIEGE_FIELD.width : cfg.lane ? LANE_FIELD.width : FIELD.width;
    this.stage = Math.max(1, Math.floor(cfg.stage));
    this.foeCiv = this.mode === 'siege' ? (cfg.foeCiv ?? null) : null;
    this.power = this.mode === 'siege' ? Math.max(1, Math.floor(cfg.siegeLevel ?? this.stage)) : this.stage;
    this.totalWaves = this.mode === 'siege' ? 0 : Math.max(1, Math.floor(cfg.waves ?? DEFENSE_WAVES));
    const seed = cfg.seed ?? 11;
    this.rand = mulberry32(seed);
    this.heroRand = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    this.autoSkill = !!cfg.autoSkill;
    this.blessings = cfg.blessings && this.mode !== 'siege' && !cfg.lane ? new BlessingState(seed) : null;
    this.megumiHold = !!cfg.megumiHold;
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
      this.commander = cmd.addCommander(this, cfg.commander.heroId, cfg.commander.level, syn);
      this.cmdState = cmd.makeCommanderState(cfg.commander.heroId, cfg.commander.level, initEnergy, unlockAll);
      this.heroBank.set(cfg.commander.heroId, { state: this.cmdState, savedAt: 0 });
      for (const m of this.squadOrder.slice(1)) {
        if (!this.heroBank.has(m.heroId)) {
          this.heroBank.set(m.heroId, { state: cmd.makeCommanderState(m.heroId, m.level, initEnergy, unlockAll), savedAt: 0 });
        }
      }
      subCmd.spawnSubCommanders(this, cfg.allies ?? [], syn);
    }
    this.lane = cfg.lane ?? null;
    if (this.lane) {
      this.nextWaveAt = Infinity;
      this.castle.nextArrow = 0;
      this.foeArrow = laneFoeCastle(this.lane.level);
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
      if (this.fort) {
        // Có khí tài phá thành nên hai nhà chính và trụ dày hơn sân cũ.
        this.castle.hp = this.castle.maxHp = Math.round(this.castle.maxHp * FORT.siegeCastleHp);
        for (const c of [this.foeCastle, this.bastion]) if (c) c.hp = c.maxHp = Math.round(c.maxHp * FORT.siegeCastleHp * FORT.structHp);
      }
      if (this.fort) this.outposts = makeOutposts(this.lane.level);
      this.gold = this.foeGold = this.outposts.length ? OUTPOST.startGold : LANE.startGold;
      this.holdX = FIELD.gateX + LANE.defendRallyPx;
      this.foeHoldX = this.fieldWidth - FIELD.gateX - LANE.defendRallyPx;
      this.foeThinkAt = LANE.foeThinkMs;
      for (let i = 0; i < (this.outposts.length ? 0 : LANE.startMiners); i++) {
        laneMode.addMiner(this, 'ally');
        laneMode.addMiner(this, 'enemy');
      }
      guards.spawnGuards(this, this.lane.guards ?? []);
    } else if (cfg.economy && this.mode !== 'siege') {
      this.economy = DEFENSE_ECONOMY;
      this.gold = this.economy.startGold;
      for (let i = 0; i < this.economy.startMiners; i++) laneMode.addMiner(this, 'ally');
    }
    if (cfg.fort) {
      if (!this.lane) this.nextWaveAt = FORT.firstWaveMs;
      fortMode.setupFort(this, cfg.fort);
    }
  }


  // ------------------------------------------------------------ công sự và khí tài (giao diện gọi vào đây)

  fortAt(cell: number, side: DefenseSide = 'ally'): FortBuild | undefined {
    return this.forts.find((b) => b.cell === cell && b.side === side);
  }

  buildBlock(type: FortType, cell?: number): string | null {
    return fortMode.buildBlock(this, type, cell);
  }

  buildFort(type: FortType, cell: number, aim?: FortAim): boolean {
    return fortMode.buildFort(this, type, cell, aim);
  }

  upgradeFort(id: number): boolean {
    return fortMode.upgradeFort(this, id);
  }

  repairFort(id: number): boolean {
    return fortMode.repairFort(this, id);
  }

  removeFort(id: number): boolean {
    return fortMode.removeFort(this, id);
  }

  aimFort(id: number, aim: FortAim): boolean {
    return fortMode.aimFort(this, id, aim);
  }

  fortCosts(b: FortBuild): { upgrade: number; repair: number } {
    return { upgrade: fortMode.upgradeCost(b), repair: fortMode.repairCost(this, b) };
  }

  engineBlock(type: EngineType): string | null {
    return fortMode.engineBlock(this, type);
  }

  callEngine(type: EngineType): boolean {
    return fortMode.callEngine(this, type);
  }

  setRoute(route: FortRoute | null): void {
    if (this.fort) fortMode.setRoute(this, route);
  }

  /** Đòn đánh Trụ Hộ Thành hoặc nhà chính địch. */
  hitStructure(targetId: number, raw: number, attacker?: DefenseUnit): number {
    return siegeMode.damageEnemyStructure(this, targetId, raw, attacker);
  }

  /** Trận có vàng trong trận (Công thành, hoặc Bảo vệ thành có mỏ). */
  get hasGold(): boolean {
    return !!this.lane || !!this.economy;
  }

  /** Số thợ mỏ tối đa của phe ta. */
  get maxMiners(): number {
    if (this.outposts.length) return 0;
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
        aimX: g.foe?.x,
        aimY: g.foe?.y,
        hurtAt: u.hurtAt,
        deadAt: u.deadAt,
        swings: u.swings,
        dragon: g.dragon,
        giantOf: g.giantOf,
        giantFrom: g.giantFrom,
        giantUntil: g.giantUntil,
        giantOffAt: g.giantOffAt,
        eaten: g.eaten,
        blood: g.blood,
        solo: g.solo,
        wardHp: u.wardHp,
        wardUntil: u.wardUntil,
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

  /** Công trình của ngôi làng (chỉ có ở màn làng): không tính là lính khi tìm người để hồi máu. */
  isBuilding(_u: { id: number }): boolean {
    return false;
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

  maxUnitX(): number {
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
            combat.damageUnit(this, e, dmg);
            e.burnUntil = Math.max(e.burnUntil, this.time + cfg.burnMs);
            e.burnTickAt = this.time + 1000;
            e.burnDmg = Math.max(1, Math.round(dmg * 0.2));
          }
        }
        if (this.mode === 'siege') {
          if (this.bastion?.alive && Math.abs(this.bastion.x - bestX) <= cfg.radius + 30) {
            siegeMode.damageEnemyStructure(this, BASTION_TARGET, dmg * 0.75);
          } else if (this.enemyCastle && Math.abs(this.enemyCastle.gateX - bestX) <= cfg.radius + 45) {
            siegeMode.damageEnemyStructure(this, ENEMY_CASTLE_TARGET, dmg * 0.75);
          }
        }
      });
      return true;
    }

    const cfg = WAR_ORDER_TUNING.drum;
    this.orderCooldowns[2] = this.time + cfg.orderCooldownMs;
    this.warDrumUntil = this.time + cfg.durationMs;
    for (const a of this.allies()) {
      if (a.struct) continue;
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
    return this.units.filter((u) => u.side === side && u.alive && !u.hero && !u.guard && u.kind !== MINER_KIND && !u.shiki && !u.struct);
  }

  enemies(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'enemy' && u.alive);
  }

  /** Báo ai sắp chọn mục tiêu. Trận đánh làng dùng để biết công trình nào ở gần người đó; các trận khác bỏ qua. */
  lookFrom(_who: { x: number; y: number }): void {}

  /** Chỗ đứng của mục tiêu một đơn vị đang nhắm, kể cả khi đó là Phó tướng. */
  aimOf(target: number): { x: number; y: number } | undefined {
    return combat.subByTarget(this, target) ?? this.unit(target);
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

  setAutoSub(on: boolean): void {
    this.autoSub = on;
  }

  setAutoSkill(on: boolean): void {
    this.autoSkill = on;
  }

  setMegumiHold(on: boolean): void {
    this.megumiHold = on;
  }

  /** Megumi đang giữ thành: bật kiểu đánh này, Megumi là tướng thống lĩnh và còn sống. */
  megumiHolding(): boolean {
    return this.megumiHold && this.cmdState?.heroId === 'megumi' && !!this.commander?.alive;
  }

  /** Chỗ Megumi đứng khi giữ thành: ngay trước cổng thành mình. */
  megumiHomeX(): number {
    return FIELD.gateX + MEGUMI_HOLD.homeAhead;
  }

  // ------------------------------------------------------------ truy vấn & kích hoạt kỹ năng tướng

  hasCommanderSkill(skillId: string): boolean {
    const st = this.cmdState;
    if (!st) return false;
    return st.unlockAll || hasSkill(st.heroId, st.level, skillId);
  }

  /** Tướng đang điều khiển là Kael (phím Q/W/E: Bách Liệt Quyền, Thiên Long, Bão Quyền). */
  isKaelCommander(): boolean {
    return this.cmdState?.heroId === 'kael';
  }

  isTriSkillCommander(): boolean {
    return !!triSkillHero(this.cmdState?.heroId);
  }

  /** Lãnh Địa Mặt Trăng do Chú Cuội phe địch mở. */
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

  canSkill1(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || !this.isTriSkillCommander()) return { ok: false };
    const id = triSkillHero(st.heroId)!.ids[0];
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!cmd.cmdReady(this)) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.skill1) return { ok: false, reason: 'Đang hồi chiêu' };
    return defenseKitOf(st.heroId).canSkillExtra?.(this, 1) ?? { ok: true };
  }

  canSkill2(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || !this.isTriSkillCommander()) return { ok: false };
    const id = triSkillHero(st.heroId)!.ids[1];
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!cmd.cmdReady(this)) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.skill2) return { ok: false, reason: 'Đang hồi chiêu' };
    return defenseKitOf(st.heroId).canSkillExtra?.(this, 2) ?? { ok: true };
  }

  canSkill3(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || !this.isTriSkillCommander()) return { ok: false };
    const def = triSkillHero(st.heroId)!;
    const id = def.ids[2];
    if (!this.hasCommanderSkill(id)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!cmd.cmdReady(this)) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    const energy = defenseKitOf(st.heroId).skill3Energy;
    if (energy) return energy(st);
    if (st.energy < def.skill3Cost) return { ok: false, reason: 'Chưa đủ năng lượng' };
    return { ok: true };
  }

  canUltimate(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st) return { ok: false };
    if (this.isTriSkillCommander()) return this.canSkill3();
    const ult = defenseKitOf(st.heroId).ultimate;
    if (!ult) return { ok: false };
    if (!this.hasCommanderSkill(ult.skillId)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!cmd.cmdReady(this)) return { ok: false, reason: 'Đang bận' };
    if (this.time < st.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    if (st.energy < ult.cost(st)) return { ok: false, reason: 'Chưa đủ năng lượng' };
    return ult.check?.(this, st) ?? { ok: true };
  }

  /**
   * Bách Liệt Quyền của Kael (Cuồng Long Loạn Vũ khi là rồng). Phải bấm mới ra chiêu như các chiêu khác;
   * có địch trong tầm gọi (`KAEL.flurry`) thì ra ngay, xa hơn thì giữ lệnh `SKILL_TUNING.bachliet.queueMs` để Kael chạy tới.
   */
  canCombo(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || st.heroId !== 'kael') return { ok: false };
    if (!this.hasCommanderSkill('bachliet')) return { ok: false, reason: 'Chưa mở khoá' };
    if (!cmd.cmdReady(this)) return { ok: false, reason: 'Đang bận' };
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

  /** Đã bấm Bách Liệt Quyền và đang chờ quái vào tầm gọi. */
  comboQueued(): boolean {
    return !!this.cmdState?.pending.combo;
  }

  canTransform(): { ok: boolean; reason?: string } {
    const st = this.cmdState;
    if (!st || this.isTriSkillCommander()) return { ok: false };
    const tf = defenseKitOf(st.heroId).transform;
    if (!tf) return { ok: false };
    if (!this.hasCommanderSkill(tf.skillId)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!cmd.cmdReady(this)) return { ok: false, reason: 'Đang bận' };
    return tf.check(this, st);
  }

  requestSkill1(): boolean {
    return this.orderSkill(1);
  }

  requestSkill2(): boolean {
    return this.orderSkill(2);
  }

  requestSkill3(): boolean {
    return this.orderSkill(3);
  }

  requestUltimate(): boolean {
    if (!this.cmdState) return false;
    if (this.isTriSkillCommander()) return this.orderSkill(3);
    this.cmdState.pending.ultimate = true;
    return true;
  }

  /** Đang dở một chiêu, bấm chiêu `slot` lúc này có được giữ lại không: chiêu đó phải hồi xong và đủ năng lượng khi chiêu đang dở kết thúc. */
  canQueue(slot: 1 | 2 | 3): boolean {
    const st = this.cmdState, def = st?.cast && defenseKitOf(st.heroId).queues ? triSkillHero(st.heroId) : undefined;
    if (!st?.cast || !def || this.ended || !this.hasCommanderSkill(def.ids[slot - 1])) return false;
    const ready = slot === 3 ? st.cooldowns.ultimate : st.cooldowns[`skill${slot}`];
    return ready <= st.cast.end && (slot < 3 || (defenseKitOf(st.heroId).skill3Energy?.(st).ok ?? st.energy >= def.skill3Cost));
  }

  private orderSkill(slot: 1 | 2 | 3): boolean {
    const p = this.cmdState?.pending;
    if (!p) return false;
    if (this.canQueue(slot)) p.next = slot;
    else p[`skill${slot}`] = true;
    return true;
  }

  /** Kael đã đầy Long Huyết và đang chờ người chơi bấm hóa rồng. */
  canWake(): boolean {
    const st = this.cmdState;
    return !!st && !this.ended && !!this.commander?.alive && this.isKaelCommander() && !st.wake && isBloodFull(st) && this.hasCommanderSkill('longhoa');
  }

  requestWake(): boolean {
    if (!this.canWake()) return false;
    this.cmdState!.wake = true;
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
    const u = this.spawnTroop(kind, FIELD.gateX + 10, LANE_MID + (this.rand() - 0.5) * (this.laneBottom - this.laneTop) * 0.8);
    if (this.fort && this.lane) u.y = u.routeY = fortMode.pickRouteY(this, 'ally');
    this.summonAt = this.time + (this.lane ? LANE.summonCooldownMs : DEFENSE_SUMMON_COOLDOWN_MS * (1 - BLESSING_TUNING.hornCooldown * this.bless('horn')));
    if (this.hasGold) this.gold -= laneTroopCost(kind);
    this.summoned++;
    this.events.push({ type: 'summon', t: this.time, unit: u.id, kind, x: u.x, y: u.y });
    return true;
  }

  /** Thêm một lính phe ta tại (x, y), không tính giá và hồi chiêu gọi quân. */
  spawnTroop(kind: number, x: number, y: number): DefenseUnit {
    const def = troopDef(kind);
    const st = troopStats(kind, this.cfg.troopLevels?.[kind] ?? 1, this.cfg.troopPower ?? 0);
    const pureHeal = def.base.heal > 0 && def.base.atk === 0;
    const range = pureHeal ? TROOP_FIELD.healRange : def.melee ? TROOP_FIELD.meleeRange : def.flying ? TROOP_FIELD.flyingRange : TROOP_FIELD.rangedRange;
    const u = this.add({
      side: 'ally',
      kind,
      hero: null,
      enemyType: null,
      look: '',
      name: def.name,
      x,
      y,
      hp: Math.round(st.hp * (1 + BLESSING_TUNING.hornHp * this.bless('horn'))),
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
    return u;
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
    defenseKitOf(outId).onSwapOut?.(this);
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
    const out = fieldHeroStats(outBase, this.synergy);
    const subMaxHp = out.hp;
    this.allyHeroes[subIdx] = {
      id: sub.id,
      heroId: outId,
      level: outSt.level,
      x: outX,
      y: outY,
      facing: outFacing,
      hp: outAlive ? Math.max(1, Math.round(subMaxHp * outRatio)) : 0,
      maxHp: subMaxHp,
      atk: out.atk,
      def: out.def,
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
      skillCd: [0, this.time + 1500, this.time + 3500, this.time + 5000, this.time + 6000],
      castSkill: null,
      targetId: -1,
      hurtAt: -1e9,
      deadAt: outAlive ? 0 : outDeadAt,
      swings: 0,
      reviveAt: outAlive ? 0 : outReviveAt,
      dragon: outAlive && outId === 'kael' && outSt.dragon,
    };
    const gone = this.allyHeroes[subIdx];
    gone.solo = soloFromLead(outId, outSt, c, gone, this.time);

    const inBase = heroStats(targetId, inLv);
    const lead = fieldHeroStats(inBase, this.synergy);
    const cmdMaxHp = lead.hp;
    c.hero = targetId;
    c.level = inLv;
    c.x = inX;
    c.y = inY;
    c.facing = inFacing;
    c.maxHp = cmdMaxHp;
    c.hp = Math.max(1, Math.round(cmdMaxHp * inRatio));
    c.atk = lead.atk;
    c.def = lead.def;
    c.speed = inBase.moveSpeed * COMMANDER.speedMult;
    c.range = inBase.range;
    c.cooldownMs = inBase.attackInterval;
    c.windupMs = cmd.heroWindupMs(targetId);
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
    const nextSt = saved ? saved.state : cmd.makeCommanderState(targetId, inLv, this.synergy.startEnergyBonus, outSt.unlockAll);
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
    soloToLead(targetId, sub, nextSt, this.time);
    this.cmdState = nextSt;
    // Thức thần ở lại sân, đi theo Megumi sang vai mới.
    const outKit = defenseKitOf(outId);
    outKit.onBecameSub?.(this, outStats, this.allyHeroes[subIdx]);
    defenseKitOf(targetId).onBecameCommander?.(this, sub, c);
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
    if (this.pilotShikiId !== null) megumiDef.setPilot(this, null);
    if (this.lane) this.setCommanderMove(0, 0);
  }

  /** Ra lệnh cho tướng đang điều khiển chạy tới điểm `(x, y)` trên sân. */
  commandMoveTo(x: number, y: number): void {
    if (this.pilotShikiId !== null) {
      // Đang điều khiển Mahoraga: chạm đất là cho Mahoraga chạy tới đó, Megumi vẫn tự đánh.
      this.pilotMoveOrder = { x: this.clampFieldX(x), y: Math.max(this.laneTop, Math.min(this.laneBottom, y)) };
      this.focusTargetId = null;
      this.pilotHoldUntil = this.time + 1500;
      return;
    }
    const maxX = Math.min(this.maxUnitX(), this.siegeWallX());
    this.moveOrder = {
      x: Math.max(FIELD.gateX - 30, Math.min(maxX, x)),
      y: Math.max(this.laneTop, Math.min(this.laneBottom, y)),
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
    laneMode.addMiner(this, 'ally');
    return true;
  }

  /** Lệnh chung cho quân phe ta. Giữ vị trí thì đứng ở hàng đầu hiện tại. */
  setOrder(order: LaneOrder): void {
    if (!this.lane || this.ended) return;
    if (order === 'hold') this.holdX = laneMode.holdLine(this, 'ally');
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

  /** Thu nhập đều, AI phe địch mua thợ mỏ, mua quân và ra lệnh. */

  /** Mép phải đi được: cuối sân (bảo vệ thành) hoặc trước cổng nhà chính địch (công thành). */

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
  clampToSiegeWall(): void {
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

  add(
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

  // ------------------------------------------------------------ vòng lặp

  /** Báo thời gian thực trôi qua (ms); mô phỏng chạy bù theo bước cố định, nhân tốc độ. */
  advance(realMs: number): void {
    if (this.ended) return;
    this.acc += Math.min(DEF_MAX_FRAME_MS, Math.max(0, realMs)) * this.speed;
    if (this.blessings?.offer) this.acc = 0;
    while (this.acc >= DEF_STEP_MS && !this.ended && !this.blessings?.offer) {
      this.acc -= DEF_STEP_MS;
      if (this.acc < DEF_STEP_MS) this.beforeStep?.();
      this.tick(DEF_STEP_MS);
    }
  }

  // ---- phần lớp vẽ mượt đọc (battle/smoothView.ts) ----
  readonly stepMs = DEF_STEP_MS;
  beforeStep?: () => void;

  /** Đang chờ người chơi chọn Ân Điển. */
  get paused(): boolean {
    return !!this.blessings?.offer;
  }

  get leftover(): number {
    return this.acc;
  }

  /** Mọi thứ đi lại trên sân. Công trình đứng yên nên bỏ qua. */
  eachBody(add: (b: Body) => void): void {
    for (const u of this.units) if (!u.struct) add(u);
    this.allyHeroes.forEach(add);
    this.clones.forEach(add);
    this.foeClones.forEach(add);
  }

  /** Chạy thẳng `ms` mô phỏng (kiểm thử). */
  run(ms: number): void {
    const end = this.time + ms;
    while (this.time < end && !this.ended && !this.blessings?.offer) this.tick(DEF_STEP_MS);
  }

  /** Chọn một thẻ Ân Điển đang chờ. */
  pickBlessing(id: BlessingId): boolean {
    return !this.ended && !!this.blessings?.pick(this, id);
  }

  bless(id: BlessingId): number {
    return this.blessings?.stack(id) ?? 0;
  }

  abort(): void {
    if (!this.ended) this.finish('aborted');
  }

  schedule(delayMs: number, token: number, fn: () => void): void {
    this.scheduled.push({ t: this.time + Math.max(0, delayMs), token, fn });
  }

  cancelToken(token: number): void {
    for (let i = this.scheduled.length - 1; i >= 0; i--) {
      if (this.scheduled[i].token === token) this.scheduled.splice(i, 1);
    }
  }

  runScheduled(): void {
    if (!this.scheduled.length) return;
    this.scheduled.sort((a, b) => a.t - b.t);
    while (this.scheduled.length && this.scheduled[0].t <= this.time && !this.ended) {
      const item = this.scheduled.shift()!;
      item.fn();
    }
  }

  tick(dt: number): void {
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
      if (this.mode === 'siege') siegeMode.siegeTick(this);
      if (this.lane) {
        laneMode.laneEconomy(this, dt);
        laneMode.laneTower(this);
        if (this.outposts.length) outpostMode.tickOutposts(this, dt);
      }
      else waveMode.waves(this);
      if (this.economy) this.gold += (this.economy.passiveGoldPerSec * dt) / 1000;
      combat.towers(this);
      if (this.fort) fortMode.tickFort(this);
    }
    cmd.reviveCommander(this);
    cmd.commanderTick(this, dt);
    if (!frozen) this.itemTick();
    this.runScheduled();
    if (!frozen) {
      cmd.tickStatuses(this, dt);
      wukongDef.tickClones(this, dt);
      subCmd.tickSubCommanders(this, dt);
      guards.tickGuards(this, dt);
      shikiDef.tickShiki(this, dt);
    }
    for (const u of this.units) {
      if (!u.alive) continue;
      if (frozen && u !== this.commander) {
        u.moving = false;
        continue;
      }
      if (u.guard || u.shiki || u.struct) continue;
      combat.act(this, u, dt);
    }
    this.clampToSiegeWall();
    if (this.fort) fortMode.settleFort(this);
    // dọn thân đã mờ hết (tướng thống lĩnh ở lại để hồi sinh)
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (!u.alive && !u.hero && !u.guard && this.time - u.deadAt > DEAD_KEEP_MS) {
        this.units.splice(i, 1);
        this.enemyWaveOf.delete(u.id);
        this.fortPrevX.delete(u.id);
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
    } else if (this.mode === 'defense' && !this.lane && this.wave >= this.totalWaves && !this.spawnQueue.length && !this.enemies().length) {
      this.waveCleared = this.totalWaves;
      this.finish('victory');
    }
  }

  // ------------------------------------------------------------ kỹ năng, nội tại & AI tướng thống lĩnh

  // ---- Kael ----

  // ---- Tôn Ngộ Không ----

  // ---- Tướng 3 chiêu chủ động (Lữ Bố, Chú Cuội, Diệp Phàm, Vân Long) ----

  // ------------------------------------------------------------ Megumi và thức thần

  // ---- Trấn Bóng: đứng yên kết ấn, cường hóa thức thần (cùng luật với BattleSim)

  channelReadyAt = 0;
  /** Người chơi tự bấm Trấn Bóng: giữ tới khi bị ngắt, máy không tự thôi. */
  channelByHand = false;

  canChannel(): { ok: boolean; reason?: string } {
    if (!megumiDef.isMegumiCommander(this)) return { ok: false };
    if (!this.hasCommanderSkill(MEGUMI_CHANNEL.skillId)) return { ok: false, reason: 'Chưa mở khoá' };
    if (!cmd.cmdReady(this) || this.cmdState?.cast) return { ok: false, reason: 'Đang bận' };
    if (this.time < this.channelReadyAt) return { ok: false, reason: 'Đang hồi chiêu' };
    if (!this.shikiUnits().length) return { ok: false, reason: 'Chưa có thức thần trên sân' };
    return { ok: true };
  }

  /** Bấm Trấn Bóng: bắt đầu, hoặc ngừng nếu đang kết ấn. Đang điều khiển Mahoraga vẫn bấm được. */
  requestChannel(): boolean {
    if (this.cmdState?.cast?.kind === 'channel') {
      megumiDef.stopChannel(this);
      return true;
    }
    if (!this.canChannel().ok) return false;
    megumiDef.startChannel(this);
    this.channelByHand = true;
    return true;
  }

  /** Trạng thái nút Trấn Bóng (null khi không điều khiển Megumi). */
  channelInfo(): { active: boolean; left: number; total: number; ok: boolean } | null {
    if (!megumiDef.isMegumiCommander(this)) return null;
    const cast = this.cmdState?.cast;
    const active = cast?.kind === 'channel';
    return { active, left: active ? 0 : Math.max(0, this.channelReadyAt - this.time), total: MEGUMI_CHANNEL.cooldown, ok: active || this.canChannel().ok };
  }

  /** Bộ thức thần của Megumi, giữ nguyên khi đổi tướng điều khiển rồi đổi lại. */
  megumiRoster: ShikiRoster | null = null;

  /** Bộ thức thần của Megumi phe địch. */
  foeRoster: ShikiRoster | null = null;

  /** Điểm thức thần bước tới kế tiếp trên đường tới (x, y). Sân ngang trống nên đi thẳng; trận đánh làng phải vòng qua nhà. */
  shikiWay(_u: DefenseUnit, x: number, y: number): { x: number; y: number } {
    return { x, y };
  }

  /** Những đối thủ thức thần này được đuổi theo. Trận đánh làng giới hạn quanh chỗ Megumi giữ làng. */
  shikiPrey(_u: DefenseUnit, pool: GuardFoe[]): GuardFoe[] {
    return pool;
  }

  /** Thức thần đang đứng trên sân. */
  shikiUnits(side: DefenseSide = 'ally'): DefenseUnit[] {
    return this.units.filter((u) => u.alive && !!u.shiki && u.side === side);
  }

  /** Bảng thức thần cho thanh bóng (null khi tướng đang điều khiển không phải Megumi). */
  shikiPanel(): { id: ShikigamiId; status: ShikiStatus; readyIn: number; hpFrac: number }[] | null {
    if (!megumiDef.isMegumiCommander(this)) return null;
    const r = megumiDef.shikiRoster(this);
    return SHIKIGAMI_IDS.map((id) => {
      const status = slotStatus(r, id, this.time);
      const u = status === 'active' ? megumiDef.shikiUnitOf(this, id) : undefined;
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
    if (!megumiDef.isMegumiCommander(this)) return null;
    const r = megumiDef.shikiRoster(this);
    return { totality: r.totality, maxActive: r.maxActive, active: activeIds(r).length };
  }

  /** Bấm nút một thức thần: gọi ra, hoặc thu về nếu nó đang trên sân. */
  requestShiki(id: ShikigamiId): boolean {
    const c = this.commander;
    const st = this.cmdState;
    if (this.ended || !c || !st || !megumiDef.isMegumiCommander(this) || !c.alive || this.time < c.stunnedUntil) return false;
    const live = megumiDef.shikiUnitOf(this, id);
    if (live) {
      megumiDef.recallShikiUnit(this, live);
      return true;
    }
    const r = megumiDef.shikiRoster(this);
    slotStatus(r, id, this.time);
    if (!canSummonShiki(r, id, this.time).ok) return false;
    if (st.cast) {
      this.cancelToken(st.cast.token);
      st.cast = null;
    }
    const cfg = MEGUMI_SKILLS.summon;
    const cast = cmd.beginCast(this, 'skill1', cfg.duration, c.x + c.facing * 80, c.y, {}, 1);
    this.schedule(cfg.at, cast.token, () => megumiDef.summonShikiUnit(this, id));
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

  /** `by` đánh một đối thủ thân to thì với xa hơn tầm của mình chừng này (px). Chỉ sân trống có tính (assault/bodies.ts). */
  bulkReach(_by: GuardFoe, _foe: GuardFoe): number {
    return 0;
  }

  /** Hạ hết địch đang đứng trên sân là `side` thắng ngay, không còn đợt nào sau. Trận có công trình phải phá hay phải giữ thì không có lúc đó. */
  finalBout(_side: 'ally' | 'enemy'): boolean {
    return false;
  }

  isBossUnit(e: DefenseUnit): boolean {
    return !!e.guard || (!!e.enemyType && !!ENEMY_TYPES[e.enemyType].boss);
  }

  /** Phệ Quang làm mờ mắt được: lính, quái và tướng. Boss và công trình thì không. */
  dimmable(e: DefenseUnit): boolean {
    return !e.struct && (!!e.guard || !this.isBossUnit(e));
  }

  /** Ngôi làng đã vỡ (battle/assault/relief.ts) thì mọi đòn lên công trình mạnh gấp chừng này. */
  routMult(): number {
    return 1;
  }

  /** Người chơi đang lái tướng tránh vùng chiêu của boss, `foe` còn ở trong đó: máy khoan tung chiêu hộ (trận trên sân làng). */
  dodging(_foe: { x: number; y: number }): boolean {
    return false;
  }

  /** Phe `side` đang Xung phong (trận trên sân làng) thì chạy nhanh gấp chừng này. */
  rushMove(_side: DefenseSide): number {
    return 1;
  }

  /** Phần tốc đánh cộng thêm lúc Xung phong. */
  rushAspd(_side: DefenseSide): number {
    return 0;
  }

  /** Đơn vị bị thức thần khống chế được. Tướng của người chơi và tướng trấn thủ thì không, để tay điều khiển vẫn chạy. */
  controllable(e: GuardFoe): e is DefenseUnit {
    return e.alive && 'kind' in e && !e.hero && !e.struct && !this.isBossUnit(e);
  }

  sdist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    return Math.hypot(b.x - a.x, (b.y - a.y) * 1.4);
  }

  /** Hàng đất để đặt hiệu ứng trùm sân: giữa đường ở mọi sân ngang, chỗ đang đứng khi đánh làng. */
  groundY(_y: number): number {
    return LANE_MID;
  }

  clampFieldX(x: number): number {
    return Math.max(FIELD.gateX - 20, Math.min(this.maxUnitX(), x));
  }

  /** Chiêu của tướng hất một đơn vị ngang `dx` px. Trận trên sân làng chặn lại ở tường và nhà. */
  pushUnit(u: DefenseUnit, dx: number, dy = 0): void {
    u.x = this.clampFieldX(u.x + dx);
    if (dy) u.y = Math.max(this.laneTop, Math.min(this.laneBottom, u.y + dy));
  }

  // ---- Người chơi điều khiển Mahoraga (giống Vượt ải)

  /** Mahoraga đang được người chơi điều khiển (mã đơn vị); null khi đang điều khiển Megumi. */
  pilotShikiId: number | null = null;
  pilotPending: 1 | 2 | 3 | null = null;
  pilotMoveOrder: { x: number; y: number } | null = null;
  pilotHoldUntil = 0;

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
    return !this.ended && !!megumiDef.playerMahoraga(this);
  }

  /** Chuyển sang điều khiển Mahoraga, gọi lại để về Megumi. */
  togglePilotMahoraga(): boolean {
    if (this.pilotShikiId !== null) {
      megumiDef.setPilot(this, null);
      return true;
    }
    const m = megumiDef.playerMahoraga(this);
    if (!m || this.ended) return false;
    megumiDef.setPilot(this, m);
    return true;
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

  /** Trang bị đặc biệt: tướng thống lĩnh dùng khi bấm (hoặc tự động), Phó tướng hồi xong là dùng. */
  itemTick(): void {
    if (!this.itemSquad.size) return;
    const c = this.commander;
    const world = {
      holder: (owner: HeroId): ItemHolder<ItemUnitLike> | null => {
        if (c && this.cmdState?.heroId === owner) return c.alive ? { unit: c, atk: cmd.commanderAtk(this), lead: true } : null;
        const a = this.allyHeroes.find((x) => x.heroId === owner && x.alive);
        return a ? { unit: a, atk: a.atk * formMods(a, this.time).atk, lead: false } : null;
      },
      foes: () => this.units.filter((u) => u.alive && u.side === 'enemy' && !u.immune),
      friends: (): ItemUnitLike[] => [...this.units.filter((u) => u.alive && u.side === 'ally' && !u.immune && !u.struct), ...this.allyHeroes.filter((a) => a.alive)],
      isShiki: (u: ItemUnitLike) => !!(u as DefenseUnit).shiki,
      isBoss: (u: ItemUnitLike) => this.isBossUnit(u as DefenseUnit),
      hurt: (u: ItemUnitLike, raw: number) => combat.damageUnit(this, u as DefenseUnit, raw, undefined, undefined, 'item'),
      stun: (u: ItemUnitLike, until: number) => {
        const t = u as DefenseUnit;
        t.stunnedUntil = Math.max(t.stunnedUntil, until);
      },
      slow: (u: ItemUnitLike, until: number) => {
        const t = u as DefenseUnit;
        t.slowedUntil = Math.max(t.slowedUntil, until);
      },
      heal: (u: ItemUnitLike, amount: number) => mend(u, amount, this.time),
      revive: (pct: number) => {
        // Tướng thống lĩnh đang gục đứng dậy trước, sau đó tới Phó tướng gục gần nhất.
        if (c && !c.alive && this.cmdState) {
          c.reviveAt = this.time;
          cmd.reviveCommander(this);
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

  finish(outcome: DefenseResult['outcome']): void {
    this.ended = true;
    this.spawnQueue = [];
    this.scheduled = [];
    this.clones.length = this.foeClones.length = 0;
    const base: DefenseResult = {
      outcome,
      stage: this.stage,
      totalWaves: this.totalWaves,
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
