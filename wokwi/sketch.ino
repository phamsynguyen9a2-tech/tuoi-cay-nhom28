/*
  =============================================================================
  TRƯỜNG ĐẠI HỌC CÔNG THƯƠNG TP.HCM (HUIT) - KHOA CÔNG NGHỆ THÔNG TIN
  ĐỀ TÀI #20: HỆ THỐNG TƯỚI CÂY TỰ ĐỘNG THEO ĐỘ ẨM ĐẤT (NHÓM 28)
  Tầng 1 – Sensing/Embedded: ESP32 DevKit V1 mô phỏng trên Wokwi
  -----------------------------------------------------------------------------
  - Mỗi 3 giây đọc cảm biến (biến trở GPIO34), đổi ADC sang % độ ẩm theo hai
    mốc hiệu chỉnh ADC_DRY / ADC_WET, gửi JSON lên n28/sensor/soil_moisture.
  - Nhận lệnh bơm/van dạng {"action":"ON"|"OFF"|"OPEN"|"CLOSE"}, bật/tắt relay
    và servo, rồi gửi trạng thái thật lên n28/actuator/pump/status (ACK).
  - ESP32 KHÔNG tự quyết định tưới: luật hai ngưỡng chạy ở Node-RED để đổi
    ngưỡng trên giao diện mà không phải nạp lại firmware.
  - An toàn tại chỗ: bơm chạy liên tục quá 5 phút thì tự ngắt, kể cả khi mất mạng.
  =============================================================================
*/

#include <WiFi.h>
#include <PubSubClient.h>

// 1. CẤU HÌNH CHÂN PHẦN CỨNG (PINOUT)
const int PIN_SOIL_SENSOR = 34;   // Biến trở cảm biến độ ẩm đất (GPIO34)
const int PIN_RELAY_PUMP  = 26;   // Relay máy bơm nước (GPIO26)
const int PIN_SERVO_VALVE = 18;   // Servo van xả nước (GPIO18)
const int PIN_LED_STATUS  = 2;    // LED xanh báo trạng thái MQTT (GPIO2)

const int RELAY_ON  = HIGH;
const int RELAY_OFF = LOW;

// 2. CẤU HÌNH WIFI & MQTT BROKER
const char* WIFI_SSID     = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";
const char* MQTT_BROKER   = "broker.hivemq.com";
const int   MQTT_PORT     = 1883;
const char* DEVICE_ID     = "esp32_soil_01";

const char* TOPIC_TELEMETRY    = "n28/sensor/soil_moisture";
const char* TOPIC_PUMP_CMD     = "n28/actuator/pump/command";
const char* TOPIC_VALVE_CMD    = "n28/actuator/valve/command";
const char* TOPIC_PUMP_STATUS  = "n28/actuator/pump/status";
const char* TOPIC_SYSTEM_ALERT = "n28/system/alert";

// 3. THÔNG SỐ VẬN HÀNH
const unsigned long TELEMETRY_INTERVAL_MS = 3000;   // Gửi gói tin MQTT mỗi 3 giây
const unsigned long RECONNECT_INTERVAL_MS = 4000;   // Thử kết nối lại MQTT mỗi 4 giây
const unsigned long PUMP_MAX_DURATION_MS  = 300000; // Fail-safe: 5 phút (300,000 ms)

// 4. HIỆU CHỈNH CẢM BIẾN: giá trị ADC khi đất khô hẳn (0%) và khi ướt hẳn (100%).
//    Biến trở trên Wokwi dùng toàn dải nên để 4095 / 0; mạch thật cần đo lại 2 số này.
const int ADC_DRY = 4095;
const int ADC_WET = 0;

WiFiClient espClient;
PubSubClient client(espClient);

bool pumpState = false;           // false = TẮT, true = BẬT
int  valveAngle = 0;              // 0 độ = Đóng, 90 độ = Mở
unsigned long pumpStartTime = 0;
unsigned long lastTelemetryTime = 0;
unsigned long lastReconnectTime = 0;

// Điều khiển góc quay Servo khi đổi trạng thái
void writeServoAngle(int angle) {
  valveAngle = constrain(angle, 0, 180);
  int pulseWidthUs = map(valveAngle, 0, 180, 544, 2400);
  for (int i = 0; i < 6; i++) {
    digitalWrite(PIN_SERVO_VALVE, HIGH);
    delayMicroseconds(pulseWidthUs);
    digitalWrite(PIN_SERVO_VALVE, LOW);
    delay(15);
  }
}

void publishPumpStatus(const char* triggerSource) {
  if (!client.connected()) return;
  char buffer[256];
  snprintf(buffer, sizeof(buffer),
           "{\"dev_id\":\"%s\",\"state\":\"%s\",\"valve_deg\":%d,\"trigger\":\"%s\",\"rssi\":%d,\"uptime_s\":%lu}",
           DEVICE_ID, pumpState ? "ON" : "OFF", valveAngle, triggerSource,
           (int)WiFi.RSSI(), millis() / 1000);
  client.publish(TOPIC_PUMP_STATUS, buffer);
  Serial.print(">>> [MQTT ACK] ");
  Serial.println(buffer);
}

