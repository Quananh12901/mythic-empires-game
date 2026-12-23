import { activeKingdomCiv, villageMapUrl } from '../world/BuildingArt';
import Phaser from 'phaser';
import { game } from '../core/GameContext';
import { isSheetHero, sheetHeroUrl } from '../battle/HeroSheetRig';
import { probeForestSheets } from '../battle/SheetRig';
import { buildingImageUrl } from '../config/buildings';
import type { CivId } from '../config/civilizations';
import type { HeroId } from '../config/heroes';
import { RESOURCE_INFO } from '../config/resources';
import type { BuildingInstance } from '../core/types';
import { wukongSheetPath } from '../heroes/wukongArt';
import { villageArtNow } from '../systems/villageArt';
import { createFxTextures } from '../world/ProceduralTextures';
import { preloadWalkers } from '../world/VillageHero';
import { addWallFrames, WALL_SHEET } from '../world/WallArt';
import { AGE_SHEET, FOLK_SHEET, PROP_SHEET } from '../config/villageDecor';

const GROVE_URL = 'assets/landing/grove.webp';
const SHEETS = [FOLK_SHEET, PROP_SHEET, AGE_SHEET];

/**
 * Tải trước tranh làng vào bộ nhớ đệm của trình duyệt khi người chơi còn ở màn tiêu đề hoặc màn chào tướng,
 * để lúc bấm vào là có làng ngay. Ưu tiên thấp, không giành đường truyền với tranh đang hiện.
 */
export function warmVillage(civ: CivId | null, buildings: readonly BuildingInstance[], newHero?: HeroId): void {
  const urls = [villageMapUrl(civ), GROVE_URL, WALL_SHEET.url, ...SHEETS.map((s) => s.url), ...villageArtNow(buildings, civ).map(buildingImageUrl)];
  if (newHero && newHero !== 'kael') urls.push(isSheetHero(newHero) ? sheetHeroUrl(newHero, 1) : wukongSheetPath(1));
  for (const url of urls) {
    const img = new Image();
    img.fetchPriority = 'low';
    img.src = url;
  }
}

/**
 * Tải đúng những hình đang hiện trong làng, tạo texture vẽ bằng code rồi chuyển sang WorldScene.
 * Tranh chưa dùng tới (bậc khác, công trình chưa xây) do WorldScene nạp ngầm, tranh trận do sân đấu nạp.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const bar = document.getElementById('loading-bar');
    const label = document.getElementById('loading-label');
    this.load.on('progress', (v: number) => {
      if (bar) bar.style.width = `${Math.round(v * 100)}%`;
    });
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.error('Không tải được', file.src);
      if (label) label.textContent = `Không tải được ${file.key}. Kiểm tra thư mục public/assets.`;
    });

    const civ = activeKingdomCiv();
    this.load.image('map', villageMapUrl(civ));
    this.registry.set('mapCiv', civ);
    this.load.spritesheet('grove', GROVE_URL, { frameWidth: 512, frameHeight: 512 });
    for (const s of SHEETS) this.load.spritesheet(s.key, s.url, { frameWidth: s.w, frameHeight: s.h });
    this.load.image(WALL_SHEET.key, WALL_SHEET.url);
    for (const key of villageArtNow(game().buildings.list(), civ)) this.load.image(key, buildingImageUrl(key));
    for (const r of Object.values(RESOURCE_INFO)) this.load.image(`icon-${r.id}`, r.icon);
    preloadWalkers(this);
  }

  create(): void {
    // Dò tranh quái thả tay dạng PNG, chỉ cần lúc phát triển: bản phát hành luôn có đủ WebP (tests/artFiles.test.ts).
    if (import.meta.env.DEV) void probeForestSheets();
    addWallFrames(this);
    createFxTextures(this);
    // Bản đồ được phóng to khá nhiều, lọc tuyến tính cho mượt.
    this.textures.get('map').setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.scene.start('World');
  }
}
