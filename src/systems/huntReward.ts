import type { AssaultSim } from '../battle/assault/AssaultSim';
import { HUNT } from '../config/hunt';
import type { HeroManager } from '../heroes/HeroManager';
import type { ResourceManager } from './ResourceManager';

type HuntDrop = 'miss' | 'joined' | 'duplicate';
const paid = new WeakMap<AssaultSim, HuntDrop>();

/** Chỉ xét một lần cho mỗi trận thắng, độc lập với hạt giống của mô phỏng chiến đấu. */
export function claimHunt(sim: AssaultSim, heroes: Pick<HeroManager, 'unlock' | 'addXpTo'>, resources: Pick<ResourceManager, 'add'>, random = Math.random): HuntDrop | null {
  if (!sim.hunt || sim.hunt.unit.alive || sim.result?.outcome !== 'victory') return null;
  const prior = paid.get(sim);
  if (prior) return prior;
  const dropped = random() < HUNT.chance;
  paid.set(sim, 'miss');
  resources.add({ ...HUNT.reward });
  if (!dropped) return 'miss';
  const drop = heroes.unlock('nhatthuc') ? 'joined' : 'duplicate';
  if (drop === 'duplicate') heroes.addXpTo('nhatthuc', HUNT.duplicateXp);
  paid.set(sim, drop);
  return drop;
}
