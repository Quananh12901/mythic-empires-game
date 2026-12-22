/** Tài khoản đang đăng nhập trong lần chơi này. null khi chơi khách hoặc chạy chế độ nhà phát triển không cần đăng nhập. */
import { sessionStore, type SaveManager } from '../systems/SaveManager';
import { accountApi } from './api';
import type { CloudSync } from './CloudSync';

export interface ActiveAccount {
  username: string;
  token: string;
  sync: CloudSync;
  saves: SaveManager;
}

let active: ActiveAccount | null = null;

export function currentAccount(): ActiveAccount | null {
  return active;
}

export function setAccount(a: ActiveAccount): void {
  active = a;
}

/** Gửi nốt tiến trình, huỷ phiên trên máy chủ, rồi tải lại trang về màn đăng nhập. */
export async function logout(): Promise<void> {
  if (!active) return;
  active.saves.saveNow();
  await active.sync.flush().catch(() => undefined);
  active.sync.halt();
  await accountApi.logout(active.token).catch(() => undefined);
  sessionStore.clear();
  location.reload();
}
