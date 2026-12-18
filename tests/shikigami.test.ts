import { describe, expect, it } from 'vitest';
import { MEGUMI_TUNING, SHIKIGAMI } from '../src/config/megumi';
import {
  activeIds,
  adaptReduction,
  applyAdapt,
  canSummonShiki,
  createRoster,
  mahoragaRegen,
  recallShiki,
  shikiDied,
  slotStatus,
  storedHpFrac,
  summonShiki,
  totalityMult,
  type AdaptState,
} from '../src/systems/shikigami';

const all = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true };
const full = () => 1;

describe('thức thần Megumi', () => {
  it('chỉ gọi được thức thần đã thu phục', () => {
    const r = createRoster({ divineDogs: true }, 1);
    expect(canSummonShiki(r, 'divineDogs', 0).ok).toBe(true);
    expect(canSummonShiki(r, 'nue', 0)).toEqual({ ok: false, reason: 'Chưa thu phục' });
  });

  it('bậc 1–3 có 2 ô, bậc 4–5 có 3 ô', () => {
    expect(createRoster(all, 3).maxActive).toBe(2);
    expect(createRoster(all, 4).maxActive).toBe(3);
  });

  it('gọi con thứ ba khi đã đầy 2 ô thì con ra sân sớm nhất bị thu về và giữ máu', () => {
    const r = createRoster(all, 1);
    summonShiki(r, 'divineDogs', 0, full);
    summonShiki(r, 'toad', 100, full);
    const res = summonShiki(r, 'nue', 200, (id) => (id === 'divineDogs' ? 0.4 : 1));
    expect(res?.recalled).toBe('divineDogs');
    expect(activeIds(r)).toEqual(['toad', 'nue']);
    expect(r.slots.divineDogs.status).toBe('stored');
    expect(r.slots.divineDogs.storedHpFrac).toBeCloseTo(0.4);
  });

  it('thức thần thu về hồi máu dần theo thời gian và bị khoá gọi lại một lúc ngắn', () => {
    const r = createRoster(all, 1);
    summonShiki(r, 'divineDogs', 0, full);
    recallShiki(r, 'divineDogs', 1000, 0.3);
    expect(canSummonShiki(r, 'divineDogs', 1000 + MEGUMI_TUNING.recallLockMs - 1).ok).toBe(false);
    const after5s = storedHpFrac(r.slots.divineDogs, 6000);
    expect(after5s).toBeCloseTo(0.3 + 5 * MEGUMI_TUNING.storedRegenPerSec);
    const res = summonShiki(r, 'divineDogs', 6000, full);
    expect(res?.hpFrac).toBeCloseTo(after5s);
    expect(storedHpFrac({ ...r.slots.divineDogs, status: 'stored', storedHpFrac: 0.9, storedAt: 0 }, 60_000)).toBe(1);
  });

  it('không có hạn giờ: hồi chiêu chỉ bắt đầu khi thức thần chết', () => {
    const r = createRoster(all, 1);
    summonShiki(r, 'divineDogs', 0, full);
    expect(slotStatus(r, 'divineDogs', 10 * 60_000)).toBe('active');
    shikiDied(r, 'divineDogs', 50_000);
    const cd = SHIKIGAMI.divineDogs.cooldownMs;
    expect(canSummonShiki(r, 'divineDogs', 50_000 + cd - 1).ok).toBe(false);
    expect(slotStatus(r, 'divineDogs', 50_000 + cd)).toBe('ready');
    expect(summonShiki(r, 'divineDogs', 50_000 + cd, full)?.hpFrac).toBe(1);
  });

  it('Kế Thừa: mỗi thức thần chết cộng một tầng +15% công và máu, có trần', () => {
    const r = createRoster(all, 5);
    summonShiki(r, 'divineDogs', 0, full);
    summonShiki(r, 'toad', 0, full);
    expect(shikiDied(r, 'divineDogs', 10)).toBe(1);
    expect(totalityMult(r.totality)).toEqual({ atk: 1.15, hp: 1.15 });
    // Chết lần nữa khi không còn trên sân thì không cộng.
    expect(shikiDied(r, 'divineDogs', 20)).toBe(1);
    expect(totalityMult(99).atk).toBeCloseTo(1 + 0.15 * MEGUMI_TUNING.totality.maxStacks);
  });
});

