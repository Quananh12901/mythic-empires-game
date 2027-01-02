/**
 * Mô phỏng trận Đánh làng. Kế thừa DefenseSim để tướng thống lĩnh, Phó tướng, thức thần và trang bị dùng đúng bộ chiêu
 * như các chế độ khác; phần làng (tháp, tường, đường đi, quân giữ làng) nằm ở các module bên cạnh.
 *
 * Hai điểm khác các sân ngang:
 * - Công trình là `DefenseUnit` nhưng to, nên trước khi ai đó chọn mục tiêu thì `look()` dời điểm đứng của từng công trình
 *   về mép gần người đó nhất. Muốn biết tâm công trình thì đọc `RaidBuilding.x/y`.
 * - Tường không nằm trong danh sách mục tiêu. Ai bị tường chắn đường mới đánh tường.
 *
 * Hai vai (`raid.role`): 'attack' là người chơi đi đánh, làng thuộc phe 'enemy'; 'hold' là người chơi giữ làng mình,
 * công trình và quân gác thuộc phe 'ally', kẻ đổ bộ thuộc phe 'enemy'. Thú triều (`raid.tide`) là giữ làng trước quái và
 * boss tới từng đợt không dứt, xem tide.ts. Trận trực diện (`raid.field`) cũng đi với vai 'hold' nhưng không có làng: hai phe
 * đứng hai bên sân trống rồi lao vào nhau, xem field.ts.
 */
import { troopDef } from '../../config/army';
import { ASSAULT, HOLD, RELIEF, type RaidArmy } from '../../config/assault';
import type { BlessingId } from '../../config/blessings';
import { isBossId } from '../../config/bosses';
import { MAP_TILES } from '../../config/constants';
import { CHARGE } from '../../config/field';
import type { HeroId } from '../../config/heroes';
import { HUNT } from '../../config/hunt';
import { TIDE_BLESSINGS } from '../../config/tide';
import type { AllyHeroUnit } from '../arena/types';
import { DefenseSim } from '../DefenseSim';
import { BlessingState } from '../defense/blessings';
import * as combat from '../defense/combat';
import * as cmd from '../defense/commander';
import { DEAD_KEEP_MS, DEF_MAX_FRAME_MS, DEF_STEP_MS, type CommanderSkillCast, type CommanderSkillKind, type DefenseSide, type DefenseUnit, type GuardFoe, type SquadRosterSlot } from '../defense/types';
import * as shikiDef from '../heroes/megumi/defenseShiki';
import * as wukongDef from '../heroes/wukong/defense';
import { willRise } from './beasts';
import { charging, enroll, enrollVillage, newCharge, shiftCharge, startCharge, tickCharge, type ChargeState } from './charge';
import { bulkReach, keepApart } from './bodies';
import { setupGarrison, setupKeepers, tickDefenders } from './defenders';
import { beginField, checkField, facingOf, newField, setupField, strength, tickField, type FieldState } from './field';
import { RaidGrid, STEP_X, STEP_Y, tilesBetween, toField, toTile, type FlowField, type Pt } from './grid';
import { commanderAct, deployHero, faceWall, setupHome, tickHandOver, tickRaidHeroes } from './heroes';
import { setupHunt, type Eclipse } from './hunt';
import { guardWay, newMind, slide, type Walk } from './move';
import { newRelief, shiftRelief, tickRelief, type ReliefState } from './relief';
import { beginTide, newTide, tickTide, tideBlessed } from './tide';
import { shiftBosses, tickBosses } from './tideBoss';
import type { TideState } from './tideTypes';
import { tickShots, tickTowers, tickTraps } from './towers';
import { tickTroops } from './troops';
import type { AssaultConfig, Mind, RaidBuilding, RaidEvent, RaidResult, RaidShot, RaidTrap, RaidWall } from './types';
import { canDrop, lootTaken, setupVillage, sweepVillage } from './village';
import { newWaves, tickCaptains, tickWaves, type WaveState } from './waves';
import { dodging, shiftZones, tickZones } from './zones';
import type { Body } from '../smoothView';

export type RaidHero = AllyHeroUnit & { reviveAt: number };

/** Tướng nhìn thấy công trình trong chừng này px (bề dọc nhân 1,4 như cách đo tầm đánh). */
const VIEW_PX = 720;
/** Thức thần của Megumi giữ làng địch đuổi người công tối đa chừng này ô quanh chỗ Megumi đứng gác. */
const SHIKI_TILES = 12;
/** Boss gục còn nằm trên sân chừng này, cho kịp cảnh đổ xuống (BOSS_FALL_MS ở SheetRig). */
const BOSS_BODY_MS = 2100;
/** Hết quân mà chưa phá xong thì chờ chừng này rồi khép trận. */
const IDLE_END_MS = 1800;
/** Các chiêu không quét trúng tường: gồng, biến hình, bay tới, gọi phân thân, đòn thứ tư của Kael. */
const SOFT_CASTS = new Set<CommanderSkillKind>(['transform', 'channel', 'cloud', 'clone', 'upper']);

