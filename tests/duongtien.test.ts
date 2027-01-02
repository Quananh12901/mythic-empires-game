import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dealDamage } from '../src/battle/arena/combat';
import type { AnyHitKind, BattleEvent } from '../src/battle/arena/types';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim } from '../src/battle/DefenseSim';
import { formMods } from '../src/config/allyKit';
import { DUONGTIEN_TUNING as T, hoaungLift } from '../src/config/duongtien';
import { giantSize, growGiant, isGiant, shrinkGiant, type GiantForm } from '../src/config/giant';
import { DUONGTIEN_FORM_SKILLS, HEROES, type HeroId } from '../src/config/heroes';
import { oneLookChips } from '../src/ui/battle/oneLookBar';

/** Bù nhìn: quái thường, máu nhiều, đánh không đau. */
const foe = (x: number, y = 460) => ({ name: 'Bia', look: 'shadowGrunt', hpMult: 5000, atkMult: 0, x, y });

function arena(level: number, enemies = [foe(520)], more: Partial<ConstructorParameters<typeof BattleSim>[0]> = {}): BattleSim {
  const sim = new BattleSim({ heroId: 'duongtien', level, drop: { x: 300, y: 460 }, startEnergy: 100, seed: 4, enemies, ...more });
  for (const e of sim.enemies()) e.moveSpeed = 0;
  return sim;
}

type Hit = Extract<BattleEvent, { type: 'hit' }>;
const hits = (sim: BattleSim, kind: string): Hit[] => sim.log.filter((e): e is Hit => e.type === 'hit' && e.kind === kind);
const duel = (level: number, seed: number, left: HeroId = 'duongtien', right: HeroId = 'kael') =>
  new BattleSim({ heroId: left, level, drop: { x: 320, y: 470 }, duel: true, autoSkill: true, seed, enemyHero: { heroId: right, level, x: 860, y: 470 } });

