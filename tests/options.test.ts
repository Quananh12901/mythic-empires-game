import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BATTLE_HIDES, VILLAGE_HIDES } from '../src/config/hideOptions';
import { chosenSharpness } from '../src/systems/sharpness';

const KEY = 'mythicEmpires.fightSettings';
const disk = new Map<string, string>();

/** Mở game lại từ đầu với đúng những gì đang nằm trong bộ nhớ trình duyệt. */
async function reopen() {
  vi.resetModules();
  return import('../src/battle/fightSettings');
}

beforeEach(() => {
  disk.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) });
});

describe('Cài đặt chung', () => {
  it('người chơi cũ mở game vẫn thấy như trước: không ẩn gì, độ nét tự động', async () => {
    disk.set(KEY, JSON.stringify({ sound: false, speed: 3, hideDamage: true }));
    const m = await reopen();
    const s = m.fightSettings();
    expect(s).toMatchObject({ sound: false, speed: 3, sharpness: 'auto', shake: true, reducedFx: false });
    expect(m.HIDE_KEYS.filter((k) => s[k])).toEqual(['hideDamage']);
  });

  it('nhớ lựa chọn sau khi mở lại, bỏ qua giá trị hỏng', async () => {
    let m = await reopen();
    m.setFightSetting('hideStats', true);
    m.setFightSetting('sharpness', 'low');
    m = await reopen();
    expect(m.fightSettings()).toMatchObject({ hideStats: true, sharpness: 'low', hideBars: false });
    disk.set(KEY, JSON.stringify({ sharpness: 'sieu-net', hideBars: 'co' }));
    m = await reopen();
    expect(m.fightSettings()).toMatchObject({ sharpness: 'auto', hideBars: false });
  });

  it('Về mặc định chỉ trả lại phần nhìn, giữ âm thanh, tốc độ và tự động', async () => {
    const m = await reopen();
    for (const k of m.HIDE_KEYS) m.setFightSetting(k, true);
    m.setFightSetting('sharpness', 'medium');
    m.setFightSetting('shake', false);
    m.setFightSetting('speed', 2);
    m.setFightSetting('sfxVolume', 0.3);
    m.setFightSetting('autoSub', false);
    m.resetDisplay();
    const s = m.fightSettings();
    expect(m.HIDE_KEYS.some((k) => s[k])).toBe(false);
    expect(s).toMatchObject({ sharpness: 'auto', shake: true, speed: 2, sfxVolume: 0.3, autoSub: false });
  });

  it('thôi nghe thì không còn được báo', async () => {
    const m = await reopen();
    const heard = vi.fn();
    const off = m.onFightSettingChange(heard);
    m.setFightSetting('hideBars', true);
    off();
    m.setFightSetting('hideBars', false);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('chữ bay nào thuộc công tắc nào', async () => {
    const { hiddenBy } = await reopen();
    expect(hiddenBy('normal', '1.250')).toBe('hideDamage');
    expect(hiddenBy('enemy', '-80')).toBe('hideDamage');
    expect(hiddenBy('heal', '+300')).toBe('hideHeal');
    expect(hiddenBy('shield', '-120')).toBe('hideHeal');
    expect(hiddenBy('shield', 'Khiên 900')).toBe('hideHeal');
    expect(hiddenBy('shield', 'Né')).toBe('hideCallouts');
    expect(hiddenBy('shield', 'Thích nghi 45%')).toBe('hideCallouts');
  });

  it('mỗi mục ẩn có đúng một công tắc trong bảng và có chỗ dùng thật', async () => {
    const { HIDE_KEYS } = await reopen();
    expect([...BATTLE_HIDES, ...VILLAGE_HIDES].map((o) => o.key).sort()).toEqual([...HIDE_KEYS].sort());
    const fsName = 'node:fs';
    const { readFileSync } = (await import(/* @vite-ignore */ fsName)) as { readFileSync: (p: URL, enc: string) => string };
    const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
    const css = read('styles/options.css');
    const drawn = ['battle/fightSettings.ts', 'battle/ArmyRenderer.ts', 'scenes/AssaultScene.ts', 'world/VillageLife.ts'].map(read).join('\n');
    const canvas = new Set(['hideDamage', 'hideHeal', 'hideBars', 'hideMarks', 'hideLife']);
    for (const k of HIDE_KEYS) {
      if (canvas.has(k)) expect(drawn.split(k).length, k).toBeGreaterThan(3);
      else expect(css, k).toContain(`.${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)} `);
    }
    const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(plain.split('{').length).toBe(plain.split('}').length);
  });
});

describe('Độ nét tự chọn', () => {
  it('tự động thì để máy lo, các mức khác giảm dần và không vượt độ nét gốc', () => {
    for (const base of [1, 1.25, 1.5, 2]) {
      expect(chosenSharpness('auto', base)).toBeNull();
      const [high, medium, low] = (['high', 'medium', 'low'] as const).map((m) => chosenSharpness(m, base)!);
      expect(high).toBe(base);
      expect(medium).toBeLessThan(high);
      expect(low).toBeLessThan(medium);
      expect(low).toBeGreaterThanOrEqual(0.6);
    }
  });

  it('màn hình phóng nhỏ trang (dưới 1) không bị tăng độ nét', () => {
    expect(chosenSharpness('low', 0.5)).toBeLessThanOrEqual(0.5);
    expect(chosenSharpness('medium', 0.5)).toBeLessThanOrEqual(0.5);
  });
});