/** Giữa sân. */
const MID = toField(MAP_TILES / 2, MAP_TILES / 2);

export class AssaultSim extends DefenseSim {
  phase: 'scout' | 'fight' | 'end' = 'scout';
  startedAt = 0;
  endsAt: number = ASSAULT.timeMs;
  readonly hold: boolean;
  /** Phe của ngôi làng và phe tới đánh. */
  readonly homeSide: DefenseSide;
  readonly raidSide: DefenseSide;
  /** Kiểu đi của tướng người chơi: giữ làng thì qua được tường nhà mình. */
  readonly walk: Walk;
  readonly midX = MID.x;
  readonly midY = MID.y;
  /** Giữ làng: các đợt đổ bộ, chỗ gác của từng tướng, và lúc tướng địch đang ra đòn. */
  readonly waves: WaveState = newWaves();
  /** Thú triều: đợt quái, boss, vùng chiêu. Trận khác thì null. */
  readonly tide: TideState | null;
  /** Trận trực diện trên sân trống: đợt quân và thanh so sức. Dùng chung sổ boss và vùng chiêu của `tide`. Trận khác thì null. */
  readonly field: FieldState | null;
  /** Khí thế và Xung phong. Đấu người chơi và đánh thử làng mình thì null. */
  readonly charge: ChargeState | null;
  /** Đánh làng máy: viện binh và lúc làng vỡ. Trận khác thì null. */
  readonly relief: ReliefState | null;
  /** Săn boss: La Hầu. Trận khác thì null. */
  readonly hunt: Eclipse | null;
  override readonly blessings: BlessingState | null;
  /** Lần cuối người chơi tự tay lái tướng thống lĩnh. */
  steeredAt = -1e9;
  readonly homeOf = new Map<HeroId, Pt>();
  foeTurn = false;
  readonly grid = new RaidGrid();
  readonly buildings: RaidBuilding[] = [];
  readonly walls: RaidWall[] = [];
  readonly traps: RaidTrap[] = [];
  readonly shots: RaidShot[] = [];
  /** Mọi công trình và tường theo mã đơn vị; `buildingIds` đổi mã đơn vị ra số thứ tự trong `buildings`. */
  readonly structs = new Map<number, DefenseUnit>();
  readonly buildingIds = new Map<number, number>();
  readonly noDrop = new Int16Array(MAP_TILES * MAP_TILES);
  fallen = 0;
  wallsDown = 0;
  townhallDown = false;
  stars = 0;
  raidQueue: RaidEvent[] = [];
  raidResult: RaidResult | null = null;

  /** Quân còn trong tay và số lính đã thả. */
  readonly left: RaidArmy = {};
  used = 0;
  /** Tướng chưa thả xuống sân. */
  readonly waiting = new Set<HeroId>();
  readonly reserve = new Map<HeroId, RaidHero>();
  readonly downed = new Set<HeroId>();

  trapAt = 0;
  trapSource!: DefenseUnit;
  spreadAt = 0;
  readonly tilesPerPx = 1 / 64;

  /** Người chơi đang cầm tướng thống lĩnh. */
  steered = false;
  /** Tướng thống lĩnh đang trong lượt tự đánh: lúc đó mục tiêu là tường chắn đường, chỗ người chơi chỉ, rồi tới mục tiêu tự chọn. */
  acting = false;
  heroWall = -1;
  heroAim: number | null = null;
  orderSeen: object | null = null;
  castGround = false;

  private readonly minds = new Map<number, Mind>();
  private readonly flying = new Map<number, boolean>();
  private near: DefenseUnit[] = [];
  private frontWall: DefenseUnit | null = null;
  private viewer: { x: number; y: number } | null = null;
  private viewWalls = false;
  private guardList: DefenseUnit[] = [];
  private guardSeq = -1;
  private guardAt = -1;
  private solveAt = 0;
  private castSeen = -1;
  private idleAt = 0;
  private idleMs = 0;