describe('Dương Tiễn: chiêu', () => {
  it('Hóa Ưng bay tới trước mặt đích, đang bay thì không trúng đòn, đáp xuống làm choáng cả vùng', () => {
    const c = T.hoaung;
    const sim = arena(30, [foe(620), foe(660, 500), foe(1100)]);
    const [a, b, far] = sim.enemies();
    expect(sim.requestSkill1()).toBe(true);
    sim.run((c.riseAt + c.hitAt) / 2);
    const hp = sim.hero.hp;
    far.atk = 500;
    dealDamage(sim, far, sim.hero, 1, 'jab');
    expect(sim.hero.hp).toBe(hp);
    sim.run(c.hitAt / 2);
    expect(Math.abs(a.x - sim.hero.x)).toBeLessThan(c.gap * 1.6);
    expect(new Set(hits(sim, 'duongtienSkill1').map((e) => e.target))).toEqual(new Set([a.id, b.id]));
    for (const e of [a, b]) expect(e.stunnedUntil).toBeGreaterThan(sim.time);
  });

  it('Phách Sơn đánh hai lần mọi kẻ đứng trên đường nứt, kẻ đứng ngoài không sao', () => {
    const c = T.phachson;
    const sim = arena(30, [foe(420), foe(300 + c.reach - 20, 500), foe(420, 460 + c.halfY + 60)]);
    const [near, end, aside] = sim.enemies();
    expect(sim.requestSkill2()).toBe(true);
    sim.run(c.quakeAt + 40);
    for (const kind of ['duongtienSkill2', 'duongtienQuake']) expect(new Set(hits(sim, kind).map((e) => e.target)), kind).toEqual(new Set([near.id, end.id]));
    expect(near.stunnedUntil).toBeGreaterThan(sim.time);
    expect(near.slowedUntil).toBeGreaterThan(sim.time);
    expect(aside.hp).toBe(aside.maxHp);
  });

  it('Khai Thiên Nhãn dừng hình cả sân, tia mắt quét từng người rồi nhát chém nổ sau cùng', () => {
    const c = T.thiennhan;
    const sim = arena(70, [foe(420), foe(900, 520), foe(60, 420)]);
    expect(sim.requestSkill3()).toBe(true);
    sim.run(c.sweepAt - 20);
    expect(sim.time).toBeLessThan(sim.cinematicUntil);
    expect(hits(sim, 'duongtienSkill3')).toHaveLength(0);
    sim.run(c.burstAt - c.sweepAt);
    expect(hits(sim, 'duongtienSkill3')).toHaveLength(3 * c.sweepHits);
    expect(hits(sim, 'duongtienCut')).toHaveLength(0);
    sim.run(60);
    expect(hits(sim, 'duongtienCut')).toHaveLength(3);
    expect(sim.time).toBeGreaterThan(sim.cinematicUntil);
    // Nhát chém là phần chính của chiêu.
    expect(hits(sim, 'duongtienCut')[0].damage).toBeGreaterThan(hits(sim, 'duongtienSkill3')[0].damage * 5);
  });

  it('bấm chiêu khác lúc đang dở một chiêu thì giữ phím lại, xong chiêu là ra ngay', () => {
    const sim = arena(30, [foe(420)]);
    sim.requestSkill1();
    sim.run(200);
    // Chiêu còn hồi thì không giữ, chiêu đã sẵn sàng thì giữ mà không cắt ngang chiêu đang ra.
    expect(sim.requestSkill1()).toBe(false);
    expect(sim.requestSkill2()).toBe(true);
    sim.run(T.hoaung.duration - 260);
    expect(sim.hero.action?.kind).toBe('duongtienSkill1');
    sim.run(100);
    expect(sim.hero.action?.kind).toBe('duongtienSkill2');
    sim.run(T.phachson.duration + 100);
    expect(sim.hero.action?.kind).not.toBe('duongtienSkill2');

    const other = new BattleSim({ heroId: 'lubu', level: 30, drop: { x: 300, y: 460 }, startEnergy: 100, seed: 4, enemies: [foe(420)] });
    other.requestSkill1();
    other.run(100);
    expect(other.busyWithHeroSkill()).toBe(true);
    expect(other.requestSkill2()).toBe(false);
  });

  it('Bát Cửu Huyền Công: máu thấp thì mọc khiên, hồi máu và gỡ choáng', () => {
    const c = T.huyencong;
    const after = (level: number) => {
      const sim = arena(level, [foe(900)]);
      const h = sim.hero;
      h.hp = Math.round(h.maxHp * (c.hpThreshold - 0.1));
      h.stunnedUntil = sim.time + 4000;
      const was = h.hp;
      sim.run(60);
      return { shield: h.shield > 0, healed: h.hp > was, free: h.stunnedUntil <= sim.time };
    };
    expect(after(41)).toEqual({ shield: true, healed: true, free: true });
    expect(after(40)).toEqual({ shield: false, healed: false, free: false });
  });

  it('Thần Nhãn Thấu Thị: cứ sáu đòn trúng thì mắt thứ ba phóng một tia', () => {
    const shots = (level: number) => {
      const sim = arena(level, [foe(380)]);
      sim.autoSkill = false;
      sim.run(9000);
      return { basic: hits(sim, 'duongtienBasic').length, ray: hits(sim, 'duongtienRay').length };
    };
    expect(shots(80).ray).toBe(0);
    const r = shots(81);
    expect(r.basic).toBeGreaterThanOrEqual(T.thauthi.every * 2);
    expect(Math.abs(r.ray - r.basic / T.thauthi.every)).toBeLessThan(1);
  });

  it('huy hiệu đếm đòn hiện cả lúc bằng 0, để các nút trên điện thoại không nhảy chỗ sau mỗi lần đếm đủ', () => {
    const chips = (level: number, stacks: number) => oneLookChips('duongtien', { now: 0, level, hits: 0, stacks, grudges: 0 }).map((c) => c.text);
    expect(chips(80, 0)).toEqual([]);
    expect(chips(81, 0)).toEqual(['Thần Nhãn 0/6']);
    expect(chips(81, 5)).toEqual(['Thần Nhãn 5/6']);
  });
});

