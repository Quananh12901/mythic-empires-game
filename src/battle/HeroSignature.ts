import type Phaser from 'phaser';
import type { HeroId } from '../config/heroes';
import { isYang } from '../config/duongtien';
import { isGiant, type GiantForm } from '../config/giant';
import { HERO_LIGHT } from '../config/heroArt';
import { fightSettings } from './fightSettings';
import type { FightFx } from './FightFx';
import { heroVfx } from './heroes/heroVfx';
import { SpellArt } from './SpellArt';
import { crestTexture } from './heroCrest';

type Body = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
type Paint = Phaser.GameObjects.Graphics;
type Strike = { x: number; y: number; facing: number; heavy: boolean; born: number };
const clamp = (t: number) => Math.min(1, Math.max(0, t));
/** Hoa văn có trên dưới: chỉ đung đưa, không quay tròn. */
const SWAYS: ReadonlySet<HeroId> = new Set<HeroId>(['lubu', 'chucuoi', 'nguumavuong', 'giacatluong', 'duongtien', 'nhatthuc']);

/** Chỉ nhận tọa độ vẽ và mốc thời gian. Không tạo tween, đồng hồ hoặc đối tượng Phaser khi trúng đòn. */
export class HeroSignature {
  private crest: Phaser.GameObjects.Image;
  private reflection: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private trail: Paint;
  private impact: Paint;
  private strikes: Strike[] = [];
  private actor?: HeroId;
  private castAt = -Infinity;
  private duration = 0;
  private grand = false;
  private lastX = 0;
  private lastY = 0;
  private lastTime = -Infinity;
  private vx = 0;
  private vy = 0;
  private compact: boolean;
  private spells: SpellArt;
  private body?: Body;
  private size = 110;

  constructor(private scene: Phaser.Scene, private fx: FightFx) {
    this.reflection = scene.add.image(0, 0, '__DEFAULT').setDepth(0.1).setVisible(false);
    this.glow = scene.add.image(0, 0, 'fx-glow').setBlendMode('SCREEN').setDepth(0.2).setVisible(false);
    this.crest = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
    this.trail = scene.add.graphics();
    this.impact = scene.add.graphics().setDepth(4700);
    this.compact = Math.min(window.innerWidth, window.innerHeight) < 600 || window.matchMedia('(pointer: coarse)').matches;
    this.spells = new SpellArt(scene, this.compact);
  }

  /** Chiều cao tướng đang vẽ (px thế giới), để hiệu ứng trúng đòn đúng cỡ ở mọi sân. */
  get height(): number {
    return this.size;
  }

  clear() {
    this.spells.clear();
    this.crest.setVisible(false);
    this.reflection.setVisible(false);
    this.glow.setVisible(false);
    this.impact.clear();
    this.trail.clear();
    this.actor = undefined;
    this.body = undefined;
    this.strikes.length = 0;
    this.lastTime = this.castAt = -Infinity;
    this.vx = this.vy = 0;
  }

  private select(id: HeroId, t: number) {
    if (this.actor !== id || t < this.lastTime) {
      this.clear();
      this.actor = id;
      this.crest.setTexture(crestTexture(this.scene, id));
    }
  }

  cast(id: HeroId, t: number, action: string, user: { x: number; y: number; facing: number }, aim?: { x: number; y: number } | null, arena = true) {
    const face = user.facing < 0 ? -1 : 1;
    const own = heroVfx(id).cast?.(this.fx, {
      action, arena, x: user.x, y: user.y, facing: face, toX: aim?.x ?? user.x + face * 140, toY: aim?.y ?? user.y, h: this.size, body: this.body,
    });
    if (fightSettings().reducedFx || /basic$|staff|revert/i.test(action)) return;
    this.select(id, t);
    if (own) this.spells.clear();
    else this.spells.cast(action, t, user, aim);
    this.grand = /skill3|havoc|transform|ultimate|chase|diephamFists|saint2|swallow/i.test(action);
    this.duration = this.grand ? 1470 : 620;
    this.castAt = heroVfx(id).bare?.test(action) ? -Infinity : t;
  }

  hit(id: HeroId, t: number, x: number, y: number, facing: number, heavy: boolean) {
    if (fightSettings().reducedFx) return;
    this.select(id, t);
    // Gộp các đòn cùng vị trí để tránh lóe liên tục khi đánh nhiều mục tiêu.
    for (const s of this.strikes) if (t - s.born < 90 && Math.abs(s.x - x) + Math.abs(s.y - y) < 55) return;
    if (this.strikes.length >= (this.compact ? 2 : 4)) this.strikes.shift();
    this.strikes.push({ x, y, facing, heavy, born: t });
  }

