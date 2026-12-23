/** Trí Chiến, phần vẽ: cuốn sách bay cạnh tướng, chữ vàng xoáy quanh người, kiếm ánh sáng giáng xuống boss. */
import Phaser from 'phaser';
import { fightSettings } from '../../battle/fightSettings';
import type { ArenaScene } from '../ArenaScene';

export const WITS_BOOK = 'wits-book';
const GLYPH_TEX = 'wits-glyphs';
const BEAM_TEX = 'wits-beam';
const GLYPHS = [...'ΣπΩ∞√Δλβ∫?φ%!§'];
const CELL = 64;
const DEPTH = 4992;

/** Cuốn sách và chữ đang làm gì. */
export type WitsMood = 'off' | 'ask' | 'power' | 'charge' | 'dim';

export interface WitsBody {
  x: number;
  y: number;
  h: number;
  facing: number;
}

interface Glyph {
  im: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
}

/** Lưỡi kiếm chúc xuống, gốc toạ độ ở mũi kiếm. Mỗi lớp: bề rộng nửa lưỡi, màu, độ mờ. */
const BLADE = [
  [27, 0xffb13c, 0.32],
  [17, 0xffd76a, 0.75],
  [8, 0xfffbe6, 1],
] as const;
const BLADE_LEN = 176;
const STRIKE_MS = 560;

export class WitsFx {
  private book: Phaser.GameObjects.Image | null = null;
  private halo: Phaser.GameObjects.Image;
  private glyphs: Glyph[] = [];
  private gfx: Phaser.GameObjects.Graphics;
  /** Cột sáng và quầng sáng dưới đất lúc kiếm chạm boss. */
  private beam: Phaser.GameObjects.Image | null = null;
  private pool: Phaser.GameObjects.Image;
  private mood: WitsMood = 'off';
  private since = 0;
  private bookAt: { x: number; y: number } | null = null;
  private strikeAt = -1e9;
  private strikeX = 0;
  private strikeY = 0;
  private clock = 0;

