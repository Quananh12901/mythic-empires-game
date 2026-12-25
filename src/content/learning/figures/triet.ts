import { cols, cycle, flow, hub, model, nest, sides, stack, time, type FigureSet } from './types';

export const FIGURES: FigureSet = {
  'th1.1': [
    cols(1, 'Ba nơi triết học ra đời, thế kỷ VIII đến VI trước Công nguyên', ['scroll|Trung Quốc|Triết là trí', 'temple|Ấn Độ|Darshana: chiêm ngưỡng', 'bust|Hy Lạp|Philosophia: yêu mến sự thông thái']),
    time(3, 'Đối tượng của triết học qua các thời kỳ', ['temple|Cổ đại|Triết học tự nhiên, gồm mọi tri thức', 'book|Trung cổ|Triết học kinh viện, phục vụ niềm tin', 'gear|Cận đại|Các khoa học lần lượt tách ra', 'bust|Cổ điển Đức|"Khoa học của mọi khoa học"', 'bulb|Triết học Mác|Quy luật chung nhất']),
  ],
  'th1.2': [
    stack(3, 'Triết học là hạt nhân lý luận của thế giới quan', ['bulb|Triết học|Hướng về lý trí, đòi hỏi kiểm nghiệm', 'temple|Tôn giáo|Hướng về tình cảm, đòi hỏi tin', 'sun|Thần thoại|Giải thích thế giới bằng thần linh'], true),
  ],
  'th1.3': [
    sides(1, 'Vật chất và ý thức, cái nào có trước?', ['Chủ nghĩa duy vật', 'mountain|Vật chất có trước|Vật chất quyết định ý thức'], 'và', ['Chủ nghĩa duy tâm', 'brain|Ý thức có trước|Ý thức quyết định vật chất']),
    cols(3, 'Hai hình thức duy tâm', ['sun|Duy tâm khách quan|Platon, Hêghen', 'heart|Duy tâm chủ quan|Berkeley, Hume, Fichte']),
    cols(4, 'Con người có nhận thức được thế giới không?', ['bulb|Khả tri|Nhận thức được', 'lock|Bất khả tri|Không hiểu được bản chất thật sự', 'magnifier|Hoài nghi|Nghi ngờ tri thức đã đạt được']),
  ],
  'th1.4': [
    sides(1, 'Cùng một cái cây, hai cách nhìn', ['Siêu hình', 'tree|Đứng yên, tách rời|Chỉ tăng giảm về lượng, nguyên nhân ở bên ngoài'], 'khác', ['Biện chứng', 'seed|Lớn lên, gắn với đất, nước, nắng|Nguồn gốc là mâu thuẫn bên trong']),
    time(4, 'Ba hình thức của phép biện chứng', ['temple|Cổ đại|Tự phát', 'bust|Duy tâm|Hêghen: biện chứng của ý niệm', 'gear|Duy vật|Mác: biện chứng của sự vật']),
  ],
  'th1.5': [
    hub(1, 'Triết học Mác ra đời từ đâu', 'bust|Triết học Mác', ['worker|Thực tiễn|Cách mạng của giai cấp vô sản', 'book|Triết học cổ điển Đức|', 'coins|Kinh tế chính trị học Anh|', 'people|Chủ nghĩa xã hội không tưởng Pháp|', 'fire|Bảo toàn và chuyển hóa năng lượng|', 'atom|Học thuyết tế bào|', 'tree|Học thuyết tiến hóa|']),
    time(3, 'Các thời kỳ', ['|1841 đến 1844|Hình thành', '|1844 đến 1848|Đề xuất nguyên lý', '|1848 đến 1895|Bổ sung, phát triển', '|Sau đó|Giai đoạn Lênin']),
  ],
  'th2.1': [
    time(1, 'Cách hiểu vật chất đổi dần', ['drop|Duy vật cổ đại|Vật chất là một vật thể cụ thể', 'scales|Duy vật cận đại|Vật chất là khối lượng', 'atom|Cuối thế kỷ XIX|Vật lý mới làm quan niệm cũ khủng hoảng', 'book|Lênin, 1909|Vật chất là thực tại khách quan']),
    flow(4, 'Đọc định nghĩa của Lênin', ['mountain|Thực tại khách quan|Tồn tại không lệ thuộc cảm giác', 'heart|Tác động lên giác quan|Được đem lại trong cảm giác', 'brain|Được phản ánh|Chép lại, chụp lại']),
  ],
  'th2.2': [
    stack(2, 'Năm hình thức vận động, từ thấp đến cao', ['people|Xã hội|Thay đổi trong đời sống xã hội', 'tree|Sinh học|Cơ thể sống trao đổi chất', 'fire|Hóa học|Hóa hợp và phân giải', 'atom|Vật lý|Nhiệt, điện, hạt', 'gear|Cơ học|Di chuyển vị trí'], true, 'Sự vật được đặc trưng bởi hình thức vận động cao nhất mà nó có.'),
  ],
  'th2.3': [
    sides(2, 'Ý thức cần cả hai nguồn gốc', ['Nguồn gốc tự nhiên', 'brain|Bộ óc người|', 'mountain|Thế giới khách quan|'], '+', ['Nguồn gốc xã hội', 'tools|Lao động|', 'people|Ngôn ngữ|']),
    cols(6, 'Bốn yếu tố của ý thức', ['book|Tri thức|Quan trọng nhất', 'heart|Tình cảm|', 'sun|Niềm tin|', 'fire|Ý chí|']),
  ],
  'th2.4': [
    cycle(3, 'Vật chất và ý thức tác động qua lại', ['mountain|Vật chất|Có trước, quyết định', 'brain|Ý thức|Nội dung lấy từ vật chất', 'tools|Thực tiễn|Con người đem ý thức ra làm'], 'Ý thức chỉ làm đổi được vật chất khi đi qua thực tiễn.'),
  ],
  'th2.5': [
    cols(1, 'Phép biện chứng duy vật gồm những gì', ['chain|2 nguyên lý|Liên hệ phổ biến và phát triển', 'scales|6 cặp phạm trù|Cái riêng và cái chung, nguyên nhân và kết quả...', 'gear|3 quy luật|Lượng và chất, mâu thuẫn, phủ định của phủ định']),
    hub(2, 'Mối liên hệ phổ biến: một cái cây gắn với mọi thứ quanh nó', 'tree|Cái cây', ['sun|Ánh nắng|', 'drop|Nước|', 'mountain|Đất|', 'people|Con người|', 'cloud|Thời tiết|']),
  ],
  'th2.6': [
    nest(1, 'Cái chung nằm trong từng cái riêng', ['tree|Cái riêng|Một cây xoài cụ thể: phong phú hơn', 'seed|Cái chung|Điều mọi cây đều có: sâu sắc hơn']),
    flow(2, 'Phân biệt ba thứ dễ lẫn', ['seed|Nguyên nhân|Sinh ra kết quả', 'sun|Điều kiện|Chỉ hỗ trợ', 'tree|Kết quả|Do nguyên nhân sinh ra'], 'Nguyên cớ đứng ngoài chuỗi này: nó không có liên hệ bản chất với kết quả.'),
  ],
  'th2.7': [
    model(3, 'Đun nước: lượng đổi dần, tới điểm nút thì chất đổi', 'waterPhases', 'Kéo thanh nhiệt độ qua 0 độ và 100 độ C để thấy bước nhảy.'),
  ],
  'th2.8': [
    sides(1, 'Hai mặt đối lập trong cùng một sự vật', ['Thống nhất', 'chain|Dựa vào nhau|Tương đối'], 'và', ['Đấu tranh', 'fire|Bài trừ nhau|Tuyệt đối, là động lực của phát triển']),
    model(2, 'Phát triển theo đường xoáy ốc', 'spiral', 'Hạt thóc nảy thành cây lúa, cây lúa cho ra nhiều hạt thóc mới: có vẻ quay về chỗ cũ, nhưng ở mức cao hơn.'),
  ],
  'th2.9': [
    flow(4, 'Từ cảm tính tới lý tính', ['heart|Cảm giác|Cảm tính', 'magnifier|Tri giác|Cảm tính', 'bulb|Biểu tượng|Cảm tính', 'book|Khái niệm|Lý tính', 'scales|Phán đoán|Lý tính', 'brain|Suy lý|Lý tính']),
    hub(3, 'Thực tiễn có bốn vai trò với nhận thức', 'tools|Thực tiễn', ['mountain|Cơ sở|', 'fire|Động lực|', 'flag|Mục đích|', 'scales|Tiêu chuẩn kiểm tra chân lý|']),
  ],
  'th3.1': [
    sides(2, 'Phương thức sản xuất', ['Lực lượng sản xuất', 'worker|Người lao động|', 'tools|Tư liệu sản xuất|Công cụ lao động đổi mới nhanh nhất'], '+', ['Quan hệ sản xuất', 'key|Sở hữu|Mặt quyết định', 'document|Tổ chức quản lý|', 'coins|Phân phối|']),
    cols(3, 'Khi nào quan hệ sản xuất phù hợp?', ['hourglass|Lạc hậu|Kìm hãm', 'factory|Phù hợp|Thúc đẩy sản xuất', 'ship|Vượt trước quá xa|Cũng kìm hãm']),
  ],
  'th3.2': [
    model(3, 'Ba tầng của một hình thái kinh tế - xã hội', 'societyLayers', 'Kéo thanh trượt để tách các tầng, bấm vào một tầng để xem nó gồm gì.'),
  ],
  'th3.3': [
    flow(2, 'Giai cấp xuất hiện thế nào', ['tools|Sản xuất phát triển|', 'basket|Có sản phẩm dư thừa|', 'key|Chế độ tư hữu|', 'people|Giai cấp|']),
    stack(4, 'Các cộng đồng người, từ nhỏ đến lớn', ['family|Thị tộc|', 'house|Bộ lạc|', 'map|Bộ tộc|', 'flag|Dân tộc|']),
  ],
  'th3.4': [
    flow(1, 'Vì sao có nhà nước', ['tools|Sản xuất phát triển|', 'key|Tư hữu|Nguyên nhân sâu xa', 'fire|Mâu thuẫn giai cấp không thể điều hòa|Nguyên nhân trực tiếp', 'parliament|Nhà nước|']),
    cols(2, 'Ba đặc trưng của nhà nước', ['map|Quản lý dân cư theo lãnh thổ|', 'soldier|Bộ máy cưỡng chế chuyên nghiệp|', 'coins|Thuế khóa|']),
  ],
  'th3.5': [
    sides(3, 'Cái nào quyết định cái nào', ['Tồn tại xã hội', 'factory|Phương thức sản xuất|Cơ bản nhất', 'mountain|Điều kiện tự nhiên, địa lý|', 'people|Dân số và mật độ dân số|'], '→', ['Ý thức xã hội', 'heart|Tâm lý xã hội|', 'book|Hệ tư tưởng|'], 'Ý thức xã hội có tính độc lập tương đối và tác động trở lại tồn tại xã hội.'),
  ],
  'th3.6': [
    sides(1, 'Con người là thực thể sinh học - xã hội', ['Mặt sinh học', 'heart|Cơ thể, nhu cầu tự nhiên|'], '+', ['Mặt xã hội', 'people|Tổng hòa các quan hệ xã hội|Bản chất con người']),
    cols(4, 'Ai làm nên lịch sử?', ['people|Quần chúng nhân dân|Người sáng tạo chân chính ra lịch sử', 'flag|Lãnh tụ|Định hướng, tổ chức, dẫn dắt']),
  ],
};
