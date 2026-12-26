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

/**
 * Chiêu của một đòn vừa trúng (`HitFx.kind`). Ở sân nhìn từ xa, tướng chính báo `skill1`…`skill3`;
 * Phó tướng chỉ báo `strike` nên lấy theo chiêu nó vừa tung (`last`).
 */
export function hitSlot(kind: string, last: number | undefined): number {
  const m = /^skill([123])$/.exec(kind);
  return m ? Number(m[1]) : kind === 'strike' ? last ?? 0 : 0;
}

const swung = new WeakMap<object, number>();
/** Đòn lan trúng nhiều đích trong cùng một khung hình thì chỉ đích đầu vẽ nét vung hay vật ném ra. `owner`: mỗi tướng một khoá. */
export function firstHit(owner: object, fx: FightFx): boolean {
  const { frame } = fx.scene.game.loop;
  if (swung.get(owner) === frame) return false;
  swung.set(owner, frame);
  return true;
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

/** Tấm nằm bẹp trên đất và xoay tại chỗ: ép dẹt ở khung `disc`, xoay ở ảnh `face`. Xoay thẳng ảnh đã ép dẹt thì tấm bị nghiêng. */
export function flat(
  fx: FightFx, tex: string, x: number, y: number, life: number, delay: number, depth: number,
  draw: (disc: Phaser.GameObjects.Container, face: Phaser.GameObjects.Image, u: number) => void,
): void {
  const face = fx.scene.add.image(0, 0, tex), disc = fx.scene.add.container(x, y, [face]).setDepth(depth);
  fx.add([disc], life, (u) => draw(disc, face, u), delay);
}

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
