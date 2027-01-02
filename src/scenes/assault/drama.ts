/**
 * Các khoảnh khắc lớn của mọi trận trên sân làng: hai hàng quân va vào nhau, người gục bị hất văng, chuỗi hạ liên tiếp,
 * Xung phong, làng vỡ, boss gục và người cuối cùng ngã xuống. Ở đây quyết định lúc nào quay chậm và máy quay lao vào đâu.
 * Máy quay chỉ lao vào một khoảnh khắc giữa trận khi nó đang tự chạy (`scene.roaming`), không giật khỏi tay người chơi.
 * Chỉ đọc trận, không sửa. Bật Giảm hiệu ứng thì không quay chậm, không lao máy, không hất xác.
 */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { willRise } from '../../battle/assault/beasts';
import { charging } from '../../battle/assault/charge';
import { fielded } from '../../battle/assault/field';
import { tilesBetween, type Pt } from '../../battle/assault/grid';
import type { RaidEvent } from '../../battle/assault/types';
import { lastWaveIn } from '../../battle/assault/waves';
import type { DefenseEvent } from '../../battle/DefenseSim';
import type { GuardFoe } from '../../battle/defense/types';
import { HitFeel } from '../../battle/HitFeel';
import { SHAKE_PX, shakeScreen } from '../../battle/screenShake';
import { crack, groundWave, impact, qty, smoke, sparks } from '../../battle/vfx/kit';
import { sfx } from '../../audio/Sfx';
import { dustOf, type GroundId } from '../../config/battlefields';
import { isBossId } from '../../config/bosses';
import { CHARGE, type FieldSide } from '../../config/field';
import type { CivId } from '../../config/civilizations';
import { COMMANDER_KIND } from '../../config/defense';
import { HEROES } from '../../config/heroes';
import type { AssaultScene } from '../AssaultScene';
import { away, Flings } from './fling';
import { seen } from './shared';
import { WarFlag } from './warFlag';

/** Hai người khác phe cách nhau chừng này (ô) là hai hàng quân đã va vào nhau. */
const CLASH_TILES = 1.7;
/** Hạ người kế tiếp trong chừng này (ms đồng hồ trận) thì chuỗi còn nối. Từ `STREAK_FROM` người trở lên mới hiện. */
const STREAK_MS = 1900;
const STREAK_FROM = 5;
/** Bụi chân của người đang chạy: cứ chừng này (ms) tung một lượt, mỗi lượt nhiều nhất chừng này cụm. */
const DUST_MS = 150;
const DUST_MAX = 8;
/** Màu Xung phong của mỗi phe. */
const WAR: Record<FieldSide, number> = { ally: 0xffa62e, enemy: 0xff4a3c };

/** Máy quay lao vào một chỗ: phóng thêm `zoom` lần cho tới `until` (ms thật). */
export interface Look extends Pt {
  zoom: number;
  until: number;
}

type Hit = Extract<DefenseEvent, { type: 'hit' }>;

export class Drama {
  readonly feel = new HitFeel(600);
  private readonly flings: Flings;
  private readonly floor: Phaser.GameObjects.Graphics;
  private flags: WarFlag[] = [];
  private look: Look | null = null;
  private streak = { n: 0, until: 0 };
  /** Đợt địch gần nhất kéo vào làng và lúc nó ra sân. Trên sân trống thì trận tự nhớ. */
  private wave = { n: 0, at: 0 };
  /** Đợt gần nhất đã có màn va nhau. */
  private met = 0;
  private dustAt = 0;
  /** Chỗ người gần nhất ngã xuống, để máy quay lao tới khi đó là người cuối. */
  private fell: Pt | null = null;
  private done = false;
  private real = 0;
  private readonly dust: number;

  constructor(
    private readonly scene: AssaultScene,
    ground: GroundId | undefined,
  ) {
    this.dust = dustOf(ground);
    this.flings = new Flings(scene.fx, this.dust);
    this.floor = scene.add.graphics().setDepth(1.5);
  }

  /** Cờ trận của các tướng có mặt: nạp trước để lúc Xung phong có ngay. */
  static preload(scene: Phaser.Scene, civs: Iterable<CivId>): void {
    for (const c of new Set(civs)) WarFlag.preload(scene, c);
  }

