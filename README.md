# Holo Addon

Tiện ích Chrome để lưu link vào thư mục và tìm lại trong vài giây. Holo dùng chung bookmark có sẵn của Chrome, nên không phải nhập lại dữ liệu.

## Cài đặt

1. Tải repo này về máy (Code → Download ZIP rồi giải nén, hoặc `git clone`).
2. Mở `chrome://extensions` và bật **Chế độ dành cho nhà phát triển**.
3. Bấm **Tải tiện ích đã giải nén** và chọn thư mục `holo-addon`.

Cần Chrome 123 trở lên. Phím tắt mặc định: `Alt+Shift+H`.

## Tính năng

- **Lưu tab** bằng một cú bấm vào Chưa phân loại, hoặc bấm ▾ để chọn thư mục. Link đã có thì nút hiện **Đã lưu**.
- Tìm theo tên, địa chỉ, thư mục và thẻ. Gõ không dấu hoặc sai một ký tự vẫn ra.
- `@thư-mục` để lọc theo thư mục, `#thẻ` để lọc theo thẻ.
- Dùng phím mũi tên và Enter để mở link, `⌘/Ctrl+Enter` để mở ở tab nền.
- Khi xem thư mục có thư mục con, bấm các nút phía trên danh sách để lọc theo từng thư mục con.
- Kéo thả để sắp xếp thư mục hoặc đưa vào thư mục khác, hoặc chọn thư mục rồi bấm `⌥/Alt+↑ ↓`. Thứ tự này cũng đổi trong bookmark của Chrome.
- Truy cập nhanh, Yêu thích, Gần đây, thư mục nhiều cấp, dạng thẻ và danh sách, giao diện sáng và tối.

## Dữ liệu và quyền riêng tư

- Link và thư mục là bookmark thật của Chrome. Sửa hay xóa trong Holo cũng là sửa hay xóa bookmark.
- Thẻ, link yêu thích và số lần mở chỉ lưu trên máy, sẽ mất khi gỡ tiện ích.
- Holo không có máy chủ. Mục **Lấy ảnh bìa từ trang web** mặc định tắt; khi bật, Holo tự truy cập các trang đã lưu để lấy ảnh.

## Phát triển

Không cần cài gói hay build. Xem giao diện với bookmark giả:

```bash
python3 dev/serve.py
```

Rồi mở <http://localhost:4173/holo-addon/app.html?popup>. Chạy test tìm kiếm trên macOS:

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m dev/search.test.js
```
