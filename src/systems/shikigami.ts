/**
 * Logic thuần của thức thần Megumi và nội tại Thích Nghi của Mahoraga. Không import Phaser, không đọc bản lưu.
 * Trận đấu (`BattleSim`, Ải Thu Phục) giữ một `ShikiRoster` cho mỗi Megumi và gọi các hàm dưới đây.
 *
 * Quy tắc:
 * - Thức thần ở trên sân tới khi hết máu, không có hạn giờ.
 * - Hồi chiêu triệu hồi bắt đầu lúc thức thần chết, không phải lúc gọi.
 * - Số thức thần cùng lúc giới hạn theo bậc tướng (2, bậc 4–5 là 3). Gọi thêm khi đã đầy thì con gọi ra sớm nhất
 *   bị thu về bóng.
 * - Thu về: thức thần rời sân, máu được giữ lại và hồi dần theo thời gian (tính bằng mốc thời gian, không cộng dồn
 *   theo bước).
 * - Kế Thừa: mỗi thức thần chết cộng một tầng (+15% công, +15% máu tối đa) cho mọi thức thần của Megumi, cả con
 *   đang trên sân lẫn con gọi sau. Có trần số tầng.
 */
import { MEGUMI_TUNING, SHIKIGAMI, type ShikigamiId } from '../config/megumi';

export type ShikiStatus = 'ready' | 'active' | 'stored' | 'cooldown' | 'locked';

export interface ShikiSlot {
  id: ShikigamiId;
  status: ShikiStatus;
  /** Tỉ lệ máu (0..1) lúc thu về. Dùng để tính máu khi gọi ra lại. */
  storedHpFrac: number;
  /** Mốc lúc thu về (để tính máu hồi trong bóng). */
  storedAt: number;
  /** Được gọi lại từ lúc này (hồi chiêu sau khi chết, hoặc khoá ngắn sau khi thu về). */
  readyAt: number;
  /** Mốc lúc gọi ra (để biết con nào ra sân sớm nhất). */
  summonedAt: number;
}

export interface ShikiRoster {
  slots: Record<ShikigamiId, ShikiSlot>;
  /** Số tầng Kế Thừa. */
  totality: number;
  maxActive: number;
}

export function createRoster(unlocked: Partial<Record<ShikigamiId, boolean>>, tier: number): ShikiRoster {
  const slots = {} as Record<ShikigamiId, ShikiSlot>;
  for (const id of Object.keys(SHIKIGAMI) as ShikigamiId[]) {
    slots[id] = {
      id,
      status: unlocked[id] ? 'ready' : 'locked',
      storedHpFrac: 1,
      storedAt: 0,
      readyAt: 0,
      summonedAt: 0,
    };
  }
  return { slots, totality: 0, maxActive: MEGUMI_TUNING.slots(tier) };
}

export function activeIds(r: ShikiRoster): ShikigamiId[] {
  return (Object.values(r.slots) as ShikiSlot[])
    .filter((s) => s.status === 'active')
    .sort((a, b) => a.summonedAt - b.summonedAt)
    .map((s) => s.id);
}

/** Tỉ lệ máu khi gọi ra lúc `now`: máu lúc thu về cộng phần hồi trong bóng. */
export function storedHpFrac(s: ShikiSlot, now: number): number {
  if (s.status !== 'stored') return s.status === 'ready' ? 1 : s.storedHpFrac;
  const regen = (Math.max(0, now - s.storedAt) / 1000) * MEGUMI_TUNING.storedRegenPerSec;
  return Math.min(1, s.storedHpFrac + regen);
}

export type SummonCheck = { ok: true } | { ok: false; reason: string };

export function canSummonShiki(r: ShikiRoster, id: ShikigamiId, now: number): SummonCheck {
  const s = r.slots[id];
  if (!s || s.status === 'locked') return { ok: false, reason: 'Chưa thu phục' };
  if (s.status === 'active') return { ok: false, reason: 'Đang trên sân' };
  if (now < s.readyAt) return { ok: false, reason: `Hồi chiêu ${Math.ceil((s.readyAt - now) / 1000)} giây` };
  return { ok: true };
}

export interface SummonResult {
  /** Tỉ lệ máu con vừa gọi ra. */
  hpFrac: number;
  /** Con bị thu về để nhường ô (đã đầy). */
  recalled: ShikigamiId | null;
}

/**
 * Gọi thức thần ra sân. Khi đã đủ số con, con ra sân sớm nhất bị thu về. `currentHpFrac` trả tỉ lệ máu hiện tại
 * của một con đang trên sân (để thu về giữ đúng máu).
 */
export function summonShiki(
  r: ShikiRoster,
  id: ShikigamiId,
  now: number,
  currentHpFrac: (id: ShikigamiId) => number,
): SummonResult | null {
  if (!canSummonShiki(r, id, now).ok) return null;
  let recalled: ShikigamiId | null = null;
  const active = activeIds(r);
  if (active.length >= r.maxActive) {
    recalled = active[0];
    recallShiki(r, recalled, now, currentHpFrac(recalled));
  }
  const s = r.slots[id];
  const hpFrac = storedHpFrac(s, now);
  s.status = 'active';
  s.summonedAt = now;
  s.storedHpFrac = hpFrac;
  return { hpFrac, recalled };
}

