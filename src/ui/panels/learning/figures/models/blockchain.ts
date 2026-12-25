import { BoxGeometry, CylinderGeometry, Mesh, Vector3 } from 'three';
import { buildChain, chainValidity } from '../../../../../systems/learning/modelMath';
import { h } from '../../../../dom';
import { choices } from './choices';
import { COLORS, createStage, mat } from './stage';

const PAY = [['An', 'Bình', 50], ['Bình', 'Chi', 30], ['Chi', 'Dũng', 20], ['Dũng', 'Hà', 15], ['Hà', 'An', 10]] as const;
const say = (i: number, amount: number) => `${PAY[i][0]} trả ${PAY[i][1]} ${amount}`;

/** Năm khối nối nhau. Sửa số tiền ở một khối thì khối đó và mọi khối sau đổi mã băm, chuỗi đứt. */
export function blockchain(): HTMLElement[] {
  const honest = PAY.map((p, i) => say(i, p[2]));
  const chain = buildChain(honest);
  const data = honest.slice();
  let picked = 1;

  const read = h('p.fig-read', { 'aria-live': 'polite' });
  const edit = h('button.fig-btn.strong', { type: 'button' });
  const paint = () => {
    const state = chainValidity(chain, data);
    state.forEach((s, i) => {
      const x = cubes[i];
      x.cube.material.color.setHex(s.ok ? COLORS.blue : data[i] !== honest[i] ? COLORS.gold : COLORS.red);
      x.cube.scale.setScalar(i === picked ? 1.12 : 1);
      x.tag.replaceChildren(h('b', {}, `Khối ${i + 1}`), h('span', {}, `Mã ${s.hash}`));
      x.tag.classList.toggle('now', i === picked);
      if (x.link) {
        const joined = s.ok || (i > 0 && state[i - 1].ok);
        x.link.material.color.setHex(joined ? COLORS.pale : COLORS.red);
        x.link.scale.y = joined ? 1 : 0.45;
      }
    });
    const bad = state.filter((s) => !s.ok).length;
    const changed = data[picked] !== honest[picked];
    edit.textContent = changed ? `Trả khối ${picked + 1} về như cũ` : `Sửa số tiền trong khối ${picked + 1}`;
    read.replaceChildren(
      h('strong', {}, `Khối ${picked + 1}: ${data[picked]}. `),
      bad ? `Mã băm của ${bad} khối đã đổi. Mạng so với bản sao ở các máy khác và từ chối chuỗi này.` : 'Mọi khối khớp mã băm với nhau, chuỗi hợp lệ.',
    );
    marks.mark(String(picked));
    stage.touch();
  };
  const pick = (id: string) => {
    picked = Number(id);
    paint();
  };
  const marks = choices(PAY.map((_, i) => ({ id: String(i), name: `Khối ${i + 1}` })), pick);
  edit.addEventListener('click', () => {
    data[picked] = data[picked] === honest[picked] ? say(picked, PAY[picked][2] * 10) : honest[picked];
    paint();
  });

  const stage = createStage({ distance: 10.5, lookY: 0.4, fitWidth: 11, yaw: 0.16, pitch: 0.3, pick, hint: 'Kéo để xoay, bấm vào một khối' });
  const cubes = PAY.map((_, i) => {
    const x = (i - 2) * 2.15;
    const cube = new Mesh(new BoxGeometry(1.3, 1.3, 1.3), mat(COLORS.blue, { roughness: 0.35 }));
    cube.position.x = x;
    cube.userData.pick = String(i);
    stage.world.add(cube);
    let link;
    if (i) {
      link = new Mesh(new CylinderGeometry(0.12, 0.12, 0.9, 14), mat(COLORS.pale, { metalness: 0.5 }));
      link.rotation.z = Math.PI / 2;
      link.position.x = x - 1.075;
      stage.world.add(link);
    }
    return { cube, link, tag: stage.label('', new Vector3(x, 1.3, 0), 'two') };
  });
  paint();
  return [stage.el, marks.el, h('div.fig-controls', {}, edit), read];
}
