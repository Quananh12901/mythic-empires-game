import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { ArmyRenderer, preloadArmyAssets, type ArmySource, type TroopView } from '../battle/ArmyRenderer';
import type { TroopVisualEvent } from '../battle/BattleSim';
import { DefenseSim, type DefenseEvent, type DefenseUnit } from '../battle/DefenseSim';
import { EnemyRig } from '../battle/EnemyRig';
import { ensureForestSheets, SheetRig } from '../battle/SheetRig';
import type { ForestUnitId } from '../config/forest';
import { FightFx } from '../battle/FightFx';
import { createFightTextures } from '../battle/fightTextures';
import { HeroSheetRig, isSheetHero, preloadSheetHero, type SheetHeroAnim } from '../battle/HeroSheetRig';
import { KaelRig } from '../battle/KaelRig';
import { WukongRig } from '../battle/WukongRig';
import { civTroops, TROOP_DEFS } from '../config/army';
import { textureFor } from '../config/buildings';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import { VANLONG_TUNING, vanlongGrow } from '../config/vanlong';
import { CIVS } from '../config/civilizations';
import { COMMANDER, COMMANDER_KIND, DEFENSE_MAX_TROOPS, defenseReward, FIELD, type EnemyType } from '../config/defense';
import { formKey, HEROES, heroTierOf, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import { WUKONG_TUNING } from '../config/wukong';
import { raidStage, RAID_WAVES, type TileDef } from '../config/territory';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { actionPose } from '../heroes/actions';
import { restPose } from '../heroes/combo';
import { allFrames, preloadKaelFrames } from '../heroes/kaelArt';
import { allWukongFrames, preloadWukongFrames, wukongFrameFor } from '../heroes/wukongArt';
import { SummonMenu } from '../ui/army/SummonMenu';
import { DefenseHud } from '../ui/defense/DefenseHud';
import { toast } from '../ui/Toast';
import { activeKingdomCiv } from '../world/BuildingArt';

/**
 * Màn bảo vệ thành. Dữ liệu trận nằm trong DefenseSim. Cảnh chỉ đọc cấp lính và cấp Thành chính lúc vào trận,
 * trừ tài nguyên mỗi lần gọi lính, và ghi nhận qua màn (kèm thưởng lần đầu) khi thắng.
 * Tướng dẫn đầu đội hình ra trận làm tướng thống lĩnh, vẽ bằng đúng bộ tranh của tướng đó.
 */

export interface DefenseData {
  stage: number;
  /** Mã ô đang bị phản công: trận giữ ô 3 đợt, thắng thì giữ ô, thua hoặc rút lui thì mất ô. */
  tile?: string;
}

const ENEMY_BASE = 0.55;
const DEFENSE_UNITS: ForestUnitId[] = ['shadowSoldier', 'shadowRunner', 'shadowBrute'];
const ENEMY_SHEET: Record<EnemyType, { id: ForestUnitId; heightPx: number }> = {
  grunt: { id: 'shadowSoldier', heightPx: 118 },
  runner: { id: 'shadowRunner', heightPx: 106 },
  brute: { id: 'shadowBrute', heightPx: 175 },
};
const POST_END_MS = 1400;
/** Bề ngang sân nhìn thấy: màn hẹp và màn rộng. Camera đi theo tuyến giao tranh, kéo để xem chỗ khác. */
const NARROW_VIEW_W = 580;
const WIDE_VIEW_W = 1250;
const ARROW_FLIGHT_MS = 260;
/**
 * Tranh nền sân (gói tranh 06/12): đường đất trong tranh (y 480 đến 610) trùng làn quái đi, mép phải đường
 * thành phía trái tranh (x 560) đặt ở mép trái sân nên phần thành vẽ sẵn nằm ngoài khung nhìn.
 */
const DEFENSE_BG = 'bg-defense';
const DEFENSE_BG_SCALE = 1.66;
const CASTLE_GATE = 'castle-gate';
/** Cỡ vẽ tướng thống lĩnh: Kael theo cỡ đấu trường, Ngộ Không theo tỉ lệ riêng. */
const KAEL_BASE = 0.55;
const WUKONG_SCALE = WUKONG_TUNING.scale.arena * 0.92;

/** Chuyển trạng thái DefenseSim sang dạng ArmyRenderer đọc được (dùng chung hình lính với đấu trường). */
class ArmyAdapter implements ArmySource {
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
    this.troops = sim.troops().map((u) => {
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
    this.foes = sim.enemies();
    this.weakened.clear();
    for (const e of this.foes) if (e.weakenUntil > sim.time) this.weakened.set(e.id, e.weakenUntil);
    for (const ev of events) {
      if (ev.type === 'summon') this.evs.push({ type: 'summon', t: ev.t, troopId: ev.unit, kind: ev.kind, x: ev.x, y: ev.y });
      else if (ev.type === 'hit' && ev.kind >= 0) {
        const a = sim.unit(ev.attacker);
        this.evs.push({ type: 'impact', t: ev.t, troopId: ev.attacker, kind: ev.kind, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, facing: a?.facing ?? 1, hitPositions: ev.hits });
      } else if (ev.type === 'heal') this.evs.push({ type: 'heal', t: ev.t, troopId: ev.unit, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y, amount: ev.amount });
      else if (ev.type === 'death' && ev.side === 'ally') {
        const u = sim.unit(ev.unit);
        if (u && !u.hero) this.evs.push({ type: 'dissolve', t: ev.t, troopId: u.id, kind: u.kind, x: ev.x, y: ev.y, facing: u.facing });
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
  /** Tướng thống lĩnh: tướng dẫn đầu đội hình và cấp lúc vào trận. */
  private leader: { heroId: HeroId; level: number } | null = null;
  private kaelRig: KaelRig | null = null;
  private wkRig: WukongRig | null = null;
  private shRig: HeroSheetRig | null = null;
  private auraRing!: Phaser.GameObjects.Image;
  private cmdState: { state: string; since: number } = { state: 'idle', since: 0 };
  private phase: 'deploy' | 'fight' | 'result' = 'deploy';
  private hud!: DefenseHud;
  private menu!: SummonMenu;
  private fx!: FightFx;
  private army!: ArmyRenderer;
  private adapter = new ArmyAdapter();
  private enemyRigs = new Map<number, EnemyRig>();
  private sheetRigs = new Map<number, SheetRig>();
  private bars!: Phaser.GameObjects.Graphics;
  private arrowsGfx!: Phaser.GameObjects.Graphics;
  private arrows: { t: number; fromX: number; fromY: number; x: number; y: number }[] = [];
  private castleImg!: Phaser.GameObjects.Image;
  private gateRing!: Phaser.GameObjects.Image;
  private endedAt = -1;
  private narrow = false;
  private camX = 0;
  private camY = 0;
  private dragFrom: { x: number; camX: number } | null = null;
  private manualCamUntil = 0;
  private offBus: (() => void)[] = [];

  constructor() {
    super('Defense');
  }

  init(data: DefenseData): void {
    const t = game().troops;
    const tile = data?.tile ? game().territory.tile(data.tile) : undefined;
    const raided = !!tile && game().territory.isRaided(tile.id);
    this.tile = raided ? tile! : null;
    this.holdResolved = false;
    // Giữ ô: màn theo cấp đề xuất của ô, không bị giới hạn bởi màn đã mở.
    this.stage = this.tile ? raidStage(this.tile.level) : Math.min(t.maxPlayableStage, Math.max(1, Math.floor(data?.stage ?? 1)));
    this.castleLevel = Math.max(1, game().buildings.highestLevel('townhall'));
    const heroes = game().heroes;
    const lead = heroes.activeTeam()[0];
    this.leader = lead ? { heroId: lead, level: heroes.level(lead) } : null;
  }

  preload(): void {
    preloadArmyAssets(this);
    if (!this.textures.exists(DEFENSE_BG)) this.load.image(DEFENSE_BG, 'assets/backgrounds/bg_defense.webp');
    if (!this.textures.exists(CASTLE_GATE)) this.load.image(CASTLE_GATE, 'assets/backgrounds/castle_gate.webp');
    // Quái là bóng của Kael (bậc V và Long Hóa), chỉ tải các khung đó.
    preloadKaelFrames(
      this,
      allFrames().filter((f) => f.startsWith('t5_') || f.startsWith('dragon_')),
    );
    // Tranh của tướng thống lĩnh theo bậc hiện tại.
    const lead = this.leader;
    if (lead?.heroId === 'kael') {
      const form = formKey(heroTierOf(lead.level));
      preloadKaelFrames(this, allFrames().filter((f) => f.startsWith(`${form}_`)));
    } else if (lead?.heroId === 'wukong') {
      preloadWukongFrames(this, allWukongFrames(), [heroTierOf(lead.level, HEROES.wukong)]);
    } else if (lead && isSheetHero(lead.heroId)) {
      preloadSheetHero(this, lead.heroId, [heroTierOf(lead.level, HEROES[lead.heroId])], false);
    }
  }

  create(): void {
    createFightTextures(this);
    this.drawField();
    this.fx = new FightFx(this, 5000, 2);
    this.bars = this.add.graphics().setDepth(4800);
    this.arrowsGfx = this.add.graphics().setDepth(4700);
    this.army = new ArmyRenderer(this, this.fx);
    this.auraRing = this.add.image(0, 0, 'fx-shock').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(3);
    if (this.leader?.heroId === 'kael') this.kaelRig = new KaelRig(this, KAEL_BASE);
    else if (this.leader?.heroId === 'wukong') this.wkRig = new WukongRig(this);
    else if (this.leader && isSheetHero(this.leader.heroId)) this.shRig = new HeroSheetRig(this, this.leader.heroId);
    this.hud = new DefenseHud(
      document.body,
      {
        onStart: () => this.startFight(),
        onSpeed: (s) => this.sim?.setSpeed(s),
        onLeave: () => this.leave(),
        onReplay: () => this.resetDeploy(),
        onStage: (s) => this.scene.restart({ stage: s }),
      },
      this.stage,
      game().troops.maxPlayableStage,
      this.castleLevel,
      this.leader,
      this.tile ? { tileName: this.tile.name, waves: RAID_WAVES } : null,
    );
    const activeCiv = activeKingdomCiv();
    this.menu = new SummonMenu(this.hud.root, {
      kinds: (activeCiv ? civTroops(activeCiv) : TROOP_DEFS).map((d) => d.kind),
      firstKey: 1,
      collapsible: false,
      cap: DEFENSE_MAX_TROOPS,
      onSummon: (kind) => {
        const sim = this.sim;
        if (this.phase !== 'fight' || !sim || !sim.canSummon(kind)) return false;
        if (!game().troops.paySummon(kind)) return false;
        return sim.summon(kind);
      },
    });
    const refresh = () => this.menu.refreshCosts();
    this.offBus.push(bus.on('resources:changed', refresh), bus.on('army:changed', refresh));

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

  private cleanup(): void {
    this.scale.off('resize', this.fit, this);
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.offBus.forEach((off) => off());
    this.offBus = [];
    this.army?.destroy();
    this.menu?.destroy();
    this.hud?.destroy();
    this.fx?.clear();
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.kaelRig?.destroy();
    this.wkRig?.destroy();
    this.shRig?.destroy();
    this.kaelRig = null;
    this.wkRig = null;
    this.shRig = null;
  }

  /** Chốt kết quả giữ ô một lần. Rút lui giữa trận tính là thua. */
  private resolveHold(victory: boolean): void {
    if (!this.tile || this.holdResolved) return;
    this.holdResolved = true;
    const t = game().territory;
    const name = this.tile.name;
    if (!t.resolveRaid(victory, this.tile.id)) return;
    toast(victory ? `Giữ được ${name}!` : `Đã mất ${name}`, victory ? 'success' : 'error');
  }

  private leave(): void {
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
    // cho camera đi quá điểm quái xuất hiện một đoạn (nền cỏ trải tới 1700) để trận ở cuối sân không dính mép màn
    return Math.min(FIELD.width + 100 - half, Math.max(half - 40, x));
  }

  private fit(): void {
    const cam = this.cameras.main;
    const W = this.scale.width;
    const H = this.scale.height;
    const narrow = window.innerWidth < 760;
    this.narrow = narrow;
    const viewW = (this.viewW = narrow ? NARROW_VIEW_W : WIDE_VIEW_W);
    // chừa chỗ cho thanh trên và thanh gọi lính phía dưới
    const viewH = FIELD.laneBottom - FIELD.laneTop + (narrow ? 520 : 420);
    const zoom = Math.min(W / viewW, H / viewH);
    cam.setZoom(zoom);
    // Đường đi nằm hơi thấp, ngay trên thanh gọi lính; phía trên là thành và trời.
    const visibleH = H / zoom;
    this.camY = (FIELD.laneTop + FIELD.laneBottom) / 2 - visibleH * (narrow ? 0.16 : 0.1);
    this.camX = this.clampCam(0);
    cam.centerOn(this.camX, this.camY);
  }

  /** Camera theo tuyến giao tranh, trừ khi người chơi vừa kéo màn hình. */
  private followCamera(sim: DefenseSim, dt: number): void {
    if (this.time.now > this.manualCamUntil) {
      const foes = sim.enemies();
      const allies = sim.allies();
      const enemyFront = foes.length ? Math.min(...foes.map((e) => e.x)) : FIELD.gateX + 400;
      const allyFront = allies.length ? Math.max(...allies.map((a) => a.x)) : FIELD.gateX;
      // tuyến giao tranh nằm hơi lệch phải giữa màn, chừa chỗ thấy quái đang kéo tới
      let target = Math.min(enemyFront, allyFront + 200) - this.viewW * (this.narrow ? 0.2 : 0.15);
      // luôn giữ tướng thống lĩnh trong khung nhìn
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

  private drawField(): void {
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
    // Dưới mép tranh nối bằng cỏ tối dần, để thanh gọi lính phía dưới dễ đọc.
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
        // đường đất quái đi qua (bắt đầu sau vùng chuyển mượt phía trên)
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
      // Thành có cổng vẽ tay: cổng ở mặt phải dưới (khoảng 67% bề ngang, 82% chiều cao tranh) trùng FIELD.gateX.
      this.castleImg = this.add.image(FIELD.gateX - 40, FIELD.laneBottom - 34, CASTLE_GATE).setOrigin(0.67, 1);
      this.castleImg.setScale(360 / this.castleImg.height);
    } else {
      // Không có tranh thành: dùng tranh Thành chính theo bậc và nền văn minh hiện tại.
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
    this.enemyRigs.forEach((r) => r.destroy());
    this.enemyRigs.clear();
    this.sheetRigs.forEach((r) => r.destroy());
    this.sheetRigs.clear();
    this.arrows = [];
    this.arrowsGfx.clear();
    this.bars.clear();
    this.endedAt = -1;
    this.sim = new DefenseSim({
      stage: this.stage,
      castleLevel: this.castleLevel,
      troopLevels: game().troops.levels(),
      troopPower: game().buildings.bonusTotal('forge', 'troopPower'),
      commander: this.leader ?? undefined,
      seed: (Math.random() * 1e9) | 0,
      waves: this.tile ? RAID_WAVES : undefined,
    });
    this.phase = 'deploy';
    this.hud.setPhase('deploy');
    this.hud.update(this.sim);
    this.castleImg.clearTint();
  }

  private startFight(): void {
    sfx.unlock();
    sfx.ui();
    if (!this.sim || this.sim.ended) this.resetDeploy();
    this.phase = 'fight';
    this.hud.setPhase('fight');
  }

  private onEnd(sim: DefenseSim): void {
    const r = sim.result!;
    let reward: ReturnType<typeof defenseReward> | null = null;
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
        const g = ctx.rewards.grant({ id: `defense:stage:${r.stage}`, source: 'defense', resources: rw.resources, xp: rw.xp });
        if (g.granted) reward = rw;
      }
    }
    this.hud.showResult(r, reward, game().troops.maxPlayableStage);
    this.phase = 'result';
  }

  update(_t: number, delta: number): void {
    const sim = this.sim;
    if (!sim) return;
    const dt = Math.min(250, delta);
    if (this.phase === 'fight') {
      sim.advance(dt);
      if (sim.ended && this.endedAt < 0) this.endedAt = this.time.now;
      if (this.endedAt >= 0 && this.time.now - this.endedAt > POST_END_MS) this.onEnd(sim);
    }
    this.followCamera(sim, dt);
    this.fx.update(sim.time);

    const events = sim.consumeEvents();
    this.handleEvents(events);
    this.adapter.sync(sim, events);
    this.army.update(this.adapter, sim.time);
    this.drawEnemies(sim);
    this.drawCommander(sim);
    this.drawArrows(sim);
    this.drawCastle(sim);
    this.hud.update(sim);
    this.menu.update({
      visible: this.phase === 'fight' && !sim.ended,
      count: sim.troops().length,
      waitMs: Math.max(0, sim.summonAt - sim.time),
      blocked: this.phase !== 'fight' || sim.ended,
    });
  }

  private handleEvents(events: DefenseEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'hit': {
          if (ev.kind === COMMANDER_KIND) {
            this.fx.number(ev.x, ev.y - 96, String(ev.damage), ev.strike ? 'big' : 'normal');
            this.fx.spark(ev.x, ev.y - 50, ev.fromX <= ev.x ? 'R' : 'L', ev.strike ? 1.3 : 0.8, ev.fromX <= ev.x ? 1 : -1);
            if (ev.strike) {
              this.fx.groundRing(ev.x, ev.y + 2, 1.6, this.leaderColor());
              this.fx.dust(ev.x, ev.y, 8, 1);
              sfx.ui();
            }
            break;
          }
          const ally = ev.kind >= 0;
          this.fx.number(ev.x, ev.y - (ally ? 96 : 70), String(ev.damage), ally ? 'normal' : 'enemy');
          if (!ally) this.fx.spark(ev.x, ev.y - 40, 'enemy', 0.6, -1);
          break;
        }
        case 'commander':
          if (ev.state === 'down') this.fx.groundRing(ev.x, ev.y + 2, 1.2, 0x8a6cc4, 0, 0.7);
          else this.fx.groundRing(ev.x, ev.y + 2, 1.4, this.leaderColor());
          break;
        case 'arrow':
          this.arrows.push({ t: ev.t, fromX: ev.fromX, fromY: ev.fromY, x: ev.x, y: ev.y - 50 });
          break;
        case 'castle':
          this.fx.number(FIELD.castleX + 40, FIELD.laneTop - 170, String(ev.damage), 'enemy');
          break;
        case 'wave':
          sfx.ui();
          break;
        case 'death':
          if (ev.side === 'enemy') this.fx.groundRing(ev.x, ev.y + 2, 0.7, 0x8a6cc4, 0, 0.6);
          break;
        default:
          break;
      }
    }
  }

  private drawEnemies(sim: DefenseSim): void {
    const t = sim.time;
    const seen = new Set<number>();
    this.bars.clear();
    for (const u of sim.units) {
      if (u.side !== 'enemy') continue;
      seen.add(u.id);
      const acting = t >= u.actionStart && t < u.actionEnd;
      const spec = u.enemyType ? ENEMY_SHEET[u.enemyType] : null;
      if (spec && SheetRig.available(spec.id)) {
        // Nếu trước đó lỡ tạo EnemyRig tạm thì dọn đi.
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

  private leaderColor(): number {
    // Vân Long đánh bằng nước: vòng sáng màu ngọc thay cho màu nền văn minh
    if (this.leader?.heroId === 'vanlong') return 0x3fd0c9;
    const civ = this.leader ? HEROES[this.leader.heroId].civ : 'longtoc';
    return parseInt(CIVS[civ].color.slice(1), 16);
  }

  /** Tướng thống lĩnh: hình đúng bậc, hào quang dưới chân và thanh máu vàng. */
  private drawCommander(sim: DefenseSim): void {
    const c = sim.commander;
    const lead = this.leader;
    if (!c || !lead) return;
    const t = sim.time;
    const acting = c.alive && t >= c.actionStart && t < c.actionEnd;
    const fadeOut = c.alive ? 1 : Math.max(0, 1 - (t - c.deadAt) / 700);
    const hurtAge = t - c.hurtAt;
    let depthY = c.y;
    if (acting) for (const e of sim.enemies()) if (Math.abs(e.x - c.x) < 160) depthY = Math.max(depthY, e.y + 0.5);
    let top: number;
    if (this.kaelRig) {
      const hand = c.swings % 2 ? 'L' : 'R';
      const pose = acting ? actionPose('basic', t - c.actionStart, hand) : restPose();
      this.kaelRig.update({
        depthY,
        form: formKey(heroTierOf(lead.level)),
        pose,
        x: c.x,
        y: c.y,
        facing: c.facing,
        scale: 1,
        time: t,
        moving: c.moving,
        hurt: hurtAge < 120 ? 0.4 * (1 - hurtAge / 120) : 0,
        alpha: fadeOut,
      });
      this.kaelRig.setVisible(fadeOut > 0);
      top = this.kaelRig.height(1);
    } else if (this.wkRig) {
      const state = acting ? 'staff' : c.moving ? 'run' : 'idle';
      if (this.cmdState.state !== state || (acting && this.cmdState.since !== c.actionStart)) this.cmdState = { state, since: acting ? c.actionStart : t };
      this.wkRig.update({
        frame: wukongFrameFor(state, t - this.cmdState.since),
        tier: heroTierOf(lead.level, HEROES.wukong),
        x: c.x,
        y: c.y,
        facing: c.facing,
        scale: WUKONG_SCALE,
        alpha: fadeOut,
        hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
        time: t,
        depthY,
      });
      this.wkRig.setVisible(fadeOut > 0);
      top = this.wkRig.height(WUKONG_SCALE);
    } else if (this.shRig) {
      const anim: SheetHeroAnim = acting ? 'basic' : c.moving ? 'run' : 'idle';
      if (this.cmdState.state !== anim || (acting && this.cmdState.since !== c.actionStart)) {
        this.cmdState = { state: anim, since: acting ? c.actionStart : t };
      }
      const sc =
        lead.heroId === 'lubu'
          ? LUBU_TUNING.scale.defense
          : lead.heroId === 'diepham'
            ? DIEPHAM_TUNING.scale.defense
            : lead.heroId === 'vanlong'
              ? VANLONG_TUNING.scale.defense * vanlongGrow(heroTierOf(lead.level, HEROES.vanlong))
              : CHUCUOI_TUNING.scale.defense;
      this.shRig.update({
        tier: heroTierOf(lead.level, HEROES[lead.heroId]),
        anim,
        elapsedMs: t - this.cmdState.since,
        durationMs: c.actionEnd - c.actionStart,
        x: c.x,
        y: c.y,
        facing: c.facing,
        scale: sc,
        alpha: fadeOut,
        hurt: hurtAge < 120 ? 1 - hurtAge / 120 : 0,
        time: t,
        depthY,
      });
      this.shRig.setVisible(fadeOut > 0);
      top = this.shRig.height(sc);
    } else return;

    // hào quang: vòng mờ đúng bán kính tăng công
    const color = this.leaderColor();
    const ringW = this.auraRing.width || 1;
    this.auraRing
      .setPosition(c.x, c.y + 4)
      .setTint(color)
      .setScale((COMMANDER.auraRadius * 2) / ringW, (COMMANDER.auraRadius * 0.7) / ringW)
      .setAlpha(c.alive && this.phase !== 'result' ? 0.1 + 0.04 * Math.sin(t / 260) : 0);
    if (c.alive) {
      const bw = 64;
      const bx = c.x - bw / 2;
      const by = c.y - top - 14;
      this.bars.fillStyle(0x100d18, 0.85).fillRoundedRect(bx - 1, by - 1, bw + 2, 7, 2);
      this.bars.fillStyle(0xffc94a, 1).fillRoundedRect(bx, by, bw * Math.max(0, c.hp / c.maxHp), 5, 2);
    }
  }

  private drawArrows(sim: DefenseSim): void {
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
  }

  private drawCastle(sim: DefenseSim): void {
    const age = sim.time - sim.castle.hurtAt;
    if (age >= 0 && age < 160) this.castleImg.setTint(0xff9a8a);
    else this.castleImg.clearTint();
    const pulse = 0.14 + 0.06 * Math.sin(sim.time / 300);
    this.gateRing.setAlpha(this.phase === 'fight' ? pulse : 0.1);
  }
}
