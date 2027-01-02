import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dealDamage } from '../src/battle/arena/combat';
import type { BattleEvent } from '../src/battle/arena/types';
import { BattleSim } from '../src/battle/BattleSim';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import type { FieldSpec } from '../src/battle/assault/field';
import { sandboxField } from '../src/battle/assault/fieldSides';
import { subKitFor } from '../src/config/allyKit';
import { blinded, COUNTERS, dim, isDimmed, mend, type CounterMarks } from '../src/config/counters';
import { fieldAngle, spotTile } from '../src/config/field';
import { growGiant, isGiant, type GiantForm } from '../src/config/giant';
import { HEROES, heroStats, NHATTHUC_FORM_SKILLS, type HeroId } from '../src/config/heroes';
import { armShell, brand, breakMult, eat, isTotal, soakShell, SUN, sunStage, undying } from '../src/config/nhatthuc';
import { sanitizeHeroes } from '../src/systems/SaveManager';
import { oneLookBar, oneLookChips } from '../src/ui/battle/oneLookBar';

const [DASH, SPIN, DARK] = SUN.skills;

/** Bù nhìn: quái thường, máu nhiều, đánh không đau. */
const foe = (x: number, y = 460) => ({ name: 'Bia', look: 'shadowGrunt', hpMult: 5000, atkMult: 0, x, y });

function arena(level: number, enemies = [foe(520)], more: Partial<ConstructorParameters<typeof BattleSim>[0]> = {}): BattleSim {
  const sim = new BattleSim({ heroId: 'nhatthuc', level, drop: { x: 300, y: 460 }, startEnergy: 100, seed: 4, enemies, ...more });
  for (const e of sim.enemies()) e.moveSpeed = 0;
  return sim;
}

/** Trận đứng yên, La Hầu không tự đánh. */
function still(level: number, enemies?: ReturnType<typeof foe>[], more?: Parameters<typeof arena>[2]): BattleSim {
  const sim = arena(level, enemies, more);
  sim.autoSkill = false;
  sim.hero.nextAttack = 1e9;
  return sim;
}

type Hit = Extract<BattleEvent, { type: 'hit' }>;
const hits = (sim: BattleSim, kind: string): Hit[] => sim.log.filter((e): e is Hit => e.type === 'hit' && e.kind === kind);
const targets = (sim: BattleSim, kind: string) => new Set(hits(sim, kind).map((e) => e.target));

describe('La Hầu: hồ sơ', () => {
  it('chỉ số không hơn Dương Tiễn ở mọi cấp, phần mạnh nằm ở chiêu và nội tại', () => {
    for (const level of [1, 61, 100]) {
      const me = heroStats('nhatthuc', level);
      const him = heroStats('duongtien', level);
      for (const k of ['hp', 'atk', 'def'] as const) expect(me[k], `${k} cấp ${level}`).toBeLessThanOrEqual(him[k]);
    }
  });

  it('về đội ở cấp 61 với đủ ba chiêu, bản lưu nhận La Hầu lúc còn cấp 1 cũng được nâng lên', () => {
    const start = HEROES.nhatthuc.startLevel!;
    for (const id of ['xungnhat', 'tuphach', 'hacnhat']) expect(HEROES.nhatthuc.skills.find((s) => s.id === id)!.unlockLevel).toBeLessThanOrEqual(start);
    const open = (level: number) =>
      sanitizeHeroes({ roster: { kael: { level: 5, xp: 0 }, nhatthuc: { level, xp: 7 } }, team: ['kael', null, null, null, null], gacha: { unlocked: ['nhatthuc'] } }, 'longtoc').roster.nhatthuc;
    expect(open(1)).toEqual({ level: start, xp: 7 });
    expect(open(88)).toEqual({ level: 88, xp: 7 });
  });

  it('bộ chiêu Toàn Thực không trùng tên với hình người, biểu tượng nào cũng có trên đĩa', () => {
    const human = HEROES.nhatthuc.skills;
    for (const s of NHATTHUC_FORM_SKILLS) expect(human.some((k) => k.id === s.replaces), s.id).toBe(true);
    const all = [...human, ...NHATTHUC_FORM_SKILLS];
    expect(new Set(all.map((s) => s.name)).size).toBe(all.length);
    for (const s of all) expect(existsSync(`public/${s.icon}`), s.icon).toBe(true);
  });

  it('thanh chiêu: đang hóa Toàn Thực thì chiêu 3 không tốn năng lượng, huy hiệu đếm phần đã ăn và giờ còn lại', () => {
    expect(oneLookBar('nhatthuc').cost3).toBe(SUN.cost);
    expect(oneLookBar('nhatthuc', true).cost3).toBe(0);
    const chip = (form: GiantForm) => oneLookChips('nhatthuc', { now: 1000, level: 100, hits: 0, stacks: 0, grudges: 0, form }).map((c) => c.text);
    expect(chip({})).toEqual(['Nhật thực 0%']);
    expect(chip({ eaten: 45.5 })).toEqual(['Nhật thực 45%']);
    expect(chip({ giantOf: 'nhatthuc', giantUntil: 9500 })).toEqual(['Toàn Thực 9s']);
  });
});

