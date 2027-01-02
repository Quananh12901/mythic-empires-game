/**
 * Tranh hiệu ứng của La Hầu, dùng chung cho boss Săn boss và cho tướng. Lửa, vụ nổ, nhật hoa và lưỡi hái là tranh vẽ tay
 * cắt bằng tools/cut_nhatthuc.py, vành ấn và mảng đất vỡ cũng vậy. Đĩa mặt trời, vết cháy và vỏ khiên vẽ bằng canvas một lần khi dùng tới.
 */
import type Phaser from 'phaser';
import frames from '../../../config/nhatthucFrames.json';
import { skillArtKey } from '../../HeroSheetRig';
import { hasOrQueued } from '../../loadGuard';
import { makeTex, seeded } from '../../vfx/textures';

type Scene = Phaser.Scene;
type Box = [x: number, y: number, w: number, h: number, ax: number, ay: number];
const TAU = Math.PI * 2;

export const FIRE_KEY = skillArtKey('nhatthuc', 'lua');
export const BLAST_KEY = skillArtKey('nhatthuc', 'no');
export const CORONA_KEY = skillArtKey('nhatthuc', 'hoa');
export const SCYTHE_KEY = skillArtKey('nhatthuc', 'hai');
export const SEAL_KEY = skillArtKey('nhatthuc', 'an');
export const PATCH_KEY = skillArtKey('nhatthuc', 'dat');
export const SUN_KEY = skillArtKey('nhatthuc', 'nhat');
export const FIST_KEY = skillArtKey('nhatthuc', 'quyen');
export const BOSS_KEY = 'nt-boss';
/** Dải tranh cận mặt, do giao diện DOM hiện lúc sang pha. */
export const CLOSE_UP = 'assets/heroes/nhatthuc/canmat.webp';

/** Màu của La Hầu: đỏ thẫm, cam lửa, vàng nóng, lõi trắng ngà, và màu tối của mặt trời bị che. */
export const HUE = { blood: 0xc3261a, fire: 0xff5a1f, gold: 0xffb640, core: 0xfff1c4, dark: 0x12060e } as const;
export const HOT = [HUE.fire, HUE.gold, HUE.core] as const;

export type FireShape = keyof typeof frames.lua;
/** Bán kính (px tranh) của hình khi vẽ ở cỡ gốc: từ điểm neo tới giữa vệt lửa. */
export const FIRE_R = { arc: 215, ring: 215, halo: 215, crescent: 246, cross: 190, star: 236 } as const;
/** Chiều cao (px tranh) của cột lửa và của thiên thạch. */
export const FIRE_H = { pillar: 505, meteor: 418 } as const;

/** Một hình trong tấm lửa: tên khung và điểm neo theo tỉ lệ. */
export function fireFrame(scene: Scene, name: FireShape): { frame: string; ox: number; oy: number } | null {
  if (!scene.textures.exists(FIRE_KEY)) return null;
  const [x, y, w, h, ax, ay] = frames.lua[name] as Box;
  const tex = scene.textures.get(FIRE_KEY);
  if (!tex.has(name)) tex.add(name, 0, x, y, w, h);
  return { frame: name, ox: ax / w, oy: ay / h };
}

export interface BossPose {
  ox: number;
  oy: number;
  /** Nhật thực trên ngực, tính từ điểm đứng (px tranh, mặt quay phải, lên trên là dương). */
  coreX: number;
  coreY: number;
}
export type BossFrame = keyof typeof frames.boss;
/** Chiều cao boss trong tranh (px). */
export const BOSS_TALL = frames.tall;
/** Nhật hoa: bán kính đĩa đen ở giữa so với bề ngang tranh. */
export const CORONA = frames.hoa;
/** Vành ấn: cỡ tranh và bán kính vòng ngoài. Mảng đất vỡ: cỡ tranh và bán kính mảng đá. */
export const SEAL = frames.an;
export const PATCH = frames.dat;
/** Bốn hình mặt trời vẽ tay: còn nguyên, nứt, đang vỡ, và mặt trời đen viền lửa. `SUN_R`: bán kính đĩa trong tranh (px). */
export const SOL = { whole: 0, cracked: 1, bursting: 2, black: 3 } as const;
export type SunFace = keyof typeof SOL;
export const SUN_R = frames.nhat.r;
/** Nắm đấm lửa quay sang phải: điểm neo ở đốt tay. Hai khung đầu tay vàng, hai khung sau tay đen. `FIST_TALL`: bề cao nắm tay trong tranh (px). */
export const FIST = frames.quyen;
export const FIST_TALL = 163;

