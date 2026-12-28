/// <reference types="node" />
/**
 * Kiểm thử "bản ghi vàng" cho hai mô phỏng trận (`BattleSim`, `DefenseSim`).
 *
 * Mỗi kịch bản chạy một trận cố định hạt giống, bấm chiêu theo lịch định sẵn, rồi băm toàn bộ sự kiện
 * và trạng thái các đơn vị theo từng nhịp. Bản băm được lưu trong tệp snapshot, nên khi tách tệp hay
 * dời mã mà làm đổi dù chỉ một con số trong trận, kiểm thử này sẽ báo.
 *
 * Khi cố ý đổi lối đánh (số liệu, chiêu mới…), chạy `npx vitest run tests/simGolden.test.ts -u` để ghi lại bản băm.
 * Muốn xem chỗ lệch: đặt biến môi trường `GOLDEN_DUMP=<thư mục>` để ghi toàn bộ dấu vết ra tệp rồi so sánh.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BattleSim, type BattleConfig } from '../src/battle/BattleSim';
import { DefenseSim, type DefenseConfig } from '../src/battle/DefenseSim';
import type { CivId } from '../src/config/civilizations';
import type { ItemId } from '../src/config/equipment';
import type { HeroId } from '../src/config/heroes';
import { laneFoeOfSiege } from '../src/config/lane';

/** Bản ghi vàng chỉ chạy bảy tướng cũ. Năm tướng một bộ tranh có bài kiểm thử riêng (`newHeroes.test.ts`). */
const HERO_IDS: HeroId[] = ['kael', 'wukong', 'lubu', 'chucuoi', 'diepham', 'vanlong', 'megumi'];
const CIV_OF: Record<HeroId, CivId> = {
  kael: 'longtoc',
  wukong: 'hoaquason',
  lubu: 'tamquoc',
  chucuoi: 'nguyettoc',
  diepham: 'hoangco',
  vanlong: 'longtoc',
  megumi: 'tamquoc',
  nguumavuong: 'hoaquason',
  nhaiti: 'longtoc',
  giacatluong: 'tamquoc',
  hangnga: 'nguyettoc',
  thanhsuong: 'hoangco',
  duongtien: 'hoangco',
};
const ITEM_OF: Record<HeroId, ItemId> = {
  kael: 'loichuy',
  wukong: 'bangphach',
  lubu: 'hacnhatrao',
  chucuoi: 'camlo',
  diepham: 'kimcanglinh',
  vanlong: 'xadoctien',
  megumi: 'phuonghoang',
  nguumavuong: 'loichuy',
  nhaiti: 'loichuy',
  giacatluong: 'loichuy',
  hangnga: 'loichuy',
  thanhsuong: 'loichuy',
  duongtien: 'loichuy',
};
const ALL_SHIKI = { divineDogs: true, toad: true, nue: true, maxElephant: true, roundDeer: true, mahoraga: true } as const;

/** Hai Phó tướng kế bên trong danh sách, để mọi tướng đều có lúc làm Phó tướng. */
function alliesOf(id: HeroId, level = 50) {
  const i = HERO_IDS.indexOf(id);
  return [HERO_IDS[(i + 1) % HERO_IDS.length], HERO_IDS[(i + 2) % HERO_IDS.length]].map((heroId) => ({ heroId, level }));
}

/** Chuỗi JSON ổn định: bỏ hàm, cắt vòng tham chiếu, đổi Map/Set thành mảng. */
function stable(value: unknown): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(value, (_k, v) => {
    if (typeof v === 'function') return undefined;
    if (typeof v === 'number' && !Number.isFinite(v)) return String(v);
    if (v && typeof v === 'object') {
      if (seen.has(v)) return '[vong]';
      seen.add(v);
      if (v instanceof Map) return { map: [...v.entries()] };
      if (v instanceof Set) return { set: [...v.values()] };
    }
    return v;
  });
}

class Trace {
  private readonly parts: string[] = [];
  private readonly hash = createHash('sha256');
  constructor(private readonly name: string) {}
  add(label: string, value: unknown): void {
    const line = `${label} ${stable(value)}`;
    this.hash.update(line).update('\n');
    if (process.env.GOLDEN_DUMP) this.parts.push(line);
  }
  digest(): string {
    if (process.env.GOLDEN_DUMP) {
      mkdirSync(process.env.GOLDEN_DUMP, { recursive: true });
      writeFileSync(join(process.env.GOLDEN_DUMP, `${this.name}.txt`), this.parts.join('\n'));
    }
    return this.hash.digest('hex').slice(0, 24);
  }
}

