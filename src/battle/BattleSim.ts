import { MAX_TROOPS, SUMMON_COOLDOWN_MS, TROOP_DEFS, troopStats } from '../config/army';
import { laneTroopCost } from '../config/lane';
import { MineCrew } from './mineCrew';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { TerrainField } from './arena/terrain';
import { enemyBuffFor, type EnemyBuff } from '../config/enemyBuff';
import { DIEPHAM_TUNING } from '../config/diepham';
import { isBloodFull } from '../config/kael';
import { HEROES, hasSkill, heroStats, SKILL_TUNING, type HeroId } from '../config/heroes';
import { ONE_LOOK_IDS } from '../config/heroArt';
import {
  MAHORAGA_SKILLS,
  MEGUMI_CHANNEL,
  MEGUMI_SKILLS,
  SHIKIGAMI,
  SHIKIGAMI_IDS,
  TAMING_BOSS_SCALE,
  type ShikigamiId,
} from '../config/megumi';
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
import { computeTeamSynergy, type TeamMemberSpec, type TeamSynergySummary } from '../config/teamSynergy';
import { triSkillHero } from '../config/triSkillHeroes';
import { longchauMult } from '../config/vanlong';
import { WUKONG_TUNING } from '../config/wukong';
import { type Hand } from '../heroes/combo';
import { isDimmed, isSilenced, mend, rallyAspd } from '../config/counters';
import { BOSS_RULES, isBossId } from '../config/bosses';
import { ItemSquad, type ItemHolder, type ItemStatus, type ItemUnitLike } from '../systems/itemSquad';
import { FOREST_UNITS, forestIdOf } from '../config/forest';

/**
 * Mô phỏng trận PvE, không phụ thuộc Phaser và không đọc hay ghi bản lưu.
 *
 * - Đồng hồ mô phỏng tiến theo bước cố định STEP_MS. Khung hình chỉ báo thời gian thực trôi qua,
 *   nhân tốc độ x1 hoặc x2. Khi tụt khung hình, các bước còn thiếu được chạy bù (tối đa MAX_FRAME_MS
 *   mỗi khung) nên sát thương và thời điểm sự kiện không đổi.
 * - Mọi đòn đánh là một sự kiện hẹn giờ trong hàng đợi, gắn mã hành động. Đổi hành động giữa chừng
 *   (tuyệt kỹ, Long Hóa) huỷ mọi sự kiện còn lại của hành động cũ, nên không có đòn nào bị tính hai lần.
 * - Kết thúc trận xoá sạch hàng đợi và hoàn nguyên Long Hóa.
 * - Mỗi tướng một bộ hành động: Kael (đấm, Bách Liệt Quyền, Long Hóa) và Tôn Ngộ Không (gậy, Cân Đẩu Vân,
 *   Thất Thập Nhị Biến, phân thân). Phân thân là đơn vị cùng phe, không bị nhắm tới, tự biến mất khi hết giờ.
 */
import {
  type TriSkillKit,
  TRI_FALLBACK,
  STEP_MS,
  MAX_FRAME_MS,
  ARENA,
  type Team,
  type ActionKind,
  type UnitAction,
  type Unit,
  type BattleEvent,
  type BattleResult,
  type TroopUnit,
  type TroopVisualEvent,
  type AllyHeroUnit,
  type AllyVisualEvent,
  type BattleConfig,
  type PendingSkills,
  noPending,
  type HeroCtx,
  DUEL_TIME_MS,
  TRAINING_ENEMIES,
  type QueuedEvent,
  mulberry32,
  X1_TEMPO,
  TRIAL_ENERGY_MULT,
  ATTACK_DY,
  type ArenaSquadSlot,
  type SavedArenaHeroState,
} from './arena/types';
import * as kaelArena from './heroes/kael/arena';
import * as kaelForm from './heroes/kael/arenaForm';
import * as wukongArena from './heroes/wukong/arena';
import * as diephamArena from './heroes/diepham/arena';
import * as megumiArena from './heroes/megumi/arena';
import * as shikiArena from './heroes/megumi/arenaShiki';
import * as movement from './arena/movement';
import * as allies from './arena/allies';
import * as troops from './arena/troops';
import * as enemies from './arena/enemies';
import * as heroAi from './arena/heroAi';
import * as combat from './arena/combat';
import * as bosses from './arena/bosses/core';
import { keepsOut } from './arena/bosses/zones';
import type { BossZone, Shove } from './arena/bosses/types';
import { arenaKitOf } from './heroes/arenaKit';
import { WitsDuel } from './wits/WitsDuel';
import type { Body } from './smoothView';
export {
  STEP_MS,
  MAX_FRAME_MS,
  ARENA,
  type Team,
  type ActionKind,
  type WukongHitKind,
  type SheetHeroHitKind,
  type ShikiFxKind,
  type KaelHitKind,
  type AnyHitKind,
  type DragonFxKind,
  type CloudMove,
  type DashMove,
  type UnitAction,
  type Unit,
  type BattleEvent,
  type BattleResult,
  type TroopUnit,
  type TroopVisualEvent,
  type AllyHeroUnit,
  type AllyVisualEvent,
  type EnemySpec,
  type BattleConfig,
  DUEL_TIME_MS,
  TRAINING_ENEMIES,
  X1_TEMPO,
  TAUNT_RADIUS,
  type ArenaSquadSlot,
} from './arena/types';

import { BattleGuard } from './arena/Guard';

/** Đòn thường của các tướng: bước đi hoặc né thì bỏ dở được. Chiêu thì phải đánh cho xong. */
const BASIC_ACTS: ReadonlySet<string> = new Set([
  'basic',
  'staff',
  'lubuBasic',
  'chucuoiBasic',
  'diephamBasic',
  'vanlongBasic',
  'megumiBasic',
  ...ONE_LOOK_IDS.map((id) => `${id}Basic`),
  'duongtienGiantBasic',
  'duongtienGiantChop',
  'nhatthucGiantBasic',
]);

export class BattleSim {
  readonly guard = new BattleGuard();
  readonly terrain: TerrainField | null;
  /** Trí Chiến: lớp điều khiển lượt. null ở mọi chế độ khác. */
  readonly wits: WitsDuel | null;

  requestGuard(): boolean {
    if (this.ended || !this.player.hero.alive || this.time < this.cinematicUntil) return false;
    return this.guard.raise(this.time);
  }

  time = 0;
  speed: 1 | 2 | 3 = 1;
  autoSkill = false;
  /** Phó tướng tự tung chiêu và tự hóa rồng. Tắt thì chỉ đánh thường. */
  autoSub = true;
  readonly units: Unit[] = [];
  readonly allyHeroes: AllyHeroUnit[] = [];
  /** Trang bị đặc biệt của đội: Chủ tướng bấm để dùng, Phó tướng tự dùng. */
  readonly itemSquad: ItemSquad;
  readonly squadOrder: TeamMemberSpec[] = [];
  readonly synergy: TeamSynergySummary;
  allyQueue: AllyVisualEvent[] = [];
  heroBank = new Map<HeroId, SavedArenaHeroState>();
  moveVec = { x: 0, y: 0 };
  moveOrder: { x: number; y: number } | null = null;
  holdUntil = 0;
  /** Lần cuối người chơi tự lái tướng. */
  steeredAt = -Infinity;
  focusTargetId: number | null = null;
  /** Tướng người chơi. */
  readonly player: HeroCtx;
  /** Tướng địch (nếu có). */
  readonly foe: HeroCtx | null = null;
  /** Ngữ cảnh tướng đang chạy. Ngoài bước mô phỏng luôn là tướng người chơi. */
  cur!: HeroCtx;
  ended = false;
  result: BattleResult | null = null;
  readonly log: BattleEvent[] = [];
  queue: QueuedEvent[] = [];
  seq = 0;
  tokenSeq = 0;
  /** Số đợt tiếp viện đã ra (đợt đầu không tính) và đợt kế tiếp đang chờ ra. */
  waveIdx = 0;
  waveLaunching = false;
  enemyRef: { atk: number; hp: number } = { atk: 0, hp: 0 };
  enemyDefNorm = 1;
  /** Mức tăng sức quái của trận này, theo cấp đề xuất của màn (hoặc cấp tướng khi màn không có cấp đề xuất). */
  enemyBuff: EnemyBuff = enemyBuffFor(null);
  acc = 0;
  listeners = new Set<(e: BattleEvent) => void>();
  rand: () => number;
  spreadRand: () => number;
  maxComboHits = 0;
  /**
   * Dương Tiễn mở Thiên Nhãn hay gọi Thiên Cẩu: tới mốc này cả chiến trường đứng yên (đối thủ, lính hai phe), chỉ Dương Tiễn cử động.
   * Đối thủ bị huỷ đòn đang dở nên không có cú nào trúng trong lúc dừng hình.
   */
  cinematicUntil = 0;
  /** Đơn vị duy nhất còn cử động trong lúc dừng hình. */
  cinematicBy = 0;
  readonly timeLimit: number;
  /** Boss Đấu trường: vùng chiêu trên sàn, người đang bị đẩy hoặc kéo (battle/arena/bosses). */
  bossZones: BossZone[] = [];
  zoneSeq = 0;
  shoves: Shove[] = [];
  /** Chỗ mỗi Phó tướng tự né đang chạy tới, theo mã Phó tướng. */
  fleeing = new Map<number, { x: number; y: number }>();

  /** Trận có boss dùng bộ chiêu Đấu trường. */
  get hasBoss(): boolean {
    return this.bossCount > 0;
  }
  bossCount = 0;

