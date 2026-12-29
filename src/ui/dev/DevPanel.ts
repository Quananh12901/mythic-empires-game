import { getDef } from '../../config/buildings';
import { CIV_ORDER, CIVS, type CivId } from '../../config/civilizations';
import { DEV_SAVE_KEY } from '../../config/constants';
import { MAX_LEVEL, tierLabel, tierOf, tierRange, tierColor, TIER_NUMERALS } from '../../config/evolution';
import { HEROES, heroesOfCiv, mustWish, type HeroId } from '../../config/heroes';
import { TRI_SKILL_HEROES } from '../../config/triSkillHeroes';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import type { BuildingInstance } from '../../core/types';
import { xpForLevel } from '../../systems/PlayerManager';
import { button } from '../common';
import { h, icon } from '../dom';
import { toast } from '../Toast';

/** Địa chỉ trang khi bỏ ?dev, để quay về chơi thật. */
function normalUrl(): string {
  const url = new URL(location.href);
  url.searchParams.delete('dev');
  return url.toString();
}

/**
 * Bảng công cụ cho nhà phát triển, chỉ có khi mở trang với ?dev.
 * Mọi thay đổi ghi vào DEV_SAVE_KEY; dữ liệu chơi thật chỉ được đọc một lần để làm bản khởi đầu.
 */
