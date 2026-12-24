# Mai Home Auto

Phần mềm đăng tin bất động sản lên các nhóm Facebook đã chọn: https://dangtin.maihome.net

| Phần | Chạy ở đâu | Nhiệm vụ |
|---|---|---|
| Giao diện (`index.html`, `assets/`) | GitHub Pages | Điều khiển, soạn tin, xem báo cáo trên máy tính và điện thoại |
| Bộ não (`backend/Code.gs`) | Apps Script gắn với Google Sheet | Phân quyền, lịch, gọi Gemini, chia bài, gửi email lỗi, báo cáo |
| Tiện ích Chrome (`extension/`, tải qua `tien-ich.zip`) | Chrome đang đăng nhập Facebook | Đăng bài bằng chính phiên Facebook đó, không cần đăng nhập lại |
| Máy trạm (`worker/`, tuỳ chọn) | Một máy tính Windows luôn bật | Đăng bài bằng cửa sổ Chrome riêng |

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

### 3. Đăng nhập bằng tên và mật khẩu (tuỳ chọn)
Trong tab `Users` của Google Sheet, điền **Tên đăng nhập** và **Mật khẩu** (ít nhất 8 ký tự) vào dòng của người đó. Cột Email vẫn phải có, để biết ai đăng và gửi email báo lỗi.
- Trong vòng 5 phút, mật khẩu trên Sheet tự đổi thành mã băm `mh1$...`. Quên thì gõ đè mật khẩu mới.
- Đổi hoặc xoá mật khẩu thì các máy đã vào bằng mật khẩu cũ bị đăng xuất. Sai 5 lần thì tạm khoá tên đó 15 phút, Gmail vẫn vào được.
- Bản cũ chưa có hai cột này: sau khi cập nhật `Code.gs`, cột tự xuất hiện trong 5 phút.

### 4. Gemini
Nhập key trong mục **Cài đặt** của phần mềm, hoặc dùng GitHub Secrets:
1. **Settings > Secrets and variables > Actions**: tạo `GEMINI_API_KEY`, `GEMINI_MODEL`, `MA_KET_NOI`.
2. **Actions > Đồng bộ Gemini > Run workflow**. Chạy lại mỗi khi sửa secret.

Nơi nào lưu sau cùng thì giá trị đó được dùng.

### 5. Tiện ích Chrome (cách nên dùng)
1. Trên Chrome máy tính đang đăng nhập Facebook, mở https://dangtin.maihome.net > **Tài khoản FB**, tải tiện ích và giải nén vào thư mục cố định.
2. Mở `chrome://extensions`, bật **Chế độ dành cho nhà phát triển**, bấm **Tải tiện ích đã giải nén** và chọn thư mục đó.
3. Tải lại trang, đặt tên gợi nhớ, bấm **Kết nối Facebook này**.

Mỗi hồ sơ Chrome dùng một Facebook. Muốn thêm Facebook khác thì tạo hồ sơ Chrome mới và làm lại. Khi đăng, Chrome phải đang mở; mỗi bài mở một cửa sổ nhỏ rồi tự đóng. Máy không được ngủ.

### 6. Máy trạm (chỉ khi muốn dùng cửa sổ đăng nhập riêng)
1. Trên máy Windows luôn bật: tải repo bằng **Code > Download ZIP** và giải nén vào thư mục cố định.
2. Chạy `worker/cai-dat.bat`, dán mã kết nối.
3. Tắt chế độ ngủ của máy và giữ phiên Windows đăng nhập (khoá màn hình vẫn được).

Chỉ cài trên **một** máy. Nhật ký và ảnh chụp bài lỗi nằm trong `%LOCALAPPDATA%\MaiHomeAuto`.