  /** Tướng của ngữ cảnh đang chạy (bên ngoài bước mô phỏng: tướng người chơi). */
  get hero(): Unit {
    return this.cur.hero;
  }
  get heroId(): HeroId {
    return this.cur.heroId;
  }
  /** Chế độ dùng thử toàn bộ kỹ năng (chỉ tướng người chơi). */
  get trial(): boolean {
    return this.cur.trial;
  }
  get pending(): PendingSkills {
    return this.cur.pending;
  }
  set pending(p: PendingSkills) {
    this.cur.pending = p;
  }
  get comboHitsThisAction(): number {
    return this.cur.comboHitsThisAction;
  }
  set comboHitsThisAction(n: number) {
    this.cur.comboHitsThisAction = n;
    if (this.cur === this.player) this.maxComboHits = Math.max(this.maxComboHits, n);
  }
  /** Lãnh Địa Mặt Trăng (tuyệt kỹ Chú Cuội) của tướng đang chạy còn hiệu lực tới mốc này. */
  get moonDomainUntil(): number {
    return this.cur.moonDomainUntil;
  }
  set moonDomainUntil(t: number) {
    this.cur.moonDomainUntil = t;
  }

  /** Chạy `fn` trong ngữ cảnh một tướng rồi trả lại ngữ cảnh cũ. */
  withCtx<T>(c: HeroCtx, fn: () => T): T {
    const prev = this.cur;
    this.cur = c;
    try {
      return fn();
    } finally {
      this.cur = prev;
    }
  }

  /** Chạy `fn` trong ngữ cảnh tướng một phe (AI và kiểm thử gọi `canSkill*`, `request*` cho tướng địch). */
  ctxRun<T>(side: 'player' | 'foe', fn: () => T): T {
    const c = side === 'foe' ? this.foe : this.player;
    if (!c) throw new Error('Không có tướng địch');
    return this.withCtx(c, fn);
  }

  get ctxs(): HeroCtx[] {
    return this.foe ? [this.player, this.foe] : [this.player];
  }

  /** Tướng địch, nếu trận có. */
  get foeHero(): Unit | null {
    return this.foe?.hero ?? null;
  }

  /** Ngữ cảnh của tướng hoặc phân thân của tướng. null với quái và lính. */
  ctxOf(u: Unit): HeroCtx | null {
    for (const c of this.ctxs) if (c.hero === u || (u.ownerId !== null && u.ownerId === c.hero.id)) return c;
    return null;
  }

  /** Ngữ cảnh mà `u` chính là tướng (không tính phân thân). */
  heroCtx(u: Unit): HeroCtx | null {
    for (const c of this.ctxs) if (c.hero === u) return c;
    return null;
  }

  /** Tướng, phân thân hoặc thức thần có chủ (kể cả của Megumi phó tướng): phía được giữ chỗ khi hai thân chạm nhau. */
  heroSide(u: Unit): boolean {
    return !!this.ctxOf(u) || (!!u.shiki && u.ownerId !== null);
  }

  /** Mã tướng của đơn vị (tướng hoặc phân thân), để vẽ và hiệu ứng. */
  heroIdOf(u: Unit): HeroId | null {
    return this.ctxOf(u)?.heroId ?? null;
  }

  canAt(c: HeroCtx, level: number, skillId: string): boolean {
    // Dùng thử bỏ yêu cầu cấp, vẫn phải là kỹ năng của đúng tướng.
    return hasSkill(c.heroId, c.trial ? Infinity : level, skillId);
  }

  domainOn(c: HeroCtx): boolean {
    return !this.ended && this.time < c.moonDomainUntil;
  }

  /** Lãnh Địa Mặt Trăng của phe mình đang phủ đơn vị này. */
  allyDomain(u: Unit): boolean {
    return this.ctxs.some((c) => c.hero.team === u.team && this.domainOn(c));
  }

  /** Lãnh Địa Mặt Trăng của phe kia đang phủ đơn vị này. */
  hostileDomain(u: Unit): boolean {
    return this.ctxs.some((c) => c.hero.team !== u.team && this.domainOn(c));
  }

  /** Vàng và thợ mỏ trong trận (null khi trận không có mỏ, như chế độ dùng thử). */
  readonly crew: MineCrew | null;

  constructor(readonly cfg: BattleConfig) {
    this.itemSquad = new ItemSquad(cfg.duel ? [] : (cfg.items ?? []), 0);
    this.crew = cfg.goldEconomy ? new MineCrew() : null;
    this.rand = mulberry32(cfg.seed ?? 7);
    // Nguồn ngẫu nhiên riêng: bật dao động không làm đổi nhịp đánh và tỉ lệ chí mạng của cùng một hạt giống.
    this.spreadRand = mulberry32((cfg.seed ?? 7) ^ 0x5bd1e995);
    const bossFight = !cfg.wits && !!cfg.enemies?.some((e) => isBossId(e.forest));
    this.timeLimit = cfg.timeLimit ?? (cfg.duel ? DUEL_TIME_MS : cfg.taming ? 150_000 : bossFight ? BOSS_RULES.timeMs : 90_000);
    this.autoSkill = !!cfg.autoSkill;
    this.terrain = cfg.terrain ? new TerrainField(cfg.terrain, cfg.seed ?? 7) : null;
    const s = heroStats(cfg.heroId, cfg.level);
    const syn = computeTeamSynergy([{ heroId: cfg.heroId, level: cfg.level }, ...(cfg.allies ?? [])]);
    this.synergy = syn;
    const drop = clampDrop(cfg.drop);
    const playerHero = this.addUnit({
      team: 'hero',
      name: HEROES[cfg.heroId].name,
      look: cfg.heroId,
      x: drop.x,
      y: drop.y,
      hp: Math.round(s.hp * (1 + syn.hpBonusPct / 100)),
      atk: Math.round(s.atk * (1 + syn.atkBonusPct / 100)),
      def: Math.round(s.def * (1 + syn.defBonusPct / 100)),
      range: s.range,
      moveSpeed: s.moveSpeed,
      attackInterval: s.attackInterval,
      level: cfg.level,
    });
    this.player = {
      side: 'player',
      hero: playerHero,
      heroId: cfg.heroId,
      trial: !!cfg.unlockAllSkills,
      pending: noPending(),
      comboHitsThisAction: 0,
      moonDomainUntil: 0,
    };
    this.cur = this.player;
    const initEnergy = Math.min(SKILL_TUNING.energy.max, (cfg.startEnergy ?? 0) + syn.startEnergyBonus);
    this.hero.energy = initEnergy;
    this.squadOrder = [
      { heroId: cfg.heroId, level: Math.max(1, Math.floor(cfg.level)) },
      ...(cfg.allies ?? []).slice(0, 4).map((m) => ({ heroId: m.heroId, level: Math.max(1, Math.floor(m.level)) })),
    ];
    allies.spawnAllyHeroes(this, drop, cfg.allies ?? []);
    this.hero.cooldowns.combo = SKILL_TUNING.bachliet.firstAt;
    this.hero.cooldowns.spin = WUKONG_TUNING.bienhoa.firstAt;
    for (const m of this.squadOrder) {
      if (!this.heroBank.has(m.heroId)) {
        this.heroBank.set(m.heroId, {
          energy: initEnergy,
          cooldowns: {
            combo: SKILL_TUNING.bachliet.firstAt,
            shield: 0,
            ultimate: 0,
            cloud: 0,
            spin: WUKONG_TUNING.bienhoa.firstAt,
            dragon: 0,
            skill1: 0,
            skill2: 0,
          },
          passiveStacks: 0,
          killStacks: 0,
          pearl: 0,
          dragon: false,
          saint: false,
          reviveUsed: false,
          shield: 0,
          shieldUntil: 0,
          moonDomainUntil: 0,
          savedAt: 0,
        });
      }
    }
    // Đòn của đối thủ quy về cùng tỉ lệ máu dù tướng cấp nào (bù phòng thủ tăng theo cấp).
    // Có cấp đề xuất thì quái cố định theo cấp đó, không đổi khi tướng người chơi lên cấp.
    // Ải Thu Phục: boss luôn tính theo Megumi, dù tướng dẫn đầu là ai.
    const ref = cfg.enemyLevel != null ? heroStats(cfg.taming ? 'megumi' : cfg.heroId, cfg.enemyLevel) : s;
    const defNorm = (100 + ref.def) / 130;
    const hasArmy = !!cfg.enemyTroops?.length || !!cfg.enemyHero;
    this.enemyRef = ref;
    this.enemyDefNorm = defNorm;
    this.enemyBuff = cfg.duel ? { hpMult: 1, atkMult: 1 } : enemyBuffFor(cfg.enemyLevel ?? cfg.level);
    // Quái và quân địch thật được tăng sức theo enemyBuffFor(cấp trận); bù nhìn luyện tập giữ nguyên.
    if (cfg.taming) enemies.spawnTamingBoss(this, cfg.taming);
    else enemies.spawnEnemySpecs(this, cfg.enemies ?? (hasArmy ? [] : TRAINING_ENEMIES), cfg.enemies ? this.enemyBuff : { hpMult: 1, atkMult: 1 });
    if (cfg.enemyHero) this.foe = enemies.addFoeHero(this, cfg.enemyHero);
    for (const t of cfg.enemyTroops ?? []) enemies.addEnemyTroop(this, t.kind, t.level, t.x, t.y);
    this.wits = cfg.wits ? new WitsDuel(this) : null;
    this.schedule(this.timeLimit, 0, () => this.finish('timeout'));
  }

  /** Đợt đang đánh (tính từ 1) và tổng số đợt của trận. */
  get waveInfo(): { wave: number; total: number } {
    return { wave: this.waveIdx + 1, total: (this.cfg.waves?.length ?? 0) + 1 };
  }

  // ------------------------------------------------------------ vòng lặp

