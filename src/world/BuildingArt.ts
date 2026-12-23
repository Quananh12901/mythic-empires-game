import Phaser from 'phaser';
import { askArt, hasOrQueued } from '../battle/loadGuard';
import { buildingImageUrl, getDef, textureFor } from '../config/buildings';
import type { CivId } from '../config/civilizations';
import { tierOf, tierRange } from '../config/evolution';
import { HEROES } from '../config/heroes';
import spriteMeta from '../config/spriteMeta.json';
import { game } from '../core/GameContext';
import type { BuildingTypeId } from '../core/types';
import { depthFor, footprintBottom } from '../systems/iso';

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

/** Texture trong suốt có sẵn của Phaser, dùng khi chưa có tranh nào của công trình. */
export const NO_ART = '__DEFAULT';

/** Khoá này có phải tranh công trình không. */
export const isBuildingArt = (key: string): boolean => key in META;

/** Nạp thêm tranh công trình còn thiếu. Tải xong tấm nào, WorldScene thay ngay cho nhà đang chờ tấm đó. */
export function fetchBuildingArt(scene: Phaser.Scene, keys: readonly string[]): void {
  for (const key of keys) {
    if (hasOrQueued(scene, key)) continue;
    askArt(scene, key, () => scene.load.image(key, buildingImageUrl(key)));
  }
}

/** Tranh đúng bậc của công trình. Chưa có thì xin nạp và tạm dùng bậc thấp hơn gần nhất đã có. */
export function buildingTexture(scene: Phaser.Scene, type: BuildingTypeId, level: number): string {
  const civ = activeKingdomCiv();
  const key = textureFor(type, level, civ);
  if (scene.textures.exists(key)) return key;
  fetchBuildingArt(scene, [key]);
  for (let tier = tierOf(level) - 1; tier >= 1; tier--) {
    const lower = textureFor(type, tierRange(tier).from, civ);
    if (scene.textures.exists(lower)) return lower;
  }
  return NO_ART;
}

/** Tạo ảnh công trình (không gồm tường) đã đặt điểm neo ở đỉnh dưới của nền cỏ. */
export function createBuildingImage(scene: Phaser.Scene, type: BuildingTypeId, level = 1): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, NO_ART);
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

/** Mép trên của tranh công trình (không gồm tường), dùng để đặt thanh tiến độ phía trên. */
export function spriteTopY(type: BuildingTypeId, x: number, y: number, texture = getDef(type).texture): number {
  const def = getDef(type);
  const meta = META[texture];
  const bottom = footprintBottom(x, y, def.size).y;
  if (!meta) return bottom - def.size * 30;
  return bottom - meta.anchorY * spriteScale(type, texture);
}
