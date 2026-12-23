/**
 * Quân công thành: sáu loại lính chỉ ra trận ở chế độ Đánh làng. Phe nào cũng dùng được, mở theo cấp Doanh trại.
 * Để riêng khỏi TROOP_DEFS (lính của năm phe) vì các trận khác và trận thủ của người chơi đếm đúng 20 loại lính ấy.
 */
import type { TroopDef } from './army';
import type { ResourceType } from '../core/types';

export type SiegeTroopId = 'phathanh' | 'khonglo' | 'daotac' | 'khicau' | 'phapsulua' | 'hoaphuong';

export interface SiegeTroopDef extends TroopDef {
  id: SiegeTroopId;
  civ: null;
  /** Cấp Doanh trại cao nhất phải đạt để gọi được. */
  unlock: number;
  /** Tài nguyên phụ khi nâng cấp (lính của phe lấy theo phe). */
  resource: ResourceType;
  /** Một câu nói cách dùng, hiện ở bảng Quân đoàn và bảng xếp quân. */
  hint: string;
}

export const SIEGE_TROOP_DEFS: readonly SiegeTroopDef[] = [
  {
    kind: 20,
    id: 'phathanh',
    civ: null,
    name: 'Lính Thuốc Nổ',
    role: 'Phá tường',
    hint: 'Ôm thùng thuốc chạy tới bức tường gần nhất rồi cho nổ, mở đường cho cả đoàn.',
    color: 0xff8a3c,
    base: { hp: 150, atk: 60, def: 6, heal: 0 },
    summon: {},
    guardShare: 0,
    melee: true,
    windupMs: 260,
    actionMs: 520,
    cooldownMs: 1200,
    unlock: 1,
    resource: 'stone',
  },
  {
    kind: 21,
    id: 'khonglo',
    civ: null,
    name: 'Khổng Lồ',
    role: 'Đỡ đòn',
    hint: 'Rất nhiều máu, đi chậm, chỉ nhắm vào công trình phòng thủ. Thả trước để hút đạn.',
    color: 0xd8a46a,
    base: { hp: 1900, atk: 62, def: 30, heal: 0 },
    summon: {},
    guardShare: 0,
    taunt: true,
    melee: true,
    windupMs: 460,
    actionMs: 820,
    cooldownMs: 1900,
    unlock: 3,
    resource: 'wood',
  },
  {
    kind: 22,
    id: 'daotac',
    civ: null,
    name: 'Đạo Tặc',
    role: 'Cướp của',
    hint: 'Chạy nhanh nhất, ưu tiên mỏ và kho. Đánh các công trình ấy đau gấp đôi.',
    color: 0x7fd66b,
    base: { hp: 210, atk: 30, def: 8, heal: 0 },
    summon: {},
    guardShare: 0,
    melee: true,
    windupMs: 220,
    actionMs: 440,
    cooldownMs: 800,
    unlock: 1,
    resource: 'wood',
  },
  {
    kind: 23,
    id: 'khicau',
    civ: null,
    name: 'Khinh Khí Cầu',
    role: 'Thả bom',
    hint: 'Bay chậm qua tường, thả bom xuống công trình phòng thủ. Sợ Tháp Tên và Nỏ Thần.',
    color: 0xff6b5a,
    base: { hp: 820, atk: 190, def: 10, heal: 0 },
    summon: {},
    guardShare: 0,
    melee: false,
    windupMs: 380,
    actionMs: 760,
    cooldownMs: 3000,
    flying: true,
    unlock: 6,
    resource: 'wood',
  },
  {
    kind: 24,
    id: 'phapsulua',
    civ: null,
    name: 'Pháp Sư Lửa',
    role: 'Đánh lan',
    hint: 'Ném cầu lửa từ xa, nổ lan sang công trình bên cạnh. Máu ít, nên đi sau Khổng Lồ.',
    color: 0xff9a3a,
    base: { hp: 270, atk: 84, def: 8, heal: 0 },
    summon: {},
    guardShare: 0,
    melee: false,
    windupMs: 380,
    actionMs: 660,
    cooldownMs: 1500,
    unlock: 10,
    resource: 'stone',
  },
  {
    kind: 25,
    id: 'hoaphuong',
    civ: null,
    name: 'Hỏa Phượng',
    role: 'Phun lửa',
    hint: 'Chim thần bay qua tường, phun lửa cháy cả một vùng. Tốn nhiều chỗ quân nhất.',
    color: 0xffc04a,
    base: { hp: 2900, atk: 165, def: 26, heal: 0 },
    summon: {},
    guardShare: 0,
    melee: false,
    windupMs: 400,
    actionMs: 760,
    cooldownMs: 1700,
    flying: true,
    unlock: 15,
    resource: 'stone',
  },
];

export const SIEGE_TROOP_IDS: readonly SiegeTroopId[] = SIEGE_TROOP_DEFS.map((d) => d.id);

/** Mã kind đầu tiên của quân công thành. */
export const SIEGE_KIND_FROM = SIEGE_TROOP_DEFS[0].kind;

export const isSiegeKind = (kind: number): boolean => kind >= SIEGE_KIND_FROM && kind < SIEGE_KIND_FROM + SIEGE_TROOP_DEFS.length;

export const siegeTroopDef = (kind: number): SiegeTroopDef | undefined => SIEGE_TROOP_DEFS[kind - SIEGE_KIND_FROM];

/** Cấp Doanh trại cần có để gọi loại lính này; 0 với lính của phe. */
export const unlockLevel = (kind: number): number => siegeTroopDef(kind)?.unlock ?? 0;