  on(fn: (e: BattleEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setSpeed(speed: 1 | 2 | 3): void {
    this.speed = speed === 3 ? 3 : speed === 2 ? 2 : 1;
  }

  setAutoSub(on: boolean): void {
    this.autoSub = on;
  }

  setAutoSkill(on: boolean): void {
    this.autoSkill = on;
  }

  /** Gọi mỗi khung hình với thời gian thực đã trôi (ms). */
  advance(realMs: number): void {
    if (this.ended) return;
    const tempo = this.speed === 3 ? 3 : this.speed === 2 ? 2 : X1_TEMPO;
    this.acc += Math.min(Math.max(0, realMs), MAX_FRAME_MS) * tempo;
    while (this.acc >= STEP_MS && !this.ended) {
      this.acc -= STEP_MS;
      if (this.acc < STEP_MS) this.beforeStep?.();
      this.stepTo(this.time + STEP_MS);
    }
  }

  // ---- phần lớp vẽ mượt đọc (battle/smoothView.ts) ----
  readonly stepMs = STEP_MS;
  readonly paused = false;
  beforeStep?: () => void;

  get leftover(): number {
    return this.acc;
  }

  /** Mọi thứ đi lại trên sân. Vùng chiêu của boss chỉ tính khi đang bám theo người. */
  eachBody(add: (b: Body) => void): void {
    this.units.forEach(add);
    this.allyHeroes.forEach(add);
    this.troops.forEach(add);
    this.crew?.miners.forEach(add);
    for (const z of this.bossZones) if (z.chase && !z.place) add(z);
  }

  /** Chạy thẳng `ms` mô phỏng (dùng cho kiểm thử). */
  run(ms: number): void {
    const target = this.time + ms;
    while (this.time + STEP_MS <= target && !this.ended) this.stepTo(this.time + STEP_MS);
  }

  stepTo(target: number): void {
    while (this.queue.length && this.queue[0].t <= target && !this.ended) {
      const e = this.queue.shift()!;
      this.time = e.t;
      e.fn();
    }
    if (this.ended) return;
    this.time = target;
    this.tick(STEP_MS);
  }

  schedule(at: number, token: number, fn: () => void): void {
    // Sự kiện hẹn giờ chạy lại trong ngữ cảnh tướng lúc hẹn (đòn của tướng địch vẫn là của tướng địch).
    const c = this.cur;
    const ev: QueuedEvent = { t: at, seq: this.seq++, token, fn: c === this.player ? fn : () => this.withCtx(c, fn) };
    let i = this.queue.length;
    while (i > 0 && (this.queue[i - 1].t > at || (this.queue[i - 1].t === at && this.queue[i - 1].seq > ev.seq))) i--;
    this.queue.splice(i, 0, ev);
  }

  cancelToken(token: number): number {
    const before = this.queue.length;
    this.queue = this.queue.filter((e) => e.token !== token);
    return before - this.queue.length;
  }

  /** Lùi một động tác cùng mọi mốc hẹn của nó. */
  delayAction(a: UnitAction, ms: number): void {
    a.start += ms;
    a.end += ms;
    let moved = false;
    for (const e of this.queue) {
      if (e.token !== a.token) continue;
      e.t += ms;
      moved = true;
    }
    if (moved) this.queue.sort((p, q) => p.t - q.t || p.seq - q.seq);
  }

  /** Số sự kiện còn chờ (kiểm thử). */
  pendingEvents(): number {
    return this.queue.length;
  }

  emit(e: BattleEvent): void {
    this.log.push(e);
    if (!this.listeners.size) return;
    // Bên ngoài (giao diện, kiểm thử) luôn thấy `sim.hero` là tướng người chơi.
    if (this.cur === this.player) for (const fn of this.listeners) fn(e);
    else this.withCtx(this.player, () => {
      for (const fn of this.listeners) fn(e);
    });
  }

  // ------------------------------------------------------------ lệnh người chơi

  /** Tướng đã mở kỹ năng này chưa. Chế độ dùng thử mở tất cả. */
  can(level: number, skillId: string): boolean {
    return this.canAt(this.cur, level, skillId);
  }

  /** Bộ kỹ năng của Tôn Ngộ Không. */
  get isWukong(): boolean {
    return this.heroId === 'wukong';
  }

  /** Tướng dùng bộ 3 kỹ năng bấm chủ động (Lữ Bố, Chú Cuội, Diệp Phàm, Vân Long). */
  get isTriSkillHero(): boolean {
    return this.triKit() !== null;
  }

  /**
   * Bộ chiêu của tướng dùng 3 kỹ năng bấm, khai báo trong `arenaKit` của tướng (battle/heroes/<tướng>/arena.ts).
   * Trả về null với Kael và Ngộ Không (hai tướng này có bộ chiêu riêng).
   */
  triKit(): TriSkillKit | null {
    const def = triSkillHero(this.heroId);
    if (!def) return null;
    return arenaKitOf(this.heroId).triKit?.(this, def) ?? null;
  }

  /** Vân Long: số tầng sấm đang có trong ngọc rồng. */
  pearlStacks(): number {
    return this.hero.pearl;
  }

  /** Diệp Phàm đang ở dạng Hoang Cổ Thánh Thể Hiển Hóa. */
  isSaint(u: Unit = this.hero): boolean {
    return !this.ended && u.alive && u.saint;
  }

  /** Mã 3 kỹ năng bấm của tướng dùng bộ 3 chiêu. */
  triSkillIds(): [string, string, string] {
    return (this.triKit() ?? TRI_FALLBACK).ids;
  }

  /** Tướng người chơi đang bị boss làm câm lặng (Chuông Lặng của Vô Minh). Tướng địch thì AI tự kiểm. */
  hushed(): boolean {
    return this.hasBoss && this.cur === this.player && isSilenced(this.hero, this.time);
  }

  unlockText(skillId: string): string {
    const sk = HEROES[this.heroId].skills.find((k) => k.id === skillId);
    return `Mở ở cấp ${sk?.unlockLevel ?? '?'}`;
  }

  /** Lãnh Địa Mặt Trăng đang phủ chiến trường. */
  isMoonDomainActive(): boolean {
    return !this.ended && this.time < this.moonDomainUntil;
  }

  busyWithHeroSkill(): boolean {
    const k = this.hero.action?.kind;
    // Tướng 3 chiêu đặt tên động tác theo cùng một kiểu (`lubuSkill1`, `nhaitiSkill3`…).
    return !!k && (/Skill[123]$/.test(k) || k === 'diephamStomp' || k === 'diephamFists' || k === 'diephamRevert' || k === 'nhatthucSwallow');
  }

  /** Kiểm tra Chiêu 1 của Lữ Bố (Xích Thố Đột Kích) hoặc Chú Cuội (Nguyệt Ảnh Lướt). */
  canSkill1(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (!this.isTriSkillHero) return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (this.hushed()) return { ok: false, reason: 'Đang bị câm lặng' };
    const id = this.triSkillIds()[0];
    if (!this.can(h.level, id)) return { ok: false, reason: this.unlockText(id) };
    if (this.busyWithHeroSkill() || this.time < h.stunnedUntil) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.rootedUntil) return { ok: false, reason: 'Đang bị trói chân' };
    if (this.time < h.cooldowns.skill1) return { ok: false, reason: 'Đang hồi chiêu' };
    return arenaKitOf(this.heroId).canSkillExtra?.(this, 1) ?? { ok: true };
  }

  /** Kiểm tra Chiêu 2 của Lữ Bố (Bá Vương Trảm) hoặc Chú Cuội (Trảm Cành Đa). */
  canSkill2(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (!this.isTriSkillHero) return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (this.hushed()) return { ok: false, reason: 'Đang bị câm lặng' };
    const id = this.triSkillIds()[1];
    if (!this.can(h.level, id)) return { ok: false, reason: this.unlockText(id) };
    if (this.busyWithHeroSkill() || this.time < h.stunnedUntil) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.skill2) return { ok: false, reason: 'Đang hồi chiêu' };
    return arenaKitOf(this.heroId).canSkillExtra?.(this, 2) ?? { ok: true };
  }

  /** Kiểm tra Chiêu 3 (Tuyệt kỹ) của Lữ Bố (Ma Thần Giáng Thế) hoặc Chú Cuội (Cây Đa Lên Trăng). */
  canSkill3(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (!this.isTriSkillHero) return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (this.hushed()) return { ok: false, reason: 'Đang bị câm lặng' };
    const id = this.triSkillIds()[2];
    const cost = this.skill3Cost();
    if (!this.can(h.level, id)) return { ok: false, reason: this.unlockText(id) };
    const k = h.action?.kind;
    if (k?.endsWith('Skill3') || k === 'diephamRevert' || k === 'nhatthucSwallow' || this.time < h.stunnedUntil) {
      return { ok: false, reason: 'Đang thi triển' };
    }
    const own = arenaKitOf(this.heroId).skill3Check?.(this, h, k);
    if (own) return own;
    if (this.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    if (h.energy < cost) return { ok: false, reason: `Cần ${cost} năng lượng` };
    return { ok: true };
  }

  /** Năng lượng cần cho chiêu 3 (Diệp Phàm không trừ một lần mà tốn dần mỗi giây khi biến hình). */
  skill3Cost(): number {
    return this.triKit()?.skill3Cost ?? CHUCUOI_TUNING.caydalentrang.cost;
  }

  requestSkill1(): boolean {
    return this.orderSkill(1, this.canSkill1().ok);
  }

  requestSkill2(): boolean {
    return this.orderSkill(2, this.canSkill2().ok);
  }

  requestSkill3(): boolean {
    return this.orderSkill(3, this.canSkill3().ok);
  }

  /** Đang dở một chiêu, bấm chiêu `slot` lúc này có được giữ lại không: chiêu đó phải hồi xong và đủ năng lượng khi chiêu đang dở kết thúc. */
  canQueue(slot: 1 | 2 | 3): boolean {
    const h = this.hero, a = h.action;
    if (!a || !h.alive || this.ended || !arenaKitOf(this.heroId).queues || !this.busyWithHeroSkill() || this.hushed()) return false;
    const ready = slot === 3 ? h.cooldowns.ultimate : h.cooldowns[`skill${slot}`];
    return this.can(h.level, this.triSkillIds()[slot - 1]) && ready <= a.end && (slot < 3 || h.energy >= this.skill3Cost());
  }

  private orderSkill(slot: 1 | 2 | 3, now: boolean): boolean {
    if (!now && !this.canQueue(slot)) return false;
    if (now) this.pending[`skill${slot}`] = true;
    this.pending.next = now ? undefined : slot;
    return true;
  }

  /**
   * Bách Liệt Quyền (Kael), hoặc Cuồng Long Loạn Vũ khi đang là rồng. Phải bấm mới ra chiêu như các chiêu khác
   * (trước đây tự dùng khi hết hồi chiêu). Có địch trong tầm gọi (`KAEL.flurry`) thì ra ngay, xa hơn thì giữ lệnh
   * `SKILL_TUNING.bachliet.queueMs` để chạy tới.
   */
  canCombo(): { ok: boolean; reason?: string } {
    if (this.isTriSkillHero || this.isWukong) return { ok: false };
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (this.hushed()) return { ok: false, reason: 'Đang bị câm lặng' };
    if (!this.can(h.level, 'bachliet')) return { ok: false, reason: this.unlockText('bachliet') };
    const k = h.action?.kind;
    if (k === 'combo' || k === 'dragonRampage') return { ok: false, reason: 'Đang đánh' };
    if (k && kaelForm.BIG_ACTS.has(k)) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.combo) return { ok: false, reason: 'Đang hồi chiêu' };
    return { ok: true };
  }

