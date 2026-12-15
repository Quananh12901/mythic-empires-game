import type { Resources } from '../core/types';
import { civTroops } from './army';
import { CIV_ORDER, CIVS, type CivId } from './civilizations';
import { siegeRepeatReward, siegeReward, type EnemyType } from './defense';
import { HEROES, type HeroId } from './heroes';

/**
 * Công Thành Chiến đánh vào các nền văn minh khác.
 * Mỗi nền văn minh (trừ nền của người chơi) có một mặt trận 5 pháo đài riêng.
 * Quân thủ thành là lính của phe đó, Đại tướng giữ cổng là tướng của phe đó,
 * thành địch vẽ bằng Nhà chính của phe đó.
 */

/** Mặt trận công thành: 'shadow' là 15 Pháo Đài Hắc Ám, còn lại là một nền văn minh. */
export type SiegeFront = 'shadow' | CivId;

export const CIV_SIEGE_FORTS = 5;

/** Độ khó (tương đương Pháo Đài Hắc Ám số mấy) của pháo đài thứ k (1..5) ở mặt trận văn minh. */
const CIV_SIEGE_LEVELS = [3, 6, 9, 12, 15] as const;

export function civSiegeLevel(k: number): number {
  const i = Math.max(1, Math.min(CIV_SIEGE_FORTS, Math.floor(k))) - 1;
  return CIV_SIEGE_LEVELS[i];
}

/** Tướng trấn thủ của từng nền văn minh khi bị công thành. */
export const CIV_SIEGE_HERO: Record<CivId, HeroId> = {
  hoaquason: 'wukong',
  longtoc: 'kael',
  tamquoc: 'lubu',
  nguyettoc: 'chucuoi',
  hoangco: 'diepham',
};

interface CivFortName {
  name: string;
  lore: string;
}

const CIV_FORT_NAMES: Record<CivId, readonly CivFortName[]> = {
  hoaquason: [
    { name: 'Trại Khỉ Chân Núi', lore: 'Hầu binh dựng trại gỗ dưới chân núi, ném đào đá vào bất cứ ai lại gần.' },
    { name: 'Cổng Thác Thủy Liêm', lore: 'Màn thác che cổng thành; Khiên Hầu đứng chặn ngay sau làn nước.' },
    { name: 'Đồi Đào Tiên', lore: 'Linh Hầu chữa thương không ngừng, phải dồn sức phá nhanh.' },
    { name: 'Thành Đá Hoa Quả', lore: 'Tường đá nguyên khối, Chiến Hầu đông như kiến từ các hang đá tràn ra.' },
    { name: 'Thủy Liêm Động', lore: 'Tôn Ngộ Không đích thân giữ động phủ. Cẩn thận gậy Như Ý.' },
  ],
  longtoc: [
    { name: 'Tiền Đồn Vảy Đỏ', lore: 'Long Vệ khoác giáp vảy rồng gác đèo, khó lay chuyển.' },
    { name: 'Lò Rèn Long Hỏa', lore: 'Hỏa Long bay lượn trên tường thành, phun lửa vào quân công thành.' },
    { name: 'Thành Long Cốt', lore: 'Tường thành dựng từ xương rồng cổ, Long Pháp Sư yểm bùa làm yếu quân ta.' },
    { name: 'Đền Long Mạch', lore: 'Long Trảo phục kích hai bên đường dẫn vào cổng đền.' },
    { name: 'Long Thành', lore: 'Kael trấn giữ kinh đô Long Tộc bằng quyền pháp hoang dã.' },
  ],
  tamquoc: [
    { name: 'Doanh Trại Biên Giới', lore: 'Thuẫn Binh xếp khiên thành hàng dài, Liên Nỏ Thủ bắn sau lưng.' },
    { name: 'Thành Tân Dã', lore: 'Quân Sư bày trận, lính hồi sức nhanh nếu không đánh dứt điểm.' },
    { name: 'Ải Hổ Lao', lore: 'Cửa ải hiểm yếu, Trường Thương đâm xuyên hàng tiền đạo.' },
    { name: 'Thành Từ Châu', lore: 'Tường cao hào sâu, tên nỏ bắn không ngớt từ trên vọng lâu.' },
    { name: 'Thành Hạ Bì', lore: 'Lữ Bố cầm Phương Thiên Họa Kích đứng giữa cổng thành.' },
  ],
  nguyettoc: [
    { name: 'Bến Trăng Bạc', lore: 'Nguyệt Cung Thủ giương cung dưới ánh trăng, bắn rất xa.' },
    { name: 'Rừng Đa Thần', lore: 'Cổ Đa Hộ Vệ mọc rễ quanh cổng, chặn đường quân ta.' },
    { name: 'Vườn Thỏ Ngọc', lore: 'Thỏ Ngọc Kiếm Sĩ lao ra từ các bụi quế, đánh nhanh rút nhanh.' },
    { name: 'Lầu Quảng Hàn', lore: 'Tiên Nữ Quảng Hàn hát khúc hồi sinh cho quân thủ thành.' },
    { name: 'Cung Trăng', lore: 'Chú Cuội ngồi dưới gốc đa giữ cung điện. Ánh trăng là vũ khí của chú.' },
  ],
  hoangco: [
    { name: 'Sơn Môn Hoang Cổ', lore: 'Thể Tu Hộ Pháp đứng gác sơn môn, thân cứng như đồng.' },
    { name: 'Kiếm Trủng', lore: 'Kiếm Tu luyện kiếm giữa bãi kiếm cổ, xuất chiêu rất nhanh.' },
    { name: 'Phù Lâu', lore: 'Phù Sư dán bùa khắp tường thành, nổ tung khi quân ta đến gần.' },
    { name: 'Đan Phòng', lore: 'Đan Sư luyện đan tiếp sức cho quân thủ thành.' },
    { name: 'Thánh Địa Hoang Cổ', lore: 'Diệp Phàm luyện thân thành thánh, một mình giữ cổng thánh địa.' },
  ],
};

