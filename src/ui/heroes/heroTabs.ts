import { allyKitSkillName, subKitFor } from '../../config/allyKit';
import { CIVS } from '../../config/civilizations';
import { DUONGTIEN_TUNING } from '../../config/duongtien';
import { ITEMS } from '../../config/equipment';
import { shardsToUnlock, WISH_BOXES } from '../../config/gacha';
import { oneLook } from '../../config/heroArt';
import {
  hallTierForHeroTier,
  hasSkill,
  HEROES,
  heroStats,
  heroTierEnd,
  heroTierOf,
  GIANT_NAMES,
  GIANT_SKILLS,
  KAEL_DRAGON_SKILLS,
  rarityOfHero,
  TEAM_SIZE,
  TIER_STAT_MULT,
  type HeroDef,
  type HeroId,
  type SkillDef,
} from '../../config/heroes';
import { SHIKIGAMI, SHIKIGAMI_IDS, TAMING_BOSS } from '../../config/megumi';
import { SUN } from '../../config/nhatthuc';
import { rarityOf } from '../../config/rarity';
import { computeTeamSynergy } from '../../config/teamSynergy';
import { WUKONG_TUNING } from '../../config/wukong';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { formatNumber } from '../../utils/format';
import { button, costRow } from '../common';
import { h, icon } from '../dom';
import { itemIcon } from '../panels/equipmentBanner';
import { openCampaign } from '../panels/CampaignPanel';
import { openWish } from '../panels/WishPanel';
import { toast } from '../Toast';

/** Nội dung từng thẻ của Đại sảnh tướng. Mỗi hàm dựng lại phần tử từ trạng thái hiện tại, không giữ trạng thái riêng. */

/** Tên gọi ngắn cho chỗ hẹp (hàng chọn tướng, ô đội hình), để không bị cắt chữ. */
export const shortName = (id: HeroId): string => (id === 'wukong' ? 'Ngộ Không' : HEROES[id].name);

export const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

export interface HallActions {
  /** Xem tướng khác. */
  pick: (id: HeroId) => void;
  /** Đóng Đại sảnh. */
  close: () => void;
  /** Đóng Đại sảnh rồi mở bảng Học tập. */
  learn: () => void;
}

const label = (text: string) => h('div.section-label', {}, text);
const note = (text: string) => h('p.hall-note', {}, text);

// ---------- Hồ sơ ----------

const stat = (name: string, value: string, gain?: string) =>
  h('div.hall-stat', {}, h('span', {}, name), h('strong', {}, value), gain ? h('small', {}, gain) : null);

/** Nhịp đánh: số giây giữa hai đòn, đơn vị nằm ở dòng nhỏ để ô không bị xuống dòng trên điện thoại. */
const pace = (ms: number) => h('div.hall-stat.pace', {}, h('span', {}, 'Nhịp đánh'), h('strong', {}, (ms / 1000).toLocaleString('vi-VN')), h('small', {}, 'giây/đòn'));

export function infoTab(id: HeroId, act: HallActions): Node[] {
  const ctx = game();
  const def = HEROES[id];
  const p = ctx.heroes.get(id);
  if (!p) return lockedInfo(id);
  const check = ctx.heroes.check(id);
  const now = heroStats(id, p.level);
  const next = check.maxed ? null : heroStats(id, p.level + 1);
  const gain = (a: number, b?: number) => (b !== undefined && b > a ? `+${formatNumber(b - a)}` : undefined);
  const xpPct = check.maxed ? 100 : Math.min(100, (p.xp / check.xpNeed) * 100);

  return [
    h(
      'section.hall-growth',
      {},
      h(
        'div.hall-level',
        {},
        h('strong', {}, `Cấp ${p.level}`),
        h('span', {}, `/${def.maxLevel}`),
        h('span.hall-xp-txt', {}, check.maxed ? 'Đã tối đa' : `${formatNumber(p.xp)}/${formatNumber(check.xpNeed)} XP`),
      ),
      h('div.hall-xp', {}, h('div.fill', { style: `width:${xpPct}%` })),
      h(
        'div.hall-stats',
        {},
        stat('Máu', formatNumber(now.hp), gain(now.hp, next?.hp)),
        stat('Tấn công', formatNumber(now.atk), gain(now.atk, next?.atk)),
        stat('Phòng thủ', formatNumber(now.def), gain(now.def, next?.def)),
        pace(now.attackInterval),
      ),
      check.maxed ? null : upgradeBox(id, act),
    ),
    gearSection(id),
    h(
      'section.hall-story',
      {},
      label('Lai lịch'),
      h('p.hall-lore', {}, def.lore),
      def.personality ? h('p.hall-trait', {}, `Tính cách: ${def.personality}`) : null,
    ),
  ];
}

