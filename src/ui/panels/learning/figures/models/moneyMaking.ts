import { CylinderGeometry, InstancedMesh, Matrix4, Vector3 } from 'three';
import { depositRounds, moneyMultiplier } from '../../../../../systems/learning/modelMath';
import { h } from '../../../../dom';
import { COLORS, createStage, mat, slider } from './stage';

const BANKS = 7;
const COINS = 20;
const THICK = 0.17;

/** Mỗi cột xu là tiền gửi ở một ngân hàng: xu xanh giữ lại làm dự trữ, xu vàng đem cho vay. */
export function moneyMaking(): HTMLElement[] {
  const stage = createStage({ distance: 11.5, lookY: 1.5, yaw: 0.35, pitch: 0.32, fitWidth: 12 });
  const geo = new CylinderGeometry(0.62, 0.62, THICK * 0.86, 28);
  const gold = new InstancedMesh(geo, mat(COLORS.gold, { metalness: 0.45, roughness: 0.35 }), BANKS * COINS);
  const blue = new InstancedMesh(geo, mat(COLORS.blue, { metalness: 0.3, roughness: 0.4 }), BANKS * COINS);
  stage.world.add(gold, blue);
  const x = (i: number) => (i - (BANKS - 1) / 2) * 1.55;
  const tops = Array.from({ length: BANKS }, (_, i) => new Vector3(x(i), 0, 0));
  const tags = tops.map((t) => stage.label('', t));
  const read = h('p.fig-read', { 'aria-live': 'polite' });
  const m = new Matrix4();
  const n1 = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

  const show = (percent: number) => {
    const rr = percent / 100;
    let g = 0;
    let b = 0;
    depositRounds(100, rr, BANKS).forEach((d, i) => {
      const reserve = (d * rr) / (100 / COINS);
      const total = d / (100 / COINS);
      // Xu cuối cùng của mỗi phần có thể mỏng hơn, để chiều cao đúng bằng số tiền.
      let y = 0;
      const pile = (mesh: InstancedMesh, amount: number, from: number) => {
        let k = from;
        for (let left = amount; left > 0.02; left -= 1) {
          const t = Math.min(1, left);
          m.makeScale(1, t, 1).setPosition(x(i), y + (THICK * t) / 2, 0);
          mesh.setMatrixAt(k++, m);
          y += THICK * t;
        }
        return k;
      };
      b = pile(blue, reserve, b);
      g = pile(gold, total - reserve, g);
      tops[i].y = y + 0.42;
      tags[i].textContent = n1(d);
    });
    gold.count = g;
    blue.count = b;
    gold.instanceMatrix.needsUpdate = true;
    blue.instanceMatrix.needsUpdate = true;
    const k = moneyMultiplier(rr);
    read.replaceChildren(
      `Gửi 100 vào ngân hàng thứ nhất. Mỗi ngân hàng giữ ${percent}% và cho vay phần còn lại. Cộng mọi vòng, tổng tiền gửi thành `,
      h('strong', {}, n1(100 * k)),
      `, số nhân là 1 ÷ ${rr.toLocaleString('vi-VN')} = `,
      h('strong', {}, n1(k)),
      '.',
    );
    stage.touch();
  };
  show(10);
  return [
    stage.el,
    h('div.fig-legend', {}, h('span.gold', {}, 'Cho vay'), h('span.blue', {}, 'Dự trữ giữ lại')),
    h('div.fig-controls', {}, slider('Tỷ lệ dự trữ', { min: 5, max: 50, step: 5, value: 10, show: (v) => `${v}%` }, show)),
    read,
  ];
}
