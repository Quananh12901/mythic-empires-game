/**
 * Địa thế: mỗi vùng ở Tháp, Vượt ải và Lãnh thổ có một hiện tượng tự nhiên riêng.
 * Vòng tròn báo trước hiện trên sàn, sau đó tác động lên mọi người đứng trong vòng, cả ta lẫn địch.
 * Người chơi né ra hoặc dụ quái vào. Địa thế không kết liễu ai: máu luôn còn ít nhất 1.
 */
import type { Court } from './courts';

export type TerrainId = 'forest' | 'mine' | 'desert' | 'frost' | 'inferno' | 'sky' | 'shadow';

export interface TerrainDef {
  name: string;
  /** Câu ngắn hiện lúc vào trận. */
  hint: string;
  court: Court;
  color: number;
  /** Số vòng mỗi lần và bán kính ngang (px sân; bán kính dọc bằng một nửa). */
  spots: number;
  radius: number;
  /** Thời gian báo trước. */
  warnMs: number;
  everyMs: number;
  /** Phần máu tối đa bị mất (âm là hồi máu). */
  hpPct: number;
  stunMs: number;
  rootMs: number;
}

export const TERRAIN_FIRST_MS = 5000;
/** Boss và tướng địch chịu ít hơn, và không bị choáng hay trói. */
export const TERRAIN_BOSS_K = 0.4;

export const TERRAINS: Record<TerrainId, TerrainDef> = {
  forest: { name: 'Suối Linh Lâm', hint: 'Vòng xanh hồi máu cho mọi người đứng trong đó. Giành chỗ trước quái.', court: 'forest', color: 0x7dff8a, spots: 1, radius: 105, warnMs: 1700, everyMs: 10_000, hpPct: -0.07, stunMs: 0, rootMs: 0 },
  mine: { name: 'Tinh thể rơi', hint: 'Tinh thể rơi vào vòng sáng, gây sát thương và choáng.', court: 'mine', color: 0x6fd0ff, spots: 2, radius: 78, warnMs: 1400, everyMs: 9000, hpPct: 0.06, stunMs: 500, rootMs: 0 },
  desert: { name: 'Hố cát lún', hint: 'Hố cát giữ chân mọi người đứng trong vòng.', court: 'desert', color: 0xffc766, spots: 1, radius: 125, warnMs: 1500, everyMs: 9000, hpPct: 0.03, stunMs: 0, rootMs: 1600 },
  frost: { name: 'Gió băng', hint: 'Gió băng đóng băng mọi người đứng trong vòng.', court: 'frost', color: 0xa8ecff, spots: 1, radius: 100, warnMs: 1500, everyMs: 9500, hpPct: 0.03, stunMs: 1000, rootMs: 0 },
  inferno: { name: 'Dung nham phun', hint: 'Dung nham phun lên từ vòng đỏ, gây sát thương lớn.', court: 'inferno', color: 0xff7a3c, spots: 2, radius: 85, warnMs: 1400, everyMs: 9000, hpPct: 0.08, stunMs: 0, rootMs: 0 },
  sky: { name: 'Thiên lôi', hint: 'Ba tia sét đánh xuống ba vòng nhỏ. Để ý chỗ đứng.', court: 'sky', color: 0xc6b2ff, spots: 3, radius: 62, warnMs: 1200, everyMs: 8000, hpPct: 0.06, stunMs: 250, rootMs: 0 },
  // Cùng số liệu với hố cát, chỉ khác tên và cảnh.
  shadow: { name: 'Vũng bóng', hint: 'Bóng tối trồi lên từ vòng tím, giữ chân mọi người đứng trong đó.', court: 'shadow', color: 0xb08cff, spots: 1, radius: 125, warnMs: 1500, everyMs: 9000, hpPct: 0.03, stunMs: 0, rootMs: 1600 },
};

/** Tháp: mỗi 10 tầng một vùng. Hai tầng đầu chưa có địa thế để người mới làm quen. */
const TOWER_ZONES: readonly TerrainId[] = ['forest', 'mine', 'desert', 'frost', 'inferno', 'sky'];
export function towerZone(floor: number): TerrainId {
  return TOWER_ZONES[Math.max(0, Math.min(TOWER_ZONES.length - 1, Math.floor((floor - 1) / 10)))];
}
export const towerTerrain = (floor: number): TerrainId | null => (floor < 3 ? null : towerZone(floor));

/** Vượt ải: theo chương. Ải 1, 2 chưa có địa thế. */
const CHAPTER_ZONES: Record<number, TerrainId> = { 1: 'forest', 2: 'shadow', 3: 'inferno', 4: 'sky', 5: 'frost', 6: 'desert' };
export const chapterZone = (chapter: number): TerrainId => CHAPTER_ZONES[chapter] ?? 'forest';
export const campaignTerrain = (id: number, chapter: number): TerrainId | null => (id < 3 ? null : chapterZone(chapter));

/** Lãnh thổ: theo loại ô. Ô làng đánh ở sân nhà, không có địa thế. */
export function tileZone(t: { terrain: string; region: string }): TerrainId | null {
  if (t.region === 'hang') return 'inferno';
  if (t.terrain === 'forest') return 'forest';
  if (t.terrain === 'mine') return 'mine';
  if (t.terrain === 'temple') return t.region === 'nguyettoc' ? 'frost' : 'desert';
  return null;
}
