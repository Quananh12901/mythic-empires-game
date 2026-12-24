/**
 * Những thứ đi theo boss và tướng trong trận: tư thế ra chiêu, Tâm Rễ và bình linh hồn, Kén Băng, lửa hồn, gai và lửa
 * quanh chân boss, tầng lạnh, ấn nguyền, khối băng trên người bị đóng băng, và sắc trời đổi theo chiêu lớn.
 */
import Phaser from 'phaser';
import type { BattleSim } from '../../battle/BattleSim';
import { FROST } from '../../battle/arena/bosses/frost';
import { INFERNO } from '../../battle/arena/bosses/inferno';
import { propsOf } from '../../battle/arena/bosses/core';
import { heroesAlive } from '../../battle/arena/bosses/zones';
import type { AllyHeroUnit, Unit } from '../../battle/arena/types';
import type { SheetUnitState } from '../../battle/SheetRig';
import { BOSS_HEX, BOSSES, bossMove, type BossSkillId } from '../../config/bosses';
import { isSilenced } from '../../config/counters';
import type { ArenaScene } from '../ArenaScene';
import { BOSS_PROPS, blend, placeProp, PROP_ART, PROP_FRAME, PROP_HEIGHT } from './bossArt';
import * as enemyDraw from './enemyDraw';
import * as heroDraw from './heroDraw';

/** Vỡ thế thì quỵ ở ô 3 của tấm 4×2. */
const KNEEL = 3;

/** Tư thế của boss theo chiêu đang tung, tính từ mốc nổ thật của các vùng. `lastHit`: mốc cú nổ gần nhất. */
export function bossPose(sim: BattleSim, u: Unit, lastHit: number): number | undefined {
  const b = u.boss;
  if (!b || !u.alive) return undefined;
  const t = sim.time;
  if (t < b.brokenUntil || t < b.idleUntil) return KNEEL;
  const def = BOSSES[b.id];
  if ((b.memo.cocoonUntil ?? 0) > 0) return def.roar;
  const a = u.action;
  if (a?.kind !== 'bossMove' || t >= a.end) return undefined;
  if (a.move === 'phaseRoar') {
    // Cúi xuống gồng rồi bung người gầm.
    const k = (t - a.start) / (a.end - a.start);
    return k < 0.2 || k > 0.92 ? KNEEL : def.roar;
  }
  const m = bossMove(a.move ?? '');
  if (!m) return undefined;
  const [wind, high, hit, back] = m.poses;
  const mine = sim.bossZones.filter((z) => z.by === u.id && z.skill === m.id && z.hitAt >= a.start);
  if (mine.some((z) => z.struck && z.every && t < z.endAt)) return hit;
  if (lastHit >= a.start && t - lastHit < 240) return hit;
  const next = mine.length ? Math.min(...mine.map((z) => (z.struck ? Infinity : z.hitAt))) : a.start + m.windup;
  const left = next - t;
  if (left === Infinity || left < -240) return back;
  if (left <= 70) return hit;
  return left > Math.max(260, m.windup * 0.45) ? wind : high;
}

interface PropView {
  im: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  born: number;
}

/** Màu trời khi boss tung chiêu lớn: chỉ phủ cảnh nền, nhân vật và vùng báo vẫn rõ. */
const MOODS: Partial<Record<BossSkillId, { color: number; alpha: number }>> = {
  forestWrath: { color: 0x031006, alpha: 0.5 },
  blackHole: { color: 0x07010f, alpha: 0.62 },
  nightHunt: { color: 0x05010c, alpha: 0.72 },
  eruption: { color: 0x2a0500, alpha: 0.45 },
  fireRings: { color: 0x240400, alpha: 0.42 },
  meteorRain: { color: 0x200500, alpha: 0.36 },
  blizzardEye: { color: 0x0a2338, alpha: 0.52 },
  iceCocoon: { color: 0x061a2c, alpha: 0.42 },
  raBeam: { color: 0x2b1600, alpha: 0.46 },
  sunMark: { color: 0x261200, alpha: 0.3 },
  riddle: { color: 0x090320, alpha: 0.66 },
  memoryTide: { color: 0x0b0524, alpha: 0.5 },
};

