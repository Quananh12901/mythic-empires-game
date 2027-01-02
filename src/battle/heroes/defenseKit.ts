/**
 * Bộ móc chiêu riêng của từng tướng ở Bảo vệ thành và Công thành (DefenseSim).
 *
 * Mã chung (battle/defense/*) không hỏi "tướng này là ai" mà gọi các móc ở đây. Mỗi tướng khai báo
 * `defenseKit` trong `battle/heroes/<mã tướng>/defense.ts`. Thêm một tướng mới: tạo thư mục của tướng,
 * viết các chiêu và `defenseKit`, rồi thêm một dòng vào `defenseKitOf` bên dưới.
 */
import type { HeroId } from '../../config/heroes';
import type { DefenseSim } from '../DefenseSim';
import type { AllyHeroUnit } from '../BattleSim';
import type { CommanderState, DefenseSide, DefenseUnit } from '../defense/types';
import * as chucuoiDef from './chucuoi/defense';
import * as diephamDef from './diepham/defense';
import * as kaelDef from './kael/defense';
import * as lubuDef from './lubu/defense';
import * as megumiDef from './megumi/defense';
import * as vanlongDef from './vanlong/defense';
import * as wukongDef from './wukong/defense';
import * as giacatDef from './giacatluong/defense';
import * as hangngaDef from './hangnga/defense';
import * as nguuDef from './nguumavuong/defense';
import * as nhaitiDef from './nhaiti/defense';
import * as nhatthucDef from './nhatthuc/defense';
import * as thanhsuongDef from './thanhsuong/defense';
import * as duongtienDef from './duongtien/defense';

export type CanResult = { ok: boolean; reason?: string };

/** Một đòn của tướng thống lĩnh lúc đang tính: các móc sửa trước khi trừ máu. */
export interface HeroHit {
  raw: number;
  crit: boolean;
  /** Giáp của đích dùng để tính (mặc định giáp thật của đích). */
  effDef: number;
}

/** Tuỳ chọn của một đòn tướng thống lĩnh (xem `dealHeroDamage`). */
export interface HeroHitOpts {
  forceCrit?: boolean;
  /** Đòn không bao giờ chí mạng (chiêu đã có hệ số riêng). */
  noCrit?: boolean;
  /** Chiêu gây đòn này: sân nhìn từ xa dựa vào đây để vẽ đúng hiệu ứng và gộp số của chiêu nhiều nhịp. */
  slot?: 1 | 2 | 3;
  /** Đòn không gạt được (Kael trấn thủ dạng rồng vẫn trúng). */
  sure?: boolean;
  /** Bỏ qua chừng này phần giáp của đích. */
  pierce?: number;
  isLightning?: boolean;
  isWater?: boolean;
  gainPearl?: boolean;
}

/** Bối cảnh cho bộ não tự tung chiêu. */
export interface AutoThinkCtx {
  c: DefenseUnit;
  st: CommanderState;
  /** Quái trong tầm để ý của tướng. */
  foes: DefenseUnit[];
  near: DefenseUnit | undefined;
  /** Khoảng cách tới quái gần nhất (hoặc tới công trình địch khi không có quái). */
  dist: number;
}

