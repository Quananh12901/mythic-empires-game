/**
 * Quân địch của từng trận trực diện: ải của Vượt ải, tầng tháp, ô đất Lãnh thổ, và hai phe ở Thử trận. Đội quân lấy nguyên từ config của từng chế độ
 * (chỗ đứng ghi theo sân ngang cũ), ở đây đổi sang chỗ đứng và sức trên sân làng trống. Không đụng tới Phaser.
 */
import { adventureEnemies, adventureStage } from '../../config/campaign';
import { BOSS_IDS, isBossId } from '../../config/bosses';
import { enemyBuffFor } from '../../config/enemyBuff';
import { FIELD, fieldBoss, SANDBOX, sandboxFoe, type FieldLayout, type FieldSpot } from '../../config/field';
import { FOREST_UNITS, withSummons, type ForestUnitId } from '../../config/forest';
import { heroStats, type HeroId } from '../../config/heroes';
import { computeTeamSynergy } from '../../config/teamSynergy';
import { isBeast, type BeastId } from '../../config/tide';
import { TILE_WAVE_TIME_MS, tileArmy, tileOpening, tileWaves, type TileDef, type TileWave } from '../../config/territory';
import { towerEnemies, towerLevel } from '../../config/tower';
import type { FieldBeast, FieldSpec, FieldStats, FieldTroop, FieldWave } from './field';

/** Quái ghi theo sân ngang cũ. */
interface OldFoe {
  forest: ForestUnitId;
  hpMult: number;
  atkMult: number;
  x: number;
  y: number;
}

/** Đổi chỗ đứng trên sân ngang cũ (px) sang chỗ đứng trong vùng của địch. */
const oldSpot = (p: { x: number; y: number }): FieldSpot => ({
  along: Math.max(FIELD.gap + 1, Math.min(FIELD.gap + FIELD.depth - 1, 5 + ((p.x - 840) / 225) * 6)),
  across: Math.max(-FIELD.half + 0.5, Math.min(FIELD.half - 0.5, ((p.y - 478) / 72) * 4)),
});

/** Sức của địch ở một trận có cấp đề xuất `level`: quy theo tướng dẫn đầu ở đúng cấp đó, như Đấu trường. */
class Scale {
  private readonly ref;
  private readonly buff;
  private readonly norm: number;

  constructor(
    lead: HeroId,
    readonly level: number,
  ) {
    this.ref = heroStats(lead, level);
    this.buff = enemyBuffFor(level);
    // Bù phòng thủ tăng theo cấp, để cấp nào thì một cú đánh cũng mất phần máu như nhau.
    this.norm = (100 + this.ref.def) / 130;
  }

  stats(id: ForestUnitId, hpMult: number, atkMult: number): FieldStats {
    const k = isBossId(id) ? fieldBoss(this.level) : { hp: 1, atk: 1 };
    return {
      hp: Math.round(this.ref.atk * hpMult * this.buff.hpMult * k.hp),
      atk: Math.round(this.ref.atk * atkMult * this.buff.atkMult * this.norm * k.atk * 10) / 10,
      def: 10,
    };
  }

  beast(e: OldFoe): FieldBeast {
    return { id: e.forest, ...this.stats(e.forest, e.hpMult, e.atkMult), ...oldSpot(e) };
  }

  /** Quái mà các boss gọi thêm. */
  call(units: readonly ForestUnitId[]): Partial<Record<BeastId, FieldStats>> {
    const out: Partial<Record<BeastId, FieldStats>> = {};
    for (const id of withSummons([...units])) if (isBeast(id)) out[id] = this.stats(id, FOREST_UNITS[id].hpMult, FOREST_UNITS[id].atkMult);
    return out;
  }

  troop(t: { kind: number; level: number; x: number; y: number }): FieldTroop {
    return { kind: t.kind, level: t.level, hp: this.buff.hpMult, atk: this.buff.atkMult, ...oldSpot(t) };
  }

  wave(w: TileWave): FieldWave {
    return { heal: w.heal, beasts: w.enemies?.map((e) => this.beast(e)), troops: w.enemyTroops?.map((t) => this.troop(t)) };
  }