  constructor(private scene: ArenaScene) {
    bakeBeam(scene);
    this.halo = scene.add.image(0, 0, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc95e).setDepth(DEPTH - 2).setAlpha(0);
    if (scene.textures.exists(WITS_BOOK)) {
      const im = scene.add.image(0, 0, WITS_BOOK).setDepth(DEPTH - 1).setAlpha(0);
      im.setScale(92 / im.width);
      this.book = im;
    }
    this.gfx = scene.add.graphics().setDepth(DEPTH + 2).setBlendMode(Phaser.BlendModes.ADD);
    if (scene.textures.exists(BEAM_TEX)) this.beam = scene.add.image(0, 0, BEAM_TEX).setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH + 1).setAlpha(0);
    this.pool = scene.add.image(0, 0, 'fx-glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd98a).setDepth(DEPTH - 3).setAlpha(0);
    bakeGlyphs(scene);
    if (scene.textures.exists(GLYPH_TEX)) {
      this.glyphs = GLYPHS.map((_, i) => ({
        im: scene.add.image(0, 0, GLYPH_TEX, String(i)).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH).setAlpha(0),
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        a: 0,
      }));
    }
  }

  set(mood: WitsMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.since = this.clock;
  }

  /** Kiếm chạm boss: chữ vàng bắn ra bốn phía, cột sáng loé lên rồi tắt. */
  strike(x: number, y: number, h: number, vis: number): void {
    this.strikeAt = vis;
    this.strikeX = x;
    this.strikeY = y;
    this.glyphs.forEach((g, i) => {
      const a = (i / this.glyphs.length) * Math.PI * 2 + 0.3;
      const v = 0.26 + (i % 3) * 0.1;
      g.x = x;
      g.y = y - h * 0.55;
      g.vx = Math.cos(a) * v;
      g.vy = Math.sin(a) * v * 0.8 - 0.1;
      g.a = 1;
    });
    this.set('off');
  }

  clear(): void {
    this.mood = 'off';
    this.strikeAt = -1e9;
    this.bookAt = null;
    this.book?.setAlpha(0);
    this.halo.setAlpha(0);
    this.beam?.setAlpha(0);
    this.pool.setAlpha(0);
    this.gfx.clear();
    for (const g of this.glyphs) {
      g.a = 0;
      g.im.setAlpha(0);
    }
  }

  update(dt: number, vis: number, hero: WitsBody, foe: WitsBody): void {
    this.clock += dt;
    const t = this.clock;
    const age = t - this.since;
    const calm = fightSettings().reducedFx;
    const ease = (ms: number) => 1 - Math.exp(-dt / ms);

    // Cuốn sách lơ lửng phía sau vai tướng.
    const home = { x: hero.x - hero.facing * 34, y: hero.y - hero.h - 62 + (calm ? 0 : Math.sin(t / 620) * 5) };
    const at = (this.bookAt ??= { ...home });
    const k = ease(140);
    at.x += (home.x - at.x) * k;
    at.y += (home.y - at.y) * k;
    const lit = this.mood === 'power' ? 1 : this.mood === 'ask' ? 0.55 + 0.12 * Math.sin(t / 380) : this.mood === 'charge' ? 0.9 : 0.12;
    const show = this.mood === 'off' ? 0 : this.mood === 'dim' ? 0.55 : 1;
    if (this.book) {
      const a = this.book.alpha + (show - this.book.alpha) * ease(160);
      const pop = this.mood === 'power' && !calm ? 1 + 0.32 * Math.exp(-age / 160) : 1;
      this.book
        .setPosition(at.x, at.y)
        .setAlpha(a < 0.01 ? 0 : a)
        .setScale((92 / this.book.width) * pop)
        .setAngle(calm ? 0 : Math.sin(t / 900) * 4)
        .setTint(this.mood === 'dim' ? 0x8c98ac : 0xffffff);
    }
    this.halo.setPosition(at.x, at.y).setScale(calm ? 1.6 : 1.9 + 0.2 * Math.sin(t / 300)).setAlpha(this.halo.alpha + (lit * show * 0.75 - this.halo.alpha) * ease(120));

    this.moveGlyphs(dt, hero, foe, at, age, calm);
    this.drawSword(vis, foe, age, calm);
  }

  private moveGlyphs(dt: number, hero: WitsBody, foe: WitsBody, book: { x: number; y: number }, age: number, calm: boolean): void {
    const n = this.glyphs.length;
    const t = this.clock;
    this.glyphs.forEach((g, i) => {
      if (this.mood === 'off' || this.mood === 'dim') {
        // Bắn ra sau cú giáng, hoặc tắt dần.
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.vy += 0.00055 * dt;
        g.a = Math.max(0, g.a - dt / 620);
      } else {
        let tx: number;
        let ty: number;
        let ta: number;
        if (this.mood === 'ask') {
          const on = i < 5 && !calm;
          const a = t / 1300 + (i / 5) * Math.PI * 2;
          tx = book.x + Math.cos(a) * 52;
          ty = book.y - 4 + Math.sin(a) * 15;
          ta = on ? 0.45 + 0.3 * Math.sin(a) : 0;
        } else if (this.mood === 'power') {
          const a = t / 420 + (i / n) * Math.PI * 2;
          const up = (t / 1500 + i / n) % 1;
          const wide = 1 + 0.9 * Math.exp(-age / 260);
          tx = hero.x + Math.cos(a) * 64 * wide;
          ty = hero.y - hero.h * (0.06 + 0.95 * up) + Math.sin(a) * 12;
          ta = calm ? 0 : Math.sin(up * Math.PI) * 0.95;
        } else {
          // Tụ lại thành kiếm trên đầu boss.
          tx = foe.x + (i % 2 ? 1 : -1) * (14 - i) * Math.max(0, 1 - age / 260) * 3;
          ty = foe.y - foe.h - 40 - (i / n) * BLADE_LEN;
          ta = calm ? 0 : Math.max(0, 1 - age / 300);
        }
        const k = 1 - Math.exp(-dt / (this.mood === 'charge' ? 70 : 110));
        if (g.a <= 0.02) {
          g.x = book.x;
          g.y = book.y;
        }
        g.x += (tx - g.x) * k;
        g.y += (ty - g.y) * k;
        g.a += (ta - g.a) * k;
        g.vx = g.vy = 0;
      }
      g.im.setPosition(g.x, g.y).setAlpha(g.a).setScale(0.42 + 0.12 * (i % 3)).setAngle(calm ? 0 : Math.sin(t / 700 + i) * 16);
    });
  }

  private drawSword(vis: number, foe: WitsBody, age: number, calm: boolean): void {
    this.gfx.clear();
    this.beam?.setAlpha(0);
    this.pool.setAlpha(0);
    const hit = vis - this.strikeAt;
    if (this.mood === 'charge') {
      // Hiện dần, nhấc lên lấy đà rồi lao xuống.
      const k = Math.min(1, age / 230);
      const dive = Math.max(0, (age - 230) / 90);
      const tipY = foe.y - foe.h - 34 - 26 * Math.sin(k * Math.PI * 0.5) + Math.min(1, dive) ** 2 * (foe.h * 0.75 + 60);
      this.blade(foe.x, tipY, 0.55 + 0.45 * k, k);
      return;
    }
    if (hit < 0 || hit > STRIKE_MS) return;
    const k = hit / STRIKE_MS;
    const fade = (1 - k) ** 1.6;
    const top = this.scene.cameras.main.worldView.top - 20;
    const w = (calm ? 90 : 250) * (1 - k) ** 1.5 + 10;
    this.beam?.setPosition(this.strikeX, this.strikeY + 16).setDisplaySize(w, this.strikeY + 16 - top).setAlpha(fade * (calm ? 0.55 : 1));
    this.pool.setPosition(this.strikeX, this.strikeY + 2).setDisplaySize(190 + w * 2, 44 + w * 0.42).setAlpha(fade * (calm ? 0.5 : 0.95));
    if (hit < 260) this.blade(this.strikeX, this.strikeY - 26, 1, 1 - hit / 260);
  }

  private blade(x: number, tipY: number, s: number, alpha: number): void {
    const g = this.gfx;
    const len = BLADE_LEN * s;
    for (const [hw, tint, a] of BLADE) {
      const w = hw * s;
      g.fillStyle(tint, a * alpha);
      g.fillPoints(
        [
          { x, y: tipY },
          { x: x + w * 0.62, y: tipY - len * 0.16 },
          { x: x + w * 0.5, y: tipY - len * 0.72 },
          { x: x - w * 0.5, y: tipY - len * 0.72 },
          { x: x - w * 0.62, y: tipY - len * 0.16 },
        ] as Phaser.Math.Vector2[],
        true,
      );
      // chắn tay và chuôi
      g.fillRect(x - w * 1.9, tipY - len * 0.76, w * 3.8, len * 0.045);
      g.fillRect(x - w * 0.34, tipY - len, w * 0.68, len * 0.25);
      g.fillCircle(x, tipY - len, w * 0.5);
    }
  }

  destroy(): void {
    this.book?.destroy();
    this.halo.destroy();
    this.beam?.destroy();
    this.pool.destroy();
    this.gfx.destroy();
    for (const g of this.glyphs) g.im.destroy();
    this.glyphs = [];
  }
}

