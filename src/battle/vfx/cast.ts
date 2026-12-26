/** Việc chung của các bộ hiệu ứng tướng: chiêu thứ mấy, cỡ trên sân nhìn từ xa, chỗ đứng của tướng, tranh lớn vẽ sẵn. */
import type Phaser from 'phaser';
import { ARENA } from '../arena/types';
import type { FightFx } from '../FightFx';
import type { HeroBody } from '../heroes/heroVfx';
import { sprite, type LayerOpts } from './kit';

export type Spot = { x: number; y: number };
export const WHITE = 0xffffff;
export const TAU = Math.PI * 2;

/** Chiêu 1, 2, 3 theo tên động tác; 0 là đòn thường. */
export function slotOf(action: string): 0 | 1 | 2 | 3 {
  const m = /skill([123])$/i.exec(action);
  return m ? (Number(m[1]) as 1 | 2 | 3) : 0;
}

/** Sân nhìn từ xa: tướng nhỏ trên màn nên chiêu vẽ lớn hơn một bậc. */
export const sizeOf = (c: { h: number; arena: boolean }): number => c.h * (c.arena ? 1 : 1.45);

export const live = (b?: HeroBody): b is HeroBody => !!b?.active && b.visible;

/** Chân tướng lúc này, theo hình đang vẽ. Mất hình thì lấy chỗ ra chiêu. */
export const feetOf = (c: { x: number; y: number; body?: HeroBody }): Spot => (live(c.body) ? { x: c.body.x, y: c.body.y } : { x: c.x, y: c.y });

/** Giữ điểm trong sàn đấu như mô phỏng. Sân nhìn từ xa đã kẹp sẵn. */
export const onFloor = (arena: boolean, p: Spot, pad = 44): Spot =>
  arena ? { x: Math.min(ARENA.width - pad, Math.max(pad, p.x)), y: Math.min(ARENA.floorBottom, Math.max(ARENA.floorTop, p.y)) } : p;

/** Điểm trên cung quanh `(x, y)`, chiều sâu ép dẹt theo góc nhìn sân. */
export const rim = (x: number, y: number, radius: number, angle: number, squash = 0.42): Spot => ({ x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius * squash });

/**
 * Tranh lớn `fxart-<tên>` (khai báo ở SKILL_ART trong SpellArt.ts) sống `life` ms.
 * `step` nhận tỉ lệ `k` để tranh cao đúng `tall` px. Tranh chưa tải kịp thì bỏ qua.
 */
export function bigArt(
  fx: FightFx, name: string, x: number, y: number, tall: number, life: number,
  step: (im: Phaser.GameObjects.Image, u: number, k: number) => void, o: LayerOpts & { tint?: number } = {},
): Phaser.GameObjects.Image | null {
  const key = `fxart-${name}`, { textures } = fx.scene;
  if (!textures.exists(key)) return null;
  const k = tall / Math.max(1, textures.getFrame(key).height);
  return sprite(fx, key, x, y, o.tint ?? WHITE, life, (im, u) => step(im, u, k), { additive: false, ...o });
}