describe('Dương Tiễn: Pháp Tướng', () => {
  /** Trận cấp `level` vừa dùng xong Khai Thiên Nhãn. */
  const opened = (level: number, enemies = [foe(420), foe(560, 520)], more?: Parameters<typeof arena>[2]) => {
    const sim = arena(level, enemies, more);
    expect(sim.requestSkill3()).toBe(true);
    sim.run(T.thiennhan.burstAt + 40);
    return sim;
  };
  /** Đã qua đoạn Khai Thiên Nhãn, đứng yên không tự đánh. */
  const giant = (enemies?: ReturnType<typeof foe>[], more?: Parameters<typeof arena>[2]) => {
    const sim = opened(100, enemies, more);
    sim.run(T.thiennhan.duration - T.thiennhan.burstAt);
    sim.hero.nextAttack = 1e9;
    sim.run(900);
    return sim;
  };
  const targets = (sim: BattleSim, kind: string) => new Set(hits(sim, kind).map((e) => e.target));

  it('cấp 100 mở Thiên Nhãn xong thì hóa Pháp Tướng hai mươi giây rồi về hình người, cấp 99 thì không', () => {
    const c = T.phaptuong;
    expect(isGiant(opened(99).hero)).toBe(false);
    const sim = opened(100);
    const h = sim.hero;
    expect(h.scale).toBe(c.size);
    expect(h.giantUntil! - sim.time).toBeGreaterThan(c.ms - 100);
    // Hai chiêu đầu dùng được ngay, tuyệt kỹ phải chờ.
    expect(Math.max(h.cooldowns.skill1, h.cooldowns.skill2)).toBeLessThanOrEqual(sim.time);
    expect(h.cooldowns.ultimate).toBeGreaterThan(sim.time + c.ultAfter - 100);
    sim.run(c.ms - 200);
    expect(h.scale).toBe(c.size);
    // Nhát đao đang vung dở thì quét nốt rồi mới thu về.
    sim.run(300 + T.hoanhtao.chop.duration);
    expect(h.scale).toBe(1);
    expect(isGiant(h)).toBe(false);
    expect(h.cooldowns.ultimate).toBeGreaterThan(sim.time + c.rest - 1100);
  });

  it('bộ chiêu và nội tại thay đủ bảy kỹ năng của hình người, tên không trùng nhau, biểu tượng có trên đĩa', () => {
    const human = HEROES.duongtien.skills;
    expect(new Set(DUONGTIEN_FORM_SKILLS.map((s) => s.replaces))).toEqual(new Set(human.map((s) => s.id)));
    expect(new Set([...human, ...DUONGTIEN_FORM_SKILLS].map((s) => s.name)).size).toBe(human.length * 2);
    for (const s of DUONGTIEN_FORM_SKILLS) expect(existsSync(`public/${s.icon}`), s.icon).toBe(true);
  });

  it('Hoành Tảo Thiên Quân quét mọi kẻ trước mặt, cú thứ ba bổ xuống nện sóng, không còn đòn của hình người', () => {
    const sim = opened(100, [foe(420), foe(440, 520), foe(400, 410), foe(120)]);
    sim.autoSkill = false;
    sim.run(6000);
    const [a, b, c, back] = sim.enemies();
    expect(targets(sim, 'duongtienSweep')).toEqual(new Set([b.id, c.id]));
    expect(targets(sim, 'duongtienShock')).toEqual(new Set([b.id, c.id]));
    expect(targets(sim, 'duongtienGiantBasic')).toEqual(new Set([a.id]));
    expect(back.hp + hits(sim, 'duongtienCut').filter((e) => e.target === back.id)[0].damage).toBeGreaterThan(back.maxHp * 0.99);
    const swings = sim.log.filter((e): e is Hit => e.type === 'hit' && (e.kind === 'duongtienGiantBasic' || e.kind === 'duongtienChop')).map((e) => e.kind === 'duongtienChop');
    expect(swings.slice(0, 6)).toEqual([false, false, true, false, false, true]);
    expect(hits(sim, 'duongtienBasic')).toHaveLength(0);
    expect(hits(sim, 'duongtienRay')).toHaveLength(0);
  });

  it('Thiên La Địa Võng giật cả đám về trước mặt rồi làm choáng, boss trúng đòn mà đứng yên', () => {
    const c = T.thienla;
    const sim = giant([foe(500, 400), foe(720, 520), { ...foe(600), look: 'shadowBoss' }, foe(40)]);
    const h = sim.hero;
    const [a, b, boss, back] = sim.enemies();
    const bossX = boss.x;
    expect(sim.requestSkill1()).toBe(true);
    sim.run(c.landAt + 30);
    for (const e of [a, b]) {
      // Thân Pháp Tướng to gấp đôi nên kẻ bị giật về đứng cách thêm một quãng.
      expect(e.x - h.x).toBeGreaterThan(0);
      expect(e.x - h.x).toBeLessThan(c.gap + 110);
      expect(e.stunnedUntil).toBeGreaterThan(sim.time + c.stunMs - 100);
    }
    expect(targets(sim, 'duongtienYank')).toEqual(new Set([a.id, b.id, boss.id]));
    expect(Math.abs(boss.x - bossX)).toBeLessThan(40);
    expect(targets(sim, 'duongtienGiantSkill1').has(back.id)).toBe(false);
  });

  it('Di Sơn Trấn Yêu úp núi xuống chỗ địch đang đứng, choáng và làm chậm cả vùng', () => {
    const c = T.dison;
    const sim = giant([foe(620), foe(700, 500), foe(1100)]);
    const [a, b, far] = sim.enemies();
    expect(sim.requestSkill2()).toBe(true);
    // Đích chạy trong lúc núi còn đang nhổ thì chỗ rơi ngắm theo.
    a.x = b.x = 760;
    sim.run(c.hitAt + 30);
    expect(targets(sim, 'duongtienGiantSkill2')).toEqual(new Set([a.id, b.id]));
    for (const e of [a, b]) {
      expect(e.stunnedUntil).toBeGreaterThan(sim.time);
      expect(e.slowedUntil).toBeGreaterThan(sim.time + c.stunMs);
    }
    expect(far.stunnedUntil).toBeLessThanOrEqual(sim.time);
  });

  it('Thiên Cẩu Thực Nhật dừng hình cả sân, đánh mọi kẻ địch và nuốt luôn quái còn ít máu, trừ boss', () => {
    const c = T.thucnhat;
    const sim = giant([foe(420), foe(900, 520), { ...foe(700), look: 'shadowBoss' }]);
    const [full, weak, boss] = sim.enemies();
    for (const e of [weak, boss]) e.hp = Math.round(e.maxHp * (c.devour - 0.02));
    sim.hero.energy = 100;
    sim.hero.cooldowns.ultimate = 0;
    const start = sim.time;
    expect(sim.requestSkill3()).toBe(true);
    sim.run(c.burstAt - 20);
    expect(hits(sim, 'duongtienGiantSkill3')).toHaveLength(0);
    expect(sim.cinematicUntil).toBe(start + c.burstAt + 10);
    sim.run(60);
    expect(targets(sim, 'duongtienGiantSkill3')).toEqual(new Set([full.id, weak.id, boss.id]));
    expect(targets(sim, 'duongtienDevour')).toEqual(new Set([weak.id]));
    expect([full.alive, weak.alive, boss.alive]).toEqual([true, false, true]);
  });

  it('Vạn Pháp Bất Xâm: không choáng, chịu đòn nhẹ hơn, một đòn không lấy quá trần, không mọc khiên', () => {
    const sim = giant();
    const h = sim.hero;
    const [a] = sim.enemies();
    const lost = (mult: number) => {
      h.hp = h.maxHp;
      h.dodgeUntil = h.shield = 0;
      dealDamage(sim, a, h, mult, 'jab');
      return h.maxHp - h.hp;
    };
    a.atk = 400;
    const big = lost(1);
    expect(lost(1000)).toBe(Math.ceil(h.maxHp * T.vanphap.hitCap));
    h.stunnedUntil = h.rootedUntil = sim.time + 5000;
    h.hp = Math.round(h.maxHp * 0.3);
    a.atk = 0;
    sim.run(50);
    expect(Math.max(h.stunnedUntil, h.rootedUntil)).toBeLessThanOrEqual(sim.time);
    expect(h.shield).toBe(0);
    h.giantUntil = undefined;
    a.atk = 400;
    expect(big / lost(1)).toBeCloseTo(1 - T.vanphap.cut, 1);
    expect(lost(1000)).toBe(h.maxHp);
  });

  it('Âm Dương Luân Chuyển: Dương đánh đau hơn, Âm hút máu, đổi pha đều đặn', () => {
    const c = T.amduong;
    const sim = giant();
    const h = sim.hero;
    const [a] = sim.enemies();
    const strike = (phase: number) => {
      h.giantFrom = sim.time - phase * c.every - 50;
      h.hp = Math.round(h.maxHp / 2);
      const was = h.hp;
      dealDamage(sim, h, a, 1, 'duongtienGiantBasic');
      return { dealt: hits(sim, 'duongtienGiantBasic').at(-1)!.damage, healed: h.hp - was };
    };
    const [yang, yin, again] = [0, 1, 2].map(strike);
    expect(yang.dealt / yin.dealt).toBeCloseTo(1 + c.dmg, 2);
    expect(yang.healed).toBe(0);
    expect(yin.healed).toBeCloseTo(yin.dealt * c.heal, -1);
    expect(again).toEqual(yang);
  });

  it('Phong Thần Bảng: hạ một kẻ thì giữ Pháp Tướng lâu thêm và hồi năng lượng, không vượt quá hai mươi giây', () => {
    const { ms, energy } = T.phongthan;
    const sim = giant([foe(420), foe(470, 520), foe(900)]);
    const h = sim.hero;
    const foes = sim.enemies();
    const fell = (i: number) => {
      const e = foes[i];
      h.energy = 20;
      e.hp = 1;
      dealDamage(sim, h, e, 1, 'duongtienSweep');
      expect(e.alive).toBe(false);
    };
    const until = (h.giantUntil = sim.time + 9000);
    fell(0);
    expect(h.giantUntil).toBe(until + ms);
    expect(h.energy).toBe(20 + energy);
    h.giantUntil = sim.time + T.phaptuong.ms - 500;
    fell(1);
    expect(h.giantUntil).toBe(sim.time + T.phaptuong.ms);
  });

  it('trên sân làng và thủ thành cũng đủ ba chiêu: giật quái về, úp núi, chó trời nuốt mặt trời', () => {
    const sim = new DefenseSim({ stage: 20, castleLevel: 25, seed: 3, commander: { heroId: 'duongtien', level: 100 }, autoSkill: false });
    sim.run(9000);
    const st = sim.cmdState!;
    const c = sim.commander!;
    const wait = (ms: number) => {
      sim.run(ms);
      return sim.consumeEvents();
    };
    st.energy = 100;
    expect(sim.requestSkill3()).toBe(true);
    wait(T.thiennhan.duration + 60);
    expect(isGiant(st)).toBe(true);
    const slots = new Set<number>();
    const cues = new Set<string>();
    for (let t = 0; t < 14_000; t += 100) {
      for (const u of sim.enemies()) {
        u.hp = u.maxHp;
        u.x = Math.min(u.x, c.x + 380);
      }
      c.hp = c.maxHp;
      st.energy = 100;
      for (const press of [() => sim.requestSkill1(), () => sim.requestSkill2(), () => sim.requestSkill3()]) press();
      for (const e of wait(100)) {
        if (e.type === 'heroSkill') {
          expect(e.kind).toMatch(/^saint[123]$/);
          slots.add(e.slot!);
        }
        if (e.type === 'heroCue') cues.add(e.cue);
      }
    }
    expect(slots).toEqual(new Set([1, 2, 3]));
    expect(cues.has('chain') && cues.has('mountain')).toBe(true);

    // Bấm chiêu 2 lúc xích còn đang giật: xong chiêu 1 thì úp núi ngay.
    wait(4000);
    Object.assign(st.cooldowns, { skill1: 0, skill2: 0, ultimate: 1e9 });
    expect(st.cast).toBeNull();
    sim.requestSkill1();
    wait(200);
    expect(st.cast?.kind).toMatch(/1$/);
    sim.requestSkill2();
    wait(60);
    expect(st.cast?.kind).toMatch(/1$/);
    wait(st.cast!.end - sim.time + 40);
    expect(st.cast?.kind).toMatch(/2$/);
  });

  it('thân lớn dần rồi thu về, chim ưng bay lên rồi hạ đúng chân đất', () => {
    const c = T.phaptuong;
    const f: GiantForm = {};
    expect(giantSize(f, 500)).toBe(1);
    growGiant(f, 'duongtien', 1000);
    expect([1000, 1000 + c.growMs, 9000].map((t) => giantSize(f, t))).toEqual([1, c.size, c.size]);
    expect(giantSize(f, 1000 + c.growMs / 2)).toBeCloseTo((1 + c.size) / 2);
    shrinkGiant(f, 9000);
    expect([9000, 9000 + c.growMs, 20_000].map((t) => giantSize(f, t))).toEqual([c.size, 1, 1]);
    expect(hoaungLift(T.hoaung.riseAt)).toBe(0);
    expect(hoaungLift(T.hoaung.hitAt)).toBe(0);
    expect(hoaungLift((T.hoaung.riseAt + T.hoaung.hitAt) / 2)).toBe(T.hoaung.peak);
  });

  it('làm Phó tướng cũng hóa Pháp Tướng sau tuyệt chiêu, đổi sang bộ chiêu mới và về hình người khi hết giờ', () => {
    const allies = [{ heroId: 'duongtien', level: 100 }] as const;
    const fights = [
      new BattleSim({ heroId: 'lubu', level: 100, allies, drop: { x: 320, y: 470 }, seed: 33, enemies: [foe(620), foe(700, 420)], timeLimit: 120_000 }),
      new DefenseSim({ stage: 30, castleLevel: 25, commander: { heroId: 'lubu', level: 100 }, allies, seed: 3 }),
    ];
    for (const sim of fights) {
      const sub = () => sim.allyHeroes.find((a) => a.heroId === 'duongtien')!;
      const used = new Set<string>();
      const until = (big: boolean, ms: number) => {
        for (let t = 0; t < ms && !sim.ended && isGiant(sub()) !== big; t += 50) {
          for (const u of [sub(), sim instanceof BattleSim ? sim.hero : sim.commander!]) u.hp = u.maxHp;
          sim.run(50);
          for (const e of sim.consumeAllyEvents()) if (e.type === 'assist' && e.allyId === sub().id && isGiant(sub())) used.add(e.skillId!);
        }
        return isGiant(sub());
      };
      const power = () => formMods(sub(), sim.time).atk;
      expect(until(true, 60_000)).toBe(true);
      expect(power()).toBeCloseTo((1 + T.phaptuong.dmg) * (1 + T.amduong.dmg));
      for (let t = 0; t < 40_000 && used.size < 3; t += 500) until(false, 500);
      // Còn quái để hạ thì Phong Thần Bảng giữ mãi dạng này: rút ngắn cho hết giờ.
      sub().giantUntil = sim.time + 100;
      expect(until(false, 4000)).toBe(false);
      expect(power()).toBe(1);
      expect(used).toEqual(new Set(['thienla', 'dison', 'thucnhat']));
    }
  });

  it('đổi tướng giữa lúc hóa Pháp Tướng: dạng đó đi theo Dương Tiễn sang vai mới', () => {
    const sim = opened(100, undefined, { allies: [{ heroId: 'lubu', level: 100 }] });
    const { giantFrom, giantUntil } = sim.hero;
    expect(sim.selectHero('lubu')).toBe(true);
    expect(isGiant(sim.hero)).toBe(false);
    expect(sim.hero.scale).toBe(1);
    expect(sim.allyHeroes[0]).toMatchObject({ giantFrom, giantUntil });
    expect(sim.selectHero('duongtien')).toBe(true);
    expect(sim.hero).toMatchObject({ giantFrom, giantUntil, scale: T.phaptuong.size });
    expect(isGiant(sim.allyHeroes[0])).toBe(false);
  });
});

