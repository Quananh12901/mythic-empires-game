import { TROOP_DEFS, troopDef, troopStats, WEAKEN_ATK_MULT } from '../config/army';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import { VANLONG_TUNING } from '../config/vanlong';
import { heroStats, SKILL_TUNING, type HeroId } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import { WUKONG_TUNING } from '../config/wukong';
import {
  castleStats,
  COMMANDER,
  COMMANDER_KIND,
  DEFENSE_MAX_TROOPS,
  DEFENSE_SUMMON_COOLDOWN_MS,
  DEFENSE_WAVES,
  ENEMY_TYPES,
  FIELD,
  FIRST_WAVE_AT_MS,
  SPAWN_INTERVAL_MS,
  stageMult,
  TROOP_FIELD,
  WAVE_GAP_MS,
  WAVE_MAX_MS,
  waveEnemies,
  type EnemyType,
} from '../config/defense';

/**
 * Mô phỏng màn bảo vệ thành, không phụ thuộc Phaser và không đọc hay ghi bản lưu.
 * Đồng hồ tiến theo bước cố định như BattleSim nên kết quả chỉ phụ thuộc hạt giống và các lần gọi lính.
 *
 * - Quái xuất hiện bên phải theo đợt, đi sang trái. Gặp lính trong tầm để ý thì đánh lính (ưu tiên lính đỡ đòn),
 *   không thì đi thẳng tới cổng và đánh thành.
 * - Lính ra từ cổng thành, đánh quái gần nhất; hết quái thì về điểm tập kết trước cổng.
 * - Linh Hầu hồi máu lính có tỉ lệ máu thấp nhất; Long Pháp Sư làm yếu quái; Hỏa Long đánh lan.
 * - Tháp tên trên thành tự bắn quái gần nhất trong tầm.
 * - Tướng thống lĩnh (nếu có) ra trận từ đầu: đánh quái, tăng công cho lính quanh mình, gục thì hồi sinh ở cổng.
 * - Thắng khi qua hết các đợt; thua khi thành hết máu.
 */

export const DEF_STEP_MS = 10;
export const DEF_MAX_FRAME_MS = 250;
/** Thân quái/lính đã gục được giữ lại để hiển thị mờ dần. */
const DEAD_KEEP_MS = 900;
/** Mã mục tiêu đặc biệt: thành. */
export const CASTLE_TARGET = 0;

export type DefenseSide = 'ally' | 'enemy';

export interface DefenseUnit {
  id: number;
  side: DefenseSide;
  /** Loại lính (0..7) với phe ta, -1 với quái, COMMANDER_KIND với tướng thống lĩnh. */
  kind: number;
  /** Tướng thống lĩnh: mã tướng; lính và quái là null. */
  hero: HeroId | null;
  enemyType: EnemyType | null;
  look: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  heal: number;
  level: number;
  speed: number;
  range: number;
  cooldownMs: number;
  windupMs: number;
  actionMs: number;
  aoeRadius: number;
  weakenMs: number;
  taunt: boolean;
  born: number;
  next: number;
  /** Mốc tác động của đòn đang ra, 0 nếu không có. */
  impact: number;
  actionStart: number;
  actionEnd: number;
  target: number;
  moving: boolean;
  facing: 1 | -1;
  hurtAt: number;
  alive: boolean;
  deadAt: number;
  weakenUntil: number;
  /** Tướng thống lĩnh đang gục: lúc hồi sinh. */
  reviveAt: number;
  /** Số đòn đã ra, để đếm tới đòn thống lĩnh. */
  swings: number;
  /** Đòn đang ra là đòn thống lĩnh. */
  strike: boolean;
}

export interface DefenseResult {
  outcome: 'victory' | 'defeat' | 'aborted';
  stage: number;
  /** Tổng số đợt của trận. */
  totalWaves: number;
  /** Đợt đã dọn sạch. */
  wavesCleared: number;
  time: number;
  castleHp: number;
  castleMaxHp: number;
  summoned: number;
  defeated: number;
}

