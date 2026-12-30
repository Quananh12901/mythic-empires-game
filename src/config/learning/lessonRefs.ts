import refsJson from './lessonRefs.json';

/** Chỗ trong bài học nói về nội dung của một câu hỏi. */
export interface LessonRef {
  lessonId: string;
  /** Tên mục `##` trong bài. */
  section: string;
  /** Tên mục nhỏ trong mục chính, nếu có. */
  sub?: string;
}

/** Bài → mục → mã câu. Ghi bằng tools/link_questions.mjs. */
export const LESSON_REFS = refsJson as Record<string, Record<string, string[]>>;

const byQuestion = new Map<string, LessonRef>();
for (const [lessonId, sections] of Object.entries(LESSON_REFS)) {
  for (const [section, ids] of Object.entries(sections)) for (const id of ids) byQuestion.set(id, { lessonId, section });
}

/** Mục bài học của câu `sourceId`. Câu không có trong ngân hàng thì trả `undefined`. */
export function lessonRef(sourceId: string | undefined): LessonRef | undefined {
  return sourceId ? byQuestion.get(sourceId) : undefined;
}
