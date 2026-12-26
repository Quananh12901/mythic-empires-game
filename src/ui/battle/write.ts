/**
 * Ghi lên giao diện trận, chỉ khi giá trị đổi.
 *
 * Các bảng trong trận được cập nhật ở mỗi khung hình. Gán lại đúng chữ đang có vẫn bắt trình duyệt thay nút chữ, dàn trang
 * rồi vẽ lại cả mảng giao diện. Đổi `width` của thanh máu cũng vậy, nên ở đây thanh trượt bằng `transform`.
 * Mã chạy ở mỗi khung hình phải dùng các hàm này thay vì gán thẳng `textContent`, `style.width` hay `replaceChildren`.
 */

export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export function setHidden(el: HTMLElement, hidden: boolean): void {
  if (el.hidden !== hidden) el.hidden = hidden;
}

export function setDisabled(btn: HTMLElement, off: boolean): void {
  const b = btn as HTMLButtonElement;
  if (b.disabled !== off) b.disabled = off;
}

/** Nấc đang hiện của từng thanh và từng vòng hồi chiêu. */
const shown = new WeakMap<HTMLElement, number>();

/**
 * Mức đầy của một thanh (0..1), làm tròn lên theo nấc để không vẽ lại khi thanh chưa nhích nổi một điểm ảnh.
 * Phần màu dài bằng cả thanh rồi trượt sang trái, nên khung ngoài cần `overflow: hidden`.
 */
export function setBar(el: HTMLElement, part: number, steps = 250): void {
  const step = Math.ceil(Math.max(0, Math.min(1, part || 0)) * steps) / steps;
  if (shown.get(el) === step) return;
  shown.set(el, step);
  // Thanh rỗng thì đẩy hẳn ra ngoài, để quầng sáng của nó không lọt vào mép.
  el.style.transform = `translateX(${step ? (step - 1) * 100 : -110}%)`;
}

/**
 * Bề ngang hoặc vị trí ngang theo phần trăm, dùng cho thanh có dấu mốc nhô ra ngoài khung nên không cắt phần thừa được.
 * Mỗi lần đổi vẫn phải dàn trang, nên chỉ đổi theo nấc nửa phần trăm.
 */
export function setPercent(el: HTMLElement, side: 'width' | 'left', percent: number): void {
  const step = Math.round(Math.max(0, Math.min(100, percent)) * 2) / 2;
  if (shown.get(el) === step) return;
  shown.set(el, step);
  el.style[side] = `${step}%`;
}

/** Số nấc của một vòng quét: mỗi nấc 2 độ. */
const SWEEP_STEPS = 180;

/** Phần tối quét quanh nút theo thời gian hồi còn lại (ms), kèm số giây ở giữa. */
export function setSweep(cd: HTMLElement, left: number, total: number): void {
  const step = total > 0 && left > 0 ? Math.ceil(Math.min(1, left / total) * SWEEP_STEPS) / SWEEP_STEPS : 0;
  if (shown.get(cd) !== step) {
    shown.set(cd, step);
    cd.style.setProperty('--p', String(step));
  }
  setText(cd, left > 0 ? String(Math.ceil(left / 1000)) : '');
}

/** Nút chiêu: vòng hồi chiêu, viền sáng khi tung được, dòng chữ dưới nút. */
export function setSkill(btn: HTMLElement, left: number, total: number, ready: boolean, label?: string): void {
  setSweep(btn.querySelector('.cd') as HTMLElement, left, total);
  btn.classList.toggle('ready', ready);
  if (label !== undefined) setText(btn.querySelector('.lbl')!, label);
}

/** Nhãn trạng thái trên thẻ tướng: khiên, choáng, số tầng nội tại. */
export interface Chip {
  cls: string;
  text: string;
  title?: string;
}

/** Hàng nhãn trạng thái. Dùng lại nhãn đang có, chỉ thêm, bớt hoặc đổi chữ ở nhãn nào khác. */
export function setChips(box: HTMLElement, chips: readonly Chip[]): void {
  chips.forEach((c, i) => {
    const el = (box.children[i] as HTMLElement | undefined) ?? box.appendChild(document.createElement('span'));
    const cls = `chip ${c.cls}`;
    if (el.className !== cls) el.className = cls;
    if (el.title !== (c.title ?? '')) el.title = c.title ?? '';
    setText(el, c.text);
  });
  while (box.children.length > chips.length) box.lastElementChild!.remove();
}