  /** Chỗ máy quay đang lao vào; hết giờ thì null. */
  get focus(): Look | null {
    if (this.look && this.real >= this.look.until) this.look = null;
    return this.look;
  }

  /** Trận đã phân thắng bại: máy quay được lao vào kể cả khi người chơi đang lái tướng. */
  get finale(): boolean {
    return this.done;
  }

  private get calm(): boolean {
    return this.scene.fx.reduced;
  }

  private rush(at: Pt, zoom: number, ms: number): void {
    if (!this.calm) this.look = { x: at.x, y: at.y, zoom, until: this.real + ms };
  }

  /** Khoảnh khắc giữa trận: chỉ lao máy khi máy đang tự chạy. */
  private peek(at: Pt, zoom: number, ms: number): void {
    if (this.scene.roaming) this.rush({ x: at.x, y: at.y - 50 }, zoom, ms);
  }

  /** Quay chậm. Trận đang chạy x2, x3 thì ngắn lại theo, để không làm người chơi sốt ruột. */
  private slow(sim: AssaultSim, ms: number, scale: number): void {
    if (!this.calm) this.feel.slow(ms / Math.sqrt(sim.speed), scale);
  }

  // ------------------------------------------------------------ biến cố của trận

  /** Gọi trước khi vẽ lính và quái, để giữ lại hình của người vừa gục. */
  onEvents(sim: AssaultSim, events: readonly DefenseEvent[]): void {
    events.forEach((ev, i) => {
      if (ev.type === 'hit') this.blow(ev);
      else if (ev.type === 'death') this.onDeath(sim, ev, events.slice(i + 1, i + 12));
    });
  }

  /** Đang tự tay lái tướng thì đòn nặng làm hình khựng lại một nhịp. Máy đánh thì không, kẻo trận giật cục. */
  private blow(ev: Hit): void {
    if (!this.scene.piloting || this.calm || ev.kind !== COMMANDER_KIND || !(ev.slot || ev.strike)) return;
    this.feel.stop(ev.slot ? 65 : 40);
  }

  private onDeath(sim: AssaultSim, ev: Extract<DefenseEvent, { type: 'death' }>, next: readonly DefenseEvent[]): void {
    const u = sim.unit(ev.unit);
    if (!u || u.struct || u.shiki) return;
    if (ev.side === 'enemy' && !willRise(sim, u)) this.count(sim);
    this.fell = { x: ev.x, y: ev.y };
    // Tướng và boss có dáng gục riêng, xác ướp còn đứng dậy.
    if (u.hero || u.guard || isBossId(u.beast) || willRise(sim, u) || !seen(this.scene, u.x, u.y, 200)) return;
    const hit = next.find((e): e is Hit => e.type === 'hit' && (e.target === u.id || e.hits?.some((p) => p.x === u.x && p.y === u.y)));
    const strong = !hit || hit.kind === COMMANDER_KIND;
    const from = hit ? { x: hit.fromX, y: hit.fromY } : this.nearest(sim, u, ev.side === 'ally' ? 'enemy' : 'ally');
    this.flings.toss(u, { ...away(from, u, u.facing), force: strong ? 1 : 0.6 }, sim.time, this.scene.beasts, ev.side === 'ally' ? this.scene.army : this.scene.foeArmy!);
  }

  private nearest(sim: AssaultSim, at: Pt, side: FieldSide): GuardFoe | null {
    let best: GuardFoe | null = null;
    let d = Infinity;
    for (const f of fielded(sim, side)) {
      const e = Math.hypot(f.x - at.x, (f.y - at.y) * 1.25);
      if (e < d) [best, d] = [f, e];
    }
    return best;
  }

  private count(sim: AssaultSim): void {
    const s = this.streak;
    s.n = sim.time < s.until ? s.n + 1 : 1;
    s.until = sim.time + STREAK_MS;
    if (s.n < STREAK_FROM) return;
    this.scene.hud.setStreak(s.n);
    if (s.n % 10 === 0) sfx.star(Math.min(2, s.n / 10 - 1));
  }

  onRaid(sim: AssaultSim, ev: RaidEvent): void {
    switch (ev.type) {
      case 'charge':
        return this.charge(sim, ev.side);
      case 'wave':
      case 'tideWave':
        this.wave = { n: ev.n, at: ev.t };
        return;
      case 'rout':
        return this.rout();
      case 'down':
        // Đánh làng: căn nhà cuối cùng vừa sập.
        if (sim.ended && !sim.hold) this.finish(sim, true, ev);
        return;
      case 'bossDown':
        this.slow(sim, 950, 0.25);
        if (sim.field || this.scene.roaming) this.rush({ x: ev.x, y: ev.y - 110 }, 1.3, 1500);
    }
  }

