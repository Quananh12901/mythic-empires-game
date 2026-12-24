/**
 * Phía trò chơi của Đấu người chơi: gọi `/api/pvp/...` và cộng trừ kết quả vào bản lưu.
 * Mỗi kết quả có mã trận và đi qua `RewardService`, nên nhận hai lần cũng chỉ tính một lần.
 * Chỉ báo máy chủ "đã nhận" (`ack`) sau khi bản lưu đã lên tài khoản.
 */
import { PVP_PATH, type PvpBattle, type PvpMode, type PvpReport } from '../config/pvp';
import { RESOURCE_INFO } from '../config/resources';
import { game } from '../core/GameContext';
import { RESOURCE_TYPES, type Resources } from '../core/types';
import type { PvpVillage } from '../systems/pvpVillage';
import { toast } from '../ui/Toast';
import { formatNumber } from '../utils/format';
import { ApiError, request } from './api';
import { currentAccount } from './session';

export interface PvpSettle {
  id: string;
  side: 'atk' | 'def';
  opponent: string;
  reward: { resources: Partial<Resources>; heroXp: number };
  loot: Partial<Resources>;
}

export interface PvpLogItem {
  id: string;
  attacking: boolean;
  won: boolean;
  opponent: string;
  mode: PvpMode;
  at: number;
  /** Số sao và phần làng bên công phá được. Trận từ trước khi có sao thì null. */
  stars: number | null;
  percent: number | null;
  points: number;
  loot: Partial<Resources>;
}

export interface PvpOverview {
  me: {
    rating: number;
    wins: number;
    losses: number;
    raid: boolean;
    raidLockUntil: number;
    shieldUntil: number;
  };
  now: number;
  attacksLeft: number;
  log: PvpLogItem[];
  settle: PvpSettle[];
}

export interface PvpOpponent {
  target: string;
  name: string;
  bot: boolean;
  rating: number;
  heroLevel: number;
  castleLevel: number;
  raidable: boolean;
  gain: number;
  loss: number;
}

interface ResultReply {
  won: boolean;
  points: number;
  rating: number;
  settle: PvpSettle[];
}

export interface PvpOutcome {
  text: string;
  resources: Partial<Resources>;
}

function token(): string {
  const a = currentAccount();
  if (!a) throw new ApiError('Cần đăng nhập để đấu với người chơi khác', 401);
  return a.token;
}

const call = <T>(path: string, method = 'GET', body?: unknown) => request<T>(`${PVP_PATH.slice(1)}${path}`, { method, body, token: token() });

/** Đẩy bản lưu đang chờ lên trước, vì máy chủ dựng làng của bạn từ đó. */
async function pushSave(): Promise<boolean> {
  const a = currentAccount();
  if (!a) return false;
  a.saves.saveIfChanged();
  await a.sync.flush();
  return a.sync.state === 'idle';
}

export const resourceText = (r: Partial<Resources>): string =>
  RESOURCE_TYPES.filter((k) => r[k])
    .map((k) => `${formatNumber(r[k]!)} ${RESOURCE_INFO[k].name.toLowerCase()}`)
    .join(', ');

function sum(a: Partial<Resources>, b: Partial<Resources>): Partial<Resources> {
  const out: Partial<Resources> = { ...a };
  for (const k of RESOURCE_TYPES) if (b[k]) out[k] = (out[k] ?? 0) + b[k]!;
  return out;
}

/** Cộng thưởng (bên công) hoặc trừ phần bị cướp (bên thủ) vào bản lưu đang chơi. Trả về những trận vừa tính. */
export function applySettle(items: readonly PvpSettle[]): PvpSettle[] {
  const rewards = game().rewards;
  return items.filter((s) => {
    const resources = s.side === 'atk' ? sum(s.reward.resources, s.loot) : Object.fromEntries(Object.entries(s.loot).map(([k, v]) => [k, -v]));
    return rewards.grant({ id: `pvp:${s.id}:${s.side}`, source: 'pvp', resources, heroXp: s.side === 'atk' ? s.reward.heroXp : 0 }).granted;
  });
}

async function settle(items: readonly PvpSettle[]): Promise<PvpSettle[]> {
  if (!items.length) return [];
  const fresh = applySettle(items);
  // Chưa lưu được lên tài khoản thì để lần sau xác nhận lại; mã trận trong bản lưu chặn cộng trùng.
  if (await pushSave()) await call('/ack', 'POST', { ids: items.map((s) => s.id) }).catch(() => undefined);
  return fresh;
}

export async function loadOverview(): Promise<PvpOverview> {
  await pushSave();
  const o = await call<PvpOverview>('');
  const robbed = (await settle(o.settle)).filter((s) => s.side === 'def');
  if (robbed.length) {
    const total = robbed.reduce<Partial<Resources>>((t, s) => sum(t, s.loot), {});
    toast(`Làng bị cướp ${robbed.length} lần: mất ${resourceText(total)}`, 'error');
  }
  return o;
}

export const findOpponents = () => call<{ opponents: PvpOpponent[] }>('/opponents').then((r) => r.opponents);
export const startAttack = (target: string, mode: PvpMode) => call<{ battle: PvpBattle }>('/attack', 'POST', { target, mode }).then((r) => r.battle);

/** Trinh sát làng của một người chơi. `loot`: số tài nguyên có thể cướp. */
export const scoutVillage = (target: string) => call<{ village: PvpVillage; loot: Partial<Resources> }>('/scout', 'POST', { target });
/** Bật hoặc tắt Chế độ cướp. */
export const setRaidMode = (on: boolean) => call<{ on: boolean }>('/raid', 'PUT', { on });

/** Báo kết quả trận cho máy chủ, thử lại khi mất mạng, rồi nhận thưởng. */
export async function reportResult(battle: PvpBattle, report: PvpReport): Promise<PvpOutcome> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await call<ResultReply>('/result', 'POST', { id: battle.id, ...report });
      const got = await settle(r.settle);
      const resources = got.reduce<Partial<Resources>>((t, s) => sum(t, sum(s.reward.resources, s.loot)), {});
      const heroXp = got.reduce((t, s) => t + s.reward.heroXp, 0);
      const parts = [`${r.points >= 0 ? '+' : ''}${r.points} điểm hạng (hiện có ${formatNumber(r.rating)})`];
      if (heroXp) parts.push(`+${heroXp} XP tướng`);
      if (battle.mode === 'raid' && r.won) {
        const loot = resourceText(got[0]?.loot ?? {});
        parts.push(loot ? `cướp được ${loot}` : 'không còn gì để cướp');
      }
      return { text: parts.join(', '), resources };
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 0 || attempt >= 4) {
        return { text: `${err instanceof Error ? err.message : 'Không gửi được kết quả'}. Trận chưa ghi được kết quả sẽ tính là thua`, resources: {} };
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
}

/** Khi vào game: nhận kết quả các trận lúc vắng mặt. Lỗi mạng thì bỏ qua, lần mở bảng PvP sẽ thử lại. */
export async function greetPvp(): Promise<void> {
  if (currentAccount()) await loadOverview().catch(() => undefined);
}
