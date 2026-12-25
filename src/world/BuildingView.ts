import Phaser from 'phaser';
import { getDef, scaffoldFor } from '../config/buildings';
import { tierColor, tierOf } from '../config/evolution';
import type { BuildingInstance, BuildingTypeId } from '../core/types';
import { footprintBottom, footprintCenter, footprintCorners } from '../systems/iso';
import {
  applyBuildingTexture,
  buildingTexture,
  createBuildingImage,
  fetchBuildingArt,
  NO_ART,
  positionBuildingImage,
  spriteTopY,
} from './BuildingArt';
import { WALL_ALONE, type WallShape } from '../systems/wallShape';
import type { Effects } from './Effects';
import { createWallImage, positionWallImage, wallArmFrames, wallNodeFrame } from './WallArt';

const OVERLAY_DEPTH = 800_000;

/** Phần hình ảnh của một công trình trên bản đồ. Dữ liệu thật nằm ở BuildingManager. */
export class BuildingView {
  readonly id: string;
  readonly type: BuildingTypeId;
  readonly size: number;
  /** Vị trí đang hiển thị, có thể khác dữ liệu khi người chơi đang kéo. */
  x: number;
  y: number;

  private main: Phaser.GameObjects.Image;
  /** Tường: cánh nối sang ô bên, nằm sau hình chính. */
  private arms: Phaser.GameObjects.Image[] = [];
  private shape: WallShape = WALL_ALONE;
  private overlay: Phaser.GameObjects.Container;
  private badge?: Phaser.GameObjects.Container;
  private badgeText?: Phaser.GameObjects.Text;
  private progress?: {
    box: Phaser.GameObjects.Container;
    fill: Phaser.GameObjects.Graphics;
    text: Phaser.GameObjects.Text;
  };
  private bubble?: Phaser.GameObjects.Container;
  private level = -1;
  private building: BuildingInstance;
  private fxClock = 0;
  private selected = false;
  private overlayScale = 1;
  private dragging = false;
  private baseSX = 1;
  private baseSY = 1;
  /** Tranh đang hiện. Khác tranh theo cấp trong lúc chạy hiệu ứng tiến hóa. */
  private tex = '';
  private evolving = false;
  private badgeLook = 0;
  private badgeRing?: Phaser.GameObjects.Graphics;

  constructor(
    private scene: Phaser.Scene,
    building: BuildingInstance,
    private fx: Effects,
  ) {
    this.building = building;
    this.id = building.id;
    this.type = building.type;
    this.size = getDef(building.type).size;
    this.x = building.x;
    this.y = building.y;
    this.main =
      this.type === 'wall' ? createWallImage(scene, wallNodeFrame(WALL_ALONE, building.level)) : createBuildingImage(scene, this.type, building.level);
    this.tex = this.main.texture.key;
    this.baseSX = this.main.scaleX;
    this.baseSY = this.main.scaleY;
    this.overlay = scene.add.container(0, 0).setDepth(OVERLAY_DEPTH);
    this.sync(building);
  }

  get isWall(): boolean {
    return this.type === 'wall';
  }

  /** Cập nhật hình ảnh theo dữ liệu mới nhất. Tường kèm hình dáng suy từ các ô bên cạnh. */
  sync(b: BuildingInstance, shape?: WallShape): void {
    this.building = b;
    this.x = b.x;
    this.y = b.y;
    if (shape) this.shape = shape;
    this.level = Math.max(1, b.level);
    if (!this.isWall && !this.evolving) this.setTexture(this.wantedTexture(Date.now()));
    this.layout();
    this.refreshState();
  }

  /** Có tranh công trình vừa tải xong: thay hình tạm bằng tranh đúng bậc. */
  refreshArt(): void {
    if (this.isWall || this.evolving) return;
    const next = this.wantedTexture(Date.now());
    if (next === this.tex) return;
    this.setTexture(next);
    this.layout();
    this.refreshState();
  }

