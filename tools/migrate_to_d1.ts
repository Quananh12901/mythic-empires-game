/**
 * Chuyển dữ liệu tài khoản từ Netlify Blobs sang D1.
 *
 * Chạy: npx tsx tools/migrate_to_d1.ts <export.json> <out.sql>
 * - export.json: mảng [{ key, value }] xuất từ kho Netlify `mythic-accounts`.
 * - out.sql: các câu INSERT vào bảng `kv`, đem chạy bằng `wrangler d1 execute`.
 * Bảng "tên đăng nhập, mã nhận" chỉ in ra màn hình, không ghi vào file nào.
 *
 * CHỈ CHẠY MỘT LẦN. Chạy lại sau khi người chơi đã nhận tài khoản sẽ đặt lại tài khoản của họ về trạng thái
 * chờ mã và ghi đè bản lưu bằng bản cũ từ Netlify.
 *
 * Giữ `quananh12901` và tài khoản có cấp người chơi từ 5 trở lên. Mật khẩu cũ (scrypt) bị bỏ;
 * mỗi tài khoản giữ lại nhận một mã để đặt mật khẩu mới. Khoá `session/` không chép.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stripExclusiveHeroes } from '../src/config/exclusive.ts';
import { levelFromXp } from '../src/systems/PlayerManager.ts';
import { hashClaimCode, makeClaimCode } from '../server/accounts.ts';

const KEEP_ALWAYS = 'quananh12901';
const MIN_LEVEL = 5;
const RESET_MS = 30 * 24 * 3600 * 1000;

export interface Plan {
  sql: string;
  codes: { username: string; code: string }[];
  skipped: string[];
  /** Số bản lưu được ghi. */
  saves: number;
  /** Tài khoản được giữ nhưng không có bản lưu đọc được. */
  withoutSave: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function parseObj(text: string | undefined): Record<string, unknown> | null {
  if (text == null) return null;
  try {
    const v = JSON.parse(text);
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
}

const sqlQuote = (s: string) => s.replace(/'/g, "''");

/** D1 giới hạn một câu SQL 100.000 byte; chừa dư. */
const STMT_BUDGET = 90_000;
const utf8 = new TextEncoder();

/**
 * Câu SQL ghi một khoá. Giá trị lớn được cắt trên chuỗi gốc (không cắt giữa cặp thay thế UTF-16):
 * đoạn đầu là INSERT ... ON CONFLICT, các đoạn sau nối bằng UPDATE ... value || '...'.
 */
function statements(key: string, value: string): string[] {
  const k = sqlQuote(key);
  const head = `INSERT INTO kv (key, value) VALUES ('${k}', '`;
  const headEnd = `') ON CONFLICT(key) DO UPDATE SET value = excluded.value;`;
  const tail = `UPDATE kv SET value = value || '`;
  const tailEnd = `' WHERE key = '${k}';`;
  const room = (pre: string, post: string) => STMT_BUDGET - utf8.encode(pre + post).length;

  const out: string[] = [];
  let first = true;
  let cur = '';
  let curBytes = 0;
  const flush = () => {
    out.push(first ? head + cur + headEnd : tail + cur + tailEnd);
    first = false;
    cur = '';
    curBytes = 0;
  };
  for (const ch of value) {
    const esc = ch === "'" ? "''" : ch;
    const n = utf8.encode(esc).length;
    const limit = first ? room(head, headEnd) : room(tail, tailEnd);
    if (curBytes + n > limit) flush();
    cur += esc;
    curBytes += n;
  }
  flush();
  return out;
}

export async function planMigration(entries: { key: string; value: string }[], now: number): Promise<Plan> {
  const users = new Map<string, string>();
  const saves = new Map<string, string>();
  for (const e of entries) {
    if (e.key.startsWith('user/')) users.set(e.key.slice(5), e.value);
    else if (e.key.startsWith('save/')) saves.set(e.key.slice(5), e.value);
  }

  const lines: string[] = [];
  const codes: Plan['codes'] = [];
  const skipped = new Set<string>();
  const withoutSave: string[] = [];
  let saveCount = 0;

  for (const name of new Set([...users.keys(), ...saves.keys()])) {
    const user = parseObj(users.get(name));
    const wrapper = parseObj(saves.get(name));
    // Bản lưu có thể bọc { updatedAt, data } (cách máy chủ lưu) hoặc là chính SaveData.
    const save = wrapper ? (isObj(wrapper.data) ? wrapper.data : wrapper) : null;
    if (!user) {
      skipped.add(name);
      continue;
    }
    const keep = name === KEEP_ALWAYS || (save !== null && levelFromXp(Number((save.player as { xp?: number } | undefined)?.xp) || 0) >= MIN_LEVEL);
    if (!keep) {
      skipped.add(name);
      continue;
    }

    const code = makeClaimCode();
    const record = {
      name: typeof user.name === 'string' ? user.name : name,
      createdAt: typeof user.createdAt === 'number' ? user.createdAt : now,
      fails: 0,
      lockUntil: 0,
      reset: { codeHash: await hashClaimCode(code), exp: now + RESET_MS },
    };
    lines.push(...statements(`user/${name}`, JSON.stringify(record)));
    codes.push({ username: name, code });

    if (wrapper && save) {
      stripExclusiveHeroes(save, name);
      lines.push(...statements(`save/${name}`, JSON.stringify({ updatedAt: Number(wrapper.updatedAt) || now, data: save })));
      saveCount++;
    } else {
      withoutSave.push(name);
    }
  }

  return { sql: lines.join('\n') + (lines.length ? '\n' : ''), codes, skipped: [...skipped], saves: saveCount, withoutSave };
}

async function main(): Promise<void> {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error('Cách dùng: npx tsx tools/migrate_to_d1.ts <export.json> <out.sql>');
    process.exit(1);
  }
  const entries = JSON.parse(readFileSync(input, 'utf8')) as { key: string; value: string }[];
  const plan = await planMigration(entries, Date.now());
  writeFileSync(output, plan.sql, 'utf8');
  console.log('Tên đăng nhập\tMã nhận');
  for (const c of plan.codes) console.log(`${c.username}\t${c.code}`);
  for (const n of plan.withoutSave) console.warn(`CẢNH BÁO: ${n} được giữ nhưng không có bản lưu đọc được`);
  console.log(`\n${plan.codes.length} tài khoản, ${plan.saves} bản lưu. Bỏ ${plan.skipped.length}: ${plan.skipped.join(', ') || '(không)'}`);
  console.log(`SQL ghi vào ${output}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
