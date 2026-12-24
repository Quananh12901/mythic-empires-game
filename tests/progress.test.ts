import { beforeEach, describe, expect, it } from 'vitest';
import { AGES, ageLevel, ageOf } from '../src/config/ages';
import { ADVENTURE_MAX_STAGE, adventureRewardId } from '../src/config/campaign';
import { chestReward, countStars, sanitizeStars, stageParSeconds, STAR_HEALTH, STAR_SPEED, STAR_WIN } from '../src/config/campaignStars';
import type { CivId } from '../src/config/civilizations';
import { STARTER_STEPS } from '../src/config/guide';
import { JOURNEY, journeyPay, journeyRewardId, type JourneyProgress } from '../src/config/journey';
import { levelReward } from '../src/config/playerLevels';
import { TOWER_MAX_FLOOR } from '../src/config/tower';
import { WITS_STAGES } from '../src/config/wits';
import { bus } from '../src/core/EventBus';
import { GameContext, setGame } from '../src/core/GameContext';
import type { SaveData } from '../src/core/types';
import { ageState, claimAge, readyAges } from '../src/systems/ages';
import { chestState, claimChest, readyChests, recordStage, stageMask, totalStars } from '../src/systems/campaignStars';
import { claimJourney, currentGoal, journeyViews } from '../src/systems/journey';
import { xpForLevel } from '../src/systems/PlayerManager';
import { createDefaultSave, migrateV1, SaveManager, sanitizeV2 } from '../src/systems/SaveManager';
import { claimWits, witsBest, witsOpen } from '../src/systems/wits';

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

/** Mở game thật (GameContext) trên một bản lưu mới, bộ nhớ giả. */
function start(civ: CivId = 'tamquoc', edit?: (d: SaveData) => void): GameContext {
  const saves = new SaveManager(new FakeStorage(), { migrateLegacy: false });
  const data = createDefaultSave(Date.now(), civ);
  edit?.(data);
  saves.seed(data);
  const ctx = new GameContext(saves, saves.load());
  setGame(ctx);
  return ctx;
}

const hallTo = (ctx: GameContext, level: number) => {
  ctx.buildings.list().find((b) => b.type === 'townhall')!.level = level;
};

const win = (over: Partial<{ seconds: number; health: number }> = {}) => ({ won: true, seconds: 999, health: 0.1, ...over });

let ctx: GameContext;
beforeEach(() => {
  ctx = start();
});

describe('sao Vượt ải', () => {
  it('ba mốc đạt ở ba trận khác nhau vẫn cộng đủ ba sao', () => {
    expect(recordStage(1, win())).toEqual({ earned: STAR_WIN, fresh: STAR_WIN, mask: STAR_WIN });
    expect(recordStage(1, win({ health: 0.8 }))).toEqual({ earned: STAR_WIN | STAR_HEALTH, fresh: STAR_HEALTH, mask: 3 });
    expect(recordStage(1, win({ seconds: stageParSeconds(1) }))).toEqual({ earned: STAR_WIN | STAR_SPEED, fresh: STAR_SPEED, mask: 7 });
    expect(countStars(stageMask(1))).toBe(3);
    expect(totalStars()).toBe(3);
  });

  it('thua thì không có sao và không mất sao cũ', () => {
    recordStage(2, win({ health: 1 }));
    expect(recordStage(2, { won: false, seconds: 1, health: 1 })).toEqual({ earned: 0, fresh: 0, mask: 3 });
    expect(stageMask(2)).toBe(3);
  });

  it('ải đã qua từ bản lưu cũ có sẵn một sao và không báo là mới', () => {
    ctx.rewards.grant({ id: adventureRewardId(1), source: 'campaign', resources: {} });
    expect(stageMask(1)).toBe(STAR_WIN);
    expect(recordStage(1, win()).fresh).toBe(0);
  });

  it('rương mở khi đủ sao, trả đúng quà và chỉ một lần', () => {
    expect(claimChest(1, 5)).toBe(false);
    recordStage(1, win({ health: 1, seconds: 1 }));
    expect(chestState(1, 5)).toBe('locked');
    recordStage(2, win({ health: 1 }));
    expect([chestState(1, 5), chestState(1, 10), chestState(2, 5), readyChests()]).toEqual(['ready', 'locked', 'locked', 1]);
    const before = ctx.resources.get('gold');
    expect(claimChest(1, 5)).toBe(true);
    expect(ctx.resources.get('gold') - before).toBe(chestReward(1, 5).resources.gold);
    expect(claimChest(1, 5)).toBe(false);
    expect([chestState(1, 5), readyChests()]).toEqual(['claimed', 0]);
  });

  it('bản lưu giữ sao, bỏ rác, và bản cũ không có sao vẫn mở được', () => {
    const save = { ...createDefaultSave(0, 'tamquoc'), campaignStars: { 1: 7, 2: 99, 31: 7, 0: 1, x: 3, 4: 'a', 5: -1.5 } };
    expect(sanitizeV2(JSON.parse(JSON.stringify(save)), 0)!.campaignStars).toEqual({ 1: 7, 2: 3, 5: 6 });
    const { campaignStars: _gone, ...old } = createDefaultSave(0, 'tamquoc');
    expect(sanitizeV2(JSON.parse(JSON.stringify(old)), 0)!.campaignStars).toEqual({});
    expect(migrateV1({ r: [10, 20, 30, 4], b: [] }, 0)).not.toBeNull();
    for (const junk of [null, 5, 'x', [7, 7]]) expect(sanitizeStars(junk)).toEqual({});
  });
});

