import { sfx } from '../../audio/Sfx';
import { setFightSetting } from '../../battle/fightSettings';
import {
  ADVENTURE_CHAPTERS,
  ADVENTURE_MAX_STAGE,
  adventureRepeatReward,
  adventureStagesOfChapter,
  type AdventureStageDef,
} from '../../config/campaign';
import {
  defenseReward,
  endlessWaveAffix,
  endlessWaveMilestoneReward,
  SIEGE_FORTRESSES,
  SIEGE_MAX_STAGE,
  siegeFortress,
  siegeRepeatReward,
  siegeReward,
  type DefenseMode,
  type SiegeFortressDef,
} from '../../config/defense';
import { isBossFloor, TOWER_MAX_FLOOR, towerEnemies, towerFloorLabel, towerLevel, towerReward } from '../../config/tower';
import { CIVS, type CivId } from '../../config/civilizations';
import { HEROES, type HeroId } from '../../config/heroes';
import {
  CIV_SIEGE_FORTS,
  CIV_SIEGE_HERO,
  civFrontTitle,
  civSiegeFortress,
  civSiegeRepeatReward,
  civSiegeReward,
  rivalCivs,
  type SiegeFront,
} from '../../config/siegeCivs';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import {
  adventureBest,
  adventureNextStage,
  claimDailyQuest,
  getDailyQuestStatuses,
  towerBest,
  towerNextFloor,
  unclaimedQuestCount,
} from '../../systems/DailyQuestManager';
import { button, rewardRow } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { territoryView, type TerritoryViewHandle } from '../territory/TerritoryView';
import { toast } from '../Toast';
import { pvpView, refreshPvp, type PvpViewHandle } from './PvpPanel';

type CampaignTab = 'stages' | 'tower' | 'defense' | 'siege' | 'endless' | 'map' | 'duel' | 'pvp' | 'quests';
let activeTab: CampaignTab = 'stages';
/** Hai tướng đã chọn ở tab Đối luyện, nhớ giữa các lần mở bảng. */
let duelMe: HeroId | null = null;
let duelFoe: HeroId | null = null;
/** Mặt trận đang xem trong tab Công thành: Pháo Đài Hắc Ám hoặc một nền văn minh. */
let siegeFront: SiegeFront = 'shadow';

