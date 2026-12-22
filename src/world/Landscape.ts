import Phaser from 'phaser';
import { fightSettings } from '../battle/fightSettings';
import type { CivId } from '../config/civilizations';
import { getDef } from '../config/buildings';
import { MAP_IMAGE_H as H, MAP_IMAGE_W as W } from '../config/constants';
import type { BuildingInstance, GridPoint } from '../core/types';
import { footprintCenter, footprintCorners } from '../systems/iso';

const NIGHT_KEY = 'mythicEmpires.night';

export function nightPreference(): boolean {
  try { return localStorage.getItem(NIGHT_KEY) === '1'; } catch { return false; }
}

// Độ lệch từ tâm đồng cỏ, ô trong tấm tranh và bề rộng hiển thị.
// Cảnh vật chỉ là trang trí, tự nhường đất khi người chơi xây vào.
const SCENERY = [
  [-520,-50,0,128],[-477,-10,2,90],[-426,-36,0,82],[-550,44,3,63],
  [-302,-120,1,97],[-365,-117,0,86],[-266,-93,3,47],[-191,-218,0,107],
  [-165,-188,2,79],[-83,-214,5,64],[106,-205,2,87],[186,-216,0,110],
  [330,-126,0,116],[262,-90,3,80],[345,-66,1,83],[485,-26,2,110],
  [461,4,0,88],[556,40,3,74],[386,70,5,78],[354,82,0,68],
  [300,160,0,99],[253,190,2,93],[182,197,3,60],[142,267,0,116],
  [52,295,1,96],[-140,239,5,80],[-208,222,0,112],[-251,197,2,94],
  [-279,185,3,72],[-337,135,0,93],[-403,78,1,75],[-158,114,4,61],
  [-93,102,2,58],[178,104,2,70],[91,-128,0,61],[-96,-94,1,50],
] as const;

const TREE_TINT: Partial<Record<CivId, number>> = { hoaquason: 0xffe3ee, tamquoc: 0xffe9b0, nguyettoc: 0x9fc4ff, hoangco: 0xffd27a };

interface Site extends GridPoint { size: number; }

// Mỗi công trình có một đường dẫn về công trình gần nhất đã nối với trung tâm.
// Vẽ tất cả nét nền trước để không bị viền ngang tại các ngã rẽ.
function drawTrails(ctx: CanvasRenderingContext2D, sites: Site[]) {
  const paths = new Path2D();
  const stones = new Path2D();
  let seed = 120;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const connected: Site[] = [];
  for (const p of sites) {
    const distance = (q: Site) => Math.hypot(p.x - q.x, (p.y - q.y) * 1.75);
    const nearest = connected.reduce<Site | null>((a, b) => (!a || distance(b) < distance(a) ? b : a), null);
    connected.push(p);
    if (!nearest) continue;
    const dx = nearest.x - p.x, dy = nearest.y - p.y;
    const mx = p.x + dx * .5 - dy * .14, my = p.y + dy * .5 + dx * .08;
    paths.moveTo(p.x, p.y);
    paths.quadraticCurveTo(mx, my, nearest.x, nearest.y);
    for (let i = 0; i < distance(nearest) * .45; i++) {
      const t = random(), u = 1 - t;
      const x = u*u*p.x + 2*u*t*mx + t*t*nearest.x + random()*20 - 10;
      const y = u*u*p.y + 2*u*t*my + t*t*nearest.y + random()*13 - 6.5;
      stones.moveTo(x, y);
      stones.ellipse(x, y, 1 + random()*3, .6 + random()*1.6, 0, 0, Math.PI*2);
    }
  }
  ctx.lineCap = 'round';
  for (const [width, color] of [[25,'#68522744'],[21,'#ac833d99'],[17,'#d5ae62'],[13,'#e5c680']] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke(paths);
  }
  ctx.fillStyle = '#fff0c677';
  ctx.fill(stones);
}

function pool(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.fillStyle = light;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}