  constructor(readonly raid: AssaultConfig) {
    super({
      mode: 'defense',
      stage: raid.plan.level,
      castleLevel: 1,
      troopLevels: [...raid.troopLevels],
      troopPower: raid.troopPower,
      commander: { heroId: raid.squad[0].heroId, level: raid.squad[0].level },
      allies: raid.squad.slice(1, 5).map((m) => ({ ...m })),
      seed: raid.seed,
      autoSkill: raid.autoSkill,
      shikigami: raid.shikigami,
      foeFullKit: raid.keeperFullKit,
      foeShikigami: raid.keeperShiki,
      items: raid.items ? [...raid.items] : undefined,
    });
    this.hold = raid.role === 'hold';
    this.field = raid.field ? newField(raid.field) : null;
    this.charge = raid.noCharge ? null : newCharge(!!raid.field?.even);
    this.relief = this.hold || raid.hunt || raid.noCharge ? null : newRelief();
    this.tide = raid.tide || raid.field ? newTide(raid.tide?.seed ?? raid.seed ?? 1, raid.tide?.from) : null;
    this.blessings = raid.tide ? new BlessingState(raid.seed ?? 11, TIDE_BLESSINGS) : null;
    this.homeSide = this.hold ? 'ally' : 'enemy';
    this.raidSide = this.hold ? 'enemy' : 'ally';
    this.walk = this.hold ? 'guard' : 'foot';
    this.enemyBuff = { hpMult: 1, atkMult: 1 };
    this.laneTop = toField(-2, -2).y;
    this.laneBottom = toField(MAP_TILES + 2, MAP_TILES + 2).y;
    this.fieldWidth = toField(MAP_TILES + 2, -2).x + 10;
    this.events = [];
    for (const [k, n] of Object.entries(raid.army)) if (n > 0) this.left[Number(k)] = n;
    const c = this.commander!;
    setupVillage(this);
    setupGarrison(this);
    if (this.hold && !raid.field?.noHero) setupHome(this);
    else {
      // Chưa ai ra trận: tướng thống lĩnh nằm chờ ngoài sân, Phó tướng ở hàng dự bị.
      for (const m of this.squadOrder) this.waiting.add(m.heroId);
      for (const a of this.allyHeroes.splice(0)) this.reserve.set(a.heroId, a);
      c.alive = false;
      c.reviveAt = Infinity;
      c.deadAt = -1e9;
      setupKeepers(this);
      c.x = MID.x;
      c.y = MID.y;
    }
    if (this.field) {
      for (const u of [...this.units, ...this.allyHeroes]) u.facing = facingOf('ally');
      setupField(this);
    }
    this.hunt = raid.hunt ? setupHunt(this) : null;
    if (this.hunt) enroll(this, 'enemy', [this.hunt.unit], CHARGE.hunt);
    else if (!this.hold) enrollVillage(this);
    this.trapSource = { ...c, id: -1, side: this.homeSide, hero: null, kind: -1, alive: false };
    this.look(c);
  }

  // ------------------------------------------------------------ tra cứu

  get percent(): number {
    if (this.hunt) return 100 - Math.ceil(100 * this.hunt.unit.hp / this.hunt.unit.maxHp);
    if (this.field) return Math.floor(100 * (1 - strength(this, 'enemy')));
    return this.buildings.length ? Math.floor((100 * this.fallen) / this.buildings.length) : 100;
  }

  get timeLeftMs(): number {
    if (this.phase === 'scout') return this.fightMs;
    return Math.max(0, this.endsAt - (this.raidResult ? this.startedAt + this.raidResult.timeMs : this.time));
  }

  /** Người đứng ở `x` quay mặt về đâu: giữ làng thì nhìn ra ngoài, sân trống thì nhìn sang phe địch. */
  outward(x: number): 1 | -1 {
    return this.field || x >= this.midX ? 1 : -1;
  }

  /** Trận này được đánh trong bao lâu. */
  private get fightMs(): number {
    return this.field ? this.field.spec.timeMs : this.hunt ? HUNT.timeMs : this.hold ? HOLD.timeMs : ASSAULT.timeMs;
  }

  /** Trận đã chạy được bao lâu. */
  get elapsedMs(): number {
    if (this.phase === 'scout') return 0;
    return this.raidResult ? this.raidResult.timeMs : this.time - this.startedAt;
  }

  /** Số lính còn chưa thả. */
  get remaining(): number {
    return Object.values(this.left).reduce((s, n) => s + n, 0);
  }

  loot() {
    return lootTaken(this);
  }

  mind(id: number): Mind {
    let m = this.minds.get(id);
    if (!m) this.minds.set(id, (m = newMind()));
    return m;
  }

  forgetMind(id: number): void {
    this.minds.delete(id);
  }

  flies(kind: number): boolean {
    let f = this.flying.get(kind);
    if (f === undefined) this.flying.set(kind, (f = kind >= 0 && !!troopDef(kind).flying));
    return f;
  }

  cmdDef(): number {
    return cmd.commanderDef(this);
  }