describe('La Hầu: nhật thực', () => {
  it('mỗi lần ra đòn trúng thì ăn một phần, trúng mấy người cũng chỉ tính một lần', () => {
    const one = arena(50, [foe(390)]);
    const many = arena(50, [foe(390), foe(400, 500), foe(380, 420)]);
    for (const sim of [one, many]) {
      sim.autoSkill = false;
      while (hits(sim, 'nhatthucBasic').length < 3) sim.run(10);
      expect(sim.hero.eaten).toBe(SUN.feed.basic * 3);
    }
    expect(targets(many, 'nhatthucSweep').size).toBe(2);
  });

  it('ăn một phần thì nhát nào cũng ném lưỡi lửa, ăn tới hình khuyên thì có vòng lửa quanh người', () => {
    const fight = (eaten: number) => {
      const sim = arena(50, [foe(390), foe(300 + SUN.crescent.reach - 20, 460), foe(200)]);
      sim.autoSkill = false;
      sim.hero.eaten = eaten;
      sim.run(1400);
      return sim;
    };
    const [none, part, ring] = [0, SUN.stages[0], SUN.stages[1]].map(fight);
    expect(hits(none, 'nhatthucCrescent')).toHaveLength(0);
    // Lưỡi lửa xuyên qua người đứng đầu, tới cả người đứng sau.
    expect(targets(part, 'nhatthucCrescent').size).toBe(2);
    expect(hits(part, 'nhatthucHalo')).toHaveLength(0);
    // Vòng lửa đốt cả kẻ đứng sau lưng.
    expect(targets(ring, 'nhatthucHalo').has(ring.enemies()[2].id)).toBe(true);
  });

  it('ăn hết thì tự nuốt chửng: không trúng đòn lúc nuốt, nổ quanh mình, hồi máu; từ cấp 100 mới hóa Toàn Thực', () => {
    const c = SUN.swallow;
    const swallow = (level: number) => {
      const sim = still(level, [foe(400), foe(300 + c.radius + 120)]);
      const h = sim.hero;
      const [near] = sim.enemies();
      h.eaten = 100;
      h.hp = Math.round(h.maxHp * 0.7);
      sim.run(c.at - 40);
      expect(h.action?.kind).toBe('nhatthucSwallow');
      near.atk = 900;
      const was = h.hp;
      dealDamage(sim, near, h, 1, 'jab');
      expect(h.hp).toBe(was);
      sim.run(80);
      expect(targets(sim, 'nhatthucSwallow')).toEqual(new Set([near.id]));
      expect(near.stunnedUntil).toBeGreaterThan(sim.time);
      expect(h.hp).toBeGreaterThan(was + h.maxHp * c.heal * 0.9);
      expect(h.eaten ?? 0).toBe(0);
      return sim;
    };
    expect(isTotal(swallow(99).hero)).toBe(false);
    const sim = swallow(100);
    expect(isTotal(sim.hero)).toBe(true);
    expect(sim.hero.scale).toBe(SUN.form.size);
    // Ba chiêu của dạng mới dùng được ngay.
    sim.run(c.duration - c.at);
    for (const ok of [sim.canSkill1(), sim.canSkill2(), sim.canSkill3()]) expect(ok.ok).toBe(true);
  });

  it('ở dạng Toàn Thực không ăn thêm, và nấc luôn là toàn phần', () => {
    const f: GiantForm = { giantOf: 'nhatthuc', giantUntil: 9000 };
    eat(f, 'basic', 9);
    expect(f.eaten).toBeUndefined();
    expect(sunStage(f)).toBe(3);
    const human: GiantForm = {};
    const seen = [34, 35, 69, 70, 99, 100].map((n) => ((human.eaten = n), sunStage(human)));
    expect(seen).toEqual([0, 1, 1, 2, 2, 3]);
  });
});

