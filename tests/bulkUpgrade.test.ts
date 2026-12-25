import { describe, expect, it } from 'vitest';
import { costFor } from '../src/config/buildings';
import { bus } from '../src/core/EventBus';
import { BuildingManager } from '../src/systems/BuildingManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave } from '../src/systems/SaveManager';
import { wallsShowingTimer } from '../src/systems/wallTimers';

const MANY = 1_000_000;

/** Làng có Nhà chính cấp 4 và `n` đoạn tường cấp 1. */
function village(n = 10) {
  const now = { t: 0 };
  const data = createDefaultSave(0);
  data.resources = { gold: MANY, wood: MANY, stone: MANY, knowledge: MANY };
  const resources = new ResourceManager(data);
  // Mỗi lần xem giờ trôi thêm 1 phần nghìn giây, như đồng hồ thật khi nâng cả trăm đoạn.
  const buildings = new BuildingManager(data, resources, () => now.t++);
  buildings.list().find((b) => b.type === 'townhall')!.level = 4;
  expect(buildings.buildWalls(Array.from({ length: n }, (_, x) => ({ x, y: 0 })))).toBe(n);
  const walls = data.buildings.filter((b) => b.type === 'wall');
  return { data, resources, buildings, now, walls, ids: walls.map((w) => w.id) };
}

describe('nâng hàng loạt', () => {
  it('gộp công trình cùng loại cùng cấp, bỏ cái đang thi công và cái đã tối đa', () => {
    const v = village();
    v.walls[0].level = 2;
    v.walls[1].level = 25;
    v.buildings.startUpgrade(v.walls[2].id);
    const groups = v.buildings.upgradeGroups().filter((g) => g.type === 'wall');
    expect(groups.map((g) => [g.level, g.ids.length, g.affordable])).toEqual([[1, 7, 7], [2, 1, 1]]);
  });

  it('nâng cả nhóm một lượt: giá bằng tổng từng cái, trừ tài nguyên một lần, xong cùng lúc', () => {
    const v = village();
    const before = { ...v.resources.all };
    let spent = 0;
    const off = bus.on('resources:changed', () => spent++);
    expect(v.buildings.startUpgrades(v.ids)).toBe(10);
    off();
    expect(spent).toBe(1);
    const unit = costFor('wall', 2);
    expect(v.resources.all.gold).toBe(before.gold - unit.gold * 10);
    expect(v.resources.all.stone).toBe(before.stone - unit.stone * 10);
    v.now.t = v.walls[0].task!.end;
    expect(v.buildings.tick()).toHaveLength(10);
    expect(v.walls.every((w) => w.level === 2)).toBe(true);
  });

  it('thiếu tài nguyên thì chỉ nâng số cái trả đủ, không để âm', () => {
    const v = village();
    const unit = costFor('wall', 2);
    v.data.resources = { gold: unit.gold * 3 + 1, wood: 0, stone: MANY, knowledge: 0 };
    expect(v.buildings.upgradeGroups().find((g) => g.type === 'wall')!.affordable).toBe(3);
    expect(v.buildings.startUpgrades(v.ids)).toBe(3);
    expect(v.resources.all.gold).toBe(1);
    expect(v.buildings.startUpgrades(v.ids)).toBe(0);
  });

  it('hoàn thành nhanh: trả tri thức một lần bằng tổng giá từng cái, cả loạt xong ngay', () => {
    const v = village();
    v.buildings.startUpgrades(v.ids);
    const mill = v.buildings.list().find((b) => b.type === 'sawmill')!;
    v.buildings.startUpgrade(mill.id);
    const plan = v.buildings.finishPlan('wall');
    expect(plan).toMatchObject({ total: 10, cost: plan.totalCost });
    expect(plan.totalCost).toBe(v.walls.reduce((n, w) => n + v.buildings.speedUpCost(w), 0));
    const { knowledge } = v.resources.all;
    let spent = 0;
    const off = bus.on('resources:changed', () => spent++);
    expect(v.buildings.finishAll('wall')).toBe(10);
    off();
    expect(spent).toBe(1);
    expect(v.resources.all.knowledge).toBe(knowledge - plan.cost);
    expect(v.walls.every((w) => w.level === 2 && !w.task)).toBe(true);
    expect(mill.task).toBeDefined();
    expect(v.buildings.finishAll('wall')).toBe(0);
  });

  it('hoàn thành nhanh khi thiếu tri thức: xong những cái rẻ nhất, không để âm', () => {
    const v = village(3);
    v.buildings.startUpgrades(v.ids);
    v.walls.forEach((w, i) => (w.task!.end = v.now.t + (3 - i) * 150_000)); // giá 30, 20, 10
    v.data.resources.knowledge = 35;
    expect(v.buildings.finishPlan('wall')).toMatchObject({ ids: [v.ids[2], v.ids[1]], total: 3 });
    expect(v.buildings.finishAll('wall')).toBe(2);
    expect(v.walls.map((w) => w.level)).toEqual([1, 2, 2]);
    expect(v.resources.all.knowledge).toBeGreaterThanOrEqual(0);
    expect(v.buildings.finishAll('wall')).toBe(0);
  });

  it('chưa đủ cấp Nhà chính thì khoá, id lặp hoặc không có thì bỏ qua', () => {
    const v = village(2);
    v.walls[0].level = 4;
    const locked = v.buildings.upgradeGroups().find((g) => g.type === 'wall' && g.level === 4)!;
    expect(locked).toMatchObject({ affordable: 0, locked: 'Cần Nhà chính cấp 5' });
    const { gold } = v.resources.all;
    expect(v.buildings.startUpgrades([v.ids[0], v.ids[1], v.ids[1], 'la'])).toBe(1);
    expect(v.walls[0].task).toBeUndefined();
    expect(v.resources.all.gold).toBe(gold - costFor('wall', 2).gold);
  });

  it('thu hoạch trước khi nâng để không mất sản lượng', () => {
    const v = village(1);
    const mill = v.buildings.list().find((b) => b.type === 'sawmill')!;
    v.now.t = 3_600_000;
    const due = v.buildings.pending(mill);
    expect(due).toBeGreaterThan(0);
    const { wood } = v.resources.all;
    expect(v.buildings.startUpgrades([mill.id])).toBe(1);
    expect(v.resources.all.wood).toBe(wood + due - costFor('sawmill', 2).wood);
  });

  it('dải tường xong cùng lúc chỉ vài đoạn hiện giờ, đoạn nâng riêng vẫn có thanh của mình', () => {
    const v = village(20);
    v.buildings.startUpgrades(v.ids.slice(0, 19));
    v.now.t = 500;
    v.buildings.startUpgrade(v.ids[19]);
    expect(wallsShowingTimer(v.data.buildings)).toEqual(new Set([v.ids[0], v.ids[8], v.ids[16], v.ids[19]]));
  });
});
