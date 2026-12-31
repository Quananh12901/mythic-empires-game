import { TIDE } from './tide';

/** Mẹo hiện trên màn chờ vào trận. Mỗi mẹo là một điều dùng được ngay trong trận sắp vào. */
export type TipMode = 'arena' | 'assault' | 'hunt' | 'hold' | 'tide' | 'wits' | 'field';

const COMMON = [
  'Chạm khung tướng để tự điều khiển. Chạm lần nữa thì tướng lại tự đánh.',
  'Trả lời đúng trong Học tập cũng cho tướng trong đội hình XP.',
  'Trận khó quá thì nâng Lò rèn: lính mạnh lên ở mọi chế độ.',
];

export const TIPS: Record<TipMode, readonly string[]> = {
  arena: [
    ...COMMON,
    'Bấm Đỡ ngay khi vòng quanh tướng chuyển vàng để phản đòn.',
    'Hạ quái đánh xa trước, chúng đứng sau và bắn liên tục.',
    'Vùng đỏ trên sàn sắp nổ, vòng xanh lá là chỗ an toàn. Tướng dẫn đầu không tự né: bấm vào khung tướng rồi tự đi ra.',
    'Choáng và Đỡ lúc vòng chuyển vàng làm tụt thanh Thế của boss. Hết Thế thì boss đứng im 3,4 giây.',
    'Thanh Thế chuyển xanh là boss đang cản đòn dồn. Giữ chiêu lớn cho lúc nó vỡ thế.',
    'Bấm Chiêu của boss ở bảng trước trận để xem cách né từng chiêu.',
  ],
  hunt: [
    ...COMMON,
    'Xung Nhật lao về người đứng xa nhất. Tách đội hình để tránh trúng cả hàng.',
    'Áp sát vào tâm xanh khi thấy Hắc Nhật. Dồn chiêu ngay sau sóng thứ ba, khi La Hầu hở giáp.',
  ],
  assault: [
    ...COMMON,
    'Đồng hồ chỉ chạy khi bạn thả người lính đầu tiên. Cứ xem kỹ làng trước đã.',
    'Trước khi thả quân, chạm vào một tháp để xem tầm bắn của nó.',
    'Máy Ném Đá không bắn được kẻ đứng sát chân tháp. Lao thẳng vào nó.',
    'Thả lính đỡ đòn trước để hút đạn, rồi mới thả lính bắn xa ở phía sau.',
    'Lính canh chỉ xông ra khi có người tới gần. Kéo từng tốp ra ngoài mà đánh thì đỡ bị vây.',
    'Tướng lĩnh của làng đứng gần Nhà chính. Để dành chiêu mạnh nhất cho người đó.',
    'Lính Thuốc Nổ chạy thẳng tới tường. Thả vài người cùng một chỗ để mở lối vào.',
    'Hỏa Pháo và Máy Ném Đá không bắn được lính bay.',
    'Phá Nhà chính là chắc một sao, dù phần còn lại của làng vẫn đứng.',
    'Thua trận vẫn giữ được của cải đã cướp.',
  ],
  hold: [
    ...COMMON,
    'Chạm vào một người lính trên sân để nhấc lên, rồi chạm chỗ khác để đặt lại.',
    'Mỗi đợt địch tới từ một hướng. Vòng đỏ trên đất báo chỗ chúng sắp đổ bộ.',
    'Tướng địch chỉ tới ở đợt cuối. Để dành chiêu mạnh nhất cho lúc đó.',
    'Tướng của bạn ngã thì đứng dậy sau 20 giây. Lính ngã thì hết trận mới có lại.',
    'Để lính bắn xa đứng sau tường, lính đỡ đòn đứng trước cổng.',
    'Xây thêm tháp ở phía hay bị đánh. Tháp trong làng thật cũng bắn trong trận này.',
  ],
  tide: [
    ...COMMON,
    `Cứ ${TIDE.legWaves} đợt có một boss. Hạ xong boss, nhà còn đứng hồi ${Math.round(TIDE.restMend * 100)}% máu.`,
    'Nhà đã sập thì tới hết trận mới có lại. Cứu nhà yếu máu trước khi đuổi theo quái.',
    `Quét sạch ${TIDE.blessEvery} đợt thì được chọn một Ân Điển, dùng tới hết trận.`,
    'Con to tìm tháp canh mà đập. Con nhanh chạy thẳng tới kho và mỏ.',
    'Vùng đỏ trên đất sắp nổ. Phó tướng tự né, tướng dẫn đầu thì bạn phải tự điều khiển.',
    'Dừng giữa chừng vẫn nhận thưởng của các đợt đã quét sạch.',
    'Mỗi ngày bầy quái tới từ những hướng khác. Xem cờ đỏ trước khi bắt đầu.',
  ],
  field: [
    ...COMMON,
    'Địch đứng sẵn ở vùng đỏ lúc xếp quân. Nhìn xem con nào to, con nào bắn xa rồi hãy đặt quân.',
    'Đặt lính đỡ đòn ở hàng trước, lính bắn xa và lính hồi máu ở hàng sau.',
    'Quân đứng tản ra hai cánh thì ít người trúng chiêu diện rộng hơn đứng dồn một chỗ.',
    'Đội hình bạn xếp được nhớ lại cho trận sau. Bấm Xếp sẵn để máy xếp giúp.',
    'Mỗi ải Vượt ải có ba sao. Mốc nào đạt rồi thì giữ luôn, không cần đạt cả ba trong một trận.',
    'Vùng đỏ trên đất sắp nổ. Phó tướng tự né, tướng dẫn đầu thì bạn phải tự điều khiển.',
    'Muốn thử một đội hình lạ mà không sợ thua thì vào Thử trận trong bảng Viễn chinh.',
  ],
  wits: [
    'Boss đứng chờ khi có câu hỏi. Đọc kỹ rồi hãy chọn.',
    'Đúng câu thứ ba liên tiếp thì tướng tung tuyệt kỹ.',
    'Đúng bốn câu liền thì có Khiên Tri Thức. Khiên đỡ thay một câu sai.',
    'Câu trả lời sai sẽ được hỏi lại sau vài câu. Đọc lời giải để lần sau đúng.',
    'Trả lời khi thanh vàng còn đầy thì đòn đánh mạnh thêm.',
  ],
};

/** Chọn mẹo khác với mẹo vừa hiện. */
export function pickTip(mode: TipMode, last = '', rand: () => number = Math.random): string {
  const list = TIPS[mode].filter((t) => t !== last);
  return list[Math.floor(rand() * list.length)] ?? TIPS[mode][0];
}
