/** Kiểu dữ liệu và hằng số dùng chung cho cảnh Đấu trường (ArenaScene và các module trong scenes/arena). */
import type { Court } from '../../config/courts';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import { type ArenaRosterId, type ForestUnitId } from '../../config/forest';
import { HeroSheetRig, type SheetHeroAnim } from '../../battle/HeroSheetRig';
import { type ShikigamiId } from '../../config/megumi';
import { KaelRig } from '../../battle/KaelRig';
import { type HeroId } from '../../config/heroes';
import { type WukongState } from '../../heroes/wukongArt';


export interface ArenaData {
  level: number;
  dev: boolean;
  /** Tướng dẫn đầu đội hình ra trận. Mặc định Kael. */
  heroId?: HeroId;
  /** Các Phó tướng (ô 2–5 trong đội hình) xuất chiến trợ chiến. */
  allies?: TeamMemberSpec[];
  /** Đội hình đối thủ mặc định khi vào từ bản đồ Viễn chinh. */
  roster?: ArenaRosterId;
  /** Bật sẵn chế độ dùng thử kỹ năng. */
  trial?: boolean;
  /** Tầng Tháp thử thách; có giá trị thì bỏ qua `roster`. */
  tower?: number;
  /** Ải của chế độ Vượt ải (1..20). */
  campaign?: number;
  /** Mã ô đất Viễn chinh lãnh thổ đang đánh chiếm; có giá trị thì bỏ qua `roster` và `tower`. */
  tile?: string;
  /** Ải Thu Phục của Megumi: Megumi dẫn đầu đấu với thức thần này (Phó tướng trợ chiến), thắng thì thu phục. */
  taming?: ShikigamiId;
  /** Đối luyện: tướng này của chính người chơi đứng phe đối thủ, máy điều khiển. Một đấu một, không tính thưởng. */
  duel?: { heroId: HeroId; level: number };
  /** Trí Chiến: số thứ tự trận (config/wits.ts). Tướng dẫn đầu một mình đấu với boss bằng câu trả lời. */
  wits?: number;
  /** Trận mở đầu cho người mới (config/prologue.ts): tướng của phe ở cấp 100, đánh ngay, không lưu gì. */
  prologue?: boolean;
  showcase?: boolean;
  court?: Court;
}


export const WK_STATES: WukongState[] = ['staff', 'cloud', 'spin', 'clone', 'havoc'];
export const WK_FADE_MS = 320;

export const BASE = 0.6;
export const POST_END_MS = 2600;
/**
 * Lớp tối của Long Thần Nhất Quyền: trên viền tối (4700), dưới thanh máu (4790+) và hiệu ứng (5000).
 * Kael và bóng rồng được vẽ trên lớp này trong lúc dừng hình.
 */
export const CINE_DIM_DEPTH = 4740;
export const CINE_SPIRIT_DEPTH = 4750;
export const CINE_HERO_DEPTH = 4760;
/** Độ cao địch bị đấm móc hất lên (px ở cỡ gốc). */
export const UPPER_LIFT = 70;
/**
 * Long Bộ Tá Lực né kiểu boxer: giật đầu vào thế slip thật nhanh (PARRY_SNAP_MS), giữ thế cho tới cú phản,
 * đấm phản (COUNTER_SHOW_MS), rồi về thế thủ. Thứ tự slip luân phiên: ra ngoài, vào trong, cúi luồn.
 */
export const PARRY_SNAP_MS = 55;
export const PARRY_MS = 320;
export const COUNTER_SHOW_MS = 150;
export const SLIP_FRAMES = ['dragon_slipOut', 'dragon_slipIn', 'dragon_duck'] as const;
/** Dịch người theo từng kiểu slip (px ở cỡ gốc, dương là về phía trước). */
export const SLIP_SHIFT = [-6, 8, 2];
/** Cú phản sau từng kiểu slip: móc ngắn sau slip ra ngoài và sau cúi luồn, đấm thẳng tay sau khi slip vào trong. */
export const COUNTER_FRAMES = ['dragon_hook', 'dragon_crossRm', 'dragon_hook'] as const;