describe('La Hầu: ba chiêu hình người', () => {
  it('Xung Nhật: lướt tới làm choáng, rồi mặt trời đuổi theo đốt kẻ đứng giữa đường', () => {
    const sim = still(61, [foe(560), foe(760, 470), foe(780, 620)]);
    const [prey, between, aside] = sim.enemies();
    expect(sim.requestSkill1()).toBe(true);
    sim.run(DASH.at + 20);
    // Hai kẻ chạy vào khoảng giữa chỗ cũ và chỗ mới của La Hầu.
    between.x = aside.x = 410;
    expect(Math.abs(prey.x - sim.hero.x)).toBeLessThan(90);
    expect(prey.stunnedUntil).toBeGreaterThan(sim.time);
    expect(hits(sim, 'nhatthucTrail')).toHaveLength(0);
    sim.run(SUN.trail.at + SUN.trail.ms - DASH.at);
    expect(targets(sim, 'nhatthucTrail').has(between.id)).toBe(true);
    expect(targets(sim, 'nhatthucTrail').has(aside.id)).toBe(false);
  });

  it('Nhật Luân: vừa xoay vừa đi theo hướng người chơi kéo', () => {
    const sim = still(61, [foe(420)]);
    sim.moveVec = { x: -1, y: 0 };
    const was = sim.hero.x;
    expect(sim.requestSkill2()).toBe(true);
    sim.run(SPIN.at + 20);
    expect(hits(sim, 'nhatthucSkill2')).toHaveLength(1);
    sim.run(600);
    expect(was - sim.hero.x).toBeGreaterThan(80);
    expect(sim.hero.action?.kind).toBe('nhatthucSkill2');
  });

  it('Hắc Nhật: hút cả đám vào giữa rồi nổ ba đợt, boss trúng đòn mà không bị hút', () => {
    const sim = still(61, [foe(540), foe(730, 500), foe(560, 390), { ...foe(640, 400), look: 'shadowBoss' }]);
    const [mid, a, b, boss] = sim.enemies();
    const bossAt = { x: boss.x, y: boss.y };
    const apart = Math.abs(a.x - b.x);
    expect(sim.requestSkill3()).toBe(true);
    sim.run(20);
    expect(sim.hero.energy).toBeCloseTo(100 - SUN.cost, 0);
    sim.run(DARK.at + DARK.gap * 2 + 20);
    expect(Math.abs(a.x - b.x)).toBeLessThan(apart * 0.3);
    expect(Math.hypot(boss.x - bossAt.x, boss.y - bossAt.y)).toBeLessThan(40);
    for (const e of [mid, a, b, boss]) expect(hits(sim, 'nhatthucSkill3').filter((x) => x.target === e.id)).toHaveLength(DARK.hits);
    expect(a.stunnedUntil).toBeGreaterThan(sim.time);
  });
});

