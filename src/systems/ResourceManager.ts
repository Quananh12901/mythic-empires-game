import { bus } from '../core/EventBus';
import { RESOURCE_TYPES, type Resources, type SaveData } from '../core/types';

export function emptyResources(): Resources {
  return { gold: 0, wood: 0, stone: 0, knowledge: 0 };
}

export class ResourceManager {
  constructor(private data: SaveData) {}

  get all(): Readonly<Resources> {
    return this.data.resources;
  }

  get(type: keyof Resources): number {
    return this.data.resources[type];
  }

  canAfford(cost: Partial<Resources>): boolean {
    return RESOURCE_TYPES.every((t) => (cost[t] ?? 0) <= this.data.resources[t]);
  }

  /** Số lần trả được `cost` bằng tài nguyên hiện có. */
  times(cost: Partial<Resources>): number {
    return Math.min(...RESOURCE_TYPES.map((t) => (cost[t] ? Math.floor(this.data.resources[t] / cost[t]) : Infinity)));
  }

  /** Danh sách tài nguyên còn thiếu để trả `cost`. */
  missing(cost: Partial<Resources>): Partial<Resources> {
    const out: Partial<Resources> = {};
    for (const t of RESOURCE_TYPES) {
      const need = (cost[t] ?? 0) - this.data.resources[t];
      if (need > 0) out[t] = need;
    }
    return out;
  }

  /** Trừ tài nguyên nếu đủ. Trả về false và không đổi gì nếu thiếu. */
  spend(cost: Partial<Resources>): boolean {
    if (!this.canAfford(cost)) return false;
    const delta: Partial<Resources> = {};
    for (const t of RESOURCE_TYPES) {
      const v = cost[t] ?? 0;
      if (!v) continue;
      this.data.resources[t] -= v;
      delta[t] = -v;
    }
    bus.emit('resources:changed', { resources: this.data.resources, delta });
    return true;
  }

  add(gain: Partial<Resources>): void {
    const delta: Partial<Resources> = {};
    for (const t of RESOURCE_TYPES) {
      const v = Math.floor(gain[t] ?? 0);
      if (!v) continue;
      this.data.resources[t] = Math.max(0, this.data.resources[t] + v);
      delta[t] = v;
    }
    bus.emit('resources:changed', { resources: this.data.resources, delta });
  }
}
