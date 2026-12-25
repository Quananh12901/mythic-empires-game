import { describe, expect, it } from 'vitest';
import { handle, hashClaimCode, LIMITS, makeClaimCode, MemoryKV, PBKDF2_ITER } from '../server/accounts.ts';

const BASE = 'https://game.test/api';

function call(kv: MemoryKV, method: string, path: string, body?: unknown, token?: string, now?: number) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const req = new Request(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return handle(req, kv, now);
}

async function register(kv: MemoryKV, username = 'NgoKhong', password = 'matkhau123') {
  const res = await call(kv, 'POST', '/register', { username, password });
  return { res, data: (await res.json()) as { token: string; username: string; error?: string } };
}

const save = (updatedAt: number) => ({ version: 2, updatedAt, buildings: [], civ: 'hoaquason' });

describe('Máy chủ tài khoản', () => {
  it('đăng ký trả mã phiên, không lưu mật khẩu gốc', async () => {
    const kv = new MemoryKV();
    const { res, data } = await register(kv);
    expect(res.status).toBe(201);
    expect(data.username).toBe('NgoKhong');
    expect(data.token.length).toBeGreaterThan(30);
    const stored = [...kv.map.values()].join('\n');
    expect(stored).not.toContain('matkhau123');
    expect(stored).not.toContain(data.token);
  });

  it('tên trùng (không phân biệt hoa thường) bị từ chối', async () => {
    const kv = new MemoryKV();
    await register(kv);
    const { res } = await register(kv, 'ngokhong');
    expect(res.status).toBe(409);
  });

  it('kiểm tra tên và mật khẩu khi đăng ký', async () => {
    const kv = new MemoryKV();
    expect((await register(kv, 'ab')).res.status).toBe(400);
    expect((await register(kv, 'có dấu')).res.status).toBe(400);
    expect((await register(kv, 'hople', '123')).res.status).toBe(400);
  });

  it('đăng nhập đúng và sai', async () => {
    const kv = new MemoryKV();
    await register(kv);
    const ok = await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'matkhau123' });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { username: string }).username).toBe('NgoKhong');
    const bad = await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'sai-mat-khau' });
    expect(bad.status).toBe(401);
    const none = await call(kv, 'POST', '/login', { username: 'khongco', password: 'matkhau123' });
    expect(none.status).toBe(401);
    // Hai lỗi giống nhau để không lộ tên nào đã có người dùng.
    expect(await bad.clone().json()).toEqual(await none.clone().json());
  });

  it('sai nhiều lần thì bị khoá một lúc', async () => {
    const kv = new MemoryKV();
    await register(kv);
    const t0 = 1_000_000;
    for (let i = 0; i < LIMITS.maxFails; i++) await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'sai-sai' }, undefined, t0);
    const locked = await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'matkhau123' }, undefined, t0 + 1000);
    expect(locked.status).toBe(429);
    const later = await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'matkhau123' }, undefined, t0 + LIMITS.lockMs + 1);
    expect(later.status).toBe(200);
  });

  it('người khác gõ sai mật khẩu chỉ khoá chính họ, chủ tài khoản vẫn đăng nhập được', async () => {
    const kv = new MemoryKV();
    await register(kv);
    const t0 = 2_000_000;
    const from = (ip: string, password: string, t = t0) =>
      handle(
        new Request(BASE + '/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
          body: JSON.stringify({ username: 'ngokhong', password }),
        }),
        kv,
        t,
      );
    for (let i = 0; i < LIMITS.maxFails; i++) expect((await from('203.0.113.9', 'doan-mo')).status).toBe(401);
    expect((await from('203.0.113.9', 'matkhau123', t0 + 1000)).status).toBe(429);
    expect((await from('198.51.100.7', 'matkhau123', t0 + 1000)).status).toBe(200);
    // Không lưu địa chỉ IP gốc.
    expect([...kv.map.keys(), ...kv.map.values()].join('\n')).not.toContain('203.0.113.9');
  });

  it('đăng nhập đúng thì xoá số lần sai trước đó', async () => {
    const kv = new MemoryKV();
    await register(kv);
    for (let i = 0; i < LIMITS.maxFails - 1; i++) await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'sai-sai' });
    expect((await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'matkhau123' })).status).toBe(200);
    expect((await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'sai-sai' })).status).toBe(401);
    expect((await call(kv, 'POST', '/login', { username: 'ngokhong', password: 'matkhau123' })).status).toBe(200);
  });

  it('bản lưu gửi kèm mốc đã tải: thẻ mở từ lâu không đè được tiến trình của thiết bị khác', async () => {
    const kv = new MemoryKV();
    const { data } = await register(kv);
    const put = (body: unknown) => call(kv, 'PUT', '/save', body, data.token);
    // Chưa có bản nào trên máy chủ: mốc 0.
    expect((await put({ save: save(100), base: 0 })).status).toBe(200);
    // Máy tính tải bản 100 rồi lưu bản 200.
    expect((await put({ save: save(200), base: 100 })).status).toBe(200);
    // Điện thoại vẫn đang giữ bản 100, giờ máy mới hơn (900) nhưng mốc đã tải là 100: bị từ chối.
    const stale = await put({ save: save(900), base: 100 });
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { updatedAt: number }).updatedAt).toBe(200);
    // Máy tính lưu tiếp được, kể cả khi giờ máy lùi lại.
    expect((await put({ save: save(150), base: 200 })).status).toBe(200);
    const got = (await (await call(kv, 'GET', '/save', undefined, data.token)).json()) as { updatedAt: number };
    expect(got.updatedAt).toBe(150);
  });

  it('phiên: /me, đăng xuất, hết hạn', async () => {
    const kv = new MemoryKV();
    const { data } = await register(kv, 'Kael', 'rongvang1');
    expect((await call(kv, 'GET', '/me', undefined, data.token)).status).toBe(200);
    expect((await call(kv, 'GET', '/me')).status).toBe(401);
    expect((await call(kv, 'GET', '/me', undefined, data.token, Date.now() + LIMITS.sessionMs + 1000)).status).toBe(401);
    expect((await call(kv, 'POST', '/logout', undefined, data.token)).status).toBe(200);
    expect((await call(kv, 'GET', '/me', undefined, data.token)).status).toBe(401);
  });

  it('thẻ mở từ bản game cũ không ghi đè được bản lưu đã theo lưới làng rộng, kể cả khi ép', async () => {
    const kv = new MemoryKV();
    const { data } = await register(kv);
    const put = (body: unknown) => call(kv, 'PUT', '/save', body, data.token);
    expect((await put({ save: save(100), base: 0 })).status).toBe(200);
    expect((await put({ save: { ...save(200), grid: 60 }, base: 100 })).status).toBe(200);
    expect((await put({ save: save(300), base: 200, force: true })).status).toBe(409);
    expect((await put({ save: { ...save(300), grid: 60 }, base: 200 })).status).toBe(200);
  });

  it('lưu và đọc tiến trình, chặn bản cũ ghi đè bản mới', async () => {
    const kv = new MemoryKV();
    const { data } = await register(kv);
    const empty = (await (await call(kv, 'GET', '/save', undefined, data.token)).json()) as { save: unknown };
    expect(empty.save).toBeNull();

    expect((await call(kv, 'PUT', '/save', { save: save(200) }, data.token)).status).toBe(200);
    const got = (await (await call(kv, 'GET', '/save', undefined, data.token)).json()) as { save: { civ: string }; updatedAt: number };
    expect(got.updatedAt).toBe(200);
    expect(got.save.civ).toBe('hoaquason');

    expect((await call(kv, 'PUT', '/save', { save: save(100) }, data.token)).status).toBe(409);
    expect((await call(kv, 'PUT', '/save', { save: save(100), force: true }, data.token)).status).toBe(200);
    expect((await call(kv, 'PUT', '/save', { save: { version: 1 } }, data.token)).status).toBe(400);
    expect((await call(kv, 'PUT', '/save', { save: save(300) })).status).toBe(401);
  });

  it('nhận bản lưu nén gzip lúc rời trang, vẫn xét mốc, từ chối gói phình quá lớn', async () => {
    const kv = new MemoryKV();
    const { data } = await register(kv);
    const zip = async (text: string) =>
      new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const put = async (text: string, base: number) =>
      handle(
        new Request('https://game.test/api/save', {
          method: 'PUT',
          headers: { 'content-type': 'application/x-mythic-save+gzip', 'x-save-base': String(base), authorization: `Bearer ${data.token}` },
          body: await zip(text),
        }),
        kv,
      );
    expect((await put(JSON.stringify(save(100)), 0)).status).toBe(200);
    expect((await put(JSON.stringify(save(200)), 50)).status).toBe(409);
    expect((await put(JSON.stringify({ ...save(200), x: 'a'.repeat(5_000_000) }), 100)).status).toBe(400);
    const got = (await (await call(kv, 'GET', '/save', undefined, data.token)).json()) as { updatedAt: number };
    expect(got.updatedAt).toBe(100);
  });

  it('mỗi tài khoản có bản lưu riêng', async () => {
    const kv = new MemoryKV();
    const a = (await register(kv, 'nguoi_a', 'matkhau1')).data;
    const b = (await register(kv, 'nguoi_b', 'matkhau2')).data;
    await call(kv, 'PUT', '/save', { save: { ...save(5), civ: 'longtoc' } }, a.token);
    const gotB = (await (await call(kv, 'GET', '/save', undefined, b.token)).json()) as { save: unknown };
    expect(gotB.save).toBeNull();
  });

  it('Kael chỉ thuộc tài khoản Quananh12901: tài khoản khác gửi lên hay tải về đều bị gỡ', async () => {
    const kael = (updatedAt: number) => ({
      ...save(updatedAt),
      civ: 'longtoc',
      heroes: { roster: { kael: { level: 90, xp: 0 }, vanlong: { level: 5, xp: 0 } }, team: ['kael', 'vanlong', null, null, null] },
    });
    type Got = { save: { heroes: { roster: Record<string, unknown>; team: (string | null)[] } } };
    const kv = new MemoryKV();
    const other = await register(kv, 'NguoiKhac');
    expect((await call(kv, 'PUT', '/save', { save: kael(10) }, other.data.token)).status).toBe(200);
    const got = (await (await call(kv, 'GET', '/save', undefined, other.data.token)).json()) as Got;
    expect(got.save.heroes.roster.kael).toBeUndefined();
    expect(got.save.heroes.team).toEqual([null, 'vanlong', null, null, null]);

    // Bản đã nằm sẵn trong kho từ trước khi có luật này cũng bị gỡ lúc tải về.
    kv.map.set('save/nguoikhac', JSON.stringify({ updatedAt: 20, data: kael(20) }));
    const old = (await (await call(kv, 'GET', '/save', undefined, other.data.token)).json()) as Got;
    expect(old.save.heroes.roster.kael).toBeUndefined();
    expect(old.save.heroes.team).toEqual([null, 'vanlong', null, null, null]);

    const owner = await register(kv, 'Quananh12901');
    await call(kv, 'PUT', '/save', { save: kael(30) }, owner.data.token);
    const mine = (await (await call(kv, 'GET', '/save', undefined, owner.data.token)).json()) as Got;
    expect(mine.save.heroes.roster.kael).toEqual({ level: 90, xp: 0 });
    expect(mine.save.heroes.team[0]).toBe('kael');
  });

  it('mật khẩu băm bằng PBKDF2 và lưu số vòng', async () => {
    const kv = new MemoryKV();
    await register(kv);
    const rec = JSON.parse(kv.map.get('user/ngokhong')!) as { algo: string; iter: number };
    expect(rec.algo).toBe('pbkdf2-sha256');
    expect(rec.iter).toBe(PBKDF2_ITER);
    expect([...kv.map.values()].join('\n')).not.toContain('matkhau123');
  });

  async function pendingUser(kv: MemoryKV, now: number, exp = now + 1e6) {
    const rec = { name: 'Cu_Cu', createdAt: 1, fails: 0, lockUntil: 0, reset: { codeHash: await hashClaimCode('ABCD2345'), exp } };
    kv.map.set('user/cu_cu', JSON.stringify(rec));
  }

  it('tài khoản chuyển sang phải nhận bằng mã', async () => {
    const kv = new MemoryKV();
    const now = 5_000_000;
    await pendingUser(kv, now);
    const login = await call(kv, 'POST', '/login', { username: 'cu_cu', password: 'matkhaumoi' }, undefined, now);
    expect(login.status).toBe(403);
    const lb = (await login.json()) as { error: string; claim?: boolean };
    expect(lb.error).toContain('mã nhận tài khoản');
    expect(lb.claim).toBe(true);

    const claim = await call(kv, 'POST', '/claim', { username: 'cu_cu', code: 'abcd 2345', password: 'matkhaumoi' }, undefined, now);
    expect(claim.status).toBe(200);
    expect(((await claim.json()) as { token: string }).token.length).toBeGreaterThan(30);
    expect((await call(kv, 'POST', '/login', { username: 'cu_cu', password: 'matkhaumoi' }, undefined, now)).status).toBe(200);
    expect((await call(kv, 'POST', '/claim', { username: 'cu_cu', code: 'ABCD2345', password: 'matkhaumoi' }, undefined, now)).status).toBe(400);
  });

  it('mã sai hoặc hết hạn bị từ chối, sai nhiều lần thì khoá', async () => {
    const now = 5_000_000;
    const kv = new MemoryKV();
    await pendingUser(kv, now);
    const claim = (code: string, t = now) => call(kv, 'POST', '/claim', { username: 'cu_cu', code, password: 'matkhaumoi' }, undefined, t);
    expect((await claim('ZZZZ2222')).status).toBe(401);

    const kv2 = new MemoryKV();
    await pendingUser(kv2, now, now - 1);
    expect((await call(kv2, 'POST', '/claim', { username: 'cu_cu', code: 'ABCD2345', password: 'matkhaumoi' }, undefined, now)).status).toBe(410);

    for (let i = 0; i < LIMITS.maxFails - 1; i++) await claim('ZZZZ2222');
    expect((await claim('ABCD2345')).status).toBe(429);
  });

  it('đăng ký trùng tên tài khoản đang chờ nhận bị từ chối', async () => {
    const kv = new MemoryKV();
    await pendingUser(kv, 1);
    expect((await register(kv, 'Cu_Cu', 'matkhau123')).res.status).toBe(409);
  });

  it('makeClaimCode chỉ dùng bảng chữ dễ đọc', () => {
    for (let i = 0; i < 200; i++) expect(makeClaimCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  });
});