## Cách hoạt động
- Bấm **Bắt đầu đăng bài**: AI soạn sẵn từng bài, người dùng sửa, bỏ hoặc duyệt rồi phần mềm mới đăng. **Duyệt, chờ lịch** giữ các bài đã duyệt cho lịch gần nhất, dùng một lần. **Đăng ngay không chờ duyệt** (cạnh nút Bắt đầu, hoặc nút Đăng luôn ở trang duyệt khi AI đang viết): người dùng xác nhận tin gốc và danh sách nhóm, máy chủ viết từng bài ngay trước lúc đăng; AI lỗi hoặc sai số liệu thì dùng tin gốc. Bài đăng qua tiện ích Chrome phải qua một trong hai cách này.
- Nội dung mục **Hướng dẫn** nằm ở `assets/huong-dan.js`.
- Mỗi lượt đăng một bài vào mỗi nhóm đã chọn, thứ tự nhóm ngẫu nhiên. Tài khoản xoay vòng; mỗi nhóm nhận ngẫu nhiên một trong các tin đăng đã chọn. Tối đa 10 tài khoản Facebook, không giới hạn số tin đăng.
- **Thử lại bài lỗi**: đăng hết danh sách, mỗi bài lỗi được thử lại đúng 1 lần, không tính thêm vào số bài trong ngày; chỉ lần cuối mới ghi thất bại và gửi email. Lỗi không rõ bài đã lên chưa (Facebook không xác nhận, bị ngắt giữa chừng) thì tiện ích tìm bài trong nhóm trước, thấy thì tính là đã đăng, không kiểm tra được thì không đăng lại. Không thử lại khi tài khoản bị hạn chế; trường hợp không rõ cũng không thử lại nếu bài dùng nguyên tin gốc hoặc đang ở lượt lặp.
- **Lặp lại** (Cài đặt): hết một lượt, phần mềm nghỉ 30-240 phút rồi đăng lại đúng các bài đã duyệt vào đúng nhóm, 1-10 lần. Bấm Dừng lại để thôi lặp bất cứ lúc nào. Bài thất bại không vào lượt sau. Trong lúc đang lặp, lịch đăng khác phải chờ, quá 60 phút thì tính là lỡ. Chỉ áp dụng cho bài đã duyệt.
- **Số bài đăng tối đa trong 1 ngày** (Cài đặt): mặc định 100, tối đa 300, cộng tất cả tài khoản Facebook, tính cả bài thất bại sau khi đã gửi sang Chrome. Đủ số này thì dừng lượt đăng và dừng lặp, sang ngày mới bấm đăng lại.
- Hai nhóm cách nhau tối thiểu 30 giây, có thể tăng trong Cài đặt.
- Bản AI làm mất hoặc thêm con số so với tin gốc sẽ bị loại; khi đó phần mềm đăng nguyên tin gốc.
- Khi Facebook hạn chế hoặc đòi xác minh, tài khoản đó ngừng đăng ngay và chờ người dùng xử lý.
- Email lỗi được gom và gửi mỗi 5 phút.

## Bảo trì
- **Facebook đổi giao diện** (nhiều bài báo "Không thấy ô viết bài"): sửa `extension/facebook.js` và `worker/nhan-dien.js` giống nhau, chạy `python3 test/dong-goi.py`, rồi cập nhật thư mục tiện ích và bấm tải lại trong `chrome://extensions`. Máy trạm thì chép file sang và khởi động lại.
- **Nộp Chrome Web Store**: xem `store/HUONG-DAN-NOP.md`. Chụp lại ảnh nộp: `node test/anh-store.js`.
- **Sửa `Code.gs`**: dán lại vào Apps Script, rồi **Quản lý các lần triển khai > Chỉnh sửa > Phiên bản mới**. Địa chỉ `/exec` giữ nguyên.
- **Lộ mã kết nối**: xoá thuộc tính `KET_NOI` trong Cài đặt dự án Apps Script, chạy lại `caiDatLanDau`, rồi cài lại máy trạm và đổi secret `MA_KET_NOI`.

## Kiểm thử
```bash
cd worker && npm install && cd .. && node --test test/*.test.js
```
Kiểm thử dùng Facebook và Google giả lập, không đăng bài thật.

## Rủi ro cần biết
Meta đã gỡ API đăng bài vào nhóm từ năm 2024, nên phần mềm điều khiển trình duyệt. Meta không cho phép thao tác tự động khi chưa được đồng ý, vì vậy tài khoản có thể bị hạn chế hoặc khoá dù đã giãn cách. Chỉ đăng vào nhóm cho phép đăng tin và nên bắt đầu với ít nhóm.
