/** Pha xếp quân giữ làng: đặt, nhấc, dời lính và tướng ngay trên sân. Đổi gì cũng ghi lại ngay. */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { layoutNow, placeGuard, removeGuard } from '../../battle/assault/defenders';
import { toField, toTile, type Pt } from '../../battle/assault/grid';
import { moveHome } from '../../battle/assault/heroes';
import { troopDef } from '../../config/army';
import { raidTraits, type RaidArmy } from '../../config/assault';
import { MAP_TILES } from '../../config/constants';
import { HEROES, type HeroId } from '../../config/heroes';
import { blockedTiles, guardArmy, guardUsed, openSpot, type GuardLayout } from '../../systems/garrison';
import { sideAt, tileSpot } from '../../config/field';
import type { DeskState, RaidPick } from '../../ui/assault/AssaultHud';
import type { GuardDesk } from './job';

/** Người vừa được nhấc lên: thẻ để cầm và tên để báo. */
export interface Lifted {
  pick: RaidPick;
  name: string;
}

/** Bàn xếp quân mà cảnh dùng ở pha chuẩn bị: quân giữ làng, đội hình trên sân trống, hoặc hai phe của Thử trận. */
export interface Board {
  /** Số quân đang xếp, để ghi lên thẻ. */
  state(): DeskState;
  /** Còn chỗ cho một lính loại này không. */
  room(kind: number): boolean;
  /** Đặt thẻ đang cầm xuống điểm (x, y). `pour`: đang giữ tay để đặt nhiều. Trả về lý do khi không đặt được. */
  place(pick: RaidPick, x: number, y: number, pour?: boolean): string | null;
  /** Người đứng ở điểm vừa chạm, hoặc null. */
  lift(x: number, y: number, reach: number): Lifted | null;
  /** Lấy lại cách xếp sẵn. */
  preset(): void;
  clear(): void;
}

/** Hai người đứng cách nhau ít nhất chừng này ô. */
const GAP = 0.6;
/** Giữ tay để đặt nhiều: mỗi người đứng cách nhau chừng này, và không lan quá `reach` ô quanh ngón tay. */
const POUR = { gap: 0.9, reach: 5 };

export class GuardArranger implements Board {
  private army: RaidArmy = {};
  private blockedMap: Uint8Array;
  used = 0;

  constructor(
    private sim: AssaultSim,
    readonly desk: GuardDesk,
  ) {
    this.blockedMap = blockedTiles(sim.raid.plan.buildings);
    this.count();
  }

  state(): DeskState {
    return { tally: [{ text: `Chỗ quân ${this.used}/${this.desk.space}` }], placed: (k) => this.placed(k), room: (k) => this.room(k) };
  }

  layout(): GuardLayout {
    return layoutNow(this.sim);
  }

  private count(): void {
    const l = this.layout();
    this.army = guardArmy(l);
    this.used = guardUsed(l);
  }

  placed(kind: number): number {
    return this.army[kind] ?? 0;
  }

  /** Còn chỗ cho một lính loại này không. */
  room(kind: number): boolean {
    return this.used + raidTraits(kind).space <= this.desk.space;
  }

  private changed(): void {
    this.count();
    this.desk.save?.(this.layout());
  }

  /** Vì sao không đứng được ở ô này; null là đứng được. */
  private blocked(p: Pt, self: HeroId | null): string | null {
    const { field } = this.sim;
    if (field && sideAt(tileSpot(field.spec.angle, p)) !== 'ally') return 'Đặt trong vùng xanh bên mình';
    if (p.x < 0 || p.y < 0 || p.x > MAP_TILES || p.y > MAP_TILES) return 'Chỗ này ngoài làng rồi';
    if (!this.sim.grid.openAt(p.x, p.y)) return 'Chỗ này vướng công trình hoặc tường';
    const l = this.layout();
    const near = (o: Pt) => Math.hypot(o.x - p.x, o.y - p.y) < GAP;
    return l.troops.some(near) || l.heroes.some((o) => o.heroId !== self && near(o)) ? 'Chỗ này đã có người đứng' : null;
  }

  /** Ô trống gần ngón tay nhất, để đang giữ tay thì lính lan dần ra quanh đó. */
  private nearSpot(at: Pt): Pt {
    const l = this.layout();
    const p = openSpot(this.blockedMap, at.x, at.y, [...l.troops, ...l.heroes], POUR.gap);
    return p && Math.hypot(p.x - at.x, p.y - at.y) <= POUR.reach ? p : at;
  }

  /** Đặt thẻ đang cầm xuống điểm (x, y) trên sân; `pour` là đang giữ tay để đặt nhiều. Trả về lý do khi không đặt được. */
  place(pick: RaidPick, x: number, y: number, pour = false): string | null {
    const raw = toTile(x, y);
    const p = pour ? this.nearSpot(raw) : { x: Math.round(raw.x * 2) / 2, y: Math.round(raw.y * 2) / 2 };
    const hero = 'hero' in pick ? pick.hero : null;
    if (!hero && 'kind' in pick && !this.room(pick.kind)) return `Hết chỗ quân cho ${troopDef(pick.kind).name}`;
    const why = this.blocked(p, hero);
    if (why) return why;
    if (hero) moveHome(this.sim, hero, p);
    else if ('kind' in pick) placeGuard(this.sim, { kind: pick.kind, ...p });
    this.changed();
    return null;
  }

  /** Người đứng ở điểm vừa chạm: lính thì nhấc khỏi sân, tướng thì giữ nguyên chỗ. Trả về thẻ để cầm lên đặt lại. */
  lift(x: number, y: number, reach: number): Lifted | null {
    let best: { id: number; pick: RaidPick; name: string } | null = null;
    let bd = reach;
    const check = (u: { x: number; y: number }, tall: number, got: { id: number; pick: RaidPick; name: string }) => {
      // Thân người cao hơn chân nên dò cả ở ngang ngực.
      const d = Math.min(Math.hypot(u.x - x, u.y - y), Math.hypot(u.x - x, (u.y - tall - y) * 0.8));
      if (d >= bd) return;
      bd = d;
      best = got;
    };
    for (const u of this.sim.troops()) if (!this.sim.structs.has(u.id)) check(u, 42, { id: u.id, pick: { kind: u.kind }, name: u.name });
    for (const h of this.layout().heroes) check(toField(h.x, h.y), 60, { id: -1, pick: { hero: h.heroId }, name: HEROES[h.heroId].name });
    if (!best) return null;
    const got = best as { id: number; pick: RaidPick; name: string };
    if (got.id >= 0) {
      removeGuard(this.sim, got.id);
      this.changed();
    }
    return got;
  }

  private fill(l: GuardLayout): void {
    for (const u of [...this.sim.troops()]) removeGuard(this.sim, u.id);
    for (const p of l.troops) placeGuard(this.sim, p);
    for (const h of l.heroes) moveHome(this.sim, h.heroId, { x: h.x, y: h.y });
    this.count();
  }

  /** Lấy lại cách xếp sẵn. */
  preset(): void {
    this.fill(this.desk.preset());
    this.desk.save?.(null);
  }

  /** Bỏ hết lính, tướng đứng yên chỗ cũ. */
  clear(): void {
    this.fill({ heroes: [], troops: [] });
    this.desk.save?.(this.layout());
  }
}
