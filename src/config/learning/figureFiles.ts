import type { Figure, FigureSet } from '../../content/learning/figures/types';
import type { SubjectId } from '../../core/types';

/** Hình minh họa tải theo môn, chỉ khi mở bài đầu tiên của môn đó. */
const loaders: Record<SubjectId, () => Promise<{ FIGURES: FigureSet }>> = {
  ttnh: () => import('../../content/learning/figures/ttnh'),
  vimo: () => import('../../content/learning/figures/vimo'),
  lhp: () => import('../../content/learning/figures/lhp'),
  triet: () => import('../../content/learning/figures/triet'),
};

export async function loadFigures(subject: SubjectId, lessonId: string): Promise<Figure[]> {
  return (await loaders[subject]()).FIGURES[lessonId] ?? [];
}
