import { ALLY_KIT, type AllyKitSkill, type AllyKitSlot } from '../config/allyKit';
import { getDef } from '../config/buildings';
import { MAP_TILES } from '../config/constants';
import type { EnemyType } from '../config/defense';
import { durability } from '../config/evolution';
import { HEROES, hasSkill, heroStats, type HeroId } from '../config/heroes';
import {
  RAID_AUTO_SKILL_GAP_MS,
  RAID_FIRST_WAVE_MS,
  RAID_GUARD_IDLE_MS,
  RAID_GUARD_RADIUS,
  RAID_HERO_AGGRO,
  RAID_HERO_MULT,
  RAID_PATH_COST,
  RAID_REVIVE_MS,
  RAID_SPAWN_GAP_MS,
  RAID_WAVE_GAP_MS,
  RAID_WAVE_MAX_MS,
  RAID_WAVES,
  raidEnemyStats,
  raidStage,
  raidTeamLevel,
  raidWaveEnemies,
  toTiles,
  townhallArrow,
  type RaidEnemyStats,
} from '../config/villageRaid';
import type { BuildingTypeId } from '../core/types';

/**
 * Mô phỏng trận Tập kích làng, không dính tới Phaser để kiểm thử được.
 * Toạ độ tính bằng ô của lưới làng (số thực, tâm ô (i, j) là (i + 0.5, j + 0.5)). Thời gian tính bằng ms.
 */

export interface RaidBuildingInput {
  id: string;
  type: BuildingTypeId;
  x: number;
  y: number;
  level: number;
}

export interface RaidHeroInput {
  heroId: HeroId;
  level: number;
}

export interface RaidConfig {
  buildings: readonly RaidBuildingInput[];
  heroes: readonly RaidHeroInput[];
  /** Tướng tự ra chiêu khi có quái trong tầm (mặc định bật). */
  autoSkill?: boolean;
  seed?: number;
  mapSize?: number;
}

export type RaidEvent =
  | { kind: 'wave'; wave: number; total: number }
  | { kind: 'spawn'; uid: number; type: EnemyType }
  | { kind: 'heroAttack'; hero: number; uid: number; dmg: number }
  | { kind: 'enemyAttack'; uid: number; hero?: number; building?: string; dmg: number; ranged: boolean }
  | { kind: 'skillCast'; hero: number; slot: AllyKitSlot; skillId: string }
  | {
      kind: 'skillImpact';
      hero: number;
      slot: AllyKitSlot;
      skillId: string;
      shape: AllyKitSkill['shape'];
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      reach: number;
      width: number;
      radius: number;
      hits: number[];
    }
  | { kind: 'arrow'; uid: number; dmg: number }
  | { kind: 'enemyDie'; uid: number; x: number; y: number }
  | { kind: 'buildingHit'; id: string }
  | { kind: 'buildingDown'; id: string }
  | { kind: 'heroDown'; hero: number }
  | { kind: 'heroRevive'; hero: number }
  | { kind: 'heal'; hero: number; amount: number }
  | { kind: 'noTarget'; hero: number }
  | { kind: 'end'; victory: boolean };

interface RBuilding {
  idx: number;
  id: string;
  type: BuildingTypeId;
  x: number;
  y: number;
  size: number;
  level: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  isWall: boolean;
}

interface Status {
  burnUntil: number;
  burnDps: number;
  slowUntil: number;
  stunUntil: number;
  wetUntil: number;
}

interface REnemy extends Status {
  uid: number;
  type: EnemyType;
  s: RaidEnemyStats;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  path: { x: number; y: number }[];
  pathIdx: number;
  target: RBuilding | null;
  heroTarget: RHero | null;
  /** Công trình chắn đường đang bị đánh (tường hoặc nhà khác). */
  blocker: RBuilding | null;
  repathAt: number;
  nextAttackAt: number;
  windupUntil: number;
  windupHits: { hero?: RHero; building?: RBuilding } | null;
  moving: boolean;
  facing: 1 | -1;
}

interface RCast {
  skill: AllyKitSkill;
  tx: number;
  ty: number;
  dirX: number;
  dirY: number;
  targetUid: number;
  impactAt: number;
  endAt: number;
  applied: boolean;
}

interface RHero extends Status {
  idx: number;
  heroId: HeroId;
  level: number;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  range: number;
  speed: number;
  attackInterval: number;
  kit: AllyKitSkill[];
  readyAt: Map<AllyKitSlot, number>;
  lastSkillAt: number;
  x: number;
  y: number;
  alive: boolean;
  reviveAt: number;
  anchorX: number;
  anchorY: number;
  moveTo: { x: number; y: number } | null;
  path: { x: number; y: number }[];
  pathIdx: number;
  repathAt: number;
  nextAttackAt: number;
  attackUntil: number;
  casting: RCast | null;
  queued: AllyKitSlot | null;
  moving: boolean;
  facing: 1 | -1;
  focusUid: number;
  /** Đang gác chỗ người chơi chỉ định. Không gác thì tướng tự đi đánh quái gần nhất trong làng. */
  guarding: boolean;
  /** Lúc tướng gác bắt đầu rảnh (không có quái trong vùng gác). */
  idleSince: number;
}

export interface RaidHeroView {
  idx: number;
  heroId: HeroId;
  level: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  reviveInMs: number;
  moving: boolean;
  attacking: boolean;
  castingSlot: AllyKitSlot | null;
  facing: 1 | -1;
  stunned: boolean;
}

export interface RaidEnemyView {
  uid: number;
  type: EnemyType;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  moving: boolean;
  attacking: boolean;
  facing: 1 | -1;
  stunned: boolean;
  burning: boolean;
  slowed: boolean;
}

export interface RaidSkillView {
  slot: AllyKitSlot;
  skillId: string;
  name: string;
  icon: string;
  unlocked: boolean;
  unlockLevel: number;
  cooldownMs: number;
  readyInMs: number;
  queued: boolean;
}

