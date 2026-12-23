import { hasOrQueued } from '../battle/loadGuard';
import type Phaser from 'phaser';
import frames from '../config/kaelFrames.json';
import type { Pose, PoseFrame } from './combo';

/**
 * Khung hình Kael đã tách bằng tools/extract_kael.py. Toạ độ neo là điểm giữa hai chân,
 * tính theo pixel của ảnh đã xuất.
 *
 * Mọi hình thái có tấm chuyển động riêng (motion1..5.png, motionDragon.png): 4 khung đứng chờ, 4 khung chạy,
 * 4 khung đánh (tụ lực, thọc trái, đấm thẳng phải, thủ thế). Nếu sau này có hình thái thiếu tấm, nó dùng
 * tư thế đứng từ forms.png kèm nhịp thở, nhún và nghiêng làm chuyển động tạm.
 */

export type FormKey = 't1' | 't2' | 't3' | 't4' | 't5' | 'dragon';
export const FORMS: FormKey[] = ['t1', 't2', 't3', 't4', 't5', 'dragon'];

export interface FrameMeta {
  w: number;
  h: number;
  anchorX?: number;
  anchorY?: number;
  fistX?: number;
  fistY?: number;
  shoulderX?: number;
  shoulderY?: number;
  glowX?: number;
  glowY?: number;
  offsetX?: number;
  offsetY?: number;
}

const META = (frames as { frames: Record<string, FrameMeta> }).frames;
const DIR = 'assets/heroes/kael';

export const texKey = (frame: string) => `kael-${frame}`;

export function frameMeta(frame: string): FrameMeta {
  const m = META[frame];
  if (!m) throw new Error(`Thiếu khung ${frame}`);
  return m;
}

export function hasFrame(frame: string): boolean {
  return frame in META;
}

/** Hình thái có tấm chuyển động riêng (motion1..5, motionDragon): đứng chờ, chạy, đánh cùng nét vẽ. */
export function hasMotion(form: FormKey): boolean {
  return hasFrame(`${form}_idle0`);
}

/** Khung cần cho làng ở một hình thái: tư thế đứng và chuỗi đứng chờ, chạy. */
export function villageFrames(form: FormKey): string[] {
  const out = [`${form}_stand`];
  if (hasMotion(form)) for (let i = 0; i < 4; i++) out.push(`${form}_run${i}`, `${form}_idle${i}`);
  return out;
}

/** Khung cần cho trận ở một hình thái, kèm Long Hóa và vệt rồng bậc V mà chiêu lướt của mọi bậc dùng chung. */
export function fightFrames(form: FormKey): string[] {
  return allFrames().filter((f) => f.startsWith(`${form}_`) || f.startsWith('dragon_') || f === 't5_dragonfx');
}

/** Khung của bóng tập luyện (battle/EnemyRig.ts): đứng chờ, chạy, đấm. */
export function shadowFrames(form: FormKey): string[] {
  return ['idle', 'run', 'punch'].flatMap((a) => [0, 1, 2, 3].map((i) => `${form}_${a}${i}`));
}

export function allFrames(): string[] {
  return Object.keys(META);
}

export function preloadKaelFrames(scene: Phaser.Scene, list: string[]): void {
  for (const f of list) {
    const key = texKey(f);
    if (!hasOrQueued(scene, key)) scene.load.image(key, `${DIR}/${f}.webp`);
  }
}

/** Nhịp đứng chờ 4 khung qua lại: 0 1 2 3 2 1. */
const IDLE_SEQ = [0, 1, 2, 3, 2, 1];
export const IDLE_FRAME_MS = 150;
export const RUN_FRAME_MS = 105;

export function idleFrame(form: FormKey, t: number): string {
  if (!hasMotion(form)) return `${form}_stand`;
  return `${form}_idle${IDLE_SEQ[Math.floor(t / IDLE_FRAME_MS) % IDLE_SEQ.length]}`;
}

export function runFrame(form: FormKey, t: number): string {
  if (!hasMotion(form)) return `${form}_stand`;
  return `${form}_run${Math.floor(t / RUN_FRAME_MS) % 4}`;
}

