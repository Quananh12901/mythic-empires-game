import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, Vector3 } from 'three';
import { h } from '../../../../dom';
import { choices } from './choices';
import { COLORS, createStage, mat, slider } from './stage';

const LAYERS = [
  { id: 'll', name: 'Lực lượng sản xuất', color: 0x3d8f63, text: 'Người lao động và tư liệu sản xuất. Đây là nền tảng vật chất, xét đến cùng quyết định sự phát triển của xã hội.' },
  { id: 'qh', name: 'Quan hệ sản xuất', color: 0xc48a2a, text: 'Cũng là cơ sở hạ tầng, tức cơ cấu kinh tế của xã hội. Là tiêu chuẩn để phân biệt các chế độ xã hội, và quyết định kiến trúc thượng tầng.' },
  { id: 'kt', name: 'Kiến trúc thượng tầng', color: 0x3f6fc0, text: 'Tư tưởng xã hội cùng thiết chế tương ứng như nhà nước, đảng phái, đoàn thể. Bảo vệ, củng cố cơ sở hạ tầng và tác động trở lại nó.' },
];

export function societyLayers(): HTMLElement[] {
  const read = h('p.fig-read', { 'aria-live': 'polite' });
  let picked = 'qh';
  const pick = (id: string) => {
    picked = id;
    const l = LAYERS.find((x) => x.id === id)!;
    read.replaceChildren(h('strong', {}, `${l.name}. `), l.text);
    marks.mark(id);
    for (const g of groups) {
      g.tag.classList.toggle('now', g.l.id === id);
      g.slab.material.emissive.setHex(g.l.id === id ? 0x4a3408 : 0);
    }
    stage.touch();
  };
  const marks = choices(LAYERS, pick);
  const stage = createStage({ distance: 14, lookY: 2.6, fitWidth: 8.4, yaw: 0.6, pitch: 0.3, pick, hint: 'Kéo để xoay, bấm vào một tầng' });

  const add = (g: Group, m: Mesh, x: number, y: number, z: number) => {
    m.position.set(x, y, z);
    g.add(m);
  };
  const decorate: Record<string, (g: Group) => void> = {
    ll: (g) => {
      add(g, new Mesh(new BoxGeometry(1.3, 0.55, 0.9), mat(COLORS.red)), -1.35, 0.48, -0.7);
      for (const x of [-1.7, -1.35]) add(g, new Mesh(new CylinderGeometry(0.1, 0.13, 0.7, 12), mat(COLORS.stone)), x, 1, -0.9);
      for (let i = 0; i < 5; i++) {
        add(g, new Mesh(new ConeGeometry(0.17, 0.5, 12), mat([COLORS.blue, COLORS.gold][i % 2])), 0.1 + i * 0.4, 0.45, 0.75 - (i % 2) * 0.5);
        add(g, new Mesh(new SphereGeometry(0.13, 12, 10), mat(0xf2cfa4)), 0.1 + i * 0.4, 0.78, 0.75 - (i % 2) * 0.5);
      }
      const wheel = new Mesh(new CylinderGeometry(0.42, 0.42, 0.18, 10), mat(COLORS.stone, { metalness: 0.5 }));
      wheel.rotation.x = Math.PI / 2;
      add(g, wheel, -1.2, 0.62, 0.95);
    },
    qh: (g) => {
      for (let i = 0; i < 3; i++) for (let k = 0; k <= i + 1; k++) add(g, new Mesh(new CylinderGeometry(0.28, 0.28, 0.11, 24), mat(COLORS.gold, { metalness: 0.45 })), -1.1 + i * 1.1, 0.26 + k * 0.12, 0);
    },
    kt: (g) => {
      add(g, new Mesh(new BoxGeometry(1.7, 0.7, 1.1), mat(0xf4e3bd)), 0, 0.55, 0);
      for (let i = 0; i < 5; i++) add(g, new Mesh(new CylinderGeometry(0.06, 0.07, 0.7, 10), mat(COLORS.ivory)), -0.8 + i * 0.4, 0.55, 0.68);
      const roof = new Mesh(new ConeGeometry(1.3, 0.6, 4), mat(COLORS.red));
      roof.rotation.y = Math.PI / 4;
      roof.scale.z = 0.8;
      add(g, roof, 0, 1.2, 0.05);
    },
  };
  const groups = LAYERS.map((l, i) => {
    const g = new Group();
    const w = 5 - i * 0.7;
    const slab = new Mesh(new BoxGeometry(w, 0.38, w * 0.72), mat(l.color));
    g.add(slab);
    decorate[l.id](g);
    g.userData.pick = l.id;
    stage.world.add(g);
    const at = new Vector3();
    return { l, g, slab, at, tag: stage.label(l.name, at), front: w * 0.36 + 0.1 };
  });
  const spread = (v: number) => {
    let y = 0;
    for (const g of groups) {
      g.g.position.y = y;
      g.at.set(0, y, g.front);
      y += 1.3 + v * 0.95;
    }
    stage.touch();
  };
  spread(0.8);
  pick(picked);
  return [stage.el, h('div.fig-controls', {}, slider('Tách các tầng', { min: 0, max: 1, step: 0.05, value: 0.8, show: (v) => `${Math.round(v * 100)}%` }, spread)), marks.el, read];
}
