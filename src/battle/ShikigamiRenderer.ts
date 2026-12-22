import type Phaser from 'phaser';
import { SHIKIGAMI, SHIKIGAMI_IDS, TAMING_BOSS_SCALE as BOSS_SCALE, type ShikigamiId } from '../config/megumi';
import megumiFrames from '../config/megumiFrames.json';
import type { ShikiFxKind } from './BattleSim';
import { sampleMahoragaFlurry } from './mahoragaFlurry';
import { hasOrQueued } from './loadGuard';
import { preloadGuardian } from './guardianLight';
import { guardianPose, spiritPose } from './spiritPose';
import { fightSettings } from './fightSettings';
import type { FightFx } from './FightFx';

/**
 * Vẽ thức thần của Megumi và boss Ải Thu Phục trên sân Đấu trường, Bảo vệ thành và Công thành.
 * Bộ vẽ chỉ đọc qua `ShikiSource`, nên dùng được cho cả `BattleSim` lẫn bản chuyển từ `DefenseSim`.
 *
 * Năm thức thần dùng lưới 4×2. Mahoraga dùng lại bốn tấm 4×3 gốc cùng lớp ánh sáng riêng.
 */

type FrameMeta = { fw: number; fh: number; anchorX: number; anchorY: number; refHeight: number };
const FRAMES = megumiFrames as Record<string, FrameMeta>;

const DIR = 'assets/hero-art/units';
const sheetKey = (art: string, sheet = 'base') => 'shiki-' + art + (sheet === 'base' ? '' : '-' + sheet);
const ELEMENTS = 'spirit-elements';
const enum Glyph {
  Seal, Orb, Claw, Storm, Jet, Splash, Stag, Lotus, Wheel, Rush, Fault, Judgement,
}

/** Những gì bộ vẽ cần biết về một thức thần (đơn vị Đấu trường có sẵn mọi trường này). */
export interface ShikiUnitLike {
  id: number;
  shiki: ShikigamiId | null;
  /** null: boss Ải Thu Phục (vẽ to hơn). */
  ownerId: number | null;
  /** 'hero' là phe ta (vòng tím), khác là phe địch (vòng đỏ). */
  team: string;
  x: number;
  y: number;
  facing: number;
  alive: boolean;
  moving: boolean;
  moveSince: number;
  hurtAt: number;
  /** Trấn Bóng của Megumi đang cường hóa tới mốc này (vẽ hào quang tím). */
  empowerUntil: number;
  action: { kind: string; start: number; end: number; hand?: string } | null;
}

export interface ShikiSource {
  readonly units: readonly ShikiUnitLike[];
  unit(id: number): ShikiUnitLike | undefined;
  /** Thức thần người chơi đang điều khiển (vòng vàng), null nếu không có. */
  pilotUnit(): ShikiUnitLike | null;
  /** Mức Thích Nghi (0..0.95) để vẽ bánh xe Mahoraga. */
  adaptLevel(u: ShikiUnitLike): number;
}

/** Các sự kiện bộ vẽ thức thần xử lý (cùng dạng ở cả hai trận). */
export type ShikiEvent =
  | { type: 'shiki'; unit: number; shiki: ShikigamiId; on: boolean }
  | { type: 'orb'; x: number; y: number; toX: number; toY: number; travel: number }
  | { type: 'shikiFx'; shiki: ShikigamiId; fx: ShikiFxKind; points: { x: number; y: number }[] }
  | { type: 'adapt'; unit: number; level: number; parry?: boolean }
  | { type: 'totality'; unit: number; stacks: number };

/** Tan thành vũng bóng (ms), rồi mờ hẳn. */
const DEATH_MS = 760;
const FLIGHT_HEIGHT = 116;
const VANISH_MS = 320;

export function preloadShikigami(scene: Phaser.Scene, only?: readonly ShikigamiId[]): void {
  if (!hasOrQueued(scene, ELEMENTS)) {
    scene.load.spritesheet(ELEMENTS, 'assets/hero-art/spirits/elements.webp', { frameWidth: 256, frameHeight: 256 });
  }
  for (const id of only ?? SHIKIGAMI_IDS) {
    const art = SHIKIGAMI[id].art;
    const m = FRAMES[art];
    if (!m) continue;
    if (id === 'mahoraga') {
      for (const sheet of megumiFrames.mahoraga.sheets) preloadGuardian(scene, sheetKey(art, sheet), sheet, m.fw);
      continue;
    }
    const key = sheetKey(art);
    if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, `${DIR}/${art}.webp`, { frameWidth: m.fw, frameHeight: m.fh });
  }
}

