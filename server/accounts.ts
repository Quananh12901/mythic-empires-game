/**
 * Máy chủ tài khoản của Mythic Empires: đăng ký, đăng nhập, phiên đăng nhập và bản lưu trên mạng.
 *
 * Phần này không phụ thuộc nền tảng (chỉ dùng WebCrypto): nhận một kho khoá-giá trị (`KV`) và trả về `Response`, nên kiểm thử
 * được bằng Vitest với kho trong bộ nhớ. `functions/api/[[path]].ts` nối nó với D1 (bảng `kv`).
 *
 * Khoá trong kho:
 * - `user/<tên viết thường>`: tên hiển thị, muối, mật khẩu đã băm (PBKDF2-SHA256), mã nhận tài khoản nếu có, số lần đăng nhập sai.
 * - `session/<sha256 của mã phiên>`: tên tài khoản và hạn phiên. Mã phiên gốc chỉ trình duyệt giữ.
 * - `save/<tên viết thường>`: bản lưu trò chơi (JSON) và mốc `updatedAt`.
 * - `fail/<tên viết thường>/<băm địa chỉ IP>`: số lần nhập sai mật khẩu hoặc mã nhận từ một địa chỉ, và hạn khoá.
 */
import { stripExclusiveHeroes } from '../src/config/exclusive.ts';
import { handlePvp, type SqlDb } from './pvp.ts';

export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

interface UserRecord {
  name: string;
  algo?: 'pbkdf2-sha256';
  iter?: number;
  salt?: string;
  hash?: string;
  /** Có khi tài khoản vừa chuyển từ máy chủ cũ: phải nhận bằng mã trước khi đăng nhập. */
  reset?: { codeHash: string; exp: number };
  createdAt: number;
  /** Trường cũ, không còn dùng: khoá đăng nhập nay tính theo từng địa chỉ (`fail/...`). */
  fails: number;
  lockUntil: number;
}

interface FailRecord {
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
  /**
   * Sai mật khẩu chừng này lần liền thì khoá đăng nhập một lúc. Khoá theo cặp tài khoản và địa chỉ IP,
   * nên người khác gõ sai mật khẩu của bạn chỉ khoá chính họ, không khoá bạn.
   */
  maxFails: 8,
  lockMs: 10 * 60 * 1000,
  saveBytes: 512 * 1024,
};

/**
 * Số vòng PBKDF2-SHA256. Đo trên Cloudflare Workers ngày 13/12/2026: 10.000 vòng tốn 2–5 ms CPU,
 * 20.000 vòng có lần lên 9 ms, sát giới hạn 10 ms của gói miễn phí. Mỗi bản ghi lưu số vòng riêng,
 * nên đổi số này không làm hỏng mật khẩu đã đặt.
 */
export const PBKDF2_ITER = 10000;

/** Bảng chữ của mã nhận tài khoản: bỏ I, O, 0, 1 cho dễ đọc. */
export const CLAIM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Kiểu nội dung của bản lưu nén, khớp với `src/account/api.ts`. */
/** Bản lưu đã theo lưới làng rộng (src/systems/widerVillage.ts). */
const isWide = (data: unknown): boolean => typeof (data as { grid?: unknown } | null)?.grid === 'number';

const PACKED_TYPE = 'application/x-mythic-save+gzip';

const enc = new TextEncoder();

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** So sánh hằng thời gian trên hai chuỗi byte. */
function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<{ algo: 'pbkdf2-sha256'; iter: number; salt: string; hash: string }> {
  const salt = randomBytes(16);
  const hash = await pbkdf2(password, salt, PBKDF2_ITER);
  return { algo: 'pbkdf2-sha256', iter: PBKDF2_ITER, salt: toB64(salt), hash: toB64(hash) };
}

/** Bản ghi cũ (scrypt, không có `algo`) không còn xác thực được: coi như sai mật khẩu. */
export async function verifyPassword(
  password: string,
  rec: { algo?: string; iter?: number; salt?: string; hash?: string },
): Promise<boolean> {
  if (rec.algo !== 'pbkdf2-sha256' || !rec.salt || !rec.hash || !rec.iter) return false;
  const got = await pbkdf2(password, fromB64(rec.salt), rec.iter);
  return equalBytes(fromB64(rec.hash), got);
}

