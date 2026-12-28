/// <reference types="node" />
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dealDamage } from '../src/battle/arena/combat';
import type { BattleEvent } from '../src/battle/arena/types';
import { AssaultSim } from '../src/battle/assault/AssaultSim';
import { playOut } from '../src/battle/assault/autoRaid';
import { villageSide } from '../src/battle/assault/setup';
import { BattleSim } from '../src/battle/BattleSim';
import { DefenseSim, type DefenseEvent } from '../src/battle/DefenseSim';
import { civTroops } from '../src/config/army';
import { armySpace, suggestArmy, villageHeroLevel, villageLoot, villageSpec, villageTroopLevel } from '../src/config/assault';
import { CIV_ORDER } from '../src/config/civilizations';
import { GIACAT_TUNING } from '../src/config/giacatluong';
import { HANGNGA_TUNING } from '../src/config/hangnga';
import { heroFullArt, ONE_LOOK_IDS, oneLook, type OneLookId } from '../src/config/heroArt';
import { HEROES, heroesOfCiv, heroTierOf, mustWish, rarityOfHero, type HeroId } from '../src/config/heroes';
import { NGUU_TUNING } from '../src/config/nguumavuong';
import { LIENANH_MS, NHAITI_TUNING, tatbaoMult } from '../src/config/nhaiti';
import { kiemtrieuMult, THANHSUONG_TUNING } from '../src/config/thanhsuong';
import { wishHeroPool } from '../src/systems/GachaManager';
import { applyCiv, createDefaultSave, sanitizeV2 } from '../src/systems/SaveManager';

/** Năm tướng của năm nền văn minh, thêm ở bản 0.17.0. */
const FIVE = ONE_LOOK_IDS.filter((id) => !HEROES[id].gachaOnly);
const OLD: HeroId[] = ['wukong', 'lubu', 'chucuoi', 'diepham', 'vanlong', 'megumi'];
const ALL_SHIKI = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true } as const;

/** Bù nhìn: quái thường, máu nhiều, đánh không đau. */
const foe = (x: number, y = 460, hpMult = 5000) => ({ name: 'Bia', look: 'shadowGrunt', hpMult, atkMult: 0, x, y });
const boss = (x: number, y = 460) => ({ ...foe(x, y), look: 'shadowBoss' });

function arena(heroId: OneLookId, level: number, enemies: ReturnType<typeof foe>[], more: Partial<ConstructorParameters<typeof BattleSim>[0]> = {}): BattleSim {
  const sim = new BattleSim({ heroId, level, drop: { x: 300, y: 460 }, startEnergy: 100, seed: 4, enemies, ...more });
  for (const e of sim.enemies()) e.moveSpeed = 0;
  return sim;
}

type Hit = Extract<BattleEvent, { type: 'hit' }>;
const hits = (sim: BattleSim, kind: string): Hit[] => sim.log.filter((e): e is Hit => e.type === 'hit' && e.kind === kind);