  /** Làng vỡ: hết người giữ, cả làng bốc cháy (phần lửa ở VillageView). */
  private rout(): void {
    sfx.horn();
    sfx.gong(true);
    sfx.rumble();
    shakeScreen(this.scene, SHAKE_PX.medium, 150);
    this.scene.hud.title({ small: 'Hết người giữ', big: 'Làng vỡ!', line: 'Cả làng bốc cháy. Phá nốt nhà còn lại', css: '#ffb15a', ms: 2300 });
  }

  /** Tù và, trống trận, cờ cắm xuống bên tướng dẫn đầu, sóng sáng lan từ đó qua từng người. */
  private charge(sim: AssaultSim, side: FieldSide): void {
    const { scene } = this;
    const { fx } = scene;
    const list = fielded(sim, side);
    const lead = (side === 'ally' && sim.commander?.alive ? sim.commander : list.find((f) => !('kind' in f) || f.guard)) ?? list[0];
    if (!lead) return;
    const color = WAR[side];
    sfx.horn();
    sfx.gong(true);
    sfx.rumble();
    shakeScreen(scene, SHAKE_PX.medium, 150);
    scene.hud.title(side === 'ally' ? { small: 'Toàn quân', big: 'Xung phong!', css: '#ffc35a', ms: 1500 } : { small: 'Phe địch', big: 'Xung phong!', css: '#ff8a7a', ms: 1500 }, true);
    groundWave(fx, lead.x, lead.y, 330, color, 620, { additive: false, alpha: 0.9 });
    for (const f of list) {
      const wait = Math.hypot(f.x - lead.x, f.y - lead.y) * 0.55;
      fx.groundRing(f.x, f.y + 2, f === lead ? 2.2 : 1, color, wait, 1);
    }
    const hero = 'kind' in lead ? (lead.guard?.heroId ?? (lead.hero ? sim.cmdState?.heroId : undefined)) : lead.heroId;
    const back = side === 'ally' ? -1 : 1;
    this.flags.push(new WarFlag(scene, fx, hero ? HEROES[hero].civ : null, lead.x + back * 74, lead.y - 16, sim.time, CHARGE.ms, this.dust));
    if (side === 'ally') this.peek(lead, 1.16, 620);
  }

  // ------------------------------------------------------------ mỗi khung hình

  update(sim: AssaultSim, dt: number): void {
    this.real += dt;
    this.flings.update(sim.time);
    this.flags = this.flags.filter((f) => f.update(sim.time));
    if (this.streak.n && sim.time >= this.streak.until) {
      this.streak.n = 0;
      this.scene.hud.setStreak(0);
    }
    this.floor.clear();
    if (sim.phase === 'scout' || sim.ended) return;
    this.glow(sim);
    this.clash(sim);
    this.footDust(sim);
    this.lastBlow(sim);
  }

  /** Vòng sáng dưới chân cả phe trong lúc Xung phong. */
  private glow(sim: AssaultSim): void {
    for (const side of ['ally', 'enemy'] as const) {
      if (!charging(sim, side)) continue;
      const beat = 0.5 + 0.5 * Math.sin(sim.time / 95);
      for (const f of fielded(sim, side)) {
        this.floor.fillStyle(WAR[side], 0.2 + 0.08 * beat).fillEllipse(f.x, f.y + 2, 84, 46, 28);
        this.floor.lineStyle(3.5, WAR[side], 0.65 + 0.35 * beat).strokeEllipse(f.x, f.y + 2, 84 + 7 * beat, 46 + 4 * beat, 28);
      }
    }
  }

