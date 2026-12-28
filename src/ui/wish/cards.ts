import { ITEM_MAX_STARS, ITEMS } from '../../config/equipment';
import { shardsToUnlock, type WishRarity } from '../../config/gacha';
import { heroFullArt } from '../../config/heroArt';
import { HEROES } from '../../config/heroes';
import { RESOURCE_INFO } from '../../config/resources';
import type { Resources } from '../../core/types';
import type { ItemPull } from '../../systems/EquipmentManager';
import type { WishResult } from '../../systems/GachaManager';
import { formatNumber } from '../../utils/format';
import type { RevealCard, RevealRarity } from './Reveal';

const TIER: Record<WishRarity, RevealRarity> = { common: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };

function resourceCard(rarity: RevealRarity, gain: Partial<Resources>): RevealCard {
  const type = (Object.keys(gain) as (keyof Resources)[])[0];
  const info = RESOURCE_INFO[type];
  return { rarity, art: info.icon, title: `+${formatNumber(gain[type] ?? 0)} ${info.name.toLowerCase()}` };
}

const xpCard = (rarity: RevealRarity, amount: number): RevealCard => ({
  rarity,
  art: 'assets/items/heroxp.webp',
  full: true,
  title: `+${formatNumber(amount)} XP tướng`,
  sub: 'Chia cho đội hình',
});

/** Một lượt quay ở Giếng Ước thành thẻ của màn mở thưởng. */
export function wishCard(r: WishResult): RevealCard {
  const rarity = TIER[r.rarity];
  const rw = r.reward;
  if (rw.kind === 'resources') return resourceCard(rarity, rw.gain);
  if (rw.kind === 'heroXp') return xpCard(rarity, rw.amount);
  const def = HEROES[rw.hero];
  if (rw.unlocked) return { rarity, art: heroFullArt(rw.hero), full: true, title: def.name, sub: def.gachaOnly ? 'Gia nhập đội của bạn' : 'Đủ mảnh, tướng gia nhập', tag: 'Tướng mới' };
  const card: RevealCard = { rarity, art: def.portrait(1), full: true, title: `${rw.amount} mảnh ${def.name}` };
  if (rw.total === undefined) return { ...card, sub: `Đã có tướng, đổi thành ${formatNumber(rw.xp)} XP` };
  return { ...card, bar: { from: rw.total - rw.amount, to: rw.total, max: shardsToUnlock(rw.hero) } };
}

/** Một lượt ở Bảo Khố thành thẻ của màn mở thưởng. */
export function itemCard(p: ItemPull): RevealCard {
  if (p.kind === 'resources') return resourceCard(p.rarity, p.gain);
  if (p.kind === 'heroXp') return xpCard(p.rarity, p.amount);
  const def = ITEMS[p.id];
  return {
    rarity: p.rarity,
    art: def.icon,
    full: true,
    title: def.name,
    stars: p.stars,
    tag: p.isNew ? 'Mới' : undefined,
    sub: p.refund ? `Đã đủ ${ITEM_MAX_STARS} sao, đổi thành ${formatNumber(p.refund.gold ?? 0)} vàng` : p.isNew ? def.skill : `Lên ${p.stars} sao`,
  };
}
