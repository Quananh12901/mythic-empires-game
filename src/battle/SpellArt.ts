import type Phaser from 'phaser';
import type { HeroId } from '../config/heroes';
import { WUKONG_TUNING } from '../config/wukong';
import { SKILL_TUNING } from '../config/heroes';
import { LUBU_TUNING } from '../config/lubu';
import { CHUCUOI_TUNING } from '../config/chucuoi';
import { DIEPHAM_TUNING } from '../config/diepham';
import { MEGUMI_SKILLS } from '../config/megumi';
import { VANLONG_TUNING } from '../config/vanlong';
import { hasOrQueued } from './loadGuard';

const SHEET = 'combat-elements';
const enum Art {
  Tide, Thunder, Scythe, Phoenix,
  Leaf, Banyan, Staff, Cloud,
  Sun, Fist, Drake, Claws,
  Raven, Portal, Flare, Wolf,
}

/** Tranh lớn dùng trong chiêu, cắt bằng `tools/cut_skill_art.py`. Khoá texture: `fxart-<tên>`. */
export const SKILL_ART: Partial<Record<HeroId, readonly string[]>> = {
  lubu: ['horse', 'halberd'],
  diepham: ['cauldron'],
  kael: ['dragon_fist'],
  megumi: ['mahoraga_fist'],
  nguumavuong: ['bull_charge', 'bull_rear', 'bull_roar'],
  nhaiti: ['wolf_open', 'wolf_shut'],
  giacatluong: ['star_lamp', 'fort_gate'],
  hangnga: ['rabbit_up', 'rabbit_down', 'full_moon'],
  nhatthuc: [],
  thanhsuong: ['frost_sword', 'great_sword'],
};

