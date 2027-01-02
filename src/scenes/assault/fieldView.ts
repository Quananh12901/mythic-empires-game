/** Mặt sân của trận trực diện: tranh chiến trường, vùng xanh của phe mình, vùng đỏ của phe địch, dải trống ở giữa. Vào trận thì các vạch tan hết. */
import type Phaser from 'phaser';
import { toField, type Pt } from '../../battle/assault/grid';
import { GROUND_RATIO, GROUND_W } from '../../config/battlefields';
import { FIELD, fieldAngle, spotTile, type FieldSide } from '../../config/field';
import type { CameraArea } from '../../world/CameraController';

const DEPTH = -3;
const TINT: Record<FieldSide, number> = { ally: 0x58c8ff, enemy: 0xff5a48 };

/** Bốn góc của một vùng đặt quân (toạ độ sân). */
export function zoneCorners(angle: number, side: FieldSide): Pt[] {
  const k = side === 'ally' ? -1 : 1;
  const near = FIELD.gap * k;
  const far = (FIELD.gap + FIELD.depth) * k;
  return ([[near, -FIELD.half], [far, -FIELD.half], [far, FIELD.half], [near, FIELD.half]] as const).map(([along, across]) => {
    const p = spotTile(angle, { along, across });
    return toField(p.x, p.y);
  });
}

/** Phần đất của trận: đúng bằng tấm tranh chiến trường, tâm tranh ở giữa sân. Máy quay không ra khỏi đây nên mép sân luôn là cảnh vẽ. */
export function fieldArea(angle: number): CameraArea {
  const mid = spotTile(angle, { along: 0, across: 0 });
  const c = toField(mid.x, mid.y);
  const w = angle === fieldAngle(true) ? GROUND_W.portrait : GROUND_W.landscape;
  const h = w * GROUND_RATIO;
  return { x: c.x - w / 2, y: c.y - h / 2, w, h, maxZoom: 1.35 };
}

export class FieldView {
  private readonly zones: Phaser.GameObjects.Graphics;
  private readonly mid: Phaser.GameObjects.Graphics;
  private alpha = 1;

  /** `both`: người chơi xếp cả hai phe, nên hai vùng sáng như nhau. */
  constructor(scene: Phaser.Scene, angle: number, both: boolean) {
    this.zones = scene.add.graphics().setDepth(DEPTH);
    this.mid = scene.add.graphics().setDepth(DEPTH);
    for (const side of ['ally', 'enemy'] as const) {
      const c = zoneCorners(angle, side) as Phaser.Math.Vector2[];
      const lit = both || side === 'ally';
      this.zones.fillStyle(TINT[side], lit ? 0.17 : 0.09).fillPoints(c, true);
      this.zones.lineStyle(6, TINT[side], lit ? 0.85 : 0.4).strokePoints(c, true, true);
    }
    const [a, b] = [-FIELD.half, FIELD.half].map((across) => {
      const p = spotTile(angle, { along: 0, across });
      return toField(p.x, p.y);
    });
    const dash = 18;
    this.mid.lineStyle(5, 0xffffff, 0.4);
    for (let i = 0; i < dash; i += 2) {
      const at = (k: number) => ({ x: a.x + ((b.x - a.x) * k) / dash, y: a.y + ((b.y - a.y) * k) / dash });
      const p = at(i);
      const q = at(i + 1);
      this.mid.lineBetween(p.x, p.y, q.x, q.y);
    }
  }

  update(dt: number, arranging: boolean): void {
    this.alpha += ((arranging ? 1 : 0) - this.alpha) * (1 - Math.exp(-dt / 220));
    this.zones.setAlpha(this.alpha);
    this.mid.setAlpha(this.alpha);
  }

  destroy(): void {
    this.zones.destroy();
    this.mid.destroy();
  }
}
