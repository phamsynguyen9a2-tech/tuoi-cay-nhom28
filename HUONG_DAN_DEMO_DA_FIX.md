# HƯỚNG DẪN CHẠY DEMO BUỔI 4 - NHÓM 28 (ĐÃ FIX FULL LỖI)

## 1. Các thành phần trong bộ Full Source này
- `src/` : Mã nguồn Server Node-RED + Bộ điều khiển trung tâm + Kết nối MQTT HiveMQ + Kết nối Telegram Bot (đã vá toàn bộ lỗi tối 16/10).
- `giao-dien/bang-dieu-khien.vue` : Giao diện Dashboard điều khiển tưới cây.
- `node-red/` : Sơ đồ luồng Node-RED (`luong-quang-trai.json`, `bo-sung-che-do-cho-nghia.json`, `quy-tac-mau-cho-nghia.js`).
- `wokwi/` : Mã nguồn mạch ESP32 trên Wokwi (`sketch.ino`, `diagram.json` đã sửa lỗi `"dependencies": {}`, `libraries.txt`).
- `cau-hinh.json` (tạo từ `cau-hinh.mau.json`, không đưa lên GitHub) : Cấu hình cổng `1880`, MQTT (`broker.hivemq.com:1883`, prefix `n28`) và Telegram Bot (`@quangtrai_tuoicay28_bot`, đã mở quyền `"*"` cho mọi thành viên trong nhóm).

## 2. Danh sách các lỗi đã sửa sẵn trong bản này
1. **`src/mqtt-adapter.js`**:
   - Xóa ký tự thừa `};S` ở cuối file gây crash `ReferenceError: S is not defined`.
   - Chặn sự kiện `error` từ phiên MQTT cũ đã ngắt kết nối ghi đè trạng thái của phiên MQTT mới.
2. **`src/controller.js`**:
   - Cho phép nhận gói xác nhận ACK (`n28/actuator/pump/status`) từ Wokwi khi không có trường `command_id` (tránh lỗi báo *"Chưa nhận được xác nhận sau 5 giây"* và khóa bơm).
   - Sửa vòng lặp vô tận khi chạm giới hạn an toàn 300 giây.
   - Cho phép chuyển đổi trực tiếp giữa `Mô phỏng` và `Wokwi / MQTT` ở mục 05 không bị kẹt.
3. **`src/telegram.js` & `cau-hinh.json`**:
   - Cho phép mọi tài khoản Telegram của thành viên nhóm gửi `/start` để điều khiển Bot (`"allowedUserIds": [<TELEGRAM_USER_ID>, "*"]`).
4. **`wokwi/diagram.json`**:
   - Đổi `"dependencies": { "PubSubClient": "2.8" }` thành `"dependencies": {}` để bấm nút Play trên Wokwi không bị xoay vòng rồi tự tắt.

## 3. Cách chạy Demo (4 bước)
1. **Chạy Server & Giao diện Web:**
   - Nếu dùng bản Gọn Nhẹ (chưa có thư mục `node_modules`): Chạy `CAI_DAT_LAN_DAU.bat` một lần đầu tiên.
   - Nhấp đúp vào `CHAY_DEMO.bat` -> Trình duyệt tự mở http://localhost:1880/vuon/tuoi-cay (Sơ đồ Node-RED tại http://localhost:1880/so-do).
2. **Chạy mạch Wokwi:**
   - Mở https://wokwi.com/projects/478021216608139265 (đảm bảo `diagram.json` đã để `"dependencies": {}` như trong thư mục `wokwi/`) -> Bấm nút **Play**.
3. **Kết nối Web với Wokwi:**
   - Trên giao diện Web, ở mục **05 — Nguồn dữ liệu**, bấm chọn **`Wokwi / MQTT`**.
4. **Kết nối Telegram Bot:**
   - Mở https://web.telegram.org/k/#@quangtrai_tuoicay28_bot -> Gửi `/start`, sau đó dùng `/status`, `/pump_on`, `/pump_off`, `/auto`, `/manual`.