export function preloadSunBoss(scene: Scene): void {
  if (!hasOrQueued(scene, BOSS_KEY)) scene.load.image(BOSS_KEY, 'assets/heroes/nhatthuc/boss.webp');
  for (const [key, file, w, h] of [[FIRE_KEY, 'lua', 1400, 1238], [BLAST_KEY, 'no', 400, 400], [CORONA_KEY, 'hoa', 768, 768], [SCYTHE_KEY, 'hai', 720, 293], [SEAL_KEY, 'an', SEAL.size, SEAL.size], [PATCH_KEY, 'dat', PATCH.size, PATCH.size]] as const) {
    if (!hasOrQueued(scene, key)) scene.load.spritesheet(key, `assets/heroes/nhatthuc/${file}.webp`, { frameWidth: w, frameHeight: h });
  }
}

export function bossPose(scene: Scene, name: BossFrame): BossPose {
  const [x, y, w, h, sx, sy, cx, cy] = frames.boss[name];
  const tex = scene.textures.get(BOSS_KEY);
  if (!tex.has(name)) tex.add(name, 0, x, y, w, h);
  return { ox: sx / w, oy: sy / h, coreX: cx, coreY: cy };
}

// ------------------------------------------------------------------ vẽ bằng canvas

const white = (a: number) => `rgba(255,255,255,${Math.max(0, Math.min(1, a)).toFixed(3)})`;

/** Vành ấn nung đỏ: thân nét hồng rực, gân dung nham ngả vàng trắng, có quầng quanh nét. */
const texSealHot = (s: Scene, px: number) => makeTex(s, `nt-seal-${px}`, px, px, (ctx) => {
  const art = s.textures.get(SEAL_KEY).getSourceImage() as HTMLImageElement;
  ctx.imageSmoothingQuality = 'high';
  ctx.shadowColor = 'rgba(255,72,14,0.95)';
  ctx.shadowBlur = px / 30;
  ctx.drawImage(art, 0, 0, px, px);
  ctx.shadowColor = 'transparent';
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255,86,22,0.8)';
  ctx.fillRect(0, 0, px, px);
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(art, 0, 0, px, px);
  // Vầng trăng ở giữa giữ màu than như trong tranh, chỉ vành lửa quanh nó sáng thêm.
  ctx.beginPath();
  ctx.arc(px / 2, px / 2, px * 0.15, 0, TAU);
  ctx.clip();
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(art, 0, 0, px, px);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.45;
  ctx.drawImage(art, 0, 0, px, px);
});

/** Vành ấn như trong tranh, nằm bẹp trên đất, vòng ngoài có bán kính `r` px. */
export const sealImage = (scene: Scene, r: number): Phaser.GameObjects.Image => scene.add.image(0, 0, SEAL_KEY).setScale(r / SEAL.r);

/** Vành ấn nung đỏ cho vùng báo chiêu. Hai cỡ: tấm lớn mà vẽ bé thì nét bị rung khi xoay. */
export const hotSeal = (scene: Scene, r: number): Phaser.GameObjects.Image => scene.add.image(0, 0, texSealHot(scene, r < 210 ? 420 : 1000));

/** Mảng đất vỡ cắt theo hình quạt mở `arc` radian mỗi bên, quay về bên phải, đỉnh ở giữa tấm. Bán kính quạt bằng nửa tấm. */
export const texWedge = (s: Scene, arc: number) => makeTex(s, `nt-wedge-${arc}`, 720, 720, (ctx) => {
  const art = s.textures.get(PATCH_KEY).getSourceImage() as HTMLImageElement;
  const size = (360 * 1.24 * PATCH.size) / PATCH.r;
  ctx.translate(360, 360);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 358, -arc, arc);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(art, -size / 2, -size / 2, size, size);
});

/** Dòng xoáy bị hút về tâm: các vệt cong, đầu dày ở phía tâm, đuôi mảnh ở phía ngoài. Màu trắng, người gọi nhuộm. */
export const texSwirl = (s: Scene) => makeTex(s, 'nt-swirl', 640, 640, (ctx) => {
  const rnd = seeded(77);
  ctx.translate(320, 320);
  ctx.lineCap = 'round';
  for (let i = 0; i < 120; i++) {
    const a = rnd() * TAU, far = 96 + rnd() ** 0.6 * 216, span = 0.5 + rnd() * 0.9, wide = 1 + rnd() ** 2 * 6.5, deep = 0.2 + rnd() * 0.7;
    const at = (u: number) => [Math.cos(a + span * u) * far * (1 - 0.42 * u), Math.sin(a + span * u) * far * (1 - 0.42 * u)] as const;
    for (let j = 0; j < 18; j++) {
      const u = j / 18;
      ctx.strokeStyle = white(deep * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.02)) ** 1.4);
      ctx.lineWidth = 0.4 + wide * u;
      ctx.beginPath();
      ctx.moveTo(...at(u));
      ctx.lineTo(...at(u + 1 / 18));
      ctx.stroke();
    }
  }
});

