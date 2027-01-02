/** Bản mô tả một trận trên sân làng: làng nào, ai giữ, ai đánh. AssaultScene chỉ đọc bản này, không hỏi đang ở chế độ gì. */
import { homeGuardSpace, VILLAGE_COUNT, villageSpec, type RaidArmy, type RaidGoal } from '../../config/assault';
import { huntSide } from '../../config/hunt';
import type { HeroId } from '../../config/heroes';
import { ADVENTURE_MAX_STAGE, adventureStage } from '../../config/campaign';
import type { AfterBattle } from '../../config/expedition';
import { fieldAngle, fieldSpace, SANDBOX, spotTile, tileSpot, type FieldLayout, type FieldSide } from '../../config/field';
import { holdStage } from '../../config/hold';
import type { GroundId } from '../../config/battlefields';
import type { TeamMemberSpec } from '../../config/teamSynergy';
import { chapterZone, tileZone, towerZone } from '../../config/terrain';
import { tideSeed, tideStarts } from '../../config/tide';
import { TOWER_MAX_FLOOR, towerFloorLabel } from '../../config/tower';
import { game } from '../../core/GameContext';
import { holdSide, pvpSide, tideSide, tilePlan, tileSide, villageRelief, villageSide } from '../../battle/assault/setup';
import type { FieldSpec } from '../../battle/assault/field';
import { conquerField, floorField, sandboxField, stageField } from '../../battle/assault/fieldSides';
import type { AssaultConfig } from '../../battle/assault/types';
import { arrangeGuard, suggestGuard, type GuardLayout } from '../../systems/garrison';
import { ownedKinds, sandboxPreset, sandboxTeams, saveSandbox, saveSquad, squadLayout, squadPreset } from '../../systems/fieldStore';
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

/** Bàn xếp quân của Thử trận: hai phe, chỉ gồm tướng và lính người chơi đang có. */
export interface SandboxDesk {
  kinds: number[];
  space: number;
  teams: Record<FieldSide, FieldLayout>;
  preset: () => Record<FieldSide, FieldLayout>;
  save: (t: Record<FieldSide, FieldLayout>) => void;
  level: (id: HeroId) => number;
  troopLevels: readonly number[];
  troopPower: number;
}

