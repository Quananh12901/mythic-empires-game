/** Ân Điển trong trận: rút 3 thẻ, chờ chọn, cộng tầng. Các chỗ khác đọc `stack` để tính hiệu lực. */
import type { DefenseSim } from '../DefenseSim';
import { BLESSING_DEFENSE_WAVE, BLESSING_IDS, BLESSING_MAX, BLESSING_TUNING as T, type BlessingId } from '../../config/blessings';
import { mulberry32 } from './types';

export class BlessingState {
  readonly stacks: Partial<Record<BlessingId, number>> = {};
  /** Ba thẻ đang chờ chọn. Có thẻ thì trận đứng yên. */
  offer: BlessingId[] | null = null;
  /** Số lần chọn còn nợ khi vài đợt được dọn sạch cùng lúc. */
  private owed = 0;
  private rand: () => number;

  /** `ids`: những phúc lành có thể rút được trong trận này. */
  constructor(
    seed: number,
    private readonly ids: readonly BlessingId[] = BLESSING_IDS,
  ) {
    this.rand = mulberry32((seed ^ 0x3c6ef372) >>> 0);
  }

  stack(id: BlessingId): number {
    return this.stacks[id] ?? 0;
  }

  /** Số lượt chọn còn chờ sau lượt đang mở. */
  get waiting(): number {
    return this.owed;
  }

  /** Các đợt từ `from + 1` tới `to` vừa được dọn sạch. */
  onCleared(sim: DefenseSim, from: number, to: number): void {
    for (let w = from + 1; w <= to; w++) {
      if (w === BLESSING_DEFENSE_WAVE && w < sim.totalWaves) this.owed++;
    }
    if (!this.offer) this.draw(sim);
  }

  /** Được thêm một lượt chọn. */
  owe(sim: DefenseSim): void {
    this.owed++;
    if (!this.offer) this.draw(sim);
  }

  private draw(sim: DefenseSim): void {
    if (this.owed <= 0) return;
    this.owed--;
    const pool = this.ids.filter((id) => this.stack(id) < BLESSING_MAX && (id !== 'gold' || !!sim.economy) && (sim.commander || !['might', 'blood', 'spirit'].includes(id)));
    const out: BlessingId[] = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rand() * pool.length), 1)[0]);
    this.offer = out.length ? out : null;
  }

  pick(sim: DefenseSim, id: BlessingId): boolean {
    if (!this.offer?.includes(id)) return false;
    this.offer = null;
    this.stacks[id] = this.stack(id) + 1;
    if (id === 'wall') sim.castle.hp = Math.min(sim.castle.maxHp, sim.castle.hp + Math.round(sim.castle.maxHp * T.wallHeal));
    if (id === 'gold') sim.gold += T.goldNow;
    if (id === 'frost') for (const e of sim.enemies()) e.speed *= 1 - T.frostSlow;
    this.draw(sim);
    return true;
  }
}
