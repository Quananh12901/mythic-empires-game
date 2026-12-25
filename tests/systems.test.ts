import { beforeEach, describe, expect, it } from 'vitest';
import { secondsFor } from '../src/config/buildings';
import type { SaveData } from '../src/core/types';
import { BuildingManager } from '../src/systems/BuildingManager';
import { axisLine, gridToWorld, worldToGrid } from '../src/systems/iso';
import { LearningService } from '../src/systems/learning/LearningService';
import { LocalQuizProvider } from '../src/systems/learning/LocalQuizProvider';
import { RewardService } from '../src/systems/learning/RewardService';
import { levelFromXp, PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { createDefaultSave, migrateV1, SaveManager, sanitizeV2 } from '../src/systems/SaveManager';

class FakeStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

function setup(data: SaveData = createDefaultSave(0), now = { t: 0 }) {
  const resources = new ResourceManager(data);
  const buildings = new BuildingManager(data, resources, () => now.t);
  return { data, resources, buildings, now };
}

describe('lưới isometric', () => {
  it('đổi qua lại giữa ô và toạ độ thế giới', () => {
    for (const [x, y] of [
      [0, 0],
      [22, 22],
      [43, 7],
      [10, 40],
    ]) {
      const w = gridToWorld(x, y);
      const g = worldToGrid(w.x, w.y);
      expect(g.x).toBeCloseTo(x);
      expect(g.y).toBeCloseTo(y);
    }
  });

  it('giữ đúng công thức của bản v1: ô giữa lưới ở tâm ảnh', () => {
    expect(gridToWorld(30, 30)).toEqual({ x: 1140, y: 641 });
  });

  it('kéo tường tạo đoạn thẳng theo trục chính', () => {
    expect(axisLine({ x: 2, y: 2 }, { x: 6, y: 3 })).toHaveLength(5);
    expect(axisLine({ x: 2, y: 2 }, { x: 3, y: -1 }).every((p) => p.x === 2)).toBe(true);
  });
});

describe('dữ liệu lưu', () => {
  it('chuyển dữ liệu v1, giữ tài nguyên và cấp, dời vị trí theo lưới rộng', () => {
    const v1 = {
      r: [1234, 567, 89, 12],
      b: [
        { t: 0, x: 19, y: 19, l: 3 },
        { t: 1, x: 26, y: 21, l: 2 },
        { t: 7, x: 27, y: 27, l: 1 },
      ],
    };
    const save = migrateV1(v1, 1000)!;
    expect(save.resources).toEqual({ gold: 1234, wood: 567, stone: 89, knowledge: 12 });
    expect(save.buildings.map((b) => [b.type, b.x, b.y, b.level])).toEqual([
      ['townhall', 27, 27, 3],
      ['house', 34, 29, 2],
      ['herohall', 35, 35, 1],
    ]);
    expect(save.origin).toBe('migrated-v1');
  });

  it('SaveManager đọc khoá v1, ghi khoá v2 và không xoá khoá cũ', () => {
    const storage = new FakeStorage();
    storage.setItem('mythic1', JSON.stringify({ r: [9, 8, 7, 6], b: [{ t: 0, x: 19, y: 19, l: 1 }] }));
    const sm = new SaveManager(storage);
    const res = sm.load(5);
    expect(res.source).toBe('migrated-v1');
    expect(storage.getItem('mythic1')).not.toBeNull();
    expect(JSON.parse(storage.getItem('mythicEmpires.save.v2')!).resources.gold).toBe(9);
    // Lần sau đọc bản v2.
    expect(new SaveManager(storage).load().source).toBe('v2');
  });

  it('bản lưu hỏng được giữ lại và tạo vương quốc mới', () => {
    const storage = new FakeStorage();
    storage.setItem('mythicEmpires.save.v2', '{hỏng');
    const res = new SaveManager(storage).load(7);
    expect(res.source).toBe('recovered');
    expect([...storage.map.keys()].some((k) => k.includes('corrupt'))).toBe(true);
  });

  it('sửa trường sai kiểu thay vì bỏ cả bản lưu', () => {
    const raw = { ...createDefaultSave(0), resources: { gold: 'x', wood: 5 } };
    const fixed = sanitizeV2(raw)!;
    expect(fixed.resources.wood).toBe(5);
    expect(fixed.resources.gold).toBe(500);
  });
});

describe('công trình', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
    ctx.data.resources = { gold: 100_000, wood: 100_000, stone: 100_000, knowledge: 1000 };
  });

  it('không cho đặt chồng lên công trình khác hoặc ra ngoài lưới', () => {
    expect(ctx.buildings.canPlace('house', 27, 27).ok).toBe(false); // Nhà chính ở 27..32
    expect(ctx.buildings.canPlace('house', 58, 58).ok).toBe(false);
    expect(ctx.buildings.canPlace('house', 2, 2).ok).toBe(true);
  });

  it('xây mới mất thời gian, xong thì lên cấp 1', () => {
    const b = ctx.buildings.build('house', 2, 2)!;
    expect(b.level).toBe(0);
    expect(b.task?.kind).toBe('build');
    ctx.now.t += secondsFor('house', 1) * 1000;
    ctx.buildings.tick();
    expect(b.level).toBe(1);
    expect(b.task).toBeUndefined();
  });

  it('nâng cấp bị giới hạn bởi cấp Nhà chính', () => {
    const house = ctx.data.buildings.find((b) => b.type === 'house')!;
    expect(ctx.buildings.upgradeInfo(house).ok).toBe(false); // nhà dân cấp 1, Nhà chính cấp 1
    const th = ctx.data.buildings.find((b) => b.type === 'townhall')!;
    expect(ctx.buildings.startUpgrade(th.id).ok).toBe(true);
    ctx.now.t += 10_000_000;
    ctx.buildings.tick();
    expect(th.level).toBe(2);
    expect(ctx.buildings.upgradeInfo(house).ok).toBe(true);
  });

  it('tường đặt liên tiếp và bỏ qua ô đã có công trình', () => {
    const line = axisLine({ x: 0, y: 5 }, { x: 9, y: 5 });
    expect(ctx.buildings.buildWalls(line)).toBe(10);
    expect(ctx.buildings.buildWalls(line)).toBe(0);
    expect(ctx.buildings.isWallAt(4, 5)).toBe(true);
  });

  it('di chuyển chỉ thành công khi chỗ mới trống', () => {
    const house = ctx.data.buildings.find((b) => b.type === 'house')!;
    expect(ctx.buildings.move(house.id, 19, 19)).toBe(false);
    expect(ctx.buildings.move(house.id, 1, 1)).toBe(true);
    expect(ctx.buildings.ownerAt(2, 2)).toBe(house.id);
    expect(ctx.buildings.ownerAt(27, 22)).toBeNull();
  });

  it('sản xuất theo thời gian, không vượt sức chứa', () => {
    const mill = ctx.data.buildings.find((b) => b.type === 'sawmill')!;
    ctx.now.t = 3_600_000; // 1 giờ
    expect(ctx.buildings.pending(mill)).toBe(90);
    ctx.now.t = 100 * 3_600_000;
    expect(ctx.buildings.pending(mill)).toBe(180);
    const wood = ctx.resources.get('wood');
    expect(ctx.buildings.collect(mill.id)).toBe(180);
    expect(ctx.resources.get('wood')).toBe(wood + 180);
    expect(ctx.buildings.pending(mill)).toBe(0);
  });

  it('hoàn thành ngay tốn tri thức', () => {
    const b = ctx.buildings.build('house', 2, 2)!; // nông trại đã đạt giới hạn 1 ở Nhà chính cấp 1
    const k = ctx.resources.get('knowledge');
    const cost = ctx.buildings.speedUpCost(b);
    expect(ctx.buildings.finishNow(b.id).ok).toBe(true);
    expect(b.level).toBe(1);
    expect(ctx.resources.get('knowledge')).toBe(k - cost);
  });
});

