import type Phaser from 'phaser';

type FileSet = { entries?: { key: string }[] } | undefined;

/**
 * Texture đã có hoặc đã nằm trong hàng đợi nạp của scene.
 * Dùng thay cho `textures.exists` khi nhiều nơi cùng xếp một tệp trong một lượt preload
 * (ví dụ tướng địch trùng tướng phe mình), tránh lỗi "Texture key already in use".
 */
export function hasOrQueued(scene: Phaser.Scene, key: string): boolean {
  if (scene.textures.exists(key)) return true;
  const load = scene.load as unknown as { list?: FileSet; inflight?: FileSet; queue?: FileSet };
  for (const set of [load.list, load.inflight, load.queue]) {
    if (set?.entries?.some((f) => f.key === key)) return true;
  }
  return false;
}

/** Tệp chưa về thì chừng này ms mới hỏi lại, để tệp hỏng không bị gọi ở mỗi khung hình. */
const ASK_AGAIN_MS = 8000;
const asked = new Map<string, number>();

/** Chạy bộ nạp nếu vừa có tệp mới xếp hàng. Bộ nạp đang chạy thì tự nhận thêm tệp. */
function kick(scene: Phaser.Scene): void {
  if (scene.load.list.size > 0 && !scene.load.isLoading()) scene.load.start();
}

/**
 * Xin nạp thêm tranh khi cảnh đang chạy. Gọi được ở mỗi khung hình: cùng một `tag` thì vài giây mới hỏi lại.
 * Trong lúc chờ, bên vẽ tự ẩn hình hoặc dùng hình tạm.
 */
export function askArt(scene: Phaser.Scene, tag: string, queue: () => void): void {
  const now = performance.now();
  if (now - (asked.get(tag) ?? -ASK_AGAIN_MS) < ASK_AGAIN_MS) return;
  asked.set(tag, now);
  queue();
  kick(scene);
}

/** Nạp thêm tranh rồi chạy `done`. Tranh có đủ thì chạy ngay. */
export function loadThen(scene: Phaser.Scene, queue: () => void, done: () => void): void {
  queue();
  if (scene.load.list.size === 0 && !scene.load.isLoading()) {
    done();
    return;
  }
  scene.load.once('complete', done);
  kick(scene);
}
