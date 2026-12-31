import Phaser from 'phaser';
import { fightSettings, onFightSettingChange } from '../battle/fightSettings';
import type { CivId } from '../config/civilizations';
import { getDef } from '../config/buildings';
import { MAP_IMAGE_H as H, MAP_IMAGE_W as W } from '../config/constants';
import type { BuildingInstance, GridPoint } from '../core/types';
import { footprintCenter, footprintCorners, worldToGrid } from '../systems/iso';
import { standingDepth } from '../systems/villageLayout';
import { wallShape } from '../systems/wallShape';
import { VillageDecor, type TrailPoint } from './VillageDecor';
import { VillageLife } from './VillageLife';

const NIGHT_KEY = 'mythicEmpires.night';

/** Khi đặt công trình, cây và dân làng mờ đi nhưng vẫn thấy dáng: bóng cây vẽ sẵn trên cỏ, ẩn hẳn cây thì chỉ còn vệt đen. */
const PLACING_ALPHA = 0.42;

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

/** Vành cảnh vật ngoài cùng, phủ phần đất thêm từ khi lưới rộng 60 ô. */
const OUTER = [
  [-735,-34,0,122],[-690,14,2,88],[-640,-82,0,96],[-668,92,3,64],[-560,-138,2,84],
  [-452,-205,0,112],[-398,-228,1,84],[-318,-262,0,98],[-236,-318,2,86],[-128,-352,0,118],
  [-58,-338,5,66],[52,-372,0,104],[122,-330,1,82],[238,-318,0,120],[296,-272,3,72],
  [398,-228,0,102],[470,-186,2,86],[566,-128,0,118],[640,-92,1,84],[724,-22,0,108],
  [690,36,3,70],[628,104,0,114],[548,150,2,86],[462,196,0,98],[398,236,5,76],
  [306,282,0,118],[232,322,1,84],[118,372,0,106],[34,398,2,88],[-74,366,0,114],
  [-176,336,3,68],[-262,296,0,104],[-352,238,1,86],[-446,196,0,116],[-528,146,2,84],
  [-588,118,5,72],
] as const;

const TREE_TINT: Partial<Record<CivId, number>> = { hoaquason: 0xffe3ee, tamquoc: 0xffe9b0, nguyettoc: 0x9fc4ff, hoangco: 0xffd27a };

interface Site extends GridPoint { size: number; }

