/**
 * Cảnh trận trên sân làng: đi đánh làng khác, giữ làng mình trước các đợt địch hoặc trước Thú triều, chỉ xếp quân giữ làng,
 * và các trận trực diện trên sân trống (Vượt ải, Tháp, đánh chiếm ô, Thử trận).
 * Trận nào thì `scenes/assault/job.ts` mô tả; dữ liệu trận nằm trong AssaultSim; làng, đạn, biến cố, xếp quân và
 * bảng kết quả ở các module trong scenes/assault.
 */
import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { ArmyRenderer, preloadArmyAssets } from '../battle/ArmyRenderer';
import { AssaultSim } from '../battle/assault/AssaultSim';
import { loadThen } from '../battle/loadGuard';
import { smoothView } from '../battle/smoothView';
import { AutoRaid } from '../battle/assault/autoRaid';
import { fielded } from '../battle/assault/field';
import { fieldUnits } from '../battle/assault/fieldSides';
import { STEP_X, toField } from '../battle/assault/grid';
import { landingPoint } from '../battle/assault/waves';
import type { DefenseUnit } from '../battle/DefenseSim';
import { fightSettings, setFightSetting } from '../battle/fightSettings';
import { preloadSunBoss } from '../battle/heroes/nhatthuc/art';
import { preloadFighters } from '../battle/heroArt';
import { dustOf, isDarkGround } from '../config/battlefields';
import { HEROES, type HeroId } from '../config/heroes';
import { ensureForestSheets } from '../battle/SheetRig';
import { preloadShikigami } from '../battle/ShikigamiRenderer';
import { preloadSpells } from '../battle/SpellArt';
import { SubHeroRenderer } from '../battle/SubHeroRenderer';
import { CAMERA } from '../config/constants';
import type { AfterBattle } from '../config/expedition';
import { TIDE, tideUnits } from '../config/tide';
import { bus } from '../core/EventBus';
import { game } from '../core/GameContext';
import { spendHunt } from '../systems/huntPass';
import { AssaultHud, samePick, type DeskAction, type RaidPick } from '../ui/assault/AssaultHud';
import { closeAllModals, confirmDialog } from '../ui/Modal';
import { toast } from '../ui/Toast';
import { onKael, WakeCue } from './wakeCue';
import { CameraController } from '../world/CameraController';
import { queueBossArt } from './arena/bossArt';
import { GuardArranger, type Board } from './assault/arrange';
import { beastBar, beastHeight, BeastView, drawHexes, tapGap } from './assault/beastView';
import { SUN_TALL } from './assault/hunt/sunBody';
import { HuntView } from './assault/hunt/HuntView';
import { ZoneView } from './assault/bossZones';
import { HeroMarks, preloadFaces, type HeroMark } from './assault/heroMarks';
import { drawInfo, infoText } from './assault/info';
import * as raidEvents from './assault/events';
import { Ambience } from './assault/ambience';
import { Drama } from './assault/drama';
import { fieldArea, FieldView, zoneCorners } from './assault/fieldView';
import { HotSpot } from './assault/hotSpot';
import { SandboxBoard } from './assault/sandboxBoard';
import { sandboxGap } from '../systems/fieldStore';
import { jobFoes, jobKinds, raidJob, type RaidJob } from './assault/job';
import { LandingMark } from './assault/landing';
import { quitAsk, settleRaid, type OutcomeAction, type RaidOutcome } from './assault/outcome';
import { h } from '../ui/dom';
import { RaidAdapter, type AssaultData } from './assault/shared';
import { ShotView } from './assault/shots';
import { FIELD_H, FIELD_W, preloadVillage, RAID_AREA, VillageView } from './assault/village';
import { FOE_TINT, POST_END_MS, shikiSource } from './defense/shared';
import * as unitDraw from './defense/units';
import { HeroFieldScene } from './HeroFieldScene';

/** Giữ ngón tay chừng này rồi quân bắt đầu được thả liên tục, mỗi người cách nhau POUR_MS. */
const HOLD_MS = 230;
const POUR_MS = 110;
/** Mức phóng (px CSS trên một px sân) lúc mới vào, và mức gần nhất khi bắt đầu điều khiển tướng. */
const START_ZOOM = { min: 0.13, max: 0.42 };
/**
 * Sân trống nhỏ hơn cả ngôi làng nên được phóng gần hơn. `plan`: gần nhất lúc xếp quân, vẫn thấy trọn hai vùng. Lúc đánh thì máy
 * đứng gần cho thấy rõ từng đòn: bề ngang màn ôm chừng `view` px sân, trong khoảng `min` tới `max`, và chỉ lùi ra tới `far` lần.
 */
const FIELD_ZOOM = { plan: 0.82, view: 1340, min: 0.42, max: 1.1, far: 0.62 };
/** Máy quay trên sân trống: thời gian đuổi theo (ms) khi dời khung, khi lùi ra và khi lại gần. Lại gần chậm để khung không thở phập phồng. `rush`: lao vào một khoảnh khắc lớn. */
const FIELD_CAM = { pan: 620, out: 700, in: 1500, rush: 150 };
/** Đang bật tự đánh tiếp: thắng xong chờ chừng này rồi vào trận kế tiếp. */
const NEXT_WAIT_MS = 1500;
/** Độ phóng lúc lái tướng: màn hẹp thì đứng xa hơn để vẫn thấy chừng 1250 px sân. */
const PILOT_ZOOM = { min: 0.3, max: 0.5, view: 1250 };
/**
 * Trong làng, lúc không lái tướng và không còn quân để thả: máy tự lại gần chỗ đang đánh nhau, bề ngang màn ôm chừng `view` px sân.
 * `pan`, `in`, `out`: thời gian (ms) đuổi theo khi dời khung, khi lại gần và khi lùi ra xem cả làng cháy.
 */
