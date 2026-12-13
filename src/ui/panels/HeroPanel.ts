import {
  hallTierForHeroTier,
  HEROES,
  heroStats,
  heroTierEnd,
  heroTierOf,
  heroXpToNext,
  KAEL_DRAGON_SKILLS,
  TEAM_SIZE,
  type HeroId,
  type SkillDef,
} from '../../config/heroes';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { WUKONG_TUNING } from '../../config/wukong';
import { CIV_ORDER, CIVS } from '../../config/civilizations';
import { formatNumber } from '../../utils/format';
import { buildingThumb, button, costRow } from '../common';
import { h, icon } from '../dom';
import { openModal } from '../Modal';
import { toast } from '../Toast';

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

const SKILL_KIND_LABEL: Record<SkillDef['kind'], string> = {
  basic: 'Đánh thường',
  auto: 'Tự động',
  mobility: 'Di chuyển',
  active: 'Chủ động',
  shield: 'Phòng thủ',
  passive: 'Nội tại',
  ultimate: 'Tuyệt kỹ',
  transform: 'Biến hình',
};

/** Đại sảnh tướng: hồ sơ, XP, chỉ số, kỹ năng, các bậc thức tỉnh, nâng cấp và đội hình 5 ô. */
export function openHeroes(focus?: HeroId): void {
  const ctx = game();
  // mở ở tướng được chỉ định, nếu không thì ở tướng đang dẫn đầu
  let selected: HeroId = focus ?? ctx.heroes.leader();
  const root = h('div.hall');
  const offs: (() => void)[] = [];

  const render = () => {
    const def = HEROES[selected];
    const p = ctx.heroes.get(selected);
    const level = p?.level ?? 1;
    const xp = p?.xp ?? 0;
    const tier = heroTierOf(level, def);
    const stats = heroStats(selected, level);
    const check = ctx.heroes.check(selected);
    const xpNeed = heroXpToNext(level);
    const tempArt = !!def.artTiers && !def.artTiers.includes(tier);

    // Chọn tướng, nhóm theo nền văn minh
    const owned = ctx.heroes.owned();
    const pick = (id: HeroId) => {
        const d = HEROES[id];
        const lv = ctx.heroes.level(id);
        const b = h(
          'button.hall-pick',
          { type: 'button', role: 'tab', 'aria-selected': String(id === selected), class: id === selected ? 'on' : undefined },
          h('img', { src: d.portrait(ctx.heroes.tier(id)), alt: '', draggable: 'false' }),
          h('span', {}, h('strong', {}, d.name), h('small', {}, `Cấp ${lv}`)),
        );
        b.addEventListener('click', () => {
          selected = id;
          render();
        });
        return b;
    };
    const roster = h(
      'div.hall-roster',
      { role: 'tablist', 'aria-label': 'Chọn tướng' },
      ...CIV_ORDER.flatMap((civ) => {
        const ids = owned.filter((id) => HEROES[id].civ === civ);
        if (!ids.length) return [];
        const c = CIVS[civ];
        return [h('div.hall-civ', { style: `--civ:${c.color}`, title: c.motto }, c.name), ...ids.map(pick)];
      }),
    );

    // Hồ sơ
    const xpPct = check.maxed ? 100 : Math.min(100, (xp / xpNeed) * 100);
    const profile = h(
      'section.hall-profile',
      {},
      h('div.hall-portrait', { 'data-tier': String(tier) }, h('img', { src: def.portrait(tier), alt: `${def.name}, bậc ${ROMAN[tier - 1]}`, draggable: 'false' })),
      h(
        'div.hall-main',
        {},
        h('div.hall-name', {}, h('h3', {}, def.name), h('span.hall-tier', {}, `Bậc ${ROMAN[tier - 1]} · ${def.tierNames[tier - 1]}`)),
        h(
          'div.hall-tags',
          {},
          h('span.hall-tag.civ', { style: `--civ:${CIVS[def.civ].color}`, title: CIVS[def.civ].motto }, CIVS[def.civ].name),
          ...[def.rarity, def.role].filter(Boolean).map((t) => h('span.hall-tag', {}, t!)),
        ),
        h('p.hall-lore', {}, def.lore),
        def.personality ? h('p.hall-trait', {}, `Tính cách: ${def.personality}`) : null,
        tempArt ? h('p.hall-note', {}, `Chưa có tranh bậc ${ROMAN[tier - 1]}. Đang dùng tranh bậc ${ROMAN[(def.artTiers?.[0] ?? 1) - 1]}.`) : null,
        h(
          'div.hall-level',
          {},
          h('strong', {}, `Cấp ${level}`),
          h('span', {}, `/${def.maxLevel}`),
          h('span.hall-xp-txt', {}, check.maxed ? 'Đã tối đa' : `${formatNumber(xp)}/${formatNumber(xpNeed)} XP`),
        ),
        h('div.hall-xp', {}, h('div.fill', { style: `width:${xpPct}%` })),
        h(
          'dl.hall-stats',
          {},
          h('dt', {}, 'Máu'),
          h('dd', {}, formatNumber(stats.hp)),
          h('dt', {}, 'Tấn công'),
          h('dd', {}, formatNumber(stats.atk)),
          h('dt', {}, 'Phòng thủ'),
          h('dd', {}, formatNumber(stats.def)),
          h('dt', {}, 'Nhịp đánh'),
          h('dd', {}, `${(stats.attackInterval / 1000).toLocaleString('vi-VN')} giây`),
        ),
      ),
    );

    // Nâng cấp
    const up = h('section.hall-upgrade');
    if (check.maxed) {
      up.append(h('div.maxed', {}, `Đã đạt cấp tối đa ${def.maxLevel}`));
    } else {
      const next = level + 1;
      up.append(
        h(
          'div.hall-up-head',
          {},
          h('span.section-label', {}, check.awakening ? `Thức tỉnh lên bậc ${ROMAN[heroTierOf(next, def) - 1]}` : `Lên cấp ${next}`),
          costRow({ gold: check.cost.gold, knowledge: check.cost.knowledge }, ctx.resources.all),
        ),
      );
      if (check.awakening)
        up.append(h('p.hall-note', {}, `Cần Đại sảnh anh hùng bậc ${check.hallTierNeed}. Đang có bậc ${ctx.heroes.hallTier()}.`));
      if (!check.ok && check.reason) up.append(h('div.warn', {}, check.reason));
      up.append(
        button(h('span', {}, icon('arrowUp'), check.awakening ? ' Thức tỉnh' : ' Nâng cấp'), {
          variant: 'gold',
          cls: check.awakening ? 'btn-evolve' : undefined,
          disabled: !check.ok,
          title: check.reason,
          onClick: () => {
            if (!ctx.heroes.levelUp(selected)) toast(ctx.heroes.check(selected).reason ?? 'Chưa nâng cấp được', 'error');
          },
        }),
      );
    }

    // Kỹ năng
    const skills = h(
      'section.hall-skills',
      {},
      h('div.section-label', {}, 'Kỹ năng'),
      h(
        'div.hall-skill-list',
        {},
        ...def.skills.map((s) => {
          const open = level >= s.unlockLevel;
          return h(
            'article.hall-skill',
            { class: open ? 'open' : 'locked' },
            h('div.hs-icon', {}, h('img', { src: s.icon, alt: '', draggable: 'false' }), open ? null : icon('lock')),
            h(
              'div.hs-text',
              {},
              h('div.hs-head', {}, h('strong', {}, s.name), h('span.hs-kind', {}, SKILL_KIND_LABEL[s.kind])),
              h('p', {}, s.description),
              open ? null : h('span.hs-unlock', {}, `Mở ở cấp ${s.unlockLevel}`),
            ),
          );
        }),
      ),
      selected === 'kael'
        ? h(
            'div.hall-dragon',
            {},
            h('p.hall-note', {}, 'Long Hóa mở ở cấp 100. Trong trận bấm để hóa rồng, bấm lại để trở về. Đây là trạng thái trong trận, không phải bậc thứ sáu. Khi là rồng, Kael dùng bộ chiêu riêng:'),
            h(
              'div.hall-skill-list',
              {},
              ...KAEL_DRAGON_SKILLS.map((s) => {
                const open = level >= 100;
                return h(
                  'article.hall-skill',
                  { class: open ? 'open' : 'locked' },
                  h('div.hs-icon', {}, h('img', { src: s.icon, alt: '', draggable: 'false' }), open ? null : icon('lock')),
                  h('div.hs-text', {}, h('div.hs-head', {}, h('strong', {}, s.name), h('span.hs-kind', {}, 'Dạng rồng')), h('p', {}, s.description)),
                );
              }),
            ),
          )
        : selected === 'wukong'
          ? h('p.hall-note', {}, `Đại Náo Thiên Cung gọi ${WUKONG_TUNING.dainao.count} phân thân ở lại ${WUKONG_TUNING.dainao.life / 1000} giây. Phân thân không bị đánh trúng và tan thành khói vàng khi hết giờ.`)
          : selected === 'lubu'
            ? h('p.hall-note', {}, 'Trong đấu trường, Lữ Bố có đủ 3 kỹ năng bấm chủ động (phím 1, 2, 3): Xích Thố Đột Kích đẩy lùi, Bá Vương Trảm thiêu đốt và Ma Thần Giáng Thế làm choáng diện rộng.')
            : selected === 'diepham'
              ? h('p.hall-note', {}, 'Trong đấu trường, Diệp Phàm bấm chủ động 3 kỹ năng (phím 1, 2, 3). Phím 3 bật dạng Hoang Cổ Thánh Thể (tốn 1 năng lượng mỗi giây, hết thì tự trở về, có bộ chiêu riêng), bấm lại để trở về hình người.')
              : selected === 'vanlong'
                ? h('p.hall-note', {}, 'Vân Long đánh từ xa. Trong đấu trường bấm 3 kỹ năng (phím 1, 2, 3): Thủy Long Quyển kéo đối thủ lại gần, Long Châu Lôi Kích phóng sét theo số tầng ngọc đã nạp, Cửu Thiên Lôi Vũ trút mưa sấm lên mọi đối thủ.')
                : h('p.hall-note', {}, 'Trong đấu trường, Chú Cuội bấm chủ động 3 kỹ năng (phím 1, 2, 3). Tuyệt kỹ Cây Đa Lên Trăng đưa cả chiến trường lên Lãnh Địa Mặt Trăng trong 6 giây.'),
    );

    // Các bậc thức tỉnh
    const tiers = h(
      'section.hall-tiers',
      {},
      h('div.section-label', {}, 'Các bậc thức tỉnh'),
      h(
        'div.hall-tier-row',
        {},
        ...def.tierNames.map((name, i) => {
          const t = i + 1;
          const state = t < tier ? 'done' : t === tier ? 'current' : 'locked';
          const noArt = !!def.artTiers && !def.artTiers.includes(t);
          return h(
            'figure.hall-tier-card',
            { class: state },
            h('img', { src: def.portrait(t), alt: name, draggable: 'false' }),
            noArt ? h('span.hall-tier-temp', {}, 'Tranh tạm') : null,
            h(
              'figcaption',
              {},
              h('strong', {}, `${ROMAN[i]} · ${name}`),
              h('span', {}, `Cấp ${def.tierLevels[i]} đến ${heroTierEnd(t, def)}`),
              t > 1 && state === 'locked' ? h('span.need', {}, `Đại sảnh bậc ${hallTierForHeroTier(t)}`) : null,
            ),
          );
        }),
      ),
    );

    // Đội hình
    const slots = ctx.heroes.teamSlots();
    const team = ctx.heroes.team();
    const teamEl = h(
      'section.hall-team',
      {},
      h('div.section-label', {}, `Đội hình · ${slots}/${TEAM_SIZE} ô đã mở`),
      h(
        'div.hall-team-row',
        {},
        ...Array.from({ length: TEAM_SIZE }, (_, i) => {
          const open = i < slots;
          const id = team[i] ?? null;
          if (!open)
            return h('div.team-slot.locked', { title: `Mở khi Đại sảnh anh hùng đạt bậc ${i + 1}` }, icon('lock'), h('span', {}, `Bậc ${ROMAN[i]}`));
          if (id) {
            const hd = HEROES[id];
            const t = ctx.heroes.tier(id);
            return h(
              'button.team-slot.filled',
              {
                type: 'button',
                title: `Bỏ ${hd.name} khỏi ô ${i + 1}`,
                onclick: () => ctx.heroes.setTeamSlot(i, null),
              },
              h('img', { src: hd.portrait(t), alt: hd.name, draggable: 'false' }),
              h('span', {}, `${hd.name} · cấp ${ctx.heroes.level(id)}`),
              h('span.team-remove', {}, 'Bỏ ra'),
            );
          }
          return h(
            'button.team-slot.empty',
            {
              type: 'button',
              title: `Đưa ${HEROES[selected].name} vào ô ${i + 1}`,
              onclick: () => ctx.heroes.setTeamSlot(i, selected),
            },
            h('span.plus', {}, '+'),
            h('span', {}, `Đưa ${HEROES[selected].name} vào`),
          );
        }),
      ),
      h('p.hall-note', {}, 'Mỗi tướng chỉ đứng một ô. Đưa vào ô mới thì tướng rời ô cũ. Tướng trong đội nhận XP học tập.'),
    );

    // Hành động
    const hall = ctx.buildings.list().find((b) => b.type === 'herohall');
    const lead = ctx.heroes.activeTeam()[0];
    const actions = h(
      'div.hall-actions',
      {},
      lead !== selected && ctx.heroes.get(selected)
        ? button(`Cho ${def.name} dẫn đầu`, {
            variant: 'ghost',
            title: 'Đưa vào ô 1. Tướng ô 1 ra đấu trường và đi dạo trong làng.',
            onClick: () => ctx.heroes.setTeamSlot(0, selected),
          })
        : null,
      hall
        ? button(h('span', {}, h('img.btn-res', { src: buildingThumb('herohall', Math.max(1, hall.level)), alt: '' }), ' Xem công trình'), {
            variant: 'blue',
            onClick: () => {
              m.close();
              bus.emit('ui:focusBuilding', { id: hall.id });
            },
          })
        : null,
      button(lead ? `Vào đấu trường cùng ${HEROES[lead].name}` : 'Vào đấu trường', {
        variant: 'gold',
        disabled: !lead,
        title: lead ? 'Trận tập luyện với đối thủ bóng, tướng ô 1 ra trận. Không đổi dữ liệu vương quốc.' : 'Cần ít nhất một tướng trong đội hình',
        onClick: () => bus.emit('ui:enterArena'),
      }),
    );

    root.replaceChildren(
      roster,
      h('div.hall-grid', {}, h('div.hall-col', {}, profile, up, teamEl), h('div.hall-col', {}, skills)),
      tiers,
      actions,
    );
  };

  const m = openModal({
    title: 'Đại sảnh tướng',
    subtitle: 'Học tập để nhận XP tướng, rồi nâng cấp và thức tỉnh',
    className: 'modal-heroes',
    content: root,
    onClose: () => offs.forEach((off) => off()),
  });
  offs.push(
    bus.on('hero:changed', render),
    bus.on('resources:changed', render),
    bus.on('building:updated', render),
  );
  render();
}