describe('Năm tướng mới: dữ liệu', () => {
  it('mỗi nền văn minh có đúng một tướng loại này, đứng sau tướng khởi đầu', () => {
    for (const civ of CIV_ORDER) {
      const list = heroesOfCiv(civ);
      expect(list.filter(oneLook), civ).toHaveLength(1);
      expect(oneLook(list[0]), civ).toBe(false);
    }
  });

  it('đủ 7 chiêu mở đúng mốc bậc, có đủ tranh chiêu, tranh trận và chân dung', () => {
    for (const id of ONE_LOOK_IDS) {
      const def = HEROES[id];
      expect(def.skills.map((s) => s.unlockLevel), id).toEqual([1, 1, 21, 41, 61, 81, 100]);
      // Bậc nào cũng mở ít nhất một chiêu, để thẻ Thức tỉnh luôn có hình.
      for (let t = 1; t <= 5; t++) expect(def.skills.some((s) => heroTierOf(s.unlockLevel, def) === t), `${id} bậc ${t}`).toBe(true);
      const files = [def.portrait(1), heroFullArt(id), `assets/heroes/${id}/t1.webp`, `assets/heroes/${id}/skills_t1.webp`, ...def.skills.map((s) => s.icon)];
      for (const f of files) expect(existsSync(`public/${f}`), f).toBe(true);
      expect(new Set([1, 2, 3, 4, 5].map(def.portrait)).size, id).toBe(1);
    }
  });

  it('độ hiếm cố định theo từng tướng, không lên theo bậc tiến hóa', () => {
    const rank = (id: HeroId) => [1, 3, 5].map((t) => rarityOfHero(id, t).name);
    expect(rank('thanhsuong')).toEqual(['Hiếm', 'Hiếm', 'Hiếm']);
    expect(rank('nguumavuong')).toEqual(['Sử thi', 'Sử thi', 'Sử thi']);
    expect(rank('hangnga')).toEqual(['Sử thi', 'Sử thi', 'Sử thi']);
    expect(rank('nhaiti')).toEqual(['Huyền thoại', 'Huyền thoại', 'Huyền thoại']);
    expect(rank('giacatluong')).toEqual(['Huyền thoại', 'Huyền thoại', 'Huyền thoại']);
    expect(rank('lubu')).toEqual(['Phổ thông', 'Sử thi', 'Thần thoại']);
  });

  it('chọn nền văn minh không được tặng năm tướng này, muốn có phải quay ở Giếng Ước', () => {
    expect(FIVE).toHaveLength(5);
    for (const id of FIVE) {
      expect(mustWish(id), id).toBe(true);
      expect(wishHeroPool(), id).toContain(id);
    }
    for (const civ of [null, ...CIV_ORDER]) {
      const fresh = createDefaultSave(1000, civ).heroes;
      expect(Object.keys(fresh.roster).filter((id) => mustWish(id as HeroId)), String(civ)).toEqual([]);
      expect(fresh.team[0], String(civ)).toBeTruthy();
    }
  });

  /** Bản lưu Tam Quốc như bản 0.17.0 để lại: Gia Cát Lượng được tặng sẵn, chưa có trong danh sách đã quay ra. */
  const gifted = (level: number, xp: number, team: (string | null)[] = ['lubu', 'giacatluong', null, null, null]) => {
    const s = createDefaultSave(1000, 'tamquoc');
    s.heroes = { roster: { lubu: { level: 44, xp: 12 }, giacatluong: { level, xp } }, team };
    return sanitizeV2(JSON.parse(JSON.stringify(s)), 2000)!;
  };

  it('bản lưu 0.17.0: tướng được tặng mà chưa đụng tới thì bỏ, đội hình trống chỗ đó', () => {
    const s = gifted(1, 0);
    expect(s.heroes.roster).toEqual({ lubu: { level: 44, xp: 12 } });
    expect(s.heroes.team).toEqual(['lubu', null, null, null, null]);
    expect(s.gacha!.unlocked).toEqual([]);
    expect(gifted(1, 0, ['giacatluong', null, null, null, null]).heroes.team[0]).toBe('lubu');
    // Đang để Gia Cát Lượng dẫn đầu: Lữ Bố lên thay, không để ô dẫn đầu trống.
    expect(gifted(1, 0, ['giacatluong', null, 'lubu', null, null]).heroes.team).toEqual(['lubu', null, null, null, null]);
    // Ô đầu do người chơi tự để trống thì giữ nguyên.
    expect(gifted(1, 0, [null, 'lubu', null, null, null]).heroes.team).toEqual([null, 'lubu', null, null, null]);
  });

  it('bản lưu 0.17.0: tướng đã nuôi thì giữ nguyên cấp, mở lại bao nhiêu lần cũng còn', () => {
    for (const [level, xp] of [[9, 0], [1, 35]]) {
      let s = gifted(level, xp);
      for (let i = 0; i < 2; i++) {
        expect(s.heroes.roster.giacatluong).toEqual({ level, xp });
        expect(s.heroes.team).toEqual(['lubu', 'giacatluong', null, null, null]);
        expect(s.gacha!.unlocked).toEqual(['giacatluong']);
        s = sanitizeV2(JSON.parse(JSON.stringify(s)), 3000)!;
      }
      expect(applyCiv(s, 'longtoc').heroes.roster.giacatluong).toEqual({ level, xp });
    }
  });

  it('tướng của nền khác nằm lạc trong bản lưu thì vẫn bị bỏ, dù đã lên cấp', () => {
    const s = createDefaultSave(1000, 'longtoc');
    s.heroes.roster.giacatluong = { level: 30, xp: 0 };
    s.heroes.roster.nhaiti = { level: 30, xp: 0 };
    const back = sanitizeV2(JSON.parse(JSON.stringify(s)), 2000)!;
    expect(back.heroes.roster.giacatluong).toBeUndefined();
    expect(back.heroes.roster.nhaiti).toEqual({ level: 30, xp: 0 });
  });
});

