import type Phaser from 'phaser';
import { hasOrQueued } from './loadGuard';

/**
 * Ánh sáng xiên trên thân đá. Tính một lần lúc nạp, dùng chung cho Canvas và WebGL.
 * Bảng màu dựa vào sắc độ của tranh. Giữ màu vàng sẵn có ở bánh xe, băng tay và vệt quyền.
 * Chỉ ghi RGB, giữ nguyên đường viền alpha, trang phục và mọi điểm neo của từng ô.
 */
export function lightGuardian(pixels: Uint8ClampedArray, width: number, cell: number): void {
  const row = width * 4;
  const ramp = [
    [0, 6, 6, 16], [38, 21, 23, 40], [74, 48, 53, 76], [115, 77, 82, 110],
    [155, 121, 125, 150], [191, 175, 179, 195], [223, 229, 228, 223], [255, 255, 251, 237],
  ];
  const lut = new Float32Array(256 * 3);
  for (let t = 0, j = 0; t <= 255; t++) {
    if (t > ramp[j + 1][0]) j++;
    const a = ramp[j], b = ramp[j + 1], u = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) lut[t * 3 + c] = a[c + 1] * (1 - u) + b[c + 1] * u;
  }

  // Duyệt ngược để điểm ở trên và bên trái luôn còn giá trị ban đầu.
  for (let y = pixels.length / row - 1; y >= 0; y--) {
    const localY = y % cell;
    for (let x = width - 1; x >= 0; x--) {
      const i = y * row + 4 * x;
      if (pixels[i + 3] < 20) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      const l = (r + 2 * g + b) >> 2;
      const warm = Math.max(0, r - b);
      const index = l * 3;
      const above = localY < 3 ? i : i - row * 3;
      const left = x % cell < 3 ? i : i - 12;
      const rim = 1 - Math.min(pixels[above + 3], pixels[left + 3]) / 255;
      const slope = g - (pixels[above + 1] + pixels[left + 1]) * .5;
      const relief = Math.min(25, Math.max(-16, slope * .32));
      const key = rim * (.25 + l / 345) * (1.15 - localY / cell);
      pixels[i] = lut[index] + relief + warm * .68 + key * 126;
      pixels[i + 1] = lut[index + 1] + relief + (g - l) + key * 74;
      pixels[i + 2] = lut[index + 2] + relief + (b - l) - warm * .12 + key * 15;
    }
  }
}

export function preloadGuardian(scene: Phaser.Scene, key: string, sheet: string, size: number) {
  const raw = key + '-source';
  if (hasOrQueued(scene, key) || hasOrQueued(scene, raw)) return;
  scene.load.image(raw, 'assets/heroes/megumi/shiki/mahoraga_' + sheet + '.webp');
  const event = 'filecomplete-image-' + raw;
  const prepare = () => {
    const textures = scene.textures;
    const image = textures.get(raw).getSourceImage() as HTMLImageElement;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let texture: Phaser.Textures.Texture | null = null;
    if (ctx) {
      try {
        ctx.drawImage(image, 0, 0);
        const bitmap = ctx.getImageData(0, 0, image.width, image.height);
        lightGuardian(bitmap.data, image.width, size);
        ctx.putImageData(bitmap, 0, 0);
        texture = textures.create(key, canvas);
      } catch {
        // Trình duyệt có thể chặn việc đọc canvas. Vẫn chạy được trọn bộ động tác gốc.
      }
    }
    if (texture) textures.remove(raw);
    else textures.renameTexture(raw, key);
    textures.addSpriteSheet(key, texture ?? textures.get(key), { frameWidth: size, frameHeight: size });
  };
  scene.load.once(event, prepare);
  scene.load.once('complete', () => scene.load.off(event, prepare));
}
