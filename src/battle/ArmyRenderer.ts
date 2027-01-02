import { askArt, hasOrQueued } from './loadGuard';
import Phaser from 'phaser';
import { pickTroopFrame, troopDef } from '../config/army';
import armyMetaJson from '../config/armyFrames.json';
import type { TroopUnit, TroopVisualEvent } from './BattleSim';
import type { FightFx } from './FightFx';
import { fightSettings } from './fightSettings';

interface TroopSheetMeta {
  name: string;
  anchorX: number;
  anchorY: number;
  muzzleX: number;
  muzzleY: number;
  flying: boolean;
}

const META = armyMetaJson as {
  cellW: number;
  cellH: number;
  troops: Record<string, TroopSheetMeta>;
};

const DISPLAY_SCALE = 0.72;

/** Phần trạng thái lính mà renderer cần. BattleSim khớp sẵn; màn bảo vệ thành dùng bộ chuyển đổi. */
export type TroopView = Pick<
  TroopUnit,
  'id' | 'kind' | 'x' | 'y' | 'hp' | 'maxHp' | 'born' | 'impact' | 'actionStart' | 'actionEnd' | 'aimX' | 'aimY' | 'moving' | 'facing' | 'hurtAt' | 'blockAt'
>;

export interface ArmySource {
  time: number;
  readonly troops: readonly TroopView[];
  enemies(): readonly { id: number; x: number; y: number; alive: boolean }[];
  readonly weakened: ReadonlyMap<number, number>;
  consumeTroopEvents(): TroopVisualEvent[];
}

interface TroopSlot {
  sprite: Phaser.GameObjects.Sprite;
  flash: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  guardGlow: Phaser.GameObjects.Image;
}

/** Xếp hàng tấm hình của các loại lính có mặt trong trận (`kinds`). Loại xuất hiện ngoài dự tính thì `update` tự xin nạp. */
export function preloadArmyAssets(scene: Phaser.Scene, kinds: Iterable<number>): void {
  for (const i of kinds) {
    if (!hasOrQueued(scene, `troop-sheet-${i}`)) {
      scene.load.spritesheet(`troop-sheet-${i}`, `assets/army/troop_${i}.webp`, {
        frameWidth: META.cellW,
        frameHeight: META.cellH,
      });
    }
  }
  if (!hasOrQueued(scene, 'army-peach')) scene.load.image('army-peach', 'assets/army/peach.webp');
  if (!hasOrQueued(scene, 'army-fire')) scene.load.image('army-fire', 'assets/army/fire.webp');
  if (!hasOrQueued(scene, 'army-bomb')) scene.load.image('army-bomb', 'assets/army/bomb.webp');
}

function civTintOfKind(kind: number): { flash: number; bar: number; ring: number } {
  const civ = troopDef(kind).civ;
  if (civ === 'hoaquason') return { flash: 0xffe29a, bar: 0x69e3a2, ring: 0xffd86b };
  if (civ === 'longtoc') return { flash: 0xff9470, bar: 0x52e59b, ring: 0xff5a36 };
  if (civ === 'tamquoc') return { flash: 0xff8a7a, bar: 0x4ade80, ring: 0xd9382e };
  if (civ === 'hoangco') return { flash: 0xffe08a, bar: 0x5ee08f, ring: 0xd4a62a };
  if (!civ) return { flash: 0xffd9a0, bar: 0x5ee08f, ring: 0xffa63d }; // quân công thành
  return { flash: 0x9efcf2, bar: 0x4fd1c5, ring: 0x64f5e8 };
}

/**
 * Hiển thị toàn bộ quân đoàn của cả 5 nền văn minh (Hoa Quả Sơn, Long Tộc, Tam Quốc, Nguyệt Tộc, Thánh Địa Hoang Cổ):
 * - Sprite riêng 28 khung cho từng nhân vật, giữ đúng điểm neo chân và nền trong suốt.
 * - Quân công thành (kind 20 trở lên, không thuộc phe nào) dùng chung màu cam lửa.
 * - Đạn bay đồng bộ thời điểm tác động (đào bay, hồ lô ngọc, lửa rồng, ấn chú, tên nỏ Tam Quốc, tên ánh trăng & cầu trăng Nguyệt Tộc, bùa vàng Phù Sư, đan dược Đan Sư).
 * - Hiệu ứng triệu hồi, đỡ đòn, trúng đòn và tan biến riêng cho từng phe.
 */
