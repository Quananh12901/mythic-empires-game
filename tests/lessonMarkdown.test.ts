import { describe, expect, it } from 'vitest';
import { parseInline, parseLesson } from '../src/systems/learning/lessonMarkdown';

describe('đọc Markdown bài học', () => {
  it('tiêu đề, đoạn văn có đậm và nghiêng', () => {
    const doc = parseLesson('# Khái niệm tiền\n\nTiền là **tài sản** được *chấp nhận* rộng rãi.\nCâu nối dòng.\n\n## Mục hai\n### Mục nhỏ');
    expect(doc.title).toBe('Khái niệm tiền');
    expect(doc.blocks[0]).toEqual({
      t: 'p',
      c: [
        { t: 'text', v: 'Tiền là ' },
        { t: 'b', v: 'tài sản' },
        { t: 'text', v: ' được ' },
        { t: 'i', v: 'chấp nhận' },
        { t: 'text', v: ' rộng rãi. Câu nối dòng.' },
      ],
    });
    expect(doc.blocks[1]).toEqual({ t: 'h2', c: [{ t: 'text', v: 'Mục hai' }] });
    expect(doc.blocks[2]).toEqual({ t: 'h3', c: [{ t: 'text', v: 'Mục nhỏ' }] });
  });

  it('danh sách gạch đầu dòng và đánh số', () => {
    const doc = parseLesson('# T\n\n- một\n- **hai**\n\n1. đầu\n2. sau');
    expect(doc.blocks[0]).toEqual({ t: 'ul', items: [[{ t: 'text', v: 'một' }], [{ t: 'b', v: 'hai' }]] });
    expect(doc.blocks[1]).toEqual({ t: 'ol', items: [[{ t: 'text', v: 'đầu' }], [{ t: 'text', v: 'sau' }]] });
  });

  it('bảng bỏ dòng kẻ ---', () => {
    const doc = parseLesson('# T\n\n| Tiêu chí | M1 |\n| --- | :-: |\n| Gồm | **tiền mặt** |\n| Tính lỏng | cao |');
    expect(doc.blocks[0]).toEqual({
      t: 'table',
      head: [[{ t: 'text', v: 'Tiêu chí' }], [{ t: 'text', v: 'M1' }]],
      rows: [
        [[{ t: 'text', v: 'Gồm' }], [{ t: 'b', v: 'tiền mặt' }]],
        [[{ t: 'text', v: 'Tính lỏng' }], [{ t: 'text', v: 'cao' }]],
      ],
    });
  });

  it('hộp ví dụ, lưu ý, ý cần nhớ có nội dung lồng bên trong', () => {
    const doc = parseLesson('# T\n\n> [!nho] Ý cần nhớ\n> - ý một\n> - ý hai\n\n> [!vidu]\n> Một đoạn.');
    expect(doc.blocks[0]).toEqual({
      t: 'box',
      kind: 'nho',
      title: 'Ý cần nhớ',
      body: [{ t: 'ul', items: [[{ t: 'text', v: 'ý một' }], [{ t: 'text', v: 'ý hai' }]] }],
    });
    expect(doc.blocks[1]).toEqual({ t: 'box', kind: 'vidu', title: 'Ví dụ', body: [{ t: 'p', c: [{ t: 'text', v: 'Một đoạn.' }] }] });
  });

  it('dòng Nguồn là khối nguồn', () => {
    const doc = parseLesson('# T\n\nNguồn: Giáo trình, tr. 1–3.');
    expect(doc.blocks[0]).toEqual({ t: 'source', c: [{ t: 'text', v: 'Nguồn: Giáo trình, tr. 1–3.' }] });
  });

  it('thẻ HTML giữ nguyên là chữ', () => {
    expect(parseInline('<script>alert(1)</script>')).toEqual([{ t: 'text', v: '<script>alert(1)</script>' }]);
  });

  it('dấu sao lẻ không làm hỏng chữ', () => {
    expect(parseInline('2 * 3 = 6')).toEqual([{ t: 'text', v: '2 * 3 = 6' }]);
  });
});
