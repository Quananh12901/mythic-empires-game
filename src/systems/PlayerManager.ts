import { bus } from '../core/EventBus';
import type { Resources, SaveData } from '../core/types';

/** Tổng XP cần để đạt cấp `level`: 0, 100, 300, 600, 1000, ... */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelFromXp(xp: number): number {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return level;
}

export class PlayerManager {
  /** Gọi khi lên cấp, trước khi báo giao diện. Trả về quà đã cộng (GameContext gắn vào sau khi có RewardService). */
  onLevelUp: (from: number, level: number) => Partial<Resources> = () => ({});

  constructor(private data: SaveData) {}

  get name(): string {
    return this.data.player.name;
  }

  get xp(): number {
    return this.data.player.xp;
  }

  get level(): number {
    return levelFromXp(this.data.player.xp);
  }

  /** Tiến độ trong cấp hiện tại, từ 0 đến 1. */
  get progress(): number {
    const lv = this.level;
    const a = xpForLevel(lv);
    const b = xpForLevel(lv + 1);
    return (this.xp - a) / (b - a);
  }

  /** Cộng XP, trả về true nếu lên cấp. */
  addXp(amount: number): boolean {
    if (amount <= 0) return false;
    const before = this.level;
    this.data.player.xp += Math.floor(amount);
    bus.emit('player:changed');
    const now = this.level;
    if (now <= before) return false;
    bus.emit('player:levelUp', { from: before, level: now, reward: this.onLevelUp(before, now) });
    return true;
  }

  rename(name: string): void {
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!clean) return;
    this.data.player.name = clean;
    bus.emit('player:changed');
  }
}
