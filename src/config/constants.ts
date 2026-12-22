/**
 * Hằng số dùng chung. Hệ toạ độ thế giới (world) trùng với pixel của map.png,
 * giữ nguyên công thức lưới của bản v1 để vị trí công trình trong dữ liệu cũ vẫn đúng.
 */
export const MAP_TILES = 44;

/** Kích thước ảnh map.png. */
export const MAP_IMAGE_W = 1672;
export const MAP_IMAGE_H = 941;

/** Nửa chiều rộng / nửa chiều cao của một ô isometric, theo pixel thế giới. */
export const TILE_HALF_W = 16;
export const TILE_HALF_H = 9;

/** Tâm lưới (ô 22,22) nằm ở tâm ảnh bản đồ. */
export const GRID_ORIGIN_X = MAP_IMAGE_W / 2;
export const GRID_ORIGIN_Y = 470;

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
  maxZoomFactor: 3.2,
  /** Mức zoom ban đầu so với mức vừa khít. */
  startZoomFactor: 1.02,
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
