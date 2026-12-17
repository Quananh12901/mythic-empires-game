import { ARENA_ECONOMY } from '../config/battleGold';

/** Thợ mỏ trên sân Đấu trường: chỉ để vẽ và tính vàng, không ai đánh được. */
export interface CrewMiner {
  id: number;
  x: number;
  y: number;
  state: 'toMine' | 'mining' | 'toBase';
  until: number;
  carry: number;
  moving: boolean;
  facing: 1 | -1;
}

/**
 * Vàng trong trận ở Đấu trường, Lãnh thổ, Viễn chinh và Tháp: thợ mỏ đi lại giữa góc trái sân và mỏ,
 * mỗi giây tự có thêm một ít, hạ địch được thưởng. Lính chỉ mua bằng vàng này.
 * Không dùng bộ ngẫu nhiên của trận nên không đổi diễn biến trận đấu.
 */
export class MineCrew {
  gold: number;
  goldMined = 0;
  goldFromKills = 0;
  readonly miners: CrewMiner[] = [];
  /** Vàng vừa nộp hoặc vừa thưởng, cảnh lấy ra để hiện số bay lên. */
  private drops: { amount: number; x: number; y: number }[] = [];
  private seq = 0;

  constructor(readonly eco = ARENA_ECONOMY) {
    this.gold = eco.startGold;
    for (let i = 0; i < eco.startMiners; i++) this.addMiner();
  }

  get maxMiners(): number {
    return this.eco.maxMiners;
  }

  get minerCost(): number {
    return this.eco.minerCost;
  }

  canHire(): boolean {
    return this.miners.length < this.eco.maxMiners && this.gold >= this.eco.minerCost;
  }

  hire(): boolean {
    if (!this.canHire()) return false;
    this.gold -= this.eco.minerCost;
    this.addMiner();
    return true;
  }

  /** Trả vàng nếu đủ. */
  spend(amount: number): boolean {
    if (this.gold < amount) return false;
    this.gold -= amount;
    return true;
  }

  /** Thưởng vàng khi hạ địch. */
  bounty(amount: number, x: number, y: number): void {
    if (amount <= 0) return;
    this.gold += amount;
    this.goldFromKills += amount;
    this.drops.push({ amount, x, y });
  }

  consumeDrops(): { amount: number; x: number; y: number }[] {
    if (!this.drops.length) return [];
    const out = this.drops;
    this.drops = [];
    return out;
  }

  private addMiner(): void {
    const id = ++this.seq;
    this.miners.push({ id, x: this.eco.baseX, y: this.laneY(id), state: 'toMine', until: 0, carry: 0, moving: false, facing: 1 });
  }

  private laneY(id: number): number {
    return this.eco.y - (id % 3) * 7;
  }

  /** Chạy một bước mô phỏng (dt, time tính bằng ms mô phỏng). */
  tick(dt: number, time: number): void {
    const eco = this.eco;
    this.gold += (eco.passiveGoldPerSec * dt) / 1000;
    for (const m of this.miners) {
      m.moving = false;
      if (m.state === 'mining') {
        if (time >= m.until) {
          m.state = 'toBase';
          m.carry = eco.minerLoad;
        }
        continue;
      }
      const goalX = m.state === 'toMine' ? eco.mineX + ((m.id % 4) - 1.5) * 12 : eco.baseX;
      const dx = goalX - m.x;
      if (Math.abs(dx) > 2) {
        const step = Math.min(Math.abs(dx), eco.minerSpeed * dt);
        m.x += Math.sign(dx) * step;
        m.y = this.laneY(m.id);
        m.moving = true;
        m.facing = dx >= 0 ? 1 : -1;
        continue;
      }
      if (m.state === 'toMine') {
        m.state = 'mining';
        m.until = time + eco.mineMs;
        m.facing = 1;
        continue;
      }
      this.gold += m.carry;
      this.goldMined += m.carry;
      this.drops.push({ amount: m.carry, x: m.x, y: m.y });
      m.carry = 0;
      m.state = 'toMine';
    }
  }
}