export function preloadSpells(scene: Phaser.Scene) {
  for (const name of Object.values(SKILL_ART).flat()) {
    const key = `fxart-${name}`;
    if (!hasOrQueued(scene, key)) scene.load.image(key, `assets/hero-art/fx/${name}.webp`);
  }
  if (!hasOrQueued(scene, SHEET)) {
    scene.load.spritesheet(SHEET, 'assets/hero-art/spells.webp', { frameWidth: 256, frameHeight: 256 });
  }
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const fade = (u: number) => Math.max(0, Math.min(1, u * 5, (1 - u) * 3.5));
const flash = (ms: number, start: number, duration: number) => fade((ms - start) / duration);
const impactArt: Record<HeroId, Art> = {
  wukong: Art.Flare, lubu: Art.Scythe, chucuoi: Art.Leaf, diepham: Art.Fist,
  kael: Art.Claws, vanlong: Art.Thunder, megumi: Art.Portal,
  nhatthuc: Art.Scythe, nguumavuong: Art.Fist, nhaiti: Art.Claws, giacatluong: Art.Cloud, hangnga: Art.Leaf, thanhsuong: Art.Flare, duongtien: Art.Flare,
};

type Point = { x: number; y: number };
type Body = Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;

/** Mỗi trận dùng chung một bộ ảnh cho chủ tướng. Vị trí điểm chạm theo sự kiện, không sửa tọa độ mô phỏng. */
export class SpellArt {
  private images: Phaser.GameObjects.Image[];
  private action = '';
  private aimX = 0;
  private aimY = 0;
  private start = -Infinity;
  private used = 0;
  private facing = 1;

  constructor(scene: Phaser.Scene, compact: boolean) {
    this.images = Array.from({ length: compact ? 4 : 6 }, () =>
      scene.add.image(0, 0, SHEET, 0).setBlendMode('SCREEN').setVisible(false));
  }

  cast(action: string, t: number, user: Point & { facing: number }, aim?: Point | null) {
    this.action = action.toLowerCase();
    this.start = t;
    this.facing = user.facing;
    this.aimX = aim?.x ?? user.x + user.facing * 140;
    this.aimY = aim?.y ?? user.y;
  }

  clear() {
    this.start = -Infinity;
    this.begin();
  }

  private begin() {
    while (this.used > 0) this.images[--this.used].setVisible(false);
  }

  private paint(frame: Art, x: number, y: number, size: number, alpha: number, depth: number, rotation = 0, facing = 1) {
    if (alpha < 0.02 || this.used >= this.images.length) return;
    const im = this.images[this.used++];
    im.setBlendMode(frame === Art.Staff ? 'NORMAL' : 'SCREEN').setFrame(frame).setPosition(x, y).setScale(facing * size / 256, size / 256)
      .setDepth(depth).setRotation(rotation).setAlpha(alpha).setVisible(true);
  }

  draw(id: HeroId, now: number, body: Body, h: number, warning: boolean) {
    this.begin();
    const ms = now - this.start;
    if (ms < 0 || ms > 2600) return;
    const a = this.action;
    const f = this.facing;
    const back = body.depth - 0.42;
    const front = body.depth + 0.24;
    const x = body.x, y = body.y - h * 0.55;
    const k = warning ? 0.71 : 1;
    // Dấu tích xuất hiện từ phía sau. Vệt phóng rời tay theo quỹ đạo cong, chuyển dần sang lớp trước.
    const release = (frame: Art, hit: number, scale: number, span: number, lift: number) => {
      const u = (ms - hit + span) / span;
      if (u < 0 || u > 1.46) return;
      const q = u * (0.64 + 0.36 * u);
      const dx = h * (0.18 + q * 0.71);
      const dy = h * (lift * Math.sin(q * Math.PI) + 0.055 * q);
      this.paint(frame, x + f * dx, y - dy, h * scale * (0.76 + q * 0.24),
        0.94 * fade(u / 1.46), u < 0.3 ? back : front, f * (q - 0.75) * 0.33, f);
    };
    switch (id) {
      case 'wukong': {
        if (a === 'havoc') {
          const contact = WUKONG_TUNING.dainao.hitAt;
          const drop = clamp((ms - contact + 380) / 380);
          const size = 2.66 * h;
          const height = size * 0.46 + 220 * (1 - drop * drop);
          this.paint(Art.Staff, this.aimX, this.aimY - height - 5, size,
            flash(ms, contact - 380, 800) * (warning ? 0.9 : 1), 4690);
          this.paint(Art.Cloud, x - f * h * 0.46, y + h * 0.26 - 0.036 * ms, h * 1.68,
            flash(ms, 0, 1580) * 0.75, back, -0.19 * f, f);
          this.paint(Art.Flare, this.aimX - f * 15, this.aimY - 37, 1.24 * h,
            flash(ms, contact - 36, 380) * k * 0.72, 4691, 0, f);
        } else if (a === 'cloud') {
          this.paint(Art.Cloud, x - f * 21, body.y - 5, h * 1.52, flash(ms, 0, 920) * k, back, -0.14 * f, f);
        } else if (a === 'clone') {
          this.paint(Art.Cloud, x, y, h * 2.18, flash(ms, 40, 850) * 0.72, back, -0.35 * f, f);
        } else if (a === 'spin') {
          const angle = ms * 0.016;
          this.paint(Art.Cloud, x + h * 0.45 * Math.sin(angle), y + Math.cos(angle) * 0.11 * h, h * 1.34,
            flash(ms, 130, WUKONG_TUNING.bienhoa.slamAt) * 0.68, Math.cos(angle) > 0 ? front : back, Math.sin(angle) * 0.3, f);
        }
        break;
      }
      case 'kael': {
        if (a === 'transform') {
          this.paint(Art.Drake, x - f * 0.22 * h, y - h * 0.32, h * 1.93, flash(ms, 15, 850), back, -0.16 * f, f);
        } else if (a === 'dragongodfist' || a === 'godfist') {
          const c = SKILL_TUNING.longthan;
          const strike = c.still + c.eyes + c.dash + c.freeze;
          const leap = clamp((ms - strike) / 500);
          this.paint(Art.Drake, x + f * h * (-0.35 + 2.1 * leap), y - h * (0.39 - 0.3 * leap), 2.06 * h,
            flash(ms, strike - c.freeze, c.freeze + 480), back, f * (0.25 * leap - 0.08), f);
        } else if (a === 'ultimate') {
          release(Art.Drake, SKILL_TUNING.thienlong.hitAt, 1.94, 470, 0.24);
        } else if (/combo|rampage|upper/.test(a)) {
          this.paint(Art.Claws, x + f * 0.58 * h, y, h * 1.06, flash(ms, 100, 770) * 0.69, front, f * -0.24, f);
        }
        break;
      }
      case 'megumi': {
        const grand = a.endsWith('skill3');
        const summon = a.endsWith('skill1');
        if (grand || summon || a.endsWith('channel')) {
          const at = grand ? MEGUMI_SKILLS.grand.at : MEGUMI_SKILLS.summon.at;
          const radius = h * (grand ? 2.08 : 1.32);
          const cx = x - f * h * (grand ? 0.21 : 0.05);
          this.paint(Art.Portal, cx, y - 0.24 * h, radius, flash(ms, 0, grand ? 1510 : 890) * 0.92, back, ms * 0.002);
          const lift = clamp((ms - at + 280) / 780);
          this.paint(Art.Raven, cx - f * (1 - lift) * 31, y - h * (0.13 + 0.66 * lift), radius * 1.04,
            flash(ms, at - 280, grand ? 1130 : 690), back + 0.06, 0, f);
        } else if (a.endsWith('skill2')) release(Art.Wolf, MEGUMI_SKILLS.command.at, 1.48, 220, 0.06);
        break;
      }
      case 'chucuoi':
        if (a.endsWith('skill3')) {
          const rise = clamp(ms / CHUCUOI_TUNING.caydalentrang.ascendStartAt);
          this.paint(Art.Banyan, x - f * h * 0.55, y - rise * h * 0.32, 1.95 * h,
            flash(ms, 0, 2190), back, 0, f);
        } else release(Art.Leaf, a.endsWith('skill2') ? CHUCUOI_TUNING.tramcanhda.hitAt : CHUCUOI_TUNING.nguyetanh.hitAt, 1.33, 278, 0.07);
        break;
      case 'lubu':
        if (a.endsWith('skill3')) {
          const contact = LUBU_TUNING.mathan.slamAt;
          const rise = clamp((ms - contact + 100) / 450);
          this.paint(Art.Phoenix, x - f * h * 0.17, y - h * (0.45 + rise * 0.26), h * 2.12,
            flash(ms, contact - 200, 1070), back, 0, f);
        } else release(Art.Scythe, a.endsWith('skill2') ? LUBU_TUNING.bavuong.hitAt : LUBU_TUNING.xichtho.hitAt, 1.4, 310, 0.17);
        break;
      case 'vanlong':
        if (a.endsWith('skill3')) {
          const q = clamp(ms / VANLONG_TUNING.cuuthienloivu.duration);
          this.paint(Art.Tide, x - f * (0.7 - q * 0.7) * h, y - h * (0.49 + Math.sin(q * Math.PI) * 0.21),
            h * 1.95, flash(ms, 0, 1430) * 0.88, back, f * (q - 0.45) * 0.48, f);
        } else release(Art.Tide, a.endsWith('skill2') ? VANLONG_TUNING.longchau.hitAt : VANLONG_TUNING.thuylongquyen.firstTickAt, 1.34, 246, 0.12);
        break;
      case 'diepham':
        if (a.endsWith('skill3') || a.endsWith('stomp') || a === 'saint1') {
          this.paint(Art.Sun, x, y - 0.24 * h, 1.87 * h, flash(ms, 0, 1400), back, -ms * 0.001);
        } else if (a.endsWith('skill2') || a.includes('fists') || a === 'saint2') {
          const times = DIEPHAM_TUNING.lucdao.punchTimes;
          for (const at of times) release(Art.Fist, at, at === times.at(-1) ? 1.62 : 0.97, 135, 0.07);
        } else release(Art.Fist, DIEPHAM_TUNING.hanhtubi.hitAt, 1.38, 235, 0.06);
        break;
    }
  }

  impact(id: HeroId, p: number, x: number, y: number, facing: number, radius: number, heavy: boolean) {
    if (p > 0.88) return;
    const frame = !heavy && id === 'vanlong' ? Art.Tide : impactArt[id];
    const cx = x - facing * radius * (0.24 - 0.39 * p);
    this.paint(frame, cx, y - (frame === Art.Thunder ? radius * 0.33 : 0),
      radius * (1.75 + p * 0.6), (heavy ? 0.92 : 0.78) * (1 - p) ** 1.4,
      4700, id === 'megumi' ? p * 2 : 0, facing);
  }
}
