import {
  ASSAULT,
  fitArmy,
  lootLeft,
  raidHeroXp,
  starReward,
  starRewardId,
  suggestArmy,
  VILLAGE_COUNT,
  villageLoot,
  type RaidArmy,
  type RaidLoot,
} from '../config/assault';
import { troopDef } from '../config/army';
import { defenseReward } from '../config/defense';
import { holdRewardId } from '../config/hold';
import { tideLoot, tideReward, tideRewardId } from '../config/tide';
import { bus } from '../core/EventBus';
import { RESOURCE_TYPES, type AssaultSave, type Resources, type SaveData } from '../core/types';
import type { HeroManager } from '../heroes/HeroManager';
import { guardSaveOf, type GuardLayout } from './garrison';
import type { RewardService } from './learning/RewardService';
import type { BuildingManager } from './BuildingManager';
import * as own from './ownVillage';
import type { ResourceManager } from './ResourceManager';
import type { VillagePlan } from './villageGen';

/** Những gì một trận đánh làng mang về. */
export interface RaidPayout {
  /** Của cải cướp được, tính cả trận thua. */
  loot: RaidLoot;
  /** Các sao vừa đạt lần đầu (1..3) và phần thưởng của chúng. */
  newStars: number[];
  bonus: Partial<Resources>;
  xp: number;
  heroXp: number;
}

/** Thưởng của một trận giữ được làng. */
export interface HoldPayout {
  /** Lần đầu qua màn này. */
  first: boolean;
  resources: Partial<Resources>;
  xp: number;
  heroXp: number;
}

/** Thưởng của một trận Thú triều. */
export interface TidePayout {
  /** Số đợt quét sạch lần đầu trong trận này. */
  fresh: number;
  /** Của nhặt được cộng với thưởng của các đợt mới. */
  resources: Partial<Resources>;
  xp: number;
  heroXp: number;
}

/** Tiến độ Đánh làng, Giữ làng và Thú triều: sao, của cải còn lại, đội quân mang theo, màn đã giữ, kỷ lục. Đọc và ghi `data.army.assault`, không có logic trận đấu. */
export class AssaultManager {
  constructor(
    private data: SaveData,
    private resources: Pick<ResourceManager, 'add'>,
    private buildings: Pick<BuildingManager, 'list'>,
    private heroes: Pick<HeroManager, 'addXp' | 'activeTeam'>,
    private rewards: Pick<RewardService, 'grant'>,
  ) {}

  private get save(): AssaultSave {
    return (this.data.army.assault ??= { stars: {}, taken: {}, army: {} });
  }

  /** Số sao cao nhất từng đạt ở làng số `no`. */
  stars(no: number): number {
    return this.save.stars[no] ?? 0;
  }

  get totalStars(): number {
    return Object.values(this.save.stars).reduce((s, n) => s + n, 0);
  }

  /** Số làng đã có ít nhất một sao. */
  get beaten(): number {
    return Object.values(this.save.stars).filter((n) => n > 0).length;
  }

  /** Làng xa nhất được đánh: phải có ít nhất một sao ở mọi làng trước đó. */
  get maxPlayable(): number {
    let no = 1;
    while (no < VILLAGE_COUNT && this.stars(no) > 0) no++;
    return no;
  }

  /** Phần của cải còn lại ở làng (0..1). */
  left(no: number): number {
    return lootLeft(this.save.taken[no] ?? 0);
  }

  /** Của cải lấy được nếu phá sạch làng lúc này. */
  loot(no: number): RaidLoot {
    const full = villageLoot(no);
    const k = this.left(no);
    return { gold: Math.round(full.gold * k), wood: Math.round(full.wood * k), stone: Math.round(full.stone * k) };
  }

  /** Chỗ quân mang đi đánh. */
  get space(): number {
    return own.villageSpace(this.homePlan().buildings);
  }

  /** Loại lính dùng được lúc này: quân công thành đã mở, lính phe mình và lính của các tướng trong đội hình. */
  get roster(): number[] {
    return own.rosterOf(this.village());
  }

  /** Người chơi đã tự xếp quân hay đang dùng đội xếp sẵn. */
  get custom(): boolean {
    return Object.keys(this.save.army).length > 0;
  }

  /** Đội quân sẽ mang ra trận, đã bỏ loại lính không còn dùng được và phần vượt chỗ quân. */
  army(kinds: readonly number[] = this.roster): RaidArmy {
    const mine = fitArmy(Object.fromEntries(kinds.map((k) => [k, this.save.army[troopDef(k).id] ?? 0])), kinds, this.space);
    return Object.keys(mine).length ? mine : suggestArmy(kinds, this.space);
  }

  /** Nhớ đội quân tự xếp; đưa `null` để quay về đội xếp sẵn. */
  setArmy(army: RaidArmy | null): void {
    this.save.army = Object.fromEntries(
      Object.entries(army ?? {})
        .filter(([, n]) => n > 0)
        .map(([k, n]) => [troopDef(Number(k)).id, Math.min(ASSAULT.maxSpace, Math.floor(n))]),
    );
    bus.emit('army:changed', { id: 'assault' });
  }

  // ------------------------------------------------------------ quân giữ làng của người chơi

  /** Làng của người chơi dưới dạng một làng để đánh: những công trình đã xây xong, đúng chỗ, đúng cấp. */
  homePlan(): VillagePlan {
    const buildings = this.buildings
      .list()
      .filter((b) => b.level > 0)
      .map(({ type, x, y, level }) => ({ type, x, y, level }));
    return { civ: this.data.civ, name: this.data.player.name, level: Math.max(1, own.hallLevel(buildings)), buildings };
  }

