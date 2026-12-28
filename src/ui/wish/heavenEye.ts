/** Con mắt dựng của Dương Tiễn, mở ra trên rương ngay trước khi thẻ Thần thoại hiện. */
const CX = 100;
const CY = 170;

/** Khe mắt dựng đứng: hai cung gặp nhau ở hai đầu nhọn. */
function lens(rx: number, ry: number): string {
  const at = (x: number, y: number) => `${(CX + x * rx).toFixed(1)} ${(CY + y * ry).toFixed(1)}`;
  return `M${at(0, -1)}C${at(0.36, -0.66)} ${at(1, -0.42)} ${at(1, 0)}C${at(1, 0.42)} ${at(0.36, 0.66)} ${at(0, 1)}C${at(-0.36, 0.66)} ${at(-1, 0.42)} ${at(-1, 0)}C${at(-1, -0.42)} ${at(-0.36, -0.66)} ${at(0, -1)}Z`;
}

/** `n` tia ngắn toả quanh tâm, từ bán kính `a` tới `b`. */
function ticks(n: number, a: number, b: number): string {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const p = (r: number) => `${(CX + Math.cos(t) * r).toFixed(1)} ${(CY + Math.sin(t) * r).toFixed(1)}`;
    return `M${p(a)}L${p(b)}`;
  }).join('');
}

export const HEAVEN_EYE = `<i></i><svg viewBox="0 0 200 340" aria-hidden="true">
<defs>
<radialGradient id="rv-ball" cx="50%" cy="50%" r="60%"><stop offset="0.2" stop-color="#f4f1ff"/><stop offset="0.5" stop-color="#8f82c4"/><stop offset="1" stop-color="#0d0a1c"/></radialGradient>
<radialGradient id="rv-iris"><stop offset="0" stop-color="#fff"/><stop offset="0.45" stop-color="#c9b8ff"/><stop offset="0.82" stop-color="#4a3d86"/><stop offset="1" stop-color="#06050c"/></radialGradient>
</defs>
<path d="${lens(92, 168)}" fill="#06050c" stroke="#fff" stroke-width="3"/>
<path d="${lens(76, 146)}" fill="url(#rv-ball)" stroke="#c9b8ff" stroke-width="1.500"/>
<circle cx="${CX}" cy="${CY}" r="62" fill="url(#rv-iris)" stroke="#06050c" stroke-width="5"/>
<path d="${ticks(40, 34, 55)}" stroke="#fff" stroke-opacity="0.6" stroke-width="1.300"/>
<circle cx="${CX}" cy="${CY}" r="46" fill="none" stroke="#06050c" stroke-opacity="0.55" stroke-width="1.500"/>
<path class="rv-pupil" d="${lens(15, 56)}" fill="#06050c" stroke="#fff" stroke-width="1.500"/>
</svg>`;
