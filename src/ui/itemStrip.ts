import { ITEMS } from '../config/equipment';
import { HEROES } from '../config/heroes';
import { rarityOf } from '../config/rarity';
import { game } from '../core/GameContext';
import type { ItemStatus } from '../systems/itemSquad';
import { h } from './dom';

/**
 * Dải trang bị đặc biệt trong trận, có vòng hồi chiêu. Dùng chung cho Đấu trường và Bảo vệ thành / Công thành.
 * Ô của Chủ tướng là nút bấm (phím V); ô nhỏ của Phó tướng chỉ để xem, trang bị đó tự dùng.
 */
export class ItemStrip {
  private root: HTMLElement | null = null;
  private items: { el: HTMLElement; cd: HTMLElement; time: HTMLElement }[] = [];
  private key = '';

  /** `place`: màn hình thấp của mỗi loại trận còn chỗ trống ở góc khác nhau. */
  constructor(
    private place: 'arena' | 'defense',
    private onUse: () => void,
  ) {}

  update(list: readonly ItemStatus[], leadId: string | null): void {
    const key = list.map((s) => `${s.id}:${s.owner}:${s.owner === leadId}`).join(',');
    if (key !== this.key) this.build(list, key, leadId);
    list.forEach((s, i) => {
      const it = this.items[i];
      if (!it) return;
      const left = s.cooldownMs > 0 ? s.readyIn / s.cooldownMs : 0;
      it.cd.style.setProperty('--cd', `${Math.round(Math.min(1, left) * 360)}deg`);
      it.time.textContent = s.readyIn > 0 ? `${Math.ceil(s.readyIn / 1000)}` : '';
      it.el.classList.toggle('ready', s.readyIn <= 0);
      it.el.classList.toggle('pending', s.pending);
    });
  }

  private build(list: readonly ItemStatus[], key: string, leadId: string | null): void {
    this.destroy();
    this.key = key;
    if (!list.length) return;
    this.items = list.map((s) => {
      const def = ITEMS[s.id];
      const lead = s.owner === leadId;
      const cd = h('i.itm-cd');
      const time = h('b.itm-time');
      const el = h(
        lead ? 'button.itm-item.lead' : 'div.itm-item',
        {
          type: lead ? 'button' : undefined,
          title: `${def.name} (${HEROES[s.owner].name}): ${def.desc}${lead ? ' Phím V.' : ' Tự dùng.'}`,
          style: `--itm:${def.color};--rar:${rarityOf(def.rarity).css}`,
          onclick: lead ? () => this.onUse() : undefined,
        },
        h('img', { src: def.icon, alt: '', draggable: 'false' }),
        cd,
        time,
        lead ? h('span.itm-key', {}, 'V') : h('img.itm-owner', { src: HEROES[s.owner].portrait(game().heroes.tier(s.owner)), alt: HEROES[s.owner].name, draggable: 'false' }),
      );
      return { el, cd, time };
    });
    const mates = this.items.filter((_, i) => list[i].owner !== leadId);
    this.root = h(
      'div.item-strip',
      { class: this.place, 'aria-label': 'Trang bị đặc biệt' },
      ...this.items.filter((it) => !mates.includes(it)).map((it) => it.el),
      mates.length ? h('div.itm-mates', {}, ...mates.map((it) => it.el)) : null,
    );
    document.body.appendChild(this.root);
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
    this.items = [];
    this.key = '';
  }
}