describe('kỷ nguyên', () => {
  it('đổi đúng ở các cấp tiến hóa của Nhà chính', () => {
    expect([1, 5, 6, 10, 11, 15, 16, 20, 21, 25].map((lv) => ageOf(lv).no)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    for (const a of AGES) expect(ageOf(ageLevel(a.no)).no).toBe(a.no);
  });

  it('quà mỗi kỷ nhận một lần, kỷ chưa tới thì khoá', () => {
    expect([ageState(1), ageState(2), readyAges()]).toEqual(['ready', 'locked', 1]);
    expect(claimAge(2)).toBe(false);
    const gold = ctx.resources.get('gold');
    expect(claimAge(1)).toBe(true);
    expect(ctx.resources.get('gold') - gold).toBe(AGES[0].reward.resources.gold);
    expect(claimAge(1)).toBe(false);
    hallTo(ctx, 16);
    expect(readyAges()).toBe(3);
    expect(claimAge(9)).toBe(false);
  });
});

describe('quà lên cấp người chơi', () => {
  it('nhảy hai cấp thì cộng quà của cả hai và chỉ một lần', () => {
    const seen: { from: number; level: number; gold?: number }[] = [];
    const off = bus.on('player:levelUp', (e) => seen.push({ from: e.from, level: e.level, gold: e.reward.gold }));
    const gold = ctx.resources.get('gold');
    const sum = levelReward(2).gold + levelReward(3).gold;
    ctx.player.addXp(xpForLevel(3));
    expect(ctx.player.level).toBe(3);
    expect(ctx.resources.get('gold') - gold).toBe(sum);
    expect(seen).toEqual([{ from: 1, level: 3, gold: sum }]);
    expect(ctx.rewards.hasClaimed('level:2') && ctx.rewards.hasClaimed('level:3')).toBe(true);
    ctx.data.player.xp = 0;
    ctx.player.addXp(xpForLevel(2));
    expect(ctx.resources.get('gold') - gold).toBe(sum);
    off();
  });
});

describe('tiến trình Trí Chiến', () => {
  it('thắng trận trước mới mở trận sau, thưởng lần đầu một lần', () => {
    expect([witsBest(), witsOpen(1), witsOpen(2), claimWits(2)]).toEqual([0, true, false, null]);
    expect(claimWits(1)).toBe(WITS_STAGES[0].reward);
    expect([claimWits(1), witsBest(), witsOpen(2), witsOpen(3)]).toEqual([null, 1, true, false]);
    for (let n = 2; n <= WITS_STAGES.length; n++) expect(claimWits(n)).not.toBeNull();
    expect([witsBest(), witsOpen(WITS_STAGES.length), witsOpen(WITS_STAGES.length + 1)]).toEqual([WITS_STAGES.length, true, false]);
  });
});

describe('Hành trình', () => {
  const maxed: JourneyProgress = {
    correct: 1000, houses: 5, townhallLevel: 25, bestHeroLevel: 100, bestStage: ADVENTURE_MAX_STAGE, heldTiles: 20,
    stars: ADVENTURE_MAX_STAGE * 3, tower: TOWER_MAX_FLOOR, wits: WITS_STAGES.length, hold: 15, defense: 0, villages: 25, siege: 0, heroes: 6, teamSlots: 3,
  };

  it('mã không trùng, chương tăng dần, các việc đầu là của bảng Hướng dẫn', () => {
    expect(new Set(JOURNEY.map((g) => g.id)).size).toBe(JOURNEY.length);
    expect(JOURNEY.slice(0, STARTER_STEPS.length).map((g) => g.id)).toEqual(STARTER_STEPS.map((s) => s.id));
    const chapters = JOURNEY.map((g) => g.chapter);
    expect([...chapters].sort((a, b) => a - b)).toEqual(chapters);
    expect(new Set(chapters)).toEqual(new Set(AGES.map((a) => a.no)));
  });

  it('mục tiêu nào cũng làm được, và mỗi chương kết bằng việc mở kỷ nguyên sau', () => {
    expect(JOURNEY.filter((g) => g.read(maxed) < g.need).map((g) => g.id)).toEqual([]);
    for (const a of AGES.slice(0, -1)) {
      const last = JOURNEY.filter((g) => g.chapter === a.no).at(-1)!;
      expect([last.target, last.need]).toEqual(['townhall', ageLevel(a.no + 1)]);
    }
  });

  it('ai từng phá pháo đài ở Công thành cũ vẫn nhận được quà của mục tiêu ấy', () => {
    const goal = JOURNEY.find((g) => g.id === 'siege-1')!;
    expect([goal.read({ ...maxed, villages: 0, siege: 1 }), goal.read({ ...maxed, villages: 3, siege: 0 })]).toEqual([goal.need, 3]);
  });

  it('mục tiêu Giữ làng đầu tiên tính cả màn đã qua ở Thủ thành cũ, các mục tiêu sau chỉ tính Giữ làng', () => {
    const [first, ...later] = JOURNEY.filter((g) => g.target === 'hold');
    expect(first.id).toBe('defense-1');
    expect([first.read({ ...maxed, hold: 0, defense: 4 }), first.read({ ...maxed, hold: 2, defense: 0 })]).toEqual([4, 2]);
    for (const g of later) expect(g.read({ ...maxed, hold: 0, defense: 15 })).toBe(0);
  });

  it('thắng làng địch đầu tiên và qua màn Giữ làng đầu tiên thì mục tiêu xong ngay', () => {
    hallTo(ctx, 6);
    const now = (id: string) => journeyViews().find((v) => v.goal.id === id)!.state;
    expect([now('raid-1'), now('defense-1')]).toEqual(['open', 'open']);
    ctx.assault.finish(1, { stars: 1, loot: { gold: 0, wood: 0, stone: 0 }, lootShare: 0 });
    ctx.assault.held(1);
    expect([now('raid-1'), now('defense-1')]).toEqual(['ready', 'ready']);
  });

  it('chữ trong bảng không lọt giá trị hỏng', () => {
    expect(JSON.stringify(JOURNEY)).not.toMatch(/undefined|NaN|null|—/);
  });

  it('vương quốc mới: việc đầu là trả lời một câu, chưa có quà nào', () => {
    expect(currentGoal()).toMatchObject({ goal: { id: 'learn' }, state: 'open', now: 0 });
    expect(claimJourney().count).toBe(0);
    expect(journeyViews().filter((v) => v.state === 'later')).toHaveLength(JOURNEY.filter((g) => g.chapter > 1).length);
  });

  it('làm xong thì nhận quà đúng một lần rồi sang việc kế', () => {
    ctx.data.learning.correct = 1;
    expect(currentGoal()).toMatchObject({ goal: { id: 'learn' }, state: 'ready' });
    const gold = ctx.resources.get('gold');
    const haul = claimJourney(JOURNEY[0]);
    expect(haul).toEqual({ count: 1, resources: journeyPay(1, 'fight').resources, heroXp: journeyPay(1, 'fight').heroXp });
    expect(ctx.resources.get('gold') - gold).toBe(haul.resources.gold);
    expect(claimJourney(JOURNEY[0]).count).toBe(0);
    expect(ctx.rewards.hasClaimed(journeyRewardId('learn'))).toBe(true);
    expect(currentGoal()!.goal.id).toBe('house');
  });

  it('việc của kỷ sau đã đủ tiến độ vẫn phải chờ tới kỷ đó', () => {
    ctx.data.learning.correct = 60;
    const view = () => journeyViews().find((v) => v.goal.id === 'learn-50')!;
    expect(view()).toMatchObject({ state: 'later', now: 50 });
    expect(claimJourney(view().goal).count).toBe(0);
    hallTo(ctx, 6);
    expect(view().state).toBe('ready');
  });

  it('bản lưu đã đi xa: nhận tất cả một lần, tổng khớp với số cộng vào kho', () => {
    hallTo(ctx, 11);
    ctx.data.learning.correct = 130;
    const ready = journeyViews().filter((v) => v.state === 'ready');
    expect(ready.map((v) => v.goal.id)).toEqual(['learn', 'townhall', 'learn-10', 'age-2', 'learn-50', 'age-3', 'learn-120']);
    const before = { ...ctx.resources.all };
    const haul = claimJourney();
    expect(haul.count).toBe(ready.length);
    for (const t of ['gold', 'wood', 'stone', 'knowledge'] as const) expect(ctx.resources.get(t) - before[t]).toBe(haul.resources[t] ?? 0);
    expect(journeyViews().some((v) => v.state === 'ready')).toBe(false);
  });
});
