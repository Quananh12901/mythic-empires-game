/** Khép sổ một trận trên sân làng: trả thưởng, ghi tiến độ, và viết bảng kết quả hợp với từng loại trận. */
import { reportResult } from '../../account/pvp';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { RAID_GOALS, VILLAGE_COUNT, type RaidGoal } from '../../config/assault';
import { STAR_BITS } from '../../config/campaignStars';
import type { AfterBattle } from '../../config/expedition';
import { HUNT } from '../../config/hunt';
import { claimHunt } from '../../systems/huntReward';
import { h } from '../../ui/dom';
import { HEROES } from '../../config/heroes';
import { holdStage } from '../../config/hold';
import type { PvpBattle } from '../../config/pvp';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { ResultCardSpec, ResultReward } from '../../ui/battle/ResultCard';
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
  /** Dòng thưởng tới sau, khi còn phải chờ máy chủ ghi kết quả. */
  late?: Promise<ResultReward>;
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

function huntOutcome(sim: AssaultSim, squad: number): RaidOutcome {
  const { heroes, resources } = game();
  const drop = claimHunt(sim, heroes, resources);
  const joined = drop === 'joined';
  if (drop) bus.emit('battle:victory', { source: 'hunt' });
  return {
    card: {
      tone: drop ? 'victory' : 'defeat',
      title: joined ? 'La Hầu đã gia nhập!' : drop ? 'Đã hạ La Hầu' : 'La Hầu vẫn đứng vững',
      note: !drop ? `Boss còn ${100 - sim.percent}% máu. Hạ boss mới nhận được thưởng.`
        : joined ? 'Tướng Thần thoại cấp 1 đã có trong Đại sảnh.'
        : drop === 'duplicate' ? 'Đã có La Hầu. Nhận thêm 2.000 XP cho ngài.' : 'La Hầu chưa gia nhập. Mỗi lần thắng có 1% cơ hội.',
      banner: joined ? h('img.hunt-joined', { src: HEROES.nhatthuc.portrait(1), alt: 'La Hầu' }) : null,
      stats: attackStats(sim, squad),
      reward: drop ? { label: 'Chiến lợi phẩm', resources: HUNT.reward } : null,
      foot: drop ? null : 'Né đường lao, vào tâm xanh tránh Hắc Nhật rồi dồn chiêu khi La Hầu hở giáp.',
    },
    actions: [
      { label: 'Xếp lại quân', variant: 'ghost', open: 'hunt' },
      ...(joined ? [{ label: 'Đại sảnh tướng', variant: 'gold' as const, open: 'heroes' as const }] : drop ? [] : [NEW_FORCE]),
      { label: 'Săn lại', variant: joined ? 'ghost' : 'gold', goal: { kind: 'hunt' } },
    ],
  };
}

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

/** Giữ được làng: địch bị hạ hết, hoặc hết giờ nên phải rút. */
function holdWin(sim: AssaultSim, captain: string): string {
  const how = sim.raiders().length ? `Hết giờ nên ${captain} phải rút quân.` : `Quân của ${captain} đã bị hạ hết.`;
  return `${how} ${sim.fallen ? `Làng còn ${100 - sim.percent}% công trình.` : 'Làng không mất công trình nào.'}`;
}

function holdOutcome(stage: number, sim: AssaultSim): RaidOutcome {
  const { assault, data } = game();
  const from = holdStage(stage, data.civ).from;
  const captain = HEROES[from.hero.heroId].name;
  const win = sim.result!.outcome === 'victory';
  let reward: ResultCardSpec['reward'] = null;
  if (win) {
    bus.emit('battle:victory', { source: 'hold', stage });
    const pay = assault.held(stage);
    reward = pay.first
      ? { label: `Thưởng lần đầu qua màn ${stage}: +${pay.xp} XP, +${pay.heroXp} XP tướng`, resources: pay.resources }
      : { label: `Giữ làng lần nữa: +${pay.heroXp} XP tướng` };
  }
  const loss = holdLoss(sim, from.name);
  return {
    card: {
      tone: win ? 'victory' : 'defeat',
      title: win ? 'Giữ được làng' : loss.title,
      note: win ? holdWin(sim, captain) : loss.note,
      reward,
      stats: holdStats(sim),
      foot: win ? null : loss.foot,
    },
    actions: [
      { label: 'Chọn màn', variant: 'ghost', open: 'hold' },
      ...(win ? [] : [NEW_FORCE]),
      { label: 'Chơi lại', variant: win ? 'ghost' : 'gold', goal: { kind: 'hold', stage } },
      ...(win ? [{ label: `Màn ${stage + 1}`, variant: 'gold' as const, goal: { kind: 'hold' as const, stage: stage + 1 } }] : []),
    ],
  };
}

