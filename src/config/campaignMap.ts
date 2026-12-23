import { ADVENTURE_MAX_STAGE, type AdventureChapterNo } from './campaign';

/**
 * Bản đồ chiến dịch: tranh `assets/campaign/world_road.webp` do Gemini vẽ, sáu vùng từ trái sang phải khớp sáu chương.
 * Mọi toạ độ là phần trăm bề ngang và bề cao của tranh, nên hiện ở cỡ nào cũng đúng chỗ.
 */
export const CAMPAIGN_MAP = { src: 'assets/campaign/world_road.webp', ratio: 2 } as const;

export interface MapPoint {
  x: number;
  y: number;
}

/** Đường đi vẽ sẵn trong tranh, theo thứ tự từ bìa rừng tới cổng vàng. Ải nằm trên các điểm có `stage`. */
export const ROAD: readonly (MapPoint & { stage?: number })[] = [
  { x: 0, y: 89 },
  { x: 4.2, y: 86.2, stage: 1 },
  { x: 8.6, y: 81 },
  { x: 11, y: 73.5, stage: 2 },
  { x: 10.4, y: 65 },
  { x: 8.6, y: 58.5, stage: 3 },
  { x: 6.2, y: 51.5 },
  { x: 5.4, y: 43.5, stage: 4 },
  { x: 6.8, y: 35.5 },
  { x: 11.2, y: 30, stage: 5 },
  { x: 15.5, y: 28.6 },
  { x: 19.6, y: 30.8, stage: 6 },
  { x: 23.4, y: 35.6 },
  { x: 25.4, y: 43.2, stage: 7 },
  { x: 24.2, y: 50.5 },
  { x: 21.9, y: 57.6, stage: 8 },
  { x: 21.5, y: 66 },
  { x: 23.8, y: 73.4, stage: 9 },
  { x: 27.2, y: 76.6 },
  { x: 31.2, y: 77.2, stage: 10 },
  { x: 35.4, y: 75.2 },
  { x: 38.8, y: 70.4, stage: 11 },
  { x: 40.2, y: 62.6 },
  { x: 39.4, y: 54.8, stage: 12 },
  { x: 37.6, y: 48 },
  { x: 36.9, y: 41, stage: 13 },
  { x: 38.4, y: 34.6 },
  { x: 41.6, y: 30.8, stage: 14 },
  { x: 45, y: 29.5 },
  { x: 48.6, y: 29.8, stage: 15 },
  { x: 52.2, y: 31.8 },
  { x: 55.6, y: 36, stage: 16 },
  { x: 57.7, y: 41.8 },
  { x: 58, y: 48.4, stage: 17 },
  { x: 56.4, y: 55.6 },
  { x: 54.4, y: 62.4, stage: 18 },
  { x: 54.2, y: 69 },
  { x: 56.2, y: 75.6, stage: 19 },
  { x: 59.6, y: 79.8 },
  { x: 63.6, y: 81.4, stage: 20 },
  { x: 67.4, y: 80.8 },
  { x: 71.4, y: 77.6, stage: 21 },
  { x: 74.8, y: 73.6 },
  { x: 76.2, y: 66, stage: 22 },
  { x: 75, y: 57.4 },
  { x: 72.6, y: 51.6 },
  { x: 71.3, y: 44, stage: 23 },
  { x: 71.6, y: 36.8 },
  { x: 74, y: 32 },
  { x: 77.6, y: 29, stage: 24 },
  { x: 80.4, y: 27.9 },
  { x: 83.6, y: 28.2, stage: 25 },
  { x: 87, y: 30.6 },
  { x: 90.6, y: 34.8, stage: 26 },
  { x: 93.2, y: 40.4 },
  { x: 94, y: 47.4, stage: 27 },
  { x: 92.6, y: 55 },
  { x: 89.6, y: 61.6, stage: 28 },
  { x: 87.6, y: 67.4 },
  { x: 87.6, y: 73.4, stage: 29 },
  { x: 89, y: 78 },
  { x: 93.9, y: 83.6, stage: 30 },
];

const NODES = new Map(ROAD.filter((p) => p.stage).map((p) => [p.stage!, p as MapPoint]));

export const stageNode = (id: number): MapPoint => NODES.get(Math.min(ADVENTURE_MAX_STAGE, Math.max(1, id)))!;

/** Tâm tên vùng (nằm sát mép trên của tranh) và khoảng ngang mà vùng chiếm, theo phần trăm. */
export const CHAPTER_LABELS: Record<AdventureChapterNo, { x: number; from: number; to: number }> = {
  1: { x: 9, from: 0, to: 17 },
  2: { x: 25.5, from: 17, to: 34.5 },
  3: { x: 42.5, from: 34.5, to: 50 },
  4: { x: 58, from: 50, to: 66 },
  5: { x: 74.5, from: 66, to: 83.5 },
  6: { x: 91.5, from: 83.5, to: 100 },
};

const at = (p: MapPoint) => `${(p.x * CAMPAIGN_MAP.ratio).toFixed(2)} ${p.y.toFixed(2)}`;

/**
 * Đường cong trơn qua các điểm từ đầu bản đồ tới ải `upTo` (hoặc tới cuối), trong hệ toạ độ viewBox "0 0 200 100".
 * Nối bằng Catmull-Rom đổi sang Bezier để bám sát con đường trong tranh.
 */
export function roadPath(upTo = ADVENTURE_MAX_STAGE): string {
  const end = ROAD.findIndex((p) => p.stage === upTo);
  const pts = ROAD.slice(0, end < 0 ? ROAD.length : end + 1);
  let d = `M${at(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const [p1, p2] = [pts[i], pts[i + 1]];
    const p3 = pts[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${at(c1)} ${at(c2)} ${at(p2)}`;
  }
  return d;
}

export type TokenSide = 'top' | 'right' | 'bottom' | 'left';

/** Khoảng từ tâm ô tới tâm mặt tướng, tính theo phần trăm bề cao bản đồ. */
const TOKEN_GAP = 13;
/** Tâm mặt tướng cách mép bản đồ ít nhất chừng này, đủ cho nửa khung ảnh. */
const EDGE = 5;
const SIDES: readonly [TokenSide, number, number][] = [
  ['top', 0, -1],
  ['right', 1, 0],
  ['left', -1, 0],
  ['bottom', 0, 1],
];

/** Phía đặt mặt tướng cạnh ô đang đánh: phía xa các ô khác nhất, không ra ngoài bản đồ và không đè lên tên chương ở trên cùng. */
export function tokenSide(stage: number): TokenSide {
  const at = stageNode(stage);
  const others = [...NODES].filter(([id]) => id !== stage).map(([, p]) => p);
  let best: TokenSide = 'top';
  let bestRoom = -1;
  for (const [side, dx, dy] of SIDES) {
    const x = at.x * CAMPAIGN_MAP.ratio + dx * TOKEN_GAP;
    const y = at.y + dy * TOKEN_GAP;
    if (x < EDGE || x > 100 * CAMPAIGN_MAP.ratio - EDGE || y < 24 || y > 93) continue;
    const room = Math.min(...others.map((p) => Math.hypot(p.x * CAMPAIGN_MAP.ratio - x, p.y - y)));
    // Chênh nhau không đáng kể thì giữ phía đứng trước trong danh sách.
    if (room > bestRoom + 1.5) {
      best = side;
      bestRoom = room;
    }
  }
  return best;
}
