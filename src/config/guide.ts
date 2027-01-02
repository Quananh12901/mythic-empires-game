import { AGES } from './ages';
import { BLESSING_AUTO_MS, BLESSING_MAX } from './blessings';
import { ASSAULT, HOLD, RELIEF, VILLAGE_COUNT } from './assault';
import { BOSS_RULES } from './bosses';
import { ADVENTURE_MAX_STAGE } from './campaign';
import { CHEST_STEPS, STAR_HEALTH_RATE } from './campaignStars';
import { BUILDINGS } from './buildings';
import { COUNTERS } from './counters';
import { DUONGTIEN_TUNING } from './duongtien';
import { BOSS_HP_PER_MATE } from './enemyBuff';
import { HUNT, HUNT_PASS_CORRECT } from './hunt';
import { CHARGE, FIELD, HORDE, SANDBOX } from './field';
import { FREE_SPIN_CORRECT, LEGENDARY_PITY, MYTHIC_PITY, RARITY_TOTAL, rarityWeight, SHARDS_BY_RANK } from './gacha';
import { HEROES } from './heroes';
import { SUN } from './nhatthuc';
import { PVP } from './pvp';
import { ITEM_PITY, ITEM_PULL_COST } from './equipment';
import { CAPITAL_REGION_BONUS, RAID_MIN_HELD, RAID_WINDOW_MS, TILE_CAPACITY_HOURS } from './territory';
import { TIDE } from './tide';
import { TOWER_MAX_FLOOR } from './tower';
import { WITS, WITS_STAGES } from './wits';

/**
 * Nội dung bảng Hướng dẫn (src/ui/panels/GuidePanel.ts).
 * Số nào có hằng trong config thì lấy từ hằng, để chỉnh cân bằng không làm hướng dẫn nói sai.
 */

/** Số viết kiểu Việt: 5.000 và 0,001. */
const vn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
/** Phần trăm của một tỉ lệ: 0,35 thành 35. */
const pct = (k: number) => vn(Math.round(k * 1000) / 10);
/** Mili giây đổi ra giây. */
const sec = (ms: number) => vn(ms / 1000);

/** Nơi nút trong hướng dẫn mở ra. */
export type GuideTarget = 'learning' | 'shop' | 'townhall' | 'heroes' | 'army' | 'stages' | 'tower' | 'wits' | 'assault' | 'hunt' | 'hold' | 'tide' | 'pvp' | 'map' | 'sandbox' | 'quests' | 'wish';

/** Phần trạng thái game mà danh sách việc đầu tiên cần đọc. */
export interface GuideProgress {
  correct: number;
  houses: number;
  townhallLevel: number;
  bestHeroLevel: number;
  bestStage: number;
  /** Số làng địch đã có ít nhất một sao. */
  villages: number;
  heldTiles: number;
}

export interface StarterStep {
  id: string;
  title: string;
  text: string;
  target: GuideTarget;
  button: string;
  done: (p: GuideProgress) => boolean;
}

/** Việc đầu tiên cho người mới, theo thứ tự nên làm. */
export const STARTER_STEPS: readonly StarterStep[] = [
  {
    id: 'learn',
    title: 'Trả lời đúng một câu hỏi',
    text: 'Mở Học tập, chọn môn rồi vào thẻ Ôn tập. Câu đúng cho tài nguyên, kinh nghiệm của bạn và XP cho các tướng trong đội hình.',
    target: 'learning',
    button: 'Học tập',
    done: (p) => p.correct >= 1,
  },
  {
    id: 'house',
    title: 'Xây thêm một Nhà dân',
    text: 'Mở Xây dựng, chọn Nhà dân, kéo vào vùng ô xanh rồi bấm Xây. Nhà dân tạo vàng theo thời gian, kể cả khi bạn đóng trang.',
    target: 'shop',
    button: 'Xây dựng',
    done: (p) => p.houses >= 2,
  },
  {
    id: 'townhall',
    title: 'Nâng Nhà chính lên cấp 2',
    text: 'Công trình khác không vượt được cấp Nhà chính, nên hãy nâng Nhà chính trước.',
    target: 'townhall',
    button: 'Nhà chính',
    done: (p) => p.townhallLevel >= 2,
  },
  {
    id: 'hero',
    title: 'Nâng một tướng lên cấp 2',
    text: 'Mở Tướng và bấm Nâng cấp. Mỗi cấp tốn vàng và XP tướng. Thiếu XP thì trả lời thêm câu hỏi.',
    target: 'heroes',
    button: 'Tướng',
    done: (p) => p.bestHeroLevel >= 2,
  },
  {
    id: 'stage',
    title: 'Thắng ải 1 ở Vượt ải',
    text: 'Tướng tự chạy và tự đánh thường. Nút chiêu sáng lên thì bấm để tung đòn.',
    target: 'stages',
    button: 'Vượt ải',
    done: (p) => p.bestStage >= 1,
  },
  {
    id: 'raid-1',
    title: 'Đánh thắng làng địch đầu tiên',
    text: 'Trong Viễn chinh, mở Đánh làng. Thả lính quanh làng rồi thả tướng. Phá nửa làng hoặc hạ Nhà chính là có sao đầu tiên.',
    target: 'assault',
    button: 'Đánh làng',
    done: (p) => p.villages >= 1,
  },
  {
    id: 'tile',
    title: 'Chiếm ô lãnh thổ đầu tiên',
    text: 'Trong Viễn chinh, mở thẻ Lãnh thổ và đánh một ô sát thành. Ô đã chiếm tạo tài nguyên cho bạn mỗi giờ.',
    target: 'map',
    button: 'Lãnh thổ',
    done: (p) => p.heldTiles >= 1,
  },
];