export interface RaidResult {
  victory: boolean;
  wavesCleared: number;
  kills: number;
  buildingsLost: number;
  timeMs: number;
}

const STEP_MS = 50;
const ENEMY_RADIUS = 0.32;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Khoảng cách từ điểm tới hình chữ nhật [x0, x1] × [y0, y1]. */
function distToRect(px: number, py: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.max(x0 - px, 0, px - x1);
  const dy = Math.max(y0 - py, 0, py - y1);
  return Math.hypot(dx, dy);
}

/** Đống nhị phân nhỏ cho tìm đường. */
class MinHeap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    const k = this.k;
    const v = this.v;
    k.push(key);
    v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop(): number {
    const k = this.k;
    const v = this.v;
    const top = v[0];
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
}

export class VillageRaidSim {
  readonly n: number;
  readonly teamLevel: number;
  readonly stage: number;
  readonly townhallLevel: number;
  time = 0;
  wave = 0;
  ended = false;
  victory = false;
  kills = 0;
  autoSkill: boolean;

  private buildings: RBuilding[] = [];
  private occ: Int16Array;
  private enemies: REnemy[] = [];
  private heroes: RHero[] = [];
  private events: RaidEvent[] = [];
  private rng: () => number;
  private uidSeq = 1;
  private spawnQueue: { t: number; type: EnemyType; x: number; y: number }[] = [];
  private nextWaveAt = RAID_FIRST_WAVE_MS;
  private wavesCleared = 0;
  private nextArrowAt = 0;
  private townhall: RBuilding | null = null;
  private bbox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private carry = 0;

  constructor(cfg: RaidConfig) {
    this.n = cfg.mapSize ?? MAP_TILES;
    this.rng = mulberry32(cfg.seed ?? 12345);
    this.autoSkill = cfg.autoSkill ?? true;
    this.occ = new Int16Array(this.n * this.n).fill(-1);
    for (const b of cfg.buildings) {
      const def = getDef(b.type);
      if (b.level < 1) continue;
      const hp = durability(def.baseDurability, b.level);
      const rb: RBuilding = {
        idx: this.buildings.length,
        id: b.id,
        type: b.type,
        x: b.x,
        y: b.y,
        size: def.size,
        level: b.level,
        hp,
        maxHp: hp,
        alive: true,
        isWall: b.type === 'wall',
      };
      this.buildings.push(rb);
      for (let i = 0; i < rb.size; i++)
        for (let j = 0; j < rb.size; j++) {
          const gx = rb.x + i;
          const gy = rb.y + j;
          if (gx >= 0 && gy >= 0 && gx < this.n && gy < this.n) this.occ[gy * this.n + gx] = rb.idx;
        }
      if (b.type === 'townhall' && (!this.townhall || rb.level > this.townhall.level)) this.townhall = rb;
    }
    this.townhallLevel = this.townhall?.level ?? 1;
    const live = this.buildings;
    if (live.length) {
      this.bbox = {
        x0: Math.min(...live.map((b) => b.x)),
        y0: Math.min(...live.map((b) => b.y)),
        x1: Math.max(...live.map((b) => b.x + b.size)),
        y1: Math.max(...live.map((b) => b.y + b.size)),
      };
    } else {
      const c = this.n / 2;
      this.bbox = { x0: c - 3, y0: c - 3, x1: c + 3, y1: c + 3 };
    }
    this.teamLevel = raidTeamLevel(cfg.heroes.map((h) => h.level));
    this.stage = raidStage(this.teamLevel, this.townhallLevel, cfg.heroes.length);

    const home = this.homePoint();
    cfg.heroes.forEach((h, i) => {
      const st = heroStats(h.heroId, h.level);
      const ang = (i / Math.max(1, cfg.heroes.length)) * Math.PI * 2;
      const p = this.freeNear(home.x + Math.cos(ang) * 1.2, home.y + Math.sin(ang) * 1.2);
      this.heroes.push({
        idx: i,
        heroId: h.heroId,
        level: h.level,
        maxHp: Math.round(st.hp * RAID_HERO_MULT.hp),
        hp: Math.round(st.hp * RAID_HERO_MULT.hp),
        atk: Math.round(st.atk * RAID_HERO_MULT.atk),
        def: st.def,
        range: Math.max(1.1, toTiles(st.range)),
        speed: (st.moveSpeed * 0.9) / 70,
        attackInterval: st.attackInterval,
        kit: ALLY_KIT[h.heroId].filter((s) => hasSkill(h.heroId, h.level, s.skillId)).sort((a, b) => b.slot - a.slot),
        readyAt: new Map(),
        lastSkillAt: -1e9,
        x: p.x,
        y: p.y,
        alive: true,
        reviveAt: 0,
        anchorX: p.x,
        anchorY: p.y,
        moveTo: null,
        path: [],
        pathIdx: 0,
        repathAt: 0,
        nextAttackAt: 0,
        attackUntil: 0,
        casting: null,
        queued: null,
        moving: false,
        facing: 1,
        focusUid: 0,
        guarding: false,
        idleSince: 0,
        burnUntil: 0,
        burnDps: 0,
        slowUntil: 0,
        stunUntil: 0,
        wetUntil: 0,
      });
    });
  }

  // ---------- Điều khiển ----------

  /** Ra lệnh cho tướng đi tới ô (gx, gy) rồi gác ở đó. */
  moveHero(idx: number, gx: number, gy: number): boolean {
    const h = this.heroes[idx];
    if (!h || !h.alive || this.ended) return false;
    const p = this.freeNear(gx, gy, true);
    h.moveTo = p;
    h.queued = null;
    h.path = this.route(h.x, h.y, p.x, p.y);
    h.pathIdx = 0;
    h.repathAt = this.time + 1500;
    return true;
  }

