import type Phaser from 'phaser';
import { tierOf } from '../config/evolution';
import wallFrames from '../config/wallFrames.json';
import { depthFor, footprintCenter } from '../systems/iso';
import type { WallShape } from '../systems/wallShape';

/** Tranh tường của năm bậc, gom trong một tấm. Khung và điểm neo do `tools/cut_sheets.py walls` ghi ra. */
export const WALL_SHEET = { key: 'walls', url: 'assets/village/walls.webp' };

const FRAMES = wallFrames.frames as Record<string, number[]>;

/** Chia tấm tranh thành khung. Điểm neo của khung là tâm ô; đoạn thẳng có thêm hai nửa trái, phải để làm cánh tường. */
export function addWallFrames(scene: Phaser.Scene): void {
  const tex = scene.textures.get(WALL_SHEET.key);
  const add = (name: string, x: number, y: number, w: number, h: number, ox: number, oy: number) => {
    const frame = tex.add(name, 0, x, y, w, h);
    if (!frame) return;
    frame.customPivot = true;
    frame.pivotX = ox / w;
    frame.pivotY = oy / h;
  };
  for (const [name, [x, y, w, h, ox, oy]] of Object.entries(FRAMES)) {
    add(name, x, y, w, h, ox, oy);
    if (name[0] !== 'u' && name[0] !== 'v') continue;
    const cut = Math.round(ox);
    add(`${name}left`, x, y, cut, h, ox, oy);
    add(`${name}right`, x + cut, y, w - cut, h, ox - cut, oy);
  }
}

/** Khung của hình chính ở một ô: cấp 1–5 dùng tranh bậc I, 6–10 bậc II, ... */
export const wallNodeFrame = (shape: WallShape, level: number): string => `${shape.node}${tierOf(level)}`;

/** Khung của các cánh tường nối ra mép ô. */
export function wallArmFrames(shape: WallShape, level: number): string[] {
  return (['u', 'v'] as const).flatMap((axis) => {
    const arm = shape[axis];
    return arm ? [`${axis}${tierOf(level)}${arm === 'full' ? '' : arm}`] : [];
  });
}

export function createWallImage(scene: Phaser.Scene, frame: string): Phaser.GameObjects.Image {
  return scene.add.image(0, 0, WALL_SHEET.key, frame).setScale(1 / wallFrames.scale);
}

/** Đặt một mảnh tường vào ô (x, y). Cánh tường nằm sau trụ hoặc tháp cùng ô. */
export function positionWallImage(img: Phaser.GameObjects.Image, x: number, y: number, isArm = false): void {
  const c = footprintCenter(x, y, 1);
  img.setPosition(c.x, c.y).setDepth(depthFor(x, y, 1) - (isArm ? 5 : 0));
}
