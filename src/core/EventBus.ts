import type { RaidResult } from '../battle/VillageRaidSim';
import type { DefenseMode } from '../config/defense';
import type { RaidController } from '../battle/RaidController';
import type { CivId } from '../config/civilizations';
import type { ArenaRosterId } from '../config/forest';
import type { BuildingInstance, BuildingTypeId, Resources } from './types';

/** Danh sách sự kiện giữa các hệ thống. Thêm sự kiện mới ở đây để có kiểm tra kiểu. */
export interface GameEvents {
  'resources:changed': { resources: Resources; delta?: Partial<Resources> };
  'building:added': { building: BuildingInstance };
  'building:updated': { building: BuildingInstance };
  'building:removed': { id: string };
  'building:taskComplete': { building: BuildingInstance };
  'building:collected': { building: BuildingInstance; amount: number };
  /** Công trình vừa lên bậc mới (cấp 6, 11, 16, ...). */
  'building:evolved': { building: BuildingInstance; fromTier: number; toTier: number };
  'player:changed': void;
  /** Tiến độ hoặc đội hình tướng thay đổi. */
  'hero:changed': { id: string };
  /** Tướng vừa thức tỉnh lên bậc mới (cấp 21, 41, 61, 81). */
  'hero:awakened': { id: string; fromTier: number; toTier: number };
  /** Cấp lính hoặc tiến độ bảo vệ thành thay đổi. */
  'army:changed': { id: string };
  'learning:changed': void;
  /** Ô đất, sản xuất hoặc phản công của Viễn chinh lãnh thổ thay đổi. */
  'territory:changed': void;
  'save:written': { at: number };

  // Giao diện -> thế giới
  'ui:startPlacement': { type: BuildingTypeId };
  'ui:cancelPlacement': void;
  'ui:confirmPlacement': void;
  'ui:deselect': void;
  'ui:focusBuilding': { id: string };
  /** Chạy lại hiệu ứng tiến hóa (chế độ nhà phát triển). */
  'ui:playEvolution': { id: string };
  /** Mở Đại sảnh tướng. */
  'ui:openHeroes': void;
  /** Vào đấu trường PvE (Vượt ải, Tháp thử thách, Lãnh thổ, hoặc Luyện tập). */
  'ui:enterArena': { roster?: ArenaRosterId; trial?: boolean; tower?: number; tile?: string; campaign?: number } | void;
  /** Chiến thắng một trận Vượt ải, Tháp, Lãnh thổ, Bảo vệ thành hoặc Công thành. */
  'battle:victory': { source: 'arena' | 'defense' | 'tower' | 'territory' | 'campaign' | 'siege' | 'endless'; roster?: string; stage?: number };
  /** Tiến độ nhiệm vụ hằng ngày thay đổi. */
  'quest:changed': void;
  /** Mảnh tướng hoặc lượt quay Giếng Ước thay đổi. */
  'gacha:changed': void;
  /** Mở trình xem chuyển động Kael (chỉ ?dev). */
  'ui:openAnimLab': void;
  /** Trình xem chuyển động Tôn Ngộ Không (chỉ ?dev). */
  'ui:openWukongLab': void;
  /** Mở bảng Quân đoàn. */
  'ui:openArmy': void;
  /** Vào màn Bảo vệ thành, Tử thủ vô tận (`mode: 'endless'`) hoặc Công thành chiến (`mode: 'siege'`). */
  /** `tile` có giá trị: trận giữ ô bị phản công (3 đợt, màn theo cấp ô). */
  'ui:enterDefense': { stage: number; tile?: string; mode?: DefenseMode; foeCiv?: CivId };
  /** Rời đấu trường về làng. */
  'ui:leaveArena': void;
  /** Bắt đầu trận Tập kích làng: quái kéo vào làng, đội hình tướng ra thủ. */
  'ui:startRaid': void;
  /** Đóng màn kết quả Tập kích làng, làng trở lại như cũ. */
  'ui:closeRaid': void;
  /** Trận Tập kích làng đã dựng xong trên bản đồ. */
  'raid:started': { ctl: RaidController };
  /** Trận Tập kích làng vừa kết thúc (thắng, thua hoặc bỏ cuộc). */
  'raid:ended': { result: RaidResult };
  /** Bản đồ làng đã dọn xong trận Tập kích. */
  'raid:closed': void;

  // Thế giới -> giao diện
  'world:selected': { id: string | null };
  'world:placementState': PlacementState | null;
  'world:ready': void;
  'toast': { text: string; kind?: 'info' | 'success' | 'error' };
}

export interface PlacementState {
  type: BuildingTypeId;
  mode: 'new' | 'move';
  count: number;
  validCount: number;
  valid: boolean;
  cost: Resources;
  affordable: boolean;
  reason?: string;
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  off<K extends keyof E>(event: K, handler: Handler<E[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(event: K, ...args: void extends E[K] ? [E[K]?] : [E[K]]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const h of [...set]) {
      try {
        (h as Handler<E[K] | undefined>)(args[0]);
      } catch (err) {
        console.error(`[EventBus] lỗi khi xử lý "${String(event)}"`, err);
      }
    }
  }
}

export const bus = new EventBus<GameEvents>();
