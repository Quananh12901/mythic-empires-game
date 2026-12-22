// Chỉ phục vụ nội dung đã đóng gói trong dist trên máy người chơi.
import { createServer } from 'node:http';
import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import { join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const dir = fileURLToPath(new URL('./dist/', import.meta.url));
const host = '127.0.0.1';
const port = 4173;
const address = 'http://' + host + ':' + port + '/';
const files = new Map();
const mime = {
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json',
};
function collect(folder = '') {
  for (const file of readdirSync(join(dir, folder), { withFileTypes: true })) {
    const path = join(folder, file.name);
    if (file.isDirectory()) collect(path);
    if (file.isFile() && Object.hasOwn(mime, extname(path))) {
      files.set('/' + path.split(sep).join('/'), join(dir, path));
    }
  }
}
collect();
const title = readFileSync(join(dir, 'index.html'), 'utf8').replace('<html ', '<html data-local-game ');
const server = createServer((req, res) => {
  if (req.headers.host !== host + ':' + port) return res.writeHead(403).end();
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, address).pathname);
  } catch {
    return res.writeHead(400).end();
  }
  if (path === '/' || path === '/index.html') {
    return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(title);
  }
  const file = files.get(path);
  if (!file) return res.writeHead(404).end();
  res.setHeader('Content-Type', mime[extname(file)]);
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(file);
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
});
server.on('error', err => {
  console.error(err.code === 'EADDRINUSE' ? 'Cổng 4173 đang bận. Hãy đóng cửa sổ game cũ rồi mở lại.' : err.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log('Mythic Empires  ·  Mở ' + address + ' trong trình duyệt để chơi. Nhấn Ctrl+C để dừng.');
  if (process.platform === 'win32') {
    spawn('explorer.exe', [address], { stdio: 'ignore' }).on('error', () => console.log(address));
  }
});
