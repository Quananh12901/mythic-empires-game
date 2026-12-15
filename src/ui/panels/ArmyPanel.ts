import { setFightSetting } from '../../battle/fightSettings';
import { civTroops, TROOP_MAX_LEVEL, type TroopDef } from '../../config/army';
import { CIV_ORDER, CIVS } from '../../config/civilizations';
import { SIEGE_MAX_STAGE, siegeFortress } from '../../config/defense';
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
    const up5 =
      !check.maxed && lv + 1 < TROOP_MAX_LEVEL
        ? button('+5 cấp', {
            variant: 'ghost',
            disabled: !check.ok,
            title: 'Nâng nhanh tối đa 5 cấp liên tiếp theo tài nguyên hiện có',
            onClick: () => {
              let count = 0;
              for (let i = 0; i < 5 && ctx.troops.upgrade(def.kind); i++) count++;
              if (count > 0) toast(`${def.name} tăng +${count} cấp (lên cấp ${ctx.troops.level(def.kind)})`, 'success');
              else toast(ctx.troops.check(def.kind).reason ?? 'Chưa nâng được', 'error');
            },
          })
        : null;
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
      h('div.troop-up-row', {}, up, up5),
    );
  };

  let pickedStage: number | null = null;
  let pickedSiege: number | null = null;
  const render = () => {
    const best = ctx.troops.bestStage;
    const maxStage = ctx.troops.maxPlayableStage;
    const targetStage = Math.min(maxStage, Math.max(1, pickedStage ?? maxStage));
    const bestSiege = ctx.troops.bestSiegeStage;
    const maxSiege = ctx.troops.maxPlayableSiegeStage;
    const targetSiege = Math.min(maxSiege, Math.max(1, pickedSiege ?? maxSiege));
    const bestEndless = ctx.troops.bestEndlessWave;
    const stageSelect =
      maxStage > 1
        ? (() => {
            const sel = h(
              'select.army-stage-sel',
              { 'aria-label': 'Chọn màn bảo vệ thành' },
              ...Array.from({ length: maxStage }, (_, idx) => {
                const s = idx + 1;
                return h('option', { value: String(s), selected: s === targetStage }, s <= best ? `Màn ${s} (Đã qua)` : `Màn ${s} (Mới)`);
              }),
            ) as HTMLSelectElement;
            sel.addEventListener('change', () => {
              pickedStage = Number(sel.value);
              render();
            });
            return sel;
          })()
        : null;
    const defense = h(
      'section.army-defense',
      {},
      h(
        'div',
        {},
        h('h3', {}, 'Bảo vệ thành (Chế độ Quân đoàn)'),
        h(
          'p',
          {},
          best
            ? `Đã qua màn ${best}. Tướng thống lĩnh mang đủ bộ kỹ năng (phím Q/W/E hoặc Tự chiêu) sát cánh cùng quân đoàn chặn 5 đợt quái.`
            : 'Tướng thống lĩnh mang đủ bộ kỹ năng sát cánh cùng quân đoàn chặn 5 đợt quái từ cổng thành.',
        ),
      ),
      h(
        'div.campaign-actions',
        {},
        stageSelect,
        button(`Vào màn ${targetStage}`, {
          variant: 'blue',
          cls: 'army-defense-go',
          onClick: () => {
            setFightSetting('autoAdvance', false);
            bus.emit('ui:enterDefense', { stage: targetStage });
          },
        }),
        button(`⚡ Tự vượt màn ${targetStage}`, {
          variant: 'gold',
          cls: 'army-defense-go',
          title: 'Tự bật Tự chiêu + Tự gọi lính + Tự qua màn liên tiếp',
          onClick: () => {
            setFightSetting('autoSkill', true);
            setFightSetting('autoSummon', true);
            setFightSetting('autoAdvance', true);
            bus.emit('ui:enterDefense', { stage: targetStage, mode: 'defense' });
          },
        }),
      ),
    );

    const siegeSelect =
      maxSiege > 1
        ? (() => {
            const sel = h(
              'select.army-stage-sel',
              { 'aria-label': 'Chọn pháo đài công thành' },
              ...Array.from({ length: maxSiege }, (_, idx) => {
                const s = idx + 1;
                return h(
                  'option',
                  { value: String(s), selected: s === targetSiege },
                  `PĐ ${s}: ${siegeFortress(s).name}${s <= bestSiege ? ' (Đã phá)' : ' (Mới)'}`,
                );
              }),
            ) as HTMLSelectElement;
            sel.addEventListener('change', () => {
              pickedSiege = Number(sel.value);
              render();
            });
            return sel;
          })()
        : null;

    const endgameModes = h(
      'div.war-mode-grid',
      {},
      h(
        'section.war-mode-card',
        {},
        h(
          'div',
          {},
          h('h3', {}, `🔥 Công Thành Chiến (${bestSiege}/${SIEGE_MAX_STAGE} Pháo Đài)`),
          h(
            'p',
            {},
            `Đạp đổ ${siegeFortress(targetSiege).name} (Đề xuất Cấp ${siegeFortress(targetSiege).recommendedLevel}+): phá Trụ Hộ Thành, né Đại Pháo Hắc Hỏa & gọi Xe Công Thành [R]!`,
          ),
        ),
        h(
          'div.campaign-actions',
          {},
          siegeSelect,
          button(`Công PĐ ${targetSiege}`, {
            variant: 'red',
            onClick: () => {
              setFightSetting('autoAdvance', false);
              bus.emit('ui:enterDefense', { stage: targetSiege, mode: 'siege' });
            },
          }),
          button(`⚡ Tự công PĐ ${targetSiege}`, {
            variant: 'gold',
            onClick: () => {
              setFightSetting('autoSkill', true);
              setFightSetting('autoSummon', true);
              setFightSetting('autoAdvance', true);
              bus.emit('ui:enterDefense', { stage: targetSiege, mode: 'siege' });
            },
          }),
        ),
      ),
      h(
        'section.war-mode-card.endless',
        {},
        h(
          'div',
          {},
          h('h3', {}, `🛡️ Huyết Chiến Tử Thủ (Kỷ lục: ${bestEndless} Đợt)`),
          h(
            'p',
            {},
            'Thủ thành sinh tồn vô hạn đợt ở ngưỡng sức mạnh Endgame: Đột biến mỗi đợt, Đại Ma Thần mỗi 5 đợt, dùng Gia Cố Thành [R] · Mưa Hỏa Tiễn [T] · Trống Trận [Y]!',
          ),
        ),
        h(
          'div.campaign-actions',
          {},
          button('Tử Thủ Vô Tận', {
            variant: 'blue',
            onClick: () => {
              setFightSetting('autoAdvance', false);
              bus.emit('ui:enterDefense', { stage: 1, mode: 'endless' });
            },
          }),
          button('⚡ Tự động Tử Thủ', {
            variant: 'gold',
            onClick: () => {
              setFightSetting('autoSkill', true);
              setFightSetting('autoSummon', true);
              setFightSetting('autoAdvance', false);
              bus.emit('ui:enterDefense', { stage: 1, mode: 'endless' });
            },
          }),
        ),
      ),
    );
    // Tài khoản đã chọn nền văn minh thì chỉ thấy lính của phe mình và phe của tướng mở từ Giếng Ước.
    const heroCivs = new Set(ctx.heroes.owned().map((id) => HEROES[id].civ));
    const groups = civGroups().filter((g) => !ctx.data.civ || g.civ === ctx.data.civ || heroCivs.has(g.civ)).map((g) =>
      h(
        'section.army-group',
        { 'data-civ': g.civ, style: `--civ:${g.color}` },
        h('div.army-group-head', {}, h('h3', {}, g.title), h('p', {}, g.note)),
        h('div.troop-grid', {}, ...civTroops(g.civ).map(card)),
      ),
    );
    root.replaceChildren(defense, endgameModes, ...groups);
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
