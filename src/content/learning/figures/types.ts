/**
 * Hình minh họa của bài học. Khai báo bằng dữ liệu, `ui/panels/learning/figures/` vẽ ra.
 * `at` là số thứ tự mục `##` (từ 1) mà hình nằm trong đó.
 * Một ô viết gọn thành chuỗi "tranh|nhãn|chú thích"; `tranh` là tên trong pictures.ts, bỏ trống thì không có tranh.
 */
export type Cell = string;

export interface Curve {
  k: string;
  /** down: dốc xuống; up: dốc lên; vert: thẳng đứng. */
  d: 'down' | 'up' | 'vert';
}

/** Một đường kéo được bằng thanh trượt. `less`/`more`: điều xảy ra khi đường dịch trái/phải. */
export interface Move {
  k: string;
  name: string;
  less: string;
  more: string;
}

export type ModelId = 'moneyMaking' | 'waterPhases' | 'spiral' | 'stateMap' | 'societyLayers' | 'blockchain';

export type Figure = { at: number; title: string; note?: string } & (
  | { t: 'flow' | 'cycle' | 'cols' | 'time'; cells: Cell[] }
  /** Các tầng xếp chồng, tầng đầu ở trên cùng. `pyramid`: càng lên càng hẹp. */
  | { t: 'stack'; cells: Cell[]; pyramid?: boolean }
  /** Vòng lồng nhau, vòng đầu ở ngoài cùng. */
  | { t: 'nest'; cells: Cell[] }
  | { t: 'hub'; center: Cell; cells: Cell[] }
  | { t: 'bars'; unit: string; rows: [string, number][] }
  /** Hai bên của một cái cân hoặc bảng cân đối. */
  | { t: 'sides'; left: { name: string; cells: Cell[] }; right: { name: string; cells: Cell[] }; sign: string }
  /** Đồ thị cung cầu kéo được. `eq`: hai đường lấy giao điểm. */
  | { t: 'chart'; x: string; y: string; curves: Curve[]; eq: [string, string]; moves: Move[] }
  /** Mô phỏng AD–AS. `full`: thêm đủ bốn cú sốc và đường về dài hạn. */
  | { t: 'adas'; full?: boolean }
  | { t: 'model'; model: ModelId }
);

/** Hình của từng bài: mã bài → các hình. */
export type FigureSet = Record<string, Figure[]>;

export const flow = (at: number, title: string, cells: Cell[], note?: string): Figure => ({ t: 'flow', at, title, cells, note });
export const cycle = (at: number, title: string, cells: Cell[], note?: string): Figure => ({ t: 'cycle', at, title, cells, note });
export const cols = (at: number, title: string, cells: Cell[], note?: string): Figure => ({ t: 'cols', at, title, cells, note });
export const time = (at: number, title: string, cells: Cell[], note?: string): Figure => ({ t: 'time', at, title, cells, note });
export const stack = (at: number, title: string, cells: Cell[], pyramid = false, note?: string): Figure => ({ t: 'stack', at, title, cells, pyramid, note });
export const nest = (at: number, title: string, cells: Cell[], note?: string): Figure => ({ t: 'nest', at, title, cells, note });
export const hub = (at: number, title: string, center: Cell, cells: Cell[], note?: string): Figure => ({ t: 'hub', at, title, center, cells, note });
export const bars = (at: number, title: string, unit: string, rows: [string, number][], note?: string): Figure => ({ t: 'bars', at, title, unit, rows, note });
export const sides = (at: number, title: string, left: [string, ...Cell[]], sign: string, right: [string, ...Cell[]], note?: string): Figure => ({
  t: 'sides', at, title, sign, note, left: { name: left[0], cells: left.slice(1) }, right: { name: right[0], cells: right.slice(1) },
});
export const chart = (at: number, title: string, x: string, y: string, curves: Curve[], eq: [string, string], moves: Move[], note?: string): Figure => ({ t: 'chart', at, title, x, y, curves, eq, moves, note });
export const model = (at: number, title: string, id: ModelId, note?: string): Figure => ({ t: 'model', at, title, model: id, note });
