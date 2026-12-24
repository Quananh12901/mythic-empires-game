/**
 * Boss ở Đấu trường (Vượt ải, Tháp, Luyện tập): giai đoạn, nội tại, bộ chiêu và số liệu.
 * Mã chạy các chiêu ở `battle/arena/bosses/`. Trí Chiến không dùng phần này: ở đó boss theo luật trả lời câu hỏi
 * (`config/wits.ts`) và vẫn tung các chiêu gốc trong `config/forest.ts`.
 *
 * Luật chung của mọi boss:
 * - Boss không bị choáng. Choáng và Đỡ chuẩn bào mòn thanh Thế; Thế cạn thì boss quỵ và nhận thêm sát thương.
 * - Còn Thế là còn giáp: mỗi giây boss chỉ nhận trọn một lượng sát thương, phần dồn thêm bị giảm. Vỡ thế thì hết giáp,
 *   nên chiêu lớn đáng để dành cho lúc đó. Nhờ giáp này, đội đông vẫn phải gặp đủ bộ chiêu.
 * - Mỗi chiêu báo trước bằng vùng trên sàn, vùng đứng yên nên bước ra là tránh được.
 * - Xuống tới mốc máu thì sang giai đoạn mới: đẩy mọi người ra, đánh nhanh hơn, mạnh hơn và có thêm chiêu.
 */
import type { ForestUnitId } from './forest';

export const BOSS_IDS = ['treantBoss', 'shadowLord', 'infernoLord', 'frostQueen', 'pharaoh', 'voMinh'] as const;
export type BossId = (typeof BOSS_IDS)[number];

export const isBossId = (id: ForestUnitId | null | undefined): id is BossId => !!id && (BOSS_IDS as readonly string[]).includes(id);

export type BossSkillId =
  // Cổ Thụ Ma Thần
  | 'rootSlam'
  | 'rootCage'
  | 'sporeField'
  | 'rootSpear'
  | 'forestWrath'
  // Chúa Tể Hắc Ám
  | 'darkHammer'
  | 'shadowStep'
  | 'shadowLegion'
  | 'nightHunt'
  | 'blackHole'
  // Viêm Ma Vương
  | 'lavaHammer'
  | 'fireChain'
  | 'meteorRain'
  | 'fireRings'
  | 'eruption'
  // Nữ Hoàng Băng
  | 'iceLance'
  | 'iceWall'
  | 'iceBloom'
  | 'blizzardEye'
  | 'iceCocoon'
  // Pharaoh Bất Tử
  | 'scarabCall'
  | 'quicksand'
  | 'sunSweep'
  | 'sunMark'
  | 'raBeam'
  // Vô Minh
  | 'mindOrbs'
  | 'memoryTide'
  | 'hushBell'
  | 'riddle'
  // Động tác chung lúc sang giai đoạn mới
  | 'phaseRoar';

/** Hình trên huy hiệu nội tại: tệp `public/assets/enemies/props/icon_<mã>.webp`, cắt bằng `tools/extract_bosses.py icons`. */
export type BossIcon = 'heart' | 'thorn' | 'soul' | 'blink' | 'heat' | 'burn' | 'cold' | 'cocoon' | 'jar' | 'curse' | 'memory' | 'riddle';

export interface BossMoveDef {
  id: BossSkillId;
  name: string;
  /** Chiêu làm gì và tránh thế nào, hiện ở bảng chuẩn bị. */
  text: string;
  /** Lời nhắc ngắn lúc boss đang lấy đà. */
  hint: string;
  /** Giai đoạn sớm nhất được dùng. */
  phase: 1 | 2 | 3;
  /** Thời gian báo trước (từ lúc vung tới lúc chạm) và thu chiêu. */
  windup: number;
  recover: number;
  cooldown: number;
  /** Lần đầu dùng được, tính từ lúc vào trận. */
  first: number;
  /** Sát thương mỗi lần chạm, nhân với công của boss. */
  mult: number;
  /** Chiêu lớn: được ưu tiên khi đã hồi, tên hiện to. */
  big?: boolean;
  /** Không tự chọn theo hồi chiêu; nội tại gọi ra (Phun Trào, Kén Băng...). */
  passive?: boolean;
  /** Tư thế trong tấm 4×2: lấy đà, giơ cao, đánh xuống, thu về. */
  poses: readonly [number, number, number, number];
}