/** Bề ngang sàn nhìn thấy trên màn hẹp. */
/** Trộn hai màu #rrggbb theo tỉ lệ k (0: màu a, 1: màu b). */
export function mixHex(a: string, b: string, k: number): string {
  const p = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const t = Math.max(0, Math.min(1, k));
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}
/** Màn hẹp chỉ thấy chừng này đơn vị ngang quanh trận (camera đi theo). Nhỏ hơn thì nhân vật to hơn trên điện thoại. */
export const NARROW_VIEW_W = 520;
/** Phần đáy màn hẹp (px CSS) dành cho nút kỹ năng và bảng triệu hồi. */
export const NARROW_BOTTOM_UI = 170;
/** Phần đáy màn rộng (px CSS) mà sàn đấu không được lấn xuống. */
/** Thời gian quái bật lùi rồi trở lại chỗ cũ (ms trận). */
export const KNOCK_MS = 420;
export const WIDE_BOTTOM_UI = 150;
export const BOSS_INTRO_MS = 1500;
/** Boss Đấu trường gặp lần đầu trong phiên: đủ lâu để đọc nội tại và cách đánh. Chạm để bỏ qua. */
export const BOSS_MEET_MS = 5200;
/** Gặp lại con boss đó. */
export const BOSS_AGAIN_MS = 2200;
/** Mỏ vàng và thợ mỏ dùng chung tranh với trận thủ thành. */
export const LANE_MINE = 'lane-mine';
export const LANE_MINER = 'lane-miner';
export const ARENA_MINE_H = 112;
export const ARENA_MINER_SCALE = 0.62;
/** Quái thuộc Chương 2: trận có chúng thì dùng nền hang nham thạch. */
export const LAVA_UNITS: ReadonlySet<ForestUnitId> = new Set(['salamander', 'lavaGolem', 'infernoLord']);
/** Hai dòng quái Chương 5 và 6: khi luyện tập với chúng thì dùng sân của vùng đó. */
export const PACK_COURTS: readonly { court: Court; units: ReadonlySet<ForestUnitId> }[] = [
  { court: 'frost', units: new Set(['snowWolf', 'iceSprite', 'yeti', 'frostQueen']) },
  { court: 'desert', units: new Set(['scarab', 'mummy', 'scorpion', 'pharaoh']) },
];
export const packCourt = (units: readonly ForestUnitId[]): Court | null =>
  PACK_COURTS.find((p) => units.length > 0 && units.every((u) => p.units.has(u)))?.court ?? null;
/** Tỉ lệ phóng tranh nền để sân đá trong tranh phủ vùng đứng của trận. */
export const ARENA_BG_SCALE = 1.9;

/**
 * Trạng thái vẽ riêng của một tướng. Tướng địch (Viễn chinh) dùng lại toàn bộ hàm vẽ của tướng người chơi:
 * `withFoeView` đổi các trường này sang bản của tướng địch trong lúc vẽ và phát hiệu ứng.
 */
export interface HeroView {
  heroId: HeroId;
  level: number;
  heroRig: KaelRig;
  sheetHeroRig: HeroSheetRig | null;
  parryAt: number;
  parrySide: number;
  counterAt: number;
  counterSide: number;
  actionToken: number;
  lastCueT: number;
  saintSince: number;
  shAnimState: { anim: SheetHeroAnim; since: number };
  comboTally: { token: number; hits: number; total: number };
  lastRampageSfx: number;
}
export const VIEW_KEYS = [
  'heroId',
  'level',
  'heroRig',
  'sheetHeroRig',
  'parryAt',
  'parrySide',
  'counterAt',
  'counterSide',
  'actionToken',
  'lastCueT',
  'saintSince',
  'shAnimState',
  'comboTally',
  'lastRampageSfx',
] as const;