describe('Dương Tiễn đấu tay đôi với Kael', () => {
  /** Những chiêu của Dương Tiễn bị Kael rồng gạt, theo từng loại đòn đã trúng. */
  function parried(level: number): Set<AnyHitKind> {
    const out = new Set<AnyHitKind>();
    const sim = duel(level, 1);
    const kael = sim.foeHero!;
    for (const kind of ['duongtienBasic', 'duongtienSkill1', 'duongtienSkill2', 'duongtienQuake', 'duongtienSkill3', 'duongtienCut', 'duongtienRay', 'duongtienGiantBasic', 'duongtienSweep', 'duongtienChop', 'duongtienShock', 'duongtienGiantSkill1', 'duongtienYank', 'duongtienGiantSkill2', 'duongtienGiantSkill3'] as const) {
      for (let i = 0; i < 60; i++) {
        kael.dragon = true;
        kael.hp = kael.maxHp = 1e9;
        kael.dodgeUntil = 0;
        const from = sim.log.length;
        dealDamage(sim, sim.hero, kael, 1, kind);
        if (sim.log.slice(from).some((e) => e.type === 'dodge' && e.parry)) out.add(kind);
      }
    }
    return out;
  }

  it('Kael rồng không gạt được hai tuyệt kỹ và tia mắt, từ cấp 81 chỉ còn gạt được đòn đánh thường', () => {
    const swings = ['duongtienBasic', 'duongtienGiantBasic', 'duongtienSweep', 'duongtienChop', 'duongtienShock'] as const;
    expect(parried(80)).toEqual(new Set([...swings, 'duongtienSkill1', 'duongtienSkill2', 'duongtienQuake', 'duongtienGiantSkill1', 'duongtienYank', 'duongtienGiantSkill2']));
    expect(parried(81)).toEqual(new Set(swings));
  });

});

describe('Dương Tiễn đấu tay đôi ở cấp 100', () => {
  // Chủ game chốt ngày 02/01/2027: không cần ngang Kael. Bài này giữ cho sức hiện có không tụt.
  const others = (Object.keys(HEROES) as HeroId[]).filter((id) => !['duongtien', 'kael', 'nhatthuc'].includes(id));

  it.each(others)('thắng %s ít nhất 5 trên 6 trận', (other) => {
    let won = 0;
    for (let seed = 1; seed <= 3; seed++) {
      for (const left of ['duongtien', other] as const) {
        const sim = duel(100, seed, left, left === other ? 'duongtien' : other);
        sim.run(181_000);
        if ((sim.result!.outcome === 'victory') === (left === 'duongtien')) won++;
      }
    }
    expect(won).toBeGreaterThanOrEqual(5);
  });
});
