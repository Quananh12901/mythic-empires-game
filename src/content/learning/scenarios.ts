/** Các con số là giả định để so sánh hai quyết định trong cùng một hoàn cảnh. */
interface Branch {
  action: string;
  result: string;
  why: string;
  /** Số kiện hàng đi tới từng nơi trong cảnh làng hoặc nhiệt độ cuối của thí nghiệm. */
  state: [number, number] | number;
}
interface Situation {
  at: number;
  title: string;
  prompt: string;
  routes?: { sites: [string, string, string]; labels: [string, string, string]; cargo: 'wood' | 'stone' | 'gold' };
  choices: [Branch, Branch];
}

export const SCENARIOS: Record<string, Situation> = {
  'th1.1': {
    at: 4, title: 'Một ấm nước, hai cách đặt câu hỏi',
    prompt: 'Bạn muốn giải thích vì sao nước thành hơi. Ở áp suất khí quyển tiêu chuẩn, bạn sẽ quan sát điều gì?',
    choices: [
      { action: 'Đo ở 80 °C', state: 80, result: 'Ở 80 °C, nước vẫn ở thể lỏng và có bay hơi trên mặt.',
        why: 'Đây là một quan sát cụ thể của vật lý. Một phép đo riêng lẻ chưa mô tả được quá trình đổi trạng thái.' },
      { action: 'Theo dõi tới lúc sôi', state: 100, result: 'Khi nước sôi, bọt hơi hình thành trong lòng nước và nổi lên.',
        why: 'Từ nhiều quan sát, triết học đặt câu hỏi rộng hơn về quan hệ giữa sự tích lũy về lượng và sự chuyển biến về chất.' },
    ],
  },
  'th1.4': {
    at: 1, title: 'Xưởng vắng khách hay thiếu gỗ?',
    prompt: 'Xưởng có sáu đơn hàng nhưng chỉ giao hai. Mỗi đơn cần một kiện gỗ. Hôm nay, đường qua kho chỉ chuyển được hai kiện.',
    routes: { sites: ['sawmill', 'forge', 'house'], labels: ['Bãi gỗ', 'Xưởng', 'Khách hàng'], cargo: 'wood' },
    choices: [
      { action: 'Thêm thợ ở xưởng', state: [2, 2], result: 'Hai kiện đến xưởng. Thợ mới vẫn phải chờ, chỉ giao được hai đơn.',
        why: 'Chỉ xét riêng số thợ đã bỏ qua mối liên hệ với khâu vận chuyển. Cách nhìn tách biệt có giới hạn ở đây.' },
      { action: 'Mở thêm đường chở gỗ', state: [6, 6], result: 'Đường mới chuyển thêm bốn kiện. Xưởng đủ sức giao cả sáu đơn.',
        why: 'Xét xưởng trong quan hệ với nguồn gỗ và đường vận chuyển minh họa cách nhìn biện chứng. Nếu thiếu thợ, kết quả có thể khác.' },
    ],
  },
  'th2.7': {
    at: 3, title: 'Dừng ở đâu khi đun nước?',
    prompt: 'Bạn đang đun nước tinh khiết ở áp suất khí quyển tiêu chuẩn. Chọn lúc ngắt nhiệt hoặc tiếp tục cấp nhiệt khi nước bắt đầu sôi.',
    choices: [
      { action: 'Ngắt nhiệt ở 95 °C', state: 95, result: 'Nước nóng lên nhưng chưa sôi. Một ít hơi thoát qua bề mặt.',
        why: 'Nhiệt độ thay đổi trong giới hạn của độ. Nước trong bình vẫn chủ yếu ở thể lỏng.' },
      { action: 'Duy trì sôi ở 100 °C', state: 100, result: 'Nhiệt độ giữ ở 100 °C trong lúc nước sôi, lượng nước lỏng giảm.',
        why: 'Đến điểm nút, năng lượng tiếp tục cấp giúp chuyển từ lỏng sang hơi. Đó là bước nhảy về chất. Điểm sôi phụ thuộc áp suất.' },
    ],
  },
  'th2.9': {
    at: 3, title: 'Có nên lát cả con đường?',
    prompt: 'Thợ đề xuất loại đá mới để lát đường tới trường. Giả sử lô đá này dễ nứt dưới tải nặng. Bạn có sáu kiện đá và một xe chở hàng để thử.',
    routes: { sites: ['quarry', 'scaffold', 'academy'], labels: ['Mỏ đá', 'Đường thử', 'Trường học'], cargo: 'stone' },
    choices: [
      { action: 'Lát cả đường ngay', state: [6, 0], result: 'Đã dùng sáu kiện. Xe đi qua làm nứt đường, phải dừng vận chuyển.',
        why: 'Việc sử dụng thực tế bác bỏ dự đoán ban đầu về độ bền, sau khi đã tốn cả lô đá.' },
      { action: 'Thử một đoạn trước', state: [1, 0], result: 'Một đoạn bị nứt khi thử tải. Còn năm kiện để đổi vật liệu.',
        why: 'Thực tiễn kiểm nghiệm nhận định về vật liệu. Thử tải sớm giúp sửa kế hoạch, nhưng một lần thử chưa đủ cho mọi loại đường.' },
    ],
  },
  'th3.1': {
    at: 3, title: 'Máy mới, ca làm cũ',
    prompt: 'Xưởng có máy mới làm được sáu bộ dụng cụ mỗi ngày. Kho có sáu kiện gỗ nhưng theo lịch cũ chỉ phát hai kiện mỗi ca. Một kiện làm được một bộ.',
    routes: { sites: ['sawmill', 'forge', 'townhall'], labels: ['Kho gỗ', 'Xưởng máy', 'Làng'], cargo: 'wood' },
    choices: [
      { action: 'Giữ một ca cấp gỗ', state: [2, 2], result: 'Kho còn bốn kiện. Máy làm xong hai bộ rồi nằm chờ.',
        why: 'Công cụ mới thuộc lực lượng sản xuất. Cách tổ chức và quản lý cũ đang hạn chế việc sử dụng công cụ ấy.' },
      { action: 'Chia thành ba ca cấp gỗ', state: [6, 6], result: 'Kho cấp hết sáu kiện. Xưởng giao sáu bộ trong ngày.',
        why: 'Điều chỉnh cách phối hợp giúp tận dụng công suất trong điều kiện này. Hiệu quả còn phụ thuộc vào nhân lực và nhu cầu.' },
    ],
  },
};
