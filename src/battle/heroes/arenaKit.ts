/**
 * Bộ móc chiêu riêng của từng tướng ở Đấu trường (BattleSim: Luyện tập, Vượt ải, Tháp, Lãnh thổ, Đối luyện).
 *
 * Mã chung (battle/arena/*, BattleSim.ts) không hỏi "tướng này là ai" mà gọi các móc ở đây. Mỗi tướng khai báo
 * `arenaKit` trong `battle/heroes/<mã tướng>/arena.ts`. Thêm một tướng mới: tạo thư mục của tướng,
 * viết các chiêu và `arenaKit`, rồi thêm một dòng vào `arenaKitOf` bên dưới.
 *
 * Các móc chạy trong ngữ cảnh tướng (`sim.hero`, `sim.heroId` là tướng đang được tính), trừ khi có tham số `HeroCtx`.
 */
import type { HeroId } from '../../config/heroes';
import type { TriSkillHeroDef } from '../../config/triSkillHeroes';
import type { AllyHeroUnit, BattleSim } from '../BattleSim';
import type { AnyHitKind, HeroCtx, TriSkillKit, Unit } from '../arena/types';
import * as chucuoiArena from './chucuoi/arena';
import * as diephamArena from './diepham/arena';
import * as kaelArena from './kael/arena';
import * as lubuArena from './lubu/arena';
import * as megumiArena from './megumi/arena';
import * as vanlongArena from './vanlong/arena';
import * as wukongArena from './wukong/arena';
import type { CanResult } from './defenseKit';

/** Sát thương của một đòn tướng lúc đang tính: các móc sửa trước khi trừ giáp. */
export interface ArenaHitMods {
  raw: number;
  /** Phần giáp của đích còn tính (1 là đủ giáp). */
  armorFactor: number;
}

export interface ArenaHeroKit {
  /** Bộ 3 chiêu bấm (tướng 3 chiêu). */
  triKit?(sim: BattleSim, def: TriSkillHeroDef): TriSkillKit;
  /** Điều kiện riêng thêm cho chiêu bấm 1 và 2 (sau khi đã mở khoá, rảnh tay và hết hồi chiêu). */
  canSkillExtra?(sim: BattleSim, slot: 1 | 2): CanResult;
  /** Điều kiện riêng của chiêu 3 theo hành động đang làm. Trả kết quả để chặn, null để kiểm tiếp như thường. */
  skill3Check?(sim: BattleSim, h: Unit, actionKind: string | undefined): CanResult | null;
  /** Nửa bề ngang thân khi hình vẽ rộng hơn người thường (Vân Long lớn dần theo bậc); null nếu như người thường. */
  wideHalf?(level: number): number | null;

  /** Bộ não tự tung chiêu cho tướng người chơi khi bật Tự động (`d`: khoảng cách tới đối thủ gần nhất). */
  autoThink(sim: BattleSim, h: Unit, d: number): void;
  /** Bộ não của tướng địch (`near`: đối thủ đã trong tầm chiêu). */
  foeThink(sim: BattleSim, h: Unit, near: boolean): void;
  /** Khi đang đuổi đích: chiêu tự ra. Trả true nếu đã tung chiêu (bỏ lượt di chuyển). */
  approach?(sim: BattleSim, hc: HeroCtx, u: Unit, target: Unit, d: number): boolean;
  /** Khiên tự động khi máu thấp. Không khai báo thì dùng Long Lân Hộ Thể (khiên chung theo kỹ năng `longlan`). */
  autoShield?(sim: BattleSim, h: Unit): void;

