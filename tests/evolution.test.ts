import { describe, expect, it } from 'vitest';
import {
  BUILDING_LIST,
  buildingImageUrl,
  costFor,
  getDef,
  requirementsFor,
  SCAFFOLD_STAGES,
  scaffoldFor,
  secondsFor,
  statsFor,
  textureFor,
} from '../src/config/buildings';
import { DEV_SAVE_KEY, SAVE_KEY } from '../src/config/constants';
import { isEvolutionLevel, LEVELS_PER_TIER, MAX_LEVEL, tierOf, tierRange } from '../src/config/evolution';
import spriteMeta from '../src/config/spriteMeta.json';
import { bus } from '../src/core/EventBus';
import type { SaveData } from '../src/core/types';
import { BuildingManager } from '../src/systems/BuildingManager';
import { xpForLevel } from '../src/systems/PlayerManager';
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

const rich = { gold: 1e9, wood: 1e9, stone: 1e9, knowledge: 1e9 };

describe('bậc tiến hóa', () => {
  it('mỗi 5 cấp là một bậc, ranh giới đúng ở 5→6, 10→11, 15→16, 20→21', () => {
    const expected: [number, number][] = [
      [1, 1], [5, 1], [6, 2], [10, 2], [11, 3], [15, 3], [16, 4], [20, 4], [21, 5], [25, 5],
    ];
    for (const [level, tier] of expected) expect(tierOf(level), `cấp ${level}`).toBe(tier);
    expect(LEVELS_PER_TIER).toBe(5);
    expect(MAX_LEVEL).toBe(25);
  });

  it('chỉ cấp đầu của mỗi bậc là cấp tiến hóa', () => {
    const evo = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).filter(isEvolutionLevel);
    expect(evo).toEqual([6, 11, 16, 21]);
  });

  it('khoảng cấp của bậc nối tiếp, không trùng', () => {
    expect(tierRange(1)).toEqual({ from: 1, to: 5 });
    expect(tierRange(5)).toEqual({ from: 21, to: 25 });
    // Thiết kế mở rộng lên 50 cấp: bậc X là 46-50.
    expect(tierRange(10)).toEqual({ from: 46, to: 50 });
  });
});

describe('tranh theo bậc', () => {
  it('Nhà chính đổi tranh đúng ở cấp đầu mỗi bậc', () => {
    expect(textureFor('townhall', 1)).toBe('townhall_t1');
    expect(textureFor('townhall', 5)).toBe('townhall_t1');
    expect(textureFor('townhall', 6)).toBe('townhall_t2');
    expect(textureFor('townhall', 10)).toBe('townhall_t2');
    expect(textureFor('townhall', 11)).toBe('townhall_t3');
    expect(textureFor('townhall', 16)).toBe('townhall_t4');
    expect(textureFor('townhall', 25)).toBe('townhall_t5');
  });

  it('bậc chưa có tranh dùng tranh bậc gần nhất phía dưới', () => {
    expect(textureFor('townhall', 40)).toBe('townhall_t5');
    expect(textureFor('house', 40)).toBe('house_t5');
    expect(textureFor('wall', 25)).toBe('wall');
  });

  it('mọi công trình trừ tường có đủ 5 bậc tranh', () => {
    for (const def of BUILDING_LIST) {
      if (def.id === 'wall') continue;
      expect(def.tiers, def.id).toHaveLength(5);
      expect(textureFor(def.id, 1)).toBe(`${def.texture}_t1`);
      expect(textureFor(def.id, 21)).toBe(`${def.texture}_t5`);
    }
  });

  it('mọi tranh bậc và giàn giáo có tệp ảnh thật', () => {
    const keys = [...BUILDING_LIST.flatMap((d) => d.tiers ?? []), ...SCAFFOLD_STAGES];
    // Danh sách tệp có thật trong public/assets/buildings (Vite liệt kê lúc chạy kiểm thử).
    const files = new Set(Object.keys(import.meta.glob('../public/assets/buildings/*')).map((f) => f.replace('../public/', '')));
    for (const key of keys) expect(files.has(buildingImageUrl(key)), key).toBe(true);
  });

  it('giàn giáo lớn dần theo tiến độ xây', () => {
    expect(scaffoldFor(0)).toBe('scaffold_t1');
    expect(scaffoldFor(0.19)).toBe('scaffold_t1');
    expect(scaffoldFor(0.2)).toBe('scaffold_t2');
    expect(scaffoldFor(0.99)).toBe('scaffold_t5');
    expect(scaffoldFor(1.5)).toBe('scaffold_t5');
    expect(scaffoldFor(-1)).toBe('scaffold_t1');
  });

  it('mọi tranh bậc đều có điểm neo và bề rộng nền', () => {
    const meta = spriteMeta as Record<string, { baseWidth: number; anchorY: number }>;
    for (const def of BUILDING_LIST) {
      for (const key of def.tiers ?? []) {
        expect(meta[key], key).toBeDefined();
        expect(meta[key].baseWidth).toBeGreaterThan(100);
      }
    }
  });
});

