import { h } from './dom';

/** Hàng ba ngôi sao: `count` sao sáng, còn lại là sao rỗng. */
export function starRow(count: number, cls = '', total = 3): HTMLElement {
  return h(
    'span.star-row',
    { class: cls || undefined, role: 'img', 'aria-label': `${count} trên ${total} sao` },
    ...Array.from({ length: total }, (_, i) => h('span.star', { class: i < count ? 'on' : undefined })),
  );
}
