// Nội dung trang Hướng dẫn. Mỗi mục: [mã, tên, trang liên quan, nội dung]. Sửa chữ ở đây, không cần đụng app.js.
'use strict';
window.MHA_GUIDE = [
  ['tin', 'Soạn tin đăng', 'tpl', `
    <p>Tin đăng là nội dung gốc. Khi đăng, AI viết lại mỗi nhóm một bản khác nhau và giữ nguyên số liệu.</p>
    <ol><li>Vào mục <b>Tin đăng</b>, bấm <b>+ Thêm tin</b>.</li>
    <li>Đặt <b>Tên tin</b> để dễ nhớ, ví dụ "Căn hộ 2 ngủ". Tên này không xuất hiện trên Facebook.</li>
    <li>Nhập <b>Nội dung</b>: loại nhà, vị trí, diện tích, giá, pháp lý, cách liên hệ. Viết đủ và đúng, vì AI không tự thêm thông tin.</li>
    <li>Bấm <b>Lưu tin</b>, sau đó bấm <b>Thêm ảnh</b> (tối đa 10 ảnh mỗi tin).</li>
    <li>Bấm <b>Thử AI viết lại</b> để xem trước một bản.</li></ol>
    <h3>Mẹo</h3>
    <ul><li>Gõ <b>{ten}</b> và <b>{hotline}</b> vào nội dung. Phần mềm tự thay bằng tên và số điện thoại trong mục Cài đặt, đổi một chỗ là mọi tin đổi theo.</li>
    <li>Soạn nhiều tin rồi tích chọn cùng lúc: mỗi nhóm nhận ngẫu nhiên một tin.</li>
    <li>AI cần <b>Gemini API key</b> trong mục Cài đặt. Chưa có key, hoặc AI viết sai số liệu, phần mềm dùng nguyên nội dung gốc.</li></ul>`],
  ['fb', 'Thêm tài khoản FB', 'acc', `
    <p>Phần mềm đăng bài bằng chính Facebook đang mở trên Chrome của anh/chị. Không cần và không bao giờ hỏi mật khẩu Facebook.</p>
    <ol><li>Dùng <b>Chrome trên máy tính</b>, đăng nhập Facebook cần dùng.</li>
    <li>Cũng trên Chrome đó, mở phần mềm và vào mục <b>Tài khoản FB</b>.</li>
    <li>Cài tiện ích Mai Home Auto theo các bước hiện ở khung bên phải, rồi tải lại trang.</li>
    <li>Nhập <b>Tên gợi nhớ</b>, bấm <b>Kết nối Facebook này</b>.</li>
    <li>Tài khoản hiện "Chạy bằng Chrome, đang kết nối" là dùng được.</li></ol>
    <h3>Thêm Facebook thứ hai trở đi</h3>
    <p>Mỗi hồ sơ Chrome gắn với một Facebook. Bấm ảnh đại diện góc trên bên phải Chrome, tạo hồ sơ mới, đăng nhập Facebook khác rồi làm lại các bước trên. Tối đa 10 tài khoản.</p>
    <h3>Khi gặp trục trặc</h3>
    <ul><li><b>Chrome chưa mở, chưa đăng được:</b> bật máy tính và mở đúng hồ sơ Chrome đó.</li>
    <li><b>Đã đăng xuất:</b> đăng nhập lại Facebook, rồi bấm <b>Kiểm tra lại</b>.</li>
    <li><b>Bị Facebook hạn chế:</b> ngừng đăng bằng tài khoản này cho tới khi Facebook gỡ hạn chế.</li></ul>`],
  ['nhom', 'Quét nhóm FB', 'group', `
    <p>Quét nhóm để lấy danh sách các nhóm mà tài khoản Facebook đã tham gia.</p>
    <ol><li>Vào mục <b>Nhóm</b>, tìm khung <b>Quét nhóm đã tham gia</b>.</li>
    <li>Bấm <b>Quét nhóm</b> ở tài khoản cần lấy. Trong khoảng 30 giây, Chrome tự mở một cửa sổ Facebook để đọc danh sách.</li>
    <li>Không đóng cửa sổ đó. Quét xong, cửa sổ tự đóng và nhóm hiện ở khung bên trái.</li></ol>
    <h3>Thêm nhóm bằng tay</h3>
    <p>Dán link nhóm vào khung <b>Thêm nhóm</b>, mỗi dòng một nhóm, chọn tài khoản là thành viên rồi bấm <b>Thêm nhóm</b>.</p>
    <h3>Lưu ý</h3>
    <ul><li>Chỉ đăng được vào nhóm mà tài khoản đã là thành viên.</li>
    <li>Vừa tham gia nhóm mới thì bấm quét lại để cập nhật.</li>
    <li>Nhóm không còn phù hợp: đánh dấu rồi bấm <b>Xoá nhóm đã đánh dấu</b>. Việc này không làm anh/chị rời nhóm trên Facebook.</li></ul>`],
  ['dang', 'Đăng bài', 'post', `
    <ol><li>Vào mục <b>Đăng bài</b>, tích chọn <b>Tài khoản</b>, <b>Tin đăng</b> và <b>Nhóm</b>.</li>
    <li>Đăng theo một trong hai cách ở dưới. AI viết cho mỗi nhóm một bài.</li>
    <li>Giữ máy tính và Chrome luôn mở. Mỗi bài mở một cửa sổ nhỏ rồi tự đóng.</li></ol>
    <h3>Cách 1: Duyệt rồi đăng (nên dùng)</h3>
    <p>Bấm <b>Bắt đầu đăng bài</b>, chờ AI viết xong, đọc, sửa hoặc bỏ từng bài, rồi bấm <b>Duyệt và đăng</b>. Phần mềm đăng đúng nội dung đã duyệt.</p>
    <h3>Cách 2: Đăng ngay không chờ duyệt</h3>
    <p>Chọn xong tài khoản, tin và nhóm, bấm <b>Đăng ngay không chờ duyệt</b> cạnh nút Bắt đầu đăng bài, không cần qua trang duyệt. Dùng khi chọn nhiều nhóm và không muốn chờ. Phần mềm đăng ngay, AI viết từng bài ngay trước lúc đăng, anh/chị có thể đóng trang này. Vì không đọc trước được, hãy kiểm tra kỹ tin đăng gốc và danh sách nhóm. Bài đã đăng xem lại ở khung <b>Vừa đăng</b> và mục <b>Báo cáo</b>.</p>
    <h3>Khi đang đăng</h3>
    <ul><li><b>Tạm dừng</b> để nghỉ rồi đăng tiếp; <b>Dừng lại</b> để bỏ các nhóm chưa đăng.</li>
    <li>Nên đặt khoảng cách giữa hai nhóm từ <b>80-100 giây</b> trong mục Cài đặt. Đăng quá dày dễ bị khoá tài khoản.</li>
    <li><b>Số bài đăng tối đa trong 1 ngày</b> đặt trong mục Cài đặt, mặc định 100, cao nhất 300, cộng mọi tài khoản.</li>
    <li>Bài lỗi được <b>tự thử lại 1 lần</b> sau khi đăng hết danh sách. Nếu lần đầu không rõ bài đã lên chưa, phần mềm tìm trong nhóm trước, chưa có mới đăng lại.</li>
    <li>Kết quả "Chờ duyệt" nghĩa là quản trị viên của nhóm Facebook chưa duyệt bài.</li></ul>`],
  ['lich', 'Lên lịch đăng', 'cal', `
    <p>Dùng khi muốn soạn trước và để phần mềm tự đăng vào giờ đã chọn.</p>
    <ol><li>Vào mục <b>Lịch đăng</b>, đặt tên và giờ đăng.</li>
    <li>Chọn các thứ trong tuần, hoặc bỏ chọn hết các thứ và chọn một ngày cụ thể. Bấm <b>Lưu lịch</b>.</li>
    <li>Sang mục <b>Đăng bài</b>, chọn tài khoản, tin và nhóm, bấm <b>Bắt đầu đăng bài</b>.</li>
    <li>AI viết xong, đọc lại rồi bấm <b>Duyệt, chờ lịch</b>.</li>
    <li>Đến giờ, giữ máy tính bật và Chrome mở. Phần mềm tự đăng.</li></ol>
    <h3>Lưu ý</h3>
    <ul><li>Mỗi lần duyệt dùng cho <b>một lần chạy</b>. Lịch lặp hằng ngày thì mỗi ngày cần duyệt bài mới.</li>
    <li>Chưa có bài được duyệt thì phần mềm gửi email nhắc và không đăng bằng tiện ích Chrome.</li>
    <li>Nếu lượt đăng khác đang chạy, lịch chờ tối đa 60 phút, quá giờ thì bỏ qua lần đó.</li>
    <li>Muốn đăng lại cùng một lượt nhiều lần trong ngày: bật <b>Cho phép lặp lại</b> trong mục Cài đặt.</li></ul>`],
];
