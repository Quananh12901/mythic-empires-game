/**
 * Đọc tập Markdown nhỏ của bài học thành cây khối. Chỉ hiểu những gì bài học dùng:
 * tiêu đề, đoạn văn, **đậm**, *nghiêng*, danh sách, bảng, hộp `> [!loại] Tiêu đề` và dòng `Nguồn:`.
 * Không có HTML: mọi ký tự `<` giữ nguyên là chữ, nên bài không chèn được mã vào trang.
 */

export interface Inline {
  t: 'text' | 'b' | 'i';
  v: string;
}

export type BoxKind = 'vidu' | 'luuy' | 'nho';

export type Block =
  | { t: 'h2' | 'h3' | 'p'; c: Inline[] }
  | { t: 'ul' | 'ol'; items: Inline[][] }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { t: 'box'; kind: BoxKind; title: string; body: Block[] }
  | { t: 'source'; c: Inline[] };

export interface LessonDoc {
  title: string;
  blocks: Block[];
}

export const BOX_TITLES: Record<BoxKind, string> = { vidu: 'Ví dụ', luuy: 'Lưu ý', nho: 'Ý cần nhớ' };

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const push = (t: Inline['t'], v: string) => {
    if (!v) return;
    const last = out[out.length - 1];
    if (t === 'text' && last?.t === 'text') last.v += v;
    else out.push({ t, v });
  };
  const re = /\*\*(.+?)\*\*|\*(\S(?:.*?\S)?)\*/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    push('text', text.slice(at, m.index));
    if (m[1] !== undefined) push('b', m[1]);
    else push('i', m[2]);
    at = m.index + m[0].length;
  }
  push('text', text.slice(at));
  return out;
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isRule = (l: string) => /^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(l);
const cells = (l: string) =>
  l
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => parseInline(c.trim()));
const ulItem = /^\s*[-•]\s+(.*)$/;
const olItem = /^\s*\d+[.)]\s+(.*)$/;

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(#{2,3})\s+(.*)$/))) {
      blocks.push({ t: m[1].length === 2 ? 'h2' : 'h3', c: parseInline(m[2].trim()) });
      i++;
    } else if (line.startsWith('>')) {
      const body: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) body.push(lines[i++].replace(/^>\s?/, ''));
      const head = body[0]?.match(/^\[!(vidu|luuy|nho)\]\s*(.*)$/);
      if (head) {
        const kind = head[1] as BoxKind;
        blocks.push({ t: 'box', kind, title: head[2].trim() || BOX_TITLES[kind], body: parseBlocks(body.slice(1)) });
      } else {
        blocks.push({ t: 'box', kind: 'luuy', title: BOX_TITLES.luuy, body: parseBlocks(body) });
      }
    } else if (isTableRow(line)) {
      const rows: string[] = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(lines[i++]);
      const body = rows.filter((r) => !isRule(r));
      blocks.push({ t: 'table', head: cells(body[0]), rows: body.slice(1).map(cells) });
    } else if (ulItem.test(line) || olItem.test(line)) {
      const ordered = olItem.test(line);
      const re = ordered ? olItem : ulItem;
      const items: Inline[][] = [];
      while (i < lines.length && re.test(lines[i])) items.push(parseInline(lines[i++].match(re)![1].trim()));
      blocks.push({ t: ordered ? 'ol' : 'ul', items });
    } else {
      const para: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^#{1,3}\s/.test(lines[i]) &&
        !lines[i].startsWith('>') &&
        !isTableRow(lines[i]) &&
        !ulItem.test(lines[i]) &&
        !olItem.test(lines[i])
      ) {
        para.push(lines[i++].trim());
      }
      const text = para.join(' ');
      blocks.push(text.startsWith('Nguồn:') ? { t: 'source', c: parseInline(text) } : { t: 'p', c: parseInline(text) });
    }
  }
  return blocks;
}

export function parseLesson(md: string): LessonDoc {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  let title = '';
  const first = lines.findIndex((l) => l.trim());
  if (first >= 0 && /^#\s+/.test(lines[first])) {
    title = lines[first].replace(/^#\s+/, '').trim();
    lines.splice(first, 1);
  }
  return { title, blocks: parseBlocks(lines) };
}

/** Các ý trong hộp "Ý cần nhớ" của bài, dùng để ghép bản tóm tắt chương. */
export function keyPoints(doc: LessonDoc): Block[] {
  return doc.blocks.flatMap((b) => (b.t === 'box' && b.kind === 'nho' ? b.body : []));
}

/** Số chữ (từ) của bài, dùng để kiểm tra độ dài. */
export function wordCount(md: string): number {
  return md.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
