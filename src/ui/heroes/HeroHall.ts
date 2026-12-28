import { fightSettings } from '../../battle/fightSettings';
import { CIV_ORDER, CIVS } from '../../config/civilizations';
import { HERO_OWNERS } from '../../config/exclusive';
import { formName, heroFullArt, lightCss, oneLook } from '../../config/heroArt';
import { HEROES, heroTierOf, rarityOfHero, type HeroId } from '../../config/heroes';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { button } from '../common';
import { h, icon } from '../dom';
import { openModal, type ModalHandle } from '../Modal';
import { openLearning } from '../panels/LearningPanel';
import { awakenTab, infoTab, ROMAN, shortName, skillsTab, tamingTab, teamTab, type HallActions } from './heroTabs';

type HallTab = 'info' | 'skills' | 'awaken' | 'team' | 'taming';

const TAB_LABEL: Record<HallTab, string> = {
  info: 'Hồ sơ',
  skills: 'Kỹ năng',
  awaken: 'Thức tỉnh',
  team: 'Đội hình',
  taming: 'Thu phục',
};

/** Thẻ đang xem, giữ giữa các lần mở. */
let lastTab: HallTab = 'info';

/** Tướng hiện trong hàng chọn: đang có trước, rồi tới tướng còn gom được ở Giếng Ước. Tướng độc quyền chưa có thì ẩn. */
function hallHeroes(): HeroId[] {
  const { heroes } = game();
  const byCiv = (a: HeroId, b: HeroId) => CIV_ORDER.indexOf(HEROES[a].civ) - CIV_ORDER.indexOf(HEROES[b].civ);
  const owned = heroes.owned().sort(byCiv);
  const rest = (Object.keys(HEROES) as HeroId[]).filter((id) => !owned.includes(id) && !HERO_OWNERS[id]).sort(byCiv);
  return [...owned, ...rest];
}

