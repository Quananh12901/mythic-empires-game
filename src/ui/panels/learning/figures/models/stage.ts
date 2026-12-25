import {
  AmbientLight, Color, DirectionalLight, Group, type Material, Mesh, MeshStandardMaterial, type Object3D, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { fightSettings } from '../../../../../battle/fightSettings';
import { h } from '../../../../dom';

export interface StageOptions {
  /** Khoảng cách máy quay và độ cao điểm nhìn. */
  distance: number;
  lookY?: number;
  yaw?: number;
  pitch?: number;
  /** Bề rộng (đơn vị cảnh) phải luôn nằm trong khung; màn hẹp thì máy quay lùi ra. */
  fitWidth: number;
  /** Chạy mỗi khung hình. Trả `true` nếu cảnh còn chuyển động và cần vẽ tiếp. */
  frame?: (dt: number, time: number) => boolean;
  /** Bấm vào một vật có `userData.pick`. */
  pick?: (id: string) => void;
  hint?: string;
}

export interface Stage {
  el: HTMLElement;
  world: Group;
  calm: boolean;
  /** Nhãn chữ DOM bám theo một điểm trong `world`: chữ tiếng Việt nét hơn chữ vẽ trên canvas. */
  label: (text: string, at: Vector3, cls?: string) => HTMLElement;
  /** Báo cảnh vừa đổi để vẽ lại. */
  touch: () => void;
}

export const COLORS = { gold: 0xe3ad45, pale: 0xffe39a, blue: 0x4fb2f2, navy: 0x1b3a70, red: 0xe2574b, green: 0x4fbf74, ivory: 0xfff6df, stone: 0xa9b8cf, wood: 0x8a5a2b };

export const mat = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) => new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...extra });

/** Khung cảnh dùng chung: ánh sáng, kéo để xoay, nhãn, chỉ vẽ khi cần và tự dọn khi bị gỡ khỏi trang. */
export function createStage(o: StageOptions): Stage {
  const canvas = h('canvas', { tabindex: 0, role: 'img', 'aria-label': 'Mô hình 3D. Phím mũi tên để xoay.' });
  const labels = h('div.fig-3d-labels');
  const el = h('div.fig-3d', {}, canvas, labels, h('div.fig-3d-hint', {}, o.hint ?? 'Kéo để xoay'));
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new Scene();
  const world = new Group();
  const camera = new PerspectiveCamera(38, 1, 0.1, 200);
  const calm = fightSettings().reducedFx || matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.add(world, new AmbientLight(new Color(0xbfd4ff), 1.5));
  const key = new DirectionalLight(0xfff0cf, 2.6);
  key.position.set(5, 9, 7);
  const rim = new DirectionalLight(0x6cc6ff, 1);
  rim.position.set(-6, 4, -6);
  scene.add(key, rim);

  let yaw = o.yaw ?? 0.5;
  let pitch = o.pitch ?? 0.4;
  let dirty = true;
  let visible = true;
  let raf = 0;
  let last = 0;
  const tags: { el: HTMLElement; at: Vector3 }[] = [];
  const target = new Vector3(0, o.lookY ?? 0, 0);
  const v = new Vector3();

  const place = () => {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max(o.distance, o.fitWidth / (2 * half * camera.aspect));
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target);
  };

  const draw = () => {
    place();
    renderer.render(scene, camera);
    const w = canvas.clientWidth;
    const hh = canvas.clientHeight;
    for (const t of tags) {
      v.copy(t.at).applyMatrix4(world.matrixWorld).project(camera);
      t.el.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * hh}px)`;
      t.el.style.zIndex = String(Math.round((1 - v.z) * 10000));
    }
  };

  const loop = (time: number) => {
    raf = 0;
    if (!el.isConnected) return;
    const dt = Math.min(0.05, last ? (time - last) / 1000 : 0.016);
    last = time;
    const moving = o.frame?.(dt, time / 1000) ?? false;
    if (moving || dirty) {
      dirty = false;
      draw();
    }
    if (moving && visible) raf = requestAnimationFrame(loop);
    else last = 0;
  };
  const touch = () => {
    dirty = true;
    if (!raf && visible) raf = requestAnimationFrame(loop);
  };

  // ---------- Xoay và bấm ----------
  let grab: { x: number; y: number; moved: boolean; id: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    grab = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!grab || grab.id !== e.pointerId) return;
    const dx = e.clientX - grab.x;
    const dy = e.clientY - grab.y;
    if (!grab.moved && Math.hypot(dx, dy) < 5) return;
    if (!grab.moved) canvas.setPointerCapture(e.pointerId);
    grab = { ...grab, x: e.clientX, y: e.clientY, moved: true };
    yaw -= dx * 0.009;
    pitch = Math.min(1.35, Math.max(0.05, pitch + dy * 0.007));
    el.classList.add('used');
    touch();
  });
  canvas.addEventListener('pointerup', (e) => {
    const g = grab;
    grab = null;
    if (!g || g.moved || !o.pick) return;
    const box = canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    for (const hit of ray.intersectObjects(world.children, true)) {
      let at: Object3D | null = hit.object;
      while (at && !at.userData.pick) at = at.parent;
      if (at) {
        o.pick(at.userData.pick as string);
        return;
      }
    }
  });
  canvas.addEventListener('pointercancel', () => (grab = null));
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    yaw += step[0];
    pitch = Math.min(1.35, Math.max(0.05, pitch + step[1]));
    touch();
  });

  // ---------- Cỡ khung, ẩn hiện, dọn dẹp ----------
  const size = new ResizeObserver(() => {
    const w = el.clientWidth;
    const hh = el.clientHeight;
    if (!w || !hh) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.updateProjectionMatrix();
    // Vẽ ngay: đổi cỡ canvas làm nó trống, chờ tới khung sau sẽ thấy nháy.
    draw();
    touch();
  });
  size.observe(el);
  const seen = new IntersectionObserver((list) => {
    visible = list.at(-1)!.isIntersecting;
    if (visible) touch();
  });
  seen.observe(el);

  const gone = new MutationObserver(() => {
    // Màn kết quả có thể được gỡ tạm rồi gắn lại, nhưng bài đọc thì luôn dựng mới: rời trang là dọn.
    if (el.isConnected) return;
    gone.disconnect();
    size.disconnect();
    seen.disconnect();
    cancelAnimationFrame(raf);
    scene.traverse((x) => {
      if (!(x instanceof Mesh)) return;
      x.geometry.dispose();
      for (const m of ([] as Material[]).concat(x.material as Material)) m.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  });
  // Bảng đóng lại thì cả .modal-learn rời trang, nên theo dõi từ body.
  gone.observe(document.body, { childList: true, subtree: true });

  return {
    el,
    world,
    calm,
    label: (text, at, cls = '') => {
      const t = h('span.fig-3d-label', { class: cls || undefined }, text);
      labels.append(t);
      tags.push({ el: t, at });
      return t;
    },
    touch,
  };
}

/** Thanh trượt có tên và số đang chọn. */
export function slider(name: string, o: { min: number; max: number; step: number; value: number; show: (v: number) => string }, onInput: (v: number) => void): HTMLElement {
  const out = h('output', {}, o.show(o.value));
  const input = h('input', { type: 'range', min: o.min, max: o.max, step: o.step, value: o.value, 'aria-label': name });
  input.addEventListener('input', () => {
    const v = Number(input.value);
    out.textContent = o.show(v);
    onInput(v);
  });
  return h('label.fig-slider.has-out', {}, h('span', {}, name), input, out);
}
