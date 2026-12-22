/**
 * Gọi máy chủ tài khoản (/api/*, Cloudflare Pages Function trong functions/api/[[path]].ts).
 * Lỗi trả về có `status` để nơi gọi phân biệt sai mật khẩu, hết phiên, trùng tiến trình hay mất mạng.
 */
import type { SaveData } from '../core/types';

export class ApiError extends Error {
  constructor(
    message: string,
    /** 0 nghĩa là không tới được máy chủ. */
    readonly status: number,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const API = 'api';
/** Bản lưu nén gzip. Trình duyệt chỉ cho gửi 64 KB lúc rời trang, bản lưu JSON có thể nặng hơn. */
const PACKED_TYPE = 'application/x-mythic-save+gzip';

export async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string; keepalive?: boolean; packed?: { bytes: Uint8Array<ArrayBuffer>; base: number | null } } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (init.packed) {
    headers['content-type'] = PACKED_TYPE;
    if (init.packed.base !== null) headers['x-save-base'] = String(init.packed.base);
  }
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  let res: Response;
  try {
    res = await fetch(`${API}/${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.packed ? init.packed.bytes : init.body === undefined ? undefined : JSON.stringify(init.body),
      keepalive: init.keepalive,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại', 0);
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  let data: Record<string, unknown> = {};
  if (!isJson) {
    // Máy chủ trả trang HTML thay vì JSON (ví dụ Vite SPA fallback 200 hoặc 404 khi chưa bật máy chủ tài khoản).
    throw new ApiError(
      'Máy chủ tài khoản chưa kết nối được. Hãy kiểm tra lại mạng hoặc quay về màn hình chính và chọn Chơi ngay.',
      0,
    );
  }
  try {
    data = await res.json();
  } catch {
    throw new ApiError('Phản hồi từ máy chủ không hợp lệ. Hãy thử lại sau.', 0);
  }
  if (!res.ok) throw new ApiError(typeof data.error === 'string' ? data.error : `Lỗi máy chủ (${res.status})`, res.status, data);
  return data as T;
}

export interface AuthResult {
  token: string;
  username: string;
}

export interface RemoteSave {
  save: SaveData | null;
  updatedAt: number;
}

export const accountApi = {
  register: (username: string, password: string) => request<AuthResult>('register', { method: 'POST', body: { username, password } }),
  login: (username: string, password: string) => request<AuthResult>('login', { method: 'POST', body: { username, password } }),
  claim: (username: string, code: string, password: string) =>
    request<AuthResult>('claim', { method: 'POST', body: { username, code, password } }),
  me: (token: string) => request<{ username: string }>('me', { token }),
  logout: (token: string) => request<{ ok: boolean }>('logout', { method: 'POST', token }),
  getSave: (token: string) => request<RemoteSave>('save', { token }),
  /** `base`: mốc của bản trên máy chủ mà máy này đang dựa vào. Máy chủ trả 409 nếu thiết bị khác đã lưu sau mốc đó. null: so theo giờ như bản cũ. */
  putSave: (token: string, save: SaveData, base: number | null, keepalive = false, packed?: Uint8Array<ArrayBuffer>) =>
    request<{ updatedAt: number }>('save', {
      method: 'PUT',
      token,
      keepalive,
      ...(packed ? { packed: { bytes: packed, base } } : { body: { save, base } }),
    }),
};
