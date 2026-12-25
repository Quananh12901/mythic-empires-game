import type { Block, Inline, LessonDoc } from '../../../systems/learning/lessonMarkdown';
import { h } from '../../dom';

/** Dựng chữ trong dòng. Chỉ tạo nút chữ, không dùng innerHTML. */
function inline(parts: Inline[]): Node[] {
  return parts.map((p) => (p.t === 'text' ? document.createTextNode(p.v) : h(p.t === 'b' ? 'strong' : 'em', {}, p.v)));
}

function block(b: Block): HTMLElement {
  switch (b.t) {
    case 'h2':
    case 'h3':
    case 'p':
      return h(b.t, {}, ...inline(b.c));
    case 'ul':
    case 'ol':
      return h(b.t, {}, ...b.items.map((it) => h('li', {}, ...inline(it))));
    case 'table': {
      // Tên cột gắn vào từng ô để bảng từ 3 cột trở lên hiện dạng thẻ trên màn hẹp.
      const labels = b.head.map((c) => c.map((p) => p.v).join('').trim());
      return h(
        'div.table-scroll',
        { tabindex: 0, role: 'region', 'aria-label': 'Bảng' },
        h(
          'table',
          { class: labels.length >= 3 ? 'wide' : undefined },
          h('thead', {}, h('tr', {}, ...b.head.map((c) => h('th', { scope: 'col' }, ...inline(c))))),
          h(
            'tbody',
            {},
            ...b.rows.map((r) => h('tr', {}, ...r.map((c, i) => h('td', { 'data-label': labels[i] || undefined }, ...inline(c))))),
          ),
        ),
      );
    }
    case 'box':
      return h('aside.lbox', { class: b.kind }, h('div.lbox-title', {}, b.title), ...b.body.map(block));
    case 'source':
      return h('p.lesson-source', {}, ...inline(b.c));
  }
}

export function renderBlocks(blocks: Block[]): HTMLElement[] {
  return blocks.map(block);
}

export function renderLesson(doc: LessonDoc): HTMLElement {
  return h('article.lesson-body', {}, ...doc.blocks.map(block));
}