export class BossActors {
  private props = new Map<number, PropView>();
  private ice = new Map<number, Phaser.GameObjects.Image>();
  private souls: Phaser.GameObjects.Image[] = [];
  private cocoon: Phaser.GameObjects.Image | null = null;
  /** Khiên của kén lúc vừa dựng, để biết khi nào kén nứt. */
  private cocoonMax = 0;
  /** Lúc kén bắt đầu khép (giờ trận). */
  private cocoonAt = 0;
  private cocoonClock: Phaser.GameObjects.Text | null = null;
  private charge: Phaser.GameObjects.Image | null = null;
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly top: Phaser.GameObjects.Graphics;
  private readonly mood: Phaser.GameObjects.Rectangle;
  private moodColor = 0;
  /** Độ rõ của từng boss: tan dần khi vào bóng tối. */
  private seen = new Map<number, number>();
  /** Mốc cú nổ gần nhất của từng boss. */
  readonly lastHit = new Map<number, number>();

  constructor(private scene: ArenaScene) {
    this.floor = scene.add.graphics().setDepth(1.6);
    this.top = scene.add.graphics().setDepth(4792);
    this.mood = scene.add.rectangle(0, 0, 10, 10, 0x000000).setOrigin(0.5).setDepth(-6).setAlpha(0).setVisible(false);
  }

  clear(): void {
    this.floor.clear();
    this.top.clear();
    this.props.forEach(dropProp);
    this.props.clear();
    this.ice.forEach((im) => im.destroy());
    this.ice.clear();
    this.souls.forEach((im) => im.destroy());
    this.souls = [];
    this.dropCocoon();
    this.charge?.destroy();
    this.charge = null;
    this.mood.setAlpha(0).setVisible(false);
    this.seen.clear();
    this.lastHit.clear();
  }

  private dropCocoon(): void {
    this.cocoon?.destroy();
    this.cocoonClock?.destroy();
    this.cocoon = this.cocoonClock = null;
    this.cocoonMax = 0;
  }

  /** Phần hình đổi theo trạng thái boss, đưa vào bộ vẽ sprite. */
  look(sim: BattleSim, u: Unit): Pick<SheetUnitState, 'pose' | 'seen' | 'tint'> {
    const b = u.boss;
    if (!b) return {};
    let tint: number | undefined;
    if (b.id === 'infernoLord' && u.alive) {
      const cool = (b.memo.coolUntil ?? 0) - sim.time;
      // Nguội đá: xám lại rồi hồng dần lên khi sắp tỉnh.
      if (cool > 0) tint = blend(0xffffff, 0x7d7672, Math.min(1, cool / 700));
      else if (b.gauge >= 80) tint = blend(0xffffff, 0xff9a78, 0.5 + 0.5 * Math.sin(sim.time / 90));
    }
    return { pose: bossPose(sim, u, this.lastHit.get(u.id) ?? -1e9), seen: this.seen.get(u.id) ?? 1, tint };
  }

