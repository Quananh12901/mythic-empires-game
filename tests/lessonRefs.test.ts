import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LESSON_REFS, lessonRef } from '../src/config/learning/lessonRefs';

import { SUBJECT_IDS, SUBJECTS } from '../src/config/learning/subjects';
import calc from '../src/config/learning/vimoCalc.json';

/** Gom mọi `id` của câu hỏi trong một khối dữ liệu, bất kể lồng thế nào. */
function ids(x: unknown, out: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((y) => ids(y, out));
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (typeof o.id === 'string' && ('choices' in o || 'options' in o)) out.push(o.id);
    Object.values(o).forEach((y) => ids(y, out));
  }
  return out;
}

describe('câu sai dẫn về bài học', () => {
  it('câu nào của cả bốn môn cũng dẫn về một mục có thật trong bài', () => {
    const lessons = new Map(SUBJECT_IDS.flatMap((s) => SUBJECTS[s].lessons.curriculum.chapters.flatMap((c) => c.lessons)).map((l) => [l.id, l.file]));
    for (const [id, sections] of Object.entries(LESSON_REFS)) {
      expect(lessons.has(id), id).toBe(true);
      const md = readFileSync(`src/content/learning/${lessons.get(id)}`, 'utf8').replace(/\r/g, '').split('\n');
      for (const s of Object.keys(sections)) expect(md, `${id}: ${s}`).toContain(`## ${s}`);
    }
    const all = [...SUBJECT_IDS.flatMap((s) => ids([SUBJECTS[s].bank, SUBJECTS[s].lessons.extra, SUBJECTS[s].lessons.tests])), ...ids(calc)];
    expect(all.length).toBeGreaterThan(1300);
    expect(all.filter((id) => !lessonRef(id))).toEqual([]);
  });

  it('một câu chỉ dẫn về một chỗ, câu lạ thì không có đường dẫn', () => {
    const listed = Object.values(LESSON_REFS).flatMap((s) => Object.values(s).flat());
    expect(new Set(listed).size).toBe(listed.length);
    expect(lessonRef('khong-co')).toBeUndefined();
    expect(lessonRef(undefined)).toBeUndefined();
  });
});
