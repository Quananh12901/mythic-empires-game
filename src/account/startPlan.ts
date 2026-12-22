/**
 * Chọn bản lưu khi mở game đã đăng nhập: bản trên máy này hay bản trên máy chủ.
 *
 * `syncedBase` là mốc của bản trên máy chủ mà bản trên máy này dựa vào (lần tải về hoặc gửi lên thành công gần nhất).
 * Máy chủ có mốc khác nghĩa là thiết bị khác đã lưu sau đó, nên dùng bản trên máy chủ dù giờ trên máy này mới hơn:
 * giờ trên máy chỉ cho biết lần cuối máy này ghi, không cho biết bản nào có tiến trình mới hơn.
 */
export interface StartPlan {
  /** Dùng bản trên máy chủ. */
  useRemote: boolean;
  /** Chép bản trên máy này sang khoá sao lưu trước khi thay, vì nó có phần chơi chưa gửi lên. */
  backupLocal: boolean;
  /** Cả hai bên đều có phần chơi riêng: hỏi người chơi giữ bản nào. */
  ask: boolean;
}

export function planStartSave(o: { localAt: number; syncedBase: number | null; remoteAt: number; hasRemote: boolean; sent?: readonly number[] }): StartPlan {
  if (!o.hasRemote) return { useRemote: false, backupLocal: false, ask: false };
  // Máy chưa từng ghi mốc (bản game cũ hơn): so theo giờ như trước, một lần.
  if (o.syncedBase === null) return { useRemote: o.remoteAt > o.localAt, backupLocal: false, ask: false };
  if (o.remoteAt === o.syncedBase) return { useRemote: false, backupLocal: false, ask: false };
  // Bản trên máy chủ do chính máy này gửi, chỉ là phản hồi bị rớt: bản trên máy là bản nối tiếp của nó.
  if (o.sent?.includes(o.remoteAt) && o.localAt >= o.remoteAt) return { useRemote: false, backupLocal: false, ask: false };
  const unsent = o.localAt > o.syncedBase;
  return { useRemote: true, backupLocal: unsent, ask: unsent };
}
