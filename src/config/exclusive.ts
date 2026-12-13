/**
 * Tướng độc quyền: chỉ tài khoản có tên trong danh sách mới được sở hữu và dùng tướng đó.
 *
 * File này không import gì để máy chủ (`server/accounts.ts`) dùng chung được. Máy chủ là chỗ chặn thật:
 * bản lưu của tài khoản khác bị gỡ tướng độc quyền cả khi gửi lên lẫn khi tải về. Phía trò chơi chỉ lọc
 * để giao diện không hiện tướng mà máy chủ sẽ gỡ.
 */

/** Mã tướng → tên tài khoản (viết thường) được dùng tướng đó. */
export const HERO_OWNERS: Readonly<Record<string, readonly string[]>> = {
  kael: ['quananh12901'],
};

/** Tài khoản `username` có được dùng tướng `heroId` không. Không đăng nhập thì không dùng được tướng độc quyền. */
export function heroAllowedFor(heroId: string, username: string | null): boolean {
  const owners = HERO_OWNERS[heroId];
  if (!owners) return true;
  return !!username && owners.includes(username.toLowerCase());
}

/**
 * Người đang chơi trên trình duyệt này. 'all' là chế độ nhà phát triển (?dev không đăng nhập): bản lưu chỉ nằm
 * trên máy, không gửi lên máy chủ, nên được xem mọi tướng.
 */
let viewer: string | null | 'all' = 'all';

export function setHeroViewer(v: string | null | 'all'): void {
  viewer = v;
}

/** Người đang chơi có được dùng tướng này không. */
export function heroUsable(heroId: string): boolean {
  return viewer === 'all' || heroAllowedFor(heroId, viewer);
}

interface HeroesLike {
  roster?: unknown;
  team?: unknown;
}

/**
 * Gỡ tướng độc quyền khỏi một bản lưu thô (đã parse JSON) của tài khoản `username`.
 * Ô đội hình của tướng bị gỡ để trống; đội trống hẳn thì tướng đầu tiên còn lại đứng ô đầu.
 * Trả về true nếu có thay đổi.
 */
export function stripExclusiveHeroes(save: unknown, username: string | null): boolean {
  if (!save || typeof save !== 'object') return false;
  const heroes = (save as { heroes?: unknown }).heroes as HeroesLike | undefined;
  if (!heroes || typeof heroes !== 'object') return false;
  let changed = false;
  const roster = heroes.roster && typeof heroes.roster === 'object' ? (heroes.roster as Record<string, unknown>) : null;
  if (roster) {
    for (const id of Object.keys(roster)) {
      if (!heroAllowedFor(id, username)) {
        delete roster[id];
        changed = true;
      }
    }
  }
  if (Array.isArray(heroes.team)) {
    const team = heroes.team as unknown[];
    for (let i = 0; i < team.length; i++) {
      if (typeof team[i] === 'string' && !heroAllowedFor(team[i] as string, username)) {
        team[i] = null;
        changed = true;
      }
    }
    if (changed && roster && !team.some((t) => typeof t === 'string')) team[0] = Object.keys(roster)[0] ?? null;
  }
  return changed;
}
