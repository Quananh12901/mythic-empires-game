/** Kiểu dữ liệu của trận Săn boss. Toạ độ và bán kính tính bằng ô lưới, giờ theo đồng hồ riêng của boss. */
import type { SunMoveId } from '../../config/hunt';
import type { Pt } from './grid';
import type { Hazard } from './tideTypes';

/** Bộ khung cắt sẵn trong nhatthucFrames.json, mỗi bộ bốn dáng đánh số từ 0. */
export type SunRow = 'idle' | 'walk' | 'cut' | 'rise' | 'spin' | 'dash' | 'leap' | 'toss' | 'sun' | 'roar' | 'fall' | 'call';
export type SunFrame = `${SunRow}${0 | 1 | 2 | 3}`;
export type SunActId = SunMoveId | 'awaken' | 'weak';

/** Động tác đang làm. Mốc trong `poses` và `air` tính từ `start`. */
export interface SunAct {
  id: SunActId;
  start: number;
  end: number;
  poses: (readonly [from: number, frame: SunFrame])[];
  /** Độ cao khỏi mặt đất (px) ở từng mốc, giữa hai mốc thì trôi đều. */
  air?: (readonly [at: number, px: number])[];
}

export interface SunZone extends Hazard {
  id: number;
  move: SunMoveId;
  /** Nét vẽ riêng: nhát chém, vòng xoay, đường bay của lưỡi hái, đường lướt, vệt cháy, cú rơi, vòng lửa, đốm lửa, mặt trời đen, bóng tối toàn thực. */
  part: 'slash' | 'spin' | 'flight' | 'rush' | 'trail' | 'crash' | 'ring' | 'flare' | 'sun' | 'dark';
  mult: number;
  tickMult: number;
  ticks: number;
  nextTick: number;
  /** Động tác sinh ra vùng này: bị bỏ dở thì vùng chưa nổ cũng tan. */
  act: SunAct | null;
  /** Hất người trúng đòn ra chừng này ô. */
  push: number;
  stun: number;
  /** Nhát chém quét theo chiều nào. */
  side: 1 | -1;
}

/** Lưỡi hái đã ném: bay ra, quay tại chỗ, bay về. */
export interface SunBlade {
  id: number;
  /** Vũ khí thật; các lưỡi còn lại là lửa. */
  real: boolean;
  from: Pt;
  to: Pt;
  /** Lúc ném, lúc tới đầu xa, lúc bắt đầu về, lúc về tới tay. */
  at: readonly [number, number, number, number];
  /** Đã trúng ai ở lượt bay này. */
  seen: Set<number>;
  back: boolean;
  nextSpin: number;
}

/** Việc vừa xảy ra trên sân, để vẽ, phát tiếng và rung máy. Toạ độ của `hit` là px sân, còn lại là ô. */
export type SunEvent =
  | { type: 'act'; id: SunActId }
  | { type: 'strike'; zone: SunZone; tick: number; hits: number }
  | { type: 'hit'; x: number; y: number; damage: number; hero: boolean; tick: boolean }
  | { type: 'dash'; from: Pt; to: Pt; ms: number }
  | { type: 'leap' | 'land'; at: Pt }
  | { type: 'throw' | 'catch'; blade: SunBlade }
  | { type: 'phase'; phase: number }
  | { type: 'ward'; up: boolean }
  | { type: 'open'; on: boolean };