  /**
   * `ground`: mặt đất dưới chân, vì thân có thể đang nhảy hoặc bay. `mirror`: sàn bóng, có hình phản chiếu.
   * `form`: số tầng tướng đang giữ (Kiếm Ý của Thanh Sương) và dạng khổng lồ (Dương Tiễn, La Hầu).
   */
  draw(id: HeroId, t: number, body: Body | undefined, size: number, ground: number, form: GiantForm & { pearl?: number } = {}, { warning = false, mirror: shiny = false } = {}) {
    if (!body?.visible || fightSettings().reducedFx) {
      if (this.actor) this.clear();
      if (heroVfx(id).resizes) {
        this.body = body?.visible ? body : undefined;
        this.size = Math.max(40, size);
      }
      return;
    }
    this.select(id, t);
    this.body = body;
    this.size = Math.max(40, size);
    const { edge, core } = HERO_LIGHT[id];
    const h = Math.max(55, Math.min(size, 210));
    const x = body.x, y = body.y - 0.55 * h;
    this.spells.draw(id, t, body, h, warning);
    const dt = t - this.lastTime;
    if (dt > 0 && dt < 200) heroVfx(id).frame?.(this.fx, { body, groundY: ground, h: this.size, t, dt, stacks: form.pearl, giant: isGiant(form), yang: isYang(form, t), eaten: form.eaten, blood: form.blood });
    if (dt > 200 || Math.abs(x - this.lastX) > h) {
      this.vx = this.vy = 0;
    } else if (dt > 0) {
      const weight = 1 - Math.exp(-dt / 74);
      this.vx += ((x - this.lastX) / dt - this.vx) * weight;
      this.vy += ((y - this.lastY) / dt - this.vy) * weight;
    }
    this.lastX = x;
    this.lastY = y;
    this.lastTime = t;

    const u = clamp((t - this.castAt) / Math.max(1, this.duration));
    const power = Math.min(1, u * 6, (1 - u) * 3.5);
    // Bóng phản chiếu dùng cùng khung vừa vẽ. Chiếu một lần qua mặt sàn,
    // giữ ánh sáng nằm sâu hơn vòng báo đòn, kể cả khi tướng nhảy.
    const lift = Math.max(0, ground - body.y);
    const mirror = this.reflection;
    mirror.setVisible(shiny && !warning && lift < h && !this.compact);
    if (mirror.visible) {
      if (mirror.frame !== body.frame) mirror.setTexture(body.texture.key, body.frame.name);
      mirror.setOrigin(body.originX, body.originY).setFlip(body.flipX, body.flipY)
        .setPosition(body.x, ground + 4 + lift * .42).setScale(body.scaleX, -body.scaleY * .42)
        .setAlpha(.145 * (1 - lift / h) * body.alpha);
    }
    this.glow.setVisible(power > .01 && !warning);
    if (this.glow.visible) this.glow.setPosition(x, ground).setTint(edge)
      .setDisplaySize(h * (1.32 + power), h * .55).setAlpha(power * .44);
    const rotation = SWAYS.has(id) ? Math.sin(t / 550) * 0.09 : t * (id === 'wukong' ? -0.001 : 0.00072);
    const scale = h * (1.18 + power * (this.grand ? 0.67 : 0.29) + 0.04 * Math.sin(t / 325));
    // Tướng tan vào bóng (Nhai Tí) thì hoa văn và vệt sáng cũng mờ theo.
    const opacity = (0.085 + (this.grand ? 0.39 : 0.28) * power) * (warning ? 0.72 : 1) * body.alpha;
    // Dạng khổng lồ đã có mặt trời hoặc nhật thực sau lưng.
    this.crest.setPosition(x, y - power * h * 0.11).setDepth(body.depth - 0.35)
      .setDisplaySize(scale, scale).setRotation(rotation).setAlpha(opacity).setVisible(!isGiant(form));

    const back = this.trail.clear().setDepth(body.depth - 0.21);
    // Vệt sáng theo đà di chuyển của tướng kể cả khi bật nhảy.
    const n = (this.compact ? 5 : 9) + (power > 0 ? 4 : 0);
    for (let i = 0; i < n; i++) {
      const age = (t / (740 + 77 * (i % 5)) + i * 0.618) % 1;
      const a = t / 560 + 2.4 * i;
      const dx = Math.cos(a) * h * (0.47 + power * 0.16);
      const sx = x + dx - this.vx * age * 190;
      const sy = Math.min(body.y - 22, y + h * (0.3 - 0.91 * age) - this.vy * age * 130);
      const light = Math.sin(age * Math.PI) * body.alpha;
      const len = (2 + 5 * power + (i % 3)) * light;
      back.fillStyle(i % 3 === 0 ? edge : core, (0.5 + 0.42 * power) * light)
        .fillTriangle(sx - 1.5, sy, sx + 1.5, sy, sx - this.vx * 26, sy - len - this.vy * 20);
      if (power > 0.2 && i % 3 === 1) star(back, sx, sy, len, core, light);
    }

    const front = this.impact.clear();
    const count = this.compact ? 6 : 10;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      const p = (t - s.born) / (s.heavy ? 385 : 264);
      if (p >= 1 || p < 0) {
        this.strikes.splice(i, 1);
        continue;
      }
      const k = 1 - p;
      const r = h * (s.heavy ? 0.66 : 0.43);
      const f = s.facing;
      this.spells.impact(id, p, s.x, s.y, f, r, s.heavy);
      const spread = 1 - k * k;
      star(front, s.x, s.y, r * 0.49 * k ** 2, core, k);
      for (let j = 0; j < count; j++) {
        const angle = -2.85 + j * 3.03 / count + Math.sin(j * 27 + s.born) * 0.35;
        const distance = r * (0.5 + 0.19 * (j % 4)) * spread;
        const dx = Math.cos(angle) * f, dy = Math.sin(angle);
        const ax = s.x + distance * dx, ay = s.y + distance * dy + 17 * p * p;
        const tail = (9 + j * 2) * k;
        front.fillStyle(j % 2 ? edge : core, k)
          .fillTriangle(ax - dy * 2, ay + dx * 2, ax + dy * 2, ay - dx * 2, ax + dx * tail, ay + dy * tail);
      }
    }
  }
}

function star(g: Paint, x: number, y: number, r: number, color: number, alpha: number) {
  const b = r * 0.14;
  g.fillStyle(color, alpha)
    .fillTriangle(x - b, y, x + b, y, x, y - r)
    .fillTriangle(x - b, y, x + b, y, x, y + r)
    .fillTriangle(x, y - b, x, y + b, x - r, y)
    .fillTriangle(x, y - b, x, y + b, x + r, y);
}