describe('La Hầu: nội tại', () => {
  it('Nhật Giáp: khiên vỡ hay hết giờ đều nổ ra đúng phần đã chặn', () => {
    const f: GiantForm = {};
    armShell(f, 1000);
    expect(soakShell(f, 700, false)).toBe(0);
    expect(soakShell(f, 400, false)).toBe(0);
    // Hết giờ khi còn 400: chỉ nổ 600 đã chặn.
    expect(soakShell(f, 0, true)).toBe(600);
    expect(soakShell(f, 0, true)).toBe(0);
    armShell(f, 1000);
    soakShell(f, 250, false);
    expect(soakShell(f, 0, false)).toBe(1000);

    const sim = still(61, [foe(400)]);
    const h = sim.hero;
    const [e] = sim.enemies();
    h.hp = Math.round(h.maxHp * (SUN.guard.hpThreshold - 0.05));
    sim.run(20);
    const shield = h.shield;
    expect(shield).toBeGreaterThan(h.maxHp * SUN.guard.shieldPct * 0.95);
    e.atk = shield * 1.5;
    h.def = e.def = 0;
    dealDamage(sim, e, h, 1, 'jab');
    expect(h.shield).toBe(0);
    sim.run(20);
    const boom = hits(sim, 'nhatthucShell');
    expect(boom).toHaveLength(1);
    expect(boom[0].damage / shield).toBeCloseTo(SUN.guard.back, 1);
  });

  it('Phệ Quang: kẻ trúng đòn đánh trượt một phần, không gạt được, máu hồi chảy sang La Hầu; boss thì không', () => {
    const c = COUNTERS.dim;
    const foeMarks: CounterMarks & { hp: number; maxHp: number } = { hp: 500, maxHp: 1000 };
    dim(foeMarks, 1000);
    expect(isDimmed(foeMarks, 1000 + c.ms - 1)).toBe(true);
    expect(isDimmed(foeMarks, 1000 + c.ms + 1)).toBe(false);
    expect(blinded(foeMarks, 1500, () => c.miss - 0.01)).toBe(true);
    expect(blinded(foeMarks, 1500, () => c.miss + 0.01)).toBe(false);
    // Không mờ mắt thì không gieo số, để các trận cũ không lệch.
    expect(blinded({}, 1500, () => { throw new Error('không được gieo'); })).toBe(false);
    mend(foeMarks, 200, 1500);
    expect(foeMarks.hp).toBe(500 + 200 * (1 - c.steal));
    expect(dim(foeMarks, 1600)).toBeCloseTo(200 * c.steal);
    expect(dim(foeMarks, 1600)).toBe(0);

    const strike = (level: number, look: string) => {
      const sim = still(level, [{ ...foe(400), look }]);
      const [e] = sim.enemies();
      dealDamage(sim, sim.hero, e, 1, 'nhatthucBasic');
      return isDimmed(e, sim.time);
    };
    expect(strike(81, 'shadowGrunt')).toBe(true);
    expect(strike(80, 'shadowGrunt')).toBe(false);
    expect(strike(81, 'shadowBoss')).toBe(false);
  });

  it('Cam Lộ: đòn chí tử không hạ được, chỉ rút ngắn giờ giữ dạng', () => {
    const f: GiantForm = { giantOf: 'nhatthuc', giantUntil: 20_000 };
    // Đòn chưa tới mức chí tử thì trừ máu như thường.
    expect(undying(f, 800, 1000, 300, 5000)).toBe(300);
    expect(f.giantUntil).toBe(20_000);
    expect(undying(f, 200, 1000, 399, 5000)).toBe(199);
    expect(f.giantUntil).toBe(20_000 - 20 * SUN.form.msPerPct);
    // Đòn nặng mấy cũng chừa lại một hơi để đập mặt trời.
    undying(f, 1, 1000, 1e6, 5000);
    expect(f.giantUntil).toBe(5000 + SUN.form.lastBreath);
    // Hình người thì gục như ai.
    expect(undying({}, 200, 1000, 999, 5000)).toBe(999);
  });
});

