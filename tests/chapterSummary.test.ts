import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUBJECT_IDS, SUBJECTS } from '../src/config/learning/subjects';
import { createDefaultSave } from '../src/systems/SaveManager';
import { Curriculum } from '../src/systems/learning/Curriculum';
import { keyPoints, parseLesson } from '../src/systems/learning/lessonMarkdown';

describe('tóm tắt chương', () => {
  it('bài nào của cả bốn môn cũng có đúng một hộp Ý cần nhớ, ít nhất ba ý', () => {
    for (const id of SUBJECT_IDS) {
      for (const lesson of SUBJECTS[id].lessons.curriculum.chapters.flatMap((c) => c.lessons)) {
        const doc = parseLesson(readFileSync(`src/content/learning/${lesson.file}`, 'utf8'));
        expect(doc.blocks.filter((b) => b.t === 'box' && b.kind === 'nho'), lesson.id).toHaveLength(1);
        const items = keyPoints(doc).reduce((n, b) => n + (b.t === 'ul' || b.t === 'ol' ? b.items.length : 0), 0);
        expect(items, lesson.id).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('chỉ mở khi đã học hết bài của chương', () => {
    const { bank, lessons } = SUBJECTS.triet;
    const cur = new Curriculum(lessons.curriculum, bank, lessons.extra, lessons.tests, () => true);
    const stats = createDefaultSave(0).learning;
    const [first] = cur.chapters();
    for (const l of first.lessons) {
      expect(cur.summaryOpen(first.id, stats)).toBe(false);
      stats.lessons[l.id] = { at: 1, score: 1 };
    }
    expect(cur.summaryOpen(first.id, stats)).toBe(true);
    expect(cur.summaryOpen(cur.chapters()[1].id, stats)).toBe(false);
  });
});
