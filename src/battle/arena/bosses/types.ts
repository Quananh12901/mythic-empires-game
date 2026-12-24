/** Kiểu dữ liệu của boss Đấu trường: trạng thái boss, vùng chiêu trên sàn, vật boss dựng, tầng lạnh và ấn nguyền. */
import type { BossId, BossMoveDef, BossSkillId } from '../../../config/bosses';
import type { BattleSim } from '../../BattleSim';
import type { AllyHeroUnit, Unit, UnitAction } from '../types';

export interface Pt {
  x: number;
  y: number;
}

/**
 * Hình vùng chiêu. Khoảng cách tính trên sàn như mọi đòn khác: chiều sâu (y) nhân 2.
 * - circle: hình tròn bán kính r.
 * - ring: vành khăn từ `inner` tới r. Đứng trong lòng vành thì không trúng.
 * - line: dải từ (x, y) theo góc `angle` (góc trên sàn), dài `len`, nửa bề rộng r.
 * - column: cột dọc hết chiều sâu sàn, nửa bề rộng r.
 * - field: cả sân, trừ các vòng `safe` và khe `gap`.
 */
export type ZoneShape = 'circle' | 'ring' | 'line' | 'column' | 'field';

export interface SafeSpot extends Pt {
  r: number;
  /** Bám theo boss (mắt bão). */
  onBoss?: boolean;
  /** Vô Minh: số ghi trong vòng, và vòng đúng. */
  label?: string;
  right?: boolean;
}

export interface BossZone {
  id: number;
  /** Boss tung chiêu. */
  by: number;
  skill: BossSkillId;
  shape: ZoneShape;
  x: number;
  y: number;
  r: number;
  inner?: number;
  angle?: number;
  len?: number;
  safe?: SafeSpot[];
  gap?: { x: number; r: number };
  /** Hiện cảnh báo, chạm, và hết (vùng còn đọng lại thì hết sau lúc chạm). */
  warnAt: number;
  hitAt: number;
  endAt: number;
  /** Vùng đọng: chạm mỗi chừng này ms, hệ số mỗi nhịp. */
  every?: number;
  nextTick?: number;
  tickMult?: number;
  mult: number;
  /** Đã nổ cú chính, và số nhịp đọng đã cắn. */
  struck: boolean;
  ticks: number;
  /** Động tác của boss: bị ngắt giữa chừng (vỡ thế, dừng hình) thì vùng chưa nổ tan mất. Thiếu: vùng tự sống tiếp. */
  act?: UnitAction;
  /** Chọn chỗ lúc cảnh báo hiện (chiêu rơi lần lượt theo chân tướng). */
  place?: () => Pt | null;
  /** Bám theo mục tiêu tới lúc chạm (mã tướng hoặc Phó tướng), với tốc độ px/giây; Infinity là dính chặt. */
  chase?: { id: number; speed: number };
  /** Câu đố: vòng mà tướng tự động đoán bừa (chỉ người chơi mới tính ra đáp án). */
  guess?: number;
  /** Kéo người trong bán kính `reach` về tâm (px/giây) từ lúc cảnh báo tới lúc hết. */
  pull?: { speed: number; reach: number };
  /** Các vùng chung một lượt: mỗi người chỉ trúng một lần. */
  seen?: Set<number>;
  /** Việc làm thêm khi trúng một người (trói, tầng lạnh...). `who.kind` cho biết tướng hay Phó tướng. */
  onHit?: (who: Victim, tick: number) => void;
  /** Chạy một lần lúc cú chính nổ, kể cả khi không trúng ai. */
  onStrike?: () => void;
}

/** Người bị boss đánh: tướng và thức thần (Unit), hoặc Phó tướng. */
export type Victim = { kind: 'unit'; u: Unit } | { kind: 'ally'; u: AllyHeroUnit };

export interface BossState {
  id: BossId;
  phase: 1 | 2 | 3;
  /** Công và nhịp đánh gốc, trước khi nhân theo giai đoạn. */
  baseAtk: number;
  baseInterval: number;
  /** Hệ số công từ nội tại (Thu Hồn). */
  rage: number;
  poise: number;
  poiseMax: number;
  poiseLockUntil: number;
  /** Giáp Thế: lượng sát thương vừa nhận, vơi dần theo thời gian (tính tới mốc `flowAt`). */
  flow: number;
  flowAt: number;
  /** Vỡ thế: quỵ tới mốc này. */
  brokenUntil: number;
  /** Gồng sang giai đoạn mới tới mốc này. */
  braceUntil: number;
  /** Biến mất (Bước Bóng, Dạ Hành) tới mốc này: không bị nhắm, không trúng đòn. */
  hiddenUntil: number;
  /** Đứng im (nguội đá) tới mốc này. */
  idleUntil: number;
  /** Mốc dùng lại từng chiêu, mốc sớm nhất cho chiêu kế và chiêu vừa dùng. */
  ready: Record<string, number>;
  nextMove: number;
  lastMove: BossSkillId | null;
  /** Thanh chỉ số riêng (nhiệt, linh hồn, số Tâm Rễ còn sống...). */
  gauge: number;
  /** Lần cuối từng người bị gai hoặc lửa của boss làm bị thương. */
  sting: Record<number, number>;
  /** Biến riêng của từng boss. Mốc giờ trận phải có tên kết thúc bằng At hoặc Until: sân dừng hình thì chúng được lùi theo. */
  memo: Record<string, number>;
}

