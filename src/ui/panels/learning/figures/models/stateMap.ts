import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Group, Line, LineBasicMaterial, Mesh, QuadraticBezierCurve3, SphereGeometry, Vector3 } from 'three';
import { h } from '../../../../dom';
import { choices } from './choices';
import { COLORS, createStage, mat } from './stage';

interface Body {
  id: string;
  name: string;
  x: number;
  z: number;
  color: number;
  w: number;
  tall: number;
  text: string;
  /** Do ai bầu hoặc thành lập. */
  from?: string;
}

const BODIES: Body[] = [
  { id: 'dan', name: 'Nhân dân', x: 0, z: 3.7, color: COLORS.green, w: 0, tall: 0, text: 'Nhân dân trực tiếp bầu ra Quốc hội và Hội đồng nhân dân. Quyền lực nhà nước thuộc về Nhân dân.' },
  { id: 'qh', name: 'Quốc hội', x: 0, z: 0, color: COLORS.gold, w: 2, tall: 1.3, from: 'dan', text: 'Cơ quan đại biểu cao nhất của Nhân dân, cơ quan quyền lực nhà nước cao nhất. Lập hiến, lập pháp, quyết định vấn đề quan trọng, giám sát tối cao.' },
  { id: 'ctn', name: 'Chủ tịch nước', x: 0, z: -3.4, color: COLORS.red, w: 1.3, tall: 1.2, from: 'qh', text: 'Người đứng đầu Nhà nước, thay mặt Nhà nước về đối nội và đối ngoại. Do Quốc hội bầu trong số đại biểu Quốc hội.' },
  { id: 'cp', name: 'Chính phủ', x: -3.7, z: -1.6, color: COLORS.blue, w: 1.6, tall: 1.1, from: 'qh', text: 'Cơ quan hành chính nhà nước cao nhất, thực hiện quyền hành pháp, là cơ quan chấp hành của Quốc hội. Thủ tướng do Quốc hội bầu.' },
  { id: 'ta', name: 'Tòa án', x: 3.7, z: -1.6, color: 0xb58cf0, w: 1.4, tall: 1, from: 'qh', text: 'Cơ quan xét xử, thực hiện quyền tư pháp. Chánh án Tòa án nhân dân tối cao do Quốc hội bầu.' },
  { id: 'vks', name: 'Viện kiểm sát', x: 3.9, z: 1.7, color: 0x5fd0c5, w: 1.3, tall: 0.9, from: 'qh', text: 'Thực hành quyền công tố và kiểm sát hoạt động tư pháp. Viện trưởng Viện kiểm sát nhân dân tối cao do Quốc hội bầu.' },
  { id: 'dl', name: 'Thiết chế độc lập', x: -3.9, z: 1.7, color: COLORS.stone, w: 1.3, tall: 0.8, from: 'qh', text: 'Hội đồng bầu cử quốc gia và Kiểm toán nhà nước: hai thiết chế hiến định độc lập, do Quốc hội thành lập.' },
];

function house(b: Body): Group {
  const g = new Group();
  const add = (mesh: Mesh, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    g.add(mesh);
  };
  if (!b.w) {
    // Nhân dân: một nhóm người, không phải tòa nhà.
    const tints = [COLORS.green, COLORS.gold, COLORS.blue, COLORS.red, COLORS.ivory];
    for (let i = 0; i < 11; i++) {
      const x = ((i * 0.55) % 3) - 1.4 + (i % 2) * 0.14;
      const z = Math.floor(i / 5.5) * 0.6 - 0.3 + (i % 3) * 0.13;
      add(new Mesh(new ConeGeometry(0.17, 0.5, 12), mat(tints[i % 5])), x, 0.25, z);
      add(new Mesh(new SphereGeometry(0.13, 12, 10), mat(0xf2cfa4)), x, 0.58, z);
    }
    return g;
  }
  const d = b.w * 0.72;
  add(new Mesh(new BoxGeometry(b.w + 0.45, 0.2, d + 0.45), mat(COLORS.ivory)), 0, 0.1, 0);
  add(new Mesh(new BoxGeometry(b.w * 0.86, b.tall, d * 0.8), mat(0xf4e3bd)), 0, 0.2 + b.tall / 2, 0);
  const n = Math.round(b.w * 3);
  for (let i = 0; i < n; i++) add(new Mesh(new CylinderGeometry(0.06, 0.07, b.tall, 10), mat(COLORS.ivory)), ((i / (n - 1)) * 2 - 1) * b.w * 0.46, 0.2 + b.tall / 2, d * 0.5);
  add(new Mesh(new BoxGeometry(b.w + 0.2, 0.16, d + 0.25), mat(b.color)), 0, 0.28 + b.tall, 0);
  if (b.id === 'qh') add(new Mesh(new SphereGeometry(0.62, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(b.color, { metalness: 0.35 })), 0, 0.34 + b.tall, 0);
  else {
    const roof = new Mesh(new ConeGeometry(b.w * 0.72, 0.6, 4), mat(b.color));
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = 0.75;
    add(roof, 0, 0.64 + b.tall, 0);
  }
  return g;
}

export function stateMap(): HTMLElement[] {
  const read = h('p.fig-read', { 'aria-live': 'polite' });
  const pick = (id: string) => {
    const b = BODIES.find((x) => x.id === id)!;
    read.replaceChildren(h('strong', {}, `${b.name}. `), b.text);
    marks.mark(id);
    for (const x of parts) {
      x.ring.visible = x.b.id === id;
      x.tag.classList.toggle('now', x.b.id === id);
      if (x.link) (x.link.material as LineBasicMaterial).opacity = x.b.id === id || x.b.from === id ? 1 : 0.35;
    }
    stage.touch();
  };
  const marks = choices(BODIES, pick);
  const stage = createStage({ distance: 16.5, lookY: -0.3, fitWidth: 14.5, yaw: 0.3, pitch: 0.62, pick, hint: 'Kéo để xoay, bấm vào một cơ quan' });
  const ground = new Mesh(new CylinderGeometry(6.1, 6.4, 0.3, 48), mat(0x2c6a4a, { roughness: 0.9 }));
  ground.position.y = -0.16;
  stage.world.add(ground);
  const parts = BODIES.map((b) => {
    const g = house(b);
    g.position.set(b.x, 0, b.z);
    g.userData.pick = b.id;
    const ring = new Mesh(new CylinderGeometry((b.w || 2.6) * 0.86, (b.w || 2.6) * 0.86, 0.05, 40), mat(COLORS.pale, { emissive: 0xc48a2a }));
    ring.position.set(b.x, 0.02, b.z);
    stage.world.add(g, ring);
    const from = BODIES.find((x) => x.id === b.from);
    let link: Line | undefined;
    if (from) {
      const p = new Vector3(from.x, 0.9, from.z);
      const q = new Vector3(b.x, 0.9, b.z);
      const mid = p.clone().lerp(q, 0.5).setY(2.9);
      link = new Line(new BufferGeometry().setFromPoints(new QuadraticBezierCurve3(p, mid, q).getPoints(28)), new LineBasicMaterial({ color: COLORS.pale, transparent: true }));
      stage.world.add(link);
    }
    const tag = stage.label(b.name, new Vector3(b.x, b.w ? b.tall + (b.id === 'qh' ? 1.4 : 1.35) : 1.1, b.z));
    return { b, ring, link, tag };
  });
  pick('qh');
  return [stage.el, marks.el, read];
}