function upgradeBox(id: HeroId, act: HallActions): HTMLElement {
  const ctx = game();
  const def = HEROES[id];
  const check = ctx.heroes.check(id);
  const level = ctx.heroes.level(id);
  const lackXp = (ctx.heroes.get(id)?.xp ?? 0) < check.xpNeed;
  const fail = () => toast(ctx.heroes.check(id).reason ?? 'Chưa nâng cấp được', 'error');
  const many = (steps: number) => () => {
    if (!ctx.heroes.levelUpMany(id, steps)) fail();
  };
  return h(
    'div.hall-up',
    { class: check.awakening ? 'awaken-ready' : undefined },
    h(
      'div.hall-up-head',
      {},
      h('strong', {}, check.awakening ? `Thức tỉnh lên bậc ${ROMAN[heroTierOf(level + 1, def) - 1]}` : `Lên cấp ${level + 1}`),
      costRow({ gold: check.cost.gold, knowledge: check.cost.knowledge }, ctx.resources.all),
    ),
    !check.ok && check.reason ? h('p.hall-why', {}, check.reason) : null,
    h(
      'div.hall-up-btns',
      {},
      ...(lackXp
        ? [button('Học để nhận XP', { variant: 'blue', onClick: act.learn })]
        : [
            button(h('span', {}, icon('arrowUp'), check.awakening ? ' Thức tỉnh' : ' Nâng cấp'), {
              variant: 'gold',
              cls: check.awakening ? 'btn-evolve' : undefined,
              disabled: !check.ok,
              title: check.reason,
              onClick: () => void (ctx.heroes.levelUp(id) || fail()),
            }),
            button('+5 cấp', { variant: 'ghost', disabled: !check.ok, title: 'Nâng liền tối đa 5 cấp', onClick: many(5) }),
            button('Tối đa', { variant: 'ghost', disabled: !check.ok, title: 'Nâng hết mức XP và tài nguyên cho phép', onClick: many(100) }),
          ]),
    ),
  );
}

/** Tướng chưa có: cách mở, chỉ số cấp 1 và lai lịch. */
function lockedInfo(id: HeroId): Node[] {
  const ctx = game();
  const def = HEROES[id];
  const st = heroStats(id, 1);
  const have = ctx.gacha.shards(id);
  const need = shardsToUnlock(id);
  return [
    h(
      'section.hall-growth',
      {},
      h('div.hall-level', {}, h('strong', {}, 'Chưa có tướng này')),
      def.bossOnly
        ? note('Hạ La Hầu trong Viễn chinh → Săn boss. Mỗi trận thắng có 1% cơ hội nhận nguyên tướng.')
        : def.gachaOnly
        ? note(`${def.name} chỉ ra từ Rương Vàng ở Giếng Ước. Chắc chắn ra sau ${formatNumber(id === WISH_BOXES.gold.mythic ? ctx.gacha.mythicPityLeft() : ctx.gacha.pityLeft('gold'))} lượt nữa.`)
        : note(`Quay ở Giếng Ước để gom mảnh. Đủ ${need} mảnh thì ${def.name} về với bạn.`),
      def.gachaOnly || def.bossOnly
        ? null
        : h(
            'div.hall-shards',
            {},
            h('div.hall-xp', {}, h('div.fill', { style: `width:${(have / need) * 100}%` })),
            h('b', {}, `${have}/${need} mảnh`),
          ),
      h('div.hall-up-btns', {}, def.bossOnly ? button('Săn La Hầu', { variant: 'gold', onClick: () => openCampaign('hunt') }) : button('Đến Giếng Ước', { variant: 'gold', onClick: () => openWish('wish') })),
      h(
        'div.hall-stats',
        {},
        stat('Máu', formatNumber(st.hp)),
        stat('Tấn công', formatNumber(st.atk)),
        stat('Phòng thủ', formatNumber(st.def)),
        pace(st.attackInterval),
      ),
    ),
    h('section.hall-story', {}, label('Lai lịch'), h('p.hall-lore', {}, def.lore), def.personality ? h('p.hall-trait', {}, `Tính cách: ${def.personality}`) : null),
  ];
}

