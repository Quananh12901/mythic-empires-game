import { activeKingdomCiv, villageMapUrl } from '../world/BuildingArt';
import Phaser from 'phaser';
import { game } from '../core/GameContext';
import { isSheetHero, preloadSheetHero } from '../battle/HeroSheetRig';
import { probeForestSheets } from '../battle/SheetRig';
import { allBuildingTextureKeys, buildingImageUrl } from '../config/buildings';
import { RESOURCE_INFO } from '../config/resources';
import { preloadKaelFrames, villageFrames } from '../heroes/kaelArt';
import { preloadWukongFrames, wukongVillageFrames } from '../heroes/wukongArt';
import { createFxTextures, createWallTextures } from '../world/ProceduralTextures';

/** Tải toàn bộ hình ảnh và tạo texture vẽ bằng code, rồi chuyển sang WorldScene. */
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

    this.load.image('map', villageMapUrl(activeKingdomCiv()));
    this.registry.set('mapCiv', activeKingdomCiv());
    this.load.spritesheet('grove', 'assets/landing/grove.webp', { frameWidth: 512, frameHeight: 512 });
    for (const key of allBuildingTextureKeys()) this.load.image(key, buildingImageUrl(key));
    for (const r of Object.values(RESOURCE_INFO)) this.load.image(`icon-${r.id}`, r.icon);
    // Tướng đi dạo trong làng: chỉ tải các tấm đứng chờ và chạy theo bậc (khung kỹ năng tải khi vào đấu trường).
    for (const id of game().heroes.owned()) {
      if (id === 'kael') preloadKaelFrames(this, villageFrames());
      else if (id === 'wukong') preloadWukongFrames(this, wukongVillageFrames());
      else if (isSheetHero(id)) preloadSheetHero(this, id, [1, 2, 3, 4, 5], false);
    }
  }

  create(): void {
    // Dò tranh quái chương rừng ở nền, để đấu trường chỉ tải tệp có thật.
    void probeForestSheets();
    createWallTextures(this);
    createFxTextures(this);
    // Bản đồ được phóng to khá nhiều, lọc tuyến tính cho mượt.
    this.textures.get('map').setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.scene.start('World');
  }
}