/**
 * Tên khung cho một tư thế chính của combo.
 * Với bậc V và Long Hóa (đã có tấm chuyển động đồng bộ motion5 / motionDragon),
 * toàn bộ tư thế chiến đấu dùng khung punch0..3 cùng nét vẽ với đứng chờ và chạy
 * để giữ nguyên khuôn mặt, tỷ lệ cơ thể và tách sạch hiệu ứng kỹ năng khỏi nhân vật.
 */
export function poseFrame(form: FormKey, frame: PoseFrame, t: number, moving = false): string {
  if (frame === 'idle') return moving ? runFrame(form, t) : idleFrame(form, t);
  if (hasMotion(form)) {
    switch (frame) {
      case 'jabL':
        return `${form}_punch1`;
      case 'crossR':
        return `${form}_crossRm`;
      case 'charge':
        return `${form}_punch0`;
      case 'finisher':
        return `${form}_crossRm`;
    }
  }
  return `${form}_${frame}`;
}

/** Khung thu tay trung gian khi chuyển vai ở hình thái có tấm motion riêng. */
export function guardFrame(form: FormKey): string | null {
  return hasMotion(form) ? `${form}_punch3` : null;
}

/**
 * Chọn khung hiển thị thực tế tại thời điểm `t` cho một `Pose`:
 * - Với hình thái có bộ motion đồng bộ (`t5`, `dragon`), mỗi cú đấm đi rõ từng nhịp:
 *   vào tấn tụ tay (`punch0` ở đầu chuỗi hoặc `punch3` giữa hai cú) → phóng thẳng từng tay ra
 *   (`punch1` cho tay trái, `crossRm` cho tay phải) → rút tay về thế thủ (`punch3`) rồi mới đổi sang tay kia
 *   hoặc trở về đứng chờ. Giữ nguyên 100% model trong tấm motion.
 */
export function selectCombatFrame(form: FormKey, p: Pose, t: number, moving = false): string {
  if (!hasMotion(form)) {
    const chosen = p.a === p.b ? p.a : p.blend >= 0.5 ? p.b : p.a;
    return poseFrame(form, chosen, t, moving && chosen === 'idle');
  }

  if (p.phase === 'idle') {
    return moving ? runFrame(form, t) : idleFrame(form, t);
  }

  if (p.phase === 'basic' || p.phase === 'jab' || p.phase === 'cross' || p.phase === 'flurry') {
    if (p.b === 'idle' && p.blend > 0) {
      return p.blend < 0.58 ? `${form}_punch3` : idleFrame(form, t);
    }
    if (p.ext < 0.68) {
      return `${form}_punch3`;
    }
    return p.hand === 'R' ? `${form}_crossRm` : `${form}_punch1`;
  }

  if (p.phase === 'charge') {
    if (p.b === 'idle' && p.blend >= 0.55) return idleFrame(form, t);
    if (p.a !== 'charge' && p.b === 'charge' && p.blend < 0.35 && p.a !== 'idle') return `${form}_punch3`;
    return `${form}_punch0`;
  }

  if (p.phase === 'finisher') {
    const chosen = p.a === p.b ? p.a : p.blend >= 0.4 ? p.b : p.a;
    if (chosen === 'charge' || (chosen === 'finisher' && p.ext < 0.35 && !p.frozen)) return `${form}_punch0`;
    return `${form}_crossRm`;
  }

  if (p.blend < 0.25) return `${form}_crossRm`;
  if (p.blend < 0.72) return `${form}_punch3`;
  return idleFrame(form, t);
}

/** Vai của tay đang đấm (ưu tiên toạ độ vai đã đo, dự phòng ước lượng từ nắm tay), dùng làm gốc vệt tay. */
export function shoulderOf(frame: string): { x: number; y: number } | null {
  const m = META[frame];
  if (!m?.fistX || !m.fistY) return null;
  if (m.shoulderX !== undefined && m.shoulderY !== undefined) return { x: m.shoulderX, y: m.shoulderY };
  const back = frame.endsWith('crossR') ? 66 : 78;
  return { x: m.fistX - back, y: m.fistY + (frame.endsWith('crossR') ? 3 : 5) };
}