/** Mặt trời bị bóng đen ăn dần: `PHASES` hình trong một tấm, hình cuối chỉ còn một vành sáng. Cắt từ tranh, nên lượt vẽ sẵn lúc tranh chưa tải xong thì bỏ qua. */
export const PHASES = 12;
const PHASE_CELL = 176;
/** Bán kính đĩa mặt trời trong mỗi ô của tấm trên (px). */
export const PHASE_R = (frames.nhat.r * PHASE_CELL) / frames.nhat.cell;
export const texPhases = (s: Scene) => !s.textures.exists(SUN_KEY) ? '__MISSING' : makeTex(s, 'nt-phases', PHASE_CELL * 4, PHASE_CELL * 3, (ctx) => {
  const art = s.textures.get(SUN_KEY).getSourceImage() as HTMLImageElement;
  const c = PHASE_CELL / 2, { cell } = frames.nhat, r = PHASE_R;
  ctx.imageSmoothingQuality = 'high';
  for (let i = 0; i < PHASES; i++) {
    ctx.save();
    ctx.translate((i % 4) * PHASE_CELL + c, Math.floor(i / 4) * PHASE_CELL + c);
    ctx.drawImage(art, 0, 0, cell, cell, -c, -c, PHASE_CELL, PHASE_CELL);
    if (i) {
      // Bóng đen trượt từ góc dưới vào giữa, chỉ thấy phần nằm trong đĩa mặt trời.
      const far = (1 - i / (PHASES - 1)) * 1.94 * r, x = -Math.cos(0.7) * far, y = Math.sin(0.7) * far;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.01, 0, TAU);
      ctx.clip();
      const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 0.94);
      for (const [at, col] of [[0, '#050208'], [0.8, '#0a0309'], [0.94, '#4a0f0c'], [1, 'rgba(150,40,14,0)']] as const) g.addColorStop(at, col);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.94, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
});
/** Hình thứ `i` của tấm trên, dùng làm tên khung. */
export function phaseFrame(scene: Scene, i: number): string {
  const tex = scene.textures.get(texPhases(scene)), name = `p${i}`;
  if (!tex.has(name)) tex.add(name, 0, (i % 4) * PHASE_CELL, Math.floor(i / 4) * PHASE_CELL, PHASE_CELL, PHASE_CELL);
  return name;
}

/** Mặt trời chưa bị che: lõi trắng ngà, rìa cam. */
export const texSun = (s: Scene) => makeTex(s, 'nt-sun', 256, 256, (ctx) => {
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 124);
  for (const [at, c] of [[0, '#fffdf0'], [0.5, '#fff0b4'], [0.82, '#ffc04a'], [0.95, '#ff7d22'], [1, 'rgba(255,90,20,0)']] as const) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
});

/** Đĩa đen che mặt trời, rìa đỏ thẫm rất mảnh. */
export const texMoon = (s: Scene) => makeTex(s, 'nt-moon', 256, 256, (ctx) => {
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 124);
  for (const [at, c] of [[0, '#050208'], [0.86, '#08030a'], [0.955, '#3a0a10'], [0.985, '#6d160f'], [1, 'rgba(80,16,10,0)']] as const) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
});

/** Đất cháy sém: giữa đặc, mép tơi, có tia toả ra. Màu trắng, người gọi nhuộm đen. */
export const texScorch = (s: Scene) => makeTex(s, 'nt-scorch', 384, 384, (ctx) => {
  const rnd = seeded(907);
  ctx.translate(192, 192);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 104, r = 24 + rnd() * 42;
    const g = ctx.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d, 0, Math.cos(a) * d, Math.sin(a) * d, r);
    g.addColorStop(0, white(0.24));
    g.addColorStop(1, white(0));
    ctx.fillStyle = g;
    ctx.fillRect(-192, -192, 384, 384);
  }
  for (let i = 0; i < 44; i++) {
    const a = rnd() * TAU, len = 110 + rnd() * 76, w = 0.02 + rnd() * 0.05;
    const g = ctx.createRadialGradient(0, 0, 40, 0, 0, len);
    g.addColorStop(0, white(0.4));
    g.addColorStop(1, white(0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, len, a - w, a + w);
    ctx.fill();
  }
});

