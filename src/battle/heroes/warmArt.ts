import type Phaser from 'phaser';
import type { HeroId } from '../../config/heroes';
import { crestTexture } from '../heroCrest';
import * as kit from '../vfx/textures';
import * as chucuoi from './chucuoi/art';
import * as diepham from './diepham/kim';
import * as duongtien from './duongtien/art';
import * as phaptuong from './duongtien/formArt';
import * as giacatluong from './giacatluong/art';
import * as hangnga from './hangnga/art';
import * as kael from './kael/art';
import * as lubu from './lubu/ink';
import { warmInk } from './megumi/ink';
import * as shiki from './megumi/shikiTex';
import * as nguumavuong from './nguumavuong/art';
import * as nhaiti from './nhaiti/art';
import * as nhatthuc from './nhatthuc/art';
import * as thanhsuong from './thanhsuong/art';
import * as vanlong from './vanlong/art';
import * as wukong from './wukong/art';

/**
 * Vẽ sẵn tranh hiệu ứng của các tướng sắp ra sân trong lúc màn chờ còn che.
 * Tranh canvas vốn chỉ vẽ khi dùng tới, nên lần bấm chiêu đầu tiên từng khựng tới 0,2 giây.
 * Mỗi lượt vẽ một tấm rồi nhả máy cho khung hình chạy. Tấm đã có thì `makeTex` bỏ qua.
 */
type Make = (s: Phaser.Scene) => unknown;

/** Các hàm `tex*(scene)` không cần tham số nào khác. */
const plain = (mod: object): Make[] =>
  Object.entries(mod).filter(([name, fn]) => name.startsWith('tex') && typeof fn === 'function' && fn.length === 1).map(([, fn]) => fn as Make);
/** Hàm có số thứ tự kiểu: vẽ đủ `n` kiểu. */
const kinds = (n: number, make: (s: Phaser.Scene, i: number) => unknown): Make[] => Array.from({ length: n }, (_, i) => (s) => make(s, i));

const COMMON = (): Make[] => [...plain(kit), ...kinds(4, kit.texSmoke), ...kinds(3, kit.texFlame)];
const ART: Record<HeroId, () => Make[]> = {
  chucuoi: () => [...plain(chucuoi), ...kinds(3, chucuoi.texLeaf), ...kinds(2, chucuoi.texCanopy), (s) => chucuoi.texDrum(s, 0), (s) => chucuoi.texDrum(s, 1)],
  diepham: () => [...plain(diepham), ...kinds(3, diepham.texShard), ...kinds(3, diepham.texStele)],
  duongtien: () => [...plain(duongtien), ...plain(phaptuong)],
  giacatluong: () => [...plain(giacatluong), ...kinds(2, giacatluong.texGust), ...kinds(8, giacatluong.texFlag)],
  hangnga: () => plain(hangnga),
  kael: () => [...plain(kael), ...kinds(3, kael.texSlab), ...kinds(3, kael.texFire)],
  lubu: () => [...plain(lubu), ...kinds(3, lubu.texShard), ...kinds(3, lubu.texCoal), ...kinds(2, lubu.texHorse)],
  megumi: () => [...warmInk(), ...plain(shiki), ...kinds(3, (s, i) => shiki.texGlass(s, i as 0 | 1 | 2)), ...kinds(3, shiki.texPane), ...kinds(3, shiki.texSlab), ...kinds(3, shiki.texTendril)],
  nguumavuong: () => [...plain(nguumavuong), ...kinds(3, nguumavuong.texSlab)],
  nhaiti: () => [...plain(nhaiti), ...kinds(3, nhaiti.texShade)],
  nhatthuc: () => plain(nhatthuc),
  thanhsuong: () => [...plain(thanhsuong), ...kinds(3, thanhsuong.texIce)],
  vanlong: () => [...plain(vanlong), (s) => vanlong.texCloud(s, false), (s) => vanlong.texCloud(s, true), ...DRAGONS.map((k): Make => (s) => vanlong.texDragon(s, k))],
  wukong: () => [...plain(wukong), ...kinds(3, wukong.texCloud), ...kinds(3, wukong.texRock)],
};
const DRAGONS = vanlong.DRAGON_KINDS;

export function warmHeroArt(scene: Phaser.Scene, heroes: readonly HeroId[]): void {
  const queue = [...new Set(heroes)].flatMap((id): Make[] => [(s) => crestTexture(s, id), ...ART[id]()]);
  if (!queue.length) return;
  queue.unshift(...COMMON());
  const next = () => {
    const make = queue.shift();
    // Cảnh đã bị gỡ hẳn (đóng game) thì thôi.
    if (!make || !scene.sys?.textures) return;
    make(scene);
    setTimeout(next, 8);
  };
  setTimeout(next, 0);
}
