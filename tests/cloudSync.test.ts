import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle, MemoryKV } from '../server/accounts.ts';
import { planStartSave } from '../src/account/startPlan';

// Gửi thẳng vào phần xử lý của máy chủ, kho trong bộ nhớ.
const kv = new MemoryKV();
let token = '';
async function call(method: string, path: string, body?: unknown) {
  const res = await handle(
    new Request(`https://game.test/api/${path}`, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    kv,
    Date.now(),
  );
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const { ApiError } = await vi.importActual<typeof import('../src/account/api')>('../src/account/api');
    throw new ApiError(String(data.error), res.status, data);
  }
  return data;
}
/** Máy chủ nhận được nhưng phản hồi của lần gửi kế tiếp bị rớt. */
const dropReply = { next: false };
const sentPacked: Uint8Array[] = [];
vi.mock('../src/ui/Toast', () => ({ toast: vi.fn() }));
vi.mock('../src/account/api', async (orig) => {
  const actual = await orig<typeof import('../src/account/api')>();
  return {
    ...actual,
    accountApi: {
      getSave: () => call('GET', 'save'),
      putSave: async (_t: string, save: unknown, base: number | null, _keepalive?: boolean, packed?: Uint8Array) => {
        if (packed) sentPacked.push(packed);
        const r = await call('PUT', 'save', { save, base });
        if (dropReply.next) {
          dropReply.next = false;
          throw new Error('mất phản hồi');
        }
        return r;
      },
    },
  };
});

const { CloudSync } = await import('../src/account/CloudSync');
const { SaveManager } = await import('../src/systems/SaveManager');
const { toast } = await import('../src/ui/Toast');

const KEY = 'mythic.account.ngokhong';

/** Bộ nhớ của một thiết bị. Mỗi lần ghi bản lưu báo cho đồng bộ của chính thiết bị đó (thay cho sự kiện chung). */
class Store {
  map = new Map<string, string>();
  onWrite?: () => void;
  getItem = (k: string) => this.map.get(k) ?? null;
  setItem = (k: string, v: string) => {
    this.map.set(k, v);
    if (k === KEY) this.onWrite?.();
  };
  removeItem = (k: string) => void this.map.delete(k);
}


/** Mở game trên một thiết bị, theo cùng các bước với `openAccountSave` trong main.ts. */
async function open(store: Store) {
  const saves = new SaveManager(store, { key: KEY, migrateLegacy: false });
  const remote = (await call('GET', 'save')) as { save: unknown; updatedAt: number };
  const localAt = saves.storedUpdatedAt();
  const plan = planStartSave({ localAt, syncedBase: saves.syncedBase(), remoteAt: remote.updatedAt, hasRemote: !!remote.save, sent: saves.sentMarks() });
  if (plan.useRemote) {
    if (plan.backupLocal) saves.backupStored();
    saves.seed(remote.save);
  }
  saves.setSyncedBase(remote.updatedAt);
  const loaded = saves.load();
  if (!loaded.data.civ) {
    loaded.data.civ = 'hoaquason';
    saves.saveNow();
  }
  const sync = new CloudSync('t', saves, remote.updatedAt, (cb) => (store.onWrite = cb));
  return { saves, sync };
}

const gold = (s: InstanceType<typeof SaveManager>) => s.current()!.resources.gold;
const tick = () => vi.setSystemTime(Date.now() + 60_000);

describe('đồng bộ bản lưu giữa hai thiết bị', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    kv.map.clear();
    const res = await handle(
      new Request('https://game.test/api/register', { method: 'POST', body: JSON.stringify({ username: 'NgoKhong', password: 'matkhau123' }) }),
      kv,
    );
    token = ((await res.json()) as { token: string }).token;
  });
  afterEach(() => vi.useRealTimers());

  it('thẻ để mở từ lâu trên điện thoại không đè tiến trình chơi trên máy tính', async () => {
    const pc = await open(new Store());
    await pc.sync.flush();
    tick();
    const phoneStore = new Store();
    const phone = await open(phoneStore);
    expect(gold(phone.saves)).toBe(gold(pc.saves));

    // Chơi tiếp trên máy tính.
    tick();
    pc.saves.current()!.resources.gold += 500;
    pc.saves.saveNow();
    await pc.sync.flush();
    const serverGold = () => ((kv.map.get('save/ngokhong') && JSON.parse(kv.map.get('save/ngokhong')!).data.resources.gold) as number);
    expect(serverGold()).toBe(gold(pc.saves));

    // Điện thoại chuyển ra nền mà không chơi gì: không ghi, không gửi.
    tick();
    const before = phoneStore.getItem(KEY);
    phone.saves.saveIfChanged();
    phone.sync.flushOnLeave();
    await phone.sync.flush();
    expect(phoneStore.getItem(KEY)).toBe(before);
    expect(serverGold()).toBe(gold(pc.saves));
    expect(phone.sync.state).not.toBe('stopped');

    // Điện thoại chơi thêm trên bản cũ: máy chủ từ chối, đồng bộ dừng và báo.
    tick();
    phone.saves.current()!.resources.gold += 1;
    phone.saves.saveNow();
    phone.sync.flushOnLeave();
    await phone.sync.flush();
    expect(serverGold()).toBe(gold(pc.saves));
    expect(phone.sync.state).toBe('stopped');
    expect(vi.mocked(toast)).toHaveBeenCalledWith(expect.stringContaining('nơi khác'), 'error');

    // Tải lại trang trên điện thoại: dùng bản từ máy tính, phần chơi trên điện thoại vào bản sao lưu.
    tick();
    phone.saves.saveIfChanged();
    const reopened = await open(phoneStore);
    expect(gold(reopened.saves)).toBe(gold(pc.saves));
    expect(JSON.parse(phoneStore.getItem(`${KEY}.bak`)!).resources.gold).toBe(gold(pc.saves) - 500 + 1);

    // Từ đây điện thoại lưu lên bình thường.
    tick();
    reopened.saves.current()!.resources.gold += 7;
    reopened.saves.saveNow();
    await reopened.sync.flush();
    expect(serverGold()).toBe(gold(reopened.saves));
  });

  it('một thiết bị chơi liên tục vẫn lưu lên bình thường', async () => {
    const pc = await open(new Store());
    for (let i = 0; i < 5; i++) {
      tick();
      pc.saves.current()!.resources.gold += 10;
      pc.saves.saveNow();
      if (i % 2) pc.sync.flushOnLeave();
      await pc.sync.flush();
    }
    expect(pc.sync.state).not.toBe('stopped');
    expect(JSON.parse(kv.map.get('save/ngokhong')!).data.resources.gold).toBe(gold(pc.saves));
  });
});

