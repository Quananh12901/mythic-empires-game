/** Chạm một công trình để xem: vòng tầm bắn trên mặt đất và một dòng nói nó làm gì. */
import type Phaser from 'phaser';
import type { RaidBuilding } from '../../battle/assault/types';
import { BUILDINGS } from '../../config/buildings';
import { RESOURCE_INFO } from '../../config/resources';
import { towerDps } from '../../config/towers';
import { formatNumber } from '../../utils/format';
import { groundEllipse } from './shots';

export function infoText(b: RaidBuilding): string {
  const name = `${BUILDINGS[b.type].name} cấp ${b.level}`;
  if (b.tower) {
    const { range, minRange, air } = b.tower.def;
    const reach = minRange ? `tầm từ ${minRange} đến ${range} ô` : `tầm ${range} ô`;
    return `${name}: ${reach}, ${air ? 'bắn được lính bay' : 'không bắn được lính bay'}, ${formatNumber(towerDps(b.tower.id, b.level))} sát thương mỗi giây`;
  }
  if (b.role === 'townhall') return `${name}: hạ được là có một sao`;
  if (b.camp) return `${name}: ${b.camp} lính giữ làng đang ở bên trong`;
  const loot = (['gold', 'wood', 'stone'] as const)
    .filter((k) => b.loot[k] >= 1)
    .map((k) => `${formatNumber(Math.round(b.loot[k]))} ${RESOURCE_INFO[k].name.toLowerCase()}`);
  return loot.length ? `${name}: có ${loot.join(', ')}` : name;
}

/** Vẽ vòng tầm bắn (hoặc vòng quanh nhà). `left`: còn bao nhiêu ms, `px`: bao nhiêu px sân cho một px màn hình. Trả về false khi đã xong. */
export function drawInfo(g: Phaser.GameObjects.Graphics, b: RaidBuilding, left: number, px: number): boolean {
  if (left <= 0 || b.gone) return false;
  const a = Math.min(1, left / 300);
  const ring = (r: number, color: number, fill: number, line: number) => {
    const e = groundEllipse(r);
    if (fill) g.fillStyle(color, fill * a).fillEllipse(b.x, b.y, e.w, e.h, 72);
    g.lineStyle(2 * px, color, line * a).strokeEllipse(b.x, b.y, e.w, e.h, 72);
  };
  if (!b.tower) {
    ring(b.rect.size * 0.62, 0xffe2a0, 0.14, 0.9);
    return true;
  }
  ring(b.tower.def.range, 0xff6a55, 0.12, 0.95);
  if (b.tower.def.minRange) ring(b.tower.def.minRange, 0xcfe9ff, 0, 0.8);
  return true;
}
