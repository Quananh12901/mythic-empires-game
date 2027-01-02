/**
 * Quân địch và quái được tăng sức tương xứng mỗi khi tướng thống lĩnh của người chơi được tăng sức, để trận vẫn căng.
 * Áp cho quái Thủ thành, lính và tướng trấn thủ ở Công thành, quái và quân địch ở Đấu trường, Vượt ải, Lãnh thổ,
 * và quái Tập kích làng.
 * Lần tăng gần nhất: tướng dùng đủ 3 chiêu, chiêu cuối, nội tại cấp 81 và các chiêu được tăng sức (12/2026).
 *
 * ENEMY_BUFF là mức tăng đầy đủ. Phần tăng sức của tướng mở dần theo cấp (chiêu Phó tướng từ cấp 10, chiêu cuối cấp 61),
 * nên quái cũng nhận dần theo cấp trận: trận cấp thấp chỉ nhận ENEMY_BUFF_FLOOR (phần tăng chung của mọi tướng),
 * đầy đủ từ cấp ENEMY_BUFF_FULL_LEVEL. Người mới không gặp quái đã tính sẵn chiêu cuối mà họ chưa có.
 * Tăng sức tướng lần sau thì nâng ENEMY_BUFF (và ENEMY_BUFF_FLOOR nếu phần tăng áp cho cả tướng cấp thấp).
 */
export const ENEMY_BUFF = { hpMult: 1.3, atkMult: 1.2 } as const;

/** Mức tăng ở trận cấp thấp (tới cấp ENEMY_BUFF_START_LEVEL). */
export const ENEMY_BUFF_FLOOR = { hpMult: 1.1, atkMult: 1.05 } as const;
export const ENEMY_BUFF_START_LEVEL = 10;
export const ENEMY_BUFF_FULL_LEVEL = 61;

export type EnemyBuff = { readonly hpMult: number; readonly atkMult: number };

/**
 * Từ 01/01/2027 Phó tướng đánh đủ sức như lúc làm thống lĩnh, nên mỗi Phó tướng mang theo làm boss trâu thêm chừng này.
 * Đánh một mình thì boss giữ nguyên máu. Đo bằng cách cho cùng một đội đánh cùng một boss trước và sau khi bỏ nén sức.
 */
export const BOSS_HP_PER_MATE = 0.14;
export const bossTeamHp = (mates: number): number => 1 + BOSS_HP_PER_MATE * Math.min(4, Math.max(0, mates));

/**
 * Mức tăng sức của quái theo cấp trận (cấp đề xuất của màn, hoặc cấp tướng thống lĩnh khi màn không có cấp đề xuất).
 * Tăng thẳng từ ENEMY_BUFF_FLOOR ở cấp 10 lên ENEMY_BUFF ở cấp 61. Không rõ cấp thì lấy mức đầy đủ.
 */
export function enemyBuffFor(level: number | null | undefined): EnemyBuff {
  if (level == null || !Number.isFinite(level)) return ENEMY_BUFF;
  const L = Math.floor(level);
  const t = Math.min(1, Math.max(0, (L - ENEMY_BUFF_START_LEVEL) / (ENEMY_BUFF_FULL_LEVEL - ENEMY_BUFF_START_LEVEL)));
  const mix = (a: number, b: number) => Math.round((a + (b - a) * t) * 1000) / 1000;
  return { hpMult: mix(ENEMY_BUFF_FLOOR.hpMult, ENEMY_BUFF.hpMult), atkMult: mix(ENEMY_BUFF_FLOOR.atkMult, ENEMY_BUFF.atkMult) };
}
