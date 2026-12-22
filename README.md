# Mai Home Auto

Phần mềm đăng tin bất động sản lên các nhóm Facebook đã chọn: https://dangtin.maihome.net

| Phần | Chạy ở đâu | Nhiệm vụ |
|---|---|---|
| Giao diện (`index.html`, `assets/`) | GitHub Pages | Điều khiển, soạn tin, xem báo cáo trên máy tính và điện thoại |
| Bộ não (`backend/Code.gs`) | Apps Script gắn với Google Sheet | Phân quyền, lịch, gọi Gemini, chia bài, gửi email lỗi, báo cáo |
| Máy trạm (`worker/`) | Một máy tính Windows luôn bật | Mở Chrome bằng tài khoản Facebook đã đăng nhập và đăng bài |

## Cài đặt lần đầu

### 1. Apps Script
1. Mở Google Sheet dữ liệu bằng tài khoản chủ, chọn **Tiện ích mở rộng > Apps Script**.
2. Xoá nội dung có sẵn, dán toàn bộ file `backend/Code.gs`, bấm Lưu.
3. Chọn hàm `caiDatLanDau`, bấm **Chạy** và cấp quyền. Chép **mã kết nối** trong nhật ký. Giữ kín mã này.
4. **Triển khai > Tuỳ chọn triển khai mới > Ứng dụng web**. Thực thi dưới danh nghĩa: **Tôi**. Người có quyền truy cập: **Bất kỳ ai**. Chép địa chỉ kết thúc bằng `/exec`.
5. Trên GitHub, dán địa chỉ đó vào `API_URL` trong `config.js`.

Quyền "Bất kỳ ai" chỉ để trang web gọi được; mọi thao tác vẫn đòi đăng nhập Gmail hợp lệ hoặc mã kết nối.

### 2. Tên miền và đăng nhập Google
1. Nơi quản lý tên miền `maihome.net`: thêm bản ghi **CNAME**, tên `dangtin`, trỏ tới `chiennv2311.github.io`.
2. GitHub > **Settings > Pages**: Source chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)`. Khi tên miền đã nhận, bật **Enforce HTTPS**.
3. Google Cloud Console > **Credentials** > Client ID đang dùng: thêm `https://dangtin.maihome.net` vào **Authorized JavaScript origins**. Nếu ứng dụng ở chế độ Testing, thêm các email người dùng vào Test users.

### 3. Gemini
Nhập key trong mục **Cài đặt** của phần mềm, hoặc dùng GitHub Secrets:
1. **Settings > Secrets and variables > Actions**: tạo `GEMINI_API_KEY`, `GEMINI_MODEL`, `MA_KET_NOI`.
2. **Actions > Đồng bộ Gemini > Run workflow**. Chạy lại mỗi khi sửa secret.

Nơi nào lưu sau cùng thì giá trị đó được dùng.

### 4. Máy trạm
1. Trên máy Windows luôn bật: tải repo bằng **Code > Download ZIP** và giải nén vào thư mục cố định.
2. Chạy `worker/cai-dat.bat`, dán mã kết nối.
3. Tắt chế độ ngủ của máy và giữ phiên Windows đăng nhập (khoá màn hình vẫn được).

Chỉ cài trên **một** máy. Nhật ký và ảnh chụp bài lỗi nằm trong `%LOCALAPPDATA%\MaiHomeAuto`.

## Cách hoạt động
- Mỗi lượt đăng một bài vào mỗi nhóm đã chọn, thứ tự nhóm ngẫu nhiên. Tài khoản và tin mẫu xoay vòng; lượt sau đổi tin trong cùng một nhóm.
- Hai nhóm cách nhau tối thiểu 30 giây, có thể tăng trong Cài đặt.
- Bản AI làm mất hoặc thêm con số so với tin gốc sẽ bị loại; khi đó phần mềm đăng nguyên tin gốc.
- Khi Facebook hạn chế hoặc đòi xác minh, tài khoản đó ngừng đăng ngay và chờ người dùng xử lý.
- Bài bị ngắt giữa chừng được tính là thất bại và không đăng lại, để tránh trùng.
- Email lỗi được gom và gửi mỗi 5 phút.

## Bảo trì
- **Facebook đổi giao diện** (nhiều bài báo "Không thấy ô viết bài"): sửa `worker/nhan-dien.js`, chép sang máy trạm rồi khởi động lại máy.
- **Sửa `Code.gs`**: dán lại vào Apps Script, rồi **Quản lý các lần triển khai > Chỉnh sửa > Phiên bản mới**. Địa chỉ `/exec` giữ nguyên.
- **Lộ mã kết nối**: xoá thuộc tính `KET_NOI` trong Cài đặt dự án Apps Script, chạy lại `caiDatLanDau`, rồi cài lại máy trạm và đổi secret `MA_KET_NOI`.

## Kiểm thử
```bash
cd worker && npm install && cd .. && node --test test/*.test.js
```
Kiểm thử dùng Facebook và Google giả lập, không đăng bài thật.

## Rủi ro cần biết
Meta đã gỡ API đăng bài vào nhóm từ năm 2024, nên phần mềm điều khiển trình duyệt. Meta không cho phép thao tác tự động khi chưa được đồng ý, vì vậy tài khoản có thể bị hạn chế hoặc khoá dù đã giãn cách. Chỉ đăng vào nhóm cho phép đăng tin và nên bắt đầu với ít nhóm.