/** Trang bị đặc biệt của tướng: mỗi tướng một món, Chủ tướng bấm để dùng, Phó tướng tự dùng. */
function gearSection(id: HeroId): HTMLElement {
  const eq = game().equipment;
  const cur = eq.itemOf(id);
  const def = cur ? ITEMS[cur] : null;
  const spare = eq.owned().filter((x) => x !== cur);
  return h(
    'section.hall-support',
    {},
    label('Trang bị đặc biệt'),
    def
      ? h(
          'div.hall-sup-slot',
          { style: `--rar:${rarityOf(def.rarity).css}` },
          itemIcon(def, 'hall-sup-art'),
          h(
            'div',
            {},
            h('strong', {}, def.name),
            h('small', {}, `${rarityOf(def.rarity).name} · ${def.skill}`),
            h('span.sup-stars', {}, '★'.repeat(eq.stars(cur!))),
            h('p.hall-note', {}, def.desc),
          ),
          button('Tháo', { variant: 'ghost', onClick: () => eq.unequip(id) }),
        )
      : h(
          'div.hall-sup-slot.empty',
          {},
          h('span', {}, spare.length ? 'Chưa gắn trang bị. Chọn một món bên dưới.' : 'Chưa có trang bị nào.'),
          button('Quay trang bị', { variant: 'ghost', onClick: () => openWish('equipment') }),
        ),
    spare.length
      ? h(
          'div.hall-gear-pick',
          {},
          ...spare.map((x) => {
            const d = ITEMS[x];
            const holder = eq.holderOf(x);
            return h(
              'button.hall-gear-opt',
              {
                type: 'button',
                style: `--rar:${rarityOf(d.rarity).css}`,
                title: `${d.desc}${holder ? ` Đang ở ${HEROES[holder].name}, gắn sẽ chuyển sang.` : ''}`,
                onclick: () => eq.equip(x, id),
              },
              itemIcon(d, 'hall-gear-art'),
              h('span', {}, d.name),
              holder ? h('small', {}, HEROES[holder].name) : null,
            );
          }),
        )
      : null,
  );
}

// ---------- Kỹ năng ----------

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

/** Một câu mách cách dùng bộ chiêu trong trận. */
const PLAY_TIPS: Record<HeroId, string> = {
  kael: 'Ra đòn liên tục và dùng Bão Quyền để mau đầy Long Huyết. Từ cấp 100, đủ 100% thì bấm vào Kael để hóa rồng và đổi sang bộ chiêu khác. Kael là rồng tới khi bạn bấm 3. Đánh trúng càng nhiều thì Pháp Tướng Quyền càng nhiều cú đấm, nên hãy để dành nó cho lúc cần kết liễu.',
  wukong: `Đại Náo Thiên Cung gọi ${WUKONG_TUNING.dainao.count} phân thân đánh cùng trong ${WUKONG_TUNING.dainao.life / 1000} giây. Phân thân không bị đánh trúng.`,
  lubu: 'Ba chiêu tự bấm: đột kích đẩy lùi, chém lửa thiêu đốt, rồi đòn Ma Thần làm choáng cả vùng.',
  chucuoi: 'Ba chiêu tự bấm. Cây Đa Lên Trăng phủ Lãnh Địa Mặt Trăng lên sân trong 15 giây.',
  diepham: 'Chiêu 3 bật dạng Hoang Cổ Thánh Thể với bộ chiêu riêng, tốn 2 năng lượng mỗi 3 giây. Bấm lại để trở về.',
  vanlong: 'Đánh từ xa. Chiêu 1 kéo đối thủ lại gần, chiêu 2 phóng sét theo số tầng ngọc, chiêu 3 trút mưa sấm khắp sân.',
  megumi: 'Megumi đánh yếu, sức mạnh nằm ở thức thần. Trong trận, bấm từng thức thần ở thanh bóng để gọi ra.',
  nguumavuong: 'Tướng đỡ đòn. Húc vào giữa đám địch, gầm để chúng quay sang đánh mình, rồi cho trâu trắng dậm đất. Quanh mình càng đông địch thì càng cứng.',
  nhaiti: 'Sát thủ máu mỏng. Vào bằng Ảnh Tập, thoát bằng Liên Ảnh Trảm, để dành Nhai Tí Tất Báo cho kẻ sắp hết máu.',
  giacatluong: 'Quân sư đánh xa. Trói chân bằng Bát Trận Đồ, thổi lùi kẻ áp sát, thắp Thất Tinh Đăng trước khi vào chỗ nguy.',
  hangnga: 'Chuyên hồi máu, tự đánh yếu. Đem theo Phó tướng để cả đội cùng được chữa. Để dành Linh Dược cho lúc có người gục.',
  nhatthuc: `Ra đòn liên tục để ăn mặt trời, đừng đứng ngoài. Dùng Hắc Nhật gom địch lại rồi vừa xoay Nhật Luân vừa đi qua giữa đám. Từ cấp 100, ăn hết mặt trời là hóa Toàn Thực ${SUN.form.ms / 1000} giây và không thể gục. Gặp đám đông thì bấm 3 đập mặt trời sớm, vì đập sớm nổ mạnh hơn.`,
  thanhsuong: 'Đứng xa và bắn liên tục để gom Kiếm Ý. Địch áp sát thì nhảy lùi. Kiếm Ý đầy thì thả Kiếm Triều.',
  duongtien: `Đang bay bằng Hóa Ưng thì không trúng đòn, nên dùng chiêu này để vào gần hoặc để tránh. Mở Thiên Nhãn lúc địch còn đông. Từ cấp 100, mở xong là hóa Pháp Tướng ${DUONGTIEN_TUNING.phaptuong.ms / 1000} giây với bộ chiêu khác. Lúc đó bấm 1 rồi bấm 2 luôn, xích giật cả đám về xong là núi úp xuống ngay.`,
};

