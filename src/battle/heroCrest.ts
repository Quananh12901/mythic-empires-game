import type Phaser from 'phaser';
import type { HeroId } from '../config/heroes';
import { DIPPER } from '../config/giacatluong';
import { HERO_LIGHT, lightCss } from '../config/heroArt';

const TAU = Math.PI * 2;

/** Vẽ hoa văn một lần mỗi tướng, sau đó Phaser chỉ xoay một ảnh. Dùng được cả trên Canvas. */
export function crestTexture(scene: Phaser.Scene, id: HeroId): string {
  const key = 'crest-' + id;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 384, 384)!;
  const c = texture.context;
  c.translate(192, 192);
  const edge = lightCss(id);
  const core = '#' + HERO_LIGHT[id].core.toString(16);
  const glow = c.createRadialGradient(0, 0, 18, 0, 0, 192);
  glow.addColorStop(0, core + 'df');
  glow.addColorStop(0.54, edge + '75');
  glow.addColorStop(0.82, edge + '30');
  glow.addColorStop(1, edge + '00');
  c.fillStyle = glow;
  c.fillRect(-192, -192, 384, 384);
  c.lineJoin = 'round';
  c.shadowColor = edge;
  c.shadowBlur = 9;
  function arc(r: number, start: number, end: number, w: number, color = core) {
    c.beginPath();
    c.arc(0, 0, r, start, end);
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  }
  function shape(path: string, fill: string, line = core, width = 2) {
    const outline = new Path2D(path);
    c.fillStyle = fill;
    c.fill(outline);
    c.lineWidth = width;
    c.strokeStyle = line;
    c.stroke(outline);
  }
  function repeat(n: number, paint: () => void) {
    c.save();
    for (let i = 0; i < n; i++) {
      paint();
      c.rotate(TAU / n);
    }
    c.restore();
  }

  switch (id) {
    case 'vanlong':
      // Ba đám mây cuộn quanh các nhánh lôi điện.
      repeat(3, () => {
        arc(119, -1.7, -0.4, 2);
        arc(127, -1.5, -0.6, 4, edge);
        shape('M-65 -84 L-10 -127 L-21 -107 L64 -164 L30 -124 L61 -137 L-5 -66 L15 -107 L-43 -73 L-21 -103 Z', edge + 'c0');
        shape('M24 -86 Q36 -129 76 -112 C97 -102 90 -78 77 -78 Q67 -79 70 -90 Q72 -84 78 -86 C90 -93 67 -112 56 -95 Q78 -81 63 -66 Q59 -96 24 -86 Z', core + 'b8');
      });
      break;
    case 'chucuoi':
      // Lưỡi liềm và hai nhánh lá đa.
      shape('M54 -140 A150 150 0 1 0 142 50 A143 143 0 0 1 54 -140 Z', core + 'c0', '#ffffff', 2.5);
      arc(157, 0.64, 4.41, 1.8);
      for (let i = 0; i < 8; i++) {
        c.rotate(0.24);
        shape('M0 -129 Q5 -155 31 -151 Q25 -130 0 -129 Z', edge + 'aa');
      }
      break;
    case 'lubu':
      // Hai cánh kích đỏ, mỗi cánh có lưỡi trong và lông đuôi.
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        shape('M25 112 Q135 72 111 -24 L99 7 L65 -47 Q117 -60 132 -126 Q164 -54 132 6 L148 -4 Q138 78 25 112 Z', '#cc0e25ba', edge, 5);
        shape('M38 -3 Q89 -84 92 -152 L114 -114 L117 -148 Q127 -86 38 -3 Z', edge + 'd0');
        shape('M94 89 Q135 70 164 -14 Q165 83 11 140 L57 105 Z', edge + 'ad');
        c.restore();
      }
      break;
    case 'wukong':
      // Kim cô và tám cụm quẻ.
      arc(105, 0, TAU, 7, edge);
      arc(105, 0, TAU, 2);
      arc(154, 0, TAU, 1.6);
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 3; j++) {
          const r = 118 + j * 11;
          if (i & (1 << j)) arc(r, -0.21, 0.21, 5);
          else { arc(r, -0.21, -0.04, 5); arc(r, 0.04, 0.21, 5); }
        }
        shape('M91 -40 L157 -65 L106 -38 Z', edge);
        c.rotate(TAU / 8);
      }
      break;
    case 'diepham':
      arc(111, 0, TAU, 3);
      arc(146, 0, TAU, 1.6);
      repeat(12, () => {
        shape('M0 -96 L-12 -127 L0 -173 L12 -127 Z', edge + '75');
        shape('M0 -113 L-4 -129 L0 -151 L4 -129 Z', core);
        arc(133, 0.13, 0.39, 3);
      });
      break;
    case 'kael':
      repeat(3, () => {
        shape('M-138 -60 Q-20 -175 110 -95 L48 -99 L73 -78 Q6 -112 -138 -60 Z', '#991638', edge, 4);
        shape('M-125 -81 Q-55 -158 50 -138 L31 -126 Q-32 -146 -125 -81 Z', edge + 'c4');
        arc(159, -1.68, -0.99, 2);
      });
      break;
    case 'megumi':
      repeat(6, () => {
        shape('M0 -169 L26 -98 L0 -72 L-26 -98 Z', '#130f38de', edge, 4);
        shape('M0 -142 L8 -109 L0 -97 L-8 -109 Z', core);
        arc(129, -1.4, -0.69, 2.7);
      });
      break;
    case 'nguumavuong':
      // Mặt trống đồng, đôi sừng trâu ôm hai bên.
      arc(88, 0, TAU, 3);
      arc(101, 0, TAU, 1.4, edge);
      repeat(18, () => shape('M0 -99 L-7 -86 L7 -86 Z', edge + '90', core, 1));
      for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        shape('M22 112 Q148 104 158 -14 Q162 -104 88 -172 Q124 -92 110 -22 Q94 62 22 112 Z', edge + 'c8', core, 3);
        for (const [x, y] of [[96, 74], [124, 34], [134, -12]]) shape(`M${x - 15} ${y - 5} L${x + 12} ${y + 9} L${x + 9} ${y + 15} L${x - 19} ${y + 1} Z`, '#5b2f10a0', core, 1);
        c.restore();
      }
      break;
    case 'nhaiti':
      // Hai hàm nanh khép vào, một khe mắt rồng ở mỗi bên.
      for (const side of [-1, 1]) {
        c.save();
        c.scale(1, side);
        for (let i = -3; i <= 3; i++) {
          c.save();
          c.rotate(i * 0.3);
          const tip = i % 2 ? -106 : -84;
          shape(`M-16 -168 Q0 -160 16 -168 Q12 -130 -4 ${tip} Q-5 -134 -16 -168 Z`, i % 2 ? '#14201bd8' : edge + 'b0', i % 2 ? edge : core, 2);
          c.restore();
        }
        arc(172, -1.57 - 1.08, -1.57 + 1.08, 3, edge);
        c.restore();
      }
      for (const side of [-1, 1]) shape(`M${side * 118} -26 Q${side * 152} -6 ${side * 166} 24 Q${side * 128} 20 ${side * 118} -26 Z`, edge, core, 2);
      break;
    case 'giacatluong':
      // Quạt lông hạc xoè nửa vòng, Bắc Đẩu treo phía trên.
      for (let i = -4; i <= 4; i++) {
        c.save();
        c.rotate(i * 0.3);
        shape('M0 -44 Q-24 -104 -9 -152 Q0 -166 9 -152 Q24 -104 0 -44 Z', core + '66', core, 2);
        shape('M-2 -52 L-1 -148 L1 -148 L2 -52 Z', edge + 'c0', edge, 1);
        c.restore();
      }
      arc(48, Math.PI * 1.02, Math.PI * 1.98, 5, edge);
      DIPPER.forEach((p, i) => {
        const x = p.x * 128 + 16, y = p.y * 128 + 118, next = DIPPER[i + 1];
        if (next) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(next.x * 128 + 16, next.y * 128 + 118);
          c.lineWidth = 2;
          c.strokeStyle = edge;
          c.stroke();
        }
        shape(`M${x} ${y - 13} L${x + 4} ${y - 4} L${x + 13} ${y} L${x + 4} ${y + 4} L${x} ${y + 13} L${x - 4} ${y + 4} L${x - 13} ${y} L${x - 4} ${y - 4} Z`, core, '#ffffff', 1);
      });
      break;
    case 'hangnga':
      // Trăng tròn viền mảnh, hoa quế rải quanh, dải lụa vắt qua.
      arc(112, 0, TAU, 5);
      arc(122, 0, TAU, 1.4, edge);
      repeat(3, () => {
        shape('M-96 -112 Q-40 -176 12 -138 Q58 -104 104 -146 Q74 -84 8 -112 Q-42 -140 -96 -112 Z', edge + '80', core, 2);
        for (const [a, r, s] of [[0.42, 152, 1], [0.86, 140, 0.7], [1.36, 158, 0.85]]) {
          c.save();
          c.rotate(a);
          c.translate(0, -r);
          c.scale(s, s);
          for (let i = 0; i < 4; i++) {
            shape('M0 -2 Q-11 -12 0 -21 Q11 -12 0 -2 Z', '#ffd98ae0', '#fff6dc', 1.4);
            c.rotate(TAU / 4);
          }
          c.restore();
        }
      });
      break;
    case 'thanhsuong':
      // Tám thanh kiếm chĩa ra, hoa sương sáu cánh giữa các mũi.
      arc(82, 0, TAU, 2);
      repeat(8, () => {
        shape('M0 -180 L7 -164 L6 -106 L-6 -106 L-7 -164 Z', edge + 'd0', core, 1.6);
        shape('M-17 -107 L17 -107 L12 -100 L-12 -100 Z', core);
        shape('M-3 -100 L3 -100 L3 -84 L-3 -84 Z', edge, core, 1);
      });
      c.rotate(TAU / 16);
      repeat(8, () => shape('M0 -148 L3 -134 L11 -138 L4 -126 L4 -110 L-4 -110 L-4 -126 L-11 -138 L-3 -134 Z', core + '90', edge, 1));
      break;
    case 'duongtien':
      // Mắt dựng ở giữa, ba mũi trường đao phía trên, tám quẻ chạy quanh vành.
      arc(96, 0, TAU, 1.6, edge);
      arc(150, 0, TAU, 2.6);
      repeat(8, () => {
        for (const y of [-142, -133, -124]) shape(`M-20 ${y} L20 ${y} L20 ${y + 4} L-20 ${y + 4} Z`, edge + 'c0', core, 0.8);
      });
      shape('M0 -190 L9 -166 L5 -104 L-5 -104 L-9 -166 Z', core, edge, 1.4);
      for (const s of [1, -1]) shape(`M${s * 6} -110 Q${s * 44} -118 ${s * 34} -172 Q${s * 62} -122 ${s * 8} -98 Z`, edge + 'd0', core, 1.6);
      shape('M0 -92 Q74 0 0 92 Q-74 0 0 -92 Z', '#0b0817d0', core, 4);
      shape('M0 -62 Q22 0 0 62 Q-22 0 0 -62 Z', core, edge, 1.4);
      break;
  }
  texture.refresh();
  return key;
}
