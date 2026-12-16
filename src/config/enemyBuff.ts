/**
 * Quân địch và quái được tăng sức tương xứng mỗi khi tướng thống lĩnh của người chơi được tăng sức, để trận vẫn căng.
 * Áp cho quái Thủ thành / Tử Thủ, lính và tướng trấn thủ ở Công thành, quái và quân địch ở Đấu trường, Vượt ải, Lãnh thổ.
 * Lần tăng gần nhất: tướng dùng đủ 3 chiêu, chiêu cuối, nội tại cấp 81 và các chiêu được tăng sức (12/2026).
 */
export const ENEMY_BUFF = { hpMult: 1.3, atkMult: 1.2 } as const;