async function sha256(s: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))));
}

/** SHA-256 hex của mã nhận đã viết hoa và bỏ khoảng trắng. */
export const hashClaimCode = (code: string) => sha256(code.toUpperCase().replace(/\s+/g, ''));

/** Mã nhận tài khoản 8 ký tự, rút từ `CLAIM_ALPHABET` (32 chữ nên không lệch xác suất). */
export function makeClaimCode(): string {
  return [...randomBytes(8)].map((b) => CLAIM_ALPHABET[b % CLAIM_ALPHABET.length]).join('');
}

export function json(status: number, body: unknown): Response {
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

/** Giải nén gzip, dừng ngay khi vượt giới hạn bản lưu để gói nén nhỏ không phình ra quá lớn. */
async function gunzip(req: Request): Promise<string | null> {
  if (!req.body) return null;
  const reader = req.body.pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > LIMITS.saveBytes * 2) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** Bản lưu gửi lúc rời trang: nội dung là bản lưu nén gzip, mốc `base` nằm ở tiêu đề. */
async function packedSave(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const save = JSON.parse((await gunzip(req)) ?? 'null');
    const base = req.headers.get('x-save-base');
    return { save, base: base === null ? null : Number(base) };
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
  const token = toB64(randomBytes(32)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rec: SessionRecord = { user, exp: now + LIMITS.sessionMs };
  await kv.set(`session/${await sha256(token)}`, JSON.stringify(rec));
  return token;
}

/** Khoá ghi số lần nhập sai của một tài khoản từ địa chỉ gửi yêu cầu. Chỉ lưu băm của địa chỉ. */
async function failKey(req: Request, user: string): Promise<string> {
  const ip = req.headers.get('cf-connecting-ip') ?? '';
  return `fail/${user}/${(await sha256(`ip:${ip}`)).slice(0, 24)}`;
}

/** Số phút còn bị khoá (0 nếu không bị khoá). */
async function lockedMinutes(kv: KV, key: string, now: number): Promise<number> {
  const f = await readJson<FailRecord>(kv, key);
  return f && f.lockUntil > now ? Math.ceil((f.lockUntil - now) / 60000) : 0;
}

async function noteFail(kv: KV, key: string, now: number): Promise<void> {
  const f = (await readJson<FailRecord>(kv, key)) ?? { fails: 0, lockUntil: 0 };
  f.fails += 1;
  if (f.fails >= LIMITS.maxFails) {
    f.fails = 0;
    f.lockUntil = now + LIMITS.lockMs;
  }
  await kv.set(key, JSON.stringify(f));
}

/** Tài khoản của yêu cầu (theo mã phiên trong tiêu đề Authorization), hoặc null. */
async function authUser(req: Request, kv: KV, now: number): Promise<{ key: string; token: string } | null> {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,})$/.exec(req.headers.get('authorization') ?? '');
  if (!m) return null;
  const s = await readJson<SessionRecord>(kv, `session/${await sha256(m[1])}`);
  if (!s || s.exp < now) return null;
  return { key: s.user, token: m[1] };
}

