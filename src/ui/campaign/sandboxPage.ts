/** Trang Thử trận trong bảng Viễn chinh: hai đội hình đã xếp gần nhất, và nút vào sân xếp cả hai phe. */
import { armyOf, layoutSpace, SANDBOX, type FieldLayout, type FieldSide } from '../../config/field';
import { bus } from '../../core/EventBus';
import { game } from '../../core/GameContext';
import { ownedKinds, sandboxGap, sandboxTeams } from '../../systems/fieldStore';
import { h } from '../dom';
import { modeArt } from './Hub';
import { modeStage, stageNote } from './ModeStage';
import { page } from './modePages';
import { heroTile, troopTiles, villageRow } from './villageBits';

const SIDES: Record<FieldSide, string> = { ally: 'Phe xanh', enemy: 'Phe đỏ' };

function sideRow(side: FieldSide, l: FieldLayout): HTMLElement {
  const { heroes } = game();
  const tiles = [...l.heroes.map((p) => heroTile(p.heroId, heroes.level(p.heroId) || 1, side === 'enemy')), ...troopTiles(armyOf(l))];
  return villageRow(SIDES[side], `Tướng và lính của ${SIDES[side].toLowerCase()}`, tiles.length ? tiles : [h('span.vl-none', {}, 'Chưa đặt ai.')], { note: `${layoutSpace(l)}/${SANDBOX.space} chỗ` });
}

export function sandboxPage(): HTMLElement {
  const { heroes, assault, data } = game();
  const owned = heroes.owned();
  const team = heroes.activeTeam();
  const teams = sandboxTeams(owned, team.length ? team : [heroes.leader()], ownedKinds(data.civ, owned, assault.guardKinds));
  const ready = !sandboxGap(teams);
  return page(
    modeStage({
      art: modeArt('sandbox'),
      cast: [],
      tag: 'Sân thử đội hình',
      title: 'Xếp hai bên, xem bên nào thắng',
      sub: `Mỗi bên tối đa ${SANDBOX.heroes} tướng và ${SANDBOX.space} chỗ quân`,
      body: [
        sideRow('ally', teams.ally),
        sideRow('enemy', teams.enemy),
        stageNote('Quân của bạn', ' Hai bên chỉ dùng tướng và lính bạn đang có, đúng cấp hiện tại. Một tướng đứng được ở cả hai bên.'),
        stageNote('Phe đỏ', ' Máy lái. Tướng phe đỏ được bù sức vì phe xanh có tướng dẫn đầu với đủ chiêu. Hai bên không dùng trang bị.'),
      ],
      reward: { label: 'Thử trận không có thưởng và không đổi tiến trình' },
      go: { label: 'Xếp quân', onClick: () => bus.emit('ui:enterAssault', { kind: 'sandbox' }) },
      auto: ready ? { title: 'Đánh ngay với hai đội hình ở trên', label: 'Đánh luôn', onClick: () => bus.emit('ui:enterAssault', { kind: 'sandbox', go: true }) } : undefined,
    }),
  );
}