export class ArmyRenderer {
  private slots = new Map<number, TroopSlot>();
  private bars: Phaser.GameObjects.Graphics;
  private groundFx: Phaser.GameObjects.Graphics;
  private peachProj: Phaser.GameObjects.Image[] = [];
  private fireJets: Phaser.GameObjects.Image[] = [];
  private orbs: Phaser.GameObjects.Image[] = [];
  private bolts: Phaser.GameObjects.Image[] = [];
  private bombs: Phaser.GameObjects.Image[] = [];
  /** Lính đã trao hình đi để vẽ lúc văng: không vẽ hồn bay lên cho người đó. */
  private readonly given = new Set<number>();

  constructor(
    private scene: Phaser.Scene,
    private fx: FightFx,
    /** Màu thanh máu cố định (lính phe địch dùng đỏ). Thiếu thì theo màu phe. */
    private barColor?: number,
  ) {
    this.groundFx = scene.add.graphics().setDepth(5);
    this.bars = scene.add.graphics().setDepth(4720);
  }

  /** Trao hình của một người lính vừa gục cho phần vẽ xác văng (fling.ts). Từ đó người nhận tự vẽ và tự gỡ. */
  release(id: number): { sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Image } | null {
    const s = this.slots.get(id);
    if (!s?.sprite.visible) return null;
    s.flash.destroy();
    s.guardGlow.destroy();
    this.slots.delete(id);
    this.given.add(id);
    return { sprite: s.sprite, shadow: s.shadow };
  }

  reset(): void {
    this.given.clear();
    this.slots.forEach((s) => {
      s.sprite.destroy();
      s.flash.destroy();
      s.shadow.destroy();
      s.guardGlow.destroy();
    });
    this.slots.clear();
    this.peachProj.forEach((p) => p.setVisible(false));
    this.fireJets.forEach((p) => p.setVisible(false));
    this.orbs.forEach((p) => p.setVisible(false));
    this.bolts.forEach((p) => p.setVisible(false));
    this.bombs.forEach((p) => p.setVisible(false));
    this.bars.clear();
    this.groundFx.clear();
  }