/** Xử lý một yêu cầu tới /api/*. `now` cho phép kiểm thử chỉnh đồng hồ. */
export async function handle(req: Request, kv: KV, now = Date.now(), db?: SqlDb): Promise<Response> {
  const path = new URL(req.url).pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  if (path === '/register' && method === 'POST') {
    const c = credentials(await body(req));
    if (typeof c === 'string') return fail(400, c);
    const key = c.username.toLowerCase();
    if (await kv.get(`user/${key}`)) return fail(409, 'Tên đăng nhập này đã có người dùng');
    const rec: UserRecord = { name: c.username, ...(await hashPassword(c.password)), createdAt: now, fails: 0, lockUntil: 0 };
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
    if (rec.reset)
      return json(403, { error: 'Tài khoản này vừa chuyển sang máy chủ mới. Nhập mã nhận tài khoản.', claim: true });
    const fk = await failKey(req, key);
    const min = await lockedMinutes(kv, fk, now);
    if (min) return fail(429, `Đăng nhập sai nhiều lần. Thử lại sau ${min} phút`);
    if (!(await verifyPassword(c.password, rec))) {
      await noteFail(kv, fk, now);
      return fail(401, wrong);
    }
    await kv.delete(fk);
    if (rec.fails || rec.lockUntil) {
      rec.fails = 0;
      rec.lockUntil = 0;
      await kv.set(`user/${key}`, JSON.stringify(rec));
    }
    return json(200, { token: await newSession(kv, key, now), username: rec.name });
  }

  if (path === '/claim' && method === 'POST') {
    const b = await body(req);
    const c = credentials(b);
    if (typeof c === 'string') return fail(400, c);
    const key = c.username.toLowerCase();
    const rec = await readJson<UserRecord>(kv, `user/${key}`);
    if (!rec?.reset) return fail(400, 'Tài khoản này không cần nhận bằng mã');
    const fk = await failKey(req, key);
    const min = await lockedMinutes(kv, fk, now);
    if (min) return fail(429, `Nhập sai nhiều lần. Thử lại sau ${min} phút`);
    if (rec.reset.exp < now) return fail(410, 'Mã nhận tài khoản đã hết hạn');
    const code = typeof b?.code === 'string' ? b.code : '';
    if ((await hashClaimCode(code)) !== rec.reset.codeHash) {
      await noteFail(kv, fk, now);
      return fail(401, 'Mã nhận tài khoản không đúng');
    }
    await kv.delete(fk);
    const next: UserRecord = { name: rec.name, ...(await hashPassword(c.password)), createdAt: rec.createdAt, fails: 0, lockUntil: 0 };
    await kv.set(`user/${key}`, JSON.stringify(next));
    return json(200, { token: await newSession(kv, key, now), username: rec.name });
  }

  const auth = await authUser(req, kv, now);
  if (!auth) return fail(401, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại');

  if (path === '/logout' && method === 'POST') {
    await kv.delete(`session/${await sha256(auth.token)}`);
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
    const b = req.headers.get('content-type') === PACKED_TYPE ? await packedSave(req) : await body(req);
    const data = b?.save as Record<string, unknown> | undefined;
    if (!data || typeof data !== 'object' || data.version !== 2 || !Array.isArray(data.buildings))
      return fail(400, 'Bản lưu không đúng định dạng');
    if (JSON.stringify(data).length > LIMITS.saveBytes) return fail(413, 'Bản lưu quá lớn');
    // Tướng độc quyền (Kael) chỉ chủ tài khoản được giữ; bản lưu sửa tay ở trình duyệt cũng không lách được.
    stripExclusiveHeroes(data, auth.key);
    const updatedAt = typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt) ? data.updatedAt : now;
    const old = await readJson<SaveRecord>(kv, `save/${auth.key}`);
    // `base`: mốc của bản trên máy chủ mà máy gửi đã tải về hoặc ghi lên lần cuối. Khác mốc hiện có nghĩa là
    // thiết bị khác đã lưu trong lúc đó, nên không được ghi đè, dù giờ trên máy gửi mới hơn (thẻ mở từ lâu, giờ máy lệch).
    // Máy chưa gửi `base` (bản game cũ) thì so theo giờ như trước.
    const base = typeof b?.base === 'number' && Number.isFinite(b.base) ? b.base : null;
    const conflict = old && (base !== null ? old.updatedAt !== base : old.updatedAt > updatedAt);
    // Thẻ mở từ trước bản 0.13.0 không biết lưới 60 ô: ghi đè lên bản đã rộng sẽ làm lệch cả làng. Bắt tải lại trang, kể cả khi `force`.
    const narrow = old && isWide(old.data) && !isWide(data);
    if (old && (narrow || (conflict && b?.force !== true)))
      return json(409, { error: 'Có tiến trình mới hơn trên thiết bị khác', updatedAt: old.updatedAt });
    await kv.set(`save/${auth.key}`, JSON.stringify({ updatedAt, data } satisfies SaveRecord));
    return json(200, { ok: true, updatedAt });
  }

  if (db && (path === '/pvp' || path.startsWith('/pvp/'))) {
    const rec = await readJson<UserRecord>(kv, `user/${auth.key}`);
    if (!rec) return fail(401, 'Tài khoản không còn tồn tại');
    const r = await handlePvp({ path, method, user: auth.key, name: rec.name, readBody: () => body(req) }, kv, db, now);
    return json(r.status, r.body);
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