export type DefenseEvent =
  | { type: 'summon'; t: number; unit: number; kind: number; x: number; y: number }
  | { type: 'spawn'; t: number; unit: number; enemyType: EnemyType; x: number; y: number }
  | { type: 'hit'; t: number; attacker: number; target: number; damage: number; fromX: number; fromY: number; x: number; y: number; kind: number; hits: { x: number; y: number }[]; strike?: boolean }
  | { type: 'heal'; t: number; unit: number; target: number; amount: number; fromX: number; fromY: number; x: number; y: number }
  | { type: 'arrow'; t: number; target: number; damage: number; fromX: number; fromY: number; x: number; y: number }
  | { type: 'castle'; t: number; attacker: number; damage: number; hp: number }
  | { type: 'death'; t: number; unit: number; side: DefenseSide; x: number; y: number }
  | { type: 'wave'; t: number; wave: number }
  | { type: 'commander'; t: number; unit: number; state: 'enter' | 'down' | 'revive'; x: number; y: number }
  | { type: 'end'; t: number; result: DefenseResult };

export interface DefenseConfig {
  stage: number;
  /** Cấp Thành chính, quyết định máu thành và tháp tên. */
  castleLevel: number;
  /** Cấp 8 loại lính theo mã kind. */
  troopLevels?: readonly number[];
  /** Phần trăm sức mạnh lính cộng thêm từ Lò rèn. */
  troopPower?: number;
  /** Tướng thống lĩnh theo đội hình. Bỏ trống thì chỉ có lính. */
  commander?: { heroId: HeroId; level: number };
  seed?: number;
  /** Số đợt quái. Mặc định DEFENSE_WAVES (5); trận giữ ô bị phản công rút gọn còn 3. */
  waves?: number;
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

const LANE_MID = (FIELD.laneTop + FIELD.laneBottom) / 2;

export class DefenseSim {
  readonly stage: number;
  /** Tổng số đợt của trận. */
  readonly totalWaves: number;
  readonly units: DefenseUnit[] = [];
  readonly castle: { hp: number; maxHp: number; def: number; hurtAt: number; nextArrow: number };
  time = 0;
  speed = 1;
  ended = false;
  result: DefenseResult | null = null;
  /** Đợt đang diễn ra (0 là chưa bắt đầu). */
  wave = 0;
  summonAt = 0;
  summoned = 0;
  defeated = 0;
  /** Tướng thống lĩnh, null nếu trận không có tướng. */
  readonly commander: DefenseUnit | null = null;

  private rand: () => number;
  private seq = 0;
  private acc = 0;
  private events: DefenseEvent[] = [];
  private spawnQueue: { t: number; type: EnemyType; wave: number }[] = [];
  private nextWaveAt = FIRST_WAVE_AT_MS;
  private waveCleared = 0;
  private arrow: ReturnType<typeof castleStats>;

  constructor(readonly cfg: DefenseConfig) {
    this.stage = Math.max(1, Math.floor(cfg.stage));
    this.totalWaves = Math.max(1, Math.floor(cfg.waves ?? DEFENSE_WAVES));
    this.rand = mulberry32(cfg.seed ?? 11);
    this.arrow = castleStats(cfg.castleLevel);
    this.castle = { hp: this.arrow.hp, maxHp: this.arrow.hp, def: this.arrow.def, hurtAt: -1e9, nextArrow: FIRST_WAVE_AT_MS };
    if (cfg.commander) this.commander = this.addCommander(cfg.commander.heroId, cfg.commander.level);
  }

  /** Lấy và xoá hàng đợi sự kiện hiển thị. */
  consumeEvents(): DefenseEvent[] {
    if (!this.events.length) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Phe ta còn sống, kể cả tướng thống lĩnh. */
  allies(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'ally' && u.alive);
  }

  /** Lính còn sống (không tính tướng thống lĩnh). Giới hạn số lính và hình lính dùng danh sách này. */
  troops(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'ally' && u.alive && !u.hero);
  }

  enemies(): DefenseUnit[] {
    return this.units.filter((u) => u.side === 'enemy' && u.alive);
  }

  unit(id: number): DefenseUnit | undefined {
    return this.units.find((u) => u.id === id);
  }

  /** Số quái còn chờ xuất hiện trong đợt hiện tại. */
  get pendingSpawns(): number {
    return this.spawnQueue.length;
  }

  setSpeed(s: number): void {
    this.speed = s === 2 ? 2 : 1;
  }

  // ------------------------------------------------------------ gọi lính

  canSummon(kind: number): boolean {
    return (
      !this.ended &&
      Number.isInteger(kind) &&
      kind >= 0 &&
      kind < TROOP_DEFS.length &&
      this.time >= this.summonAt &&
      this.troops().length < DEFENSE_MAX_TROOPS
    );
  }

