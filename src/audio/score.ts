/**
 * Bản nhạc nền viết bằng chữ, không dùng tệp âm thanh. Thang ngũ cung cho hợp không khí thần thoại phương Đông.
 * Mỗi ô nhịp cách nhau bằng dấu |, trong ô là các nốt chia đều; "." là lặng, "-" là ngân tiếp nốt trước.
 * File này thuần dữ liệu để kiểm thử được; phần phát tiếng nằm ở Music.ts.
 */
export type Instrument = 'pluck' | 'flute' | 'pad' | 'bass' | 'brass' | 'taiko' | 'tick';
export type MusicId = 'village' | 'battle' | 'boss';

export interface Part {
  inst: Instrument;
  gain: number;
  bars: string;
}

export interface Score {
  /** Nhịp mỗi phút, mỗi ô nhịp 4 phách. */
  bpm: number;
  parts: Part[];
}

export interface NoteEvent {
  /** Vị trí và độ dài tính bằng phách. */
  beat: number;
  len: number;
  freq: number;
  inst: Instrument;
  gain: number;
}

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Tần số của nốt dạng "D4", "Bb3", "F#5". Nốt trống "x" trả về 0. */
export function noteFreq(n: string): number {
  if (n === 'x' || n === 'X') return 0;
  const m = /^([A-G])([#b]?)(\d)$/.exec(n);
  if (!m) throw new Error(`Nốt không hợp lệ: ${n}`);
  const midi = 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

export function barCount(p: Part): number {
  return p.bars.split('|').length;
}

/** Số phách của cả bài (phần dài nhất; phần ngắn hơn lặp lại cho đủ). */
export function scoreBeats(s: Score): number {
  return Math.max(...s.parts.map(barCount)) * 4;
}

/** Đổi bản nhạc thành danh sách nốt theo thứ tự thời gian. "X" hoa là tiếng trống mạnh. */
export function compile(s: Score): NoteEvent[] {
  const total = scoreBeats(s) / 4;
  const out: NoteEvent[] = [];
  for (const p of s.parts) {
    const bars = p.bars.split('|').map((b) => b.trim().split(/\s+/));
    let last: NoteEvent | null = null;
    for (let i = 0; i < total; i++) {
      const cells = bars[i % bars.length];
      const step = 4 / cells.length;
      cells.forEach((c, k) => {
        if (c === '.') last = null;
        else if (c === '-') {
          if (last) last.len += step;
        } else {
          // Hợp âm viết liền bằng dấu +
          for (const n of c.split('+')) {
            last = { beat: i * 4 + k * step, len: step, freq: noteFreq(n), inst: p.inst, gain: p.gain * (n === 'X' ? 1.5 : 1) };
            out.push(last);
          }
        }
      });
    }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

export const SCORES: Record<MusicId, Score> = {
  // Làng: chậm, sáng, đàn gảy và sáo thay nhau.
  village: {
    bpm: 76,
    parts: [
      {
        inst: 'pluck',
        gain: 0.34,
        bars:
          'G4 . B4 D5 . B4 A4 . | G4 . E4 G4 - . D4 . | E4 . G4 A4 . B4 D5 . | A4 - - . . D4 E4 . |' +
          'G4 . B4 D5 . E5 D5 . | B4 . A4 G4 - . E4 . | A4 . B4 A4 . G4 E4 . | G4 - - . . . . . |' +
          'E5 . D5 B4 . D5 E5 . | G5 . E5 D5 - . B4 . | A4 . B4 D5 . B4 A4 . | E4 - - . . G4 A4 . |' +
          'B4 . D5 E5 . D5 B4 . | A4 . G4 E4 - . D4 . | E4 . G4 A4 . B4 A4 . | G4 - - . . . . .',
      },
      {
        inst: 'flute',
        gain: 0.13,
        bars:
          '. | . | . | . | . | . | . | . . D5 E5 |' +
          'G5 - - E5 | D5 - - - | B4 - D5 - | E5 - - . | G5 - E5 D5 | B4 - A4 - | G4 - A4 B4 | G4 - - .',
      },
      { inst: 'pad', gain: 0.07, bars: 'G3+B3+D4 | E3+G3+B3 | C3+E3+G3 | D3+A3+D4 | G3+B3+D4 | E3+G3+B3 | C3+E3+A3 | G3+B3+D4' },
      { inst: 'bass', gain: 0.2, bars: 'G2 - D3 - | E2 - B2 - | C2 - G2 - | D2 - A2 - | G2 - D3 - | E2 - B2 - | C2 - D2 - | G2 - - .' },
    ],
  },
  // Trận thường: trống dồn, bè trầm chạy liên tục.
  battle: {
    bpm: 132,
    parts: [
      { inst: 'taiko', gain: 0.5, bars: 'X . x . x . X x | X . x . x x X . | X . x . x . X x | X . X . x x x x' },
      { inst: 'tick', gain: 0.1, bars: '. x . x . x . x | . x . x . x x x' },
      { inst: 'bass', gain: 0.26, bars: 'D2 D2 D3 D2 A2 D2 C3 D2 | D2 D2 D3 D2 A2 D2 C3 D2 | F2 F2 F3 F2 C3 F2 A2 F2 | G2 G2 G3 G2 A2 A2 C3 A2' },
      {
        inst: 'pluck',
        gain: 0.24,
        bars:
          'D5 . D5 C5 A4 . C5 . | D5 . F5 . D5 C5 A4 . | C5 . C5 A4 G4 . A4 . | G4 . A4 C5 A4 - . . |' +
          'D5 . D5 F5 G5 . F5 . | A5 . G5 F5 D5 . C5 . | F5 . D5 C5 A4 . C5 . | D5 - C5 A4 D5 - . .',
      },
      { inst: 'brass', gain: 0.1, bars: '. | . | . | . | D4+A4 - - . | D4+A4 - - . | F4+C5 - - . | G4+D5 - A4+E5 -' },
    ],
  },
  // Boss: trầm, nặng, kèn gằn từng tiếng.
  boss: {
    bpm: 146,
    parts: [
      { inst: 'taiko', gain: 0.6, bars: 'X x . X . x X x | X x . X . X X X' },
      { inst: 'tick', gain: 0.11, bars: 'x x x x x x x x' },
      { inst: 'bass', gain: 0.3, bars: 'D2 D2 D2 Eb2 D2 D2 A2 Ab2 | D2 D2 D2 Eb2 D2 F2 Eb2 D2 | Bb1 Bb1 Bb1 D2 Bb1 Bb1 F2 D2 | A1 A1 A1 C2 A1 C2 Eb2 C2' },
      { inst: 'brass', gain: 0.15, bars: 'D4+A4 - . D4+A4 F4 - Eb4 . | D4+A4 - - - . . . . | Bb3+F4 - . Bb3+F4 D4 - F4 . | A3+Eb4 - - - C4 - Eb4 -' },
      {
        inst: 'pluck',
        gain: 0.2,
        bars:
          '. | . | . | . | D5 Eb5 D5 A4 D5 Eb5 F5 Eb5 | D5 . A4 . Ab4 . A4 . | F5 D5 Bb4 D5 F5 G5 F5 D5 | Eb5 . C5 . A4 C5 Eb5 C5',
      },
    ],
  },
};
