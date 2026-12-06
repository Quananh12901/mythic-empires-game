import { MAX_TROOPS, SUMMON_COOLDOWN_MS, troopDef, troopStats, WEAKEN_ATK_MULT } from '../config/army';
import { HEROES, hasSkill, heroStats, SKILL_TUNING, type HeroId } from '../config/heroes';
import { animDuration, WUKONG_ANIMS, WUKONG_TUNING } from '../config/wukong';
import { BASIC_DURATION, COMBO, type Hand, type HitKind } from '../heroes/combo';
import { cloudFlight, cloudPlan, type CloudPlan } from '../heroes/wukongArt';
import { clipMs, FOREST_UNITS, forestIdOf, forestLook, impactMs, type ForestSkillDef, type ForestSkillId, type ForestUnitId } from '../config/forest';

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

export const STEP_MS = 10;
export const MAX_FRAME_MS = 250;
export const ARENA = { width: 1200, height: 640, floorTop: 330, floorBottom: 600, dropMaxX: 480 };

export type Team = 'hero' | 'enemy';
export type ActionKind = 'basic' | 'combo' | 'ultimate' | 'transform' | 'enemyPunch' | 'staff' | 'cloud' | 'spin' | 'clone' | 'havoc' | 'enemySkill' | 'spawn';
/** Loại đòn của Ngộ Không. */
export type WukongHitKind = 'staff' | 'cloud' | 'spin' | 'slam' | 'havoc';
export type AnyHitKind = HitKind | 'enemy' | 'ultimate' | WukongHitKind;

export interface CloudMove {
  plan: CloudPlan;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface UnitAction {
  kind: ActionKind;
  start: number;
  end: number;
  token: number;
  targetId?: number;
  hand?: Hand;
  /** Cân Đẩu Vân: quãng bay. */
  cloud?: CloudMove;
  /** Kỹ năng của boss đang tung. */
  skill?: ForestSkillId;
}

export interface Unit {
  id: number;
  team: Team;
  name: string;
  /** Kiểu hiển thị: 'kael' hoặc kiểu đối thủ. */
  look: string;
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  range: number;
  moveSpeed: number;
  attackInterval: number;
  /** Cỡ hiển thị (1 bình thường, 1.8 khi Long Hóa). */
  scale: number;
  alive: boolean;
  moving: boolean;
  /** Mốc bắt đầu di chuyển hoặc đứng yên gần nhất, dùng cho nhịp chạy. */
  moveSince: number;
  action: UnitAction | null;
  nextAttack: number;
  hurtAt: number;
  // chỉ tướng
  level: number;
  energy: number;
  shield: number;
  shieldUntil: number;
  passiveStacks: number;
  /** Long Hóa đang bật. Là công tắc nên không có hạn giờ, chỉ tắt khi bấm lại hoặc trận kết thúc. */
  dragon: boolean;
  nextHand: Hand;
  /** dragon: lúc được bấm Long Hóa lần tiếp theo (bật hoặc tắt). */
  cooldowns: { combo: number; shield: number; ultimate: number; cloud: number; spin: number; dragon: number };
  dealt: number;
  hitsLanded: number;
  /** Phân thân: mã của bản thể. */
  ownerId: number | null;
  /** Không bị nhắm tới (phân thân). */
  untargetable: boolean;
  /** Phân thân biến mất lúc này. */
  expireAt: number;
  /** Né mọi đòn trong khoảng này (Thất Thập Nhị Biến, Đại Náo Thiên Cung). */
  dodgeFrom: number;
  dodgeUntil: number;
  /** Bị trói chân tới lúc này (Địa Căn Trói Buộc): vẫn đánh được nhưng không di chuyển. */
  rootedUntil: number;
  /** Kỹ năng boss: mốc dùng lại được của từng kỹ năng, và mốc sớm nhất cho kỹ năng kế tiếp. */
  skillReady: Record<string, number>;
  nextSkill: number;
}

export type BattleEvent =
  | { type: 'hit'; t: number; attacker: number; target: number; damage: number; absorbed: number; heal: number; kind: AnyHitKind; hand?: Hand; index?: number; killed: boolean; crit?: boolean }
  | { type: 'dodge'; t: number; unit: number; attacker: number }
  | { type: 'clone'; t: number; unit: number; owner: number; on: boolean }
  | { type: 'whiff'; t: number; attacker: number; kind: HitKind; index?: number }
  | { type: 'action'; t: number; unit: number; action: ActionKind; hand?: Hand }
  | { type: 'cancel'; t: number; unit: number; action: ActionKind; dropped: number }
  | { type: 'shield'; t: number; unit: number; amount: number; on: boolean }
  | { type: 'transform'; t: number; unit: number; on: boolean }
  | { type: 'death'; t: number; unit: number }
  | { type: 'enemySkill'; t: number; unit: number; skill: ForestSkillId; targetId?: number }
  | { type: 'enemySkillHit'; t: number; unit: number; skill: ForestSkillId; points: { x: number; y: number }[]; tick: number }
  | { type: 'end'; t: number; result: BattleResult };

export interface BattleResult {
  outcome: 'victory' | 'defeat' | 'timeout' | 'aborted';
  time: number;
  damage: number;
  hits: number;
  maxComboHits: number;
  enemiesDefeated: number;
}

export interface TroopUnit {
  id: number;
  kind: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  /** Chỉ số riêng theo cấp lính, không lấy từ tướng. */
  level: number;
  atk: number;
  def: number;
  heal: number;
  born: number;
  next: number;
  impact: number;
  actionStart: number;
  actionEnd: number;
  target: number;
  aimX: number;
  aimY: number;
  moving: boolean;
  facing: 1 | -1;
  hurtAt: number;
  blockAt: number;
}

export type TroopVisualEvent =
  | { type: 'summon'; t: number; troopId: number; kind: number; x: number; y: number }
  | { type: 'impact'; t: number; troopId: number; kind: number; fromX: number; fromY: number; x: number; y: number; facing: 1 | -1; hitPositions: { x: number; y: number }[] }
  | { type: 'heal'; t: number; troopId: number; fromX: number; fromY: number; x: number; y: number; amount: number }
  | { type: 'block'; t: number; troopId: number; kind: number; x: number; y: number; blocked: number; died: boolean }
  | { type: 'dissolve'; t: number; troopId: number; kind: number; x: number; y: number; facing: 1 | -1 };

export interface EnemySpec {
  name: string;
  look: string;
  /** Quái chương rừng: lấy tầm đánh, tốc độ, nhịp đòn và kỹ năng từ config/forest. */
  forest?: ForestUnitId;
  hpMult: number;
  atkMult: number;
  x: number;
  y: number;
}

export interface BattleConfig {
  heroId: HeroId;
  level: number;
  drop: { x: number; y: number };
  enemies?: EnemySpec[];
  timeLimit?: number;
  seed?: number;
  /** Năng lượng ban đầu (thử nghiệm và trình xem). */
  startEnergy?: number;
  /** Chế độ dùng thử: mở mọi kỹ năng bất kể cấp, năng lượng hồi nhanh. Không ảnh hưởng tiến trình thật. */
  unlockAllSkills?: boolean;
  /** Cấp của 8 loại lính theo mã kind. Thiếu thì coi là cấp 1. */
  troopLevels?: readonly number[];
}

/** Đối thủ tập luyện mặc định. Chỉ số tính theo tướng để trận luôn kéo dài khoảng nửa phút. */
export const TRAINING_ENEMIES: EnemySpec[] = [
  { name: 'Bóng võ sinh', look: 'shadow', hpMult: 15, atkMult: 0.17, x: 860, y: 420 },
  { name: 'Bóng võ sinh', look: 'shadow', hpMult: 15, atkMult: 0.17, x: 900, y: 540 },
  { name: 'Bóng giáo đầu', look: 'shadowBoss', hpMult: 24, atkMult: 0.22, x: 1040, y: 480 },
];

interface QueuedEvent {
  t: number;
  seq: number;
  token: number;
  fn: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ENEMY_PUNCH = { duration: 620, hitAt: 320, interval: 1250 };
/** Nhịp x1 nhanh hơn thời gian thực một chút cho trận gọn hơn; x2 vẫn là gấp đôi. */
export const X1_TEMPO = 1.15;
/** Chế độ dùng thử: năng lượng hồi nhanh gấp mấy lần. */
const TRIAL_ENERGY_MULT = 6;
/** Chỗ đứng đánh của đối thủ quanh mục tiêu (px). Hàng đầu ngang mục tiêu, hai chỗ lệch sâu ±24. */
const SLOT_DY = 24;
/** Đối thủ được đánh khi lệch chiều sâu không quá chừng này (px). */
const ATTACK_DY = 34;

export class BattleSim {
  time = 0;
  speed: 1 | 2 = 1;
  readonly units: Unit[] = [];
  readonly hero: Unit;
  ended = false;
  result: BattleResult | null = null;
  readonly log: BattleEvent[] = [];
  private queue: QueuedEvent[] = [];
  private seq = 0;
  private tokenSeq = 0;
  private acc = 0;
  private listeners = new Set<(e: BattleEvent) => void>();
  private rand: () => number;
  private pending: { ultimate: boolean; transform: boolean } = { ultimate: false, transform: false };
  private comboHitsThisAction = 0;
  private maxComboHits = 0;
  readonly timeLimit: number;
  readonly heroId: HeroId;
  /** Chế độ dùng thử toàn bộ kỹ năng. */
  readonly trial: boolean;

