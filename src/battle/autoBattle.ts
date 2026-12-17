import { troopDef, troopSummonCost } from '../config/army';
import { laneTroopCost } from '../config/lane';
import type { Resources } from '../core/types';

export interface AutoSummonInput {
  /** Danh sách mã loại lính (kind) mà phe hiện tại gọi được. */
  availableKinds: readonly number[];
  /** Danh sách mã loại lính đang còn sống trên sân. */
  aliveKinds: readonly number[];
  /** Cấp hiện tại của một loại lính. */
  levelOf: (kind: number) => number;
  /** Tài nguyên hiện có của vương quốc. */
  resources: Readonly<Resources>;
  /** Chế độ dùng thử: gọi miễn phí không xét tài nguyên. */
  free?: boolean;
  /** Mức Tri thức tối thiểu luôn giữ lại trong kho để không làm cạn Tri thức nâng cấp công trình/tướng. */
  reserveKnowledge?: number;
  /** Mức Vàng tối thiểu giữ lại khi đánh Đấu trường (Bảo vệ thành có thể đặt 0 vì bắt buộc gọi lính). */
  reserveGold?: number;
  /** Vàng trong trận: có thì chỉ xét vàng này (giá như Công thành), bỏ qua tài nguyên làng. */
  battleGold?: number;
}

/**
 * Chọn thông minh loại lính kế tiếp cần tự động triệu hồi để giữ đội hình cân bằng:
 * 1. Đảm bảo tuyến trước luôn có ít nhất 1–2 lính đỡ đòn (`taunt`).
 * 2. Nếu chưa có lính hỗ trợ/hồi máu và kho còn dư Tri thức trên ngưỡng dự phòng, gọi 1 lính hỗ trợ.
 * 3. Luân phiên lính cận chiến sát thương và lính tầm xa/bay để tối ưu hoả lực.
 * Trả về `null` nếu chưa đủ tài nguyên an toàn cho bất kỳ loại lính phù hợp nào.
 */
export function pickAutoSummonKind(inp: AutoSummonInput): number | null {
  const reserveK = inp.reserveKnowledge ?? 20;
  const reserveG = inp.reserveGold ?? 0;

  const canPay = (kind: number): boolean => {
    if (inp.free) return true;
    if (inp.battleGold !== undefined) return laneTroopCost(kind) <= inp.battleGold;
    const cost = troopSummonCost(kind, inp.levelOf(kind));
    if ((cost.gold ?? 0) > 0 && inp.resources.gold - (cost.gold ?? 0) < reserveG) return false;
    if ((cost.wood ?? 0) > inp.resources.wood) return false;
    if ((cost.stone ?? 0) > inp.resources.stone) return false;
    if ((cost.knowledge ?? 0) > 0 && inp.resources.knowledge - (cost.knowledge ?? 0) < reserveK) return false;
    return true;
  };

  const affordable = inp.availableKinds.filter(canPay);
  if (!affordable.length) return null;

  const countWhere = (pred: (kind: number) => boolean) => inp.aliveKinds.filter(pred).length;
  const isTank = (k: number) => !!troopDef(k).taunt;
  const isSupport = (k: number) => troopDef(k).base.heal > 0 || !!troopDef(k).weakenMs;
  const isMeleeDps = (k: number) => !isTank(k) && !isSupport(k) && troopDef(k).melee;
  const isRangedDps = (k: number) => !isTank(k) && !isSupport(k) && !troopDef(k).melee;

  const tanks = countWhere(isTank);
  const supports = countWhere(isSupport);
  const melees = countWhere(isMeleeDps);
  const rangeds = countWhere(isRangedDps);
  const total = inp.aliveKinds.length;

  // Ưu tiên 1: Chưa có lính đỡ đòn hoặc đội hình >= 5 mà mới có 1 đỡ đòn
  const wantTanks = total >= 4 ? 2 : 1;
  if (tanks < wantTanks) {
    const pick = affordable.find(isTank);
    if (pick !== undefined) return pick;
  }

  // Ưu tiên 2: Đã có tiền tuyến mà chưa có hồi máu/làm yếu (và dư Tri thức)
  if (total >= 2 && supports < 1) {
    const pick = affordable.find(isSupport);
    if (pick !== undefined) return pick;
  }

  // Ưu tiên 3: Cân bằng hoả lực tầm xa và cận chiến
  if (rangeds <= melees) {
    const pick = affordable.find(isRangedDps);
    if (pick !== undefined) return pick;
  }
  const meleePick = affordable.find(isMeleeDps);
  if (meleePick !== undefined) return meleePick;

  const rangedPick = affordable.find(isRangedDps);
  if (rangedPick !== undefined) return rangedPick;

  // Cuối cùng: gọi thêm đỡ đòn nếu còn tiền
  return affordable.find(isTank) ?? affordable[0] ?? null;
}
