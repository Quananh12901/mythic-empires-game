import Phaser from 'phaser';
import { getDef, textureFor } from '../config/buildings';
import type { CivId } from '../config/civilizations';
import { HEROES } from '../config/heroes';
import spriteMeta from '../config/spriteMeta.json';
import { game } from '../core/GameContext';
import type { BuildingTypeId } from '../core/types';
import { depthFor, footprintBottom, gridToWorld } from '../systems/iso';
import { wallTextureKey } from './ProceduralTextures';

/** Nền văn minh hiển thị cho Nhà chính: theo phe của tài khoản, hoặc theo tướng dẫn đầu trong ?dev. */
export function activeKingdomCiv(): CivId | null {
  try {
    const ctx = game();
    return ctx.data.civ ?? HEROES[ctx.heroes.leader()]?.civ ?? null;
  } catch {
    return null;
  }
}

/** Tranh mặt đất của làng theo nền văn minh; chưa chọn nền thì dùng đồng cỏ chung. */
export const villageMapUrl = (civ: CivId | null): string => `assets/landing/${civ ? `village-${civ}` : 'meadow'}.webp`;

interface SpriteMeta {
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  baseWidth: number;
}

const META = spriteMeta as Record<string, SpriteMeta>;

/** Nền cỏ trong tranh rộng bằng bao nhiêu phần vùng chiếm chỗ trên lưới. */
const BASE_FIT = 1.04;

/** Tỉ lệ để nền cỏ của tranh khớp đúng vùng size×size ô. Mỗi bậc có tỉ lệ riêng nên chân đế luôn cùng cỡ. */
export function spriteScale(type: BuildingTypeId, texture = getDef(type).texture): number {
  const def = getDef(type);
  const meta = META[texture];
  if (!meta) return 1;
  return (def.size * 32 * BASE_FIT) / meta.baseWidth;
}

/** Texture có sẵn trong scene cho công trình ở cấp này (bỏ qua tranh bậc chưa tải được). */
export function buildingTexture(scene: Phaser.Scene, type: BuildingTypeId, level: number): string {
  const key = textureFor(type, level, activeKingdomCiv());
  return scene.textures.exists(key) ? key : getDef(type).texture;
}

/** Tạo ảnh công trình (không gồm tường) đã đặt điểm neo ở đỉnh dưới của nền cỏ. */
export function createBuildingImage(scene: Phaser.Scene, type: BuildingTypeId, level = 1): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, '__DEFAULT');
  applyBuildingTexture(img, type, buildingTexture(scene, type, level));
  return img;
}

/** Đổi tranh và đặt lại điểm neo, tỉ lệ theo tranh mới. Trả về tỉ lệ đã đặt. */
export function applyBuildingTexture(img: Phaser.GameObjects.Image, type: BuildingTypeId, texture: string): number {
  const meta = META[texture];
  img.setTexture(texture);
  if (meta) img.setOrigin(meta.anchorX / meta.width, meta.anchorY / meta.height);
  const scale = spriteScale(type, texture);
  img.setScale(scale);
  return scale;
}

export function positionBuildingImage(img: Phaser.GameObjects.Image, type: BuildingTypeId, x: number, y: number): void {
  const size = getDef(type).size;
  const p = footprintBottom(x, y, size);
  img.setPosition(p.x, p.y + size * 0.35);
  img.setDepth(depthFor(x, y, size));
}

/** Đặt một mảnh tường (trụ hoặc đoạn nối) tại ô (x, y). */
export function createWallPiece(
  scene: Phaser.Scene,
  part: 'post' | 'linkU' | 'linkV',
  level: number,
): Phaser.GameObjects.Image {
  const key = wallTextureKey(part, level);
  const img = scene.add.image(0, 0, key);
  applyWallOrigin(img);
  return img;
}

export function applyWallOrigin(img: Phaser.GameObjects.Image): void {
  const data = img.texture.customData as { originX: number; originY: number; scale: number };
  img.setOrigin(data.originX / img.width, data.originY / img.height);
  img.setScale(1 / data.scale);
}

export function positionWallPiece(img: Phaser.GameObjects.Image, part: 'post' | 'linkU' | 'linkV', x: number, y: number): void {
  const p = gridToWorld(x, y);
  img.setPosition(p.x, p.y);
  // Đoạn nối nằm giữa hai trụ theo chiều sâu.
  img.setDepth(depthFor(x, y, 1) + (part === 'post' ? 0 : -5));
}

/** Chiều cao hiển thị của công trình, dùng để đặt thanh tiến độ phía trên. */
export function spriteTopY(type: BuildingTypeId, x: number, y: number, texture = getDef(type).texture): number {
  const def = getDef(type);
  if (type === 'wall') return gridToWorld(x + 0.5, y + 0.5).y - 26;
  const meta = META[texture];
  const bottom = footprintBottom(x, y, def.size).y;
  if (!meta) return bottom - def.size * 30;
  return bottom - meta.anchorY * spriteScale(type, texture);
}