const skillCard = (s: { name: string; icon: string; description: string }, kind: string, open: boolean, unlock?: string) =>
  h(
    'article.hall-skill',
    { class: open ? 'open' : 'locked' },
    h('div.hs-icon', {}, h('img', { src: s.icon, alt: '', draggable: 'false' }), open ? null : icon('lock')),
    h(
      'div.hs-text',
      {},
      h('div.hs-head', {}, h('strong', {}, s.name), h('span.hs-kind', {}, kind)),
      h('p', {}, s.description),
      open || !unlock ? null : h('span.hs-unlock', {}, unlock),
    ),
  );

export function skillsTab(id: HeroId): Node[] {
  const level = game().heroes.level(id);
  const def = HEROES[id];
  const list = [...def.skills].sort((a, b) => a.unlockLevel - b.unlockLevel);
  const out: Node[] = [
    h('p.hall-tip', {}, PLAY_TIPS[id]),
    h('div.hall-skill-list', {}, ...list.map((s) => skillCard(s, SKILL_KIND_LABEL[s.kind], level >= s.unlockLevel, `Mở ở cấp ${s.unlockLevel}`))),
  ];
  if (id === 'kael') {
    out.push(label('Bộ chiêu khi hóa rồng'), h('div.hall-skill-list', {}, ...KAEL_DRAGON_SKILLS.map((s) => skillCard(s, 'Dạng rồng', level >= 100))));
  }
  const giant = GIANT_NAMES[id];
  if (giant) {
    out.push(label(`Bộ chiêu khi hóa ${giant.name}`), h('div.hall-skill-list', {}, ...GIANT_SKILLS[id]!.map((s) => skillCard(s, giant.name, level >= 100))));
  }
  return out;
}

// ---------- Thức tỉnh ----------

/** Chiêu mở ra trong khoảng cấp của một bậc. */
export const skillsOfTier = (def: HeroDef, tier: number): SkillDef[] => def.skills.filter((s) => heroTierOf(s.unlockLevel, def) === tier);

