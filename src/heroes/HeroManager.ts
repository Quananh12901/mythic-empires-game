import { tierOf } from '../config/evolution';
import {
  hallTierForHeroTier,
  HEROES,
  heroLevelCost,
  heroTierOf,
  heroXpToNext,
  isAwakeningLevel,
  mustWish,
  TEAM_SIZE,
  type HeroId,
} from '../config/heroes';
import { DEFAULT_SHIKIGAMI, SHIKIGAMI_IDS, type ShikigamiId } from '../config/megumi';
import type { TeamMemberSpec } from '../config/teamSynergy';
import { bus } from '../core/EventBus';
import type { HeroProgress, SaveData } from '../core/types';
import type { BuildingManager } from '../systems/BuildingManager';
import type { ResourceManager } from '../systems/ResourceManager';

export interface LevelUpCheck {
  ok: boolean;
  /** Lý do chưa nâng được, hiển thị cho người chơi. */
  reason?: string;
  maxed: boolean;
  awakening: boolean;
  xpNeed: number;
  cost: { gold: number; knowledge: number };
  hallTierNeed: number;
}

/**
 * Tiến cấp, thức tỉnh và đội hình tướng. Chỉ đọc và ghi `data.heroes`; không có logic trận đấu.
 * Thưởng học tập chống trùng ở RewardService, thưởng săn La Hầu chống trùng ở claimHunt.
 */
export class HeroManager {
  constructor(
    private data: SaveData,
    private resources: ResourceManager,
    private buildings: Pick<BuildingManager, 'highestLevel'>,
  ) {}

  get roster(): Readonly<Record<string, HeroProgress>> {
    return this.data.heroes.roster;
  }

  owned(): HeroId[] {
    return Object.keys(this.data.heroes.roster).filter((id): id is HeroId => id in HEROES);
  }

  /** Thức thần Megumi đã thu phục (Ngọc Khuyển luôn có). */
  shikigami(): Record<ShikigamiId, boolean> {
    const raw = this.data.heroes.shikigami ?? {};
    return Object.fromEntries(SHIKIGAMI_IDS.map((id) => [id, id === DEFAULT_SHIKIGAMI || raw[id] === true])) as Record<ShikigamiId, boolean>;
  }

  /** Thu phục thức thần (thắng ải ở Ải Thu Phục). Trả về true nếu vừa mở mới. */
  unlockShikigami(id: ShikigamiId): boolean {
    if (!SHIKIGAMI_IDS.includes(id)) return false;
    const map = (this.data.heroes.shikigami ??= { [DEFAULT_SHIKIGAMI]: true });
    if (map[id]) return false;
    map[id] = true;
    bus.emit('hero:shikigami', { id });
    bus.emit('hero:changed', { id: 'megumi' });
    return true;
  }

  get(id: HeroId): HeroProgress | undefined {
    return this.data.heroes.roster[id];
  }

  level(id: HeroId): number {
    return this.get(id)?.level ?? 0;
  }

  tier(id: HeroId): number {
    return heroTierOf(this.level(id) || 1, HEROES[id]);
  }

  /** Bậc Đại sảnh anh hùng (0 nếu chưa xây). */
  hallTier(): number {
    const lv = this.buildings.highestLevel('herohall');
    return lv > 0 ? tierOf(lv) : 0;
  }

  /** Số vị trí đội hình đang mở: mỗi bậc Đại sảnh một ô, luôn có ít nhất một ô để Kael ra trận. */
  teamSlots(): number {
    return Math.min(TEAM_SIZE, Math.max(1, this.hallTier()));
  }

  team(): (HeroId | null)[] {
    return this.data.heroes.team.map((id) => (id && id in HEROES ? (id as HeroId) : null));
  }

  /** Tướng dẫn đầu: ô đầu đội hình, nếu trống thì tướng đầu tiên đang có (tướng khởi đầu của phe). */
  leader(): HeroId {
    return this.activeTeam()[0] ?? this.owned()[0] ?? 'kael';
  }

  /** Tướng đang ở đội hình, theo thứ tự ô. */
  activeTeam(): HeroId[] {
    return this.team()
      .slice(0, this.teamSlots())
      .filter((id): id is HeroId => !!id);
  }

  /** Đội ra trận, người đầu là thống lĩnh, và các Phó tướng kèm cấp. Chưa xếp ai thì tướng dẫn đầu đi một mình. */
  battleSquad(): { team: HeroId[]; mates: TeamMemberSpec[] } {
    const active = this.activeTeam();
    const team = active.length ? active : [this.leader()];
    return { team, mates: team.slice(1).map((heroId) => ({ heroId, level: this.level(heroId) || 1 })) };
  }

  /**
   * Đặt tướng vào ô. Nếu tướng đã ở ô khác thì hai ô đổi chỗ cho nhau, để đội hình không bao giờ trùng.
   * Trả về false khi ô chưa mở hoặc tướng chưa sở hữu.
   */
  setTeamSlot(index: number, id: HeroId | null): boolean {
    if (index < 0 || index >= this.teamSlots()) return false;
    if (id && !this.get(id)) return false;
    const team = this.data.heroes.team;
    if (id) {
      const prev = team.indexOf(id);
      if (prev >= 0 && prev !== index) team[prev] = team[index] ?? null;
    }
    team[index] = id;
    bus.emit('hero:changed', { id: id ?? 'team' });
    return true;
  }