/** Thú triều kết thúc vì đâu. */
function tideEnd(sim: AssaultSim): string {
  const { wave } = sim.tide!;
  if (sim.townhallDown) return `Nhà chính sập ở đợt ${wave}.`;
  return sim.fallen >= sim.buildings.length ? `Cả làng bị phá ở đợt ${wave}.` : `Bạn dừng trận ở đợt ${wave}.`;
}

function tideOutcome(sim: AssaultSim): RaidOutcome {
  const { assault } = game();
  const r = sim.raidResult!;
  const { cleared, kills, bosses } = r.tide!;
  const best = assault.bestTide;
  const record = cleared > best;
  const pay = assault.endTide(cleared);
  if (cleared) bus.emit('battle:victory', { source: 'tide', stage: cleared });
  return {
    card: {
      tone: cleared ? 'victory' : 'defeat',
      title: !cleared ? 'Chưa quét sạch đợt nào' : record && best ? `Kỷ lục mới: ${cleared} đợt` : `Quét sạch ${cleared} đợt`,
      note: `${tideEnd(sim)} Làng thật của bạn không mất gì.`,
      reward: cleared
        ? { label: pay.fresh ? `Của nhặt được và thưởng ${pay.fresh} đợt mới: +${pay.xp} XP, +${pay.heroXp} XP tướng` : `Của nhặt được: +${pay.heroXp} XP tướng`, resources: pay.resources }
        : null,
      stats: [
        ['Thời gian', fmtTime(r.timeMs)],
        ['Quái đã hạ', String(kills)],
        ['Boss đã hạ', String(bosses)],
        ['Công trình đã mất', `${sim.fallen}/${sim.buildings.length}`],
      ],
      foot: !cleared ? 'Đặt lính chặn phía có cờ đỏ, và xây thêm tháp canh ở phía đó.' : best ? `Kỷ lục ${record ? 'cũ' : 'của bạn'} là ${best} đợt.` : null,
    },
    actions: [
      { label: 'Xem các đợt', variant: 'ghost', open: 'tide' },
      NEW_FORCE,
      { label: 'Chơi lại', variant: 'gold', goal: { kind: 'tide' } },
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

function pvpOutcome(battle: PvpBattle, sim: AssaultSim, squad: number): RaidOutcome {
  const r = sim.raidResult!;
  const win = r.stars > 0;
  if (win) bus.emit('battle:victory', { source: 'pvp' });
  const late = reportResult(battle, { stars: r.stars, percent: r.percent, taken: r.loot }).then((o): ResultReward => ({ label: o.text, resources: o.resources }));
  return {
    card: {
      tone: win ? 'victory' : 'defeat',
      title: r.stars === 3 ? 'Phá sạch làng' : win ? 'Đánh thắng' : r.used || sim.downed.size ? 'Đánh thua' : 'Bạn đã rời làng',
      note: attackNote(sim, `làng của ${battle.name}`),
      stars: starsOf(sim, 3),
      reward: { label: 'Đang ghi kết quả...' },
      stats: attackStats(sim, squad),
      foot: win && r.stars < 3 ? 'Càng nhiều sao thì càng được nhiều điểm hạng.' : null,
    },
    actions: [
      { label: 'Xếp lại quân mình', variant: 'ghost', goal: { kind: 'home', back: 'pvp' } },
      ...(win ? [] : [NEW_FORCE]),
      { label: 'Tìm đối thủ khác', variant: 'gold', open: 'pvp' },
    ],
    late,
  };
}

function drillOutcome(job: RaidJob, sim: AssaultSim, squad: number): RaidOutcome {
  const { back } = job;
  const r = sim.raidResult!;
  /** Đang đánh thử bản nháp ở chế độ Sửa làng. */
  const draft = !!game().layout;
  return {
    card: {
      tone: r.stars > 0 ? 'victory' : 'defeat',
      title: r.stars === 3 ? 'Làng bị phá sạch' : r.stars > 0 ? 'Làng bị thủng' : 'Làng đứng vững',
      note: `Quân của bạn phá được ${r.percent}% làng mình. Đây là trận thử nên không mất gì.`,
      stars: starsOf(sim, 3),
      stats: attackStats(sim, squad),
      foot: r.stars > 0 ? `Xem quân đã lọt vào từ phía nào rồi ${draft ? 'dời tường và tháp' : 'xếp lính'} chặn phía đó.` : null,
    },
    actions: [
      { label: draft ? 'Sửa làng tiếp' : 'Về làng', variant: draft ? 'gold' : 'ghost', open: back },
      { label: 'Đánh thử lại', variant: 'ghost', goal: { kind: 'drill', back } },
      // Quân canh xếp trên làng thật, nên phải lưu bố cục trước rồi mới xếp lại được.
      ...(draft ? [] : [{ label: 'Xếp lại quân', variant: 'gold', goal: { kind: 'home', back } } as const]),
    ],
  };
}

/** Câu hỏi lại trước khi bỏ ngang trận đang đánh. null: rời được ngay, không mất gì. */
export function quitAsk(job: RaidJob, sim: AssaultSim, fighting: boolean): { title: string; text: string; yes: string } | null {
  const { kind } = job.goal;
  if (kind === 'pvp' && !fighting) return { title: 'Rời làng này?', text: 'Lượt đánh đã tính rồi, rời đi là thua trận này.', yes: 'Chịu thua' };
  if (!fighting || kind === 'drill') return null;
  if (kind === 'pvp') return { title: 'Rút quân?', text: sim.stars ? `Trận kết thúc ngay. Bạn thắng với ${sim.stars} sao.` : 'Trận kết thúc ngay. Bạn chưa có sao nào nên tính là thua.', yes: 'Rút quân' };
  if (kind === 'hunt') return { title: 'Rút quân?', text: 'Rời trận khi La Hầu còn sống sẽ không nhận được thưởng.', yes: 'Rút quân' };
  if (job.role === 'attack') return { title: 'Rút quân?', text: `Trận kết thúc ngay. Bạn giữ ${sim.stars ? `${sim.stars} sao và số của cải đang có` : 'số của cải đang có, chưa có sao nào'}.`, yes: 'Rút quân' };
  if (sim.tide) {
    const n = sim.tide.cleared;
    return { title: 'Dừng trận?', text: n ? `Trận kết thúc ngay. Bạn nhận thưởng cho ${n} đợt đã quét sạch.` : 'Trận kết thúc ngay. Bạn chưa quét sạch đợt nào nên không có thưởng.', yes: 'Dừng trận' };
  }
  if (kind === 'tile') return { title: 'Bỏ ô này?', text: `Bỏ cuộc là mất ${job.name}.`, yes: 'Bỏ ô' };
  return { title: 'Bỏ cuộc?', text: 'Trận này tính là thua. Làng thật của bạn không mất gì.', yes: 'Bỏ cuộc' };
}

/** Gọi đúng một lần khi trận khép lại, kể cả khi người chơi rời đi trước lúc bảng kết quả hiện. */
export function settleRaid(job: RaidJob, sim: AssaultSim, squad: number): RaidOutcome {
  const { goal } = job;
  switch (goal.kind) {
    case 'hunt':
      return huntOutcome(sim, squad);
    case 'village':
      return villageOutcome(goal.no, job, sim, squad);
    case 'hold':
      return holdOutcome(goal.stage, sim);
    case 'tide':
      return tideOutcome(sim);
    case 'tile':
      return tileOutcome(goal.tile, job, sim);
    case 'pvp':
      return pvpOutcome(goal.battle, sim, squad);
    default:
      return drillOutcome(job, sim, squad);
  }
}