export function awakenTab(id: HeroId): Node[] {
  const ctx = game();
  const def = HEROES[id];
  // Tướng một bộ tranh không đổi hình khi lên bậc: ô bậc hiện chiêu mở ra ở bậc đó thay cho chân dung.
  const one = oneLook(id);
  const level = ctx.heroes.level(id);
  const tier = level ? heroTierOf(level, def) : 0;
  const hall = ctx.heroes.hallTier();
  return [
    note(
      one
        ? `${def.name} luôn ở độ hiếm ${rarityOfHero(id, 1).name}. Mỗi bậc tăng chỉ số và mở thêm chiêu. Muốn lên bậc, tướng phải đủ cấp và Đại sảnh anh hùng phải đủ bậc.`
        : 'Mỗi bậc đổi ngoại hình và tăng mạnh chỉ số. Muốn lên bậc, tướng phải đủ cấp và Đại sảnh anh hùng phải đủ bậc.',
    ),
    h(
      'div.hall-tier-row',
      {},
      ...def.tierNames.map((name, i) => {
        const t = i + 1;
        const state = t < tier ? 'done' : t === tier ? 'current' : 'locked';
        const need = hallTierForHeroTier(t);
        const rar = rarityOfHero(id, t);
        const opened = one ? skillsOfTier(def, t) : [];
        return h(
          'figure.hall-tier-card',
          { class: state, style: `--rar:${rar.css}` },
          one
            ? h('div.hall-tier-skills', {}, ...opened.map((s) => h('img', { src: s.icon, alt: '', draggable: 'false' })))
            : h('img', { src: def.portrait(t), alt: name, draggable: 'false' }),
          h('b.hall-tier-no', {}, ROMAN[i]),
          h(
            'figcaption',
            {},
            h('strong', {}, name),
            h('span.hall-tier-rar', {}, one ? (t > 1 ? `Chỉ số ×${TIER_STAT_MULT[i].toLocaleString('vi-VN')}` : 'Chỉ số gốc') : rar.name),
            one ? h('span', {}, `Mở ${opened.map((s) => s.name).join(', ')}`) : null,
            state === 'current'
              ? h('span.now', {}, 'Bậc hiện tại')
              : state === 'done'
                ? h('span', {}, `Cấp ${def.tierLevels[i]} đến ${heroTierEnd(t, def)}`)
                : t > 1
                  ? h('span.need', {}, `Cấp ${def.tierLevels[i]}, Đại sảnh bậc ${ROMAN[need - 1]}`)
                  : h('span', {}, `Từ cấp ${def.tierLevels[i]}`),
          ),
        );
      }),
    ),
    note(hall ? `Đại sảnh anh hùng của bạn đang ở bậc ${ROMAN[hall - 1]}.` : 'Bạn chưa xây Đại sảnh anh hùng. Xây ở mục Tiện ích.'),
  ];
}

// ---------- Đội hình ----------

export function teamTab(id: HeroId, act: HallActions): Node[] {
  const ctx = game();
  const slots = ctx.heroes.teamSlots();
  const team = ctx.heroes.team();
  const hall = ctx.buildings.list().find((b) => b.type === 'herohall');
  const own = !!ctx.heroes.get(id);

  const slot = (i: number): HTMLElement => {
    const who = team[i] ?? null;
    if (i >= slots) return h('div.team-slot.locked', {}, icon('lock'), h('span', {}, `Đại sảnh bậc ${ROMAN[i]}`));
    if (who) {
      const d = HEROES[who];
      return h(
        'div.team-slot.filled',
        { class: who === id ? 'on' : undefined, style: `--civ:${CIVS[d.civ].color}` },
        h(
          'button.team-open',
          { type: 'button', 'aria-label': `Xem ${d.name}`, onclick: () => act.pick(who) },
          h('img', { src: d.portrait(ctx.heroes.tier(who)), alt: '', draggable: 'false' }),
          h('span', {}, h('b', {}, shortName(who)), h('small', {}, i === 0 ? 'Chủ tướng' : `Cấp ${ctx.heroes.level(who)}`)),
        ),
        h('button.team-out', { type: 'button', 'aria-label': `Đưa ${d.name} ra khỏi đội`, onclick: () => ctx.heroes.setTeamSlot(i, null) }, icon('close')),
      );
    }
    return h(
      'button.team-slot.empty',
      { type: 'button', disabled: !own, onclick: () => ctx.heroes.setTeamSlot(i, id) },
      h('span.plus', {}, '+'),
      h('span', {}, own ? `Đưa ${shortName(id)} vào` : 'Còn trống'),
    );
  };

  return [
    h(
      'div.hall-team-head',
      {},
      h('strong', {}, `Đã mở ${slots}/${TEAM_SIZE} ô`),
      hall
        ? button('Xem Đại sảnh anh hùng', {
            variant: 'ghost',
            onClick: () => {
              act.close();
              bus.emit('ui:focusBuilding', { id: hall.id });
            },
          })
        : h('span.hall-note', {}, 'Xây Đại sảnh anh hùng để mở thêm ô.'),
    ),
    h('div.hall-team-row', {}, ...Array.from({ length: TEAM_SIZE }, (_, i) => slot(i))),
    note('Ô 1 là Chủ tướng do bạn điều khiển. Tướng ở ô 2 đến 5 là Phó tướng, tự đánh cùng trong mọi trận theo đội và mạnh như khi đứng ô 1. Cả đội cùng nhận XP khi bạn học.'),
    synergyBox(slots),
  ];
}

