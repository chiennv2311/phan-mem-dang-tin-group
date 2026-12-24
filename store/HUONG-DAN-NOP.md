# Nộp tiện ích lên Chrome Web Store

Nhiệm vụ của hồ sơ: để Google hiểu đúng tiện ích làm gì, dùng quyền nào, và người dùng chủ động duyệt tin, chọn nhóm trước khi đăng.

## 1. Tạo tài khoản nhà phát triển (một lần)
1. Dùng Gmail riêng cho phần mềm, đã bật xác minh 2 bước.
2. Mở https://chrome.google.com/webstore/devconsole, đồng ý điều khoản và trả phí đăng ký (khoảng 5 USD).
3. Mục **Account**: điền tên nhà phát hành, email liên hệ và xác minh email. Email này hiện công khai.
4. Vẫn ở **Account**, thêm Gmail của người dùng thử vào **Trusted testers**.

## 2. Tải gói lên
Bấm **New item**, chọn `store/mai-home-auto-store.zip`.

## 3. Tab Store listing
- **Language:** Vietnamese. **Category:** Tools hoặc Workflow & Planning.
- **Description:** chép phần dưới.

> Mai Home Auto giúp người làm bất động sản đăng tin của mình lên các nhóm Facebook đã tham gia.
>
> Cách dùng:
> 1. Soạn tin đăng và ảnh trên dangtin.maihome.net.
> 2. Chọn nhóm muốn đăng.
> 3. Xem, sửa hoặc bỏ từng bài nháp rồi bấm Duyệt; hoặc xác nhận Đăng luôn để AI viết lại từng bài ngay trước lúc đăng.
> 4. Tiện ích mở cửa sổ Facebook và lần lượt đăng vào đúng các nhóm đã chọn. Có thể tạm dừng hoặc dừng bất cứ lúc nào.
>
> Cần tài khoản được cấp quyền trên dangtin.maihome.net. Tiện ích tự động thao tác trên trang Facebook của bạn; hãy tuân thủ quy định của Facebook và nội quy từng nhóm.
>
> Mai Home Auto là sản phẩm độc lập, không thuộc và không được Meta hay Facebook bảo trợ.

- **Store icon:** `store/icon-128.png`
- **Screenshots:** `store/anh-1.png` đến `store/anh-5.png`
- **Small promo tile:** `store/quang-ba-440x280.png`
- **Homepage URL:** https://dangtin.maihome.net

## 4. Tab Privacy
**Single purpose**
> Publish the user's own real estate posts to the Facebook groups the user has selected, after the user confirms.

**Permission justification**

| Ô | Nội dung |
|---|---|
| alarms | Checks every 30 seconds whether the user has confirmed posts waiting to be published. |
| storage | Stores the connection key and the connected Facebook user ID on this device. |
| scripting | Runs the packaged script in the Facebook window opened by the extension, to fill in and submit the post the user confirmed, or to list the user's groups when they start a scan. |
| offscreen | Keeps requests to our server alive when they take longer than the service worker lifetime. |
| Host permissions | facebook.com: publish the posts the user confirmed and list the user's groups. script.google.com and script.googleusercontent.com: our backend (Google Apps Script) and its redirect target. The content script on dangtin.maihome.net connects our web app with the extension. |

**Remote code:** chọn **No, I am not using remote code**.

**Data usage**, tích: **Personally identifiable information** (UID Facebook) và **Website content** (tên nhóm, thông báo lỗi, bài đăng). Tích cả 3 cam kết ở cuối.

**Privacy policy URL:** https://dangtin.maihome.net/quyen-rieng-tu.html

## 5. Tab Distribution
- **Visibility:** Private, chọn nhóm Trusted testers.
- **Regions:** Vietnam.

## 6. Tab Test instructions
Trang web chỉ cho Gmail được cấp quyền, và mọi người dùng đều là quản trị. **Không cấp tài khoản vào dữ liệu thật cho người duyệt.** Quay một video màn hình 1-2 phút (chọn nhóm, sửa một bài, bấm Duyệt, bài được đăng), để YouTube ở chế độ Không công khai, rồi dán:

> The web app is restricted to authorized accounts. Demo video of the full flow: [LINK VIDEO]
> The user writes the source post and selects the groups. They can then either review, edit or remove each AI-reworded draft and click Approve, or confirm "Post now without review", in which case each draft is reworded by AI just before it is published; drafts whose numbers differ from the source post are discarded and the source post is used. Nothing is published until the user confirms, and only to the selected groups. If you need live access, please contact us and we will prepare a separate demo workspace.

Nếu Google đòi vào thử, cần dựng một bản riêng với dữ liệu mẫu.

## 7. Gửi duyệt
Bấm **Submit for review**. Nếu bị từ chối, email của Google sẽ ghi mã vi phạm; sửa theo đúng mã đó.

## 8. Sau khi được duyệt
1. Dán link tiện ích vào `STORE_URL` trong `config.js`.
2. Trên từng máy: **gỡ bản cài tay trước**, cài bản từ Store, rồi kết nối lại Facebook. Không để hai bản cùng chạy.
3. Mỗi lần cập nhật: tăng `version` trong `extension/manifest.json` và `EXT_VERSION` trong `assets/app.js`, chạy `python3 test/dong-goi.py`, tải gói mới lên ở tab **Package** và gửi duyệt.