  constructor(readonly cfg: BattleConfig) {
    this.rand = mulberry32(cfg.seed ?? 7);
    this.heroId = cfg.heroId;
    this.trial = !!cfg.unlockAllSkills;
    this.timeLimit = cfg.timeLimit ?? 90_000;
    const s = heroStats(cfg.heroId, cfg.level);
    const drop = clampDrop(cfg.drop);
    this.hero = this.addUnit({
      team: 'hero',
      name: HEROES[cfg.heroId].name,
      look: cfg.heroId,
      x: drop.x,
      y: drop.y,
      hp: s.hp,
      atk: s.atk,
      def: s.def,
      range: s.range,
      moveSpeed: s.moveSpeed,
      attackInterval: s.attackInterval,
      level: cfg.level,
    });
    this.hero.energy = Math.min(SKILL_TUNING.energy.max, cfg.startEnergy ?? 0);
    this.hero.cooldowns.combo = SKILL_TUNING.bachliet.firstAt;
    this.hero.cooldowns.spin = WUKONG_TUNING.bienhoa.firstAt;
    // Đòn của đối thủ quy về cùng tỉ lệ máu dù tướng cấp nào (bù phòng thủ tăng theo cấp).
    const defNorm = (100 + s.def) / 130;
    for (const e of cfg.enemies ?? TRAINING_ENEMIES) {
      const fd = e.forest ? FOREST_UNITS[e.forest] : null;
      const u = this.addUnit({
        team: 'enemy',
        name: e.name,
        look: fd ? forestLook(fd.id) : e.look,
        x: e.x,
        y: e.y,
        hp: Math.round(s.atk * e.hpMult),
        atk: Math.round(s.atk * e.atkMult * defNorm * 10) / 10,
        def: 10,
        range: fd?.range ?? (e.look === 'shadowBoss' ? 80 : 68),
        moveSpeed: fd?.moveSpeed ?? (e.look === 'shadowBoss' ? 95 : 115),
        attackInterval: fd?.attackInterval ?? ENEMY_PUNCH.interval,
        level: cfg.level,
      });
      if (fd) {
        // Quái rừng xuất hiện bằng động tác riêng, đứng yên tới khi xong.
        this.beginAction(u, 'spawn', clipMs(fd.clips.spawn));
        u.nextSkill = 2600 + this.rand() * 800;
        for (const sk of fd.skills) u.skillReady[sk.id] = sk.belowHp ? 0 : 1500 + this.rand() * 2000;
      }
    }
    this.schedule(this.timeLimit, 0, () => this.finish('timeout'));
  }

  // ------------------------------------------------------------ vòng lặp

  on(fn: (e: BattleEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setSpeed(speed: 1 | 2): void {
    this.speed = speed;
  }

  /** Gọi mỗi khung hình với thời gian thực đã trôi (ms). */
  advance(realMs: number): void {
    if (this.ended) return;
    this.acc += Math.min(Math.max(0, realMs), MAX_FRAME_MS) * (this.speed === 2 ? 2 : X1_TEMPO);
    while (this.acc >= STEP_MS && !this.ended) {
      this.acc -= STEP_MS;
      this.stepTo(this.time + STEP_MS);
    }
  }

  /** Chạy thẳng `ms` mô phỏng (dùng cho kiểm thử). */
  run(ms: number): void {
    const target = this.time + ms;
    while (this.time + STEP_MS <= target && !this.ended) this.stepTo(this.time + STEP_MS);
  }

  private stepTo(target: number): void {
    while (this.queue.length && this.queue[0].t <= target && !this.ended) {
      const e = this.queue.shift()!;
      this.time = e.t;
      e.fn();
    }
    if (this.ended) return;
    this.time = target;
    this.tick(STEP_MS);
  }

  private schedule(at: number, token: number, fn: () => void): void {
    const ev: QueuedEvent = { t: at, seq: this.seq++, token, fn };
    let i = this.queue.length;
    while (i > 0 && (this.queue[i - 1].t > at || (this.queue[i - 1].t === at && this.queue[i - 1].seq > ev.seq))) i--;
    this.queue.splice(i, 0, ev);
  }

  private cancelToken(token: number): number {
    const before = this.queue.length;
    this.queue = this.queue.filter((e) => e.token !== token);
    return before - this.queue.length;
  }

  /** Số sự kiện còn chờ (kiểm thử). */
  pendingEvents(): number {
    return this.queue.length;
  }

  private emit(e: BattleEvent): void {
    this.log.push(e);
    for (const fn of this.listeners) fn(e);
  }

  // ------------------------------------------------------------ lệnh người chơi

  /** Tướng đã mở kỹ năng này chưa. Chế độ dùng thử mở tất cả. */
  private can(level: number, skillId: string): boolean {
    return this.trial || hasSkill(this.heroId, level, skillId);
  }

  /** Bộ kỹ năng của Tôn Ngộ Không. */
  get isWukong(): boolean {
    return this.heroId === 'wukong';
  }

  /** Nút kỹ năng thứ nhất: Thiên Long Phá Giới (Kael) hoặc Phân Thân Thuật (Ngộ Không). */
  canUltimate(): { ok: boolean; reason?: string } {
    if (this.isWukong) return this.canPhanThan();
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'thienlong')) return { ok: false, reason: 'Mở ở cấp 61' };
    if (h.action?.kind === 'ultimate' || h.action?.kind === 'transform') return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    if (h.energy < SKILL_TUNING.thienlong.cost) return { ok: false, reason: `Cần ${SKILL_TUNING.thienlong.cost} năng lượng` };
    return { ok: true };
  }

