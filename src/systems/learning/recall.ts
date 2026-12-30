import type { LessonRef } from '../../config/learning/lessonRefs';
import type { CardProgress, LearningStats } from '../../core/types';
import type { BankQuestion } from './QuestionBankProvider';

export interface RecallCard extends LessonRef {
  chapter: number;
  question: BankQuestion;
}

export type PracticeMode = 'cards' | 'quiz';
export type Rating = 'again' | 'hard' | 'good';
type Progress = LearningStats['cards'];

const DAY = 86_400_000;
const INTERVALS = [10 * 60_000, DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY];

export function sanitizeCards(raw: unknown): Progress {
  const out: Progress = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (!/^[a-z]+\d[\w.-]{0,60}$/i.test(id) || !value || typeof value !== 'object') continue;
    const { level, due, starred, correct } = value as CardProgress;
    const item: CardProgress = {};
    if (typeof correct === 'boolean') item.correct = correct;
    if (starred === true) item.starred = true;
    if (level !== undefined && Number.isInteger(level) && level >= 0 && level < INTERVALS.length
      && due !== undefined && Number.isSafeInteger(due) && due >= 0 && due <= 8.64e15) {
      item.level = level;
      item.due = due;
    }
    if (Object.keys(item).length) out[id] = item;
  }
  return out;
}

/** Ôn sớm không đẩy ngày hẹn ra xa. Quên thì hẹn lại sau 10 phút. */
export function scheduleCard(prev: CardProgress = {}, rating: Rating, now: number): CardProgress {
  if (rating === 'good' && prev.level && prev.due && prev.due > now) return prev;
  if (rating === 'hard') return { ...prev, level: 0, due: now + DAY / 4 };
  const level = rating === 'again' ? 0 : Math.min((prev.level ?? 0) + 1, INTERVALS.length - 1);
  return { ...prev, level, due: now + INTERVALS[level] };
}

/** Sai trắc nghiệm thì đưa vào lịch ôn ngay. Tự chấm thẻ không xóa câu sai. */
export function practiceAnswer(prev: CardProgress = {}, correct: boolean, now: number): CardProgress {
  return correct ? { ...prev, correct } : { ...prev, correct, level: 0, due: now };
}

export function toggleStar(progress: Progress, id: string): void {
  const item = progress[id] ??= {};
  if (!item.starred) item.starred = true;
  else {
    delete item.starred;
    if (item.correct === undefined && item.due === undefined) delete progress[id];
  }
}

export function sectionCards(deck: RecallCard[], ref: LessonRef): RecallCard[] {
  return deck.filter(c => c.lessonId === ref.lessonId && c.section === ref.section && (!ref.sub || c.sub === ref.sub));
}

export function cardGroups(deck: RecallCard[], progress: Progress, now: number) {
  const state = (c: RecallCard) => progress[c.question.id];
  const due = deck.filter(c => (state(c)?.due ?? Infinity) <= now)
    .sort((a, b) => state(a).due! - state(b).due!);
  const fresh = deck.filter(c => state(c)?.due === undefined);
  const wrong = deck.filter(c => state(c)?.correct === false);
  const starred = deck.filter(c => state(c)?.starred);
  const upcoming = deck.filter(c => (state(c)?.due ?? 0) > now);
  const next = upcoming.reduce((min, c) => Math.min(min, state(c).due!), Infinity);
  return { due, fresh, wrong, starred, next, scheduled: [...due, ...fresh] };
}

export function shuffled<T>(items: readonly T[], rng = Math.random): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Dùng cùng một thứ tự cho gợi ý, đáp án và lời giải. */
export function practiceChoices(q: BankQuestion, rng = Math.random) {
  const indexes = q.options.map((_, i) => i);
  const order = q.fixedOrder ? indexes : shuffled(indexes, rng);
  return { choices: order.map(i => q.options[i]), answer: order.indexOf(q.answer) };
}