export interface DefenseHeroKit {
  /** Ba chiêu bấm của tướng 3 chiêu (phím 1, 2, 3). */
  castSkill?(sim: DefenseSim, slot: 1 | 2 | 3): void;
  /** Trận đường thẳng: chiêu bấm này có lan sát thương sang công trình địch gần đó không (mặc định có). */
  skillSplashesStructures?(slot: 1 | 2 | 3): boolean;
  /** Điều kiện riêng thêm cho chiêu bấm 1 và 2 (sau khi đã mở khoá, rảnh tay và hết hồi chiêu). */
  canSkillExtra?(sim: DefenseSim, slot: 1 | 2): CanResult;
  /** Bấm chiêu khác lúc đang dở một chiêu thì giữ phím lại, xong chiêu là ra ngay. Bấm tiếp phím khác thì theo phím sau. */
  queues?: boolean;
  /** Đồng hồ của chiêu 1 và chiêu 2, để Xung phong làm hai chiêu này hồi xong ngay. Thiếu thì là `skill1` và `skill2`. */
  quick?: readonly (keyof CommanderState['cooldowns'])[];
  /** Thay phép kiểm năng lượng của chiêu 3 (mặc định: đủ `skill3Cost`). */
  skill3Energy?(st: CommanderState): CanResult;
  /** Chiêu cuối của tướng không thuộc nhóm 3 chiêu (Kael, Ngộ Không). `check` chạy sau khi đã đủ năng lượng. */
  ultimate?: { skillId: string; cost(st: CommanderState): number; check?(sim: DefenseSim, st: CommanderState): CanResult; cast(sim: DefenseSim): void };
  /** Biến hình của tướng không thuộc nhóm 3 chiêu. `check` chạy sau khi đã mở khoá và rảnh tay. */
  transform?: { skillId: string; check(sim: DefenseSim, st: CommanderState): CanResult; cast(sim: DefenseSim): void };

  /** Chạy mỗi bước khi tướng còn sống (hết hạn biến hình, gỡ khống chế…). */
  tick?(sim: DefenseSim, c: DefenseUnit, st: CommanderState): void;
  /** Hệ số tầm đánh của dạng đang ở (1 là như thường). */
  reachMult?(sim: DefenseSim, st: CommanderState): number;
  /** Đang không bị khống chế: choáng không cắt được động tác. Móc `tick` tự gỡ trói và làm chậm. */
  steadfast?(sim: DefenseSim, st: CommanderState): boolean;
  /** Đòn này của tướng không gạt được (Kael trấn thủ dạng rồng). */
  seesThrough?(sim: DefenseSim, opts: HeroHitOpts): boolean;

  /** Công của tướng thống lĩnh: nhận công sau dạng rồng/Thánh Thể, trả công mới (trước Hiệu lệnh). */
  atk?(sim: DefenseSim, st: CommanderState, atk: number): number;
  /** Tốc đánh cộng thêm (0,25 là +25%). */
  aspd?(sim: DefenseSim, st: CommanderState): number;
  /** Phần hút máu cộng thêm. */
  lifesteal?(sim: DefenseSim, c: DefenseUnit, st: CommanderState): number;
  /** Chí mạng riêng của đòn tướng. Trả true nếu đã tự tính chí mạng (bỏ qua chí mạng chung ×1,5). */
  crit?(sim: DefenseSim, st: CommanderState, hit: HeroHit, opts: HeroHitOpts): boolean;
  /** Sửa sát thương, giáp của đích và gắn hiệu ứng lên đích trước khi trừ máu. */
  beforeHit?(sim: DefenseSim, st: CommanderState, foe: DefenseUnit, hit: HeroHit, opts: HeroHitOpts): void;
  /** Sau khi một đòn tướng gây sát thương (đích có thể đã gục). `dealt`: máu đích vừa mất. */
  afterHit?(sim: DefenseSim, st: CommanderState, foe: DefenseUnit, dealt: number, crit: boolean): void;

  /** Nhịp đánh thường của dạng đang ở: lúc trúng cú đầu và lúc xong động tác (ms). Thiếu hoặc null thì theo nhịp chung của tướng. */
  swing?(st: CommanderState): { hitAt: number; ms: number } | null;
  /** Đòn đánh thường trúng quái: hiệu ứng riêng, trả hệ số sát thương (mặc định 1). */
  basicHit?(sim: DefenseSim, st: CommanderState, u: DefenseUnit, tgt: DefenseUnit): number;
  /** Tuỳ chọn cho đòn đánh thường (Vân Long: đòn nước, nạp ngọc). */
  basicHitOpts?: HeroHitOpts;
  /** Sau đòn đánh thường: đòn lan riêng. Trả true nếu đã xử lý (bỏ qua đòn lan chung của đòn mạnh). */
  basicSplash?(sim: DefenseSim, st: CommanderState, u: DefenseUnit, tgt: DefenseUnit): boolean;
  /** Đòn đánh thường trúng công trình địch tại hoành độ `x`. */
  structureHit?(sim: DefenseSim, u: DefenseUnit, x: number): void;
  /** Khi đã có đích: chiêu tự ra lúc áp sát. Trả true nếu đã tung chiêu (bỏ lượt di chuyển). */
  approach?(sim: DefenseSim, st: CommanderState, u: DefenseUnit, target: DefenseUnit, dist: number): boolean;