describe('Ngưu Ma Vương', () => {
  it('Man Ngưu Xung Trận đẩy quái đi theo sừng, boss thì chặn được cú húc', () => {
    const push = (e: ReturnType<typeof foe>) => {
      const sim = arena('nguumavuong', 30, [e]);
      const target = sim.enemies()[0];
      const x0 = target.x;
      expect(sim.requestSkill1()).toBe(true);
      sim.run(NGUU_TUNING.manngu.duration);
      expect(hits(sim, 'nguumavuongSkill1')).toHaveLength(1);
      expect(target.x).toBeGreaterThan(sim.hero.x);
      return target.x - x0;
    };
    expect(push(foe(420))).toBeGreaterThan(80);
    expect(push(boss(460))).toBe(0);
  });

  it('Bình Thiên Hống kéo quái trong tầm về đánh mình và giảm sát thương nhận vào', () => {
    const sim = arena('nguumavuong', 30, [foe(400), foe(470), foe(1100)]);
    const [a, b, far] = sim.enemies();
    const lost = () => {
      const h = sim.hero;
      h.hp = h.maxHp;
      dealDamage(sim, far, h, 1, 'jab');
      return h.maxHp - h.hp;
    };
    far.atk = 200;
    const before = lost();
    expect(sim.requestSkill2()).toBe(true);
    sim.run(NGUU_TUNING.binhthienhong.hitAt + 60);
    for (const e of [a, b]) {
      expect(e.tauntBy).toBe(sim.hero.id);
      expect(e.tauntUntil).toBeGreaterThan(sim.time);
    }
    expect(far.tauntUntil ?? 0).toBe(0);
    expect(lost() / before).toBeCloseTo(1 - NGUU_TUNING.binhthienhong.guardCut, 1);
  });

  it('Bình Thiên Đại Thánh: đủ đòn thì cú côn kế tiếp dậm nứt đất rồi đếm lại từ đầu', () => {
    const sim = arena('nguumavuong', 100, [foe(390), foe(450)]);
    sim.hero.passiveStacks = NGUU_TUNING.binhthien.hits;
    sim.run(1500);
    expect(new Set(hits(sim, 'nguumavuongQuake').map((e) => e.target)).size).toBe(2);
    expect(sim.hero.passiveStacks).toBeLessThan(NGUU_TUNING.binhthien.hits);
  });
});

describe('Nhai Tí', () => {
  it('Ảnh Tập hiện ra sau lưng đích và luôn chí mạng', () => {
    const sim = arena('nhaiti', 10, [foe(560)]);
    const target = sim.enemies()[0];
    expect(sim.requestSkill1()).toBe(true);
    sim.run(NHAITI_TUNING.anhtap.hitAt + 40);
    expect(sim.hero.x).toBeGreaterThan(target.x);
    expect(sim.hero.facing).toBe(-1);
    expect(hits(sim, 'nhaitiSkill1').map((e) => e.crit)).toEqual([true]);
  });

  it('hạ gục bằng Ảnh Tập thì hồi máu và dùng lại được ngay', () => {
    const after = (hp: number) => {
      const sim = arena('nhaiti', 10, [foe(560), foe(900)]);
      sim.enemies()[0].hp = hp;
      sim.hero.hp = Math.round(sim.hero.maxHp / 2);
      sim.requestSkill1();
      sim.run(NHAITI_TUNING.anhtap.duration + 300);
      return { ready: sim.hero.cooldowns.skill1 <= sim.time, up: sim.hero.hp / sim.hero.maxHp };
    };
    expect(after(1)).toMatchObject({ ready: true });
    expect(after(1).up).toBeCloseTo(0.5 + NHAITI_TUNING.anhtap.killHealPct, 2);
    expect(after(1e9)).toMatchObject({ ready: false });
  });

  it('Liên Ảnh Trảm chém đủ năm nhát, chia đều cho các đích, trong lúc lướt không trúng đòn', () => {
    const sim = arena('nhaiti', 30, [foe(420), foe(480, 480)]);
    expect(sim.requestSkill2()).toBe(true);
    sim.run(200);
    const h = sim.hero;
    const hp = h.hp;
    sim.enemies()[0].atk = 500;
    dealDamage(sim, sim.enemies()[0], h, 1, 'jab');
    expect(h.hp).toBe(hp);
    sim.run(LIENANH_MS);
    const cuts = hits(sim, 'nhaitiSkill2').map((e) => e.target);
    expect(cuts).toHaveLength(NHAITI_TUNING.lienanh.hops);
    const count = [...new Set(cuts)].map((id) => cuts.filter((x) => x === id).length);
    expect(Math.max(...count) - Math.min(...count)).toBeLessThanOrEqual(1);
  });

  it('Nhai Tí Tất Báo càng nặng khi đích càng ít máu, số lạ vẫn ra hệ số hợp lệ', () => {
    const c = NHAITI_TUNING.tatbao;
    expect(tatbaoMult(1)).toBeCloseTo(c.mult);
    expect(tatbaoMult(0)).toBeCloseTo(c.mult * (1 + c.missingBonus));
    expect(tatbaoMult(0.3)).toBeGreaterThan(tatbaoMult(0.7));
    expect(tatbaoMult(-4)).toBe(tatbaoMult(0));
    expect(tatbaoMult(9)).toBe(tatbaoMult(1));
  });
});

