import { rarityOf } from '../config/rarity';
import { SUPPORT_HEROES } from '../config/supportHeroes';
import type { SupportStatus } from '../systems/supportSquad';
import { h } from './dom';

/**
 * Dải chân dung Hộ tướng trong trận, có vòng hồi chiêu. Dùng chung cho Đấu trường và Bảo vệ thành / Công thành.
 * Chỉ là phần hiển thị, Hộ tướng tự tung chiêu.
 */
export class SupportStrip {
  private root: HTMLElement | null = null;
  private items: { el: HTMLElement; cd: HTMLElement }[] = [];
  private key = '';

  update(list: readonly SupportStatus[]): void {
    const key = list.map((s) => s.id).join(',');
    if (key !== this.key) this.build(list, key);
    list.forEach((s, i) => {
      const it = this.items[i];
      if (!it) return;
      const left = s.cooldownMs > 0 ? s.readyIn / s.cooldownMs : 0;
      it.cd.style.setProperty('--cd', `${Math.round(Math.min(1, left) * 360)}deg`);
      it.el.classList.toggle('ready', s.readyIn <= 0);
    });
  }

  private build(list: readonly SupportStatus[], key: string): void {
    this.destroy();
    this.key = key;
    if (!list.length) return;
    this.items = list.map((s) => {
      const def = SUPPORT_HEROES[s.id];
      const cd = h('i.sup-cd');
      const el = h(
        'div.sup-item',
        { title: `${def.name}: ${def.skill.name}`, style: `--sup:${def.color};--rar:${rarityOf(def.rarity).css}` },
        h('img', { src: def.portrait, alt: '', draggable: 'false', style: def.artFilter ? `filter:${def.artFilter}` : undefined }),
        cd,
        h('span.sup-star', {}, '★'.repeat(s.stars)),
      );
      return { el, cd };
    });
    this.root = h('div.support-strip', { 'aria-label': 'Hộ tướng' }, ...this.items.map((i) => i.el));
    document.body.appendChild(this.root);
  }

  destroy(): void {
    this.root?.remove();
    this.root = null;
    this.items = [];
    this.key = '';
  }
}
