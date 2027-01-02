/** Khép sổ một trận trên sân làng: trả thưởng, ghi tiến độ, và viết bảng kết quả hợp với từng loại trận. */
import { reportResult } from '../../account/pvp';
import type { AssaultSim } from '../../battle/assault/AssaultSim';
import { RAID_GOALS, VILLAGE_COUNT, type RaidGoal } from '../../config/assault';
import { STAR_BITS } from '../../config/campaignStars';
import { ADVENTURE_MAX_STAGE, adventureStage } from '../../config/campaign';
import type { AfterBattle } from '../../config/expedition';
import { fielded, strength } from '../../battle/assault/field';
import { SANDBOX, type FieldSide } from '../../config/field';
import { tileReward } from '../../config/territory';
import { TOWER_MAX_FLOOR, towerFloorLabel, towerReward } from '../../config/tower';
import { recordStage } from '../../systems/campaignStars';
import { adventureNextStage, grantAdventureStage, grantTowerFloor, towerNextFloor } from '../../systems/DailyQuestManager';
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
import { formatNumber } from '../../utils/format';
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
  /** Trận kế tiếp khi đang bật tự đánh tiếp. */
  next?: OutcomeAction;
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
  const had = !!heroes.get('nhatthuc');
  const drop = claimHunt(sim, heroes, resources);
  const joined = drop === 'joined';
  const spareXp = `${formatNumber(HUNT.duplicateXp)} XP`;
  if (drop) bus.emit('battle:victory', { source: 'hunt' });
  return {
    card: {
      tone: drop ? 'victory' : 'defeat',
      title: joined ? 'La Hầu đã gia nhập!' : drop ? 'Đã hạ La Hầu' : 'La Hầu vẫn đứng vững',
      note: !drop ? `Boss còn ${100 - sim.percent}% máu. Hạ boss mới nhận được thưởng.`
        : joined ? `Tướng Thần thoại cấp ${HEROES.nhatthuc.startLevel ?? 1} đã có trong Đại sảnh.`
        : drop === 'duplicate' ? `Bạn đã có La Hầu nên nhận thêm ${spareXp} cho tướng này.`
        : had ? `Bạn đã có La Hầu. Mỗi lần thắng có 1% cơ hội nhận thêm ${spareXp} cho tướng này.`
        : 'La Hầu chưa gia nhập. Mỗi lần thắng có 1% cơ hội.',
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
  const from = sim.raid.tide!.from ?? 1;
  const swept = cleared - from + 1;
  const best = assault.bestTide;
  const record = cleared > best;
  const pay = assault.endTide(cleared, from);
  if (swept) bus.emit('battle:victory', { source: 'tide', stage: cleared });
  return {
    card: {
      tone: swept ? 'victory' : 'defeat',
      title: !swept ? 'Chưa quét sạch đợt nào' : record && best ? `Kỷ lục mới: ${cleared} đợt` : from > 1 ? `Quét sạch tới đợt ${cleared}` : `Quét sạch ${cleared} đợt`,
      note: `${tideEnd(sim)} Làng thật của bạn không mất gì.`,
      reward: swept
        ? { label: pay.fresh ? `Của nhặt được và thưởng ${pay.fresh} đợt mới: +${pay.xp} XP, +${pay.heroXp} XP tướng` : `Của nhặt được: +${pay.heroXp} XP tướng`, resources: pay.resources }
        : null,
      stats: [
        ['Thời gian', fmtTime(r.timeMs)],
        ['Quái đã hạ', String(kills)],
        ['Boss đã hạ', String(bosses)],
        ['Công trình đã mất', `${sim.fallen}/${sim.buildings.length}`],
      ],
      foot: !swept ? 'Đặt lính chặn phía có cờ đỏ, và xây thêm tháp canh ở phía đó.' : best ? `Kỷ lục ${record ? 'cũ' : 'của bạn'} là ${best} đợt.` : null,
    },
    actions: [
      { label: 'Xem các đợt', variant: 'ghost', open: 'tide' },
      NEW_FORCE,
      { label: 'Chơi lại', variant: 'gold', goal: { kind: 'tide', from } },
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

// ------------------------------------------------------------ trận trực diện trên sân trống

const fieldStats = (sim: AssaultSim): ResultCardSpec['stats'] => {
  const r = sim.raidResult!;
  const troops = sim.raid.garrison.posts.length;
  return [
    ['Thời gian', fmtTime(r.timeMs)],
    ['Địch đã hạ', `${r.lost}/${r.used}`],
    ['Tướng đã ngã', `${sim.downed.size}/${sim.squadOrder.length}`],
    troops ? ['Lính đã ngã', `${Math.max(0, troops - sim.troops().length)}/${troops}`] : null,
  ];
};

/** Tổng máu còn lại của cả đội tướng chia cho tổng máu tối đa. Tướng đã gục tính là 0. */
function teamHealth(sim: AssaultSim): number {
  const team = [sim.commander!, ...sim.allyHeroes];
  return team.reduce((s, u) => s + (u.alive ? Math.max(0, u.hp) : 0), 0) / Math.max(1, team.reduce((s, u) => s + u.maxHp, 0));
}

/** Vì sao thua: hết giờ, bỏ cuộc, hay cả đội đã gục. */
function fieldLoss(sim: AssaultSim): string {
  const left = fielded(sim, 'enemy');
  const boss = sim.tide!.bosses.find((b) => b.unit.alive);
  const foe = boss ? `${boss.unit.name} còn ${Math.max(1, Math.ceil((100 * boss.unit.hp) / boss.unit.maxHp))}% máu` : `địch còn ${left.length} quân`;
  if (sim.time >= sim.endsAt) return `Hết giờ khi ${foe}.`;
  return fielded(sim, 'ally').length ? `Bạn đã dừng trận khi ${foe}.` : `Cả đội đã gục khi ${foe}.`;
}

/** Phần chung của ải, tầng tháp và ô đất: bảng kết quả, nút đánh lại và nút sang trận kế tiếp. */
function fieldOutcome(o: { sim: AssaultSim; goal: RaidGoal; won: boolean; title: string; note: string; home: OutcomeAction; reward?: ResultReward | null; stars?: ResultCardSpec['stars']; next?: OutcomeAction; replay: boolean }): RaidOutcome {
  const { sim, won, next } = o;
  return {
    card: {
      tone: won ? 'victory' : sim.time >= sim.endsAt ? 'timeout' : 'defeat',
      title: o.title,
      note: o.note,
      stars: o.stars,
      reward: o.reward,
      stats: fieldStats(sim),
      foot: won ? null : 'Thử đổi chỗ đứng, thêm lính đỡ đòn ở hàng trước, hoặc nâng cấp tướng rồi đánh lại.',
    },
    actions: [o.home, ...(won ? [] : [NEW_FORCE]), ...(o.replay ? [{ label: 'Đánh lại', variant: next ? ('ghost' as const) : ('gold' as const), goal: o.goal }] : []), ...(next ? [next] : [])],
    next,
  };
}

const firstReward = (r: { resources: ResultReward['resources']; xp: number; heroXp: number }): ResultReward => ({ label: `Thưởng lần đầu: +${r.xp} XP, +${r.heroXp} XP tướng`, resources: r.resources });

function stageOutcome(goal: RaidGoal & { kind: 'stage' }, sim: AssaultSim, won: boolean): RaidOutcome {
  const { no } = goal;
  const st = adventureStage(no);
  let reward: ResultReward | null = null;
  let stars: ResultCardSpec['stars'] = null;
  if (won) {
    bus.emit('battle:victory', { source: 'campaign', stage: no });
    // Ghi sao trước khi cộng ải đã qua: sau đó mốc "Thắng trận" không còn là mới.
    stars = { id: no, ...recordStage(no, { won, seconds: sim.raidResult!.timeMs / 1000, health: teamHealth(sim) }) };
    const pay = grantAdventureStage(no);
    if (pay.firstClear) reward = firstReward(st.reward);
    else if (pay.repeatReward) reward = { label: `Thưởng đánh lại: +${pay.repeatReward.heroXp} XP tướng`, resources: { gold: pay.repeatReward.gold } };
  }
  const more = won && no < ADVENTURE_MAX_STAGE && no < adventureNextStage();
  return fieldOutcome({
    sim, goal, won, stars, reward, replay: true,
    title: won ? 'Qua ải' : 'Chưa qua ải',
    note: won ? `Đã qua ải ${no}: ${st.title}.` : fieldLoss(sim),
    home: { label: 'Về bản đồ', variant: 'ghost', open: 'stages' },
    next: more ? { label: `Sang ải ${no + 1}`, variant: 'gold', goal: { kind: 'stage', no: no + 1 } } : undefined,
  });
}

function floorOutcome(goal: RaidGoal & { kind: 'floor' }, sim: AssaultSim, won: boolean): RaidOutcome {
  const { no } = goal;
  let reward: ResultReward | null = null;
  if (won) {
    bus.emit('battle:victory', { source: 'tower', stage: no });
    if (grantTowerFloor(no)) reward = firstReward(towerReward(no));
  }
  const more = won && no < TOWER_MAX_FLOOR && no < towerNextFloor();
  return fieldOutcome({
    sim, goal, won, reward, replay: true,
    title: won ? 'Qua tầng' : 'Chưa qua tầng',
    note: won ? `Đã qua ${towerFloorLabel(no)}.` : fieldLoss(sim),
    home: { label: 'Về tháp', variant: 'ghost', open: 'tower' },
    next: more ? { label: `Lên tầng ${no + 1}`, variant: 'gold', goal: { kind: 'floor', no: no + 1 } } : undefined,
  });
}

function conquerOutcome(goal: RaidGoal & { kind: 'conquer' }, job: RaidJob, sim: AssaultSim, won: boolean): RaidOutcome {
  const { territory } = game();
  const tile = territory.tile(goal.tile)!;
  let reward: ResultReward | null = null;
  if (won) {
    const got = territory.conquer(tile.id);
    if (got) bus.emit('battle:victory', { source: 'territory' });
    if (got?.firstTime) reward = firstReward(tileReward(tile));
  }
  const near = won ? Object.values(territory.map.tiles).filter((t) => t.id !== tile.id && territory.canAttack(t.id).ok).sort((a, b) => a.level - b.level)[0] : undefined;
  return fieldOutcome({
    sim, goal, won, reward, replay: !won,
    title: won ? 'Đã chiếm ô' : 'Chưa chiếm được ô',
    note: won ? `Đã chiếm ${job.name}. Ô bắt đầu gửi tài nguyên về thành.` : fieldLoss(sim),
    home: { label: 'Về lãnh thổ', variant: 'ghost', open: 'map' },
    next: near ? { label: `Đánh ${near.name} (cấp ${near.level})`, variant: 'gold', goal: { kind: 'conquer', tile: near.id } } : undefined,
  });
}

/** Thử trận: không thưởng, không đổi tiến trình. Chỉ nói bên nào thắng và còn lại bao nhiêu. */
function sandboxOutcome(sim: AssaultSim, won: boolean): RaidOutcome {
  const line = (side: FieldSide) => `${fielded(sim, side).length} quân, ${Math.ceil(strength(sim, side) * 100)}% máu`;
  const stopped = sim.time < sim.endsAt && fielded(sim, 'ally').length > 0 && fielded(sim, 'enemy').length > 0;
  return {
    card: {
      tone: stopped ? 'aborted' : won ? 'victory' : 'defeat',
      title: stopped ? 'Đã dừng trận' : won ? 'Phe xanh thắng' : 'Phe đỏ thắng',
      note: sim.time >= sim.endsAt ? `Hết ${SANDBOX.timeMs / 60_000} phút, tính theo máu còn lại của hai bên.` : stopped ? 'Trận dừng khi hai bên vẫn còn quân.' : `${won ? 'Phe đỏ' : 'Phe xanh'} đã hết quân.`,
      stats: [
        ['Thời gian', fmtTime(sim.raidResult!.timeMs)],
        ['Phe xanh còn', line('ally')],
        ['Phe đỏ còn', line('enemy')],
      ],
      foot: 'Thử trận không có thưởng và không đổi tiến trình của bạn.',
    },
    actions: [
      { label: 'Về Viễn chinh', variant: 'ghost', open: 'sandbox' },
      { label: 'Đánh lại', variant: 'blue', goal: { kind: 'sandbox', go: true } },
      { label: 'Xếp lại quân', variant: 'gold', goal: { kind: 'sandbox' } },
    ],
  };
}

/** Câu hỏi lại trước khi bỏ ngang trận đang đánh. null: rời được ngay, không mất gì. */
export function quitAsk(job: RaidJob, sim: AssaultSim, fighting: boolean): { title: string; text: string; yes: string } | null {
  const { kind } = job.goal;
  if (kind === 'pvp' && !fighting) return { title: 'Rời làng này?', text: 'Lượt đánh đã tính rồi, rời đi là thua trận này.', yes: 'Chịu thua' };
  if (!fighting || kind === 'drill') return null;
  if (kind === 'sandbox') return { title: 'Dừng trận?', text: 'Trận thử dừng ngay. Đội hình hai bên vẫn được nhớ.', yes: 'Dừng trận' };
  if (sim.field) return { title: 'Bỏ cuộc?', text: `Trận này tính là thua, chưa ${kind === 'stage' ? 'qua ải' : kind === 'floor' ? 'qua tầng' : 'chiếm được ô'}. Bạn không mất gì.`, yes: 'Bỏ cuộc' };
  if (kind === 'pvp') return { title: 'Rút quân?', text: sim.stars ? `Trận kết thúc ngay. Bạn thắng với ${sim.stars} sao.` : 'Trận kết thúc ngay. Bạn chưa có sao nào nên tính là thua.', yes: 'Rút quân' };
  if (kind === 'hunt') return { title: 'Rút quân?', text: 'Rời trận khi La Hầu còn sống sẽ không nhận được thưởng.', yes: 'Rút quân' };
  if (job.role === 'attack') return { title: 'Rút quân?', text: `Trận kết thúc ngay. Bạn giữ ${sim.stars ? `${sim.stars} sao và số của cải đang có` : 'số của cải đang có, chưa có sao nào'}.`, yes: 'Rút quân' };
  if (sim.tide) {
    const n = sim.tide.cleared - (sim.raid.tide?.from ?? 1) + 1;
    return { title: 'Dừng trận?', text: n ? `Trận kết thúc ngay. Bạn nhận thưởng cho ${n} đợt đã quét sạch.` : 'Trận kết thúc ngay. Bạn chưa quét sạch đợt nào nên không có thưởng.', yes: 'Dừng trận' };
  }
  if (kind === 'tile') return { title: 'Bỏ ô này?', text: `Bỏ cuộc là mất ${job.name}.`, yes: 'Bỏ ô' };
  return { title: 'Bỏ cuộc?', text: 'Trận này tính là thua. Làng thật của bạn không mất gì.', yes: 'Bỏ cuộc' };
}

/** Gọi đúng một lần khi trận khép lại, kể cả khi người chơi rời đi trước lúc bảng kết quả hiện. */
export function settleRaid(job: RaidJob, sim: AssaultSim, squad: number): RaidOutcome {
  const { goal } = job;
  const won = sim.result?.outcome === 'victory';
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
    case 'stage':
      return stageOutcome(goal, sim, won);
    case 'floor':
      return floorOutcome(goal, sim, won);
    case 'conquer':
      return conquerOutcome(goal, job, sim, won);
    case 'sandbox':
      return sandboxOutcome(sim, won);
    default:
      return drillOutcome(job, sim, squad);
  }
}