  spec(angle: number, waves: FieldWave[], timeMs?: number): FieldSpec {
    const units = waves.flatMap((w) => (w.beasts ?? []).map((b) => b.id));
    const boss = units.some((u) => (BOSS_IDS as readonly string[]).includes(u));
    return { angle, level: this.level, timeMs: timeMs ?? (boss ? FIELD.bossMs : FIELD.timeMs), waves, call: this.call(units) };
  }
}

/** Ải số `no` của Vượt ải. */
export function stageField(no: number, lead: HeroId, angle: number): FieldSpec {
  const s = new Scale(lead, adventureStage(no).recommendedLevel);
  return s.spec(angle, [{ beasts: adventureEnemies(no).map((e) => s.beast(e)) }]);
}

/** Tầng `floor` của Tháp. */
export function floorField(floor: number, lead: HeroId, angle: number): FieldSpec {
  const s = new Scale(lead, towerLevel(floor));
  return s.spec(angle, [{ beasts: towerEnemies(floor).map((e) => s.beast({ ...e, forest: e.unit })) }]);
}

/** Quân giữ một ô đất chưa chiếm: tướng và lính của nền văn minh giữ ô, hoặc quái hoang, ra nhiều đợt. */
export function conquerField(tile: TileDef, lead: HeroId, angle: number): FieldSpec {
  const s = new Scale(lead, tile.level);
  const army = tileArmy(tile);
  const buff = enemyBuffFor(tile.level);
  const first: FieldWave = army
    ? {
        heroes: [{ heroId: army.hero.heroId, level: army.hero.level, hp: army.hero.hpMult * buff.hpMult, atk: army.hero.atkMult * buff.atkMult, ...oldSpot(army.hero) }],
        troops: army.troops.map((t) => s.troop(t)),
      }
    : { beasts: tileOpening(tile).map((e) => s.beast(e)) };
  const waves = [first, ...tileWaves(tile).map((w) => s.wave(w))];
  return s.spec(angle, waves, TILE_WAVE_TIME_MS * waves.length);
}

/** Các loài quái có mặt trong trận, kể cả quái boss gọi thêm, để tải tranh. */
export const fieldUnits = (f: FieldSpec): ForestUnitId[] => withSummons([...new Set(f.waves.flatMap((w) => (w.beasts ?? []).map((b) => b.id)))]);

/** Hai đội ở Thử trận: đội nào cũng ghi theo phía của mình trên sân (mình âm, địch dương). */
export interface SandboxTeams {
  ally: FieldLayout;
  enemy: FieldLayout;
}

/**
 * Thử trận: người chơi tự xếp cả hai phe bằng tướng và lính mình đang có. Hai phe cùng cấp tướng, cùng cấp lính, cùng cộng
 * hưởng đội hình; tướng phe đỏ dùng đủ bộ chiêu Phó tướng và được bù sức vì không có tướng thống lĩnh.
 */
export function sandboxField(t: SandboxTeams, own: { level: (id: HeroId) => number; troopLevels: readonly number[]; troopPower: number }, angle: number): FieldSpec {
  const squad = t.enemy.heroes.map((h) => ({ heroId: h.heroId, level: own.level(h.heroId) }));
  const syn = computeTeamSynergy(squad);
  return {
    angle,
    level: Math.max(1, ...squad.map((m) => m.level)),
    timeMs: SANDBOX.timeMs,
    even: true,
    ...(!t.ally.heroes.length && { noHero: true as const }),
    waves: [
      {
        heroes: t.enemy.heroes.map((h, i) => ({ ...h, level: squad[i].level, hp: (1 + syn.hpBonusPct / 100) * sandboxFoe(squad[i].level), atk: (1 + syn.atkBonusPct / 100) * sandboxFoe(squad[i].level) })),
        troops: t.enemy.troops.map((p) => ({ ...p, level: own.troopLevels[p.kind] ?? 1, power: own.troopPower })),
      },
    ],
  };
}
