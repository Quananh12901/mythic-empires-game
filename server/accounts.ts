/**
 * Máy chủ tài khoản của Mythic Empires: đăng ký, đăng nhập, phiên đăng nhập và bản lưu trên mạng.
 *
 * Phần này không phụ thuộc Netlify: nhận một kho khoá-giá trị (`KV`) và trả về `Response`, nên kiểm thử
 * được bằng Vitest với kho trong bộ nhớ. `netlify/functions/api.mts` nối nó với Netlify Blobs.
 *
 * Khoá trong kho:
 * - `user/<tên viết thường>`: tên hiển thị, muối, mật khẩu đã băm (scrypt), số lần đăng nhập sai.
 * - `session/<sha256 của mã phiên>`: tên tài khoản và hạn phiên. Mã phiên gốc chỉ trình duyệt giữ.
 * - `save/<tên viết thường>`: bản lưu trò chơi (JSON) và mốc `updatedAt`.
 */
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { stripExclusiveHeroes } from '../src/config/exclusive.ts';

export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

interface UserRecord {
  name: string;
  salt: string;
  hash: string;
  createdAt: number;
  fails: number;
  lockUntil: number;
}

interface SessionRecord {
  user: string;
  exp: number;
}

interface SaveRecord {
  updatedAt: number;
  data: unknown;
}

export const LIMITS = {
  /** Tên đăng nhập: chữ không dấu, số, dấu chấm, gạch dưới. */
  username: /^[a-zA-Z0-9_.]{3,20}$/,
  passwordMin: 6,
  passwordMax: 72,
  sessionMs: 30 * 24 * 3600 * 1000,
  /** Sai mật khẩu chừng này lần liền thì khoá đăng nhập một lúc. */
  maxFails: 8,
  lockMs: 10 * 60 * 1000,
  saveBytes: 512 * 1024,
};

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<{ salt: string; hash: string }> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt);
  return { salt: salt.toString('base64'), hash: hash.toString('base64') };
}

export async function verifyPassword(password: string, salt: string, hash: string): Promise<boolean> {
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(password, Buffer.from(salt, 'base64'));
  return want.length === got.length && timingSafeEqual(want, got);
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

const fail = (status: number, error: string) => json(status, { error });

async function readJson<T>(kv: KV, key: string): Promise<T | null> {
  const text = await kv.get(key);
  if (text == null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text();
    if (text.length > LIMITS.saveBytes + 1024) return null;
    const o = JSON.parse(text);
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch {
    return null;
  }
}

function credentials(b: Record<string, unknown> | null): { username: string; password: string } | string {
  const username = typeof b?.username === 'string' ? b.username.trim() : '';
  const password = typeof b?.password === 'string' ? b.password : '';
  if (!LIMITS.username.test(username)) return 'Tên đăng nhập dài 3 đến 20 ký tự, chỉ gồm chữ không dấu, số, dấu chấm và gạch dưới';
  if (password.length < LIMITS.passwordMin || password.length > LIMITS.passwordMax)
    return `Mật khẩu dài ${LIMITS.passwordMin} đến ${LIMITS.passwordMax} ký tự`;
  return { username, password };
}

async function newSession(kv: KV, user: string, now: number): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const rec: SessionRecord = { user, exp: now + LIMITS.sessionMs };
  await kv.set(`session/${sha256(token)}`, JSON.stringify(rec));
  return token;
}

/** Tài khoản của yêu cầu (theo mã phiên trong tiêu đề Authorization), hoặc null. */
async function authUser(req: Request, kv: KV, now: number): Promise<{ key: string; token: string } | null> {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,})$/.exec(req.headers.get('authorization') ?? '');
  if (!m) return null;
  const s = await readJson<SessionRecord>(kv, `session/${sha256(m[1])}`);
  if (!s || s.exp < now) return null;
  return { key: s.user, token: m[1] };
}