export function setupDevPanel(parent: HTMLElement): void {
  const ctx = game();
  let selectedId: string | null = ctx.buildings.list().find((b) => b.type === 'townhall')?.id ?? null;
  let open = !window.matchMedia('(max-width: 760px)').matches;

  const banner = h(
    'button.dev-banner',
    { type: 'button', title: 'Mở hoặc đóng bảng công cụ', 'aria-expanded': String(open) },
    icon('gear'),
    h('span', {}, 'Chế độ nhà phát triển'),
    h('small', {}, 'dữ liệu thử nghiệm riêng'),
  );
  const panel = h('aside.dev-panel.frame', { 'aria-label': 'Công cụ nhà phát triển' });
  panel.hidden = !open;
  banner.addEventListener('click', () => {
    open = !open;
    panel.hidden = !open;
    banner.setAttribute('aria-expanded', String(open));
    if (open) render();
  });
  parent.append(banner, panel);

  const selected = (): BuildingInstance | undefined => (selectedId ? ctx.buildings.get(selectedId) : undefined);

  const setLevel = (level: number, animate = false) => {
    const b = selected();
    if (!b) return;
    ctx.buildings.devSetLevel(b.id, level, animate);
  };

  const render = () => {
    if (!open) return;
    const all = [...ctx.buildings.list()].filter((b) => b.type !== 'wall');
    const walls = ctx.buildings.list().filter((b) => b.type === 'wall');
    if (!selected()) selectedId = all[0]?.id ?? null;
    const b = selected();
    /** Bản lưu thử chưa có tướng này: một nút thêm thay cho các nút không có tác dụng. */
    const notOwned = (hid: HeroId) =>
      h(
        'div.dev-row',
        {},
        h('p.dev-meta', {}, `Bản lưu thử chưa có ${HEROES[hid].name}.`),
        button(`Thêm ${HEROES[hid].name}`, {
          variant: 'gold',
          onClick: () => {
            ctx.heroes.devGrant(hid);
            render();
          },
        }),
      );

    const select = h('select.dev-select', { 'aria-label': 'Công trình' });
    for (const o of all) {
      select.append(h('option', { value: o.id, selected: o.id === selectedId }, `${getDef(o.type).name} · cấp ${o.level}`));
    }
    if (walls[0]) select.append(h('option', { value: walls[0].id, selected: walls[0].id === selectedId }, `Tường thành (${walls.length} đoạn) · cấp ${walls[0].level}`));
    select.addEventListener('change', () => {
      selectedId = select.value;
      bus.emit('ui:focusBuilding', { id: selectedId });
      render();
    });

    const sections: HTMLElement[] = [h('div.dev-row', {}, select)];

    if (b) {
      const def = getDef(b.type);
      const lv = Math.max(1, b.level);
      const tier = tierOf(lv);
      const range = tierRange(tier);
      const slider = h('input.dev-slider', {
        type: 'range',
        min: 1,
        max: def.maxLevel,
        value: lv,
        'aria-label': 'Cấp',
        style: `--tier:${tierColor(tier).css}`,
      });
      const readout = h('strong.dev-level', {}, `Cấp ${lv}`, h('span', { style: `color:${tierColor(tier).css}` }, ` · ${tierLabel(tier)}`));
      slider.addEventListener('input', () => {
        const v = Number(slider.value);
        readout.firstChild!.textContent = `Cấp ${v}`;
      });
      slider.addEventListener('change', () => setLevel(Number(slider.value)));

      const tiers = h(
        'div.dev-tiers',
        {},
        ...Array.from({ length: tierOf(def.maxLevel) }, (_, i) =>
          h(
            'button.dev-tier',
            {
              type: 'button',
              class: i + 1 === tier ? 'on' : undefined,
              style: `--tier:${tierColor(i + 1).css}`,
              title: `${tierLabel(i + 1)}: cấp ${tierRange(i + 1).from}`,
              onclick: () => setLevel(tierRange(i + 1).from),
            },
            TIER_NUMERALS[i],
          ),
        ),
      );

      sections.push(
        h('div.dev-row.between', {}, readout, h('span.muted', {}, `Cấp ${range.from} đến ${range.to}`)),
        slider,
        h(
          'div.dev-row',
          {},
          button('−1', { variant: 'ghost', onClick: () => setLevel(lv - 1), disabled: lv <= 1 }),
          button('+1', { variant: 'ghost', onClick: () => setLevel(lv + 1), disabled: lv >= def.maxLevel }),
          button('+1 có hiệu ứng', {
            variant: 'blue',
            title: 'Lên một cấp, chạy hiệu ứng tiến hóa nếu sang bậc mới',
            onClick: () => setLevel(lv + 1, true),
            disabled: lv >= def.maxLevel,
          }),
        ),
        tiers,
        h(
          'div.dev-row',
          {},
          button('Ranh giới bậc tới', {
            variant: 'ghost',
            title: 'Đặt ở cấp cuối của bậc hiện tại, rồi bấm +1 có hiệu ứng để xem tiến hóa',
            onClick: () => setLevel(Math.min(def.maxLevel, range.to)),
          }),
          button('Xem hiệu ứng', {
            variant: 'gold',
            title: 'Chạy lại hiệu ứng tiến hóa của bậc hiện tại',
            onClick: () => bus.emit('ui:playEvolution', { id: b.id }),
          }),
        ),
        button(`Đặt mọi công trình cấp ${lv}`, {
          variant: 'ghost',
          cls: 'dev-wide',
          onClick: () => {
            for (const o of ctx.buildings.list()) ctx.buildings.devSetLevel(o.id, lv);
            toast(`Mọi công trình đã ở cấp ${lv}`, 'info');
            render();
          },
        }),
      );
    }

    const learning = ctx.data.learning;
    sections.push(
      h('div.dev-sep', {}, 'Tài nguyên và tiến độ'),
      h(
        'div.dev-row',
        {},
        button('+10.000 mỗi loại', { variant: 'ghost', onClick: () => ctx.resources.add({ gold: 10000, wood: 10000, stone: 10000, knowledge: 500 }) }),
        button('Hoàn thành hết', {
          variant: 'ghost',
          onClick: () => toast(`Đã hoàn thành ${ctx.buildings.devFinishAll()} việc`, 'info'),
        }),
      ),
      h(
        'div.dev-row',
        {},
        button('Tua 1 giờ', { variant: 'ghost', onClick: () => ctx.buildings.devSkipTime(3_600_000) }),
        button('Mở khoá mọi bài', {
          variant: 'ghost',
          onClick: () => {
            for (const l of Object.values(ctx.lessonsBySubject)) l.curriculum.unlockAll = true;
            toast('Đã mở mọi bài học đã soạn', 'info');
          },
        }),
        button('+1 cấp người chơi', {
          variant: 'ghost',
          onClick: () => ctx.player.addXp(xpForLevel(ctx.player.level + 1) - ctx.player.xp),
        }),
        button('+10 câu đúng', {
          variant: 'ghost',
          onClick: () => {
            learning.correct += 10;
            learning.answered += 10;
            for (let i = 0; i < 10; i++) learning.correctIds.push(`dev-${learning.correctIds.length}`);
            bus.emit('learning:changed');
            render();
          },
        }),
      ),
      h('p.dev-meta', {}, `Người chơi cấp ${ctx.player.level} · ${learning.correctIds.length} câu đúng khác nhau · tối đa cấp ${MAX_LEVEL}`),
      h('div.dev-sep', {}, 'Tướng Kael'),
      ...(ctx.heroes.get('kael')
        ? [
            h('p.dev-meta', {}, `Kael cấp ${ctx.heroes.level('kael')}, ${ctx.heroes.get('kael')?.xp ?? 0} XP chưa dùng`),
            h(
              'div.dev-row',
              {},
              button('Trình xem chuyển động', { variant: 'gold', onClick: () => bus.emit('ui:openAnimLab') }),
              button('Đấu trường', {
                variant: 'blue',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, 'kael');
                  bus.emit('ui:enterArena');
                },
              }),
            ),
            h(
              'div.dev-row',
              {},
              ...[1, 10, 21, 41, 61, 81, 100].map((lv) =>
                button(String(lv), { variant: 'ghost', title: `Đặt Kael cấp ${lv}`, onClick: () => {
                  ctx.heroes.devSetLevel('kael', lv);
                  render();
                } }),
              ),
            ),
            button('+1.000 XP tướng', { variant: 'ghost', cls: 'dev-wide', onClick: () => ctx.heroes.addXp(1000) }),
          ]
        : [notOwned('kael')]),
      h('div.dev-sep', {}, 'Tướng Tôn Ngộ Không'),
      ...(ctx.heroes.get('wukong')
        ? [
            h(
              'p.dev-meta',
              {},
              `Ngộ Không cấp ${ctx.heroes.level('wukong')}${ctx.heroes.activeTeam()[0] === 'wukong' ? ', đang dẫn đầu' : ''}`,
            ),
            h(
              'div.dev-row',
              {},
              button('Trình xem Ngộ Không', { variant: 'gold', onClick: () => bus.emit('ui:openWukongLab') }),
              button('Cho dẫn đầu', {
                variant: 'ghost',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, 'wukong');
                  render();
                },
              }),
              button('Đấu trường', {
                variant: 'blue',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, 'wukong');
                  bus.emit('ui:enterArena');
                },
              }),
            ),
            h(
              'div.dev-row',
              {},
              ...[1, 10, 21, 41, 61, 81, 100].map((lv) =>
                button(String(lv), {
                  variant: 'ghost',
                  title: `Đặt Ngộ Không cấp ${lv}`,
                  onClick: () => {
                    ctx.heroes.devSetLevel('wukong', lv);
                    render();
                  },
                }),
              ),
            ),
          ]
        : [notOwned('wukong')]),
      ...(ctx.heroes.get('kael')
        ? [
              button('Cho Kael dẫn đầu lại', {
                variant: 'ghost',
                cls: 'dev-wide',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, 'kael');
                  render();
                },
              }),
            ]
          : []),
        ...(Object.keys(TRI_SKILL_HEROES) as HeroId[]).flatMap((hid) => {
          const hd = HEROES[hid];
          // Tướng phải quay ở Giếng Ước: bản lưu thử chưa có thì hiện nút thêm thay cho việc phải quay.
          if (!ctx.heroes.get(hid)) return hd.bossOnly ? [h('div.dev-sep', {}, `Tướng ${hd.name} (Săn boss)`), notOwned(hid)] : mustWish(hid) ? [h('div.dev-sep', {}, `Tướng ${hd.name} (Giếng Ước)`), notOwned(hid)] : [];
          return [
            h('div.dev-sep', {}, `Tướng ${hd.name} (${hd.bossOnly ? 'Săn boss' : hd.gachaOnly ? 'Giếng Ước' : CIVS[hd.civ].name})`),
            h('p.dev-meta', {}, `${hd.name} cấp ${ctx.heroes.level(hid)}${ctx.heroes.leader() === hid ? ', đang dẫn đầu' : ''}`),
            h(
              'div.dev-row',
              {},
              button('Cho dẫn đầu', {
                variant: 'ghost',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, hid);
                  render();
                },
              }),
              button('Đấu trường', {
                variant: 'blue',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, hid);
                  bus.emit('ui:enterArena');
                },
              }),
              button('Giữ làng', {
                variant: 'gold',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, hid);
                  bus.emit('ui:enterAssault', { kind: 'hold', stage: 1 });
                },
              }),
              button('Thú triều', {
                variant: 'gold',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, hid);
                  bus.emit('ui:enterAssault', { kind: 'tide' });
                },
              }),
              button('Thủ thành', {
                variant: 'ghost',
                onClick: () => {
                  ctx.heroes.setTeamSlot(0, hid);
                  bus.emit('ui:enterDefense', { stage: 1 });
                },
              }),
            ),
            h(
              'div.dev-row',
              {},
              ...[1, 10, 21, 41, 61, 81, 100].map((lv) =>
                button(String(lv), {
                  variant: 'ghost',
                  title: `Đặt ${hd.name} cấp ${lv}`,
                  onClick: () => {
                    ctx.heroes.devSetLevel(hid, lv);
                    render();
                  },
                }),
              ),
            ),
          ];
        }),
        h('div.dev-sep', {}, 'Nền văn minh (?dev)'),
        h('p.dev-meta', {}, `Đang chọn: ${ctx.data.civ ? CIVS[ctx.data.civ].name : 'Tất cả phe (theo tướng dẫn đầu)'}`),
        h(
          'div.dev-row',
          {},
          button('Tất cả', {
            variant: !ctx.data.civ ? 'gold' : 'ghost',
            onClick: () => {
              ctx.data.civ = null;
              for (const hid of Object.keys(HEROES) as HeroId[]) {
                if (!ctx.data.heroes.roster[hid]) ctx.heroes.devGrant(hid);
              }
              bus.emit('hero:changed', { id: 'team' });
              render();
            },
          }),
          ...CIV_ORDER.map((cid: CivId) =>
            button(CIVS[cid].name, {
              variant: ctx.data.civ === cid ? 'gold' : 'ghost',
              onClick: () => {
                ctx.data.civ = cid;
                const lead = heroesOfCiv(cid)[0];
                if (!ctx.data.heroes.roster[lead]) ctx.data.heroes.roster[lead] = { level: 1, xp: 0 };
                ctx.heroes.setTeamSlot(0, lead);
                render();
              },
            }),
          ),
        ),
        h('div.dev-sep', {}, 'Dữ liệu'),
        h('p.dev-meta', {}, `Đang ghi vào khoá ${DEV_SAVE_KEY}. Dữ liệu chơi thật không bị thay đổi.`),
        h(
          'div.dev-row',
          {},
          button('Chép lại từ bản chơi thật', {
            variant: 'ghost',
            onClick: () => {
              ctx.saves.discard();
              localStorage.removeItem(DEV_SAVE_KEY);
              location.reload();
            },
          }),
          button('Thoát', {
            variant: 'red',
            onClick: () => {
              ctx.saves.saveNow();
              location.href = normalUrl();
            },
          }),
        ),
      );
      panel.replaceChildren(h('header.dev-head', {}, h('h3', {}, 'Xem nhanh cấp và bậc')), ...sections);
    };

    bus.on('world:selected', ({ id }) => {
      if (id) {
        selectedId = id;
        render();
      }
    });
    bus.on('building:updated', ({ building }) => building.id === selectedId && render());
    bus.on('building:added', render);
    bus.on('player:changed', render);
    bus.on('hero:changed', render);

    // Phím tắt: [ và ] giảm, tăng cấp công trình đang chọn.
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const b = selected();
      if (!b) return;
      if (e.key === ']') setLevel(b.level + 1, true);
      if (e.key === '[') setLevel(b.level - 1);
    });

    document.body.classList.add('dev-mode');
    render();
  }
