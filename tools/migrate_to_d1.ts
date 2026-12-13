/**
 * Chuyển dữ liệu tài khoản từ Netlify Blobs sang D1.
 *
 * Chạy: npx tsx tools/migrate_to_d1.ts <export.json> <out.sql>
 * - export.json: mảng [{ key, value }] xuất từ kho Netlify `mythic-accounts`.
 * - out.sql: các câu INSERT vào bảng `kv`, đem chạy bằng `wrangler d1 execute`.
 * Bảng "tên đăng nhập, mã nhận" chỉ in ra màn hình, không ghi vào file nào.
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

function insert(key: string, value: string): string {
  return `INSERT INTO kv (key, value) VALUES ('${sqlQuote(key)}', '${sqlQuote(value)}') ON CONFLICT(key) DO UPDATE SET value = excluded.value;`;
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
    lines.push(insert(`user/${name}`, JSON.stringify(record)));
    codes.push({ username: name, code });

    if (wrapper && save) {
      stripExclusiveHeroes(save, name);
      lines.push(insert(`save/${name}`, JSON.stringify(wrapper)));
    }
  }

  return { sql: lines.join('\n') + (lines.length ? '\n' : ''), codes, skipped: [...skipped] };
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
  console.log(`\nĐã giữ ${plan.codes.length} tài khoản, bỏ ${plan.skipped.length}: ${plan.skipped.join(', ') || '(không)'}`);
  console.log(`SQL ghi vào ${output}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
