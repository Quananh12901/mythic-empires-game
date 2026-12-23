/**
 * Phim mở đầu: bốn cảnh tranh (public/assets/story, dựng bằng tools/export_story.py) kể chuyện Ngọn Lửa Tri Thức
 * bị Vô Minh nuốt mất. Trùm cuối của Trí Chiến là chính Vô Minh, nên người chơi gặp lại nó sau này.
 */
export interface FilmScene {
  art: string;
  lines: readonly string[];
  /** Thời gian đọc trước khi tự sang cảnh sau (ms). */
  hold: number;
  /** Điểm giữ trong khung khi màn hình hẹp cắt bớt hai bên (background-position). */
  focus: string;
  /** Hướng ống kính trôi. */
  drift: 'in' | 'out' | 'up';
  sound?: 'chime' | 'storm' | 'ember' | 'dawn';
}

export const INTRO_FILM: readonly FilmScene[] = [
  {
    art: 'assets/story/scene_1.webp',
    lines: ['Thuở ấy, Ngọn Lửa Tri Thức cháy trên đỉnh tháp trắng.', 'Ai cũng đọc được trời đất như đọc một trang sách.'],
    hold: 7000,
    focus: '50% 50%',
    drift: 'in',
    sound: 'chime',
  },
  {
    art: 'assets/story/scene_2.webp',
    lines: ['Rồi Vô Minh kéo tới và nuốt mất ngọn lửa.', 'Người ta quên dần: tên các vì sao, cách đắp một con đê, cả tên của chính mình.'],
    hold: 8000,
    focus: '50% 50%',
    drift: 'out',
    sound: 'storm',
  },
  {
    art: 'assets/story/scene_3.webp',
    lines: ['Tháp đổ, chỉ còn một đốm than hồng.', 'Người giữ nó là bạn.'],
    hold: 6500,
    focus: '50% 50%',
    drift: 'in',
    sound: 'ember',
  },
  {
    art: 'assets/story/scene_4.webp',
    lines: ['Các vị tướng đã nghe tiếng gọi.', 'Mỗi câu bạn trả lời đúng là một lần nhóm lại ngọn lửa.'],
    hold: 9000,
    focus: '50% 50%',
    drift: 'up',
    sound: 'dawn',
  },
];