describe('Gia Cát Lượng', () => {
  it('Mượn Gió Đông thổi lùi quái, boss đứng yên', () => {
    const sim = arena('giacatluong', 30, [foe(430), boss(700)]);
    const [a, b] = sim.enemies();
    const x0 = [a.x, b.x];
    expect(sim.requestSkill1()).toBe(true);
    sim.run(GIACAT_TUNING.giodong.duration);
    expect(a.x - x0[0]).toBeGreaterThan(GIACAT_TUNING.giodong.pushPx * 0.9);
    expect(b.x).toBe(x0[1]);
    expect(hits(sim, 'giacatluongSkill1')).toHaveLength(2);
  });

  it('Bát Trận Đồ trói chân quái bước vào, đánh theo nhịp cho tới khi tan', () => {
    const c = GIACAT_TUNING.battran;
    const sim = arena('giacatluong', 30, [foe(560)]);
    expect(sim.requestSkill2()).toBe(true);
    sim.run(c.openAt + 60);
    expect(sim.enemies()[0].snareUntil).toBeGreaterThan(sim.time);
    sim.run(c.lastMs + 1000);
    expect(hits(sim, 'giacatluongTrap')).toHaveLength(c.lastMs / c.tickMs);
  });

  it('Thất Tinh Đăng: còn đèn thì đòn chí tử chỉ làm tắt một ngọn, hết đèn thì gục', () => {
    const c = GIACAT_TUNING.thattinh;
    const sim = arena('giacatluong', 70, [foe(560)]);
    const [e] = sim.enemies();
    e.atk = 1e7;
    expect(sim.requestSkill3()).toBe(true);
    sim.run(c.lightAt + 40);
    const h = sim.hero;
    expect(h.lamps).toBe(c.lamps);
    const kill = () => {
      h.dodgeUntil = 0;
      h.shield = 0;
      dealDamage(sim, e, h, 1, 'jab');
    };
    for (let left = c.lamps - 1; left >= 0; left--) {
      kill();
      expect(h.alive).toBe(true);
      expect(h.lamps).toBe(left);
    }
    kill();
    expect(h.alive).toBe(false);
  });
});