/** Đại sảnh tướng: tranh toàn thân, hàng chọn tướng và các thẻ hồ sơ, kỹ năng, thức tỉnh, đội hình. */
export function openHeroes(focus?: HeroId): void {
  const ctx = game();
  let selected: HeroId = focus ?? ctx.heroes.leader();
  let tab: HallTab = focus ? 'info' : lastTab;
  let modal: ModalHandle;
  const seen = new Map<HeroId, number>();
  const offs: (() => void)[] = [];

  const art = h('div.hall-art');
  const who = h('div.hall-who');
  /** Đổi tranh lớn giữa hình người và dạng biến hình, chỉ hiện với tướng có tranh của cả hai. */
  const formBtn = h('button.hall-form', { type: 'button', hidden: true, onclick: () => ((inForm = !inForm), drawStage()) });
  const stage = h(
    'section.hall-stage',
    { 'aria-live': 'polite' },
    art,
    fightSettings().reducedFx ? null : h('div.hall-motes', { 'aria-hidden': 'true' }, ...Array.from({ length: 12 }, () => h('i'))),
    who,
    h('button.hall-nav.prev', { type: 'button', 'aria-label': 'Tướng trước', onclick: () => step(-1) }, icon('chevronDown')),
    h('button.hall-nav.next', { type: 'button', 'aria-label': 'Tướng sau', onclick: () => step(1) }, icon('chevronDown')),
    formBtn,
  );
  const strip = h('div.hall-strip', { role: 'group', 'aria-label': 'Chọn tướng' });
  const tabs = h('div.hall-tabs', { role: 'tablist', 'aria-label': 'Thông tin tướng' });
  const panel = h('div.hall-panel', { role: 'tabpanel' });
  const foot = h('div.hall-foot');
  const root = h('div.hall', {}, stage, strip, tabs, panel, foot);

  const pick = (id: HeroId) => {
    if (id === selected) return;
    selected = id;
    inForm = false;
    render();
    panel.scrollTop = 0;
  };
  const step = (by: number) => {
    const list = hallHeroes();
    pick(list[(list.indexOf(selected) + by + list.length) % list.length]);
  };
  const act: HallActions = {
    pick,
    close: () => modal.close(),
    learn: () => {
      modal.close();
      openLearning();
    },
  };

  /** Tranh lớn đang là dạng biến hình của tướng. */
  let inForm = false;
  /** Khung tranh: chỉ thay ảnh khi đổi tướng hoặc đổi dạng, để nâng cấp không làm tranh chớp. */
  let shown = '';
  const drawStage = () => {
    const def = HEROES[selected];
    const level = ctx.heroes.level(selected);
    const tier = heroTierOf(level || 1, def);
    const civ = CIVS[def.civ];
    const rar = rarityOfHero(selected, tier);
    const one = oneLook(selected);
    stage.style.setProperty('--light', lightCss(selected));
    stage.classList.toggle('locked', !level);
    const form = formName(selected), src = heroFullArt(selected, inForm);
    if (shown !== src) {
      shown = src;
      const img = h('img.hall-full', { alt: inForm ? `${def.name}, ${form}` : def.name, draggable: 'false', src });
      const ready = () => {
        img.classList.add('in');
        warmNext();
      };
      if (img.complete && img.naturalWidth) requestAnimationFrame(ready);
      else img.addEventListener('load', ready, { once: true });
      // Trong lúc chờ tranh lớn, chân dung làm mờ giữ đúng tông màu.
      art.replaceChildren(h('div.hall-blur', { style: `background-image:url(${def.portrait(tier)})` }), img);
    }
    formBtn.hidden = !form;
    formBtn.textContent = inForm ? 'Xem hình người' : `Xem ${form}`;
    who.replaceChildren(
      h('span.hall-title', {}, def.title),
      h('h3', {}, def.name),
      h(
        'div.hall-tags',
        {},
        h('span.hall-tag.civ', { style: `--civ:${civ.color}`, title: civ.motto }, civ.name),
        level ? null : h('span.hall-tag.off', {}, icon('lock'), 'Chưa có'),
        level || def.rank ? h('span.hall-tag.rarity', { style: `--rar:${rar.css}` }, rar.name) : null,
        def.role ? h('span.hall-tag', {}, def.role) : null,
      ),
      h(
        'button.hall-looks',
        { type: 'button', 'aria-label': 'Xem các bậc thức tỉnh', onclick: () => open('awaken') },
        ...def.tierNames.map((name, i) =>
          h(
            'span',
            { class: `${one ? 'star ' : ''}${!level || i + 1 > tier ? 'later' : i + 1 === tier ? 'now' : ''}`, title: `Bậc ${ROMAN[i]}: ${name}` },
            one ? '★' : h('img', { src: def.portrait(i + 1), alt: '', draggable: 'false', loading: 'lazy' }),
          ),
        ),
      ),
    );
    const before = seen.get(selected);
    seen.set(selected, level);
    if (before && level > before) burst(level, level - before);
  };

  /** Chớp sáng và số cấp bay lên khi tướng vừa được nâng. */
  const burst = (level: number, gained: number) => {
    stage.querySelector('.hall-burst')?.remove();
    const el = h('div.hall-burst', {}, h('b', {}, `Cấp ${level}`), gained > 1 ? h('span', {}, `+${gained} cấp`) : null);
    stage.append(el);
    setTimeout(() => el.remove(), 1500);
  };

  /** Tải sẵn tranh hai tướng kế bên để bấm sang là thấy ngay. */
  const warmNext = () => {
    const list = hallHeroes();
    const at = list.indexOf(selected);
    for (const by of [1, -1]) new Image().src = heroFullArt(list[(at + by + list.length) % list.length]);
    if (formName(selected)) new Image().src = heroFullArt(selected, !inForm);
  };

  const drawStrip = () => {
    const team = ctx.heroes.activeTeam();
    strip.replaceChildren(
      ...hallHeroes().map((id) => {
        const d = HEROES[id];
        const level = ctx.heroes.level(id);
        const at = team.indexOf(id);
        return h(
          'button.hall-chip',
          {
            type: 'button',
            'aria-pressed': String(id === selected),
            class: level ? undefined : 'off',
            style: `--civ:${CIVS[d.civ].color}`,
            onclick: () => pick(id),
          },
          h(
            'span.hc-pic',
            {},
            h('img', { src: d.portrait(heroTierOf(level || 1, d)), alt: '', draggable: 'false' }),
            level ? null : icon('lock', 'hc-lock'),
            at === 0 ? icon('flag', 'hc-lead') : null,
            level && ctx.heroes.check(id).ok ? icon('arrowUp', 'hc-up') : null,
          ),
          h('strong', {}, shortName(id)),
          h('small', {}, level ? `Cấp ${level}` : 'Chưa có'),
        );
      }),
    );
    const on = strip.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on) strip.scrollLeft = Math.max(0, on.offsetLeft + on.offsetWidth / 2 - strip.clientWidth / 2);
  };

  const tabList = (): HallTab[] => {
    const own = !!ctx.heroes.get(selected);
    return own ? ['info', 'skills', 'awaken', 'team', ...(selected === 'megumi' ? (['taming'] as const) : [])] : ['info', 'skills', 'awaken'];
  };

  /** Chấm sáng trên thẻ khi có việc làm được ngay. */
  const hasNews = (t: HallTab): boolean => {
    const check = ctx.heroes.check(selected);
    if (t === 'info') return check.ok && !check.awakening;
    if (t === 'awaken') return check.ok && check.awakening;
    if (t === 'team') {
      const free = ctx.heroes.team().slice(0, ctx.heroes.teamSlots()).some((x) => !x);
      return free && ctx.heroes.owned().length > ctx.heroes.activeTeam().length;
    }
    return false;
  };

  const open = (t: HallTab) => {
    tab = t;
    lastTab = t;
    drawTabs();
    drawPanel();
    panel.scrollTop = 0;
    // Trên điện thoại cả bảng cuộn chung: đầu thẻ vừa mở đang khuất sau hàng tên thẻ (hàng này dính) thì kéo xuống lại.
    const hidden = tabs.getBoundingClientRect().bottom + parseFloat(getComputedStyle(root).rowGap) - panel.getBoundingClientRect().top;
    if (hidden > 1) modal.body.scrollTop -= hidden;
  };

  const drawTabs = () => {
    const list = tabList();
    if (!list.includes(tab)) tab = 'info';
    tabs.replaceChildren(
      ...list.map((t) =>
        h(
          'button',
          { type: 'button', role: 'tab', 'aria-selected': String(t === tab), class: hasNews(t) ? 'news' : undefined, onclick: () => open(t) },
          TAB_LABEL[t],
        ),
      ),
    );
  };

  const drawPanel = () => {
    const nodes =
      tab === 'skills'
        ? skillsTab(selected)
        : tab === 'awaken'
          ? awakenTab(selected)
          : tab === 'team'
            ? teamTab(selected, act)
            : tab === 'taming'
              ? tamingTab()
              : infoTab(selected, act);
    panel.dataset.tab = tab;
    panel.replaceChildren(...nodes);
    if (tab === 'awaken') {
      const row = panel.querySelector<HTMLElement>('.hall-tier-row');
      const now = row?.querySelector<HTMLElement>('.current');
      if (row && now) row.scrollLeft = now.offsetLeft - (row.clientWidth - now.offsetWidth) / 2;
    }
  };

  const drawFoot = () => {
    const lead = ctx.heroes.activeTeam()[0];
    const own = !!ctx.heroes.get(selected);
    const up = ctx.heroes.check(selected);
    const canLead = own && lead !== selected;
    foot.replaceChildren(
      ...[
        canLead
          ? button(`Cho ${shortName(selected)} dẫn đầu`, {
              variant: 'ghost',
              title: 'Tướng dẫn đầu ra trận và đi dạo trong làng.',
              onClick: () => ctx.heroes.setTeamSlot(0, selected),
            })
          : null,
        button(lead ? `Luyện tập cùng ${shortName(lead)}` : 'Luyện tập', {
          variant: up.ok ? 'ghost' : 'gold',
          cls: up.ok && canLead ? 'hall-wide' : undefined,
          disabled: !lead,
          title: lead ? 'Đấu thử với một đối thủ bóng. Không mất gì khi thua.' : 'Cần ít nhất một tướng trong đội hình',
          onClick: () => bus.emit('ui:enterArena'),
        }),
        // Điện thoại: khung nâng cấp nằm dưới tranh, phải cuộn mới thấy, nên đủ điều kiện thì có thêm nút ở thanh đáy.
        up.ok
          ? button(h('span', {}, icon('arrowUp'), up.awakening ? ' Thức tỉnh' : ` Lên cấp ${ctx.heroes.level(selected) + 1}`), {
              variant: 'gold',
              cls: 'hall-quick-up',
              onClick: () => void ctx.heroes.levelUp(selected),
            })
          : null,
      ].filter((x): x is HTMLButtonElement => !!x),
    );
  };

  const render = () => {
    drawStage();
    drawStrip();
    drawTabs();
    drawPanel();
    drawFoot();
  };
  // Nâng nhiều cấp một lần phát hàng chục sự kiện: gộp lại, chỉ vẽ một lần sau cùng.
  let queued = false;
  const refresh = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      render();
    });
  };

  // Vuốt ngang trên tranh để đổi tướng.
  let from: { x: number; y: number } | null = null;
  stage.addEventListener('pointerdown', (e) => (from = { x: e.clientX, y: e.clientY }));
  stage.addEventListener('pointerup', (e) => {
    if (from && Math.abs(e.clientX - from.x) > 44 && Math.abs(e.clientX - from.x) > 1.6 * Math.abs(e.clientY - from.y)) step(e.clientX < from.x ? 1 : -1);
    from = null;
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (document.querySelector('#modal-root > :last-child .hall') !== root) return;
    step(e.key === 'ArrowRight' ? 1 : -1);
  };
  document.addEventListener('keydown', onKey);

  modal = openModal({
    title: 'Đại sảnh tướng',
    subtitle: 'Học để nhận XP, rồi nâng cấp và thức tỉnh tướng',
    className: 'modal-heroes',
    content: root,
    onClose: () => {
      document.removeEventListener('keydown', onKey);
      offs.forEach((off) => off());
    },
  });
  offs.push(
    bus.on('hero:changed', refresh),
    bus.on('resources:changed', refresh),
    bus.on('building:updated', refresh),
    bus.on('equipment:changed', refresh),
    bus.on('gacha:changed', refresh),
  );
  render();
}
