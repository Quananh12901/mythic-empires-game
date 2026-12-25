import { BoxGeometry, Color, EdgesGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, SphereGeometry, Vector3 } from 'three';
import { waterPhase, type WaterPhase } from '../../../../../systems/learning/modelMath';
import { h } from '../../../../dom';
import { createStage, mat, slider } from './stage';

const SIDE = 5;
const N = SIDE ** 3;
const BOX = { x: 2.3, y: 2.6, z: 2.3 };
const TEXT: Record<WaterPhase, string> = {
  ice: 'Nước đá: các phân tử đứng theo hàng, chỉ rung tại chỗ. Nhiệt độ (lượng) đang tăng mà chất chưa đổi.',
  water: 'Nước lỏng: các phân tử trượt qua nhau. Từ 0 đến 100 độ C là độ của nước lỏng, đun nóng thêm vẫn là nước lỏng.',
  steam: 'Hơi nước: các phân tử bay khắp bình. Lượng vượt điểm nút 100 độ C nên chất đã đổi.',
};
const COLOR: Record<WaterPhase, number> = { ice: 0xd6f1ff, water: 0x3f9ff0, steam: 0xffd9a0 };

/** Bình nước: kéo nhiệt độ để thấy lượng đổi dần rồi chất đổi bằng bước nhảy. */
export function waterPhases(): HTMLElement[] {
  let celsius = -15;
  let phase: WaterPhase = waterPhase(celsius);
  let still = 0;
  const home: Vector3[] = [];
  const pos: Vector3[] = [];
  const vel: Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const p = new Vector3((i % SIDE) - 2, Math.floor(i / SIDE ** 2) - 0, (Math.floor(i / SIDE) % SIDE) - 2).multiplyScalar(0.62);
    p.y += -BOX.y + 0.3;
    home.push(p);
    pos.push(p.clone());
    vel.push(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize());
  }
  const m = new Matrix4();
  const tint = new Color(COLOR[phase]);

  const step = (dt: number, time: number) => {
    const goal = new Color(COLOR[phase]);
    tint.lerp(goal, Math.min(1, dt * 3));
    material.color.copy(tint);
    const heat = (celsius + 20) / 140;
    for (let i = 0; i < N; i++) {
      const p = pos[i];
      if (phase === 'ice') {
        const a = 0.02 + heat * 0.25;
        p.lerp(v.copy(home[i]).add(w.set(Math.sin(time * 19 + i), Math.sin(time * 23 + i * 2), Math.cos(time * 21 + i * 3)).multiplyScalar(a)), Math.min(1, dt * 5));
      } else {
        const gas = phase === 'steam';
        const speed = gas ? 3 + heat * 2.4 : 0.5 + heat * 1.6;
        const top = gas ? BOX.y - 0.15 : -BOX.y + 2.5;
        vel[i].add(w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(dt * 7)).normalize();
        p.addScaledVector(vel[i], speed * dt);
        for (const k of ['x', 'z'] as const) if (Math.abs(p[k]) > BOX[k] - 0.18) { vel[i][k] = -Math.sign(p[k]) * Math.abs(vel[i][k]); p[k] = Math.sign(p[k]) * (BOX[k] - 0.18); }
        if (p.y < -BOX.y + 0.2) { p.y = -BOX.y + 0.2; vel[i].y = Math.abs(vel[i].y); }
        // Hơi vừa ngưng lại thì rơi dần xuống mặt nước, không nhảy cóc.
        if (p.y > top) { p.y = gas ? top : Math.max(top, p.y - dt * 5); vel[i].y = -Math.abs(vel[i].y); }
      }
      m.setPosition(p);
      balls.setMatrixAt(i, m);
    }
    balls.instanceMatrix.needsUpdate = true;
  };
  const v = new Vector3();
  const w = new Vector3();
  const material = mat(COLOR.ice, { roughness: 0.25 });
  const balls = new InstancedMesh(new SphereGeometry(0.25, 18, 12), material, N);
  balls.frustumCulled = false;

  const stage = createStage({
    distance: 12.5,
    lookY: -0.4,
    fitWidth: 6.4,
    yaw: 0.6,
    pitch: 0.25,
    // Người chơi tắt hiệu ứng: vẽ vài giây sau mỗi lần kéo rồi đứng yên.
    frame: (dt, time) => {
      step(dt, time);
      still += dt;
      return !stage.calm || still < 1.6;
    },
  });
  const glass = new BoxGeometry(BOX.x * 2, BOX.y * 2, BOX.z * 2);
  stage.world.add(balls, new LineSegments(new EdgesGeometry(glass), new LineBasicMaterial({ color: 0x9fc8ee, transparent: true, opacity: 0.7 })));

  const read = h('p.fig-read', { 'aria-live': 'polite' }, TEXT[phase]);
  return [
    stage.el,
    h('div.fig-controls', {}, slider('Nhiệt độ', { min: -20, max: 120, step: 1, value: celsius, show: (x) => `${x} °C` }, (x) => {
      celsius = x;
      still = 0;
      const now = waterPhase(x);
      if (now !== phase) {
        phase = now;
        read.textContent = TEXT[now];
        read.classList.remove('jump');
        void read.offsetWidth;
        read.classList.add('jump');
      }
      stage.touch();
    })),
    h('div.fig-nodes', { 'aria-hidden': 'true' }, h('span', { style: 'left:14.3%' }, 'Điểm nút 0 °C'), h('span', { style: 'left:85.7%' }, 'Điểm nút 100 °C')),
    read,
  ];
}
