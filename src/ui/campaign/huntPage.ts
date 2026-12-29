import { setFightSetting } from '../../battle/fightSettings';
import { ASSAULT } from '../../config/assault';
import { HUNT } from '../../config/hunt';
import { heroFullArt } from '../../config/heroArt';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { formatNumber } from '../../utils/format';
import { h } from '../dom';
import { armyRow } from './assaultPage';
import { modeStage } from './ModeStage';
import { page } from './modePages';
import { heroStatRow } from './villageBits';

export function huntPage(): HTMLElement {
  const owned = !!game().heroes.get('nhatthuc');
  const play = (auto: boolean) => {
    if (auto) setFightSetting('autoSkill', true);
    bus.emit('ui:enterAssault', { kind: 'hunt', auto });
  };
  const skill = (id: string, name: string, detail: string) => h('div.hunt-skill', {},
    h('img', { src: `assets/heroes/nhatthuc/skill_${id}.webp`, alt: '' }),
    h('span', {}, h('b', {}, name), ' ', detail));
  const stage = modeStage({
    art: heroFullArt('nhatthuc'), cast: [],
    tag: 'THẦN THOẠI  ·  BỐN TAY', done: owned ? 'Đã có' : undefined,
    title: 'La Hầu · Thần Nhật Thực',
    sub: `${formatNumber(HUNT.hp)} máu  ·  3 giai đoạn  ·  ${ASSAULT.timeMs / 60000} phút`,
    body: [
      skill('xungnhat', 'Xung Nhật', 'Lao vào người xa nhất. Né sang bên.'),
      skill('tuphach', 'Tứ Phách', 'Bốn quyền liên hoàn. Rời các vòng đỏ.'),
      skill('hacnhat', 'Hắc Nhật', 'Vào tâm xanh tránh ba sóng lửa. Phản công ngay khi boss hở giáp.'),
      h('p.ms-lore', {}, 'Ở 65% và 30% máu, La Hầu dựng khiên, đánh nhanh và mạnh hơn.'),
      heroStatRow(), armyRow(),
    ],
    reward: { label: owned ? `1% nhận ${formatNumber(HUNT.duplicateXp)} XP La Hầu khi thắng` : 'Mỗi trận thắng có 1% nhận nguyên tướng La Hầu', resources: HUNT.reward },
    go: { label: 'Săn La Hầu', onClick: () => play(false) },
    auto: { title: 'Máy thả quân và tự tung chiêu', onClick: () => play(true) },
  });
  stage.classList.add('hunt-stage');
  return page(stage);
}