describe('đường tăng chi phí và chỉ số', () => {
  it('chi phí và thời gian tăng dần qua 25 cấp, mỗi lần tiến hóa nhảy vọt', () => {
    for (const def of BUILDING_LIST) {
      let prevSum = -1;
      let prevSec = -1;
      for (let l = 1; l <= def.maxLevel; l++) {
        const c = costFor(def.id, l);
        const sum = c.gold + c.wood + c.stone;
        expect(sum, `${def.id} cấp ${l}`).toBeGreaterThan(prevSum);
        const sec = secondsFor(def.id, l);
        expect(sec, `${def.id} cấp ${l}`).toBeGreaterThanOrEqual(prevSec);
        prevSum = sum;
        prevSec = sec;
      }
      if (def.baseCost.knowledge > 0) expect(costFor(def.id, 25).knowledge).toBeGreaterThan(costFor(def.id, 1).knowledge);
    }
    const g = (l: number) => costFor('townhall', l).gold;
    expect(g(6) / g(5)).toBeGreaterThan(g(5) / g(4));
  });

  it('cấp 1 giữ đúng chi phí gốc', () => {
    expect(costFor('house', 1)).toEqual(getDef('house').baseCost);
  });

  it('mỗi cấp tăng ít nhất một chỉ số, không chỉ số nào giảm', () => {
    for (const def of BUILDING_LIST) {
      for (let l = 1; l < def.maxLevel; l++) {
        const a = statsFor(def.id, l);
        const b = new Map(statsFor(def.id, l + 1).map((s) => [s.key, s.value]));
        let grew = false;
        for (const s of a) {
          const next = b.get(s.key)!;
          expect(next, `${def.id} ${s.key} cấp ${l}`).toBeGreaterThanOrEqual(s.value);
          if (next > s.value) grew = true;
        }
        expect(grew, `${def.id} cấp ${l}→${l + 1}`).toBe(true);
      }
    }
  });
});

describe('điều kiện tiến hóa', () => {
  it('công trình khác cần Nhà chính đủ cấp; Nhà chính cần cấp người chơi và câu đúng khi lên bậc', () => {
    expect(requirementsFor('house', 7)).toEqual([{ kind: 'building', type: 'townhall', level: 7 }]);
    expect(requirementsFor('townhall', 5)).toEqual([]);
    expect(requirementsFor('townhall', 6).map((r) => r.kind)).toEqual(['playerLevel', 'learningCorrect']);
    expect(requirementsFor('townhall', 7)).toEqual([]);
  });

  it('chặn tiến hóa đến khi đạt điều kiện, rồi báo building:evolved đúng một lần', () => {
    const ctx = setup();
    ctx.resources.add(rich);
    const th = ctx.buildings.list().find((b) => b.type === 'townhall')!;
    th.level = 5;
    let info = ctx.buildings.upgradeInfo(th);
    expect(info.evolves).toBe(true);
    expect(info.ok).toBe(false);
    expect(info.requirements.filter((r) => !r.met)).toHaveLength(2);

    ctx.data.player.xp = xpForLevel(2);
    ctx.data.learning.correct = 10;
    ctx.data.learning.correctIds = Array.from({ length: 10 }, (_, i) => `q${i}`);
    info = ctx.buildings.upgradeInfo(th);
    expect(info.ok).toBe(true);

    const events: number[] = [];
    const off = bus.on('building:evolved', (e) => events.push(e.toTier));
    expect(ctx.buildings.startUpgrade(th.id).ok).toBe(true);
    expect(th.level).toBe(5); // còn đang thi công
    ctx.now.t = th.task!.end;
    ctx.buildings.tick();
    off();
    expect(th.level).toBe(6);
    expect(events).toEqual([2]);
  });

  it('nâng cấp trong cùng bậc không báo tiến hóa', () => {
    const ctx = setup();
    ctx.resources.add(rich);
    const th = ctx.buildings.list().find((b) => b.type === 'townhall')!;
    th.level = 6;
    const events: number[] = [];
    const off = bus.on('building:evolved', (e) => events.push(e.toTier));
    ctx.buildings.startUpgrade(th.id);
    ctx.now.t = th.task!.end;
    ctx.buildings.tick();
    off();
    expect(th.level).toBe(7);
    expect(events).toEqual([]);
  });

  it('tường lên bậc ngay lập tức cũng báo tiến hóa', () => {
    const ctx = setup();
    ctx.resources.add(rich);
    ctx.buildings.list().find((b) => b.type === 'townhall')!.level = 10;
    const w = ctx.buildings.build('wall', 1, 1)!;
    w.level = 5;
    // Tường cấp 2 trở lên có thời gian, nên hoàn tất qua tick.
    const events: number[] = [];
    const off = bus.on('building:evolved', (e) => events.push(e.toTier));
    expect(ctx.buildings.startUpgrade(w.id).ok).toBe(true);
    ctx.now.t = w.task?.end ?? ctx.now.t;
    ctx.buildings.tick();
    off();
    expect(w.level).toBe(6);
    expect(events).toEqual([2]);
  });

  it('không nâng quá cấp tối đa', () => {
    const ctx = setup();
    ctx.resources.add(rich);
    const th = ctx.buildings.list().find((b) => b.type === 'townhall')!;
    th.level = MAX_LEVEL;
    const info = ctx.buildings.upgradeInfo(th);
    expect(info.maxed).toBe(true);
    expect(info.ok).toBe(false);
  });
});

