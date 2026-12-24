/** Huy hiệu trên đầu tướng: chân dung trong vòng tròn, to theo màn hình chứ không theo mức phóng sân, để nhìn xa vẫn biết tướng ở đâu. */
import type Phaser from 'phaser';
import { HEROES, type HeroId } from '../../config/heroes';
import { askArt, hasOrQueued } from '../../battle/loadGuard';

const FOE = '#ff5a48';
const MINE = '#58c8ff';
/** Cỡ huy hiệu (px CSS), và khoảng cao hơn chân tướng (px sân). */
const SIZE = 34;
const LIFT = 118;
/** Độ phân giải của texture. */
const TEX = 96;

export interface HeroMark {
  /** Khoá riêng của từng người trên sân. */
  key: string;
  heroId: HeroId;
  mine: boolean;
  x: number;
  y: number;
}

const face = (id: HeroId): string => `raid-face-${id}`;

export function preloadFaces(scene: Phaser.Scene, ids: Iterable<HeroId>): void {
  for (const id of ids) if (!hasOrQueued(scene, face(id))) scene.load.image(face(id), HEROES[id].portrait(3));
}

export class HeroMarks {
  private readonly pins = new Map<string, Phaser.GameObjects.Image>();

  constructor(private readonly scene: Phaser.Scene) {}

  /** Vẽ sẵn chân dung cắt tròn kèm vòng màu và mũi nhọn chỉ xuống. */
  private texture(id: HeroId, mine: boolean): string | null {
    const key = `raid-pin-${id}-${mine ? 'a' : 'e'}`;
    const { textures } = this.scene;
    if (textures.exists(key)) return key;
    if (!textures.exists(face(id))) {
      askArt(this.scene, face(id), () => this.scene.load.image(face(id), HEROES[id].portrait(3)));
      return null;
    }
    const tex = textures.createCanvas(key, TEX, TEX + 18);
    if (!tex) return null;
    const g = tex.getContext();
    const src = textures.get(face(id)).getSourceImage() as HTMLImageElement;
    const r = TEX / 2;
    const color = mine ? MINE : FOE;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(r - 15, TEX - 8);
    g.lineTo(r + 15, TEX - 8);
    g.lineTo(r, TEX + 17);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(r, r, r - 1, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.beginPath();
    g.arc(r, r, r - 7, 0, Math.PI * 2);
    g.fillStyle = '#160b12';
    g.fill();
    g.clip();
    const k = Math.max(TEX / src.width, TEX / src.height);
    g.drawImage(src, r - (src.width * k) / 2, 0, src.width * k, src.height * k);
    g.restore();
    tex.refresh();
    return key;
  }

  update(list: readonly HeroMark[], dpr: number): void {
    const seen = new Set<string>();
    const k = (SIZE * dpr) / TEX / this.scene.cameras.main.zoom;
    for (const m of list) {
      const tex = this.texture(m.heroId, m.mine);
      if (!tex) continue;
      seen.add(m.key);
      let pin = this.pins.get(m.key);
      if (!pin) this.pins.set(m.key, (pin = this.scene.add.image(m.x, m.y, tex).setOrigin(0.5, 1).setDepth(4940)));
      pin.setTexture(tex).setPosition(m.x, m.y - LIFT).setScale(k);
    }
    for (const [key, pin] of this.pins) {
      if (seen.has(key)) continue;
      pin.destroy();
      this.pins.delete(key);
    }
  }

  destroy(): void {
    this.pins.forEach((p) => p.destroy());
    this.pins.clear();
  }
}