describe('Hằng Nga', () => {
  const mates = [{ heroId: 'lubu', level: 80 }, { heroId: 'wukong', level: 80 }] as const;

  it('Ánh Trăng Rằm hồi máu cho cả đội', () => {
    const sim = arena('hangnga', 30, [foe(560)], { allies: mates });
    const team = [sim.hero, ...sim.allyHeroes];
    for (const f of team) f.hp = Math.round(f.maxHp * 0.6);
    const was = team.map((f) => f.hp / f.maxHp);
    expect(sim.requestSkill1()).toBe(true);
    sim.run(HANGNGA_TUNING.trangram.hitAt + 40);
    team.forEach((f, i) => expect(f.hp / f.maxHp - was[i]).toBeGreaterThanOrEqual(HANGNGA_TUNING.trangram.healPct - 0.002));
  });

  it('Thỏ Ngọc Giã Thuốc phủ khiên và Chiến ý cho cả đội', () => {
    const sim = arena('hangnga', 30, [foe(560)], { allies: mates });
    expect(sim.requestSkill2()).toBe(true);
    sim.run(HANGNGA_TUNING.thongoc.pounds[2] + 40);
    for (const f of [sim.hero, ...sim.allyHeroes]) {
      expect(f.wardHp).toBeGreaterThan(0);
      expect(f.rallyUntil).toBeGreaterThan(sim.time);
    }
  });

  it('Linh Dược Trường Sinh gọi Phó tướng gục sau cùng đứng dậy', () => {
    const sim = arena('hangnga', 70, [foe(560)], { allies: mates });
    const [a, b] = sim.allyHeroes;
    for (const [f, at] of [[a, 10], [b, 20]] as const) {
      f.alive = false;
      f.hp = 0;
      f.deadAt = at;
    }
    expect(sim.requestSkill3()).toBe(true);
    sim.run(HANGNGA_TUNING.linhduoc.healAt + 40);
    expect([a.alive, b.alive]).toEqual([false, true]);
    expect(b.hp / b.maxHp).toBeGreaterThanOrEqual(HANGNGA_TUNING.linhduoc.reviveHpPct - 0.01);
  });

  it('Trăng Tròn Viên Mãn: máu hồi thừa thành khiên, không vượt mức trần', () => {
    const ward = (level: number) => {
      const sim = arena('hangnga', level, [foe(560)]);
      sim.requestSkill1();
      sim.run(HANGNGA_TUNING.trangram.hitAt + 40);
      return (sim.hero.wardHp ?? 0) / sim.hero.maxHp;
    };
    expect(ward(99)).toBe(0);
    expect(ward(100)).toBeGreaterThan(0);
    expect(ward(100)).toBeLessThanOrEqual(HANGNGA_TUNING.trangtron.wardCapPct + 0.001);
  });
});

describe('Thanh Sương', () => {
  it('đứng xa bắn, mỗi đòn trúng thêm một tầng Kiếm Ý tới mức đầy, tầng càng nhiều đánh càng nhanh', () => {
    const sim = arena('thanhsuong', 60, [foe(600)]);
    const slow = sim.attackSpeed(sim.hero);
    let near = Infinity;
    for (let i = 0; i < 120; i++) {
      sim.run(100);
      near = Math.min(near, Math.abs(sim.enemies()[0].x - sim.hero.x));
    }
    expect(near).toBeGreaterThan(200);
    expect(sim.hero.pearl).toBe(THANHSUONG_TUNING.kiemy.max);
    expect(sim.attackSpeed(sim.hero)).toBeGreaterThan(slow);
  });

  it('Ngự Kiếm Hồi Phong nhảy lùi, đứng sát thì trúng cả ba kiếm', () => {
    const sim = arena('thanhsuong', 10, [foe(350)]);
    const x0 = sim.hero.x;
    expect(sim.requestSkill1()).toBe(true);
    sim.run(THANHSUONG_TUNING.hoiphong.duration);
    expect(x0 - sim.hero.x).toBeGreaterThan(THANHSUONG_TUNING.hoiphong.backDist * 0.8);
    expect(hits(sim, 'thanhsuongSkill1')).toHaveLength(THANHSUONG_TUNING.hoiphong.swords);
  });

  it('Kiếm Triều tiêu hết Kiếm Ý, trúng lượt đi và lượt về, càng nhiều tầng càng đau', () => {
    const wave = (pearl: number) => {
      const sim = arena('thanhsuong', 60, [foe(520)]);
      sim.hero.pearl = pearl;
      expect(sim.requestSkill2()).toBe(true);
      sim.run(40);
      expect(sim.hero.pearl).toBe(0);
      sim.run(THANHSUONG_TUNING.kiemtrieu.duration);
      const h = hits(sim, 'thanhsuongSkill2');
      expect(h).toHaveLength(2);
      return h[0].damage;
    };
    expect(wave(8)).toBeGreaterThan(wave(0) * 2);
    expect(kiemtrieuMult(99)).toBe(kiemtrieuMult(THANHSUONG_TUNING.kiemy.max));
    expect(kiemtrieuMult(Number.NaN)).toBe(kiemtrieuMult(0));
  });

  it('Kiếm Tâm Thông Minh: Kiếm Ý đầy thì phi kiếm xuyên qua kẻ đứng sau', () => {
    const pierced = (pearl: number) => {
      const sim = arena('thanhsuong', 100, [foe(520), foe(640)]);
      sim.hero.pearl = pearl;
      sim.run(700);
      return hits(sim, 'thanhsuongPierce').length;
    };
    expect(pierced(THANHSUONG_TUNING.kiemy.max)).toBeGreaterThan(0);
    expect(pierced(0)).toBe(0);
  });
});

