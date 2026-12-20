import type Phaser from 'phaser';
import { SHIKIGAMI, SHIKIGAMI_IDS, TAMING_BOSS_SCALE as BOSS_SCALE, type ShikigamiId } from '../config/megumi';
import megumiFrames from '../config/megumiFrames.json';
import type { ShikiFxKind } from './BattleSim';
import { sampleMahoragaFlurry } from './mahoragaFlurry';
import { hasOrQueued } from './loadGuard';
import type { FightFx } from './FightFx';

/**
 * Vẽ thức thần của Megumi và boss Ải Thu Phục trên sân Đấu trường, Bảo vệ thành và Công thành.
 * Bộ vẽ chỉ đọc qua `ShikiSource`, nên dùng được cho cả `BattleSim` lẫn bản chuyển từ `DefenseSim`.
 *
 * Tranh (cắt bằng `npm run megumi`, ô 300×300, 4 cột × 3 hàng, điểm neo ở chân):
 * - `<art>_base`: đứng (0..3), di chuyển (4..7), đánh (8..11).
 * - `<art>_extra`: trúng đòn (0..3), tan thành vũng bóng (4..7), chiêu riêng (8..11).
 * - `mahoraga_combo`: đấm tay phải (0..3), tay trái (4..7), thu thế (11).
 *   Đòn liên hoàn xen kẽ khung của từng tay; khung 8..10 vẽ sẵn nhiều nắm đấm mờ nên không dùng.
 *
 * Hiệu ứng chiêu (sét, lưỡi, nước, cầu bóng) vẽ bằng hình khối trong code: chưa có tranh hiệu ứng riêng.
 */

type FrameMeta = { fw: number; fh: number; anchorX: number; anchorY: number; refHeight: number; sheets: string[] };
const FRAMES = megumiFrames as Record<string, FrameMeta>;

const DIR = 'assets/heroes/megumi/shiki';
const sheetKey = (art: string, sheet: string) => `shiki-${art}-${sheet}`;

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
const VANISH_MS = 320;

export function preloadShikigami(scene: Phaser.Scene, only?: readonly ShikigamiId[]): void {
  for (const id of only ?? SHIKIGAMI_IDS) {
    const art = SHIKIGAMI[id].art;
    const m = FRAMES[art];
    if (!m) continue;
    for (const sh of m.sheets) {
      const key = sheetKey(art, sh);
      if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, `${DIR}/${art}_${sh}.webp`, { frameWidth: m.fw, frameHeight: m.fh });
    }
  }
}