describe('phản hồi bị rớt và mở nhiều thẻ', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    kv.map.clear();
    sentPacked.length = 0;
    const res = await handle(
      new Request('https://game.test/api/register', { method: 'POST', body: JSON.stringify({ username: 'NgoKhong', password: 'matkhau123' }) }),
      kv,
    );
    token = ((await res.json()) as { token: string }).token;
  });
  afterEach(() => vi.useRealTimers());
  const serverGold = () => JSON.parse(kv.map.get('save/ngokhong')!).data.resources.gold as number;
  const play = (s: InstanceType<typeof SaveManager>, n: number) => {
    tick();
    s.current()!.resources.gold += n;
    s.saveNow();
  };

  it('máy chủ đã nhận mà phản hồi bị rớt: vẫn gửi tiếp được, không tự chặn mình', async () => {
    const pc = await open(new Store());
    await pc.sync.flush();
    dropReply.next = true;
    play(pc.saves, 78);
    await pc.sync.flush();
    expect(pc.sync.state).toBe('offline');
    play(pc.saves, 1000);
    await pc.sync.flush();
    expect(pc.sync.state).toBe('idle');
    expect(serverGold()).toBe(gold(pc.saves));
  });

  it('phản hồi bị rớt rồi tải lại trang: giữ phần chơi mới trên máy', async () => {
    const store = new Store();
    const pc = await open(store);
    await pc.sync.flush();
    dropReply.next = true;
    play(pc.saves, 78);
    await pc.sync.flush();
    play(pc.saves, 1000);
    pc.sync.halt();
    const again = await open(store);
    expect(gold(again.saves)).toBe(gold(pc.saves));
  });

  it('thẻ cũ trên cùng máy không đè bản của thẻ đang chơi', async () => {
    const store = new Store();
    const a = await open(store);
    const b = await open(store);
    play(b.saves, 500);
    play(a.saves, 1);
    expect(JSON.parse(store.getItem(KEY)!).resources.gold).toBe(gold(b.saves));
    play(b.saves, 5);
    expect(JSON.parse(store.getItem(KEY)!).resources.gold).toBe(gold(b.saves));
  });

  it('bản lưu lớn được nén dưới 64 KB khi rời trang', async () => {
    // Nén cần hẹn giờ thật, chỉ giữ đồng hồ giả để phiên đăng nhập còn hạn.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_060_000);
    const pc = await open(new Store());
    await pc.sync.flush();
    pc.saves.current()!.learning.correctIds = Array.from({ length: 8000 }, (_, i) => `vm2lms${i}`);
    pc.saves.saveNow();
    pc.sync.flushOnLeave();
    await pc.sync.flush();
    expect(sentPacked).toHaveLength(1);
    expect(sentPacked[0].byteLength).toBeLessThan(60 * 1024);
  });
});

describe('chọn bản lưu khi mở game', () => {
  it('bản trên máy chủ do chính máy này gửi: dùng bản trên máy', () => {
    expect(planStartSave({ localAt: 900, syncedBase: 500, remoteAt: 600, hasRemote: true, sent: [500, 600] }).useRemote).toBe(false);
  });
  it('máy chủ không đổi từ lần đồng bộ cuối: dùng bản trên máy', () => {
    expect(planStartSave({ localAt: 900, syncedBase: 500, remoteAt: 500, hasRemote: true })).toEqual({ useRemote: false, backupLocal: false, ask: false });
  });
  it('máy chủ đã đổi: dùng bản máy chủ dù giờ trên máy mới hơn, sao lưu phần chưa gửi', () => {
    expect(planStartSave({ localAt: 900, syncedBase: 500, remoteAt: 600, hasRemote: true })).toEqual({ useRemote: true, backupLocal: true, ask: true });
    expect(planStartSave({ localAt: 500, syncedBase: 500, remoteAt: 600, hasRemote: true })).toEqual({ useRemote: true, backupLocal: false, ask: false });
  });
  it('máy chưa có mốc (bản game cũ): so theo giờ như trước', () => {
    expect(planStartSave({ localAt: 900, syncedBase: null, remoteAt: 600, hasRemote: true }).useRemote).toBe(false);
    expect(planStartSave({ localAt: 300, syncedBase: null, remoteAt: 600, hasRemote: true }).useRemote).toBe(true);
  });
  it('máy chủ chưa có bản nào: dùng bản trên máy', () => {
    expect(planStartSave({ localAt: 900, syncedBase: 0, remoteAt: 0, hasRemote: false }).useRemote).toBe(false);
  });
});
