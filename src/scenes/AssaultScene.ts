/**
 * Cảnh Đánh làng: thả quân quanh làng địch, tướng thống lĩnh dùng chiêu như các trận khác, phá làng lấy sao và của cải.
 * Dữ liệu trận nằm trong AssaultSim; làng, đạn, biến cố vẽ ở các module trong scenes/assault.
 */
import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { ArmyRenderer, preloadArmyAssets } from '../battle/ArmyRenderer';
import { AssaultSim } from '../battle/assault/AssaultSim';
import { AutoRaid } from '../battle/assault/autoRaid';
import { STEP_X, toField } from '../battle/assault/grid';
import type { DefenseUnit } from '../battle/DefenseSim';
import { fightSettings } from '../battle/fightSettings';
import { preloadFighters } from '../battle/heroArt';
import { preloadShikigami } from '../battle/ShikigamiRenderer';
import { preloadSpells } from '../battle/SpellArt';
import { SubHeroRenderer } from '../battle/SubHeroRenderer';
import { civTroops } from '../config/army';
import { VILLAGE_COUNT, villageHeroLevel, villageSpec, villageTroopLevel, type RaidArmy, type VillageSpec } from '../config/assault';
import { CAMERA } from '../config/constants';
import type { AfterBattle } from '../config/expedition';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import type { RaidPayout } from '../systems/AssaultManager';
import { buildVillage, type VillagePlan } from '../systems/villageGen';
import { AssaultHud, samePick, type RaidPick } from '../ui/assault/AssaultHud';
import { closeAllModals, confirmDialog } from '../ui/Modal';
import { CameraController } from '../world/CameraController';
import { drawInfo, infoText } from './assault/info';
import * as raidEvents from './assault/events';
import { RaidAdapter, type AssaultData } from './assault/shared';
import { ShotView } from './assault/shots';
import { FIELD_H, FIELD_W, preloadVillage, RAID_AREA, VillageView } from './assault/village';
import { FOE_TINT, POST_END_MS, shikiSource } from './defense/shared';
import { drawWaterBolts } from './defense/structures';
import * as unitDraw from './defense/units';
import { HeroFieldScene } from './HeroFieldScene';

/** Giữ ngón tay chừng này rồi quân bắt đầu được thả liên tục, mỗi người cách nhau POUR_MS. */
const HOLD_MS = 230;
const POUR_MS = 110;
/** Mức phóng (px CSS trên một px sân) lúc mới vào, và mức gần nhất khi bắt đầu điều khiển tướng. */
const START_ZOOM = { min: 0.13, max: 0.42 };
/** Độ phóng lúc lái tướng: màn hẹp thì đứng xa hơn để vẫn thấy chừng 1250 px sân. */
const PILOT_ZOOM = { min: 0.3, max: 0.42, view: 1250 };
/** Kéo sân xong thì máy quay chờ chừng này rồi mới quay về theo tướng. */
const PAN_REST_MS = 4000;
/** Vào trận bằng nút Tự đánh: cho người chơi nhìn làng một lúc rồi máy mới thả quân. */
const AUTO_WAIT_MS = 1100;

/** Một lần đặt ngón tay (hoặc chuột) xuống sân. */
interface Press {
  id: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  at: number;
  /** Tốc độ kéo gần nhất, để thả tay thì sân trượt thêm một đoạn. */
  vx: number;
  vy: number;
  movedAt: number;
  kind: 'pending' | 'pan' | 'pour' | 'done';
  next: number;
}

export class AssaultScene extends HeroFieldScene {
  sim: AssaultSim | null = null;
  hud!: AssaultHud;
  village!: VillageView;
  shots!: ShotView;

  private no = 1;
  private spec!: VillageSpec;
  private plan!: VillagePlan;
  private raiders: RaidArmy = {};
  private ctl!: CameraController;
  private adapter = new RaidAdapter();
  private foeAdapter = new RaidAdapter('enemy');
  private boltGfx!: Phaser.GameObjects.Graphics;
  private infoGfx!: Phaser.GameObjects.Graphics;

  private pick: RaidPick | null = null;
  private press: Press | null = null;
  private warnAt = 0;
  private auto: AutoRaid | null = null;
  private autoAt = Infinity;
  /** Công trình đang xem tầm bắn. */
  private info: { index: number; until: number } | null = null;