describe('Thích Nghi của Mahoraga', () => {
  it('đòn đầu của một chiêu gây đủ sát thương, mỗi lần trúng sau giảm thêm 10%, tối đa 95%', () => {
    const s: AdaptState = new Map();
    expect(applyAdapt(s, 'dogs:basic', 1000).damage).toBe(1000);
    expect(applyAdapt(s, 'dogs:basic', 1000).damage).toBe(900);
    for (let i = 0; i < 20; i++) applyAdapt(s, 'dogs:basic', 1000);
    expect(applyAdapt(s, 'dogs:basic', 1000).damage).toBe(50);
    expect(adaptReduction(100)).toBe(0.95);
  });

  it('chiêu khác chưa bị thích nghi vẫn gây đủ sát thương', () => {
    const s: AdaptState = new Map();
    for (let i = 0; i < 10; i++) applyAdapt(s, 'dogs:basic', 500);
    expect(applyAdapt(s, 'nue:chain', 500).damage).toBe(500);
  });

  it('bánh xe xoay khi mức giảm vượt mốc 25%, 50%, 75%, 95%', () => {
    const s: AdaptState = new Map();
    const notches: number[] = [];
    for (let i = 0; i < 12; i++) {
      const h = applyAdapt(s, 'k', 100);
      if (h.notch !== null) notches.push(h.notch);
    }
    expect(notches).toEqual([0.25, 0.5, 0.75, 0.95]);
  });

  it('hồi 200 máu mỗi giây', () => {
    expect(mahoragaRegen(1000)).toBe(200);
    expect(mahoragaRegen(10)).toBeCloseTo(2);
  });
});

describe('bản lưu thức thần', () => {
  it('tài khoản mới và bản lưu cũ chỉ có Ngọc Khuyển', async () => {
    const { createDefaultSave, migrateV1, sanitizeV2 } = await import('../src/systems/SaveManager');
    expect(createDefaultSave(0).heroes.shikigami).toEqual({ divineDogs: true });
    const old = createDefaultSave(0) as unknown as { heroes: Record<string, unknown> };
    delete old.heroes.shikigami;
    expect(sanitizeV2(old, 0)!.heroes.shikigami).toEqual({ divineDogs: true });
    expect(migrateV1({ r: [100, 50, 50, 5], b: [] }, 0)!.heroes.shikigami).toEqual({ divineDogs: true });
  });

  it('giữ thức thần đã thu phục, bỏ mã lạ và giá trị không phải true', async () => {
    const { createDefaultSave, sanitizeV2 } = await import('../src/systems/SaveManager');
    const s = createDefaultSave(0);
    s.heroes.shikigami = { divineDogs: false, nue: true, mahoraga: 'yes', godzilla: true } as unknown as Record<string, boolean>;
    expect(sanitizeV2(JSON.parse(JSON.stringify(s)), 0)!.heroes.shikigami).toEqual({ divineDogs: true, nue: true });
  });

  it('Megumi không có sẵn ở phe nào; bản lưu lỡ có mà chưa quay ra ở Giếng Ước thì bị bỏ, quay ra rồi thì giữ', async () => {
    const { createDefaultSave, sanitizeHeroes } = await import('../src/systems/SaveManager');
    for (const civ of ['hoaquason', 'longtoc', 'tamquoc', 'nguyettoc', 'hoangco'] as const) {
      expect(createDefaultSave(0, civ).heroes.roster.megumi).toBeUndefined();
    }
    const raw = { roster: { wukong: { level: 3, xp: 0 }, megumi: { level: 5, xp: 10 } }, team: ['megumi', 'wukong'] };
    expect(sanitizeHeroes(raw, 'hoaquason').roster.megumi).toBeUndefined();
    expect(sanitizeHeroes(raw, null).roster.megumi).toBeUndefined();
    const kept = sanitizeHeroes(raw, 'hoaquason', ['megumi']);
    expect(kept.roster.megumi).toEqual({ level: 5, xp: 10 });
    expect(kept.team[0]).toBe('megumi');
  });

});
