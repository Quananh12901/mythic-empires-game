import { COURTS, courtIds, homeCourt, type Court } from '../../config/courts';
import { ARENA_ROSTERS, type ArenaRosterId } from '../../config/forest';
import { HEROES, heroTierEnd, type HeroId } from '../../config/heroes';
import { heroPortrait, lightCss } from '../../config/heroArt';
import { h } from '../dom';
import '../../styles/heroTrial.css';

// Thứ tự đúng theo phím trên sân. Các chiêu tự động không cần nút riêng.
const keys: Record<HeroId, string[]> = {
  wukong: ['phanthan', 'dainao'],
  megumi: ['trieuhoi', 'hieulenh', 'daitrieuhoi', 'tranbong'],
  kael: ['bachliet', 'thienlong', 'baoquyen'],
  vanlong: ['thuylongquyen', 'longchau', 'cuuthienloivu'],
  lubu: ['xichtho', 'bavuong', 'mathan'],
  chucuoi: ['nguyetanh', 'tramcanhda', 'caydalentrang'],
  diepham: ['hanhtubi', 'lucdao', 'hienhoa'],
  nguumavuong: ['manngu', 'binhthienhong', 'bachnguu'],
  nhaiti: ['anhtap', 'lienanh', 'tatbao'],
  giacatluong: ['giodong', 'battran', 'thattinh'],
  hangnga: ['trangram', 'thongoc', 'linhduoc'],
  nhatthuc: ['xungnhat', 'tuphach', 'hacnhat'],
  thanhsuong: ['hoiphong', 'kiemtrieu', 'vankiem'],
  duongtien: ['hoaung', 'phachson', 'thiennhan'],
};

const guide: Record<HeroId, string> = {
  wukong: 'Bấm 2 để gọi gậy Như Ý giáng xuống. Cân Đẩu Vân tự kích hoạt khi địch ở xa.',
  megumi: 'Bấm 3 gọi thức thần, rồi bấm 2 để chúng đồng loạt tung chiêu.',
  kael: 'Đánh trúng để tích Long Huyết, đủ 100% thì bấm vào Kael (phím T) để hóa rồng. Khi là rồng, bấm 2 để lướt đấm liên tiếp (Long Thần Truy Kích), bấm 3 tung Pháp Tướng Quyền rồi về hình người. Không bấm 3 thì vẫn là rồng.',
  vanlong: 'Bấm 3 gọi mưa sét. Khi ngọc đầy, bấm 2 để phóng sét mạnh nhất.',
  lubu: 'Bấm 3 để nhảy vào đội hình địch và nện kích gây choáng.',
  chucuoi: 'Bấm 3 mở Lãnh Địa Mặt Trăng rồi bấm 2 chém sóng lá đa.',
  diepham: 'Bấm 3 hóa Thánh Thể rồi bấm 2 để phóng loạt quyền vàng.',
  nguumavuong: 'Bấm 1 húc vào giữa đám địch, bấm 2 kéo chúng về đánh mình, rồi bấm 3 cho trâu trắng dậm đất.',
  nhaiti: 'Bấm 1 hiện ra sau lưng địch. Để dành phím 3 cho lúc địch đã mất nhiều máu.',
  giacatluong: 'Bấm 2 trải trận đồ trói chân địch, bấm 1 thổi lùi, bấm 3 thắp bảy ngọn đèn.',
  hangnga: 'Bấm 1 và 2 để hồi máu cả đội. Bấm 3 khi có Phó tướng vừa gục.',
  nhatthuc: 'Bấm 1 lao vào, 2 xoay lưỡi hái, 3 thả Hắc Nhật. Đánh trúng để ăn dần mặt trời, đủ 100% thì hóa Toàn Thực.',
  thanhsuong: 'Đứng xa đánh thường cho đầy Kiếm Ý, rồi bấm 2 thả cả đàn kiếm.',
  duongtien: 'Bấm 1 để bay vào, bấm 2 bổ nứt đất, bấm 3 mở Thiên Nhãn rồi hóa Pháp Tướng. Ở dạng đó, 1 giật xích, 2 úp núi, 3 gọi chó trời nuốt mặt trời.',
};

