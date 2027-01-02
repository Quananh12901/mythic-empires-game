/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { COURTS, courtIds, homeCourt } from '../src/config/courts';
import { HERO_LIGHT, heroPortrait, lightCss } from '../src/config/heroArt';
import { HEROES, type HeroId } from '../src/config/heroes';
import { allWukongFrames, wukongPose } from '../src/heroes/wukongArt';
import { pickSheetHeroFrame } from '../src/battle/HeroSheetRig';
import { WUKONG_TUNING } from '../src/config/wukong';
import { flies, hover, stride } from '../src/battle/heroMotion';

describe('Hình ảnh tướng', () => {
  const ids = Object.keys(HEROES) as HeroId[];

  it('Ngộ Không không lẫn hình phân thân, gậy lớn hoặc khung lộn đầu vào thân chính', () => {
    const at = WUKONG_TUNING.dainao.hitAt;
    for (const frame of allWukongFrames()) {
      for (const ms of [at - 1, at, at + 500]) {
        for (let tier = 1; tier <= 5; tier++) {
          const pose = wukongPose(frame, tier, ms);
          expect(pose).toMatchObject({ key: `wukong-t${tier}`, ox: 144 / 320, oy: 275 / 320 });
          expect(pose.index).toBeGreaterThanOrEqual(0);
          expect(pose.index).toBeLessThan(12);
        }
      }
    }
    expect(wukongPose('ultimate2', 5, at - 1).index).not.toBe(wukongPose('ultimate2', 5, at).index);
  });

  it('Megumi giữ nguyên trang phục và điểm đặt chân từ lúc chạy đến khi tung chiêu', () => {
    for (let tier = 1; tier <= 5; tier++) {
      const idle = pickSheetHeroFrame('megumi', tier, 'idle', 0);
      for (const anim of ['run', 'basic', 'skill1', 'skill2', 'skill3'] as const) {
        for (const ms of [0, 130, 280, 450, 600]) {
          const frame = pickSheetHeroFrame('megumi', tier, anim, ms);
          expect(frame.texKey).toEqual(idle.texKey);
          expect(frame.meta).toEqual(idle.meta);
          expect(frame.frame).toBeGreaterThanOrEqual(0);
          expect(frame.frame).toBeLessThan(12);
        }
      }
    }
  });

  it('chân dung khi Long Hóa của Kael có tệp riêng', () => {
    expect(heroPortrait('kael', true)).not.toEqual(heroPortrait('kael'));
    expect(existsSync('public/' + heroPortrait('kael', true))).toBe(true);
  });

  it('mỗi sân có tranh chính, ảnh xem trước và mã riêng cho bộ nhớ hình ảnh', () => {
    expect(new Set(courtIds.map(id => COURTS[id].key)).size).toBe(courtIds.length);
    expect(new Set(ids.map(homeCourt))).toEqual(new Set(['dragon', 'phoenix', 'lotus']));
    expect(courtIds).toHaveLength(11);
    for (const court of Object.values(COURTS)) {
      for (const suffix of ['', '-small']) {
        expect(existsSync('public/assets/backgrounds/' + court.art + suffix + '.webp')).toBe(true);
      }
    }
    expect(existsSync('public/assets/backgrounds/valley-gate.webp')).toBe(true);
  });

  it('mỗi tướng có tệp chân dung và màu chiêu riêng', () => {
    expect(new Set(ids.map(lightCss)).size).toBe(ids.length);
    for (const id of ids) {
      expect(existsSync('public/' + heroPortrait(id)), id).toBe(true);
      expect(parseInt(lightCss(id).slice(1), 16)).toBe(HERO_LIGHT[id].edge);
    }
  });

  it('tướng thu thế về đúng điểm neo, kể cả khi thời gian vượt khung cuối', () => {
    for (const id of ids) {
      for (const pose of ['basic', 'staff', 'skill2', 'skill3']) {
        for (const t of [0, 550, 715]) {
          const step = stride(id, pose, t, 550);
          expect(step.advance).toBeCloseTo(0);
          expect(step.rise).toBeCloseTo(0);
        }
      }
    }
  });

  it('tướng áo dài và La Hầu rời mặt đất lúc di chuyển rồi đáp xuống khi đứng lại, tướng khác chạy bộ', () => {
    for (const id of ids) {
      expect(hover(id, 'run', false) > 0.04, id).toBe(flies(id));
      expect(hover(id, 'idle', false), id).toBe(0);
      expect(hover(id, 'basic', false), id).toBe(0);
    }
    expect(ids.filter(flies).sort()).toEqual(['giacatluong', 'hangnga', 'nhatthuc']);
  });

  it('lấy đà rồi vung kích, không vượt quá 11% chiều cao tướng', () => {
    expect(stride('lubu', 'basic', 115, 540).advance).toBeLessThan(0);
    expect(stride('lubu', 'basic', 310, 540).advance).toBeGreaterThan(0.09);
    for (const id of ids) {
      for (const pose of ['idle', 'run', 'basic', 'skill2']) {
        for (let ms = 0; ms <= 720; ms += 30) {
          const step = stride(id, pose, ms, 720, 0.5);
          expect(Math.abs(step.advance)).toBeLessThan(0.11);
          expect(Math.abs(step.rise)).toBeLessThan(0.05);
        }
      }
    }
  });
});
