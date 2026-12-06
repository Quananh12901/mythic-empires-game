import Phaser from 'phaser';
import { probeForestSheets } from '../battle/SheetRig';
import { BUILDING_LIST, buildingImageUrl, SCAFFOLD_STAGES } from '../config/buildings';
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

    this.load.image('map', 'assets/map.jpg');
    const keys = new Set<string>();
    for (const def of BUILDING_LIST) {
      if (def.id === 'wall') continue;
      keys.add(def.texture);
      def.tiers?.forEach((k) => keys.add(k));
    }
    SCAFFOLD_STAGES.forEach((k) => keys.add(k));
    for (const key of keys) this.load.image(key, buildingImageUrl(key));
    for (const r of Object.values(RESOURCE_INFO)) this.load.image(`icon-${r.id}`, r.icon);
    // Kael đi dạo trong làng: chỉ tải tư thế đứng và chuỗi chạy (khung trận đấu tải khi vào đấu trường).
    preloadKaelFrames(this, villageFrames());
    preloadWukongFrames(this, wukongVillageFrames());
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
