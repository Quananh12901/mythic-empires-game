/** Bản mô tả một trận trên sân làng: làng nào, ai giữ, ai đánh. AssaultScene chỉ đọc bản này, không hỏi đang ở chế độ gì. */
import { homeGuardSpace, VILLAGE_COUNT, villageSpec, type RaidArmy, type RaidGoal } from '../../config/assault';
import { huntSide } from '../../config/hunt';
import { HEROES } from '../../config/heroes';
import type { AfterBattle } from '../../config/expedition';
import { holdStage } from '../../config/hold';
import { tideSeed } from '../../config/tide';
import { game } from '../../core/GameContext';
import { holdSide, pvpSide, tideSide, tilePlan, tileSide, villageSide } from '../../battle/assault/setup';
import type { AssaultConfig } from '../../battle/assault/types';
import { arrangeGuard, suggestGuard, type GuardLayout } from '../../systems/garrison';
import { pvpSource } from '../../systems/pvpVillage';
import type { VillagePlan } from '../../systems/villageGen';

/** Phần cấu hình riêng của trận; đội tướng, cấp lính và cài đặt của người chơi do cảnh thêm vào. */
export type JobRaid = Omit<AssaultConfig, 'plan' | 'troopLevels' | 'troopPower' | 'squad' | 'autoSkill' | 'shikigami' | 'items'>;

/** Bảng xếp quân giữ làng ở pha chuẩn bị. */
export interface GuardDesk {
  kinds: number[];
  space: number;
  preset: () => GuardLayout;
  /** Ghi bố trí vào bản lưu; null là quay về cách xếp sẵn. Không có thì chỉ dùng cho trận này. */
  save?: (layout: GuardLayout | null) => void;
}

export interface RaidJob {
  goal: RaidGoal;
  /** 'attack': đi đánh. 'hold': giữ làng trước các đợt địch. 'plan': chỉ xếp quân, không có trận. */
  role: 'attack' | 'hold' | 'plan';
  /** Tên hiện ở góc trái. */
  name: string;
  plan: VillagePlan;
  raid: JobRaid;
  desk: GuardDesk | null;
  back: AfterBattle;
}

const NO_LOOT = { gold: 0, wood: 0, stone: 0 };

/** Quân mình đứng giữ một ngôi làng. */
function ownSide(layout: GuardLayout): Pick<JobRaid, 'garrison' | 'posts'> {
  const { troops, buildings } = game();
  return {
    garrison: { level: 1, levels: troops.levels(), power: buildings.bonusTotal('forge', 'troopPower'), posts: layout.troops },
    posts: layout.heroes,
  };
}

/** Bàn xếp quân cho làng của người chơi: đổi gì cũng ghi lại ngay. */
function homeDesk(plan: VillagePlan): GuardDesk {
  const { assault } = game();
  return { kinds: assault.guardKinds, space: assault.guardSpace, preset: () => assault.presetGuard(plan), save: (l) => assault.setGuard(l) };
}

function villageJob(goal: RaidGoal & { kind: 'village' }): RaidJob {
  const { assault, data } = game();
  const no = Math.max(1, Math.min(assault.maxPlayable, VILLAGE_COUNT, Math.floor(goal.no) || 1));
  const spec = villageSpec(no, data.civ);
  const { plan, ...raid } = villageSide(spec);
  return { goal: { kind: 'village', no }, role: 'attack', name: spec.name, plan, raid: { ...raid, army: assault.army(), loot: assault.loot(no) }, desk: null, back: 'assault' };
}

function holdJob(goal: RaidGoal & { kind: 'hold' }): RaidJob {
  const { assault, data } = game();
  const stage = Math.max(1, Math.min(assault.maxHold, Math.floor(goal.stage) || 1));
  const plan = assault.homePlan();
  return {
    goal: { kind: 'hold', stage },
    role: 'hold',
    name: 'Làng của bạn',
    plan,
    raid: { role: 'hold', ...holdSide(holdStage(stage, data.civ)), ...ownSide(assault.guard(plan)), army: {}, loot: NO_LOOT },
    desk: homeDesk(plan),
    back: 'hold',
  };
}

/** Thú triều đánh vào làng mình. Mỗi ngày bầy quái tới từ những hướng khác. */
function tideJob(): RaidJob {
  const { assault } = game();
  const plan = assault.homePlan();
  return {
    goal: { kind: 'tide' },
    role: 'hold',
    name: 'Làng của bạn',
    plan,
    raid: { role: 'hold', ...tideSide(tideSeed(Date.now())), ...ownSide(assault.guard(plan)), army: {}, loot: NO_LOOT },
    desk: homeDesk(plan),
    back: 'tide',
  };
}

