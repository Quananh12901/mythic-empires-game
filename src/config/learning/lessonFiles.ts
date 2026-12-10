/**
 * File bài học Markdown trong src/content/learning/, tải lười: mỗi bài chỉ tải khi được mở.
 * Khoá là đường dẫn tương đối như "ch1/1.1.md" (trường `file` của curriculum.json).
 */
const loaders = import.meta.glob('../../content/learning/**/*.md', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const PREFIX = '../../content/learning/';
const files = new Map(Object.entries(loaders).map(([k, load]) => [k.slice(PREFIX.length), load]));

export function hasLessonFile(file: string): boolean {
  return files.has(file);
}

export function loadLesson(file: string): Promise<string> {
  const load = files.get(file);
  return load ? load() : Promise.reject(new Error(`Chưa có bài ${file}`));
}
