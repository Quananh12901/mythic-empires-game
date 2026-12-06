// Lấy ngân hàng câu hỏi từ trang HTML của web học tập "Ôn thi Tiền tệ, Ngân hàng và Fintech"
// và ghi ra src/config/learning/ttnh.json cho game.
//
// Cách dùng: node tools/import_learning.mjs <đường dẫn tới trang html đã tải>
//
// Trang khai báo từng chương bằng `const chN = (() => { ... })();`. Script cắt đúng các khối đó
// và chạy chúng trong vm cách ly (không có require, process, mạng) để lấy dữ liệu.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) {
  console.error('Thiếu đường dẫn trang html.');
  process.exit(1);
}
const html = fs.readFileSync(src, 'utf8');

const starts = [...html.matchAll(/const (ch\d+) = \(\(\) => \{/g)];
if (!starts.length) {
  console.error('Không tìm thấy khối chương nào.');
  process.exit(1);
}

const chapters = [];
for (const m of starts) {
  const end = html.indexOf('\n})();', m.index);
  if (end < 0) throw new Error(`Khối ${m[1]} không có điểm kết thúc`);
  const code = html.slice(m.index, end + '\n})();'.length) + `\n__out = ${m[1]};`;
  const box = { __out: null };
  vm.runInNewContext(code, box, { timeout: 2000 });
  const ch = box.__out;
  chapters.push({
    id: Number(ch.id),
    title: String(ch.title),
    questions: ch.questions.map((q) => ({
      id: String(q.id),
      q: String(q.q),
      options: q.options.map(String),
      answer: Number(q.answer),
      explain: String(q.explain ?? ''),
      level: Math.min(3, Math.max(1, Number(q.level) || 1)),
      src: String(q.src ?? ''),
    })),
  });
}

// Kiểm tra dữ liệu trước khi ghi.
const ids = new Set();
for (const ch of chapters) {
  for (const q of ch.questions) {
    if (ids.has(q.id)) throw new Error(`Trùng mã câu ${q.id}`);
    ids.add(q.id);
    if (q.options.length < 2) throw new Error(`Câu ${q.id} có ít hơn 2 đáp án`);
    if (!(q.answer >= 0 && q.answer < q.options.length)) throw new Error(`Câu ${q.id} có đáp án sai chỉ số`);
  }
}

const out = {
  source: 'Ôn thi Tiền tệ, Ngân hàng và Fintech',
  importedAt: new Date().toISOString().slice(0, 10),
  chapters,
};
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dest = path.join(root, 'src', 'config', 'learning', 'ttnh.json');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, JSON.stringify(out, null, 1) + '\n');
console.log(`Đã ghi ${dest}`);
for (const ch of chapters) console.log(`  Chương ${ch.id}: ${ch.title} (${ch.questions.length} câu)`);
console.log(`  Tổng: ${ids.size} câu`);
