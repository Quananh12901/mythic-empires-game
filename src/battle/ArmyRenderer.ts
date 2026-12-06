import Phaser from 'phaser';
import { pickTroopFrame, TROOP_DEFS, troopDef } from '../config/army';
import armyMetaJson from '../config/armyFrames.json';
import type { TroopUnit, TroopVisualEvent } from './BattleSim';
import type { FightFx } from './FightFx';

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

export function preloadArmyAssets(scene: Phaser.Scene): void {
  for (let i = 0; i < 8; i++) {
    if (!scene.textures.exists(`troop-sheet-${i}`)) {
      scene.load.spritesheet(`troop-sheet-${i}`, `assets/army/troop_${i}.webp`, {
        frameWidth: META.cellW,
        frameHeight: META.cellH,
      });
    }
  }
  if (!scene.textures.exists('army-peach')) scene.load.image('army-peach', 'assets/army/peach.webp');
  if (!scene.textures.exists('army-fire')) scene.load.image('army-fire', 'assets/army/fire.webp');
}

/**
 * Hiển thị toàn bộ quân đoàn của Ngộ Không và Kael trên đấu trường:
 * - Sprite riêng 28 khung cho từng nhân vật, giữ đúng điểm neo chân và nền trong suốt.
 * - Đạo cụ bay đồng bộ thời điểm tác động (trái đào bay theo cung, hồ lô hồi đúng đồng minh yếu nhất, luồng lửa Hỏa Long, ấn chú Long Pháp Sư).
 * - Hiệu ứng triệu hồi, đỡ đòn, trúng đòn và tan biến riêng cho hai phe.
 */
export class ArmyRenderer {
  private slots = new Map<number, TroopSlot>();
  private bars: Phaser.GameObjects.Graphics;
  private groundFx: Phaser.GameObjects.Graphics;
  private peachProj: Phaser.GameObjects.Image[] = [];
  private fireJets: Phaser.GameObjects.Image[] = [];
  private orbs: Phaser.GameObjects.Image[] = [];

  constructor(
    private scene: Phaser.Scene,
    private fx: FightFx,
  ) {
    this.groundFx = scene.add.graphics().setDepth(5);
    this.bars = scene.add.graphics().setDepth(4720);
  }

  reset(): void {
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
    this.bars.clear();
    this.groundFx.clear();
  }

