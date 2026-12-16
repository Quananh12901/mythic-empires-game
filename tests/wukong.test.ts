import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleEvent, type EnemySpec } from '../src/battle/BattleSim';
import { HEROES, hasSkill, heroTierOf } from '../src/config/heroes';
import { animDuration, stepStart, WUKONG_ANIMS, WUKONG_TUNING } from '../src/config/wukong';
import wukongFrames from '../src/config/wukongFrames.json';
import {
  allWukongFrames,
  cloudFlight,
  cloudFrameAt,
  cloudPlan,
  frameAt,
  WUKONG_ART_TIERS,
  wukongArtTier,
  wukongFrameMeta,
  wukongTexKey,
  wukongVillageFrames,
} from '../src/heroes/wukongArt';
import { createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';

const DUMMY: EnemySpec[] = [{ name: 'Hình nhân', look: 'shadow', hpMult: 100_000, atkMult: 0, x: 470, y: 450 }];
const FAR: EnemySpec[] = [{ name: 'Hình nhân', look: 'shadow', hpMult: 100_000, atkMult: 0, x: 900, y: 450 }];

function wk(level: number, extra: Partial<ConstructorParameters<typeof BattleSim>[0]> = {}) {
  return new BattleSim({ heroId: 'wukong', level, drop: { x: 380, y: 450 }, enemies: DUMMY, seed: 5, ...extra });
}

type Hit = Extract<BattleEvent, { type: 'hit' }>;
const hits = (log: BattleEvent[], kind?: string) => log.filter((e): e is Hit => e.type === 'hit' && (!kind || e.kind === kind));

describe('khung hình Ngộ Không', () => {
  it('đủ 5 bậc, mỗi bậc 24 khung, điểm neo nằm trong ảnh', () => {
    expect(WUKONG_ART_TIERS).toEqual([1, 2, 3, 4, 5]);
    const list = allWukongFrames();
    expect(list).toHaveLength(24);
    for (const tier of WUKONG_ART_TIERS)
      for (const f of list) {
        const m = wukongFrameMeta(f, tier);
        expect(m.anchorX, `bậc ${tier} ${f}`).toBeGreaterThan(0);
        expect(m.anchorX).toBeLessThan(m.w);
        expect(m.anchorY, `bậc ${tier} ${f}`).toBeGreaterThan(m.h * 0.5);
      }
    const tiers = (wukongFrames as unknown as { tiers: Record<string, { source: string }> }).tiers;
    for (const t of WUKONG_ART_TIERS) expect(tiers[t].source).toMatch(new RegExp(`wukong_tier${t}[.](png|webp)$`));
  });

  it('mỗi bậc một bộ tranh riêng, cỡ nhân vật giữa các bậc gần nhau', () => {
    expect(wukongTexKey('idle0', 1)).toBe('wukong-t1-idle0');
    expect(wukongTexKey('idle0', 5)).toBe('wukong-t5-idle0');
    expect(wukongArtTier(4)).toBe(4);
    // chiều cao thân khi đứng chờ (từ đỉnh ảnh tới chân) không lệch quá 25% so với bậc III
    const ref = wukongFrameMeta('idle0', 3).anchorY;
    for (const t of WUKONG_ART_TIERS) {
      const h = wukongFrameMeta('idle0', t).anchorY;
      expect(h / ref, `bậc ${t}`).toBeGreaterThan(0.75);
      expect(h / ref, `bậc ${t}`).toBeLessThan(1.25);
    }
  });

  it('cùng một hàng dùng chung cột neo, khung chạm đất đứng cùng mặt đất (không trượt, không nhảy)', () => {
    // Cột neo trong ô gốc = anchorX + góc trái ảnh cắt. Không đọc được góc cắt từ JSON, nên kiểm tra
    // gián tiếp: mọi khung đứng chờ có đáy ảnh cách điểm neo dưới 6 điểm ảnh (chỉ còn viền mờ dưới bàn chân).
    for (const t of WUKONG_ART_TIERS)
      for (let i = 0; i < 4; i++) {
        const m = wukongFrameMeta(`idle${i}`, t);
        expect(m.grounded).toBe(true);
        expect(m.h - m.anchorY, `bậc ${t} idle${i}`).toBeLessThan(6);
      }
  });

  it('mọi bước động tác trỏ tới khung có thật, nhịp khung riêng cho từng bước', () => {
    for (const a of Object.values(WUKONG_ANIMS)) {
      for (const s of a.steps) {
        expect(s.ms).toBeGreaterThan(40);
        expect(() => wukongFrameMeta(`${a.row}${s.frame}`)).not.toThrow();
      }
    }
    expect(new Set(WUKONG_ANIMS.idle.steps.map((s) => s.ms)).size).toBeGreaterThan(1);
  });

  it('frameAt: động tác lặp quay vòng, động tác một lần giữ khung cuối', () => {
    const run = WUKONG_ANIMS.run;
    expect(frameAt(run, 0).frame).toBe('run0');
    expect(frameAt(run, animDuration(run) + 1).frame).toBe('run0');
    const atk = WUKONG_ANIMS.attack;
    expect(frameAt(atk, stepStart(atk, 2)).frame).toBe('attack2');
    expect(frameAt(atk, 99999).frame).toBe('attack3');
  });

  it('Cân Đẩu Vân: cất cánh, ngồi mây bay, đáp; vị trí tăng đều không giật', () => {
    const plan = cloudPlan(500);
    expect(cloudFrameAt(plan, 10)).toBe('cloud0');
    expect(cloudFrameAt(plan, plan.takeoff + 10)).toBe('cloud3');
    expect(cloudFrameAt(plan, plan.total - 10)).toBe('cloud2');
    let prev = 0;
    for (let t = 0; t <= plan.total; t += 10) {
      const f = cloudFlight(plan, t);
      expect(f.u).toBeGreaterThanOrEqual(prev);
      expect(f.u - prev).toBeLessThan(0.06);
      prev = f.u;
    }
    expect(cloudFlight(plan, plan.total).lift).toBeCloseTo(0, 5);
  });

  it('làng chỉ tải khung đứng chờ và chạy', () => {
    expect(wukongVillageFrames().every((f) => f.startsWith('idle') || f.startsWith('run'))).toBe(true);
    expect(wukongVillageFrames()).toHaveLength(8);
  });
});

describe('dữ liệu Ngộ Không', () => {
  it('5 bậc đổi ở 21, 41, 61, 81, cấp tối đa 100, đủ 6 kỹ năng', () => {
    const d = HEROES.wukong;
    expect(d.tierNames).toEqual(['Thạch Hầu', 'Mỹ Hầu Vương', 'Tề Thiên Đại Thánh', 'Đại Thánh Náo Thiên Cung', 'Đấu Chiến Thắng Phật']);
    expect(d.maxLevel).toBe(100);
    expect([20, 21, 40, 41, 61, 81].map((l) => heroTierOf(l, d))).toEqual([1, 2, 2, 3, 4, 5]);
    expect(d.skills.map((s) => s.id)).toEqual(['thanhau', 'candau', 'hoanhan', 'bienhoa', 'phanthan', 'dainao']);
    expect(hasSkill('wukong', 99, 'dainao')).toBe(false);
    expect(hasSkill('wukong', 100, 'dainao')).toBe(true);
  });

  it('bản lưu cũ tự có Ngộ Không cấp 1, đội hình và Kael giữ nguyên', () => {
    const old = createDefaultSave(0) as unknown as { heroes: unknown };
    old.heroes = { roster: { kael: { level: 37, xp: 12 } }, team: ['kael', null, null, null, null] };
    const fixed = sanitizeV2(old, 0)!;
    expect(fixed.heroes.roster.kael).toEqual({ level: 37, xp: 12 });
    expect(fixed.heroes.roster.wukong).toEqual({ level: 1, xp: 0 });
    expect(fixed.heroes.team).toEqual(['kael', null, null, null, null]);
  });

  it('bản lưu đã có Ngộ Không giữ nguyên cấp và vị trí đội hình', () => {
    const raw = createDefaultSave(0) as unknown as { heroes: unknown };
    raw.heroes = { roster: { kael: { level: 5, xp: 0 }, wukong: { level: 64, xp: 3 } }, team: ['wukong', 'kael', null, null, null] };
    const fixed = sanitizeV2(raw, 0)!;
    expect(fixed.heroes.roster.wukong).toEqual({ level: 64, xp: 3 });
    expect(fixed.heroes.team.slice(0, 2)).toEqual(['wukong', 'kael']);
  });
});

describe('trận của Ngộ Không', () => {
  it('đánh thường bằng gậy, trúng đúng mốc khung chạm đích', () => {
    const sim = wk(1);
    sim.run(3000);
    const first = sim.log.find((e) => e.type === 'action' && e.action === 'staff')!;
    const hit = hits(sim.log, 'staff')[0];
    expect(hit.t - first.t).toBe(WUKONG_TUNING.basic.hitAt);
    expect(sim.hero.name).toBe('Tôn Ngộ Không');
  });

  it('cấp 1 chưa có Cân Đẩu Vân: chạy bộ tới đối thủ ở xa', () => {
    const sim = wk(1, { enemies: FAR });
    sim.run(4000);
    expect(sim.log.some((e) => e.type === 'action' && e.action === 'cloud')).toBe(false);
  });

  it('Cân Đẩu Vân: đối thủ ở xa thì bay tới, đáp xuống đánh một gậy', () => {
    const sim = wk(10, { enemies: FAR });
    sim.run(30);
    const a = sim.hero.action!;
    expect(a.kind).toBe('cloud');
    const total = a.end - a.start;
    sim.run(total + 200);
    expect(Math.abs(sim.hero.x - (900 - (sim.hero.range - 16)))).toBeLessThan(2);
    const land = hits(sim.log, 'cloud');
    expect(land).toHaveLength(1);
    expect(land[0].t - a.start).toBe(a.cloud!.plan.takeoff + a.cloud!.plan.ride + WUKONG_TUNING.candau.landHitAt);
  });

  it('Thất Thập Nhị Biến: né mọi đòn khi xoay, đánh 3 nhịp lan và một cú nện', () => {
    const enemies: EnemySpec[] = [{ name: 'Bóng', look: 'shadow', hpMult: 100_000, atkMult: 3, x: 470, y: 450 }];
    const sim = wk(41, { enemies });
    sim.run(WUKONG_TUNING.bienhoa.firstAt + 1500);
    const spin = sim.log.find((e) => e.type === 'action' && e.action === 'spin')!;
    expect(spin).toBeDefined();
    const spinHits = hits(sim.log, 'spin');
    expect(spinHits).toHaveLength(WUKONG_TUNING.bienhoa.spinHits.length);
    expect(hits(sim.log, 'slam')).toHaveLength(1);
    const b = WUKONG_TUNING.bienhoa;
    const dodges = sim.log.filter((e) => e.type === 'dodge');
    const hurtDuring = sim.log.filter((e) => e.type === 'hit' && e.target === sim.hero.id && e.t >= spin.t + b.dodgeFrom && e.t < spin.t + b.dodgeTo);
    expect(hurtDuring).toHaveLength(0);
    for (const d of dodges) expect(d.t).toBeGreaterThanOrEqual(spin.t + b.dodgeFrom);
  });

  it('Phân Thân Thuật: tốn 50 năng lượng, 5 phân thân 8 giây, không bị nhắm tới', () => {
    const sim = wk(61, { startEnergy: 60 });
    sim.run(20);
    expect(sim.requestUltimate()).toBe(true);
    sim.run(2000);
    const on = sim.log.filter((e): e is Extract<BattleEvent, { type: 'clone' }> => e.type === 'clone' && e.on);
    expect(WUKONG_TUNING.phanthan.count).toBe(5);
    expect(on).toHaveLength(5);
    expect(sim.activeClones()).toHaveLength(5);
    // mỗi phân thân đứng một chỗ riêng
    expect(new Set(sim.activeClones().map((c) => `${Math.round(c.x)},${Math.round(c.y)}`)).size).toBeGreaterThanOrEqual(4);
    sim.run(WUKONG_TUNING.phanthan.life);
    expect(sim.activeClones()).toHaveLength(0);
    expect(sim.log.filter((e) => e.type === 'clone' && !e.on)).toHaveLength(5);
    const cloneIds = new Set(on.map((e) => e.unit));
    expect(sim.log.some((e) => e.type === 'hit' && cloneIds.has(e.target))).toBe(false);
    expect(sim.log.some((e) => e.type === 'hit' && cloneIds.has(e.attacker))).toBe(true);
  });

  it('Đại Náo Thiên Cung: cần đủ 100 năng lượng và cấp 100, gọi 3 phân thân 12 giây rồi biến mất', () => {
    expect(wk(99, { startEnergy: 100 }).canTransform().ok).toBe(false);
    expect(wk(100, { startEnergy: 99 }).canTransform().ok).toBe(false);
    const sim = wk(100, { startEnergy: 100 });
    sim.run(20);
    expect(sim.requestTransform()).toBe(true);
    sim.run(animDuration(WUKONG_ANIMS.havoc) + 100);
    expect(sim.activeClones()).toHaveLength(3);
    expect(hits(sim.log, 'havoc')).toHaveLength(1);
    expect(sim.hero.energy).toBeLessThan(40);
    sim.run(WUKONG_TUNING.dainao.life);
    expect(sim.activeClones()).toHaveLength(0);
    expect(sim.log.filter((e) => e.type === 'clone' && !e.on)).toHaveLength(3);
  });

  it('đòn của phân thân cộng vào thành tích bản thể nhưng không cho năng lượng', () => {
    const sim = wk(100, { startEnergy: 100 });
    sim.run(20);
    sim.requestTransform();
    sim.run(5000);
    const cloneIds = new Set(sim.activeClones().map((u) => u.id));
    const cloneHits = sim.log.filter((e): e is Hit => e.type === 'hit' && cloneIds.has(e.attacker));
    expect(cloneHits.length).toBeGreaterThan(0);
    expect(sim.hero.hitsLanded).toBe(hits(sim.log).filter((e) => e.attacker === sim.hero.id || cloneIds.has(e.attacker)).length);
  });

  it('cùng hạt giống cho cùng kết quả (mô phỏng tất định)', () => {
    const a = new BattleSim({ heroId: 'wukong', level: 100, drop: { x: 200, y: 460 }, seed: 9, startEnergy: 100 });
    const b = new BattleSim({ heroId: 'wukong', level: 100, drop: { x: 200, y: 460 }, seed: 9, startEnergy: 100 });
    a.requestTransform();
    b.requestTransform();
    a.run(40_000);
    b.run(40_000);
    expect(a.result).toEqual(b.result);
  });
});
