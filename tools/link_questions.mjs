/**
 * Gắn mỗi câu hỏi với bài và mục (`##`) nói về nội dung của câu, để câu sai có đường dẫn về bài học.
 * Câu ngân hàng và câu bổ sung đã biết thuộc bài nào (cùng quy tắc với Curriculum), chỉ tìm mục.
 * Câu kiểm tra cuối chương và câu tính toán soạn thêm thì tìm cả bài lẫn mục trong chương của nó.
 * Cách tìm: so từ và cặp từ của câu (đề, đáp án đúng, lời giải) với từng mục, từ hiếm nặng hơn.
 * Chạy: node tools/link_questions.mjs [--show N]. Ghi src/config/learning/lessonRefs.json.
 * Chỗ máy chọn chưa đúng thì sửa bằng tools/link_overrides.json: { "mã câu": ["mã bài", "tên mục"] }.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = path.join(ROOT, 'src/config/learning');
const read = (f) => JSON.parse(fs.readFileSync(path.join(CFG, f), 'utf8'));
const SUBJECTS = [
  { bank: 'ttnh.json', cur: 'curriculum.json', tests: 'chapterTests.json', extra: 'extraQuestions.json', calc: 'ttnhCalc.json' },
  { bank: 'vimo.json', cur: 'vimoCurriculum.json', tests: 'vimoChapterTests.json', extra: 'vimoExtra.json', calc: 'vimoCalc.json' },
  { bank: 'lhp.json', cur: 'lhpCurriculum.json', tests: 'lhpChapterTests.json', calc: 'lhpCalc.json' },
  { bank: 'triet.json', cur: 'trietCurriculum.json', tests: 'trietChapterTests.json' },
];
const overrideFile = path.join(ROOT, 'tools/link_overrides.json');
const overrides = fs.existsSync(overrideFile) ? JSON.parse(fs.readFileSync(overrideFile, 'utf8')) : {};

const terms = (text) => {
  const w = text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)];
};
const count = (list) => list.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map());

/** Các mục `##` của bài. Bỏ hộp "Ý cần nhớ" vì nó nhắc lại mọi mục. */
function sections(lesson) {
  const md = fs.readFileSync(path.join(ROOT, 'src/content/learning', lesson.file), 'utf8').replace(/\r/g, '');
  return md
    .split(/^## /m)
    .slice(1)
    .map((s) => {
      const [title, ...rest] = s.split('\n');
      const body = rest.join('\n').replace(/^> \[!nho\][\s\S]*?(?=^[^>]|(?![\s\S]))/m, '').replace(/^Nguồn:.*$/m, '');
      const t = [...terms(title), ...terms(title), ...terms(title), ...terms(body)];
      return { lesson: lesson.id, title: title.trim(), tf: count(t), len: t.length };
    });
}

const refs = {};
const weak = [];
const show = [];
for (const s of SUBJECTS) {
  const chapters = read(s.cur).chapters;
  const secs = new Map(chapters.map((c) => [c.id, c.lessons.flatMap(sections)]));
  const all = [...secs.values()].flat();
  const avg = all.reduce((a, x) => a + x.len, 0) / all.length;
  const df = new Map();
  for (const x of all) for (const t of x.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const bm25 = (q, x) => {
    let v = 0;
    for (const [t, n] of q) {
      const f = x.tf.get(t);
      if (!f) continue;
      const idf = Math.log(1 + (all.length - df.get(t) + 0.5) / (df.get(t) + 0.5));
      v += Math.min(n, 3) * idf * ((f * 2.2) / (f + 1.2 * (0.4 + (0.6 * x.len) / avg)));
    }
    return v;
  };
  const byId = new Map();
  const bySrc = new Map();
  for (const l of chapters.flatMap((c) => c.lessons)) {
    for (const id of [...(l.ids ?? []), ...l.extraChecks]) byId.set(id, l.id);
    for (const x of l.srcs) bySrc.set(x, l.id);
  }
  const link = (q, chapter) => {
    const owner = byId.get(q.id) ?? bySrc.get(q.src);
    const pool = owner ? all.filter((x) => x.lesson === owner) : secs.get(chapter);
    const query = count([...terms(q.q), ...terms(q.options[q.answer]), ...terms(q.options[q.answer]), ...terms(q.explain ?? '')]);
    const ranked = pool.map((x) => ({ x, v: bm25(query, x) })).sort((a, b) => b.v - a.v);
    let best = ranked[0].x;
    if (q.section) {
      best = secs.get(chapter).find((x) => x.lesson === q.src && x.title === q.section);
      if (!best) throw new Error(`Sai mục bài tính: ${q.id}`);
    } else if (overrides[q.id]) {
      best = all.find((x) => x.lesson === overrides[q.id][0] && x.title === overrides[q.id][1]);
      if (!best) throw new Error(`Sửa tay sai mục: ${q.id}`);
    } else if (!owner && (!ranked[1] || ranked[0].v < ranked[1].v * 1.12)) {
      weak.push(`${q.id} | ${q.q} => ${q.options[q.answer]}\n     1 ${best.lesson} ${best.title}\n     2 ${ranked[1]?.x.lesson} ${ranked[1]?.x.title}`);
    }
    ((refs[best.lesson] ??= {})[best.title] ??= []).push(q.id);
    show.push(`${q.id} | ${q.q.slice(0, 110)} => ${q.options[q.answer].slice(0, 60)}\n     ${best.lesson} ${best.title}`);
  };
  for (const c of read(s.bank).chapters) for (const q of c.questions) link(q, c.id);
  if (s.extra) for (const q of read(s.extra).questions) link(q, 0);
  for (const c of read(s.tests).chapters) for (const q of c.questions) link(q, c.chapter);
  if (s.calc) for (const c of read(s.calc).chapters) for (const q of c.questions) link(q, c.id);
}
fs.writeFileSync(path.join(CFG, 'lessonRefs.json'), `${JSON.stringify(refs)}\n`);
const n = Number(process.argv[process.argv.indexOf('--show') + 1]) || 0;
if (process.argv.includes('--show')) for (let i = 0; i < n; i++) console.log(show[Math.floor(((i + 0.5) * show.length) / n)]);
if (process.argv.includes('--weak')) console.log(weak.join('\n'));
console.log(`${show.length} câu, ${weak.length} câu cần xem lại bằng mắt`);
