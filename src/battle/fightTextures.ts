import type Phaser from 'phaser';
import { createFxTextures } from '../world/ProceduralTextures';

/** Texture hiệu ứng trận đấu, vẽ bằng canvas một lần. */
export function createFightTextures(scene: Phaser.Scene): void {
  createFxTextures(scene);
  const make = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    draw(tex.getContext(), w, h);
    tex.refresh();
  };
  // bóng đổ dưới chân
  make('fx-shadow', 128, 48, (ctx, w, h) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, h / w);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    // Lõi đậm, viền mềm: đủ thấy trên nền đá sáng mà không thành vết cứng.
    g.addColorStop(0, 'rgba(0,0,0,0.9)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.8, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  // vệt tay: nhọn ở gốc vai, đậm ở nắm tay (bên phải)
  make('fx-streak', 128, 24, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.quadraticCurveTo(w * 0.6, h * 0.15, w, h * 0.25);
    ctx.lineTo(w, h * 0.75);
    ctx.quadraticCurveTo(w * 0.6, h * 0.85, 0, h / 2);
    ctx.fill();
  });
  // vòng xung kích tròn đều
  make('fx-shock', 256, 256, (ctx, w) => {
    const c = w / 2;
    for (const [r, a, lw] of [
      [c * 0.86, 0.3, 22],
      [c * 0.88, 1, 7],
      [c * 0.72, 0.18, 4],
    ] as const) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  // vảy sáng
  make('fx-shard', 24, 32, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0.3)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w, h * 0.45);
    ctx.lineTo(w / 2, h);
    ctx.lineTo(0, h * 0.45);
    ctx.closePath();
    ctx.fill();
  });
  // mảnh vỡ vát cạnh: bốn mặt sáng tối khác nhau để nhìn ra khối khi nó lộn vòng
  make('fx-splinter', 28, 44, (ctx) => {
    for (const [v, ...p] of [
      [255, 16, 0, 28, 16, 17, 23],
      [205, 16, 0, 17, 23, 3, 14],
      [120, 3, 14, 17, 23, 11, 44],
      [165, 28, 16, 11, 44, 17, 23],
    ]) {
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(p[2], p[3]);
      ctx.lineTo(p[4], p[5]);
      ctx.closePath();
      ctx.fill();
    }
  });
  // quầng sáng tròn mềm, cùng cỡ với tia lóe: dùng cho hào quang đứng yên và kéo giãn được mà không lộ vệt
  make('fx-glow', 128, 128, (ctx, w) => {
    const c = w / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  // cột sáng: hai mép mềm, sáng nhất ở chân và mờ dần lên đỉnh
  make('fx-beam', 64, 256, (ctx, w, h) => {
    const side = ctx.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 16; i++) {
      const d = (i / 16 - 0.5) * 2;
      side.addColorStop(i / 16, `rgba(255,255,255,${(Math.exp(-4 * d * d) * (1 - d ** 8)).toFixed(3)})`);
    }
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    const up = ctx.createLinearGradient(0, 0, 0, h);
    for (const [at, a] of [
      [0, 0],
      [0.2, 0.3],
      [0.5, 0.85],
      [0.93, 1],
      [1, 0],
    ]) up.addColorStop(at, `rgba(0,0,0,${a})`);
    ctx.fillStyle = up;
    ctx.fillRect(0, 0, w, h);
  });
  // tia lóe hình chữ thập
  make('fx-flare', 128, 128, (ctx, w) => {
    const c = w / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
    ctx.globalCompositeOperation = 'lighter';
    for (const [rw, rh] of [
      [c, 3],
      [3, c * 0.7],
    ]) {
      const l = ctx.createRadialGradient(c, c, 0, c, c, Math.max(rw, rh));
      l.addColorStop(0, 'rgba(255,255,255,0.9)');
      l.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = l;
      ctx.fillRect(c - rw, c - rh, rw * 2, rh * 2);
    }
  });
  // đá vụn
  make('fx-rock', 16, 16, (ctx) => {
    ctx.fillStyle = 'rgba(120,98,74,1)';
    ctx.beginPath();
    ctx.moveTo(3, 2);
    ctx.lineTo(13, 4);
    ctx.lineTo(15, 11);
    ctx.lineTo(7, 15);
    ctx.lineTo(1, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(190,165,130,0.8)';
    ctx.fillRect(4, 4, 5, 3);
  });
}