  /** Tướng này bị đánh: sửa sát thương nhận vào trước giáp. */
  hurtRaw?(sim: BattleSim, tc: HeroCtx, tgt: Unit, raw: number): number;
  /** Tướng này ra đòn: sửa sát thương và phần giáp còn tính của đích. */
  attackMods?(sim: BattleSim, ac: HeroCtx, att: Unit, tgt: Unit, kind: AnyHitKind, hit: ArenaHitMods): void;
  /** Đòn của tướng này vừa trúng (không tính sát thương theo thời gian). */
  onHitLanded?(sim: BattleSim, ac: HeroCtx, att: Unit, tgt: Unit, kind: AnyHitKind): void;
  /** Máu hồi thêm theo sát thương vừa gây ra; trả lượng đã hồi. */
  extraHeal?(sim: BattleSim, ac: HeroCtx, att: Unit, dealt: number, isDot: boolean): number;
  /** Tướng này vừa hạ một kẻ địch. */
  onKill?(sim: BattleSim, ac: HeroCtx, att: Unit): void;
  /** Tướng này sắp gục: trả true nếu tự hồi sinh tại chỗ. */
  preventDeath?(sim: BattleSim, kc: HeroCtx, u: Unit): boolean;

  /** Rời vị trí tướng chính (đổi tướng). */
  onSwapOut?(sim: BattleSim): void;
  /** Vừa thành Phó tướng sau khi đổi tướng (`fromId`: mã đơn vị tướng chính cũ). */
  onBecameSub?(sim: BattleSim, fromId: number, from: { atk: number; maxHp: number }, to: AllyHeroUnit): void;
  /** Vừa thành tướng chính sau khi đổi tướng (`fromId`: mã Phó tướng cũ). */
  onBecameCommander?(sim: BattleSim, fromId: number, from: AllyHeroUnit, to: Unit): void;
  /** Tướng này gục khi đang là Phó tướng. */
  onAllyDown?(sim: BattleSim, a: AllyHeroUnit): void;
  /** Chiêu trợ chiến của tướng này khi làm Phó tướng. Trả false để dùng chiêu trợ chiến chung. */
  allyAssist?(sim: BattleSim, a: AllyHeroUnit, foes: Unit[], primary: Unit, hitFoe: (e: Unit, mult: number) => void): boolean;
}

/** Bộ 3 chiêu dựng từ bốn hàm tung chiêu của tướng. */
export function makeTriKit(
  def: TriSkillHeroDef,
  basic: TriSkillKit['basic'],
  skill1: () => void,
  skill2: () => void,
  skill3: () => void,
): TriSkillKit {
  return { ids: def.ids, skill3Cost: def.skill3Cost, basic, skill1, skill2, skill3 };
}

/** Bộ não chung của tướng 3 chiêu (người chơi bật Tự động). Trả true nếu đã bấm một chiêu. */
export function triAutoThink(sim: BattleSim, d: number, skill3Always = false): boolean {
  if ((skill3Always || d <= 350) && sim.canSkill3().ok) {
    sim.requestSkill3();
    return true;
  }
  if (d <= 380 && sim.canSkill2().ok) {
    sim.requestSkill2();
    return true;
  }
  if (d <= 290 && sim.canSkill1().ok) {
    sim.requestSkill1();
    return true;
  }
  return false;
}

/** Bộ não chung của tướng địch 3 chiêu. `ultReady`: được phép tung chiêu 3 lúc này. */
export function triFoeThink(sim: BattleSim, near: boolean, ultReady = true): void {
  if (ultReady && sim.canSkill3().ok) sim.requestSkill3();
  else if (near && sim.canSkill1().ok) sim.requestSkill1();
  else if (near && sim.canSkill2().ok) sim.requestSkill2();
}

let kits: Record<HeroId, ArenaHeroKit> | null = null;

/** Bộ móc của tướng (tạo khi cần lần đầu để các module tướng nạp xong trước). */
export function arenaKitOf(id: HeroId): ArenaHeroKit {
  kits ??= {
    kael: kaelArena.arenaKit,
    wukong: wukongArena.arenaKit,
    lubu: lubuArena.arenaKit,
    chucuoi: chucuoiArena.arenaKit,
    diepham: diephamArena.arenaKit,
    vanlong: vanlongArena.arenaKit,
    megumi: megumiArena.arenaKit,
  };
  return kits[id];
}
