import type { AnswerResult, LearningProvider, LearningQuestion } from './types';

export interface ApiLearningConfig {
  /** Ví dụ: https://hoctap.example.vn/api/game */
  baseUrl: string;
  /** Trả về token đăng nhập của người học trên website. */
  getToken?: () => string | null | Promise<string | null>;
}

/**
 * Khung kết nối website học tập. CHƯA dùng trong giai đoạn 1.
 *
 * Hợp đồng API dự kiến:
 *   GET  {baseUrl}/questions/next
 *        -> LearningQuestion (không kèm đáp án)
 *   POST {baseUrl}/answers   body: { questionId, choiceIndex }
 *        -> AnswerResult; khi đúng, máy chủ trả `reward` có `id` duy nhất.
 *
 * Máy chủ quyết định phần thưởng nên người chơi không thể sửa phía trình duyệt để nhận thêm.
 * RewardService bỏ qua `reward.id` đã nhận, nên gửi lại cùng một kết quả cũng không cộng hai lần.
 */
export class ApiLearningProvider implements LearningProvider {
  readonly id = 'api';
  readonly label = 'Website học tập';

  constructor(private config: ApiLearningConfig) {}

  async next(): Promise<LearningQuestion> {
    return this.request<LearningQuestion>('GET', '/questions/next');
  }

  async submit(questionId: string, choiceIndex: number): Promise<AnswerResult> {
    return this.request<AnswerResult>('POST', '/answers', { questionId, choiceIndex });
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await this.config.getToken?.();
    const res = await fetch(this.config.baseUrl.replace(/\/$/, '') + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Máy chủ học tập trả lỗi ${res.status}`);
    return (await res.json()) as T;
  }
}
