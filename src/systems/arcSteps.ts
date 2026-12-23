const FULL = Math.PI * 2;
/** Khoảng lệch lớn nhất giữa cung tròn và đường gấp khúc, theo đơn vị của cảnh. Dưới nửa điểm ảnh nên mắt không thấy. */
const SLACK = 0.12;
/** Số đoạn Phaser vẫn dùng cho mọi cung. */
const MOST = 100;

/** Góc quét của một cung, cùng quy ước với `arc()` của canvas. */
export function arcSweep(start: number, end: number, anticlockwise: boolean): number {
  const d = end - start;
  if (anticlockwise) return d < -FULL ? -FULL : d > 0 ? -FULL + (d % FULL) : d;
  return d > FULL ? FULL : d < 0 ? FULL + (d % FULL) : d;
}

/** Số đoạn thẳng vừa đủ để cung trông vẫn tròn: góc bo thanh máu cần 2, vòng tầm bắn cần gần 100. */
export function arcSteps(radius: number, sweep: number): number {
  const turn = radius > SLACK ? 2 * Math.acos(1 - SLACK / radius) : Math.PI;
  return Math.min(MOST, Math.max(2, Math.ceil(Math.abs(sweep) / turn)));
}
