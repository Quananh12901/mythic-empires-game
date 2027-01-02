import { setFightSetting } from '../../battle/fightSettings';
import { bossTeamHp } from '../../config/enemyBuff';
import { HUNT } from '../../config/hunt';
import { heroFullArt } from '../../config/heroArt';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { formatNumber } from '../../utils/format';
import { h } from '../dom';
import { armyRow } from './assaultPage';
import { modeStage, stageNote } from './ModeStage';
import { page } from './modePages';
import { heroStatRow } from './villageBits';
import { huntPass } from '../../systems/huntPass';
import { openLearning } from '../panels/LearningPanel';

export function huntPage(): HTMLElement {
  const owned = !!game().heroes.get('nhatthuc');
  const pass = huntPass(game().data);
  const ready = pass.left > 0;
  const mates = Math.max(0, game().heroes.activeTeam().length - 1);
  const play = (auto: boolean) => {
    if (auto) setFightSetting('autoSkill', true);
    bus.emit('ui:enterAssault', { kind: 'hunt', auto });
  };
  const skill = (id: string, name: string, detail: string) => h('div.hunt-skill', {},
    h('img', { src: `assets/heroes/nhatthuc/skill_${id}.webp`, alt: '' }),
    h('span', {}, h('b', {}, name), ' ', detail));
  const stage = modeStage({
    art: heroFullArt('nhatthuc'), cast: [],
    tag: 'THẦN THOẠI  ·  LƯỠI HÁI', done: owned ? 'Đã có' : undefined,
    title: 'La Hầu · Thần Nhật Thực',
    sub: `${formatNumber(Math.round(HUNT.hp * bossTeamHp(mates)))} máu  ·  3 giai đoạn  ·  ${HUNT.timeMs / 60000} phút`,
    body: [
      skill('nhatquyen', 'Tàn Nhật Trảm', 'Chém vòng cung trước mặt. Vòng ra sau lưng.'),
      skill('tuphach', 'Phi Nhật Luân', 'Ném lưỡi hái bay ra rồi quay về. Rời đường bay.'),
      skill('xungnhat', 'Xung Nhật', 'Lao vào người xa nhất. Né sang bên.'),
      skill('hacnhat', 'Hắc Nhật', 'Mặt trời đen nổ quanh boss. Vào sát chân La Hầu, rồi phản công khi boss hở giáp.'),
      h('p.ms-lore', {}, 'Ở 65% và 30% máu, La Hầu gọi Toàn Thực: phá khiên hoặc vào vòng sáng. Sau đó boss đánh nhanh và mạnh hơn.'),
      stageNote('Lượt săn', ready
        ? ` Còn ${pass.left} lượt. Đã đúng ${pass.progress}/${pass.need} câu cho lượt kế. Lượt chỉ trừ khi trận bắt đầu.`
        : ` Hết lượt. Trả lời đúng ${pass.need} câu trắc nghiệm ở Học tập hoặc Trí Chiến để có một lượt (đã đúng ${pass.progress}/${pass.need}).`),
      heroStatRow(), armyRow(),
    ],
    reward: { label: owned ? `1% nhận ${formatNumber(HUNT.duplicateXp)} XP La Hầu khi thắng` : 'Mỗi trận thắng có 1% nhận nguyên tướng La Hầu', resources: HUNT.reward },
    go: ready
      ? { label: `Săn La Hầu (${pass.left} lượt)`, onClick: () => play(false) }
      : { label: `Đi học (${pass.progress}/${pass.need})`, onClick: () => openLearning('review') },
    auto: ready ? { title: 'Máy thả quân và tự tung chiêu', onClick: () => play(true) } : undefined,
  });
  stage.classList.add('hunt-stage');
  return page(stage);
}
