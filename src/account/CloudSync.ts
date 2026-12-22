/**
 * Đồng bộ bản lưu lên tài khoản. Mỗi lần SaveManager ghi xong (`save:written`) thì hẹn gửi sau vài giây,
 * gộp nhiều thay đổi thành một lần gửi. Rời trang thì gửi ngay bằng `keepalive` để không mất tiến trình.
 *
 * Mỗi lần gửi kèm `base`: mốc của bản trên máy chủ mà máy này đang dựa vào. Thiết bị khác đã lưu sau mốc đó thì
 * máy chủ trả 409. Nếu mốc trên máy chủ là bản do chính lần chơi này gửi (phản hồi bị rớt) thì nhận mốc đó và gửi lại.
 * Ngoài ra, gặp 409 hoặc 401 (hết phiên) thì ngừng gửi và gọi `onStopped` để hiện hộp thoại. Tải lại trang thì
 * `main.ts` hỏi người chơi giữ bản trên máy hay bản trên máy chủ.
 */
import { bus } from '../core/EventBus';
import type { SaveData } from '../core/types';
import type { SaveManager } from '../systems/SaveManager';
import { toast } from '../ui/Toast';
import { accountApi, ApiError } from './api';

const DELAY_MS = 4000;
const RETRY_MS = 20000;

/** Trình duyệt chỉ cho gửi 64 KB với `keepalive`. Chừa chỗ cho phần bọc ngoài. */
const KEEPALIVE_LIMIT = 60 * 1024;

/** Nén bản lưu nếu nó quá lớn để gửi lúc rời trang. null: gửi JSON thường. */
async function pack(data: SaveData): Promise<{ at: number; bytes: Uint8Array<ArrayBuffer> } | null> {
  if (typeof CompressionStream === 'undefined') return null;
  const at = data.updatedAt;
  const raw = new Blob([JSON.stringify(data)]);
  if (raw.size <= KEEPALIVE_LIMIT) return null;
  const zipped = await new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return { at, bytes: new Uint8Array(zipped) };
}

export type SyncState = 'idle' | 'pending' | 'sending' | 'offline' | 'stopped';

export class CloudSync {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending: Promise<void> | null = null;
  private dirty = false;
  state: SyncState = 'idle';
  /** Mốc các bản lần chơi này đã gửi. Không dùng danh sách trên máy vì thẻ khác cũng ghi vào đó. */
  private sent = new Set<number>();
  /** Bản nén sẵn của lần ghi mới nhất, để gửi kịp lúc rời trang. */
  private packed: { at: number; bytes: Uint8Array<ArrayBuffer> } | null = null;
  /** Mốc lần gửi thành công gần nhất. */
  lastSynced = 0;

  constructor(
    private token: string,
    private saves: SaveManager,
    /** Mốc bản trên máy chủ mà bản đang chơi dựa vào. null: chưa biết (mất mạng lúc mở và máy chưa từng ghi mốc). */
    private base: number | null,
    /** Nghe sự kiện "đã ghi bản lưu". Kiểm thử truyền hàm riêng để hai thiết bị giả không nghe lẫn nhau. */
    onWritten: (cb: () => void) => void = (cb) => void bus.on('save:written', cb),
    /** Báo người chơi khi ngừng đồng bộ. */
    private onStopped: (message: string) => void = (message) => toast(message, 'error'),
  ) {
    onWritten(() => {
      this.schedule(DELAY_MS);
      void this.repack();
    });
  }

  schedule(delay: number): void {
    if (this.state === 'stopped') return;
    this.dirty = true;
    if (this.state !== 'offline') this.state = 'pending';
    if (!this.timer) this.timer = setTimeout(() => void this.push(), delay);
  }

  private async repack(): Promise<void> {
    const data = this.saves.current();
    if (!data || this.state === 'stopped') return;
    const next = await pack(data).catch(() => null);
    // Lần nén sau có thể xong trước: chỉ giữ bản mới nhất.
    if (!next || !this.packed || next.at >= this.packed.at) this.packed = next;
  }

