import { botSpec, VILLAGE_COUNT, villageSpec } from '../../config/assault';
import { adventureStage } from '../../config/campaign';
import { COURTS, homeCourt, type Court } from '../../config/courts';
import { civSiegeFortress } from '../../config/siegeCivs';
import { siegeFortress } from '../../config/defense';
import { fieldArt, fieldUrl } from '../../config/fields';
import { holdStage } from '../../config/hold';
import { HEROES } from '../../config/heroes';
import { SHIKIGAMI } from '../../config/megumi';
import { isBot } from '../../config/pvp';
import { tideLeg } from '../../config/tide';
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
  const mode = d.mode ?? 'defense';
  const art = fieldUrl(fieldArt(mode, d.foeCiv ?? null));
  const info = (name: string, title: string): CurtainInfo => ({ mode: name, title, art, tips: 'defense' });
  if (mode === 'siege') return info('Công thành', d.foeCiv ? civSiegeFortress(d.foeCiv, d.stage).name : siegeFortress(d.stage).name);
  return info('Thủ thành', `Màn ${d.stage}`);
}

export function assaultCurtain(d: AssaultData): CurtainInfo {
  const { data, territory } = game();
  const home = villageMapUrl(data.civ);
  switch (d.kind) {
    case 'hunt':
      return { mode: 'Săn boss', title: 'La Hầu · Thần Nhật Thực', art: 'assets/campaign/mode_hunt.webp', tips: 'hunt' };
    case 'village': {
      const v = villageSpec(d.no, data.civ);
      return { mode: `Đánh làng ${v.no}/${VILLAGE_COUNT}`, title: v.name, art: villageMapUrl(v.civ), tips: 'assault' };
    }
    case 'hold':
      return { mode: `Giữ làng · Màn ${d.stage}`, title: `Quân ${holdStage(d.stage, data.civ).from.name}`, art: home, tips: 'hold' };
    case 'tide':
      return { mode: 'Thú triều', title: tideLeg(1).name, art: home, tips: 'tide' };
    case 'tile':
      return { mode: 'Giữ đất', title: territory.tile(d.tile)?.name ?? 'Ô đất', art: home, tips: 'hold' };
    case 'pvp': {
      const { foe, mode, name } = d.battle;
      return { mode: mode === 'raid' ? 'Đi cướp' : 'Đấu người chơi', title: `Làng của ${name}`, art: villageMapUrl(isBot(foe) ? botSpec(foe.level, foe.seed).civ : foe.civ), tips: 'assault' };
    }
    case 'home':
      return { mode: 'Quân giữ làng', title: 'Làng của bạn', art: home, tips: 'hold' };
    case 'drill':
      return { mode: 'Đánh thử', title: 'Làng của bạn', art: home, tips: 'assault' };
  }
}