  /** Phần sân bị thanh trên và dải thẻ che (px CSS). */
  private band = { top: 0, bottom: 0 };
  private bandAt = 0;
  private zoomTo: number | null = null;
  private zoomHome = 0;
  private lastDpr = 1;

  private endedAt = -1;
  private payout: { pay: RaidPayout; had: number } | null = null;

  constructor() {
    super('Assault');
  }

  private get dpr(): number {
    return (this.registry.get('dpr') as number | undefined) ?? 1;
  }

  // ------------------------------------------------------------ vào trận

  init(data: AssaultData): void {
    const { assault, heroes, data: save } = game();
    this.no = Phaser.Math.Clamp(Math.floor(data?.village ?? 1), 1, assault.maxPlayable);
    this.spec = villageSpec(this.no, save.civ ?? null);
    this.plan = buildVillage(this.spec);
    this.raiders = assault.army();
    this.readTeam();
    if (!this.leader) {
      const id = heroes.leader();
      this.leader = { heroId: id, level: heroes.level(id) || 1 };
    }
    this.phase = 'deploy';
    this.piloting = false;
    this.manualCamUntil = 0;
    this.pick = null;
    this.press = null;
    this.warnAt = 0;
    this.auto = null;
    this.autoAt = data?.auto ? 0 : Infinity;
    this.info = null;
    this.bandAt = 0;
    this.zoomTo = null;
    this.zoomHome = 0;
    this.endedAt = -1;
    this.payout = null;
    this.waterBolts = [];
  }

  /** Lính giữ làng: của phe chủ làng, làng biên giới thì kiếm sĩ và cung thủ. */
  private get garrisonKinds(): number[] {
    return this.spec.civ ? civTroops(this.spec.civ).map((d) => d.kind) : [1, 2];
  }

  private get keepers(): TeamMemberSpec[] {
    return this.spec.hero ? [this.spec.hero] : [];
  }

  preload(): void {
    this.load.on(Phaser.Loader.Events.PROGRESS, this.reportLoading, this);
    preloadSpells(this);
    preloadVillage(this, this.plan);
    preloadArmyAssets(this, [...Object.keys(this.raiders).map(Number), ...this.garrisonKinds]);
    const fighters = [...this.squad, ...this.keepers];
    preloadFighters(this, fighters);
    if (fighters.some((m) => m.heroId === 'megumi')) preloadShikigami(this);
  }

  private makeSim(): AssaultSim {
    const { assault, troops, buildings, heroes, equipment } = game();
    const fs = fightSettings();
    const sim = new AssaultSim({
      plan: this.plan,
      heroRef: villageHeroLevel(this.no),
      army: this.raiders,
      troopLevels: troops.levels(),
      troopPower: buildings.bonusTotal('forge', 'troopPower'),
      squad: this.squad,
      garrison: { level: villageTroopLevel(this.no), kinds: this.garrisonKinds },
      keepers: this.keepers,
      loot: assault.loot(this.no),
      seed: this.spec.seed,
      autoSkill: true,
      shikigami: heroes.shikigami(),
      items: equipment.specsFor(this.squad.map((m) => m.heroId)),
    });
    sim.setSpeed(fs.speed);
    return sim;
  }