/** Lưu hai lớp tĩnh vào texture, chỉ vẽ lại khi bố cục làng thay đổi. */
export class Landscape {
  private ground: Phaser.Textures.CanvasTexture;
  private dusk: Phaser.Textures.CanvasTexture;
  private lights: Phaser.GameObjects.Image;
  private trees: Phaser.GameObjects.Container;
  private lastLayout: string | null = null;
  private tint = 0xffffff;
  private night = nightPreference();
  private placing = false;
  private motes: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(private scene: Phaser.Scene) {
    this.ground = scene.textures.createCanvas('village-ground', W, H)!;
    this.dusk = scene.textures.createCanvas('village-dusk', W, H)!;
    scene.add.image(0, 0, this.ground).setOrigin(0).setDepth(1);
    this.trees = scene.add.container().setDepth(2);
    this.lights = scene.add.image(0, 0, this.dusk).setOrigin(0).setDepth(3000).setAlpha(+this.night);
    this.motes = scene.add.particles(0, 0, 'fx-dot', {
      x: { min: 100, max: W - 100 }, y: { min: 160, max: H },
      speedX: { min: 6, max: 24 }, speedY: { min: -27, max: -7 },
      lifespan: { min: 3200, max: 6000 }, frequency: 130,
      alpha: { values: [0, .8, .35, .95, 0] }, scale: { min: .06, max: .18 },
      tint: [0xffd065,0xffef9c,0xfffcdf], blendMode: Phaser.BlendModes.ADD,
    }).setDepth(3010);
    this.motes.setVisible(!fightSettings().reducedFx);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.textures.remove(this.ground.key);
      scene.textures.remove(this.dusk.key);
    });
  }

  setNight(value: boolean) {
    this.night = value;
    try { localStorage.setItem(NIGHT_KEY, value ? '1' : '0'); } catch { /* chỉ dùng trong phiên này */ }
    this.setPlacing(this.placing);
  }

  setPlacing(placing: boolean) {
    this.placing = placing;
    this.trees.setAlpha(placing ? .18 : 1);
    this.motes.setVisible(!placing && !fightSettings().reducedFx);
    this.scene.tweens.killTweensOf(this.lights);
    this.scene.tweens.add({ targets: this.lights, alpha: this.night ? (placing ? .28 : 1) : 0, duration: fightSettings().reducedFx ? 0 : 450 });
  }

  /** Nhuộm cây cho hợp mặt đất của nền văn minh. */
  setCiv(civ: CivId | null) {
    this.tint = (civ && TREE_TINT[civ]) || 0xffffff;
    for (const t of this.trees.list as Phaser.GameObjects.Image[]) t.setTint(this.tint);
  }

  sync(buildings: readonly BuildingInstance[]) {
    const key = buildings.map(b => b.type + b.x + ',' + b.y).join('|');
    if (key === this.lastLayout) return;
    this.lastLayout = key;
    const ctx = this.ground.getContext(), sky = this.dusk.getContext();
    ctx.clearRect(0,0,W,H);
    sky.clearRect(0,0,W,H);
    sky.fillStyle = 'rgba(7, 20, 70, .61)';
    sky.fillRect(0,0,W,H);
    const sites = buildings.map(b => {
      const size = getDef(b.type).size;
      return { ...footprintCenter(b.x,b.y,size), size };
    });
    const houses = sites.filter(s => s.size > 1);
    drawTrails(ctx, houses);
    for (const b of buildings) {
      const corners = footprintCorners(b.x, b.y, getDef(b.type).size);
      ctx.beginPath();
      for (const p of corners) ctx.lineTo(p.x + 6, p.y + 5);
      ctx.closePath();
      ctx.shadowColor = '#192207c9';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#21250266';
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    this.trees.removeAll(true);
    for (const [dx,dy,frame,width] of SCENERY) {
      const x = W/2+dx, y = H/2+dy;
      if (sites.some(s => Math.abs(x-s.x)<width*.45+s.size*15 && Math.abs(y-s.y-width*.24)<width*.42+s.size*11)) continue;
      ctx.save();
      ctx.translate(x+6,y-1);
      ctx.scale(1,.37);
      pool(ctx,0,0,width*.66,'#182604be');
      ctx.restore();
      const tree = this.scene.add.image(x,y,'grove',frame).setOrigin(.5,.86).setDisplaySize(width,width);
      if (this.tint !== 0xffffff) tree.setTint(this.tint);
      this.trees.add(tree);
    }
    this.trees.sort('y');
    sky.globalCompositeOperation = 'destination-out';
    for (const s of houses) pool(sky,s.x,s.y-4*s.size,s.size*24,'#000c');
    sky.globalCompositeOperation = 'source-over';
    for (const s of houses) pool(sky,s.x+4*s.size,s.y,s.size*14,'#ffad3699');
    for (const [x,y] of [[1458,180],[290,786],[1380,812],[93,247]]) pool(sky,x,y,90,'#43eded66');
    this.ground.refresh();
    this.dusk.refresh();
  }
}
