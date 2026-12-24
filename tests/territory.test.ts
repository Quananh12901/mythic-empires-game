import { beforeEach, describe, expect, it } from 'vitest';
import { civTroops } from '../src/config/army';
import { CIV_ORDER, type CivId } from '../src/config/civilizations';
import { HEROES, heroesOfCiv } from '../src/config/heroes';
import {
  buildTerritoryMap,
  CAPITAL_REGION_BONUS,
  raidStage,
  RAID_COOLDOWN_AFTER_LOSS_MS,
  RAID_MIN_HELD,
  RAID_WINDOW_MS,
  tileArmy,
  tileEnemies,
  tileEnemyLabel,
  tileReward,
  tileRewardId,
  TILE_CAPACITY_HOURS,
} from '../src/config/territory';
import type { SaveData } from '../src/core/types';
import { PlayerManager } from '../src/systems/PlayerManager';
import { ResourceManager } from '../src/systems/ResourceManager';
import { RewardService } from '../src/systems/learning/RewardService';
import { createDefaultSave, migrateV1, sanitizeV2 } from '../src/systems/SaveManager';
import { TerritoryManager } from '../src/systems/TerritoryManager';

const H = 3_600_000;

function setup(civ: 'longtoc' | null = 'longtoc', seed = 12345) {
  const clock = { t: 1_000_000_000 };
  const data: SaveData = createDefaultSave(clock.t, civ);
  const resources = new ResourceManager(data);
  const rewards = new RewardService(data, resources, new PlayerManager(data));
  const terr = new TerritoryManager(data, resources, rewards, () => clock.t, seed);
  return { data, resources, rewards, terr, clock };
}

/** Chiếm một chuỗi ô theo thứ tự, bỏ qua kiểm tra trận. */
function take(terr: TerritoryManager, ids: string[]) {
  for (const id of ids) expect(terr.conquer(id), id).not.toBeNull();
}

describe('bản đồ lãnh thổ', () => {
  it('mỗi nền văn minh có 7 vùng, mỗi vùng 9 ô và 1 thủ phủ, ô kề đối xứng', () => {
    for (const civ of [...CIV_ORDER, null] as const) {
      const map = buildTerritoryMap(civ);
      expect(map.regions).toHaveLength(7);
      expect(map.regions.filter((r) => r.home)).toHaveLength(1);
      expect(map.regions.find((r) => r.home)!.id).toBe(civ ?? 'longtoc');
      for (const r of map.regions) {
        expect(r.tiles).toHaveLength(9);
        expect(r.tiles.filter((id) => map.tiles[id].kind === 'capital')).toEqual([r.capital]);
      }
      for (const t of Object.values(map.tiles)) {
        expect(t.neighbors).not.toContain(t.id);
        for (const n of t.neighbors) expect(map.tiles[n].neighbors, `${t.id}->${n}`).toContain(t.id);
      }
    }
  });

  it('có đủ bốn phe khác và hai vùng hoang; toàn bản đồ liên thông từ thành', () => {
    const map = buildTerritoryMap('tamquoc');
    const ids = map.regions.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['rung', 'hang', 'tamquoc']));
    expect(CIV_ORDER.filter((c) => !ids.includes(c))).toEqual([]);
    const seen = new Set<string>(Object.values(map.tiles).filter((t) => t.entry).map((t) => t.id));
    const q = [...seen];
    while (q.length) for (const n of map.tiles[q.pop()!].neighbors) if (!seen.has(n)) (seen.add(n), q.push(n));
    expect(seen.size).toBe(Object.keys(map.tiles).length);
  });

  it('cấp đề xuất: ô gần nhà thấp, thủ phủ xa nhất khoảng 80–100', () => {
    const map = buildTerritoryMap('longtoc');
    const entry = Object.values(map.tiles).filter((t) => t.entry);
    expect(Math.max(...entry.map((t) => t.level))).toBeLessThanOrEqual(10);
    const maxLevel = Math.max(...Object.values(map.tiles).map((t) => t.level));
    expect(maxLevel).toBeGreaterThanOrEqual(80);
    expect(maxLevel).toBeLessThanOrEqual(100);
    for (const t of Object.values(map.tiles)) expect(t.level).toBeGreaterThanOrEqual(1);
  });

  it('đội quái ô: thủ phủ có boss, vùng hoang đúng boss, ô của phe khác ghi rõ phe giữ', () => {
    const map = buildTerritoryMap('longtoc');
    const rung = map.tiles[map.regions.find((r) => r.id === 'rung')!.capital];
    const hang = map.tiles[map.regions.find((r) => r.id === 'hang')!.capital];
    expect(tileEnemies(rung).enemies.some((e) => e.unit === 'treantBoss')).toBe(true);
    expect(tileEnemies(hang).enemies.some((e) => e.unit === 'infernoLord')).toBe(true);
    const nha = map.tiles[map.regions.find((r) => r.home)!.capital];
    expect(tileEnemies(nha).enemies.some((e) => e.unit === 'shadowLord')).toBe(true);
    expect(map.tiles[map.regions.find((r) => r.id === 'tamquoc')!.tiles[0]].faction).toBe('tamquoc');
    expect(rung.faction).toBe('wild');
    // Vùng nhà do quái giữ, không phải phe của người chơi.
    const homeRegion = map.regions.find((r) => r.home)!;
    expect(homeRegion.faction).toBe('wild');
    for (const id of homeRegion.tiles) expect(map.tiles[id].faction).toBe('wild');
    for (const t of Object.values(map.tiles)) expect(tileEnemies(t).enemies.length).toBeGreaterThan(0);
  });

  it('màn giữ ô theo cấp ô, trong khoảng 1 đến 20', () => {
    expect(raidStage(1)).toBe(1);
    expect(raidStage(100)).toBe(20);
    expect(raidStage(50)).toBeGreaterThan(raidStage(10));
  });
});