  update(sim: ArmySource, visTime: number): void {
    const t = sim.time;
    this.bars.clear();
    this.bars.setVisible(!fightSettings().hideBars);
    this.groundFx.clear();

    for (const ev of sim.consumeTroopEvents()) {
      this.playEvent(ev, visTime);
    }

    for (const e of sim.enemies()) {
      if (!e.alive) continue;
      const until = sim.weakened.get(e.id) ?? 0;
      if (until > t) {
        const pulse = 0.55 + 0.25 * Math.sin(visTime * 0.012 + e.id);
        const rem = Math.min(1, (until - t) / 400);
        this.groundFx.lineStyle(2.5, 0xed66ff, pulse * rem);
        this.groundFx.strokeEllipse(e.x, e.y + 2, 62, 20);
        this.groundFx.lineStyle(1.5, 0xff4d7a, 0.45 * rem);
        this.groundFx.strokeEllipse(e.x, e.y + 2, 42 + 6 * Math.sin(visTime * 0.01), 13);
      }
    }

    const aliveIds = new Set(sim.troops.map((u) => u.id));
    for (const [id, slot] of this.slots) {
      if (!aliveIds.has(id)) {
        slot.sprite.destroy();
        slot.flash.destroy();
        slot.shadow.destroy();
        slot.guardGlow.destroy();
        this.slots.delete(id);
      }
    }

    let peachIdx = 0;
    let fireIdx = 0;
    let orbIdx = 0;
    let boltIdx = 0;
    let bombIdx = 0;

    for (const u of sim.troops) {
      const slot = this.ensureSlot(u);
      const m = META.troops[String(u.kind)] ?? META.troops['0'];
      const palette = civTintOfKind(u.kind);
      const sheetKey = `troop-sheet-${u.kind}`;
      const hasSheet = this.scene.textures.exists(sheetKey);
      if (!hasSheet) askArt(this.scene, sheetKey, () => preloadArmyAssets(this.scene, [u.kind]));
      const frame = pickTroopFrame(u, t);

      const age = Math.max(0, t - u.born);
      const pop = age < 260 ? 0.35 + 0.65 * (1 - Math.pow(1 - age / 260, 3)) : 1;

      const hurtAge = t - u.hurtAt;
      const hurt = hurtAge >= 0 && hurtAge < 180 ? 1 - hurtAge / 180 : 0;
      const recoilX = -u.facing * hurt * 7;

      const flyLift = m.flying ? 26 : 0;
      const sx = DISPLAY_SCALE * pop;
      const sy = DISPLAY_SCALE * pop;
      const px = u.x + recoilX;
      const py = u.y - flyLift;

      if (hasSheet) {
        if (slot.sprite.texture.key !== sheetKey) slot.sprite.setTexture(sheetKey, frame);
        else slot.sprite.setFrame(frame);
        slot.sprite.setOrigin(m.anchorX / META.cellW, m.anchorY / META.cellH);
        slot.sprite.setFlipX(u.facing < 0);
        slot.sprite.setScale(sx, sy);
      }
      slot.sprite.setPosition(px, py).setDepth(u.y + 0.2).setVisible(hasSheet);

      if (hurt > 0.04 && hasSheet) {
        slot.flash
          .setTexture(sheetKey, frame)
          .setOrigin(m.anchorX / META.cellW, m.anchorY / META.cellH)
          .setFlipX(u.facing < 0)
          .setPosition(px, py)
          .setScale(sx, sy)
          .setTint(palette.flash)
          .setAlpha(hurt * 0.5)
          .setDepth(u.y + 0.25)
          .setVisible(true);
      } else {
        slot.flash.setVisible(false);
      }

      const blockAge = t - u.blockAt;
      if (blockAge >= 0 && blockAge < 260) {
        const bu = 1 - blockAge / 260;
        slot.guardGlow
          .setPosition(px + u.facing * 20, py - 34)
          .setTint(palette.ring)
          .setScale(0.42 + (1 - bu) * 0.22, 0.55 + (1 - bu) * 0.25)
          .setAlpha(bu * 0.75)
          .setDepth(u.y + 0.3)
          .setVisible(true);
      } else {
        slot.guardGlow.setVisible(false);
      }

      slot.shadow
        .setPosition(px, u.y + 2)
        .setScale((m.flying ? 0.46 : 0.56) * pop, (m.flying ? 0.36 : 0.45) * pop)
        .setAlpha(m.flying ? 0.34 : 0.48)
        .setDepth(u.y - 0.8)
        .setVisible(true);

      const bw = 42;
      const bx = px - bw / 2;
      const by = u.y + 5;
      const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
      this.bars.fillStyle(0x100d18, 0.82).fillRoundedRect(bx - 1, by - 1, bw + 2, 6, 2);
      this.bars.fillStyle(this.barColor ?? palette.bar, 1).fillRoundedRect(bx, by, bw * hpRatio, 4, 1.5);

      if (u.impact > t) {
        const def = troopDef(u.kind);
        const p = Math.max(0, Math.min(1, 1 - (u.impact - t) / def.windupMs));
        const muzX = px + u.facing * (m.muzzleX - m.anchorX) * sx;
        const muzY = py + (m.muzzleY - m.anchorY) * sy;

        if (u.kind === 2 && p > 0.28) {
          const uFlight = (p - 0.28) / 0.72;
          const tx = u.aimX;
          const ty = u.aimY - 48;
          const x = muzX + (tx - muzX) * uFlight;
          const y = muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 58;
          const img = this.getPeach(peachIdx++);
          img
            .setPosition(x, y)
            .setScale(0.76)
            .setRotation(uFlight * Math.PI * 2.4 * u.facing)
            .setDepth(Math.max(u.y, u.aimY) + 2)
            .setVisible(true);
        } else if ((u.kind === 3 || u.kind === 11) && p > 0.25) {
          // Linh Hầu & Quân Sư: luồng linh khí xanh ngọc bay tới đồng minh yếu nhất
          const uFlight = (p - 0.25) / 0.75;
          const tx = u.aimX;
          const ty = u.aimY - 44;
          const x = muzX + (tx - muzX) * uFlight;
          const y = muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 34;
          const orb = this.getOrb(orbIdx++);
          orb
            .setPosition(x, y)
            .setTint(u.kind === 3 ? 0x64ffab : 0x7effb2)
            .setScale(0.95 + 0.25 * Math.sin(uFlight * Math.PI))
            .setAlpha(0.92)
            .setDepth(Math.max(u.y, u.aimY) + 2)
            .setVisible(true);
        } else if ((u.kind === 6 || u.kind === 25) && p > 0.35) {
          // Phi Long và Hỏa Phượng: luồng lửa phun dài dần
          const uFlight = (p - 0.35) / 0.65;
          const tx = u.aimX;
          const ty = u.aimY - 42;
          const ang = Math.atan2(ty - muzY, tx - muzX);
          const jet = this.getFireJet(fireIdx++);
          const dist = Math.hypot(tx - muzX, ty - muzY);
          const big = u.kind === 25 ? 1.3 : 1;
          jet
            .setPosition(muzX + Math.cos(ang) * dist * 0.45 * uFlight, muzY + Math.sin(ang) * dist * 0.45 * uFlight)
            .setRotation(ang)
            .setScale((0.7 + 0.95 * uFlight) * big, (0.65 + 0.5 * uFlight) * big)
            .setAlpha(0.92)
            .setDepth(Math.max(u.y, u.aimY) + 3)
            .setVisible(true);
        } else if (u.kind === 24 && p > 0.5) {
          // Pháp Sư Lửa: cầu lửa bay thẳng tới mục tiêu
          const uFlight = (p - 0.5) / 0.5;
          const tx = u.aimX;
          const ty = u.aimY - 40;
          this.getFireJet(fireIdx++)
            .setPosition(muzX + (tx - muzX) * uFlight, muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 14)
            .setRotation(Math.atan2(ty - muzY, tx - muzX))
            .setScale(0.62 + 0.2 * uFlight, 0.78)
            .setAlpha(0.96)
            .setDepth(Math.max(u.y, u.aimY) + 3)
            .setVisible(true);
        } else if (u.kind === 23 && p > 0.62) {
          // Khinh Khí Cầu: quả bom rơi nhanh dần
          const uFlight = (p - 0.62) / 0.38;
          this.getBomb(bombIdx++)
            .setPosition(muzX + (u.aimX - muzX) * uFlight, muzY + (u.aimY - 12 - muzY) * uFlight * uFlight)
            .setRotation(uFlight * 1.6 * u.facing)
            .setScale(0.72)
            .setDepth(Math.max(u.y, u.aimY) + 2)
            .setVisible(true);
        } else if (u.kind === 7 && p > 0.3) {
          const uFlight = (p - 0.3) / 0.7;
          const tx = u.aimX;
          const ty = u.aimY - 50;
          const x = muzX + (tx - muzX) * uFlight;
          const y = muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 18;
          const orb = this.getOrb(orbIdx++);
          orb
            .setPosition(x, y)
            .setTint(0xed66ff)
            .setScale(0.88 + 0.3 * uFlight)
            .setAlpha(0.95)
            .setDepth(Math.max(u.y, u.aimY) + 2)
            .setVisible(true);
        } else if ((u.kind === 10 || u.kind === 14) && p > 0.28) {
          // Liên Nỏ Thủ (tên lửa vàng đỏ) & Nguyệt Cung Thủ (tên ánh trăng ngọc lam)
          const uFlight = (p - 0.28) / 0.72;
          const tx = u.aimX;
          const ty = u.aimY - 48;
          const x = muzX + (tx - muzX) * uFlight;
          const y = muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 10;
          const ang = Math.atan2(ty - muzY, tx - muzX);
          const bolt = this.getBolt(boltIdx++);
          bolt
            .setPosition(x, y)
            .setOrigin(1, 0.5)
            .setRotation(ang)
            .setTint(u.kind === 14 ? 0x7efaff : 0xffb347)
            .setScale(u.kind === 14 ? 0.55 : 0.44, u.kind === 14 ? 0.52 : 0.4)
            .setAlpha(0.96)
            .setDepth(Math.max(u.y, u.aimY) + 3)
            .setVisible(true);
        } else if (u.kind === 18 && p > 0.28) {
          // Phù Sư: lá bùa vàng xoay tròn bay thẳng tới kẻ địch
          const uFlight = (p - 0.28) / 0.72;
          const tx = u.aimX;
          const ty = u.aimY - 48;
          const x = muzX + (tx - muzX) * uFlight;
          const y = muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 6;
          const bolt = this.getBolt(boltIdx++);
          bolt
            .setPosition(x, y)
            .setOrigin(0.5, 0.5)
            .setRotation(uFlight * Math.PI * 4)
            .setTint(0xffc84a)
            .setScale(0.3, 0.46)
            .setAlpha(0.96)
            .setDepth(Math.max(u.y, u.aimY) + 3)
            .setVisible(true);
        } else if ((u.kind === 15 || u.kind === 19) && p > 0.28) {
          // Tiên Nữ Quảng Hàn: cầu phép ánh trăng bay tới kẻ địch
          const uFlight = (p - 0.28) / 0.72;
          const tx = u.aimX;
          const ty = u.aimY - 48;
          const x = muzX + (tx - muzX) * uFlight;
          const y = muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 22;
          const orb = this.getOrb(orbIdx++);
          orb
            .setPosition(x, y)
            .setTint(u.kind === 19 ? 0xffd27a : 0x9efcf2)
            .setScale((u.kind === 19 ? 0.72 : 0.92) + 0.28 * Math.sin(uFlight * Math.PI))
            .setAlpha(0.95)
            .setDepth(Math.max(u.y, u.aimY) + 2)
            .setVisible(true);
        }
      }
    }

    for (let i = peachIdx; i < this.peachProj.length; i++) this.peachProj[i].setVisible(false);
    for (let i = fireIdx; i < this.fireJets.length; i++) this.fireJets[i].setVisible(false);
    for (let i = orbIdx; i < this.orbs.length; i++) this.orbs[i].setVisible(false);
    for (let i = boltIdx; i < this.bolts.length; i++) this.bolts[i].setVisible(false);
    for (let i = bombIdx; i < this.bombs.length; i++) this.bombs[i].setVisible(false);
  }