  /** Người của phe `side` đang ở trên sân, kể cả Phó tướng của người chơi. */
  private folk(side: DefenseSide): GuardFoe[] {
    const out: GuardFoe[] = [];
    for (const u of this.units) if (u.alive && u.side === side && !this.structs.has(u.id)) out.push(u);
    if (side === 'ally') for (const a of this.allyHeroes) if (a.alive) out.push(a);
    return out;
  }

  /** Mọi người bên tấn công đang ở trên sân. */
  raiders(): GuardFoe[] {
    return this.folk(this.raidSide);
  }

  /** Mọi người giữ làng. */
  homeFolk(): readonly GuardFoe[] {
    return this.hold ? this.folk('ally') : this.defenders();
  }

  /** Lính và tướng phe địch trên sân. Danh sách dùng chung trong một nhịp nên có thể còn người vừa gục, nhớ xét `alive`. */
  defenders(): readonly DefenseUnit[] {
    if (this.guardAt !== this.time || this.guardSeq !== this.seq) {
      this.guardAt = this.time;
      this.guardSeq = this.seq;
      this.guardList = this.units.filter((u) => u.alive && u.side === 'enemy' && !this.structs.has(u.id));
    }
    return this.guardList;
  }

  /** Cho phép tính lại tối đa một đường mỗi 40 ms; việc gấp (người chơi vừa chỉ) thì tính ngay. */
  path(get: (fresh: boolean) => FlowField | null, urgent = false): FlowField | null {
    const before = this.grid.solved;
    const f = get(urgent || this.time >= this.solveAt);
    if (this.grid.solved !== before) this.solveAt = this.time + 40;
    return f;
  }

  /** Đường từ `at` vào công trình số `index` có phải phá tường không. */
  wallOnWay(index: number, at: Pt): boolean {
    const b = this.buildings[index];
    const f = this.grid.field(b.unit.id, b.rect, 0.8, this.time, false);
    return !!f && this.grid.firstWall(f, at.x, at.y) >= 0;
  }

  /** Dời điểm đứng của các công trình (và của La Hầu) về mép gần `who` nhất và nhớ những công trình `who` nhìn thấy. */
  look(who: { x: number; y: number }, walls = false): void {
    this.hunt?.face(who);
    this.viewer = who;
    this.viewWalls = walls;
    const at = toTile(who.x, who.y);
    this.near = [];
    let best: DefenseUnit | null = null;
    let bd = Infinity;
    for (const b of this.buildings) {
      const u = b.unit;
      if (!u.alive) continue;
      const r = b.rect;
      const gx = Math.max(r.x + 0.3, Math.min(r.x + r.size - 0.3, at.x));
      const gy = Math.max(r.y + 0.3, Math.min(r.y + r.size - 0.3, at.y));
      u.x = MID.x + (gx - gy) * STEP_X;
      u.y = MID.y + (gx + gy - MAP_TILES) * STEP_Y;
      const d = Math.hypot(u.x - who.x, (u.y - who.y) * 1.4);
      if (d <= VIEW_PX) this.near.push(u);
      if (d < bd) {
        bd = d;
        best = u;
      }
    }
    if (!this.near.length && best) this.near.push(best);
    this.frontWall = walls ? this.wallAhead(who, at) : null;
  }

  /** Đoạn tường ngay trước mặt trên đường thẳng tới mục tiêu gần nhất (cho thức thần và phân thân không biết tìm đường). */
  private wallAhead(who: { x: number; y: number }, at: Pt): DefenseUnit | null {
    let goal: DefenseUnit | null = null;
    let bd = Infinity;
    const check = (u: DefenseUnit) => {
      const d = this.sdist(who, u);
      if (!u.alive || d >= bd) return;
      bd = d;
      goal = u;
    };
    for (const u of this.near) check(u);
    for (const u of this.defenders()) check(u);
    if (!goal) return null;
    const to = toTile((goal as DefenseUnit).x, (goal as DefenseUnit).y);
    const d = Math.hypot(to.x - at.x, to.y - at.y);
    for (let s = 0.25; s <= Math.min(d, 1.7); s += 0.25) {
      const w = this.grid.wallAt(RaidGrid.cell(at.x + ((to.x - at.x) * s) / d, at.y + ((to.y - at.y) * s) / d));
      if (w >= 0) return faceWall(this, w, at);
    }
    return null;
  }

  // ------------------------------------------------------------ ghi đè phần chung

  /** Trong `allies()` của phe giữ làng có cả công trình ở gần khi tướng địch đang ra đòn, để chiêu của họ quét trúng nhà. */
  override allies(): DefenseUnit[] {
    if (!this.hold) return super.allies();
    const out = super.allies().filter((u) => !this.structs.has(u.id));
    if (this.foeTurn) for (const u of this.near) if (u.alive) out.push(u);
    return out;
  }