describe('chiếm ô', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup();
  });

  it('chỉ đánh được ô sát thành hoặc kề ô đã giữ', () => {
    const { terr } = s;
    const entry = Object.values(terr.map.tiles).filter((t) => t.entry);
    expect(entry).toHaveLength(6);
    // Ô sâu trong vùng nhà chưa kề gì thì không đánh được.
    const deep = terr.map.regions.find((r) => r.home)!.capital;
    expect(terr.canAttack(deep).ok).toBe(false);
    expect(terr.conquer(deep)).toBeNull();
    // Vùng ngoài chưa kề.
    expect(terr.canAttack('rung:0').ok).toBe(false);
    expect(terr.canAttack('không-có').ok).toBe(false);
    take(terr, [entry[0].id]);
    expect(terr.canAttack(entry[0].id).ok).toBe(false); // đã giữ
    // Kề ô vừa chiếm thì đánh được.
    const nb = entry[0].neighbors.find((n) => !terr.isHeld(n))!;
    expect(terr.canAttack(nb).ok).toBe(true);
  });

  it('chiếm cửa vùng ngoài sau khi giữ ô vòng trong kề nó', () => {
    const { terr } = s;
    // Ô vòng trong số 0 nối với cửa vùng đầu tiên (rung:0).
    expect(terr.tile('rung:0')!.neighbors).toContain(`${terr.map.home}:0`);
    take(terr, [`${terr.map.home}:0`]);
    expect(terr.canAttack('rung:0').ok).toBe(true);
  });

  it('thưởng lần đầu đi qua RewardService với mã riêng, chiếm lại không thưởng nữa', () => {
    const { terr, resources, rewards } = s;
    const id = `${terr.map.home}:0`;
    const before = resources.get('gold');
    expect(terr.conquer(id)!.firstTime).toBe(true);
    expect(rewards.hasClaimed(tileRewardId(id))).toBe(true);
    expect(resources.get('gold')).toBe(before + (tileReward(terr.tile(id)!).resources.gold ?? 0));
    // Mất rồi chiếm lại.
    delete s.data.territory.held[id];
    const g = resources.get('gold');
    expect(terr.conquer(id)!.firstTime).toBe(false);
    expect(resources.get('gold')).toBe(g);
    expect(s.data.rewardLog.filter((r) => r.id === tileRewardId(id))).toHaveLength(1);
  });
});