/** Cột sáng: lõi trắng, ngả vàng rồi cam và tan dần ra hai bên, mờ ở đầu trên và tan ở chân. */
function bakeBeam(scene: Phaser.Scene): void {
  if (scene.textures.exists(BEAM_TEX)) return;
  const W = 128;
  const H = 256;
  const tex = scene.textures.createCanvas(BEAM_TEX, W, H);
  if (!tex) return;
  const ctx = tex.getContext();
  const g = ctx.createLinearGradient(0, 0, W, 0);
  const stops: [number, string][] = [
    [0, 'rgba(255,140,40,0)'],
    [0.22, 'rgba(255,150,46,0.12)'],
    [0.36, 'rgba(255,196,84,0.42)'],
    [0.45, 'rgba(255,240,190,0.92)'],
    [0.5, 'rgba(255,255,246,1)'],
  ];
  for (const [at, c] of stops) {
    g.addColorStop(at, c);
    if (at < 0.5) g.addColorStop(1 - at, c);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const v = ctx.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, 'rgba(0,0,0,0.15)');
  v.addColorStop(0.35, 'rgba(0,0,0,0.85)');
  v.addColorStop(0.955, 'rgba(0,0,0,1)');
  v.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  tex.refresh();
}

/** Vẽ sẵn các ký hiệu vàng vào một tấm hình, mỗi ký hiệu một ô. */
function bakeGlyphs(scene: Phaser.Scene): void {
  if (scene.textures.exists(GLYPH_TEX)) return;
  const tex = scene.textures.createCanvas(GLYPH_TEX, CELL * GLYPHS.length, CELL);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.font = "700 40px Philosopher, 'Times New Roman', serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  GLYPHS.forEach((c, i) => {
    const x = CELL * (i + 0.5);
    ctx.shadowColor = '#ff9d2b';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffdf8d';
    ctx.fillText(c, x, CELL / 2);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff8dc';
    ctx.fillText(c, x, CELL / 2);
    tex.add(String(i), 0, i * CELL, 0, CELL, CELL);
  });
  tex.refresh();
}