  /** Đợt mới vừa chạm vào hàng quân mình. Lần đầu của trận thì quay chậm và máy lao vào, các đợt sau chỉ rung nhẹ. */
  private clash(sim: AssaultSim): void {
    const { n, at } = sim.field ? { n: sim.field.wave, at: sim.field.sentAt } : this.wave;
    if (this.met >= n) return;
    const foes = fielded(sim, 'enemy').filter((f) => !('kind' in f) || f.born >= at);
    const pairs: { x: number; y: number; d: number }[] = [];
    for (const a of fielded(sim, 'ally')) for (const e of foes) {
      const d = tilesBetween(a.x, a.y, e.x, e.y);
      if (d < CLASH_TILES + 1.6) pairs.push({ x: (a.x + e.x) / 2, y: (a.y + e.y) / 2, d });
    }
    if (!pairs.some((p) => p.d < CLASH_TILES)) return;
    const first = !this.met;
    this.met = n;
    const { scene } = this;
    const { fx } = scene;
    const near = pairs.sort((p, q) => p.d - q.d).slice(0, first ? 5 : 3);
    const mid = near.reduce((s, p) => ({ x: s.x + p.x / near.length, y: s.y + p.y / near.length }), { x: 0, y: 0 });
    if (!seen(scene, mid.x, mid.y)) return;
    smoke(fx, mid.x, mid.y, first ? 12 : 6, first ? 190 : 130, this.dust, { spread: first ? 150 : 90, rise: 46, life: 900, alpha: 0.62 });
    fx.rocks(mid.x, mid.y - 8, qty(fx, first ? 8 : 4), 0, 0.9);
    for (const [i, p] of near.slice(0, 3).entries()) {
      impact(fx, p.x, p.y - 46, first ? 190 : 120, 0xffc27a, { delay: i * 45, additive: false });
      sparks(fx, p.x, p.y - 46, qty(fx, 6), 260, [0xffe7b8, 0xffb65c, 0xff8a3c], { delay: i * 45, size: 0.55, life: 260 });
    }
    sfx.crumble(first);
    if (!first) return shakeScreen(scene, SHAKE_PX.light, 120);
    groundWave(fx, mid.x, mid.y, 300, 0xffe2b8, 560, { additive: false, alpha: 0.85 });
    crack(fx, mid.x, mid.y, 190, 0x3a2a1c, 2600, { additive: false, alpha: 0.55 });
    sfx.boom();
    shakeScreen(scene, SHAKE_PX.heavy, 150);
    this.slow(sim, 420, 0.28);
    this.peek(mid, 1.14, 760);
  }

  private footDust(sim: AssaultSim): void {
    if (this.calm || sim.time < this.dustAt) return;
    this.dustAt = sim.time + DUST_MS;
    const run = [...fielded(sim, 'ally'), ...fielded(sim, 'enemy')].filter((f) => f.moving && seen(this.scene, f.x, f.y, 0));
    const most = this.scene.fx.load > 420 ? 1 : this.scene.fx.load > 240 ? 4 : DUST_MAX;
    for (let i = run.length; i > most; i--) run.splice(Math.floor(Math.random() * i), 1);
    for (const f of run) smoke(this.scene.fx, f.x - f.facing * 16, f.y + 2, 1, 46, this.dust, { spread: 7, rise: 15, life: 430, alpha: 0.5, drift: -f.facing * 20 });
  }

  /** Sân trống: một bên vừa hết người. Giữ làng: kẻ cuối cùng của đợt cuối vừa ngã. */
  private lastBlow(sim: AssaultSim): void {
    if (sim.field ? sim.field.doneAt : lastWaveIn(sim) && !sim.raiders().length) this.finish(sim, !sim.field || fielded(sim, 'ally').length > 0, this.fell);
  }

  /** Trận ngã ngũ: quay chậm, máy lao vào chỗ vừa quyết định trận đấu. */
  private finish(sim: AssaultSim, won: boolean, at: Pt | null): void {
    if (this.done) return;
    this.done = true;
    if (!at) return;
    // Boss gục đã có màn quay chậm riêng.
    if (!this.focus) {
      this.slow(sim, won ? 620 : 480, 0.3);
      // Đánh làng thì giữ khung rộng để xem cả làng sập. Giữ làng mà chỗ đó ở quá xa khung nhìn thì thôi, kẻo cả làng lướt vèo qua màn.
      if (sim.field || (sim.hold && seen(this.scene, at.x, at.y, 500))) this.rush({ x: at.x, y: at.y - 50 }, 1.24, 1300);
    }
    if (won) sfx.gong(true);
  }

  destroy(): void {
    this.flings.destroy();
    for (const f of this.flags) f.destroy();
    this.flags = [];
    this.floor.destroy();
  }
}
