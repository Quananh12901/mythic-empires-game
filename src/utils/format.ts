const nf = new Intl.NumberFormat('vi-VN');

export function formatNumber(n: number): string {
  return nf.format(Math.floor(n));
}

/** Rút gọn số lớn: 12.500 -> 12,5K. */
export function formatCompact(n: number): string {
  if (n < 100_000) return formatNumber(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 1_000_000 ? 0 : 1)}K`;
  return `${(n / 1_000_000).toFixed(1).replace('.', ',')}M`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  if (s === 0) return 'Ngay lập tức';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} giờ`);
  if (m) parts.push(`${m} phút`);
  if (sec && !h) parts.push(`${sec} giây`);
  return parts.join(' ');
}
