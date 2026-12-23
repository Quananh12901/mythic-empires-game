import { makeId } from '../../utils/id';
import { pickWrong } from './pickWrong';
import type { AnswerResult, LearningProvider, LearningQuestion } from './types';

interface Pending {
  answer: number;
  explanation: string;
}

const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Câu hỏi toán sinh ngẫu nhiên, chạy hoàn toàn trên máy. Dùng trong giai đoạn thử nghiệm. */
export class LocalQuizProvider implements LearningProvider {
  readonly id = 'local-math';
  readonly label = 'Luyện tập toán (mẫu)';
  private pending = new Map<string, Pending>();

  async next(): Promise<LearningQuestion> {
    const kind = rand(0, 3);
    let a: number;
    let b: number;
    let answer: number;
    let symbol: string;
    let difficulty: 1 | 2 | 3;
    switch (kind) {
      case 0: // nhân, như bản v1
        a = rand(2, 19);
        b = rand(2, 12);
        answer = a * b;
        symbol = '×';
        difficulty = a > 12 ? 2 : 1;
        break;
      case 1:
        a = rand(25, 499);
        b = rand(12, 299);
        answer = a + b;
        symbol = '+';
        difficulty = a > 200 ? 2 : 1;
        break;
      case 2:
        a = rand(60, 600);
        b = rand(11, a - 5);
        answer = a - b;
        symbol = '−';
        difficulty = a > 300 ? 2 : 1;
        break;
      default:
        b = rand(3, 12);
        answer = rand(4, 15);
        a = b * answer;
        symbol = ':';
        difficulty = a > 100 ? 3 : 2;
    }
    const choices = new Set<number>([answer]);
    const spread = Math.max(3, Math.round(answer * 0.12));
    const near = [answer + b, answer - b, answer + 1, answer - 1, answer + 10, answer - 10, answer + spread, answer - spread];
    for (const c of shuffle(near)) {
      if (choices.size >= 4) break;
      if (c > 0) choices.add(c);
    }
    while (choices.size < 4) choices.add(answer + rand(2, 20));
    const list = shuffle([...choices]);
    const id = makeId('q');
    this.pending.set(id, { answer: list.indexOf(answer), explanation: `${a} ${symbol} ${b} = ${answer}` });
    return {
      id,
      subject: 'Toán',
      prompt: `${a} ${symbol} ${b} = ?`,
      choices: list.map(String),
      difficulty,
    };
  }

  eliminate(questionId: string, count: number): number[] {
    const p = this.pending.get(questionId);
    return p ? pickWrong(4, p.answer, count) : [];
  }

  async submit(questionId: string, choiceIndex: number): Promise<AnswerResult> {
    const p = this.pending.get(questionId);
    if (!p) throw new Error('Câu hỏi đã hết hạn');
    this.pending.delete(questionId);
    return { correct: p.answer === choiceIndex, correctIndex: p.answer, explanation: p.explanation };
  }
}
