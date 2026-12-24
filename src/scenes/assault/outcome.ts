/** Khép sổ một trận trên sân làng: trả thưởng, ghi tiến độ, và viết bảng kết quả hợp với từng loại trận. */
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { RAID_GOALS, raidHeroXp, VILLAGE_COUNT, type RaidGoal } from '../../config/assault';
import { STAR_BITS } from '../../config/campaignStars';
import { defenseReward } from '../../config/defense';
import type { AfterBattle } from '../../config/expedition';
import { HEROES } from '../../config/heroes';
import { holdStage } from '../../config/hold';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { ResultCardSpec } from '../../ui/battle/ResultCard';
import { fmtTime } from '../../ui/defense/HeroHud';
import type { RaidJob } from './job';

/** Nút trên bảng kết quả: vào trận khác (`goal`), hoặc về làng mở một bảng (`open`). */
export interface OutcomeAction {
  label: string;
  variant: 'gold' | 'blue' | 'ghost';
  goal?: RaidGoal;
  open?: AfterBattle;
}

export interface RaidOutcome {
  card: Omit<ResultCardSpec, 'actions'>;
  actions: OutcomeAction[];
}

const LOOT = ['gold', 'wood', 'stone'] as const;
const NEW_FORCE: OutcomeAction = { label: 'Nâng cấp tướng', variant: 'blue', open: 'heroes' };

/** Ba mốc sao của trận đi đánh: các mốc đã đạt, và mốc nào vừa đạt lần đầu khi trước đó đã có `had` sao. */
function starsOf(sim: AssaultSim, had: number): NonNullable<ResultCardSpec['stars']> {
  const r = sim.raidResult!;
  const got = [r.percent >= 50, r.townhall, r.percent >= 100];
  const mask = STAR_BITS.reduce((m, bit, i) => m | (got[i] ? bit : 0), 0);
  // Bản lưu nhớ số sao, không nhớ mốc nào: các mốc đạt sau cùng trong trận này là mốc mới.
  let order = 0;
  const fresh = STAR_BITS.reduce((m, bit, i) => (got[i] && ++order > had ? m | bit : m), 0);
  return { goals: RAID_GOALS, mask, fresh };
}

const attackStats = (sim: AssaultSim, squad: number): ResultCardSpec['stats'] => [
  ['Thời gian', fmtTime(sim.raidResult!.timeMs)],
  ['Lính đã mất', `${sim.raidResult!.lost}/${sim.raidResult!.used}`],
  ['Tướng đã ngã', `${sim.downed.size}/${squad}`],
];

const attackNote = (sim: AssaultSim, name: string): string => {
  const r = sim.raidResult!;
  return r.stars > 0
    ? `Phá được ${r.percent}% ${name}.${r.townhall ? ' Nhà chính đã sập.' : ' Nhà chính vẫn đứng.'}`
    : `Phá được ${r.percent}% ${name}. Phá 50% làng hoặc hạ Nhà chính thì có sao đầu tiên.`;
};

function villageOutcome(no: number, job: RaidJob, sim: AssaultSim, squad: number): RaidOutcome {
  const { assault } = game();
  const r = sim.raidResult!;
  const had = assault.stars(no);
  const pay = assault.finish(no, r);
  const win = r.stars > 0;
  if (win) bus.emit('battle:victory', { source: 'assault', stage: no });
  const next = win && no < VILLAGE_COUNT && assault.maxPlayable > no;
  const resources = { ...pay.bonus };
  for (const t of LOOT) resources[t] = (resources[t] ?? 0) + pay.loot[t];
  return {
    card: {
      tone: win ? 'victory' : 'defeat',
      title: r.stars === 3 ? 'Phá sạch làng' : win ? 'Đánh thắng' : 'Chưa lấy được sao',
      note: attackNote(sim, job.name),
      stars: starsOf(sim, had),
      reward: {
        label: pay.newStars.length
          ? `Của cải cướp được và thưởng ${pay.newStars.length} sao mới: +${pay.xp} XP, +${pay.heroXp} XP tướng`
          : pay.heroXp
            ? `Của cải cướp được: +${pay.heroXp} XP tướng`
            : 'Của cải cướp được',
        resources,
      },
      stats: attackStats(sim, squad),
      foot: `Làng còn ${Math.round(assault.left(no) * 100)}% của cải cho lần đánh sau.`,
    },
    actions: [
      { label: 'Chọn làng', variant: 'ghost', open: 'assault' },
      ...(win ? [] : [NEW_FORCE]),
      { label: 'Đánh lại', variant: next ? 'ghost' : 'gold', goal: { kind: 'village', no } },
      ...(next ? [{ label: `Làng ${no + 1}`, variant: 'gold' as const, goal: { kind: 'village' as const, no: no + 1 } }] : []),
    ],
  };
}

const holdStats = (sim: AssaultSim): ResultCardSpec['stats'] => {
  const r = sim.raidResult!;
  const posts = sim.raid.garrison.posts.length;
  return [
    ['Thời gian', fmtTime(r.timeMs)],
    ['Địch đã hạ', `${r.lost}/${r.used}`],
    ['Công trình đã mất', `${sim.fallen}/${sim.buildings.length}`],
    posts ? ['Lính đã ngã', `${Math.max(0, posts - sim.troops().length)}/${posts}`] : null,
  ];
};

