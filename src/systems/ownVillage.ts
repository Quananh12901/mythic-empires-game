/**
 * Làng của một người chơi và quân đứng giữ nó, tính từ những gì có trong bản lưu: công trình, đội tướng, cách xếp quân.
 * Trò chơi dùng cho làng đang chơi, Đấu người chơi dùng cho làng của đối thủ, nên chủ làng và người đánh luôn thấy
 * cùng một làng.
 */
import { armySpace, canGuard, homeGuardSpace } from '../config/assault';
import { civTroops } from '../config/army';
import type { CivId } from '../config/civilizations';
import { HEROES, type HeroId } from '../config/heroes';
import { SIEGE_TROOP_DEFS, siegeTroopDef } from '../config/siegeTroops';
import type { GuardSave } from '../core/types';
import { arrangeGuard, fitLayout, layoutOf, suggestGuard, type GuardLayout } from './garrison';
import type { PlacedBuilding } from './villageGen';

export interface OwnVillage {
  civ: CivId | null;
  /** Chỉ những công trình đã xây xong. */
  buildings: readonly PlacedBuilding[];
  /** Đội tướng đang dùng, người đầu là tướng dẫn đầu. */
  team: readonly HeroId[];
  /** Cách xếp quân người chơi đã lưu. Thiếu nghĩa là dùng cách xếp sẵn. */
  guard?: GuardSave;
}

const camps = (buildings: readonly PlacedBuilding[]): number[] => buildings.filter((b) => b.type === 'barracks').map((b) => b.level);

/** Cấp Nhà chính, 0 khi chưa có. */
export const hallLevel = (buildings: readonly PlacedBuilding[]): number => Math.max(0, ...buildings.filter((b) => b.type === 'townhall').map((b) => b.level));

/** Chỗ quân mang đi đánh: phần có sẵn cộng các Doanh trại đã xây xong. */
export const villageSpace = (buildings: readonly PlacedBuilding[]): number => armySpace(camps(buildings));

/** Chỗ quân giữ làng, tăng theo Doanh trại. */
export const guardSpace = (buildings: readonly PlacedBuilding[]): number => homeGuardSpace(villageSpace(buildings));

/** Loại lính dùng được: quân công thành đã mở theo Doanh trại, rồi tới lính phe mình và lính của các tướng trong đội. */
export function rosterOf(v: OwnVillage): number[] {
  const top = Math.max(0, ...camps(v.buildings));
  const civs = new Set([...(v.civ ? [v.civ] : []), ...v.team.map((id) => HEROES[id].civ)]);
  return [...SIEGE_TROOP_DEFS.filter((d) => top >= d.unlock), ...[...civs].flatMap(civTroops)].map((d) => d.kind);
}

/** Loại lính xếp giữ làng được: lính các phe trước, quân công thành sau. */
export function guardKinds(v: OwnVillage): number[] {
  const kinds = rosterOf(v).filter(canGuard);
  return [...kinds.filter((k) => !siegeTroopDef(k)), ...kinds.filter((k) => siegeTroopDef(k))];
}

/** Cách xếp sẵn cho ngôi làng này. */
export const presetGuard = (v: OwnVillage): GuardLayout => arrangeGuard(v.buildings, suggestGuard(guardKinds(v), guardSpace(v.buildings)), v.team);

/** Ai đang đứng gác ở đâu. Bản tự xếp luôn được chỉnh lại cho hợp với công trình và đội tướng lúc này. */
export const guardOf = (v: OwnVillage): GuardLayout =>
  v.guard ? fitLayout(layoutOf(v.guard), v.buildings, guardKinds(v), guardSpace(v.buildings), v.team) : presetGuard(v);