  /** Ra chiêu `slot` của tướng `idx`. Tướng tự chạy tới quái gần nhất trong làng nếu chưa trong tầm. */
  castSkill(idx: number, slot: AllyKitSlot): 'ok' | 'cooldown' | 'locked' | 'down' | 'noTarget' {
    const h = this.heroes[idx];
    if (!h || this.ended) return 'down';
    if (!h.alive) return 'down';
    const sk = h.kit.find((s) => s.slot === slot);
    if (!sk) return 'locked';
    if ((h.readyAt.get(slot) ?? 0) > this.time) return 'cooldown';
    if (!this.nearestEnemy(h.x, h.y, Infinity)) return 'noTarget';
    h.queued = slot;
    h.moveTo = null;
    return 'ok';
  }

  setAutoSkill(on: boolean) {
    this.autoSkill = on;
  }

  /** Bỏ cuộc: trận kết thúc, tính thua. */
  abort() {
    if (this.ended) return;
    this.finish(false);
  }

  consumeEvents(): RaidEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---------- Đọc trạng thái ----------

  get heroCount() {
    return this.heroes.length;
  }

  heroViews(): RaidHeroView[] {
    return this.heroes.map((h) => ({
      idx: h.idx,
      heroId: h.heroId,
      level: h.level,
      x: h.x,
      y: h.y,
      hp: h.hp,
      maxHp: h.maxHp,
      alive: h.alive,
      reviveInMs: h.alive ? 0 : Math.max(0, h.reviveAt - this.time),
      moving: h.moving,
      attacking: h.attackUntil > this.time,
      castingSlot: h.casting ? h.casting.skill.slot : null,
      facing: h.facing,
      stunned: h.stunUntil > this.time,
    }));
  }

  enemyViews(): RaidEnemyView[] {
    return this.enemies.map((e) => ({
      uid: e.uid,
      type: e.type,
      name: e.s.name,
      x: e.x,
      y: e.y,
      hp: e.hp,
      maxHp: e.maxHp,
      alive: e.alive,
      moving: e.moving,
      attacking: e.windupUntil > this.time,
      facing: e.facing,
      stunned: e.stunUntil > this.time,
      burning: e.burnUntil > this.time,
      slowed: e.slowUntil > this.time,
    }));
  }

  buildingViews(): { id: string; type: BuildingTypeId; hp: number; maxHp: number; alive: boolean }[] {
    return this.buildings.map((b) => ({ id: b.id, type: b.type, hp: b.hp, maxHp: b.maxHp, alive: b.alive }));
  }

  townhallHp(): { hp: number; maxHp: number } {
    return this.townhall ? { hp: this.townhall.hp, maxHp: this.townhall.maxHp } : { hp: 0, maxHp: 1 };
  }

  skillViews(idx: number): RaidSkillView[] {
    const h = this.heroes[idx];
    if (!h) return [];
    return ALLY_KIT[h.heroId].map((s) => {
      const def = HEROES[h.heroId].skills.find((k) => k.id === s.skillId);
      const unlocked = h.kit.some((k) => k.slot === s.slot);
      return {
        slot: s.slot,
        skillId: s.skillId,
        name: def?.name ?? s.skillId,
        icon: def?.icon ?? '',
        unlocked,
        unlockLevel: def?.unlockLevel ?? 1,
        cooldownMs: s.cooldownMs,
        readyInMs: Math.max(0, (h.readyAt.get(s.slot) ?? 0) - this.time),
        queued: h.queued === s.slot,
      };
    });
  }

  aliveEnemies(): number {
    let c = 0;
    for (const e of this.enemies) if (e.alive) c++;
    return c;
  }

  result(): RaidResult {
    return {
      victory: this.victory,
      wavesCleared: this.wavesCleared,
      kills: this.kills,
      buildingsLost: this.buildings.filter((b) => !b.alive).length,
      timeMs: this.time,
    };
  }

  // ---------- Vòng mô phỏng ----------

  /** Chạy thêm `dtMs` ms (chia bước cố định). */
  advance(dtMs: number) {
    if (this.ended) return;
    this.carry += Math.min(dtMs, 250);
    while (this.carry >= STEP_MS && !this.ended) {
      this.carry -= STEP_MS;
      this.step(STEP_MS);
    }
  }

  /** Chạy tới khi xong trận hoặc hết `maxMs` (dùng cho kiểm thử). */
  run(maxMs = 10 * 60_000): RaidResult {
    while (!this.ended && this.time < maxMs) this.step(STEP_MS);
    if (!this.ended) this.finish(false);
    return this.result();
  }

  private step(dt: number) {
    this.time += dt;
    this.waves();
    this.townhallShoot();
    for (const h of this.heroes) this.stepHero(h, dt);
    for (const e of this.enemies) if (e.alive) this.stepEnemy(e, dt);
    this.separate();
    this.checkEnd();
  }

