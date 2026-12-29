// La Hầu dùng cùng nhịp chạm đòn ở Đấu trường, trên sân làng và khi trợ chiến.
// 29/12/2026: tăng hệ số đòn để đấu tay đôi ngang Kael và Dương Tiễn (người chơi chọn, không tăng quái theo).
export const SUN = {
  scale: { arena: 0.52, defense: 0.49, village: 0.178 },
  basic: { hitAt: 240, duration: 520, mult: 1.42 },
  guard: { hpThreshold: 0.55, shieldPct: 0.25, duration: 5200, cooldown: 14500 },
  cost: 55,
  skills: [
    { id: 'xungnhat', cooldown: 4800, range: 420, radius: 155, duration: 650, at: 370, hits: 1, gap: 0, mult: 2.75, stun: 550 },
    { id: 'tuphach', cooldown: 7500, range: 230, radius: 255, duration: 1050, at: 270, hits: 4, gap: 185, mult: 1.3, stun: 0 },
    { id: 'hacnhat', cooldown: 13500, range: 490, radius: 335, duration: 1800, at: 800, hits: 3, gap: 325, mult: 2.7, stun: 950 },
  ],
} as const;

/** Cấp 81 dồn lực vào kẻ đã yếu. Cấp 100 La Hầu càng mất máu càng đánh mạnh. */
export const sunPower = (level: number, self: number, foe: number) =>
  (level >= 81 && foe <= 0.4 ? 1.28 : 1) * (level >= 100 ? 1 + 0.48 * (1 - self) : 1);