// Mỗi công trình có một đường dẫn về công trình gần nhất đã nối với trung tâm.
// Vẽ tất cả nét nền trước để không bị viền ngang tại các ngã rẽ.
function drawTrails(ctx: CanvasRenderingContext2D, sites: Site[]): TrailPoint[] {
  const points: TrailPoint[] = [];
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
    for (let t = 0; t <= 1; t += .06) {
      const u = 1 - t;
      points.push({ x: u*u*p.x + 2*u*t*mx + t*t*nearest.x, y: u*u*p.y + 2*u*t*my + t*t*nearest.y });
    }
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
  return points;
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
  private trees: Phaser.GameObjects.Image[] = [];
  private decor: VillageDecor;
  readonly life: VillageLife;
  private lastLayout: string | null = null;
  private tint = 0xffffff;
  private night = nightPreference();
  private placing = false;
  private motes: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(private scene: Phaser.Scene) {
    this.ground = scene.textures.createCanvas('village-ground', W, H)!;
    this.dusk = scene.textures.createCanvas('village-dusk', W, H)!;
    scene.add.image(0, 0, this.ground).setOrigin(0).setDepth(1);
    this.decor = new VillageDecor(scene);
    this.life = new VillageLife(scene, this.night);
    this.lights = scene.add.image(0, 0, this.dusk).setOrigin(0).setDepth(3000).setAlpha(+this.night);
    this.motes = scene.add.particles(0, 0, 'fx-dot', {
      x: { min: 100, max: W - 100 }, y: { min: 160, max: H },
      speedX: { min: 6, max: 24 }, speedY: { min: -27, max: -7 },
      lifespan: { min: 3200, max: 6000 }, frequency: 130,
      alpha: { values: [0, .8, .35, .95, 0] }, scale: { min: .06, max: .18 },
      tint: [0xffd065,0xffef9c,0xfffcdf], blendMode: Phaser.BlendModes.ADD,
    }).setDepth(3010);
    this.motes.setVisible(!fightSettings().reducedFx);
    // Bật tắt trong bảng Cài đặt thì làng đổi ngay. Các mục khác (âm lượng, tốc độ) đổi thì không phải dựng lại dân làng.
    const look = () => `${fightSettings().reducedFx}${fightSettings().hideLife}`;
    let was = look();
    const off = onFightSettingChange(() => {
      if (look() === was) return;
      was = look();
      this.life.refresh();
      this.setPlacing(this.placing);
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      scene.textures.remove(this.ground.key);
      scene.textures.remove(this.dusk.key);
    });
  }

  setNight(value: boolean) {
    this.night = value;
    this.life.setNight(value);
    try { localStorage.setItem(NIGHT_KEY, value ? '1' : '0'); } catch { /* chỉ dùng trong phiên này */ }
    this.setPlacing(this.placing);
  }

  setPlacing(placing: boolean) {
    this.placing = placing;
    for (const t of this.trees) t.setAlpha(placing ? PLACING_ALPHA : 1);
    this.decor.setAlpha(placing ? PLACING_ALPHA : 1);
    this.life.setAlpha(placing ? PLACING_ALPHA : 1);
    this.motes.setVisible(!placing && !fightSettings().reducedFx);
    this.scene.tweens.killTweensOf(this.lights);
    this.scene.tweens.add({ targets: this.lights, alpha: this.night ? (placing ? .28 : 1) : 0, duration: fightSettings().reducedFx ? 0 : 450 });
  }

  /** Nhuộm cây cho hợp mặt đất của nền văn minh. */
  setCiv(civ: CivId | null) {
    this.tint = (civ && TREE_TINT[civ]) || 0xffffff;
    for (const t of this.trees) t.setTint(this.tint);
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
    const trails = drawTrails(ctx, houses);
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
    this.trees.forEach(t => t.destroy());
    this.trees = [];
    const plots = buildings.map(b => ({ x: b.x, y: b.y, size: getDef(b.type).size }));
    for (const [dx,dy,frame,width] of [...SCENERY, ...OUTER]) {
      const x = W/2+dx, y = H/2+dy;
      if (sites.some(s => Math.abs(x-s.x)<width*.45+s.size*15 && Math.abs(y-s.y-width*.24)<width*.42+s.size*11)) continue;
      ctx.save();
      ctx.translate(x+6,y-1);
      ctx.scale(1,.37);
      pool(ctx,0,0,width*.66,'#182604be');
      ctx.restore();
      const g = worldToGrid(x, y);
      const tree = this.scene.add.image(x,y,'grove',frame).setOrigin(.5,.86).setDisplaySize(width,width).setDepth(standingDepth(g.x, g.y, plots));
      if (this.tint !== 0xffffff) tree.setTint(this.tint);
      if (this.placing) tree.setAlpha(PLACING_ALPHA);
      this.trees.push(tree);
    }
    this.decor.sync(buildings, trails);
    this.life.sync(buildings, this.decor.flowers);
    sky.globalCompositeOperation = 'destination-out';
    for (const s of houses) pool(sky,s.x,s.y-4*s.size,s.size*24,'#000c');
    sky.globalCompositeOperation = 'source-over';
    for (const s of houses) pool(sky,s.x+4*s.size,s.y,s.size*14,'#ffad3699');
    // Đuốc trên tháp góc của tường.
    const walls = new Set(buildings.filter((b) => b.type === 'wall').map((b) => `${b.x},${b.y}`));
    const torches = buildings
      .filter((b) => b.type === 'wall' && wallShape(b.x, b.y, (x, y) => walls.has(`${x},${y}`)).node === 'tower')
      .map((b) => footprintCenter(b.x, b.y, 1))
      .map((c) => ({ x: c.x, y: c.y - 10 }));
    for (const l of [...this.decor.lamps, ...torches]) {
      sky.globalCompositeOperation = 'destination-out';
      pool(sky,l.x,l.y-10,44,'#000d');
      sky.globalCompositeOperation = 'source-over';
      pool(sky,l.x,l.y-12,34,'#ffb84a88');
    }
    for (const [x,y] of [[1988,245],[395,1072],[1882,1107],[127,337]]) pool(sky,x,y,90,'#43eded66');
    this.ground.refresh();
    this.dusk.refresh();
  }
}