/** Chỉ mở từ ?dev&heroes. Mượn tướng trong trận, không ghi tướng vào hồ sơ. */
export function heroTrial(enter: (id: HeroId, court: Court, level: number, roster: ArenaRosterId) => void) {
  const ids = Object.keys(keys) as HeroId[];
  const query = new URLSearchParams(location.search);
  const requested = query.get('heroes');
  let selected = ids.find(id => id === requested) ?? 'wukong';
  const chosen = query.get('court');
  let override = courtIds.find(court => court === chosen);
  const ranks = ['I', 'II', 'III', 'IV', 'V'];
  let rank = [1, 2, 3, 4, 5].find(n => n === Number(query.get('tier'))) ?? 5;
  const level = () => heroTierEnd(rank, HEROES[selected]);
  const tiers = h('div.stage-tiers', { role: 'group', 'aria-label': 'Bậc tướng' });
  const grade = h('span.stage-grade');
  const opponents = Object.keys(ARENA_ROSTERS) as (keyof typeof ARENA_ROSTERS)[];
  const opponent = h('select.stage-foe', { 'aria-label': 'Chọn đối thủ' },
    ...opponents.map(id => h('option', { value: id }, ARENA_ROSTERS[id].label.replace('Boss ', ''))));
  opponent.value = opponents.find(id => id === query.get('foe')) ?? 'treantBoss';
  const courts = h('div.stage-courts', { role: 'group', 'aria-label': 'Chọn sân' });
  const info = h('section.stage-info');
  const art = h('img.stage-art', { alt: '', draggable: 'false' });
  const actions = h('div.stage-choices', { 'aria-label': 'Chọn tướng' });
  const play = h('button.stage-enter', { type: 'button', onclick: () => {
    dialog.close();
    enter(selected, override ?? homeCourt(selected), level(), opponent.value as ArenaRosterId);
  } }, 'Vào trận');
  const dialog = h('dialog.stage-select', { 'aria-label': 'Thử chiêu' },
    h('div.stage-layout', {},
      h('div.stage-heading', {}, h('strong', {}, 'Thử chiêu'), h('label.stage-enemy', {}, 'Đối thủ', opponent), h('a', { href: './' }, 'Về màn hình chính')),
      h('div.stage-main', {}, art, info, tiers),
      actions, courts, h('div.stage-footer', {}, h('span', {}, grade, ' · Không đổi bản lưu chính'), play),
    ),
  );
  function showCourt() {
    const court = override ?? homeCourt(selected);
    for (const button of courts.children) button.setAttribute('aria-pressed', String(button.getAttribute('data-court') === court));
    const preview = new URL('assets/backgrounds/' + COURTS[court].art + '-small.webp', document.baseURI);
    dialog.style.setProperty('--view', 'url("' + preview.href + '")');
  }
  for (const court of courtIds) {
    const def = COURTS[court];
    courts.append(h('button', {
      type: 'button', 'data-court': court,
      onclick: () => { override = court; showCourt(); },
    }, h('img', { src: 'assets/backgrounds/' + def.art + '-small.webp', alt: '' }), h('span', {}, def.name)));
  }
  function pick(id: HeroId) {
    selected = id;
    showCourt();
    const hero = HEROES[id];
    dialog.style.setProperty('--accent', lightCss(id));
    art.src = hero.portrait(rank);
    grade.textContent = 'Cấp ' + level();
    for (const button of tiers.children) button.setAttribute('aria-pressed', String(button.getAttribute('data-rank') === String(rank)));
    info.replaceChildren(
      h('span.stage-epithet', {}, 'Bậc ' + ranks[rank - 1] + ' · ' + hero.tierNames[rank - 1]),
      h('h1', {}, hero.name),
      h('div.stage-kit', {}, ...keys[id].map((key, i) => {
        const skill = hero.skills.find(skill => skill.id === key)!;
        return h('div', {}, h('img', { src: skill.icon, alt: '' }), h('kbd', {}, i + 1), h('strong', {}, skill.name));
      })),
      h('p', {}, guide[id]),
    );
    for (const button of actions.children) button.setAttribute('aria-pressed', String(button.getAttribute('data-pick') === id));
  }
  ranks.forEach((roman, index) => tiers.append(h('button', {
    type: 'button', 'data-rank': index + 1, 'aria-label': 'Bậc ' + roman,
    onclick: () => { rank = index + 1; pick(selected); },
  }, roman)));
  for (const id of ids) actions.append(h('button', {
    type: 'button', 'data-pick': id, 'aria-label': HEROES[id].name, onclick: () => pick(id),
  }, h('img', { src: heroPortrait(id), alt: '' }), h('span', {}, HEROES[id].name)));
  dialog.addEventListener('cancel', e => { e.preventDefault(); location.assign('./'); });
  document.body.append(dialog);
  pick(selected);
  return () => {
    if (!dialog.open) dialog.showModal();
    play.focus({ preventScroll: true });
  };
}