  requestCombo(): boolean {
    if (!this.canCombo().ok) return false;
    this.pending.combo = true;
    this.pending.comboUntil = this.time + SKILL_TUNING.bachliet.queueMs;
    return true;
  }

  /** Đã bấm Bách Liệt Quyền và đang chờ đối thủ vào tầm gọi. */
  comboQueued(): boolean {
    return this.pending.combo;
  }

  /** Nút Thiên Long Phá Giới (Kael) hoặc Phân Thân Thuật (Ngộ Không). */
  canUltimate(): { ok: boolean; reason?: string } {
    if (this.isTriSkillHero) return this.canSkill3();
    if (this.hushed()) return { ok: false, reason: 'Đang bị câm lặng' };
    if (this.isWukong) return wukongArena.canPhanThan(this);
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'thienlong')) return { ok: false, reason: this.unlockText('thienlong') };
    if (h.action && kaelForm.BIG_ACTS.has(h.action.kind)) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    // Dạng rồng: Long Thần Truy Kích thay Thiên Long Phá Giới, cần có đối thủ để lao tới.
    const cost = h.dragon ? SKILL_TUNING.longthan.cost : SKILL_TUNING.thienlong.cost;
    if (h.energy < cost) return { ok: false, reason: `Cần ${cost} năng lượng` };
    if (h.dragon && !this.nearest(h)) return { ok: false, reason: 'Không có đối thủ' };
    return { ok: true };
  }

  /**
   * Nút thứ ba: Đại Náo Thiên Cung (Ngộ Không), Bão Quyền (Kael) hoặc Pháp Tướng Quyền khi Kael đã hóa rồng.
   * Kael hóa rồng bằng lệnh riêng: `requestWake`.
   */
  canTransform(): { ok: boolean; reason?: string } {
    if (this.hushed()) return { ok: false, reason: 'Đang bị câm lặng' };
    if (this.isWukong) return wukongArena.canDaiNao(this);
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!h.dragon && !this.can(h.level, 'baoquyen')) return { ok: false, reason: this.unlockText('baoquyen') };
    const k = h.action?.kind;
    if (k === 'transform') return { ok: false, reason: 'Đang biến hình' };
    if (k === 'combo' || k === 'dragonRampage') return { ok: false, reason: 'Đang đánh' };
    if (k && kaelForm.BIG_ACTS.has(k)) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.dragon) return { ok: false, reason: 'Đang hồi chiêu' };
    if (!this.nearest(h)) return { ok: false, reason: 'Không có đối thủ' };
    return { ok: true };
  }

  /** Kael đã đầy Long Huyết và đang chờ người chơi bấm hóa rồng. */
  canWake(): boolean {
    const h = this.hero;
    return !this.ended && h.alive && this.heroId === 'kael' && !this.wits && !h.wake && isBloodFull(h) && this.can(h.level, 'longhoa');
  }

  requestWake(): boolean {
    if (!this.canWake()) return false;
    this.hero.wake = true;
    return true;
  }

  /** Số phân thân đang có mặt. */
  activeClones(): Unit[] {
    return this.units.filter((u) => u.ownerId !== null && u.alive);
  }

  /** Người chơi bấm tuyệt kỹ. Thực hiện ở bước mô phỏng kế tiếp. */
  requestUltimate(): boolean {
    if (this.isTriSkillHero) return this.requestSkill3();
    if (!this.canUltimate().ok) return false;
    this.pending.ultimate = true;
    return true;
  }

  requestTransform(): boolean {
    if (!this.canTransform().ok) return false;
    this.pending.transform = true;
    return true;
  }

  /** Người chơi rời trận giữa chừng. */
  abort(): void {
    this.finish('aborted');
  }

  // ------------------------------------------------------------ đơn vị

  addUnit(p: { team: Team; name: string; look: string; x: number; y: number; hp: number; atk: number; def: number; range: number; moveSpeed: number; attackInterval: number; level: number }): Unit {
    const u: Unit = {
      id: this.units.length + 1,
      ...p,
      maxHp: p.hp,
      facing: p.team === 'hero' ? 1 : -1,
      scale: 1,
      alive: true,
      moving: false,
      moveSince: 0,
      action: null,
      nextAttack: 0,
      hurtAt: -1e9,
      energy: 0,
      shield: 0,
      shieldUntil: 0,
      passiveStacks: 0,
      killStacks: 0,
      empoweredUntil: 0,
      dashRecastUntil: 0,
      dashCdEnd: 0,
      dragon: false,
      nextHand: 'L',
      cooldowns: { combo: 0, shield: 0, ultimate: 0, cloud: 0, spin: 0, dragon: 0, skill1: 0, skill2: 0 },
      dealt: 0,
      hitsLanded: 0,
      ownerId: null,
      untargetable: false,
      expireAt: 0,
      dodgeFrom: 0,
      dodgeUntil: 0,
      rootedUntil: 0,
      stunnedUntil: 0,
      burnUntil: 0,
      wetUntil: 0,
      pearl: 0,
      slowedUntil: 0,
      hasteUntil: 0,
      basicSwings: 0,
      saint: false,
      reviveUsed: false,
      skillReady: {},
      frenzy: false,
      nextSkill: 0,
      troopKind: null,
      shiki: null,
      adapt: null,
      bleedUntil: 0,
      bleedNext: 0,
      bleedBy: 0,
      buffUntil: 0,
      empowerUntil: 0,
    };
    this.units.push(u);
    return u;
  }

  unit(id: number): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  enemies(): Unit[] {
    return this.units.filter((u) => u.team === 'enemy');
  }

  foes(u: Unit): Unit[] {
    return this.units.filter((o) => o.alive && o.team !== u.team && !o.untargetable);
  }

  /** Khoảng cách trên sàn: chiều sâu (y) nén lại nên cần đứng gần hàng hơn. */
  dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    const dx = b.x - a.x;
    const dy = (b.y - a.y) * 2;
    return Math.sqrt(dx * dx + dy * dy);
  }

  nearest(u: Unit): Unit | null {
    if (u === this.player.hero && this.focusTargetId !== null) {
      const f = this.unit(this.focusTargetId);
      if (f && f.alive && f.team !== u.team && !f.untargetable) return f;
    }
    let best: Unit | null = null;
    let bd = Infinity;
    for (const o of this.foes(u)) {
      const d = this.dist(u, o);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  /** Danh sách đội hình tối đa 5 tướng để hiển thị dải chọn tướng & nhận click trên sân. */
  squadRoster(): ArenaSquadSlot[] {
    const out: ArenaSquadSlot[] = [];
    const ph = this.player.hero;
    for (const spec of this.squadOrder) {
      if (this.player.heroId === spec.heroId) {
        out.push({
          heroId: spec.heroId,
          level: ph.level,
          hp: Math.max(0, ph.hp),
          maxHp: ph.maxHp,
          energy: ph.energy,
          alive: ph.alive,
          active: true,
          x: ph.x,
          y: ph.y,
        });
      } else {
        const sub = this.allyHeroes.find((a) => a.heroId === spec.heroId);
        if (!sub) continue;
        const bank = this.heroBank.get(spec.heroId);
        const awayMs = bank ? Math.max(0, this.time - bank.savedAt) : 0;
        const regen = SKILL_TUNING.energy.perSecond * (this.player.trial ? TRIAL_ENERGY_MULT : 0.75);
        const energy = bank
          ? bank.saint
            ? Math.max(0, bank.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * awayMs) / 1000)
            : Math.min(SKILL_TUNING.energy.max, bank.energy + (regen * awayMs) / 1000)
          : 0;
        out.push({
          heroId: spec.heroId,
          level: sub.level,
          hp: Math.max(0, sub.hp),
          maxHp: sub.maxHp,
          energy,
          alive: sub.alive,
          active: false,
          x: sub.x,
          y: sub.y,
        });
      }
    }
    return out;
  }

  /** Chuyển quyền điều khiển trực tiếp (di chuyển + toàn bộ bộ kỹ năng) sang một tướng khác trong đội hình. */
  selectHero(targetId: HeroId): boolean {
    if (this.ended) return false;
    const ph = this.player.hero;
    const outId = this.player.heroId;
    if (outId === targetId) return ph.alive;
    const subIdx = this.allyHeroes.findIndex((a) => a.heroId === targetId && a.alive);
    if (subIdx < 0) return false;
    // Đổi tướng hạ thế đỡ. Thời gian hồi dùng chung cho cả đội.
    this.guard.until = 0;

    if (ph.action) {
      this.cancelToken(ph.action.token);
      ph.action = null;
    }
    this.player.pending = noPending();
    for (const cl of [...this.units]) {
      if ((cl.ownerId === ph.id || cl.ownerId === this.allyHeroes[subIdx].id) && cl.alive && !cl.shiki) wukongArena.dismissClone(this, cl);
    }
    arenaKitOf(outId).onSwapOut?.(this);
    const outStats = { atk: ph.atk, maxHp: ph.maxHp };

    this.heroBank.set(outId, {
      energy: ph.energy,
      cooldowns: { ...ph.cooldowns },
      passiveStacks: ph.passiveStacks,
      killStacks: ph.killStacks,
      pearl: ph.pearl,
      dragon: ph.dragon,
      saint: ph.saint,
      reviveUsed: ph.reviveUsed,
      // Khiên đang mang đi theo tướng sang vai Phó tướng.
      shield: 0,
      shieldUntil: 0,
      moonDomainUntil: this.player.moonDomainUntil,
      savedAt: this.time,
    });

    const outAlive = ph.alive;
    const outHex = ph.hex;
    const outRatio = outAlive ? Math.max(0.02, Math.min(1, ph.hp / Math.max(1, ph.maxHp))) : 0;
    const outX = ph.x;
    const outY = ph.y;
    const outFacing = ph.facing;
    const outLv = ph.level;

    const sub = this.allyHeroes[subIdx];
    const inRatio = Math.max(0.02, Math.min(1, sub.hp / Math.max(1, sub.maxHp)));
    const inX = sub.x;
    const inY = sub.y;
    const inFacing = sub.facing;
    const inLv = sub.level;

    const outBase = heroStats(outId, outLv);
    const subMaxHp = Math.round(outBase.hp * (1 + this.synergy.hpBonusPct / 100));
    this.allyHeroes[subIdx] = {
      id: sub.id,
      heroId: outId,
      level: outLv,
      x: outX,
      y: outY,
      facing: outFacing,
      hp: outAlive ? Math.max(1, Math.round(subMaxHp * outRatio)) : 0,
      maxHp: subMaxHp,
      atk: Math.round(outBase.atk * (1 + this.synergy.atkBonusPct / 100)),
      def: Math.round(outBase.def * (1 + this.synergy.defBonusPct / 100)),
      range: outBase.range,
      moveSpeed: outBase.moveSpeed,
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
      deadAt: outAlive ? 0 : this.time,
      swings: 0,
      dragon: outAlive && outId === 'kael' && ph.dragon,
    };
    const gone = this.allyHeroes[subIdx];
    gone.solo = soloFromLead(outId, ph, ph, gone, this.time);
    // Tầng lạnh và ấn nguyền đi theo từng tướng, không ở lại với người điều khiển.
    if (outHex || sub.hex) {
      this.allyHeroes[subIdx].hex = outHex;
      ph.hex = sub.hex;
    }

    const inBase = heroStats(targetId, inLv);
    const heroMaxHp = Math.round(inBase.hp * (1 + this.synergy.hpBonusPct / 100));
    const saved = this.heroBank.get(targetId);
    const awayMs = saved ? Math.max(0, this.time - saved.savedAt) : 0;
    const regen = SKILL_TUNING.energy.perSecond * (this.player.trial ? TRIAL_ENERGY_MULT : 0.75);
    let nextEnergy = saved ? saved.energy : this.synergy.startEnergyBonus;
    let nextSaint = saved ? saved.saint : false;
    if (saved) {
      if (nextSaint) {
        nextEnergy = Math.max(0, nextEnergy - (DIEPHAM_TUNING.hienhoa.energyPerSec * awayMs) / 1000);
        if (nextEnergy <= 0) nextSaint = false;
      } else {
        nextEnergy = Math.min(SKILL_TUNING.energy.max, nextEnergy + (regen * awayMs) / 1000);
      }
    }

    this.player.heroId = targetId;
    this.player.comboHitsThisAction = 0;
    this.player.moonDomainUntil = saved?.moonDomainUntil ?? 0;

    ph.name = HEROES[targetId].name;
    ph.look = targetId;
    ph.level = inLv;
    ph.x = inX;
    ph.y = inY;
    ph.facing = inFacing;
    ph.maxHp = heroMaxHp;
    ph.hp = Math.max(1, Math.round(heroMaxHp * inRatio));
    ph.atk = Math.round(inBase.atk * (1 + this.synergy.atkBonusPct / 100));
    ph.def = Math.round(inBase.def * (1 + this.synergy.defBonusPct / 100));
    ph.range = inBase.range;
    ph.moveSpeed = inBase.moveSpeed;
    ph.attackInterval = inBase.attackInterval;
    ph.energy = nextEnergy;
    ph.cooldowns = saved
      ? { ...saved.cooldowns }
      : {
          combo: SKILL_TUNING.bachliet.firstAt,
          shield: 0,
          ultimate: 0,
          cloud: 0,
          spin: WUKONG_TUNING.bienhoa.firstAt,
          dragon: 0,
          skill1: 0,
          skill2: 0,
        };
    ph.passiveStacks = saved?.passiveStacks ?? 0;
    ph.killStacks = saved?.killStacks ?? 0;
    ph.empoweredUntil = 0;
    ph.dashRecastUntil = 0;
    ph.dashCdEnd = 0;
    ph.pearl = saved?.pearl ?? 0;
    // Kael phó tướng đã hóa rồng thì vào tay người chơi vẫn là rồng.
    ph.dragon = !!sub.dragon;
    ph.saint = nextSaint;
    ph.reviveUsed = saved?.reviveUsed ?? false;
    ph.shield = saved && this.time < saved.shieldUntil ? saved.shield : 0;
    ph.shieldUntil = saved?.shieldUntil ?? 0;
    soloToLead(targetId, sub, ph, this.time);
    ph.scale = ph.dragon ? SKILL_TUNING.longhoa.scale : 1;
    ph.basicSwings = 0;
    ph.stunnedUntil = 0;
    ph.rootedUntil = 0;
    ph.dodgeFrom = 0;
    ph.dodgeUntil = 0;
    ph.nextAttack = Math.max(ph.nextAttack, this.time + 150);
    this.setMoving(ph, false);
    // Thức thần ở lại sân, đi theo Megumi sang vai mới.
    const outKit = arenaKitOf(outId);
    outKit.onBecameSub?.(this, ph.id, outStats, this.allyHeroes[subIdx]);
    arenaKitOf(targetId).onBecameCommander?.(this, sub.id, sub, ph);

    this.moveOrder = null;
    this.focusTargetId = null;
    this.holdUntil = this.time + 500;
    this.steeredAt = -Infinity;
    return true;
  }

  /** Chọn tướng đồng minh gần điểm chạm `(x, y)` trên sân đấu. */
  selectHeroAt(x: number, y: number, radius = 66): HeroId | null {
    let bestId: HeroId | null = null;
    let bestDist = radius;
    for (const slot of this.squadRoster()) {
      if (!slot.alive) continue;
      const dTorso = Math.hypot(slot.x - x, (slot.y - 52 - y) * 1.1);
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

  /** Người chơi vừa lái: tướng đứng lại đó một lát rồi mới tự đuổi địch. */
  private noteSteer(): void {
    this.holdUntil = this.time + 1500;
    this.steeredAt = this.time;
  }

  setMoveVector(dx: number, dy: number): void {
    this.moveVec.x = Math.abs(dx) < 0.05 ? 0 : dx;
    this.moveVec.y = Math.abs(dy) < 0.05 ? 0 : dy;
    if (this.moveVec.x !== 0 || this.moveVec.y !== 0) {
      this.moveOrder = null;
    }
  }

  /** Người chơi thôi điều khiển (ấn lại khung tướng): bỏ mọi lệnh tay để tướng tự đánh. */
  releaseControl(): void {
    this.moveVec.x = 0;
    this.moveVec.y = 0;
    this.moveOrder = null;
    this.focusTargetId = null;
    this.holdUntil = 0;
    this.steeredAt = -Infinity;
  }

  commandMoveTo(x: number, y: number): void {
    const edge = movement.edge(this.player.hero);
    this.moveOrder = {
      x: Math.max(edge, Math.min(ARENA.width - edge, x)),
      y: Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, y)),
    };
    this.focusTargetId = null;
    this.noteSteer();
  }

  commandFocusTarget(unitId: number | null): void {
    this.focusTargetId = unitId;
    this.moveOrder = null;
    this.holdUntil = 0;
    this.steeredAt = -Infinity;
  }

  manualMoveTarget(): { x: number; y: number } | null {
    return this.moveOrder;
  }

  focusedTargetId(): number | null {
    if (this.focusTargetId === null) return null;
    const f = this.unit(this.focusTargetId);
    return f && f.alive && f.team === 'enemy' && !f.untargetable ? f.id : null;
  }

  /** Bề ngang thân so với người thường: tướng theo cỡ hiển thị (hóa rồng 1,8), quái theo chiều cao tranh. */
  bodySize(u: Unit): number {
    if (this.heroSide(u)) return u.scale;
    const fid = forestIdOf(u.look);
    return Math.max(1, fid ? FOREST_UNITS[fid].height : 1);
  }

  /** Nửa bề ngang thân của những hình vẽ rộng hơn người thường nhiều (thức thần, Vân Long); null nếu không thuộc loại này. */
  wideHalf(u: Unit): number | null {
    if (u.shiki) return SHIKIGAMI[u.shiki].body * (u.ownerId === null ? TAMING_BOSS_SCALE : 1);
    const id = this.heroIdOf(u);
    return (id && arenaKitOf(id).wideHalf?.(u.level)) ?? null;
  }

  plainHalf(u: Unit): number {
    return this.heroSide(u) ? 30 + 55 * (u.scale - 1) : 28 * this.bodySize(u);
  }

  /** Phần thân thừa ra của một đối thủ to, để Phó tướng và lính đứng lùi lại đúng bấy nhiêu. */
  wideExtra(u: Unit): number {
    return Math.max(0, (this.wideHalf(u) ?? 0) - 29);
  }

  /**
   * Khoảng cách ngang tối thiểu giữa hai đơn vị khác phe để tranh không đè lên nhau.
   * Hai thân thường: 58. Rồng hay boss to thì giãn ra tương ứng.
   */
  bodyGap(a: Unit, b: Unit): number {
    const wa = this.wideHalf(a);
    const wb = this.wideHalf(b);
    if (wa !== null || wb !== null) return Math.max(58, Math.round((wa ?? this.plainHalf(a)) + (wb ?? this.plainHalf(b))));
    const mine = this.heroSide(a) && (a.team === 'hero' || !this.heroSide(b)) ? a : b;
    const foe = mine === a ? b : a;
    // Tranh rồng rộng hơn tỉ lệ 1,8 (móng và đuôi xoè ngang), nên phần thân to hơn bình thường tính 55 mỗi đơn vị.
    return Math.round(30 + 55 * (this.bodySize(mine) - 1) + 28 * this.bodySize(foe));
  }

  /** Tầm đánh tới một mục tiêu cụ thể: cộng phần thân to hơn bình thường để vẫn đánh tới khi bị giãn ra. */
  reachTo(u: Unit, target: Unit): number {
    return this.reach(u) + (u.team === target.team ? 0 : this.bodyExtra(u, target));
  }

  /** Hai đơn vị khác phe bị giãn ra thêm bao nhiêu so với hai thân thường. Chiêu lướt cộng phần này vào vùng trúng. */
  bodyExtra(a: Unit, b: Unit): number {
    return Math.max(0, this.bodyGap(a, b) - 58);
  }

  reach(u: Unit): number {
    const hc = this.heroCtx(u);
    return u.range * (u.dragon ? 1.35 : this.isSaint(u) ? 1.2 : ((hc && arenaKitOf(hc.heroId).reachMult?.(this, u)) ?? 1));
  }

  /** Tướng đang không bị khống chế (móc `steadfast`): choáng không cắt được động tác. */
  steadfast(u: Unit): boolean {
    const hc = this.heroCtx(u);
    return !!hc && !!arenaKitOf(hc.heroId).steadfast?.(this, u);
  }

  attackSpeed(u: Unit): number {
    let aspd = 1 + (u.dragon ? SKILL_TUNING.longhoa.aspd + SKILL_TUNING.dalong.aspdMax * kaelArena.missingHp(u) : 0);
    if (this.allyDomain(u)) {
      aspd += CHUCUOI_TUNING.caydalentrang.allyAspdBonus;
    }
    if (this.time < u.buffUntil) aspd += MEGUMI_SKILLS.command.aspd;
    if (this.time < u.empowerUntil) aspd += MEGUMI_CHANNEL.aspd;
    const hc = this.heroCtx(u);
    if (hc) aspd += arenaKitOf(hc.heroId).aspd?.(this, hc, u) ?? 0;
    return aspd * rallyAspd(u, this.time);
  }

  // ------------------------------------------------------------ quân đoàn triệu hồi

  readonly troops: TroopUnit[] = [];
  readonly weakened = new Map<number, number>();
  troopSeq = 0;
  troopQueue: TroopVisualEvent[] = [];
  summonAt = 0;

  /** Lấy và xoá hàng đợi sự kiện hiển thị của Phó tướng trợ chiến. */
  consumeAllyEvents(): AllyVisualEvent[] {
    if (!this.allyQueue.length) return [];
    const out = this.allyQueue;
    this.allyQueue = [];
    return out;
  }

  /** Lấy và xoá hàng đợi sự kiện hiển thị của quân đoàn (không ảnh hưởng nhật ký tất định của tướng). */
  consumeTroopEvents(): TroopVisualEvent[] {
    if (!this.troopQueue.length) return [];
    const out = this.troopQueue;
    this.troopQueue = [];
    return out;
  }

  /** Kiểm tra được gọi lính này lúc này không (đúng phe đội hình, hết hồi, chưa đủ quân). Không đổi trạng thái. */
  canSummon(kind: number): boolean {
    const h = this.hero;
    const allowedCiv =
      TROOP_DEFS[kind]?.civ === HEROES[this.heroId].civ ||
      this.squadOrder.some((m) => HEROES[m.heroId].civ === TROOP_DEFS[kind]?.civ);
    return !(
      this.ended ||
      !h.alive ||
      !Number.isInteger(kind) ||
      kind < 0 ||
      kind >= TROOP_DEFS.length ||
      !allowedCiv ||
      this.time < this.summonAt ||
      this.troops.length >= MAX_TROOPS ||
      (!!this.crew && this.crew.gold < laneTroopCost(kind))
    );
  }

  summon(kind: number): boolean {
    if (!this.canSummon(kind)) return false;
    this.crew?.spend(laneTroopCost(kind));
    const h = this.hero;
    const st = troopStats(kind, this.cfg.troopLevels?.[kind] ?? 1, this.cfg.troopPower ?? 0);
    const hp = st.hp;
    const id = ++this.troopSeq;
    const foe = this.enemies().find((e) => e.alive);
    const facing: 1 | -1 = foe ? (foe.x >= h.x ? 1 : -1) : h.facing;
    this.troops.push({
      id,
      kind,
      x: h.x,
      y: h.y,
      hp,
      maxHp: hp,
      level: st.level,
      atk: st.atk,
      def: st.def,
      heal: st.heal,
      born: this.time,
      next: this.time + 350,
      impact: 0,
      actionStart: -1e9,
      actionEnd: 0,
      target: -1,
      aimX: foe?.x ?? h.x + facing * 120,
      aimY: foe?.y ?? h.y,
      moving: false,
      facing,
      hurtAt: -1e9,
      blockAt: -1e9,
    });
    this.summonAt = this.time + SUMMON_COOLDOWN_MS;
    this.troopQueue.push({ type: 'summon', t: this.time, troopId: id, kind, x: h.x, y: h.y });
    return true;
  }

  // ------------------------------------------------------------ mỗi bước

  /** Năng lượng, khiên tự động và chiêu đang chờ của tướng trong ngữ cảnh đang chạy. */
  heroTick(dt: number): void {
    const h = this.hero;
    if (h.alive) {
      kaelArena.updateFrenzy(this);
      arenaKitOf(this.heroId).tick?.(this, h);
      const regen = SKILL_TUNING.energy.perSecond * (this.trial ? TRIAL_ENERGY_MULT : 1);
      if (h.saint) {
        // Dạng Thánh Thể: không tự hồi năng lượng mà tốn dần; hết thì tự trở về hình người.
        h.energy = Math.max(0, h.energy - (DIEPHAM_TUNING.hienhoa.energyPerSec * dt) / 1000);
        if (h.energy <= 0) diephamArena.saintOutOfEnergy(this);
      } else {
        h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + (regen * dt) / 1000);
      }
      if (!this.wits) combat.autoShield(this);
      if (this.pending.combo && (this.time > this.pending.comboUntil || !this.can(h.level, 'bachliet'))) this.pending.combo = false;
      // Hết lượt lướt Hành Tự Bí lần hai: tính hồi chiêu đầy đủ từ lần lướt đầu.
      if (h.dashRecastUntil > 0 && this.time >= h.dashRecastUntil) {
        h.dashRecastUntil = 0;
        h.cooldowns.skill1 = Math.max(h.cooldowns.skill1, h.dashCdEnd);
      }
      if (this.pending.next && !this.busyWithHeroSkill()) {
        this.pending[`skill${this.pending.next}`] = true;
        this.pending.next = undefined;
      }
      if (this.pending.skill3) {
        this.pending.skill3 = false;
        if (this.canSkill3().ok) this.triKit()?.skill3();
      }
      if (this.pending.skill2) {
        this.pending.skill2 = false;
        if (this.canSkill2().ok) this.triKit()?.skill2();
      }
      if (this.pending.skill1) {
        this.pending.skill1 = false;
        if (this.canSkill1().ok) this.triKit()?.skill1();
      }
      if (this.pending.transform) {
        this.pending.transform = false;
        if (this.canTransform().ok) {
          if (this.isWukong) wukongArena.startDaiNao(this);
          else if (h.dragon) kaelForm.startAvatar(this);
          else kaelForm.startStorm(this);
        }
      }
      if (this.pending.ultimate) {
        this.pending.ultimate = false;
        if (this.canUltimate().ok) {
          const kit = this.triKit();
          if (this.isWukong) wukongArena.startPhanThan(this);
          else if (kit) kit.skill3();
          else if (h.dragon) kaelForm.startChase(this);
          else kaelArena.startUltimate(this);
        }
      }
    }
  }

  tick(dt: number): void {
    const frozen = this.time < this.cinematicUntil;
    // Dừng hình vì chiêu của Dương Tiễn: lính hai phe và Phó tướng cũng đứng yên.
    if (!frozen) {
      troops.march(this, dt);
      allies.marchAllyHeroes(this, dt);
      shikiArena.shikiStatusTick(this, dt);
    }
    if (this.ended) return;
    if (this.crew && !frozen) this.crew.tick(dt, this.time);
    this.wits?.tick();
    if (this.ended) return;
    if (this.autoSkill && !this.wits && (!frozen || this.cinematicBy === this.hero.id)) heroAi.playerAutoThink(this);
    this.heroTick(dt);
    if (!frozen && !this.ended) {
      this.itemTick();
      this.terrain?.tick(this);
    }
    if (this.hasBoss && !this.ended) bosses.tick(this, dt, frozen);
    if (this.foe && !this.ended) {
      const foe = this.foe;
      // Tướng địch không suy tính khi chiến trường đang dừng hình vì chiêu của người khác.
      if (!frozen || this.cinematicBy === foe.hero.id) this.withCtx(foe, () => (this.cfg.duel ? heroAi.playerAutoThink(this) : heroAi.foeThink(this)));
      this.withCtx(foe, () => this.heroTick(dt));
    }
    if (this.ended) return;
    for (const u of this.units) {
      if (!u.alive || u.prop) continue;
      if (frozen && u.id !== this.cinematicBy) {
        // Dừng hình không phá thế Trấn Bóng. Chiêu của boss chờ hết dừng hình rồi ra tiếp (bosses.tick lo).
        if (u.action && !u.boss && u.action.kind !== 'megumiChannel') {
          this.cancelToken(u.action.token);
          u.action = null;
        }
        this.setMoving(u, false);
        continue;
      }
      if (u.action && this.time >= u.action.end) {
        if (u.action.cloud) wukongArena.cloudPosition(u, u.action.cloud, u.action.end - u.action.start);
        if (u.action.dash) movement.dashPosition(u, u.action.dash, u.action.end - u.action.start);
        u.action = null;
      }
      if (u.boss) bosses.steady(this, u);
      if (this.time < u.stunnedUntil && !this.steadfast(u)) {
        if (u.action) {
          this.cancelToken(u.action.token);
          u.action = null;
        }
        this.setMoving(u, false);
        continue;
      }
      if (u.shiki) {
        // Trí Chiến: thức thần chỉ đánh trong lượt của Megumi.
        if (this.wits && this.wits.phase !== 'hero') this.setMoving(u, false);
        else shikiArena.shikiAct(this, u, dt);
        continue;
      }
      // Đang điều khiển Mahoraga: phím di chuyển dành cho Mahoraga, Megumi tự đánh.
      if (u === this.player.hero && this.pilotShikiId === null) {
        const hasVec = Math.hypot(this.moveVec.x, this.moveVec.y) > 0.05;
        const isBasicAct = !!u.action && BASIC_ACTS.has(u.action.kind);
        if (u.action?.kind === 'megumiChannel' && (hasVec || this.moveOrder) && this.time - u.action.start > MEGUMI_CHANNEL.moveGraceMs) megumiArena.stopMegumiChannel(this, u);
        if ((hasVec || this.moveOrder) && (!u.action || isBasicAct)) {
          if (this.time < u.rootedUntil && !u.frenzy) {
            this.setMoving(u, false);
            continue;
          }
          if (u.action && isBasicAct) {
            this.cancelToken(u.action.token);
            u.action = null;
          }
          const edge = movement.edge(u);
          const spd = (movement.effectiveMoveSpeed(this, u) * 1.12 * dt) / 1000;
          if (hasVec) {
            this.moveOrder = null;
            const len = Math.hypot(this.moveVec.x, this.moveVec.y) || 1;
            u.x = Math.min(ARENA.width - edge, Math.max(edge, u.x + (this.moveVec.x / len) * spd));
            u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y + (this.moveVec.y / len) * spd * 0.85));
            this.face(u, this.moveVec.x, 0.08);
            this.setMoving(u, true);
            this.noteSteer();
            continue;
          }
          if (this.moveOrder) {
            const gx = Math.min(ARENA.width - edge, Math.max(edge, this.moveOrder.x));
            const gy = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, this.moveOrder.y));
            const dx = gx - u.x;
            const dy = gy - u.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 8) {
              const r = Math.min(1, spd / dist);
              u.x += dx * r;
              u.y += dy * r;
              this.face(u, dx, 1.5);
              this.setMoving(u, true);
              this.noteSteer();
              continue;
            }
            u.x = gx;
            u.y = gy;
            this.moveOrder = null;
            this.noteSteer();
          }
        }
      }
      if (u.action) {
        if (u.action.cloud) wukongArena.cloudPosition(u, u.action.cloud, this.time - u.action.start);
        if (u.action.dash) movement.dashPosition(u, u.action.dash, this.time - u.action.start);
        this.setMoving(u, false);
        continue;
      }
      if (this.wits?.hold(u, dt)) continue;
      if (u.boss && bosses.hold(this, u)) continue;
      const puller = u.tauntUntil !== undefined ? troops.taunter(this, u) : null;
      const target = puller && 'team' in puller ? puller : this.nearest(u);
      if (!target) {
        this.setMoving(u, false);
        continue;
      }
      const d = this.dist(u, target);
      // Phân thân do một Phó tướng gọi ra không có ngữ cảnh riêng, nó đánh y như phân thân của tướng chính.
      const uc = this.ctxOf(u) ?? (u.look === 'wukongClone' ? this.player : null);
      const hc = this.heroCtx(u);
      const holdingManualPos = u === this.player.hero && this.pilotShikiId === null && this.time < this.holdUntil && this.focusedTargetId() === null;
      if (!holdingManualPos && hc && arenaKitOf(hc.heroId).approach?.(this, hc, u, target, d)) continue;
      if (!uc) {
        if (u.troopKind !== null) {
          troops.enemyTroopAct(this, u, target, dt);
          continue;
        }
        const ally = troops.nearerAlly(this, u, target);
        if (enemies.bossSkill(this, u, ally ?? target)) continue;
        const guard = troops.tauntGuardFor(this, u, ally ?? target);
        if (guard) {
          troops.fightGuard(this, u, guard, dt);
          continue;
        }
        if (ally) {
          if (troops.closeInOn(this, u, ally, dt) && this.time >= u.nextAttack) troops.enemyStrikeAlly(this, u, ally);
          continue;
        }
        // Đối thủ đi tới chỗ đứng riêng quanh mục tiêu, không dồn vào một điểm.
        const slot = movement.slotFor(this, u, target);
        const inReach = Math.abs(target.x - u.x) <= this.reachTo(u, target) + 8 && Math.abs(target.y - u.y) <= ATTACK_DY;
        // Quái đánh xa vào tầm và đã nạp xong là đứng bắn, lúc chờ mới tản về chỗ của mình.
        if (inReach && ((movement.isRanged(u) && this.time >= u.nextAttack) || Math.hypot(slot.x - u.x, (slot.y - u.y) * 1.4) < 22)) {
          this.setMoving(u, false);
          this.face(u, target.x - u.x, 1);
          if (this.time >= u.nextAttack) enemies.enemyPunch(this, u, target);
        } else movement.moveTo(this, u, slot.x, slot.y, target, dt);
        continue;
      }
      this.withCtx(uc, () => {
        if (d > this.reachTo(u, target) - 4) {
          if (holdingManualPos || (this.time < u.rootedUntil && !u.frenzy)) {
            this.setMoving(u, false);
            return;
          }
          const from = { x: u.x, y: u.y };
          movement.moveToward(this, u, target, dt);
          // Người chơi vừa lái ra khỏi vùng của boss thì đừng tự đi vào lại: đứng chờ ở mép.
          if (u === this.player.hero && this.pilotShikiId === null && keepsOut(this, from, u)) {
            u.x = from.x;
            u.y = from.y;
            this.setMoving(u, false);
          }
        } else {
          this.setMoving(u, false);
          this.face(u, target.x - u.x, 1);
          combat.heroAttack(this, u, target);
        }
      });
    }
    movement.separate(this);
    this.wits?.settle();
  }

  setMoving(u: Unit, moving: boolean): void {
    if (u.moving !== moving) {
      u.moving = moving;
      u.moveSince = this.time;
    }
  }

  /** Chỉ quay mặt khi đổi hướng vượt ngưỡng để không lật người qua lại lúc đang chạy. */
  face(u: Unit, dx: number, deadzone = 6): void {
    if (Math.abs(dx) > deadzone) u.facing = dx > 0 ? 1 : -1;
  }

  // ------------------------------------------------------------ hành động tướng

  beginAction(u: Unit, kind: ActionKind, duration: number, targetId?: number, hand?: Hand): UnitAction {
    if (u.action) {
      const dropped = this.cancelToken(u.action.token);
      if (dropped > 0) this.emit({ type: 'cancel', t: this.time, unit: u.id, action: u.action.kind, dropped });
    }
    const a: UnitAction = { kind, start: this.time, end: this.time + duration, token: ++this.tokenSeq, targetId, hand };
    u.action = a;
    this.setMoving(u, false);
    this.emit({ type: 'action', t: this.time, unit: u.id, action: kind, hand });
    return a;
  }

  // ------------------------------------------------------------ Kael dạng rồng

  // ------------------------------------------------------------ Lữ Bố & Chú Cuội

  // ------------------------------------------------------------ Vân Long

  /** Sát thương một tia Long Châu Lôi Kích với `pearl` tầng sấm (0 tầng vẫn bắn được, mạnh thấp nhất). */
  static longchauMult(pearl: number): number {
    return longchauMult(pearl);
  }

  // ------------------------------------------------------------ Diệp Phàm

  // ------------------------------------------------------------ Tôn Ngộ Không

  // ------------------------------------------------------------ Megumi và thức thần

  /** Bộ thức thần của từng Megumi, khoá là mã đơn vị tướng (giữ nguyên khi đổi tướng điều khiển rồi đổi lại). */
  shikiRosters = new Map<number, ShikiRoster>();

  // ---- Trấn Bóng: đứng yên kết ấn, cường hóa thức thần

  /** Người chơi tự bấm Trấn Bóng: giữ tới khi bị ngắt, máy không tự thôi. */
  channelByHand = false;

  canChannel(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (this.heroId !== 'megumi') return { ok: false, reason: 'Không hỗ trợ' };
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, MEGUMI_CHANNEL.skillId)) return { ok: false, reason: this.unlockText(MEGUMI_CHANNEL.skillId) };
    if (this.busyWithHeroSkill() || this.time < h.stunnedUntil) return { ok: false, reason: 'Đang thi triển' };
    if (this.time < (h.skillReady.channel ?? 0)) return { ok: false, reason: 'Đang hồi chiêu' };
    if (!this.units.some((u) => u.alive && u.ownerId === h.id && u.shiki)) return { ok: false, reason: 'Chưa có thức thần trên sân' };
    return { ok: true };
  }

  /** Bấm Trấn Bóng: bắt đầu, hoặc ngừng nếu đang kết ấn. Đang điều khiển Mahoraga vẫn bấm được. */
  requestChannel(): boolean {
    if (this.player.heroId !== 'megumi') return false;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      if (h.alive && h.action?.kind === 'megumiChannel') {
        megumiArena.stopMegumiChannel(this, h);
        return true;
      }
      if (!this.canChannel().ok) return false;
      megumiArena.startMegumiChannel(this);
      this.channelByHand = true;
      return true;
    });
  }

  /** Trạng thái nút Trấn Bóng (null khi không điều khiển Megumi). */
  channelInfo(): { active: boolean; left: number; total: number; ok: boolean } | null {
    if (this.player.heroId !== 'megumi') return null;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      const active = h.alive && h.action?.kind === 'megumiChannel';
      return { active, left: active ? 0 : Math.max(0, (h.skillReady.channel ?? 0) - this.time), total: MEGUMI_CHANNEL.cooldown, ok: active || this.canChannel().ok };
    });
  }

  /** Bảng thức thần của tướng người chơi (null khi không điều khiển Megumi). */
  shikiPanel(): { id: ShikigamiId; status: ShikiStatus; readyIn: number; hpFrac: number }[] | null {
    if (this.player.heroId !== 'megumi') return null;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      const r = megumiArena.rosterOf(this, h);
      return SHIKIGAMI_IDS.map((id) => {
        const status = slotStatus(r, id, this.time);
        const u = status === 'active' ? megumiArena.shikiUnitOf(this, h, id) : undefined;
        return {
          id,
          status,
          readyIn: Math.max(0, r.slots[id].readyAt - this.time),
          hpFrac: u ? u.hp / u.maxHp : storedHpFrac(r.slots[id], this.time),
        };
      });
    });
  }

  /** Số tầng Kế Thừa và số ô thức thần của tướng người chơi. */
  shikiInfo(): { totality: number; maxActive: number; active: number } | null {
    if (this.player.heroId !== 'megumi') return null;
    return this.withCtx(this.player, () => {
      const r = megumiArena.rosterOf(this, this.hero);
      return { totality: r.totality, maxActive: r.maxActive, active: activeIds(r).length };
    });
  }

  /** Bấm nút một thức thần: gọi ra, hoặc thu về nếu nó đang trên sân. */
  requestShiki(id: ShikigamiId): boolean {
    if (this.ended || this.player.heroId !== 'megumi') return false;
    return this.withCtx(this.player, () => {
      const h = this.hero;
      if (!h.alive || this.time < h.stunnedUntil) return false;
      const live = megumiArena.shikiUnitOf(this, h, id);
      if (live) {
        megumiArena.recallShikiUnit(this, live);
        return true;
      }
      const r = megumiArena.rosterOf(this, h);
      slotStatus(r, id, this.time);
      if (!canSummonShiki(r, id, this.time).ok) return false;
      if (h.action) {
        this.cancelToken(h.action.token);
        h.action = null;
      }
      const a = this.beginAction(h, 'megumiSkill1', MEGUMI_SKILLS.summon.duration);
      h.nextAttack = a.end + 60;
      this.schedule(a.start + MEGUMI_SKILLS.summon.at, a.token, () => megumiArena.summonShikiUnit(this, h, id));
      return true;
    });
  }

  /** Mức giảm sát thương Thích Nghi hiện tại của một đơn vị (để hiện bánh xe), 0 nếu không có. */
  adaptLevel(u: Unit): number {
    if (!u.adapt) return 0;
    let best = 0;
    for (const n of u.adapt.values()) best = Math.max(best, adaptReduction(n));
    return best;
  }

  /** Trang bị đặc biệt: Chủ tướng dùng khi bấm (hoặc tự động), Phó tướng hồi xong là dùng. */
  itemTick(): void {
    if (!this.itemSquad.size) return;
    const lead = this.player.hero;
    const world = {
      holder: (owner: HeroId): ItemHolder<ItemUnitLike> | null => {
        if (this.heroId === owner) return lead.alive ? { unit: lead, atk: lead.atk, lead: true } : null;
        const a = this.allyHeroes.find((x) => x.heroId === owner && x.alive);
        return a ? { unit: a, atk: a.atk * formMods(a, this.time).atk, lead: false } : null;
      },
      foes: () => this.foes(lead),
      friends: (): ItemUnitLike[] => [...this.units.filter((u) => u.alive && u.team === lead.team), ...this.allyHeroes.filter((a) => a.alive)],
      isShiki: (u: ItemUnitLike) => !!(u as Unit).shiki,
      isBoss: (u: ItemUnitLike) => enemies.isBoss(u as Unit),
      hurt: (u: ItemUnitLike, raw: number) => combat.itemHurt(this, lead, u as Unit, raw),
      stun: (u: ItemUnitLike, until: number) => {
        const t = u as Unit;
        t.stunnedUntil = Math.max(t.stunnedUntil, until);
      },
      slow: (u: ItemUnitLike, until: number) => {
        const t = u as Unit;
        t.slowedUntil = Math.max(t.slowedUntil, until);
      },
      heal: (u: ItemUnitLike, amount: number) => mend(u, amount, this.time),
      revive: (pct: number) => {
        // Phó tướng gục gần nhất đứng dậy tại chỗ.
        const down = this.allyHeroes.filter((a) => !a.alive).sort((p, q) => q.deadAt - p.deadAt)[0];
        if (!down) return null;
        down.alive = true;
        down.hp = Math.max(1, Math.round(down.maxHp * pct));
        down.hurtAt = this.time;
        down.actionKind = null;
        return { id: down.id, x: down.x, y: down.y, amount: down.hp };
      },
      auto: this.autoSkill,
    };
    for (const c of this.itemSquad.tick(this.time, world)) {
      this.emit({ type: 'item', t: this.time, item: c.item, owner: c.owner, x: c.x, y: c.y, targets: c.targets });
    }
  }

  /** Hồi chiêu các trang bị (giao diện). */
  itemStatus(): ItemStatus[] {
    return this.itemSquad.status(this.time);
  }

  /** Trang bị của tướng đang điều khiển, null nếu chưa gắn. */
  leadItem(): ItemStatus | null {
    return this.itemStatus().find((s) => s.owner === this.heroId) ?? null;
  }

  /** Người chơi bấm dùng trang bị của tướng đang điều khiển (phím V). */
  requestItem(): { ok: true } | { ok: false; reason: string } {
    if (!this.hero.alive) return { ok: false, reason: 'Tướng đang gục' };
    return this.itemSquad.trigger(this.heroId, this.time);
  }

  // ---- Người chơi điều khiển Mahoraga

  /** Mahoraga đang được người chơi điều khiển (mã đơn vị); null khi đang điều khiển Megumi. */
  pilotShikiId: number | null = null;
  pilotPending: 1 | 2 | 3 | null = null;

  /** Đơn vị người chơi đang trực tiếp điều khiển nếu không phải tướng (Mahoraga), để camera và vòng chọn bám theo. */
  pilotUnit(): Unit | null {
    if (this.pilotShikiId === null) return null;
    const u = this.unit(this.pilotShikiId);
    return u && u.alive ? u : null;
  }

  get pilotingShiki(): boolean {
    return this.pilotShikiId !== null;
  }

  /** Có Mahoraga của Megumi trên sân để nắm quyền điều khiển. */
  canPilotMahoraga(): boolean {
    return !this.ended && this.player.hero.alive && !!megumiArena.playerMahoraga(this);
  }

  /** Bấm E: chuyển sang điều khiển Mahoraga, bấm lại để về Megumi. */
  togglePilotMahoraga(): boolean {
    if (this.pilotShikiId !== null) {
      megumiArena.setPilot(this, null);
      return true;
    }
    const m = megumiArena.playerMahoraga(this);
    if (!m || this.ended) return false;
    megumiArena.setPilot(this, m);
    return true;
  }

  canMahoragaSkill(slot: 1 | 2 | 3): { ok: boolean; reason?: string } {
    const u = this.pilotUnit();
    if (!u) return { ok: false, reason: 'Chưa điều khiển Mahoraga' };
    if (this.time < u.stunnedUntil) return { ok: false, reason: 'Đang bị choáng' };
    if (!shikiArena.mahoragaReady(this, u, slot)) return { ok: false, reason: 'Đang hồi chiêu' };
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
    if (!u) return null;
    const c = MAHORAGA_SKILLS;
    const totals = [c.rush.cooldown, c.slam.cooldown, c.judgement.cooldown];
    return {
      hp: u.hp,
      maxHp: u.maxHp,
      adapt: this.adaptLevel(u),
      skills: ([1, 2, 3] as const).map((slot) => ({
        slot,
        left: Math.max(0, (u.skillReady[`m${slot}`] ?? 0) - this.time),
        total: totals[slot - 1],
        ok: this.canMahoragaSkill(slot).ok,
      })),
    };
  }

  // ------------------------------------------------------------ đối thủ

  /** Điểm nổ của kỹ năng và các mục tiêu trong vùng. Lưu điểm của lần chạm đầu cho các lần sau. */
  skillPoints = new Map<number, { x: number; y: number }[]>();

  // ------------------------------------------------------------ sát thương

  /** Long Bộ Tá Lực: luôn bật suốt thời gian Kael ở dạng rồng, không hồi chiêu, không cần máu thấp. */
  parryActive(u: Unit): boolean {
    const c = this.heroCtx(u);
    return !!c && u.dragon && this.canAt(c, u.level, 'longlan') && !isDimmed(u, this.time);
  }

  /** Tắt lãnh địa và trả tướng đang chạy về hình thường (hết trận hoặc tướng địch gục). */
  endHeroState(): void {
    if (this.moonDomainUntil > 0) {
      this.moonDomainUntil = 0;
      this.emit({ type: 'moonDomain', t: this.time, on: false, duration: 0, unit: this.hero.id });
    }
    diephamArena.endSaint(this);
    arenaKitOf(this.heroId).onEnd?.(this, this.hero);
  }

  finish(outcome: BattleResult['outcome']): void {
    if (this.ended) return;
    this.ended = true;
    // huỷ mọi sự kiện còn lại: đòn chưa trúng, hết hạn Long Hóa, giới hạn thời gian
    this.queue = [];
    for (const c of this.ctxs) {
      c.pending = noPending();
      this.withCtx(c, () => this.endHeroState());
      c.hero.shield = 0;
    }
    // Tư thế đang dở vẫn được vẽ nốt theo đồng hồ hiển thị, nhưng không còn sự kiện nào xảy ra.
    for (const u of this.units) u.moving = false;
    this.result = {
      outcome,
      time: this.time,
      damage: this.player.hero.dealt,
      hits: this.player.hero.hitsLanded,
      maxComboHits: this.maxComboHits,
      enemiesDefeated: this.enemies().filter((e) => !e.alive && e.ownerId === null && !e.prop).length,
    };
    this.emit({ type: 'end', t: this.time, result: this.result });
  }
}

export function clampDrop(p: { x: number; y: number }): { x: number; y: number } {
  return {
    x: Math.min(ARENA.dropMaxX, Math.max(60, p.x)),
    y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, p.y)),
  };
}
