import { describe, expect, it, vi } from 'vitest';
import { bus } from '../src/core/EventBus';
import type { BuildingInstance, BuildingTypeId, SaveData } from '../src/core/types';
import { BuildingManager } from '../src/systems/BuildingManager';
import { LayoutEditor, sanitizeLayouts } from '../src/systems/layoutEditor';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, migrateV1, sanitizeV2 } from '../src/systems/SaveManager';

const NOW = 1_700_000_000_000;
const b = (id: string, type: BuildingTypeId, x: number, y: number, level = 1): BuildingInstance => ({ id, type, x, y, level, lastCollect: NOW });
/** Nhà chính 6×6, nhà dân 3×3, dải tường ngang 5 ô có một góc đi xuống. */
const village = () => [
  b('th', 'townhall', 19, 19, 3),
  b('h1', 'house', 10, 10),
  ...[0, 1, 2, 3, 4].map((i) => b(`w${i}`, 'wall', 30 + i, 30)),
  b('w5', 'wall', 34, 31),
  b('w6', 'wall', 34, 32, 6),
];
const manager = (list: BuildingInstance[]) => {
  const data: SaveData = { ...createDefaultSave(NOW), buildings: list };
  return { data, mgr: new BuildingManager(data, new ResourceManager(data), () => NOW) };
};

describe('LayoutEditor', () => {
  it('dời một nhà, chặn chỗ chồng và chỗ ngoài bản đồ, hoàn tác được', () => {
    const e = new LayoutEditor(village());
    expect([e.dirty, e.canUndo, e.stored]).toEqual([false, false, 0]);
    expect(e.move(['h1'], 9, 9)).toBe(false);
    expect(e.move(['h1'], -11, 0)).toBe(false);
    expect(e.move(['h1'], 1, 0)).toBe(true);
    expect(e.spot('h1')).toEqual({ x: 11, y: 10 });
    expect([e.ownerAt(10, 10), e.ownerAt(13, 12)]).toEqual([null, 'h1']);
    expect(e.dirty).toBe(true);
    expect(e.undo()).toBe(true);
    expect([e.dirty, e.ownerAt(10, 10), e.undo()]).toEqual([false, 'h1', false]);
  });

  it('chọn cả dải thẳng, cả bức tường, dời cả nhóm không tự vướng', () => {
    const e = new LayoutEditor(village());
    expect(e.run('w1').sort()).toEqual(['w0', 'w1', 'w2', 'w3', 'w4']);
    expect(e.wholeWall('w1')).toHaveLength(7);
    expect(e.run('h1')).toEqual(['h1']);
    expect(e.move(e.wholeWall('w1'), 1, 0)).toBe(true);
    expect(e.spot('w6')).toEqual({ x: 35, y: 32 });
    expect(e.clampMove(e.wholeWall('w1'), 40, -40)).toEqual({ x: 24, y: -30 });
  });

  it('xoay dải tường 90 độ quanh ô đang chọn, vướng thì dời nhẹ', () => {
    const e = new LayoutEditor(village().filter((v) => v.id !== 'w5' && v.id !== 'w6'));
    expect(e.rotate(e.run('w2'), 'w2')).toBe(true);
    expect(['w0', 'w2', 'w4'].map((id) => e.spot(id))).toEqual([{ x: 32, y: 28 }, { x: 32, y: 30 }, { x: 32, y: 32 }]);
    expect(e.rotate(['h1'], 'h1')).toBe(false);
    const edge = new LayoutEditor([0, 1, 2, 3, 4].map((i) => b(`w${i}`, 'wall', 10 + i, 0)));
    expect(edge.rotate(edge.run('w0'), 'w4')).toBe(true);
    expect(edge.ids().every((id) => edge.spot(id)!.y >= 0)).toBe(true);
  });

  it('cất hết vào khay, gom theo loại và cấp, đặt lại một loạt tường', () => {
    const e = new LayoutEditor(village());
    e.storeAll();
    expect(e.tray().map((g) => [g.key, g.ids.length])).toEqual([['townhall:3', 1], ['house:1', 1], ['wall:6', 1], ['wall:1', 6]]);
    expect(e.put(['th'], [{ x: 0, y: 0 }])).toEqual(['th']);
    const walls = e.tray().find((g) => g.key === 'wall:1')!.ids;
    // Hai ô đầu nằm dưới Nhà chính nên bị bỏ qua.
    expect(e.put(walls, [4, 5, 6, 7, 8].map((x) => ({ x, y: 2 })))).toHaveLength(3);
    expect(e.stored).toBe(5);
    e.undo();
    expect(e.stored).toBe(8);
    e.undo();
    e.undo();
    expect([e.stored, e.dirty]).toEqual([0, false]);
  });

  it('hai nhà chồng nhau trong bản lưu cũ: nhà sau vào khay', () => {
    const e = new LayoutEditor([b('a', 'house', 5, 5), b('c', 'house', 6, 6)]);
    expect([e.spot('a'), e.spot('c'), e.stored, e.dirty]).toEqual([{ x: 5, y: 5 }, null, 1, true]);
  });

  it('mẫu: xếp lại đúng chỗ cũ, công trình mới xây thì vào khay', () => {
    const e = new LayoutEditor(village());
    const save = e.toSave(NOW);
    const later = new LayoutEditor([...village().map((v) => (v.id === 'h1' ? { ...v, x: 1, y: 1 } : v)), b('new', 'sawmill', 9, 9)]);
    expect(later.load(save)).toBe(1);
    expect(later.spot('h1')).toEqual({ x: 10, y: 10 });
    expect(later.tray()[0].ids).toEqual(['new']);
    later.undo();
    expect(later.spot('h1')).toEqual({ x: 1, y: 1 });
  });
});