describe('giữ dữ liệu người chơi', () => {
  it('bản lưu v2 cũ (cấp 1-5) đọc lại giữ nguyên toàn bộ', () => {
    const old = createDefaultSave(1000);
    old.buildings[0].level = 5;
    old.buildings[1].level = 3;
    old.resources.gold = 4321;
    old.player = { name: 'An', xp: 777 };
    old.learning = { ...old.learning, answered: 40, correct: 31, streak: 2, bestStreak: 9 };
    const back = sanitizeV2(JSON.parse(JSON.stringify(old)), 2000)!;
    expect(back.buildings).toEqual(old.buildings);
    expect(back.resources).toEqual(old.resources);
    expect(back.player).toEqual(old.player);
    expect(back.learning).toEqual(old.learning);
  });

  it('bản v1 cấp 5 vẫn là cấp 5 (bậc I)', () => {
    const data = migrateV1({ r: [1, 2, 3, 4], b: [{ t: 0, x: 19, y: 19, l: 5 }] }, 0)!;
    expect(data.buildings[0].level).toBe(5);
    expect(tierOf(data.buildings[0].level)).toBe(1);
  });
});

describe('chế độ nhà phát triển', () => {
  it('chép bản chơi thật làm điểm bắt đầu nhưng chỉ ghi vào khoá riêng', () => {
    const storage = new FakeStorage();
    const real = createDefaultSave(5);
    real.resources.gold = 999;
    storage.setItem(SAVE_KEY, JSON.stringify(real));
    const before = storage.getItem(SAVE_KEY);

    const dev = new SaveManager(storage, { key: DEV_SAVE_KEY, seedFrom: SAVE_KEY, migrateLegacy: false });
    const loaded = dev.load(10);
    expect(loaded.data.resources.gold).toBe(999);
    const ctx = setup(loaded.data);
    const th = ctx.buildings.list().find((b) => b.type === 'townhall')!;
    const goldBefore = ctx.resources.get('gold');
    ctx.buildings.devSetLevel(th.id, 17);
    ctx.resources.add({ gold: 50_000 });
    dev.saveNow();

    expect(th.level).toBe(17);
    expect(goldBefore).toBe(999); // devSetLevel không trừ tài nguyên
    expect(storage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(storage.getItem(DEV_SAVE_KEY)!).buildings.find((b: { type: string }) => b.type === 'townhall').level).toBe(17);
  });

  it('không đọc dữ liệu bản v1 trong chế độ nhà phát triển', () => {
    const storage = new FakeStorage();
    storage.setItem('mythic1', JSON.stringify({ r: [5, 5, 5, 5], b: [{ t: 0, x: 19, y: 19, l: 4 }] }));
    const dev = new SaveManager(storage, { key: DEV_SAVE_KEY, seedFrom: SAVE_KEY, migrateLegacy: false });
    const loaded = dev.load(0);
    expect(loaded.source).toBe('new');
    expect(storage.getItem('mythic1')).not.toBeNull();
  });

  it('đặt cấp thẳng qua ranh giới bậc không trừ tài nguyên', () => {
    const ctx = setup();
    const res = { ...ctx.resources.all };
    const house = ctx.buildings.list().find((b) => b.type === 'house')!;
    ctx.buildings.devSetLevel(house.id, 11);
    expect(house.level).toBe(11);
    expect(textureFor('house', house.level)).toBe('house_t3');
    expect(ctx.resources.all).toEqual(res);
    ctx.buildings.devSetLevel(house.id, 99);
    expect(house.level).toBe(MAX_LEVEL);
  });
});
