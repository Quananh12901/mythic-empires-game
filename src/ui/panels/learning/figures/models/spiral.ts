import { CatmullRomCurve3, ConeGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { h } from '../../../../dom';
import { COLORS, createStage, mat, slider } from './stage';

const STEPS = 6;
const NAMES = ['Hạt thóc', 'Cây lúa', 'Nhiều hạt thóc', 'Nhiều cây lúa', 'Nhiều hạt hơn nữa', 'Cả ruộng lúa', 'Vụ mùa mới'];
const TEXT = [
  'Bắt đầu từ một hạt thóc.',
  'Phủ định lần một: hạt thóc không còn, thay vào đó là cây lúa.',
  'Phủ định lần hai: cây lúa cho ra nhiều hạt thóc. Đây là phủ định của phủ định: trở lại là hạt thóc, nhưng nhiều hơn.',
  'Một chu kỳ mới mở ra, từ nhiều hạt mọc lên nhiều cây.',
  'Lại là hạt thóc, ở mức cao hơn nữa.',
  'Chu kỳ tiếp tục đi lên.',
  'Đường đi không thẳng, cũng không khép kín thành vòng tròn. Nó là đường xoáy ốc đi lên.',
];
/** Nửa vòng mỗi lần phủ định, nên hạt luôn ở một phía và cây ở phía kia. */
const at = (t: number) => {
  const r = 1.5 + t * 0.2;
  return new Vector3(Math.cos(t * Math.PI) * r, t * 0.95, Math.sin(t * Math.PI) * r);
};

export function spiral(): HTMLElement[] {
  const stage = createStage({ distance: 12.5, lookY: 3.2, fitWidth: 7.4, yaw: 0.25, pitch: 0.22 });
  const curve = new CatmullRomCurve3(Array.from({ length: STEPS * 12 + 1 }, (_, i) => at(i / 12)));
  const tube = (c: CatmullRomCurve3, r: number, seg: number) => new TubeGeometry(c, seg, r, 8);
  stage.world.add(new Mesh(tube(curve, 0.035, 200), mat(COLORS.stone, { transparent: true, opacity: 0.45 })));
  const path = new Mesh(tube(curve, 0.08, 200), mat(COLORS.gold, { emissive: 0x6b4a10 }));
  stage.world.add(path);

  const seed = () => {
    const s = new Mesh(new SphereGeometry(0.2, 16, 12), mat(COLORS.gold, { roughness: 0.4 }));
    s.scale.set(0.7, 1.25, 0.7);
    return s;
  };
  const plant = () => {
    const g = new Group();
    const stem = new Mesh(new CylinderGeometry(0.035, 0.05, 0.8, 8), mat(COLORS.green));
    stem.position.y = 0.1;
    g.add(stem);
    for (let i = 0; i < 3; i++) {
      const leaf = new Mesh(new ConeGeometry(0.07, 0.62, 6), mat(COLORS.green));
      leaf.rotation.z = 0.75;
      leaf.position.x = -0.2;
      const arm = new Group();
      arm.rotation.y = (i * Math.PI * 2) / 3;
      arm.add(leaf);
      g.add(arm);
    }
    const ear = seed();
    ear.scale.set(0.5, 1, 0.5);
    ear.position.y = 0.55;
    g.add(ear);
    return g;
  };
  const nodes = Array.from({ length: STEPS + 1 }, (_, i) => {
    const g = new Group();
    const count = [1, 1, 3, 3, 5, 5, 7][i];
    for (let k = 0; k < count; k++) {
      const x = i % 2 ? plant() : seed();
      const a = (k * Math.PI * 2) / Math.max(1, count - 1);
      if (k) x.position.set(Math.cos(a) * 0.45, x.position.y, Math.sin(a) * 0.45);
      g.add(x);
    }
    const p = at(i);
    g.position.copy(p).add(new Vector3(0, 0.3, 0));
    stage.world.add(g);
    return { g, tag: stage.label(NAMES[i], p.clone().add(new Vector3(0, 1.05, 0))) };
  });

  const read = h('p.fig-read', { 'aria-live': 'polite' });
  const show = (n: number) => {
    path.geometry.dispose();
    path.visible = n > 0;
    if (n > 0) path.geometry = tube(new CatmullRomCurve3(Array.from({ length: n * 12 + 1 }, (_, i) => at(i / 12))), 0.08, n * 34);
    nodes.forEach(({ g, tag }, i) => {
      g.visible = i <= n;
      tag.hidden = i > n || i < n - 2;
      tag.classList.toggle('now', i === n);
    });
    read.textContent = TEXT[n];
    stage.touch();
  };
  show(2);
  return [stage.el, h('div.fig-controls', {}, slider('Số lần phủ định', { min: 0, max: STEPS, step: 1, value: 2, show: String }, show)), read];
}
