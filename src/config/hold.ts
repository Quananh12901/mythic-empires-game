/**
 * Giữ làng: màn số `n` là quân của làng số `n` (danh sách ở config/assault.ts) kéo sang đánh làng người chơi.
 * Tướng lĩnh và loại lính của đội quân đó giống hệt lúc người chơi sang đánh họ. Qua màn 25 thì quay lại từ làng đầu, mạnh hơn.
 */
import { mixArmy, VILLAGE_COUNT, villageHeroLevel, villageSpec, villageTroopLevel, type RaidArmy, type VillageSpec } from './assault';
import { TROOP_MAX_LEVEL } from './army';
import type { CivId } from './civilizations';
import type { TeamMemberSpec } from './teamSynergy';

export interface HoldWave {
  /** Hướng đổ bộ, tính từ tâm làng theo ô lưới (radian). */
  angle: number;
  army: RaidArmy;
  heroes: TeamMemberSpec[];
}

export interface HoldStage {
  stage: number;
  /** Làng kéo quân sang. */
  from: VillageSpec;
  heroLevel: number;
  troopLevel: number;
  /** Sức mạnh cộng thêm của lính (phần trăm) và hệ số của tướng lĩnh. */
  troopPower: number;
  heroPower: number;
  waves: HoldWave[];
}

/** Mỗi đợt chiếm mấy phần quân; đợt cuối đông nhất và có tướng lĩnh. */
const SHARES = [0.28, 0.32, 0.4];

/**
 * Tổng chỗ quân của địch ở màn `stage`. Chỉnh để tướng đúng cấp đề xuất, làng có vài tháp thì giữ được, còn khoảng 60 đến 80% làng;
 * tướng thấp hơn ba phần mười thì từ màn 18 phải có đủ tháp mới giữ nổi.
 */
export const holdSpace = (stage: number): number => Math.min(90, Math.round(6 + 2.3 * stage + 0.035 * stage * stage));

const angleSeed = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Ba đợt quân của một làng. Hai đợt liền nhau tới từ hai phía khác nhau để người chơi phải chạy. */
export function holdWaves(mix: Readonly<Record<number, number>>, space: number, captain: TeamMemberSpec, seed: number): HoldWave[] {
  let angle = angleSeed(seed) * Math.PI * 2;
  return SHARES.map((share, i) => {
    if (i) angle += Math.PI * (0.6 + angleSeed(seed * 7 + i) * 0.8);
    return { angle: angle % (Math.PI * 2), army: mixArmy(mix, Math.max(2, Math.round(space * share))), heroes: i === SHARES.length - 1 ? [captain] : [] };
  });
}

export function holdStage(stage: number, own: CivId | null): HoldStage {
  const n = Math.max(1, Math.floor(stage));
  const from = villageSpec(((n - 1) % VILLAGE_COUNT) + 1, own);
  const over = Math.max(0, n - VILLAGE_COUNT);
  const heroLevel = Math.min(100, villageHeroLevel(n));
  const heroPower = Math.min(1, 0.42 + 0.045 * n) + over * 0.05;
  return {
    stage: n,
    from,
    heroLevel,
    troopLevel: Math.min(TROOP_MAX_LEVEL, villageTroopLevel(n)),
    troopPower: over * 6,
    heroPower,
    waves: holdWaves(from.mix, holdSpace(n), { heroId: from.hero.heroId, level: heroLevel }, n),
  };
}

/** Mã thưởng lần đầu giữ được làng ở màn `stage`. */
export const holdRewardId = (stage: number): string => `hold:stage:${stage}`;

/** Tổng số lính từng loại của cả màn. */
export function holdArmy(s: Pick<HoldStage, 'waves'>): RaidArmy {
  const out: RaidArmy = {};
  for (const w of s.waves) for (const [k, n] of Object.entries(w.army)) out[Number(k)] = (out[Number(k)] ?? 0) + n;
  return out;
}