  /** Gửi ngay những gì còn chưa gửi. Dùng trước khi đăng xuất. */
  async flush(): Promise<void> {
    if (this.sending) await this.sending;
    if (this.dirty) await this.push();
    // Vừa nhận lại mốc sau khi phản hồi trước bị rớt: gửi thêm một lần cho xong.
    if (this.dirty && this.state === 'pending') await this.push();
  }

  /** Rời trang: gửi bản hiện tại với keepalive, trình duyệt vẫn gửi xong dù trang đã đóng. */
  flushOnLeave(): void {
    if (this.state === 'stopped' || !this.dirty) return;
    const data = this.saves.current();
    if (!data) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.dirty = false;
    // Đang gửi dở thì chờ xong để dùng mốc mới, tránh tự va chạm với chính lần gửi trước.
    const prev = this.sending ?? Promise.resolve();
    this.sending = prev
      .then(() => (this.state === 'stopped' ? undefined : this.send(data, true)))
      .finally(() => {
        this.sending = null;
      });
  }

  /** Gửi một bản lên máy chủ và cập nhật mốc. Lỗi 409/401 thì ngừng, lỗi mạng thì hẹn gửi lại. */
  private async send(data: SaveData, keepalive = false): Promise<void> {
    let packed = keepalive && this.packed?.at === data.updatedAt ? this.packed : null;
    // Vừa ghi xong đã rời trang thì chưa kịp nén: nén ngay, thường chỉ mất vài mili giây.
    if (keepalive && !packed) packed = await pack(data).catch(() => null);
    const at = packed?.at ?? data.updatedAt;
    this.sent.add(at);
    this.saves.noteSent(at);
    return accountApi
      .putSave(this.token, data, this.base, keepalive, packed?.bytes)
      .then((r) => {
        this.base = r.updatedAt;
        this.saves.setSyncedBase(r.updatedAt);
        this.lastSynced = Date.now();
        this.state = this.dirty ? 'pending' : 'idle';
        if (this.dirty) this.schedule(DELAY_MS);
      })
      .catch((err: unknown) => {
        const status = err instanceof ApiError ? err.status : 0;
        const remoteAt = err instanceof ApiError ? err.body.updatedAt : undefined;
        if (status === 409 && typeof remoteAt === 'number' && this.sent.has(remoteAt) && remoteAt !== this.base) {
          // Máy chủ đã nhận lần gửi trước, chỉ có phản hồi bị rớt.
          this.base = remoteAt;
          this.saves.setSyncedBase(remoteAt);
          this.dirty = true;
          this.state = 'pending';
          if (!this.timer) this.timer = setTimeout(() => void this.push(), 0);
        } else if (status === 409) {
          this.stop('Tài khoản này vừa được lưu ở nơi khác, nên phần bạn đang chơi không còn được gửi lên. Tải lại trang để chọn bản muốn giữ.');
        } else if (status === 401) {
          this.stop('Phiên đăng nhập đã hết hạn. Tải lại trang để đăng nhập. Tiến trình trên máy này vẫn còn.');
        } else {
          // Mất mạng hoặc máy chủ lỗi: bản trên máy vẫn còn, thử lại sau.
          if (this.state !== 'offline') toast('Chưa lưu được lên tài khoản. Trò chơi sẽ thử lại khi có mạng', 'error');
          this.state = 'offline';
          this.dirty = true;
          if (!this.timer) this.timer = setTimeout(() => void this.push(), RETRY_MS);
        }
      });
  }

  private async push(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.state === 'stopped' || !this.dirty) return;
    if (this.sending) {
      await this.sending;
      return this.push();
    }
    const data = this.saves.current();
    if (!data) return;
    this.dirty = false;
    this.state = 'sending';
    this.sending = this.send(data).finally(() => {
      this.sending = null;
    });
    await this.sending;
  }

  /** Ngừng hẳn, không báo gì (sau khi đăng xuất, phiên đã huỷ). */
  halt(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.state = 'stopped';
  }

  private stop(message: string): void {
    this.state = 'stopped';
    this.onStopped(message);
  }
}
