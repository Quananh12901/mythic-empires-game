import { describe, expect, it } from 'vitest';
import { frameBounds, hasBlackBackdrop, keyOutBlack, sheetAnchor } from '../src/systems/sprites/sheetPixels';
import { clipMs, FOREST_UNITS, forestIdOf, forestLook, impactMs, rosterUnits, TREANT_SKILLS } from '../src/config/forest';

/** Sheet giả: nền đen, mỗi ô có một khối màu, giữa khối có lỗ tối (như lông sói). */
function makeSheet(cols: number, rows: number, fw: number, fh: number, transparent = false) {
  const w = cols * fw;
  const h = rows * fh;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) px[i * 4 + 3] = transparent ? 0 : 255;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      for (let y = 4; y < fh - 2; y++)
        for (let x = 5; x < fw - 5; x++) {
          const i = ((r * fh + y) * w + c * fw + x) * 4;
          const hole = x >= 9 && x < 11 && y >= 9 && y < 11;
          px[i] = hole ? 8 : 200;
          px[i + 1] = hole ? 8 : 120;
          px[i + 2] = hole ? 8 : 60;
          px[i + 3] = 255;
        }
  return { px, w, h };
}

describe('tách nền đen của sprite sheet', () => {
  it('nhận ra nền đen đặc và bỏ qua PNG trong suốt', () => {
    const a = makeSheet(4, 3, 20, 20);
    expect(hasBlackBackdrop(a.px, a.w, a.h, 4, 3)).toBe(true);
    const b = makeSheet(4, 3, 20, 20, true);
    expect(hasBlackBackdrop(b.px, b.w, b.h, 4, 3)).toBe(false);
  });

  it('xoá nền nối với mép ô nhưng giữ vùng tối bên trong nhân vật', () => {
    const { px, w, h } = makeSheet(4, 3, 20, 20);
    const cleared = keyOutBlack(px, w, h, { cols: 4, rows: 3 });
    expect(cleared).toBeGreaterThan(0);
    const at = (x: number, y: number) => px[(y * w + x) * 4 + 3];
    expect(at(0, 0)).toBe(0); // góc nền
    expect(at(25, 1)).toBe(0); // nền ô thứ hai
    expect(at(10, 10)).toBe(255); // lỗ tối giữa khối vẫn đục
    expect(at(12, 12)).toBe(255); // thân
  });

  it('đo hộp bao và điểm chân của hàng đầu', () => {
    const { px, w, h } = makeSheet(4, 3, 20, 20);
    keyOutBlack(px, w, h, { cols: 4, rows: 3 });
    expect(frameBounds(px, w, 20, 0, 20, 20)).toEqual({ minX: 5, minY: 4, maxX: 14, maxY: 17 });
    const a = sheetAnchor(px, w, h, 4, 3);
    expect(a.anchorY).toBe(18);
    expect(a.anchorX).toBe(10);
    expect(a.refHeight).toBe(14);
  });
});

describe('cấu hình Khu rừng bị nguyền rủa', () => {
  it('boss có đủ 4 kỹ năng, mỗi kỹ năng 12 khung và hiệu ứng 16 khung', () => {
    const boss = FOREST_UNITS.treantBoss;
    expect(boss.skills.map((s) => s.id)).toEqual(['ancient_root_slam', 'root_prison', 'cursed_spore_bloom', 'wrath_of_cursed_forest']);
    for (const s of TREANT_SKILLS) {
      expect(s.clip.count).toBe(12);
      expect(s.vfx.count).toBe(16);
      expect(boss.sheets[s.vfx.sheet]).toMatchObject({ cols: 4, rows: 4 });
      const atlas = boss.sheets[s.clip.sheet];
      expect(atlas).toMatchObject({ cols: 4, rows: 2 });
      expect(s.clip.poses).toHaveLength(s.clip.count);
      expect(s.clip.poses.every(f => f >= 0 && f < atlas.cols * atlas.rows)).toBe(true);
      expect(s.clip.poses[s.impactFrame]).toBeGreaterThanOrEqual(5);
      // đòn chạm ở khung thứ 7 của tấm (số 6 khi đếm từ 0, như manifest), trước khi động tác kết thúc
      expect(s.impactFrame).toBeGreaterThanOrEqual(6);
      expect(s.impactFrame).toBeLessThanOrEqual(7);
      expect(impactMs(s)).toBeLessThan(clipMs(s.clip));
    }
  });

  it('nhịp khung của sheet cơ bản theo đặc tả', () => {
    const c = FOREST_UNITS.wolf.clips;
    expect([c.idle.fps, c.run.fps, c.attack.fps, c.hurt.fps, c.defeat.fps, c.spawn.fps]).toEqual([6, 10, 10, 12, 8, 10]);
    const b = FOREST_UNITS.treantBoss.clips;
    expect([b.run.fps, b.attack.fps, b.hurt.fps, b.spawn.fps]).toEqual([7, 9, 10, 9]);
    expect(c.idle.loop && c.run.loop).toBe(true);
    expect(c.defeat.loop).toBe(false);
  });

  it('mã hiển thị đổi qua lại được', () => {
    expect(forestIdOf(forestLook('alphaWolf'))).toBe('alphaWolf');
    expect(forestIdOf('shadow')).toBeNull();
    expect(rosterUnits('alphaWolf').sort()).toEqual(['alphaWolf', 'wolf']);
    expect(rosterUnits('training')).toEqual([]);
  });
});
