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
