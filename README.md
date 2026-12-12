# Hệ thống tưới cây tự động theo độ ẩm đất – Nhóm 28

Đề tài #20 môn IoT: ESP32 đo độ ẩm đất, gửi dữ liệu qua MQTT; Node-RED quyết định bật/tắt bơm theo hai ngưỡng; người dùng theo dõi và điều khiển trên Dashboard web hoặc Telegram Bot.

## Kiến trúc 4 tầng

| Tầng | Thành phần | Nhiệm vụ |
|---|---|---|
| 1. Thiết bị | ESP32 trên Wokwi, biến trở (thay cảm biến), relay, servo, LED | Đo độ ẩm 3 s/lần, bật/tắt bơm theo lệnh, tự ngắt sau 5 phút |
| 2. Mạng | Wi-Fi + MQTT (broker.hivemq.com:1883) | Chuyển dữ liệu và lệnh qua các topic `n28/...` |
| 3. Xử lý | Node.js + Node-RED (`src/controller.js`) | Luật hai ngưỡng, chờ xác nhận (ACK), các lớp an toàn, nhật ký |
| 4. Ứng dụng | Dashboard 2 (FlowFuse) + Telegram Bot | Hiển thị, điều khiển, cảnh báo |

Các topic MQTT:

| Topic | Chiều | Nội dung |
|---|---|---|
| `n28/sensor/soil_moisture` | ESP32 → Node-RED | Độ ẩm (%), giá trị ADC, trạng thái bơm |
| `n28/actuator/pump/command` | Node-RED → ESP32 | Lệnh `ON` / `OFF` kèm `command_id` |
| `n28/actuator/pump/status` | ESP32 → Node-RED | Trạng thái bơm thật (dùng làm ACK) |
| `n28/actuator/valve/command` | Node-RED → ESP32 | Mở / đóng van |
| `n28/system/alert` | ESP32 → Node-RED | Cảnh báo `LOW_MOISTURE`, `TIMEOUT_FORCE_STOP` |

Luật tự động: độ ẩm dưới 35% thì bật bơm, từ 60% trở lên thì tắt bơm, ở giữa thì giữ nguyên trạng thái để bơm không bật/tắt liên tục.

## Cấu trúc thư mục

```
src/            Máy chủ: server.js (Express + Node-RED nhúng), controller.js (bộ điều khiển),
                mqtt-adapter.js (kết nối MQTT), telegram.js (bot), build-flow.js, check.js
giao-dien/      bang-dieu-khien.vue – giao diện Dashboard
node-red/       Luồng Node-RED và quy tắc mẫu
wokwi/          sketch.ino, diagram.json, libraries.txt – mạch ESP32 trên Wokwi
kiem-thu/       Kiểm thử tự động (node --test)
tai-lieu/       Kết quả kiểm thử, biên bản mẫu, ảnh giao diện
cau-hinh.mau.json   Cấu hình mẫu (không có token)
```

## Cách chạy

Cần Node.js 22.9 trở lên (khuyên dùng Node.js 24 LTS).

1. Chạy `CAI_DAT_LAN_DAU.bat` một lần. File này tạo `cau-hinh.json` từ `cau-hinh.mau.json` (nếu chưa có) rồi cài thư viện bằng `npm ci`.
2. Chạy `CHAY_DEMO.bat`, sau đó mở:
   - Dashboard: http://localhost:1880/vuon/tuoi-cay
   - Sơ đồ Node-RED: http://localhost:1880/so-do
3. Mặc định hệ thống chạy ở chế độ **mô phỏng** (không cần phần cứng). Để dùng mạch thật trên Wokwi: mở dự án Wokwi (link trong `HUONG_DAN_DEMO_DA_FIX.md`) hoặc tạo dự án mới từ thư mục `wokwi/`, bấm Play, rồi trên Dashboard chọn nguồn dữ liệu **Wokwi / MQTT**.

Trên macOS/Linux: `cp cau-hinh.mau.json cau-hinh.json`, `npm ci`, `npm start`.

## Cấu hình Telegram Bot (không bắt buộc)

Mở `cau-hinh.json` (file này đã nằm trong `.gitignore`, không bị đưa lên GitHub) và điền:

| Khóa | Ý nghĩa |
|---|---|
| `telegram.token` | Token lấy từ @BotFather |
| `telegram.username` | Tên bot, ví dụ `ten_bot_cua_ban_bot` |
| `telegram.allowedUserIds` | Danh sách Telegram user ID được ra lệnh; `"*"` là cho phép tất cả |

Để trống token thì hệ thống vẫn chạy, chỉ không bật bot. Các lệnh: `/start`, `/help`, `/status`, `/pump_on`, `/pump_off`, `/auto`, `/manual`.

**Không commit `cau-hinh.json` và không dán token vào mã nguồn.**

## Kiểm thử

```
npm test
```

Lần chạy gần nhất: 12/16 bài đạt. 4 bài chưa đạt (số 6, 9, 10, 11) được viết cho thiết kế cũ trước ngày 16/10 và cần viết lại theo thiết kế hiện tại.

## Hạn chế

- Broker công cộng, không mật khẩu, không mã hóa; chỉ phù hợp để demo.
- Ngưỡng tưới chỉ lưu trong bộ nhớ, khởi động lại sẽ về mặc định 35% / 60%.
- Mới chạy trên mô phỏng (Wokwi), chưa thử phần cứng thật.

## Thành viên

- Phạm Sỹ Nguyên (nhóm trưởng) – Tầng 1: mạch Wokwi, firmware ESP32, quy ước topic và JSON
- Phan Cao Trọng Nghĩa – Tầng 2, 3: broker, topic MQTT, luồng Node-RED, luật hai ngưỡng, an toàn, nhật ký
- Võ Quang Trãi – Tầng 4: Dashboard, cài ngưỡng, điều khiển thủ công, Telegram Bot