/** Bảng Viễn chinh: Vượt ải (20 ải), Tháp thử thách (60 tầng), Bảo vệ thành, Công thành & Tử thủ, Bản đồ Lãnh thổ và Nhiệm vụ hằng ngày. */
export function openCampaign(initialTab?: CampaignTab | 'campaign' | 'train'): void {
  if (initialTab === 'campaign' || initialTab === 'train') activeTab = 'stages';
  else if (initialTab) activeTab = initialTab;
  else if (unclaimedQuestCount() > 0) activeTab = 'quests';

  refreshPvp();
  const ctx = game();
  const root = h('div.campaign-modal');
  const offs: (() => void)[] = [];
  let pickedTowerFloor: number | null = null;
  let pickedDefenseStage: number | null = null;

  const tabBtn = (id: CampaignTab, label: string) =>
    h(
      'button.tab',
      {
        type: 'button',
        role: 'tab',
        class: activeTab === id ? 'active' : undefined,
        'aria-selected': String(activeTab === id),
        onclick: () => {
          activeTab = id;
          render();
        },
      },
      label,
    );

  const launchAutoArena = (opts: { campaign?: number; tower?: number; tile?: string }) => {
    setFightSetting('autoSkill', true);
    setFightSetting('autoAdvance', true);
    bus.emit('ui:enterArena', { ...opts, trial: false });
  };

  const launchAutoDefense = (stage: number, mode: DefenseMode = 'defense', foeCiv?: CivId) => {
    setFightSetting('autoSkill', true);
    setFightSetting('autoSummon', true);
    setFightSetting('autoAdvance', mode !== 'endless');
    bus.emit('ui:enterDefense', { stage, mode, foeCiv });
  };

  const stageCard = (st: AdventureStageDef, best: number, next: number, heroLv: number) => {
    const cleared = st.id <= best;
    const unlocked = st.id <= next;
    const rep = adventureRepeatReward(st.id);
    const low = unlocked && heroLv < st.recommendedLevel;
    return h(
      'article.campaign-stage',
      { 'data-tier': st.tierClass, class: unlocked ? undefined : 'locked' },
      h(
        'div.campaign-stage-head',
        {},
        h('span.campaign-badge', { class: `tier-${st.tierClass}` }, `Ải ${st.id} · ${st.tierLabel}`),
        h('span.campaign-rec', { class: low ? 'warn' : undefined }, `Đề xuất Cấp ${st.recommendedLevel}+`),
        cleared
          ? h('span.campaign-cleared', {}, icon('check'), ' Đã vượt')
          : unlocked
            ? h('span.campaign-open-tag', {}, 'Đang mở')
            : h('span.muted', {}, icon('lock'), ` Vượt Ải ${st.id - 1} để mở`),
      ),
      h('h3.campaign-title', {}, st.title),
      h('p.campaign-lore', {}, st.lore),
      h(
        'div.campaign-foot',
        {},
        h(
          'div.campaign-reward',
          {},
          h('span.muted', {}, cleared ? `Cày lại (+${rep.heroXp} XP tướng):` : 'Thưởng lần đầu:'),
          rewardRow(cleared ? { gold: rep.gold } : st.reward.resources),
        ),
        h(
          'div.campaign-actions',
          {},
          button(cleared ? 'Đánh lại' : `Vượt ải ${st.id}`, {
            variant: !unlocked ? 'ghost' : st.tierClass === 'boss' ? 'red' : 'gold',
            disabled: !unlocked,
            onClick: () => {
              setFightSetting('autoAdvance', false);
              bus.emit('ui:enterArena', { campaign: st.id, trial: false });
            },
          }),
        ),
      ),
    );
  };

  const stagesView = () => {
    const best = adventureBest();
    const next = adventureNextStage();
    const done = best >= ADVENTURE_MAX_STAGE;
    const heroLv = ctx.heroes.level(ctx.heroes.leader());

    return h(
      'div.campaign-list',
      {},
      h(
        'div.tower-progress',
        {},
        h(
          'div.tower-best',
          {},
          h('span.muted', {}, 'Tiến độ Chiến dịch Vượt ải'),
          h('strong', {}, `${best}/${ADVENTURE_MAX_STAGE} ải`),
        ),
        h(
          'div.campaign-actions',
          {},
          button('Phòng thử chiêu', {
            variant: 'ghost',
            title: 'Vào sân tập thử toàn bộ kỹ năng & gọi lính miễn phí',
            onClick: () => {
              setFightSetting('autoAdvance', false);
              bus.emit('ui:enterArena', { roster: 'wolves', trial: true });
            },
          }),
          button(done ? `Tự cày Ải ${ADVENTURE_MAX_STAGE}` : `⚡ Tự động vượt ải (từ Ải ${next})`, {
            variant: 'gold',
            title: 'Tự bật Tự chiêu + Tự qua ải liên tiếp cho đến khi gặp ải chưa đủ sức',
            onClick: () => launchAutoArena({ campaign: next }),
          }),
        ),
      ),
      ...ADVENTURE_CHAPTERS.flatMap((ch) => [
        h('div.campaign-chap-block', {}, h('h4.campaign-chapter', {}, `Chương ${ch.no} · ${ch.title}`), h('p.campaign-intro', {}, ch.intro)),
        ...adventureStagesOfChapter(ch.no).map((st) => stageCard(st, best, next, heroLv)),
      ]),
    );
  };

  const towerView = () => {
    const best = towerBest();
    const next = towerNextFloor();
    const done = best >= TOWER_MAX_FLOOR;
    const targetFloor = Math.min(next, Math.max(1, pickedTowerFloor ?? next));
    const enemies = towerEnemies(targetFloor);
    const names = [...new Set(enemies.map((e) => e.name))];
    const count = (n: string) => enemies.filter((e) => e.name === n).length;
    const rw = towerReward(targetFloor);
    const alreadyCleared = targetFloor <= best;
    const upcoming = [next, next + 1, next + 2].filter((f) => f <= TOWER_MAX_FLOOR);
    const heroLv = ctx.heroes.level(ctx.heroes.leader());

    const floorPicker =
      next > 1
        ? h(
            'label.stage-pick-row',
            {},
            h('span.muted', {}, 'Chọn tầng đánh:'),
            (() => {
              const sel = h(
                'select',
                { 'aria-label': 'Chọn tầng tháp' },
                ...Array.from({ length: next }, (_, i) => {
                  const f = i + 1;
                  return h('option', { value: String(f), selected: f === targetFloor }, `${towerFloorLabel(f)}${f <= best ? ' (Đã qua)' : ' (Mới)'}`);
                }),
              ) as HTMLSelectElement;
              sel.addEventListener('change', () => {
                pickedTowerFloor = Number(sel.value);
                render();
              });
              return sel;
            })(),
          )
        : null;

    return h(
      'div.campaign-list',
      {},
      h(
        'p.campaign-intro',
        {},
        'Tháp thử thách gồm 60 tầng với cấp quái cố định tăng dần từ cấp 1 đến 100. Tầng 5, 10, 15... là tầng Đại Boss. Bật Tự động leo tháp để tướng tự tung kỹ năng và leo liên tục tới tầng cao nhất có thể!',
      ),
      h(
        'div.tower-progress',
        {},
        h('div.tower-best', {}, h('span.muted', {}, 'Tầng cao nhất đã qua'), h('strong', {}, best ? `${best}/${TOWER_MAX_FLOOR}` : 'Chưa có')),
        h(
          'div.tower-steps',
          { 'aria-label': 'Các tầng sắp tới' },
          ...upcoming.map((f) => h('span.tower-step', { class: [f === next ? 'current' : '', isBossFloor(f) ? 'boss' : ''].join(' ').trim() || undefined }, String(f))),
        ),
        !done
          ? button(`⚡ Tự động leo tháp (Tầng ${next})`, {
              variant: 'gold',
              title: 'Tự động bật Tự chiêu và leo liên tiếp từng tầng cho tới khi thua hoặc phá đảo 60 tầng',
              onClick: () => launchAutoArena({ tower: next }),
            })
          : null,
      ),
      floorPicker,
      done
        ? h('article.campaign-stage', {}, h('h3.campaign-title', {}, `Đã chinh phục trọn vẹn ${TOWER_MAX_FLOOR} tầng!`), h('p.campaign-lore', {}, 'Bạn có thể chọn bất kỳ tầng nào ở trên để đánh lại thử sức.'))
        : null,
      h(
        'article.campaign-stage',
        { 'data-tier': isBossFloor(targetFloor) ? 'boss' : 'common' },
        h(
          'div.campaign-stage-head',
          {},
          h('span.campaign-badge', { class: isBossFloor(targetFloor) ? 'tier-boss' : 'tier-common' }, isBossFloor(targetFloor) ? 'Tầng boss' : 'Tầng thường'),
          h('span.campaign-rec', {}, `Đề xuất Tướng cấp ${towerLevel(targetFloor)}+ (hiện cấp ${heroLv})`),
          alreadyCleared ? h('span.campaign-cleared', {}, icon('check'), ' Đã nhận thưởng') : null,
        ),
        h('h3.campaign-title', {}, towerFloorLabel(targetFloor)),
        h('p.campaign-lore', {}, `Đối thủ: ${names.map((n) => (count(n) > 1 ? `${count(n)} ${n}` : n)).join(', ')}.`),
        h(
          'div.campaign-foot',
          {},
          h(
            'div.campaign-reward',
            {},
            h('span.muted', {}, alreadyCleared ? 'Tầng này đã nhận thưởng lần đầu' : `Thưởng lần đầu (+${rw.heroXp} XP tướng):`),
            alreadyCleared ? null : rewardRow(rw.resources),
          ),
          h(
            'div.campaign-actions',
            {},
            button(`Vào tầng ${targetFloor}`, {
              variant: isBossFloor(targetFloor) ? 'red' : 'blue',
              onClick: () => {
                setFightSetting('autoAdvance', false);
                bus.emit('ui:enterArena', { tower: targetFloor, trial: false });
              },
            }),
            !done
              ? button(`⚡ Tự leo từ tầng ${targetFloor}`, {
                  variant: 'gold',
                  onClick: () => launchAutoArena({ tower: targetFloor }),
                })
              : null,
          ),
        ),
      ),
    );
  };

  const defenseView = () => {
    const best = ctx.troops.bestStage;
    const maxStage = ctx.troops.maxPlayableStage;
    const targetStage = Math.min(maxStage, Math.max(1, pickedDefenseStage ?? maxStage));
    const rw = defenseReward(targetStage);
    const cleared = targetStage <= best;
    const lead = ctx.heroes.leader();

    return h(
      'div.campaign-list',
      {},
      h(
        'p.campaign-intro',
        {},
        'Chế độ Quân đoàn (Bảo vệ thành): Tướng thống lĩnh mang đầy đủ bộ kỹ năng & biến hình ra trận cùng 4 binh chủng quân đoàn để chặn 5 đợt quái bóng tối.',
      ),
      h(
        'div.tower-progress',
        {},
        h('div.tower-best', {}, h('span.muted', {}, 'Kỷ lục Bảo vệ thành'), h('strong', {}, best ? `Đã qua màn ${best}` : 'Chưa qua màn nào')),
        h(
          'div.campaign-actions',
          {},
          button('Quản lý Quân đoàn', { variant: 'ghost', onClick: () => bus.emit('ui:openArmy') }),
          button(`⚡ Tự động vượt màn ${maxStage}`, {
            variant: 'gold',
            title: 'Tự bật Tự chiêu + Tự gọi lính + Tự qua màn liên tiếp',
            onClick: () => launchAutoDefense(maxStage),
          }),
        ),
      ),
      maxStage > 1
        ? h(
            'label.stage-pick-row',
            {},
            h('span.muted', {}, 'Chọn màn chơi:'),
            (() => {
              const sel = h(
                'select',
                { 'aria-label': 'Chọn màn bảo vệ thành' },
                ...Array.from({ length: maxStage }, (_, idx) => {
                  const s = idx + 1;
                  return h('option', { value: String(s), selected: s === targetStage }, s <= best ? `Màn ${s} (Đã qua)` : `Màn ${s} (Mới)`);
                }),
              ) as HTMLSelectElement;
              sel.addEventListener('change', () => {
                pickedDefenseStage = Number(sel.value);
                render();
              });
              return sel;
            })(),
          )
        : null,
      h(
        'article.campaign-stage.campaign-defense-card',
        {},
        h(
          'div.campaign-stage-head',
          {},
          h('span.campaign-badge.tier-elite', {}, 'Chiến dịch Quân đoàn'),
          h('span.campaign-rec', {}, `Tướng thống lĩnh: Cấp ${ctx.heroes.level(lead)} · Thành chính: Cấp ${ctx.buildings.highestLevel('townhall')}`),
          cleared ? h('span.campaign-cleared', {}, icon('check'), ' Đã qua') : null,
        ),
        h('h3.campaign-title', {}, `Bảo vệ thành · Màn ${targetStage}`),
        h('p.campaign-lore', {}, '5 đợt quái Bóng lính, Bóng tốc và Bóng khổng lồ. Tướng thống lĩnh dùng kỹ năng phím Q/W/E (hoặc Tự chiêu), gọi quân phím 1–4 (hoặc Tự lính).'),
        h(
          'div.campaign-foot',
          {},
          h(
            'div.campaign-reward',
            {},
            h('span.muted', {}, cleared ? 'Đã nhận thưởng lần đầu' : `Thưởng lần đầu (+${rw.xp} XP, +${rw.heroXp} XP tướng):`),
            cleared ? null : rewardRow(rw.resources),
          ),
          h(
            'div.campaign-actions',
            {},
            button(`Vào màn ${targetStage}`, {
              variant: 'blue',
              onClick: () => {
                setFightSetting('autoAdvance', false);
                bus.emit('ui:enterDefense', { stage: targetStage });
              },
            }),
            button(`⚡ Tự vượt từ màn ${targetStage}`, {
              variant: 'gold',
              onClick: () => launchAutoDefense(targetStage, 'defense'),
            }),
          ),
        ),
      ),
      h(
        'article.campaign-stage',
        { 'data-tier': 'boss' },
        h(
          'div.campaign-stage-head',
          {},
          h('span.campaign-badge.tier-boss', {}, 'Mới · Thử thách Endgame'),
          h('span.campaign-rec', {}, `Công Thành ${ctx.troops.bestSiegeStage}/${SIEGE_MAX_STAGE} · Tử Thủ kỷ lục ${ctx.troops.bestEndlessWave} đợt`),
        ),
        h('h3.campaign-title', {}, 'Đã phá đảo màn thường? Thử sức Công Thành Chiến & Huyết Chiến Tử Thủ!'),
        h('p.campaign-lore', {}, 'Đạp đổ 15 Pháo Đài Hắc Ám: hai bên cùng đào vàng mua quân, phá Trụ Hộ Thành rồi phá nhà chính địch, không giới hạn thời gian. Hoặc bước vào Tử Thủ Vô Tận đối đầu Đại Ma Thần mỗi 5 đợt.'),
        h(
          'div.campaign-actions',
          {},
          button('🔥 Công Thành Chiến', {
            variant: 'red',
            onClick: () => {
              activeTab = 'siege';
              render();
            },
          }),
          button('💀 Tử Thủ Vô Tận', {
            variant: 'blue',
            onClick: () => {
              activeTab = 'endless';
              render();
            },
          }),
        ),
      ),
    );
  };

  /** Đối luyện: hai tướng của người chơi đấu một đấu một, giữ nguyên cấp hiện tại. */
  const duelView = () => {
    const owned = ctx.heroes.owned();
    const me = duelMe && owned.includes(duelMe) ? duelMe : ctx.heroes.leader();
    const foe = duelFoe && owned.includes(duelFoe) ? duelFoe : (owned.find((id) => id !== me) ?? me);
    const pick = (label: string, current: HeroId, set: (id: HeroId) => void) =>
      h(
        'div.deploy-squad',
        { role: 'group', 'aria-label': label },
        h('span.deploy-squad-lbl', {}, label),
        h(
          'div.deploy-squad-list',
          {},
          ...owned.map((id) => {
            const d = HEROES[id];
            return h(
              'button.deploy-hero-pick',
              {
                type: 'button',
                class: id === current ? 'active' : undefined,
                'aria-pressed': String(id === current),
                style: `--civ:${CIVS[d.civ].color}`,
                onclick: () => {
                  set(id);
                  render();
                },
              },
              h('img', { src: d.portrait(ctx.heroes.tier(id)), alt: '', draggable: 'false' }),
              h('span', {}, h('strong', {}, d.name), h('small', {}, `Cấp ${ctx.heroes.level(id)}`)),
            );
          }),
        ),
      );
    return h(
      'div.campaign-list',
      {},
      h('p.campaign-intro', {}, 'Chọn hai tướng của bạn để đấu một đấu một. Mỗi tướng giữ cấp hiện tại và tự tung chiêu. Vào trận, bấm khung tướng của bạn nếu muốn tự điều khiển.'),
      pick('Tướng của bạn', me, (id) => (duelMe = id)),
      pick('Đối thủ', foe, (id) => (duelFoe = id)),
      h(
        'article.campaign-stage',
        {},
        h('h3.campaign-title', {}, `${HEROES[me].name} đấu với ${HEROES[foe].name}`),
        h('p.campaign-lore', {}, 'Trận dài tối đa 3 phút, không có lính và Phó tướng. Kết quả không có thưởng.'),
        h(
          'div.campaign-actions',
          {},
          button('Đổi bên', {
            variant: 'ghost',
            disabled: me === foe,
            onClick: () => {
              duelMe = foe;
              duelFoe = me;
              render();
            },
          }),
          button('Vào Đối luyện', { variant: 'gold', onClick: () => bus.emit('ui:enterArena', { duel: { me, foe } }) }),
        ),
      ),
    );
  };

  const siegeCard = (f: SiegeFortressDef, bestSiege: number, maxPlayable: number, heroLv: number) => {
    const cleared = f.stage <= bestSiege;
    const unlocked = f.stage <= maxPlayable;
    const rw = siegeReward(f.stage);
    const rep = siegeRepeatReward(f.stage);
    const low = unlocked && heroLv < f.recommendedLevel;
    const bossTxt =
      f.bossGuard === 'dual'
        ? 'Song Ma Thần: Cổ Thụ Ma Thần & Viêm Ma Vương'
        : f.bossGuard === 'infernoBoss'
          ? 'Đại Boss giữ cổng: Viêm Ma Vương'
          : 'Đại Boss giữ cổng: Cổ Thụ Ma Thần';
    return h(
      'article.campaign-stage',
      { 'data-tier': f.stage % 5 === 0 ? 'boss' : 'elite', class: unlocked ? undefined : 'locked' },
      h(
        'div.campaign-stage-head',
        {},
        h('span.campaign-badge', { class: f.stage % 5 === 0 ? 'tier-boss' : 'tier-elite' }, `Pháo Đài ${f.stage}/${SIEGE_MAX_STAGE}`),
        h('span.campaign-rec', { class: low ? 'warn' : undefined }, `Đề xuất Tướng Cấp ${f.recommendedLevel}+`),
        cleared
          ? h('span.campaign-cleared', {}, icon('check'), ' Đã đạp đổ')
          : unlocked
            ? h('span.campaign-open-tag', {}, 'Mục tiêu hiện tại')
            : h('span.muted', {}, icon('lock'), ` Phá Pháo Đài ${f.stage - 1} để mở`),
      ),
      h('h3.campaign-title', {}, f.name),
      h('p.campaign-lore', {}, `${f.lore} (${bossTxt}).`),
      h(
        'div.campaign-foot',
        {},
        h(
          'div.campaign-reward',
          {},
          h('span.muted', {}, cleared ? `Chinh phạt lại (+${rep.heroXp} XP tướng):` : `Thưởng phá đảo (+${rw.xp} XP, +${rw.heroXp} XP tướng):`),
          rewardRow(cleared ? rep.resources : rw.resources),
        ),
        h(
          'div.campaign-actions',
          {},
          button(cleared ? 'Chinh phạt lại' : `Công Pháo Đài ${f.stage}`, {
            variant: !unlocked ? 'ghost' : f.stage % 5 === 0 ? 'red' : 'gold',
            disabled: !unlocked,
            onClick: () => {
              setFightSetting('autoAdvance', false);
              bus.emit('ui:enterDefense', { stage: f.stage, mode: 'siege' });
            },
          }),
        ),
      ),
    );
  };

  const civFortCard = (civ: CivId, k: number, heroLv: number) => {
    const f = civSiegeFortress(civ, k);
    const best = ctx.troops.bestCivSiege(civ);
    const cleared = k <= best;
    const unlocked = k <= ctx.troops.maxPlayableCivSiege(civ);
    const rw = civSiegeReward(k);
    const rep = civSiegeRepeatReward(k);
    const low = unlocked && heroLv < f.recommendedLevel;
    const last = k === CIV_SIEGE_FORTS;
    return h(
      'article.campaign-stage',
      { 'data-tier': last ? 'boss' : 'elite', class: unlocked ? undefined : 'locked' },
      h(
        'div.campaign-stage-head',
        {},
        h('span.campaign-badge', { class: last ? 'tier-boss' : 'tier-elite' }, `Pháo đài ${k}/${CIV_SIEGE_FORTS}`),
        h('span.campaign-rec', { class: low ? 'warn' : undefined }, `Đề xuất cấp ${f.recommendedLevel}+`),
        cleared
          ? h('span.campaign-cleared', {}, icon('check'), ' Đã chiếm')
          : unlocked
            ? h('span.campaign-open-tag', {}, 'Mục tiêu hiện tại')
            : h('span.muted', {}, icon('lock'), ` Chiếm pháo đài ${k - 1} để mở`),
      ),
      h('h3.campaign-title', {}, f.name),
      h('p.campaign-lore', {}, `${f.lore} Tướng giữ cổng: ${HEROES[f.heroId].name}.`),
      h(
        'div.campaign-foot',
        {},
        h(
          'div.campaign-reward',
          {},
          h('span.muted', {}, cleared ? `Chinh phạt lại (+${rep.heroXp} XP tướng):` : `Thưởng lần đầu (+${rw.xp} XP, +${rw.heroXp} XP tướng):`),
          rewardRow(cleared ? rep.resources : rw.resources),
        ),
        h(
          'div.campaign-actions',
          {},
          button(cleared ? 'Chinh phạt lại' : `Công ${f.name}`, {
            variant: !unlocked ? 'ghost' : last ? 'red' : 'gold',
            disabled: !unlocked,
            onClick: () => {
              setFightSetting('autoAdvance', false);
              bus.emit('ui:enterDefense', { stage: k, mode: 'siege', foeCiv: civ });
            },
          }),
        ),
      ),
    );
  };

  /** Hàng chọn mặt trận: Pháo Đài Hắc Ám và từng nền văn minh đối địch. */
  const frontPicker = (rivals: CivId[]) =>
    h(
      'div.siege-fronts',
      { role: 'tablist', 'aria-label': 'Chọn mặt trận công thành' },
      ...(['shadow', ...rivals] as SiegeFront[]).map((fr) => {
        const label =
          fr === 'shadow'
            ? `Hắc Ám ${ctx.troops.bestSiegeStage}/${SIEGE_MAX_STAGE}`
            : `${CIVS[fr].name} ${ctx.troops.bestCivSiege(fr)}/${CIV_SIEGE_FORTS}`;
        return h(
          'button.siege-front',
          {
            type: 'button',
            role: 'tab',
            class: siegeFront === fr ? 'active' : undefined,
            'aria-selected': String(siegeFront === fr),
            style: fr === 'shadow' ? undefined : `--front:${CIVS[fr].color}`,
            onclick: () => {
              siegeFront = fr;
              sfx.ui();
              render();
            },
          },
          label,
        );
      }),
    );

  const civFrontView = (civ: CivId, heroLv: number) => {
    const next = ctx.troops.maxPlayableCivSiege(civ);
    const best = ctx.troops.bestCivSiege(civ);
    const nextF = civSiegeFortress(civ, next);
    const nextCleared = next <= best;
    const nextRw = nextCleared ? civSiegeRepeatReward(next) : civSiegeReward(next);
    return [
      h(
        'article.war-mode-card.civ-front.siege-spotlight',
        { style: `--front:${CIVS[civ].color}` },
        h(
          'div.siege-spot-body',
          {},
          h(
            'div.campaign-stage-head',
            {},
            h('span.campaign-badge.tier-boss', {}, `${civFrontTitle(civ)} · ${best}/${CIV_SIEGE_FORTS}`),
            h('span.campaign-rec', { class: heroLv < nextF.recommendedLevel ? 'warn' : undefined }, `Mục tiêu: ${nextF.name} (Cấp ${nextF.recommendedLevel}+)`),
          ),
          h('h3', {}, `Công thành ${CIVS[civ].name} · Tướng giữ cổng: ${HEROES[CIV_SIEGE_HERO[civ]].name}`),
          h(
            'p',
            {},
            `Quân thủ thành là ${CIVS[civ].troopName.toLowerCase()} của ${CIVS[civ].name}. Còn 65% máu thành, ${HEROES[CIV_SIEGE_HERO[civ]].name} xuất kích; còn 30% máu, đội cấm vệ xông ra.`,
          ),
        ),
        h(
          'div.campaign-foot',
          {},
          h(
            'div.campaign-reward',
            {},
            h('span.muted', {}, nextCleared ? `Chinh phạt lại (+${nextRw.heroXp} XP tướng):` : `Thưởng chiếm thành (+${(nextRw as ReturnType<typeof civSiegeReward>).xp} XP, +${nextRw.heroXp} XP tướng):`),
            rewardRow(nextRw.resources),
          ),
          h(
            'div.campaign-actions',
            {},
            button(`⚔️ Công ${nextF.name}`, {
              variant: 'red',
              onClick: () => {
                setFightSetting('autoAdvance', false);
                bus.emit('ui:enterDefense', { stage: next, mode: 'siege', foeCiv: civ });
              },
            }),
            button(`⚡ Tự công`, {
              variant: 'gold',
              onClick: () => launchAutoDefense(next, 'siege', civ),
            }),
          ),
        ),
      ),
      h('div.siege-grid', {}, ...Array.from({ length: CIV_SIEGE_FORTS }, (_, i) => civFortCard(civ, i + 1, heroLv))),
    ];
  };

  const siegeView = () => {
    const ownCiv = ctx.data.civ ?? HEROES[ctx.heroes.leader()]?.civ ?? 'longtoc';
    const rivals = rivalCivs(ownCiv);
    if (siegeFront !== 'shadow' && !rivals.includes(siegeFront)) siegeFront = 'shadow';
    const heroLv = ctx.heroes.level(ctx.heroes.leader());
    if (siegeFront !== 'shadow') {
      return h(
        'div.campaign-list',
        {},
        frontPicker(rivals),
        ...civFrontView(siegeFront, heroLv),
      );
    }
    const bestSiege = ctx.troops.bestSiegeStage;
    const nextSiege = ctx.troops.maxPlayableSiegeStage;
    const curFort = siegeFortress(nextSiege);
    const curCleared = nextSiege <= bestSiege;
    const curRw = curCleared ? siegeRepeatReward(nextSiege) : siegeReward(nextSiege);
    const activeChapter = curFort.chapter;
    const chapters: (1 | 2 | 3)[] = [1, 2, 3];

    return h(
      'div.campaign-list',
      {},
      frontPicker(rivals),
      h(
        'article.war-mode-card.siege-spotlight',
        {},
        h(
          'div.siege-spot-body',
          {},
          h(
            'div.campaign-stage-head',
            {},
            h('span.campaign-badge.tier-boss', {}, `Tiến độ Hắc Ám · ${bestSiege}/${SIEGE_MAX_STAGE}`),
            h('span.campaign-rec', { class: heroLv < curFort.recommendedLevel ? 'warn' : undefined }, `Đề xuất Tướng Cấp ${curFort.recommendedLevel}+`),
          ),
          h('h3', {}, `Mục tiêu tiếp theo: PĐ ${nextSiege} · ${curFort.name}`),
          h(
            'p',
            {},
            `${curFort.lore} Hai nhà chính ở hai đầu đường, không giới hạn thời gian. Chiếm ba điểm giữa sân để có vàng và thêm lính, ra lệnh Phòng thủ (Z), Giữ vị trí (X), Tấn công (C) và tự dẫn tướng. Phá Trụ Hộ Thành giữa đường để gỡ khiên rồi đánh sập nhà chính địch.`,
          ),
        ),
        h(
          'div.campaign-foot',
          {},
          h(
            'div.campaign-reward',
            {},
            h('span.muted', {}, curCleared ? `Chinh phạt lại (+${curRw.heroXp} XP tướng):` : `Thưởng phá đảo (+${(curRw as ReturnType<typeof siegeReward>).xp} XP, +${curRw.heroXp} XP tướng):`),
            rewardRow(curRw.resources),
          ),
          h(
            'div.campaign-actions',
            {},
            button(`⚔️ Công Pháo Đài ${nextSiege}`, {
              variant: 'red',
              onClick: () => {
                setFightSetting('autoAdvance', false);
                bus.emit('ui:enterDefense', { stage: nextSiege, mode: 'siege' });
              },
            }),
            button(`⚡ Tự công (PĐ ${nextSiege})`, {
              variant: 'gold',
              title: 'Tự bật Tự chiêu + Tự lính + Tự Quân lệnh + Tự tiến đánh pháo đài kế tiếp',
              onClick: () => launchAutoDefense(nextSiege, 'siege'),
            }),
          ),
        ),
      ),
      ...chapters.map((ch) => {
        const list = SIEGE_FORTRESSES.filter((f) => f.chapter === ch);
        const clearedInChap = list.filter((f) => f.stage <= bestSiege).length;
        const det = h(
          'details.siege-chap-acc',
          { open: ch === activeChapter ? '' : undefined },
          h(
            'summary.siege-chap-sum',
            {},
            h('strong', {}, list[0].chapterTitle),
            h('span.siege-chap-prog', { class: clearedInChap === list.length ? 'done' : undefined }, `${clearedInChap}/${list.length} Pháo Đài`),
          ),
          h('div.siege-grid', {}, ...list.map((f) => siegeCard(f, bestSiege, nextSiege, heroLv))),
        );
        return det;
      }),
    );
  };

  const endlessView = () => {
    const bestEndless = ctx.troops.bestEndlessWave;
    const nextWave = bestEndless + 1;
    const nextMilestone = endlessWaveMilestoneReward(nextWave);
    const affixes = [1, 2, 3, 5].map((w) => endlessWaveAffix(w));

    return h(
      'div.campaign-list',
      {},
      h(
        'article.war-mode-card.endless.siege-spotlight',
        {},
        h(
          'div.siege-spot-body',
          {},
          h(
            'div.campaign-stage-head',
            {},
            h('span.campaign-badge.tier-elite', {}, `Kỷ lục hiện tại · ${bestEndless} đợt`),
            h('span.campaign-rec', {}, 'Ngưỡng sức mạnh Endgame · Không giới hạn đợt'),
          ),
          h('h3', {}, 'Huyết Chiến Tử Thủ (Vô Tận)'),
          h(
            'p',
            {},
            'Quái khởi đầu ngay từ ngưỡng Endgame và tăng tiến sức mạnh mỗi đợt. Điều khiển trực tiếp đội hình 5 tướng kết hợp Gia Cố Thành [R], Mưa Hỏa Tiễn [T] và Trống Trận [Y] để giữ cổng lâu nhất!',
          ),
        ),
        h(
          'div.campaign-foot',
          {},
          h(
            'div.campaign-reward',
            {},
            h('span.muted', {}, `Thưởng mốc kỷ lục Đợt ${nextWave} (+${nextMilestone.xp} XP, +${nextMilestone.heroXp} XP tướng):`),
            rewardRow(nextMilestone.resources),
          ),
          h(
            'div.campaign-actions',
            {},
            button('⚔️ Vào Tử Thủ Vô Tận', {
              variant: 'blue',
              onClick: () => {
                setFightSetting('autoAdvance', false);
                bus.emit('ui:enterDefense', { stage: 1, mode: 'endless' });
              },
            }),
            button('⚡ Tự động Tử Thủ', {
              variant: 'gold',
              title: 'Tự bật Tự chiêu + Tự lính + Tự phát Quân lệnh phòng ngự',
              onClick: () => launchAutoDefense(1, 'endless'),
            }),
          ),
        ),
      ),
      h(
        'div.siege-grid',
        {},
        ...affixes.map((af) =>
          h(
            'article.campaign-stage',
            { 'data-tier': af.id === 'bloodmoon' ? 'boss' : 'elite' },
            h(
              'div.campaign-stage-head',
              {},
              h('span.campaign-badge', { class: af.id === 'bloodmoon' ? 'tier-boss' : 'tier-elite' }, af.id === 'bloodmoon' ? 'Mỗi 5 đợt' : 'Đột biến luân phiên'),
            ),
            h('h3.campaign-title', {}, af.label),
            h('p.campaign-lore', {}, af.desc),
          ),
        ),
      ),
    );
  };

  const questsView = () => {
    const statuses = getDailyQuestStatuses();
    return h(
      'div.quest-list',
      {},
      ...statuses.map((q) => {
        const pct = Math.round((q.progress / q.def.target) * 100);
        return h(
          'article.quest-card',
          { class: q.claimed ? 'claimed' : q.done ? 'ready' : undefined },
          h(
            'div.quest-main',
            {},
            h('h4', {}, q.def.title),
            h('p.muted', {}, q.def.description),
            h('div.quest-bar', {}, h('div.quest-fill', { style: `width:${pct}%` })),
            h('div.quest-meta', {}, h('span', {}, `Tiến độ: ${q.progress}/${q.def.target}`), rewardRow(q.def.reward.resources)),
          ),
          button(q.claimed ? 'Đã nhận' : q.done ? 'Nhận thưởng' : 'Chưa xong', {
            variant: q.done && !q.claimed ? 'green' : 'ghost',
            disabled: !q.done || q.claimed,
            onClick: () => {
              if (claimDailyQuest(q.def.id)) {
                sfx.ui();
                toast(`Đã nhận thưởng nhiệm vụ "${q.def.title}"!`, 'success');
              }
            },
          }),
        );
      }),
    );
  };

  let mapHandle: TerritoryViewHandle | null = null;
  let pvpHandle: PvpViewHandle | null = null;
  const render = () => {
    mapHandle?.dispose();
    mapHandle = null;
    pvpHandle?.dispose();
    pvpHandle = null;
    ctx.territory.tick();
    const readyQuests = unclaimedQuestCount();
    const tabs = h(
      'nav.tabs.campaign-tabs',
      { role: 'tablist' },
      tabBtn('stages', `Vượt ải (${adventureBest()}/${ADVENTURE_MAX_STAGE})`),
      tabBtn('tower', `Tháp (${towerBest()}/${TOWER_MAX_FLOOR})`),
      tabBtn('defense', `Thủ thành (Màn ${ctx.troops.maxPlayableStage})`),
      tabBtn('siege', `Công thành (${ctx.troops.bestSiegeStage}/${SIEGE_MAX_STAGE})`),
      tabBtn('endless', `Tử thủ (${ctx.troops.bestEndlessWave} đợt)`),
      tabBtn('map', ctx.territory.raid ? 'Lãnh thổ (!)' : 'Lãnh thổ'),
      tabBtn('duel', 'Đối luyện'),
      tabBtn('pvp', 'Đấu người chơi'),
      tabBtn('quests', readyQuests > 0 ? `Nhiệm vụ (${readyQuests})` : 'Nhiệm vụ'),
    );
    if (activeTab === 'map') mapHandle = territoryView();
    if (activeTab === 'pvp') pvpHandle = pvpView();
    const body =
      activeTab === 'map'
        ? mapHandle!.el
        : activeTab === 'duel'
          ? duelView()
        : activeTab === 'pvp'
          ? pvpHandle!.el
        : activeTab === 'stages'
          ? stagesView()
          : activeTab === 'tower'
            ? towerView()
            : activeTab === 'defense'
              ? defenseView()
              : activeTab === 'siege'
                ? siegeView()
                : activeTab === 'endless'
                  ? endlessView()
                  : questsView();
    root.replaceChildren(tabs, body);
    // Màn máy tính xếp tab một hàng cuộn ngang: kéo tab đang chọn vào tầm nhìn.
    const active = tabs.querySelector<HTMLElement>('.tab.active');
    if (active) tabs.scrollLeft = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
  };

  openModal({
    title: 'Viễn chinh & Thử thách',
    subtitle: 'Vượt ải, Tháp thử thách, Bảo vệ thành Quân đoàn, Lãnh thổ và Nhiệm vụ hằng ngày',
    className: 'modal-campaign',
    onClose: () => {
      mapHandle?.dispose();
      pvpHandle?.dispose();
      offs.forEach((off) => off());
    },
    content: () => root,
  });
  render();
  offs.push(bus.on('quest:changed', render), bus.on('learning:changed', render), bus.on('army:changed', render));
}
