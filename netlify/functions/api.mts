/**
 * Hàm Netlify cho mọi đường dẫn /api/*: nối phần xử lý tài khoản (`server/accounts.ts`)
 * với kho Netlify Blobs. Chế độ `strong` để vừa ghi xong là đọc lại được ngay.
 */
import { getStore } from '@netlify/blobs';
import { handle, type KV } from '../../server/accounts.ts';

export default async (req: Request): Promise<Response> => {
  const store = getStore({ name: 'mythic-accounts', consistency: 'strong' });
  const kv: KV = {
    get: (key) => store.get(key, { type: 'text' }),
    set: async (key, value) => {
      await store.set(key, value);
    },
    delete: (key) => store.delete(key),
  };
  try {
    return await handle(req, kv);
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: 'Máy chủ gặp lỗi. Thử lại sau ít phút' }), {
      status: 500,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
};

export const config = { path: '/api/*' };