  /** Di chuyển hình ảnh (khi kéo) mà không đổi dữ liệu. */
  setDisplayPosition(x: number, y: number, shape?: WallShape): void {
    this.x = x;
    this.y = y;
    if (shape) this.shape = shape;
    this.layout();
  }

  setDragTint(valid: boolean | null): void {
    this.dragging = valid !== null;
    this.layout();
    const imgs = this.images();
    if (valid === null) {
      imgs.forEach((i) => i.clearTint().setAlpha(this.fadedBuild() ? 0.72 : 1));
      this.refreshState();
      return;
    }
    imgs.forEach((i) => i.setTint(valid ? 0xc8ffd2 : 0xff9a9a).setAlpha(0.88));
  }

  /** Chế độ Sửa làng: `false` là đang nằm trong khay. Bảng cấp và bong bóng luôn ẩn để nhìn rõ mặt bằng. */
  setPlan(shown: boolean | null): void {
    this.images().forEach((i) => i.setVisible(shown !== false));
    this.overlay.setVisible(shown === null);
  }

  setSelected(on: boolean): void {
    if (this.selected === on) return;
    this.selected = on;
    const fxPipe = (this.main as unknown as { preFX?: Phaser.GameObjects.Components.FX }).preFX;
    if (on) {
      fxPipe?.addGlow(0xffe08a, 3, 0, false, 0.1, 10);
      this.squash(1.03, 0.94, 260, 'Back.easeOut');
    } else {
      fxPipe?.clear();
    }
  }

  setOverlayScale(s: number): void {
    this.overlayScale = s;
    this.overlay.setScale(1);
    this.badge?.setScale(s);
    this.progress?.box.setScale(s);
    this.bubble?.setScale(s);
  }

  /** Kiểm tra điểm thế giới có chạm vào công trình không (theo pixel ảnh, hoặc vùng nền). */
  hitTest(wx: number, wy: number): boolean {
    return this.pointInFootprint(wx, wy) || (!this.isWall && this.hitImage(wx, wy));
  }

  /** Điểm thế giới có rơi vào phần có hình của tranh chính không. */
  hitImage(wx: number, wy: number): boolean {
    const img = this.main;
    const left = img.x - img.displayOriginX * img.scaleX;
    const top = img.y - img.displayOriginY * img.scaleY;
    const lx = (wx - left) / img.scaleX;
    const ly = (wy - top) / img.scaleY;
    if (lx < 0 || ly < 0 || lx >= img.width || ly >= img.height) return false;
    const alpha = this.scene.textures.getPixelAlpha(Math.floor(lx), Math.floor(ly), img.texture.key, img.frame.name);
    return (alpha ?? 0) > 60;
  }

  hitBubble(wx: number, wy: number): boolean {
    if (!this.bubble?.visible) return false;
    const r = 15 * this.overlayScale;
    return Phaser.Math.Distance.Between(wx, wy, this.bubble.x, this.bubble.y) <= r;
  }

  get depth(): number {
    return this.main.depth;
  }

  center(): { x: number; y: number } {
    return footprintCenter(this.x, this.y, this.size);
  }

  topY(): number {
    if (this.isWall) return this.center().y - this.main.displayOriginY * this.baseSY;
    return spriteTopY(this.type, this.x, this.y, this.tex);
  }

  /** Ẩn hoặc hiện thanh đếm giờ. Tường nâng cả dải chỉ để vài đoạn hiện (systems/wallTimers.ts). */
  showTimer(on: boolean): void {
    this.progress?.box.setVisible(on);
  }