/** Vì sao không giữ được làng: Nhà chính sập, cả làng bị phá, hay người chơi bỏ cuộc. */
function holdLoss(sim: AssaultSim, foe: string): { title: string; note: string; foot: string | null } {
  const tail = 'Làng thật của bạn không mất gì.';
  const foot = 'Cờ đỏ lúc xếp quân cho biết địch đổ bộ ở đâu. Dời lính ra chặn phía đó, hoặc xây thêm tháp canh.';
  if (sim.townhallDown) return { title: 'Nhà chính đã sập', note: `Quân ${foe} phá được Nhà chính. ${tail}`, foot };
  if (sim.fallen >= sim.buildings.length) return { title: 'Làng bị phá sạch', note: `Quân ${foe} phá hết công trình. ${tail}`, foot };
  return { title: 'Bạn đã bỏ cuộc', note: `Trận này tính là thua trước quân ${foe}. ${tail}`, foot: null };
}

function holdOutcome(stage: number, sim: AssaultSim): RaidOutcome {
  const { troops, rewards, heroes, data } = game();
  const from = holdStage(stage, data.civ).from;
  const captain = HEROES[from.hero.heroId].name;
  const win = sim.result!.outcome === 'victory';
  let reward: ResultCardSpec['reward'] = null;
  if (win) {
    bus.emit('battle:victory', { source: 'defense', stage });
    if (troops.recordClear(stage)) {
      const rw = defenseReward(stage);
      const { granted } = rewards.grant({ id: `defense:stage:${stage}`, source: 'defense', resources: rw.resources, xp: rw.xp, heroXp: rw.heroXp });
      if (granted) reward = { label: `Thưởng lần đầu qua màn ${stage}: +${rw.xp} XP, +${rw.heroXp} XP tướng`, resources: rw.resources };
    } else {
      const heroXp = raidHeroXp(stage, 2);
      heroes.addXp(heroXp);
      reward = { label: `Giữ làng lần nữa: +${heroXp} XP tướng` };
    }
  }
  const loss = holdLoss(sim, from.name);
  return {
    card: {
      tone: win ? 'victory' : 'defeat',
      title: win ? 'Giữ được làng' : loss.title,
      note: !win
        ? loss.note
        : sim.fallen
          ? `${captain} rút quân. Làng còn ${100 - sim.percent}% công trình.`
          : `${captain} rút quân mà chưa phá được công trình nào.`,
      reward,
      stats: holdStats(sim),
      foot: win ? null : loss.foot,
    },
    actions: [
      { label: 'Chọn màn', variant: 'ghost', open: 'defense' },
      ...(win ? [] : [NEW_FORCE]),
      { label: 'Chơi lại', variant: win ? 'ghost' : 'gold', goal: { kind: 'hold', stage } },
      ...(win ? [{ label: `Màn ${stage + 1}`, variant: 'gold' as const, goal: { kind: 'hold' as const, stage: stage + 1 } }] : []),
    ],
  };
}

function tileOutcome(tile: string, job: RaidJob, sim: AssaultSim): RaidOutcome {
  const win = sim.result!.outcome === 'victory';
  const counted = game().territory.resolveRaid(win, tile);
  return {
    card: {
      tone: win && counted ? 'victory' : 'defeat',
      title: !counted ? 'Quá giờ giữ ô' : win ? 'Giữ được ô' : 'Mất ô',
      note: !counted ? `Thời hạn giữ ${job.name} đã hết trước khi trận xong.` : win ? `${job.name} vẫn là của bạn. Địch sẽ nghỉ một thời gian.` : `Địch đã chiếm ${job.name}. Bạn đánh lấy lại được ở bản đồ.`,
      stats: holdStats(sim),
    },
    actions: [{ label: 'Về bản đồ', variant: 'gold', open: 'map' }],
  };
}

function drillOutcome(sim: AssaultSim, squad: number): RaidOutcome {
  const r = sim.raidResult!;
  return {
    card: {
      tone: r.stars > 0 ? 'victory' : 'defeat',
      title: r.stars === 3 ? 'Làng bị phá sạch' : r.stars > 0 ? 'Làng bị thủng' : 'Làng đứng vững',
      note: `Quân của bạn phá được ${r.percent}% làng mình. Đây là trận thử nên không mất gì.`,
      stars: starsOf(sim, 3),
      stats: attackStats(sim, squad),
      foot: r.stars > 0 ? 'Xem quân đã lọt vào từ phía nào rồi xếp lính chặn phía đó.' : null,
    },
    actions: [
      { label: 'Về làng', variant: 'ghost', open: 'defense' },
      { label: 'Đánh thử lại', variant: 'ghost', goal: { kind: 'drill' } },
      { label: 'Xếp lại quân', variant: 'gold', goal: { kind: 'home' } },
    ],
  };
}

/** Gọi đúng một lần khi trận khép lại, kể cả khi người chơi rời đi trước lúc bảng kết quả hiện. */
export function settleRaid(job: RaidJob, sim: AssaultSim, squad: number): RaidOutcome {
  const { goal } = job;
  switch (goal.kind) {
    case 'village':
      return villageOutcome(goal.no, job, sim, squad);
    case 'hold':
      return holdOutcome(goal.stage, sim);
    case 'tile':
      return tileOutcome(goal.tile, job, sim);
    default:
      return drillOutcome(sim, squad);
  }
}