/** Xử lý một yêu cầu tới /api/*. `now` cho phép kiểm thử chỉnh đồng hồ. */
export async function handle(req: Request, kv: KV, now = Date.now()): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/^\/(\.netlify\/functions\/api|api)/, '').replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  if (path === '/register' && method === 'POST') {
    const c = credentials(await body(req));
    if (typeof c === 'string') return fail(400, c);
    const key = c.username.toLowerCase();
    if (await kv.get(`user/${key}`)) return fail(409, 'Tên đăng nhập này đã có người dùng');
    const { salt, hash } = await hashPassword(c.password);
    const rec: UserRecord = { name: c.username, salt, hash, createdAt: now, fails: 0, lockUntil: 0 };
    await kv.set(`user/${key}`, JSON.stringify(rec));
    return json(201, { token: await newSession(kv, key, now), username: c.username });
  }

  if (path === '/login' && method === 'POST') {
    const c = credentials(await body(req));
    const wrong = 'Sai tên đăng nhập hoặc mật khẩu';
    if (typeof c === 'string') return fail(401, wrong);
    const key = c.username.toLowerCase();
    const rec = await readJson<UserRecord>(kv, `user/${key}`);
    if (!rec) return fail(401, wrong);
    if (rec.lockUntil > now) {
      const min = Math.ceil((rec.lockUntil - now) / 60000);
      return fail(429, `Đăng nhập sai nhiều lần. Thử lại sau ${min} phút`);
    }
    if (!(await verifyPassword(c.password, rec.salt, rec.hash))) {
      rec.fails += 1;
      if (rec.fails >= LIMITS.maxFails) {
        rec.fails = 0;
        rec.lockUntil = now + LIMITS.lockMs;
      }
      await kv.set(`user/${key}`, JSON.stringify(rec));
      return fail(401, wrong);
    }
    if (rec.fails || rec.lockUntil) {
      rec.fails = 0;
      rec.lockUntil = 0;
      await kv.set(`user/${key}`, JSON.stringify(rec));
    }
    return json(200, { token: await newSession(kv, key, now), username: rec.name });
  }

  const auth = await authUser(req, kv, now);
  if (!auth) return fail(401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại');

  if (path === '/logout' && method === 'POST') {
    await kv.delete(`session/${sha256(auth.token)}`);
    return json(200, { ok: true });
  }

  if (path === '/me' && method === 'GET') {
    const rec = await readJson<UserRecord>(kv, `user/${auth.key}`);
    if (!rec) return fail(401, 'Tài khoản không còn tồn tại');
    return json(200, { username: rec.name });
  }

  if (path === '/save' && method === 'GET') {
    const s = await readJson<SaveRecord>(kv, `save/${auth.key}`);
    // Gỡ cả ở đây: bản đã lưu trước khi có luật tướng độc quyền không được trả về nguyên vẹn.
    if (s?.data) stripExclusiveHeroes(s.data, auth.key);
    return json(200, { save: s?.data ?? null, updatedAt: s?.updatedAt ?? 0 });
  }

  if (path === '/save' && method === 'PUT') {
    const b = await body(req);
    const data = b?.save as Record<string, unknown> | undefined;
    if (!data || typeof data !== 'object' || data.version !== 2 || !Array.isArray(data.buildings))
      return fail(400, 'Bản lưu không đúng định dạng');
    if (JSON.stringify(data).length > LIMITS.saveBytes) return fail(413, 'Bản lưu quá lớn');
    // Tướng độc quyền (Kael) chỉ chủ tài khoản được giữ; bản lưu sửa tay ở trình duyệt cũng không lách được.
    stripExclusiveHeroes(data, auth.key);
    const updatedAt = typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt) ? data.updatedAt : now;
    const old = await readJson<SaveRecord>(kv, `save/${auth.key}`);
    // Bản cũ hơn bản đang có (ví dụ một thẻ trình duyệt mở từ lâu) không được ghi đè tiến trình mới hơn.
    if (old && old.updatedAt > updatedAt && b?.force !== true)
      return json(409, { error: 'Có tiến trình mới hơn trên thiết bị khác', updatedAt: old.updatedAt });
    await kv.set(`save/${auth.key}`, JSON.stringify({ updatedAt, data } satisfies SaveRecord));
    return json(200, { ok: true, updatedAt });
  }

  return fail(404, 'Không có đường dẫn này');
}

/** Kho trong bộ nhớ, dùng cho kiểm thử. */
export class MemoryKV implements KV {
  readonly map = new Map<string, string>();
  async get(k: string) {
    return this.map.get(k) ?? null;
  }
  async set(k: string, v: string) {
    this.map.set(k, v);
  }
  async delete(k: string) {
    this.map.delete(k);
  }
}
