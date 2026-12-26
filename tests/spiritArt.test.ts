/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { oneLook } from '../src/config/heroArt';
import { HEROES, heroTierEnd, heroTierOf } from '../src/config/heroes';
import { FOREST_UNITS } from '../src/config/forest';
import { isBossId } from '../src/config/bosses';
import { SHIKIGAMI, SHIKIGAMI_IDS } from '../src/config/megumi';
import { MAHORAGA_FLURRY, MAHORAGA_FLURRY_MS } from '../src/battle/mahoragaFlurry';
import { lightGuardian } from '../src/battle/guardianLight';
import { guardianPose } from '../src/battle/spiritPose';
import { pickSheetHeroFrame } from '../src/battle/HeroSheetRig';

function dimensions(path: string) {
  const bytes = readFileSync('public/' + path);
  expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
  if (bytes.toString('ascii', 12, 16) === 'VP8X') return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
  return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
}

describe('Đồ họa Thử chiêu', () => {
  it('7 tướng năm bậc có 5 chân dung, 5 tướng một bộ hình có 1, mốc cấp đúng', () => {
    const pictures = new Set<string>();
    for (const hero of Object.values(HEROES)) {
      expect(new Set([1, 2, 3, 4, 5].map(hero.portrait)).size, hero.id).toBe(oneLook(hero.id) ? 1 : 5);
      expect(hero.tierNames).toHaveLength(5);
      for (const t of [1, 2, 3, 4, 5]) {
        expect(heroTierOf(heroTierEnd(t, hero), hero)).toBe(t);
        const face = hero.portrait(t);
        pictures.add(face);
        expect(dimensions(face)[0]).toBeGreaterThan(250);
      }
    }
    expect(pictures.size).toBe(7 * 5 + 5);
  });
  it('các tư thế đều thuộc tấm hiện tại, kể cả lúc Diệp Phàm hóa Thánh Thể', () => {
    for (const id of ['diepham', 'megumi'] as const) {
      const keys = new Set<string>();
      for (let tier = 1; tier <= (id === 'diepham' ? 6 : 5); tier++) {
        const last = id === 'megumi' && tier === 5;
        const name = last ? 'shadow' : 'units/' + id + '-' + tier;
        expect(dimensions('assets/hero-art/' + name + '.webp')).toEqual([1200, last ? 900 : 600]);
        const opts = { saint: tier === 6 };
        const base = pickSheetHeroFrame(id, tier, 'idle', 0, 900, opts);
        keys.add(base.texKey);
        for (const anim of ['run','basic','skill1','skill2','skill3','saint1','saint2','saint3'] as const) {
          for (const elapsed of [0, 130, 350, 680, 1000]) {
            const f = pickSheetHeroFrame(id, tier, anim, elapsed, 900, opts);
            expect(f.texKey).toBe(base.texKey);
            expect(f.frame).toBeGreaterThanOrEqual(0);
            expect(f.frame).toBeLessThan(last ? 12 : 8);
          }
        }
      }
      expect(keys.size).toBe(id === 'megumi' ? 5 : 6);
    }
  });
  it('đúng khổ của quái, sáu thức thần và ảnh nút', () => {
    for (const def of Object.values(FOREST_UNITS)) {
      const size = isBossId(def.id) ? 300 : 256;
      expect(dimensions(def.sheets.base.path + '.webp'), def.id).toEqual([size * 4, size * 2]);
    }
    for (const id of SHIKIGAMI_IDS) {
      const art = SHIKIGAMI[id].art;
      if (id === 'mahoraga') {
        for (const sheet of ['base', 'extra', 'combo', 'skills']) {
          expect(dimensions('assets/heroes/megumi/shiki/mahoraga_' + sheet + '.webp')).toEqual([1200, 900]);
        }
      } else expect(dimensions('assets/hero-art/units/' + art + '.webp')).toEqual([1200, 600]);
      expect(dimensions('assets/hero-art/spirits/' + art + '.webp')).toEqual([240, 240]);
    }
  });
  it('Mahoraga đổi đúng tay tại mốc chạm của TỪNG cú đấm, rồi thu thế', () => {
    const single = { start: 0, end: SHIKIGAMI.mahoraga.attackMs, kind: 'shikiPunch' };
    const chain = { start: 0, end: MAHORAGA_FLURRY_MS, kind: 'shikiFlurry' };
    for (const [hand, frame] of [['R', 2], ['L', 6]] as const) {
      expect(guardianPose({ ...single, hand }, SHIKIGAMI.mahoraga.hitAt, false, 0, -1000, -1)).toMatchObject({ sheet: 'combo', frame });
    }
    for (const hit of MAHORAGA_FLURRY) {
      expect(guardianPose(chain, hit.at, false, 0, -1000, -1)).toMatchObject({ sheet: 'combo', frame: hit.hand === 'R' ? 2 : 6 });
    }
    expect(guardianPose(chain, chain.end - 1, false, 0, -1000, -1)).toMatchObject({ sheet: 'combo', frame: 11 });
    expect(guardianPose(chain, chain.end, false, 0, -1000, -1).sheet).toBe('base');
  });
  it('ánh sáng không đổi đường viền, vị trí hay độ trong suốt của Mahoraga', () => {
    const rgba = new Uint8ClampedArray([0,0,0,0, 70,70,70,235, 216,216,216,255, 255,195,60,220]);
    lightGuardian(rgba, 2, 2);
    expect(Array.from(rgba.filter((_, i) => i % 4 === 3))).toEqual([0,235,255,220]);
    expect(rgba[4]).toBeLessThan(rgba[6]);
    expect(rgba[12]).toBeGreaterThan(rgba[14]);
    for (const [kind, ms, frame] of [['mahoRush', 460, 2], ['mahoSlam', 560, 6], ['mahoJudge', 720, 9]] as const) {
      const p = guardianPose({ kind, start: 0, end: 1250 }, ms, false, 0, -1000, -1);
      expect(p).toMatchObject({ sheet: 'skills', frame });
      expect(p.wheel).toHaveLength(2);
    }
  });
});
