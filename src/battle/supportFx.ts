import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { COUNTERS } from '../config/counters';
import { SUPPORT_HEROES, type SupportId } from '../config/supportHeroes';
import { formatNumber } from '../utils/format';
import type { FightFx } from './FightFx';

export interface SupportCastFx {
  support: SupportId;
  x: number;
  y: number;
  targets: { id: number; x: number; y: number; amount: number }[];
}

const SUFFIX = {
  stun: ` · ${COUNTERS.stun.name}`,
  grievous: ` · ${COUNTERS.grievous.name}`,
  exorcise: ` · ${COUNTERS.exorcise.name}`,
  heal: '',
} as const;

/**
 * Hiệu ứng khi Hộ tướng tung chiêu, dùng chung cho Đấu trường và Bảo vệ thành / Công thành.
 * `topOf(id)`: độ cao đỉnh đầu của đơn vị trên màn hình (để đặt số), null thì lấy mặc định.
 */
export function playSupportCast(scene: Phaser.Scene, fx: FightFx, e: SupportCastFx, topOf: (id: number) => number | null): void {
  const def = SUPPORT_HEROES[e.support];
  const sk = def.skill;
  fx.banner(e.x, e.y - 250, def.name, sk.name);
  if (sk.effect === 'heal') sfx.shield(true);
  else sfx.boom();
  for (const t of e.targets) {
    const top = topOf(t.id) ?? t.y - 120;
    fx.groundRing(t.x, t.y + 2, sk.effect === 'heal' ? 1 : 1.3, def.hex, 0, 0.9);
    if (sk.effect === 'heal') {
      if (t.amount > 0) fx.number(t.x, top - 8, `+${formatNumber(t.amount)}`, 'heal');
      continue;
    }
    fx.number(t.x + (Math.random() - 0.5) * 18, top - 10, `${formatNumber(t.amount)}${SUFFIX[sk.effect]}`, 'big', def.color);
    if (fx.reduced) continue;
    // Tia từ chỗ Chủ tướng tới mục tiêu: sét (Lôi Công), vết cào (Hắc Nha), tia vàng (Pháp Minh).
    const g = scene.add.graphics().setDepth(900_000);
    const fromX = e.x;
    const fromY = e.y - 170;
    const toY = t.y - 60;
    g.lineStyle(sk.effect === 'stun' ? 5 : 3, def.hex, 0.95);
    g.beginPath();
    g.moveTo(fromX, fromY);
    const steps = sk.effect === 'stun' ? 5 : 1;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const jitter = i < steps ? (Math.random() - 0.5) * 50 : 0;
      g.lineTo(fromX + (t.x - fromX) * k + jitter, fromY + (toY - fromY) * k);
    }
    g.strokePath();
    scene.tweens.add({ targets: g, alpha: 0, duration: 380, ease: 'Quad.easeIn', onComplete: () => g.destroy() });
  }
}