  update(sim: ArmySource, visTime: number): void {
    const t = sim.time;
    this.bars.clear();
    this.groundFx.clear();

    // 2. Tiêu thụ sự kiện hiển thị của quân đoàn (triệu hồi, va chạm, hồi máu, đỡ đòn, tan biến)
    for (const ev of sim.consumeTroopEvents()) {
      this.playEvent(ev, visTime);
    }

    // 3. Vòng ấn chú làm yếu dưới chân địch bị Long Pháp Sư khắc ấn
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

    // 4. Dọn các slot lính không còn trong danh sách sống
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

    // 5. Vẽ từng đơn vị quân đoàn và đạn bay theo hành động
    let peachIdx = 0;
    let fireIdx = 0;
    let orbIdx = 0;

    for (const u of sim.troops) {
      const slot = this.ensureSlot(u);
      const m = META.troops[String(u.kind)];
      const sheetKey = `troop-sheet-${u.kind}`;
      const hasSheet = this.scene.textures.exists(sheetKey);
      const frame = pickTroopFrame(u, t);

      // Nhịp xuất hiện khi mới triệu hồi (0..260ms)
      const age = Math.max(0, t - u.born);
      const pop = age < 260 ? 0.35 + 0.65 * (1 - Math.pow(1 - age / 260, 3)) : 1;

      // Giật nhẹ khi đỡ đòn / trúng sát thương chia sẻ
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
      } else {
        slot.sprite.setTexture(`army${u.kind}`);
        slot.sprite.setOrigin(0.5, 1);
        slot.sprite.setFlipX(u.facing < 0);
        slot.sprite.setDisplaySize(78 * pop, 78 * pop);
      }
      slot.sprite.setPosition(px, py).setDepth(u.y + 0.2).setVisible(true);

      // Lớp sáng nháy nhẹ khi trúng đòn (không phủ trắng đặc)
      if (hurt > 0.04 && hasSheet) {
        slot.flash
          .setTexture(sheetKey, frame)
          .setOrigin(m.anchorX / META.cellW, m.anchorY / META.cellH)
          .setFlipX(u.facing < 0)
          .setPosition(px, py)
          .setScale(sx, sy)
          .setTint(u.kind < 4 ? 0xffe29a : 0xff9470)
          .setAlpha(hurt * 0.5)
          .setDepth(u.y + 0.25)
          .setVisible(true);
      } else {
        slot.flash.setVisible(false);
      }

      // Vòng khiên sáng khi Khiên Hầu / Long Vệ vừa đỡ đòn hộ tướng
      const blockAge = t - u.blockAt;
      if (blockAge >= 0 && blockAge < 260) {
        const bu = 1 - blockAge / 260;
        slot.guardGlow
          .setPosition(px + u.facing * 20, py - 34)
          .setTint(u.kind === 0 ? 0xffd86b : 0xff5a36)
          .setScale(0.42 + (1 - bu) * 0.22, 0.55 + (1 - bu) * 0.25)
          .setAlpha(bu * 0.75)
          .setDepth(u.y + 0.3)
          .setVisible(true);
      } else {
        slot.guardGlow.setVisible(false);
      }

      // Bóng dưới mặt sàn
      slot.shadow
        .setPosition(px, u.y + 2)
        .setScale((m.flying ? 0.46 : 0.56) * pop, (m.flying ? 0.36 : 0.45) * pop)
        .setAlpha(m.flying ? 0.34 : 0.48)
        .setDepth(u.y - 0.8)
        .setVisible(true);

      // Thanh máu gọn trên đầu hoặc dưới chân đơn vị
      const bw = 42;
      const bx = px - bw / 2;
      const by = u.y + 5;
      const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
      this.bars.fillStyle(0x100d18, 0.82).fillRoundedRect(bx - 1, by - 1, bw + 2, 6, 2);
      this.bars.fillStyle(u.kind < 4 ? 0x69e3a2 : 0xff8f5a, 1).fillRoundedRect(bx, by, bw * hpRatio, 4, 1.5);

      // Đạn bay / luồng chiêu đồng bộ với pha ra chiêu trước mốc impact
      if (u.impact > t) {
        const def = troopDef(u.kind);
        const p = Math.max(0, Math.min(1, 1 - (u.impact - t) / def.windupMs));
        const muzX = px + u.facing * (m.muzzleX - m.anchorX) * sx;
        const muzY = py + (m.muzzleY - m.anchorY) * sy;

        if (u.kind === 2 && p > 0.28) {
          // Đào Hầu: trái đào xoay bay theo cung parabol cao tới mục tiêu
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
        } else if (u.kind === 3 && p > 0.25) {
          // Linh Hầu: luồng ngọc lục bảo bay chính xác tới đồng minh yếu nhất
          const uFlight = (p - 0.25) / 0.75;
          const tx = u.aimX;
          const ty = u.aimY - 44;
          const x = muzX + (tx - muzX) * uFlight;
          const y = muzY + (ty - muzY) * uFlight - Math.sin(uFlight * Math.PI) * 34;
          const orb = this.getOrb(orbIdx++);
          orb
            .setPosition(x, y)
            .setTint(0x64ffab)
            .setScale(0.95 + 0.25 * Math.sin(uFlight * Math.PI))
            .setAlpha(0.92)
            .setDepth(Math.max(u.y, u.aimY) + 2)
            .setVisible(true);
        } else if (u.kind === 6 && p > 0.35) {
          // Hỏa Long: luồng lửa rồng phóng thẳng xuống vùng mục tiêu
          const uFlight = (p - 0.35) / 0.65;
          const tx = u.aimX;
          const ty = u.aimY - 42;
          const ang = Math.atan2(ty - muzY, tx - muzX);
          const jet = this.getFireJet(fireIdx++);
          const dist = Math.hypot(tx - muzX, ty - muzY);
          jet
            .setPosition(muzX + Math.cos(ang) * dist * 0.45 * uFlight, muzY + Math.sin(ang) * dist * 0.45 * uFlight)
            .setRotation(ang)
            .setScale(0.7 + 0.95 * uFlight, 0.65 + 0.5 * uFlight)
            .setAlpha(0.92)
            .setDepth(Math.max(u.y, u.aimY) + 3)
            .setVisible(true);
        } else if (u.kind === 7 && p > 0.3) {
          // Long Pháp Sư: tia huyết tinh thể bay tới khắc ấn làm yếu địch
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
        }
      }
    }