describe('lưu bố cục', () => {
  it('applyLayout đổi cả làng một lần, chỉ báo công trình đã dời', () => {
    const { data, mgr } = manager(village());
    const e = new LayoutEditor(data.buildings);
    // Hai nhà đổi chỗ cho nhau: dời từng cái một thì không làm được.
    e.storeAll();
    e.put(['h1'], [{ x: 20, y: 20 }]);
    e.put(['th'], [{ x: 8, y: 8 }]);
    expect(mgr.applyLayout(e.positions)).toBe(-1);
    expect(data.buildings[0]).toMatchObject({ x: 19, y: 19 });
    for (const g of e.tray()) e.put(g.ids, g.ids.map((_, i) => ({ x: g.level === 6 ? 40 : 30 + i, y: 40 })));
    const seen = vi.fn();
    const off = bus.on('building:updated', seen);
    expect(mgr.applyLayout(e.positions)).toBe(9);
    off();
    expect(seen).toHaveBeenCalledTimes(9);
    expect([mgr.ownerAt(9, 9), mgr.ownerAt(20, 20), mgr.ownerAt(19, 19)]).toEqual(['th', 'h1', null]);
    expect(new LayoutEditor(data.buildings).dirty).toBe(false);
  });

  it('từ chối bố cục chồng nhau hoặc thiếu công trình', () => {
    const { mgr } = manager([b('a', 'house', 5, 5), b('c', 'house', 10, 10)]);
    expect(mgr.applyLayout(new Map([['a', { x: 5, y: 5 }], ['c', { x: 6, y: 6 }]]))).toBe(-1);
    expect(mgr.applyLayout(new Map([['a', { x: 5, y: 5 }]]))).toBe(-1);
    expect(mgr.applyLayout(new Map([['a', { x: 5, y: 5 }], ['c', { x: 58, y: 6 }]]))).toBe(-1);
  });

  it('bản lưu: giữ mẫu hợp lệ, bỏ phần hỏng, bản cũ không có trường này', () => {
    const save = createDefaultSave(NOW);
    expect(sanitizeV2(JSON.parse(JSON.stringify(save)), NOW)).not.toHaveProperty('layouts');
    expect(migrateV1({ r: [1, 2, 3, 4], b: [] }, NOW)).not.toHaveProperty('layouts');
    const good = new LayoutEditor(save.buildings).toSave(NOW);
    const back = sanitizeV2(JSON.parse(JSON.stringify({ ...save, layouts: [null, good, null] })), NOW)!;
    expect(back.layouts).toEqual([null, good, null]);
    expect(sanitizeLayouts([{ at: 'x', pos: { a: [1, 2], c: [1], d: [99, 0], e: [1.5, 2], f: 'no' } }, 7])).toEqual([{ at: 0, pos: { a: [1, 2] } }, null, null]);
    expect(sanitizeLayouts('hỏng')).toBeUndefined();
    expect(sanitizeLayouts([null, { pos: {} }])).toBeUndefined();
  });
});