/** Thu thức thần đang trên sân về bóng, giữ lại máu. */
export function recallShiki(r: ShikiRoster, id: ShikigamiId, now: number, hpFrac: number): boolean {
  const s = r.slots[id];
  if (!s || s.status !== 'active') return false;
  s.status = 'stored';
  s.storedHpFrac = Math.max(0, Math.min(1, hpFrac));
  s.storedAt = now;
  s.readyAt = now + MEGUMI_TUNING.recallLockMs;
  return true;
}

/** Thức thần chết: bắt đầu hồi chiêu và cộng một tầng Kế Thừa. Trả về số tầng mới. */
export function shikiDied(r: ShikiRoster, id: ShikigamiId, now: number): number {
  const s = r.slots[id];
  if (!s || s.status !== 'active') return r.totality;
  s.status = 'cooldown';
  s.storedHpFrac = 1;
  s.readyAt = now + SHIKIGAMI[id].cooldownMs;
  r.totality = Math.min(MEGUMI_TUNING.totality.maxStacks, r.totality + 1);
  return r.totality;
}

/** Trạng thái hiển thị trên nút chiêu ở mốc `now` (hồi chiêu xong thì về 'ready'). */
export function slotStatus(r: ShikiRoster, id: ShikigamiId, now: number): ShikiStatus {
  const s = r.slots[id];
  if (s.status === 'cooldown' && now >= s.readyAt) {
    s.status = 'ready';
  }
  return s.status;
}

/** Hệ số công và máu của Kế Thừa. */
export function totalityMult(stacks: number): { atk: number; hp: number } {
  const t = MEGUMI_TUNING.totality;
  const n = Math.max(0, Math.min(t.maxStacks, stacks));
  return { atk: 1 + t.atkPerStack * n, hp: 1 + t.hpPerStack * n };
}

// ------------------------------------------------------------------ Thích Nghi

/** Số lần mỗi chiêu đã trúng (khoá = mã chiêu của kẻ đánh). */
export type AdaptState = Map<string, number>;

/** Mức giảm sát thương với một chiêu đã trúng `hits` lần. */
export function adaptReduction(hits: number): number {
  const a = MEGUMI_TUNING.adapt;
  return Math.min(a.max, Math.max(0, hits) * a.perHit);
}

export interface AdaptHit {
  /** Sát thương sau khi giảm. */
  damage: number;
  /** Mức giảm đã áp cho đòn này. */
  reduction: number;
  /** Mốc bánh xe vừa vượt qua sau đòn này (0.25, 0.5, 0.75, 0.95) hoặc null. */
  notch: number | null;
}

/**
 * Áp Thích Nghi cho một đòn: giảm theo số lần chiêu này đã trúng TRƯỚC đòn đó, rồi tăng đếm.
 * Đòn đầu tiên của một chiêu mới luôn gây đủ sát thương.
 */
export function applyAdapt(state: AdaptState, key: string, raw: number): AdaptHit {
  const hits = state.get(key) ?? 0;
  const reduction = adaptReduction(hits);
  const after = adaptReduction(hits + 1);
  state.set(key, hits + 1);
  const notch = MEGUMI_TUNING.adapt.notches.find((n) => reduction < n && after >= n - 1e-9) ?? null;
  return { damage: Math.max(raw > 0 ? 1 : 0, Math.round(raw * (1 - reduction))), reduction, notch };
}

/** Phần tỉ lệ gạt đòn (Long Bộ Tá Lực) mà Mahoraga đã thích nghi sau `parried` lần bị gạt. */
export function parryAdaptReduction(parried: number): number {
  const a = MEGUMI_TUNING.parryAdapt;
  return Math.min(a.max, Math.max(0, parried) * a.perParry);
}

/**
 * Tỉ lệ Kael dạng rồng gạt được một đòn. `parried` là số lần kẻ đánh đã bị gạt nếu kẻ đánh là Mahoraga
 * (undefined: kẻ đánh khác, giữ nguyên tỉ lệ gốc).
 */
export function parryChanceVs(base: number, parried: number | undefined): number {
  return parried === undefined ? base : base * (1 - parryAdaptReduction(parried));
}

/** Mốc thích nghi vừa vượt qua khi số lần bị gạt tăng từ `parried` lên `parried + 1`, hoặc null. */
export function parryAdaptNotch(parried: number): number | null {
  const before = parryAdaptReduction(parried);
  const after = parryAdaptReduction(parried + 1);
  return MEGUMI_TUNING.parryAdapt.notches.find((n) => before < n - 1e-9 && after >= n - 1e-9) ?? null;
}

/** Máu Mahoraga hồi trong `dtMs`. */
export function mahoragaRegen(dtMs: number): number {
  return (MEGUMI_TUNING.mahoragaRegenPerSec * dtMs) / 1000;
}