  override isBuilding(u: { id: number }): boolean {
    return this.structs.has(u.id);
  }

  override isBossUnit(e: DefenseUnit): boolean {
    return super.isBossUnit(e) || isBossId(e.beast);
  }

  override finalBout(side: 'ally' | 'enemy'): boolean {
    if (this.field) return side === 'enemy' || this.field.wave >= this.field.spec.waves.length;
    return !!this.hunt && side === 'ally';
  }

  override pickBlessing(id: BlessingId): boolean {
    if (!super.pickBlessing(id)) return false;
    tideBlessed(this, id);
    return true;
  }

  override lookFrom(who: { x: number; y: number }): void {
    const u = who as Partial<DefenseUnit>;
    if (!this.hold && u.side !== 'enemy') this.look(who, u.shiki?.id !== 'nue');
  }

  override bulkReach(by: GuardFoe, foe: GuardFoe): number {
    return this.field ? bulkReach(this, by, foe) : 0;
  }

  override shikiWay(u: DefenseUnit, x: number, y: number): { x: number; y: number } {
    if (u.side !== this.homeSide || u.shiki!.id === 'nue') return { x, y };
    const p = guardWay(this, toTile(u.x, u.y), toTile(x, y));
    return toField(p.x, p.y);
  }

  override shikiPrey(u: DefenseUnit, pool: GuardFoe[]): GuardFoe[] {
    const g = u.side === 'enemy' ? this.unit(u.shiki!.ownerId)?.guard : null;
    if (!g) return pool;
    return pool.filter((f) => tilesBetween(g.homeX, g.homeY, f.x, f.y) <= SHIKI_TILES || tilesBetween(u.x, u.y, f.x, f.y) <= 2);
  }

  override enemies(): DefenseUnit[] {
    if (this.hold) return super.enemies();
    const out = this.defenders().filter((u) => u.alive && !(this.hunt?.aloft && u === this.hunt.unit));
    for (const u of this.near) if (u.alive) out.push(u);
    if (this.frontWall?.alive) out.push(this.frontWall);
    return out;
  }

  override army(side: DefenseSide): DefenseUnit[] {
    return super.army(side).filter((u) => !this.structs.has(u.id));
  }

  override dimmable(e: DefenseUnit): boolean {
    return super.dimmable(e) && !this.structs.has(e.id) && e !== this.hunt?.unit;
  }

  override controllable(e: GuardFoe): e is DefenseUnit {
    return super.controllable(e) && !this.structs.has(e.id);
  }

  override pushUnit(u: DefenseUnit, dx: number, dy = 0): void {
    const from = { x: u.x, y: u.y };
    u.x += dx;
    u.y += dy;
    slide(this, u, from, this.flies(u.kind) ? 'fly' : u.side === this.homeSide ? 'guard' : 'foot');
  }

  override unit(id: number): DefenseUnit | undefined {
    return this.structs.get(id) ?? super.unit(id);
  }

  override aimOf(target: number): { x: number; y: number } | undefined {
    const i = this.buildingIds.get(target);
    return i !== undefined ? this.buildings[i] : super.aimOf(target);
  }

  override groundY(y: number): number {
    return y;
  }

  override commanderLeashX(): number {
    return this.maxUnitX();
  }

  override commanderIdleX(): number {
    return this.commander?.x ?? 0;
  }

  override focusedTargetId(): number | null {
    if (!this.acting) return super.focusedTargetId();
    if (this.heroWall >= 0) return this.walls[this.heroWall].unit.id;
    const own = super.focusedTargetId();
    if (own !== null || this.time < this.holdUntil) return own;
    return this.heroAim;
  }

  /** Việc hẹn giờ của một chiêu chạy sau lúc tung chiêu, khi công trình đã dời theo người khác: nhìn lại từ chỗ người tung chiêu. */
  override schedule(delayMs: number, token: number, fn: () => void): void {
    const who = this.hold ? null : this.viewer;
    const walls = this.viewWalls;
    super.schedule(
      delayMs,
      token,
      who
        ? () => {
            this.look(who, walls);
            fn();
          }
        : fn,
    );
  }

  override squadRoster(): SquadRosterSlot[] {
    const live = super.squadRoster();
    return this.squadOrder.map((m): SquadRosterSlot => {
      const s = live.find((o) => o.heroId === m.heroId);
      if (this.waiting.has(m.heroId)) {
        const a = this.reserve.get(m.heroId);
        const hp = a?.maxHp ?? this.commander!.maxHp;
        return { heroId: m.heroId, level: m.level, hp, maxHp: hp, energy: s?.energy ?? this.heroBank.get(m.heroId)?.state.energy ?? 0, alive: false, reviveLeftMs: 0, active: false, waiting: true, x: 0, y: 0 };
      }
      return { ...s!, reviveLeftMs: this.hold && !this.field && !s!.alive ? Math.max(1, this.reviveIn(m.heroId)) : 0 };
    });
  }