void publishAlert(const char* alertType, float value, const char* msg) {
  if (!client.connected()) return;
  char buffer[256];
  snprintf(buffer, sizeof(buffer),
           "{\"dev_id\":\"%s\",\"type\":\"%s\",\"value\":%.1f,\"msg\":\"%s\",\"uptime_s\":%lu}",
           DEVICE_ID, alertType, value, msg, millis() / 1000);
  client.publish(TOPIC_SYSTEM_ALERT, buffer);
  Serial.print("⚠️  [MQTT ALERT] ");
  Serial.println(buffer);
}

void setPumpState(bool turnOn, const char* triggerSource) {
  pumpState = turnOn;
  if (pumpState) {
    digitalWrite(PIN_RELAY_PUMP, RELAY_ON);
    writeServoAngle(90);
    pumpStartTime = millis();
    Serial.printf(">>> [ACTUATOR] RELAY ON (Bơm BẬT) | SERVO 90° (Mở van) | Nguồn: %s\n", triggerSource);
  } else {
    digitalWrite(PIN_RELAY_PUMP, RELAY_OFF);
    writeServoAngle(0);
    pumpStartTime = 0;
    Serial.printf(">>> [ACTUATOR] RELAY OFF (Bơm TẮT) | SERVO 0° (Đóng van) | Nguồn: %s\n", triggerSource);
  }
  publishPumpStatus(triggerSource);
}

// Lấy giá trị của một khóa trong JSON một tầng, ví dụ key = "action" với
// {"action":"ON","source":"DASHBOARD"} trả về "ON". Không có khóa thì trả "".
String readJsonValue(const String& json, const char* key) {
  String pattern = String("\"") + key + "\"";
  int k = json.indexOf(pattern);
  if (k < 0) return "";
  int i = json.indexOf(':', k + pattern.length());
  if (i < 0) return "";
  i++;
  while (i < (int)json.length() && json.charAt(i) == ' ') i++;
  if (i < (int)json.length() && json.charAt(i) == '"') {
    int end = json.indexOf('"', i + 1);
    return (end < 0) ? String("") : json.substring(i + 1, end);
  }
  int end = i;
  while (end < (int)json.length() && json.charAt(end) != ',' && json.charAt(end) != '}') end++;
  String value = json.substring(i, end);
  value.trim();
  return value;
}

// Lấy từ lệnh (viết hoa): ưu tiên khóa action, sau đó state, cmd;
// payload dạng chữ đơn giản (ON, off, 1, 0...) thì dùng nguyên chuỗi.
String getCommandWord(const String& msg) {
  String cmd = readJsonValue(msg, "action");
  if (cmd.length() == 0) cmd = readJsonValue(msg, "state");
  if (cmd.length() == 0) cmd = readJsonValue(msg, "cmd");
  if (cmd.length() == 0 && msg.indexOf('{') < 0) cmd = msg;
  cmd.trim();
  cmd.toUpperCase();
  return cmd;
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  char message[length + 1];
  memcpy(message, payload, length);
  message[length] = '\0';

  Serial.printf("\n<<< [MQTT DOWNLINK] Topic: %s | Payload: %s\n", topic, message);

  String msgStr = String(message);
  String cmd = getCommandWord(msgStr);            // ON / OFF / OPEN / CLOSE ...
  String source = readJsonValue(msgStr, "source");
  if (source.length() == 0) source = "UI_RULE";

  if (strcmp(topic, TOPIC_PUMP_CMD) == 0) {
    if (cmd == "ON" || cmd == "START" || cmd == "1" || cmd == "TRUE") {
      setPumpState(true, source.c_str());
    } else if (cmd == "OFF" || cmd == "STOP" || cmd == "0" || cmd == "FALSE") {
      setPumpState(false, source.c_str());
    } else {
      Serial.println("!!! [MQTT] Bỏ qua lệnh bơm không hợp lệ (không gửi ACK).");
    }
  } else if (strcmp(topic, TOPIC_VALVE_CMD) == 0) {
    if (cmd == "OPEN" || cmd == "ON" || cmd == "1") {
      writeServoAngle(90);
      publishPumpStatus("VALVE_CMD");
    } else if (cmd == "CLOSE" || cmd == "OFF" || cmd == "0") {
      writeServoAngle(0);
      publishPumpStatus("VALVE_CMD");
    } else {
      Serial.println("!!! [MQTT] Bỏ qua lệnh van không hợp lệ.");
    }
  }
}

int readSmoothedADC() {
  long sum = 0;
  for (int i = 0; i < 10; i++) sum += analogRead(PIN_SOIL_SENSOR);
  return (int)(sum / 10);
}

