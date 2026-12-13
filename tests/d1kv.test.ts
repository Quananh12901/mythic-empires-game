import { describe, expect, it } from 'vitest';
import { d1KV, type D1Like } from '../server/d1kv.ts';

/** D1 giả trong bộ nhớ: nhận ra đúng ba câu SQL của d1KV và ghi lại các câu đã gửi. */
function fakeD1() {
  const rows = new Map<string, string>();
  const sqls: string[] = [];
  const db: D1Like = {
    prepare(sql: string) {
      sqls.push(sql);
      return {
        bind(...args: unknown[]) {
          return {
            async first<T = unknown>() {
              if (sql === 'SELECT value FROM kv WHERE key = ?') {
                const v = rows.get(String(args[0]));
                return (v === undefined ? null : { value: v }) as T | null;
              }
              throw new Error('SQL lạ: ' + sql);
            },
            async run() {
              if (sql.startsWith('INSERT INTO kv')) rows.set(String(args[0]), String(args[1]));
              else if (sql.startsWith('DELETE FROM kv')) rows.delete(String(args[0]));
              else throw new Error('SQL lạ: ' + sql);
              return {};
            },
          };
        },
      };
    },
  };
  return { db, sqls };
}

describe('d1KV', () => {
  it('khoá chưa có trả null', async () => {
    expect(await d1KV(fakeD1().db).get('x')).toBeNull();
  });

  it('set hai lần cùng khoá thì get trả giá trị sau', async () => {
    const kv = d1KV(fakeD1().db);
    await kv.set('a', '1');
    await kv.set('a', '2');
    expect(await kv.get('a')).toBe('2');
  });

  it('delete xong thì get trả null', async () => {
    const kv = d1KV(fakeD1().db);
    await kv.set('a', '1');
    await kv.delete('a');
    expect(await kv.get('a')).toBeNull();
  });

  it('gửi đúng các câu SQL', async () => {
    const { db, sqls } = fakeD1();
    const kv = d1KV(db);
    await kv.get('a');
    await kv.set('a', '1');
    await kv.delete('a');
    expect(sqls).toEqual([
      'SELECT value FROM kv WHERE key = ?',
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      'DELETE FROM kv WHERE key = ?',
    ]);
  });
});
