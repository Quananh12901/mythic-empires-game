import type { AllyKitSlot } from '../config/allyKit';
import type { HeroId } from '../config/heroes';
import type { VillageRaidSim } from './VillageRaidSim';

/** Thứ giao diện Thủ làng điều khiển trận (RaidView cài đặt). Để riêng cho EventBus khỏi kéo Phaser theo. */
export interface RaidController {
  readonly sim: VillageRaidSim;
  readonly heroIds: readonly HeroId[];
  readonly selected: number;
  select(i: number): void;
  cast(slot: AllyKitSlot): void;
  setAuto(on: boolean): void;
  release(i: number): void;
  quit(): void;
}
