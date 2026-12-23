/**
 * Kéo bằng chuột để cuộn một khung (bản đồ chiến dịch, bản đồ lãnh thổ).
 * Màn cảm ứng vẫn dùng cuộn sẵn có của trình duyệt. Mọi bộ nghe gắn trên chính khung nên khung bị bỏ thì chúng mất theo.
 */
export function dragScroll(el: HTMLElement): void {
  let from: { id: number; x: number; y: number; left: number; top: number; moved: boolean } | null = null;

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    from = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false };
  });

  el.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id) return;
    // Nút chuột đã thả ở ngoài khung trước khi kịp giữ con trỏ.
    if (!(e.buttons & 1)) return end();
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (!from.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      from.moved = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
    }
    el.scrollLeft = from.left - dx;
    el.scrollTop = from.top - dy;
  });

  const end = () => {
    if (from?.moved) {
      // Thả tay sau khi kéo thì không tính là bấm vào thứ nằm dưới con trỏ.
      const swallow = (e: Event) => (e.stopPropagation(), e.preventDefault());
      el.addEventListener('click', swallow, true);
      setTimeout(() => {
        el.removeEventListener('click', swallow, true);
        el.classList.remove('dragging');
      }, 0);
    }
    from = null;
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