export interface CivSiegeFortressDef {
  front: CivId;
  /** Số thứ tự pháo đài trong mặt trận (1..5). */
  stage: number;
  /** Độ khó quy đổi theo thang Pháo Đài Hắc Ám. */
  level: number;
  name: string;
  lore: string;
  recommendedLevel: number;
  heroId: HeroId;
}

export function civSiegeFortress(civ: CivId, k: number): CivSiegeFortressDef {
  const stage = Math.max(1, Math.min(CIV_SIEGE_FORTS, Math.floor(k)));
  const level = civSiegeLevel(stage);
  const n = CIV_FORT_NAMES[civ][stage - 1];
  return {
    front: civ,
    stage,
    level,
    name: n.name,
    lore: n.lore,
    recommendedLevel: Math.min(100, 55 + level * 3),
    heroId: CIV_SIEGE_HERO[civ],
  };
}

/** Các nền văn minh có thể đem quân công thành: mọi nền trừ nền của người chơi. */
export function rivalCivs(own: CivId): CivId[] {
  return CIV_ORDER.filter((c) => c !== own);
}

export function civFrontTitle(civ: CivId): string {
  return `Chinh phạt ${CIVS[civ].name}`;
}

/** Mặt trận văn minh dùng độ khó của pháo đài; mã thưởng tách riêng từng mặt trận. */
export const civSiegeRewardId = (civ: CivId, k: number) => `siege:${civ}:${Math.max(1, Math.floor(k))}`;

export function civSiegeReward(k: number): { resources: Resources; xp: number; heroXp: number } {
  return siegeReward(civSiegeLevel(k));
}

export function civSiegeRepeatReward(k: number): { resources: Partial<Resources>; heroXp: number } {
  return siegeRepeatReward(civSiegeLevel(k));
}

/** Vẻ ngoài của một quân thủ thành phe văn minh: lính (theo kind) hoặc tướng trấn thủ. */
export type CivSkin = { troopKind: number; scale: number; name: string } | { heroId: HeroId; name: string };

/**
 * Đổi một loại quái của đợt viện binh thành lính/tướng của nền văn minh `civ`.
 * Thứ tự lính trong mỗi nền: 0 đỡ đòn, 1 cận chiến, 2 tầm xa, 3 hỗ trợ.
 */
export function civSkinFor(civ: CivId, type: EnemyType, seq: number): CivSkin {
  const troops = civTroops(civ);
  const pick = (i: number, scale = 1) => {
    const d = troops[Math.min(troops.length - 1, i)];
    return { troopKind: d.kind, scale, name: d.name };
  };
  switch (type) {
    case 'treantBoss':
    case 'infernoBoss': {
      const heroId = CIV_SIEGE_HERO[civ];
      return { heroId, name: `${HEROES[heroId].name} trấn thủ` };
    }
    case 'golem':
    case 'brute':
      return pick(0, type === 'golem' ? 1.18 : 1.08);
    case 'salamander': {
      // Lính hỗ trợ chỉ hồi máu (công 0) không bắn được, nên luôn dùng cung thủ.
      const support = troops[3];
      return support && support.base.atk > 0 && seq % 2 === 1 ? pick(3) : pick(2);
    }
    default:
      return pick(1);
  }
}

/** Mã `look` của đơn vị phe văn minh để phần vẽ nhận ra. */
export function civLook(skin: CivSkin): string {
  return 'heroId' in skin ? `hero:${skin.heroId}` : `troop:${skin.troopKind}:${skin.scale}`;
}

export function parseCivLook(look: string): { troopKind: number; scale: number } | { heroId: HeroId } | null {
  if (look.startsWith('hero:')) return { heroId: look.slice(5) as HeroId };
  if (look.startsWith('troop:')) {
    const [, k, s] = look.split(':');
    return { troopKind: Number(k), scale: Number(s) || 1 };
  }
  return null;
}
