/**
 * Tự hạ độ nét khi máy vẽ không kịp.
 *
 * Canvas nét gấp đôi thì card đồ hoạ phải tô gấp bốn số điểm ảnh. Điện thoại cũ và máy tính yếu gắn màn hình lớn
 * tụt khung hình vì chỗ này, trong khi bớt nét một nấc mắt khó nhận ra. Chữ và nút là DOM nên luôn giữ nguyên độ nét.
 *
 * Chỉ nhìn nhịp khung hình thì không biết chậm vì đâu (điện thoại bật tiết kiệm pin cũng chỉ vẽ 30 hình mỗi giây),
 * nên hạ xong phải đo lại: không đỡ thì trả về như cũ và nghỉ một lúc mới thử tiếp.
 */

import type { SharpnessMode } from '../battle/fightSettings';

/** Các nấc độ nét (điểm ảnh canvas trên một px CSS). Độ nét gốc của màn hình đứng trước dãy này. */
const STEPS = [1.5, 1.2, 1, 0.8];
/** Không xuống dưới nửa độ nét gốc: tranh nhoè hẳn mà cũng đỡ thêm chẳng bao nhiêu. */
const LEAST = 0.5;
/** Mỗi lần đo gom chừng này thời gian chơi. */
const WINDOW_MS = 2500;
/** Trung bình một khung dài hơn mức này (dưới 45 hình mỗi giây) là chậm. */
const SLOW_MS = 22;
/** Dài hơn mức này thì chậm rõ, hạ ngay sau một lần đo. */
const CRAWL_MS = 40;
const SMOOTH_MS = 1000 / 60;
/** Khung dài hơn cả giây: vừa quay lại thẻ. Bỏ, đo lại từ đầu. */
const AWAY_MS = 1000;
/** Bỏ chừng này khung dài nhất trước khi lấy trung bình: vài lần khựng lúc tải tranh không phải do card đồ hoạ. */
const HITCHES = 0.1;
/** Phần mô phỏng và xếp hình đã chiếm quá nửa khung thì bớt điểm ảnh cũng không đỡ. */
const CODE_SHARE = 0.5;
/** Hạ nét phải bớt được ít nhất chừng này thời gian mỗi khung mới giữ. */
const WORTH = 0.9;
const REST_MS = 60_000;
/** Bị hạ hai lần từ cùng một nấc thì thôi, không lên lại nấc đó nữa. */
const MAX_FAILS = 2;

/** Độ nét người chơi tự chọn trong Cài đặt, hoặc null khi để máy tự lo (SharpnessGuard). `base`: độ nét gốc của màn hình. */
export function chosenSharpness(mode: SharpnessMode, base: number): number | null {
  if (mode === 'auto') return null;
  if (mode === 'high') return base;
  // Màn hình thường (base 1) giảm ít hơn màn hình Retina, kẻo tranh nhoè hẳn.
  return mode === 'medium' ? Math.max(Math.min(base, 0.8), base * 0.75) : Math.max(Math.min(base, 0.6), base * 0.5);
}

export class SharpnessGuard {
  /** Độ nét đang cho phép. */
  cap: number;
  private readonly steps: number[];
  private readonly fails = new Map<number, number>();
  private gaps: number[] = [];
  private total = 0;
  private code = 0;
  private slowRuns = 0;
  private slowSum = 0;
  /** Vừa hạ xong, đang đo xem có đỡ không. */
  private trial: { from: number; before: number; left: number } | null = null;
  private rest = 0;
  private restNext = REST_MS;

  constructor(base: number) {
    this.steps = [base, ...STEPS.filter((s) => s < base - 0.1 && s >= base * LEAST)];
    this.cap = base;
  }

  /** Một khung hình vừa xong. `gap`: từ khung trước tới khung này, `code`: phần chạy mô phỏng và xếp hình. Trả về true khi `cap` vừa đổi. */
  frame(gap: number, code: number): boolean {
    if (gap > AWAY_MS) {
      this.restart();
      return false;
    }
    this.rest = Math.max(0, this.rest - gap);
    this.gaps.push(gap);
    this.total += gap;
    this.code += code;
    if (this.total < WINDOW_MS) return false;
    const kept = this.gaps.sort((a, b) => a - b).slice(0, Math.ceil(this.gaps.length * (1 - HITCHES)));
    const avg = kept.reduce((s, g) => s + g, 0) / kept.length;
    const drawing = this.code < this.total * CODE_SHARE;
    this.restart(false);
    return this.trial ? this.judge(avg) : this.watch(avg, drawing);
  }

  /** Sang cảnh khác (vào trận, về làng): thử lên lại một nấc, vì lần chậm trước có thể chỉ do máy đang bận việc khác. */
  newScene(): boolean {
    this.trial = null;
    this.restart();
    const up = this.steps[this.steps.indexOf(this.cap) - 1];
    if (up === undefined || (this.fails.get(up) ?? 0) >= MAX_FAILS) return false;
    this.cap = up;
    return true;
  }

  private restart(whole = true): void {
    this.gaps.length = this.total = this.code = 0;
    if (whole) this.slowRuns = this.slowSum = 0;
  }

  private watch(avg: number, drawing: boolean): boolean {
    if (avg <= SLOW_MS || !drawing || this.rest > 0) {
      this.slowRuns = this.slowSum = 0;
      return false;
    }
    this.slowRuns++;
    this.slowSum += avg;
    if (this.slowRuns < 2 && avg < CRAWL_MS) return false;
    const before = this.slowSum / this.slowRuns;
    this.slowRuns = this.slowSum = 0;
    const lower = this.steps.filter((s) => s < this.cap);
    if (!lower.length) return false;
    // Thời gian tô đi theo số điểm ảnh, tức bình phương độ nét: chọn luôn nấc đủ dùng thay vì xuống từng nấc.
    const enough = this.cap * Math.sqrt(SMOOTH_MS / before) * 1.1;
    this.trial = { from: this.cap, before, left: 2 };
    this.cap = lower.find((s) => s <= enough) ?? lower[lower.length - 1];
    return true;
  }

  private judge(avg: number): boolean {
    const t = this.trial!;
    if (avg <= t.before * WORTH) {
      this.fails.set(t.from, (this.fails.get(t.from) ?? 0) + 1);
      this.trial = null;
      return false;
    }
    if (--t.left > 0) return false;
    // Không đỡ: trả lại độ nét, lần sau đợi lâu hơn mới thử.
    this.cap = t.from;
    this.trial = null;
    this.rest = this.restNext;
    this.restNext *= 3;
    return true;
  }
}