function synergyBox(slots: number): HTMLElement {
  const ctx = game();
  const syn = computeTeamSynergy(ctx.heroes.activeTeam().map((heroId) => ({ heroId, level: ctx.heroes.level(heroId) || 1 })));
  if (!syn.subHeroes.length) {
    return h(
      'div.team-synergy.empty',
      {},
      slots > 1 ? 'Xếp tướng vào ô 2 đến 5 để cả đội được cộng chỉ số.' : 'Nâng Đại sảnh anh hùng lên bậc II để mở ô thứ hai và có Phó tướng đánh cùng.',
    );
  }
  const bonus: [string, string][] = [
    ['Tấn công', `+${syn.atkBonusPct}%`],
    ['Máu', `+${syn.hpBonusPct}%`],
    ['Phòng thủ', `+${syn.defBonusPct}%`],
    ['Năng lượng đầu trận', `+${syn.startEnergyBonus}`],
  ];
  return h(
    'div.team-synergy',
    {},
    h('strong.team-syn-title', {}, 'Cả đội được cộng'),
    h('div.team-syn-stats', {}, ...bonus.map(([k, v]) => h('span', {}, h('b', {}, v), k))),
    syn.sameCivResonance ? h('div.team-syn-tag', {}, `Đồng tộc ${CIVS[syn.sameCivResonance].name}: thêm 10% công, 10% máu`) : null,
    syn.multiCivAlliance ? h('div.team-syn-tag', {}, 'Liên minh từ ba phe: thêm 12% công, 12 năng lượng đầu trận') : null,
    ...syn.subHeroes.map((m) => {
      const kit = subKitFor(m).sort((x, y) => x.slot - y.slot);
      return h(
        'p.team-syn-sub',
        {},
        h('strong', {}, `${HEROES[m.heroId].name}: `),
        kit.length
          ? `tự dùng ${kit.map((k) => allyKitSkillName(m.heroId, k.skillId)).join(', ')}${m.heroId === 'kael' && hasSkill('kael', m.level, 'longhoa') ? ', đủ Long Huyết thì tự hóa rồng' : ''}`
          : 'chưa mở chiêu nào, chỉ đánh thường',
      );
    }),
  );
}

// ---------- Ải Thu Phục (chỉ Megumi) ----------

export function tamingTab(): Node[] {
  const got = game().heroes.shikigami();
  return [
    note('Megumi đấu với từng thức thần, tướng khác trong đội vào trợ chiến. Megumi gục là thua. Thắng thì gọi được thức thần đó trong mọi trận Đấu trường.'),
    h(
      'div.hall-taming-list',
      {},
      ...SHIKIGAMI_IDS.map((id, i) => {
        const d = SHIKIGAMI[id];
        const b = TAMING_BOSS[id];
        const owned = !!got[id];
        const prevOk = i === 0 || !!got[SHIKIGAMI_IDS[i - 1]];
        return h(
          'article.hall-taming-row',
          { class: owned ? 'owned' : prevOk ? 'open' : 'locked' },
          h('span.ht-pic', { style: `background-image:url(assets/hero-art/spirits/${d.art}.webp)` }),
          h(
            'div.ht-text',
            {},
            h('div.hs-head', {}, h('strong', {}, `${i + 1}. ${d.name}`), h('span.hs-kind', {}, owned ? 'Đã thu phục' : `Nên đạt cấp ${b.level}`)),
            h('p', {}, owned ? d.description : b.hint),
          ),
          button(owned ? 'Đấu lại' : 'Vào ải', {
            variant: owned ? 'ghost' : 'gold',
            disabled: !owned && !prevOk,
            title: prevOk ? b.hint : `Thu phục ${SHIKIGAMI[SHIKIGAMI_IDS[i - 1]].name} trước`,
            onClick: () => bus.emit('ui:enterArena', { taming: id }),
          }),
        );
      }),
    ),
  ];
}