  private ensureSlot(u: TroopView): TroopSlot {
    let s = this.slots.get(u.id);
    if (!s) {
      const shadow = this.scene.add.image(u.x, u.y, 'fx-shadow').setAlpha(0.48);
      const sprite = this.scene.add.sprite(u.x, u.y, '__DEFAULT');
      const flash = this.scene.add
        .sprite(u.x, u.y, '__DEFAULT')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false);
      const guardGlow = this.scene.add
        .image(u.x, u.y, 'fx-shock')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false);
      s = { sprite, flash, shadow, guardGlow };
      this.slots.set(u.id, s);
    }
    return s;
  }

  private getPeach(idx: number): Phaser.GameObjects.Image {
    let im = this.peachProj[idx];
    if (!im) {
      im = this.scene.add.image(0, 0, this.scene.textures.exists('army-peach') ? 'army-peach' : 'fx-dot');
      this.peachProj.push(im);
    }
    return im;
  }

  private getFireJet(idx: number): Phaser.GameObjects.Image {
    let im = this.fireJets[idx];
    if (!im) {
      im = this.scene.add
        .image(0, 0, this.scene.textures.exists('army-fire') ? 'army-fire' : 'fx-flare')
        .setBlendMode(Phaser.BlendModes.ADD);
      this.fireJets.push(im);
    }
    return im;
  }

  private getBomb(idx: number): Phaser.GameObjects.Image {
    let im = this.bombs[idx];
    if (!im) {
      im = this.scene.add.image(0, 0, this.scene.textures.exists('army-bomb') ? 'army-bomb' : 'fx-dot');
      this.bombs.push(im);
    }
    return im;
  }

  private getOrb(idx: number): Phaser.GameObjects.Image {
    let im = this.orbs[idx];
    if (!im) {
      im = this.scene.add.image(0, 0, 'fx-flare').setBlendMode(Phaser.BlendModes.ADD);
      this.orbs.push(im);
    }
    return im;
  }

  private getBolt(idx: number): Phaser.GameObjects.Image {
    let im = this.bolts[idx];
    if (!im) {
      im = this.scene.add.image(0, 0, 'fx-streak').setBlendMode(Phaser.BlendModes.ADD);
      this.bolts.push(im);
    }
    return im;
  }

  private playEvent(ev: TroopVisualEvent, _visTime: number): void {
    switch (ev.type) {
      case 'summon': {
        const civ = troopDef(ev.kind).civ;
        if (civ === 'hoaquason') {
          this.fx.groundRing(ev.x, ev.y + 2, 1.05, 0xffd86b, 0, 0.85);
          this.fx.goldSmoke(ev.x, ev.y, 0.72);
        } else if (civ === 'longtoc') {
          this.fx.groundRing(ev.x, ev.y + 2, 1.15, 0xff5a36, 0, 0.9);
          this.fx.dust(ev.x, ev.y, 4, 0.75, 0);
          this.fx.spark(ev.x, ev.y - 34, 'R', 0.7, 1);
        } else if (civ === 'tamquoc') {
          this.fx.groundRing(ev.x, ev.y + 2, 1.12, 0xd9382e, 0, 0.9);
          this.fx.dust(ev.x, ev.y, 4, 0.7, 0);
          this.spawnBurst(ev.x, ev.y - 34, 0xff7043, 5, 28, -24);
        } else if (civ === 'hoangco') {
          // Thánh Địa Hoang Cổ: trận pháp vàng dưới chân + linh khí bay lên
          this.fx.groundRing(ev.x, ev.y + 2, 1.15, 0xd4a62a, 0, 0.9);
          this.fx.groundRing(ev.x, ev.y + 2, 0.7, 0xffe08a, 90, 0.7);
          this.spawnBurst(ev.x, ev.y - 36, 0xffe08a, 6, 30, -32);
        } else if (!civ) {
          // Quân công thành: bụi đất tung lên quanh chân
          this.fx.groundRing(ev.x, ev.y + 2, 1.05, 0xffa63d, 0, 0.75);
          this.fx.dust(ev.x, ev.y, 5, 0.8, 0);
        } else {
          // Nguyệt Tộc: vòng ánh trăng xanh ngọc + tinh tú bay lên
          this.fx.groundRing(ev.x, ev.y + 2, 1.15, 0x4fd1c5, 0, 0.9);
          this.spawnBurst(ev.x, ev.y - 36, 0x9efcf2, 6, 30, -30);
        }
        break;
      }
      case 'heal': {
        this.fx.groundRing(ev.x, ev.y + 2, 1.05, 0x64ffab, 0, 0.85);
        if (ev.amount > 0) this.fx.number(ev.x, ev.y - 76, `+${ev.amount}`, 'heal');
        this.spawnBurst(ev.x, ev.y - 42, 0x64ffab, 5, 28, -32);
        break;
      }
      case 'block': {
        const col = civTintOfKind(ev.kind).ring;
        this.spawnBurst(ev.x, ev.y - 36, col, 4, 22, -10);
        break;
      }
      case 'dissolve': {
        if (!this.given.delete(ev.troopId)) this.playDissolve(ev.kind, ev.x, ev.y, ev.facing);
        break;
      }
      case 'impact': {
        const def = troopDef(ev.kind);
        if (ev.kind === 21) {
          // Khổng Lồ nện hai nắm đấm xuống đất
          this.fx.groundRing(ev.x, ev.y + 2, 1.25, 0xffa63d, 0, 0.7);
          this.fx.dust(ev.x, ev.y, 4, 0.95, ev.facing);
          this.fx.spark(ev.x - ev.facing * 6, ev.y - 34, 'R', 0.95, ev.facing);
        } else if (ev.kind === 22) {
          this.fx.trail(ev.x - ev.facing * 26, ev.y - 60, ev.x + ev.facing * 22, ev.y - 34, 'R', 0.6);
          this.spawnBurst(ev.x, ev.y - 40, 0xffd54a, 4, 26, -26); // đồng vàng rơi
        } else if (ev.kind === 23 || ev.kind === 24 || ev.kind === 25) {
          const big = ev.kind === 24 ? 0.95 : 1.5;
          this.fx.groundRing(ev.x, ev.y + 2, big, 0xff7a24, 0, 0.8);
          this.spawnBurst(ev.x, ev.y - 30, 0xffa03a, ev.kind === 24 ? 5 : 8, 30 * big, -22);
          if (ev.kind === 23) this.fx.rocks(ev.x, ev.y, 4, ev.facing, 0.7);
          else this.fx.spark(ev.x, ev.y - 40, 'R', 0.8, ev.facing);
        } else if (def.taunt) {
          this.fx.spark(ev.x - ev.facing * 8, ev.y - 46, def.civ === 'nguyettoc' ? 'L' : 'R', 0.72, ev.facing);
          this.fx.groundRing(ev.x, ev.y + 2, 0.78, def.color, 0, 0.68);
        } else if (ev.kind === 1 || ev.kind === 9) {
          this.fx.trail(ev.fromX + ev.facing * 12, ev.fromY - 62, ev.x, ev.y - 44, 'R', 0.8);
          this.fx.spark(ev.x, ev.y - 46, 'R', 0.85, ev.facing);
        } else if (ev.kind === 2) {
          this.spawnBurst(ev.x, ev.y - 48, 0xff88ac, 7, 34, -18);
          this.fx.spark(ev.x, ev.y - 48, 'R', 0.68, ev.facing);
        } else if (ev.kind === 5) {
          this.fx.trail(ev.x - ev.facing * 26, ev.y - 68, ev.x + ev.facing * 18, ev.y - 28, 'R', 0.62);
          this.fx.trail(ev.x - ev.facing * 22, ev.y - 30, ev.x + ev.facing * 20, ev.y - 64, 'R', 0.58);
          this.fx.spark(ev.x, ev.y - 46, 'R', 0.75, ev.facing);
        } else if (ev.kind === 6) {
          this.fx.groundRing(ev.x, ev.y + 2, 1.65, 0xff6e24, 0, 0.85);
          for (const hp of ev.hitPositions) {
            this.spawnBurst(hp.x, hp.y - 45, 0xff8822, 6, 42, -26);
            this.fx.spark(hp.x, hp.y - 46, 'R', 0.82, ev.facing);
          }
        } else if (ev.kind === 7) {
          this.fx.groundRing(ev.x, ev.y + 2, 1.0, 0xed66ff, 0, 0.85);
          this.spawnBurst(ev.x, ev.y - 50, 0xed66ff, 6, 30, -16);
        } else if (ev.kind === 10) {
          this.fx.spark(ev.x, ev.y - 48, 'R', 0.78, ev.facing);
        } else if (ev.kind === 13) {
          // Thỏ Ngọc Kiếm Sĩ: song kiếm ánh trăng chém chéo
          this.fx.trail(ev.x - ev.facing * 24, ev.y - 66, ev.x + ev.facing * 20, ev.y - 30, 'L', 0.65);
          this.fx.trail(ev.x - ev.facing * 20, ev.y - 32, ev.x + ev.facing * 22, ev.y - 62, 'L', 0.6);
          this.fx.spark(ev.x, ev.y - 46, 'L', 0.75, ev.facing);
        } else if (ev.kind === 17) {
          // Kiếm Tu: một đường kiếm khí vàng chém ngang
          this.fx.trail(ev.x - ev.facing * 28, ev.y - 58, ev.x + ev.facing * 26, ev.y - 40, 'R', 0.7);
          this.fx.spark(ev.x, ev.y - 46, 'R', 0.78, ev.facing);
        } else if (ev.kind === 18 || ev.kind === 19) {
          // Phù Sư nổ bùa, Đan Sư nổ đan khí
          this.spawnBurst(ev.x, ev.y - 48, ev.kind === 18 ? 0xffb347 : 0xffe08a, 6, 30, -18);
          this.fx.spark(ev.x, ev.y - 48, 'R', 0.72, ev.facing);
        } else if (ev.kind === 14 || ev.kind === 15) {
          this.spawnBurst(ev.x, ev.y - 48, 0x7efaff, 6, 30, -18);
          this.fx.spark(ev.x, ev.y - 48, 'L', 0.75, ev.facing);
        }
        break;
      }
    }
  }

  private spawnBurst(x: number, y: number, tint: number, count: number, spread: number, lift: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const dist = spread * (0.55 + Math.random() * 0.6);
      const p = this.scene.add
        .image(x, y, 'fx-flare')
        .setTint(tint)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.48)
        .setDepth(4900);
      this.scene.tweens.add({
        targets: p,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist * 0.65 + lift,
        scale: 0.1,
        alpha: 0,
        duration: 340,
        ease: 'Quad.Out',
        onComplete: () => p.destroy(),
      });
    }
  }

  private playDissolve(kind: number, x: number, y: number, facing: 1 | -1): void {
    const m = META.troops[String(kind)] ?? META.troops['0'];
    const sheetKey = `troop-sheet-${kind}`;
    const civ = troopDef(kind).civ;
    const tint = civTintOfKind(kind).ring;
    if (this.scene.textures.exists(sheetKey)) {
      const ghost = this.scene.add
        .sprite(x, y - (m.flying ? 26 : 0), sheetKey, 0)
        .setOrigin(m.anchorX / META.cellW, m.anchorY / META.cellH)
        .setFlipX(facing < 0)
        .setScale(DISPLAY_SCALE)
        .setTint(tint)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.85)
        .setDepth(y + 1);
      this.scene.tweens.add({
        targets: ghost,
        y: ghost.y - 24,
        scaleX: DISPLAY_SCALE * 0.72,
        scaleY: DISPLAY_SCALE * 1.18,
        alpha: 0,
        duration: 480,
        ease: 'Cubic.Out',
        onComplete: () => ghost.destroy(),
      });
    }
    if (civ === 'hoaquason') {
      this.fx.goldSmoke(x, y, 0.78);
      this.spawnBurst(x, y - 34, 0xffde73, 6, 32, -28);
    } else {
      this.fx.groundRing(x, y + 2, 0.85, tint, 0, 0.7);
      this.spawnBurst(x, y - 34, tint, 7, 34, -36);
    }
  }

  destroy(): void {
    this.reset();
    this.peachProj.forEach((p) => p.destroy());
    this.fireJets.forEach((p) => p.destroy());
    this.orbs.forEach((p) => p.destroy());
    this.bolts.forEach((p) => p.destroy());
    this.bombs.forEach((p) => p.destroy());
    this.bombs = [];
    this.peachProj = [];
    this.fireJets = [];
    this.orbs = [];
    this.bolts = [];
    this.bars.destroy();
    this.groundFx.destroy();
  }
}