  update(sim: BattleSim, dt: number, live: boolean): void {
    const g = this.floor.clear();
    const top = this.top.clear();
    const bosses = live ? sim.units.filter((u) => u.boss && u.alive) : [];
    let souls = 0;
    let cocoon = false;
    let charging = false;
    let mood: { color: number; alpha: number } | undefined;
    for (const u of bosses) {
      const b = u.boss!;
      const hidden = sim.time < b.hiddenUntil;
      const now = this.seen.get(u.id) ?? 1;
      this.seen.set(u.id, now + ((hidden ? 0 : 1) - now) * (1 - Math.exp(-dt / 70)));
      if (u.action?.kind === 'bossMove' && sim.time < u.action.end) mood ??= MOODS[u.action.move as BossSkillId];
      if ((b.memo.cocoonUntil ?? 0) > 0) mood ??= MOODS.iceCocoon;
      if (hidden) continue;
      this.feet(sim, u, g);
      charging = this.chargeUp(sim, u) || charging;
      if (b.id === 'shadowLord') souls = this.orbit(u, b.gauge);
      if (b.id === 'frostQueen' && (b.memo.cocoonUntil ?? 0) > 0) {
        cocoon = true;
        this.wrap(sim, u);
      }
      if (b.id === 'treantBoss') for (const o of propsOf(sim, u)) this.feed(sim, o, u, top);
    }
    while (this.souls.length > souls) this.souls.pop()!.destroy();
    if (!cocoon) this.dropCocoon();
    if (!charging) this.charge?.setVisible(false);
    this.hexes(sim, bosses.length > 0, top);
    this.paintMood(mood, dt);
  }

  // ------------------------------------------------------------ quanh boss

