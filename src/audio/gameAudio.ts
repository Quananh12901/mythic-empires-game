import { bus } from '../core/EventBus';
import { suspendAudio, unlockAudio } from './audioCore';
import { music } from './Music';
import { sfx } from './Sfx';

/**
 * Nối âm thanh vào sự kiện của game: tiếng bấm nút, thu hoạch, xây xong, tiến hóa, và nhạc theo nơi đang đứng.
 * Nhạc boss do cảnh chiến đấu tự bật khi boss ra sân.
 */
export function setupGameAudio(): void {
  for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(ev, unlockAudio, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? suspendAudio() : unlockAudio()));
  // Vừa bấm Đăng nhập xong thì trình duyệt đã cho phép phát tiếng.
  if (navigator.userActivation?.hasBeenActive) unlockAudio();

  document.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element | null)?.closest?.('button, [role="tab"], select');
      // Nút chiêu đã có tiếng đòn riêng.
      if (b && !(b as HTMLButtonElement).disabled && !b.matches('.a-skill, .d-skill, .answer')) sfx.ui();
    },
    { capture: true },
  );

  bus.on('building:added', () => sfx.build());
  bus.on('building:collected', () => sfx.coin());
  bus.on('building:taskComplete', () => sfx.done());
  bus.on('building:evolved', () => sfx.fanfare());
  bus.on('hero:awakened', () => sfx.fanfare());
  bus.on('hero:shikigami', () => sfx.fanfare());

  bus.on('ui:enterArena', () => music.play('battle'));
  bus.on('ui:enterDefense', () => music.play('battle'));
  bus.on('ui:enterAssault', () => music.play('battle'));
  bus.on('ui:leaveArena', () => music.play('village'));
  music.play('village');
}
