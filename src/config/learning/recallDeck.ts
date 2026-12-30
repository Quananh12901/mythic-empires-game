import type { SubjectId } from '../../core/types';
import type { RecallCard } from '../../systems/learning/recall';
import { lessonRef } from './lessonRefs';
import additions from './sectionCards.json';
import { SUBJECTS } from './subjects';

const cache = new Map<SubjectId, RecallCard[]>();

/** Gom theo mục được liên kết, vì có câu LMS thuộc chương khác với bài giải thích. */
export function recallDeck(subject: SubjectId): RecallCard[] {
  const cached = cache.get(subject);
  if (cached) return cached;
  const { lessons, bank, drills } = SUBJECTS[subject];
  const byLesson = new Map<string, Omit<RecallCard, 'chapter'>[]>();
  for (const chapter of lessons.curriculum.chapters) {
    for (const lesson of chapter.lessons) byLesson.set(lesson.id, []);
  }
  const groups = [...bank.chapters, ...lessons.tests, ...(drills?.calc ?? []), { questions: lessons.extra }];
  const unique = new Map(groups.flatMap(g => g.questions).map(q => [q.id, q]));
  for (const question of unique.values()) {
    const ref = lessonRef(question.id);
    if (ref) byLesson.get(ref.lessonId)?.push({ ...ref, question });
  }
  for (const { id, lesson, section, sub, line, wrong } of additions) {
    const cards = byLesson.get(lesson);
    if (!cards) continue;
    const answer = line.match(/\[([^\]]+)\]/)![1];
    cards.push({
      lessonId: lesson, section, sub,
      question: {
        id, q: line.replace(`[${answer}]`, '____'), options: [answer, ...wrong], answer: 0,
        explain: line.replace(`[${answer}]`, answer), level: 1, src: 'Điền khuyết',
      },
    });
  }
  const deck = lessons.curriculum.chapters.flatMap(ch => ch.lessons.flatMap(l =>
    byLesson.get(l.id)!.map(c => ({ ...c, chapter: ch.id }))));
  cache.set(subject, deck);
  return deck;
}
