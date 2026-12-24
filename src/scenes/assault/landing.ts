/**
 * Dấu báo chỗ địch đổ bộ. Lúc xếp quân: cờ đánh số cho từng đợt. Trong trận: vòng đỏ nhấp nháy trên đất trước khi địch xuống,
 * và mũi tên ở mép màn khi chỗ đó nằm ngoài khung nhìn.
 */
import type Phaser from 'phaser';
import { toField, type Pt } from '../../battle/assault/grid';
import { MAP_TILES } from '../../config/constants';

/** Mũi tên đứng cách mép màn chừng này (px CSS). */
const INSET = 34;

const MID_X = toField(MAP_TILES / 2, MAP_TILES / 2).x;
/** Cỡ cờ đánh số (px CSS). */
const FLAG = 15;
/** Hai đợt đổ bộ gần nhau hơn chừng này (px sân) thì cờ đứng cạnh nhau cho khỏi chồng. */
const FLAG_NEAR = 170;

export class LandingMark {
  private g: Phaser.GameObjects.Graphics;
  private flags: { at: Pt; beside: number; label: Phaser.GameObjects.Text }[] = [];
  /** Các chỗ địch sắp xuống, và giờ xuống. */
  private spots: readonly Pt[] = [];
  private until = 0;

  constructor(private scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(4950);
  }

  /** Báo trước những chỗ địch sẽ xuống cùng một lúc. */
  show(points: readonly Pt[], until: number): void {
    this.spots = points.map(({ x, y }) => ({ x, y }));
    this.until = until;
  }

  /** Cắm cờ số ở chỗ từng đợt sẽ đổ bộ; danh sách rỗng là nhổ hết cờ. `label`: chữ trên cờ, bỏ trống thì đánh số theo thứ tự. */
  plan(points: readonly Pt[], label?: string): void {
    for (const f of this.flags) f.label.destroy();
    this.flags = points.map((p, i) => {
      const beside = points.slice(0, i).filter((o) => Math.hypot(o.x - p.x, o.y - p.y) < FLAG_NEAR).length;
      const text = this.scene.add
        .text(0, 0, label ?? String(i + 1), { fontFamily: '"Be Vietnam Pro", system-ui, sans-serif', fontSize: '40px', fontStyle: '700', color: '#ffffff' })
        .setOrigin(0.5)
        .setDepth(4951);
      return { at: p, beside, label: text };
    });
  }

  private drawFlags(now: number, dpr: number): void {
    const { g } = this;
    const px = dpr / this.scene.cameras.main.zoom;
    const beat = 0.5 + 0.5 * Math.sin(now / 420);
    for (const { at, beside, label } of this.flags) {
      g.lineStyle(4, 0xff5a4a, 0.45 + 0.3 * beat).strokeEllipse(at.x, at.y, 250, 140, 48);
      g.fillStyle(0xff3a34, 0.12 + 0.06 * beat).fillEllipse(at.x, at.y, 250, 140, 48);
      const r = FLAG * px;
      // Cờ đứng cạnh lùi về phía giữa làng, để khỏi ra ngoài mép màn.
      const x = at.x + beside * r * 2.4 * (at.x > MID_X ? -1 : 1);
      const y = at.y - r * 2.1;
      g.fillStyle(0xe23b30, 1).fillTriangle(x - r * 0.45, y + r * 0.8, x + r * 0.45, y + r * 0.8, x, at.y);
      g.fillCircle(x, y, r);
      g.lineStyle(2 * px, 0xffe9c8, 1).strokeCircle(x, y, r);
      label.setPosition(x, y).setScale((r * 1.25) / 40);
    }
  }

  /** `now`: giờ trận. `band`: phần màn bị giao diện che ở trên và dưới (px CSS). */
  update(now: number, band: { top: number; bottom: number }, dpr: number): void {
    this.g.clear();
    this.drawFlags(now, dpr);
    // Địch đã xuống rồi thì giữ dấu thêm một chút để kịp nhìn.
    if (now > this.until + 900) this.spots = [];
    for (const at of this.spots) this.drawSpot(at, now, band, dpr);
  }

  private drawSpot(at: Pt, now: number, band: { top: number; bottom: number }, dpr: number): void {
    const { g } = this;
    const cam = this.scene.cameras.main;
    const px = 1 / cam.zoom;
    const beat = 0.5 + 0.5 * Math.sin(now / 130);
    for (const k of [1, 0.66, 0.33]) g.lineStyle(7 - k * 2, 0xff5a4a, 0.35 + 0.5 * beat).strokeEllipse(at.x, at.y, 330 * (k + 0.12 * beat), 186 * (k + 0.12 * beat), 48);
    g.fillStyle(0xff3a34, 0.12 + 0.1 * beat).fillEllipse(at.x, at.y, 330, 186, 48);

    const v = cam.worldView;
    const pad = INSET * dpr * px;
    const x0 = v.x + pad;
    const x1 = v.right - pad;
    const y0 = v.y + pad + band.top * dpr * px;
    const y1 = v.bottom - pad - band.bottom * dpr * px;
    if (at.x > x0 && at.x < x1 && at.y > y0 && at.y < y1) return;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const dx = at.x - cx;
    const dy = at.y - cy;
    const k = Math.min((x1 - x0) / 2 / Math.max(1, Math.abs(dx)), (y1 - y0) / 2 / Math.max(1, Math.abs(dy)));
    const x = cx + dx * k;
    const y = cy + dy * k;
    const a = Math.atan2(dy, dx);
    const r = (17 + 4 * beat) * dpr * px;
    const p = (turn: number, len: number) => ({ x: x + Math.cos(a + turn) * len, y: y + Math.sin(a + turn) * len });
    const [tip, l, n, rr] = [p(0, r * 1.25), p(2.45, r * 1.15), p(Math.PI, r * 0.45), p(-2.45, r * 1.15)];
    const shape = [tip, l, n, rr] as Phaser.Math.Vector2[];
    g.fillStyle(0xff4a3c, 0.95).fillPoints(shape, true);
    g.lineStyle(2.5 * dpr * px, 0xfff0d8, 0.95).strokePoints(shape, true, true);
  }

  destroy(): void {
    this.plan([]);
    this.g.destroy();
  }
}