  /** Giữ làng: còn bao lâu nữa tướng này đứng dậy. */
  private reviveIn(id: HeroId): number {
    const dead = this.cmdState!.heroId === id ? this.commander!.deadAt : (this.allyHeroes.find((a) => a.heroId === id)?.deadAt ?? this.time);
    return HOLD.reviveMs - (this.time - dead);
  }

  /** Vừa đổi tướng cầm lái: việc đang nghĩ dở bỏ đi, chỗ gác đi theo từng người. */
  syncHomes(): void {
    this.forgetMind(this.commander!.id);
    if (!this.hold) return;
    this.mind(this.commander!.id).home = this.homeOf.get(this.cmdState!.heroId) ?? null;
    for (const a of this.allyHeroes) {
      this.forgetMind(a.id);
      this.mind(a.id).home = this.homeOf.get(a.heroId) ?? null;
    }
  }

  override selectHero(id: HeroId): boolean {
    const ok = super.selectHero(id);
    if (ok) this.syncHomes();
    return ok;
  }

  override itemTick(): void {
    const c = this.commander!;
    const st = this.cmdState!;
    if (this.waiting.has(st.heroId)) {
      // Tướng thống lĩnh chưa ra trận: trang bị của họ chưa dùng, cũng không để trang bị hồi sinh gọi nhầm.
      this.cmdState = null;
      super.itemTick();
      this.cmdState = st;
    } else {
      const down = !c.alive;
      const { x, y } = c;
      const from = this.events.length;
      super.itemTick();
      if (down && c.alive) {
        // Các chế độ khác đưa tướng về cổng thành; ở đây tướng đứng dậy ngay chỗ vừa gục.
        for (const e of this.events.slice(from)) {
          if (e.type === 'commander') Object.assign(e, { x, y });
          else if (e.type === 'item') for (const t of e.targets) if (t.id === c.id) Object.assign(t, { x, y });
        }
        c.x = x;
        c.y = y;
        this.forgetMind(c.id);
      }
    }
    for (const id of [...this.downed]) {
      const lead = st.heroId === id;
      const a = this.allyHeroes.find((o) => o.heroId === id);
      const up = lead ? c : a;
      if (!up?.alive) continue;
      this.downed.delete(id);
      this.raidQueue.push({ type: 'hero', t: this.time, heroId: id, state: 'back', x: up.x, y: up.y });
    }
  }

  // ------------------------------------------------------------ thả quân, vào trận, kết trận

  /** Lần thả đầu tiên bắt đầu trận và đồng hồ. */
  begin(): void {
    if (this.phase !== 'scout') return;
    this.phase = 'fight';
    this.startedAt = this.time;
    this.endsAt = this.time + this.fightMs;
    this.waves.nextAt = this.time + HOLD.firstMs;
    if (this.field) beginField(this);
    else if (this.tide) beginTide(this);
    this.hunt?.start(this);
    this.itemSquad.delay(this.time);
  }

  /** Người chơi bấm Xung phong. */
  requestCharge(): boolean {
    return this.phase === 'fight' && !this.ended && startCharge(this, 'ally');
  }

  override routMult(): number {
    return this.relief?.routed ? RELIEF.rout : 1;
  }

  override dodging(foe: Pt): boolean {
    const c = this.commander;
    return !!c && !!(this.tide ?? this.hunt) && dodging(this, toTile(c.x, c.y), toTile(foe.x, foe.y));
  }

  override rushMove(side: DefenseSide): number {
    return charging(this, side) ? CHARGE.move : 1;
  }

  override rushAspd(side: DefenseSide): number {
    return charging(this, side) ? CHARGE.aspd : 0;
  }

  canDrop(x: number, y: number): boolean {
    return canDrop(this, toTile(x, y));
  }

  /** Thả một lính xuống sân tại (x, y). */
  deploy(kind: number, x: number, y: number): boolean {
    if (this.ended || !this.left[kind] || !this.canDrop(x, y)) return false;
    this.begin();
    this.left[kind]--;
    this.used++;
    this.summoned++;
    const u = this.spawnTroop(kind, x, y);
    this.events.push({ type: 'summon', t: this.time, unit: u.id, kind, x, y });
    return true;
  }

  deployHero(id: HeroId, x: number, y: number): boolean {
    return deployHero(this, id, x, y);
  }