  /** Gọi mỗi khung hình. */
  update(delta: number, now: number, readyToCollect: boolean): void {
    const task = this.building.task;
    if (task && this.progress?.box.visible) {
      const total = Math.max(1, task.end - task.start);
      const done = Phaser.Math.Clamp((now - task.start) / total, 0, 1);
      this.drawProgress(done);
      // Giàn giáo lớn dần theo tiến độ xây.
      if (task.kind === 'build' && !this.isWall && !this.evolving) {
        const next = this.wantedTexture(now);
        if (next !== this.tex) {
          this.setTexture(next);
          this.layout();
          const base = footprintBottom(this.x, this.y, this.size);
          this.fx.dustAt(base.x, base.y - 4, 4 + this.size);
          this.squash(1.04, 0.95, 220, 'Back.easeOut');
        }
      }
      const left = Math.max(0, Math.ceil((task.end - now) / 1000));
      this.progress.text.setText(formatShort(left));
      this.fxClock += delta;
      if (this.fxClock > (task.kind === 'build' ? 520 : 380)) {
        this.fxClock = 0;
        const c = this.center();
        const base = footprintBottom(this.x, this.y, this.size);
        if (task.kind === 'build') {
          this.fx.dustAt(c.x + Phaser.Math.Between(-8, 8) * this.size, base.y - Phaser.Math.Between(4, 10) * this.size, 3);
          this.thump();
        } else {
          this.fx.sparkleAt(c.x + Phaser.Math.Between(-6, 6) * this.size, c.y - Phaser.Math.Between(0, 12) * this.size, 2);
        }
      }
    }
    if (this.bubble) {
      const show = readyToCollect && !task;
      if (show !== this.bubble.visible) {
        this.bubble.setVisible(show);
        if (show) this.scene.tweens.add({ targets: this.bubble, alpha: { from: 0, to: 1 }, duration: 250 });
      }
    }
  }

  /** Hiệu ứng khi xây xong hoặc lên cấp. */
  celebrate(): void {
    const c = this.center();
    const top = this.topY();
    this.fx.burstAt(c.x, (c.y + top) / 2, 16 + this.size * 3);
    this.fx.dustAt(c.x, footprintBottom(this.x, this.y, this.size).y - 4, 6);
    const imgs = this.images();
    for (const img of imgs) {
      img.setTintFill(0xfff6d8);
      this.scene.time.delayedCall(90, () => img.clearTint());
    }
    this.squash(0.9, 1.12, 520, 'Elastic.easeOut');
  }