describe('La Hầu: Toàn Thực', () => {
  /** Vừa nuốt xong mặt trời, đứng yên. */
  const total = (enemies?: ReturnType<typeof foe>[], more?: Parameters<typeof arena>[2]) => {
    const sim = still(100, enemies, more);
    sim.hero.eaten = 100;
    sim.run(SUN.swallow.duration + 60);
    expect(isTotal(sim.hero)).toBe(true);
    for (const e of sim.enemies()) e.stunnedUntil = 0;
    return sim;
  };

  it('đánh thường: lần nào cũng đấm đủ hai tay, tay vàng rồi tay đen, nhịp đều nhau và xuyên cả hàng', () => {
    const c = SUN.songhoa;
    const sim = total([foe(460), foe(560, 480), foe(60)]);
    const [near, behind, back] = sim.enemies();
    sim.hero.nextAttack = 0;
    sim.autoSkill = false;
    for (let t = 0; t < 4000 && hits(sim, 'nhatthucGiantBasic').filter((e) => e.target === near.id).length < 6; t += 10) sim.run(10);
    const mine = hits(sim, 'nhatthucGiantBasic').filter((e) => e.target === near.id);
    expect(mine.map((e) => e.index)).toEqual([1, 2, 1, 2, 1, 2]);
    // Nhịp giữa hai tay trong một lần đánh.
    expect(mine[1].t - mine[0].t).toBe(c.hits[1] - c.hits[0]);
    // Nắm đấm bay tiếp qua kẻ đứng sau, không trúng kẻ sau lưng.
    expect(targets(sim, 'nhatthucGiantBasic').has(behind.id)).toBe(true);
    expect(targets(sim, 'nhatthucGiantBasic').has(back.id)).toBe(false);
    const fists = sim.log.filter((e): e is Extract<BattleEvent, { type: 'heroCue' }> => e.type === 'heroCue' && e.cue === 'fist');
    expect(fists.slice(0, 4).map((e) => e.n)).toEqual([0, 1, 0, 1]);
  });

  it('Giao Thực: dính đủ lửa của hai tay mới nổ, nổ xong phải dính lại từ đầu', () => {
    const c = SUN.giaothuc;
    const e: CounterMarks = {};
    expect(brand(e, 'sun', 0)).toBe(false);
    expect(brand(e, 'sun', 300)).toBe(false);
    expect(brand(e, 'night', 600)).toBe(true);
    // Vừa nổ xong: dính đủ hai tay cũng chưa nổ tiếp.
    expect([brand(e, 'sun', 700), brand(e, 'night', 800)]).toEqual([false, false]);
    expect(brand(e, 'sun', 600 + c.every)).toBe(true);
    // Trúng cả hai tay một lúc thì lúc nào cũng nổ.
    expect(brand(e, 'both', 610 + c.every)).toBe(true);
    // Ấn tắt sau một lúc.
    const slow: CounterMarks = {};
    brand(slow, 'sun', 0);
    expect(brand(slow, 'night', c.ms + 1)).toBe(false);

    const sim = total([foe(470), foe(480, 460 + SUN.songhoa.halfY - 8)]);
    const [near, beside] = sim.enemies();
    sim.hero.nextAttack = 0;
    sim.autoSkill = false;
    sim.run(SUN.songhoa.hits[1] - 20);
    expect(hits(sim, 'nhatthucErupt')).toHaveLength(0);
    sim.run(c.delay + 60);
    const boom = (id: number) => hits(sim, 'nhatthucErupt').filter((x) => x.target === id);
    expect(boom(near.id)).toHaveLength(1);
    // Kẻ đứng ngoài đường đấm chỉ chịu phần lan.
    expect(targets(sim, 'nhatthucGiantBasic').has(beside.id)).toBe(false);
    expect(boom(beside.id)).toHaveLength(1);
    expect(boom(beside.id)[0].damage / boom(near.id)[0].damage).toBeCloseTo(c.splash / c.mult, 1);
  });

  it('Hợp Nhật Quyền: ép cả đám vào giữa rồi đập, ai ở giữa cũng choáng và nổ; boss trúng đòn mà không bị ép', () => {
    const c = SUN.hopnhat;
    // Tâm là chân kẻ đứng gần nhất.
    const sim = total([foe(560), foe(560 + c.radius - 50, 480), foe(600, 560), { ...foe(620, 380), look: 'shadowBoss' }, foe(1150)]);
    const [mid, right, low, boss, far] = sim.enemies();
    const bossAt = { x: boss.x, y: boss.y };
    const wide = right.x - mid.x;
    const tall = low.y - mid.y;
    expect(sim.requestSkill1()).toBe(true);
    sim.run(c.hitAt + 20);
    expect(right.x - mid.x).toBeLessThan(wide * 0.5);
    expect(Math.abs(low.y - mid.y)).toBeLessThan(tall * 0.5);
    expect(Math.hypot(boss.x - bossAt.x, boss.y - bossAt.y)).toBeLessThan(40);
    expect(targets(sim, 'nhatthucGiantSkill1')).toEqual(new Set([mid.id, right.id, low.id, boss.id]));
    for (const e of [mid, right, low]) expect(e.stunnedUntil).toBeGreaterThan(sim.time);
    sim.run(SUN.giaothuc.delay + 20);
    for (const e of [mid, right, low, boss]) expect(targets(sim, 'nhatthucErupt').has(e.id)).toBe(true);
    expect(targets(sim, 'nhatthucErupt').has(far.id)).toBe(false);
  });

  it('Cửu Nhật Quyền: vây kín không cho chạy, tám nắm đấm vàng đen lần lượt rồi cú thứ chín làm choáng', () => {
    const c = SUN.cuunhat;
    const sim = total([foe(600), foe(660, 500), foe(1150)]);
    const [a, b] = sim.enemies();
    expect(sim.requestSkill2()).toBe(true);
    sim.run(c.openAt + 20);
    // Đi bộ thì không ra khỏi vòng.
    for (const e of [a, b]) expect(Math.max(e.rootedUntil, e.snareUntil ?? 0)).toBeGreaterThan(sim.time + c.lastAt - c.openAt - 60);
    sim.run(c.lastAt - c.openAt + 20);
    const mine = hits(sim, 'nhatthucGiantSkill2');
    expect(new Set(mine.map((e) => e.target))).toEqual(new Set([a.id, b.id]));
    expect(mine.filter((e) => e.target === a.id).map((e) => e.index)).toEqual(Array.from({ length: c.fists + 1 }, (_, i) => i + 1));
    expect(a.stunnedUntil).toBeGreaterThan(sim.time);
    sim.run(SUN.giaothuc.delay + 20);
    // Hai lần trong lúc đấm, một lần ở cú cuối.
    expect(hits(sim, 'nhatthucErupt').filter((e) => e.target === a.id).length).toBeGreaterThanOrEqual(3);
  });

  it('Toái Nhật Quyền: đập càng sớm càng mạnh, đập xong về hình người và hồi máu; hết giờ thì tự đập', () => {
    const c = SUN.toainhat;
    const early: GiantForm = { giantOf: 'nhatthuc', giantUntil: SUN.form.ms };
    expect(breakMult(early, 0)).toBeCloseTo(c.mult + (c.perSec * SUN.form.ms) / 1000);
    expect(breakMult(early, SUN.form.ms)).toBe(c.mult);

    const sim = total([foe(500)]);
    const h = sim.hero;
    h.energy = 0;
    h.hp = Math.round(h.maxHp / 2);
    expect(sim.requestSkill3()).toBe(true);
    sim.run(c.at + 20);
    expect(hits(sim, 'nhatthucGiantSkill3')).toHaveLength(1);
    expect(isTotal(h)).toBe(false);
    expect(h.scale).toBe(1);
    expect(h.hp).toBeGreaterThan(h.maxHp * (0.5 + c.heal * 0.9));

    const idle = total([foe(500)]);
    idle.run(SUN.form.ms + c.at + 200);
    expect(hits(idle, 'nhatthucGiantSkill3')).toHaveLength(1);
    expect(isTotal(idle.hero)).toBe(false);
  });

  it('không bị khống chế và không gục, trúng đòn chí tử thì dạng này tan sớm hơn', () => {
    const sim = total([foe(400)]);
    const h = sim.hero;
    const [e] = sim.enemies();
    h.stunnedUntil = h.rootedUntil = sim.time + 5000;
    sim.run(20);
    expect(Math.max(h.stunnedUntil, h.rootedUntil)).toBeLessThanOrEqual(sim.time);
    const until = h.giantUntil!;
    e.atk = h.maxHp * 40;
    h.dodgeUntil = 0;
    dealDamage(sim, e, h, 1, 'jab');
    expect(h.alive).toBe(true);
    expect(h.hp).toBe(1);
    expect(h.giantUntil).toBeLessThan(until);
  });

  it('đổi tướng: phần mặt trời đã ăn và dạng Toàn Thực đi theo La Hầu sang vai mới', () => {
    const sim = total([foe(500)], { allies: [{ heroId: 'lubu', level: 100 }] });
    const { giantUntil } = sim.hero;
    expect(sim.selectHero('lubu')).toBe(true);
    expect(isGiant(sim.hero)).toBe(false);
    expect(sim.allyHeroes[0]).toMatchObject({ giantOf: 'nhatthuc', giantUntil });
    expect(sim.selectHero('nhatthuc')).toBe(true);
    expect(sim.hero).toMatchObject({ giantOf: 'nhatthuc', giantUntil, scale: SUN.form.size });

    const human = still(100, [foe(500)], { allies: [{ heroId: 'lubu', level: 100 }] });
    human.hero.eaten = 40;
    human.selectHero('lubu');
    expect(human.hero.eaten ?? 0).toBe(0);
    expect(human.allyHeroes[0].eaten).toBe(40);
  });
});