float getMoisturePct(int rawADC) {
  // Nội suy tuyến tính giữa 2 mốc; với 4095 / 0 chính là 100 - ADC / 4095 * 100
  float pct = (float)(ADC_DRY - rawADC) / (float)(ADC_DRY - ADC_WET) * 100.0;
  return constrain(round(pct * 10.0) / 10.0, 0.0, 100.0);
}

void publishTelemetryData() {
  int rawADC = readSmoothedADC();
  float moisturePct = getMoisturePct(rawADC);

  char buffer[256];
  snprintf(buffer, sizeof(buffer),
           "{\"dev_id\":\"%s\",\"moisture_pct\":%.1f,\"raw_adc\":%d,\"pump_state\":\"%s\",\"uptime_s\":%lu}",
           DEVICE_ID, moisturePct, rawADC, pumpState ? "ON" : "OFF", millis() / 1000);

  if (client.connected()) {
    client.publish(TOPIC_TELEMETRY, buffer);
  }
  Serial.printf(">>> [TELEMETRY] Độ ẩm: %.1f%% (ADC: %d) | Bơm: %s | MQTT: %s\n",
                moisturePct, rawADC, pumpState ? "ON" : "OFF",
                client.connected() ? "ONLINE" : "OFFLINE");

  if (moisturePct < 20.0 && !pumpState) {
    publishAlert("LOW_MOISTURE", moisturePct, "Dat qua kho nguy cap (< 20%)! Can tuoi ngay.");
  }
}

void checkLocalFailSafe() {
  if (pumpState && (millis() - pumpStartTime >= PUMP_MAX_DURATION_MS)) {
    float ranSec = (float)(millis() - pumpStartTime) / 1000.0;  // tính trước khi setPumpState() xóa mốc
    Serial.println("\n🚨 [FAIL-SAFE] Bơm chạy quá 5 phút! Tự động ngắt khẩn cấp.");
    setPumpState(false, "FAILSAFE_TIMEOUT");
    publishAlert("TIMEOUT_FORCE_STOP", ranSec, "Cuong buc ngat bom do chay qua 5 phut!");
  }
}

void setupWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Đang kết nối Wi-Fi Wokwi-GUEST: ");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 30) {
    delay(250);
    Serial.print(".");
    tries++;
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("\n✅ Wi-Fi OK! IP: ");
    Serial.println(WiFi.localIP());
  }
}

bool connectMQTT() {
  if (WiFi.status() != WL_CONNECTED) {
    setupWiFi();
    if (WiFi.status() != WL_CONNECTED) return false;
  }
  if (client.connected()) {
    digitalWrite(PIN_LED_STATUS, HIGH);
    return true;
  }

  String clientId = "n28_esp32_soil_" + String(random(0xffff), HEX);
  Serial.print("Đang kết nối MQTT Broker (broker.hivemq.com:1883)... ");
  if (client.connect(clientId.c_str())) {
    Serial.println("✅ THÀNH CÔNG! (Đèn xanh GPIO2 đã BẬT)");
    digitalWrite(PIN_LED_STATUS, HIGH);
    client.subscribe(TOPIC_PUMP_CMD);
    client.subscribe(TOPIC_VALVE_CMD);
    publishAlert("SYSTEM_ONLINE", 1.0, "ESP32 da online va san sang.");
    return true;
  } else {
    Serial.printf("❌ Thất bại, rc=%d\n", client.state());
    digitalWrite(PIN_LED_STATUS, LOW);
    return false;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY_PUMP, OUTPUT);
  pinMode(PIN_SERVO_VALVE, OUTPUT);
  pinMode(PIN_LED_STATUS, OUTPUT);
  digitalWrite(PIN_RELAY_PUMP, RELAY_OFF);
  digitalWrite(PIN_LED_STATUS, LOW);

  Serial.println("\n=======================================================");
  Serial.println("  NHÓM 28 - ĐỀ TÀI #20: TƯỚI CÂY TỰ ĐỘNG THEO ĐỘ ẨM ĐẤT ");
  Serial.println("=======================================================");

  writeServoAngle(0);

  client.setServer(MQTT_BROKER, MQTT_PORT);
  client.setCallback(mqttCallback);
  client.setBufferSize(512);
  client.setKeepAlive(60);

  setupWiFi();
  connectMQTT();
}

void loop() {
  unsigned long now = millis();

  if (!client.connected()) {
    digitalWrite(PIN_LED_STATUS, LOW);
    if (now - lastReconnectTime >= RECONNECT_INTERVAL_MS) {
      lastReconnectTime = now;
      connectMQTT();
    }
  } else {
    digitalWrite(PIN_LED_STATUS, HIGH);
    client.loop();
  }

  if (now - lastTelemetryTime >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryTime = now;
    publishTelemetryData();
  }

  checkLocalFailSafe();
  delay(10);
}
