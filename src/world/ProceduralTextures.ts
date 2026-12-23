import type Phaser from 'phaser';

/** Texture vẽ bằng code cho hiệu ứng: chấm sáng, ngôi sao, bụi, cột sáng, vòng sáng trên mặt đất. */
export function createFxTextures(scene: Phaser.Scene): void {
  const make = (key: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, size, size);
    if (!tex) return;
    draw(tex.getContext(), size);
    tex.refresh();
  };
  const makeRect = (key: string, w: number, hgt: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, hgt);
    if (!tex) return;
    draw(tex.getContext(), w, hgt);
    tex.refresh();
  };
  make('fx-dot', 32, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  make('fx-star', 48, (ctx, s) => {
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? s * 0.09 : s * 0.5;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const x = c + Math.cos(a) * r;
      const y = c + Math.sin(a) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  });
  // Cột sáng khi tiến hóa: mờ hai bên, sáng ở giữa, nhạt dần lên trên.
  makeRect('fx-pillar', 64, 256, (ctx, w, hgt) => {
    const across = ctx.createLinearGradient(0, 0, w, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)');
    across.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'destination-in';
    const up = ctx.createLinearGradient(0, hgt, 0, 0);
    up.addColorStop(0, 'rgba(0,0,0,1)');
    up.addColorStop(0.55, 'rgba(0,0,0,0.75)');
    up.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = up;
    ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'source-over';
  });
  // Vòng sáng trên mặt đất, dẹt theo góc nhìn isometric.
  makeRect('fx-ring', 256, 144, (ctx, w, hgt) => {
    ctx.save();
    ctx.translate(w / 2, hgt / 2);
    ctx.scale(1, (hgt / w) * 1.0);
    for (const [r, a, lw] of [
      [w * 0.44, 0.35, 14],
      [w * 0.44, 1, 5],
      [w * 0.36, 0.25, 3],
    ] as const) {
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  });
  make('fx-dust', 64, (ctx, s) => {
    for (let i = 0; i < 7; i++) {
      const x = s / 2 + (Math.random() - 0.5) * s * 0.35;
      const y = s / 2 + (Math.random() - 0.5) * s * 0.35;
      const r = s * (0.18 + Math.random() * 0.14);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(235,222,196,0.55)');
      g.addColorStop(1, 'rgba(235,222,196,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
