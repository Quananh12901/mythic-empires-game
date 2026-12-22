/**
 * Điểm tranh chấp của Công thành và Đấu người chơi: ba điểm giữa sân, mỗi ngả một điểm, thay cho mỏ vàng.
 * Tháp canh cho vàng đều, làng cho thêm lính, trại lính trung lập phải hạ xong thì lính trong trại theo phe đó.
 */
import { FORT_FIELD, type FortRoute } from './fort';

export type OutpostKind = 'watch' | 'camp' | 'village';

export interface OutpostDef {
  name: string;
  route: FortRoute;
  x: number;
  desc: string;
}

/** Nằm ngoài tầm bắn của phần lớn công sự địch (công sự bắt đầu từ khoảng x = 1570 trên sân 2600). */
export const OUTPOST_DEFS: Record<OutpostKind, OutpostDef> = {
  watch: { name: 'Tháp Canh', route: 0, x: 1060, desc: 'Cho vàng đều khi giữ được.' },
  camp: { name: 'Trại Lính', route: 1, x: 1170, desc: 'Hạ trại thì ba lính theo phe hạ. Trại mở lại sau 70 giây.' },
  village: { name: 'Làng', route: 2, x: 1060, desc: 'Cứ 30 giây góp một lính, không tốn vàng.' },
};
export const OUTPOST_KINDS = Object.keys(OUTPOST_DEFS) as OutpostKind[];

export const OUTPOST = {
  startGold: 350,
  /** Vàng tự có mỗi giây của mỗi bên, để bên mất hết điểm vẫn gượng dậy được. */
  passiveGoldPerSec: 12,
  /** Tháp canh nộp vàng theo từng lượt. */
  watchGold: 27,
  watchEveryMs: 3000,
  villageEveryMs: 30_000,
  campTroops: 3,
  campResetMs: 70_000,
  /** Máu trại, sức bắn (nhân theo cấp trận), nhịp và tầm bắn. */
  campHp: 2600,
  campDmg: 60,
  campShotMs: 1200,
  campRange: 240,
  /** Đứng trong vùng này (cùng ngả) thì tính là đang chiếm. */
  radius: 130,
  /** Một người chiếm một điểm trống mất chừng này; thêm người thì nhanh hơn, tối đa bằng `maxHands` người. */
  captureMs: 5000,
  maxHands: 4,
  handBonus: 0.35,
  /** Phần giá lính nhận lại khi hạ lính địch, và phần giá công sự khi phá công sự. */
  killShare: 0.22,
  fortShare: 0.45,
  guardGold: 60,
  /** Pháo đài máy chỉ thu được chừng này phần vàng (nhân thêm theo cấp); Đấu người chơi thì hai bên như nhau. */
  siegeFoeShare: 0.5,
};

/** Trại mạnh dần theo cấp trận (1..100). */
export const campScale = (level: number): number => 1 + (Math.max(1, Math.min(100, level)) - 1) * 0.045;

export interface Outpost {
  kind: OutpostKind;
  x: number;
  y: number;
  owner: 'ally' | 'enemy' | null;
  /** Mức chiếm từ -1 (địch giữ trọn) tới 1 (ta giữ trọn). */
  progress: number;
  /** Hai bên cùng đứng trong vùng: không ai chiếm được. */
  contested: boolean;
  hp: number;
  maxHp: number;
  hurtAt: number;
  /** Lượt vàng, lính, phát bắn kế tiếp; với trại đã bị hạ là lúc mở lại. */
  next: number;
}

export function makeOutposts(level: number): Outpost[] {
  const hp = Math.round(OUTPOST.campHp * campScale(level));
  return OUTPOST_KINDS.map((kind) => {
    const d = OUTPOST_DEFS[kind];
    return { kind, x: d.x, y: FORT_FIELD.rowY[d.route], owner: null, progress: 0, contested: false, hp: kind === 'camp' ? hp : 0, maxHp: kind === 'camp' ? hp : 0, hurtAt: -1e9, next: 0 };
  });
}