const VILLAGE_CAM = { view: 1950, min: 0.34, max: 0.66, pan: 850, in: 1100, out: 800 };
/** Kéo sân xong thì máy quay chờ chừng này rồi mới quay về theo tướng. */
const PAN_REST_MS = 4000;
/** Vào trận bằng nút Tự đánh: cho người chơi nhìn làng một lúc rồi máy mới thả quân (hoặc bắt đầu giữ làng). */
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
  landing!: LandingMark;
  /** Thú triều: hình của quái và boss, và các vùng chiêu trên mặt đất. */
  beasts: BeastView | null = null;
  /** Săn boss: hình của La Hầu, vùng chiêu, bầu trời và máy quay của trận. */
  private huntView: HuntView | null = null;
  private zones: ZoneView | null = null;
  /** Đã gọi tải tranh quái tới hết đợt này. */
  private artTo = 0;
  private marks!: HeroMarks;

  private job!: RaidJob;
  private arranger: Board | null = null;
  /** Vạch hai vùng của trận trên sân trống. */
  private fieldView: FieldView | null = null;
  /** Tàn lửa, tuyết, cánh hoa… của mặt đất đang đánh. */
  private air: Ambience | null = null;
  /** Các khoảnh khắc lớn của trận: xác văng, chuỗi hạ, Xung phong, quay chậm. */
  drama: Drama | null = null;
  /** Tướng đã đủ tranh để đứng trên sân (lúc xếp hai phe của Thử trận, tranh tải khi cần). */
  private readonly drawn = new Set<HeroId>();
  private readonly wakeCue = new WakeCue();
  private nextTimer = 0;
  private ctl!: CameraController;
  private adapter = new RaidAdapter();
  private foeAdapter = new RaidAdapter('enemy');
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
  /** Người chơi đã tự phóng sân: máy quay thôi đổi độ phóng, chỉ còn đi theo. */
  private ownView = false;
  /** Độ phóng vừa khung của trận trực diện, không kể lúc lao vào một khoảnh khắc lớn. Ở trong làng thì là độ phóng lúc bắt đầu lao. */
  private fitZoom = 0;
  /** Máy quay đang tự chạy theo trận, người chơi không cầm. */
  roaming = false;
  private hot = new HotSpot();
  private lastDpr = 1;

  private endedAt = -1;
  private outcome: RaidOutcome | null = null;

  constructor() {
    super('Assault');
  }

  private get dpr(): number {
    return (this.registry.get('dpr') as number | undefined) ?? 1;
  }

  // ------------------------------------------------------------ vào trận

  init(data: AssaultData): void {
    const { heroes } = game();
    this.job = raidJob(data?.kind ? data : { kind: 'village', no: 1 });
    this.readTeam();
    if (!this.leader) {
      const id = heroes.leader();
      this.leader = { heroId: id, level: heroes.level(id) || 1 };
    }
    if (this.job.squad) {
      const [lead, ...rest] = this.job.squad;
      this.leader = { ...lead };
      this.allies = rest;
    }
    this.arranger = null;
    this.fieldView = null;
    this.air = null;
    this.drama = null;
    this.drawn.clear();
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
    this.ownView = false;
    this.fitZoom = 0;
    this.roaming = false;
    this.hot = new HotSpot();
    this.endedAt = -1;
    this.outcome = null;
    this.beasts = null;
    this.zones = null;
    this.artTo = 0;
  }

  preload(): void {
    this.load.on(Phaser.Loader.Events.PROGRESS, this.reportLoading, this);
    preloadSpells(this);
    preloadVillage(this, this.job.plan, this.job.ground);
    preloadArmyAssets(this, jobKinds(this.job));
    const hunt = this.job.goal.kind === 'hunt';
    // La Hầu có tấm hình boss riêng, nên không tải bộ hình tướng của La Hầu khi đội không mang theo.
    if (hunt) preloadSunBoss(this);
    const foes = hunt ? [] : jobFoes(this.job);
    const fighters = [...this.squad, ...foes];
    preloadFighters(this, fighters);
    for (const m of fighters) this.drawn.add(m.heroId);
    preloadFaces(this, (this.job.desk ? fighters : [...foes, ...(this.job.cards ?? [])]).map((m) => m.heroId));
    if (fighters.some((m) => m.heroId === 'megumi')) preloadShikigami(this);
    // Phe địch chỉ có cờ trận ở Thử trận, nơi họ cũng Xung phong.
    if (this.fighting) Drama.preload(this, (this.job.raid.field?.even ? fighters : this.squad).map((m) => HEROES[m.heroId].civ));
  }

  /** Thú triều: tải trước tranh quái và boss tới hết chặng sau chặng có đợt `n`. */
  loadAhead(n: number, done: () => void = () => {}): void {
    const to = (Math.ceil(n / TIDE.legWaves) + 1) * TIDE.legWaves;
    if (to <= this.artTo) return done();
    const units = tideUnits(this.artTo + 1, to);
    this.artTo = to;
    queueBossArt(this, units);
    ensureForestSheets(this, units, () => {
      if (this.sys.isActive()) done();
    });
  }

  /** Trận trên sân trống: tải tranh quái và boss của đúng trận này. */
  private loadField(done: () => void): void {
    const units = fieldUnits(this.job.raid.field!);
    if (!units.length) return done();
    queueBossArt(this, units);
    ensureForestSheets(this, units, () => {
      if (this.sys.isActive()) done();
    });
  }

  private makeSim(): AssaultSim {
    const { troops, buildings, heroes, equipment } = game();
    const fs = fightSettings();
    const sim = new AssaultSim({
      ...this.job.raid,
      plan: this.job.plan,
      troopLevels: troops.levels(),
      troopPower: buildings.bonusTotal('forge', 'troopPower'),
      squad: this.squad,
      autoSkill: fs.autoSkill,
      shikigami: heroes.shikigami(),
      // Thử trận không dùng trang bị: phe đỏ không có thì phe xanh cũng không.
      items: this.job.sandbox ? [] : equipment.specsFor(this.squad.map((m) => m.heroId)),
    });
    sim.setSpeed(fs.speed);
    return sim;
  }

  create(): void {
    this.createHeroLayers(FIELD_W, FIELD_H);
    this.fx.meadow = !isDarkGround(this.job.ground);
    this.fx.dirt = dustOf(this.job.ground);
    const { field } = this.job.raid;
    const area = field ? fieldArea(field.angle) : RAID_AREA;
    this.moonOverlay.clear().fillStyle(0x0b223d, 0.42).fillRect(area.x, area.y, area.w, area.h);
    this.foeArmy = new ArmyRenderer(this, this.fx, FOE_TINT);
    this.infoGfx = this.add.graphics().setDepth(2);
    const sim = this.makeSim();
    this.sim = sim;
    this.guardHeroes = sim.hunt ? null : new SubHeroRenderer(this, this.fx, 'defense');
    this.huntView = sim.hunt ? new HuntView(this) : null;
    if (this.huntView) this.subHeroes.giantFoe = () => this.hitRise(sim.hunt!.unit.id);
    this.village = new VillageView(this, this.fx, sim, this.job.ground);
    this.shots = new ShotView(this);
    this.landing = new LandingMark(this);
    this.marks = new HeroMarks(this);
    if (sim.field) {
      this.fieldView = new FieldView(this, sim.field.spec.angle, !!this.job.sandbox);
      if (this.job.ground) this.air = new Ambience(this, this.fx, this.job.ground, { x: sim.midX, y: sim.midY });
    }
    if (this.fighting) this.drama = new Drama(this, this.job.ground ?? sim.raid.plan.civ ?? undefined);
    if (sim.tide) {
      this.beasts = new BeastView(this);
      this.zones = new ZoneView(this);
    }
    const auto = this.autoAt === 0;
    this.autoAt = Infinity;

    this.hud = new AssaultHud(
      document.body,
      {
        onSpeed: (s) => this.sim?.setSpeed(s),
        onAutoSkill: (on) => {
          this.sim?.setAutoSkill(on);
        },
        onAutoSub: (on) => {
          this.sim?.setAutoSub(on);
        },
        onSelectHero: (heroId) => this.selectControlledHero(heroId),
        onCombo: () => this.sim?.requestCombo(),
        onSkill1: () => this.sim?.requestSkill1(),
        onSkill2: () => this.sim?.requestSkill2(),
        onSkill3: () => this.sim?.requestSkill3(),
        onUltimate: () => this.sim?.requestUltimate(),
        onTransform: () => this.sim?.requestTransform(),
        onWake: () => this.wakeKael(),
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
        onDesk: (act) => this.useDesk(act),
        onBless: (id) => this.sim?.pickBlessing(id),
        onCharge: () => this.sim?.requestCharge(),
        onLeave: (open) => this.leave(open),
      },
      {
        role: this.job.role,
        name: this.job.name,
        loot: sim.raid.loot,
        army: sim.raid.army,
        desk: this.job.desk ?? this.job.board ?? null,
        waves: sim.raid.waves?.length ?? 0,
        hunt: !!sim.hunt,
        tide: sim.raid.tide ? { best: game().assault.bestTide, from: sim.raid.tide.from ?? 1 } : undefined,
        field: sim.field ? { sandbox: this.job.sandbox, chain: this.chainName(), noHero: sim.field.spec.noHero } : undefined,
        charge: this.fighting && !!sim.charge,
        auto,
      },
      this.leader,
      this.job.cards ?? this.squad,
    );
    if (this.job.board) {
      this.arranger = new SandboxBoard(sim, this.job.board);
      this.syncDesk();
    } else if (this.job.desk) {
      this.arranger = new GuardArranger(sim, this.job.desk);
      this.syncDesk();
      this.landing.plan(this.landings(sim), sim.tide ? '1' : undefined);
    }

    this.lastDpr = this.dpr;
    this.ctl = new CameraController(this, this.lastDpr, area);
    this.frameVillage();
    this.setPick(auto || this.arranger || sim.field ? null : this.nextPick());

    this.bindHeroKeys();
    this.bindPicks();
    this.bindPointer();
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', this.cleanup, this);
    const ready = () => {
      if (auto || this.job.sandbox === 'fight') this.autoAt = this.time.now + AUTO_WAIT_MS;
      bus.emit('battle:loaded');
    };
    if (sim.field) this.loadField(ready);
    else if (sim.tide) this.loadAhead(1, ready);
    else ready();
  }

  /** Trận thật, không phải màn chỉ xếp quân. */
  private get fighting(): boolean {
    return this.job.role !== 'plan' && this.job.sandbox !== 'edit';
  }

  /** Chỗ các đợt địch sẽ đổ bộ. Thú triều chỉ cho biết trước đợt đầu. */
  private landings(sim: AssaultSim): { x: number; y: number }[] {
    if (sim.field) return [];
    return (sim.tide?.next.packs ?? sim.raid.waves ?? []).map((w) => landingPoint(sim, w.angle));
  }

  /** Tên nút tự đánh tiếp của trận này; trận không có trận kế tiếp thì không có nút. */
  private chainName(): string | undefined {
    const names: Partial<Record<RaidJob['goal']['kind'], string>> = { stage: 'Tự vượt ải', floor: 'Tự leo tháp', conquer: 'Tự chinh phạt' };
    return names[this.job.goal.kind];
  }

  private cleanup(): void {
    window.clearInterval(this.nextTimer);
    this.fieldView?.destroy();
    this.fieldView = null;
    this.air?.destroy();
    this.air = null;
    this.drama?.destroy();
    this.drama = null;
    this.scale.off('resize', this.fit, this);
    if (this.sim && !this.sim.ended) this.sim.abort();
    this.sim = null;
    this.auto = null;
    this.arranger = null;
    this.landing?.destroy();
    this.marks?.destroy();
    this.beasts?.destroy();
    this.huntView?.destroy();
    this.huntView = null;
    this.zones?.destroy();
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
    if (this.arranging) {
      this.setPick(samePick(card, this.pick) ? null : card);
      if ('hero' in card) this.fetchHero(card.hero);
      sfx.ui();
      return;
    }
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
    kb?.on('keydown-R', (ev: KeyboardEvent) => {
      if (!ev.repeat && this.phase === 'fight') this.sim?.requestCharge();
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
    if (this.arranging) return this.placeAt(x, y, pouring);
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
    if (this.huntView) this.huntView.warnDrop(now);
    else this.village.flashZone(now);
    if (pouring && now < this.warnAt) return;
    this.warnAt = now + 900;
    this.hud.say(this.sim?.hunt ? 'Thả quân ngoài vùng đỏ quanh La Hầu' : 'Chỗ này sát làng quá. Thả quân ngoài vùng đỏ', 1900, 'bad');
    sfx.wrong();
  }

  /** La Hầu cao gấp bốn lần một tướng: đòn trúng rải khắp người thay vì dồn hết dưới chân. */
  override hitRise(target: number): number {
    return this.sim?.hunt?.unit.id === target ? 14 + Math.random() * 130 : 0;
  }

  /** Tướng địch luôn có huy hiệu trên đầu; tướng mình chỉ lúc đang xếp quân. */
  private heroMarks(sim: AssaultSim): HeroMark[] {
    const out: HeroMark[] = sim
      .guardHeroes()
      .filter((u) => u.alive && u.id !== sim.hunt?.unit.id)
      .map((u) => ({ key: `e${u.id}`, heroId: u.heroId, mine: sim.unit(u.id)?.side === 'ally', x: u.x, y: u.y }));
    if (this.arranging) for (const [heroId, p] of sim.homeOf) out.push({ key: `a${heroId}`, heroId, mine: true, ...toField(p.x, p.y) });
    return out;
  }

  // ------------------------------------------------------------ xếp quân giữ làng

  /** Đang ở pha xếp quân (giữ làng trước lúc bắt đầu, hoặc màn chỉ xếp quân). */
  private get arranging(): boolean {
    return !!this.arranger && this.phase === 'deploy';
  }

  private syncDesk(): void {
    this.hud.setDesk(this.arranger!.state());
  }

  /** Tải tranh của một tướng vừa được cầm lên ở Thử trận. `done` chạy khi đã đủ tranh để đứng trên sân. */
  private fetchHero(id: HeroId, done: () => void = () => {}): void {
    if (this.drawn.has(id)) return done();
    loadThen(
      this,
      () => {
        preloadFighters(this, [{ heroId: id, level: game().heroes.level(id) || 1 }]);
        if (id === 'megumi') preloadShikigami(this);
      },
      () => {
        if (!this.sys.isActive()) return;
        this.drawn.add(id);
        done();
      },
    );
  }

  private placeAt(x: number, y: number, pouring: boolean): boolean {
    const { pick } = this;
    if (pick && 'hero' in pick && !this.drawn.has(pick.hero)) {
      this.hud.say('Đang tải hình tướng...', 1200);
      this.fetchHero(pick.hero, () => {
        if (this.arranging && samePick(this.pick, pick)) this.placeAt(x, y, pouring);
      });
      return false;
    }
    const why = this.arranger!.place(this.pick!, x, y, pouring);
    const now = this.time.now;
    if (why) {
      // Đang giữ tay để đặt nhiều thì chỉ nhắc thưa thôi.
      if (!pouring || now >= this.warnAt) {
        this.warnAt = now + 900;
        this.hud.say(why, 1700, 'bad');
        if (!pouring) sfx.wrong();
      }
      return false;
    }
    sfx.drop();
    this.fx.groundRing(x, y, 0.7, 0x9dffc0, 0, 0.8);
    this.syncDesk();
    // Dời xong tướng thì cất thẻ, kẻo chạm nhầm lại dời tiếp.
    if ('hero' in this.pick!) this.setPick(null);
    return true;
  }

  private useDesk(act: DeskAction): void {
    const a = this.arranger;
    if (!a || !this.arranging) return;
    sfx.unlock();
    sfx.ui();
    if (act === 'start') return this.beginHold();
    if (act === 'drill') return bus.emit('ui:enterAssault', { kind: 'drill', back: this.job.back });
    if (act === 'swap' && a instanceof SandboxBoard) a.swap();
    else if (act === 'preset') a.preset();
    else a.clear();
    this.setPick(null);
    this.syncDesk();
  }

  /** Xếp quân xong: đồng hồ chạy, địch bắt đầu kéo tới. */
  private beginHold(): void {
    if (this.job.board && this.arranger instanceof SandboxBoard) {
      // Xếp xong hai phe: dựng lại cảnh thành một trận thật từ đội hình vừa lưu.
      const gap = sandboxGap(this.arranger.teams());
      if (!gap) return bus.emit('ui:enterAssault', { kind: 'sandbox', go: true });
      this.hud.say(gap, 2400, 'bad');
      sfx.wrong();
      return;
    }
    this.setPick(null);
    this.autoAt = Infinity;
    this.landing.plan([]);
    this.sim!.begin();
    this.startFight();
  }

  /** Người đầu tiên xuống sân: đồng hồ chạy. Tướng tự đánh cho tới khi người chơi chạm thẻ tướng. */
  private startFight(): void {
    this.phase = 'fight';
    // Săn La Hầu: trận thật sự bắt đầu thì mới trừ lượt, mở màn xếp quân rồi thoát ra không mất lượt.
    if (this.job.goal.kind === 'hunt' && spendHunt(game().data)) game().saves.schedule();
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
    if (now >= this.autoAt) {
      if (this.job.role === 'hold') return this.beginHold();
      this.setAuto(true);
    }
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
    this.ownView = true;
    if (this.huntView) this.huntView.ownZoom = true;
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
    // Lúc xếp quân, bàn xếp tự tìm ô trống quanh ngón tay cho từng người.
    const spread = this.arranging ? 0 : 1;
    this.dropAt(w.x + (Math.random() - 0.5) * 44 * spread, w.y + (Math.random() - 0.5) * 26 * spread, true);
    // Hết loại lính này thì dừng tay, để không đổ nhầm sang loại kế tiếp.
    if (this.arranging ? !this.arranger!.room(kind) : !this.sim?.left[kind]) s.kind = 'done';
  }

  private tapField(x: number, y: number): void {
    const sim = this.sim;
    if (!sim || sim.ended) return;
    if (this.arranging) {
      // Chạm trúng một người đang gác thì nhấc lên để đặt chỗ khác; đang cầm thẻ mà chạm chỗ trống thì đặt xuống.
      const got = this.arranger!.lift(x, y, Math.max(this.pick ? 26 : 44, (this.pick ? 14 : 22) / this.ctl.userZoom));
      if (got) {
        this.setPick(got.pick);
        this.syncDesk();
        this.hud.say(`Đã nhấc ${got.name}. Chạm chỗ khác để đặt lại${this.job.board ? ', hoặc chạm lại thẻ để cất đi' : ''}`, 2600);
        sfx.ui();
        return;
      }
    }
    if (sim.canWake() && onKael(sim.commander!, x, y) && this.wakeKael()) return;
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
    this.hud.say(infoText(this.sim!.buildings[index], this.sim!.hold), 3600);
    sfx.ui();
  }

  /** Ra lệnh cho tướng đang điều khiển: đánh quân giữ làng, công trình, tường, hoặc đi tới chỗ vừa chạm. */
  private command(sim: AssaultSim, x: number, y: number): void {
    let foe: DefenseUnit | null = null;
    let near = Math.max(62, 26 / this.ctl.userZoom);
    for (const e of sim.defenders()) {
      if (!e.alive) continue;
      const d = e === sim.hunt?.unit ? Math.hypot(e.x - x, Math.max(0, y - e.y, e.y - SUN_TALL - y)) * 0.6 : tapGap(e, x, y);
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
    // Nhà và tường mình thì không đánh: chạm vào đó là đi tới đó.
    const i = sim.hold ? -1 : this.village.buildingAt(x, y);
    if (i >= 0) {
      const b = sim.buildings[i];
      sim.commandFocusTarget(b.unit.id);
      this.fx.groundRing(b.x, b.y, b.rect.size * 0.9, 0xff4769, 0, 0.9);
      sfx.ui();
      return;
    }
    const w = sim.hold ? -1 : this.village.wallNear(x, y);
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
    if (this.huntView) return this.huntCamera(sim, 1e4, this.time.now);
    const f = this.wholeView(sim);
    this.ctl.setZoom(f.zoom);
    this.ctl.centerOn(f.x, f.y + ((this.band.bottom - this.band.top) * this.dpr) / 2 / this.cameras.main.zoom);
  }

  /** Khung vừa trọn ngôi làng, hoặc hai vùng của sân trống: điểm nằm giữa phần sân còn trống và độ phóng. */
  private wholeView(sim: AssaultSim): { x: number; y: number; zoom: number } {
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    if (sim.field) {
      for (const p of [...zoneCorners(sim.field.spec.angle, 'ally'), ...zoneCorners(sim.field.spec.angle, 'enemy')]) {
        box.x0 = Math.min(box.x0, p.x);
        box.x1 = Math.max(box.x1, p.x);
        box.y0 = Math.min(box.y0, p.y);
        box.y1 = Math.max(box.y1, p.y);
      }
    }
    for (const { rect: r } of [...sim.buildings, ...sim.walls]) {
      box.x0 = Math.min(box.x0, toField(r.x, r.y + r.size).x);
      box.x1 = Math.max(box.x1, toField(r.x + r.size, r.y).x);
      box.y0 = Math.min(box.y0, toField(r.x, r.y).y);
      box.y1 = Math.max(box.y1, toField(r.x + r.size, r.y + r.size).y);
    }
    // Giữ làng: thấy luôn cả những chỗ địch sẽ đổ bộ.
    for (const p of this.landings(sim)) {
      box.x0 = Math.min(box.x0, p.x + 60);
      box.x1 = Math.max(box.x1, p.x - 60);
      box.y0 = Math.min(box.y0, p.y + 60);
      box.y1 = Math.max(box.y1, p.y - 90);
    }
    const { width, height } = this.scale.gameSize;
    const { dpr } = this;
    const top = this.band.top * dpr;
    const bottom = this.band.bottom * dpr;
    const zoom = Phaser.Math.Clamp(Math.min(width / (box.x1 - box.x0 + (sim.field ? 120 : 420)), (height - top - bottom) / (box.y1 - box.y0 + (sim.field ? 230 : 380))), START_ZOOM.min * dpr, (sim.field ? FIELD_ZOOM.plan : START_ZOOM.max) * dpr);
    return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 - 40, zoom };
  }

  /** Cửa sổ đổi cỡ hoặc xoay máy. Còn đang xem làng thì canh lại khung nhìn. */
  private fit(): void {
    const { dpr } = this;
    if (dpr !== this.lastDpr) {
      const z = this.ctl.userZoom;
      const k = dpr / this.lastDpr;
      this.lastDpr = dpr;
      this.zoomHome *= k;
      if (this.zoomTo) this.zoomTo *= k;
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
    if (this.sim) this.sim.steered = on;
    const { zoom } = this.cameras.main;
    if (on) {
      if (this.pick) this.setPick(null);
      if (was || this.huntView) return;
      const near = Phaser.Math.Clamp(this.scale.gameSize.width / PILOT_ZOOM.view, PILOT_ZOOM.min * this.dpr, PILOT_ZOOM.max * this.dpr);
      // Máy tự chạy trong làng đứng gần hơn mức lái tướng: lùi ra để thấy đường đi.
      const back = this.roaming && !this.sim?.field;
      this.zoomHome = zoom < near ? zoom : 0;
      this.zoomTo = zoom < near || back ? near : null;
      this.fitZoom = 0;
      this.manualCamUntil = 0;
    } else if (was && this.zoomHome) {
      this.zoomTo = this.zoomHome;
      this.zoomHome = 0;
    }
  }

  /** Săn boss: giữ cả La Hầu lẫn tướng người chơi trong khung, lao vào ở các khoảnh khắc lớn. */
  private huntCamera(sim: AssaultSim, dt: number, now: number): void {
    const cam = this.cameras.main;
    const { dpr } = this;
    const view = this.huntView!;
    const clear = (this.band.top - this.band.bottom) * dpr;
    const shot = view.shot(sim, cam.width / dpr, cam.height / dpr - this.band.top - this.band.bottom, now);
    const k = 1 - Math.exp(-dt / shot.tau);
    if (!view.ownZoom) this.ctl.zoomAt(Math.pow((shot.zoom * dpr) / cam.zoom, k), cam.width / 2, (cam.height + clear) / 2);
    const p = this.ctl.screenToWorld(cam.width / 2, (cam.height + clear) / 2);
    this.ctl.panBy((p.x - shot.x) * k * cam.zoom, (p.y - shot.y) * k * cam.zoom);
  }

  /**
   * Trận trực diện không lái tướng: máy quay đứng gần, ôm nhóm đang giao tranh. Địch còn ở xa chỉ kéo khung nghiêng về phía chúng
   * một đoạn rồi tự chạy vào, không làm máy lùi ra tới mức chẳng còn thấy rõ ai.
   */
  private fieldCamera(sim: AssaultSim, dt: number): void {
    const cam = this.cameras.main;
    const { dpr } = this;
    const ours = fielded(sim, 'ally');
    const foes = fielded(sim, 'enemy');
    const core = ours.length ? ours : foes;
    if (!core.length) return;
    const mid = core.reduce((s, f) => ({ x: s.x + f.x / core.length, y: s.y + f.y / core.length }), { x: 0, y: 0 });
    const w = cam.width / dpr;
    const h = cam.height / dpr - this.band.top - this.band.bottom;
    const near = Phaser.Math.Clamp(w / FIELD_ZOOM.view, FIELD_ZOOM.min, FIELD_ZOOM.max);
    const [rx, ry] = [(w / near) * 0.6, (h / near) * 0.5];
    const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const f of [...ours, ...foes]) {
      const x = Phaser.Math.Clamp(f.x, mid.x - rx, mid.x + rx);
      const y = Phaser.Math.Clamp(f.y, mid.y - ry, mid.y + ry);
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y - 150);
      box.y1 = Math.max(box.y1, y + 30);
    }
    const fit = Phaser.Math.Clamp(Math.min(w / (box.x1 - box.x0 + 300), h / (box.y1 - box.y0 + 170)), near * FIELD_ZOOM.far, near) * dpr;
    this.fitZoom = fit;
    this.slideTo((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, fit, dt, FIELD_CAM.pan, fit < cam.zoom ? FIELD_CAM.out : FIELD_CAM.in);
  }

  /** Trong làng: lại gần chỗ đang đánh nhau đông nhất. Làng vỡ thì lùi ra xem cả làng cháy. */
  private villageCamera(sim: AssaultSim, dt: number): void {
    this.zoomTo = null;
    if (sim.relief?.routed) {
      const f = this.wholeView(sim);
      return this.slideTo(f.x, f.y, f.zoom, dt, VILLAGE_CAM.out, VILLAGE_CAM.out);
    }
    const at = this.hot.find(sim);
    if (!at) return;
    const { dpr } = this;
    this.fitZoom = Phaser.Math.Clamp(this.scale.gameSize.width / dpr / VILLAGE_CAM.view, VILLAGE_CAM.min, VILLAGE_CAM.max) * dpr;
    this.slideTo(at.x, at.y - 50, this.fitZoom, dt, VILLAGE_CAM.pan, VILLAGE_CAM.in);
  }

  /** Người chơi có đang để máy quay tự chạy không. Trong làng thì còn quân chưa thả, vừa phóng sân hay đang xem một căn nhà là họ cần cả khung. */
  private roams(sim: AssaultSim, now: number): boolean {
    if (this.piloting || this.huntView || this.phase !== 'fight' || sim.ended || now < this.manualCamUntil || this.press || this.ctl.isPinching) return false;
    return !!sim.field || (!this.ownView && !this.info && !this.pick && !fightSettings().reducedFx && (sim.hold || (!sim.waiting.size && !Object.values(sim.left).some((n) => n > 0))));
  }

  /** Trượt máy quay về (x, y) ở giữa phần sân còn trống, mất chừng `pan` ms cho chỗ và `zoom` ms cho độ phóng. */
  private slideTo(x: number, y: number, fit: number, dt: number, pan: number, zoom: number): void {
    const cam = this.cameras.main;
    const clear = (this.band.top - this.band.bottom) * this.dpr;
    const ease = (ms: number) => 1 - Math.exp(-dt / ms);
    if (!this.ownView) this.ctl.zoomAt(Math.pow(fit / cam.zoom, ease(zoom)), cam.width / 2, (cam.height + clear) / 2);
    const p = this.ctl.screenToWorld(cam.width / 2, (cam.height + clear) / 2);
    const k = ease(pan) * cam.zoom;
    this.ctl.panBy((p.x - x) * k, (p.y - y) * k);
  }

  /** Khoảnh khắc lớn: lao thật nhanh vào đúng chỗ đó. Trả về false khi không có gì để lao tới. */
  private lookAt(dt: number): boolean {
    const look = this.drama?.focus;
    if (!look) return false;
    this.fitZoom ||= this.cameras.main.zoom;
    this.zoomTo = null;
    this.slideTo(look.x, look.y, this.fitZoom * look.zoom, dt, FIELD_CAM.rush, FIELD_CAM.rush * 1.3);
    return true;
  }

  private moveCamera(sim: AssaultSim, dt: number, now: number): void {
    const cam = this.cameras.main;
    this.ctl.update(dt);
    if (this.drama?.finale && !this.huntView && now >= this.manualCamUntil && !this.press && !this.ctl.isPinching && this.lookAt(dt)) return;
    if (this.zoomTo) {
      const from = cam.zoom;
      this.ctl.zoomAt(Math.pow(this.zoomTo / from, Math.min(1, dt / 170)), cam.width / 2, cam.height / 2);
      if (Math.abs(cam.zoom / this.zoomTo - 1) < 0.01 || cam.zoom === from) this.zoomTo = null;
    }
    if (now >= this.bandAt) {
      this.bandAt = now + 500;
      this.band = this.hud.clearBand();
    }
    this.roaming = this.roams(sim, now);
    if (!this.piloting) {
      // Không lái tướng thì mũi tên kéo sân.
      const { cursors: c } = this;
      const dx = (c?.left.isDown ? 1 : 0) - (c?.right.isDown ? 1 : 0);
      const dy = (c?.up.isDown ? 1 : 0) - (c?.down.isDown ? 1 : 0);
      if (dx || dy) {
        this.ctl.panBy(dx * dt * 0.8 * this.dpr, dy * dt * 0.8 * this.dpr);
        this.manualCamUntil = now + PAN_REST_MS;
      }
      if (this.roaming && !this.lookAt(dt)) {
        if (sim.field) this.fieldCamera(sim, dt);
        else this.villageCamera(sim, dt);
      }
      if (!this.huntView) return;
    }
    if (this.huntView) {
      // Đang đặt tay trên sân thì máy đứng yên, để chỗ chạm không trôi đi.
      if (this.phase !== 'deploy' && now >= this.manualCamUntil && !this.press && !this.ctl.isPinching) this.huntCamera(sim, dt, now);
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
    if (this.phase === 'fight') {
      this.steerByKeys(sim);
      this.wakeCue.update(sim, sim.commander, this.fx, this.time.now);
    }
    this.tickAuto(sim, now);
    this.tickPour(now);
    const smooth = smoothView(sim);
    const feel = this.huntView?.feel ?? this.drama?.feel;
    sim.advance(feel ? feel.step(dt) : dt);
    smooth.sync();
    if (sim.ended && this.phase !== 'result') this.closing(sim, now);

    this.syncLeader(sim);
    smooth.draw(() => this.paint(sim, dt, now));
  }

  /** Vẽ một khung. Trong lúc này chỗ đứng và đồng hồ của `sim` đã được làm mượt (battle/smoothView.ts). */
  private paint(sim: AssaultSim, dt: number, now: number): void {
    this.updateScreenFx(sim, dt);
    this.moveCamera(sim, dt, now);
    // Nhìn từ xa thì chữ sát thương phải to lên mới đọc được.
    this.fx.textScale = Phaser.Math.Clamp(0.65 / this.ctl.userZoom, 1, 3);
    this.fx.update(sim.time);

    const events = sim.consumeEvents();
    raidEvents.handleEvents(this, sim, events);
    raidEvents.handleRaidEvents(this, sim);
    this.drama?.onEvents(sim, events);
    this.adapter.sync(sim, events);
    this.army.update(this.adapter, sim.time);
    this.foeAdapter.sync(sim, events);
    this.foeArmy?.update(this.foeAdapter, sim.time);

    this.bars.clear();
    this.bars.setVisible(!fightSettings().hideBars);
    this.statusGfx.clear();
    this.village.update(dt, now, !!this.pick && !sim.ended && !sim.hold && !sim.hunt);
    this.village.drawBars(this.bars, this.statusGfx);
    // Boss đã có thanh máu lớn ở đầu màn.
    for (const u of sim.defenders()) if (u !== sim.hunt?.unit) unitDraw.drawEnemyStatus(this, u, sim.time, u.beast ? beastBar(u.beast) : u.guard ? 72 : u.shiki ? 60 : 0, u.beast && beastHeight(u.beast));
    this.beasts?.update(sim, dt);
    this.huntView?.update(sim, dt, now, !!this.pick && !sim.ended);
    this.zones?.update(sim);
    this.fieldView?.update(dt, this.phase === 'deploy');
    this.drama?.update(sim, dt);
    if (this.air) {
      const cam = this.cameras.main;
      this.air.update(dt, this.ctl.screenToWorld(0, 0), this.ctl.userZoom, cam.width / this.dpr, cam.height / this.dpr, this.phase === 'fight');
    }
    if (sim.tide) drawHexes(this.statusGfx, sim);
    if (this.info && !drawInfo(this.infoGfx.clear(), sim.buildings[this.info.index], this.info.until - now, 1 / this.ctl.userZoom)) this.info = null;

    unitDraw.drawCommander(this, sim);
    unitDraw.drawControlIndicators(this, sim, this.focusMark(sim));
    this.subHeroes.update(sim.allyHeroes, sim.consumeAllyEvents(), this.bars, sim.time, true);
    const guardEvents = sim.consumeGuardEvents();
    this.guardHeroes?.update(sim.guardHeroes(), guardEvents, null, sim.time, false);
    unitDraw.drawClones(this, sim);
    this.shikiR?.update(shikiSource(sim), sim.time);
    this.shots.update(sim.time);
    this.landing.update(sim.time, this.band, this.dpr);
    this.marks.update(fightSettings().hideMarks ? [] : this.heroMarks(sim), this.dpr);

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
    return u?.alive ? { x: u.x, y: u.y + 4, w: u.beast ? Math.max(62, beastHeight(u.beast) * 0.62) : 62 } : null;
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
    if (now - this.endedAt < (this.huntView?.endMs(sim) ?? POST_END_MS) || !this.outcome) return;
    this.phase = 'result';
    music.duck(3200);
    const { card, actions, next } = this.outcome;
    const run = (a: OutcomeAction) => () => {
      window.clearInterval(this.nextTimer);
      if (a.goal) bus.emit('ui:enterAssault', a.goal);
      else this.leave(a.open);
    };
    // Thua trận thì tự tắt chuỗi tự đánh, để không đâm đầu lặp lại khi chưa đủ sức.
    if (this.chainName() && sim.result?.outcome !== 'victory' && fightSettings().autoAdvance) setFightSetting('autoAdvance', false);
    const chain = next?.goal && fightSettings().autoAdvance ? this.countdown(next) : null;
    this.hud.showResult({ ...card, ...(chain && { banner: chain }) }, actions.map((a) => ({ label: a.label, variant: a.variant, run: run(a) })));
  }

  /** Dòng đếm ngược tới trận kế tiếp khi đang bật tự đánh tiếp, kèm nút dừng. */
  private countdown(next: OutcomeAction): HTMLElement {
    let left = NEXT_WAIT_MS;
    const text = h('span', {}, '');
    const write = () => (text.textContent = `Tự động "${next.label}" sau ${(left / 1000).toFixed(1)}s...`);
    const stop = () => {
      window.clearInterval(this.nextTimer);
      setFightSetting('autoAdvance', false);
      banner.remove();
    };
    const banner = h('div.auto-next-banner', {}, text, h('button.btn.btn-ghost.auto-stop-btn', { type: 'button', onclick: stop }, 'Dừng tự động'));
    write();
    this.nextTimer = window.setInterval(() => {
      left -= 200;
      if (left > 0) return write();
      window.clearInterval(this.nextTimer);
      bus.emit('ui:enterAssault', { ...next.goal!, auto: true });
    }, 200);
    return banner;
  }

  /** Trả thưởng ngay khi trận khép lại, đúng một lần, kể cả khi người chơi rời đi trước lúc bảng kết quả hiện. */
  private settle(sim: AssaultSim): void {
    if (this.outcome || !sim.raidResult) return;
    const out = settleRaid(this.job, sim, this.squad.length);
    this.outcome = out;
    void out.late?.then((reward) => {
      out.card.reward = reward;
      // Người chơi đã rời sân trước khi máy chủ trả lời thì báo bằng dòng nhắc.
      if (this.sim !== sim) toast(`${this.job.name}: ${reward.label}`);
      else if (this.phase === 'result') this.hud.setReward(reward);
    });
  }

  private leave(open?: AfterBattle): void {
    const sim = this.sim;
    const ask = sim && !sim.ended ? quitAsk(this.job, sim, this.phase === 'fight') : null;
    if (ask) return confirmDialog(ask.title, ask.text, ask.yes, () => this.sim?.surrender(), true);
    bus.emit('ui:leaveArena', { open: open ?? this.job.back });
  }
}
