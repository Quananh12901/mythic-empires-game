import { bars, chart, cols, cycle, flow, hub, model, nest, sides, stack, time, type FigureSet } from './types';

export const FIGURES: FigureSet = {
  '1.1': [
    cols(2, 'Ba thứ khác nhau', ['worker|Thu nhập|Dòng chảy theo thời gian: lương mỗi tháng', 'house|Của cải|Mọi thứ đang có ở một thời điểm', 'wallet|Tiền|Phần của cải trả được ngay']),
    sides(3, 'Giá trị tài sản thuần', ['Tổng tài sản', 'house|Nhà, xe, tiết kiệm, tiền mặt|'], '−', ['Nợ phải trả', 'card|Vay ngân hàng, nợ thẻ|']),
  ],
  '1.2': [
    cols(1, 'Ba chức năng của tiền', ['handshake|Trao đổi|Trả tiền mua một tô phở', 'scales|Đo giá trị|Bảng giá trong siêu thị', 'safe|Lưu giữ giá trị|Để dành cho năm sau']),
  ],
  '1.3.1': [
    cols(2, 'Hai nhóm hóa tệ', ['basket|Phi kim loại|Muối, trà, súc vật, vỏ sò', 'goldbar|Kim loại|Vàng, bạc']),
    cols(3, 'Sáu đặc điểm của món hàng làm tiền tốt', ['goldbar|Có giá trị nội tại|', 'coins|Dễ chuẩn hóa|', 'people|Được chấp nhận|', 'tools|Dễ chia nhỏ|', 'ship|Dễ vận chuyển|', 'shield|Ổn định giá trị|']),
  ],
  '1.3.2': [
    flow(2, 'Từ vàng tới tiền pháp định', ['goldbar|Vàng|Giá trị nằm trong kim loại', 'scroll|Tiền giấy khả hoán|Đổi được ra vàng', 'banknote|Tiền pháp định|Giá trị đến từ lòng tin vào chính phủ']),
  ],
  '1.3.3': [
    flow(2, 'Một tờ séc đi qua ba bước', ['cheque|Điền và ký séc|Người ký phát', 'bank|Xuất trình séc|Thường trong 30 ngày', 'coins|Kiểm tra và thanh toán|Ngân hàng trả người thụ hưởng']),
  ],
  '1.3.4': [
    cols(2, 'Các hình thức thanh toán điện tử', ['card|Thẻ|', 'wallet|Ví điện tử|', 'phone|Mobile banking|']),
    sides(3, 'Được gì, lo gì', ['Ưu điểm', 'clock|Nhanh, tiện, rẻ|', 'document|Lưu lịch sử giao dịch|'], 'và', ['Nhược điểm', 'lock|An ninh mạng, riêng tư|', 'cloud|Lỗi hệ thống|']),
  ],
  '1.3.6a': [
    sides(3, 'Hai loại CBDC', ['Bán lẻ', 'people|Cá nhân và doanh nghiệp|'], 'và', ['Bán buôn', 'bank|Các tổ chức tài chính|']),
  ],
  '1.3.6b': [
    flow(1, 'e-CNY vận hành hai tầng', ['centralbank|Ngân hàng trung ương|Phát hành', 'bank|Ngân hàng, công ty công nghệ|Phân phối', 'phone|Người dùng|Trả tiền bằng điện thoại']),
    cols(2, 'Ba thách thức', ['lock|Quyền riêng tư|', 'bank|Ngân hàng thương mại yếu đi|', 'shield|An ninh mạng|']),
  ],
  '1.4': [
    nest(6, 'Các khối tiền bao lấy nhau', ['document|M4|M3 + S: giấy tờ có giá', 'house|M3|M2 + K: tiền gửi ngoài ngân hàng', 'safe|M2|M1 + T + MMF', 'wallet|M1|C + D: tiền mặt, tiền gửi không kỳ hạn'], 'Vòng ngoài rộng hơn, phần cộng thêm khó dùng ngay hơn. MB = C + R không nằm trọn trong M1, vì dự trữ R không thuộc M1.'),
  ],
  '2.1a': [
    hub(3, 'Ai có mặt trên thị trường tiền tệ', 'handshake|Vốn dưới một năm', ['parliament|Kho bạc|Người vay lớn nhất', 'centralbank|Ngân hàng trung ương|Ảnh hưởng nhất', 'bank|Ngân hàng thương mại|', 'factory|Doanh nghiệp|', 'umbrella|Tổ chức tài chính khác|', 'people|Cá nhân|']),
  ],
  '2.1b': [
    bars(1, 'Tín phiếu kho bạc bán chiết khấu', 'USD', [['Giá mua', 998], ['Nhận khi đến hạn', 1000]], 'Không trả lãi trực tiếp. Lợi tức là khoản chênh 2 USD.'),
    flow(2, 'Repo: vay ngắn hạn có thế chấp', ['document|Bán chứng khoán|Nhận tiền hôm nay', 'clock|Chờ một thời gian ngắn|', 'coins|Mua lại chứng khoán|Trả giá cao hơn một chút']),
  ],
  '2.1c': [
    cols(4, 'Ba công cụ, ba người đứng sau', ['bank|Chứng chỉ tiền gửi|Ngân hàng phát hành, bán lại được', 'factory|Thương phiếu|Doanh nghiệp lớn hứa trả, không bảo đảm', 'ship|Chấp phiếu ngân hàng|Ngân hàng đóng dấu, gắn với xuất nhập khẩu']),
  ],
  '2.2a': [
    sides(2, 'Hai thị trường', ['Thị trường tiền tệ', 'clock|Dưới một năm|Rủi ro và lãi suất thấp'], 'khác', ['Thị trường vốn', 'hourglass|Từ một năm, hoặc không đáo hạn|Lãi suất thường cao hơn']),
  ],
  '2.2b': [
    sides(4, 'Giá và lợi suất như hai đầu bập bênh', ['Lợi suất thị trường', 'chartup|Tăng|'], 'thì', ['Giá trái phiếu', 'chartdown|Giảm|']),
    flow(1, 'Một trái phiếu trả tiền thế nào', ['document|Mua trái phiếu|', 'coins|Nhận lãi coupon|Đều đặn mỗi kỳ', 'safe|Nhận lại mệnh giá|Khi đến hạn']),
  ],
  '2.2c': [
    stack(1, 'Ai được trả trước khi công ty thanh lý', ['document|Trái chủ|Nhận trước', 'scroll|Cổ đông ưu đãi|', 'people|Cổ đông phổ thông|Nhận phần còn lại']),
  ],
  '2.3a': [
    cols(2, 'Bốn mục đích', ['banknote|Đổi tiền|', 'scales|Xác định tỷ giá|', 'umbrella|Phòng ngừa rủi ro|', 'chartup|Chênh lệch giá, đầu cơ|']),
  ],
  '2.3b': [
    cols(6, 'Năm hợp đồng ngoại hối', ['handshake|Giao ngay|Trong hai ngày làm việc', 'clock|Kỳ hạn|Chốt giá hôm nay, đổi sau', 'document|Tương lai|Trên sàn, có ký quỹ', 'key|Quyền chọn|Có quyền, không bắt buộc', 'chain|Hoán đổi|Một mua, một bán']),
  ],
  '2.3c': [
    chart(3, 'Tỷ giá do cung và cầu quyết định', 'Lượng ngoại tệ', 'Tỷ giá', [{ k: 'Cầu', d: 'down' }, { k: 'Cung', d: 'up' }], ['Cầu', 'Cung'], [
      { k: 'Cầu', name: 'Cầu ngoại tệ', less: 'Ít người cần ngoại tệ hơn: ngoại tệ rẻ đi, nội tệ tăng giá.', more: 'Nhiều người cần ngoại tệ hơn: ngoại tệ đắt lên, nội tệ giảm giá.' },
      { k: 'Cung', name: 'Cung ngoại tệ', less: 'Ít ngoại tệ chảy vào: ngoại tệ đắt lên, nội tệ giảm giá.', more: 'Nhiều ngoại tệ chảy vào, ví dụ khi lãi suất trong nước tăng: nội tệ tăng giá.' },
    ]),
  ],
  '3.1': [
    flow(3, 'Ngân hàng kiếm tiền từ chênh lệch lãi suất', ['people|Người gửi tiền|Nhận lãi thấp hơn', 'bank|Ngân hàng|Giữ phần chênh lệch', 'factory|Người vay|Trả lãi cao hơn']),
  ],
  '3.2': [
    cols(5, 'Bốn loại hình ngân hàng', ['bank|Thương mại|Mạng lưới chi nhánh, đủ mọi dịch vụ', 'chartup|Đầu tư|Tập đoàn lớn, IPO, M&A', 'shop|Chuyên doanh|Doanh nghiệp vừa và nhỏ, cá nhân giàu có', 'globe|Đa năng|Thương mại cộng đầu tư']),
  ],
  '3.3.1': [
    model(4, 'Ngân hàng tạo ra tiền', 'moneyMaking', 'Tỷ lệ dự trữ bắt buộc càng thấp, hệ thống ngân hàng tạo ra càng nhiều tiền.'),
    flow(1, 'Trung gian tín dụng', ['wallet|Người thừa vốn|', 'bank|Ngân hàng|', 'factory|Người cần vốn|']),
  ],
  '3.3.2': [
    hub(1, 'Bốn vai trò của ngân hàng thương mại', 'bank|Ngân hàng', ['coins|Huy động, phân bổ vốn|', 'people|Hòa nhập tài chính|', 'shop|Hỗ trợ doanh nghiệp|', 'chartup|Ổn định, tăng trưởng kinh tế|']),
  ],
  '3.4.1a': [
    cols(1, 'Ba nhóm hoạt động truyền thống', ['safe|Huy động vốn|Tiền gửi, giấy tờ có giá', 'handshake|Cấp tín dụng|Cho vay, chiết khấu, bảo lãnh', 'card|Dịch vụ thanh toán|Ủy nhiệm chi, nhờ thu, L/C']),
  ],
  '3.4.1b': [
    flow(4, 'Chiết khấu hối phiếu', ['ship|Giao hàng|Có hối phiếu, chưa có tiền', 'bank|Bán hối phiếu cho ngân hàng|Giá thấp hơn mệnh giá', 'coins|Nhận tiền ngay|']),
    cycle(1, 'Tài trợ dự án: dự án tự trả nợ', ['bank|Ngân hàng cho vay|', 'factory|Dự án hoạt động|', 'coins|Dòng tiền của dự án|Trả nợ']),
  ],
  '3.4.1c': [
    flow(1, 'Bao thanh toán', ['shop|Bán chịu|Có khoản phải thu', 'document|Chuyển khoản phải thu|Cho ngân hàng', 'coins|Có tiền sớm|']),
    flow(3, 'Bảo lãnh ngân hàng', ['worker|Khách hàng|Có nghĩa vụ phải làm', 'bank|Ngân hàng|Cam kết bằng văn bản', 'shield|Bên nhận bảo lãnh|Được bảo vệ quyền lợi']),
  ],
  '3.4.2': [
    cols(1, 'Ba khái niệm dễ lẫn', ['phone|E-banking|Đưa một số nghiệp vụ lên mạng', 'gear|Digital banking|Số hóa toàn bộ quy trình', 'cloud|Ngân hàng số|Không có chi nhánh vật lý']),
  ],
  '3.5.1': [
    cols(2, 'Bốn rủi ro tài chính', ['chartdown|Thị trường|Giá cả, tỷ giá, lãi suất biến động', 'handshake|Tín dụng|Khách không trả nợ', 'gear|Hoạt động|Lỗi hệ thống, gian lận', 'drop|Thanh khoản|Không đủ tiền để chi trả']),
  ],
  '3.5.2': [
    cols(5, 'Bốn rủi ro phi tài chính', ['gavel|Tuân thủ|Làm trái luật, quy định', 'map|Chiến lược|Đi sai hướng, chậm đổi mới', 'people|Danh tiếng|Mất niềm tin', 'document|Mô hình|Tính toán sai']),
    flow(3, 'Tin đồn có thể làm ngân hàng cạn tiền', ['cloud|Tin tiêu cực|', 'people|Mất niềm tin|', 'coins|Rút tiền hàng loạt|', 'drop|Rủi ro thanh khoản|']),
  ],
  '4.1a': [
    hub(3, 'Năm chức năng', 'centralbank|Ngân hàng trung ương', ['book|Xác định chính sách tiền tệ|', 'coins|Điều tiết tiền lưu thông|', 'magnifier|Giám sát liên ngân hàng|', 'umbrella|Cho vay thanh khoản|', 'people|Cố vấn|']),
    time(2, 'Các mốc', ['centralbank|1668|Sveriges Riksbank, Thụy Điển', 'bank|1913|Fed, Hoa Kỳ', 'flag|1951|Ngân hàng Quốc gia Việt Nam', 'document|1990|Việt Nam chuyển sang hệ thống hai cấp']),
  ],
  '4.1b': [
    cols(1, 'Ba mô hình', ['centralbank|Độc lập với Chính phủ|Hoa Kỳ, Đức, Nhật, Anh', 'parliament|Trực thuộc Chính phủ|Việt Nam, Hàn Quốc, Indonesia', 'document|Trực thuộc Bộ Tài chính|']),
    stack(3, 'Bốn mức độc lập, từ rộng tới hẹp', ['flag|Goal autonomy|Rộng nhất', 'map|Target autonomy|', 'tools|Instrument autonomy|Tự chọn công cụ', 'lock|Limited autonomy|Hẹp nhất']),
  ],
  '4.2a': [
    sides(1, 'Bảng cân đối của ngân hàng trung ương', ['Tài sản', 'document|Chứng khoán|', 'handshake|Cho vay tổ chức tài chính|'], '=', ['Nợ', 'banknote|Tiền đang lưu hành (C)|', 'safe|Dự trữ (R)|'], 'Cơ sở tiền tệ MB = C + R.'),
    flow(3, 'Mua trái phiếu là bơm tiền ra', ['centralbank|Mua trái phiếu|', 'safe|Dự trữ R tăng|', 'coins|MB tăng đúng bằng giá trị mua|']),
  ],
  '4.2b': [
    sides(2, 'Người dân rút tiền mặt', ['Tiền mặt C', 'wallet|Tăng 100|'], 'và', ['Dự trữ R', 'safe|Giảm 100|'], 'Hai bên bù nhau, nên MB = C + R không đổi.'),
  ],
  '4.3a': [
    model(2, 'Tiền đi qua các ngân hàng', 'moneyMaking', 'Kéo tỷ lệ dự trữ bắt buộc rr để thấy số nhân 1 / rr thay đổi.'),
  ],
  '4.3b': [
    cols(1, 'Ai quyết định từng tỷ lệ trong số nhân', ['people|c, t|Người dân: giữ tiền mặt hay gửi', 'bank|e|Ngân hàng: giữ dự trữ dư thừa', 'centralbank|rr|Ngân hàng trung ương quy định']),
  ],
  '4.4a': [
    sides(2, 'Phương trình trao đổi M × V = P × Y', ['Tổng tiền chi tiêu', 'banknote|M|Lượng tiền', 'clock|V|Vòng quay của tiền'], '=', ['Thu nhập danh nghĩa', 'coins|P|Mức giá', 'basket|Y|Sản lượng']),
  ],
  '4.4b': [
    cols(1, 'Ba động cơ giữ tiền theo Keynes', ['shop|Giao dịch|Chi tiêu hằng ngày', 'umbrella|Dự phòng|Việc bất ngờ', 'chartup|Đầu cơ|Chờ giá tài sản giảm rồi mua']),
  ],
  '4.4c': [
    chart(3, 'Cân bằng cung cầu tiền', 'Lượng tiền', 'Lãi suất', [{ k: 'Cầu tiền', d: 'down' }, { k: 'Cung tiền', d: 'vert' }], ['Cầu tiền', 'Cung tiền'], [
      { k: 'Cung tiền', name: 'Cung tiền', less: 'Cung tiền giảm: lãi suất cân bằng tăng.', more: 'Cung tiền tăng: lãi suất cân bằng giảm.' },
      { k: 'Cầu tiền', name: 'Cầu tiền', less: 'Cầu tiền giảm: lãi suất giảm.', more: 'Cầu tiền tăng, ví dụ khi thu nhập tăng: lãi suất tăng.' },
    ]),
  ],
  '4.5a': [
    cols(1, 'Ba công cụ chính sách tiền tệ', ['document|Thị trường mở|Mua, bán chứng khoán', 'handshake|Cho vay chiết khấu|Ngân hàng vay để có dự trữ', 'safe|Dự trữ bắt buộc|Đổi số nhân tiền']),
  ],
  '4.5b': [
    sides(1, 'Hai loại chính sách', ['Mở rộng', 'coins|Tăng cung tiền|Chống suy thoái'], 'và', ['Thắt chặt', 'lock|Giảm cung tiền|Chống lạm phát']),
    flow(3, 'Kênh lãi suất', ['centralbank|Mở rộng tiền tệ|', 'chartdown|Lãi suất thực giảm|', 'factory|Đầu tư tăng|', 'chartup|Sản lượng tăng|']),
  ],
  '5.1a': [
    time(2, 'Ba làn sóng công nghệ', ['phone|Thanh toán điện tử|Internet và điện thoại thông minh', 'chain|Blockchain và tiền điện tử|', 'robot|Trí tuệ nhân tạo|']),
  ],
  '5.1b': [
    model(1, 'Thử sửa một khối trong chuỗi', 'blockchain', 'Chọn một khối, sửa số tiền trong đó rồi xem các khối phía sau.'),
    cols(2, 'Sáu ứng dụng của AI', ['card|Chấm điểm tín dụng|', 'magnifier|Phát hiện gian lận|', 'robot|Robo-advisor|', 'people|eKYC|', 'gear|Tự động hóa quy trình|', 'chartup|Phân tích, cá nhân hóa|']),
  ],
  '5.1c': [
    hub(1, 'Năm động lực đẩy Fintech đi lên', 'phone|Fintech', ['people|Hành vi người tiêu dùng đổi|', 'factory|Doanh nghiệp chuyển đổi số|', 'bulb|Cạnh tranh từ startup|', 'parliament|Hỗ trợ của chính phủ|', 'handshake|Hợp tác với tổ chức truyền thống|']),
  ],
  '5.1d': [
    cols(2, 'Fintech giúp gì cho kinh tế số', ['card|Thanh toán không tiền mặt|', 'people|Tài chính toàn diện|', 'bulb|Khởi nghiệp|', 'worker|Hiệu suất lao động|', 'shop|Thương mại điện tử|']),
  ],
  '5.2a': [
    flow(1, 'Cho vay ngang hàng', ['wallet|Bên cho vay|Có tiền nhàn rỗi', 'phone|Nền tảng số|Kết nối hai bên', 'people|Bên vay|Cần vốn']),
  ],
  '5.2b': [
    sides(3, 'Hai mô hình có tên dễ lẫn', ['Insurtech', 'umbrella|Công nghệ cho bảo hiểm|Mua và đòi bồi thường trực tuyến'], 'khác', ['Regtech', 'gavel|Công nghệ cho tuân thủ|KYC, chống rửa tiền, báo cáo']),
  ],
  '5.3a': [
    hub(1, 'Hệ sinh thái Fintech theo Lee và Shin', 'bulb|Startup Fintech', ['bank|Tổ chức tài chính truyền thống|', 'cloud|Nhà phát triển công nghệ|', 'parliament|Cơ quan quản lý|', 'people|Khách hàng|Nguồn doanh thu chủ yếu']),
  ],
  '5.3b': [
    cols(1, 'Ba yếu tố hỗ trợ', ['robot|Công nghệ mới|', 'people|Nhu cầu thị trường bùng nổ|', 'parliament|Chính sách của chính phủ|Đặc biệt quan trọng']),
  ],
  '5.4': [
    cols(6, 'Năm rủi ro của Fintech', ['shield|An ninh mạng|', 'phone|Gian lận, lừa đảo|Email, trang web giả', 'chain|Ổn định hệ thống|', 'lock|Riêng tư, dữ liệu|', 'scales|Cạnh tranh không lành mạnh|']),
  ],
  '6.1a': [
    hub(3, 'Bảy chữ V của dữ liệu lớn', 'server|Dữ liệu lớn', ['mountain|Volume|Khối lượng', 'basket|Variety|Đa dạng', 'clock|Velocity|Tốc độ', 'magnifier|Veracity|Độ tin cậy', 'goldbar|Value|Giá trị', 'cloud|Variability|Biến thiên', 'chartup|Visualization|Trực quan hóa']),
  ],
  '6.1b': [
    cols(1, 'Ba loại cấu trúc dữ liệu', ['document|Có cấu trúc|Bảng hàng và cột', 'server|Bán cấu trúc|XML, JSON, HTML', 'cloud|Không cấu trúc|Email, ảnh, video']),
  ],
  '6.2a': [
    cols(4, 'Ba loại học máy', ['school|Có giám sát|Học từ dữ liệu đã gán nhãn', 'magnifier|Không giám sát|Tự tìm nhóm trong dữ liệu', 'robot|Tăng cường|Thử, nhận phản hồi, thử lại']),
    nest(2, 'Học máy là nhánh con của AI', ['robot|Trí tuệ nhân tạo|', 'gear|Học máy|']),
  ],
  '6.2b': [
    flow(1, 'AI phát hiện giao dịch lạ', ['card|Quẹt thẻ|Nơi lạ, giờ lạ, số tiền lạ', 'robot|Máy so với thói quen|', 'shield|Cảnh báo, yêu cầu xác minh|']),
  ],
  '6.3a': [
    model(2, 'Hàm băm nối các khối', 'blockchain', 'Chọn một khối rồi sửa số tiền trong đó. Mã băm đổi, nên mọi khối phía sau mất hiệu lực.'),
  ],
  '6.3b': [
    flow(5, 'Hợp đồng thông minh', ['document|Viết điều khoản thành chương trình|', 'clock|Điều kiện xảy ra|', 'gear|Tự động thực hiện|']),
    flow(6, 'Token hóa một căn nhà', ['house|Tài sản lớn|', 'coins|Chia thành nhiều token|', 'people|Nhiều người cùng sở hữu|']),
  ],
  '6.4a': [
    flow(1, 'API giống người phục vụ trong nhà hàng', ['people|Khách|Ứng dụng gửi yêu cầu', 'phone|Người phục vụ|API chuyển yêu cầu và mang kết quả về', 'server|Bếp|Hệ thống xử lý']),
  ],
  '6.4b': [
    hub(1, 'Ngân hàng mở', 'bank|Ngân hàng có API', ['phone|Ứng dụng Fintech|', 'shop|Cửa hàng trực tuyến|', 'chartup|Ứng dụng quản lý chi tiêu|', 'lock|Khách hàng cho phép|Không phải đưa mật khẩu']),
  ],
};
