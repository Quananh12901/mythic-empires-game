import { fightSettings, HIDE_KEYS, onFightSettingChange, type HideKey } from '../battle/fightSettings';

/** Lớp CSS trên body khi một phần đang bị ẩn: hideStats thành `hide-stats` (styles/options.css). */
export const hideClass = (key: HideKey): string => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function apply(): void {
  const s = fightSettings();
  for (const key of HIDE_KEYS) document.body.classList.toggle(hideClass(key), s[key]);
}

/** Áp các mục ẩn đã lưu lúc mở game, rồi theo mỗi lần người chơi bật tắt. */
export function setupHideParts(): void {
  apply();
  onFightSettingChange(apply);
}
