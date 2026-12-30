// Lấy ngân hàng câu hỏi môn Kinh tế vĩ mô cho game, ghi ra src/config/learning/vimo.json.
//
// Cách dùng: node tools/import_macro.mjs <trang html đã tải của web "Ôn Kinh tế vĩ mô MES303">
//
// Nguồn:
// - Trang web: mảng `const qz=` (quiz 4 đáp án), `const tf=` (Đúng/Sai) và mảng `const D=` của
//   phần "Ôn tập LMS: Chương 1". Script cắt đúng các khối đó và chạy trong vm cách ly.
// - data-src/vimo/lms_c2_c3.json, lms_c4.json: trang xem lại bài trên LMS HUB.
// - data-src/vimo/lms_c5.json: đề và lựa chọn từ phiên làm bài đã hoàn tất.
// - data-src/vimo/lms_explain_c*.json: lời giải cho các câu LMS.
// Dùng --lms-only để giữ lại phần câu hỏi của web khi không có trang HTML.
// - data-src/vimo/lms_overrides.json: sửa đáp án của câu LMS (nhãn sót, đáp án nhắc "(a) và (b)").
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2];
if (!src) {
  console.error('Thiếu đường dẫn trang html.');
  process.exit(1);
}
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const saved = src === '--lms-only' ? readJson('src/config/learning/vimo.json').chapters : null;
const html = saved ? '' : fs.readFileSync(src, 'utf8');

/** Cắt mảng `const <name>=[...]` (tìm sau chuỗi `after` nếu có) bằng cách đếm ngoặc, rồi chạy trong vm. */
function grab(name, after = '') {
  const from = after ? html.indexOf(after) : 0;
  if (from < 0) throw new Error(`Không tìm thấy ${after}`);
  const at = html.indexOf(`const ${name}=[`, from);
  if (at < 0) throw new Error(`Không tìm thấy khối ${name}`);
  const start = html.indexOf('=', at) + 1;
  let depth = 0;
  let quote = null;
  let k = start;
  for (; k < html.length; k++) {
    const c = html[k];
    if (quote) {
      if (c === '\\') k++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0) break;
    }
  }
  return vm.runInNewContext(`(${html.slice(start, k + 1)})`, {}, { timeout: 2000 });
}

const titles = new Map(
  saved ? saved.map(({ id, title }) => [id, title]) :
    [...html.matchAll(/<section class="view" id="v-c(\d)">[\s\S]*?<h1>([^<]*)<\/h1>/g)].map((m) => [Number(m[1]), m[2].trim()]),
);
if (titles.size !== 8) throw new Error(`Cần 8 chương, tìm thấy ${titles.size}`);

/** Câu có đáp án nhắc tới đáp án khác ("Tất cả các câu trên") thì không được xáo. */
const REFERS = /tất cả|cả hai|các câu trên|ở trên|đều đúng|đều sai|không điều nào|không có điều nào/i;
const fixed = (options) => options.some((o) => REFERS.test(o));
const clean = (s) => String(s).replace(/^\([a-d]\)\s*/i, '').trim();

const chapters = [...titles].sort((a, b) => a[0] - b[0]).map(([id, title]) => ({ id, title, questions: [] }));
const push = (ch, q) => {
  const c = chapters.find((x) => x.id === Number(ch));
  if (!c) throw new Error(`Chương lạ ${ch}`);
  c.questions.push(q);
};
const counter = new Map();
const nextId = (ch, kind) => {
  const k = `${ch}${kind}`;
  counter.set(k, (counter.get(k) ?? 0) + 1);
  return `vm${ch}${kind}${counter.get(k)}`;
};
const mcq = (ch, kind, srcLabel, q, options, answer, explain) => {
  const opts = options.map(clean);
  const item = { id: nextId(ch, kind), q: String(q).trim(), options: opts, answer: Number(answer), explain: String(explain ?? '').trim(), level: 2, src: srcLabel };
  if (fixed(opts)) item.fixedOrder = true;
  push(ch, item);
  return item;
};

const lms = {
  ...readJson('data-src/vimo/lms_c2_c3.json'),
  4: readJson('data-src/vimo/lms_c4.json'),
  5: readJson('data-src/vimo/lms_c5.json'),
};
if (saved) {
  for (const c of saved) for (const q of c.questions) {
    if (q.src !== 'Đúng/Sai' && !(q.src === 'LMS' && c.id in lms)) push(c.id, q);
  }
} else {
  for (const [ch, q, opts, ans, why] of grab('qz')) mcq(ch, 'q', 'Quiz', q, opts, ans, why);
  for (const x of grab('D', 'id="lmsC1List"')) mcq(1, 'lms', 'LMS', x.q, x.o, x.a, x.w);
}

const overrides = readJson('data-src/vimo/lms_overrides.json');
for (const ch of Object.keys(lms).sort()) {
  const explain = readJson(`data-src/vimo/lms_explain_c${ch}.json`);
  for (const x of lms[ch]) {
    const id = `vm${ch}lms${(counter.get(`${ch}lms`) ?? 0) + 1}`;
    const o = overrides[id] ?? {};
    const item = mcq(ch, 'lms', 'LMS', o.q ?? x.q, o.options ?? x.o, x.a, explain[id]);
    if (o.fixedOrder) item.fixedOrder = true;
  }
}

// Đúng/Sai: [chương, phát biểu, 1 đúng / 0 sai, lời giải]
if (saved) {
  for (const c of saved) for (const q of c.questions) if (q.src === 'Đúng/Sai') push(c.id, q);
} else {
  for (const [ch, q, ans, why] of grab('tf')) {
    push(ch, { id: nextId(ch, 'tf'), q: String(q).trim(), options: ['Đúng', 'Sai'], answer: ans ? 0 : 1, explain: String(why ?? '').trim(), level: 1, src: 'Đúng/Sai', fixedOrder: true });
  }
}

// Kiểm tra dữ liệu trước khi ghi.
const ids = new Set();
for (const ch of chapters) {
  for (const q of ch.questions) {
    if (ids.has(q.id)) throw new Error(`Trùng mã câu ${q.id}`);
    ids.add(q.id);
    if (q.options.length < 2) throw new Error(`Câu ${q.id} có ít hơn 2 đáp án`);
    if (!(q.answer >= 0 && q.answer < q.options.length)) throw new Error(`Câu ${q.id} có đáp án sai chỉ số`);
    if (!q.explain) throw new Error(`Câu ${q.id} thiếu lời giải`);
  }
}

const out = { source: 'Ôn Kinh tế vĩ mô MES303', importedAt: new Date().toISOString().slice(0, 10), chapters };
const dest = path.join(root, 'src/config/learning/vimo.json');
fs.writeFileSync(dest, JSON.stringify(out, null, 1) + '\n');
const count = (pred) => chapters.reduce((s, c) => s + c.questions.filter(pred).length, 0);
console.log(`Đã ghi ${path.relative(root, dest)}: ${count((q) => q.options.length === 4)} câu 4 đáp án, ${count((q) => q.options.length === 2)} câu Đúng/Sai.`);