  create(): void {
    this.createHeroLayers(FIELD_W, FIELD_H);
    this.moonOverlay.clear().fillStyle(0x0b223d, 0.42).fillRect(RAID_AREA.x, RAID_AREA.y, RAID_AREA.w, RAID_AREA.h);
    this.foeArmy = new ArmyRenderer(this, this.fx, FOE_TINT);
    this.guardHeroes = new SubHeroRenderer(this, this.fx, 'defense');
    this.boltGfx = this.add.graphics().setDepth(4690);
    this.infoGfx = this.add.graphics().setDepth(2);
    const sim = this.makeSim();
    this.sim = sim;
    this.village = new VillageView(this, this.fx, sim);
    this.shots = new ShotView(this);

    this.hud = new AssaultHud(
      document.body,
      {
        onSpeed: (s) => this.sim?.setSpeed(s),
        onAutoSkill: (on) => {
          if (this.piloting) this.sim?.setAutoSkill(on);
        },
        onSelectHero: (heroId) => this.selectControlledHero(heroId),
        onCombo: () => this.sim?.requestCombo(),
        onSkill1: () => this.sim?.requestSkill1(),
        onSkill2: () => this.sim?.requestSkill2(),
        onSkill3: () => this.sim?.requestSkill3(),
        onUltimate: () => this.sim?.requestUltimate(),
        onTransform: () => this.sim?.requestTransform(),
        onShiki: (id) => {
          if (this.phase === 'fight') this.sim?.requestShiki(id);
        },
        onPilotShiki: () => this.togglePilotShiki(),
        onChannel: () => {
          if (this.phase === 'fight') this.sim?.requestChannel();
        },
        onMahoragaSkill: (slot) => this.sim?.requestMahoragaSkill(slot),
        onCard: (card) => this.tapCard(card),
        onAutoDeploy: (on) => this.setAuto(on),
        onReplay: () => bus.emit('ui:enterAssault', { village: this.no }),
        onNext: () => bus.emit('ui:enterAssault', { village: this.no + 1 }),
        onLeave: (open) => this.leave(open),
      },
      { no: this.no, name: this.spec.name, loot: sim.raid.loot, army: this.raiders, auto: this.autoAt === 0 },
      this.leader,
      this.squad,
    );

    this.lastDpr = this.dpr;
    this.ctl = new CameraController(this, this.lastDpr, RAID_AREA);
    this.frameVillage();
    if (this.autoAt === 0) this.autoAt = this.time.now + AUTO_WAIT_MS;
    this.setPick(this.autoAt < Infinity ? null : this.nextPick());

    this.bindHeroKeys();
    this.bindPicks();
    this.bindPointer();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', this.cleanup, this);
    bus.emit('battle:loaded');
  }

  private cleanup(): void {
    this.scale.off('resize', this.fit, this);
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.auto = null;
    this.destroyHeroLayers();
    this.hud?.destroy();
  }

  // ------------------------------------------------------------ thẻ quân và thả quân

  private setPick(pick: RaidPick | null): void {
    this.pick = pick;
    this.hud.setPick(pick);
  }

  /** Thẻ kế tiếp còn dùng được: lính trước, hết lính thì tới tướng chưa ra sân. */
  private nextPick(): RaidPick | null {
    const sim = this.sim!;
    const kind = Object.keys(sim.left).map(Number).find((k) => sim.left[k] > 0);
    if (kind !== undefined) return { kind };
    const [hero] = sim.waiting;
    return hero ? { hero } : null;
  }

