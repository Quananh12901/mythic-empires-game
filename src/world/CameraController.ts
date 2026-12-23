import Phaser from 'phaser';
import { CAMERA, MAP_IMAGE_H, MAP_IMAGE_W } from '../config/constants';

/** Phần đất camera được nhìn (toạ độ thế giới). `maxZoom`: mức phóng to nhất theo px CSS, bỏ trống thì theo cỡ bản đồ làng. */
export interface CameraArea {
  x: number;
  y: number;
  w: number;
  h: number;
  maxZoom?: number;
}

const VILLAGE_AREA: CameraArea = { x: 0, y: 0, w: MAP_IMAGE_W, h: MAP_IMAGE_H };

/**
 * Điều khiển camera: kéo, quán tính, zoom bằng chuột và hai ngón tay, giới hạn trong bản đồ.
 * Mọi toạ độ màn hình ở đây là pixel của game (đã nhân devicePixelRatio).
 */
export class CameraController {
  private cam: Phaser.Cameras.Scene2D.Camera;
  private velocity = new Phaser.Math.Vector2();
  private pinch: { dist: number; midX: number; midY: number } | null = null;
  private zoomTween: Phaser.Tweens.Tween | null = null;
  /** Cỡ khung nhìn ở lần tính trước. Phaser tự đổi cỡ camera trước khi báo tới đây nên phải tự nhớ. */
  private viewW = 0;
  private viewH = 0;
  minZoom = 1;
  maxZoom = 3;
  onZoomChanged?: (userZoom: number) => void;

  constructor(
    private scene: Phaser.Scene,
    private dpr: number,
    private area: CameraArea = VILLAGE_AREA,
  ) {
    this.cam = scene.cameras.main;
    this.cam.setBounds(area.x, area.y, area.w, area.h);
    this.cam.setRoundPixels(false);
    this.updateLimits();
  }

  /** Zoom so với kích thước CSS (không tính dpr), dùng để co giãn chữ và nhãn. */
  get userZoom(): number {
    return this.cam.zoom / this.dpr;
  }

  get isPinching(): boolean {
    return this.pinch !== null;
  }

  setDpr(dpr: number): void {
    this.dpr = dpr;
    this.updateLimits();
  }

  /**
   * Tính lại giới hạn zoom: nhỏ nhất là vừa phủ kín màn hình để không lộ khoảng trống.
   * Điểm đang ở giữa màn hình vẫn ở giữa sau khi cửa sổ đổi cỡ hoặc xoay máy.
   */
  updateLimits(): void {
    const { width, height } = this.scene.scale.gameSize;
    const midX = this.cam.scrollX + (this.viewW || width) / 2;
    const midY = this.cam.scrollY + (this.viewH || height) / 2;
    this.viewW = width;
    this.viewH = height;
    this.cam.setSize(width, height);
    this.cam.setScroll(midX - width / 2, midY - height / 2);
    const { w, h, maxZoom } = this.area;
    this.minZoom = Math.max(width / w, height / h);
    this.maxZoom = maxZoom ? Math.max(this.minZoom, maxZoom * this.dpr) : Math.max(this.minZoom * CAMERA.maxZoomFactor, 2.4 * this.dpr);
    this.setZoom(Phaser.Math.Clamp(this.cam.zoom, this.minZoom, this.maxZoom));
  }

  setZoom(z: number): void {
    this.cam.setZoom(Phaser.Math.Clamp(z, this.minZoom, this.maxZoom));
    this.clampScroll();
    this.onZoomChanged?.(this.userZoom);
  }

  /** Điểm thế giới dưới toạ độ màn hình, tính trực tiếp để không phụ thuộc ma trận của khung trước. */
  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const c = this.cam;
    return {
      x: (sx - c.width / 2) / c.zoom + c.width / 2 + c.scrollX,
      y: (sy - c.height / 2) / c.zoom + c.height / 2 + c.scrollY,
    };
  }

  /** Zoom giữ nguyên điểm thế giới nằm dưới (sx, sy). */
  zoomAt(factor: number, sx: number, sy: number): void {
    const c = this.cam;
    const before = this.screenToWorld(sx, sy);
    const z = Phaser.Math.Clamp(c.zoom * factor, this.minZoom, this.maxZoom);
    if (z === c.zoom) return;
    c.setZoom(z);
    c.scrollX = before.x - c.width / 2 - (sx - c.width / 2) / z;
    c.scrollY = before.y - c.height / 2 - (sy - c.height / 2) / z;
    this.clampScroll();
    this.onZoomChanged?.(this.userZoom);
  }

  /** Zoom mượt (dùng cho con lăn chuột). */
  smoothZoomAt(factor: number, sx: number, sy: number): void {
    this.zoomTween?.stop();
    const state = { t: 0 };
    let applied = 1;
    this.zoomTween = this.scene.tweens.add({
      targets: state,
      t: 1,
      duration: 140,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        const target = Math.pow(factor, state.t);
        this.zoomAt(target / applied, sx, sy);
        applied = target;
      },
    });
  }

  panBy(dx: number, dy: number): void {
    this.cam.scrollX -= dx / this.cam.zoom;
    this.cam.scrollY -= dy / this.cam.zoom;
    this.clampScroll();
  }

  centerOn(wx: number, wy: number, duration = 0): void {
    if (duration <= 0) {
      this.cam.centerOn(wx, wy);
      this.clampScroll();
      return;
    }
    this.cam.pan(wx, wy, duration, 'Sine.easeInOut');
  }

  /** Bắt đầu trượt quán tính với vận tốc (px game mỗi ms). */
  release(vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy);
    if (speed < 0.05) return;
    const max = 3 * this.dpr;
    const k = speed > max ? max / speed : 1;
    this.velocity.set(vx * k * 16, vy * k * 16);
  }

  stop(): void {
    this.zoomTween?.stop();
    this.zoomTween = null;
    this.cam.panEffect.reset();
    this.velocity.set(0, 0);
  }

  // ---------- Hai ngón tay ----------

  pinchStart(a: Phaser.Input.Pointer, b: Phaser.Input.Pointer): void {
    this.stop();
    this.pinch = {
      dist: Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
  }

  pinchMove(a: Phaser.Input.Pointer, b: Phaser.Input.Pointer): void {
    if (!this.pinch) return this.pinchStart(a, b);
    const dist = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    this.panBy(midX - this.pinch.midX, midY - this.pinch.midY);
    if (this.pinch.dist > 10) this.zoomAt(dist / this.pinch.dist, midX, midY);
    this.pinch = { dist, midX, midY };
  }

  pinchEnd(): void {
    this.pinch = null;
  }

  update(delta: number): void {
    if (this.velocity.lengthSq() < 0.01) return;
    const f = Math.pow(CAMERA.friction, delta / 16.67);
    this.panBy(this.velocity.x * (delta / 16.67), this.velocity.y * (delta / 16.67));
    this.velocity.scale(f);
  }

  private clampScroll(): void {
    const c = this.cam;
    const viewW = c.width / c.zoom;
    const viewH = c.height / c.zoom;
    const offX = (c.width - viewW) / 2;
    const offY = (c.height - viewH) / 2;
    const { x, y, w, h } = this.area;
    const minX = x - offX;
    const minY = y - offY;
    const maxX = x + w - viewW - offX;
    const maxY = y + h - viewH - offY;
    c.scrollX = maxX < minX ? (minX + maxX) / 2 : Phaser.Math.Clamp(c.scrollX, minX, maxX);
    c.scrollY = maxY < minY ? (minY + maxY) / 2 : Phaser.Math.Clamp(c.scrollY, minY, maxY);
  }
}