  private village(plan: VillagePlan = this.homePlan()): own.OwnVillage {
    return { civ: this.data.civ, buildings: plan.buildings, team: this.heroes.activeTeam(), guard: this.save.guard };
  }

  /** Chỗ quân giữ làng. */
  get guardSpace(): number {
    return own.guardSpace(this.homePlan().buildings);
  }

  /** Loại lính xếp giữ làng được. */
  get guardKinds(): number[] {
    return own.guardKinds(this.village());
  }

  /** Người chơi đã tự xếp quân giữ làng hay đang dùng cách xếp sẵn. */
  get customGuard(): boolean {
    return !!this.save.guard;
  }

  /** Cách xếp sẵn theo ngôi làng hiện tại. */
  presetGuard(plan: VillagePlan = this.homePlan()): GuardLayout {
    return own.presetGuard(this.village(plan));
  }

  /** Ai đang đứng gác ở đâu. */
  guard(plan: VillagePlan = this.homePlan()): GuardLayout {
    return own.guardOf(this.village(plan));
  }

  /** Nhớ bố trí tự xếp; đưa `null` để quay về cách xếp sẵn. */
  setGuard(layout: GuardLayout | null): void {
    if (layout) this.save.guard = guardSaveOf(layout);
    else delete this.save.guard;
    bus.emit('army:changed', { id: 'assault' });
  }

  // ------------------------------------------------------------ Giữ làng

  /** Màn Giữ làng cao nhất đã qua. */
  get bestHold(): number {
    return this.save.hold ?? 0;
  }

  /** Màn Giữ làng xa nhất được chơi. */
  get maxHold(): number {
    return this.bestHold + 1;
  }

  /** Khép sổ một trận giữ được làng: lần đầu qua màn thì nhận thưởng màn, giữ lại thì chỉ có kinh nghiệm tướng. */
  held(stage: number): HoldPayout {
    if (stage === this.maxHold) {
      this.save.hold = stage;
      const { resources, xp, heroXp } = defenseReward(stage);
      const first = this.rewards.grant({ id: holdRewardId(stage), source: 'hold', resources, xp, heroXp }).granted;
      bus.emit('army:changed', { id: 'hold' });
      if (first) return { first, resources, xp, heroXp };
    }
    const heroXp = raidHeroXp(stage, 2);
    this.heroes.addXp(heroXp);
    return { first: false, resources: {}, xp: 0, heroXp };
  }

  // ------------------------------------------------------------ Thú triều

  /** Số đợt nhiều nhất đã quét sạch trong một trận. */
  get bestTide(): number {
    return this.save.tide ?? 0;
  }

  /**
   * Khép sổ một trận Thú triều mở đầu từ đợt `from`: trận nào cũng có của nhặt được ở những đợt đã đánh, mỗi đợt quét sạch lần
   * đầu có thêm thưởng riêng.
   */
  endTide(cleared: number, from = 1): TidePayout {
    const had = this.bestTide;
    const swept = Math.max(0, cleared - from + 1);
    const { heroXp, ...loot } = tideLoot(swept);
    const out: TidePayout = { fresh: swept ? Math.max(0, cleared - had) : 0, resources: { ...loot }, xp: 0, heroXp };
    if (!swept) return out;
    this.resources.add(loot);
    this.heroes.addXp(heroXp);
    if (!out.fresh) return out;
    this.save.tide = cleared;
    for (let n = had + 1; n <= cleared; n++) {
      const w = tideReward(n);
      if (!this.rewards.grant({ id: tideRewardId(n), source: 'tide', ...w }).granted) continue;
      for (const t of RESOURCE_TYPES) if (w.resources[t]) out.resources[t] = (out.resources[t] ?? 0) + w.resources[t]!;
      out.xp += w.xp;
      out.heroXp += w.heroXp;
    }
    bus.emit('army:changed', { id: 'tide' });
    return out;
  }

  /** Khép sổ một trận: cộng của cải, thưởng sao mới, kinh nghiệm tướng. */
  finish(no: number, r: { stars: number; loot: RaidLoot; lootShare: number }): RaidPayout {
    const s = this.save;
    const had = this.stars(no);
    const out: RaidPayout = { loot: r.loot, newStars: [], bonus: {}, xp: 0, heroXp: raidHeroXp(no, r.stars) };
    this.resources.add({ ...r.loot });
    if (out.heroXp) this.heroes.addXp(out.heroXp);
    const taken = s.taken[no] ?? 0;
    if (r.lootShare > 0) s.taken[no] = Math.min(1, taken + (1 - taken) * r.lootShare);
    for (let star = had + 1; star <= r.stars; star++) {
      const w = starReward(no, star);
      if (!this.rewards.grant({ id: starRewardId(no, star), source: 'assault', resources: w.resources, xp: w.xp, heroXp: w.heroXp }).granted) continue;
      out.newStars.push(star);
      for (const t of RESOURCE_TYPES) if (w.resources[t]) out.bonus[t] = (out.bonus[t] ?? 0) + w.resources[t]!;
      out.xp += w.xp;
      out.heroXp += w.heroXp;
    }
    if (r.stars > had) s.stars[no] = r.stars;
    bus.emit('army:changed', { id: 'assault' });
    return out;
  }
}
