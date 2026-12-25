import { bars, cols, cycle, flow, hub, model, sides, stack, time, type FigureSet } from './types';

export const FIGURES: FigureSet = {
  'hp1.1': [
    hub(2, 'Năm nhóm quan hệ mà luật hiến pháp điều chỉnh', 'book|Luật hiến pháp', ['flag|Chế độ chính trị|', 'people|Quyền con người, quyền công dân|', 'school|Kinh tế, văn hóa, giáo dục, khoa học, môi trường|', 'soldier|Bảo vệ Tổ quốc|', 'parliament|Tổ chức bộ máy nhà nước|']),
    cols(3, 'Ba phương pháp điều chỉnh', ['map|Định hướng|Xác lập nguyên tắc', 'key|Trao quyền|Đặt nghĩa vụ, quy định thẩm quyền', 'gavel|Quyền uy|Bắt buộc'], 'Thỏa thuận không phải phương pháp của ngành luật này.'),
  ],
  'hp1.2': [
    stack(3, 'Nguồn của luật hiến pháp', ['book|Hiến pháp|Hiệu lực cao nhất', 'gavel|Các đạo luật về tổ chức quyền lực nhà nước|', 'scroll|Pháp lệnh, nghị quyết|', 'document|Nghị định về tổ chức nhà nước|'], true),
    hub(4, 'Luật hiến pháp giữ vai trò chủ đạo', 'book|Luật hiến pháp', ['house|Luật dân sự|', 'lock|Luật hình sự|', 'worker|Luật lao động|', 'document|Luật hành chính|'], 'Ngành luật khác trái với luật hiến pháp thì bị bãi bỏ.'),
  ],
  'hp1.3': [
    time(1, 'Những bản hiến pháp mốc', ['scroll|1787|Hoa Kỳ: hiến pháp thành văn đầu tiên', 'factory|1918|Nga: hiến pháp xã hội chủ nghĩa đầu tiên', 'book|1980|Việt Nam: lần đầu ghi hiệu lực tối cao, Điều 146', 'shield|2013|Mọi hành vi vi phạm Hiến pháp đều bị xử lý, Điều 119']),
    cols(3, 'Hai kiểu bảo hiến', ['gavel|Tập trung|Tòa án hiến pháp, hội đồng hiến pháp', 'scales|Phi tập trung|Tòa án tư pháp, kiểu Mỹ']),
  ],
  'hp1.4': [
    time(1, 'Các bản Hiến pháp Việt Nam', ['flag|9/11/1946|7 chương, 70 điều', 'factory|31/12/1959|10 chương, 112 điều. Đi lên chủ nghĩa xã hội', 'people|18/12/1980|12 chương, 147 điều. Hội đồng Nhà nước', 'shop|15/4/1992|12 chương, 147 điều. Hiến pháp Đổi mới', 'book|28/11/2013|11 chương, 120 điều. Thêm "kiểm soát" quyền lực', 'map|2025|Sửa 5 điều. Chính quyền địa phương hai cấp']),
  ],
  'hp2.1': [
    sides(6, 'Hai cách Nhân dân thực hiện quyền lực', ['Dân chủ trực tiếp', 'ballot|Trưng cầu ý dân|Dân tự quyết định'], 'và', ['Dân chủ đại diện', 'parliament|Quốc hội|', 'people|Hội đồng nhân dân|'], 'Dân chủ đại diện là cách chủ yếu (Điều 6).'),
  ],
  'hp2.2': [
    cols(1, 'Ba bộ phận của hệ thống chính trị', ['flag|Đảng|Lãnh đạo', 'parliament|Nhà nước|Trung tâm, quản lý', 'people|Mặt trận Tổ quốc và các tổ chức thành viên|Cơ sở chính trị của chính quyền'], 'Cơ chế: Đảng lãnh đạo, Nhà nước quản lý, Nhân dân làm chủ.'),
  ],
  'hp2.3': [
    hub(4, 'Kinh tế thị trường định hướng xã hội chủ nghĩa', 'shop|Nền kinh tế', ['bank|Kinh tế nhà nước|Chủ đạo', 'factory|Nhiều thành phần kinh tế|', 'key|Nhiều hình thức sở hữu|', 'shield|Tài sản hợp pháp không bị quốc hữu hóa|']),
    flow(5, 'Đất đai: ai sở hữu, ai sử dụng', ['people|Toàn dân|Chủ sở hữu', 'parliament|Nhà nước|Đại diện chủ sở hữu', 'house|Người dân|Có quyền sử dụng đất']),
  ],
  'hp3.1': [
    sides(3, 'Hiến pháp dùng từ nào, cho quyền nào', ['"Mọi người"', 'people|Quyền con người|Ai cũng có'], 'khác', ['"Công dân"', 'ballot|Quyền công dân|Gắn với quốc tịch, ví dụ bầu cử']),
    time(2, 'Văn kiện quốc tế quan trọng', ['scroll|1948|Tuyên ngôn về quyền con người', 'book|1966|Hai Công ước', 'flag|1982|Việt Nam gia nhập hai Công ước']),
  ],
  'hp3.2': [
    flow(2, 'Muốn hạn chế một quyền thì phải qua hai cửa', ['gavel|Bằng luật|Không bằng văn bản dưới luật', 'scales|Khi cần thiết|Vì quốc phòng, an ninh, trật tự, đạo đức xã hội, sức khỏe cộng đồng', 'lock|Mới được hạn chế quyền|']),
    cols(5, 'Năm nguyên tắc', ['shield|1|Công nhận, tôn trọng, bảo vệ, bảo đảm', 'gavel|2|Chỉ hạn chế bằng luật', 'chain|3|Quyền đi cùng nghĩa vụ', 'scales|4|Mọi người bình đẳng', 'flag|5|Bảo hộ công dân']),
  ],
  'hp3.3': [
    cols(1, 'Ba nhóm quyền', ['shield|Dân sự|Quyền sống, thân thể, riêng tư, chỗ ở, tín ngưỡng', 'ballot|Chính trị|Bầu cử, ứng cử, biểu quyết', 'school|Kinh tế, xã hội, văn hóa|Kinh doanh, học tập, môi trường']),
    bars(2, 'Đủ bao nhiêu tuổi', 'tuổi', [['Bầu cử', 18], ['Biểu quyết trưng cầu ý dân', 18], ['Ứng cử', 21]]),
  ],
  'hp4.1': [
    model(3, 'Bộ máy nhà nước nhìn từ trên cao', 'stateMap', 'Xoay để xem quanh, bấm vào một tòa nhà để biết cơ quan đó làm gì và do ai lập ra.'),
    cols(4, 'Ba quyền', ['parliament|Lập hiến, lập pháp|Quốc hội', 'document|Hành pháp|Chính phủ', 'gavel|Tư pháp|Tòa án nhân dân'], 'Quyền lực nhà nước là thống nhất, không phải tam quyền phân lập.'),
  ],
  'hp4.2': [
    cycle(1, 'Quyền lực thống nhất, có phân công', ['parliament|Quốc hội|Lập pháp', 'document|Chính phủ|Hành pháp', 'gavel|Tòa án|Tư pháp'], 'Phân công, phối hợp có từ lần sửa 2001; kiểm soát được thêm năm 2013.'),
  ],
  'hp5.1': [
    cols(3, 'Bốn nguyên tắc bầu cử (Điều 7)', ['people|Phổ thông|', 'scales|Bình đẳng|', 'ballot|Trực tiếp|', 'lock|Bỏ phiếu kín|']),
    bars(2, 'Tuổi tính đến ngày bầu cử', 'tuổi', [['Bầu cử', 18], ['Ứng cử', 21]]),
  ],
  'hp5.2': [
    flow(1, 'Các bước của một cuộc bầu cử', ['clock|Ấn định ngày|Phải là chủ nhật', 'people|Lập tổ chức phụ trách|', 'document|Lập danh sách cử tri|', 'handshake|Ba lần hiệp thương|', 'scroll|Vận động|Dừng trước giờ bỏ phiếu 24 giờ', 'ballot|Bỏ phiếu, kiểm phiếu|']),
  ],
  'hp6.1': [
    hub(1, 'Ba chức năng của Quốc hội', 'parliament|Quốc hội', ['book|Lập hiến, lập pháp|', 'gavel|Quyết định vấn đề quan trọng|', 'magnifier|Giám sát tối cao|']),
    bars(2, 'Cần bao nhiêu phần trăm tổng số đại biểu tán thành', '%', [['Hiến pháp: ít nhất 2/3', 66.7], ['Luật: quá nửa', 50]]),
  ],
  'hp6.2': [
    hub(1, 'Bên trong Quốc hội', 'parliament|Quốc hội', ['clock|Ủy ban thường vụ|Cơ quan thường trực', 'people|Hội đồng Dân tộc|', 'magnifier|Các Ủy ban|', 'worker|Đại biểu Quốc hội|']),
  ],
  'hp7.1': [
    hub(2, 'Chủ tịch nước làm việc trên năm lĩnh vực', 'flag|Chủ tịch nước', ['book|Lập pháp|Đề nghị xem xét lại pháp lệnh trong 10 ngày', 'document|Hành pháp, nhân sự|', 'gavel|Tư pháp|Quyết định đặc xá', 'soldier|Quốc phòng, an ninh|Thống lĩnh lực lượng vũ trang', 'globe|Đối ngoại|']),
    sides(5, 'Đặc xá và đại xá, ai quyết định', ['Đặc xá', 'flag|Chủ tịch nước|Quyết định'], 'khác', ['Đại xá', 'parliament|Quốc hội|Quyết định, Chủ tịch nước công bố']),
  ],
  'hp8.1': [
    stack(2, 'Thành viên Chính phủ', ['flag|Thủ tướng|Bắt buộc là đại biểu Quốc hội', 'people|Các Phó Thủ tướng|', 'document|Bộ trưởng, Thủ trưởng cơ quan ngang bộ|'], true, 'Từ năm 2025: 14 bộ và 3 cơ quan ngang bộ.'),
  ],
  'hp8.2': [
    flow(3, 'Bổ nhiệm một Bộ trưởng', ['document|Thủ tướng|Đề nghị', 'parliament|Quốc hội|Phê chuẩn', 'flag|Chủ tịch nước|Bổ nhiệm']),
    cols(3, 'Ai ban hành văn bản nào', ['parliament|Chính phủ|Nghị định', 'flag|Thủ tướng|Quyết định', 'document|Bộ trưởng|Thông tư']),
  ],
  'hp9.1': [
    stack(3, 'Chính quyền địa phương hai cấp từ 1/7/2025', ['map|Cấp tỉnh|Tỉnh, thành phố trực thuộc trung ương: 34 đơn vị', 'house|Cấp xã|Xã, phường, đặc khu'], true, 'Cấp huyện đã kết thúc hoạt động.'),
  ],
  'hp9.2': [
    flow(3, 'Từ người dân tới Ủy ban nhân dân', ['people|Người dân địa phương|Bầu', 'parliament|Hội đồng nhân dân|Bầu. Ban hành nghị quyết', 'document|Ủy ban nhân dân|Chấp hành. Ban hành quyết định']),
  ],
  'hp10.1': [
    stack(3, 'Hệ thống Tòa án từ 1/7/2025', ['gavel|Tòa án nhân dân tối cao|', 'scales|Tòa án nhân dân cấp tỉnh|', 'house|Tòa án nhân dân khu vực|'], true, 'Vẫn có Tòa án quân sự.'),
    flow(2, 'Hai cấp xét xử', ['scales|Sơ thẩm|Cấp thứ nhất', 'gavel|Phúc thẩm|Cấp thứ hai'], 'Giám đốc thẩm và tái thẩm là thủ tục đặc biệt, không phải cấp xét xử.'),
  ],
  'hp10.2': [
    sides(6, 'Viện kiểm sát và Tòa án', ['Viện kiểm sát', 'magnifier|Công tố và kiểm sát hoạt động tư pháp|', 'chain|Tập trung thống nhất|Cấp dưới theo cấp trên'], 'khác', ['Tòa án', 'gavel|Xét xử, thực hiện quyền tư pháp|', 'scales|Xét xử độc lập|Chỉ tuân theo pháp luật']),
  ],
};
