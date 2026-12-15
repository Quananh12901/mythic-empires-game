import { triSheetScale, triSkillHero } from '../config/triSkillHeroes';
import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { ArmyRenderer, preloadArmyAssets, type ArmySource, type TroopView } from '../battle/ArmyRenderer';
import { pickAutoSummonKind } from '../battle/autoBattle';
import type { TroopVisualEvent } from '../battle/BattleSim';
import { DefenseSim, type CommanderSkillKind, type DefenseEvent, type DefenseUnit } from '../battle/DefenseSim';
import { EnemyRig } from '../battle/EnemyRig';
import { FightFx } from '../battle/FightFx';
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
import { CIVS } from '../config/civilizations';
import { COMMANDER, COMMANDER_KIND, DEFENSE_MAX_TROOPS, defenseReward, FIELD, type EnemyType } from '../config/defense';
import { DIEPHAM_TUNING } from '../config/diepham';
import type { ForestUnitId } from '../config/forest';
import { formKey, HEROES, heroTierOf, SKILL_TUNING, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { MINER_KIND, SIEGE, SIEGE_FIELD, siegeSide, siegeTroopCost, type SiegeFoe } from '../config/siege';
import SIEGE_ART from '../config/siegeArt.json';
import { factionName, raidStage, RAID_WAVES, siegeFoeOfTile, type TileDef } from '../config/territory';
import { VANLONG_TUNING } from '../config/vanlong';
import { WUKONG_TUNING } from '../config/wukong';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { actionPose, type HeroActionKind } from '../heroes/actions';
import { restPose } from '../heroes/combo';
import { allFrames, preloadKaelFrames } from '../heroes/kaelArt';
import { allWukongFrames, cloudFlight, preloadWukongFrames, wukongFrameFor, type WukongState } from '../heroes/wukongArt';
import { SummonMenu } from '../ui/army/SummonMenu';
import { DefenseHud, type SiegeHudInfo } from '../ui/defense/DefenseHud';
import { SiegePanel } from '../ui/defense/SiegePanel';
import { toast } from '../ui/Toast';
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
  /** Công thành: mã ô đất đang đánh chiếm (thay cho trận đấu trường cũ). */
  siegeTile?: string;
}

