import { currentAccount, logout } from '../../account/session';
import { CIVS } from '../../config/civilizations';
import { game } from '../../core/GameContext';
import { xpForLevel } from '../../systems/PlayerManager';
import { formatNumber } from '../../utils/format';
import { button } from '../common';
import { h } from '../dom';
import { confirmDialog, openModal } from '../Modal';
import { startPrologue } from '../prologue';
import { playIntroFilm } from '../story/IntroFilm';
import { currentAge } from '../../systems/ages';
import { toast } from '../Toast';
import { openGuide } from './GuidePanel';
import { openOptions } from './OptionsPanel';

/** Hồ sơ người chơi và bản lưu. Đồ họa, ẩn bớt và âm thanh ở OptionsPanel. */
export function openSettings(): void {
  const ctx = game();
  openModal({
    title: 'Hồ sơ',
    className: 'modal-settings',
    content: (m) => {
      const input = h('input.text-input', { type: 'text', maxlength: 24, value: ctx.player.name, 'aria-label': 'Tên lãnh chúa' });
      const save = button('Đổi tên', {
        variant: 'gold',
        onClick: () => {
          ctx.player.rename(input.value);
          toast('Đã đổi tên', 'success');
        },
      });
      input.addEventListener('keydown', (e) => e.key === 'Enter' && save.click());
      const s = ctx.data.learning;
      const updated = new Date(ctx.data.updatedAt).toLocaleString('vi-VN');
      const origin =
        ctx.data.origin === 'migrated-v1' ? 'Đã chuyển từ bản lưu cũ (bản v1 vẫn được giữ nguyên)' : 'Vương quốc mới';
      const account = currentAccount();
      const civ = ctx.data.civ ? CIVS[ctx.data.civ] : null;
      const synced = account?.sync.lastSynced ? new Date(account.sync.lastSynced).toLocaleTimeString('vi-VN') : null;
      return h(
        'div.settings',
        {},
        h('label.field', {}, h('span', {}, 'Tên lãnh chúa'), h('div.row', {}, input, save)),
        h(
          'div.profile-stats',
          {},
          row('Cấp', `${ctx.player.level}`),
          row('Kinh nghiệm', `${formatNumber(ctx.player.xp)} / ${formatNumber(xpForLevel(ctx.player.level + 1))}`),
          row('Câu trả lời đúng', `${s.correct}/${s.answered}`),
          row('Chuỗi đúng dài nhất', String(s.bestStreak)),
          row('Nhà chính', `Cấp ${ctx.buildings.townhallLevel()}`),
          row('Kỷ nguyên', currentAge().name),
          row('Số công trình', String(ctx.buildings.list().length)),
          account ? row('Tài khoản', account.username) : null,
          civ ? row('Nền văn minh', civ.name) : null,
        ),
        h(
          'div.save-info',
          {},
          account
            ? h(
                'p',
                {},
                `Tiến trình lưu vào tài khoản, đăng nhập ở máy khác vẫn chơi tiếp được. Lần lưu gần nhất: ${updated}.`,
                synced ? ` Đã gửi lên máy chủ lúc ${synced}.` : '',
              )
            : h('p', {}, `Tiến trình lưu tự động trên trình duyệt này. Lần lưu gần nhất: ${updated}.`),
          account?.sync.state === 'stopped' ? h('p.warn', {}, 'Đã ngừng gửi lên tài khoản. Tải lại trang để chọn bản muốn giữ.') : null,
          h('p.muted', {}, origin),
          ctx.saves.persistent ? null : h('p.warn', {}, 'Trình duyệt đang chặn lưu trữ, tiến trình sẽ mất khi đóng trang.'),
        ),
        h(
          'div.actions',
          {},
          button('Cài đặt', {
            variant: 'blue',
            title: 'Đồ họa, ẩn bớt chỉ số, âm thanh',
            onClick: () => {
              m.close();
              openOptions();
            },
          }),
          button('Hướng dẫn chơi', {
            variant: 'ghost',
            onClick: () => {
              m.close();
              openGuide();
            },
          }),
          button('Phim mở đầu', {
            variant: 'ghost',
            onClick: () => {
              m.close();
              void playIntroFilm('Về vương quốc');
            },
          }),
          button('Trận mở đầu', {
            variant: 'ghost',
            onClick: () => {
              m.close();
              startPrologue();
            },
          }),
          button('Lưu ngay', {
            variant: 'blue',
            onClick: () => {
              ctx.saves.saveNow();
              if (account) void account.sync.flush();
              toast('Đã lưu tiến trình', 'success');
            },
          }),
          account
            ? button('Đăng xuất', {
                variant: 'ghost',
                onClick: () => {
                  toast('Đang lưu và đăng xuất');
                  void logout();
                },
              })
            : button('Về màn hình chính', {
                variant: 'ghost',
                onClick: () => {
                  ctx.saves.saveIfChanged();
                  location.assign(location.pathname);
                },
              }),
          button('Bắt đầu lại', {
            variant: 'red',
            onClick: () =>
              confirmDialog(
                'Bắt đầu lại',
                'Vương quốc hiện tại sẽ được chép sang bản sao lưu rồi thay bằng vương quốc mới. Tiếp tục?',
                'Bắt đầu lại',
                () => {
                  m.close();
                  ctx.saves.reset();
                  location.reload();
                },
                true,
              ),
          }),
        ),
      );
    },
  });
}

function row(label: string, value: string) {
  return h('div.prow', {}, h('span', {}, label), h('strong', {}, value));
}
