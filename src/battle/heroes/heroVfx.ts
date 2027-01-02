/**
 * Hiệu ứng riêng của từng tướng, dùng chung cho Đấu trường và các sân nhìn từ xa (Đánh làng, Giữ làng, Thủ thành…).
 *
 * Mỗi tướng khai báo `vfx: HeroVfx` trong `battle/heroes/<mã tướng>/vfx.ts`, dựng bằng bộ hàm ở `battle/vfx/kit.ts`.
 * Chỉ phần vẽ: không đọc hay sửa số liệu trận.
 */
import type Phaser from 'phaser';
import type { HeroId } from '../../config/heroes';
import type { HeroCueKind } from '../arena/types';
import type { FightFx } from '../FightFx';
import { vfx as chucuoi } from './chucuoi/vfx';
import { vfx as diepham } from './diepham/vfx';
import { vfx as duongtien } from './duongtien/vfx';
import { vfx as giacatluong } from './giacatluong/vfx';
import { vfx as hangnga } from './hangnga/vfx';
import { vfx as kael } from './kael/vfx';
import { vfx as lubu } from './lubu/vfx';
import { vfx as megumi } from './megumi/vfx';
import { vfx as nguumavuong } from './nguumavuong/vfx';
import { vfx as nhaiti } from './nhaiti/vfx';
import { vfx as nhatthuc } from './nhatthuc/vfx';
import { vfx as thanhsuong } from './thanhsuong/vfx';
import { vfx as vanlong } from './vanlong/vfx';
import { vfx as wukong } from './wukong/vfx';

export type HeroBody = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/** Tướng bắt đầu một động tác. */
export interface CastFx {
  /** Đấu trường: tên động tác của mô phỏng (`lubuBasic`, `lubuSkill1`, `staff`, `havoc`…). Sân nhìn từ xa: `kind` của sự kiện heroSkill. */
  action: string;
  arena: boolean;
  /** Chân tướng lúc bắt đầu. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** Chỗ chiêu nhắm tới (mặt đất). */
  toX: number;
  toY: number;
  /** Chiêu rơi đúng `toX`, `toY`, không tính lại chỗ rơi theo mô phỏng của tướng chính (Phó tướng, tướng gác). */
  aimed?: boolean;
  /** Chiều cao tướng trên màn (px thế giới): lấy làm đơn vị cỡ hiệu ứng để đúng ở mọi bậc và mọi sân. */
  h: number;
  /** Hình tướng đang vẽ, để làm tàn ảnh hoặc bám theo khi đang lướt. */
  body?: HeroBody;
  /** Phó tướng: số nắm đấm của Pháp Tướng Quyền (Kael). */
  n?: number;
}

/** Một đòn của tướng vừa trúng. */
export interface HitFx {
  /** Đấu trường: `kind` của sự kiện hit (`lubuSkill2`, `lubuBurn`, `spin`…). Sân nhìn từ xa: `strike` hoặc `basic` (`dragonBasic`: Kael phó tướng dạng rồng). */
  kind: string;
  arena: boolean;
  /** Giữa thân mục tiêu. */
  x: number;
  y: number;
  /** Mặt đất dưới mục tiêu. */
  groundY: number;
  facing: 1 | -1;
  /** Chiều cao tướng ra đòn và chiều cao mục tiêu. */
  h: number;
  targetH: number;
  crit: boolean;
  killed: boolean;
  /** Sân nhìn từ xa: chân tướng lúc ra đòn, để vật ném bay đúng từ tay tướng tới đích. */
  from?: { x: number; y: number };
  /** Đích là công trình. */
  struct?: boolean;
}

/** Gọi mỗi khung hình khi tướng còn sống: hào quang, tàn bay quanh thân. */
export interface FrameFx {
  body: HeroBody;
  groundY: number;
  h: number;
  /** Đồng hồ hiển thị và thời gian trôi từ khung trước (ms). */
  t: number;
  dt: number;
  /** Số tầng đang giữ (Kiếm Ý của Thanh Sương). */
  stacks?: number;
  /** Đang ở dạng khổng lồ. Dương Tiễn thì thêm đang ở pha Dương hay pha Âm. */
  giant?: boolean;
  yang?: boolean;
  /** La Hầu đã ăn bao nhiêu phần mặt trời (0 tới 100). */
  eaten?: number;
  /** Long Huyết Kael đã tích ở hình người (0 tới 100). */
  blood?: number;
}

/**
 * Nhịp riêng của chiêu mà hai lượt gọi trên không nói được: trận đồ mở, sao rơi, dao lướt qua, khiên phủ lên đồng đội.
 * Chỉ tướng chính (và tướng đối thủ) báo nhịp. Phó tướng không báo, nên khi `CastFx.aimed` bật thì `cast` phải tự vẽ đủ.
 */
export interface CueFx {
  cue: HeroCueKind;
  arena: boolean;
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** Bán kính, số thứ tự hoặc số lượng, tuỳ nhịp. Với `veilWard` là mã người được che, với `chain` và `brand` là mã kẻ bị xích, kẻ dính ám kình. */
  n: number;
  ms: number;
  facing: 1 | -1;
  h: number;
  body?: HeroBody;
  /** Chỗ đứng hiện tại của người được che hoặc kẻ bị xích, để hình đi theo. `alive`: người đó còn sống không. */
  follow?: () => { x: number; y: number; alive?: boolean } | undefined;
  /** Kẻ bị nhắm là boss khổng lồ: mỗi lần gọi trả về một độ cao khác trên thân nó, để nắm đấm không chụm hết vào chân. */
  lift?: () => number;
}
/** Nhịp có hình bám theo một người trên sân: `n` là mã của người đó. */
export const FOLLOWS: ReadonlySet<HeroCueKind> = new Set<HeroCueKind>(['veilWard', 'chain', 'brand']);

export interface HeroVfx {
  /** Vẽ lúc bắt đầu động tác. Trả true khi đã thay hẳn tranh phép vẽ sẵn của `SpellArt` cho động tác này. */
  cast?(fx: FightFx, c: CastFx): boolean;
  /** Vẽ lúc trúng đòn. Trả true khi đã thay hẳn tia lửa, vòng đất, bụi mặc định (số sát thương và tiếng vẫn còn). */
  hit?(fx: FightFx, h: HitFx): boolean;
  frame?(fx: FightFx, f: FrameFx): void;
  cue?(fx: FightFx, c: CueFx): void;
  /** Tướng đổi cỡ giữa trận: bật giảm hiệu ứng vẫn phải biết thân và chiều cao thật, không thì chiêu vẽ sai chỗ. */
  resizes?: boolean;
  /** Tên các chiêu đã có hình lớn riêng quanh người: không phóng hoa văn của tướng lên, kẻo nó thành cái bong bóng bọc lấy tướng. */
  bare?: RegExp;
}

const KITS: Record<HeroId, HeroVfx> = { chucuoi, diepham, duongtien, giacatluong, hangnga, kael, lubu, megumi, nguumavuong, nhaiti, nhatthuc, thanhsuong, vanlong, wukong };
export const heroVfx = (id: HeroId): HeroVfx => KITS[id];