  private waves() {
    if (this.wave < RAID_WAVES && this.time >= this.nextWaveAt) {
      this.wave++;
      this.nextWaveAt = this.time + RAID_WAVE_MAX_MS;
      this.events.push({ kind: 'wave', wave: this.wave, total: RAID_WAVES });
      const list = raidWaveEnemies(this.stage, this.wave, this.heroes.length);
      const side = Math.floor(this.rng() * 4);
      list.forEach((type, i) => {
        const p = this.spawnPoint(side);
        this.spawnQueue.push({ t: this.time + i * RAID_SPAWN_GAP_MS, type, x: p.x, y: p.y });
      });
    }
    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.time) {
      const q = this.spawnQueue.shift()!;
      this.spawnEnemy(q.type, q.x, q.y);
    }
    if (this.wave > 0 && !this.spawnQueue.length && this.aliveEnemies() === 0) {
      if (this.wavesCleared < this.wave) this.wavesCleared = this.wave;
      if (this.wave < RAID_WAVES) this.nextWaveAt = Math.min(this.nextWaveAt, this.time + RAID_WAVE_GAP_MS);
    }
  }

  private checkEnd() {
    if (this.ended) return;
    if (this.townhall && !this.townhall.alive) return this.finish(false);
    if (!this.buildings.some((b) => b.alive && !b.isWall)) return this.finish(false);
    if (this.wave >= RAID_WAVES && !this.spawnQueue.length && this.aliveEnemies() === 0) {
      this.wavesCleared = RAID_WAVES;
      this.finish(true);
    }
  }

  private finish(victory: boolean) {
    this.ended = true;
    this.victory = victory;
    this.events.push({ kind: 'end', victory });
  }

  // ---------- Quái ----------

  private spawnPoint(side: number): { x: number; y: number } {
    const m = 6;
    const x0 = Math.max(0.6, this.bbox.x0 - m);
    const y0 = Math.max(0.6, this.bbox.y0 - m);
    const x1 = Math.min(this.n - 0.6, this.bbox.x1 + m);
    const y1 = Math.min(this.n - 0.6, this.bbox.y1 + m);
    for (let tries = 0; tries < 20; tries++) {
      const s = tries < 12 ? side : Math.floor(this.rng() * 4);
      const t = 0.2 + this.rng() * 0.6;
      const p =
        s === 0
          ? { x: x0 + (x1 - x0) * t, y: y0 }
          : s === 1
            ? { x: x1, y: y0 + (y1 - y0) * t }
            : s === 2
              ? { x: x0 + (x1 - x0) * t, y: y1 }
              : { x: x0, y: y0 + (y1 - y0) * t };
      if (this.occAt(p.x, p.y) < 0) return p;
    }
    return this.freeNear(x0, y0);
  }

  private spawnEnemy(type: EnemyType, x: number, y: number) {
    const s = raidEnemyStats(type, this.teamLevel, this.townhallLevel, this.heroes.length);
    const e: REnemy = {
      uid: this.uidSeq++,
      type,
      s,
      x,
      y,
      hp: s.hp,
      maxHp: s.hp,
      alive: true,
      path: [],
      pathIdx: 0,
      target: null,
      heroTarget: null,
      blocker: null,
      repathAt: 0,
      nextAttackAt: this.time + 300,
      windupUntil: 0,
      windupHits: null,
      moving: false,
      facing: 1,
      burnUntil: 0,
      burnDps: 0,
      slowUntil: 0,
      stunUntil: 0,
      wetUntil: 0,
    };
    this.enemies.push(e);
    this.events.push({ kind: 'spawn', uid: e.uid, type });
  }

  private stepEnemy(e: REnemy, dt: number) {
    this.tickStatus(e, dt, (dmg) => this.damageEnemy(e, dmg));
    if (!e.alive) return;
    e.moving = false;
    if (e.stunUntil > this.time) {
      e.windupUntil = 0;
      e.windupHits = null;
      return;
    }
    // Đang vung đòn: chờ ra đòn.
    if (e.windupUntil > 0) {
      if (this.time >= e.windupUntil) this.enemyStrike(e);
      return;
    }

    // Quay sang đánh tướng đứng gần.
    if (e.heroTarget && (!e.heroTarget.alive || this.dist(e, e.heroTarget) > RAID_HERO_AGGRO * 1.8)) e.heroTarget = null;
    if (!e.heroTarget) {
      let best: RHero | null = null;
      let bd = RAID_HERO_AGGRO;
      for (const h of this.heroes) {
        if (!h.alive) continue;
        const d = this.dist(e, h);
        if (d < bd) {
          bd = d;
          best = h;
        }
      }
      if (best) {
        e.heroTarget = best;
        e.blocker = null;
      }
    }
    if (e.heroTarget) {
      const h = e.heroTarget;
      const d = this.dist(e, h);
      if (d <= e.s.range + 0.15) return this.tryEnemyAttack(e, { hero: h });
      this.moveToward(e, h.x, h.y, this.enemySpeed(e) * (dt / 1000), true);
      return;
    }

    if (e.target && !e.target.alive) {
      e.target = null;
      e.path = [];
    }
    if (e.blocker && !e.blocker.alive) {
      e.blocker = null;
      e.repathAt = 0;
    }
    if (!e.target) {
      e.target = this.pickTarget(e);
      e.repathAt = 0;
      if (!e.target) return;
    }
    const t = e.target;
    if (distToRect(e.x, e.y, t.x, t.y, t.x + t.size, t.y + t.size) <= e.s.range + 0.1) {
      e.blocker = null;
      return this.tryEnemyAttack(e, { building: t });
    }
    if (e.blocker) {
      const b = e.blocker;
      if (distToRect(e.x, e.y, b.x, b.y, b.x + b.size, b.y + b.size) <= Math.max(e.s.range, 1) + 0.1) return this.tryEnemyAttack(e, { building: b });
      e.blocker = null;
    }
    if (this.time >= e.repathAt || e.pathIdx >= e.path.length) {
      e.path = this.enemyRoute(e, t);
      e.pathIdx = 0;
      e.repathAt = this.time + 2500;
    }
    const wp = e.path[e.pathIdx];
    if (!wp) {
      this.moveToward(e, t.x + t.size / 2, t.y + t.size / 2, this.enemySpeed(e) * (dt / 1000), false);
      return;
    }
    const oi = this.occAt(wp.x, wp.y);
    if (oi >= 0 && this.buildings[oi].alive && this.buildings[oi] !== t) {
      e.blocker = this.buildings[oi];
      const b = e.blocker;
      if (distToRect(e.x, e.y, b.x, b.y, b.x + b.size, b.y + b.size) <= Math.max(e.s.range, 1) + 0.1) return this.tryEnemyAttack(e, { building: b });
    }
    if (this.moveToward(e, wp.x, wp.y, this.enemySpeed(e) * (dt / 1000), false)) e.pathIdx++;
  }

  private enemySpeed(e: REnemy) {
    return e.s.speed * (e.slowUntil > this.time ? 0.55 : 1);
  }

  private pickTarget(e: REnemy): RBuilding | null {
    let best: RBuilding | null = null;
    let bd = Infinity;
    for (const b of this.buildings) {
      if (!b.alive || b.isWall) continue;
      const d = distToRect(e.x, e.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  private tryEnemyAttack(e: REnemy, hit: { hero?: RHero; building?: RBuilding }) {
    const tx = hit.hero ? hit.hero.x : hit.building!.x + hit.building!.size / 2;
    const ty = hit.hero ? hit.hero.y : hit.building!.y + hit.building!.size / 2;
    this.face(e, tx - e.x, ty - e.y);
    if (this.time < e.nextAttackAt) return;
    e.windupUntil = this.time + e.s.windupMs;
    e.windupHits = hit;
    e.nextAttackAt = this.time + e.s.cooldownMs;
  }

  private enemyStrike(e: REnemy) {
    const hit = e.windupHits;
    e.windupUntil = 0;
    e.windupHits = null;
    if (!hit) return;
    const ranged = e.s.range > 2;
    if (hit.hero) {
      const h = hit.hero;
      if (!h.alive || this.dist(e, h) > e.s.range + 0.8) return;
      const targets = e.s.aoe > 0 ? this.heroes.filter((o) => o.alive && this.dist(o, h) <= e.s.aoe) : [h];
      for (const o of targets) {
        const dmg = Math.max(1, Math.round((e.s.atk * 100) / (100 + o.def)));
        this.damageHero(o, dmg);
        if (e.s.stunMs) o.stunUntil = Math.max(o.stunUntil, this.time + e.s.stunMs);
        if (e.s.burnMs) {
          o.burnUntil = this.time + e.s.burnMs;
          o.burnDps = e.s.atk * 0.12;
        }
        this.events.push({ kind: 'enemyAttack', uid: e.uid, hero: o.idx, dmg, ranged });
      }
      return;
    }
    const b = hit.building!;
    if (!b.alive) return;
    const dmg = Math.max(1, e.s.siegeAtk);
    this.events.push({ kind: 'enemyAttack', uid: e.uid, building: b.id, dmg, ranged });
    this.damageBuilding(b, dmg);
  }

  private damageBuilding(b: RBuilding, dmg: number) {
    if (!b.alive) return;
    b.hp = Math.max(0, b.hp - dmg);
    this.events.push({ kind: 'buildingHit', id: b.id });
    if (b.hp <= 0) {
      b.alive = false;
      for (let i = 0; i < b.size; i++)
        for (let j = 0; j < b.size; j++) {
          const gx = b.x + i;
          const gy = b.y + j;
          if (gx >= 0 && gy >= 0 && gx < this.n && gy < this.n && this.occ[gy * this.n + gx] === b.idx) this.occ[gy * this.n + gx] = -1;
        }
      this.events.push({ kind: 'buildingDown', id: b.id });
      for (const e of this.enemies) {
        if (e.blocker === b) e.blocker = null;
        if (e.alive) e.repathAt = 0;
      }
    }
  }

  private damageEnemy(e: REnemy, dmg: number) {
    if (!e.alive) return;
    e.hp -= dmg;
    if (e.hp <= 0) {
      e.hp = 0;
      e.alive = false;
      this.kills++;
      this.events.push({ kind: 'enemyDie', uid: e.uid, x: e.x, y: e.y });
    }
  }

  private townhallShoot() {
    const th = this.townhall;
    if (!th || !th.alive || this.time < this.nextArrowAt) return;
    const a = townhallArrow(th.level);
    const cx = th.x + th.size / 2;
    const cy = th.y + th.size / 2;
    const target = this.nearestEnemy(cx, cy, a.range + th.size / 2);
    if (!target) return;
    this.nextArrowAt = this.time + a.everyMs;
    const dmg = Math.max(1, Math.round((a.dmg * 100) / (100 + target.s.def)));
    this.events.push({ kind: 'arrow', uid: target.uid, dmg });
    this.damageEnemy(target, dmg);
  }

  // ---------- Tướng ----------

  private homePoint(): { x: number; y: number } {
    const th = this.townhall;
    if (!th) return { x: this.n / 2, y: this.n / 2 };
    return { x: th.x + th.size + 0.9, y: th.y + th.size + 0.9 };
  }

  private stepHero(h: RHero, dt: number) {
    h.moving = false;
    if (!h.alive) {
      if (this.time >= h.reviveAt && this.townhall?.alive !== false) {
        const p = this.freeNear(this.homePoint().x, this.homePoint().y);
        h.alive = true;
        h.hp = h.maxHp;
        h.x = p.x;
        h.y = p.y;
        h.anchorX = p.x;
        h.anchorY = p.y;
        h.moveTo = null;
        h.casting = null;
        h.queued = null;
        h.guarding = false;
        h.burnUntil = h.slowUntil = h.stunUntil = h.wetUntil = 0;
        this.events.push({ kind: 'heroRevive', hero: h.idx });
      }
      return;
    }
    this.tickStatus(h, dt, (dmg) => this.damageHero(h, dmg));
    if (!h.alive) return;

    if (h.casting) {
      const c = h.casting;
      if (!c.applied && this.time >= c.impactAt) this.applySkill(h, c);
      if (this.time >= c.endAt) h.casting = null;
      return;
    }
    if (h.stunUntil > this.time) return;

    const stepLen = h.speed * (h.slowUntil > this.time ? 0.55 : 1) * (dt / 1000);

    // Lệnh di chuyển của người chơi được làm trước.
    if (h.moveTo) {
      if (this.followPath(h, h.moveTo.x, h.moveTo.y, stepLen)) {
        h.anchorX = h.moveTo.x;
        h.anchorY = h.moveTo.y;
        h.moveTo = null;
        h.guarding = true;
        h.idleSince = this.time;
      }
      return;
    }

    // Chiêu người chơi bấm.
    if (h.queued != null) {
      const sk = h.kit.find((s) => s.slot === h.queued);
      const target = this.nearestEnemy(h.x, h.y, Infinity);
      if (!sk || !target || (h.readyAt.get(sk.slot) ?? 0) > this.time) {
        if (!target) this.events.push({ kind: 'noTarget', hero: h.idx });
        h.queued = null;
      } else if (this.dist(h, target) <= toTiles(sk.range) + 0.2) {
        h.queued = null;
        this.startCast(h, sk, target);
        return;
      } else {
        this.chase(h, target, stepLen);
        return;
      }
    }

    // Tự ra chiêu.
    if (this.autoSkill && this.time - h.lastSkillAt >= RAID_AUTO_SKILL_GAP_MS) {
      for (const sk of h.kit) {
        if ((h.readyAt.get(sk.slot) ?? 0) > this.time) continue;
        const target = this.nearestEnemy(h.x, h.y, toTiles(sk.range) + 0.2);
        if (!target) continue;
        if (h.guarding && this.dist(target, { x: h.anchorX, y: h.anchorY }) > RAID_GUARD_RADIUS + 2) continue;
        this.startCast(h, sk, target);
        return;
      }
    }

    // Đánh thường: quái trong vùng gác, hoặc quái gần nhất trong làng khi không gác.
    let foe: REnemy | null = null;
    let fd = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const da = Math.hypot(e.x - h.anchorX, e.y - h.anchorY);
      if (h.guarding && da > RAID_GUARD_RADIUS) continue;
      const d = this.dist(h, e) - (e.uid === h.focusUid ? 0.6 : 0);
      if (d < fd) {
        fd = d;
        foe = e;
      }
    }
    if (foe) {
      h.idleSince = this.time;
      h.focusUid = foe.uid;
      if (this.dist(h, foe) <= h.range + ENEMY_RADIUS) {
        this.face(h, foe.x - h.x, foe.y - h.y);
        if (this.time >= h.nextAttackAt) {
          h.nextAttackAt = this.time + h.attackInterval;
          h.attackUntil = this.time + Math.min(450, h.attackInterval * 0.6);
          const dmg = Math.max(1, Math.round((h.atk * 100) / (100 + foe.s.def)));
          this.events.push({ kind: 'heroAttack', hero: h.idx, uid: foe.uid, dmg });
          this.damageEnemy(foe, dmg);
        }
      } else this.chase(h, foe, stepLen);
      return;
    }
    // Gác mà rảnh quá lâu trong khi làng còn quái: thôi gác, tự đi đánh.
    if (h.guarding && this.time - h.idleSince > RAID_GUARD_IDLE_MS && this.aliveEnemies() > 0) h.guarding = false;
    // Không có việc: về chỗ gác.
    if (Math.hypot(h.x - h.anchorX, h.y - h.anchorY) > 0.4) this.followPath(h, h.anchorX, h.anchorY, stepLen);
  }

  private chase(h: RHero, e: REnemy, stepLen: number) {
    if (this.time >= h.repathAt || !h.path.length) {
      h.path = this.route(h.x, h.y, e.x, e.y);
      h.pathIdx = 0;
      h.repathAt = this.time + 500;
    }
    this.walkPath(h, stepLen);
  }

  /** Đi theo đường tới (tx, ty); trả về true khi đã tới. */
  private followPath(h: RHero, tx: number, ty: number, stepLen: number): boolean {
    if (Math.hypot(h.x - tx, h.y - ty) <= Math.max(0.15, stepLen)) {
      h.x = tx;
      h.y = ty;
      h.path = [];
      return true;
    }
    if (this.time >= h.repathAt || !h.path.length || h.pathIdx >= h.path.length) {
      h.path = this.route(h.x, h.y, tx, ty);
      h.pathIdx = 0;
      h.repathAt = this.time + 1500;
    }
    this.walkPath(h, stepLen);
    return false;
  }

  private walkPath(h: RHero, stepLen: number) {
    const wp = h.path[h.pathIdx];
    if (!wp) return;
    if (this.moveToward(h, wp.x, wp.y, stepLen, false)) h.pathIdx++;
  }

  private startCast(h: RHero, sk: AllyKitSkill, target: REnemy) {
    let dx = target.x - h.x;
    let dy = target.y - h.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    if (sk.dash) {
      const move = Math.min(toTiles(sk.dash), Math.max(0, len - 0.9));
      const nx = h.x + dx * move;
      const ny = h.y + dy * move;
      if (move > 0 && this.inMap(nx, ny) && this.heroBlocked(nx, ny) === false) {
        h.x = nx;
        h.y = ny;
      }
    }
    this.face(h, dx, dy);
    h.readyAt.set(sk.slot, this.time + sk.cooldownMs);
    h.lastSkillAt = this.time;
    h.casting = {
      skill: sk,
      tx: target.x,
      ty: target.y,
      dirX: dx,
      dirY: dy,
      targetUid: target.uid,
      impactAt: this.time + sk.impactMs,
      endAt: this.time + sk.castMs,
      applied: false,
    };
    this.events.push({ kind: 'skillCast', hero: h.idx, slot: sk.slot, skillId: sk.skillId });
  }

  private applySkill(h: RHero, c: RCast) {
    c.applied = true;
    const sk = c.skill;
    const alive = this.enemies.filter((e) => e.alive);
    const target = alive.find((e) => e.uid === c.targetUid);
    const tx = target ? target.x : c.tx;
    const ty = target ? target.y : c.ty;
    let hits: REnemy[] = [];
    let cx = h.x;
    let cy = h.y;
    const reach = toTiles(sk.reach, 3);
    const width = toTiles(sk.width, 1.4);
    const radius = toTiles(sk.radius, 2);
    if (sk.shape === 'line') {
      for (const e of alive) {
        const rx = e.x - h.x;
        const ry = e.y - h.y;
        const t = rx * c.dirX + ry * c.dirY;
        const perp = Math.abs(rx * -c.dirY + ry * c.dirX);
        if (t >= -0.4 && t <= reach + ENEMY_RADIUS && perp <= width / 2 + ENEMY_RADIUS) hits.push(e);
      }
    } else if (sk.shape === 'circle') {
      if (sk.atTarget) {
        cx = tx;
        cy = ty;
      }
      hits = alive.filter((e) => Math.hypot(e.x - cx, e.y - cy) <= radius + ENEMY_RADIUS);
    } else if (sk.shape === 'field') {
      hits = alive.filter((e) => Math.hypot(e.x - h.x, e.y - h.y) <= radius + ENEMY_RADIUS);
    } else {
      // chain
      let cur: REnemy | undefined = target ?? this.nearestEnemy(h.x, h.y, toTiles(sk.range) + 1) ?? undefined;
      const max = sk.chain ?? 3;
      while (cur && hits.length < max) {
        hits.push(cur);
        const from: REnemy = cur;
        cur = undefined;
        let bd = 2.8;
        for (const e of alive) {
          if (hits.includes(e)) continue;
          const d = Math.hypot(e.x - from.x, e.y - from.y);
          if (d < bd) {
            bd = d;
            cur = e;
          }
        }
      }
    }
    hits.forEach((e, i) => {
      const decay = sk.shape === 'chain' ? Math.pow(0.85, i) : 1;
      const wet = e.wetUntil > this.time ? 1.2 : 1;
      const dmg = Math.max(1, Math.round(((h.atk * sk.mult * 100) / (100 + e.s.def)) * decay * wet));
      if (sk.burnMs) {
        e.burnUntil = this.time + sk.burnMs;
        e.burnDps = h.atk * 0.3;
      }
      if (sk.slowMs) e.slowUntil = this.time + sk.slowMs;
      if (sk.stunMs) e.stunUntil = Math.max(e.stunUntil, this.time + sk.stunMs);
      if (sk.wetMs) e.wetUntil = this.time + sk.wetMs;
      this.damageEnemy(e, dmg);
    });
    if (sk.selfHealPct) this.healHero(h, h.maxHp * sk.selfHealPct);
    if (sk.teamHealPct) for (const o of this.heroes) if (o.alive) this.healHero(o, o.maxHp * sk.teamHealPct);
    this.events.push({
      kind: 'skillImpact',
      hero: h.idx,
      slot: sk.slot,
      skillId: sk.skillId,
      shape: sk.shape,
      x: cx,
      y: cy,
      dirX: c.dirX,
      dirY: c.dirY,
      reach,
      width,
      radius,
      hits: hits.map((e) => e.uid),
    });
  }

  private healHero(h: RHero, amount: number) {
    const before = h.hp;
    h.hp = Math.min(h.maxHp, h.hp + Math.round(amount));
    if (h.hp > before) this.events.push({ kind: 'heal', hero: h.idx, amount: h.hp - before });
  }

  private damageHero(h: RHero, dmg: number) {
    if (!h.alive) return;
    h.hp -= dmg;
    if (h.hp <= 0) {
      h.hp = 0;
      h.alive = false;
      h.casting = null;
      h.queued = null;
      h.moveTo = null;
      h.reviveAt = this.time + RAID_REVIVE_MS;
      this.events.push({ kind: 'heroDown', hero: h.idx });
      for (const e of this.enemies) if (e.heroTarget === h) e.heroTarget = null;
    }
  }

  private tickStatus(u: Status, dt: number, hurt: (dmg: number) => void) {
    if (u.burnUntil > this.time && u.burnDps > 0) {
      const d = (u.burnDps * dt) / 1000;
      if (d > 0) hurt(d);
    }
  }

  // ---------- Hình học và tìm đường ----------

  private dist(a: { x: number; y: number }, b: { x: number; y: number }) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private face(u: { facing: 1 | -1 }, dx: number, dy: number) {
    const sx = dx - dy;
    if (Math.abs(sx) > 0.01) u.facing = sx > 0 ? 1 : -1;
  }

  private inMap(x: number, y: number) {
    return x >= 0.3 && y >= 0.3 && x <= this.n - 0.3 && y <= this.n - 0.3;
  }

  private occAt(x: number, y: number): number {
    const gx = Math.floor(x);
    const gy = Math.floor(y);
    if (gx < 0 || gy < 0 || gx >= this.n || gy >= this.n) return -1;
    return this.occ[gy * this.n + gx];
  }

  /** Tướng đang gác chỗ người chơi chỉ định (true) hay tự đi đánh (false). */
  isGuarding(idx: number): boolean {
    return !!this.heroes[idx]?.guarding;
  }

  /** Thôi gác, cho tướng tự đi đánh quái gần nhất. */
  releaseHero(idx: number) {
    const h = this.heroes[idx];
    if (!h) return;
    h.guarding = false;
    h.moveTo = null;
  }

  /** Tướng không đi xuyên nhà (được bước qua tường). */
  private heroBlocked(x: number, y: number): boolean {
    const i = this.occAt(x, y);
    return i >= 0 && this.buildings[i].alive && !this.buildings[i].isWall;
  }

  /** Bước tới (tx, ty) tối đa `step`; trả về true khi đã tới. */
  private moveToward(u: { x: number; y: number; moving: boolean; facing: 1 | -1 }, tx: number, ty: number, step: number, freeWalk: boolean): boolean {
    const dx = tx - u.x;
    const dy = ty - u.y;
    const d = Math.hypot(dx, dy);
    if (d <= step || d < 1e-4) {
      u.x = tx;
      u.y = ty;
      return true;
    }
    const nx = u.x + (dx / d) * step;
    const ny = u.y + (dy / d) * step;
    if (freeWalk) {
      const oi = this.occAt(nx, ny);
      if (oi >= 0 && this.buildings[oi].alive) return false;
    }
    u.x = nx;
    u.y = ny;
    u.moving = true;
    this.face(u, dx, dy);
    return false;
  }

  private nearestEnemy(x: number, y: number, within: number): REnemy | null {
    let best: REnemy | null = null;
    let bd = within;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  /** Ô trống gần (x, y) nhất, trả về toạ độ tâm ô (hoặc chính điểm đó nếu `exact` và ô trống). */
  private freeNear(x: number, y: number, exact = false): { x: number; y: number } {
    const cx = Math.min(this.n - 1, Math.max(0, Math.floor(x)));
    const cy = Math.min(this.n - 1, Math.max(0, Math.floor(y)));
    const free = (gx: number, gy: number) => {
      if (gx < 0 || gy < 0 || gx >= this.n || gy >= this.n) return false;
      const i = this.occ[gy * this.n + gx];
      return i < 0 || !this.buildings[i].alive || this.buildings[i].isWall;
    };
    if (free(cx, cy)) return exact ? { x: Math.min(this.n - 0.3, Math.max(0.3, x)), y: Math.min(this.n - 0.3, Math.max(0.3, y)) } : { x: cx + 0.5, y: cy + 0.5 };
    for (let r = 1; r < this.n; r++)
      for (let i = -r; i <= r; i++)
        for (const [gx, gy] of [
          [cx + i, cy - r],
          [cx + i, cy + r],
          [cx - r, cy + i],
          [cx + r, cy + i],
        ])
          if (free(gx, gy)) return { x: gx + 0.5, y: gy + 0.5 };
    return { x: cx + 0.5, y: cy + 0.5 };
  }

  /** Đường đi của tướng: tránh nhà, bước qua được tường. */
  private route(fx: number, fy: number, tx: number, ty: number): { x: number; y: number }[] {
    const gx = Math.min(this.n - 1, Math.max(0, Math.floor(tx)));
    const gy = Math.min(this.n - 1, Math.max(0, Math.floor(ty)));
    const cost = (x: number, y: number) => {
      const i = this.occ[y * this.n + x];
      if (i < 0 || !this.buildings[i].alive || this.buildings[i].isWall) return 1;
      return Infinity;
    };
    const p = this.astar(fx, fy, (x, y) => x === gx && y === gy, cost, gx + 0.5, gy + 0.5);
    if (!p) return [{ x: tx, y: ty }];
    if (p.length) p[p.length - 1] = { x: tx, y: ty };
    else p.push({ x: tx, y: ty });
    return p;
  }

  /** Đường đi của quái tới sát công trình mục tiêu. Tường và nhà khác đi qua được nhưng tốn công phá. */
  private enemyRoute(e: REnemy, t: RBuilding): { x: number; y: number }[] {
    const reach = Math.max(1, Math.ceil(e.s.range - 0.2));
    const goal = (x: number, y: number) => {
      const cx = x + 0.5;
      const cy = y + 0.5;
      return distToRect(cx, cy, t.x, t.y, t.x + t.size, t.y + t.size) <= reach - 0.4;
    };
    const cost = (x: number, y: number) => {
      const i = this.occ[y * this.n + x];
      if (i < 0) return RAID_PATH_COST.free;
      const b = this.buildings[i];
      if (!b.alive) return RAID_PATH_COST.free;
      if (b === t) return Infinity;
      return b.isWall ? RAID_PATH_COST.wall : RAID_PATH_COST.building;
    };
    return this.astar(e.x, e.y, goal, cost, t.x + t.size / 2, t.y + t.size / 2) ?? [];
  }

  /** A* trên lưới 8 hướng. Không cắt góc qua ô tốn kém. Trả về danh sách tâm ô (không gồm ô xuất phát). */
  private astar(
    fx: number,
    fy: number,
    isGoal: (x: number, y: number) => boolean,
    cost: (x: number, y: number) => number,
    hx: number,
    hy: number,
  ): { x: number; y: number }[] | null {
    const n = this.n;
    const sx = Math.min(n - 1, Math.max(0, Math.floor(fx)));
    const sy = Math.min(n - 1, Math.max(0, Math.floor(fy)));
    if (isGoal(sx, sy)) return [];
    const g = new Float32Array(n * n).fill(Infinity);
    const from = new Int32Array(n * n).fill(-1);
    const closed = new Uint8Array(n * n);
    const heap = new MinHeap();
    const start = sy * n + sx;
    g[start] = 0;
    heap.push(Math.hypot(sx + 0.5 - hx, sy + 0.5 - hy), start);
    let found = -1;
    let guard = 0;
    while (heap.size && guard++ < n * n * 4) {
      const cur = heap.pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      const x = cur % n;
      const y = (cur - x) / n;
      if (isGoal(x, y)) {
        found = cur;
        break;
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const c = cost(nx, ny);
          if (!Number.isFinite(c)) continue;
          if (dx && dy && (cost(x + dx, y) > 1 || cost(x, y + dy) > 1)) continue;
          const ni = ny * n + nx;
          const ng = g[cur] + c * (dx && dy ? Math.SQRT2 : 1);
          if (ng < g[ni]) {
            g[ni] = ng;
            from[ni] = cur;
            heap.push(ng + Math.hypot(nx + 0.5 - hx, ny + 0.5 - hy) * 0.5, ni);
          }
        }
    }
    if (found < 0) return null;
    const out: { x: number; y: number }[] = [];
    for (let i = found; i !== start && i >= 0; i = from[i]) {
      const x = i % n;
      out.push({ x: x + 0.5, y: (i - x) / n + 0.5 });
    }
    return out.reverse();
  }

  /** Đẩy các quái chồng lên nhau ra một chút để không dồn thành một chấm. */
  private separate() {
    const list = this.enemies.filter((e) => e.alive);
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = ENEMY_RADIUS * 1.5;
        if (d >= min) continue;
        const push = (min - d) / 2;
        const ux = d > 1e-4 ? dx / d : 1;
        const uy = d > 1e-4 ? dy / d : 0;
        for (const [u, s] of [
          [a, -1],
          [b, 1],
        ] as const) {
          const nx = u.x + ux * push * s;
          const ny = u.y + uy * push * s;
          const oi = this.occAt(nx, ny);
          if (this.inMap(nx, ny) && (oi < 0 || !this.buildings[oi].alive)) {
            u.x = nx;
            u.y = ny;
          }
        }
      }
  }
}
