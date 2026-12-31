/**
 * Bàn xếp quân của Thử trận: người chơi đặt cả phe xanh lẫn phe đỏ. Lúc này sân chỉ là chỗ bày, chưa có trận; tướng của hai
 * phe đều dựng bằng dáng tướng trấn thủ. Bấm Bắt đầu thì cảnh dựng lại thành một trận thật từ hai đội hình đã lưu.
 */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { removeGuard, spawnSoldier } from '../../battle/assault/defenders';
import { facingOf, spawnFoeHero } from '../../battle/assault/field';
import { toField, toTile } from '../../battle/assault/grid';
import { troopDef } from '../../config/army';
import { raidTraits } from '../../config/assault';
import { FIELD, layoutSpace, SANDBOX, sideAt, spotTile, tileSpot, type FieldLayout, type FieldSide, type FieldSpot } from '../../config/field';
import { HEROES, type HeroId } from '../../config/heroes';
import { flip } from '../../systems/fieldStore';
import type { DeskState, RaidPick } from '../../ui/assault/AssaultHud';
import type { Board, Lifted } from './arrange';
import type { SandboxDesk } from './job';

/** Hai người đứng cách nhau ít nhất chừng này ô; đang giữ tay để đặt nhiều thì thưa hơn một chút. */
const GAP = 0.6;
const POUR_GAP = 0.9;
/** Giữ tay: lính không lan quá chừng này ô quanh ngón tay. */
const POUR_REACH = 5;

interface Piece extends FieldSpot {
  unit: number;
  side: FieldSide;
  pick: RaidPick;
}

const half = (v: number): number => Math.round(v * 2) / 2;
const SIDE_NAME: Record<FieldSide, string> = { ally: 'Phe xanh', enemy: 'Phe đỏ' };

export class SandboxBoard implements Board {
  private pieces: Piece[] = [];

  constructor(
    private readonly sim: AssaultSim,
    readonly desk: SandboxDesk,
  ) {
    this.fill(desk.teams);
  }

  private get angle(): number {
    return this.sim.field!.spec.angle;
  }

  teams(): Record<FieldSide, FieldLayout> {
    const of = (side: FieldSide): FieldLayout => {
      const out: FieldLayout = { heroes: [], troops: [] };
      for (const { side: s, pick, along, across } of this.pieces) {
        if (s !== side) continue;
        if ('hero' in pick) out.heroes.push({ heroId: pick.hero, along, across });
        else out.troops.push({ kind: pick.kind, along, across });
      }
      return out;
    };
    return { ally: of('ally'), enemy: of('enemy') };
  }

  state(): DeskState {
    const t = this.teams();
    const line = (side: FieldSide) => `${t[side].heroes.length} tướng, ${layoutSpace(t[side])}/${SANDBOX.space}`;
    const count = (side: FieldSide, kind: number) => t[side].troops.filter((o) => o.kind === kind).length;
    return {
      tally: [
        { text: `Xanh ${line('ally')}`, side: 'ally' },
        { text: `Đỏ ${line('enemy')}`, side: 'enemy' },
      ],
      placed: (kind) => count('ally', kind) + count('enemy', kind),
      badge: (kind) => `${count('ally', kind)} | ${count('enemy', kind)}`,
      room: (kind) => (['ally', 'enemy'] as const).some((s) => layoutSpace(t[s]) + raidTraits(kind).space <= SANDBOX.space),
      heroTag: (id) => {
        const on = (s: FieldSide) => t[s].heroes.some((h) => h.heroId === id);
        return on('ally') ? (on('enemy') ? 'Hai bên' : 'Xanh') : on('enemy') ? 'Đỏ' : '';
      },
    };
  }

  /** Còn chỗ cho một lính loại này ở ít nhất một phe không (để giữ tay đặt nhiều). */
  room(kind: number): boolean {
    return this.state().room(kind);
  }

  private put(side: FieldSide, pick: RaidPick, s: FieldSpot): void {
    const { sim } = this;
    const { level, troopLevels, troopPower } = this.desk;
    const u =
      'hero' in pick
        ? spawnFoeHero(sim, { heroId: pick.hero, level: level(pick.hero), ...s })
        : spawnSoldier(sim, side, pick.kind, troopLevels[pick.kind] ?? 1, troopPower, spotTile(this.angle, s));
    u.side = side;
    u.facing = facingOf(side);
    this.pieces.push({ unit: u.id, side, pick, along: s.along, across: s.across });
  }