/** Gọi một hàm điều khiển nếu mô phỏng có (để một lịch bấm dùng được cho cả hai mô phỏng). */
function press(sim: object, method: string, ...args: unknown[]): unknown {
  const fn = (sim as Record<string, unknown>)[method];
  return typeof fn === 'function' ? (fn as (...a: unknown[]) => unknown).apply(sim, args) : undefined;
}

/** Lịch bấm: mỗi nhịp 100 ms, cứ vài nhịp bấm một nút, xoay vòng qua mọi nút điều khiển. */
const SCHEDULE: [string, ...unknown[]][] = [
  ['requestSkill1'],
  ['requestSkill2'],
  ['requestCombo'],
  ['requestSkill3'],
  ['requestUltimate'],
  ['summon', 0],
  ['requestTransform'],
  ['requestItem'],
  ['setMoveVector', 1, 0],
  ['setMoveVector', 0, 0],
  ['requestShiki', 'toad'],
  ['requestChannel'],
  ['summon', 2],
  ['togglePilotMahoraga'],
  ['requestMahoragaSkill', 1],
  ['togglePilotMahoraga'],
  ['hireMiner'],
  ['triggerOrder', 0],
  ['requestSkill1'],
  ['requestSkill3'],
  ['cycleHero'],
  ['requestSkill2'],
  ['requestUltimate'],
  ['cycleHero'],
];

function drive(sim: object, step: number, every: number): void {
  if (step % every !== 0) return;
  const [method, ...args] = SCHEDULE[(step / every) % SCHEDULE.length];
  press(sim, method, ...args);
}

function unitState(u: unknown): unknown {
  return u;
}

function runDefense(name: string, cfg: DefenseConfig, ms: number, every = 7): { hash: string; outcome: string; time: number } {
  const sim = new DefenseSim(cfg);
  const trace = new Trace(name);
  let step = 0;
  while (!sim.ended && sim.time < ms) {
    drive(sim, step, every);
    sim.run(100);
    step++;
    trace.add('ev', sim.consumeEvents());
    trace.add('ally', sim.consumeAllyEvents());
    trace.add('guard', sim.consumeGuardEvents());
    if (step % 10 === 0) {
      trace.add('units', sim.units.map(unitState));
      trace.add('cmd', { st: sim.cmdState, allies: sim.allyHeroes, clones: sim.clones, castle: sim.castle, enemyCastle: sim.enemyCastle });
    }
  }
  trace.add('result', sim.result);
  trace.add('end', { time: sim.time, wave: sim.wave, summoned: sim.summoned, defeated: sim.defeated });
  return { hash: trace.digest(), outcome: sim.result?.outcome ?? 'running', time: sim.time };
}

function runBattle(name: string, cfg: BattleConfig, ms: number, every = 7): { hash: string; outcome: string; time: number } {
  const sim = new BattleSim(cfg);
  const trace = new Trace(name);
  let logAt = 0;
  let step = 0;
  while (!sim.ended && sim.time < ms) {
    drive(sim, step, every);
    sim.run(100);
    step++;
    trace.add('log', sim.log.slice(logAt));
    logAt = sim.log.length;
    if (step % 10 === 0) trace.add('units', { units: sim.units, allies: sim.allyHeroes });
  }
  trace.add('result', sim.result);
  return { hash: trace.digest(), outcome: sim.result?.outcome ?? 'running', time: sim.time };
}