export interface GuideItem {
  title: string;
  text: string;
  target?: GuideTarget;
  button?: string;
}

/** Một dòng bảng phím: thao tác trên máy tính và trên điện thoại. */
export interface ControlRow {
  action: string;
  desktop: string;
  touch: string;
}

export interface GuideTab {
  id: 'start' | 'village' | 'learn' | 'heroes' | 'battle' | 'controls';
  label: string;
  intro: string;
  items?: readonly GuideItem[];
  controls?: readonly { title: string; rows: readonly ControlRow[] }[];
}

const townhallTier = (tier: number) => {
  const reqs = BUILDINGS.townhall.evolution?.(tier) ?? [];
  const level = reqs.find((r) => r.kind === 'playerLevel');
  const correct = reqs.find((r) => r.kind === 'learningCorrect');
  return { level: level?.kind === 'playerLevel' ? level.level : 0, correct: correct?.kind === 'learningCorrect' ? correct.count : 0 };
};
const t2 = townhallTier(2);
const hours = (ms: number) => Math.round(ms / 3_600_000);

export const GUIDE_TABS: readonly GuideTab[] = [
  {
    id: 'start',
    label: 'Bắt đầu',
    intro: 'Trả lời câu hỏi để có tài nguyên, dùng tài nguyên xây làng và nuôi tướng, rồi đem tướng đi đánh. Làm lần lượt các việc dưới đây.',
    items: [
      {
        title: 'Hành trình',
        text: 'Ô mục tiêu dưới thẻ người chơi chỉ việc nên làm tiếp. Chạm vào để tới đúng chỗ, làm xong thì chạm lần nữa để nhận quà. Nút danh sách bên cạnh mở cả hành trình.',
      },
    ],
  },
  {
    id: 'village',
    label: 'Xây làng',
    intro: 'Làng tạo tài nguyên cả khi bạn đóng trang, nhưng mỗi công trình chỉ chứa được một lượng có hạn. Hãy quay lại thu hoạch.',
    items: [
      {
        title: 'Bốn loại tài nguyên',
        text: 'Vàng đến từ Nhà dân và Nông trại, gỗ từ Xưởng gỗ, đá từ Mỏ đá, tri thức từ Học viện. Trả lời câu hỏi cho thêm tài nguyên.',
      },
      { title: 'Thu hoạch', text: 'Chạm bong bóng trên công trình, hoặc bấm Thu tất cả dưới thẻ người chơi. Nút này lấy luôn tài nguyên ở các ô lãnh thổ.' },
      {
        title: 'Nâng cấp và tiến hóa',
        text: `Công trình đổi hình dáng sau mỗi 5 cấp. Nhà chính muốn sang bậc II cần bạn đạt cấp ${t2.level} và trả lời đúng ${t2.correct} câu khác nhau.`,
        target: 'townhall',
        button: 'Nhà chính',
      },
      { title: 'Nâng hàng loạt', text: 'Mở Xây dựng rồi bấm Nâng hàng loạt, hoặc bấm nút cùng tên khi đang chọn tường. Các công trình cùng loại, cùng cấp nằm chung một dòng. Kéo thanh để chọn số lượng, bấm Nâng là tất cả thi công cùng lúc. Muốn xong ngay thì bấm Hoàn thành nhanh ở đầu mỗi loại và trả tri thức. Thời gian còn lại càng ít thì giá càng rẻ.' },
      {
        title: 'Kỷ Nguyên',
        text: `Nhà chính sang bậc mới là vương quốc sang kỷ nguyên mới: làng thêm đồ trưng, thêm dân và bạn có một phần quà lớn. Chạm huy hiệu tròn cạnh thẻ người chơi để xem ${AGES.length} kỷ nguyên và nhận quà.`,
      },
      { title: 'Đang xây mà muốn xong ngay', text: 'Chọn công trình rồi bấm Hoàn thành ngay. Nút này tốn tri thức.' },
      {
        title: 'Công trình nên có',
        text: 'Kho vàng tăng vàng khi học. Học viện tăng mọi phần thưởng học tập. Đại sảnh anh hùng mở thêm ô đội hình. Lò rèn làm lính khỏe hơn, mở khi Nhà chính cấp 3. Doanh trại cho bạn mang thêm lính khi đi Đánh làng và mở thêm loại quân công thành.',
        target: 'shop',
        button: 'Xây dựng',
      },
      {
        title: 'Tháp canh và bẫy',
        text: 'Mua trong Xây dựng, thẻ Phòng thủ. Tháp canh tự bắn khi địch vào làng. Hỏa Pháo và Máy Ném Đá không bắn được quân bay, nên hãy xây thêm Tháp Tên. Trụ Băng làm địch đi chậm. Bẫy Chông nằm ẩn dưới đất và tự gài lại sau mỗi trận.',
        target: 'shop',
        button: 'Xây dựng',
      },
      { title: 'Tường làng', text: 'Mua trong Xây dựng, thẻ Phòng thủ. Các ô tường đặt cạnh nhau tự nối thành dải, chỗ gấp khúc tự thành tháp. Quân địch đi bộ phải phá tường hoặc vòng qua lối hở. Quân của bạn đi qua được tường nhà mình.' },
      { title: 'Sửa làng', text: 'Bấm nút Sửa làng cạnh nút phóng to, hoặc trong bảng Xây dựng. Chạm một công trình rồi kéo để dời, hoặc cất vào khay để đặt lại sau. Chạm một ô tường rồi bấm Cả dải để dời hay xoay cả dải. Nút Tầm bắn hiện vùng bắn của mọi tháp. Nút Đánh thử đem quân của bạn đánh vào bố cục đang xếp. Nút Mẫu cất được ba bố cục. Làng thật chỉ đổi khi bạn bấm Lưu.' },
      {
        title: 'Cài đặt',
        text: 'Bấm bánh răng ở góc làng, hoặc bánh răng trong trận để thấy ngay thứ vừa đổi. Trong đó chỉnh được độ nét, hiệu ứng, rung và âm thanh, và ẩn bớt số sát thương, chỉ số, thanh máu, tên chiêu, đồng hồ hay lời nhắc. Các mục này chỉ đổi phần nhìn, sức mạnh trong trận giữ nguyên.',
      },
      { title: 'Người trong làng', text: 'Tướng trong đội hình đi dạo quanh làng, chạm vào để mở hồ sơ. Chạm vào dân và thú nuôi thì họ nói chuyện với bạn.' },
    ],
  },
  {
    id: 'learn',
    label: 'Học tập',
    intro: 'Học tập là nguồn tài nguyên và XP tướng đều nhất. Câu khó thưởng nhiều hơn.',
    items: [
      {
        title: 'Bài học',
        text: 'Đọc bài rồi làm bài kiểm tra ngắn. Bài nào cũng có hình minh họa. Một số hình là mô hình 3D: kéo để xoay, kéo thanh trượt để xem điều gì thay đổi. Lần đầu qua một bài hoặc một chương được thưởng lớn.',
        target: 'learning',
        button: 'Học tập',
      },
      { title: 'Khám phá bài học', text: 'Dùng Mục lục để tới hình và mô hình. Kéo thanh số liệu hoặc chọn cách xử lý tình huống Triết học để so sánh kết quả giả định. Trong bài Vĩ mô 5.1 và 5.4, bấm Thử đồ thị rồi chọn ví dụ hoặc kéo AD và SRAS để xem cân bằng mới. Bài 5.4 có thêm hai nút Sau cú sốc để xem nền kinh tế về dài hạn. Thử lại không đổi điểm hay tài nguyên.' },
      { title: 'Luyện từng mục', text: 'Cuối mỗi mục, bấm Trắc nghiệm hoặc Flashcard. Chọn đáp án bằng cách chạm hoặc nhấn phím số. Xem lời giải rồi làm lại cả lượt hoặc chỉ những câu sai. Nút Về bài học đưa bạn về chỗ đang đọc. Tự luyện không phát thưởng, không mở khóa bài và không thay đổi điểm kiểm tra.' },
      { title: 'Flashcard', text: 'Chọn chương và bài, thử nhớ rồi chạm thẻ để lật. Dùng phím 1 (Chưa nhớ), 2 (Chưa chắc) hoặc 3 (Đã nhớ) để tự chấm. Thẻ chưa nhớ hẹn lại sau 10 phút, chưa chắc sau 6 giờ, đã nhớ sau 1 đến 30 ngày. Bấm ngôi sao để ghim thẻ khó.' },
      { title: 'Làm lại câu sai', text: 'Trong Flashcard, chọn Làm lại câu sai để luyện các câu sai khi ôn, làm đề hoặc kiểm tra. Trả lời đúng sẽ bỏ câu khỏi danh sách sai. Tự chấm Đã nhớ trên thẻ vẫn giữ câu sai cho tới khi bạn trả lời đúng.' },
      { title: 'Tính toán', text: 'Chọn Tiền tệ, Vĩ mô hoặc Hiến pháp rồi vào Tính toán. Tra công thức, chọn đáp án và xem lời giải. Làm lại các câu sai để hoàn thành chương. Mỗi chương chỉ thưởng một lần.' },
      { title: 'Tóm tắt chương', text: 'Học xong mọi bài của một chương thì bản tóm tắt chương mở ra, nằm ở đầu chương đó. Mở lại lúc nào cũng được để ôn các ý cần nhớ.' },
      { title: 'Xem lại bài khi sai', text: 'Dưới câu sai có nút Xem lại bài. Nút này mở bài học ngay mục nói về câu đó, kể cả khi bài chưa tới lượt. Đọc xong bấm Về câu vừa làm để làm tiếp.' },
      { title: 'Ôn tập', text: 'Mỗi câu đúng cho tài nguyên ngay. Đúng liên tiếp thì phần thưởng tăng dần, thêm tới 25%. Sau 5 câu, xem tổng phần thưởng và mở từng câu sai để đọc lại đáp án. Đổi môn hoặc rời thẻ sẽ bắt đầu lượt mới.' },
      { title: 'Thi thử', text: 'Làm đề có giờ, chấm theo thang 10. Bỏ dở giữa chừng thì bài không được chấm.' },
      { title: 'Ôn bằng cách đánh boss', text: 'Vào Trí Chiến: mỗi câu đúng là một đòn của tướng.', target: 'wits', button: 'Trí Chiến' },
      {
        title: 'Nhiệm vụ hằng ngày',
        text: 'Mỗi ngày có ba nhiệm vụ: học, xây và thắng trận. Nút Viễn chinh có chấm đỏ khi có thưởng chờ nhận.',
        target: 'quests',
        button: 'Nhiệm vụ',
      },
      {
        title: 'Lượt quay miễn phí',
        text: `Trả lời đúng ${FREE_SPIN_CORRECT} câu trong ngày thì được một lượt quay miễn phí ở Giếng Ước.`,
        target: 'wish',
        button: 'Giếng Ước',
      },
    ],
  },
  {
    id: 'heroes',
    label: 'Tướng, lính',
    intro: 'Tướng ở ô 1 dẫn đầu trận đánh. Các tướng còn lại trong đội hình vào trận làm Phó tướng. Phó tướng có đủ chiêu, đủ nội tại và mạnh như khi dẫn đầu.',
    items: [
      {
        title: 'Nâng tướng',
        text: 'XP từ học tập và chiến thắng chia cho mọi tướng trong đội hình. Tướng đứng ngoài không nhận phần này.',
        target: 'heroes',
        button: 'Tướng',
      },
      { title: 'Thức tỉnh', text: 'Ở cấp 21, 41, 61 và 81 tướng cần Đại sảnh anh hùng đủ bậc mới lên tiếp được. Mỗi lần thức tỉnh, tướng tăng mạnh chỉ số và mở thêm chiêu. Tướng chính còn đổi hình dáng.' },
      {
        title: 'Nâng lính',
        text: 'Mở Quân đoàn để nâng từng loại lính bằng tài nguyên làng. Cấp lính dùng chung cho mọi trận.',
        target: 'army',
        button: 'Quân đoàn',
      },
      {
        title: 'Thêm tướng mới',
        text: `Chọn nền văn minh thì có sẵn tướng khởi đầu. Các tướng khác quay ở Giếng Ước để lấy mảnh, đủ mảnh thì mở được. Tướng Hiếm cần ${SHARDS_BY_RANK[2]} mảnh, tướng Huyền thoại cần ${SHARDS_BY_RANK[4]}. Quay ${LEGENDARY_PITY} lượt chưa ra Huyền thoại thì lượt thứ ${LEGENDARY_PITY} chắc chắn ra.`,
        target: 'wish',
        button: 'Giếng Ước',
      },
      {
        title: 'Dương Tiễn',
        text: `Tướng Thần thoại, chỉ ra từ Rương Vàng với tỷ lệ ${vn((rarityWeight('mythic', 'gold') / RARITY_TOTAL) * 100)}% mỗi lượt. Quay ${vn(MYTHIC_PITY)} lượt Rương Vàng chưa ra thì lượt thứ ${vn(MYTHIC_PITY)} chắc chắn ra. Lượt của Rương Gỗ và Rương Đá không tính vào số này. Từ cấp 100, dùng xong tuyệt kỹ thì hóa Pháp Tướng ${DUONGTIEN_TUNING.phaptuong.ms / 1000} giây, cả bộ chiêu và nội tại đổi sang bộ khác.`,
        target: 'wish',
        button: 'Giếng Ước',
      },
      {
        title: 'Biến hình',
        text: `Từ cấp 100, Kael và La Hầu có dạng thứ hai với bộ chiêu khác. Kael đánh trúng, bị đánh và hạ địch đều tích Long Huyết. Đủ 100% thì bấm vào Kael trên sân (hoặc phím T) để hóa rồng. Không bấm thì Kael vẫn là người. Kael giữ dạng rồng tới khi bạn bấm Pháp Tướng Quyền. La Hầu đánh trúng thì ăn dần mặt trời sau lưng. Ăn hết thì La Hầu bỏ lưỡi hái, đánh bằng hai nắm đấm lửa trong tối đa ${sec(SUN.form.ms)} giây.`,
        target: 'heroes',
        button: 'Tướng',
      },
      {
        title: 'Bậc độ hiếm',
        text: 'Năm bậc: Phổ thông, Hiếm, Sử thi, Huyền thoại, Thần thoại. Tướng chính bắt đầu ở Phổ thông và lên một bậc mỗi lần thức tỉnh, tới bậc V là Thần thoại. Ngưu Ma Vương, Nhai Tí, Gia Cát Lượng, Hằng Nga, Thanh Sương và Dương Tiễn có độ hiếm cố định theo sức mạnh.',
      },
      {
        title: 'Trang bị đặc biệt',
        text: `Quay ở Giếng Ước, mục Trang bị, bằng gỗ hoặc đá (${ITEM_PULL_COST} mỗi lượt, ${ITEM_PITY} lượt chắc chắn ra Huyền thoại). Mỗi tướng gắn một món ở Đại sảnh tướng. Chủ tướng bấm V để dùng, Phó tướng tự dùng, hồi 30 đến 90 giây. Có món gây Trọng thương, Trừ tà (khắc Mahoraga), choáng, làm chậm, phá giáp, câm lặng, hồi máu, tăng sức, khiên và hồi sinh. Boss và quái tinh anh cũng gây Trọng thương và đánh mạnh vào thức thần.`,
        target: 'wish',
        button: 'Giếng Ước',
      },
    ],
  },
  {
    id: 'battle',
    label: 'Trận đấu',
    intro: 'Mọi chế độ nằm trong nút Viễn chinh. Mỗi ải ghi cấp đề xuất. Tướng thấp hơn nhiều cấp thì nên nâng trước khi đánh.',
    items: [
      {
        title: 'Trước trận',
        text: 'Thẻ trước trận ghi mục tiêu, cấp đề xuất và đội hình. Chạm chân dung để đổi tướng cầm lái. Ở Vượt ải, Tháp và Lãnh thổ, bạn đặt tướng và lính trong vùng xanh trước, địch đứng sẵn ở vùng đỏ. Đồng hồ chỉ chạy khi bạn bấm Bắt đầu.',
      },
      {
        title: 'Tự đánh',
        text: 'Bấm Tự đánh thì tướng tự tung chiêu. Ở Đánh làng, máy thả quân giúp bạn. Ở Vượt ải và Tháp, thắng xong tự sang trận kế cho tới khi thua. Trong trận, tắt hoặc bật ở nút Tự động. Khi bạn đang cho tướng chạy khỏi vùng đỏ, máy khoan tung chiêu để tướng không đứng lại.',
      },
      {
        title: 'Khí thế và Xung phong',
        text: `Hạ địch thì thanh Khí thế quanh nút Xung phong đầy dần. Khi đầy, bấm nút đó hoặc phím R. Trong ${sec(CHARGE.ms)} giây, cả phe bạn chạy nhanh hơn ${pct(CHARGE.move - 1)}%, đánh nhanh hơn ${pct(CHARGE.aspd)}% và gây thêm ${pct(COUNTERS.rally.dmg)}% sát thương. Hai chiêu đầu của mọi tướng hồi xong ngay. Địch đứng gần bị đẩy lùi và choáng ${sec(CHARGE.stunMs)} giây. Bật Tự chiêu tướng thì máy tự bấm giúp bạn. Mọi trận trên sân làng đều có nút này, trừ Đấu người chơi và Đánh thử.`,
      },
      {
        title: 'Góc nhìn trong trận',
        text: 'Máy quay tự đi theo chỗ đang đánh nhau. Khi bạn kéo màn hình, máy quay chờ 4 giây rồi mới đi tiếp. Khi bạn phóng to hoặc thu nhỏ bằng tay, game giữ mức đó tới hết trận. Ở Đánh làng, Giữ làng và Thú triều, máy quay cũng thôi tự đi sau khi bạn phóng to hoặc thu nhỏ. Bật Giảm hiệu ứng thì máy quay trong làng đứng yên.',
      },
      {
        title: 'Đánh làng',
        text: `${VILLAGE_COUNT} làng địch, làng nào cũng có tướng lĩnh, quân canh, tường và tháp riêng. Thả lính và tướng ở rìa làng rồi phá công trình trong ${ASSAULT.timeMs / 60_000} phút. Phá nửa làng được một sao, hạ Nhà chính được một sao, phá sạch được thêm một sao. Lính ra trận không tốn tài nguyên. Của cải cướp được vẫn mang về khi thua.`,
        target: 'assault',
        button: 'Đánh làng',
      },
      {
        title: 'Viện binh của làng',
        text: `Từ làng ${RELIEF.from[0]}, quân các làng bên kéo tới cứu khi người giữ làng ngã hết hoặc khi bạn phá được ${RELIEF.at[0]}% số nhà. Từ làng ${RELIEF.from[1]} có hai đợt, đợt sau có tướng dẫn đầu. Mang càng nhiều Phó tướng thì viện binh càng đông. Đội chỉ có một tướng thì không gặp viện binh. Khi làng không còn ai giữ, nhà cửa cháy dần và đòn của bạn phá nhà mạnh gấp ${vn(RELIEF.rout)} lần.`,
        target: 'assault',
        button: 'Đánh làng',
      },
      {
        title: 'Săn boss · La Hầu',
        text: `Mỗi lượt săn cần trả lời đúng ${HUNT_PASS_CORRECT} câu trắc nghiệm ở Học tập hoặc Trí Chiến. Lượt cộng dồn, chỉ trừ khi trận bắt đầu. Dùng đội hình Đánh làng trên sân trống, thả quân ngoài vùng đỏ hoặc bấm Tự đánh. Vòng ra sau lưng khi La Hầu chém, rời đường bay của lưỡi hái, né sang bên khi ngài lao tới, vào sát chân khi Hắc Nhật xuất hiện. Ở 65% và 30% máu, ngài gọi Toàn Thực: phá khiên hoặc vào vòng sáng. Mỗi Phó tướng bạn mang theo làm máu La Hầu tăng ${pct(BOSS_HP_PER_MATE)}%. Hạ boss trong ${HUNT.timeMs / 60000} phút mới có thưởng. Mỗi trận thắng có ${vn(HUNT.chance * 100)}% cơ hội nhận tướng La Hầu ở cấp ${HEROES.nhatthuc.startLevel}. Khi bạn đã có La Hầu, lần trúng sau đổi thành ${HUNT.duplicateXp.toLocaleString('vi-VN')} XP cho tướng này.`,
        target: 'hunt',
        button: 'Săn boss',
      },
      {
        title: 'Chọn quân đi đánh',
        text: 'Bấm Xếp quân ở trang Đánh làng. Khổng Lồ và Khinh Khí Cầu tìm tháp canh trước. Lính Thuốc Nổ mở tường. Đạo Tặc tìm nơi cất của cải. Tướng ra trận với đúng chỉ số ở bảng Tướng. Công trình có nhiều máu, lính và quái phá nhanh hơn tướng, nên hãy cho tướng hạ quân canh và để lính phá nhà.',
        target: 'assault',
        button: 'Đánh làng',
      },
      {
        title: 'Giữ làng',
        text: `Địch kéo tới làng bạn theo ba đợt, đợt cuối có tướng lĩnh. Bấm Xếp quân để đặt lính và tướng quanh làng. Cờ đánh số chỉ nơi từng đợt sẽ tới. Dẹp xong một đợt trong ${sec(HOLD.swiftMs)} giây thì đợt sau tới sớm hơn. Nhà chính còn đứng tới hết trận là thắng. Tướng gục thì đứng dậy sau ${HOLD.reviveMs / 1000} giây. Thua cũng không mất gì.`,
        target: 'hold',
        button: 'Giữ làng',
      },
      {
        title: 'Thú triều',
        text: `Quái và boss tràn từng đợt vào làng bạn. Cứ ${TIDE.legWaves} đợt có một boss. Đợt sau mạnh hơn đợt trước và không có đợt cuối. Dẹp xong một đợt trong ${sec(TIDE.swiftMs)} giây thì đợt sau tới sớm hơn. Nhà sập thì tới hết trận mới có lại. Nhà chính sập thì trận kết thúc. Quét sạch càng nhiều đợt thì thưởng càng nhiều, bấm Dừng giữa chừng vẫn nhận thưởng. Làng thật không mất gì.`,
        target: 'tide',
        button: 'Thú triều',
      },
      {
        title: 'Chọn đợt mở đầu',
        text: `Khi kỷ lục Thú triều từ ${1 + TIDE.legWaves + TIDE.headStart} đợt trở lên, góc trên trang Thú triều có ô chọn đợt mở đầu, ví dụ đợt ${1 + TIDE.legWaves} hoặc đợt ${1 + TIDE.legWaves * 2}. Vào trận, bạn chọn đủ số Ân Điển của các đợt đã bỏ qua rồi mới đánh. Tài nguyên chỉ tính cho những đợt bạn đánh thật. Kỷ lục và thưởng lần đầu vẫn tính như cũ.`,
        target: 'tide',
        button: 'Thú triều',
      },
      {
        title: 'Boss ở Thú triều',
        text: `Boss đánh cả người lẫn nhà. Vùng đỏ trên đất sắp nổ, vòng xanh lá là chỗ an toàn. Phó tướng tự né. Tướng dẫn đầu không tự né: bấm thẻ tướng để tự điều khiển rồi đi ra. Hạ xong boss thì nhà còn đứng hồi ${Math.round(TIDE.restMend * 100)}% máu và bạn có tối đa ${TIDE.restMs / 1000} giây nghỉ.`,
      },
      {
        title: 'Ân Điển',
        text: `Ở Thú triều, cứ quét sạch ${TIDE.blessEvery} đợt thì trận tạm dừng để bạn chọn 1 trong 3 Ân Điển. Ân Điển có tác dụng tới hết trận và chồng được ${BLESSING_MAX} tầng. Sau ${BLESSING_AUTO_MS / 1000} giây không chọn, game lấy thẻ đầu tiên.`,
      },
      {
        title: 'Đấu người chơi',
        text: `Đánh thẳng vào làng của người khác. Người khác cũng đánh đúng ngôi làng bạn đã xây, với quân bạn đã xếp, kể cả lúc bạn không chơi. Có một sao là thắng, đủ ba sao được nhiều điểm nhất. Mỗi 24 giờ có ${PVP.attacksPerDay} lượt. Bấm Đánh thử để tự đánh làng mình xem còn chỗ nào yếu.`,
        target: 'pvp',
        button: 'Đấu người chơi',
      },
      {
        title: 'Vượt ải',
        text: `${ADVENTURE_MAX_STAGE} ải nối tiếp nhau, thắng ải này mới mở ải sau. Người mới nên đánh chế độ này trước. Quái Chương 5 làm chậm và đóng băng tướng. Xác Ướp và Pharaoh ở Chương 6 gục một lần vẫn đứng dậy, nên đừng dồn hết chiêu vào lần đầu.`,
        target: 'stages',
        button: 'Vượt ải',
      },
      {
        title: 'Sao và rương chương',
        text: `Mỗi ải có ba sao: thắng trận, cả đội còn từ ${STAR_HEALTH_RATE * 100}% máu, thắng trong số giây ghi trên thẻ. Sao đạt ở lần đánh nào cũng được giữ. Đủ ${CHEST_STEPS.join(', ')} sao trong một chương thì mở được một rương.`,
        target: 'stages',
        button: 'Vượt ải',
      },
      {
        title: 'Đánh trên sân trống',
        text: `Vượt ải, Tháp và đánh chiếm ô ở Lãnh thổ diễn ra trên sân làng không có công trình. Bấm Bắt đầu thì hai bên cùng lao vào nhau. Chọn thẻ rồi chạm vùng xanh để đặt lính, chạm người đã đặt để dời hoặc cất đi. Đội hình được nhớ cho trận sau. Lính đã ngã không gọi thêm được giữa trận. Mang càng nhiều Phó tướng thì địch càng đông và chia thành nhiều đợt. Thẻ ải và thẻ tháp ghi sẵn số quái theo đội bạn đang mang. Trước mỗi đợt quân tới tiếp, tướng còn đứng hồi ít nhất ${pct(HORDE.heal)}% máu. Trước đợt có boss thì hồi ít nhất ${pct(FIELD.waveHeal)}%.`,
        target: 'stages',
        button: 'Vượt ải',
      },
      {
        title: 'Thử trận',
        text: `Bạn tự xếp cả phe xanh và phe đỏ bằng tướng và lính mình đang có, tối đa ${SANDBOX.heroes} tướng và ${SANDBOX.space} chỗ quân mỗi phe, rồi bấm Bắt đầu để xem hai bên đánh nhau. Nút Đổi bên cho hai phe đổi đội hình. Hết ${SANDBOX.timeMs / 60_000} phút mà chưa phân thắng bại thì bên còn nhiều máu hơn thắng. Không tốn gì và không có thưởng.`,
        target: 'sandbox',
        button: 'Thử trận',
      },
      {
        title: 'Trí Chiến',
        text: `${WITS_STAGES.length} boss chỉ thua câu trả lời đúng. Đúng thì tướng ra đòn, sai thì boss đánh lại. Đúng liên tiếp và đúng nhanh thì đòn mạnh hơn. Đúng ${WITS.shieldEvery} câu liền có Khiên Tri Thức chặn một lần sai. Mỗi trận được bỏ 2 đáp án sai một lần. Mỗi boss có một tật riêng ghi trên trang. Bạn chọn môn và phạm vi câu hỏi trước khi vào trận.`,
        target: 'wits',
        button: 'Trí Chiến',
      },
      { title: 'Tháp', text: `${TOWER_MAX_FLOOR} tầng khó dần, cứ 5 tầng gặp một boss. Mỗi tầng thưởng một lần. Cứ 10 tầng đổi sang một vùng mới.` },
      {
        title: 'Boss',
        text: `Boss ở Vượt ải, Tháp và Lãnh thổ có ba giai đoạn và bộ chiêu riêng. Vùng đỏ trên đất sắp nổ, vòng xanh lá là chỗ an toàn. Phó tướng tự né. Tướng dẫn đầu không tự né: bấm thẻ tướng để tự điều khiển rồi đi ra. Mang theo Phó tướng thì boss có bầy quái đi cùng, và mỗi Phó tướng làm máu boss tăng ${pct(FIELD.bossPerMate)}%. Mở mục Xem bộ chiêu ở trang ải hoặc trang tháp để biết cách né từng chiêu.`,
      },
      {
        title: 'Thế của boss',
        text: `Boss trong Đấu trường, như ở Phòng thử chiêu, có thanh vàng dưới máu gọi là Thế. Làm choáng boss hoặc Đỡ chuẩn thì Thế tụt. Đỡ chuẩn là bấm Đỡ khi vòng quanh tướng chuyển vàng. Hết Thế, boss đứng im ${String(BOSS_RULES.breakMs / 1000).replace('.', ',')} giây và nhận thêm ${Math.round(BOSS_RULES.breakTaken * 100)}% sát thương. Khi boss còn Thế, đánh dồn quá nhanh sẽ làm thanh chuyển xanh và phần dồn thêm chỉ còn ${Math.round(BOSS_RULES.hide.over * 100)}%. Vì vậy hãy giữ chiêu lớn cho lúc boss vỡ thế. Mỗi Phó tướng bạn mang vào Đấu trường làm máu boss tăng ${pct(BOSS_HP_PER_MATE)}%.`,
      },
      {
        title: 'Lãnh thổ',
        text: `Ô đã chiếm chứa tối đa ${TILE_CAPACITY_HOURS} giờ sản xuất. Giữ thủ phủ thì các ô khác trong vùng tạo thêm ${Math.round(CAPITAL_REGION_BONUS * 100)}%. Khi bạn giữ từ ${RAID_MIN_HELD} ô, địch sẽ phản công. Bạn có ${hours(RAID_WINDOW_MS)} giờ để đánh giữ ô, quá hạn hoặc thua thì mất ô. Trận giữ ô chơi giống Giữ làng.`,
        target: 'map',
        button: 'Lãnh thổ',
      },
      { title: 'Đối luyện', text: 'Cho hai tướng của bạn đấu một đấu một. Không có thưởng.' },
    ],
  },
  {
    id: 'controls',
    label: 'Điều khiển',
    intro: 'Trong trận, tướng tự đánh cho tới khi bạn bấm vào khung tướng để tự điều khiển. Bấm lại khung đó thì tướng tự đánh tiếp. Nút Tự động ở góc phải có hai công tắc Tự chiêu tướng và Tự chiêu Phó tướng. Tắt công tắc nào thì tướng đó chỉ đánh thường.',
    controls: [
      {
        title: 'Trong làng',
        rows: [
          { action: 'Xem bản đồ', desktop: 'Kéo chuột', touch: 'Kéo một ngón' },
          { action: 'Phóng to, thu nhỏ', desktop: 'Con lăn chuột hoặc phím + và −', touch: 'Chụm hai ngón' },
          { action: 'Về Nhà chính', desktop: 'Home', touch: 'Biểu tượng thành' },
          { action: 'Đổi ngày và đêm', desktop: 'Biểu tượng trăng hoặc mặt trời', touch: 'Biểu tượng trăng hoặc mặt trời' },
          { action: 'Dời công trình', desktop: 'Chọn rồi kéo', touch: 'Chọn rồi kéo' },
          { action: 'Mở Xây dựng, Học tập', desktop: 'B, H', touch: 'Nút trên màn hình' },
          { action: 'Mở Viễn chinh, Giếng Ước', desktop: 'V, G', touch: 'Nút trên màn hình' },
          { action: 'Thu tất cả', desktop: 'C', touch: 'Nút Thu tất cả' },
          { action: 'Mở Hướng dẫn', desktop: '?', touch: 'Nút ?' },
          { action: 'Trả lời câu hỏi', desktop: '1 đến 4', touch: 'Chạm đáp án' },
          { action: 'Mở hồ sơ tướng', desktop: 'Bấm vào tướng đang đi dạo', touch: 'Chạm tướng đang đi dạo' },
          { action: 'Đóng bảng, huỷ đặt', desktop: 'Esc', touch: 'Nút X hoặc Huỷ' },
        ],
      },
      {
        title: 'Đánh làng, Giữ làng, Thú triều, Săn boss, Đấu người chơi, Vượt ải, Tháp, Lãnh thổ, Thử trận',
        rows: [
          { action: 'Cầm thẻ lính hoặc tướng', desktop: '1 đến 9', touch: 'Chạm thẻ' },
          { action: 'Thả một người', desktop: 'Bấm mặt sân ngoài vùng đỏ', touch: 'Chạm mặt sân ngoài vùng đỏ' },
          { action: 'Thả nhiều lính liền tay', desktop: 'Giữ chuột trên sân', touch: 'Giữ ngón tay trên sân' },
          { action: 'Cất thẻ đang cầm', desktop: 'Esc', touch: 'Chạm lại thẻ' },
          { action: 'Điều khiển tướng đã ra sân', desktop: 'Bấm thẻ tướng', touch: 'Chạm thẻ tướng' },
          { action: 'Di chuyển, chọn mục tiêu cho tướng', desktop: 'Mũi tên hoặc bấm mặt sân', touch: 'Chạm mặt sân' },
          { action: 'Tung chiêu', desktop: 'Q, W, E', touch: 'Nút chiêu' },
          { action: 'Hóa rồng khi Kael đủ Long Huyết', desktop: 'T hoặc bấm vào Kael', touch: 'Chạm vào Kael' },
          { action: 'Xung phong khi đầy Khí thế (trừ Đấu người chơi)', desktop: 'R', touch: 'Nút Xung phong' },
          { action: 'Dùng trang bị đặc biệt', desktop: 'V', touch: 'Ô trang bị' },
          { action: 'Đổi tướng điều khiển', desktop: 'Tab', touch: 'Chạm thẻ tướng khác' },
          { action: 'Dời người đã xếp trước trận', desktop: 'Bấm người đó rồi bấm chỗ mới', touch: 'Chạm người đó rồi chạm chỗ mới' },
          { action: 'Chọn Ân Điển (Thú triều)', desktop: '1, 2, 3', touch: 'Chạm thẻ' },
          { action: 'Xem tầm bắn của tháp', desktop: 'Bấm vào tháp', touch: 'Chạm vào tháp' },
          { action: 'Xem khắp sân, phóng to', desktop: 'Kéo chuột, con lăn chuột', touch: 'Kéo một ngón, chụm hai ngón' },
        ],
      },
      {
        title: 'Đối luyện, Ải Thu Phục, Phòng thử chiêu',
        rows: [
          { action: 'Tung chiêu', desktop: '1, 2, 3', touch: 'Nút chiêu' },
          { action: 'Hóa rồng khi Kael đủ Long Huyết', desktop: 'T hoặc bấm vào Kael', touch: 'Chạm vào Kael' },
          { action: 'Đỡ đòn, phản công khi vòng chuyển vàng', desktop: 'F', touch: 'Nút Đỡ' },
          { action: 'Tạm dừng trận', desktop: 'P', touch: 'Nút tạm dừng' },
          { action: 'Dùng trang bị đặc biệt', desktop: 'V', touch: 'Ô trang bị bên trái' },
          { action: 'Di chuyển tướng', desktop: 'Mũi tên hoặc W A S D', touch: 'Chạm mặt sân' },
          { action: 'Đổi tướng điều khiển', desktop: 'Tab', touch: 'Chạm khung tướng' },
        ],
      },
      {
        title: 'Trí Chiến',
        rows: [
          { action: 'Chọn đáp án', desktop: '1 đến 4', touch: 'Chạm đáp án' },
          { action: 'Bỏ 2 đáp án sai', desktop: '5', touch: 'Nút trên bảng câu hỏi' },
          { action: 'Sang câu tiếp', desktop: 'Enter hoặc phím cách', touch: 'Nút Câu tiếp' },
        ],
      },
    ],
  },
];