  /** Rút quân: khép trận với số sao đang có. Giữ làng mà bỏ cuộc là thua. */
  surrender(): void {
    if (!this.ended) this.finish(!this.hold && this.stars > 0 ? 'victory' : 'defeat');
  }

  override finish(outcome: 'victory' | 'defeat' | 'aborted'): void {
    if (this.ended) return;
    this.phase = 'end';
    const loot = lootTaken(this);
    const share = (k: 'gold' | 'wood' | 'stone') => (this.raid.loot[k] ? loot[k] / this.raid.loot[k] : 0);
    this.raidResult = {
      stars: this.stars,
      percent: this.percent,
      townhall: this.townhallDown,
      loot,
      lootShare: Math.min(1, (share('gold') + share('wood') + share('stone')) / 3),
      timeMs: this.time - this.startedAt,
      used: this.used,
      // Đi đánh: lính mình đã thả và đã mất. Giữ làng: địch đã đổ bộ và đã bị hạ.
      lost: Math.max(0, this.used - (this.hold ? this.raiders() : this.troops()).length),
      ...(this.tide && !this.field && { tide: { cleared: this.tide.cleared, kills: this.tide.kills, bosses: this.tide.bossKills } }),
    };
    for (const u of [...this.units, ...this.allyHeroes]) u.moving = false;
    super.finish(outcome);
  }

  consumeRaidEvents(): RaidEvent[] {
    if (!this.raidQueue.length) return [];
    const out = this.raidQueue;
    this.raidQueue = [];
    return out;
  }

  // ------------------------------------------------------------ vòng lặp

  override advance(realMs: number): void {
    if (this.phase === 'fight') return super.advance(realMs);
    // Đang xem làng hoặc trận đã xong: chỉ đồng hồ hình ảnh chạy cho người và hiệu ứng trên sân cử động, trận vẫn đứng yên.
    this.idleMs += Math.min(DEF_MAX_FRAME_MS, Math.max(0, realMs));
    const step = Math.floor(this.idleMs / DEF_STEP_MS) * DEF_STEP_MS;
    this.idleMs -= step;
    this.time += step;
  }

  override get leftover(): number {
    return this.phase === 'fight' ? this.acc : this.idleMs;
  }

  override eachBody(add: (b: Body) => void): void {
    for (const u of this.units) if (!this.structs.has(u.id)) add(u);
    this.allyHeroes.forEach(add);
    this.clones.forEach(add);
    this.foeClones.forEach(add);
    if (this.tide) for (const z of this.tide.zones) if (z.chase && !z.place) add(z);
  }

  /** Chạy thẳng `ms` mô phỏng (kiểm thử, máy tự đánh). */
  override run(ms: number): void {
    const end = this.time + ms;
    while (this.phase === 'fight' && this.time < end && !this.blessings?.offer) this.tick(DEF_STEP_MS);
  }

  override tick(dt: number): void {
    this.time += dt;
    const c = this.commander!;
    const frozen = this.time < this.cinematicUntil;
    if (frozen) this.holdClocks(dt);
    this.look(c);
    cmd.commanderTick(this, dt);
    this.watchCast();
    if (!frozen) this.itemTick();
    this.runScheduled();
    if (frozen) for (const u of this.units) u.moving = false;
    else {
      tickCharge(this);
      if (this.field) tickField(this);
      else if (this.tide) tickTide(this);
      else if (this.hold) tickWaves(this);
      else if (this.relief) tickRelief(this);
      tickTowers(this);
      tickShots(this);
      tickTraps(this);
      if (this.hunt) this.hunt.tick(this, dt);
      else tickDefenders(this, dt);
      if (this.hold) tickCaptains(this, dt);
      this.look(c);
      cmd.tickStatuses(this, dt);
      this.onFoot(this.clones, () => wukongDef.tickClones(this, dt));
      if (this.foeClones.length) this.onFoot(this.foeClones, () => wukongDef.tickFoeClones(this, dt));
      tickRaidHeroes(this, dt);
      this.onFoot(
        this.units.filter((u) => u.alive && u.shiki && u.shiki.id !== 'nue'),
        () => shikiDef.tickShiki(this, dt),
      );
      tickTroops(this, dt);
      if (this.tide) {
        tickBosses(this, dt);
        tickZones(this, dt);
      }
    }
    commanderAct(this, dt);
    this.watchCast();
    if (this.field && !frozen) keepApart(this, dt);
    tickHandOver(this);
    sweepVillage(this);
    this.sweepBodies();
    this.hunt?.home();
    if (!this.ended) this.checkEnd();
  }

