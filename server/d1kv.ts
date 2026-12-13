/**
 * Kho khoá-giá trị trên Cloudflare D1 cho `server/accounts.ts`.
 * `D1Like` chỉ khai báo phần nhỏ của `D1Database` được dùng, để thư mục `server/` không cần kiểu của Cloudflare.
 */
import type { KV } from './accounts.ts';

export interface D1Like {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
  };
}

export function d1KV(db: D1Like): KV {
  return {
    async get(key) {
      const row = await db.prepare('SELECT value FROM kv WHERE key = ?').bind(key).first<{ value: string }>();
      return row ? row.value : null;
    },
    async set(key, value) {
      await db
        .prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
        .bind(key, value)
        .run();
    },
    async delete(key) {
      await db.prepare('DELETE FROM kv WHERE key = ?').bind(key).run();
    },
  };
}
