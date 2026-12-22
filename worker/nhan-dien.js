// Dấu hiệu nhận diện trên giao diện Facebook. Khi Facebook đổi giao diện, chỉ cần sửa file này.
export const NHAN_DIEN = {
  moSoanBai: /bạn viết gì đi|bạn đang nghĩ gì|viết gì đó|tạo bài viết công khai|write something|what's on your mind|create a public post/i,
  nutAnh: /ảnh\/video|photo\/video/i,
  nutDang: /^(đăng|post)$/i,
  choDuyet: /bài viết (của bạn )?đang chờ|đang chờ (quản trị viên )?phê duyệt|đã gửi.{0,40}phê duyệt|post is pending|submitted for (admin )?approval/i,
  biChan: /tạm thời bị chặn|bị hạn chế|không thể sử dụng tính năng này|temporarily blocked|can't use this feature|restricted from posting|account restricted/i,
  trangKhoa: /\/checkpoint|\/login|\/two_step_verification/i,
};