describe('Năm tướng mới trong mọi loại trận', () => {
  it.each(ONE_LOOK_IDS)('%s dẫn quân ở Bảo vệ thành: tung đủ ba chiêu, đòn của chiêu nào mang số chiêu đó', (heroId) => {
    const play = () => {
      const s = new DefenseSim({ stage: 15, castleLevel: 14, seed: 3, commander: { heroId, level: 70 }, autoSkill: true });
      const cast = new Set<number>();
      const hit = new Set<number>();
      let dealt = 0;
      while (!s.ended && s.time < 60_000) {
        s.run(100);
        for (const e of s.consumeEvents() as DefenseEvent[]) {
          if (e.type === 'heroSkill' && e.slot) cast.add(e.slot);
          if (e.type !== 'hit' || e.attacker !== s.commander!.id) continue;
          hit.add(e.slot ?? 0);
          dealt += e.damage;
          expect(Number.isFinite(e.damage)).toBe(true);
        }
      }
      return { cast: [...cast].sort(), hit: [...hit].sort(), dealt, t: s.time };
    };
    const r = play();
    expect(r.cast).toEqual([1, 2, 3]);
    expect(r.hit).toEqual([0, 1, 2, 3]);
    // Cùng hạt giống thì trận lặp lại y hệt.
    expect(play()).toEqual(r);
  });

  it('cả năm cùng một đội đánh trọn một ngôi làng', () => {
    const no = 12;
    const kinds = civTroops('tamquoc').map((d) => d.kind);
    const sim = new AssaultSim({
      ...villageSide(villageSpec(no, 'tamquoc')),
      army: suggestArmy(kinds, armySpace([no, no])),
      troopLevels: Array(30).fill(villageTroopLevel(no)),
      squad: FIVE.map((heroId) => ({ heroId, level: villageHeroLevel(no) })),
      loot: villageLoot(no),
      autoSkill: true,
    });
    playOut(sim);
    expect(sim.ended).toBe(true);
    expect(sim.raidResult!.stars).toBe(3);
    for (const u of sim.units) expect(Number.isFinite(u.hp) && Number.isFinite(u.x) && Number.isFinite(u.y)).toBe(true);
  });

  it('làm Phó tướng ở Đấu trường: tướng nào cũng gây sát thương', () => {
    const sim = new BattleSim({
      heroId: 'lubu',
      level: 90,
      drop: { x: 300, y: 460 },
      seed: 4,
      autoSkill: true,
      enemies: [foe(520), foe(600, 420), foe(660, 500)],
      allies: ONE_LOOK_IDS.slice(0, 4).map((heroId) => ({ heroId, level: 90 })),
    });
    const hurt = new Set<HeroId>();
    for (let i = 0; i < 200; i++) {
      sim.run(100);
      for (const e of sim.allyQueue.splice(0)) if (e.type === 'hit') hurt.add(e.heroId);
    }
    expect(hurt.size).toBe(4);
  });

  it('càng hiếm càng mạnh khi đấu tay đôi với tướng cũ cùng cấp', () => {
    const rate = (me: OneLookId) => {
      let won = 0;
      let n = 0;
      for (const level of [35, 75, 100]) {
        for (const heroId of OLD) {
          const s = new BattleSim({ heroId: me, level, drop: { x: 320, y: 470 }, duel: true, autoSkill: true, shikigami: ALL_SHIKI, enemyHero: { heroId, level, x: 860, y: 470 }, seed: 5 });
          s.run(181_000);
          expect(s.ended, `${me} - ${heroId} cấp ${level}`).toBe(true);
          if (s.result!.outcome === 'victory') won++;
          n++;
        }
      }
      return won / n;
    };
    const by = (rank: number) => {
      const ids = ONE_LOOK_IDS.filter((id) => HEROES[id].rank === rank);
      return ids.reduce((s, id) => s + rate(id), 0) / ids.length;
    };
    const [rare, epic, legendary] = [by(2), by(3), by(4)];
    expect(rare).toBeLessThan(epic);
    expect(epic).toBeLessThan(legendary);
    // Không tướng nào thắng mọi trận: độ hiếm cao vẫn phải biết đánh.
    expect(legendary).toBeLessThan(0.85);
  });
});