/** Ô đất bị phản công. Ô đã hết hạn hoặc không còn bị đánh thì trả về null. */
function tileJob(goal: RaidGoal & { kind: 'tile' }): RaidJob | null {
  const { assault, territory, heroes, data } = game();
  const tile = territory.tile(goal.tile);
  const { raid } = territory;
  if (!tile || !raid || !territory.isRaided(tile.id)) return null;
  const plan = tilePlan(tile, data.civ);
  const kinds = assault.guardKinds;
  const space = homeGuardSpace(assault.space);
  const preset = () => arrangeGuard(plan.buildings, suggestGuard(kinds, space), heroes.activeTeam());
  return { goal, role: 'hold', name: tile.name, plan, raid: { role: 'hold', ...tileSide(tile, raid.from), ...ownSide(preset()), army: {}, loot: NO_LOOT }, desk: { kinds, space, preset }, back: 'map' };
}

/** Làng của người chơi khác, hoặc của đối thủ máy. */
function pvpJob(goal: RaidGoal & { kind: 'pvp' }): RaidJob {
  const { battle } = goal;
  const { plan, ...raid } = pvpSide(battle);
  return { goal, role: 'attack', name: `Làng của ${battle.name}`, plan, raid: { ...raid, army: game().assault.army(), loot: { ...NO_LOOT, ...battle.loot } }, desk: null, back: 'pvp' };
}

/** Làng của chính mình, chỉ để xếp quân. */
function homeJob(back: AfterBattle = 'hold'): RaidJob {
  const { assault } = game();
  const plan = assault.homePlan();
  return {
    goal: { kind: 'home' },
    role: 'plan',
    name: 'Quân giữ làng',
    plan,
    raid: { role: 'hold', seed: 1, ...ownSide(assault.guard(plan)), army: {}, loot: NO_LOOT },
    desk: homeDesk(plan),
    back,
  };
}

/** Đem quân mình đánh thử làng mình. Làng dựng đúng như người chơi khác gặp ở Đấu người chơi. */
function drillJob(back?: AfterBattle): RaidJob {
  const { assault, data, layout } = game();
  // Đang sửa làng thì đánh thử vào bản nháp, làng thật chưa đổi.
  const draft = layout ? { ...data, buildings: layout.arrange(data.buildings) } : data;
  const own = pvpSource(draft, Date.now());
  if (!own) return homeJob(back);
  const { plan, ...raid } = pvpSide({ foe: own.village, name: data.player.name });
  return { goal: { kind: 'drill' }, role: 'attack', name: 'Đánh thử làng mình', plan, raid: { ...raid, army: assault.army(), loot: NO_LOOT }, desk: null, back: back ?? 'hold' };
}

export function raidJob(goal: RaidGoal): RaidJob {
  switch (goal.kind) {
    case 'hunt': {
      const { plan, ...raid } = huntSide(game().data.civ, game().assault.army());
      return { goal, role: 'attack', name: plan.name, plan, raid, desk: null, back: 'hunt' };
    }
    case 'village':
      return villageJob(goal);
    case 'hold':
      return holdJob(goal);
    case 'tide':
      return tideJob();
    case 'tile':
      return tileJob(goal) ?? homeJob('map');
    case 'pvp':
      return pvpJob(goal);
    case 'home':
      return homeJob(goal.back);
    case 'drill':
      return drillJob(goal.back);
  }
}

/** Mọi loại lính có mặt trong trận, để tải tranh. */
export function jobKinds(j: RaidJob): number[] {
  const of = (a: RaidArmy) => Object.keys(a).map(Number);
  return [...new Set([...of(j.raid.army), ...j.raid.garrison.posts.map((p) => p.kind), ...(j.desk?.kinds ?? []), ...(j.raid.waves ?? []).flatMap((w) => of(w.army))])];
}

/** Tướng địch trong trận: tướng giữ làng hoặc tướng dẫn quân tới. */
export const jobFoes = (j: RaidJob): { heroId: keyof typeof HEROES; level: number }[] => [...(j.raid.keepers ?? []), ...(j.raid.waves ?? []).flatMap((w) => w.heroes ?? [])];
