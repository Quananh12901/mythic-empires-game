/**
 * Nhớ đội hình người chơi đã xếp trên sân trống: một đội hình chung cho Vượt ải, Tháp, Lãnh thổ, và hai phe của Thử trận.
 * Lưu ở khoá riêng trên máy này, không nằm trong bản lưu vương quốc, vì chỉ là cách đứng chứ không phải tiến trình.
 */
import { cleanLayout, fieldFormation, layoutSpace, mirror, SANDBOX, type FieldLayout, type FieldSide } from '../config/field';
import { suggestGuard } from './garrison';
import { siegeTroopDef } from '../config/siegeTroops';
import { canGuard } from '../config/assault';
import { civTroops } from '../config/army';
import { HEROES, type HeroId } from '../config/heroes';
import type { CivId } from '../config/civilizations';

const KEY = 'mythicEmpires.fieldLayouts';

interface Stored {
  squad?: unknown;
  ally?: unknown;
  enemy?: unknown;
}

let cache: Stored | null = null;

function stored(): Stored {
  if (cache) return cache;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    cache = raw && typeof raw === 'object' ? (raw as Stored) : {};
  } catch {
    cache = {};
  }
  return cache;
}

function write(key: keyof Stored, value: FieldLayout | null): void {
  const s = stored();
  if (value) s[key] = value;
  else delete s[key];
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // bộ nhớ bị chặn: giữ trong phiên
  }
}

/** Đội hình xếp sẵn của đội tướng hiện tại. */
export const squadPreset = (team: readonly HeroId[], kinds: readonly number[], space: number): FieldLayout => fieldFormation(team, suggestGuard([...kinds], space));

/** Đội hình của phe mình: bản đã nhớ nếu còn dùng được, tướng mới vào đội thì đứng ở chỗ xếp sẵn. */
export function squadLayout(team: readonly HeroId[], kinds: readonly number[], space: number): FieldLayout {
  const preset = squadPreset(team, kinds, space);
  const own = cleanLayout(stored().squad, 'ally', team, kinds, space, team.length);
  if (!own) return preset;
  const missing = preset.heroes.filter((h) => !own.heroes.some((o) => o.heroId === h.heroId));
  return { heroes: [...own.heroes, ...missing], troops: own.troops };
}

export const saveSquad = (l: FieldLayout | null): void => write('squad', l);

/** Những loại lính dùng được ở Thử trận: lính phe mình, lính của mọi tướng đang có, và quân công thành đã mở. */
export function ownedKinds(civ: CivId | null, heroes: readonly HeroId[], usable: readonly number[]): number[] {
  const civs = new Set([...(civ ? [civ] : []), ...heroes.map((id) => HEROES[id].civ)]);
  const plain = [...civs].flatMap(civTroops).map((d) => d.kind);
  return [...new Set([...plain, ...usable.filter((k) => siegeTroopDef(k))])].filter(canGuard);
}

/** Hai phe xếp sẵn: đội đang dùng đứng đối mặt với chính nó. */
export function sandboxPreset(team: readonly HeroId[], kinds: readonly number[]): Record<FieldSide, FieldLayout> {
  const own = fieldFormation(team.slice(0, SANDBOX.heroes), suggestGuard([...kinds], 16));
  return { ally: own, enemy: flip(own) };
}

export const flip = (l: FieldLayout): FieldLayout => ({ heroes: l.heroes.map(mirror), troops: l.troops.map(mirror) });

export function sandboxTeams(owned: readonly HeroId[], team: readonly HeroId[], kinds: readonly number[]): Record<FieldSide, FieldLayout> {
  const read = (side: FieldSide) => cleanLayout(stored()[side], side, owned, kinds, SANDBOX.space);
  const ally = read('ally');
  const enemy = read('enemy');
  return ally && enemy ? { ally, enemy } : sandboxPreset(team, kinds);
}

export function saveSandbox(t: Record<FieldSide, FieldLayout>): void {
  write('ally', t.ally);
  write('enemy', t.enemy);
}

/** Vì sao chưa bắt đầu được; null là đủ quân cho cả hai bên. */
export function sandboxGap(t: Record<FieldSide, FieldLayout>): string | null {
  const empty = (l: FieldLayout) => !l.heroes.length && !layoutSpace(l);
  if (empty(t.ally)) return 'Phe xanh chưa có ai. Đặt ít nhất một tướng hoặc lính';
  return empty(t.enemy) ? 'Phe đỏ chưa có ai. Đặt ít nhất một tướng hoặc lính' : null;
}