    for (let i = peachIdx; i < this.peachProj.length; i++) this.peachProj[i].setVisible(false);
    for (let i = fireIdx; i < this.fireJets.length; i++) this.fireJets[i].setVisible(false);
    for (let i = orbIdx; i < this.orbs.length; i++) this.orbs[i].setVisible(false);
  }

  private ensureSlot(u: TroopView): TroopSlot {
    let s = this.slots.get(u.id);
    if (!s) {
      const shadow = this.scene.add.image(u.x, u.y, 'fx-shadow').setAlpha(0.48);
      const sprite = this.scene.add.sprite(u.x, u.y, `troop-sheet-${u.kind}`, 0);
      const flash = this.scene.add
        .sprite(u.x, u.y, `troop-sheet-${u.kind}`, 0)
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

  private getOrb(idx: number): Phaser.GameObjects.Image {
    let im = this.orbs[idx];
    if (!im) {
      im = this.scene.add.image(0, 0, 'fx-flare').setBlendMode(Phaser.BlendModes.ADD);
      this.orbs.push(im);
    }
    return im;
  }

  private playEvent(ev: TroopVisualEvent, _visTime: number): void {
    switch (ev.type) {
      case 'summon': {
        if (ev.kind < 4) {
          // Triệu hồi phe Ngộ Không: khói vàng Cân Đẩu + vòng ngọc Hoa Quả Sơn
          this.fx.groundRing(ev.x, ev.y + 2, 1.05, 0xffd86b, 0, 0.85);
          this.fx.goldSmoke(ev.x, ev.y, 0.72);
        } else {
          // Triệu hồi phe Kael: vòng lửa hắc long + bụi nham thạch
          this.fx.groundRing(ev.x, ev.y + 2, 1.15, 0xff5a36, 0, 0.9);
          this.fx.dust(ev.x, ev.y, 4, 0.75, 0);
          this.fx.spark(ev.x, ev.y - 34, 'R', 0.7, 1);
        }
        break;
      }
      case 'heal': {
        // Linh Hầu: vòng ngọc lục bảo + chữ hồi máu xanh ngay tại đồng minh yếu nhất được hồi!
        this.fx.groundRing(ev.x, ev.y + 2, 1.05, 0x64ffab, 0, 0.85);
        if (ev.amount > 0) this.fx.number(ev.x, ev.y - 76, `+${ev.amount}`, 'heal');
        this.spawnBurst(ev.x, ev.y - 42, 0x64ffab, 5, 28, -32);
        break;
      }
      case 'block': {
        // Khiên Hầu / Long Vệ đỡ đòn hộ tướng
        const col = ev.kind < 4 ? 0xffd86b : 0xff623d;
        this.spawnBurst(ev.x, ev.y - 36, col, 4, 22, -10);
        break;
      }
      case 'dissolve': {
        // Tan biến riêng cho hai phe (khói lông khỉ vàng vs tàn lửa vảy rồng)
        this.playDissolve(ev.kind, ev.x, ev.y, ev.facing);
        break;
      }
      case 'impact': {
        const def = TROOP_DEFS[ev.kind];
        if (ev.kind === 0 || ev.kind === 4) {
          // Khiên Hầu / Long Vệ húc khiên
          this.fx.spark(ev.x - ev.facing * 8, ev.y - 46, ev.kind === 0 ? 'L' : 'R', 0.72, ev.facing);
          this.fx.groundRing(ev.x, ev.y + 2, 0.75, def.color, 0, 0.65);
        } else if (ev.kind === 1) {
          // Chiến Hầu bổ gậy tre: vệt quét vàng xanh + tia va chạm
          this.fx.trail(ev.fromX + ev.facing * 12, ev.fromY - 68, ev.x, ev.y - 44, 'R', 0.78);
          this.fx.spark(ev.x, ev.y - 46, 'R', 0.85, ev.facing);
        } else if (ev.kind === 2) {
          // Đào Hầu: đào nổ bung cánh hoa hồng vàng
          this.spawnBurst(ev.x, ev.y - 48, 0xff88ac, 7, 34, -18);
          this.fx.spark(ev.x, ev.y - 48, 'R', 0.68, ev.facing);
        } else if (ev.kind === 5) {
          // Long Trảo: hai vệt cào chéo đỏ thẫm
          this.fx.trail(ev.x - ev.facing * 26, ev.y - 68, ev.x + ev.facing * 18, ev.y - 28, 'R', 0.62);
          this.fx.trail(ev.x - ev.facing * 22, ev.y - 30, ev.x + ev.facing * 20, ev.y - 64, 'R', 0.58);
          this.fx.spark(ev.x, ev.y - 46, 'R', 0.75, ev.facing);
        } else if (ev.kind === 6) {
          // Hỏa Long: bùng nổ lửa diện rộng 120px trên mọi mục tiêu trúng
          this.fx.groundRing(ev.x, ev.y + 2, 1.65, 0xff6e24, 0, 0.85);
          for (const hp of ev.hitPositions) {
            this.spawnBurst(hp.x, hp.y - 45, 0xff8822, 6, 42, -26);
            this.fx.spark(hp.x, hp.y - 46, 'R', 0.82, ev.facing);
          }
        } else if (ev.kind === 7) {
          // Long Pháp Sư: bùng nổ huyết ấn làm yếu địch
          this.fx.groundRing(ev.x, ev.y + 2, 1.0, 0xed66ff, 0, 0.85);
          this.spawnBurst(ev.x, ev.y - 50, 0xed66ff, 6, 30, -16);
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
    const m = META.troops[String(kind)];
    const sheetKey = `troop-sheet-${kind}`;
    const isMonkey = kind < 4;
    if (this.scene.textures.exists(sheetKey)) {
      const ghost = this.scene.add
        .sprite(x, y - (m.flying ? 26 : 0), sheetKey, 0)
        .setOrigin(m.anchorX / META.cellW, m.anchorY / META.cellH)
        .setFlipX(facing < 0)
        .setScale(DISPLAY_SCALE)
        .setTint(isMonkey ? 0xffe082 : 0xff6e38)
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
    if (isMonkey) {
      this.fx.goldSmoke(x, y, 0.78);
      this.spawnBurst(x, y - 34, 0xffde73, 6, 32, -28);
    } else {
      this.fx.groundRing(x, y + 2, 0.85, 0xff5528, 0, 0.7);
      this.spawnBurst(x, y - 34, 0xff6b2b, 7, 34, -36);
    }
  }

  destroy(): void {
    this.reset();
    this.peachProj.forEach((p) => p.destroy());
    this.fireJets.forEach((p) => p.destroy());
    this.orbs.forEach((p) => p.destroy());
    this.peachProj = [];
    this.fireJets = [];
    this.orbs = [];
    this.bars.destroy();
    this.groundFx.destroy();
  }
}