  private take(p: Piece): void {
    removeGuard(this.sim, p.unit);
    this.pieces.splice(this.pieces.indexOf(p), 1);
  }

  private changed(): void {
    this.desk.save(this.teams());
  }

  private near(s: FieldSpot, gap: number, but?: Piece): boolean {
    return this.pieces.some((o) => o !== but && Math.hypot(o.along - s.along, o.across - s.across) < gap);
  }

  /** Chỗ trống gần ngón tay nhất trong cùng một phe. */
  private spread(at: FieldSpot, side: FieldSide): FieldSpot | null {
    let best: FieldSpot | null = null;
    let bd = POUR_REACH;
    for (let i = -POUR_REACH; i <= POUR_REACH; i += 0.5) {
      for (let j = -POUR_REACH; j <= POUR_REACH; j += 0.5) {
        const s = { along: at.along + i, across: at.across + j };
        const d = Math.hypot(i, j);
        if (d >= bd || sideAt(s) !== side || this.near(s, POUR_GAP)) continue;
        bd = d;
        best = s;
      }
    }
    return best;
  }

  place(pick: RaidPick, x: number, y: number, pour = false): string | null {
    const raw = tileSpot(this.angle, toTile(x, y));
    let s: FieldSpot = { along: half(raw.along), across: half(raw.across) };
    const side = sideAt(s) ?? sideAt(raw);
    if (!side) return Math.abs(raw.along) < FIELD.gap ? 'Giữa sân để trống. Đặt vào vùng xanh hoặc vùng đỏ' : 'Đặt vào vùng xanh hoặc vùng đỏ';
    if ('hero' in pick) {
      const own = this.pieces.find((o) => o.side === side && 'hero' in o.pick && o.pick.hero === pick.hero);
      if (this.near(s, GAP, own)) return 'Chỗ này đã có người đứng';
      if (!own && this.pieces.filter((o) => o.side === side && 'hero' in o.pick).length >= SANDBOX.heroes) return `${SIDE_NAME[side]} đã đủ ${SANDBOX.heroes} tướng`;
      if (own) this.take(own);
    } else {
      if (layoutSpace(this.teams()[side]) + raidTraits(pick.kind).space > SANDBOX.space) return `${SIDE_NAME[side]} hết chỗ quân cho ${troopDef(pick.kind).name}`;
      if (pour) s = this.spread(s, side) ?? s;
      if (this.near(s, GAP)) return 'Chỗ này đã có người đứng';
    }
    this.put(side, pick, s);
    this.changed();
    return null;
  }

  lift(x: number, y: number, reach: number): Lifted | null {
    let best: Piece | null = null;
    let bd = reach;
    for (const p of this.pieces) {
      const t = spotTile(this.angle, p);
      const f = toField(t.x, t.y);
      const tall = 'hero' in p.pick ? 60 : 42;
      const d = Math.min(Math.hypot(f.x - x, f.y - y), Math.hypot(f.x - x, (f.y - tall - y) * 0.8));
      if (d >= bd) continue;
      bd = d;
      best = p;
    }
    if (!best) return null;
    this.take(best);
    this.changed();
    return { pick: best.pick, name: 'hero' in best.pick ? HEROES[best.pick.hero].name : troopDef(best.pick.kind).name };
  }

  private fill(t: Record<FieldSide, FieldLayout>): void {
    for (const p of [...this.pieces]) this.take(p);
    for (const side of ['ally', 'enemy'] as const) {
      for (const h of t[side].heroes) this.put(side, { hero: h.heroId }, h);
      for (const o of t[side].troops) this.put(side, { kind: o.kind }, o);
    }
  }

  preset(): void {
    this.fill(this.desk.preset());
    this.changed();
  }

  clear(): void {
    this.fill({ ally: { heroes: [], troops: [] }, enemy: { heroes: [], troops: [] } });
    this.changed();
  }

  /** Đổi chỗ hai phe cho nhau, để xem đội hình nào thắng khi máy lái phe kia. */
  swap(): void {
    const t = this.teams();
    this.fill({ ally: flip(t.enemy), enemy: flip(t.ally) });
    this.changed();
  }

  /** Các tướng đang đứng trên sân, để cảnh tải đủ tranh. */
  heroes(): HeroId[] {
    return [...new Set(this.pieces.flatMap((p) => ('hero' in p.pick ? [p.pick.hero] : [])))];
  }
}