export interface BossPhaseDef {
  /** Vào giai đoạn khi máu xuống tới tỉ lệ này (giai đoạn đầu là 1). 0: chỉ vào khi hồi sinh. */
  at: number;
  name: string;
  /** Câu boss nói lúc sang giai đoạn. */
  cry: string;
}

export interface BossPassiveDef {
  icon: BossIcon;
  name: string;
  text: string;
}

/** Thanh chỉ số riêng hiện dưới thanh máu boss. */
export interface BossGaugeDef {
  label: string;
  max: number;
  color: string;
}

export interface BossDef {
  id: BossId;
  name: string;
  title: string;
  /** Cách đánh, một hai câu. */
  tip: string;
  color: number;
  css: string;
  phases: readonly BossPhaseDef[];
  passives: readonly BossPassiveDef[];
  moves: readonly BossMoveDef[];
  gauge?: BossGaugeDef;
  /** Lượng Thế. Một mili giây choáng trừ 1. */
  poise: number;
  /** Tư thế gầm lúc sang giai đoạn mới (ô trong tấm 4×2). */
  roar: number;
}

/** Số liệu chung. */
export const BOSS_RULES = {
  /** Thế: vỡ thì quỵ chừng này và nhận thêm sát thương. */
  breakMs: 3400,
  breakTaken: 0.3,
  /** Sau khi đứng dậy, Thế không giảm trong chừng này. */
  poiseLockMs: 6000,
  /** Đỡ chuẩn một đòn của boss trừ chừng này Thế. */
  parryPoise: 1300,
  /**
   * Giáp Thế: boss nhận trọn sát thương tới `perSec` máu tối đa mỗi giây, dồn được tối đa `room` cho một lượt chiêu.
   * Phần vượt quá chỉ còn `over`. Không tính lúc vỡ thế, lúc nguội đá và khi đánh vào khiên.
   */
  hide: { perSec: 0.016, room: 0.04, over: 0.35 },
  /** Sang giai đoạn: gồng chừng này và chỉ nhận phần sát thương này. */
  braceMs: 1300,
  braceTaken: 0.12,
  /** Đẩy tướng ra xa lúc sang giai đoạn (px) và bán kính. */
  roarPush: 150,
  roarRadius: 270,
  /** Công và nhịp đánh theo giai đoạn 1, 2, 3. */
  power: [1.2, 1.35, 1.5],
  haste: [1, 0.9, 0.78],
  /** Khoảng nghỉ giữa hai chiêu theo giai đoạn. */
  gap: [1900, 1450, 1050],
  /** Lính, Phó tướng và thức thần trúng vùng của boss chỉ chịu phần này. */
  troopTaken: 0.45,
  allyTaken: 0.8,
  shikiTaken: 0.6,
  /** Trận có boss dài hơn trận thường. */
  timeMs: 180_000,
} as const;

/** Tầng lạnh và ấn nguyền trên tướng. */
export const BOSS_HEX = {
  cold: { max: 5, lastMs: 6000, freezeMs: 1500 },
  curse: { max: 5, lastMs: 9000, taken: 0.06 },
} as const;

const SLAM = [3, 4, 7, 3] as const;
const THROW = [4, 4, 5, 0] as const;
const CALL = [3, 4, 6, 4] as const;