  /** Cộng XP cho các tướng trong đội hình (hoặc mọi tướng nếu đội hình trống). Gọi từ RewardService. */
  addXp(amount: number): HeroId[] {
    const xp = Math.max(0, Math.floor(amount));
    if (!xp) return [];
    const targets = this.activeTeam().length ? this.activeTeam() : this.owned();
    for (const id of targets) this.data.heroes.roster[id].xp += xp;
    bus.emit('hero:changed', { id: targets[0] ?? 'team' });
    return targets;
  }

  check(id: HeroId): LevelUpCheck {
    const def = HEROES[id];
    const p = this.get(id);
    const level = p?.level ?? 1;
    const maxed = level >= def.maxLevel;
    const next = level + 1;
    const awakening = !maxed && isAwakeningLevel(next, def);
    const xpNeed = heroXpToNext(level);
    const cost = heroLevelCost(level, def);
    const hallTierNeed = awakening ? hallTierForHeroTier(heroTierOf(next, def)) : 0;
    const base = { maxed, awakening, xpNeed, cost, hallTierNeed };
    if (!p) return { ...base, ok: false, reason: 'Chưa sở hữu tướng này' };
    if (maxed) return { ...base, ok: false, reason: `Đã đạt cấp tối đa ${def.maxLevel}` };
    if (p.xp < xpNeed) return { ...base, ok: false, reason: `Cần thêm ${xpNeed - p.xp} XP. Học tập để nhận XP tướng` };
    if (awakening && this.hallTier() < hallTierNeed)
      return { ...base, ok: false, reason: `Cần Đại sảnh anh hùng bậc ${hallTierNeed} để thức tỉnh` };
    if (!this.resources.canAfford(cost)) return { ...base, ok: false, reason: 'Không đủ tài nguyên' };
    return { ...base, ok: true };
  }

  /** Lên một cấp. Phát `hero:awakened` khi sang bậc mới. */
  levelUp(id: HeroId): boolean {
    const c = this.check(id);
    if (!c.ok) return false;
    if (!this.resources.spend(c.cost)) return false;
    const p = this.data.heroes.roster[id];
    const fromTier = heroTierOf(p.level, HEROES[id]);
    p.xp -= c.xpNeed;
    p.level += 1;
    const toTier = heroTierOf(p.level, HEROES[id]);
    bus.emit('hero:changed', { id });
    if (toTier !== fromTier) bus.emit('hero:awakened', { id, fromTier, toTier });
    return true;
  }

  /** Nâng liên tiếp tối đa `maxSteps` cấp (kể cả qua mốc thức tỉnh nếu đủ điều kiện). Trả về số cấp đã tăng. */
  levelUpMany(id: HeroId, maxSteps: number): number {
    const limit = Math.max(1, Math.floor(maxSteps));
    let gained = 0;
    while (gained < limit && this.levelUp(id)) {
      gained++;
    }
    return gained;
  }

  /** Chỉ dùng trong chế độ nhà phát triển (bản lưu riêng). */
  devSetLevel(id: HeroId, level: number): void {
    const p = this.data.heroes.roster[id];
    if (!p) return;
    const fromTier = heroTierOf(p.level, HEROES[id]);
    p.level = Math.min(HEROES[id].maxLevel, Math.max(1, Math.floor(level)));
    const toTier = heroTierOf(p.level, HEROES[id]);
    bus.emit('hero:changed', { id });
    if (toTier > fromTier) bus.emit('hero:awakened', { id, fromTier, toTier });
  }

  /** Cộng XP cho đúng một tướng đang có (mảnh thừa hoặc tướng trùng khi săn boss). */
  addXpTo(id: HeroId, amount: number): void {
    const p = this.data.heroes.roster[id];
    const xp = Math.max(0, Math.floor(amount));
    if (!p || !xp) return;
    p.xp += xp;
    bus.emit('hero:changed', { id });
  }

  /** Thêm tướng mới chiêu mộ vào bản lưu, ở cấp lúc mới về đội của tướng đó. */
  unlock(id: HeroId): boolean {
    if (this.data.heroes.roster[id] || !(id in HEROES)) return false;
    this.data.heroes.roster[id] = { level: HEROES[id].startLevel ?? 1, xp: 0 };
    bus.emit('hero:changed', { id });
    return true;
  }

  /** Chỉ dùng trong chế độ nhà phát triển: thêm tướng chưa có vào bản lưu thử. */
  devGrant(id: HeroId): void {
    if (this.data.heroes.roster[id] || !(id in HEROES)) return;
    this.data.heroes.roster[id] = { level: HEROES[id].startLevel ?? 1, xp: 0 };
    // Tướng phải quay ở Giếng Ước: ghi như đã quay ra, không thì lần mở lại bản lưu sẽ bỏ tướng này.
    const g = this.data.gacha;
    if (mustWish(id) && g && !g.unlocked.includes(id)) g.unlocked.push(id);
    bus.emit('hero:changed', { id });
  }
}
