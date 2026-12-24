import {
  armySpace,
  ASSAULT,
  canGuard,
  fitArmy,
  homeGuardSpace,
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
import { civTroops, troopDef } from '../config/army';
import type { CivId } from '../config/civilizations';
import { HEROES } from '../config/heroes';
import { SIEGE_TROOP_DEFS, siegeTroopDef } from '../config/siegeTroops';
import { bus } from '../core/EventBus';
import { RESOURCE_TYPES, type AssaultSave, type Resources, type SaveData } from '../core/types';
import type { HeroManager } from '../heroes/HeroManager';
import { arrangeGuard, fitLayout, guardSaveOf, layoutOf, suggestGuard, type GuardLayout } from './garrison';
import type { RewardService } from './learning/RewardService';
import type { BuildingManager } from './BuildingManager';
import type { ResourceManager } from './ResourceManager';
import type { TroopManager } from './TroopManager';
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

/** Tiến độ Đánh làng: sao, của cải còn lại, đội quân mang theo. Đọc và ghi `data.army.assault`, không có logic trận đấu. */
export class AssaultManager {
  constructor(
    private data: SaveData,
    private resources: Pick<ResourceManager, 'add'>,
    private buildings: Pick<BuildingManager, 'list'>,
    private troops: Pick<TroopManager, 'unlocked'>,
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

  /** Chỗ quân: phần có sẵn cộng các Doanh trại đã xây xong. */
  get space(): number {
    return armySpace(this.buildings.list().filter((b) => b.type === 'barracks').map((b) => b.level));
  }

  /** Loại lính mang theo được: quân công thành đã mở, rồi tới lính của các phe trong đội tướng. */
  kinds(civs: Iterable<CivId>): number[] {
    return [...SIEGE_TROOP_DEFS.filter((d) => this.troops.unlocked(d.kind)), ...[...new Set(civs)].flatMap(civTroops)].map((d) => d.kind);
  }

  /** Loại lính dùng được lúc này: quân công thành đã mở, lính phe mình và lính của các tướng trong đội hình. */
  get roster(): number[] {
    const civs = this.heroes.activeTeam().map((id) => HEROES[id].civ);
    return this.kinds(this.data.civ ? [this.data.civ, ...civs] : civs);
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
    return { civ: this.data.civ, name: this.data.player.name, level: Math.max(1, ...buildings.filter((b) => b.type === 'townhall').map((b) => b.level)), buildings };
  }

  /** Chỗ quân giữ làng, tăng theo Doanh trại. */
  get guardSpace(): number {
    return homeGuardSpace(this.space);
  }

  /** Loại lính xếp giữ làng được: lính các phe trước, quân công thành sau. */
  get guardKinds(): number[] {
    const kinds = this.roster.filter(canGuard);
    return [...kinds.filter((k) => !siegeTroopDef(k)), ...kinds.filter((k) => siegeTroopDef(k))];
  }

  /** Người chơi đã tự xếp quân giữ làng hay đang dùng cách xếp sẵn. */
  get customGuard(): boolean {
    return !!this.save.guard;
  }

  /** Cách xếp sẵn theo ngôi làng hiện tại. */
  presetGuard(plan: VillagePlan = this.homePlan()): GuardLayout {
    return arrangeGuard(plan.buildings, suggestGuard(this.guardKinds, this.guardSpace), this.heroes.activeTeam());
  }

  /** Ai đang đứng gác ở đâu. Bản tự xếp luôn được chỉnh lại cho hợp với công trình và đội tướng lúc này. */
  guard(plan: VillagePlan = this.homePlan()): GuardLayout {
    const mine = this.save.guard;
    return mine ? fitLayout(layoutOf(mine), plan.buildings, this.guardKinds, this.guardSpace, this.heroes.activeTeam()) : this.presetGuard(plan);
  }

  /** Nhớ bố trí tự xếp; đưa `null` để quay về cách xếp sẵn. */
  setGuard(layout: GuardLayout | null): void {
    if (layout) this.save.guard = guardSaveOf(layout);
    else delete this.save.guard;
    bus.emit('army:changed', { id: 'assault' });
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