/** Chiều cao vẽ của một thức thần (để đặt thanh máu và số sát thương). */
export function shikiHeight(u: ShikiUnitLike): number {
  if (!u.shiki) return 0;
  const d = SHIKIGAMI[u.shiki];
  const m = FRAMES[d.art];
  return (m?.refHeight ?? 180) * d.scale * (u.ownerId === null ? BOSS_SCALE : 1) + (d.flying ? 40 : 0);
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
        if (e.on) this.fx.groundRing(u.x, u.y + 2, 0.7, 0x7a5cff, 60, 0.8);
        break;
      }
      case 'orb':
        this.orb(e.x, e.y, e.toX, e.toY, e.travel);
        break;
      case 'shikiFx':
        this.playFx(sim, e);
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

  private playFx(sim: ShikiSource, e: Extract<ShikiEvent, { type: 'shikiFx' }>): void {
    const p = e.points;
    const color = SHIKIGAMI[e.shiki].color;
    switch (e.fx) {
      case 'chain':
        this.line(p, 0xbfe4ff, 4, 260, true);
        this.line(p, 0xffffff, 1.5, 200, true);
        for (const q of p.slice(1)) this.fx.groundRing(q.x, q.y + 60, 0.5, 0x8fc8ff, 0, 0.8);
        break;
      case 'tongue':
        this.line(p, 0xe27a8e, 6, 300, false);
        break;
      case 'water':
        this.line(p, 0x5b8bd6, 22, 420, false);
        this.line(p, 0xbfe0ff, 8, 380, false);
        break;
      case 'wave':
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.6, color, 0, 0.9);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.1, 0x2a1d55, 80, 0.8);
        break;
      case 'stomp':
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.3, 0x5b8bd6, 0, 0.9);
        this.fx.dust(p[0].x, p[0].y, 6, 1, 0);
        break;
      case 'howl':
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.5, 0xdfe6f2, 0, 0.7);
        break;
      case 'heal':
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.2, 0x9ff0c0, 0, 0.85);
        break;
      case 'rush':
        this.line(p, 0xffd36a, 10, 300, false);
        this.fx.dust(p[0].x, p[0].y, 5, 1, -Math.sign(p[1].x - p[0].x));
        this.fx.dust(p[1].x, p[1].y, 6, 1.1, Math.sign(p[1].x - p[0].x));
        break;
      case 'slam':
        this.fx.groundRing(p[0].x, p[0].y + 2, 2.0, 0xffd36a, 0, 0.9);
        this.fx.groundCrack(p[0].x - 160, p[0].x + 160, p[0].y - 10, p[0].y + 10, 1);
        this.fx.rocks(p[0].x, p[0].y, 8, 0, 1.2);
        this.fx.dust(p[0].x, p[0].y, 10, 1.4, 0);
        this.scene.cameras.main.shake(200, 0.008);
        break;
      case 'charge':
        // Gồng Phán Xét: vòng vàng co dần về chân, tia sáng tụ quanh thân.
        this.fx.groundRing(p[0].x, p[0].y + 2, 2.2, 0xffd36a, 0, 0.8);
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.5, 0xfff1b0, 220, 0.8);
        this.fx.groundRing(p[0].x, p[0].y + 2, 0.9, 0xffffff, 440, 0.9);
        break;
      case 'judgement':
        this.fx.groundRing(p[0].x, p[0].y + 2, 1.6, 0xfff1b0, 0, 1);
        this.fx.spark(p[0].x, p[0].y - 80, 'R', 2.2, 1);
        this.scene.cameras.main.shake(160, 0.006);
        break;
    }
    void sim;
  }

  /** Cầu bóng của Megumi: viên tối viền tím bay tới mục tiêu. */
  private orb(x: number, y: number, toX: number, toY: number, travel: number): void {
    const core = this.scene.add.image(x, y, 'fx-flare').setTint(0x2a1d55).setScale(0.32).setDepth(4700);
    const rim = this.scene.add.image(x, y, 'fx-flare').setTint(0x9b7bff).setBlendMode('ADD').setScale(0.42).setAlpha(0.8).setDepth(4699);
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
    const key = sheetKey(art, 'base');
    const sprite = this.scene.add.sprite(u.x, u.y, this.scene.textures.exists(key) ? key : '__DEFAULT', 0);
    const shadow = this.scene.add.image(u.x, u.y, 'fx-shadow').setAlpha(0.5);
    const ring = this.scene.add
      .image(u.x, u.y, 'fx-ring')
      .setTint(u.team === 'hero' ? 0x7a5cff : 0xe0525a)
      .setBlendMode('ADD')
      .setAlpha(0.35);
    const wheel = u.shiki === 'mahoraga' ? this.scene.add.image(u.x, u.y, 'fx-flare').setTint(0xffd36a).setBlendMode('ADD') : null;
    const aura = this.scene.add.image(u.x, u.y, 'fx-flare').setTint(0x8f6bff).setBlendMode('ADD').setAlpha(0);
    return { sprite, shadow, ring, wheel, aura, spawnAt: vis, goneAt: -1, dead: false, wheelPulse: -1e9, ghostAt: -1e9 };
  }

  /**
   * Chuyển động thân người trong chiêu Mahoraga, chồng lên khung hình: độ nhấc (nhảy), phóng to (gồng),
   * nghiêng người (lao), ánh vàng (Phán Xét) và bóng mờ khi lao.
   */
  private pose(u: ShikiUnitLike, vis: number): { lift: number; grow: number; lean: number; push: number; glow: number; ghost: boolean } {
    const none = { lift: 0, grow: 1, lean: 0, push: 0, glow: 0, ghost: false };
    const a = u.action;
    if (!a || vis >= a.end) return none;
    const ms = vis - a.start;
    if (a.kind === 'shikiFlurry') {
      // Mỗi cú đấm người chồm tới rồi thu về, như nhịp đấm của Kael.
      const { ext } = sampleMahoragaFlurry(ms);
      return { ...none, lean: 0.04 * ext, push: 9 * ext };
    }
    if (this.scene.textures.exists(sheetKey('mahoraga', 'skills'))) {
      // Tấm chiêu đã vẽ sẵn tư thế và ánh sáng: không phóng to, nghiêng hay nhuộm màu thân để khỏi lệch với khung thường.
      if (a.kind === 'mahoRush') return { ...none, ghost: ms >= 300 && ms < 470 };
      if (a.kind === 'mahoSlam' && ms >= 250 && ms < 560) return { ...none, lift: 110 * Math.sin((Math.PI * (ms - 250)) / 310) };
      return none;
    }
    if (a.kind === 'mahoRush') {
      if (ms < 300) return { ...none, lift: -4 * Math.min(1, ms / 200), lean: -0.06 * Math.min(1, ms / 200) };
      if (ms < 470) return { ...none, lean: 0.16, ghost: true };
      return none;
    }
    if (a.kind === 'mahoSlam') {
      if (ms < 250) return { ...none, grow: 1 - 0.04 * (ms / 250) };
      if (ms < 560) {
        // Cung nhảy: lên nhanh tới đỉnh 110 px rồi lao xuống.
        const k = (ms - 250) / 310;
        return { ...none, lift: 110 * Math.sin(Math.PI * k) * (k < 0.5 ? 1 : 1 - 0.25 * (k - 0.5)), lean: 0.05 };
      }
      if (ms < 640) return { ...none, grow: 1 + 0.05 * (1 - (ms - 560) / 80) };
      return none;
    }
    if (a.kind === 'mahoJudge') {
      if (ms < 720) {
        const k = Math.min(1, ms / 620);
        return { ...none, grow: 1 + 0.12 * k, glow: k * (0.75 + 0.25 * Math.sin(ms / 45)), lift: 4 * k };
      }
      if (ms < 900) return { ...none, grow: 1.12 - 0.12 * ((ms - 720) / 180), lean: 0.08, glow: 1 - (ms - 720) / 180 };
      return none;
    }
    return none;
  }

  /**
   * Khung hình 3 chiêu Mahoraga từ tấm `mahoraga_skills` (4×3): hàng 1 Lao Húc (gồng, lao, húc, thu thế),
   * hàng 2 Dậm Đất (bật nhảy, trên không, giáng xuống, quỳ dậy), hàng 3 Phán Xét (gồng bánh xe, đấm, giữ thế).
   * Mốc thời gian khớp `castMahoraga` trong BattleSim. Chưa có tấm thì ghép tạm từ tấm thường và tấm combo.
   */
  private mahoragaSkillFrame(kind: 'mahoRush' | 'mahoSlam' | 'mahoJudge', ms: number): { sheet: string; frame: number } {
    const has = this.scene.textures.exists(sheetKey('mahoraga', 'skills'));
    if (kind === 'mahoRush') {
      if (has) return { sheet: 'skills', frame: ms < 300 ? 0 : ms < 460 ? 1 : ms < 620 ? 2 : 3 };
      if (ms < 300) return { sheet: 'extra', frame: 0 };
      if (ms < 460) return { sheet: 'base', frame: 4 + (Math.floor(ms / 40) % 4) };
      return { sheet: 'combo', frame: ms < 640 ? 6 : 7 };
    }
    if (kind === 'mahoSlam') {
      if (has) return { sheet: 'skills', frame: ms < 250 ? 4 : ms < 560 ? 5 : ms < 780 ? 6 : 7 };
      if (ms < 560) return { sheet: 'combo', frame: ms < 380 ? 0 : 4 };
      return { sheet: 'base', frame: ms < 660 ? 8 : 9 };
    }
    if (has) return { sheet: 'skills', frame: ms < 720 ? 8 : ms < 940 ? 9 : 10 };
    if (ms < 720) return { sheet: 'extra', frame: 8 + (Math.floor(ms / 180) % 2) };
    return { sheet: 'combo', frame: ms < 960 ? 2 : 3 };
  }

  private pick(u: ShikiUnitLike, v: View, vis: number): { sheet: string; frame: number } {
    if (v.goneAt >= 0 && v.dead) {
      const t = Math.min(0.999, (vis - v.goneAt) / DEATH_MS);
      return { sheet: 'extra', frame: 4 + Math.floor(t * 4) };
    }
    const a = u.action;
    if (a && vis < a.end && a.kind !== 'shikiSpawn') {
      const t = Math.max(0, Math.min(0.999, (vis - a.start) / Math.max(1, a.end - a.start)));
      if (a.kind === 'shikiAttack') return { sheet: 'base', frame: 8 + Math.floor(t * 4) };
      if (a.kind === 'shikiSpecial') return { sheet: 'extra', frame: 8 + Math.floor(t * 4) };
      if (a.kind === 'mahoRush' || a.kind === 'mahoSlam' || a.kind === 'mahoJudge') return this.mahoragaSkillFrame(a.kind, vis - a.start);
      if (a.kind === 'shikiPunch') return { sheet: 'combo', frame: (a.hand === 'L' ? 4 : 0) + Math.floor(t * 4) };
      if (a.kind === 'shikiFlurry') return { sheet: 'combo', frame: sampleMahoragaFlurry(vis - a.start).frame };
    }
    const hurt = vis - u.hurtAt;
    if (u.alive && hurt >= 0 && hurt < 260) return { sheet: 'extra', frame: Math.min(3, Math.floor(hurt / 65)) };
    if (u.moving) return { sheet: 'base', frame: 4 + (Math.floor((vis - u.moveSince) / 110) % 4) };
    return { sheet: 'base', frame: Math.floor(vis / 170) % 4 };
  }

  private drawUnit(sim: ShikiSource, u: ShikiUnitLike, v: View, vis: number): void {
    const d = SHIKIGAMI[u.shiki!];
    const m = FRAMES[d.art];
    const boss = u.ownerId === null;
    let { sheet, frame } = this.pick(u, v, vis);
    let key = sheetKey(d.art, sheet);
    if (!this.scene.textures.exists(key)) {
      key = sheetKey(d.art, 'base');
      if (sheet === 'combo') frame = 8 + (frame % 4);
      else if (sheet === 'extra') frame = 0;
    }
    if (!this.scene.textures.exists(key)) return;
    const spawnT = Math.min(1, (vis - v.spawnAt) / 420);
    const pose = this.pose(u, vis);
    const scale = d.scale * this.sizeMult * (boss ? BOSS_SCALE : 1) * (0.55 + 0.45 * spawnT) * pose.grow;
    const lift = (d.flying ? 40 + 6 * Math.sin(vis / 240 + u.id) : 0) + pose.lift;
    let alpha = spawnT;
    if (v.goneAt >= 0) {
      const age = vis - v.goneAt;
      alpha = v.dead ? (age < DEATH_MS ? 1 : Math.max(0, 1 - (age - DEATH_MS) / 500)) : Math.max(0, 1 - age / VANISH_MS);
    }
    v.sprite
      .setTexture(key, frame)
      .setOrigin(m.anchorX / m.fw, m.anchorY / m.fh)
      .setScale(scale)
      .setFlipX(u.facing < 0)
      .setPosition(u.x + pose.push * this.sizeMult * (u.facing < 0 ? -1 : 1), u.y - lift)
      .setRotation(pose.lean * (u.facing < 0 ? -1 : 1))
      .setAlpha(alpha)
      .setDepth(u.y + 0.2);
    // Lao Húc: để lại bóng mờ vàng dọc đường lao.
    if (pose.ghost && vis - v.ghostAt > 35) {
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
    if (pose.glow > 0) v.sprite.setTint((0xff << 16) | ((255 - Math.round(30 * pose.glow)) << 8) | (255 - Math.round(110 * pose.glow)));
    else if (u.alive && hurt >= 0 && hurt < 70) v.sprite.setTint(0xffd6d6);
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
    if (v.wheel) {
      // Bánh xe trên đầu Mahoraga sáng dần theo mức Thích Nghi, loé lên mỗi lần xoay một nấc.
      const level = sim.adaptLevel(u);
      const pulse = Math.max(0, 1 - (vis - v.wheelPulse) / 500);
      const top = u.y - lift - m.refHeight * scale * 0.98;
      v.wheel
        .setPosition(u.x, top)
        .setScale(0.28 + 0.12 * level + 0.25 * pulse)
        .setRotation(level * Math.PI * 2 + pulse * 0.8)
        .setAlpha((0.25 + 0.6 * level + 0.4 * pulse) * alpha)
        .setDepth(u.y + 0.3);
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
    for (const s of this.streaks) s.g.destroy();
    this.streaks = [];
  }
}
