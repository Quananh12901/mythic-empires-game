import { civTroops, TROOP_MAX_LEVEL, type TroopDef } from '../../config/army';
import { CIV_ORDER, CIVS } from '../../config/civilizations';
import { HEROES } from '../../config/heroes';
import { heroesFor } from '../../systems/SaveManager';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { formatNumber } from '../../utils/format';
import { troopIcon } from '../army/SummonMenu';
import { button, costRow } from '../common';
import { h } from '../dom';
import { openModal } from '../Modal';
import { toast } from '../Toast';

const RES_NAME = { wood: 'gỗ', stone: 'đá' } as const;

/**
 * Mỗi nền văn minh một nhóm lính. Ghi chú nêu tướng dẫn quân và tài nguyên nâng cấp.
 * Tính lúc mở bảng (sau khi đăng nhập) để không nêu tướng độc quyền của người khác.
 */
const civGroups = () => CIV_ORDER.map((civ) => {
  const c = CIVS[civ];
  const leaders = heroesFor(civ).map((id) => HEROES[id].name).join(', ');
  return {
    civ,
    color: c.color,
    title: `${c.troopName} · ${c.name}`,
    note: `Đi theo ${leaders}. Nâng cấp tốn vàng và ${RES_NAME[c.troopResource]}.`,
  };
});

/** Bảng Quân đoàn: chỉ số, cấp và giá của 8 loại lính, nút vào màn bảo vệ thành. */
export function openArmy(): void {
  const ctx = game();
  const root = h('div.army-hall');
  const offs: (() => void)[] = [];

  const stat = (label: string, now: number, next: number | null) =>
    h(
      'div.troop-stat',
      {},
      h('span', {}, label),
      h('strong', {}, formatNumber(now)),
      next !== null && next > now ? h('small', {}, `+${formatNumber(next - now)}`) : null,
    );

  const card = (def: TroopDef) => {
    const lv = ctx.troops.level(def.kind);
    const st = ctx.troops.stats(def.kind);
    const check = ctx.troops.check(def.kind);
    const next = check.next;
    const stats = h(
      'div.troop-stats',
      {},
      stat('Máu', st.hp, next?.hp ?? null),
      def.base.heal ? stat('Hồi máu', st.heal, next?.heal ?? null) : stat('Tấn công', st.atk, next?.atk ?? null),
      stat('Phòng thủ', st.def, next?.def ?? null),
    );
    const up = button(check.maxed ? 'Đã tối đa' : `Lên cấp ${lv + 1}`, {
      variant: 'gold',
      disabled: !check.ok,
      title: check.reason,
      cls: 'troop-up',
      onClick: () => {
        if (ctx.troops.upgrade(def.kind)) toast(`${def.name} lên cấp ${ctx.troops.level(def.kind)}`, 'success');
        else toast(ctx.troops.check(def.kind).reason ?? 'Chưa nâng được', 'error');
      },
    });
    return h(
      'article.troop-card',
      { 'data-kind': String(def.kind) },
      h(
        'header.troop-head',
        {},
        troopIcon(def.kind, 'troop-portrait'),
        h(
          'div.troop-name',
          {},
          h('h4', {}, def.name),
          h('span', {}, `${def.role} · ${def.melee ? 'Cận chiến' : 'Tầm xa'}`),
          h('span.troop-lv', {}, `Cấp ${lv}/${TROOP_MAX_LEVEL}`),
        ),
      ),
      stats,
      h('div.troop-row', {}, h('span.troop-label', {}, 'Gọi 1 lính'), costRow(ctx.troops.summonCost(def.kind), ctx.resources.all, true)),
      check.cost
        ? h('div.troop-row', {}, h('span.troop-label', {}, 'Nâng cấp'), costRow(check.cost, ctx.resources.all, true))
        : null,
      up,
    );
  };

  const render = () => {
    const best = ctx.troops.bestStage;
    const defense = h(
      'section.army-defense',
      {},
      h(
        'div',
        {},
        h('h3', {}, 'Bảo vệ thành'),
        h(
          'p',
          {},
          best
            ? `Đã qua màn ${best}. Quái kéo tới theo 5 đợt, gọi lính từ cổng thành để chặn chúng.`
            : 'Quái kéo tới theo 5 đợt, gọi lính từ cổng thành để chặn chúng. Mỗi lính tốn tài nguyên.',
        ),
      ),
      button(`Vào màn ${ctx.troops.maxPlayableStage}`, {
        variant: 'blue',
        cls: 'army-defense-go',
        onClick: () => bus.emit('ui:enterDefense', { stage: ctx.troops.maxPlayableStage }),
      }),
    );
    // Tài khoản đã chọn nền văn minh thì chỉ thấy lính của phe mình.
    const groups = civGroups().filter((g) => !ctx.data.civ || g.civ === ctx.data.civ).map((g) =>
      h(
        'section.army-group',
        { 'data-civ': g.civ, style: `--civ:${g.color}` },
        h('div.army-group-head', {}, h('h3', {}, g.title), h('p', {}, g.note)),
        h('div.troop-grid', {}, ...civTroops(g.civ).map(card)),
      ),
    );
    root.replaceChildren(defense, ...groups);
  };

  openModal({
    title: 'Quân đoàn',
    subtitle: 'Lính có máu và sát thương riêng, mạnh lên theo cấp',
    className: 'modal-army',
    onClose: () => offs.forEach((off) => off()),
    content: () => root,
  });
  render();
  offs.push(bus.on('army:changed', render), bus.on('resources:changed', render));
}
