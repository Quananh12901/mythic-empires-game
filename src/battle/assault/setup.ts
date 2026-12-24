/** Dựng cấu hình trận từ dữ liệu làng: bên giữ của làng máy, bên đánh của màn Giữ làng, ô đất bị phản công. */
import { civTroops, TROOP_MAX_LEVEL } from '../../config/army';
import { keeperPower, villageHeroLevel, villageSpec, villageTroopLevel, type VillageSpec } from '../../config/assault';
import type { CivId } from '../../config/civilizations';
import { holdSpace, holdWaves, type HoldStage } from '../../config/hold';
import type { HeroId } from '../../config/heroes';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import { raidStage, tileArmy, type FactionId, type TileDef } from '../../config/territory';
import { arrangeGuard, type GuardLayout } from '../../systems/garrison';
import { buildVillage, type VillagePlan } from '../../systems/villageGen';
import type { AssaultConfig } from './types';

/** Bên giữ làng của một trận đi đánh. */
type HomeSide = Pick<AssaultConfig, 'plan' | 'heroRef' | 'garrison' | 'keepers' | 'keeperPower' | 'seed'>;
/** Bên kéo quân tới của một trận giữ làng. */
type RaidSide = Pick<AssaultConfig, 'heroRef' | 'waves' | 'waveLevel' | 'wavePower' | 'keeperPower' | 'seed'>;

/** Tướng lĩnh kèm chỗ đứng. */
export const keepersOf = (layout: GuardLayout, level: (id: HeroId) => number): (TeamMemberSpec & { x: number; y: number })[] =>
  layout.heroes.map((p) => ({ heroId: p.heroId, level: level(p.heroId), x: p.x, y: p.y }));

/** Làng máy: công trình, quân đứng gác và tướng lĩnh riêng của làng. */
export function villageSide(spec: VillageSpec, plan: VillagePlan = buildVillage(spec)): HomeSide {
  const layout = arrangeGuard(plan.buildings, spec.guard, [spec.hero.heroId], spec.seed);
  return {
    plan,
    heroRef: villageHeroLevel(spec.no),
    garrison: { level: villageTroopLevel(spec.no), posts: layout.troops },
    keepers: keepersOf(layout, () => spec.hero.level),
    keeperPower: keeperPower(spec.no),
    seed: spec.seed,
  };
}

/** Đội quân kéo tới ở một màn Giữ làng. */
export const holdSide = (s: HoldStage): RaidSide => ({
  heroRef: s.heroLevel,
  waves: s.waves,
  waveLevel: s.troopLevel,
  wavePower: s.troopPower,
  keeperPower: s.heroPower,
  seed: 4000 + s.stage,
});

const hash = (s: string): number => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

/** Đồn của phe mình dựng trên ô đất đang giữ, to nhỏ theo cấp ô. */
export function tilePlan(tile: TileDef, own: CivId | null): VillagePlan {
  const spec = villageSpec(raidStage(tile.level) + (hash(tile.id) % 3), null);
  return { ...buildVillage({ ...spec, civ: own, seed: hash(tile.id) }), name: tile.name };
}

/** Quân phản công ô đất: tướng và lính của phe `from` đang tranh ô đó, vùng hoang thì mượn quân của một làng biên giới. */
export function tileSide(tile: TileDef, from: FactionId): RaidSide {
  const stage = raidStage(tile.level);
  const seed = hash(tile.id);
  const border = villageSpec(1 + (seed % 5), null);
  const army = tileArmy({ ...tile, faction: from });
  const mix = from === 'wild' ? border.mix : Object.fromEntries(civTroops(from).map((d, i) => [d.kind, [1, 2, 2, 1][i]]));
  const captain = { heroId: army?.hero.heroId ?? border.hero.heroId, level: tile.level };
  return {
    heroRef: tile.level,
    waves: holdWaves(mix, holdSpace(stage), captain, seed % 997),
    waveLevel: Math.max(1, Math.min(TROOP_MAX_LEVEL, villageTroopLevel(stage))),
    wavePower: 0,
    keeperPower: keeperPower(stage),
    seed,
  };
}
