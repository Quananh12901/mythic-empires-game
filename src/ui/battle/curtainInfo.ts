import { VILLAGE_COUNT, villageSpec } from '../../config/assault';
import { adventureStage } from '../../config/campaign';
import { COURTS, homeCourt, type Court } from '../../config/courts';
import { civSiegeFortress } from '../../config/siegeCivs';
import { siegeFortress } from '../../config/defense';
import { fieldArt, fieldUrl } from '../../config/fields';
import { HEROES } from '../../config/heroes';
import { SHIKIGAMI } from '../../config/megumi';
import { chapterZone, TERRAINS, tileZone, towerZone, type TerrainId } from '../../config/terrain';
import { towerFloorLabel } from '../../config/tower';
import { witsStage } from '../../config/wits';
import { game } from '../../core/GameContext';
import type { ArenaData } from '../../scenes/arena/shared';
import type { AssaultData } from '../../scenes/assault/shared';
import type { DefenseData } from '../../scenes/defense/shared';
import { villageMapUrl } from '../../world/BuildingArt';
import type { CurtainInfo } from './Curtain';

const courtUrl = (id: Court): string => `assets/backgrounds/${COURTS[id].art}.webp`;

/** Tên trận và tranh nền cho màn chờ. Tranh lấy đúng sân sắp vào nên không phải tải thêm gì. */
export function arenaCurtain(d: ArenaData): CurtainInfo {
  const hero = d.heroId ?? 'kael';
  const home = courtUrl(homeCourt(hero));
  const zoneArt = (zone: TerrainId | null) => (zone ? courtUrl(TERRAINS[zone].court) : home);
  if (d.showcase) return { mode: 'Thử tướng', title: HEROES[hero].name, art: d.court ? courtUrl(d.court) : home, tips: 'arena' };
  if (d.prologue) return { mode: 'Trận mở đầu', title: `${HEROES[hero].name} cấp ${d.level}`, art: home, tips: 'arena' };
  if (d.wits) {
    const st = witsStage(d.wits);
    return { mode: `Trí Chiến · Trận ${st.no}`, title: st.title, art: courtUrl(st.court), tips: 'wits' };
  }
  if (d.duel) return { mode: 'Đối luyện', title: `${HEROES[hero].name} đấu với ${HEROES[d.duel.heroId].name}`, art: home, tips: 'arena' };
  if (d.taming) return { mode: 'Ải Thu Phục', title: SHIKIGAMI[d.taming].name, art: courtUrl('shrine'), tips: 'arena' };
  if (d.campaign) {
    const st = adventureStage(d.campaign);
    return { mode: `Vượt ải · Ải ${st.id}`, title: st.title, art: zoneArt(chapterZone(st.chapter)), tips: 'arena' };
  }
  if (d.tower) return { mode: 'Tháp thử thách', title: towerFloorLabel(d.tower), art: zoneArt(towerZone(d.tower)), tips: 'arena' };
  const tile = d.tile ? game().territory.tile(d.tile) : undefined;
  if (tile) return { mode: 'Lãnh thổ', title: tile.name, art: zoneArt(tileZone(tile)), tips: 'arena' };
  return { mode: 'Luyện tập', title: HEROES[hero].name, art: home, tips: 'arena' };
}

export function defenseCurtain(d: DefenseData): CurtainInfo {
  const tile = d.tile ? game().territory.tile(d.tile) : undefined;
  const mode = d.pvp ? 'siege' : tile ? 'defense' : (d.mode ?? 'defense');
  const raider = tile && tile.faction !== 'wild' ? tile.faction : null;
  const art = fieldUrl(fieldArt(mode, d.pvp ? null : (d.foeCiv ?? raider), !!d.pvp));
  const info = (name: string, title: string): CurtainInfo => ({ mode: name, title, art, tips: 'defense' });
  if (d.pvp) return info('Đấu người chơi', d.pvp.id ? `Trận thủ của ${d.pvp.name}` : 'Đánh thử trận thủ của bạn');
  if (tile) return info('Giữ đất', tile.name);
  if (mode === 'siege') return info('Công thành', d.foeCiv ? civSiegeFortress(d.foeCiv, d.stage).name : siegeFortress(d.stage).name);
  if (mode === 'endless') return info('Tử thủ', 'Đêm Huyết Nguyệt');
  return info('Thủ thành', `Màn ${d.stage}`);
}

export function assaultCurtain(d: AssaultData): CurtainInfo {
  const v = villageSpec(d.village, game().data.civ);
  return { mode: `Đánh làng ${v.no}/${VILLAGE_COUNT}`, title: v.name, art: villageMapUrl(v.civ), tips: 'assault' };
}