/** Bốn góc tối, giữa trong. */
export const texDusk = (s: Scene) => makeTex(s, 'nt-dusk', 256, 256, (ctx) => {
  const g = ctx.createRadialGradient(128, 128, 44, 128, 128, 182);
  for (const [at, a] of [[0, 0], [0.35, 0.05], [0.7, 0.5], [1, 1]]) g.addColorStop(at, white(a));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
});

/** Vỏ khiên Toàn Thực: cầu trong, rìa sáng dày dần ra mép. */
export const texShell = (s: Scene) => makeTex(s, 'nt-shell', 512, 512, (ctx) => {
  const g = ctx.createRadialGradient(256, 256, 96, 256, 256, 250);
  for (const [at, a] of [[0, 0], [0.5, 0.05], [0.8, 0.24], [0.93, 0.7], [0.965, 1], [0.985, 0.5], [1, 0]]) g.addColorStop(at, white(a));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
});

/** Lửa chảy quanh vỏ khiên: các dải cong mềm bám rìa, vẽ hai lớp xoay ngược nhau. */
export const texShellFlow = (s: Scene) => makeTex(s, 'nt-shell-flow', 512, 512, (ctx) => {
  const rnd = seeded(431);
  ctx.lineCap = 'round';
  for (let i = 0; i < 74; i++) {
    const deep = rnd() ** 2.2;
    const r = 238 * (1 - 0.46 * deep), from = rnd() * TAU, span = 0.35 + rnd() * 1.2, wide = 1.4 + rnd() * 6 * (1 - deep), a = (0.14 + rnd() * 0.5) * (1 - 0.7 * deep), bend = (rnd() - 0.5) * 34;
    for (let k = 0; k < 16; k++) {
      const u = k / 16, x = Math.sin(u * Math.PI);
      ctx.strokeStyle = white(a * x);
      ctx.lineWidth = 0.4 + wide * x;
      ctx.beginPath();
      ctx.arc(256, 256, Math.min(242, r + bend * x), from + span * u, from + (span * (k + 1.15)) / 16);
      ctx.stroke();
    }
  }
});

/** Vết rạn của khiên: nứt từ rìa vào trong, chừa khoảng giữa cho người đứng bên trong. */
export const texShellRift = (s: Scene) => makeTex(s, 'nt-shell-rift', 512, 512, (ctx) => {
  const rnd = seeded(1207);
  ctx.lineCap = 'round';
  const crack = (x: number, y: number, a: number, len: number, w: number): void => {
    for (; len > 0 && w > 0.6; w *= 0.86) {
      const step = 12 + rnd() * 16;
      a += (rnd() - 0.5) * 1.1;
      const [nx, ny] = [x + Math.cos(a) * step, y + Math.sin(a) * step];
      for (const [k, alpha] of [[3.6, 0.2], [1, 1]] as const) {
        ctx.strokeStyle = white(alpha);
        ctx.lineWidth = w * k;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
      }
      if (rnd() < 0.42) crack(nx, ny, a + (rnd() < 0.5 ? -0.9 : 0.9), len * 0.5, w * 0.62);
      [x, y, len] = [nx, ny, len - step];
    }
  };
  for (let i = 0; i < 11; i++) {
    const a = ((i + rnd() * 0.7) / 11) * TAU;
    crack(256 + Math.cos(a) * 240, 256 + Math.sin(a) * 240, a + Math.PI + (rnd() - 0.5) * 1.2, 70 + rnd() * 90, 5);
  }
});

/** Mảnh khiên vỡ: miếng kính nhọn cháy đỏ, rìa nóng trắng. Có `SHARDS` dáng khác nhau. */
export const SHARDS = 5;
export const texShard = (s: Scene, kind: number) => makeTex(s, `nt-shard-${kind}`, 112, 112, (ctx) => {
  const rnd = seeded(41 + kind * 13);
  const n = 3 + (kind % 3);
  const long = 0.45 + rnd() * 0.3;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = ((i + rnd() * 0.6) / n) * TAU;
    const r = 24 + rnd() * 26;
    return [56 + Math.cos(a) * r, 56 + Math.sin(a) * r * long] as const;
  });
  const path = (): void => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(12, 30, 100, 82);
  g.addColorStop(0, 'rgba(255,214,130,0.85)');
  g.addColorStop(0.35, 'rgba(255,110,34,0.42)');
  g.addColorStop(0.7, 'rgba(180,38,16,0.5)');
  g.addColorStop(1, 'rgba(255,170,70,0.85)');
  path();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineJoin = 'round';
  for (const [w, c] of [[7, 'rgba(255,96,28,0.28)'], [3.4, 'rgba(255,176,72,0.75)'], [1.4, 'rgba(255,248,222,1)']] as const) {
    path();
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.stroke();
  }
});