describe('học tập và phần thưởng', () => {
  it('trả lời đúng cộng thưởng một lần, sai thì mất chuỗi', async () => {
    const ctx = setup();
    const player = new PlayerManager(ctx.data);
    const rewards = new RewardService(ctx.data, ctx.resources, player);
    const provider = new LocalQuizProvider();
    const learning = new LearningService(ctx.data, provider, rewards, ctx.buildings);

    const q = await learning.next();
    expect(q.choices).toHaveLength(4);
    expect(new Set(q.choices).size).toBe(4);
    // Tìm đáp án đúng bằng cách thử trên một bản sao provider: dùng dữ liệu nội bộ.
    const answer = (provider as unknown as { pending: Map<string, { answer: number }> }).pending.get(q.id)!.answer;
    const gold = ctx.resources.get('gold');
    const out = await learning.answer(q, answer);
    expect(out.result.correct).toBe(true);
    expect(ctx.resources.get('gold')).toBeGreaterThan(gold);
    expect(ctx.data.learning.streak).toBe(1);
    expect(rewards.grant(out.reward!).granted).toBe(false); // không nhận trùng

    const q2 = await learning.next();
    const right = (provider as unknown as { pending: Map<string, { answer: number }> }).pending.get(q2.id)!.answer;
    await learning.answer(q2, (right + 1) % 4);
    expect(ctx.data.learning.streak).toBe(0);
  });

  it('làm lại câu cũ vẫn tính chuỗi đúng nhưng mốc Nhà chính chỉ đếm câu khác nhau', async () => {
    const ctx = setup();
    const player = new PlayerManager(ctx.data);
    const rewards = new RewardService(ctx.data, ctx.resources, player);
    let n = 0;
    // Nguồn giả: luôn hỏi lại câu gốc "cau-1", đáp án đúng là 0.
    const provider = {
      id: 'fake',
      label: 'Giả',
      next: async () => ({ id: `q${n++}`, subject: 'x', topic: 'x', prompt: '?', choices: ['a', 'b', 'c', 'd'], difficulty: 1 as const, sourceId: 'cau-1' }),
      submit: async (_id: string, choice: number) => ({ correct: choice === 0, correctIndex: 0 }),
    };
    const learning = new LearningService(ctx.data, provider, rewards, ctx.buildings);
    for (let i = 0; i < 3; i++) await learning.answer(await learning.next(), 0);
    expect(ctx.data.learning.correct).toBe(3);
    expect(ctx.data.learning.correctIds).toEqual(['cau-1']);
    const req = ctx.buildings.checkRequirement({ kind: 'learningCorrect', count: 2 });
    expect(req.current).toBe(1);
    expect(req.met).toBe(false);
  });

  it('cấp người chơi tính theo XP', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(99)).toBe(1);
    expect(levelFromXp(100)).toBe(2);
    expect(levelFromXp(300)).toBe(3);
  });
});