  /** Chạm một thẻ: cầm thẻ để thả, hoặc điều khiển tướng đã ở trên sân. */
  private tapCard(card: RaidPick): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    sfx.unlock();
    if ('hero' in card && !sim.waiting.has(card.hero)) {
      const steering = this.piloting && sim.cmdState?.heroId === card.hero;
      // Đang cầm thẻ lính mà chạm lại khung tướng đang lái là quay về lái tướng, không phải thôi lái.
      if (steering && this.pick) {
        this.setPick(null);
        sfx.ui();
        return;
      }
      this.setPick(null);
      this.selectControlledHero(card.hero);
      return;
    }
    if ('kind' in card && !sim.left[card.kind]) return;
    this.setPick(samePick(card, this.pick) ? null : card);
    sfx.ui();
  }

  private bindPicks(): void {
    const kb = this.input.keyboard;
    kb?.on('keydown', (ev: KeyboardEvent) => {
      if (!/^[1-9]$/.test(ev.key) || ev.repeat) return;
      const card = this.hud.cardAt(Number(ev.key));
      if (card) this.tapCard(card);
    });
    kb?.on('keydown-ESC', () => {
      if (this.pick) this.setPick(null);
      else if (this.piloting) this.setPiloting(false);
    });
  }

  /** Thả thẻ đang cầm xuống (x, y). Trả về false khi chỗ đó không thả được. */
  private dropAt(x: number, y: number, pouring = false): boolean {
    const { sim, pick } = this;
    if (!sim || !pick || sim.ended) return false;
    if (!sim.canDrop(x, y)) {
      this.refuse(pouring);
      return false;
    }
    if (!('kind' in pick ? sim.deploy(pick.kind, x, y) : sim.deployHero(pick.hero, x, y))) return false;
    if (this.phase === 'deploy') this.startFight();
    if ('hero' in pick || !sim.left[pick.kind]) this.setPick(this.nextPick());
    return true;
  }

  private refuse(pouring: boolean): void {
    const now = this.time.now;
    this.village.flashZone(now);
    if (pouring && now < this.warnAt) return;
    this.warnAt = now + 900;
    this.hud.say('Chỗ này sát làng quá. Thả quân ngoài vùng đỏ', 1900, 'bad');
    sfx.wrong();
  }

  /** Người đầu tiên xuống sân: đồng hồ chạy. Tướng tự đánh cho tới khi người chơi chạm thẻ tướng. */
  private startFight(): void {
    this.phase = 'fight';
    sfx.unlock();
    sfx.horn();
    this.hud.setPhase('fight');
    this.setPiloting(false);
  }

  private setAuto(on: boolean): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    this.autoAt = Infinity;
    this.auto = on ? new AutoRaid(sim) : null;
    if (on) this.setPick(null);
  }

  private tickAuto(sim: AssaultSim, now: number): void {
    if (now >= this.autoAt) this.setAuto(true);
    if (!this.auto || this.auto.done || sim.ended) return;
    this.auto.tick();
    if (this.phase === 'deploy' && sim.phase === 'fight') this.startFight();
  }

  // ------------------------------------------------------------ chạm sân

  private bindPointer(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      this.ownZoom();
      this.ctl.smoothZoomAt(Phaser.Math.Clamp(Math.pow(1.0015, -dy), 0.7, 1.4), p.x, p.y);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on('gameout', () => (this.press = null));
  }

  /** Người chơi tự phóng sân: thôi trượt về mức phóng đã nhớ. */
  private ownZoom(): void {
    this.zoomTo = null;
    this.zoomHome = 0;
  }

  private fingers(): Phaser.Input.Pointer[] {
    return this.input.manager.pointers.filter((p) => p.isDown);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.phase === 'result' || p.rightButtonDown()) return;
    sfx.unlock();
    const down = this.fingers();
    if (down.length >= 2) {
      this.press = null;
      this.ownZoom();
      this.ctl.pinchStart(down[0], down[1]);
      return;
    }
    this.ctl.stop();
    const at = this.time.now;
    this.press = { id: p.id, startX: p.x, startY: p.y, x: p.x, y: p.y, at, vx: 0, vy: 0, movedAt: 0, kind: 'pending', next: 0 };
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.ctl.isPinching) {
      const down = this.fingers();
      if (down.length >= 2) this.ctl.pinchMove(down[0], down[1]);
      this.manualCamUntil = this.time.now + PAN_REST_MS;
      return;
    }
    const s = this.press;
    if (!s || s.id !== p.id || !p.isDown) return;
    const now = performance.now();
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    if (s.kind === 'pending') {
      if (Math.hypot(p.x - s.startX, p.y - s.startY) < CAMERA.dragThreshold * this.dpr) return;
      s.kind = 'pan';
      s.movedAt = now;
    }
    if (s.kind === 'pan') {
      this.ctl.panBy(dx, dy);
      this.manualCamUntil = this.time.now + PAN_REST_MS;
      const dt = Math.max(1, now - s.movedAt);
      s.vx = s.vx * 0.6 + (dx / dt) * 0.4;
      s.vy = s.vy * 0.6 + (dy / dt) * 0.4;
      s.movedAt = now;
    }
    s.x = p.x;
    s.y = p.y;
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.ctl.isPinching) {
      if (this.fingers().length < 2) this.ctl.pinchEnd();
      this.press = null;
      return;
    }
    const s = this.press;
    if (!s || s.id !== p.id) return;
    this.press = null;
    if (s.kind === 'pan') {
      if (performance.now() - s.movedAt < 80) this.ctl.release(s.vx, s.vy);
    } else if (s.kind === 'pending') {
      const w = this.ctl.screenToWorld(p.x, p.y);
      this.tapField(w.x, w.y);
    }
  }

  /** Giữ ngón tay trên sân khi đang cầm thẻ lính: thả liên tục theo ngón tay. */
  private tickPour(now: number): void {
    const s = this.press;
    if (!s || !this.pick || !('kind' in this.pick)) return;
    if (s.kind === 'pending' && now - s.at >= HOLD_MS) {
      s.kind = 'pour';
      s.next = now;
    }
    if (s.kind !== 'pour' || now < s.next) return;
    s.next = now + POUR_MS;
    const w = this.ctl.screenToWorld(s.x, s.y);
    const { kind } = this.pick;
    this.dropAt(w.x + (Math.random() - 0.5) * 44, w.y + (Math.random() - 0.5) * 26, true);
    // Hết loại lính này thì dừng tay, để không đổ nhầm sang loại kế tiếp.
    if (!this.sim?.left[kind]) s.kind = 'done';
  }

  private tapField(x: number, y: number): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    if (this.pick) {
      const i = sim.canDrop(x, y) || this.phase !== 'deploy' ? -1 : this.village.buildingAt(x, y);
      if (i >= 0) this.showInfo(i);
      else this.dropAt(x, y);
      return;
    }
    if (this.phase === 'fight' && this.piloting && (sim.commander?.alive || sim.pilotUnit())) return this.command(sim, x, y);
    const i = this.village.buildingAt(x, y);
    if (i >= 0) this.showInfo(i);
    else this.info = null;
  }

  /** Tầm bắn và thông tin của công trình vừa chạm. */
  private showInfo(index: number): void {
    this.info = { index, until: this.time.now + 3600 };
    this.hud.say(infoText(this.sim!.buildings[index]), 3600);
    sfx.ui();
  }

  /** Ra lệnh cho tướng đang điều khiển: đánh quân giữ làng, công trình, tường, hoặc đi tới chỗ vừa chạm. */
  private command(sim: AssaultSim, x: number, y: number): void {
    let foe: DefenseUnit | null = null;
    let near = Math.max(62, 26 / this.ctl.userZoom);
    for (const e of sim.defenders()) {
      if (!e.alive) continue;
      const d = Math.min(Math.hypot(e.x - x, (e.y - 46 - y) * 1.1), Math.hypot(e.x - x, (e.y - y) * 1.2));
      if (d > near) continue;
      near = d;
      foe = e;
    }
    if (foe) {
      sim.commandFocusTarget(foe.id);
      this.fx.groundRing(foe.x, foe.y + 2, 1.15, 0xff4769, 0, 0.85);
      sfx.ui();
      return;
    }
    const i = this.village.buildingAt(x, y);
    if (i >= 0) {
      const b = sim.buildings[i];
      sim.commandFocusTarget(b.unit.id);
      this.fx.groundRing(b.x, b.y, b.rect.size * 0.9, 0xff4769, 0, 0.9);
      sfx.ui();
      return;
    }
    const w = this.village.wallNear(x, y);
    if (w >= 0) {
      const r = sim.walls[w].rect;
      const p = toField(r.x + 0.5, r.y + 0.5);
      sim.commandFocusTarget(sim.walls[w].unit.id);
      this.fx.groundRing(p.x, p.y, 0.8, 0xff4769, 0, 0.9);
      sfx.ui();
      return;
    }
    sim.commandMoveTo(x, y);
    const to = sim.manualMoveTarget();
    if (to) this.fx.groundRing(to.x, to.y + 2, 0.95, 0x5ee7ff, 0, 0.85);
  }

  // ------------------------------------------------------------ máy quay

  /** Khung nhìn lúc mới vào: trọn ngôi làng nằm giữa phần sân không bị thanh điểm và dải thẻ che. */
  private frameVillage(): void {
    const sim = this.sim!;
    this.band = this.hud.clearBand();
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const { rect: r } of [...sim.buildings, ...sim.walls]) {
      box.x0 = Math.min(box.x0, toField(r.x, r.y + r.size).x);
      box.x1 = Math.max(box.x1, toField(r.x + r.size, r.y).x);
      box.y0 = Math.min(box.y0, toField(r.x, r.y).y);
      box.y1 = Math.max(box.y1, toField(r.x + r.size, r.y + r.size).y);
    }
    const { width, height } = this.scale.gameSize;
    const { dpr } = this;
    const top = this.band.top * dpr;
    const bottom = this.band.bottom * dpr;
    const zoom = Phaser.Math.Clamp(Math.min(width / (box.x1 - box.x0 + 420), (height - top - bottom) / (box.y1 - box.y0 + 380)), START_ZOOM.min * dpr, START_ZOOM.max * dpr);
    this.ctl.setZoom(zoom);
    this.ctl.centerOn((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2 - 40 + (bottom - top) / 2 / this.cameras.main.zoom);
  }

  /** Cửa sổ đổi cỡ hoặc xoay máy. Còn đang xem làng thì canh lại khung nhìn. */
  private fit(): void {
    const { dpr } = this;
    if (dpr !== this.lastDpr) {
      const z = this.ctl.userZoom;
      this.lastDpr = dpr;
      this.ctl.setDpr(dpr);
      this.ctl.setZoom(z * dpr);
    }
    this.ctl.updateLimits();
    this.bandAt = 0;
    if (this.phase === 'deploy') this.frameVillage();
  }

  override setPiloting(on: boolean): void {
    const was = this.piloting;
    super.setPiloting(on);
    const { zoom } = this.cameras.main;
    if (on) {
      if (this.pick) this.setPick(null);
      if (was) return;
      const near = Phaser.Math.Clamp(this.scale.gameSize.width / PILOT_ZOOM.view, PILOT_ZOOM.min * this.dpr, PILOT_ZOOM.max * this.dpr);
      this.zoomHome = zoom < near ? zoom : 0;
      this.zoomTo = zoom < near ? near : null;
      this.manualCamUntil = 0;
    } else if (was && this.zoomHome) {
      this.zoomTo = this.zoomHome;
      this.zoomHome = 0;
    }
  }

  private moveCamera(sim: AssaultSim, dt: number, now: number): void {
    const cam = this.cameras.main;
    this.ctl.update(dt);
    if (this.zoomTo) {
      const from = cam.zoom;
      this.ctl.zoomAt(Math.pow(this.zoomTo / from, Math.min(1, dt / 170)), cam.width / 2, cam.height / 2);
      if (Math.abs(cam.zoom / this.zoomTo - 1) < 0.01 || cam.zoom === from) this.zoomTo = null;
    }
    if (now >= this.bandAt) {
      this.bandAt = now + 500;
      this.band = this.hud.clearBand();
    }
    if (!this.piloting) {
      // Không lái tướng thì mũi tên kéo sân.
      const { cursors: c } = this;
      const dx = (c?.left.isDown ? 1 : 0) - (c?.right.isDown ? 1 : 0);
      const dy = (c?.up.isDown ? 1 : 0) - (c?.down.isDown ? 1 : 0);
      if (dx || dy) this.ctl.panBy(dx * dt * 0.8 * this.dpr, dy * dt * 0.8 * this.dpr);
      return;
    }
    const u = sim.pilotUnit() ?? (sim.commander?.alive ? sim.commander : null);
    if (!u || sim.ended || now < this.manualCamUntil || this.press?.kind === 'pan' || this.ctl.isPinching) return;
    const p = this.ctl.screenToWorld(cam.width / 2, (cam.height + (this.band.top - this.band.bottom) * this.dpr) / 2);
    const k = Math.min(1, dt / 200) * cam.zoom;
    this.ctl.panBy((p.x - u.x) * k, (p.y - u.y + 50) * k);
  }

  // ------------------------------------------------------------ mỗi khung hình

  update(_t: number, delta: number): void {
    const sim = this.sim;
    if (!sim) return;
    const dt = Math.min(250, delta);
    const now = this.time.now;
    if (this.phase === 'fight') this.steerByKeys(sim);
    this.tickAuto(sim, now);
    this.tickPour(now);
    sim.advance(dt);
    if (sim.ended && this.phase !== 'result') this.closing(sim, now);

    this.syncLeader(sim);
    this.updateScreenFx(sim, dt);
    this.moveCamera(sim, dt, now);
    // Nhìn từ xa thì chữ sát thương phải to lên mới đọc được.
    this.fx.textScale = Phaser.Math.Clamp(0.65 / this.ctl.userZoom, 1, 3);
    this.fx.update(sim.time);

    const events = sim.consumeEvents();
    raidEvents.handleEvents(this, sim, events);
    raidEvents.handleRaidEvents(this, sim);
    this.adapter.sync(sim, events);
    this.army.update(this.adapter, sim.time);
    this.foeAdapter.sync(sim, events);
    this.foeArmy?.update(this.foeAdapter, sim.time);

    this.bars.clear();
    this.statusGfx.clear();
    this.village.update(dt, now, !!this.pick && !sim.ended);
    this.village.drawBars(this.bars, this.statusGfx);
    for (const u of sim.defenders()) unitDraw.drawEnemyStatus(this, u, sim.time, u.guard ? 72 : u.shiki ? 60 : 0);
    if (this.info && !drawInfo(this.infoGfx.clear(), sim.buildings[this.info.index], this.info.until - now, 1 / this.ctl.userZoom)) this.info = null;

    unitDraw.drawCommander(this, sim);
    unitDraw.drawControlIndicators(this, sim, this.focusMark(sim));
    this.subHeroes.update(sim.allyHeroes, sim.consumeAllyEvents(), this.bars, sim.time, true);
    this.guardHeroes?.update(sim.guardHeroes(), sim.consumeGuardEvents(), null, sim.time, false);
    unitDraw.drawClones(this, sim);
    this.shikiR?.update(shikiSource(sim), sim.time);
    this.shots.update(sim.time);
    drawWaterBolts(this, this.boltGfx.clear(), sim.time);

    this.hud.update(sim);
    const lead = sim.cmdState?.heroId ?? null;
    this.itemStrip.update(this.phase === 'fight' && !sim.ended && lead && !sim.waiting.has(lead) ? sim.itemStatus() : [], lead);
  }

  /** Tướng đang cầm gục thì trận tự chuyển sang tướng kế tiếp; hình, thẻ và hàng chiêu đổi theo. */
  private syncLeader(sim: AssaultSim): void {
    const st = sim.cmdState;
    if (!st) return;
    if (st.heroId !== this.activeRigHero || st.heroId !== this.leader?.heroId) {
      this.leader = { heroId: st.heroId, level: st.level };
      this.ensureCommanderRig(st.heroId);
      this.hud.syncControlledHero(st.heroId, st.level);
      this.manualCamUntil = 0;
    }
    // Không còn tướng nào để lái: trả máy quay về toàn cảnh.
    if (this.piloting && !sim.commander?.alive && !sim.pilotUnit() && !sim.allyHeroes.some((a) => a.alive)) this.setPiloting(false);
  }

  private focusMark(sim: AssaultSim): unitDraw.FocusMark | null {
    const id = sim.focusedTargetId();
    if (id === null) return null;
    const i = sim.buildingIds.get(id);
    if (i !== undefined) {
      const b = sim.buildings[i];
      return { x: b.x, y: b.y, w: b.rect.size * STEP_X * 1.7 };
    }
    const u = sim.unit(id);
    return u?.alive ? { x: u.x, y: u.y + 4, w: 62 } : null;
  }

  // ------------------------------------------------------------ kết trận

  private closing(sim: AssaultSim, now: number): void {
    if (this.endedAt < 0) {
      this.endedAt = now;
      this.press = null;
      this.setPick(null);
      if (this.piloting) this.setPiloting(false);
      closeAllModals();
      this.settle(sim);
    }
    if (now - this.endedAt < POST_END_MS || !this.payout) return;
    this.phase = 'result';
    music.duck(3200);
    const { assault } = game();
    this.hud.showResult(sim.raidResult!, this.payout.pay, {
      had: this.payout.had,
      hasNext: this.no < VILLAGE_COUNT && assault.maxPlayable > this.no,
      left: assault.left(this.no),
      fallenHeroes: sim.downed.size,
    });
  }

  /** Cộng của cải và sao ngay khi trận khép lại, đúng một lần, kể cả khi người chơi rời đi trước lúc bảng kết quả hiện. */
  private settle(sim: AssaultSim): void {
    const r = sim.raidResult;
    if (this.payout || !r) return;
    const { assault } = game();
    const had = assault.stars(this.no);
    this.payout = { had, pay: assault.finish(this.no, r) };
    if (r.stars > 0) bus.emit('battle:victory', { source: 'assault', stage: this.no });
  }

  private leave(open?: AfterBattle): void {
    const sim = this.sim;
    if (sim && this.phase === 'fight' && !sim.ended) {
      const have = sim.stars ? `${sim.stars} sao và số của cải đang có` : 'số của cải đang có, chưa có sao nào';
      confirmDialog('Rút quân?', `Trận kết thúc ngay. Bạn giữ ${have}.`, 'Rút quân', () => this.sim?.surrender(), true);
      return;
    }
    bus.emit('ui:leaveArena', { open: open ?? 'assault' });
  }
}