/** Vật boss dựng trên sân: đứng yên, không đánh, vỡ thì mất. */
export interface BossProp {
  kind: 'heart' | 'jar';
  /** Boss dựng nó. */
  by: number;
}

/** Tầng lạnh và ấn nguyền trên một tướng. */
export interface HexState {
  cold: number;
  coldUntil: number;
  /** Vừa tan băng: chưa bị phủ lạnh tiếp tới mốc này. */
  coldImmuneUntil: number;
  curse: number;
  curseUntil: number;
}

/** Người đang bị kéo hoặc đẩy: trượt tới đích trong một khoảng ngắn. */
export interface Shove {
  who: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  start: number;
  end: number;
}

/** Sự kiện hiển thị nhỏ của boss. */
export type BossFxKind =
  | 'vanish'
  | 'appear'
  | 'heartGrow'
  | 'heartHeal'
  | 'heartBreak'
  | 'jarRise'
  | 'jarBreak'
  | 'thorn'
  | 'burn'
  | 'soul'
  | 'soulFree'
  | 'overheat'
  | 'cool'
  | 'cold'
  | 'freeze'
  | 'reflect'
  | 'cocoon'
  | 'cocoonBreak'
  | 'curse'
  | 'drain'
  | 'silence'
  | 'pull'
  | 'riddleRight'
  | 'riddleWrong'
  | 'summon';

/** Ảnh chụp hình học của một vùng, đủ để vẽ cú nổ. */
export interface ZoneShot {
  shape: ZoneShape;
  x: number;
  y: number;
  r: number;
  inner?: number;
  angle?: number;
  len?: number;
  safe?: SafeSpot[];
  gap?: { x: number; r: number };
}

export type BossEvent =
  /** Bắt đầu một chiêu; `ms` là thời gian tới lúc chạm. */
  | { type: 'bossMove'; t: number; unit: number; move: BossSkillId; ms: number }
  /** Một vùng vừa nổ (`tick` 0) hoặc vùng đọng vừa cắn thêm một nhịp. */
  | { type: 'bossStrike'; t: number; unit: number; move: BossSkillId; tick: number; hits: number; zone: ZoneShot }
  | { type: 'bossPhase'; t: number; unit: number; phase: 2 | 3; name: string; cry: string }
  /** Thế vỡ (`on`) hoặc boss đứng dậy. */
  | { type: 'bossBreak'; t: number; unit: number; on: boolean; ms: number }
  | { type: 'bossFx'; t: number; unit: number; fx: BossFxKind; x: number; y: number; toX?: number; toY?: number; amount?: number }
  /** Vô Minh ra câu hỏi. */
  | { type: 'bossRiddle'; t: number; unit: number; text: string; ms: number };

/** Bộ móc của từng boss. Mã chung (core.ts) gọi, không hỏi tên boss. */
export interface BossKit {
  /** Ra sân. */
  init?(sim: BattleSim, u: Unit): void;
  /** Mỗi bước, khi boss còn sống và sân không dừng hình. */
  tick?(sim: BattleSim, u: Unit, dt: number): void;
  /** Có dùng được chiêu này lúc này không (ngoài hồi chiêu và giai đoạn). */
  can?(sim: BattleSim, u: Unit, m: BossMoveDef, target: Unit | AllyHeroUnit): boolean;
  /** Tung chiêu: đặt vùng trên sàn. Trả về ms cộng thêm vào động tác nếu cần. */
  cast(sim: BattleSim, u: Unit, m: BossMoveDef, a: UnitAction, target: Unit | AllyHeroUnit): number | void;
  /** Vừa sang giai đoạn mới. */
  onPhase?(sim: BattleSim, u: Unit, phase: 2 | 3): void;
  /** Hệ số sát thương boss nhận. */
  taken?(sim: BattleSim, u: Unit): number;
  /** Đang hở sườn theo nội tại (nguội đá): giáp Thế không còn tác dụng. */
  exposed?(sim: BattleSim, u: Unit): boolean;
  /** Vừa vỡ thế. */
  onBreak?(sim: BattleSim, u: Unit): void;
  /** Đòn của boss vừa trúng một người (không tính bị đỡ). */
  onLand?(sim: BattleSim, u: Unit, who: Victim, lingering: boolean): void;
  /** Hệ số sát thương boss gây lên một người (ấn nguyền). */
  dealt?(sim: BattleSim, u: Unit, who: Victim): number;
  /** Có người đánh cận chiến trúng boss. `dmg` là sát thương vừa gây. */
  onTouched?(sim: BattleSim, u: Unit, who: Victim, dmg: number): void;
  /** Khiên của boss vừa bị đánh vỡ. */
  onShieldBroken?(sim: BattleSim, u: Unit): void;
  /** Có người vừa gục trên sân. */
  onDeathNear?(sim: BattleSim, u: Unit, dead: Pt): void;
  /** Phần máu khi đứng dậy (boss có hồi sinh). */
  riseHp?(sim: BattleSim, u: Unit): number;
  /** Vừa đứng dậy sau khi gục. */
  onRise?(sim: BattleSim, u: Unit): void;
  /** Vật của boss vừa vỡ. */
  onPropDown?(sim: BattleSim, u: Unit, prop: Unit): void;
}
