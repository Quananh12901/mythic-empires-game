import type { HeroId } from '../config/heroes';
import type { ShikigamiId } from '../config/megumi';
import type { DefenseMode } from '../config/defense';
import type { CivId } from '../config/civilizations';
import type { ArenaRosterId } from '../config/forest';
import type { AfterBattle } from '../config/expedition';
import type { RaidGoal } from '../config/assault';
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
  /** Người chơi vừa lên cấp. `reward`: quà đã cộng cho các cấp vừa qua (GameContext). */
  'player:levelUp': { from: number; level: number; reward: Partial<Resources> };
  /** Tiến độ hoặc đội hình tướng thay đổi. */
  'hero:changed': { id: string };
  /** Tướng vừa thức tỉnh lên bậc mới (cấp 21, 41, 61, 81). */
  'hero:awakened': { id: string; fromTier: number; toTier: number };
  /** Megumi vừa thu phục một thức thần ở Ải Thu Phục. */
  'hero:shikigami': { id: string };
  /** Cấp lính hoặc tiến độ bảo vệ thành thay đổi. */
  'army:changed': { id: string };
  'learning:changed': void;
  /** Ô đất, sản xuất hoặc phản công của Viễn chinh lãnh thổ thay đổi. */
  'territory:changed': void;
  'save:written': { at: number };
  /** Thẻ khác trên cùng trình duyệt đã ghi bản lưu, nên thẻ này ngừng ghi. */
  'save:otherTab': void;

  // Giao diện -> thế giới
  'ui:startPlacement': { type: BuildingTypeId };
  'ui:cancelPlacement': void;
  'ui:confirmPlacement': void;
  'ui:deselect': void;
  'ui:camera': 'home' | 'in' | 'out';
  /** Vào chế độ Sửa làng. */
  'ui:editVillage': void;
  /** Thao tác trên thanh Sửa làng. */
  'ui:layout': LayoutAction;
  'ui:night': boolean;
  'ui:focusBuilding': { id: string };
  /** Chạy lại hiệu ứng tiến hóa (chế độ nhà phát triển). */
  'ui:playEvolution': { id: string };
  /** Mở Đại sảnh tướng. */
  'ui:openHeroes': { focus?: HeroId } | void;
  /** Vào đấu trường PvE (Vượt ải, Tháp thử thách, Lãnh thổ, hoặc Luyện tập). */
  'ui:enterArena': { roster?: ArenaRosterId; trial?: boolean; tower?: number; tile?: string; campaign?: number; taming?: ShikigamiId; duel?: { me: HeroId; foe: HeroId }; prologue?: boolean; wits?: number } | void;
  /** Sân đấu báo phần tranh đã tải (0..1) cho màn chờ, và báo đã sẵn sàng (ui/battle/Curtain.ts). */
  'battle:loading': { value: number };
  'battle:loaded': void;
  /** Chiến thắng một trận Vượt ải, Tháp, Lãnh thổ, Bảo vệ thành, Công thành hoặc Đánh làng. */
  'battle:victory': { source: 'arena' | 'defense' | 'tower' | 'territory' | 'campaign' | 'siege' | 'endless' | 'pvp' | 'wits' | 'assault' | 'hold' | 'tide'; roster?: string; stage?: number };
  /** Tiến độ nhiệm vụ hằng ngày thay đổi. */
  'quest:changed': void;
  /** Mảnh tướng hoặc lượt quay Giếng Ước thay đổi. */
  'gacha:changed': void;
  'equipment:changed': void;
  /** Mẫu bố cục làng vừa được cất hoặc xoá. */
  'layouts:changed': void;
  /** Mở trình xem chuyển động Kael (chỉ ?dev). */
  'ui:openAnimLab': void;
  /** Trình xem chuyển động Tôn Ngộ Không (chỉ ?dev). */
  'ui:openWukongLab': void;
  /** Mở bảng Quân đoàn. */
  'ui:openArmy': void;
  /** Vào màn Bảo vệ thành, Tử thủ vô tận (`mode: 'endless'`) hoặc Công thành chiến (`mode: 'siege'`). */
  /** `start`: vào là đánh luôn. */
  'ui:enterDefense': { stage: number; mode?: DefenseMode; foeCiv?: CivId; start?: boolean };
  /** Vào sân làng: đánh làng, giữ làng, Thú triều, xếp quân giữ làng. `auto`: máy tự thả quân (hoặc tự bắt đầu) và tướng tự tung chiêu. */
  'ui:enterAssault': RaidGoal & { auto?: boolean };
  /** Rời trận về làng. `open`: mở luôn bảng của chế độ vừa đánh, hoặc Đại sảnh tướng. */
  'ui:leaveArena': { open?: AfterBattle } | void;

  // Thế giới -> giao diện
  'world:selected': { id: string | null };
  'world:placementState': PlacementState | null;
  'world:ready': void;
  /** Chế độ Sửa làng vừa đổi. null: đã thoát. */
  'world:layout': LayoutState | null;
  'toast': { text: string; kind?: 'info' | 'success' | 'error' };
}

export type LayoutAction =
  /** Cầm hoặc buông một ô trong khay. */
  | { do: 'pick'; key: string }
  /** Cất phần đang chọn vào khay. */
  | { do: 'store' }
  /** Mở rộng phần đang chọn: một ô tường, cả dải thẳng, cả bức tường nối liền. */
  | { do: 'more' }
  | { do: 'rotate' | 'storeAll' | 'undo' | 'ranges' | 'drop' | 'save' | 'close' }
  /** Xếp theo mẫu số `slot`. */
  | { do: 'load'; slot: number };

/** Khay đọc thẳng từ `game().layout`. */
export interface LayoutState {
  /** Ô khay đang cầm. */
  armed: string | null;
  /** Các công trình đang chọn trên sân. */
  selected: readonly string[];
  /** Đang hiện tầm bắn của mọi tháp. */
  ranges: boolean;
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