const ENEMY_BASE = 0.55;
const DEFENSE_UNITS: ForestUnitId[] = ['shadowSoldier', 'shadowRunner', 'shadowBrute'];
const ENEMY_SHEET: Record<EnemyType, { id: ForestUnitId; heightPx: number }> = {
  grunt: { id: 'shadowSoldier', heightPx: 118 },
  runner: { id: 'shadowRunner', heightPx: 106 },
  brute: { id: 'shadowBrute', heightPx: 175 },
};
const POST_END_MS = 1400;
const NARROW_VIEW_W = 580;
const WIDE_VIEW_W = 1250;
const ARROW_FLIGHT_MS = 260;
const WATER_BOLT_MS = 240;
const DEFENSE_BG = 'bg-defense';
const DEFENSE_BG_SCALE = 1.66;
const CASTLE_GATE = 'castle-gate';
const SIEGE_BG = 'siege-bg';
const SIEGE_CASTLE_ALLY = 'siege-castle-ally';
const SIEGE_CASTLE_FOE = 'siege-castle-foe';
const SIEGE_MINE = 'siege-mine';
const SIEGE_MINER = 'siege-miner';
/** Nền công thành 2048×768: dải đất ở khoảng hàng 600 khớp với giữa đường đi. */
const SIEGE_BG_GROUND_Y = 610;
/** Cổng trong ảnh thành (tỉ lệ theo chiều ngang ảnh). */
const SIEGE_GATE_ALLY = 0.8;
const SIEGE_GATE_FOE = 0.25;
const SIEGE_CASTLE_H = 390;
const SIEGE_MINE_H = 150;
const SIEGE_MINER_SCALE = 0.86;
const FOE_TINT = 0xe0525a;
const KAEL_BASE = 0.55;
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
      const tgt = sim.unit(u.target);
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
  private stage = 1;
  private tile: TileDef | null = null;
  private holdResolved = false;
  private castleLevel = 1;
  private leader: { heroId: HeroId; level: number } | null = null;
  private allies: TeamMemberSpec[] = [];
  private subHeroes!: SubHeroRenderer;
  private kaelRig: KaelRig | null = null;
  private wkRig: WukongRig | null = null;
  private cloneRigs = new Map<number, WukongRig>();
  private cloneStates = new Map<number, { state: WukongState; since: number }>();
  private shRig: HeroSheetRig | null = null;
  private auraRing!: Phaser.GameObjects.Image;
  private moonOverlay!: Phaser.GameObjects.Graphics;
  private cmdState: { state: string; since: number } = { state: 'idle', since: 0 };
  private phase: 'deploy' | 'fight' | 'result' = 'deploy';
  private hud!: DefenseHud;
  private menu!: SummonMenu;
  private availableKinds: number[] = [];
  private fx!: FightFx;
  private army!: ArmyRenderer;
  private adapter = new ArmyAdapter();
  private enemyRigs = new Map<number, EnemyRig>();
  private sheetRigs = new Map<number, SheetRig>();
  private bars!: Phaser.GameObjects.Graphics;
  private statusGfx!: Phaser.GameObjects.Graphics;
  private arrowsGfx!: Phaser.GameObjects.Graphics;
  private arrows: { t: number; fromX: number; fromY: number; x: number; y: number }[] = [];
  private waterBolts: { t: number; fromX: number; fromY: number; x: number; y: number }[] = [];
  private castleImg!: Phaser.GameObjects.Image;
  private gateRing!: Phaser.GameObjects.Image;
  private endedAt = -1;
  private autoStartTimer: Phaser.Time.TimerEvent | null = null;
  private narrow = false;
  private camX = 0;
  private camY = 0;
  private dragFrom: { x: number; camX: number } | null = null;
  private manualCamUntil = 0;
  private offBus: (() => void)[] = [];
  /** Công thành: ô đang đánh chiếm và phe địch. */
  private siegeTile: TileDef | null = null;
  private siegeFoe: SiegeFoe | null = null;
  private siegeResolved = false;
  private siegePanel: SiegePanel | null = null;
  private foeArmy: ArmyRenderer | null = null;
  private foeAdapter = new ArmyAdapter('enemy');
  private foeCastleImg: Phaser.GameObjects.Image | null = null;
  private minerSprites = new Map<number, Phaser.GameObjects.Sprite>();

  constructor() {
    super('Defense');
  }

  init(data: DefenseData): void {
    const t = game().troops;
    const siegeTile = data?.siegeTile ? game().territory.tile(data.siegeTile) : undefined;
    this.siegeTile = siegeTile && game().territory.canAttack(siegeTile.id).ok ? siegeTile : null;
    this.siegeFoe = this.siegeTile ? siegeFoeOfTile(this.siegeTile) : null;
    this.siegeResolved = false;
    const tile = data?.tile ? game().territory.tile(data.tile) : undefined;
    const raided = !this.siegeFoe && !!tile && game().territory.isRaided(tile.id);
    this.tile = raided ? tile! : null;
    this.holdResolved = false;
    this.stage = this.tile ? raidStage(this.tile.level) : Math.min(t.maxPlayableStage, Math.max(1, Math.floor(data?.stage ?? 1)));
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
    if (this.siegeFoe) {
      if (!this.textures.exists(SIEGE_BG)) this.load.image(SIEGE_BG, 'assets/siege/bg_siege.webp');
      if (!this.textures.exists(SIEGE_CASTLE_ALLY)) this.load.image(SIEGE_CASTLE_ALLY, 'assets/siege/castle_ally.webp');
      if (!this.textures.exists(SIEGE_CASTLE_FOE)) this.load.image(SIEGE_CASTLE_FOE, 'assets/siege/castle_foe.webp');
      if (!this.textures.exists(SIEGE_MINE)) this.load.image(SIEGE_MINE, 'assets/siege/gold_mine.webp');
      if (!this.textures.exists(SIEGE_MINER)) {
        this.load.spritesheet(SIEGE_MINER, 'assets/siege/miner.webp', { frameWidth: SIEGE_ART.miner.cellW, frameHeight: SIEGE_ART.miner.cellH });
      }
    }
    preloadKaelFrames(
      this,
      allFrames().filter((f) => f.startsWith('t5_') || f.startsWith('dragon_')),
    );
    const lead = this.leader;
    if (lead?.heroId === 'kael') {
      const form = formKey(heroTierOf(lead.level));
      preloadKaelFrames(this, allFrames().filter((f) => f.startsWith(`${form}_`) || f.startsWith('dragon_')));
    } else if (lead?.heroId === 'wukong') {
      preloadWukongFrames(this, allWukongFrames(), [heroTierOf(lead.level, HEROES.wukong)]);
    } else if (lead && isSheetHero(lead.heroId)) {
      const tier = heroTierOf(lead.level, HEROES[lead.heroId]);
      const tiers = lead.heroId === 'diepham' ? [...new Set([tier, 3, 5])] : [...new Set([tier, 3])];
      preloadSheetHero(this, lead.heroId, tiers, true);
    }
    preloadSubHeroes(this, this.allies);
  }

  create(): void {
    createFightTextures(this);
    this.drawField();
    this.fx = new FightFx(this, 5000, 2);
    this.bars = this.add.graphics().setDepth(4800);
    this.statusGfx = this.add.graphics().setDepth(4785);
    this.arrowsGfx = this.add.graphics().setDepth(4700);
    this.moonOverlay = this.add.graphics().setDepth(-5).setAlpha(0);
    this.moonOverlay.fillStyle(0x0b223d, 0.42).fillRect(-1000, -800, this.fieldW + 2000, 2200);
    this.army = new ArmyRenderer(this, this.fx);
    if (this.siegeFoe) this.foeArmy = new ArmyRenderer(this, this.fx, FOE_TINT);
    this.subHeroes = new SubHeroRenderer(this, this.fx, 'defense');
    this.auraRing = this.add.image(0, 0, 'fx-shock').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(3);
    if (this.leader?.heroId === 'kael') this.kaelRig = new KaelRig(this, KAEL_BASE);
    else if (this.leader?.heroId === 'wukong') this.wkRig = new WukongRig(this);
    else if (this.leader && isSheetHero(this.leader.heroId)) this.shRig = new HeroSheetRig(this, this.leader.heroId);

    this.hud = new DefenseHud(
      document.body,
      {
        onStart: () => this.startFight(),
        onSpeed: (s) => this.sim?.setSpeed(s),
        onAutoSkill: (on) => this.sim?.setAutoSkill(on),
        onAutoSummon: () => {},
        onAutoAdvance: (on) => {
          if (on && this.phase === 'deploy') this.scheduleAutoStart();
        },
        onSkill1: () => this.sim?.requestSkill1(),
        onSkill2: () => this.sim?.requestSkill2(),
        onSkill3: () => this.sim?.requestSkill3(),
        onUltimate: () => this.sim?.requestUltimate(),
        onTransform: () => this.sim?.requestTransform(),
        onLeave: () => this.leave(),
        onReplay: () => this.resetDeploy(),
        onStage: (s) => this.scene.restart({ stage: s }),
      },
      this.stage,
      game().troops.maxPlayableStage,
      this.castleLevel,
      this.leader,
      this.tile ? { tileName: this.tile.name, waves: RAID_WAVES } : null,
      this.siegeInfo(),
    );

    const activeCiv = activeKingdomCiv();
    this.availableKinds = (activeCiv ? civTroops(activeCiv) : TROOP_DEFS).map((d) => d.kind);
    this.menu = new SummonMenu(this.hud.root, {
      kinds: this.availableKinds,
      firstKey: 1,
      collapsible: false,
      cap: this.siegeFoe ? SIEGE.maxArmy : DEFENSE_MAX_TROOPS,
      gold: this.siegeFoe ? { cost: siegeTroopCost, have: () => this.sim?.gold ?? 0 } : undefined,
      onSummon: (kind) => this.trySummonKind(kind),
    });
    if (this.siegeFoe) {
      this.siegePanel = new SiegePanel(
        this.hud.root,
        {
          onOrder: (o) => this.phase === 'fight' && this.sim?.setOrder(o),
          onHireMiner: () => {
            if (this.phase === 'fight' && this.sim?.hireMiner()) sfx.ui();
          },
          onAutoFollow: (on) => this.sim?.setCommanderAuto(on),
          onMove: (x, y) => {
            if (this.phase === 'fight') this.sim?.setCommanderMove(x, y);
          },
        },
        !!this.leader,
        true,
      );
    }
    const refresh = () => this.menu.refreshCosts();
    this.offBus.push(bus.on('resources:changed', refresh), bus.on('army:changed', refresh));

    // Phím Q/W/E cho kỹ năng tướng thống lĩnh (phím 1..4 giữ nguyên cho triệu hồi lính)
    const triSkill = !!this.leader && isSheetHero(this.leader.heroId);
    if (triSkill) {
      this.input.keyboard?.on('keydown-Q', () => this.phase === 'fight' && this.sim?.requestSkill1());
      this.input.keyboard?.on('keydown-W', () => this.phase === 'fight' && this.sim?.requestSkill2());
      this.input.keyboard?.on('keydown-E', () => this.phase === 'fight' && this.sim?.requestSkill3());
    } else if (this.leader) {
      this.input.keyboard?.on('keydown-Q', () => this.phase === 'fight' && this.sim?.requestUltimate());
      this.input.keyboard?.on('keydown-W', () => this.phase === 'fight' && this.sim?.requestTransform());
    }

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragFrom = { x: p.x, camX: this.camX };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.dragFrom || !p.isDown) return;
      const zoom = this.cameras.main.zoom;
      this.camX = this.clampCam(this.dragFrom.camX - (p.x - this.dragFrom.x) / zoom);
      this.manualCamUntil = this.time.now + 4000;
    });
    this.input.on('pointerup', () => (this.dragFrom = null));

    ensureForestSheets(this, DEFENSE_UNITS, () => {});
    this.fit();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => this.cleanup());
    this.resetDeploy();
  }

  private trySummonKind(kind: number): boolean {
    const sim = this.sim;
    if (this.phase !== 'fight' || !sim || !sim.canSummon(kind)) return false;
    if (!this.siegeFoe && !game().troops.paySummon(kind)) return false;
    const ok = sim.summon(kind);
    if (ok) this.menu.refreshCosts();
    return ok;
  }

  private scheduleAutoStart(): void {
    this.autoStartTimer?.remove(false);
    this.autoStartTimer = null;
    if (!this.tile && fightSettings().autoAdvance && this.phase === 'deploy') {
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
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.offBus.forEach((off) => off());
    this.offBus = [];
    this.army?.destroy();
    this.subHeroes?.destroy();
    this.menu?.destroy();
    this.siegePanel?.destroy();
    this.siegePanel = null;
    this.foeArmy?.destroy();
    this.foeArmy = null;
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
    this.shRig?.destroy();
    this.kaelRig = null;
    this.wkRig = null;
    this.shRig = null;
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
    if (this.siegeTile && this.sim?.ended) this.resolveSiege(this.sim.result?.outcome === 'victory');
    if (this.tile && !this.holdResolved && this.sim) {
      if (this.sim.ended) this.resolveHold(this.sim.result?.outcome === 'victory');
      else if (this.phase === 'fight') this.resolveHold(false);
    }
    bus.emit('ui:leaveArena');
  }

  // ------------------------------------------------------------ camera

  private viewW = WIDE_VIEW_W;

  private clampCam(x: number): number {
    const half = this.viewW / 2;
    const left = this.siegeFoe ? half - 260 : half - 40;
    return Math.min(this.fieldW + (this.siegeFoe ? 260 : 100) - half, Math.max(left, x));
  }

  private fit(): void {
    const cam = this.cameras.main;
    const W = this.scale.width;
    const H = this.scale.height;
    const narrow = window.innerWidth < 760;
    this.narrow = narrow;
    const viewW = (this.viewW = narrow ? NARROW_VIEW_W : WIDE_VIEW_W);
    const viewH = FIELD.laneBottom - FIELD.laneTop + (narrow ? 560 : 460);
    const zoom = Math.min(W / viewW, H / viewH);
    cam.setZoom(zoom);
    const visibleH = H / zoom;
    this.camY = (FIELD.laneTop + FIELD.laneBottom) / 2 - visibleH * (narrow ? 0.14 : 0.08);
    this.camX = this.clampCam(0);
    cam.centerOn(this.camX, this.camY);
  }

  private followCamera(sim: DefenseSim, dt: number): void {
    if (this.time.now > this.manualCamUntil) {
      const foes = sim.enemies();
      const allies = sim.allies();
      const fighters = this.siegeFoe ? foes.filter((e) => e.kind !== MINER_KIND) : foes;
      const enemyFront = fighters.length ? Math.min(...fighters.map((e) => e.x)) : this.siegeFoe ? this.fieldW - FIELD.gateX : FIELD.gateX + 400;
      const allyFront = allies.length ? Math.max(...allies.map((a) => a.x)) : FIELD.gateX;
      let target = Math.min(enemyFront, allyFront + 200) - this.viewW * (this.narrow ? 0.2 : 0.15);
      const c = sim.commander;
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
    return this.siegeFoe ? SIEGE_FIELD.width : FIELD.width;
  }

  private siegeInfo(): SiegeHudInfo | null {
    const t = this.siegeTile;
    if (!t || !this.siegeFoe) return null;
    return { name: t.name, foe: factionName(t.faction), level: t.level };
  }

  /** Sân công thành: nền dài, hai thành ở hai đầu, mỗi bên một mỏ vàng. */
  private drawSiegeField(): void {
    const W = this.fieldW;
    const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
    this.cameras.main.setBackgroundColor(0x2a2116);
    if (this.textures.exists(SIEGE_BG)) {
      const tex = this.textures.get(SIEGE_BG);
      tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
      const src = tex.getSourceImage() as { width: number; height: number };
      const span = W + 900;
      const scale = span / src.width;
      this.add.image(W / 2, laneMid + 40, SIEGE_BG).setOrigin(0.5, SIEGE_BG_GROUND_Y / src.height).setScale(scale).setDepth(-20);
      const bottom = laneMid + 40 + (src.height - SIEGE_BG_GROUND_Y) * scale;
      this.add.graphics().setDepth(-19).fillStyle(0x2a2116, 1).fillRect(-1200, bottom - 2, W + 2400, 1600);
    } else {
      this.drawFieldFallback();
    }
    for (const side of ['ally', 'enemy'] as const) {
      const me = siegeSide(side, W);
      if (this.textures.exists(SIEGE_MINE)) {
        const img = this.add.image(me.mineX, FIELD.laneTop + 34, SIEGE_MINE).setOrigin(0.5, 1 - SIEGE_ART.mine.groundFromBottom / SIEGE_ART.mine.h);
        img.setScale(SIEGE_MINE_H / img.height).setDepth(FIELD.laneTop - 30);
        if (side === 'enemy') img.setFlipX(true).setTint(0xd8c4ff);
      }
    }
    const allyKey = this.textures.exists(SIEGE_CASTLE_ALLY) ? SIEGE_CASTLE_ALLY : CASTLE_GATE;
    this.castleImg = this.add.image(FIELD.gateX - 10, FIELD.laneBottom - 30, allyKey).setOrigin(allyKey === CASTLE_GATE ? 0.67 : SIEGE_GATE_ALLY, 1);
    this.castleImg.setScale(SIEGE_CASTLE_H / this.castleImg.height).setDepth(FIELD.laneTop - 20);
    const foeX = W - FIELD.gateX + 10;
    if (this.textures.exists(SIEGE_CASTLE_FOE)) {
      this.foeCastleImg = this.add.image(foeX, FIELD.laneBottom - 30, SIEGE_CASTLE_FOE).setOrigin(SIEGE_GATE_FOE, 1);
    } else {
      this.foeCastleImg = this.add.image(foeX, FIELD.laneBottom - 30, allyKey).setOrigin(SIEGE_GATE_ALLY, 1).setFlipX(true).setTint(0x9a7ab8);
    }
    this.foeCastleImg.setScale(SIEGE_CASTLE_H / this.foeCastleImg.height).setDepth(FIELD.laneTop - 20);
    this.gateRing = this.add
      .image(FIELD.gateX + 10, laneMid, 'fx-shock')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffd86b)
      .setAlpha(0.18)
      .setScale(0.9, 0.32)
      .setDepth(2);
  }

  private drawField(): void {
    if (this.siegeFoe) {
      this.drawSiegeField();
      return;
    }
    if (this.textures.exists(DEFENSE_BG)) this.drawFieldPainting();
    else this.drawFieldFallback();
    this.placeCastle();
  }

  private drawFieldPainting(): void {
    this.cameras.main.setBackgroundColor(0x1b2414);
    const laneMid = (FIELD.laneTop + FIELD.laneBottom) / 2;
    const bg = this.add.image(0, laneMid, DEFENSE_BG).setOrigin(560 / 1584, 545 / 672).setScale(DEFENSE_BG_SCALE).setDepth(-20);
    this.textures.get(DEFENSE_BG).setFilter(Phaser.Textures.FilterMode.LINEAR);
    const bottom = laneMid + (bg.height - 545) * DEFENSE_BG_SCALE;
    const under = this.add.graphics().setDepth(-19);
    under.fillGradientStyle(0x1b2414, 0x1b2414, 0x1b2414, 0x1b2414, 0, 0, 0.9, 0.9);
    under.fillRect(-1200, FIELD.laneBottom + 30, FIELD.width + 2400, bottom - FIELD.laneBottom - 28);
    under.fillStyle(0x1b2414, 1).fillRect(-1200, bottom, FIELD.width + 2400, 1400);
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
  }

  // ------------------------------------------------------------ luồng trận

  private resetDeploy(): void {
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.fx.clear();
    this.army.reset();
    this.subHeroes.reset();
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.cloneRigs.forEach((r) => r.destroy());
    this.cloneRigs.clear();
    this.cloneStates.clear();
    this.arrows = [];
    this.waterBolts = [];
    this.arrowsGfx.clear();
    this.foeArmy?.reset();
    this.minerSprites.forEach((sp) => sp.destroy());
    this.minerSprites.clear();
    this.foeCastleImg?.clearTint().setAlpha(1).setAngle(0);
    this.bars.clear();
    this.statusGfx.clear();
    this.moonOverlay.setAlpha(0);
    this.endedAt = -1;
    const fs = fightSettings();
    this.sim = new DefenseSim({
      stage: this.stage,
      castleLevel: this.castleLevel,
      troopLevels: game().troops.levels(),
      troopPower: game().buildings.bonusTotal('forge', 'troopPower'),
      commander: this.leader ?? undefined,
      allies: this.allies,
      seed: (Math.random() * 1e9) | 0,
      waves: this.tile ? RAID_WAVES : undefined,
      autoSkill: fs.autoSkill,
      siege: this.siegeFoe ?? undefined,
    });
    if (this.siegeFoe) this.sim.setCommanderAuto(true);
    this.sim.setSpeed(fs.speed);
    this.phase = 'deploy';
    this.hud.setPhase('deploy');
    this.hud.update(this.sim);
    this.castleImg.clearTint();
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
    this.hud.setPhase('fight');
  }

  private onEnd(sim: DefenseSim): void {
    const r = sim.result!;
    let reward: ReturnType<typeof defenseReward> | null = null;
    if (this.siegeTile) {
      sfx.result(r.outcome === 'victory');
      this.resolveSiege(r.outcome === 'victory');
      this.hud.showResult(r, null, game().troops.maxPlayableStage);
      this.phase = 'result';
      // Tự chinh phạt: thắng thì sang ô kề có cấp thấp nhất đang đánh được
      const next = r.outcome === 'victory' && fightSettings().autoAdvance ? this.nextSiegeTile() : null;
      if (next) {
        toast(`Tự chinh phạt: sang ${next.name} (cấp ${next.level})`, 'info');
        this.time.delayedCall(2200, () => {
          if (this.sys.isActive() && this.phase === 'result' && fightSettings().autoAdvance) this.scene.restart({ stage: 1, siegeTile: next.id });
        });
      }
      return;
    }
    if (this.tile) {
      this.resolveHold(r.outcome === 'victory');
      this.hud.showResult(r, null, game().troops.maxPlayableStage);
      this.phase = 'result';
      return;
    }
    if (r.outcome === 'victory') {
      bus.emit('battle:victory', { source: 'defense', stage: r.stage });
      const ctx = game();
      if (ctx.troops.recordClear(r.stage)) {
        const rw = defenseReward(r.stage);
        const g = ctx.rewards.grant({ id: `defense:stage:${r.stage}`, source: 'defense', resources: rw.resources, xp: rw.xp, heroXp: rw.heroXp });
        if (g.granted) reward = rw;
      }
    }
    this.hud.showResult(r, reward, game().troops.maxPlayableStage);
    this.phase = 'result';
  }

  /** Thắng công thành thì chiếm ô (thưởng lần đầu như trận đấu trường cũ). Chỉ chạy một lần mỗi trận. */
  private resolveSiege(victory: boolean): void {
    const tile = this.siegeTile;
    if (!tile || this.siegeResolved) return;
    this.siegeResolved = true;
    if (!victory) return;
    const cq = game().territory.conquer(tile.id);
    if (cq) {
      bus.emit('battle:victory', { source: 'territory' });
      toast(cq.firstTime ? `Đã chiếm ${tile.name}! Đã cộng thưởng lần đầu vào kho` : `Đã chiếm lại ${tile.name}`, 'success');
    }
  }

  private nextSiegeTile(): TileDef | null {
    const terr = game().territory;
    const list = Object.values(terr.map.tiles)
      .filter((t) => terr.canAttack(t.id).ok)
      .sort((a, b) => a.level - b.level);
    return list[0] ?? null;
  }

  /**
   * Tự lính trong công thành: giữ 4 thợ mỏ, mua loại lính đang ít nhất mà đủ vàng,
   * đủ 8 lính thì ra lệnh Tấn công, còn 2 lính thì lui về Phòng thủ.
   */
  private tickSiegeAutoSummon(sim: DefenseSim): void {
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
    if (!fightSettings().autoSummon || this.phase !== 'fight' || sim.ended) return;
    if (this.siegeFoe) {
      this.tickSiegeAutoSummon(sim);
      return;
    }
    if (sim.time < sim.summonAt || sim.troops().length >= DEFENSE_MAX_TROOPS) return;
    if (!sim.enemies().length && !sim.pendingSpawns && sim.wave === 0 && sim.time < 1200) return;
    const ctx = game();
    const pick = pickAutoSummonKind({
      availableKinds: this.availableKinds,
      aliveKinds: sim.troops().map((t) => t.kind),
      levelOf: (k) => ctx.troops.level(k),
      resources: ctx.resources.all,
      reserveKnowledge: 20,
      reserveGold: 0,
    });
    if (pick !== null) this.trySummonKind(pick);
  }

  update(_t: number, delta: number): void {
    const sim = this.sim;
    if (!sim) return;
    const dt = Math.min(250, delta);
    if (this.phase === 'fight') {
      this.tickAutoSummon(sim);
      sim.advance(dt);
      if (sim.ended && this.endedAt < 0) this.endedAt = this.time.now;
      if (this.endedAt >= 0 && this.time.now - this.endedAt > POST_END_MS) this.onEnd(sim);
    }

    // Lãnh Địa Mặt Trăng phủ ánh trăng xanh dịu trên sân
    const targetMoon = sim.isMoonDomainActive() ? 1 : 0;
    this.moonOverlay.setAlpha(this.moonOverlay.alpha + (targetMoon - this.moonOverlay.alpha) * Math.min(1, dt / 240));

    this.followCamera(sim, dt);
    this.fx.update(sim.time);

    const events = sim.consumeEvents();
    this.handleEvents(sim, events);
    this.adapter.sync(sim, events);
    this.army.update(this.adapter, sim.time);
    if (this.foeArmy) {
      this.foeAdapter.sync(sim, events);
      this.foeArmy.update(this.foeAdapter, sim.time);
    }
    this.drawEnemies(sim);
    if (this.siegeFoe) this.drawMiners(sim);
    this.drawCommander(sim);
    this.subHeroes.update(sim.allyHeroes, sim.consumeAllyEvents(), this.bars, sim.time, true);
    this.drawClones(sim);
    this.drawProjectiles(sim);
    this.drawCastle(sim);
    this.hud.update(sim);
    this.siegePanel?.update(sim, this.phase === 'fight' && !sim.ended);
    this.menu.update({
      visible: this.phase === 'fight' && !sim.ended,
      count: sim.troops().length,
      waitMs: Math.max(0, sim.summonAt - sim.time),
      blocked: this.phase !== 'fight' || sim.ended,
    });
  }

  // ------------------------------------------------------------ hiệu ứng & âm thanh kỹ năng

  private handleEvents(sim: DefenseSim, events: DefenseEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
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
          const ally = this.siegeFoe ? sim.unit(ev.attacker)?.side === 'ally' : ev.kind >= 0;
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
          if (ev.side === 'enemy') this.fx.groundRing(ev.x, ev.y + 2, 0.7, 0x8a6cc4, 0, 0.6);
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
        this.fx.banner(e.x, e.y - 210, 'Long Thần Nhất Quyền');
        this.fx.groundRing(e.x, e.y + 2, 2.6, 0xffc94a, 0, 0.95);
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
      if (u.side !== 'enemy' || u.kind === MINER_KIND || u.kind >= 0) continue;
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
      if (u.alive) {
        const bw = u.enemyType === 'brute' ? 60 : 40;
        const bx = u.x - bw / 2;
        const by = u.y + 6;
        this.bars.fillStyle(0x100d18, 0.82).fillRoundedRect(bx - 1, by - 1, bw + 2, 6, 2);
        this.bars.fillStyle(0xe0566a, 1).fillRoundedRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 4, 1.5);

        if (t < u.stunnedUntil) {
          this.statusGfx.lineStyle(2, 0xffe066, 0.85).strokeEllipse(u.x, u.y - (u.enemyType === 'brute' ? 140 : 95), 34, 11);
        }
        if (t < u.burnUntil) {
          this.statusGfx.lineStyle(2, 0xff5a28, 0.75).strokeEllipse(u.x, u.y + 2, 42, 14);
        } else if (t < u.slowedUntil) {
          this.statusGfx.lineStyle(2, 0x4fd1c5, 0.7).strokeEllipse(u.x, u.y + 2, 42, 14);
        }
      }
    }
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
    if (!this.leader || this.leader.heroId !== 'wukong') return;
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
    if (acting) for (const e of sim.enemies()) if (Math.abs(e.x - c.x) < 160) depthY = Math.max(depthY, e.y + 0.5);
    let top: number;

    if (this.kaelRig) {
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
    } else if (this.wkRig) {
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
    } else if (this.shRig) {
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
        elapsedMs: elapsed,
        durationMs: dur,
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

  private drawProjectiles(sim: DefenseSim): void {
    const g = this.arrowsGfx;
    g.clear();
    const t = sim.time;
    this.arrows = this.arrows.filter((a) => t - a.t < ARROW_FLIGHT_MS);
    for (const a of this.arrows) {
      const p = Math.max(0, (t - a.t) / ARROW_FLIGHT_MS);
      const x = a.fromX + (a.x - a.fromX) * p;
      const y = a.fromY + (a.y - a.fromY) * p - Math.sin(p * Math.PI) * 60;
      const ang = Math.atan2(a.y - a.fromY - Math.cos(p * Math.PI) * 60 * Math.PI, a.x - a.fromX);
      g.lineStyle(3, 0xfff1c4, 0.95);
      g.lineBetween(x - Math.cos(ang) * 16, y - Math.sin(ang) * 16, x, y);
      g.fillStyle(0xffd86b, 1).fillCircle(x, y, 2.5);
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
    const has = this.textures.exists(SIEGE_MINER);
    for (const u of sim.units) {
      if (u.kind !== MINER_KIND) continue;
      const fade = u.alive ? 1 : Math.max(0, 1 - (t - u.deadAt) / 600);
      if (fade <= 0) continue;
      seen.add(u.id);
      if (!has) continue;
      let sp = this.minerSprites.get(u.id);
      if (!sp) {
        sp = this.add.sprite(u.x, u.y, SIEGE_MINER, 0).setOrigin(SIEGE_ART.miner.anchorX / SIEGE_ART.miner.cellW, SIEGE_ART.miner.anchorY / SIEGE_ART.miner.cellH);
        sp.setScale(SIEGE_MINER_SCALE);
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
    else this.castleImg.clearTint();
    const fc = sim.foeCastle;
    if (fc && this.foeCastleImg) {
      const fage = sim.time - fc.hurtAt;
      if (fc.hp <= 0) {
        // nhà chính địch sụp: chìm và tối dần
        this.foeCastleImg.setTint(0x6a5a5a).setAlpha(Math.max(0.35, this.foeCastleImg.alpha - 0.01)).setAngle(-3);
      } else if (fage >= 0 && fage < 160) this.foeCastleImg.setTint(0xff9a8a);
      else if (this.textures.exists(SIEGE_CASTLE_FOE)) this.foeCastleImg.clearTint();
    }
    const pulse = 0.14 + 0.06 * Math.sin(sim.time / 300);
    this.gateRing.setAlpha(this.phase === 'fight' ? pulse : 0.1);
  }
}
