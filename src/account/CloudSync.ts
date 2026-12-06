/**
 * Đồng bộ bản lưu lên tài khoản. Mỗi lần SaveManager ghi xong (`save:written`) thì hẹn gửi sau vài giây,
 * gộp nhiều thay đổi thành một lần gửi. Rời trang thì gửi ngay bằng `keepalive` để không mất tiến trình.
 *
 * Gặp 409 (thiết bị khác đã lưu bản mới hơn) hoặc 401 (hết phiên) thì ngừng gửi để không ghi đè, và báo người chơi.
 */
import { bus } from '../core/EventBus';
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
  ) {
    bus.on('save:written', () => this.schedule(DELAY_MS));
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
    this.dirty = false;
    accountApi.putSave(this.token, data, true).catch(() => {
      this.dirty = true;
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
    this.sending = accountApi
      .putSave(this.token, data)
      .then(() => {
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
          this.timer = setTimeout(() => void this.push(), RETRY_MS);
        }
      })
      .finally(() => {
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
