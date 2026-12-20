import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';
import { COUNTERS } from '../config/counters';
import { ITEMS, itemSide, type ItemId } from '../config/equipment';
import { formatNumber } from '../utils/format';
import type { FightFx } from './FightFx';

export interface ItemCastFx {
  item: ItemId;
  x: number;
  y: number;
  targets: { id: number; x: number; y: number; amount: number }[];
}

const SUFFIX: Record<string, string> = {
  stun: ` · ${COUNTERS.stun.name}`,
  grievous: ` · ${COUNTERS.grievous.name}`,
  exorcise: ` · ${COUNTERS.exorcise.name}`,
  slow: ` · ${COUNTERS.slow.name}`,
  sunder: ` · ${COUNTERS.sunder.name}`,
  silence: ` · ${COUNTERS.silence.name}`,
};

/**
 * Hiệu ứng khi một trang bị đặc biệt được dùng, chung cho Đấu trường và Bảo vệ thành / Công thành.
 * `topOf(id)`: độ cao đỉnh đầu của đơn vị trên màn hình (để đặt số), null thì lấy mặc định.
 */
export function playItemCast(scene: Phaser.Scene, fx: FightFx, e: ItemCastFx, topOf: (id: number) => number | null): void {
  const def = ITEMS[e.item];
  const side = itemSide(def.effect);
  fx.banner(e.x, e.y - 250, def.name, def.skill);
  if (side === 'foe') sfx.boom();
  else sfx.shield(true);
  fx.groundRing(e.x, e.y + 2, 1.8, def.hex, 0, 0.85);
  for (const t of e.targets) {
    const top = topOf(t.id) ?? t.y - 120;
    fx.groundRing(t.x, t.y + 2, side === 'foe' ? 1.3 : 1, def.hex, 0, 0.9);
    if (side === 'revive') {
      fx.banner(t.x, top - 40, COUNTERS.revive.name, `${formatNumber(t.amount)} máu`);
      continue;
    }
    if (def.effect === 'heal') {
      if (t.amount > 0) fx.number(t.x, top - 8, `+${formatNumber(t.amount)}`, 'heal');
      continue;
    }
    if (def.effect === 'ward') {
      fx.number(t.x, top - 8, `${COUNTERS.ward.name} ${formatNumber(t.amount)}`, 'shield');
      continue;
    }
    if (def.effect === 'rally') {
      fx.number(t.x, top - 8, COUNTERS.rally.name, 'normal', def.color);
      continue;
    }
    fx.number(t.x + (Math.random() - 0.5) * 18, top - 10, `${t.amount > 0 ? formatNumber(t.amount) : ''}${SUFFIX[def.effect] ?? ''}`, 'big', def.color);
    if (fx.reduced) continue;
    // Tia từ tướng mang trang bị tới mục tiêu: sét gấp khúc cho Lôi Chùy, tia thẳng cho món khác.
    const g = scene.add.graphics().setDepth(900_000);
    const fromX = e.x;
    const fromY = e.y - 150;
    const toY = t.y - 60;
    g.lineStyle(def.effect === 'stun' ? 5 : 3, def.hex, 0.95);
    g.beginPath();
    g.moveTo(fromX, fromY);
    const steps = def.effect === 'stun' ? 5 : 1;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const jitter = i < steps ? (Math.random() - 0.5) * 50 : 0;
      g.lineTo(fromX + (t.x - fromX) * k + jitter, fromY + (toY - fromY) * k);
    }
    g.strokePath();
    scene.tweens.add({ targets: g, alpha: 0, duration: 380, ease: 'Quad.easeIn', onComplete: () => g.destroy() });
  }
}