  /** Bộ não tự tung chiêu khi bật Tự động kỹ năng. */
  autoThink(sim: DefenseSim, ctx: AutoThinkCtx): void;
  /** Khiên tự động khi máu thấp (đã hết hồi khiên). Trả true nếu đã bật khiên. */
  autoShield?(sim: DefenseSim, c: DefenseUnit, st: CommanderState, ratio: number): boolean;

  /** Sát thương nhận vào trước giáp (giảm sát thương riêng). */
  hurtRaw?(sim: DefenseSim, st: CommanderState, raw: number): number;
  /** Trần của một đòn lên tướng này, tính sau giáp và trước khiên. */
  hurtCap?(sim: DefenseSim, st: CommanderState, c: DefenseUnit, dmg: number): number;
  /** Tướng thống lĩnh vừa trúng một đòn của `attacker` (không gọi với cháy, tên bắn từ thành). */
  onHurt?(sim: DefenseSim, st: CommanderState, attacker: DefenseUnit): void;
  /** Sắp gục: trả true nếu tự hồi sinh tại chỗ. */
  preventDeath?(sim: DefenseSim, st: CommanderState, v: DefenseUnit): boolean;
  /** Tướng thống lĩnh vừa gục. */
  onDown?(sim: DefenseSim): void;
  /** Tướng này gục khi đang là Phó tướng phe ta (`ally`) hoặc tướng trấn thủ phe địch (`enemy`). */
  onSideDown?(sim: DefenseSim, side: DefenseSide): void;

  /** Rời vị trí tướng thống lĩnh (đổi tướng), trước khi lưu trạng thái. */
  onSwapOut?(sim: DefenseSim): void;
  /** Vừa thành Phó tướng sau khi đổi tướng: `from` là công và máu tối đa lúc còn làm tướng thống lĩnh. */
  onBecameSub?(sim: DefenseSim, from: { atk: number; maxHp: number }, to: AllyHeroUnit): void;
  /** Vừa thành tướng thống lĩnh sau khi đổi tướng: `from` là thân Phó tướng cũ. */
  onBecameCommander?(sim: DefenseSim, from: AllyHeroUnit, to: DefenseUnit): void;
}

/** Bộ não chung của tướng 3 chiêu: chiêu 3 khi quái gần (hoặc luôn luôn), rồi chiêu 2, rồi chiêu 1. */
export function triAutoThink(sim: DefenseSim, dist: number, skill3Always = false): void {
  if ((skill3Always || dist <= 360) && sim.canSkill3().ok) sim.requestSkill3();
  else if (dist <= 380 && sim.canSkill2().ok) sim.requestSkill2();
  else if (dist <= 300 && sim.canSkill1().ok) sim.requestSkill1();
}

let kits: Record<HeroId, DefenseHeroKit> | null = null;

/** Bộ móc của tướng (tạo khi cần lần đầu để các module tướng nạp xong trước). */
export function defenseKitOf(id: HeroId): DefenseHeroKit {
  kits ??= {
    kael: kaelDef.defenseKit,
    wukong: wukongDef.defenseKit,
    lubu: lubuDef.defenseKit,
    chucuoi: chucuoiDef.defenseKit,
    diepham: diephamDef.defenseKit,
    vanlong: vanlongDef.defenseKit,
    megumi: megumiDef.defenseKit,
    nguumavuong: nguuDef.defenseKit,
    nhaiti: nhaitiDef.defenseKit,
    giacatluong: giacatDef.defenseKit,
    hangnga: hangngaDef.defenseKit,
    nhatthuc: nhatthucDef.defenseKit,
    thanhsuong: thanhsuongDef.defenseKit,
    duongtien: duongtienDef.defenseKit,
  };
  return kits[id];
}