  /** Vòng dưới chân boss cho biết nội tại đang bật: gai, lửa, khí lạnh, khiên dội. */
  private feet(sim: BattleSim, u: Unit, g: Phaser.GameObjects.Graphics): void {
    const b = u.boss!;
    const t = sim.time;
    const spikes = (n: number, r: number, len: number, color: number, light: number, wobble: number) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (wobble ? 0 : t / 5000);
        const h = len * (wobble ? 0.7 + 0.5 * Math.abs(Math.sin(t / wobble + i * 1.9)) : 1);
        const [x, y] = [u.x + Math.cos(a) * r, u.y + 2 + (Math.sin(a) * r) / 2];
        const out = Math.cos(a) * h * 0.5;
        g.fillStyle(color, 0.95).fillTriangle(x - 7, y + 2, x + 7, y + 2, x + out, y - h);
        g.fillStyle(light, 0.9).fillTriangle(x - 2, y + 1, x + 4, y + 1, x + out, y - h * 0.8);
      }
    };
    if (t < b.brokenUntil) {
      const beat = 0.5 + 0.5 * Math.sin(t / 90);
      g.lineStyle(5, 0xffd76a, 0.6 + 0.4 * beat).strokeEllipse(u.x, u.y + 2, 190 + 14 * beat, 95 + 7 * beat, 44);
      g.fillStyle(0xffd76a, 0.14).fillEllipse(u.x, u.y + 2, 190, 95, 44);
      return;
    }
    if (b.id === 'treantBoss' && b.phase >= 2 && b.gauge > 0) spikes(15, 84, 26, 0x3c5a1a, 0xc6f07a, 0);
    if (b.id === 'infernoLord' && b.gauge >= INFERNO.burnFrom && t >= (b.memo.coolUntil ?? 0)) spikes(this.scene.fx.reduced ? 10 : 18, 82, 24 + 14 * ((b.gauge - 50) / 50), 0xff5a1a, 0xffd36a, 120);
    if (b.id === 'frostQueen') {
      const r = FROST.auraR;
      g.lineStyle(2, 0x9fe2ff, 0.4 + 0.16 * Math.sin(t / 300)).strokeEllipse(u.x, u.y, 2 * r, r, 44);
      g.fillStyle(0x9fe2ff, 0.06).fillEllipse(u.x, u.y, 2 * r, r, 44);
      // Khiên băng còn thì đòn cận chiến bị dội lại.
      if (u.shield > 0 && (b.memo.cocoonUntil ?? 0) <= 0) spikes(12, 86, 30, 0x4aa8e0, 0xeafaff, 0);
    }
  }

  /** Sáng dần sau lưng boss trong lúc lấy đà. */
  private chargeUp(sim: BattleSim, u: Unit): boolean {
    const a = u.action;
    if (a?.kind !== 'bossMove' || sim.time >= a.end) return false;
    const m = bossMove(a.move ?? '');
    const windup = a.move === 'phaseRoar' ? a.end - a.start : (m?.windup ?? 0);
    const k = (sim.time - a.start) / Math.max(1, windup);
    if (k > 1) return false;
    const def = BOSSES[u.boss!.id];
    const h = enemyDraw.enemyHeight(u);
    this.charge ??= this.scene.add.image(0, 0, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD);
    const size = h * (m?.big ? 2.5 : 1.8) * (0.55 + 0.5 * k);
    this.charge.setVisible(true).setTint(def.color).setPosition(u.x, u.y - h * 0.55).setDisplaySize(size, size).setAlpha(0.5 * k).setDepth(u.y - 0.5);
    return true;
  }

  /** Lửa hồn bay quanh Chúa Tể Hắc Ám, mỗi linh hồn một ngọn. */
  private orbit(u: Unit, n: number): number {
    if (!this.scene.textures.exists(BOSS_PROPS)) return 0;
    const t = this.scene.vis;
    for (let i = 0; i < n; i++) {
      const im = (this.souls[i] ??= this.scene.add.image(0, 0, BOSS_PROPS, PROP_FRAME.soul));
      const a = (i / Math.max(1, n)) * Math.PI * 2 + t / 900;
      const y = u.y - 96 + Math.sin(a) * 24 + 5 * Math.sin(t / 210 + i);
      placeProp(im, PROP_FRAME.soul, PROP_ART.soul, u.x + Math.cos(a) * 78, y + 20, 36 + 3 * Math.sin(t / 130 + i));
      im.setDepth(u.y + (Math.sin(a) > 0 ? 1 : -1)).setAlpha(0.95);
    }
    return n;
  }

  /** Kén Băng phủ lên Nữ Hoàng, nứt dần theo khiên, kèm đồng hồ đếm ngược. */
  private wrap(sim: BattleSim, u: Unit): void {
    if (!this.scene.textures.exists(BOSS_PROPS)) return;
    this.cocoonMax = Math.max(this.cocoonMax, u.shield);
    const left = u.boss!.memo.cocoonUntil - sim.time;
    if (!this.cocoon) this.cocoonAt = sim.time;
    const age = sim.time - this.cocoonAt;
    const full = enemyDraw.enemyHeight(u) * 1.22;
    const h = full * (0.35 + 0.65 * Math.min(1, age / 420));
    const jolt = sim.time - u.hurtAt < 140 ? 3 * Math.sin(sim.time * 0.09) : 0;
    this.cocoon ??= this.scene.add.image(0, 0, BOSS_PROPS, PROP_FRAME.cocoon);
    placeProp(this.cocoon, u.shield < this.cocoonMax * 0.5 ? PROP_FRAME.cocoonCrack : PROP_FRAME.cocoon, PROP_ART.cocoon, u.x + jolt, u.y + 8, h);
    this.cocoon.setDepth(u.y + 0.6).setAlpha(0.9);
    this.cocoonClock ??= this.scene.add
      .text(0, 0, '', { fontFamily: '"Be Vietnam Pro", sans-serif', fontStyle: '900', fontSize: '38px', color: '#eafaff', stroke: '#0b3350', strokeThickness: 8 })
      .setOrigin(0.5);
    const s = Math.max(0, Math.ceil(left / 1000));
    if (this.cocoonClock.text !== String(s)) this.cocoonClock.setText(String(s));
    // Lời nhắc "Phá Kén Băng!" hiện trước ở đúng chỗ này, nên đồng hồ chờ lời nhắc tan rồi mới hiện.
    this.cocoonClock.setVisible(age > 1500).setPosition(u.x, u.y - full - 34).setDepth(4794).setColor(left < 3000 ? '#ff9a86' : '#eafaff');
  }

  /** Dòng nhựa sống chảy từ Tâm Rễ về Cổ Thụ. */
  private feed(sim: BattleSim, o: Unit, u: Unit, g: Phaser.GameObjects.Graphics): void {
    const from = { x: o.x, y: o.y - 46 };
    const to = { x: u.x, y: u.y - 80 };
    const lift = 50 + Math.abs(to.x - from.x) * 0.16;
    const at = (k: number) => ({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - lift * Math.sin(k * Math.PI) });
    g.lineStyle(2.4, 0x7dff8a, 0.3);
    const pts = Array.from({ length: 13 }, (_, i) => at(i / 12));
    g.strokePoints(pts);
    for (let i = 0; i < 5; i++) {
      const k = (sim.time / 1100 + i / 5) % 1;
      const p = at(k);
      g.fillStyle(0xc9ffcf, 0.9 * Math.sin(k * Math.PI)).fillCircle(p.x, p.y, 4.2);
      g.fillStyle(0x4be36a, 0.45 * Math.sin(k * Math.PI)).fillCircle(p.x, p.y, 8);
    }
  }

  // ------------------------------------------------------------ vật dựng trên sân

  /** Vẽ một vật boss dựng (gọi trong vòng vẽ đối thủ). Vỡ rồi thì gỡ hình, mảnh vỡ do sự kiện lo. */
  drawProp(e: Unit): void {
    const kind = e.prop!.kind;
    let v = this.props.get(e.id);
    if (!e.alive || !this.scene.textures.exists(BOSS_PROPS)) {
      if (v) dropProp(v);
      this.props.delete(e.id);
      return;
    }
    const t = this.scene.vis;
    if (!v) {
      const add = this.scene.add;
      this.scene.textures.get(BOSS_PROPS).setFilter(Phaser.Textures.FilterMode.LINEAR);
      v = {
        shadow: add.image(0, 0, 'fx-shadow'),
        glow: add.image(0, 0, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD).setTint(kind === 'heart' ? 0x4be36a : 0xffc24a),
        im: add.image(0, 0, BOSS_PROPS, 0),
        born: t,
      };
      this.props.set(e.id, v);
    }
    const age = t - v.born;
    const k = Math.min(1, age / 420);
    // Trồi khỏi đất, vọt lên quá đà rồi ổn định.
    const rise = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
    const hurt = t - e.hurtAt;
    const jolt = hurt >= 0 && hurt < 170 ? 4 * Math.sin(hurt * 0.11) * (1 - hurt / 170) : 0;
    // Tâm Rễ đập như tim; bình lắc nhẹ.
    const beat = kind === 'heart' ? Math.max(0, Math.sin(((t % 1000) / 1000) * Math.PI * 2)) ** 3 : 0.5 + 0.5 * Math.sin(t / 420 + e.id);
    const h = PROP_HEIGHT[kind] * Math.max(0.05, rise);
    const crack = e.hp < e.maxHp * 0.5;
    const frame = kind === 'heart' ? (crack ? PROP_FRAME.heartCrack : PROP_FRAME.heart) : crack ? PROP_FRAME.jarCrack : PROP_FRAME.jar;
    placeProp(v.im, frame, PROP_ART[kind], e.x + jolt, e.y + 6, h, kind === 'heart' ? 1 + 0.05 * beat : 1);
    v.im.setDepth(e.y);
    if (hurt >= 0 && hurt < 60) v.im.setTintFill(0xffffff);
    else v.im.clearTint();
    v.shadow.setPosition(e.x, e.y + 5).setDisplaySize(96, 32).setDepth(e.y - 1).setAlpha(0.6 * k);
    v.glow.setPosition(e.x, e.y - h * 0.5).setDisplaySize(h * 1.9, h * 1.7).setDepth(e.y - 0.5).setAlpha((0.3 + 0.32 * beat) * k);
  }

  // ------------------------------------------------------------ trên người tướng

  /** Tầng lạnh, ấn nguyền, câm lặng trên đầu tướng, và khối băng khi bị đóng băng. */
  private hexes(sim: BattleSim, on: boolean, g: Phaser.GameObjects.Graphics): void {
    const frozen = new Set<number>();
    if (on) {
      for (const h of heroesAlive(sim)) {
        const top = 'team' in h ? heroTop(this.scene, h) : { x: h.x, y: h.y - 132 };
        const hex = h.hex;
        let y = top.y - 13;
        const row = (n: number, max: number, color: number, light: number) => {
          for (let i = 0; i < max; i++) {
            const x = top.x + (i - (max - 1) / 2) * 13;
            g.fillStyle(0x06080f, 0.85).fillTriangle(x - 7, y, x + 7, y, x, y - 9).fillTriangle(x - 7, y, x + 7, y, x, y + 9);
            if (i >= n) continue;
            g.fillStyle(color, 1).fillTriangle(x - 5, y, x + 5, y, x, y - 7).fillTriangle(x - 5, y, x + 5, y, x, y + 7);
            g.fillStyle(light, 0.95).fillTriangle(x - 5, y, x, y, x, y - 7);
          }
          y -= 19;
        };
        if (hex?.cold) row(hex.cold, BOSS_HEX.cold.max, 0x3fb4ff, 0xe8faff);
        if (hex?.curse) row(hex.curse, BOSS_HEX.curse.max, 0xffa52a, 0xfff0b8);
        if (isSilenced(h, sim.time)) {
          g.fillStyle(0x1b0f3a, 0.92).fillCircle(top.x, y - 2, 11);
          g.lineStyle(2.4, 0xc9b4ff, 1).strokeCircle(top.x, y - 2, 11).lineBetween(top.x - 7, y - 9, top.x + 7, y + 5);
        }
        if (hex && sim.time < hex.coldImmuneUntil && sim.time < (h.stunnedUntil ?? 0) && this.scene.textures.exists(BOSS_PROPS)) {
          frozen.add(h.id);
          let im = this.ice.get(h.id);
          if (!im) this.ice.set(h.id, (im = this.scene.add.image(0, 0, BOSS_PROPS, PROP_FRAME.cocoon)));
          placeProp(im, PROP_FRAME.cocoon, PROP_ART.cocoon, h.x, h.y + 6, 142);
          im.setDepth(h.y + 0.7).setAlpha(0.82);
        }
      }
    }
    for (const [id, im] of this.ice) {
      if (frozen.has(id)) continue;
      im.destroy();
      this.ice.delete(id);
    }
  }

  /** Cảnh nền tối và ngả màu theo chiêu lớn. */
  private paintMood(want: { color: number; alpha: number } | undefined, dt: number): void {
    const goal = want ? want.alpha * (this.scene.fx.reduced ? 0.6 : 1) : 0;
    const a = this.mood.alpha + (goal - this.mood.alpha) * (1 - Math.exp(-dt / (want ? 180 : 320)));
    if (want) this.moodColor = want.color;
    const view = this.scene.cameras.main.worldView;
    this.mood
      .setPosition(view.centerX, view.centerY)
      .setSize(view.width * 1.1, view.height * 1.1)
      .setOrigin(0.5)
      .setFillStyle(this.moodColor)
      .setAlpha(a < 0.01 ? 0 : a)
      .setVisible(a >= 0.01);
  }
}

function dropProp(v: PropView): void {
  v.im.destroy();
  v.glow.destroy();
  v.shadow.destroy();
}

/** Đỉnh đầu của tướng đang điều khiển, ngay trên thanh máu. */
function heroTop(scene: ArenaScene, h: Unit): { x: number; y: number } {
  const body = heroDraw.heroBody(scene, h);
  return { x: body?.x ?? h.x, y: (body?.y ?? h.y) - heroDraw.heroHeight(scene, h) - 18 };
}

/** Chỗ đặt chữ và hiệu ứng trên đầu một người bị boss đánh. */
export const headOf = (h: Unit | AllyHeroUnit | { x: number; y: number }): { x: number; y: number } => ({ x: h.x, y: h.y - 128 });
