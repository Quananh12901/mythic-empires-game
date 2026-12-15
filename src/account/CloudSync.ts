/**
 * Đồng bộ bản lưu lên tài khoản. Mỗi lần SaveManager ghi xong (`save:written`) thì hẹn gửi sau vài giây,
 * gộp nhiều thay đổi thành một lần gửi. Rời trang thì gửi ngay bằng `keepalive` để không mất tiến trình.
 *
 * Mỗi lần gửi kèm `base`: mốc của bản trên máy chủ mà máy này đang dựa vào. Thiết bị khác đã lưu sau mốc đó thì
 * máy chủ trả 409. Gặp 409 hoặc 401 (hết phiên) thì ngừng gửi để không ghi đè, và báo người chơi. Tải lại trang thì
 * `main.ts` thấy mốc trên máy chủ đã khác nên dùng bản mới từ máy chủ, bản trên máy này được chép sang khoá sao lưu.
 */
import { bus } from '../core/EventBus';
import type { SaveData } from '../core/types';
import type { SaveManager } from '../systems/SaveManager';
import { toast } from '../ui/Toast';
import { accountApi, ApiError } from './api';

const DELAY_MS = 4000;
const RETRY_MS = 20000;

export type SyncState = 'idle' | 'pending' | 'sending' | 'offline' | 'stopped';

export class CloudSync {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sending: Promise<void> | null = null;
  private dirty = false;
  state: SyncState = 'idle';
  /** Mốc lần gửi thành công gần nhất. */
  lastSynced = 0;

  constructor(
    private token: string,
    private saves: SaveManager,
    /** Mốc bản trên máy chủ mà bản đang chơi dựa vào. null: chưa biết (mất mạng lúc mở và máy chưa từng ghi mốc). */
    private base: number | null,
    /** Nghe sự kiện "đã ghi bản lưu". Kiểm thử truyền hàm riêng để hai thiết bị giả không nghe lẫn nhau. */
    onWritten: (cb: () => void) => void = (cb) => void bus.on('save:written', cb),
  ) {
    onWritten(() => this.schedule(DELAY_MS));
  }

  schedule(delay: number): void {
    if (this.state === 'stopped') return;
    this.dirty = true;
    if (this.state !== 'offline') this.state = 'pending';
    if (!this.timer) this.timer = setTimeout(() => void this.push(), delay);
  }

  /** Gửi ngay những gì còn chưa gửi. Dùng trước khi đăng xuất. */
  async flush(): Promise<void> {
    if (this.sending) await this.sending;
    if (this.dirty) await this.push();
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
  private send(data: SaveData, keepalive = false): Promise<void> {
    return accountApi
      .putSave(this.token, data, this.base, keepalive)
      .then((r) => {
        this.base = r.updatedAt;
        this.saves.setSyncedBase(r.updatedAt);
        this.lastSynced = Date.now();
        this.state = this.dirty ? 'pending' : 'idle';
        if (this.dirty) this.schedule(DELAY_MS);
      })
      .catch((err: unknown) => {
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 409) {
          this.stop('Tài khoản vừa được lưu ở thiết bị khác. Tải lại trang để chơi tiếp bản mới nhất');
        } else if (status === 401) {
          this.stop('Phiên đăng nhập đã hết hạn. Tải lại trang để đăng nhập, tiến trình trên máy này vẫn còn');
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
    toast(message, 'error');
  }
}