describe('Bản ghi vàng: Bảo vệ thành và Công thành (DefenseSim)', () => {
  for (const heroId of HERO_IDS) {
    it(`${heroId}: Bảo vệ thành, có Phó tướng và trang bị`, () => {
      const r = runDefense(`def-${heroId}`, {
        stage: 3,
        castleLevel: 10,
        seed: 11,
        commander: { heroId, level: 60 },
        autoSkill: true,
        allies: alliesOf(heroId),
        items: [{ id: ITEM_OF[heroId], stars: 2, owner: heroId }],
        shikigami: ALL_SHIKI,
        economy: true,
      }, 70_000);
      expect(r).toMatchSnapshot();
    });

    it(`${heroId}: Tử thủ vô tận, bấm tay`, () => {
      const r = runDefense(`endless-${heroId}`, {
        mode: 'endless',
        stage: 4,
        castleLevel: 12,
        seed: 5,
        commander: { heroId, level: 80, unlockAllSkills: true, startEnergy: 100 },
        shikigami: ALL_SHIKI,
      }, 45_000, 3);
      expect(r).toMatchSnapshot();
    });

    it(`${heroId}: Công thành vào phe địch`, () => {
      const r = runDefense(`siege-${heroId}`, {
        mode: 'siege',
        stage: 3,
        castleLevel: 10,
        seed: 7,
        commander: { heroId, level: 70 },
        autoSkill: true,
        foeCiv: CIV_OF[heroId],
        allies: alliesOf(heroId, 60),
        shikigami: ALL_SHIKI,
      }, 60_000);
      expect(r).toMatchSnapshot();
    });

    it(`${heroId}: trận đường thẳng có mỏ vàng`, () => {
      const r = runDefense(`lane-${heroId}`, {
        stage: 2,
        castleLevel: 10,
        seed: 3,
        commander: { heroId, level: 60 },
        autoSkill: true,
        lane: laneFoeOfSiege(5, 0, CIV_OF[heroId]),
        allies: alliesOf(heroId),
        items: [{ id: ITEM_OF[heroId], stars: 1, owner: heroId }],
      }, 60_000, 5);
      expect(r).toMatchSnapshot();
    });
  }
});

describe('Bản ghi vàng: Đấu trường (BattleSim)', () => {
  for (const heroId of HERO_IDS) {
    const foe = HERO_IDS[(HERO_IDS.indexOf(heroId) + 3) % HERO_IDS.length];

    it(`${heroId}: Luyện tập, tự đánh`, () => {
      const r = runBattle(`arena-${heroId}`, {
        heroId,
        level: 60,
        drop: { x: 320, y: 470 },
        seed: 9,
        autoSkill: true,
        allies: alliesOf(heroId),
        items: [{ id: ITEM_OF[heroId], stars: 2, owner: heroId }],
        shikigami: ALL_SHIKI,
      }, 60_000);
      expect(r).toMatchSnapshot();
    });

    it(`${heroId}: đấu tướng địch có tiếp viện`, () => {
      const r = runBattle(`foe-${heroId}`, {
        heroId,
        level: 70,
        drop: { x: 320, y: 470 },
        seed: 4,
        autoSkill: true,
        unlockAllSkills: true,
        enemyHero: { heroId: foe, level: 70, x: 900, y: 470 },
        enemyTroops: [{ kind: 0, level: 3, x: 950, y: 420 }, { kind: 2, level: 3, x: 980, y: 520 }],
        waves: [{ enemyTroops: [{ kind: 1, level: 4, x: 1000, y: 470 }] }],
        goldEconomy: true,
        shikigami: ALL_SHIKI,
      }, 60_000, 4);
      expect(r).toMatchSnapshot();
    });

    it(`${heroId}: bấm tay mọi chiêu trước bao cát rất trâu`, () => {
      const r = runBattle(`dummy-${heroId}`, {
        heroId,
        level: 90,
        drop: { x: 320, y: 470 },
        seed: 6,
        unlockAllSkills: true,
        startEnergy: 100,
        enemies: [
          { name: 'Bóng võ sinh', look: 'shadow', hpMult: 400, atkMult: 0.1, x: 700, y: 430 },
          { name: 'Bóng võ sinh', look: 'shadow', hpMult: 400, atkMult: 0.1, x: 760, y: 530 },
          { name: 'Bóng giáo đầu', look: 'shadowBoss', hpMult: 900, atkMult: 0.15, x: 900, y: 480 },
        ],
        troopLevels: [3, 3, 3, 3, 3, 3, 3, 3],
        shikigami: ALL_SHIKI,
      }, 60_000, 2);
      expect(r).toMatchSnapshot();
    });

    it(`${heroId}: đối luyện với chính tướng của mình`, () => {
      const r = runBattle(`duel-${heroId}`, {
        heroId,
        level: 50,
        drop: { x: 320, y: 470 },
        seed: 2,
        duel: true,
        enemyHero: { heroId: foe, level: 50, x: 900, y: 470 },
        damageSpread: 0.08,
        shikigami: ALL_SHIKI,
      }, 50_000, 3);
      expect(r).toMatchSnapshot();
    });
  }
});