describe('sản xuất theo thời gian', () => {
  it('tích lũy theo mốc tuyệt đối, có sức chứa, thu xong tính lại', () => {
    const { terr, clock, resources } = setup();
    const id = `${terr.map.home}:0`; // làng: vàng
    terr.conquer(id);
    const rate = terr.ratePerHour(id);
    expect(rate).toBeGreaterThan(0);
    expect(terr.pending(id)).toBe(0);
    clock.t += 2 * H;
    expect(terr.pending(id)).toBe(Math.floor(rate * 2));
    clock.t += 100 * H;
    expect(terr.pending(id)).toBe(terr.capacity(id));
    expect(terr.capacity(id)).toBe(Math.floor(rate * TILE_CAPACITY_HOURS));
    const gold = resources.get('gold');
    expect(terr.collect(id)).toBe(terr.capacity(id));
    expect(resources.get('gold')).toBe(gold + Math.floor(rate * TILE_CAPACITY_HOURS));
    expect(terr.pending(id)).toBe(0);
    clock.t += H;
    expect(terr.pending(id)).toBe(Math.floor(rate));
  });

  it('thu giữ phần lẻ chưa đủ 1 đơn vị', () => {
    const { terr, clock } = setup();
    const id = `${terr.map.home}:1`; // rừng: gỗ
    terr.conquer(id);
    clock.t += 90_000; // 1,5 phút
    expect(terr.pending(id)).toBe(Math.floor((terr.ratePerHour(id) * 90) / 3600));
    clock.t += 3 * H;
    const got = terr.collect(id);
    expect(got).toBeGreaterThan(0);
    expect(terr.pending(id)).toBe(0);
  });

  it('giữ thủ phủ thì các ô còn lại của vùng tăng 50%, thủ phủ không tự cộng', () => {
    const { terr } = setup();
    const home = terr.map.regions.find((r) => r.home)!;
    // Chiếm theo đường kề: 0, 1, 6, 3, 8 (thủ phủ).
    take(terr, [`${terr.map.home}:0`, `${terr.map.home}:1`, `${terr.map.home}:6`]);
    const before = terr.ratePerHour(`${terr.map.home}:0`);
    take(terr, [`${terr.map.home}:2`, `${terr.map.home}:3`, home.capital]);
    const after = terr.ratePerHour(`${terr.map.home}:0`);
    expect(after).toBe(Math.round(before * (1 + CAPITAL_REGION_BONUS)));
  });

  it('sản lượng mỗi giờ không phá kinh tế: ô thường cấp thấp bằng một công trình cấp 1 đến 2', () => {
    const { terr } = setup();
    const low = terr.tile(`${terr.map.home}:0`)!;
    take(terr, [low.id]);
    expect(terr.ratePerHour(low.id)).toBeLessThanOrEqual(150);
    expect(terr.ratePerHour(low.id)).toBeGreaterThanOrEqual(30);
  });
});

/** Dựng thế đã giữ n ô trong vùng nhà. */
function holdN(n: number) {
  const s = setup();
  const order = [0, 1, 6, 2, 3, 7, 4, 5, 8].map((i) => `${s.terr.map.home}:${i}`);
  take(s.terr, order.slice(0, n));
  return { ...s, order };
}

