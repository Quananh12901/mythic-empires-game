import type Phaser from 'phaser';
import { SHIKIGAMI, SHIKIGAMI_IDS, TAMING_BOSS_SCALE as BOSS_SCALE, type ShikigamiId } from '../config/megumi';
import megumiFrames from '../config/megumiFrames.json';
import type { ShikiFxKind } from './BattleSim';
import { sampleMahoragaFlurry } from './mahoragaFlurry';
import { hasOrQueued } from './loadGuard';
import { preloadGuardian } from './guardianLight';
import { guardianPose, spiritPose } from './spiritPose';
import { shadowOrb } from './heroes/megumi/ink';
import * as vfx from './heroes/megumi/shikiVfx';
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
  action: { kind: string; start: number; end: number; hand?: string; targetId?: number } | null;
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
  | { type: 'shikiFx'; unit: number; shiki: ShikigamiId; fx: ShikiFxKind; points: { x: number; y: number }[] }
  | { type: 'adapt'; unit: number; level: number; parry?: boolean }
  | { type: 'totality'; unit: number; stacks: number };

/** Tan thành vũng bóng (ms), rồi mờ hẳn. */
const DEATH_MS = 760;
const FLIGHT_HEIGHT = 116;
const VANISH_MS = 320;

export function preloadShikigami(scene: Phaser.Scene, only?: readonly ShikigamiId[]): void {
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
  /** Động tác đã phát hiệu ứng, và số thứ tự của nó. */
  actStart: number;
  acts: number;
  /** Động tác đó còn đang chạy ở khung vừa vẽ. */
  acting: boolean;
  /** Thân đang vẽ, dưới dạng bộ hiệu ứng cần. */
  last: vfx.ShikiBody;
}

export class ShikigamiRenderer {
  private views = new Map<number, View>();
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
      vfx.fall(this.fx, v.last, DEATH_MS);
    }
  }

  handleEvent(sim: ShikiSource, e: ShikiEvent): void {
    switch (e.type) {
      case 'shiki': {
        // Lúc hiện ra vẽ khi dựng hình (makeView). Ở đây chỉ còn lúc thu về bóng.
        const v = this.views.get(e.unit);
        if (v && !e.on) vfx.recall(this.fx, v.last);
        break;
      }
      case 'orb':
        this.orb(e.x, e.y, e.toX, e.toY, e.travel);
        break;
      case 'shikiFx':
        {
          const v = this.views.get(e.unit);
          if (v) vfx.strike(this.fx, v.last, e.fx, e.points, sim.unit(e.unit)?.action?.kind === 'shikiSpecial');
        }
        break;
      case 'adapt': {
        const u = sim.unit(e.unit);
        if (!u) break;
        const v = this.views.get(u.id);
        if (v) {
          // Nhiều nấc tới dồn một lúc: chỉ dựng một bánh xe.
          if (this.now - v.wheelPulse > 700 || this.now < v.wheelPulse) vfx.adapt(this.fx, v.last);
          v.wheelPulse = this.now;
        }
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

  /** Cầu bóng của Megumi: viên tối viền tím bay tới mục tiêu. */
  private orb(x: number, y: number, toX: number, toY: number, travel: number): void {
    shadowOrb(this.fx, x, y, toX, toY, travel, 115 * this.sizeMult);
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
    const last: vfx.ShikiBody = { id: u.shiki!, x: u.x, y: u.y, facing: u.facing < 0 ? -1 : 1, h: 0, scale: 1, body: sprite };
    return { sprite, shadow, ring, wheel, aura, spawnAt: vis, goneAt: -1, dead: false, wheelPulse: -1e9, actStart: -1, acts: 0, acting: false, last };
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
    const full = d.scale * this.sizeMult * (boss ? BOSS_SCALE : 1);
    Object.assign(v.last, { x: u.x, y: u.y, facing: u.facing < 0 ? -1 : 1, scale: full, h: m.refHeight * full });
    if (v.acts === 0 && v.actStart < 0) {
      v.actStart = 0;
      vfx.appear(this.fx, v.last);
    }
    v.acting = !!live;
    if (live && live.start !== v.actStart && live.kind !== 'shikiSpawn') {
      v.actStart = live.start;
      v.acts++;
      this.beginAct(sim, u, v, live, d.body);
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
    }
  }

  /** Báo cho bộ hiệu ứng một động tác mới. Sân nào không cho biết mục tiêu thì nhắm ngay trước mặt. */
  private beginAct(sim: ShikiSource, u: ShikiUnitLike, v: View, a: NonNullable<ShikiUnitLike['action']>, reach: number): void {
    const { id } = u;
    vfx.act(this.fx, {
      ...v.last,
      kind: a.kind,
      n: v.acts,
      aim: () => {
        const t = a.targetId !== undefined && a.targetId >= 0 ? sim.unit(a.targetId) : undefined;
        return t ? { x: t.x, y: t.y } : { x: v.last.x + v.last.facing * (reach + (u.shiki === 'toad' ? 150 : 45) * this.sizeMult), y: v.last.y };
      },
      still: () => this.views.get(id) === v && v.goneAt < 0 && v.actStart === a.start && v.acting,
    });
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
  }
}