  /**
   * Hiệu ứng tiến hóa: tranh cũ sáng dần, cột sáng màu bậc mới bùng lên, đổi sang tranh mới rồi bật nảy.
   * `fromTexture` cho phép xem lại hiệu ứng từ bậc trước (chế độ nhà phát triển).
   */
  evolve(toTier: number, fromTexture?: string): void {
    const color = tierColor(toTier).main;
    const c = this.center();
    const base = footprintBottom(this.x, this.y, this.size);
    const width = this.size * 32;
    if (this.isWall) {
      this.fx.evolutionAt(c.x, base.y, this.topY(), width * 2.2, color);
      this.celebrate();
      return;
    }
    // Xin tranh bậc mới ngay từ đầu, phòng khi chưa nạp kịp.
    buildingTexture(this.scene, this.type, this.building.level);
    this.evolving = true;
    if (fromTexture && this.scene.textures.exists(fromTexture)) this.setTexture(fromTexture);
    this.layout();

    // Lớp sáng phủ lên tranh cũ, cùng vị trí và điểm neo.
    const glow = this.scene.add
      .image(this.main.x, this.main.y, this.tex)
      .setOrigin(this.main.originX, this.main.originY)
      .setScale(this.main.scaleX, this.main.scaleY)
      .setTintFill(0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(this.main.depth + 1)
      .setAlpha(0);
    this.scene.tweens.killTweensOf(this.main);
    this.scene.tweens.add({ targets: glow, alpha: 0.95, duration: 520, ease: 'Quad.easeIn' });
    this.scene.tweens.add({
      targets: this.main,
      scaleX: this.baseSX * 1.04,
      scaleY: this.baseSY * 0.95,
      duration: 520,
      ease: 'Sine.easeInOut',
    });
    this.scene.time.delayedCall(300, () => this.fx.evolutionAt(c.x, base.y, this.topY(), width, color));

    this.scene.time.delayedCall(560, () => {
      this.evolving = false;
      this.setTexture(buildingTexture(this.scene, this.type, this.building.level));
      this.layout();
      glow.setTexture(this.tex).setOrigin(this.main.originX, this.main.originY).setScale(this.baseSX, this.baseSY);
      glow.setPosition(this.main.x, this.main.y).setDepth(this.main.depth + 1);
      this.scene.tweens.add({
        targets: glow,
        alpha: 0,
        duration: 700,
        ease: 'Quad.easeOut',
        onComplete: () => glow.destroy(),
      });
      this.squash(0.86, 1.16, 900, 'Elastic.easeOut');
      this.layoutOverlay();
      this.refreshBadge(true);
    });
  }

  /** Hiệu ứng thả công trình xuống. */
  drop(): void {
    const base = footprintBottom(this.x, this.y, this.size);
    this.fx.dustAt(base.x, base.y - 4, 4 + this.size * 2);
    const y = this.main.y;
    this.scene.tweens.killTweensOf(this.main);
    this.main.setScale(this.baseSX, this.baseSY);
    this.scene.tweens.add({ targets: this.main, y: { from: y - 10, to: y }, duration: 260, ease: 'Bounce.easeOut' });
  }

  destroy(): void {
    this.main.destroy();
    this.arms.forEach((a) => a.destroy());
    this.overlay.destroy();
  }

  // ---------- Nội bộ ----------

  private setTexture(key: string): void {
    // Chưa có tranh nào hợp (vừa đổi nền văn minh): giữ tranh đang hiện tới khi tranh mới về.
    if (this.isWall || key === this.tex || (key === NO_ART && this.tex)) return;
    this.scene.tweens.killTweensOf(this.main);
    const scale = applyBuildingTexture(this.main, this.type, key);
    this.baseSX = scale;
    this.baseSY = scale;
    this.tex = key;
    // Viền sáng khi chọn gắn với tranh cũ, gắn lại cho tranh mới.
    if (this.selected) {
      this.selected = false;
      this.setSelected(true);
    }
  }

  /** Tranh nên hiện lúc này: giàn giáo theo tiến độ khi đang xây mới, còn lại là tranh theo cấp. */
  private wantedTexture(now: number): string {
    const task = this.building.task;
    if (task?.kind === 'build') {
      const key = scaffoldFor((now - task.start) / Math.max(1, task.end - task.start));
      if (this.scene.textures.exists(key)) return key;
      fetchBuildingArt(this.scene, [key]);
    }
    return buildingTexture(this.scene, this.type, Math.max(1, this.building.level));
  }

  /** Đang xây mà chưa có tranh giàn giáo: làm mờ công trình như trước. */
  private fadedBuild(): boolean {
    return this.building.task?.kind === 'build' && !this.tex.startsWith('scaffold');
  }

  private images(): Phaser.GameObjects.Image[] {
    return [...this.arms, this.main];
  }

  private layout(): void {
    if (this.isWall) this.layoutWall();
    else positionBuildingImage(this.main, this.type, this.x, this.y);
    // Khi đang kéo, công trình nổi lên trên mọi thứ để luôn nhìn thấy.
    if (this.dragging) for (const img of this.images()) img.setDepth(img.depth + 400_000);
    this.layoutOverlay();
  }

  /** Dựng ô tường theo hình dáng hiện tại: hình chính giữa ô, cánh tường nối sang ô bên ở phía sau. */
  private layoutWall(): void {
    this.main.setFrame(wallNodeFrame(this.shape, this.level));
    positionWallImage(this.main, this.x, this.y);
    const frames = wallArmFrames(this.shape, this.level);
    while (this.arms.length > frames.length) this.arms.pop()?.destroy();
    frames.forEach((frame, i) => {
      const img = (this.arms[i] ??= createWallImage(this.scene, frame));
      img.setFrame(frame);
      positionWallImage(img, this.x, this.y, true);
    });
  }

  private layoutOverlay(): void {
    const c = this.center();
    const top = this.topY();
    const depthBias = this.main.depth;
    this.overlay.setDepth(OVERLAY_DEPTH + depthBias);
    if (this.badge) {
      // Bảng cấp gắn ở mũi nền phía trước, giữa công trình.
      const bottom = footprintBottom(this.x, this.y, this.size);
      this.badge.setPosition(bottom.x, bottom.y - 1);
    }
    if (this.progress) this.progress.box.setPosition(c.x, top - 4);
    if (this.bubble) this.bubble.setPosition(c.x, top - 10);
  }

  private refreshState(): void {
    const b = this.building;
    const def = getDef(b.type);
    const building = this.fadedBuild();
    for (const img of this.images()) {
      img.setAlpha(building ? 0.72 : 1);
      if (building) img.setTint(0xc9b79a);
      else img.clearTint();
    }

    // Huy hiệu cấp (không áp dụng cho tường).
    if (!this.isWall) {
      if (!this.badge) this.createBadge();
      this.badgeText?.setText(String(Math.max(1, b.level)));
      this.badge?.setVisible(b.level >= 1);
      if (!this.evolving) this.refreshBadge(false);
    }

    // Thanh tiến độ.
    if (b.task && !this.progress) this.createProgress();
    if (!b.task && this.progress) {
      this.progress.box.destroy();
      this.progress = undefined;
    }

    // Bong bóng thu hoạch.
    if (def.production && !this.bubble) this.createBubble(def.production.resource);
    this.layoutOverlay();
    this.setOverlayScale(this.overlayScale);
  }

  /** Viền huy hiệu mang màu của bậc: đồng, bạc, vàng, lam ngọc, tử tinh. */
  private refreshBadge(pop: boolean): void {
    const tier = tierOf(this.building.level);
    // Biển rộng theo số chữ số, nên cấp 9 lên 10 cũng phải vẽ lại.
    const look = tier * 10 + String(this.building.level).length;
    if (!this.badgeRing || look === this.badgeLook) return;
    this.badgeLook = look;
    const col = tierColor(tier);
    const g = this.badgeRing;
    // Biển gỗ sẫm viền kim loại, hai đầu nhọn, viên ngọc màu bậc ở giữa mép trên.
    const w = 13 + Math.max(0, String(this.building.level).length - 1) * 2;
    const h = 7;
    const plate = (dx: number, dy: number, grow: number) =>
      [[-w - 4 - grow, 0], [-w - grow, -h - grow], [w + grow, -h - grow], [w + 4 + grow, 0], [w + grow, h + grow], [-w - grow, h + grow]].map(
        ([x, y]) => new Phaser.Math.Vector2(x + dx, y + dy),
      );
    g.clear();
    g.fillStyle(0x000000, 0.35).fillPoints(plate(0, 1.8, 1.4), true);
    g.fillStyle(col.main, 1).fillPoints(plate(0, 0, 1.5), true);
    g.fillStyle(0x12233f, 1).fillPoints(plate(0, 0, 0), true);
    g.fillStyle(0xffffff, 0.1).fillPoints([[-w, -h], [w, -h], [w + 4, 0], [-w - 4, 0]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    g.fillStyle(0x0a1528, 1).fillPoints([[0, -h - 5.4], [4.6, -h - 0.8], [0, -h + 3.8], [-4.6, -h - 0.8]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    g.fillStyle(col.main, 1).fillPoints([[0, -h - 3.9], [3.2, -h - 0.8], [0, -h + 2.4], [-3.2, -h - 0.8]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    g.fillStyle(0xffffff, 0.75).fillPoints([[-0.4, -h - 3], [-0.4, -h - 1], [-2.2, -h - 0.8]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    if (pop && this.badge) {
      this.scene.tweens.add({
        targets: this.badge,
        scale: { from: this.overlayScale * 1.8, to: this.overlayScale },
        duration: 600,
        ease: 'Back.easeOut',
      });
    }
  }

  private createBadge(): void {
    const g = this.scene.add.graphics();
    this.badgeRing = g;
    this.badgeText = this.scene.add
      .text(0, 0.8, '1', {
        fontFamily: '"Be Vietnam Pro", system-ui, sans-serif',
        fontStyle: '800',
        fontSize: '40px',
        color: '#fff4d2',
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setScale(0.25);
    this.badge = this.scene.add.container(0, 0, [g, this.badgeText]);
    this.overlay.add(this.badge);
  }

  private createProgress(): void {
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x0b1630, 0.92).fillRoundedRect(-30, -5, 60, 10, 5);
    bg.lineStyle(1.5, 0xe0b04a, 1).strokeRoundedRect(-30, -5, 60, 10, 5);
    const fill = this.scene.add.graphics();
    const text = this.scene.add
      .text(0, -8, '', {
        fontFamily: '"Be Vietnam Pro", sans-serif',
        fontStyle: '700',
        fontSize: '11px',
        color: '#fff3cf',
        stroke: '#0b1630',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setResolution(4);
    const box = this.scene.add.container(0, 0, [bg, fill, text]);
    this.overlay.add(box);
    this.progress = { box, fill, text };
  }

  private drawProgress(t: number): void {
    if (!this.progress) return;
    const g = this.progress.fill;
    g.clear();
    const w = Math.max(0, 56 * t);
    if (w < 1) return;
    const upgrade = this.building.task?.kind === 'upgrade';
    g.fillStyle(upgrade ? 0xf4c64e : 0x56d27c, 1).fillRoundedRect(-28, -3, w, 6, 3);
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(-28, -3, w, 2, 1);
  }

  private createBubble(resource: string): void {
    const g = this.scene.add.graphics();
    g.fillStyle(0x000000, 0.28).fillCircle(0, 1.6, 15.2);
    g.fillStyle(0xd99a2b, 1).fillCircle(0, 0, 14.6).fillTriangle(-6, 12, 6, 12, 0, 20);
    g.fillStyle(0xffe9b0, 1).fillCircle(0, 0, 12.8).fillTriangle(-4, 11.4, 4, 11.4, 0, 17);
    g.fillStyle(0xffffff, 0.7).fillEllipse(-1, -6.5, 16, 8);
    const icon = this.scene.add.image(0, 0, `icon-${resource}`).setDisplaySize(21, 21);
    const inner = this.scene.add.container(0, 0, [g, icon]);
    this.bubble = this.scene.add.container(0, 0, [inner]).setVisible(false);
    this.scene.tweens.add({ targets: inner, y: -5, duration: 760, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.scene.tweens.add({ targets: icon, angle: { from: -7, to: 7 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.overlay.add(this.bubble);
  }

  private pointInFootprint(wx: number, wy: number): boolean {
    const [t, r, b, l] = footprintCorners(this.x, this.y, this.size);
    return Phaser.Geom.Polygon.Contains(new Phaser.Geom.Polygon([t.x, t.y, r.x, r.y, b.x, b.y, l.x, l.y]), wx, wy);
  }

  private thump(): void {
    this.squash(1.01, 0.96, 220, 'Quad.easeOut');
  }

  /** Co giãn ảnh rồi trả về đúng tỉ lệ gốc, không bị lệch khi nhiều hiệu ứng chồng nhau. */
  private squash(fx: number, fy: number, duration: number, ease: string): void {
    this.scene.tweens.killTweensOf(this.main);
    this.scene.tweens.add({
      targets: this.main,
      scaleX: { from: this.baseSX * fx, to: this.baseSX },
      scaleY: { from: this.baseSY * fy, to: this.baseSY },
      duration,
      ease,
      onComplete: () => this.main.setScale(this.baseSX, this.baseSY),
    });
  }
}

function formatShort(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (m >= 60) return `${Math.floor(m / 60)} giờ ${m % 60} phút`;
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s} giây`;
}