  summon(kind: number): boolean {
    if (!this.canSummon(kind)) return false;
    const def = troopDef(kind);
    const st = troopStats(kind, this.cfg.troopLevels?.[kind] ?? 1, this.cfg.troopPower ?? 0);
    const y = LANE_MID + (this.rand() - 0.5) * (FIELD.laneBottom - FIELD.laneTop) * 0.8;
    const pureHeal = def.base.heal > 0 && def.base.atk === 0;
    const range = pureHeal ? TROOP_FIELD.healRange : def.melee ? TROOP_FIELD.meleeRange : def.flying ? TROOP_FIELD.flyingRange : TROOP_FIELD.rangedRange;
    const u = this.add({
      side: 'ally',
      kind,
      hero: null,
      enemyType: null,
      look: '',
      name: def.name,
      x: FIELD.gateX + 10,
      y,
      hp: st.hp,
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
    this.summonAt = this.time + DEFENSE_SUMMON_COOLDOWN_MS;
    this.summoned++;
    this.events.push({ type: 'summon', t: this.time, unit: u.id, kind, x: u.x, y: u.y });
    return true;
  }

  /** Tướng thống lĩnh đứng trước cổng ngay từ đầu trận. */
  private addCommander(heroId: HeroId, level: number): DefenseUnit {
    const st = heroStats(heroId, level);
    const u = this.add({
      side: 'ally',
      kind: COMMANDER_KIND,
      hero: heroId,
      enemyType: null,
      look: '',
      name: '',
      x: FIELD.gateX + 120,
      y: LANE_MID,
      hp: Math.round(st.hp * COMMANDER.hpMult),
      atk: Math.round(st.atk * COMMANDER.atkMult),
      def: st.def,
      heal: 0,
      level: Math.max(1, Math.floor(level)),
      speed: st.moveSpeed * COMMANDER.speedMult,
      range: st.range,
      cooldownMs: st.attackInterval,
      // trúng đòn đúng lúc vũ khí chạm đích trong hoạt ảnh đánh thường của từng tướng
      windupMs:
        heroId === 'wukong'
          ? WUKONG_TUNING.basic.hitAt
          : heroId === 'lubu'
            ? LUBU_TUNING.basic.hitAt
            : heroId === 'chucuoi'
              ? CHUCUOI_TUNING.basic.hitAt
              : heroId === 'diepham'
                ? DIEPHAM_TUNING.basic.hitAt
                : heroId === 'vanlong'
                  ? VANLONG_TUNING.basic.hitAt
                  : SKILL_TUNING.basic.jabHitAt,
      actionMs: Math.min(COMMANDER.actionMs, st.attackInterval),
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    this.events.push({ type: 'commander', t: this.time, unit: u.id, state: 'enter', x: u.x, y: u.y });
    return u;
  }

  /** Mốc xa nhất tướng thống lĩnh được đuổi quái tới: gần cổng, hoặc ngay trước lính đi đầu. */
  commanderLeashX(): number {
    const front = Math.max(-Infinity, ...this.troops().map((t) => t.x));
    return Math.max(FIELD.gateX + COMMANDER.leash, front + COMMANDER.aheadOfTroops);
  }

  /** Chỗ tướng đứng khi rảnh: ngay sau lính đi đầu để hào quang phủ lính, chưa có lính thì trước cổng. */
  commanderIdleX(): number {
    const front = Math.max(-Infinity, ...this.troops().filter((t) => !t.heal).map((t) => t.x));
    return Math.max(FIELD.gateX + 240, front - 60);
  }

  /** Lính đứng trong hào quang của tướng thống lĩnh còn sống. */
  inAura(u: DefenseUnit): boolean {
    const c = this.commander;
    return !!c && c.alive && u !== c && u.side === 'ally' && Math.hypot(u.x - c.x, u.y - c.y) <= COMMANDER.auraRadius;
  }

  private add(p: Omit<DefenseUnit, 'id' | 'maxHp' | 'born' | 'next' | 'impact' | 'actionStart' | 'actionEnd' | 'target' | 'moving' | 'facing' | 'hurtAt' | 'alive' | 'deadAt' | 'weakenUntil' | 'reviveAt' | 'swings' | 'strike'>): DefenseUnit {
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
      reviveAt: 0,
      swings: 0,
      strike: false,
    };
    this.units.push(u);
    return u;
  }

  private spawnEnemy(type: EnemyType): void {
    const d = ENEMY_TYPES[type];
    const m = stageMult(this.stage);
    const y = FIELD.laneTop + 10 + this.rand() * (FIELD.laneBottom - FIELD.laneTop - 20);
    const u = this.add({
      side: 'enemy',
      kind: -1,
      hero: null,
      enemyType: type,
      look: d.look,
      name: d.name,
      x: FIELD.spawnX,
      y,
      hp: Math.round(d.hp * m),
      atk: Math.round(d.atk * m),
      def: d.def,
      heal: 0,
      level: this.stage,
      speed: d.speed,
      range: d.range,
      cooldownMs: d.cooldownMs,
      windupMs: d.windupMs,
      actionMs: d.actionMs,
      aoeRadius: 0,
      weakenMs: 0,
      taunt: false,
    });
    this.events.push({ type: 'spawn', t: this.time, unit: u.id, enemyType: type, x: u.x, y: u.y });
  }

  // ------------------------------------------------------------ vòng lặp

  /** Báo thời gian thực trôi qua (ms); mô phỏng chạy bù theo bước cố định, nhân tốc độ. */
  advance(realMs: number): void {
    if (this.ended) return;
    this.acc += Math.min(DEF_MAX_FRAME_MS, Math.max(0, realMs)) * this.speed;
    while (this.acc >= DEF_STEP_MS && !this.ended) {
      this.acc -= DEF_STEP_MS;
      this.tick(DEF_STEP_MS);
    }
  }

  /** Chạy thẳng `ms` mô phỏng (kiểm thử). */
  run(ms: number): void {
    const end = this.time + ms;
    while (this.time < end && !this.ended) this.tick(DEF_STEP_MS);
  }

  abort(): void {
    if (!this.ended) this.finish('aborted');
  }

  private tick(dt: number): void {
    this.time += dt;
    this.waves();
    this.towers();
    this.reviveCommander();
    for (const u of this.units) if (u.alive) this.act(u, dt);
    // dọn thân đã mờ hết (tướng thống lĩnh ở lại để hồi sinh)
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (!u.alive && !u.hero && this.time - u.deadAt > DEAD_KEEP_MS) this.units.splice(i, 1);
    }
    if (this.ended) return;
    if (this.castle.hp <= 0) this.finish('defeat');
    else if (this.wave >= this.totalWaves && !this.spawnQueue.length && !this.enemies().length) {
      this.waveCleared = this.totalWaves;
      this.finish('victory');
    }
  }

  private waves(): void {
    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.time) this.spawnEnemy(this.spawnQueue.shift()!.type);
    if (this.wave > 0 && !this.spawnQueue.length && !this.enemies().length && this.waveCleared < this.wave) {
      this.waveCleared = this.wave;
      this.nextWaveAt = Math.min(this.nextWaveAt, this.time + WAVE_GAP_MS);
    }
    if (this.wave < this.totalWaves && this.time >= this.nextWaveAt) {
      this.wave++;
      const list = waveEnemies(this.stage, this.wave, this.totalWaves);
      list.forEach((type, i) => this.spawnQueue.push({ t: this.time + i * SPAWN_INTERVAL_MS, type, wave: this.wave }));
      this.nextWaveAt = this.time + WAVE_MAX_MS;
      this.events.push({ type: 'wave', t: this.time, wave: this.wave });
    }
  }

  private reviveCommander(): void {
    const c = this.commander;
    if (!c || c.alive || this.time < c.reviveAt) return;
    c.alive = true;
    c.hp = c.maxHp;
    c.x = FIELD.gateX + 10;
    c.y = LANE_MID;
    c.impact = 0;
    c.actionEnd = 0;
    c.target = -1;
    c.next = this.time + 300;
    c.facing = 1;
    this.events.push({ type: 'commander', t: this.time, unit: c.id, state: 'revive', x: c.x, y: c.y });
  }

  private towers(): void {
    if (this.time < this.castle.nextArrow) return;
    const fromX = FIELD.castleX + 20;
    const fromY = FIELD.laneTop - 150;
    const foe = this.enemies()
      .filter((e) => e.x - FIELD.castleX <= this.arrow.arrowRange)
      .sort((a, b) => a.x - b.x)[0];
    if (!foe) return;
    this.castle.nextArrow = this.time + this.arrow.arrowEveryMs;
    const damage = this.damage(foe, this.arrow.arrowDmg);
    this.events.push({ type: 'arrow', t: this.time, target: foe.id, damage, fromX, fromY, x: foe.x, y: foe.y });
  }

  private weakestAlly(): DefenseUnit | undefined {
    return this.allies()
      .filter((a) => a.hp < a.maxHp && !(a.heal > 0 && a.atk === 0))
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  }

  private nearest(u: DefenseUnit, list: DefenseUnit[]): DefenseUnit | undefined {
    let best: DefenseUnit | undefined;
    let bd = Infinity;
    for (const o of list) {
      const d = Math.hypot(o.x - u.x, (o.y - u.y) * 1.4);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  /** Chọn mục tiêu: trả về đơn vị, hoặc null nếu quái đi đánh thành / lính không có việc. */
  private pickTarget(u: DefenseUnit): DefenseUnit | null {
    if (u.side === 'enemy') {
      const near = this.allies().filter((a) => Math.hypot(a.x - u.x, a.y - u.y) <= (a.taunt ? 230 : 150));
      const taunts = near.filter((a) => a.taunt);
      return this.nearest(u, taunts.length ? taunts : near) ?? null;
    }
    if (u.heal && u.atk === 0) return this.weakestAlly() ?? null;
    if (u.hero) {
      const limit = this.commanderLeashX();
      return this.nearest(u, this.enemies().filter((e) => e.x <= limit)) ?? null;
    }
    return this.nearest(u, this.enemies()) ?? null;
  }

  private act(u: DefenseUnit, dt: number): void {
    u.moving = false;
    if (u.impact) {
      if (this.time >= u.impact) {
        u.impact = 0;
        this.resolve(u);
      }
      return;
    }
    if (this.time < u.actionEnd) return;

    const target = this.pickTarget(u);
    let goalX: number;
    let goalY: number;
    let inRange: boolean;
    if (target) {
      const d = Math.hypot(target.x - u.x, (target.y - u.y) * 1.4);
      inRange = d <= u.range;
      // đứng lệch về phía mình của mục tiêu, cách một khoảng gần bằng tầm đánh
      const side = u.side === 'ally' ? -1 : 1;
      goalX = target.x + side * Math.min(u.range * 0.8, u.range - 8);
      goalY = target.y;
      if (Math.abs(target.x - u.x) > 2) u.facing = target.x >= u.x ? 1 : -1;
    } else if (u.side === 'enemy') {
      goalX = FIELD.gateX + u.range * 0.5;
      goalY = u.y;
      inRange = u.x <= FIELD.gateX + u.range;
      u.facing = -1;
    } else {
      // không có việc: lính đánh về điểm tập kết, lính hồi máu theo sau tuyến đầu
      // tướng thống lĩnh đứng giữa, trước hàng lính một chút
      const pureHealer = u.heal > 0 && u.atk === 0;
      const front = this.allies().filter((a) => !(a.heal > 0 && a.atk === 0)).sort((a, b) => b.x - a.x)[0];
      goalX = u.hero ? this.commanderIdleX() : pureHealer && front ? Math.max(FIELD.gateX + 60, front.x - 140) : FIELD.gateX + 150 + (u.id % 4) * 34;
      goalY = u.hero ? LANE_MID : pureHealer && front ? front.y : LANE_MID + ((u.id % 5) - 2) * 30;
      inRange = false;
    }

    if (inRange) {
      if (this.time >= u.next) {
        u.target = target ? target.id : CASTLE_TARGET;
        u.actionStart = this.time;
        u.impact = this.time + u.windupMs;
        u.actionEnd = this.time + u.actionMs;
        u.next = this.time + u.cooldownMs;
        if (u.hero) {
          u.swings++;
          u.strike = u.swings % (COMMANDER.strikeEvery + 1) === 0;
        }
      }
      return;
    }
    const dx = goalX - u.x;
    const dy = goalY - u.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      const r = Math.min(1, (u.speed * dt) / dist);
      u.x = Math.max(FIELD.gateX - 20, Math.min(FIELD.width - 10, u.x + dx * r));
      u.y = Math.max(FIELD.laneTop, Math.min(FIELD.laneBottom, u.y + dy * r));
      u.moving = true;
      if (Math.abs(dx) > 1.5) u.facing = dx >= 0 ? 1 : -1;
    }
  }

  private resolve(u: DefenseUnit): void {
    if (u.side === 'enemy' && u.target === CASTLE_TARGET) {
      let raw = u.atk;
      if (u.weakenUntil > this.time) raw *= WEAKEN_ATK_MULT;
      const dmg = Math.min(this.castle.hp, Math.max(1, Math.round((raw * 100) / (100 + this.castle.def))));
      this.castle.hp -= dmg;
      this.castle.hurtAt = this.time;
      this.events.push({ type: 'castle', t: this.time, attacker: u.id, damage: dmg, hp: this.castle.hp });
      return;
    }
    const tgt = this.unit(u.target);
    if (!tgt || !tgt.alive) return;
    if (u.heal && u.atk === 0) {
      const amount = Math.min(tgt.maxHp - tgt.hp, u.heal);
      tgt.hp += amount;
      this.events.push({ type: 'heal', t: this.time, unit: u.id, target: tgt.id, amount, fromX: u.x, fromY: u.y, x: tgt.x, y: tgt.y });
      return;
    }
    if (u.heal > 0 && u.atk > 0) {
      // Tiên Nữ Quảng Hàn: vừa tấn công tầm xa vừa hồi máu nhẹ cho đồng minh yếu nhất
      const ally = this.weakestAlly();
      if (ally) {
        const amount = Math.min(ally.maxHp - ally.hp, u.heal);
        ally.hp += amount;
        if (amount > 0) {
          this.events.push({ type: 'heal', t: this.time, unit: u.id, target: ally.id, amount, fromX: u.x, fromY: u.y, x: ally.x, y: ally.y });
        }
      }
    }
    let raw = u.atk;
    if (u.side === 'enemy' && u.weakenUntil > this.time) raw *= WEAKEN_ATK_MULT;
    if (this.inAura(u)) raw *= 1 + COMMANDER.auraAtk;
    const strike = !!u.hero && u.strike;
    if (strike) raw *= COMMANDER.strikeMult;
    const radius = strike ? COMMANDER.strikeRadius : u.aoeRadius;
    const victims = radius
      ? this.units.filter((o) => o.alive && o.side === tgt.side && Math.hypot(o.x - tgt.x, o.y - tgt.y) <= radius)
      : [tgt];
    let total = 0;
    const hits: { x: number; y: number }[] = [];
    for (const v of victims) {
      total += this.damage(v, raw);
      hits.push({ x: v.x, y: v.y });
      if (u.weakenMs && v.side === 'enemy') v.weakenUntil = this.time + u.weakenMs;
    }
    this.events.push({ type: 'hit', t: this.time, attacker: u.id, target: tgt.id, damage: total, fromX: u.x, fromY: u.y, x: tgt.x, y: tgt.y, kind: u.kind, hits, ...(strike ? { strike: true } : {}) });
  }

  /** Trừ máu theo phòng thủ của mục tiêu, gục thì phát sự kiện. Trả về sát thương thật. */
  private damage(v: DefenseUnit, raw: number): number {
    const dmg = Math.min(v.hp, Math.max(1, Math.round((raw * 100) / (100 + v.def))));
    v.hp -= dmg;
    v.hurtAt = this.time;
    if (v.hp <= 0) {
      v.alive = false;
      v.deadAt = this.time;
      v.impact = 0;
      if (v.side === 'enemy') this.defeated++;
      this.events.push({ type: 'death', t: this.time, unit: v.id, side: v.side, x: v.x, y: v.y });
      if (v.hero) {
        v.reviveAt = this.time + COMMANDER.reviveMs;
        this.events.push({ type: 'commander', t: this.time, unit: v.id, state: 'down', x: v.x, y: v.y });
      }
    }
    return dmg;
  }

  private finish(outcome: DefenseResult['outcome']): void {
    this.ended = true;
    this.spawnQueue = [];
    this.result = {
      outcome,
      stage: this.stage,
      totalWaves: this.totalWaves,
      wavesCleared: this.waveCleared,
      time: this.time,
      castleHp: Math.max(0, this.castle.hp),
      castleMaxHp: this.castle.maxHp,
      summoned: this.summoned,
      defeated: this.defeated,
    };
    this.events.push({ type: 'end', t: this.time, result: this.result });
  }
}
