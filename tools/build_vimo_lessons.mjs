// Dựng src/config/learning/vimoCurriculum.json, vimoExtra.json, vimoChapterTests.json
// từ data-src/vimo/lessons/ch<N>.json. Mỗi file chương:
// { "lessons": [{ "id", "title", "ids": [...], "extra": [câu bổ sung] }], "tests": [15 câu] }
// Số phút đọc tính theo số chữ của file bài (khoảng 150 chữ một phút).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const write = (p, v) => fs.writeFileSync(path.join(ROOT, p), JSON.stringify(v, null, 1) + '\n');

const bank = read('src/config/learning/vimo.json');
const known = new Set(bank.chapters.flatMap((c) => c.questions.map((q) => q.id)));
const words = (md) => md.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const chapters = [];
const seen = new Map();
const extra = [];
const tests = [];
for (const ch of bank.chapters) {
  const file = path.join(ROOT, `data-src/vimo/lessons/ch${ch.id}.json`);
  const spec = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { lessons: [], tests: [] };
  const lessons = spec.lessons.map((l) => {
    const md = path.join(ROOT, `src/content/learning/vimo/ch${ch.id}/${l.id}.md`);
    const minutes = fs.existsSync(md) ? Math.max(5, Math.round(words(fs.readFileSync(md, 'utf8')) / 150)) : 9;
    for (const id of l.ids) if (!known.has(id)) throw new Error(`${l.id}: không có câu ${id}`);
    for (const q of l.extra ?? []) extra.push({ src: 'Bổ sung', level: 2, ...q });
    return { id: l.id, title: l.title, file: `vimo/ch${ch.id}/${l.id}.md`, minutes, srcs: [], ids: l.ids, extraChecks: (l.extra ?? []).map((q) => q.id) };
  });
  // một câu chỉ thuộc một bài (tính trên cả môn; bài có thể dùng câu của chương khác)
  for (const l of lessons) for (const id of l.ids) {
    if (seen.has(id)) throw new Error(`${id} thuộc cả ${seen.get(id)} và ${l.id}`);
    seen.set(id, l.id);
  }
  chapters.push({ id: ch.id, key: `vm${ch.id}`, title: ch.title, lessons });
  if (spec.tests?.length) tests.push({ chapter: ch.id, questions: spec.tests.map((q) => ({ src: 'Kiểm tra chương', level: 2, ...q })) });
}
// chương đã có bài thì mọi câu ngân hàng của nó phải thuộc một bài nào đó
for (const ch of bank.chapters) {
  if (!chapters.find((c) => c.id === ch.id)?.lessons.length) continue;
  const miss = ch.questions.map((q) => q.id).filter((id) => !seen.has(id));
  if (miss.length) throw new Error(`chương ${ch.id} chưa gán: ${miss.join(', ')}`);
}
write('src/config/learning/vimoCurriculum.json', { chapters });
write('src/config/learning/vimoExtra.json', { questions: extra });
write('src/config/learning/vimoChapterTests.json', { chapters: tests });
console.log(chapters.map((c) => `ch${c.id}: ${c.lessons.length} bài`).join(', '), `| bổ sung ${extra.length} | kiểm tra ${tests.reduce((n, t) => n + t.questions.length, 0)}`);
