import { bars, chart, cols, cycle, flow, hub, model, nest, sides, type Curve, type FigureSet } from './types';

const down = (k: string): Curve => ({ k, d: 'down' });
const up = (k: string): Curve => ({ k, d: 'up' });
const vert = (k: string): Curve => ({ k, d: 'vert' });

export const FIGURES: FigureSet = {
  'vm1.1': [
    sides(3, 'Chi phí cơ hội của một buổi xem phim', ['Bạn trả', 'coins|Vé 100 nghìn|'], '+', ['Bạn bỏ lỡ', 'worker|Tiền làm thêm 300 nghìn|'], 'Chi phí cơ hội là tổng cả hai: 400 nghìn đồng.'),
    cols(1, 'Bốn nguyên lý khi ra quyết định', ['scales|Đánh đổi|', 'hourglass|Chi phí cơ hội|', 'ladder|Nghĩ tại điểm cận biên|', 'coins|Phản ứng với động cơ khuyến khích|']),
  ],
  'vm1.2': [
    flow(2, 'Bàn tay vô hình làm việc qua giá cả', ['basket|Nhiều người muốn mua|', 'chartup|Giá tăng|', 'factory|Doanh nghiệp làm thêm|', 'shop|Hàng nhiều hơn|']),
    cols(3, 'Khi nào cần chính phủ', ['key|Bảo vệ quyền sở hữu|', 'cloud|Sửa thất bại thị trường|Ngoại tác, quyền lực thị trường', 'people|Thúc đẩy bình đẳng|']),
  ],
  'vm1.3': [
    flow(1, 'Vì sao mức sống khác nhau', ['school|Giáo dục, máy móc, công nghệ|', 'worker|Năng suất cao hơn|', 'house|Mức sống cao hơn|']),
    sides(2, 'In quá nhiều tiền', ['Tiền', 'banknote|Tăng nhanh|'], 'mà', ['Hàng hóa', 'basket|Không tăng kịp|'], 'Nhiều tiền hơn đuổi theo cùng một lượng hàng, nên giá tăng.'),
  ],
  'vm1.4': [
    cycle(5, 'Sơ đồ chu chuyển', ['house|Hộ gia đình|Mua hàng, bán sức lao động', 'worker|Thị trường yếu tố sản xuất|Lao động, đất, vốn', 'factory|Doanh nghiệp|Thuê yếu tố, bán hàng', 'shop|Thị trường hàng hóa và dịch vụ|'], 'Hiện vật chạy một chiều, tiền chạy chiều ngược lại.'),
  ],
  'vm1.5': [
    cols(2, 'Ba loại điểm so với đường PPF', ['factory|Trên đường|Hiệu quả', 'hourglass|Bên trong|Khả thi nhưng lãng phí nguồn lực', 'lock|Bên ngoài|Không khả thi']),
    sides(6, 'Hai cách nhìn nền kinh tế', ['Vi mô', 'tree|Từng cái cây|Từng thị trường'], 'và', ['Vĩ mô', 'mountain|Cả khu rừng|Toàn nền kinh tế']),
  ],
  'vm1.6': [
    sides(1, 'Hai loại phát biểu', ['Thực chứng', 'magnifier|Thế giới đang thế nào|Kiểm chứng được bằng dữ liệu'], 'khác', ['Chuẩn tắc', 'heart|Thế giới nên thế nào|Cần cả giá trị lẫn dữ kiện']),
  ],
  'vm2.1': [
    flow(2, 'Chỉ hàng cuối cùng được tính vào GDP', ['tree|Gỗ, 30 triệu|Hàng trung gian: không tính', 'tools|Xưởng mộc|Làm bàn ghế', 'house|Bàn ghế, 80 triệu|Hàng cuối cùng: tính 80 triệu'], 'Giá gỗ đã nằm trong giá bàn ghế, cộng nữa là tính trùng.'),
    sides(1, 'Mỗi giao dịch có hai phía', ['Người mua', 'wallet|Chi tiêu|'], '=', ['Người bán', 'coins|Thu nhập|']),
  ],
  'vm2.2': [
    hub(1, 'Y = C + I + G + NX', 'chartup|GDP (Y)', ['basket|C|Tiêu dùng', 'factory|I|Đầu tư, gồm nhà mới và tồn kho', 'parliament|G|Mua sắm của chính phủ', 'ship|NX|Xuất khẩu trừ nhập khẩu']),
  ],
  'vm2.3': [
    sides(1, 'Cùng một lượng hàng, hai cách nhân giá', ['GDP danh nghĩa', 'basket|Lượng năm nay × giá năm nay|'], 'và', ['GDP thực', 'basket|Lượng năm nay × giá năm cơ sở|'], 'Chỉ số giảm phát = GDP danh nghĩa ÷ GDP thực × 100.'),
    cols(5, 'GDP bỏ sót điều gì', ['sun|Nghỉ ngơi|', 'house|Việc nhà|', 'tree|Môi trường|', 'scales|Phân phối thu nhập|']),
  ],
  'vm2.4': [
    flow(1, 'Năm bước tính CPI', ['basket|Cố định giỏ hàng|', 'magnifier|Tìm giá|', 'coins|Tính chi phí giỏ hàng|', 'document|Chọn năm gốc, tính chỉ số|', 'chartup|Tính lạm phát|']),
    sides(4, 'Hai thước đo giá', ['CPI', 'basket|Hàng người tiêu dùng mua|Kể cả nhập khẩu. Giỏ cố định'], 'khác', ['Chỉ số giảm phát GDP', 'factory|Hàng sản xuất trong nước|Giỏ thay đổi theo năm']),
  ],
  'vm2.5': [
    bars(3, 'Lãi suất thực xấp xỉ lãi suất danh nghĩa trừ lạm phát', '%', [['Danh nghĩa', 8], ['Lạm phát', 5], ['Thực', 3]], 'Ví dụ: gửi tiền lãi 8%, giá cả tăng 5%, sức mua của bạn chỉ tăng khoảng 3%.'),
  ],
  'vm3.1': [
    bars(2, 'Quy tắc 70: mất bao nhiêu năm để gấp đôi', 'năm', [['Tăng 1%', 70], ['Tăng 2%', 35], ['Tăng 5%', 14], ['Tăng 7%', 10]]),
  ],
  'vm3.2': [
    hub(5, 'Bốn yếu tố quyết định năng suất', 'worker|Năng suất', ['factory|Vốn vật chất|', 'school|Vốn nhân lực|', 'mountain|Tài nguyên thiên nhiên|', 'bulb|Tri thức công nghệ|']),
  ],
  'vm3.3': [
    bars(2, 'Lợi suất giảm dần: thêm một máy thì sản lượng tăng thêm bao nhiêu', 'sản phẩm', [['Máy thứ 1', 10], ['Máy thứ 2', 7], ['Máy thứ 3', 4], ['Máy thứ 4', 2]], 'Số minh họa. Nước nghèo còn ít máy nên mỗi máy thêm vào có tác dụng lớn: đó là hiệu ứng đuổi kịp.'),
    flow(1, 'Muốn có thêm vốn', ['wallet|Bớt tiêu dùng hôm nay|', 'safe|Tiết kiệm|', 'factory|Đầu tư|', 'chartup|Sản lượng ngày mai cao hơn|']),
  ],
  'vm3.4': [
    hub(1, 'Chính sách giúp tăng trưởng', 'chartup|Tăng trưởng', ['school|Giáo dục|', 'heart|Sức khỏe|', 'key|Quyền sở hữu, ổn định chính trị|', 'ship|Thương mại tự do|', 'atom|Nghiên cứu và phát triển|']),
  ],
  'vm4.1': [
    cols(2, 'Ba chức năng của tiền', ['handshake|Phương tiện trao đổi|', 'scales|Đơn vị tính toán|', 'safe|Cất giữ giá trị|']),
    nest(4, 'M1 nằm trong M2', ['safe|M2|Thêm tiết kiệm, tiền gửi có kỳ hạn nhỏ, quỹ thị trường tiền tệ', 'wallet|M1|Tiền mặt và tiền gửi không kỳ hạn']),
  ],
  'vm4.2': [
    model(3, 'Một khoản tiền gửi sinh ra bao nhiêu tiền?', 'moneyMaking', 'Kéo tỷ lệ dự trữ: càng giữ lại nhiều, số nhân càng nhỏ.'),
  ],
  'vm4.3': [
    cols(2, 'Bốn công cụ', ['document|Thị trường mở|Mua trái phiếu: cung tiền tăng', 'handshake|Cho ngân hàng vay|Tăng lãi suất chiết khấu: cung tiền giảm', 'safe|Dự trữ bắt buộc|Tăng: cung tiền giảm', 'coins|Trả lãi cho dự trữ|Tăng: cung tiền giảm']),
  ],
  'vm5.1': [
    { t: 'adas', at: 5, title: 'Cân bằng AD–AS', note: 'SRAS là đường tổng cung ngắn hạn, LRAS là đường tổng cung dài hạn. Bài 5.3 giải thích vì sao hai đường khác nhau.' },
    cols(1, 'Ba sự thật về biến động kinh tế', ['cloud|Bất thường, khó dự báo|', 'chain|Các đại lượng biến động cùng nhau|Đầu tư dao động mạnh nhất', 'chartdown|Sản lượng giảm|Thất nghiệp tăng']),
  ],
  'vm5.2': [
    chart(3, 'Kéo đường tổng cầu', 'GDP thực', 'Mức giá', [down('AD'), up('SRAS')], ['AD', 'SRAS'], [{ k: 'AD', name: 'Tổng cầu', less: 'AD dịch trái: người dân, doanh nghiệp hoặc chính phủ chi tiêu ít đi. Sản lượng và mức giá cùng giảm.', more: 'AD dịch phải: C, I, G hoặc NX tăng ở mọi mức giá. Sản lượng và mức giá cùng tăng.' }]),
    cols(1, 'Mức giá giảm thì lượng tổng cầu tăng, vì ba hiệu ứng', ['wallet|Của cải|Tiêu dùng tăng', 'factory|Lãi suất|Đầu tư tăng', 'ship|Tỷ giá|Xuất khẩu ròng tăng']),
  ],
  'vm5.3': [
    cols(2, 'Vì sao giá thấp hơn kỳ vọng thì sản lượng giảm', ['document|Tiền lương kết dính|Lương chưa giảm theo giá, doanh nghiệp thuê ít người hơn', 'shop|Giá cả kết dính|Hàng chưa kịp hạ giá, bán được ít hơn', 'magnifier|Nhận thức sai lầm|Tưởng chỉ hàng của mình rớt giá nên làm ít lại']),
    chart(2, 'Kéo đường tổng cung ngắn hạn', 'GDP thực', 'Mức giá', [down('AD'), up('SRAS'), vert('LRAS')], ['AD', 'SRAS'], [{ k: 'SRAS', name: 'Tổng cung ngắn hạn', less: 'SRAS dịch trái, ví dụ khi mức giá kỳ vọng tăng. Sản lượng xuống dưới mức tự nhiên.', more: 'SRAS dịch phải, ví dụ khi mức giá kỳ vọng giảm. Sản lượng tăng, mức giá giảm.' }], 'LRAS đứng yên tại sản lượng tự nhiên: mức giá không làm nó dịch chuyển.'),
  ],
  'vm5.4': [
    { t: 'adas', at: 1, title: 'Từ cú sốc tới dài hạn', full: true, note: 'Đồ thị giả sử cú sốc cung chỉ là tạm thời nên LRAS đứng yên.' },
  ],
  'vm6.1': [
    chart(3, 'Thị trường tiền tệ', 'Lượng tiền', 'Lãi suất', [down('Cầu tiền'), vert('Cung tiền')], ['Cầu tiền', 'Cung tiền'], [
      { k: 'Cung tiền', name: 'Cung tiền', less: 'Cung tiền giảm: lãi suất tăng, đầu tư giảm, AD dịch trái.', more: 'Cung tiền tăng: lãi suất giảm, đầu tư tăng, AD dịch phải.' },
      { k: 'Cầu tiền', name: 'Cầu tiền', less: 'Cầu tiền giảm: lãi suất giảm.', more: 'Cầu tiền tăng, ví dụ khi mức giá tăng: lãi suất tăng.' },
    ]),
  ],
  'vm6.2': [
    flow(2, 'Hiệu ứng số nhân: chi tiêu của người này là thu nhập của người kia', ['parliament|Chính phủ chi 100|', 'worker|Công nhân tiêu 75|', 'shop|Chủ tiệm tiêu 56|', 'house|Người kế tiếp tiêu 42|'], 'Ví dụ với MPC = 0,75. Cộng hết các vòng được 100 ÷ (1 − 0,75) = 400.'),
    flow(3, 'Hiệu ứng lấn át', ['parliament|Chi tiêu chính phủ tăng|', 'wallet|Thu nhập, cầu tiền tăng|', 'chartup|Lãi suất tăng|', 'factory|Đầu tư tư nhân giảm|']),
  ],
  'vm6.3': [
    sides(1, 'Có nên chủ động ổn định nền kinh tế?', ['Nên', 'ship|Đi ngược gió|Kích thích khi suy thoái, hãm lại khi quá nóng'], 'hay', ['Không nên', 'hourglass|Độ trễ|Chính sách có thể tới sai thời điểm']),
    cols(3, 'Nhân tố ổn định tự động', ['document|Thuế thu nhập|Thu nhập giảm thì thuế tự giảm', 'umbrella|Trợ cấp thất nghiệp|Tự tăng khi nhiều người mất việc']),
  ],
  'vm7.1': [
    bars(2, 'Dân số trưởng thành 100 triệu người', 'triệu', [['Có việc', 57], ['Thất nghiệp', 3], ['Ngoài lực lượng lao động', 40]], 'Lực lượng lao động là 57 + 3 = 60. Tỷ lệ thất nghiệp là 3 ÷ 60 = 5%.'),
  ],
  'vm7.2': [
    sides(1, 'Hai loại thất nghiệp', ['Tạm thời', 'magnifier|Cần thời gian tìm việc phù hợp|'], 'và', ['Cơ cấu', 'scales|Lương cao hơn mức cân bằng|Việc ít hơn người muốn làm']),
    cols(2, 'Điều gì giữ lương trên mức cân bằng', ['gavel|Luật lương tối thiểu|', 'people|Công đoàn|', 'worker|Lương hiệu quả|']),
  ],
  'vm7.3': [
    sides(3, 'Phương trình số lượng M × V = P × Y', ['Phía tiền', 'banknote|M|Lượng tiền', 'clock|V|Tốc độ lưu thông'], '=', ['Phía hàng', 'coins|P|Mức giá', 'basket|Y|Sản lượng thực']),
  ],
  'vm7.4': [
    hub(1, 'Lạm phát gây tốn kém ở đâu', 'banknote|Lạm phát', ['bank|Mòn giày|Đi ngân hàng nhiều hơn', 'document|Thực đơn|In lại bảng giá', 'scales|Giá tương đối biến động|', 'coins|Méo mó do thuế|', 'cloud|Nhầm lẫn, bất tiện|']),
  ],
  'vm7.5': [
    chart(1, 'Đường Phillips', 'Tỷ lệ thất nghiệp', 'Lạm phát', [down('Ngắn hạn'), vert('Dài hạn')], ['Ngắn hạn', 'Dài hạn'], [{ k: 'Ngắn hạn', name: 'Lạm phát kỳ vọng', less: 'Lạm phát kỳ vọng giảm: đường ngắn hạn dịch xuống, lạm phát dài hạn thấp hơn.', more: 'Lạm phát kỳ vọng tăng: đường ngắn hạn dịch lên. Thất nghiệp dài hạn vẫn ở mức tự nhiên, chỉ lạm phát cao hơn.' }]),
  ],
  'vm7.6': [
    flow(2, 'Cái giá của việc giảm lạm phát', ['centralbank|Tiền tăng chậm lại|', 'chartdown|Tổng cầu yếu đi|', 'people|Thất nghiệp tạm tăng|', 'coins|Lạm phát giảm|'], 'Theo kỳ vọng hợp lý, nếu mọi người tin cam kết của ngân hàng trung ương thì cái giá này nhỏ hơn.'),
  ],
  'vm8.1': [
    sides(3, 'Hai dòng chảy luôn bằng nhau', ['Dòng vốn ra ròng NCO', 'document|Tài sản nước ngoài mua vào|Trừ tài sản trong nước bán cho người nước ngoài'], '=', ['Xuất khẩu ròng NX', 'ship|Xuất khẩu|Trừ nhập khẩu']),
  ],
  'vm8.2': [
    sides(1, 'Hai loại tỷ giá', ['Danh nghĩa', 'banknote|Đổi tiền lấy tiền|'], 'khác', ['Thực', 'basket|Đổi hàng lấy hàng|(e × P) ÷ P*']),
    flow(3, 'Ngang giá sức mua', ['chartup|Giá trong nước tăng nhanh hơn|', 'banknote|Mỗi đồng mua được ít hàng hơn|', 'globe|Nội tệ mất giá|']),
  ],
  'vm8.3': [
    chart(1, 'Thị trường vốn vay', 'Lượng vốn vay', 'Lãi suất thực', [down('Cầu'), up('Cung')], ['Cầu', 'Cung'], [
      { k: 'Cung', name: 'Tiết kiệm quốc gia', less: 'Tiết kiệm giảm: lãi suất thực tăng, dòng vốn ra ròng giảm.', more: 'Tiết kiệm tăng: lãi suất thực giảm, dòng vốn ra ròng tăng.' },
      { k: 'Cầu', name: 'Đầu tư và dòng vốn ra ròng', less: 'Cầu vốn vay giảm: lãi suất thực giảm.', more: 'Cầu vốn vay tăng: lãi suất thực tăng.' },
    ]),
  ],
  'vm8.4': [
    flow(1, 'Thâm hụt ngân sách kéo theo thâm hụt thương mại', ['parliament|Thâm hụt ngân sách|Tiết kiệm quốc gia giảm', 'chartup|Lãi suất thực tăng|', 'document|NCO giảm|', 'banknote|Nội tệ lên giá|', 'ship|NX giảm|']),
  ],
};