export const BOSSES: Record<BossId, BossDef> = {
  treantBoss: {
    id: 'treantBoss',
    name: 'Cổ Thụ Ma Thần',
    title: 'Chủ nhân rừng nguyền rủa',
    tip: 'Phá Tâm Rễ trước rồi mới đánh nó. Khi cả sân đỏ lên, chạy vào vòng lá xanh.',
    color: 0x9be36a,
    css: '#9be36a',
    poise: 5200,
    roar: 6,
    phases: [
      { at: 1, name: 'Thức Giấc', cry: 'Kẻ nào dẫm lên rễ của ta?' },
      { at: 0.6, name: 'Rừng Nổi Giận', cry: 'Cả khu rừng này là thân thể ta.' },
      { at: 0.3, name: 'Đại Ngàn Gào Thét', cry: 'Ngươi sẽ nằm lại làm phân cho rễ!' },
    ],
    passives: [
      { icon: 'heart', name: 'Tâm Rễ', text: 'Cứ mất 25% máu, nó mọc 2 Tâm Rễ. Mỗi Tâm Rễ còn sống hồi máu cho nó và giảm 12% sát thương nó nhận.' },
      { icon: 'thorn', name: 'Vỏ Gai', text: 'Từ giai đoạn 2, còn Tâm Rễ thì thân nó mọc gai: ai đánh cận chiến sẽ bị đâm lại. Phá hết Tâm Rễ thì gai rụng.' },
    ],
    gauge: { label: 'Tâm Rễ', max: 4, color: '#7dff8a' },
    moves: [
      { id: 'forestWrath', name: 'Cơn Thịnh Nộ Đại Ngàn', text: 'Cả sân nổ tung, trừ các vòng lá xanh. Chạy vào vòng lá trước khi nó gầm xong.', hint: 'Chạy vào vòng lá xanh!', phase: 2, windup: 2600, recover: 700, cooldown: 21_000, first: 0, mult: 11, big: true, poses: [3, 6, 7, 3] },
      { id: 'rootSlam', name: 'Bạo Chùy Cổ Mộc', text: 'Nện búa rễ xuống trước mặt. Từ giai đoạn 2, nó nện hai lần liền.', hint: 'Bước sang bên!', phase: 1, windup: 950, recover: 520, cooldown: 5200, first: 2200, mult: 6, poses: SLAM },
      { id: 'rootCage', name: 'Địa Căn Trói Buộc', text: 'Rễ trồi lên dưới chân từng tướng và giữ chân 1,5 giây.', hint: 'Rời khỏi chỗ đang đứng!', phase: 1, windup: 1000, recover: 420, cooldown: 9000, first: 5200, mult: 3, poses: [4, 5, 7, 3] },
      { id: 'sporeField', name: 'Bào Tử Nguyền Rủa', text: 'Ba đám bào tử đọng trên sàn 5 giây. Đứng trong đó thì mất máu liên tục.', hint: 'Đừng đứng trong bào tử!', phase: 1, windup: 950, recover: 420, cooldown: 11_000, first: 8500, mult: 1.6, poses: CALL },
      { id: 'rootSpear', name: 'Rễ Xuyên Tâm', text: 'Một hàng rễ nhọn đâm thẳng về phía tướng, trúng thì bị hất lên.', hint: 'Tránh khỏi hàng rễ!', phase: 2, windup: 850, recover: 450, cooldown: 8000, first: 0, mult: 4.8, poses: THROW },
    ],
  },
  shadowLord: {
    id: 'shadowLord',
    name: 'Chúa Tể Hắc Ám',
    title: 'Kẻ nhặt linh hồn',
    tip: 'Càng nhiều người gục, nó càng mạnh. Đỡ chuẩn hoặc làm choáng cho nó vỡ thế để giải thoát linh hồn.',
    color: 0xb08cff,
    css: '#b08cff',
    poise: 5600,
    roar: 6,
    phases: [
      { at: 1, name: 'Áo Choàng Đêm', cry: 'Linh hồn của ngươi, ta đã đặt chỗ rồi.' },
      { at: 0.65, name: 'Dạ Hành', cry: 'Ngươi có thấy bóng mình vừa cử động không?' },
      { at: 0.3, name: 'Nguyệt Thực', cry: 'Tắt trăng đi.' },
    ],
    passives: [
      { icon: 'soul', name: 'Thu Hồn', text: 'Mỗi người gục trên sân, kể cả quân của nó, cho nó một linh hồn, tối đa 8. Mỗi linh hồn tăng 4% sát thương. Nó vỡ thế thì linh hồn thoát hết.' },
      { icon: 'blink', name: 'Bước Bóng', text: 'Cứ vài giây, nó tan vào bóng tối rồi hiện ra đánh sau lưng tướng yếu máu nhất.' },
    ],
    gauge: { label: 'Linh hồn', max: 8, color: '#c9a6ff' },
    moves: [
      { id: 'blackHole', name: 'Hố Đen Nuốt Hồn', text: 'Hố đen hút mọi người vào giữa rồi phát nổ. Chạy ngược ra ngoài.', hint: 'Chạy ngược ra ngoài!', phase: 2, windup: 2700, recover: 700, cooldown: 21_000, first: 0, mult: 11, big: true, poses: [3, 6, 7, 3] },
      { id: 'nightHunt', name: 'Dạ Hành Sát Trận', text: 'Nó biến mất rồi giáng búa liên tiếp xuống chỗ các tướng vừa đứng. Di chuyển liên tục để tránh.', hint: 'Di chuyển liên tục!', phase: 2, windup: 500, recover: 2600, cooldown: 17_000, first: 0, mult: 3.4, big: true, poses: [3, 4, 7, 3] },
      { id: 'darkHammer', name: 'Hắc Chùy Chấn Địa', text: 'Nện chùy trước mặt, rồi hai vòng chấn động lan ra. Bước vào chỗ vừa nổ để tránh vòng sau.', hint: 'Đợi nổ rồi bước vào giữa!', phase: 1, windup: 950, recover: 900, cooldown: 6000, first: 2400, mult: 5.6, poses: SLAM },
      { id: 'shadowLegion', name: 'Quân Đoàn Bóng', text: 'Gọi thêm lính bóng, tối đa 4 con cùng lúc.', hint: 'Dọn lính bóng!', phase: 1, windup: 700, recover: 500, cooldown: 16_000, first: 9000, mult: 0, poses: CALL },
      { id: 'shadowStep', name: 'Bước Bóng', text: 'Hiện ra sau lưng tướng yếu máu nhất và nện xuống.', hint: 'Nó ở sau lưng!', phase: 1, windup: 620, recover: 420, cooldown: 9000, first: 6000, mult: 4.6, passive: true, poses: SLAM },
    ],
  },
  infernoLord: {
    id: 'infernoLord',
    name: 'Viêm Ma Vương',
    title: 'Chúa Hang Nham Thạch',
    tip: 'Né cho qua lúc Phun Trào, rồi dồn hết chiêu lớn khi nó nguội đá.',
    color: 0xff7a3c,
    css: '#ff8a4c',
    poise: 6000,
    roar: 6,
    phases: [
      { at: 1, name: 'Than Hồng', cry: 'Lại đây sưởi ấm nào.' },
      { at: 0.6, name: 'Bốc Cháy', cry: 'Lửa của ta mới chỉ bén thôi!' },
      { at: 0.28, name: 'Núi Lửa Thức Giấc', cry: 'Cháy hết đi! Cháy hết!' },
    ],
    passives: [
      { icon: 'heat', name: 'Lõi Dung Nham', text: 'Nhiệt tăng theo thời gian và theo mỗi chiêu. Đủ 100 thì nó Phun Trào khắp sân, sau đó nguội đá 4,5 giây: không ra chiêu và nhận thêm 35% sát thương. Đòn nước của Vân Long làm nhiệt tụt.' },
      { icon: 'burn', name: 'Thân Lửa', text: 'Nhiệt từ 50 trở lên thì ai đánh cận chiến vào nó sẽ bị bỏng.' },
    ],
    gauge: { label: 'Nhiệt', max: 100, color: '#ff8a3c' },
    moves: [
      { id: 'eruption', name: 'Phun Trào', text: 'Dung nham phun lên từng đợt khắp sân khi nhiệt đầy. Đứng vào khoảng trống giữa các vòng.', hint: 'Đứng vào khoảng trống!', phase: 1, windup: 1100, recover: 2300, cooldown: 0, first: 0, mult: 5, big: true, passive: true, poses: [3, 6, 6, 3] },
      { id: 'meteorRain', name: 'Mưa Thiên Thạch', text: 'Thiên thạch rơi lần lượt xuống từng vòng đỏ.', hint: 'Tránh các vòng đỏ!', phase: 2, windup: 900, recover: 1100, cooldown: 14_000, first: 0, mult: 4.4, big: true, poses: [3, 4, 6, 4] },
      { id: 'fireRings', name: 'Vòng Lửa Khép', text: 'Ba vòng lửa nổ từ ngoài vào trong. Đợi vòng ngoài nổ xong rồi bước ra đó.', hint: 'Vòng ngoài nổ trước!', phase: 3, windup: 950, recover: 1300, cooldown: 13_000, first: 0, mult: 4.6, big: true, poses: [3, 6, 7, 3] },
      { id: 'lavaHammer', name: 'Nham Chùy Phá Địa', text: 'Nện búa trước mặt và để lại vũng dung nham 5 giây.', hint: 'Bước sang bên!', phase: 1, windup: 950, recover: 520, cooldown: 5600, first: 2200, mult: 6, poses: SLAM },
      { id: 'fireChain', name: 'Hỏa Xích Trói Hồn', text: 'Phóng xích thành đường thẳng. Trúng thì bị kéo về sát nó, ngay trước cú Nham Chùy kế tiếp.', hint: 'Tránh khỏi đường xích!', phase: 1, windup: 850, recover: 420, cooldown: 10_000, first: 6200, mult: 2.4, poses: THROW },
    ],
  },
  frostQueen: {
    id: 'frostQueen',
    name: 'Nữ Hoàng Băng',
    title: 'Chủ nhân Băng Cung',
    tip: 'Giữ chiêu lớn để phá Kén Băng trong 9 giây. Khi bão nổi lên, đứng sát Nữ Hoàng.',
    color: 0x8fdcff,
    css: '#9fe2ff',
    poise: 6000,
    roar: 6,
    phases: [
      { at: 1, name: 'Sương Giá', cry: 'Quỳ xuống. Hoặc đông cứng mà quỳ.' },
      { at: 0.62, name: 'Kén Băng', cry: 'Không gì chạm được vào ta.' },
      { at: 0.3, name: 'Mùa Đông Cuối', cry: 'Mùa xuân sẽ không bao giờ tới nữa.' },
    ],
    passives: [
      { icon: 'cold', name: 'Hàn Khí', text: 'Mỗi đòn trúng phủ một tầng lạnh lên tướng, đứng sát Nữ Hoàng cũng dính lạnh dần. Đủ 5 tầng thì tướng bị đóng băng 1,5 giây. Đỡ chuẩn xoá hết tầng lạnh.' },
      { icon: 'cocoon', name: 'Kén Băng', text: 'Mỗi lần sang giai đoạn, Nữ Hoàng bọc mình trong kén. Phá kén trong 9 giây thì Nữ Hoàng vỡ thế, không kịp thì cả sân bị đóng băng. Đánh cận chiến vào khiên băng bị dội lại sát thương.' },
    ],
    moves: [
      { id: 'iceCocoon', name: 'Kén Băng', text: 'Nữ Hoàng đứng trong kén 9 giây, băng nhọn vẫn rơi xuống chỗ các tướng.', hint: 'Phá kén trong 9 giây!', phase: 2, windup: 700, recover: 9000, cooldown: 0, first: 0, mult: 9, big: true, passive: true, poses: [3, 6, 6, 6] },
      { id: 'blizzardEye', name: 'Bão Tuyết Vĩnh Hằng', text: 'Bão phủ cả sân gần 4 giây. Chỗ an toàn là vòng sáng sát bên Nữ Hoàng.', hint: 'Đứng sát Nữ Hoàng!', phase: 2, windup: 1500, recover: 2700, cooldown: 18_000, first: 0, mult: 2.2, big: true, poses: [3, 6, 6, 4] },
      { id: 'iceLance', name: 'Thương Băng', text: 'Ba ngọn thương toả hình quạt. Đứng vào kẽ giữa hai ngọn.', hint: 'Đứng vào kẽ giữa hai ngọn!', phase: 1, windup: 900, recover: 450, cooldown: 6200, first: 2200, mult: 4.8, poses: THROW },
      { id: 'iceBloom', name: 'Băng Hoa Phong Ấn', text: 'Hoa băng nở dưới chân từng tướng, phủ 3 tầng lạnh.', hint: 'Rời khỏi chỗ đang đứng!', phase: 1, windup: 1000, recover: 420, cooldown: 8800, first: 5000, mult: 3.8, poses: [4, 5, 7, 3] },
      { id: 'iceWall', name: 'Tường Băng Vĩnh Cửu', text: 'Dựng tường băng trước mặt và phủ khiên lên người.', hint: 'Lùi ra!', phase: 1, windup: 900, recover: 480, cooldown: 11_000, first: 8200, mult: 4.8, poses: SLAM },
    ],
  },
  pharaoh: {
    id: 'pharaoh',
    name: 'Pharaoh Bất Tử',
    title: 'Vua không chịu chết',
    tip: 'Đập vỡ ba bình linh hồn trước khi hạ Pharaoh lần đầu. Giữ chiêu lớn cho lượt hồi sinh.',
    color: 0xffd45c,
    css: '#ffd45c',
    poise: 6000,
    roar: 6,
    phases: [
      { at: 1, name: 'Vua Của Cát', cry: 'Ba nghìn năm rồi mới có khách.' },
      { at: 0.55, name: 'Bình Linh Hồn', cry: 'Giết ta ư? Ta cất mạng mình ở chỗ khác.' },
      { at: 0, name: 'Hiện Thân Của Ra', cry: 'Ta là mặt trời. Mặt trời lặn rồi lại mọc.' },
    ],
    passives: [
      { icon: 'jar', name: 'Bình Linh Hồn', text: 'Còn 55% máu, Pharaoh dựng 3 bình linh hồn. Gục lần đầu, Pharaoh đứng dậy với 25% máu, cộng 12% cho mỗi bình còn nguyên.' },
      { icon: 'curse', name: 'Ấn Nguyền', text: 'Mỗi đòn trúng đặt một ấn lên tướng. Mỗi ấn làm tướng chịu thêm 6% sát thương từ Pharaoh, tối đa 5 ấn. Đỡ chuẩn xoá hết ấn.' },
    ],
    gauge: { label: 'Bình linh hồn', max: 3, color: '#ffd45c' },
    moves: [
      { id: 'raBeam', name: 'Thần Phạt Của Ra', text: 'Tia nắng đuổi theo tướng trong 4 giây. Chạy liên tục để nó không bắt kịp.', hint: 'Chạy đừng dừng lại!', phase: 3, windup: 900, recover: 3600, cooldown: 15_000, first: 0, mult: 1.7, big: true, poses: [3, 6, 6, 4] },
      { id: 'sunMark', name: 'Lời Nguyền Mặt Trời', text: 'Đặt mặt trời lên đầu tướng, 2,6 giây sau nổ tung. Mang nó ra xa đồng đội rồi Đỡ.', hint: 'Mang mặt trời ra xa đồng đội!', phase: 2, windup: 700, recover: 500, cooldown: 15_000, first: 0, mult: 7, big: true, poses: [3, 4, 6, 4] },
      { id: 'sunSweep', name: 'Nhật Quang Trảm', text: 'Các cột nắng quét từ đầu sân tới cuối sân. Bước vào cột vừa tắt để tránh.', hint: 'Bước vào cột vừa tắt!', phase: 1, windup: 1000, recover: 900, cooldown: 11_000, first: 4800, mult: 4.6, poses: [3, 6, 5, 0] },
      { id: 'quicksand', name: 'Lưu Sa Trói Chân', text: 'Hố cát lún hút tướng vào giữa và làm chậm bước chân.', hint: 'Chạy ngược ra khỏi hố cát!', phase: 1, windup: 950, recover: 420, cooldown: 9800, first: 2400, mult: 2.2, poses: [4, 5, 7, 3] },
      { id: 'scarabCall', name: 'Hiệu Lệnh Bọ Hung', text: 'Nện gậy quanh mình và gọi 2 Bọ Hung, tối đa 4 con cùng lúc.', hint: 'Lùi ra!', phase: 1, windup: 900, recover: 480, cooldown: 14_000, first: 8000, mult: 3.4, poses: SLAM },
    ],
  },
  voMinh: {
    id: 'voMinh',
    name: 'Vô Minh',
    title: 'Kẻ nuốt ký ức',
    tip: 'Khi nó ra phép tính, tính nhanh rồi đưa tướng vào vòng có đáp án đúng. Bật Tự động thì tướng chỉ đoán bừa.',
    color: 0x9d8cff,
    css: '#a99bff',
    poise: 6600,
    roar: 7,
    phases: [
      { at: 1, name: 'Sương Mờ', cry: 'Ngươi leo lên đây để tìm gì? Ngươi còn nhớ không?' },
      { at: 0.66, name: 'Trang Sách Trắng', cry: 'Từng trang một, ta xoá hết.' },
      { at: 0.33, name: 'Không Còn Gì', cry: 'Không tên. Không chữ. Không gì cả.' },
    ],
    passives: [
      { icon: 'riddle', name: 'Câu Hỏi Của Vô Minh', text: 'Cứ mất 20% máu, nó ra một phép tính và ba vòng đáp án. Chỉ vòng có đáp án đúng là an toàn.' },
      { icon: 'memory', name: 'Nuốt Ký Ức', text: 'Mỗi đòn trúng lấy 8 năng lượng của tướng và hồi máu cho nó.' },
    ],
    moves: [
      { id: 'riddle', name: 'Câu Hỏi Của Vô Minh', text: 'Đứng vào vòng có đáp án đúng trước khi hết giờ, mọi chỗ khác đều nổ.', hint: 'Vào vòng có đáp án đúng!', phase: 1, windup: 6500, recover: 700, cooldown: 0, first: 0, mult: 13, big: true, passive: true, poses: [4, 4, 5, 0] },
      { id: 'memoryTide', name: 'Triều Quên Lãng', text: 'Sóng sương dồn từ hai mép sân vào, chừa một khe. Tìm khe đó mà đứng.', hint: 'Tìm khe giữa hai bức sương!', phase: 2, windup: 1500, recover: 900, cooldown: 13_000, first: 0, mult: 8, big: true, poses: [7, 4, 5, 0] },
      { id: 'hushBell', name: 'Chuông Lặng', text: 'Vòng sóng quanh nó. Trúng thì không tung được chiêu trong 2,5 giây.', hint: 'Ra khỏi vòng chuông!', phase: 1, windup: 1000, recover: 450, cooldown: 11_000, first: 6000, mult: 4, poses: [7, 4, 6, 0] },
      { id: 'mindOrbs', name: 'Cầu Mê', text: 'Ba quả cầu rơi lần lượt xuống chỗ tướng đang đứng.', hint: 'Di chuyển liên tục!', phase: 1, windup: 900, recover: 900, cooldown: 6200, first: 2400, mult: 4, poses: [7, 4, 5, 0] },
    ],
  },
};

/** Tệp huy hiệu của một nội tại. */
export const bossIconUrl = (icon: BossIcon): string => `assets/enemies/props/icon_${icon}.webp`;

export const bossDef = (id: ForestUnitId | null | undefined): BossDef | null => (isBossId(id) ? BOSSES[id] : null);

const MOVES = new Map<BossSkillId, BossMoveDef>(Object.values(BOSSES).flatMap((b) => b.moves.map((m) => [m.id, m] as const)));
export const bossMove = (id: string): BossMoveDef | undefined => MOVES.get(id as BossSkillId);
