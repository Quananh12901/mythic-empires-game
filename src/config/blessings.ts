/**
 * Ân Điển: giữa trận Thủ thành và Thú triều, người chơi chọn 1 trong 3 phúc lành, dùng tới hết trận.
 * Thủ thành: một lần, sau đợt 2. Mỗi phúc lành chồng tối đa BLESSING_MAX tầng.
 */
export const BLESSING_DEFENSE_WAVE = 2;
export const BLESSING_MAX = 3;
/** Không chọn thì máy tự lấy thẻ đầu tiên sau chừng này (thời gian thực). */
export const BLESSING_AUTO_MS = 12_000;
/** Còn nhiều lượt nối nhau (Thú triều bắt đầu từ chặng sau) thì mỗi lượt chỉ đợi chừng này. */
export const BLESSING_QUEUE_MS = 5000;

export type BlessingId = 'steel' | 'wall' | 'arrows' | 'gold' | 'might' | 'blood' | 'horn' | 'execute' | 'frost' | 'spirit';

export interface BlessingDef {
  name: string;
  icon: string;
  desc: string;
}

export const BLESSING_TUNING = {
  steelAtk: 0.25,
  wallHeal: 0.3,
  wallCut: 0.15,
  arrows: 0.6,
  goldNow: 120,
  goldKill: 0.5,
  might: 0.2,
  blood: 0.05,
  hornCooldown: 0.25,
  hornHp: 0.2,
  executeHp: 0.1,
  frostSlow: 0.13,
  spiritPerSec: 3,
};

export const BLESSINGS: Record<BlessingId, BlessingDef> = {
  steel: { name: 'Thép Tôi', icon: '⚔️', desc: 'Lính gây thêm 25% sát thương.' },
  wall: { name: 'Vá Tường', icon: '🏰', desc: 'Thành hồi 30% máu ngay và nhận ít hơn 15% sát thương.' },
  arrows: { name: 'Mưa Tên', icon: '🏹', desc: 'Tên từ thành mạnh hơn 60%.' },
  gold: { name: 'Mạch Vàng', icon: '🪙', desc: 'Nhận ngay 120 vàng. Hạ quái được thêm 50% vàng.' },
  might: { name: 'Chiến Thần', icon: '🔥', desc: 'Tướng thống lĩnh gây thêm 20% sát thương.' },
  blood: { name: 'Huyết Ấn', icon: '🩸', desc: 'Tướng thống lĩnh hồi máu bằng 5% sát thương gây ra.' },
  horn: { name: 'Kèn Thúc Quân', icon: '📯', desc: 'Gọi lính nhanh hơn 25%. Lính mới ra có thêm 20% máu.' },
  execute: { name: 'Sát Ấn', icon: '💀', desc: 'Quái thường còn dưới 10% máu gục ngay khi trúng đòn.' },
  frost: { name: 'Sương Giá', icon: '❄️', desc: 'Mọi quái đi chậm hơn 13%.' },
  spirit: { name: 'Linh Khí', icon: '✨', desc: 'Tướng thống lĩnh hồi thêm 3 năng lượng mỗi giây.' },
};
export const BLESSING_IDS = Object.keys(BLESSINGS) as BlessingId[];