  /** Thời gian ngưng (tuyệt kỹ của Kael): lùi mọi đồng hồ của làng và đồng hồ trận. */
  private holdClocks(dt: number): void {
    if (this.hunt?.unit.wardUntil) this.hunt.unit.wardUntil += dt;
    this.endsAt += dt;
    for (const b of this.buildings) if (b.tower) b.tower.next += dt;
    this.waves.nextAt += dt;
    this.waves.cameAt += dt;
    if (this.field?.nextAt) this.field.nextAt += dt;
    shiftCharge(this, dt);
    shiftRelief(this, dt);
    for (const l of this.waves.queue) l.at += dt;
    for (const s of this.shots) s.at += dt;
    for (const t of this.traps) if (t.fireAt) t.fireAt += dt;
    if (!this.tide) return;
    this.tide.nextAt += dt;
    this.tide.cameAt += dt;
    for (const s of this.tide.queue) s.at += dt;
    shiftZones(this, dt);
    shiftBosses(this, dt);
  }

  /** Chạy phần đi lại của các chế độ khác rồi giữ mọi người trên lối đi được. */
  private onFoot(list: readonly { x: number; y: number; side?: DefenseSide }[], move: () => void): void {
    const before = list.map((u) => ({ u, x: u.x, y: u.y }));
    move();
    for (const b of before) if (b.u.x !== b.x || b.u.y !== b.y) slide(this, b.u, b, (b.u.side ?? 'ally') === this.homeSide ? 'guard' : 'foot');
  }

  /** Tướng vừa tung chiêu quét: tường quanh đường quét cũng trúng đòn. */
  private watchCast(): void {
    const cast = this.cmdState?.cast;
    if (!cast || cast.token === this.castSeen) return;
    this.castSeen = cast.token;
    if (SOFT_CASTS.has(cast.kind)) return;
    this.schedule(Math.round((cast.end - cast.start) * 0.45), cast.token, () => this.splashWalls(cast));
  }

  private splashWalls(cast: CommanderSkillCast): void {
    const a = toTile(cast.fromX, cast.fromY);
    const b = toTile(cast.toX, cast.toY);
    const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const raw = cmd.commanderAtk(this) * ASSAULT.skillVsWall;
    for (const w of this.walls) {
      if (!w.unit.alive) continue;
      const cx = w.rect.x + 0.5;
      const cy = w.rect.y + 0.5;
      const k = len ? Math.max(0, Math.min(1, ((cx - a.x) * (b.x - a.x) + (cy - a.y) * (b.y - a.y)) / len)) : 0;
      if (Math.hypot(cx - a.x - (b.x - a.x) * k, cy - a.y - (b.y - a.y) * k) <= 1.9) combat.damageUnit(this, w.unit, raw);
    }
  }

  /** Dọn thân đã mờ hết. Công trình và tường giữ lại trong `structs` để vẽ đống đổ nát. */
  private sweepBodies(): void {
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.alive || u.hero || u.guard || this.time - u.deadAt <= (isBossId(u.beast) ? BOSS_BODY_MS : DEAD_KEEP_MS)) continue;
      if (this.tide && willRise(this, u)) continue;
      this.units.splice(i, 1);
      this.minds.delete(u.id);
    }
  }

  private checkEnd(): void {
    if (this.field) return checkField(this);
    if (this.hold) return this.checkHold();
    if (this.hunt ? !this.hunt.unit.alive : this.fallen >= this.buildings.length) this.finish('victory');
    else if (this.time >= this.endsAt) this.surrender();
    else if (this.canFight()) this.idleAt = 0;
    else if (!this.idleAt) this.idleAt = this.time;
    else if (this.time - this.idleAt > IDLE_END_MS) this.surrender();
  }

  /** Giữ làng: Nhà chính sập là thua; hết giờ hoặc mọi đợt đã bị quét sạch là giữ được. */
  private checkHold(): void {
    const { waves } = this;
    if (this.townhallDown || this.fallen >= this.buildings.length) return this.finish('defeat');
    // Thú triều không có đợt cuối: đánh tới khi Nhà chính sập hoặc người chơi rút.
    if (this.tide) return;
    if (this.time >= this.endsAt) return this.finish('victory');
    const more = waves.queue.length || waves.landed < (this.raid.waves?.length ?? 0) || this.raiders().length;
    if (more) this.idleAt = 0;
    else if (!this.idleAt) this.idleAt = this.time;
    else if (this.time - this.idleAt > IDLE_END_MS / 2) this.finish('victory');
  }

  /** Còn ai đánh được hoặc còn quân trong tay không. */
  private canFight(): boolean {
    if (this.waiting.size || this.commander!.alive || this.clones.length || this.remaining > 0) return true;
    return this.allyHeroes.some((a) => a.alive) || this.units.some((u) => u.alive && u.side === 'ally' && u.atk > 0);
  }
}