/** Trận trên sân làng giữa hai đội hình một tướng. */
function field(me: HeroId, him: HeroId, level: number, seed: number, autoSkill = true): AssaultSim {
  const angle = fieldAngle(false);
  const at = { along: -5, across: 0 };
  const troopLevels = Array<number>(40).fill(1);
  const spec: FieldSpec = sandboxField({ ally: { heroes: [{ heroId: me, ...at }], troops: [] }, enemy: { heroes: [{ heroId: him, along: 5, across: 0 }], troops: [] } }, { level: () => level, troopLevels, troopPower: 1 }, angle);
  return new AssaultSim({
    role: 'hold', field: spec, plan: { civ: null, name: '', level: 1, buildings: [] }, army: {}, loot: { gold: 0, wood: 0, stone: 0 }, keeperFullKit: true,
    seed, autoSkill, troopLevels, squad: [{ heroId: me, level }], posts: [{ heroId: me, ...spotTile(angle, at) }], garrison: { level: 1, posts: [] },
  });
}

describe('La Hầu trên sân làng', () => {
  it('máy tự đánh dùng đủ sáu chiêu, nuốt mặt trời rồi đập nát nó', () => {
    const sim = field('nhatthuc', 'nguumavuong', 100, 3);
    sim.begin();
    const st = sim.cmdState!;
    const cast = new Set<string>();
    const cues = new Set<string>();
    for (let t = 0; t < 90_000 && !sim.ended && cast.size < 7; t += 10) {
      sim.tick(10);
      for (const u of sim.enemies()) if (u.guard) u.hp = u.maxHp;
      if (!isTotal(st)) sim.commander!.hp = sim.commander!.maxHp;
      if (st.cast) cast.add(st.cast.kind);
      for (const e of sim.events) if (e.type === 'heroCue') cues.add(e.cue);
      sim.events.length = sim.raidQueue.length = 0;
    }
    expect(cast).toEqual(new Set(['skill1', 'skill2', 'skill3', 'swallow', 'saint1', 'saint2', 'saint3']));
    for (const cue of ['eclipse', 'crescent', 'trail', 'swallow', 'giant', 'fist', 'erupt']) expect(cues.has(cue), cue).toBe(true);
  });

  it('hóa Toàn Thực trên sân làng cũng đấm đủ hai tay, tay đen ra sau tay vàng đúng một nhịp', () => {
    const c = SUN.songhoa;
    const sim = field('nhatthuc', 'nguumavuong', 100, 3, false);
    sim.begin();
    const st = sim.cmdState!;
    growGiant(st, 'nhatthuc', sim.time);
    const fists: { t: number; n: number }[] = [];
    for (let t = 0; t < 20_000 && !sim.ended && fists.length < 6; t += 10) {
      sim.tick(10);
      for (const u of sim.enemies()) if (u.guard) u.hp = u.maxHp;
      sim.commander!.hp = sim.commander!.maxHp;
      sim.commander!.stunnedUntil = 0;
      st.giantUntil = sim.time + 9000;
      for (const e of sim.events) if (e.type === 'heroCue' && e.cue === 'fist') fists.push({ t: e.t, n: e.n ?? 0 });
      sim.events.length = sim.raidQueue.length = 0;
    }
    expect(fists.map((f) => f.n)).toEqual([0, 1, 0, 1, 0, 1]);
    expect(fists[1].t - fists[0].t).toBe(c.hits[1] - c.hits[0]);
  });

  it('tướng địch La Hầu cũng ăn mặt trời và hóa Toàn Thực như Phó tướng phe ta', () => {
    const sim = field('nguumavuong', 'nhatthuc', 100, 3);
    sim.begin();
    const seen = new Set<string>();
    const him = () => sim.units.find((u) => u.guard?.heroId === 'nhatthuc');
    for (let t = 0; t < 90_000 && !sim.ended && seen.size < 3; t += 10) {
      sim.tick(10);
      for (const u of sim.units) if (u.guard || u.hero) u.hp = Math.max(u.hp, u.maxHp * 0.6);
      const g = him()?.guard;
      if (!g) break;
      if ((g.eaten ?? 0) >= SUN.stages[0]) seen.add('eaten');
      if (isTotal(g)) seen.add('total');
      if (seen.has('total') && !isTotal(g)) seen.add('human');
      sim.events.length = sim.raidQueue.length = 0;
    }
    expect(seen).toEqual(new Set(['eaten', 'total', 'human']));
  });

  it('bộ chiêu của Phó tướng đổi theo mặt trời đã ăn và giờ còn lại', () => {
    const ids = (a: GiantForm, now = 0) => subKitFor({ heroId: 'nhatthuc', level: 100, ...a }, now).map((s) => s.skillId);
    expect(new Set(ids({ eaten: 60 }))).toEqual(new Set(['xungnhat', 'tuphach', 'hacnhat']));
    expect(ids({ eaten: 100 })).toEqual(['toanthuc']);
    const form = { giantOf: 'nhatthuc', giantUntil: 20_000 } as const;
    expect(new Set(ids(form, 5000))).toEqual(new Set(['cuunhat', 'hopnhat']));
    expect(ids(form, 20_000 - SUN.form.breakUnder + 1)).toEqual(['toainhat']);
  });
});