  /**
   * Nút kỹ năng thứ hai: Long Hóa (Kael) hoặc Đại Náo Thiên Cung (Ngộ Không).
   * Long Hóa là công tắc: khi đang là rồng, bấm lần nữa để trở về hình người.
   */
  canTransform(): { ok: boolean; reason?: string } {
    if (this.isWukong) return this.canDaiNao();
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'longhoa')) return { ok: false, reason: 'Mở ở cấp 100' };
    if (h.action?.kind === 'transform') return { ok: false, reason: 'Đang biến hình' };
    if (h.action?.kind === 'ultimate') return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.dragon) return { ok: false, reason: 'Chờ một chút' };
    return { ok: true };
  }

  private canPhanThan(): { ok: boolean; reason?: string } {
    const h = this.hero;
    const t = WUKONG_TUNING.phanthan;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'phanthan')) return { ok: false, reason: 'Mở ở cấp 61' };
    if (h.action?.kind === 'clone' || h.action?.kind === 'havoc') return { ok: false, reason: 'Đang thi triển' };
    if (this.time < h.cooldowns.ultimate) return { ok: false, reason: 'Đang hồi chiêu' };
    if (h.energy < t.cost) return { ok: false, reason: `Cần ${t.cost} năng lượng` };
    return { ok: true };
  }

  private canDaiNao(): { ok: boolean; reason?: string } {
    const h = this.hero;
    if (this.ended || !h.alive) return { ok: false, reason: 'Trận đã kết thúc' };
    if (!this.can(h.level, 'dainao')) return { ok: false, reason: 'Mở ở cấp 100' };
    if (h.action?.kind === 'havoc') return { ok: false, reason: 'Đang thi triển' };
    if (h.energy < WUKONG_TUNING.dainao.cost) return { ok: false, reason: 'Cần đầy 100 năng lượng' };
    return { ok: true };
  }

  /** Số phân thân đang có mặt. */
  activeClones(): Unit[] {
    return this.units.filter((u) => u.ownerId !== null && u.alive);
  }

  /** Người chơi bấm tuyệt kỹ. Thực hiện ở bước mô phỏng kế tiếp. */
  requestUltimate(): boolean {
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

  private addUnit(p: { team: Team; name: string; look: string; x: number; y: number; hp: number; atk: number; def: number; range: number; moveSpeed: number; attackInterval: number; level: number }): Unit {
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
      dragon: false,
      nextHand: 'L',
      cooldowns: { combo: 0, shield: 0, ultimate: 0, cloud: 0, spin: 0, dragon: 0 },
      dealt: 0,
      hitsLanded: 0,
      ownerId: null,
      untargetable: false,
      expireAt: 0,
      dodgeFrom: 0,
      dodgeUntil: 0,
      rootedUntil: 0,
      skillReady: {},
      nextSkill: 0,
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

  private foes(u: Unit): Unit[] {
    return this.units.filter((o) => o.alive && o.team !== u.team && !o.untargetable);
  }

  /** Khoảng cách trên sàn: chiều sâu (y) nén lại nên cần đứng gần hàng hơn. */
  private dist(a: Unit, b: Unit): number {
    const dx = b.x - a.x;
    const dy = (b.y - a.y) * 2;
    return Math.sqrt(dx * dx + dy * dy);
  }

  private nearest(u: Unit): Unit | null {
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

  private reach(u: Unit): number {
    return u.range * (u.dragon ? 1.35 : 1);
  }

  private attackSpeed(u: Unit): number {
    return 1 + (u.dragon ? SKILL_TUNING.longhoa.aspd : 0);
  }

  // ------------------------------------------------------------ quân đoàn triệu hồi

  readonly troops: TroopUnit[] = [];
  readonly weakened = new Map<number, number>();
  private troopSeq = 0;
  private troopQueue: TroopVisualEvent[] = [];
  summonAt = 0;

  /** Lấy và xoá hàng đợi sự kiện hiển thị của quân đoàn (không ảnh hưởng nhật ký tất định của tướng). */
  consumeTroopEvents(): TroopVisualEvent[] {
    if (!this.troopQueue.length) return [];
    const out = this.troopQueue;
    this.troopQueue = [];
    return out;
  }

  /** Kiểm tra được gọi lính này lúc này không (đúng phe, hết hồi, chưa đủ quân). Không đổi trạng thái. */
  canSummon(kind: number): boolean {
    const h = this.hero;
    return !(
      this.ended ||
      !h.alive ||
      !Number.isInteger(kind) ||
      kind < 0 ||
      kind > 7 ||
      (kind < 4) !== (this.heroId === 'wukong') ||
      this.time < this.summonAt ||
      this.troops.length >= MAX_TROOPS
    );
  }

  summon(kind: number): boolean {
    if (!this.canSummon(kind)) return false;
    const h = this.hero;
    const st = troopStats(kind, this.cfg.troopLevels?.[kind] ?? 1);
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

  /** Đồng minh (tướng chính hoặc lính quân đoàn) đang có tỉ lệ máu thấp nhất để Linh Hầu hồi máu. */
  private weakestAlly(): { x: number; y: number; hp: number; maxHp: number } {
    const allies: { x: number; y: number; hp: number; maxHp: number }[] = [this.hero, ...this.troops];
    allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    return allies[0];
  }

  private march(dt: number): void {
    const h = this.hero;
    for (const [i, u] of this.troops.entries()) {
      if (this.ended) return;
      const def = troopDef(u.kind);
      const heal = u.kind === 3;
      const melee = def.melee;
      const foes = this.enemies().filter((e) => e.alive);
      const distance = (p: { x: number; y: number }) => Math.hypot(p.x - u.x, p.y - u.y);
      const posTarget = heal ? h : foes.sort((a, b) => distance(a) - distance(b))[0];
      if (!posTarget) continue;
      u.moving = false;

      if (u.impact) {
        const liveAim = heal ? this.weakestAlly() : this.unit(u.target);
        if (liveAim) {
          u.aimX = liveAim.x;
          u.aimY = liveAim.y;
          if (Math.abs(liveAim.x - u.x) > 2) u.facing = liveAim.x >= u.x ? 1 : -1;
        }
        if (this.time < u.impact) continue;
        u.impact = 0;
        if (heal) {
          const ally = this.weakestAlly();
          const gain = Math.min(ally.maxHp - ally.hp, u.heal);
          ally.hp = Math.min(ally.maxHp, ally.hp + gain);
          u.aimX = ally.x;
          u.aimY = ally.y;
          this.troopQueue.push({ type: 'heal', t: this.time, troopId: u.id, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y, amount: gain });
        } else {
          const victim = this.unit(u.target);
          if (victim?.alive) {
            if (def.weakenMs) this.weakened.set(victim.id, this.time + def.weakenMs);
            const hitPositions: { x: number; y: number }[] = [];
            for (const e of foes) {
              if (e !== victim && (!def.aoeRadius || Math.hypot(e.x - victim.x, e.y - victim.y) > def.aoeRadius)) continue;
              const dmg = Math.min(e.hp, Math.max(1, Math.round((u.atk * 100) / (100 + e.def))));
              e.hp -= dmg;
              h.dealt += dmg;
              e.hurtAt = this.time;
              hitPositions.push({ x: e.x, y: e.y });
              if (!e.hp) this.kill(e);
            }
            this.troopQueue.push({
              type: 'impact',
              t: this.time,
              troopId: u.id,
              kind: u.kind,
              fromX: u.x,
              fromY: u.y,
              x: victim.x,
              y: victim.y,
              facing: u.facing,
              hitPositions,
            });
          }
        }
        continue;
      }

      const dx = posTarget.x + (h.x <= posTarget.x ? -1 : 1) * (melee ? 50 : 160 + (i % 2) * 52) - u.x;
      const dy = Math.max(ARENA.floorTop, Math.min(ARENA.floorBottom, posTarget.y + ((i % 3) - 1) * 46 + (i >= 3 ? 20 : 0))) - u.y;
      const d = Math.hypot(dx, dy);
      if (this.time >= u.actionEnd && d > 14) {
        const r = Math.min(1, (dt * 0.29) / d);
        u.x = Math.max(24, Math.min(ARENA.width - 24, u.x + dx * r));
        u.y += dy * r;
        u.moving = true;
        if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
      } else if (!heal && Math.abs(posTarget.x - u.x) > 2) {
        u.facing = posTarget.x >= u.x ? 1 : -1;
      }

      if (this.time >= u.next && distance(posTarget) < (melee ? 113 : 335)) {
        const aim = heal ? this.weakestAlly() : posTarget;
        u.target = posTarget.id;
        u.aimX = aim.x;
        u.aimY = aim.y;
        if (Math.abs(aim.x - u.x) > 2) u.facing = aim.x >= u.x ? 1 : -1;
        u.actionStart = this.time;
        u.impact = this.time + def.windupMs;
        u.actionEnd = this.time + def.actionMs;
        u.next = this.time + def.cooldownMs;
        u.moving = false;
      }
    }
  }

  // ------------------------------------------------------------ mỗi bước

  private tick(dt: number): void {
    this.march(dt);
    if (this.ended) return;
    const h = this.hero;
    if (h.alive) {
      const regen = SKILL_TUNING.energy.perSecond * (this.trial ? TRIAL_ENERGY_MULT : 1);
      h.energy = Math.min(SKILL_TUNING.energy.max, h.energy + (regen * dt) / 1000);
      this.autoShield();
      if (this.pending.transform) {
        this.pending.transform = false;
        if (this.canTransform().ok) {
          if (this.isWukong) this.startDaiNao();
          else if (h.dragon) this.toggleOffDragon();
          else this.startTransform();
        }
      }
      if (this.pending.ultimate) {
        this.pending.ultimate = false;
        if (this.canUltimate().ok) {
          if (this.isWukong) this.startPhanThan();
          else this.startUltimate();
        }
      }
    }
    for (const u of this.units) {
      if (!u.alive) continue;
      if (u.action && this.time >= u.action.end) {
        if (u.action.cloud) this.cloudPosition(u, u.action.cloud, u.action.end - u.action.start);
        u.action = null;
      }
      if (u.action) {
        if (u.action.cloud) this.cloudPosition(u, u.action.cloud, this.time - u.action.start);
        this.setMoving(u, false);
        continue;
      }
      const target = this.nearest(u);
      if (!target) {
        this.setMoving(u, false);
        continue;
      }
      const d = this.dist(u, target);
      if (u === h && this.isWukong && d > WUKONG_TUNING.candau.minDistance && this.canCloud()) {
        this.startCloud(u, target);
        continue;
      }
      if (u.team === 'enemy') {
        if (this.bossSkill(u, target)) continue;
        // Đối thủ đi tới chỗ đứng riêng quanh mục tiêu, không dồn vào một điểm.
        const slot = this.slotFor(u, target);
        const inReach = Math.abs(target.x - u.x) <= this.reach(u) + 8 && Math.abs(target.y - u.y) <= ATTACK_DY;
        if (inReach && Math.hypot(slot.x - u.x, (slot.y - u.y) * 1.4) < 22) {
          this.setMoving(u, false);
          this.face(u, target.x - u.x, 1);
          if (this.time >= u.nextAttack) this.enemyPunch(u, target);
        } else this.moveTo(u, slot.x, slot.y, target, dt);
        continue;
      }
      if (d > this.reach(u) - 4) {
        if (this.time < u.rootedUntil) {
          this.setMoving(u, false);
          continue;
        }
        this.moveToward(u, target, dt);
      } else {
        this.setMoving(u, false);
        this.face(u, target.x - u.x, 1);
        this.heroAttack(u, target);
      }
    }
    this.separate();
  }

  private setMoving(u: Unit, moving: boolean): void {
    if (u.moving !== moving) {
      u.moving = moving;
      u.moveSince = this.time;
    }
  }

  /** Chỉ quay mặt khi đổi hướng vượt ngưỡng để không lật người qua lại lúc đang chạy. */
  private face(u: Unit, dx: number, deadzone = 6): void {
    if (Math.abs(dx) > deadzone) u.facing = dx > 0 ? 1 : -1;
  }

  /**
   * Chỗ đứng đánh của đối thủ quanh mục tiêu. Các đối thủ cùng nhắm một mục tiêu chia nhau chỗ theo
   * thứ tự mã: ngang hàng phía mình, hai chỗ lệch sâu ±24, rồi sang phía bên kia.
   * Khoảng cách ngang theo tầm đánh: quái thường khoảng 58 đến 64px, boss xa hơn.
   */
  private slotFor(u: Unit, target: Unit): { x: number; y: number } {
    const crowd = this.units.filter((o) => o.alive && o.team === 'enemy' && o.action?.kind !== 'spawn' && this.nearest(o) === target);
    crowd.sort((a, b) => a.id - b.id);
    const i = Math.max(0, crowd.indexOf(u));
    const near = Math.max(56, Math.min(this.reach(u) - 6, 96));
    const sideOf = (x: number) => (x >= target.x ? 1 : -1);
    let side = crowd.length ? sideOf(crowd[0].x) : sideOf(u.x);
    const ring = [
      { dx: near, dy: 0 },
      { dx: near + 6, dy: -SLOT_DY },
      { dx: near + 6, dy: SLOT_DY },
    ];
    let k = i;
    if (k >= ring.length) {
      side = -side;
      k = (k - ring.length) % ring.length;
    }
    let x = target.x + side * ring[k].dx;
    // Sát mép sân thì sang phía bên kia; chiều sâu ra ngoài sàn thì lật lại.
    if (x < 40 || x > ARENA.width - 40) x = target.x - side * ring[k].dx;
    let y = target.y + ring[k].dy;
    if (y < ARENA.floorTop || y > ARENA.floorBottom) y = target.y - ring[k].dy;
    return { x, y };
  }

  /** Khoảng cách tối thiểu tới mép sân. Boss to nên đứng lùi vào trong để không tràn ra ngoài khung hình. */
  private edge(u: Unit): number {
    return 40 + (forestIdOf(u.look) === 'treantBoss' ? 90 : 0);
  }

  private moveTo(u: Unit, gx: number, gy: number, target: Unit, dt: number): void {
    const dx = gx - u.x;
    const dy = gy - u.y;
    const len = Math.hypot(dx, dy * 1.4) || 1;
    const step = Math.min(len, (u.moveSpeed * dt) / 1000);
    u.x += (dx / len) * step;
    u.y += ((dy * 1.4) / len) * step * 0.7;
    u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y));
    u.x = Math.min(ARENA.width - this.edge(u), Math.max(this.edge(u), u.x));
    this.face(u, target.x - u.x);
    this.setMoving(u, step > 0.01);
  }

  private moveToward(u: Unit, target: Unit, dt: number): void {
    // đứng lệch sang bên của mục tiêu, ngang hàng với nó
    const side = u.x <= target.x ? -1 : 1;
    const gx = target.x + side * (this.reach(u) - 14);
    const gy = target.y;
    const dx = gx - u.x;
    const dy = gy - u.y;
    const len = Math.hypot(dx, dy * 1.4) || 1;
    const step = Math.min(len, (u.moveSpeed * dt) / 1000);
    u.x += (dx / len) * step;
    u.y += ((dy * 1.4) / len) * step * 0.7;
    u.y = Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, u.y));
    u.x = Math.min(ARENA.width - 40, Math.max(40, u.x));
    this.face(u, target.x - u.x);
    this.setMoving(u, step > 0.01);
  }

  /** Đẩy các đơn vị cùng phe ra khỏi nhau để không chồng hình. */
  private separate(): void {
    const alive = this.units.filter((u) => u.alive);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i];
        const b = alive[j];
        if (a.team !== b.team) {
          // Đối thủ không được đứng đè hay đi xuyên qua tướng: giữ khoảng cách ngang tối thiểu, chỉ đẩy đối thủ.
          const hero = a.team === 'hero' ? a : b;
          const foe = hero === a ? b : a;
          // 58 vẫn nhỏ hơn tầm đánh của đối thủ (68 - 4), nên đối thủ vẫn đánh tới được, kể cả khi tướng hóa rồng.
          const gap = 58;
          const dxh = foe.x - hero.x;
          if (Math.abs((foe.y - hero.y) * 2) < 44 && Math.abs(dxh) < gap) {
            const side = dxh !== 0 ? Math.sign(dxh) : -foe.facing;
            foe.x = Math.min(ARENA.width - this.edge(foe), Math.max(this.edge(foe), hero.x + side * gap));
          }
          continue;
        }
        const dx = b.x - a.x;
        const dy = (b.y - a.y) * 2;
        const d = Math.hypot(dx, dy);
        const min = 54;
        if (d > 0 && d < min) {
          const push = (min - d) / 2 / d;
          a.x -= dx * push * 0.5;
          b.x += dx * push * 0.5;
          a.y -= (dy / 2) * push * 0.5;
          b.y += (dy / 2) * push * 0.5;
        }
      }
    }
  }

  // ------------------------------------------------------------ hành động tướng

  private heroAttack(h: Unit, target: Unit): void {
    if (h.ownerId !== null) {
      // phân thân: chỉ đánh thường
      if (this.time >= h.nextAttack) this.startStaff(h, target);
      return;
    }
    if (this.isWukong) {
      if (this.can(h.level, 'bienhoa') && this.time >= h.cooldowns.spin) this.startSpin(h);
      else if (this.time >= h.nextAttack) this.startStaff(h, target);
      return;
    }
    if (this.can(h.level, 'bachliet') && this.time >= h.cooldowns.combo) {
      this.startCombo(h, target);
      return;
    }
    if (this.time >= h.nextAttack) this.startBasic(h, target);
  }

  private beginAction(u: Unit, kind: ActionKind, duration: number, targetId?: number, hand?: Hand): UnitAction {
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

  private startBasic(h: Unit, target: Unit): void {
    const hand = h.nextHand;
    h.nextHand = hand === 'L' ? 'R' : 'L';
    const tune = SKILL_TUNING.basic;
    const a = this.beginAction(h, 'basic', BASIC_DURATION, target.id, hand);
    h.nextAttack = this.time + h.attackInterval / this.attackSpeed(h);
    const at = hand === 'L' ? tune.jabHitAt : tune.crossHitAt;
    const mult = hand === 'L' ? tune.jabMult : tune.crossMult;
    this.schedule(a.start + at, a.token, () => {
      const t = this.resolveTarget(h, a);
      if (t) this.dealDamage(h, t, mult, hand === 'L' ? 'jab' : 'cross', hand);
      else this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: hand === 'L' ? 'jab' : 'cross' });
    });
  }

  private startCombo(h: Unit, target: Unit): void {
    const a = this.beginAction(h, 'combo', COMBO.duration, target.id);
    this.comboHitsThisAction = 0;
    for (const hit of COMBO.hits) {
      this.schedule(a.start + hit.at, a.token, () => {
        const t = this.resolveTarget(h, a);
        if (t) {
          this.dealDamage(h, t, hit.mult, hit.kind, hit.hand, hit.index);
          this.comboHitsThisAction++;
          this.maxComboHits = Math.max(this.maxComboHits, this.comboHitsThisAction);
        } else {
          this.emit({ type: 'whiff', t: this.time, attacker: h.id, kind: hit.kind, index: hit.index });
        }
      });
    }
    // hồi chiêu tính từ lúc chuỗi kết thúc
    h.cooldowns.combo = a.end + SKILL_TUNING.bachliet.cooldown;
    h.nextAttack = a.end + 200;
  }

  /** Mục tiêu ban đầu nếu còn sống và trong tầm; nếu mục tiêu cũ đã gục thì xoay mặt sang đối thủ gần nhất. */
  private resolveTarget(u: Unit, a: UnitAction): Unit | null {
    const first = a.targetId ? this.unit(a.targetId) : undefined;
    const reach = this.reach(u) * 1.6;
    if (first && first.alive && this.dist(u, first) <= reach) return first;
    const n = this.nearest(u);
    if (!n || this.dist(u, n) > reach) return null;
    if (n.id !== a.targetId) {
      a.targetId = n.id;
      this.face(u, n.x - u.x, 1);
    }
    return n;
  }

  private startUltimate(): void {
    const h = this.hero;
    const tune = SKILL_TUNING.thienlong;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    h.energy -= tune.cost;
    h.cooldowns.ultimate = this.time + tune.cooldown;
    const a = this.beginAction(h, 'ultimate', tune.castTime, target?.id);
    this.schedule(a.start + tune.hitAt, a.token, () => {
      // rồng vàng lao theo hướng mặt, trúng mọi đối thủ trong dải phía trước, mỗi đối thủ một lần
      for (const e of this.foes(h)) {
        const dx = (e.x - h.x) * h.facing;
        if (dx > -30 && dx < tune.length && Math.abs(e.y - h.y) < tune.width / 2 + 30) this.dealDamage(h, e, tune.mult, 'ultimate');
      }
    });
    h.nextAttack = a.end;
  }

  private startTransform(): void {
    const h = this.hero;
    const tune = SKILL_TUNING.longhoa;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    const a = this.beginAction(h, 'transform', tune.castTime);
    h.cooldowns.dragon = a.end + tune.toggleCooldown;
    // hiệu lực bắt đầu khi biến hình xong; mã riêng để huỷ hành động không làm mất hiệu lực
    const buffToken = ++this.tokenSeq;
    this.schedule(a.end, buffToken, () => {
      if (this.ended || !h.alive) return;
      h.dragon = true;
      h.scale = tune.scale;
      this.emit({ type: 'transform', t: this.time, unit: h.id, on: true });
    });
    h.nextAttack = a.end;
  }

  /** Bấm Long Hóa khi đang là rồng: trở về hình người ngay, chờ một nhịp ngắn mới bấm lại được. */
  private toggleOffDragon(): void {
    this.revertTransform();
    this.hero.cooldowns.dragon = this.time + SKILL_TUNING.longhoa.toggleCooldown;
  }

  private revertTransform(): void {
    const h = this.hero;
    if (!h.dragon) return;
    h.dragon = false;
    h.scale = 1;
    this.emit({ type: 'transform', t: this.time, unit: h.id, on: false });
  }

  private autoShield(): void {
    const h = this.hero;
    const tune = SKILL_TUNING.longlan;
    if (h.shield > 0 && this.time >= h.shieldUntil) {
      h.shield = 0;
      this.emit({ type: 'shield', t: this.time, unit: h.id, amount: 0, on: false });
    }
    if (!this.can(h.level, 'longlan')) return;
    if (this.time < h.cooldowns.shield || h.hp / h.maxHp >= tune.hpThreshold) return;
    h.shield = Math.round(h.maxHp * tune.shieldPct);
    h.shieldUntil = this.time + tune.duration;
    h.cooldowns.shield = this.time + tune.cooldown;
    this.emit({ type: 'shield', t: this.time, unit: h.id, amount: h.shield, on: true });
  }

  // ------------------------------------------------------------ Tôn Ngộ Không

  /** Đánh thường bằng gậy (bản thể và phân thân). */
  private startStaff(u: Unit, target: Unit): void {
    const tune = WUKONG_TUNING.basic;
    const a = this.beginAction(u, 'staff', animDuration(WUKONG_ANIMS.attack), target.id);
    u.nextAttack = this.time + u.attackInterval / this.attackSpeed(u);
    this.schedule(a.start + tune.hitAt, a.token, () => {
      const t = this.resolveTarget(u, a);
      if (t) this.dealDamage(u, t, tune.mult, 'staff');
      else this.emit({ type: 'whiff', t: this.time, attacker: u.id, kind: 'jab' });
    });
  }

  private canCloud(): boolean {
    const h = this.hero;
    return this.can(h.level, 'candau') && this.time >= h.cooldowns.cloud && !h.action;
  }

  /** Cân Đẩu Vân: bay tới cạnh đối thủ rồi đáp xuống đánh. Vị trí tính theo kế hoạch bay, không theo tốc độ chạy. */
  private startCloud(h: Unit, target: Unit): void {
    const c = WUKONG_TUNING.candau;
    const side = h.x <= target.x ? -1 : 1;
    const toX = Math.min(ARENA.width - 40, Math.max(40, target.x + side * (this.reach(h) - 16)));
    const toY = target.y;
    const plan = cloudPlan(Math.hypot(toX - h.x, (toY - h.y) * 2));
    this.face(h, target.x - h.x, 1);
    const a = this.beginAction(h, 'cloud', plan.total, target.id);
    a.cloud = { plan, fromX: h.x, fromY: h.y, toX, toY };
    h.cooldowns.cloud = a.end + c.cooldown;
    h.nextAttack = a.end + 120;
    this.schedule(a.start + plan.takeoff + plan.ride + c.landHitAt, a.token, () => {
      const t = this.resolveTarget(h, a);
      if (t) this.dealDamage(h, t, c.landMult, 'cloud');
    });
  }

  private cloudPosition(u: Unit, c: CloudMove, t: number): void {
    const f = cloudFlight(c.plan, t);
    u.x = c.fromX + (c.toX - c.fromX) * f.u;
    u.y = c.fromY + (c.toY - c.fromY) * f.u;
  }

  /** Thất Thập Nhị Biến: hóa lốc vàng, né đòn, đánh lan rồi nện xuống. */
  private startSpin(h: Unit): void {
    const b = WUKONG_TUNING.bienhoa;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    const a = this.beginAction(h, 'spin', animDuration(WUKONG_ANIMS.spin), target?.id);
    h.dodgeFrom = a.start + b.dodgeFrom;
    h.dodgeUntil = a.start + b.dodgeTo;
    h.cooldowns.spin = a.end + b.cooldown;
    h.nextAttack = a.end + 100;
    const area = (radius: number, mult: number, kind: WukongHitKind) => {
      for (const e of this.foes(h)) if (this.dist(h, e) <= radius) this.dealDamage(h, e, mult, kind);
    };
    for (const at of b.spinHits) this.schedule(a.start + at, a.token, () => area(b.radius, b.spinMult, 'spin'));
    this.schedule(a.start + b.slamAt, a.token, () => area(b.slamRadius, b.slamMult, 'slam'));
  }

  private startPhanThan(): void {
    const h = this.hero;
    const p = WUKONG_TUNING.phanthan;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    h.energy -= p.cost;
    h.cooldowns.ultimate = this.time + p.cooldown;
    const a = this.beginAction(h, 'clone', animDuration(WUKONG_ANIMS.clone), target?.id);
    // phân thân xuất hiện kể cả khi hành động bị Đại Náo cắt ngang: dùng mã riêng
    const token = ++this.tokenSeq;
    this.schedule(a.start + p.spawnAt, token, () => {
      for (let i = 0; i < p.count; i++) this.spawnClone(i, p.count, p.life);
    });
    h.nextAttack = a.end;
  }

  private startDaiNao(): void {
    const h = this.hero;
    const d = WUKONG_TUNING.dainao;
    const target = this.nearest(h);
    if (target) this.face(h, target.x - h.x, 1);
    h.energy -= d.cost;
    const a = this.beginAction(h, 'havoc', animDuration(WUKONG_ANIMS.havoc), target?.id);
    // Đang thi triển thì không trúng đòn.
    h.dodgeFrom = a.start;
    h.dodgeUntil = a.end;
    const token = ++this.tokenSeq;
    this.schedule(a.start + d.spawnAt, token, () => {
      for (let i = 0; i < d.count; i++) this.spawnClone(i, d.count, d.life);
    });
    this.schedule(a.start + d.hitAt, a.token, () => {
      for (const e of this.foes(h)) this.dealDamage(h, e, d.mult, 'havoc');
    });
    h.nextAttack = a.end;
  }

  /** Phân thân đứng quanh bản thể, đánh cùng, tự biến mất khi hết `life`. */
  private spawnClone(i: number, total: number, life: number): void {
    const h = this.hero;
    if (!h.alive || this.ended) return;
    const c = WUKONG_TUNING.clone;
    const slots = total === 1 ? [[-h.facing * 46, -34]] : [[-h.facing * 50, -46], [-h.facing * 50, 46], [h.facing * 34, -64]];
    const [ox, oy] = slots[i % slots.length];
    const u = this.addUnit({
      team: 'hero',
      name: 'Phân thân',
      look: 'wukongClone',
      x: Math.min(ARENA.width - 40, Math.max(40, h.x + ox)),
      y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, h.y + oy)),
      hp: 1,
      atk: Math.round(h.atk * c.atkPct),
      def: 0,
      range: c.range,
      moveSpeed: c.moveSpeed,
      attackInterval: c.attackInterval,
      level: h.level,
    });
    u.facing = h.facing;
    u.ownerId = h.id;
    u.untargetable = true;
    u.expireAt = this.time + life;
    u.nextAttack = this.time + 150 + i * 120;
    this.emit({ type: 'clone', t: this.time, unit: u.id, owner: h.id, on: true });
    this.schedule(u.expireAt, ++this.tokenSeq, () => this.dismissClone(u));
  }

  private dismissClone(u: Unit): void {
    if (!u.alive) return;
    if (u.action) this.cancelToken(u.action.token);
    u.action = null;
    u.alive = false;
    u.moving = false;
    this.emit({ type: 'clone', t: this.time, unit: u.id, owner: u.ownerId ?? 0, on: false });
  }

  // ------------------------------------------------------------ đối thủ

  private enemyPunch(u: Unit, target: Unit): void {
    const fid = forestIdOf(u.look);
    const p = fid ? FOREST_UNITS[fid].attack : ENEMY_PUNCH;
    const a = this.beginAction(u, 'enemyPunch', p.duration, target.id);
    u.nextAttack = this.time + u.attackInterval * (0.9 + this.rand() * 0.3);
    this.schedule(a.start + p.hitAt, a.token, () => {
      const t = this.unit(target.id);
      if (t && t.alive && this.dist(u, t) <= this.reach(u) * 1.7) this.dealDamage(u, t, 1, 'enemy');
    });
  }

  /**
   * Boss tung kỹ năng khi tới lượt: chọn kỹ năng đã hồi theo thứ tự trong config (Bạo Chùy Cổ Mộc cần
   * mục tiêu ở gần, Cơn Thịnh Nộ Đại Ngàn chỉ khi máu thấp). Đòn chạm và hiệu ứng ở khung 7 đến 8.
   */
  private bossSkill(u: Unit, target: Unit): boolean {
    const fid = forestIdOf(u.look);
    if (!fid || this.time < u.nextSkill) return false;
    const skills = FOREST_UNITS[fid].skills;
    if (!skills.length) return false;
    const hpRate = u.hp / u.maxHp;
    const near = Math.abs(target.x - u.x) <= this.reach(u) + 70 && Math.abs(target.y - u.y) <= 60;
    const ok = (sk: ForestSkillDef) =>
      this.time >= (u.skillReady[sk.id] ?? 0) && (!sk.belowHp || hpRate <= sk.belowHp) && (sk.place !== 'front' || near);
    // Cơn thịnh nộ ưu tiên khi đủ điều kiện, còn lại theo thứ tự.
    const pick = skills.find((sk) => sk.belowHp && ok(sk)) ?? skills.find((sk) => !sk.belowHp && ok(sk));
    if (!pick) return false;
    this.castSkill(u, pick, target);
    return true;
  }

  private castSkill(u: Unit, sk: ForestSkillDef, target: Unit): void {
    const a = this.beginAction(u, 'enemySkill', clipMs(sk.clip), target.id);
    a.skill = sk.id;
    this.face(u, target.x - u.x, 1);
    u.skillReady[sk.id] = this.time + sk.cooldown;
    u.nextSkill = this.time + clipMs(sk.clip) + 2200 + this.rand() * 900;
    u.nextAttack = Math.max(u.nextAttack, this.time + clipMs(sk.clip) + 300);
    this.emit({ type: 'enemySkill', t: this.time, unit: u.id, skill: sk.id, targetId: target.id });
    const hitAt = a.start + impactMs(sk);
    for (let k = 0; k < sk.ticks; k++) {
      // Lần chạm đầu gắn với động tác (bị huỷ nếu boss gục); các lần sau là vùng độc còn lại trên sân.
      this.schedule(hitAt + k * sk.tickGap, k === 0 ? a.token : 0, () => this.skillImpact(u, sk, target.id, k));
    }
  }

  /** Điểm nổ của kỹ năng và các mục tiêu trong vùng. Lưu điểm của lần chạm đầu cho các lần sau. */
  private skillPoints = new Map<number, { x: number; y: number }[]>();

  private skillImpact(u: Unit, sk: ForestSkillDef, targetId: number, tick: number): void {
    if (tick > 0 && !u.alive) return;
    if (tick === 0 && !u.alive) return;
    let points = tick > 0 ? this.skillPoints.get(u.id) : undefined;
    if (!points) {
      const t = this.unit(targetId);
      const heroes = this.units.filter((o) => o.alive && o.team === 'hero' && !o.untargetable);
      if (sk.place === 'front') points = [{ x: u.x + u.facing * this.reach(u) * 0.85, y: u.y }];
      else if (sk.place === 'field') points = heroes.map((o) => ({ x: o.x, y: o.y }));
      else points = t && t.alive ? [{ x: t.x, y: t.y }] : heroes.slice(0, 1).map((o) => ({ x: o.x, y: o.y }));
      this.skillPoints.set(u.id, points);
    }
    this.emit({ type: 'enemySkillHit', t: this.time, unit: u.id, skill: sk.id, points, tick });
    for (const o of this.units) {
      if (!o.alive || o.team !== 'hero' || o.untargetable) continue;
      const hit = points.some((p) => Math.hypot(o.x - p.x, (o.y - p.y) * 2) <= sk.radius);
      if (!hit) continue;
      this.dealDamage(u, o, sk.damage, 'enemy');
      if (sk.root && tick === 0) o.rootedUntil = Math.max(o.rootedUntil, this.time + sk.root);
    }
  }

  // ------------------------------------------------------------ sát thương

  /** Sát thương được tính đúng lúc sự kiện trúng chạy, theo trạng thái hiện tại (đã Long Hóa hay chưa). */
  private dealDamage(att: Unit, tgt: Unit, mult: number, kind: AnyHitKind, hand?: Hand, index?: number): void {
    if (!tgt.alive || !att.alive) return;
    if (this.time >= tgt.dodgeFrom && this.time < tgt.dodgeUntil) {
      this.emit({ type: 'dodge', t: this.time, unit: tgt.id, attacker: att.id });
      return;
    }
    const tune = SKILL_TUNING;
    let raw = att.atk * mult;
    if (att.team === 'enemy' && tgt === this.hero) {
      if ((this.weakened.get(att.id) ?? 0) > this.time) raw *= WEAKEN_ATK_MULT;
      const guard = this.troops.find((u) => u.kind % 4 === 0) ?? this.troops[0];
      if (guard) {
        // Lính đỡ một phần đòn đánh tướng; phần đỡ được giảm theo phòng thủ riêng của lính.
        const share = Math.floor(raw * troopDef(guard.kind).guardShare);
        const loss = Math.min(guard.hp, Math.max(1, Math.round((share * 100) / (100 + guard.def))));
        const blocked = share > 0 ? Math.min(share, Math.ceil((loss * (100 + guard.def)) / 100)) : 0;
        if (blocked > 0) {
          guard.hp -= loss;
          raw -= blocked;
          guard.hurtAt = this.time;
          if (guard.kind % 4 === 0) guard.blockAt = this.time;
          const died = guard.hp <= 0;
          this.troopQueue.push({ type: 'block', t: this.time, troopId: guard.id, kind: guard.kind, x: guard.x, y: guard.y, blocked, died });
          if (died) {
            this.troopQueue.push({ type: 'dissolve', t: this.time, troopId: guard.id, kind: guard.kind, x: guard.x, y: guard.y, facing: guard.facing });
            this.troops.splice(this.troops.indexOf(guard), 1);
          }
        }
      }
    }
    let crit = false;
    if (att.team === 'hero') {
      if (this.can(att.level, 'huyetmach')) raw *= 1 + att.passiveStacks * tune.huyetmach.perStack;
      if (att.dragon) raw *= 1 + tune.longhoa.dmg;
      if (this.can(att.level, 'hoanhan')) {
        const hn = WUKONG_TUNING.hoanhan;
        if (tgt.look.startsWith('shadow')) raw *= 1 + hn.illusionBonus;
        if (this.rand() < hn.critChance) {
          raw *= hn.critMult;
          crit = true;
        }
      }
    }
    const def = tgt.def * (tgt.dragon ? 1 + tune.longhoa.def : 1);
    const dmg = Math.max(1, Math.round((raw * 100) / (100 + def)));
    const absorbed = Math.min(tgt.shield, dmg);
    tgt.shield -= absorbed;
    const hpLoss = Math.min(tgt.hp, dmg - absorbed);
    tgt.hp -= hpLoss;
    tgt.hurtAt = this.time;
    const actual = hpLoss + absorbed;
    let heal = 0;
    const owner = att.ownerId !== null ? this.unit(att.ownerId) : undefined;
    if (owner) {
      // phân thân: cộng vào thành tích của bản thể, không cho năng lượng
      owner.dealt += actual;
      owner.hitsLanded++;
    } else if (att.team === 'hero') {
      att.dealt += actual;
      att.hitsLanded++;
      att.energy = Math.min(tune.energy.max, att.energy + tune.energy.perHit);
      if (this.can(att.level, 'huyetmach')) att.passiveStacks = Math.min(tune.huyetmach.maxStacks, att.passiveStacks + 1);
      if (att.dragon) {
        heal = Math.min(att.maxHp - att.hp, Math.round(actual * tune.longhoa.lifesteal));
        att.hp += heal;
      }
    } else if (tgt.team === 'hero') {
      tgt.energy = Math.min(tune.energy.max, tgt.energy + tune.energy.perHurt);
    }
    const killed = tgt.hp <= 0;
    this.emit({ type: 'hit', t: this.time, attacker: att.id, target: tgt.id, damage: actual, absorbed, heal, kind, hand, index, killed, crit });
    if (killed) this.kill(tgt);
  }

  private kill(u: Unit): void {
    u.alive = false;
    u.hp = 0;
    if (u.action) this.cancelToken(u.action.token);
    u.action = null;
    u.moving = false;
    this.emit({ type: 'death', t: this.time, unit: u.id });
    if (u === this.hero) this.finish('defeat');
    else if (!this.enemies().some((e) => e.alive)) this.finish('victory');
  }

  private finish(outcome: BattleResult['outcome']): void {
    if (this.ended) return;
    this.ended = true;
    // huỷ mọi sự kiện còn lại: đòn chưa trúng, hết hạn Long Hóa, giới hạn thời gian
    this.queue = [];
    this.pending = { ultimate: false, transform: false };
    this.revertTransform();
    // Tư thế đang dở vẫn được vẽ nốt theo đồng hồ hiển thị, nhưng không còn sự kiện nào xảy ra.
    for (const u of this.units) u.moving = false;
    this.hero.shield = 0;
    this.result = {
      outcome,
      time: this.time,
      damage: this.hero.dealt,
      hits: this.hero.hitsLanded,
      maxComboHits: this.maxComboHits,
      enemiesDefeated: this.enemies().filter((e) => !e.alive).length,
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
