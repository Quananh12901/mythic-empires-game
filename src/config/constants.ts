/**
 * Hằng số dùng chung. Lưới của bản v1 rộng 44 ô; từ 25/12/2026 làng rộng 60 ô, thêm `MAP_GROW` ô ở mỗi phía.
 * Bản lưu cũ được dời theo bằng `systems/widerVillage.ts`. Đổi các số này thì phải thêm một bước dời mới.
 */
export const MAP_TILES = 60;
/** Số ô thêm ở mỗi phía so với lưới 44 ô cũ. */
export const MAP_GROW = 8;

/** Kích thước tranh nền làng tính theo toạ độ thế giới (1672×941 của lưới cũ, phóng theo số ô). */
export const MAP_IMAGE_W = 2280;
export const MAP_IMAGE_H = 1283;

/** Nửa chiều rộng / nửa chiều cao của một ô isometric, theo pixel thế giới. */
export const TILE_HALF_W = 16;
export const TILE_HALF_H = 9;

/** Tâm lưới (ô 30,30) nằm ở tâm ảnh bản đồ. */
export const GRID_ORIGIN_X = MAP_IMAGE_W / 2;
export const GRID_ORIGIN_Y = 641;

// Không để tiến trình của khách ghi đè vương quốc cũ trên máy chờ nhập vào tài khoản.
export const GUEST_SAVE_KEY = 'mythicEmpires.guest.v2';
export const SAVE_KEY = 'mythicEmpires.save.v2';
export const SAVE_BACKUP_KEY = 'mythicEmpires.save.v2.bak';
/** Khoá riêng cho chế độ nhà phát triển (?dev). Không bao giờ ghi vào SAVE_KEY. */
export const DEV_SAVE_KEY = 'mythicEmpires.save.v2.dev';
/** Khoá lưu của bản v1 (index.html + game.js). Chỉ đọc để chuyển đổi, không xoá. */
export const LEGACY_SAVE_KEY = 'mythic1';

export const CAMERA = {
  /** Phóng to tối đa so với mức vừa khít màn hình. */
  maxZoomFactor: 4.36,
  /** Mức zoom ban đầu so với mức vừa khít. */
  startZoomFactor: 1.39,
  /** Quãng kéo tối thiểu (px CSS) để coi là kéo thay vì chạm. */
  dragThreshold: 7,
  /** Hệ số ma sát cho quán tính khi thả tay (mỗi khung 60fps). */
  friction: 0.9,
};

export const COLORS = {
  valid: 0x4be37a,
  invalid: 0xff4b4b,
  gridLine: 0xffffff,
  gold: 0xf2c14e,
};
