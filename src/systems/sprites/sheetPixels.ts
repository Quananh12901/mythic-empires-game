/**
 * Xử lý điểm ảnh của sprite sheet, không phụ thuộc Phaser: tách nền đen và đo khung hình.
 * Dữ liệu là mảng RGBA như ImageData.data.
 */

export interface KeyOptions {
  cols: number;
  rows: number;
  /** Điểm có kênh sáng nhất ≤ ngưỡng này và nối với mép ô được coi là nền. */
  hard?: number;
  /** Viền chuyển tiếp: từ `hard` đến `soft` thì trong suốt một phần. */
  soft?: number;
}

const maxc = (px: Uint8ClampedArray, i: number) => Math.max(px[i], px[i + 1], px[i + 2]);

/**
 * Sheet có nền đen đặc không: lấy 4 góc của từng ô, đủ 75% góc là điểm đen đục thì coi là có.
 * PNG nền trong suốt trả về false nên giữ nguyên.
 */
export function hasBlackBackdrop(px: Uint8ClampedArray, w: number, h: number, cols: number, rows: number, hard = 24): boolean {
  const fw = Math.floor(w / cols);
  const fh = Math.floor(h / rows);
  if (fw < 2 || fh < 2) return false;
  let black = 0;
  let total = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      for (const [x, y] of [
        [c * fw + 1, r * fh + 1],
        [c * fw + fw - 2, r * fh + 1],
        [c * fw + 1, r * fh + fh - 2],
        [c * fw + fw - 2, r * fh + fh - 2],
      ]) {
        const i = (y * w + x) * 4;
        total++;
        if (px[i + 3] > 250 && maxc(px, i) <= hard) black++;
      }
  return black >= total * 0.75;
}

/**
 * Tách nền đen bằng cách loang từ mép mỗi ô qua các điểm tối liền nhau, nên vùng tối bên trong
 * nhân vật (lông sói, vỏ cây) không bị đục lỗ. Viền sát nền được làm mờ dần để khỏi răng cưa.
 * Sửa trực tiếp `px`. Trả về số điểm đã xoá hẳn.
 */
export function keyOutBlack(px: Uint8ClampedArray, w: number, h: number, opts: KeyOptions): number {
  const hard = opts.hard ?? 24;
  const soft = opts.soft ?? 64;
  const fw = Math.floor(w / opts.cols);
  const fh = Math.floor(h / opts.rows);
  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (bg[p]) return;
    const i = p * 4;
    if (px[i + 3] === 0 || maxc(px, i) <= hard) {
      bg[p] = 1;
      stack.push(p);
    }
  };
  // Hạt giống: toàn bộ mép của từng ô, vì nhân vật có thể chạm mép làm vùng nền bị chia cắt.
  for (let r = 0; r < opts.rows; r++)
    for (let c = 0; c < opts.cols; c++) {
      const x0 = c * fw;
      const y0 = r * fh;
      for (let x = x0; x < x0 + fw; x++) {
        push(x, y0);
        push(x, y0 + fh - 1);
      }
      for (let y = y0; y < y0 + fh; y++) {
        push(x0, y);
        push(x0 + fw - 1, y);
      }
    }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    const y = (p - x) / w;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  let cleared = 0;
  for (let p = 0; p < w * h; p++) {
    if (!bg[p]) continue;
    px[p * 4 + 3] = 0;
    cleared++;
  }
  // Viền: điểm còn lại sát nền và còn khá tối thì trong suốt một phần.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (bg[p]) continue;
      const near = (x > 0 && bg[p - 1]) || (x < w - 1 && bg[p + 1]) || (y > 0 && bg[p - w]) || (y < h - 1 && bg[p + w]);
      if (!near) continue;
      const i = p * 4;
      const m = maxc(px, i);
      if (m >= soft) continue;
      const a = Math.max(0, Math.min(1, (m - hard) / (soft - hard)));
      px[i + 3] = Math.round(px[i + 3] * a);
    }
  return cleared;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Hộp bao các điểm đủ đục trong một ô (toạ độ trong ô). Ô trống trả về null. */
export function frameBounds(px: Uint8ClampedArray, w: number, x0: number, y0: number, fw: number, fh: number, alphaMin = 40): Bounds | null {
  let minX = fw;
  let minY = fh;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < fh; y++) {
    let row = ((y0 + y) * w + x0) * 4;
    for (let x = 0; x < fw; x++, row += 4) {
      if (px[row + 3] < alphaMin) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return maxX < 0 ? null : { minX, minY, maxX, maxY };
}

export interface SheetAnchor {
  /** Điểm chân (trong ô), dùng làm gốc vẽ. */
  anchorX: number;
  anchorY: number;
  /** Chiều cao nhân vật ở hàng đầu (px trong ảnh), để quy đổi cỡ hiển thị. */
  refHeight: number;
}

/**
 * Điểm chân chung cho cả sheet: lấy các khung của hàng đầu, chân là đáy thấp nhất, tâm ngang là
 * trung bình tâm các khung. Dùng chung một điểm cho mọi khung để nhân vật không rung khi đổi khung.
 */
export function sheetAnchor(px: Uint8ClampedArray, w: number, h: number, cols: number, rows: number): SheetAnchor {
  const fw = Math.floor(w / cols);
  const fh = Math.floor(h / rows);
  const boxes: Bounds[] = [];
  for (let c = 0; c < cols; c++) {
    const b = frameBounds(px, w, c * fw, 0, fw, fh);
    if (b) boxes.push(b);
  }
  if (!boxes.length) return { anchorX: fw / 2, anchorY: fh, refHeight: fh };
  const bottom = Math.max(...boxes.map((b) => b.maxY)) + 1;
  const cx = boxes.reduce((s, b) => s + (b.minX + b.maxX + 1) / 2, 0) / boxes.length;
  const heights = boxes.map((b) => b.maxY - b.minY + 1).sort((a, b) => a - b);
  return { anchorX: cx, anchorY: bottom, refHeight: heights[Math.floor(heights.length / 2)] };
}
