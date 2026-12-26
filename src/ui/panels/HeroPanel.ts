import { oneLook } from '../../config/heroArt';
import { HEROES, rarityOfHero, type HeroId } from '../../config/heroes';
import { bus } from '../../core/EventBus';
import { h } from '../dom';
import { ROMAN, skillsOfTier } from '../heroes/heroTabs';

export { openHeroes } from '../heroes/HeroHall';

/** Hiệu ứng thức tỉnh toàn màn hình. Gọi một lần khi khởi động giao diện. */
export function initHeroAwakening(): void {
  bus.on('hero:awakened', ({ id, toTier }) => {
    const def = HEROES[id as HeroId];
    if (!def) return;
    const rar = rarityOfHero(def.id, toTier);
    const opened = skillsOfTier(def, toTier).filter((s) => s.unlockLevel === def.tierLevels[toTier - 1]);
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
        h('p.awaken-rar', { style: `--rar:${rar.css}` }, `Độ hiếm: ${rar.name}`),
        h(
          'p.awaken-sub',
          {},
          oneLook(def.id)
            ? `Bậc ${ROMAN[toTier - 1]}. Chỉ số tăng mạnh${opened.length ? `, mở ${opened.map((s) => s.name).join(', ')}` : ''}.`
            : !def.artTiers || def.artTiers.includes(toTier)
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
