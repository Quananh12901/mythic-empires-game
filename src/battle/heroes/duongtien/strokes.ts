/** Nét vẽ dùng chung cho hai bộ hiệu ứng của Dương Tiễn (`vfx.ts` hình người, `formVfx.ts` Pháp Tướng): vạch sáng, sét đen, đất nứt, tranh vẽ tay, chỗ con mắt thứ ba. */
import type Phaser from 'phaser';
import frames from '../../../config/duongtienFrames.json';
import type { FightFx } from '../../FightFx';
import { skillArtKey } from '../../HeroSheetRig';
import { feetOf, live, sizeOf as heightOf, WHITE, type Spot } from '../../vfx/cast';
import { bolt, clamp01, easeIn, easeOut, qty, sparks, sprite, type LayerOpts, type SparkOpts } from '../../vfx/kit';
import type { HeroBody } from '../heroVfx';
import { texFeather, texGash, texLine } from './art';

export const RIM = 0xc9b8ff;
export const INK = 0x06050c;
export const EYE_GLOW = 0x7a55ff;
export const DUST = 0xcfc6e2;

export const ease = (u: number) => u * u * (3 - 2 * u);
/** Cỡ hiệu ứng theo chiều cao tướng. Lúc khổng lồ chỉ to thêm một phần, để cột sáng và chớp nổ không trùm kín địch. */
export const sized = (h: number, normal: number): number => (h > normal ? normal + (h - normal) * 0.3 : h);
export const sizeOf = (c: { h: number; arena: boolean }): number => sized(heightOf(c), c.arena ? 120 : 160);
/** Đang dùng tấm tranh ra chiêu, đang dùng tranh Pháp Tướng. */
export const casting = (b: HeroBody): boolean => b.texture.key.includes('skills');
export const towering = (b: HeroBody): boolean => b.texture.key.includes('-tf');
/** Mắt thứ ba giữa trán, đúng khung hình đang vẽ (tools/cut_duongtien.py ghi chỗ con mắt trên từng khung). Không có hình tướng thì ước theo chiều cao `h` trên màn. */
export function brow(c: { x: number; y: number; body?: HeroBody }, f: number, h: number): Spot {
  const b = c.body, eye = live(b) ? frames.eyes[towering(b) ? (casting(b) ? 'tfSkills' : 'tf') : casting(b) ? 'skills' : 'base'][Number(b.frame.name)] : undefined;
  if (!b || !eye) return { x: feetOf(c).x + f * h * 0.01, y: feetOf(c).y - h * 0.87 };
  const dx = (eye[0] - b.displayOriginX) * b.scaleX, dy = (eye[1] - b.displayOriginY) * b.scaleY, cos = Math.cos(b.rotation), sin = Math.sin(b.rotation);
  return { x: b.x + dx * cos - dy * sin, y: b.y + dx * sin + dy * cos };
}

export type Drawn = keyof typeof frames.art;
/** Tranh vẽ tay của chiêu, đặt theo điểm neo đã đo. `glow`: chỉ lấy bóng hình, tô kín màu rìa. Chưa tải kịp thì bỏ qua. */
export function drawn(fx: FightFx, name: Drawn, x: number, y: number, life: number, step: (im: Phaser.GameObjects.Image, u: number) => void, o: LayerOpts & { glow?: boolean; frame?: number } = {}): void {
  const key = skillArtKey('duongtien', name), c = frames.art[name];
  if (!fx.scene.textures.exists(key)) return;
  const im = sprite(fx, key, x, y, WHITE, life, step, { additive: !!o.glow, ...o }).setOrigin(c.ax / c.fw, c.ay / c.fh).setFrame(o.frame ?? 0);
  if (o.glow) im.setTintFill(RIM);
}

/** Vạch sáng nhọn hai đầu từ A tới B, vươn ra trong `draw` ms rồi mảnh dần. `draw` 0: hiện trọn ngay, để nhịp khựng hình vẫn thấy cả vạch. */
export function streak(fx: FightFx, a: Spot, b: Spot, thick: number, life: number, o: LayerOpts & { draw?: number } = {}): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y), rot = Math.atan2(b.y - a.y, b.x - a.x), draw = o.draw ?? 40;
  if (len < 4) return;
  sprite(fx, texLine(fx.scene), a.x, a.y, WHITE, life, (im, u) => {
    const go = draw > 0 ? easeOut(clamp01((u * life) / draw)) : 1;
    im.setPosition(a.x + ((b.x - a.x) * go) / 2, a.y + ((b.y - a.y) * go) / 2).setRotation(rot);
    im.setScale((len * go) / 1024, (thick / 64) * (1 - easeIn(u))).setAlpha((o.alpha ?? 1) * clamp01((1 - u) * 3));
  }, { additive: false, ...o });
}

/** Sét đen viền trắng. */
export const black = (fx: FightFx, a: Spot, b: Spot, width: number, o: LayerOpts & { life?: number; forks?: number } = {}): void =>
  bolt(fx, a.x, a.y, b.x, b.y, RIM, { width, dark: true, forks: 2, life: 240, ...o });

/** Đất nứt chạy từ A tới B trong `run` ms, nóng trắng rồi nguội dần. */
export function gash(fx: FightFx, a: Spot, b: Spot, thick: number, run: number, life: number, o: { delay?: number; depth?: number; even?: boolean } = {}): void {
  const f = b.x >= a.x ? 1 : -1, len = Math.hypot(b.x - a.x, b.y - a.y), rot = f * Math.atan2(b.y - a.y, Math.abs(b.x - a.x)), depth = o.depth ?? fx.depthGround + 1.5;
  for (const hot of [false, true]) {
    const all = hot ? run + 380 : life;
    sprite(fx, texGash(fx.scene), a.x, a.y, hot ? RIM : WHITE, all, (im, u) => {
      const go = clamp01((u * all) / run);
      im.setOrigin(0, 0.5).setCrop(0, 0, 1024 * (o.even ? go : easeOut(go)), 224).setRotation(rot);
      im.setScale((f * len) / 1024, (thick * (hot ? 1.3 : 1)) / 224).setAlpha(hot ? 0.8 * (1 - u) : clamp01((1 - u) * 2.4));
    }, { additive: hot, delay: o.delay, depth: depth + (hot ? 0.1 : 0) });
  }
}

export const feathers = (fx: FightFx, x: number, y: number, n: number, h: number, o: SparkOpts = {}): void =>
  sparks(fx, x, y, n, h * 2.4, [WHITE], { tex: texFeather(fx.scene), tumble: true, additive: false, angle: -Math.PI / 2, spread: 1.7, gravity: h * 1.7, life: 950, size: (h * 0.34) / 128, ...o });

/** Đá văng, to theo tướng. */
export const rubble = (fx: FightFx, x: number, y: number, n: number, f: number, h: number): void => fx.rocks(x, y, qty(fx, n), f, h / 130);