/** Chiều cao vẽ của một thức thần (để đặt thanh máu và số sát thương). */
export function shikiHeight(u: ShikiUnitLike): number {
  if (!u.shiki) return 0;
  const d = SHIKIGAMI[u.shiki];
  const m = FRAMES[d.art];
  return (m?.refHeight ?? 180) * d.scale * (u.ownerId === null ? BOSS_SCALE : 1) + (d.flying ? FLIGHT_HEIGHT : 0);
}

interface View {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Image;
  wheel: Phaser.GameObjects.Image | null;
  /** Hào quang tím sau lưng khi được Trấn Bóng cường hóa. */
  aura: Phaser.GameObjects.Image;
  spawnAt: number;
  goneAt: number;
  dead: boolean;
  wheelPulse: number;
  /** Lúc tạo bóng mờ gần nhất khi Mahoraga lao (Lao Húc). */
  ghostAt: number;
}

interface Streak {
  g: Phaser.GameObjects.Graphics;
  born: number;
  life: number;
  draw: (g: Phaser.GameObjects.Graphics, u: number) => void;
}

export class ShikigamiRenderer {
  private views = new Map<number, View>();
  private streaks: Streak[] = [];
  private marks: { im: Phaser.GameObjects.Image; born: number; duration: number; width: number; height: number; spin: number }[] = [];
  private now = 0;

  /** `sizeMult`: cỡ so với Đấu trường (Bảo vệ thành vẽ tướng nhỏ hơn một chút). */
  constructor(
    private scene: Phaser.Scene,
    private fx: FightFx,
    private sizeMult = 1,
  ) {}

  /** Thức thần vừa ngã xuống (sự kiện `death`): phát hoạt ảnh tan thành vũng bóng thay vì mờ đi. */
  markDead(id: number): void {
    const v = this.views.get(id);
    if (v) {
      this.glow(Glyph.Seal, v.ring.x, v.ring.y, 172, 54, DEATH_MS);
      v.dead = true;
      v.goneAt = this.now;
    }
  }

  handleEvent(sim: ShikiSource, e: ShikiEvent): void {
    switch (e.type) {
      case 'shiki': {
        const u = sim.unit(e.unit);
        if (!u) break;
        const color = SHIKIGAMI[e.shiki].color;
        this.fx.groundRing(u.x, u.y + 2, e.on ? 1.2 : 0.8, e.on ? 0x2a1d55 : color, 0, 0.9);
        if (e.on) this.glow(Glyph.Seal, u.x, u.y, 205, 75, 575);
        if (e.on) this.fx.groundRing(u.x, u.y + 2, 0.7, 0x7a5cff, 60, 0.8);
        break;
      }
      case 'orb':
        this.orb(e.x, e.y, e.toX, e.toY, e.travel);
        break;
      case 'shikiFx':
        this.playFx(e);
        break;
      case 'adapt': {
        const u = sim.unit(e.unit);
        if (!u) break;
        const v = this.views.get(u.id);
        if (v) v.wheelPulse = this.now;
        this.fx.groundRing(u.x, u.y + 2, 1.3, 0xffd36a, 0, 0.9);
        this.fx.number(u.x, u.y - shikiHeight(u) - 34, `${e.parry ? 'Thích nghi Tá Lực' : 'Thích nghi'} ${Math.round(e.level * 100)}%`, 'shield', '#ffd36a');
        break;
      }
      case 'totality': {
        const u = sim.unit(e.unit);
        if (u) this.fx.number(u.x, u.y - 200, `Kế Thừa ${e.stacks} tầng`, 'shield', '#b9a3ff');
        break;
      }
    }
  }