/** Hiệu ứng thức tỉnh toàn màn hình. Gọi một lần khi khởi động giao diện. */
export function initHeroAwakening(): void {
  bus.on('hero:awakened', ({ id, toTier }) => {
    const def = HEROES[id as HeroId];
    if (!def) return;
    const layer = document.getElementById('modal-root') ?? document.body;
    const close = () => {
      el.classList.add('closing');
      setTimeout(() => el.remove(), 260);
    };
    const el = h(
      'div.awaken',
      { role: 'dialog', 'aria-label': `${def.name} thức tỉnh`, onclick: () => close() },
      h('div.awaken-rays'),
      h(
        'div.awaken-card',
        {},
        h('img', { src: def.portrait(toTier), alt: '', draggable: 'false' }),
        h('p.awaken-kicker', {}, 'Thức tỉnh'),
        h('h2', {}, `${def.name}: ${def.tierNames[toTier - 1]}`),
        h(
          'p.awaken-sub',
          {},
          !def.artTiers || def.artTiers.includes(toTier)
            ? `Bậc ${ROMAN[toTier - 1]}. Chỉ số tăng mạnh, ngoại hình mới.`
            : `Bậc ${ROMAN[toTier - 1]}. Chỉ số tăng mạnh. Tranh bậc này chưa có, tạm dùng tranh hiện tại.`,
        ),
        h('span.awaken-tap', {}, 'Chạm để tiếp tục'),
      ),
    );
    layer.append(el);
    setTimeout(close, 4200);
  });
}
