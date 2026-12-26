import { describe, expect, it } from 'vitest';
import { SharpnessGuard } from '../src/systems/sharpness';

/** Máy có card đồ hoạ tô một khung hết `draw(cap)` ms, mã chạy hết `code` ms, màn hình `hz`. Trả về các nấc đã qua. */
function play(guard: SharpnessGuard, seconds: number, draw: (cap: number) => number, code = 4, hz = 60): number[] {
  const beat = 1000 / hz, seen = [guard.cap];
  for (let t = 0; t < seconds * 1000; ) {
    const gap = Math.max(1, Math.ceil(Math.max(draw(guard.cap), code) / beat - 1e-6)) * beat;
    t += gap;
    if (guard.frame(gap, code)) seen.push(guard.cap);
  }
  return seen;
}

/** Thời gian tô tỉ lệ với số điểm ảnh; `full` là thời gian ở độ nét 2. */
const fill = (full: number) => (cap: number) => (full * cap * cap) / 4;

describe('Tự hạ độ nét khi máy vẽ không kịp', () => {
  it('máy chạy đủ 60 hình mỗi giây thì không đụng tới', () => {
    expect(play(new SharpnessGuard(2), 120, fill(12))).toEqual([2]);
    expect(play(new SharpnessGuard(2), 60, fill(7), 3, 120)).toEqual([2]);
  });

  it('vẽ chậm vừa thì hạ một nấc rồi giữ nguyên', () => {
    const g = new SharpnessGuard(2);
    expect(play(g, 60, fill(28))).toEqual([2, 1.5]);
  });

  it('vẽ rất chậm thì xuống thẳng nấc đủ dùng', () => {
    const g = new SharpnessGuard(2);
    const seen = play(g, 60, fill(60));
    expect(seen[1]).toBeLessThanOrEqual(1.2);
    expect(fill(60)(g.cap)).toBeLessThan(17);
  });

  it('điện thoại bị khoá ở 30 hình mỗi giây: thử một lần, không đỡ thì trả lại và nghỉ', () => {
    const g = new SharpnessGuard(2);
    expect(play(g, 60, fill(8), 4, 30)).toEqual([2, 1.5, 2]);
    // Các lần thử sau cách nhau ngày càng xa.
    expect(play(g, 600, fill(8), 4, 30).length).toBeLessThanOrEqual(7);
    expect(g.cap).toBe(2);
  });

  it('chậm vì mã chạy lâu chứ không phải vì tô hình thì giữ độ nét', () => {
    expect(play(new SharpnessGuard(2), 60, fill(8), 30)).toEqual([2]);
  });

  it('vài lần khựng lúc tải tranh không tính là chậm', () => {
    const g = new SharpnessGuard(2);
    for (let i = 0; i < 1200; i++) expect(g.frame(i % 15 ? 1000 / 60 : 300, 4)).toBe(false);
  });

  it('sang cảnh mới thì thử lên lại, nhưng một nấc đã trượt hai lần thì thôi', () => {
    const g = new SharpnessGuard(2);
    play(g, 30, fill(28));
    expect(g.cap).toBe(1.5);
    // Về làng: nhẹ hơn nên chạy tốt ở độ nét gốc.
    expect(g.newScene()).toBe(true);
    expect(play(g, 30, fill(10))).toEqual([2]);
    // Vào trận lần nữa: lại chậm, từ đây ở yên nấc thấp.
    expect(g.newScene()).toBe(false);
    expect(play(g, 30, fill(28))).toEqual([2, 1.5]);
    expect(g.newScene()).toBe(false);
    expect(g.cap).toBe(1.5);
  });

  it('không bao giờ xuống dưới nửa độ nét gốc', () => {
    for (const base of [2, 1.5, 1.25, 1]) {
      const g = new SharpnessGuard(base);
      play(g, 120, (cap) => 200 * cap * cap);
      expect(g.cap).toBeLessThan(base);
      expect(g.cap).toBeGreaterThanOrEqual(base / 2);
    }
  });
});
