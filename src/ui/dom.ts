type Attrs = Record<string, string | number | boolean | undefined | null | ((e: Event) => void)>;
type Child = Node | string | number | null | undefined | false;

/** Tạo phần tử DOM gọn: h('div.card.gold', { onclick }, 'Nội dung'). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tagAndClasses: K | `${K}.${string}` | `${K}#${string}`,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const [tagPart, ...classes] = tagAndClasses.split('.');
  const [tag, id] = tagPart.split('#');
  const el = document.createElement(tag as K);
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function') {
      el.addEventListener(k.replace(/^on/, ''), v as EventListener);
    } else if (k === 'class') {
      el.className += ` ${v}`;
    } else if (k === 'html') {
      el.innerHTML = String(v);
    } else {
      el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** Biểu tượng SVG nhỏ cho nút (không thay thế tranh có sẵn). */
export const ICONS = {
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.5 2.5 12 2.5 8.5A5 5 0 0112 6.3 5 5 0 0121.5 8.5c0 3.5-2.5 7-9.5 12z" fill="currentColor"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7 4.500 3.500 5v13.500c3.500-.500 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V6M6 11.5L12 5.5l6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  move: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L5 13.5h6L10 22l9-12h-6.2z" fill="currentColor"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zm8.2 4.7l1.6 1.2-1.8 3.2-1.9-.7a7.6 7.6 0 01-1.9 1.1l-.3 2H12.1l-.3-2a7.6 7.6 0 01-1.9-1.1l-1.9.7-1.8-3.2 1.6-1.2a7.4 7.4 0 010-2.3L6.2 9.6 8 6.4l1.9.7a7.6 7.6 0 011.9-1.1l.3-2h3.6l.3 2a7.6 7.6 0 011.9 1.1l1.9-.7 1.8 3.2-1.6 1.2a7.4 7.4 0 010 2.4z" fill="currentColor"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5L4 10l5 5M4.500 10H14a5.500 5.500 0 010 11h-3" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.500" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.400" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v8h16v-8M12 3v11M7.500 9.500L12 14l4.500-4.500" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  layout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 4.500-9 4.500-9-4.500zM3 12.500l9 4.500 9-4.500M3 17l9 4.500 9-4.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  hammer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5l6 6-2.5 2.5-1.5-1.5-8.8 8.8a2 2 0 01-2.8-2.8l8.8-8.8L12 6z" fill="currentColor"/></svg>',
  flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M7 4.5h11l-2.6 4 2.6 4H7z" fill="currentColor"/></svg>',
  chevronDown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chevronUp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14.5l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l8 2.9v5.8c0 5-3.3 8.4-8 10.1-4.7-1.7-8-5.1-8-10.1V5.5z" fill="currentColor"/><path d="M12 5.4v13" stroke="#0b1a26" stroke-opacity=".45" stroke-width="1.6"/></svg>',
  swords: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3.5l11 11M20 3.5l-11 11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M12.6 17.2l4.2-4.2M11.4 17.2L7.2 13M16.4 16.4l3.4 3.4M7.6 16.4l-3.4 3.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  castle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 4h3.2v2.3h2.4V4h1.6v2.3h2.6V4h1.6v2.3h2.4V4h3.2v7l-2 1.6V20.5h-4.6v-3.6a1.9 1.9 0 00-3.8 0v3.6H5.5v-7.9l-2-1.6z" fill="currentColor"/></svg>',
  bow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3c8 1.5 12.5 6 14 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M7 3v14h14" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 21L16.5 7.5M16.5 7.5l-4 .6M16.5 7.5l-.6 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  horn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5v4.5l3.5.6L8 20h3l-1-4.8c4 .6 7.5 2 10.5 4.300V4C16.5 7.400 11 9 3 9.5z" fill="currentColor"/></svg>',
  pad: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 6.5h9a5 5 0 014.9 4.1l.9 5a2.6 2.6 0 01-4.6 2L15.9 15H8.1l-1.8 2.6a2.6 2.6 0 01-4.6-2l.9-5A5 5 0 017.5 6.5z" fill="currentColor"/><path d="M8 9v4M6 11h4M15.5 10h.1M17.5 12h.1" stroke="#0b1a26" stroke-width="1.9" stroke-linecap="round"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6h11M9.5 12h11M9.5 18h11" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4.500 6h.1M4.500 12h.1M4.500 18h.1" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
  gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.500h16V20a1.500 1.500 0 01-1.500 1.500h-13A1.500 1.500 0 014 20zM3 7.500h18v3.200H3z" fill="currentColor"/><path d="M12 7.500v14" stroke="#0b1a26" stroke-opacity=".45" stroke-width="2"/><path d="M12 7.300C9.500 7.300 7 6.600 7 4.700 7 3.400 8 2.800 9 2.800c1.900 0 3 2.200 3 4.500zm0 0c2.500 0 5-.7 5-2.600 0-1.300-1-1.900-2-1.900-1.900 0-3 2.200-3 4.500z" fill="none" stroke="currentColor" stroke-width="1.900"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10.5V8a4 4 0 018 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>',
};

export function icon(name: keyof typeof ICONS, cls = ''): HTMLSpanElement {
  return h('span.svg-icon', { class: cls || undefined, html: ICONS[name] });
}