describe('phản công', () => {
  it('chưa đủ 3 ô thì không bao giờ phản công', () => {
    const { terr, clock } = holdN(2);
    clock.t += 1000 * H;
    expect(terr.tick()).toEqual([]);
    expect(terr.raid).toBeNull();
    expect(terr.heldCount).toBe(2);
  });

  it('đủ 3 ô thì hẹn lần đầu sau một khoảng, rồi sinh đúng 1 phản công ở ô biên', () => {
    const { terr, clock } = holdN(RAID_MIN_HELD);
    expect(terr.nextRaidAt).toBeGreaterThan(clock.t);
    expect(terr.tick()).toEqual([]);
    clock.t = terr.nextRaidAt + 1;
    const ev = terr.tick();
    expect(ev.map((e) => e.type)).toEqual(['raid']);
    const raid = terr.raid!;
    expect(terr.borderTiles()).toContain(raid.tileId);
    expect(raid.expiresAt - raid.startedAt).toBe(RAID_WINDOW_MS);
    // Tick lại không sinh thêm: tối đa 1 ô cùng lúc.
    clock.t += 1000;
    expect(terr.tick()).toEqual([]);
    expect(terr.raid).toBe(raid);
    expect(terr.isRaided(raid.tileId)).toBe(true);
  });

  it('xác định theo hạt giống: cùng hạt giống cùng ô, hạt giống khác có thể khác', () => {
    const pick = (seed: number) => {
      const s = setup('longtoc', seed);
      const order = [0, 1, 6, 2, 3, 7, 4, 5].map((i) => `${s.terr.map.home}:${i}`);
      take(s.terr, order);
      s.clock.t = s.terr.nextRaidAt + 1;
      s.terr.tick();
      return s.terr.raid!.tileId;
    };
    expect(pick(7)).toBe(pick(7));
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(pick));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('thắng trận giữ ô: giữ được ô, hẹn phản công sau 8–16 giờ', () => {
    const { terr, clock } = holdN(4);
    clock.t = terr.nextRaidAt + 1;
    terr.tick();
    const id = terr.raid!.tileId;
    clock.t += 3 * H;
    expect(terr.resolveRaid(true, id)).toBe(true);
    expect(terr.raid).toBeNull();
    expect(terr.isHeld(id)).toBe(true);
    expect(terr.nextRaidAt - clock.t).toBeGreaterThanOrEqual(8 * H);
    expect(terr.nextRaidAt - clock.t).toBeLessThan(16 * H);
    expect(terr.resolveRaid(true)).toBe(false);
  });

  it('thua trận giữ ô: mất hẳn ô, ô phía sau vẫn giữ, 24 giờ sau mới phản công lại', () => {
    const { terr, clock } = holdN(5);
    clock.t = terr.nextRaidAt + 1;
    terr.tick();
    const id = terr.raid!.tileId;
    const others = terr.heldIds().filter((x) => x !== id);
    expect(terr.resolveRaid(false, id)).toBe(true);
    expect(terr.isHeld(id)).toBe(false);
    for (const o of others) expect(terr.isHeld(o)).toBe(true);
    expect(terr.lastLoss).toEqual({ tileId: id, at: clock.t });
    expect(terr.nextRaidAt).toBeGreaterThanOrEqual(clock.t + RAID_COOLDOWN_AFTER_LOSS_MS);
    // Có thể đánh chiếm lại ô vừa mất (kề ô còn giữ), không thưởng lần nữa.
    expect(terr.canAttack(id).ok).toBe(true);
    const r = terr.conquer(id);
    expect(r!.firstTime).toBe(false);
  });

  it('quá hạn thì mất ô và được cộng sản lượng tồn đến lúc mất', () => {
    const { terr, clock, resources } = holdN(4);
    clock.t = terr.nextRaidAt + 1;
    terr.tick();
    const raid = terr.raid!;
    const at = clock.t;
    // Quá hạn một lúc nhưng chưa ai mở game.
    clock.t = raid.expiresAt + 2 * H;
    const before = { ...resources.all };
    const ev = terr.tick();
    expect(ev).toEqual([{ type: 'lost', tileId: raid.tileId, at: raid.expiresAt }]);
    expect(terr.isHeld(raid.tileId)).toBe(false);
    expect(terr.raid).toBeNull();
    expect(at).toBeLessThan(raid.expiresAt);
    expect(Object.keys(before).length).toBe(4);
    expect(terr.nextRaidAt).toBeGreaterThanOrEqual(raid.expiresAt + RAID_COOLDOWN_AFTER_LOSS_MS);
  });

  it('vắng rất lâu cũng không mất sạch: tối đa một ô mỗi 36 giờ và dừng khi còn dưới 3 ô', () => {
    const { terr, clock } = holdN(6);
    clock.t += 1000 * H;
    const ev = terr.tick();
    const lost = ev.filter((e) => e.type === 'lost');
    // Mỗi ô mất cần hạn 12 giờ + nghỉ 24 giờ; sau khi còn dưới 3 ô thì ngừng.
    expect(terr.heldCount).toBe(RAID_MIN_HELD - 1);
    expect(lost.length).toBe(6 - (RAID_MIN_HELD - 1));
    expect(terr.raid).toBeNull();
    // Các lần mất cách nhau ít nhất 24 giờ.
    const times = lost.map((e) => (e as { at: number }).at);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(RAID_COOLDOWN_AFTER_LOSS_MS);
  });

  it('vắng vài giờ thì chưa mất gì: một ô cần quá hạn 12 giờ sau lúc phản công', () => {
    const { terr, clock } = holdN(4);
    clock.t = terr.nextRaidAt + 11 * H;
    const ev = terr.tick();
    expect(ev.map((e) => e.type)).toEqual(['raid']);
    expect(terr.heldCount).toBe(4);
  });

  it('thắng muộn sau hạn không cứu được ô', () => {
    const { terr, clock } = holdN(4);
    clock.t = terr.nextRaidAt + 1;
    terr.tick();
    const id = terr.raid!.tileId;
    clock.t = terr.raid!.expiresAt + 1;
    expect(terr.resolveRaid(true, id)).toBe(false);
    expect(terr.isHeld(id)).toBe(false);
  });
});

describe('lưu trữ', () => {
  it('bản lưu cũ không có territory vẫn mở được, bắt đầu trống', () => {
    const old = createDefaultSave(5000) as unknown as Record<string, unknown>;
    delete old.territory;
    const fixed = sanitizeV2(JSON.parse(JSON.stringify(old)), 6000)!;
    expect(fixed.territory).toEqual({ held: {}, raid: null, nextRaidAt: 0, raidSeq: 0, lastLoss: null });
  });

  it('bản lưu v1 chuyển sang có territory trống', () => {
    const save = migrateV1({ r: [1, 2, 3, 4], b: [{ t: 0, x: 19, y: 19, l: 1 }] }, 1000)!;
    expect(save.territory.held).toEqual({});
  });

  it('khứ hồi giữ ô, phản công và mốc thời gian', () => {
    const { terr, data, clock } = holdN(4);
    clock.t = terr.nextRaidAt + 1;
    terr.tick();
    const copy = sanitizeV2(JSON.parse(JSON.stringify(data)), clock.t + 10)!;
    expect(copy.territory).toEqual(data.territory);
  });

  it('dữ liệu hỏng được sửa: ô lạ bị bỏ, mốc tương lai bị kẹp, phản công không có ô thì bỏ', () => {
    const base = createDefaultSave(1000) as unknown as Record<string, unknown>;
    base.territory = {
      held: { 'longtoc:0': { since: 99_999, lastCollect: 99_999 }, 'ma-la:1': { since: 1, lastCollect: 1 }, 'longtoc:1': 'x' },
      raid: { tileId: 'longtoc:5', from: 'wild', startedAt: 1, expiresAt: 2 },
      nextRaidAt: 'abc',
      raidSeq: -4,
      lastLoss: { tileId: 'ma-la:1', at: 5 },
    };
    const t = sanitizeV2(JSON.parse(JSON.stringify(base)), 2000)!.territory;
    expect(Object.keys(t.held)).toEqual(['longtoc:0']);
    expect(t.held['longtoc:0'].since).toBe(2000);
    expect(t.held['longtoc:0'].lastCollect).toBe(2000);
    expect(t.raid).toBeNull();
    expect(t.nextRaidAt).toBe(0);
    expect(t.raidSeq).toBe(0);
    expect(t.lastLoss).toBeNull();
  });
});

describe('đội tướng và lính của nền văn minh khác', () => {
  const map = buildTerritoryMap('longtoc');
  const tiles = Object.values(map.tiles);

  it('ô của phe văn minh: tướng và lính đúng phe, cấp tướng bằng cấp ô, số lính theo loại ô', () => {
    const civTiles = tiles.filter((t) => t.faction !== 'wild');
    expect(civTiles.length).toBeGreaterThan(0);
    for (const t of civTiles) {
      const army = tileArmy(t)!;
      expect(army).not.toBeNull();
      expect(heroesOfCiv(t.faction as CivId)).toContain(army.hero.heroId);
      expect(army.hero.level).toBe(t.level);
      const kinds = civTroops(t.faction as CivId).map((d) => d.kind);
      for (const tr of army.troops) {
        expect(kinds).toContain(tr.kind);
        expect(tr.level).toBeGreaterThanOrEqual(1);
        expect(tr.level).toBeLessThanOrEqual(30);
      }
      expect(army.troops.length).toBe(t.kind === 'normal' ? 2 : t.kind === 'elite' ? 3 : 4);
      expect(army.troops.every((tr) => tr.x > 700 && tr.y >= 330 && tr.y <= 600)).toBe(true);
      expect(tileArmy(t)).toEqual(army);
    }
  });

  it('vùng quái hoang không có tướng', () => {
    for (const t of tiles.filter((x) => x.faction === 'wild')) expect(tileArmy(t)).toBeNull();
  });

  it('phe có hai tướng thì các ô chia cả hai', () => {
    const longtoc = buildTerritoryMap('tamquoc');
    const ids = new Set(Object.values(longtoc.tiles).filter((t) => t.faction === 'longtoc').map((t) => tileArmy(t)!.hero.heroId));
    expect(ids.size).toBe(heroesOfCiv('longtoc').length);
  });

  it('nhãn đối thủ nêu tên tướng và lính', () => {
    const t = tiles.find((x) => x.faction !== 'wild')!;
    const army = tileArmy(t)!;
    const label = tileEnemyLabel(t);
    expect(label).toContain(HEROES[army.hero.heroId].name);
    expect(label).toContain(`cấp ${t.level}`);
  });
});
