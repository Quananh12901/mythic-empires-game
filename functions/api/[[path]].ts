/**
 * Hàm Cloudflare Pages cho mọi đường dẫn /api/*: nối phần xử lý tài khoản (`server/accounts.ts`)
 * với cơ sở dữ liệu D1 (binding `DB`).
 */
import { handle } from '../../server/accounts.ts';
import { d1KV, type D1Like } from '../../server/d1kv.ts';

interface Context {
  request: Request;
  env: { DB: D1Like };
}

export const onRequest = async (context: Context): Promise<Response> => {
  try {
    return await handle(context.request, d1KV(context.env.DB));
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: 'Máy chủ gặp lỗi. Thử lại sau ít phút' }), {
      status: 500,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
};