  /** Tái sử dụng các lớp sáng và chạy theo đồng hồ trận, kể cả khi tạm dừng. */
  private glow(frame: Glyph, x: number, y: number, width: number, height: number, duration: number, spin = 0) {
    if (this.fx.reduced || !this.scene.textures.exists(ELEMENTS)) return;
    let mark = this.marks.find(m => !m.im.visible);
    if (!mark) {
      if (this.marks.length >= (this.scene.scale.width < 820 ? 5 : 9)) return;
      const im = this.scene.add.image(x, y, ELEMENTS, frame).setBlendMode('SCREEN');
      mark = { im, born: this.now, duration, width, height, spin };
      this.marks.push(mark);
    }
    Object.assign(mark, { born: this.now, duration, width, height, spin });
    mark.im.setFrame(frame).setPosition(x, y).setAlpha(0).setVisible(true).setFlipX(width < 0)
      .setDepth(frame === Glyph.Seal || frame === Glyph.Wheel ? -2 : 4650);
  }

  private playFx(e: Extract<ShikiEvent, { type: 'shikiFx' }>): void {
    const p = e.points;
    const color = SHIKIGAMI[e.shiki].color;
    if (!p.length) return;
    const { x, y } = p[0];
    const dir = p[1] && p[1].x < x ? -1 : 1;
    switch (e.fx) {
      case 'chain':
        for (const q of p.slice(1)) this.glow(Glyph.Storm, q.x, q.y, 98, 98, 340, .66);
        this.line(p, 0xbfe4ff, 4, 260, true);
        this.line(p, 0xffffff, 1.5, 200, true);
        for (const q of p.slice(1)) this.fx.groundRing(q.x, q.y + 60, 0.5, 0x8fc8ff, 0, 0.8);
        break;
      case 'tongue':
        this.glow(Glyph.Lotus, p[1].x, p[1].y, 76, 68, 320);
        this.line(p, 0xe27a8e, 6, 300, false);
        break;
      case 'water':
        this.glow(Glyph.Jet, (x + p[1].x) / 2, y, dir * (Math.abs(x - p[1].x) + 65), 145, 490);
        this.glow(Glyph.Splash, p[1].x, p[1].y - 8, 160, 148, 560);
        this.line(p, 0xbfe0ff, this.fx.reduced ? 8 : 2, 380, false);
        break;
      case 'wave':
        this.glow(Glyph.Lotus, x, y - 54, 187, 148, 615);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.6, color, 0, 0.9);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.1, 0x2a1d55, 80, 0.8);
        break;
      case 'stomp':
        this.glow(Glyph.Splash, x, y - 68, 215, 175, 490);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.3, 0x5b8bd6, 0, 0.9);
        this.fx.dust(p[0].x, p[0].y, 6, 1, 0);
        break;
      case 'howl':
        this.glow(Glyph.Claw, x, y - 95, 155, 142, 425);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.5, 0xdfe6f2, 0, 0.7);
        break;
      case 'heal':
        this.glow(Glyph.Stag, x, y - 115, 166, 157, 650);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.2, 0x9ff0c0, 0, 0.85);
        break;
      case 'rush':
        this.glow(Glyph.Rush, (x + p[1].x) / 2, y - 76, dir * Math.max(220, Math.abs(x - p[1].x)), 156, 340);
        this.line(p, 0xffd36a, 10, 300, false);
        this.fx.dust(p[0].x, p[0].y, 5, 1, -Math.sign(p[1].x - p[0].x));
        this.fx.dust(p[1].x, p[1].y, 6, 1.1, Math.sign(p[1].x - p[0].x));
        break;
      case 'slam':
        this.glow(Glyph.Fault, x, y - 88, 319, 225, 480);
        this.fx.groundRing(p[0].x, p[0].y + 2, 2.0, 0xffd36a, 0, 0.9);
        this.fx.groundCrack(p[0].x - 160, p[0].x + 160, p[0].y - 10, p[0].y + 10, 1);
        this.fx.rocks(p[0].x, p[0].y, 8, 0, 1.2);
        this.fx.dust(p[0].x, p[0].y, 10, 1.4, 0);
        if (!this.fx.reduced && fightSettings().shake) this.scene.cameras.main.shake(200, 0.008);
        break;
      case 'charge':
        this.glow(Glyph.Wheel, x, y - 118, 310, 310, 810, 1.3);
        // Gồng Phán Xét: vòng vàng co dần về chân, tia sáng tụ quanh thân.
        this.fx.groundRing(p[0].x, p[0].y + 2, 2.2, 0xffd36a, 0, 0.8);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.5, 0xfff1b0, 220, 0.8);
        this.fx.groundRing(p[0].x, p[0].y + 2, 0.9, 0xffffff, 440, 0.9);
        break;
      case 'judgement':
        this.glow(Glyph.Judgement, x, y - 158, 215, 385, 555);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.6, 0xfff1b0, 0, 1);
        this.fx.spark(p[0].x, p[0].y - 80, 'R', 2.2, 1);
        if (!this.fx.reduced && fightSettings().shake) this.scene.cameras.main.shake(160, 0.006);
        break;
    }
  }

  /** Cầu bóng của Megumi: viên tối viền tím bay tới mục tiêu. */
  private orb(x: number, y: number, toX: number, toY: number, travel: number): void {
    const core = this.scene.add.image(x, y, 'fx-flare').setTint(0x2a1d55).setScale(0.32).setDepth(4700);
    const rim = this.scene.add.image(x, y, ELEMENTS, Glyph.Orb).setBlendMode('SCREEN').setOrigin(.84, .5)
      .setRotation(Math.atan2(toY - y, toX - x)).setDisplaySize(this.fx.reduced ? 55 : 108, 58).setDepth(4699);
    this.scene.tweens.add({
      targets: [core, rim],
      x: toX,
      y: toY,
      duration: Math.max(60, travel),
      onComplete: () => {
        core.destroy();
        rim.destroy();
        this.fx.groundRing(toX, toY + 70, 0.45, 0x7a5cff, 0, 0.8);
      },
    });
  }

  private line(p: { x: number; y: number }[], color: number, width: number, life: number, jagged: boolean): void {
    if (p.length < 2) return;
    const g = this.scene.add.graphics().setDepth(4700).setBlendMode('ADD');
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < p.length - 1; i++) {
      pts.push(p[i]);
      if (jagged) {
        for (let k = 1; k < 4; k++) {
          const t = k / 4;
          pts.push({ x: p[i].x + (p[i + 1].x - p[i].x) * t + (Math.random() - 0.5) * 26, y: p[i].y + (p[i + 1].y - p[i].y) * t + (Math.random() - 0.5) * 26 });
        }
      }
    }
    pts.push(p[p.length - 1]);
    this.streaks.push({
      g,
      born: this.now,
      life,
      draw: (gr, u) => {
        gr.clear();
        gr.lineStyle(width * (1 - u * 0.5), color, 1 - u);
        gr.beginPath();
        gr.moveTo(pts[0].x, pts[0].y);
        for (const q of pts.slice(1)) gr.lineTo(q.x, q.y);
        gr.strokePath();
      },
    });
  }

  update(sim: ShikiSource, vis: number): void {
    this.now = vis;
    for (const m of this.marks) {
      if (!m.im.visible) continue;
      const t = (vis - m.born) / m.duration;
      if (t < 0 || t >= 1 || this.fx.reduced) { m.im.setVisible(false); continue; }
      const scale = 1 - .53 * (1 - t) ** 4;
      m.im.setDisplaySize(Math.abs(m.width) * scale, m.height * scale).setRotation(m.spin * t)
        .setAlpha(.86 * Math.min(1, t * 9, (1 - t) * 1.75));
    }
    const seen = new Set<number>();
    for (const u of sim.units) {
      if (!u.shiki) continue;
      let v = this.views.get(u.id);
      if (!v) {
        if (!u.alive) continue;
        v = this.makeView(u, vis);
        this.views.set(u.id, v);
      }
      seen.add(u.id);
      if (!u.alive && v.goneAt < 0) v.goneAt = vis;
      this.drawUnit(sim, u, v, vis);
    }
    for (const [id, v] of this.views) {
      const gone = v.goneAt >= 0 && vis - v.goneAt > (v.dead ? DEATH_MS + 500 : VANISH_MS);
      if (!seen.has(id) || gone) {
        v.sprite.destroy();
        v.shadow.destroy();
        v.ring.destroy();
        v.wheel?.destroy();
        v.aura.destroy();
        this.views.delete(id);
      }
    }
    this.streaks = this.streaks.filter((s) => {
      const u = (vis - s.born) / s.life;
      if (u >= 1 || u < 0) {
        s.g.destroy();
        return false;
      }
      s.draw(s.g, u);
      return true;
    });
  }

  private makeView(u: ShikiUnitLike, vis: number): View {
    const art = SHIKIGAMI[u.shiki!].art;
    const key = sheetKey(art);
    const sprite = this.scene.add.sprite(u.x, u.y, this.scene.textures.exists(key) ? key : '__DEFAULT', 0);
    const shadow = this.scene.add.image(u.x, u.y, 'fx-shadow').setAlpha(0.5);
    const ring = this.scene.add
      .image(u.x, u.y, 'fx-ring')
      .setTint(u.team === 'hero' ? 0x7a5cff : 0xe0525a)
      .setBlendMode('ADD')
      .setAlpha(0.35);
    const wheel = u.shiki === 'mahoraga' ? this.scene.add.image(u.x, u.y, 'fx-flare').setTint(0xffbd43).setBlendMode('ADD') : null;
    const aura = this.scene.add.image(u.x, u.y, 'fx-flare').setTint(0x8f6bff).setBlendMode('ADD').setAlpha(0);
    return { sprite, shadow, ring, wheel, aura, spawnAt: vis, goneAt: -1, dead: false, wheelPulse: -1e9, ghostAt: -1e9 };
  }

  private drawUnit(sim: ShikiSource, u: ShikiUnitLike, v: View, vis: number): void {
    const id = u.shiki!;
    const d = SHIKIGAMI[id];
    const m = FRAMES[d.art];
    const boss = u.ownerId === null;
    const falling = v.dead ? Math.min(1, (vis - v.goneAt) / DEATH_MS) : 0;
    const guardian = id === 'mahoraga'
      ? guardianPose(u.action, vis, u.moving, u.moveSince, u.hurtAt, v.dead ? falling : -1) : null;
    const desired = sheetKey(d.art, guardian?.sheet);
    const key = this.scene.textures.exists(desired) ? desired : sheetKey(d.art);
    if (!this.scene.textures.exists(key)) return;
    const frame = key !== desired ? 0 : guardian?.frame ?? spiritPose(id, u.action, vis, u.moving, u.moveSince, u.hurtAt, v.dead);
    const live = u.action && vis < u.action.end ? u.action : null;
    const ms = live ? Math.max(0, vis - live.start) : 0;
    const ext = live?.kind === 'shikiFlurry' ? sampleMahoragaFlurry(ms).ext : 0;
    const rush = live?.kind === 'mahoRush' && ms >= 300 && ms < 460;
    const jump = live?.kind === 'mahoSlam' && ms >= 250 && ms < 560 ? 110 * Math.sin(Math.PI * (ms - 250) / 310) : 0;
    const bound = id === 'toad' && u.moving && !live ? 19 * Math.max(0, Math.sin((vis - u.moveSince - 55) * Math.PI / 220)) : 0;
    const spawnT = Math.min(1, (vis - v.spawnAt) / 420);
    const scale = d.scale * this.sizeMult * (boss ? BOSS_SCALE : 1) * (0.55 + 0.45 * spawnT);
    const lift = (d.flying ? FLIGHT_HEIGHT + 6 * Math.sin(vis / 240 + u.id) : 0) + (jump + bound - 12 * falling) * this.sizeMult;
    let alpha = spawnT;
    if (v.goneAt >= 0) {
      const age = vis - v.goneAt;
      alpha = v.dead ? 1 - falling : Math.max(0, 1 - age / VANISH_MS);
    }
    // Dành lớp trước cho người triệu hồi. Để Nue bay trên đội hình, không đổi vị trí tính sát thương.
    const owner = u.ownerId === null ? undefined : sim.unit(u.ownerId);
    const behind = owner && Math.abs(u.x - owner.x) < (id === 'maxElephant' ? 140 : 92);
    const depth = d.flying ? 1120 : behind ? Math.min(owner.y - .4, u.y + .2) : u.y + .2;
    const contact = guardian?.sheet === 'combo' && (frame === 2 || frame === 6);
    const newContact = contact && (v.sprite.texture.key !== key || Number(v.sprite.frame.name) !== frame);
    if (v.sprite.texture.key !== key) v.sprite.setTexture(key, frame);
    else if (Number(v.sprite.frame.name) !== frame) v.sprite.setFrame(frame);
    v.sprite
      .setOrigin(m.anchorX / m.fw, m.anchorY / m.fh)
      .setScale(scale)
      .setFlipX(u.facing < 0)
      .setPosition(u.x + 9 * ext * this.sizeMult * (u.facing < 0 ? -1 : 1), u.y - lift)
      .setRotation((.04 * ext - (guardian ? 0 : falling * .29)) * (u.facing < 0 ? -1 : 1))
      .setAlpha(alpha)
      .setDepth(depth);
    // Lao Húc: để lại bóng mờ vàng dọc đường lao.
    if (rush && !this.fx.reduced && vis - v.ghostAt > 35) {
      v.ghostAt = vis;
      const g = this.scene.add
        .image(u.x, u.y - lift, key, frame)
        .setOrigin(m.anchorX / m.fw, m.anchorY / m.fh)
        .setScale(scale)
        .setFlipX(u.facing < 0)
        .setRotation(v.sprite.rotation)
        .setTint(0xffd36a)
        .setBlendMode('ADD')
        .setAlpha(0.55)
        .setDepth(u.y + 0.1);
      this.scene.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
    }
    const hurt = vis - u.hurtAt;
    // Loé nhẹ khi trúng đòn: ngắn để con bị đánh liên tục (boss) không đổi màu suốt trận.
    if (u.alive && hurt >= 0 && hurt < 70) v.sprite.setTint(0xffd6d6);
    else v.sprite.clearTint();
    const w = m.fw * scale * 0.55;
    v.shadow.setPosition(u.x, u.y + 2).setDisplaySize(w, w * 0.28).setAlpha(0.5 * alpha * (d.flying ? 0.6 : 1)).setDepth(u.y - 1);
    // Đang được người chơi điều khiển: vòng vàng sáng dưới chân như vòng chọn tướng.
    const piloted = sim.pilotUnit() === u;
    v.ring
      .setTint(piloted ? 0xffd36a : u.team === 'hero' ? 0x7a5cff : 0xe0525a)
      .setPosition(u.x, u.y + 2)
      .setDisplaySize(w * 1.1, w * 0.32)
      .setAlpha((piloted ? 0.75 + 0.2 * Math.sin(vis / 180) : 0.3) * alpha)
      .setDepth(u.y - 0.9);
    const empowered = u.alive && vis < u.empowerUntil;
    v.aura.setVisible(empowered);
    if (empowered) {
      const tall = m.refHeight * scale;
      v.aura
        .setPosition(u.x, u.y - lift - tall * 0.48)
        .setDisplaySize(w * 2.1, tall * 1.6)
        .setAlpha((0.82 + 0.18 * Math.sin(vis / 130)) * alpha)
        .setDepth(u.y - 0.5);
      v.ring.setAlpha((0.8 + 0.2 * Math.sin(vis / 130)) * alpha);
    }
    if (v.wheel && guardian) {
      // Vệt sáng bám vào chính bánh xe trên tranh khi chạy, bay, xoay mình và đổi hướng.
      const dir = u.facing < 0 ? -1 : 1;
      const level = sim.adaptLevel(u);
      const pulse = Math.max(0, 1 - (vis - v.wheelPulse) / 500);
      const [cx, cy] = guardian.wheel;
      const dx = dir * (cx - m.anchorX) * scale;
      const dy = (cy - m.anchorY) * scale;
      const cos = Math.cos(v.sprite.rotation), sin = Math.sin(v.sprite.rotation);
      v.wheel.setVisible(!this.fx.reduced && !v.dead && key === desired)
        .setPosition(v.sprite.x + dx * cos - dy * sin, v.sprite.y + dx * sin + dy * cos)
        .setDisplaySize((122 + pulse * 65) * scale, (63 + pulse * 45) * scale)
        .setAlpha((.32 + .19 * level + .05 * Math.sin(vis / 250) + .39 * pulse) * alpha)
        .setDepth(depth + .01);
      if (newContact) {
        this.glow(Glyph.Rush, v.sprite.x + dir * 105 * scale, v.sprite.y - (frame === 2 ? 150 : 144) * scale,
          dir * 132 * scale, 58 * scale, 135);
      }
    }
  }

  destroy(): void {
    for (const v of this.views.values()) {
      v.sprite.destroy();
      v.shadow.destroy();
      v.ring.destroy();
      v.wheel?.destroy();
      v.aura.destroy();
    }
    this.views.clear();
    for (const mark of this.marks) mark.im.destroy();
    this.marks = [];
    for (const s of this.streaks) s.g.destroy();
    this.streaks = [];
  }
}
