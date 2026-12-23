import type { Resources } from '../../core/types';

export interface LearningQuestion {
  id: string;
  subject: string;
  prompt: string;
  choices: string[];
  /** 1 dễ, 2 vừa, 3 khó. Ảnh hưởng hệ số thưởng. */
  difficulty: 1 | 2 | 3;
  /** Mục bài học của câu hỏi, hiện dòng nhỏ dưới đề. */
  topic?: string;
  /** Mã câu trong ngân hàng gốc (mã lượt hỏi `id` thì đổi mỗi lần hỏi). */
  sourceId?: string;
}

/** Một nhóm câu hỏi để chọn ôn riêng, ví dụ một chương. */
export interface LearningTopic {
  id: string;
  label: string;
  title: string;
  count: number;
}

/** Phần thưởng do máy chủ cấp (khi dùng API). Mã `id` phải duy nhất để chống nhận trùng. */
export interface RewardGrant {
  id: string;
  source: string;
  resources: Partial<Resources>;
  xp?: number;
  /** XP cho các tướng trong đội hình. */
  heroXp?: number;
}

export interface AnswerResult {
  correct: boolean;
  correctIndex: number;
  explanation?: string;
  /** Hiện đáp án đúng trước lời giải thích (câu lý thuyết). */
  showAnswer?: boolean;
  /** Nếu có, game dùng đúng phần thưởng này thay vì tự tính. */
  reward?: RewardGrant;
}

/**
 * Nguồn câu hỏi. Mặc định là QuestionBankProvider với ngân hàng câu hỏi của web học tập
 * (src/config/learning/ttnh.json). LocalQuizProvider là câu toán mẫu. Khi có máy chủ, thay bằng
 * ApiLearningProvider mà không cần sửa giao diện hay game.
 */
export interface LearningProvider {
  readonly id: string;
  readonly label: string;
  next(): Promise<LearningQuestion>;
  submit(questionId: string, choiceIndex: number): Promise<AnswerResult>;
  /** Chọn ra tối đa `count` đáp án sai để bỏ (gợi ý ở Trí Chiến). Nguồn không hỗ trợ thì bỏ trống. */
  eliminate?(questionId: string, count: number): number[];
  /** Nguồn có chia chủ đề (chương) thì cho chọn ôn riêng. */
  topics?(): LearningTopic[];
  readonly currentTopic?: string | null;
  setTopic?(id: string | null): void;
}
