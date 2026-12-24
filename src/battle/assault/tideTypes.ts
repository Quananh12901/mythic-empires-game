/** Kiểu dữ liệu của Thú triều: đợt quái, boss, vùng chiêu. Toạ độ và bán kính của vùng tính bằng ô lưới. */
import type { BossId, BossMoveDef, BossSkillId } from '../../config/bosses';
import type { BeastId, TideWave } from '../../config/tide';
import type { GuardPost } from '../../systems/garrison';
import type { DefenseUnit, GuardFoe } from '../defense/types';
import type { Pt } from './grid';
import type { RaidBuilding } from './types';

/** Một con còn ở ngoài bìa rừng, chờ tới lượt. */
export interface TideSpawn {
  at: number;
  id: BeastId | BossId;
  boss: boolean;
  angle: number;
  /** Lệch sang hai bên so với hướng tràn tới (ô). */
  side: number;
  wave: number;
}

/** Vòng an toàn trong một vùng lớn. */
export interface SafeTile extends Pt {
  r: number;
  /** Vòng này đi theo boss. */
  onBoss?: boolean;
}

/** Hình của một vùng chiêu, đủ để vẽ. */
export interface ZoneShape extends Pt {
  shape: 'circle' | 'ring' | 'line';
  /** Bán kính; với vệt thẳng là nửa bề ngang. */
  r: number;
  /** Vành khăn: bán kính trong. */
  inner?: number;
  /** Vệt thẳng: hướng (radian theo ô lưới) và chiều dài tính từ (x, y). */
  angle?: number;
  len?: number;
  safe?: SafeTile[];
}

/** Động tác boss đang làm. */
export interface TideAct {
  move: BossMoveDef;
  start: number;
  hitAt: number;
  end: number;
}

export interface TideZone extends ZoneShape {
  id: number;
  /** Mã đơn vị của boss. */
  by: number;
  boss: BossId;
  move: BossSkillId;
  mult: number;
  warnAt: number;
  hitAt: number;
  endAt: number;
  struck: boolean;
  ticks: number;
  /** Vùng đọng lại: cứ `every` ms trúng thêm một lần với hệ số `tickMult`. */
  every?: number;
  tickMult?: number;
  nextTick?: number;
  /** Động tác sinh ra vùng này. Động tác bị bỏ dở thì vùng chưa nổ cũng tan. */
  act?: TideAct;
  /** Các vùng của cùng một chiêu dùng chung sổ này để mỗi người chỉ trúng một lần. */
  seen?: Set<number>;
  /** Chỗ đặt vùng, chọn đúng lúc vùng hiện ra. */
  place?: () => Pt | null;
  /** Bám theo một người (mã như `DefenseUnit.target`), tốc độ ô mỗi giây. */
  chase?: { key: number; speed: number };
  /** Hút người vào giữa. */
  pull?: { speed: number; reach: number };
  /** Vùng phủ cả một góc làng: công trình chỉ chịu một phần nhỏ. */
  wide?: boolean;
  onHit?: (f: GuardFoe, tick: number) => void;
  onHouse?: (b: RaidBuilding) => void;
  onStrike?: () => void;
}

export interface TideBoss {
  unit: DefenseUnit;
  id: BossId;
  wave: number;
  phase: number;
  act: TideAct | null;
  /** Lúc hồi xong từng chiêu. */
  ready: Map<BossSkillId, number>;
  nextMove: number;
  last: BossSkillId | null;
  braceUntil: number;
  /** Đang tan vào bóng tối: không ai đánh trúng. */
  hiddenUntil: number;
  stunUntil: number;
  stunFreeAt: number;
}

/** Người đang bị kéo hoặc hất đi. */
export interface TideShove {
  who: GuardFoe;
  from: Pt;
  to: Pt;
  start: number;
  end: number;
}

export interface TideState {
  readonly seed: number;
  readonly rand: () => number;
  /** Đợt gần nhất đã kéo tới, và số đợt đã quét sạch (điểm của trận). */
  wave: number;
  cleared: number;
  /** Đợt kế tiếp và lúc nó tới. */
  next: TideWave;
  nextAt: number;
  warned: boolean;
  queue: TideSpawn[];
  /** Quái nào thuộc đợt nào. */
  readonly waveOf: Map<number, number>;
  /** Quái đã đứng dậy một lần và quái đã tính vào số bị hạ. */
  readonly risen: Set<number>;
  readonly counted: Set<number>;
  kills: number;
  bossKills: number;
  bosses: TideBoss[];
  zones: TideZone[];
  shoves: TideShove[];
  zoneSeq: number;
  /** Chỗ Phó tướng đang chạy tới để tránh vùng. */
  readonly fleeing: Map<number, Pt>;
  /** Chỗ gác của từng lính lúc vào trận, để lính gục quay lại sau khi hạ boss. */
  posts: { unit: number; post: GuardPost }[];
  tallyAt: number;
}
