/** Chọn tối đa `count` đáp án sai trong `total` đáp án. Luôn chừa lại đáp án đúng và ít nhất một đáp án sai. */
export function pickWrong(total: number, answer: number, count: number, rng: () => number = Math.random): number[] {
  const wrong = Array.from({ length: total }, (_, i) => i).filter((i) => i !== answer);
  const take = Math.max(0, Math.min(count, wrong.length - 1));
  for (let i = wrong.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [wrong[i], wrong[j]] = [wrong[j], wrong[i]];
  }
  return wrong.slice(0, take).sort((a, b) => a - b);
}