describe('La Hầu đấu tay đôi ở cấp 100', () => {
  // Chủ game chốt ngày 02/01/2027: sức hiện có là đủ, không cần ngang Kael. Bài này giữ cho La Hầu đứng ngay sau Kael.
  const others = (Object.keys(HEROES) as HeroId[]).filter((id) => !['nhatthuc', 'kael', 'duongtien', 'diepham'].includes(id));
  const rate = (other: HeroId, n: number) => {
    let won = 0;
    for (let seed = 1; seed <= n; seed++) {
      const mine = seed % 2 === 1;
      const sim = new BattleSim({
        heroId: mine ? 'nhatthuc' : other, level: 100, drop: { x: 320, y: 470 }, duel: true, autoSkill: true, seed,
        enemyHero: { heroId: mine ? other : 'nhatthuc', level: 100, x: 860, y: 470 },
      });
      for (let i = 0; i < 18_000 && !sim.result; i++) sim.run(10);
      if ((sim.result?.outcome === 'victory') === mine) won++;
    }
    return won / n;
  };

  it.each(['duongtien', 'diepham'] as const)('thắng %s hơn nửa trong 40 trận', (other) => {
    expect(rate(other, 40)).toBeGreaterThan(0.5);
  }, 60_000);

  it.each(others)('thắng %s ít nhất 5 trên 6 trận', (other) => {
    expect(rate(other, 6)).toBeGreaterThanOrEqual(5 / 6);
  });
});
