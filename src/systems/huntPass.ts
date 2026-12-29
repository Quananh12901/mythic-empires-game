/**
 * Lượt săn La Hầu: cứ trả lời đúng HUNT_PASS_CORRECT câu trắc nghiệm (Ôn câu hỏi trong Học tập và Trí Chiến,
 * cùng bộ đếm `learning.correct`) thì được một lượt. Lượt cộng dồn, trả lời sai không bị trừ.
 * Lượt trừ khi trận thật sự bắt đầu (người đầu tiên xuống sân), không trừ lúc mới mở màn xếp quân.
 * Logic thuần, không import Phaser.
 */
import { HUNT_PASS_CORRECT } from '../config/hunt';
import type { HuntPassSave, SaveData } from '../core/types';

export interface HuntPassState {
  /** Lượt còn dùng được. */
  left: number;
  /** Số câu đúng đã có cho lượt kế tiếp (0..HUNT_PASS_CORRECT-1). */
  progress: number;
  need: number;
}

const passOf = (data: Pick<SaveData, 'huntPass' | 'learning'>): HuntPassSave => (data.huntPass ??= { base: data.learning.correct, used: 0 });

export function huntPass(data: Pick<SaveData, 'huntPass' | 'learning'>): HuntPassState {
  const p = passOf(data);
  const done = Math.max(0, data.learning.correct - p.base);
  return { left: Math.max(0, Math.floor(done / HUNT_PASS_CORRECT) - p.used), progress: done % HUNT_PASS_CORRECT, need: HUNT_PASS_CORRECT };
}

/** Dùng một lượt. Trả false nếu hết lượt. */
export function spendHunt(data: Pick<SaveData, 'huntPass' | 'learning'>): boolean {
  if (huntPass(data).left <= 0) return false;
  passOf(data).used++;
  return true;
}

/** Bản lưu cũ chưa có trường này: đếm từ số câu đúng hiện tại, để câu đã trả lời trước đây không thành hàng trăm lượt. */
export function sanitizeHuntPass(raw: unknown, correct: number): HuntPassSave {
  if (!raw || typeof raw !== 'object') return { base: correct, used: 0 };
  const r = raw as Partial<HuntPassSave>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const base = Math.min(correct, n(r.base));
  const earned = Math.floor((correct - base) / HUNT_PASS_CORRECT);
  return { base, used: Math.min(earned, n(r.used)) };
}