export interface RaidJob {
  goal: RaidGoal;
  /** 'attack': đi đánh. 'hold': giữ làng trước các đợt địch. 'plan': chỉ xếp quân, không có trận. */
  role: 'attack' | 'hold' | 'plan';
  /** Tên hiện ở góc trái. */
  name: string;
  plan: VillagePlan;
  /** Trận trên sân trống: tranh chiến trường. */
  ground?: GroundId;
  raid: JobRaid;
  desk: GuardDesk | null;
  back: AfterBattle;
  /** Thử trận: 'edit' là đang xếp hai phe, 'fight' là đang đánh. */
  sandbox?: 'edit' | 'fight';
  /** Bàn xếp hai phe của Thử trận. */
  board?: SandboxDesk;
  /** Đội tướng riêng của trận; bỏ trống thì dùng đội hình ở Đại sảnh tướng. */
  squad?: TeamMemberSpec[];
  /** Tướng có thẻ ở dải thẻ, khi khác với đội ra trận. */
  cards?: TeamMemberSpec[];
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
  const { team, mates } = game().heroes.battleSquad();
  return {
    goal: { kind: 'village', no },
    role: 'attack',
    name: spec.name,
    plan,
    raid: { ...raid, relief: villageRelief(spec, team[0], mates, data.civ), army: assault.army(), loot: assault.loot(no) },
    desk: null,
    back: 'assault',
  };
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

/** Thú triều đánh vào làng mình. Mỗi ngày bầy quái tới từ những hướng khác. Đợt mở đầu phải nằm trong các chặng đã qua. */
function tideJob(goal: Extract<RaidGoal, { kind: 'tide' }>): RaidJob {
  const { assault } = game();
  const plan = assault.homePlan();
  const from = goal.from && tideStarts(assault.bestTide).includes(goal.from) ? goal.from : 1;
  return {
    goal: { kind: 'tide', from },
    role: 'hold',
    name: 'Làng của bạn',
    plan,
    raid: { role: 'hold', ...tideSide(tideSeed(Date.now()), from), ...ownSide(assault.guard(plan)), army: {}, loot: NO_LOOT },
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

// ------------------------------------------------------------ trận trực diện trên sân trống

const facingAngle = (): number => fieldAngle(window.innerHeight > window.innerWidth);
const emptyPlan = (name: string): VillagePlan => ({ civ: null, name, level: 1, buildings: [] });

/** Đội hình ghi theo trục của sân đổi sang chỗ đứng theo ô, và ngược lại. */
const toGuard = (l: FieldLayout, angle: number): GuardLayout => ({
  heroes: l.heroes.map((h) => ({ heroId: h.heroId, ...spotTile(angle, h) })),
  troops: l.troops.map((t) => ({ kind: t.kind, ...spotTile(angle, t) })),
});
const toField = (l: GuardLayout, angle: number): FieldLayout => {
  const near = (v: number) => Math.round(v * 2) / 2;
  const spot = (p: { x: number; y: number }) => {
    const s = tileSpot(angle, p);
    return { along: near(s.along), across: near(s.across) };
  };
  return { heroes: l.heroes.map((h) => ({ heroId: h.heroId, ...spot(h) })), troops: l.troops.map((t) => ({ kind: t.kind, ...spot(t) })) };
};

/** Ải, tầng tháp hoặc ô đất: địch đứng sẵn bên kia sân, người chơi xếp đội của mình rồi bắt đầu. Địch kéo quân theo số Phó tướng. */
function fieldJob(goal: RaidGoal, name: string, ground: GroundId, back: AfterBattle, spec: (lead: HeroId, angle: number, mates: TeamMemberSpec[]) => FieldSpec): RaidJob {
  const { assault } = game();
  const { team, mates } = game().heroes.battleSquad();
  const angle = facingAngle();
  const kinds = assault.guardKinds;
  const space = fieldSpace(assault.space);
  const field = spec(team[0], angle, mates);
  return {
    goal,
    role: 'hold',
    name,
    plan: emptyPlan(name),
    ground,
    raid: { role: 'hold', field, ...ownSide(toGuard(squadLayout(team, kinds, space), angle)), army: {}, loot: NO_LOOT, seed: (Math.random() * 1e9) | 0 },
    desk: { kinds, space, preset: () => toGuard(squadPreset(team, kinds, space), angle), save: (l) => saveSquad(l && toField(l, angle)) },
    back,
  };
}

function stageJob(goal: RaidGoal & { kind: 'stage' }): RaidJob {
  const no = Math.max(1, Math.min(ADVENTURE_MAX_STAGE, Math.floor(goal.no) || 1));
  const st = adventureStage(no);
  return fieldJob({ kind: 'stage', no }, `Ải ${no}: ${st.title}`, chapterZone(st.chapter), 'stages', (...who) => stageField(no, ...who));
}

function floorJob(goal: RaidGoal & { kind: 'floor' }): RaidJob {
  const no = Math.max(1, Math.min(TOWER_MAX_FLOOR, Math.floor(goal.no) || 1));
  return fieldJob({ kind: 'floor', no }, towerFloorLabel(no), towerZone(no), 'tower', (...who) => floorField(no, ...who));
}

/** Ô không còn đánh được (vừa chiếm xong, chưa nối đường) thì trả về null. */
function conquerJob(goal: RaidGoal & { kind: 'conquer' }): RaidJob | null {
  const { territory, data } = game();
  const tile = territory.tile(goal.tile);
  if (!tile || !territory.canAttack(tile.id).ok) return null;
  return fieldJob(goal, tile.name, tile.faction !== 'wild' ? tile.faction : (tileZone(tile) ?? data.civ ?? 'forest'), 'map', (...who) => conquerField(tile, ...who));
}

/** Thử trận: xếp hai phe, hoặc đánh bằng hai phe đã xếp. */
function sandboxJob(goal: RaidGoal & { kind: 'sandbox' }): RaidJob {
  const { assault, heroes, troops, buildings, data } = game();
  const owned = heroes.owned();
  const level = (id: HeroId) => heroes.level(id) || 1;
  const kinds = ownedKinds(data.civ, owned, assault.guardKinds);
  const active = heroes.activeTeam();
  const team = active.length ? active : [heroes.leader()];
  const teams = sandboxTeams(owned, team, kinds);
  const own = { level, troopLevels: troops.levels(), troopPower: buildings.bonusTotal('forge', 'troopPower') };
  const angle = facingAngle();
  const name = 'Thử trận';
  const base = { goal, role: 'hold' as const, name, plan: emptyPlan(name), ground: data.civ ?? ('forest' as const), back: 'sandbox' as const };
  const lead = teams.ally.heroes[0]?.heroId ?? team[0];
  if (!goal.go) {
    return {
      ...base,
      raid: { role: 'hold', field: { angle, level: 1, timeMs: SANDBOX.timeMs, even: true, noHero: true, waves: [{}] }, garrison: { level: 1, posts: [] }, army: {}, loot: NO_LOOT, seed: 1 },
      desk: null,
      sandbox: 'edit',
      board: { kinds, space: SANDBOX.space, teams, preset: () => sandboxPreset(team, kinds), save: saveSandbox, ...own },
      squad: [{ heroId: lead, level: level(lead) }],
      cards: owned.map((heroId) => ({ heroId, level: level(heroId) })),
    };
  }
  const squad = teams.ally.heroes.map((h) => ({ heroId: h.heroId, level: level(h.heroId) }));
  const shiki = heroes.shikigami();
  return {
    ...base,
    raid: {
      role: 'hold',
      field: sandboxField(teams, own, angle),
      keeperFullKit: true,
      keeperShiki: (Object.keys(shiki) as (keyof typeof shiki)[]).filter((id) => shiki[id]),
      ...ownSide(toGuard(teams.ally, angle)),
      army: {},
      loot: NO_LOOT,
      seed: (Math.random() * 1e9) | 0,
    },
    desk: null,
    sandbox: 'fight',
    squad: squad.length ? squad : [{ heroId: lead, level: level(lead) }],
    cards: squad,
  };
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
      return tideJob(goal);
    case 'tile':
      return tileJob(goal) ?? homeJob('map');
    case 'pvp':
      return pvpJob(goal);
    case 'home':
      return homeJob(goal.back);
    case 'drill':
      return drillJob(goal.back);
    case 'stage':
      return stageJob(goal);
    case 'floor':
      return floorJob(goal);
    case 'conquer':
      return conquerJob(goal) ?? homeJob('map');
    case 'sandbox':
      return sandboxJob(goal);
  }
}

/** Mọi loại lính có mặt trong trận, để tải tranh. */
export function jobKinds(j: RaidJob): number[] {
  const of = (a: RaidArmy) => Object.keys(a).map(Number);
  const field = [...(j.raid.field?.waves ?? []), ...(j.raid.relief ?? [])].flatMap((w) => (w.troops ?? []).map((t) => t.kind));
  return [...new Set([...of(j.raid.army), ...j.raid.garrison.posts.map((p) => p.kind), ...(j.desk?.kinds ?? j.board?.kinds ?? []), ...(j.raid.waves ?? []).flatMap((w) => of(w.army)), ...field])];
}

/** Tướng địch trong trận: tướng giữ làng hoặc tướng dẫn quân tới. */
export const jobFoes = (j: RaidJob): { heroId: HeroId; level: number }[] => [
  ...(j.raid.keepers ?? []),
  ...(j.raid.waves ?? []).flatMap((w) => w.heroes ?? []),
  ...(j.raid.field?.waves ?? []).flatMap((w) => w.heroes ?? []),
  ...(j.raid.relief ?? []).flatMap((w) => w.captain ?? []),
  // Đang xếp hai phe của Thử trận: tranh của những tướng đã đứng sẵn trên sân.
  ...(j.board ? [...j.board.teams.ally.heroes, ...j.board.teams.enemy.heroes].map((h) => ({ heroId: h.heroId, level: j.board!.level(h.heroId) })) : []),
];
