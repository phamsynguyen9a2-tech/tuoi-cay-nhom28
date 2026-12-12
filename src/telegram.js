
'use strict';

const wait = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

class Telegram {
  constructor(controller, config, apiOverride) {
    this.c = controller;
    this.cfg = config;
    this.running = false;
    this.generation = 0;
    this.offset = 0;
    this.chatId = null;
    this.apiOverride = apiOverride;
    this.alertTimes = new Map();
    this.aborts = new Set();

    controller.on('alert', alert => {
      this.sendAlert(alert);
    });
  }

  // ========================================
  // HIỂN THỊ LỖI CHI TIẾT
  // ========================================

  printError(stage, err) {
    console.error('\n========== LOI TELEGRAM ==========');
    console.error('Buoc:', stage);
    console.error('Thong bao:', err.message || 'Khong ro');
    console.error('Ma loi:', err.code || 'Khong co');

    if (err.cause) {
      console.error(
        'Nguyen nhan:',
        err.cause.message || 'Khong ro'
      );

      console.error(
        'Ma nguyen nhan:',
        err.cause.code || 'Khong co'
      );
    }

    console.error('==================================\n');
  }

  errorText(err) {
    const code = err.code || err.cause?.code;

    if (code === 401) {
      return 'Token Telegram không hợp lệ hoặc đã bị thu hồi.';
    }

    if (code === 409) {
      return 'Bot đang được chương trình khác sử dụng hoặc có xung đột.';
    }

    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
      return 'Không phân giải được tên miền Telegram. Kiểm tra DNS.';
    }

    if (
      code === 'ETIMEDOUT' ||
      code === 'UND_ERR_CONNECT_TIMEOUT'
    ) {
      return 'Kết nối Telegram quá thời gian. Kiểm tra mạng.';
    }

    if (
      err.message === 'Sai bot'
    ) {
      return 'Tên bot không khớp với token trong cấu hình.';
    }

    if (
      err.name === 'AbortError'
    ) {
      return 'Telegram không phản hồi trong thời gian cho phép.';
    }

    return 'Chưa kết nối được Telegram. Xem lỗi chi tiết trong CMD.';
  }

  // ========================================
  // GỌI TELEGRAM API
  // ========================================

  async api(method, body = {}) {
    if (this.apiOverride) {
      return this.apiOverride(method, body);
    }

    const abort = new AbortController();
    this.aborts.add(abort);

    const timer = setTimeout(() => {
      abort.abort();
    }, 30000);

    try {
      const response = await fetch(
        'https://api.telegram.org/bot' +
          this.cfg.token + '/' + method,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body),
          signal: abort.signal
        }
      );

      const result = await response.json();

      if (!response.ok || !result.ok) {
        const err = new Error(
          result.description ||
          'Telegram không chấp nhận yêu cầu'
        );

        err.code = result.error_code || response.status;

        throw err;
      }

      return result.result;

    } finally {
      clearTimeout(timer);
      this.aborts.delete(abort);
    }
  }

  // ========================================
  // KHỞI ĐỘNG BOT
  // ========================================

  async start() {
    if (this.running) return;

    if (!this.cfg.token) {
      return this.c.feedback(
        'Chưa có token Telegram trong file cấu hình.'
      );
    }

    this.running = true;

    const generation = ++this.generation;

    this.c.telegram.text = 'Đang kết nối...';

    try {
      console.log('[TELEGRAM] Dang kiem tra token...');

      const me = await this.api('getMe');

      if (
        !this.running ||
        generation !== this.generation
      ) return;

      console.log(
        '[TELEGRAM] Bot API hoat dong:',
        '@' + me.username
      );

      if (
        me.username?.toLowerCase() !==
        this.cfg.username?.toLowerCase()
      ) {
        throw new Error('Sai bot');
      }

      console.log(
        '[TELEGRAM] Dang kiem tra webhook...'
      );

      const hook = await this.api('getWebhookInfo');

      if (
        !this.running ||
        generation !== this.generation
      ) return;

      if (hook.url) {
        this.c.telegram.connected = false;
        this.c.telegram.text =
          'Bot đang có webhook ở nơi khác';

        this.running = false;

        console.error(
          '[TELEGRAM] Webhook dang bat. ' +
          'Khong the su dung polling.'
        );

        this.c.log(
          'Telegram',
          this.c.telegram.text
        );

        return;
      }

      console.log(
        '[TELEGRAM] Dang kiem tra tin nhan...'
      );

      // Bỏ qua tin nhắn cũ để tránh thực thi
      // lại lệnh điều khiển bơm trước đó.
      const latest = await this.api(
        'getUpdates',
        {
          offset: -1,
          timeout: 0,
          allowed_updates: ['message']
        }
      );

      if (
        !this.running ||
        generation !== this.generation
      ) return;

      if (latest.length) {
        this.offset =
          latest[latest.length - 1].update_id + 1;
      }

      this.c.telegram = {
        connected: true,
        paired: false,
        text: 'Đã kết nối · hãy gửi /start cho bot'
      };

      this.c.log(
        'Telegram',
        'Đã kết nối bot. Chờ người dùng gửi /start.'
      );

      console.log(
        '[TELEGRAM] KET NOI THANH CONG'
      );

      console.log(
        '[TELEGRAM] Hay gui /start tren Telegram.'
      );

      this.loop(generation);

    } catch (err) {
      if (generation !== this.generation) return;

      this.running = false;
      this.c.telegram.connected = false;
      this.c.telegram.paired = false;

      this.c.telegram.text = this.errorText(err);

      this.printError('Khoi dong bot', err);

      this.c.log(
        'Telegram',
        this.c.telegram.text
      );
    }
  }

  // ========================================
  // NHẬN TIN NHẮN TELEGRAM
  // ========================================

  async loop(generation) {
    while (
      this.running &&
      generation === this.generation
    ) {
      try {
        const updates = await this.api(
          'getUpdates',
          {
            offset: this.offset,
            timeout: 20,
            allowed_updates: ['message']
          }
        );

        if (
          !this.running ||
          generation !== this.generation
        ) break;

        this.c.telegram.connected = true;

        this.c.telegram.text = this.chatId
          ? 'Đã kết nối · đã nhận diện người dùng'
          : 'Đã kết nối · hãy gửi /start cho bot';

        for (const update of updates) {
          this.offset = update.update_id + 1;

          if (update.message) {
            await this.processMessage(
              update.message
            );
          }
        }

      } catch (err) {
        if (
          !this.running ||
          generation !== this.generation
        ) break;

        this.c.telegram.connected = false;
        this.c.telegram.text = this.errorText(err);

        this.printError(
          'Nhan tin nhan Telegram',
          err
        );

        await wait(2500);
      }
    }
  }

  // ========================================
  // KIỂM TRA QUYỀN NGƯỜI DÙNG
  // ========================================

  permitted(message) {
    const allowed = Array.isArray(
      this.cfg.allowedUserIds
    )
      ? this.cfg.allowedUserIds
      : [];

    const validUser =
      allowed.includes('*') ||
      allowed
        .map(String)
        .includes(String(message.from?.id));

    const validChat = this.cfg.chatId
      ? String(message.chat?.id) ===
        String(this.cfg.chatId)
      : message.chat?.type === 'private';

    return validUser && validChat;
  }

  // ========================================
  // NỘI DUNG TRẠNG THÁI HỆ THỐNG
  // ========================================

  statusText() {
    const s = this.c.snapshot();

    return [
      '🌱 TƯỚI CÂY NHÓM 28 — QUANG TRÃI',

      s.source === 'SIM'
        ? '🧪 Nguồn: MÔ PHỎNG'
        : '📡 Nguồn: ESP32 qua MQTT',

      '💧 Độ ẩm: ' +
        (
          s.moisture === null
            ? 'Chưa có số đo'
            : s.moisture + '%'
        ) +
        (!s.online ? ' (số đo cũ)' : ''),

      '🚰 Máy bơm: ' +
        ({
          ON: 'ĐANG BẬT',
          OFF: 'ĐÃ TẮT',
          UNKNOWN: 'CHƯA XÁC ĐỊNH'
        }[s.pump]),

      '⚙️ Chế độ: ' +
        ({
          AUTO: 'Tự động',
          MANUAL: 'Thủ công',
          UNKNOWN: 'Chưa xác nhận'
        }[s.mode]),

      '📶 Thiết bị: ' +
        (
          s.online
            ? 'Đang kết nối'
            : 'Mất kết nối'
        ),

      '🛡️ Bảo vệ: ' +
        (
          s.safetyLocked
            ? 'Đang khóa bật bơm'
            : 'Sẵn sàng'
        ),

      s.pending
        ? '⏳ Lệnh điều khiển: Đang chờ phản hồi'
        : ''

    ].filter(Boolean).join('\n');
  }

  // ========================================
  // XỬ LÝ LỆNH
  // ========================================

  async processMessage(message) {
    if (
      !this.permitted(message) ||
      typeof message.text !== 'string'
    ) {
      return;
    }

    // Không thực hiện lệnh cũ khi mất mạng.
    if (
      message.date &&
      Date.now() / 1000 - message.date > 60
    ) {
      return;
    }

    const command = message.text
      .trim()
      .split(/\s/)[0]
      .split('@')[0]
      .toLowerCase();

    if (command === '/start') {
      this.chatId = message.chat.id;

      this.c.telegram.paired = true;
      this.c.telegram.text =
        'Đã kết nối · đã nhận diện người dùng';
    }

    if (
      !this.chatId ||
      String(message.chat.id) !==
        String(this.chatId)
    ) {
      return;
    }

    let text;

    switch (command) {
      case '/start':
      case '/help':
        text =
          '🌱 HỆ THỐNG TƯỚI CÂY NHÓM 28\n\n' +
          '📋 DANH SÁCH LỆNH\n\n' +
          '/status - Xem trạng thái\n' +
          '/pump_on - Bật máy bơm\n' +
          '/pump_off - Tắt máy bơm\n' +
          '/auto - Chế độ tự động\n' +
          '/manual - Chế độ thủ công\n\n' +
          this.statusText();
        break;

      case '/status':
        text = this.statusText();
        break;

      case '/pump_on':
        text = this.c.handle(
          { type: 'pump', value: 'ON' },
          'TELEGRAM'
        );
        break;

      case '/pump_off':
        text = this.c.handle(
          { type: 'pump', value: 'OFF' },
          'TELEGRAM'
        );
        break;

      case '/auto':
        text = this.c.handle(
          { type: 'mode', value: 'AUTO' },
          'TELEGRAM'
        );
        break;

      case '/manual':
        text = this.c.handle(
          { type: 'mode', value: 'MANUAL' },
          'TELEGRAM'
        );
        break;

      default:
        text =
          'Lệnh chưa được hỗ trợ.\n' +
          'Gửi /help để xem danh sách lệnh.';
    }

    if (
      this.c.source === 'SIM' &&
      !['/status', '/help', '/start'].includes(command)
    ) {
      text = '[MÔ PHỎNG]\n' + text;
    }

    await this.api(
      'sendMessage',
      {
        chat_id: this.chatId,
        text: text || 'Đã nhận yêu cầu.'
      }
    );

    this.c.log(
      'Telegram',
      'Đã xử lý ' + command + '.'
    );
  }

  // ========================================
  // GỬI CẢNH BÁO
  // ========================================

  async sendAlert(alert) {
    if (
      !this.running ||
      !this.chatId ||
      !this.c.telegram.connected
    ) {
      return;
    }

    const now = Date.now();

    if (
      now -
      (this.alertTimes.get(alert.type) || 0) <
      30000
    ) {
      return;
    }

    this.alertTimes.set(alert.type, now);

    try {
      await this.api(
        'sendMessage',
        {
          chat_id: this.chatId,
          text:
            (alert.simulated
              ? '[MÔ PHỎNG]\n'
              : '') +
            '🚨 CẢNH BÁO TƯỚI CÂY\n' +
            alert.text
        }
      );

    } catch (err) {
      this.printError('Gui canh bao', err);

      this.c.log(
        'Telegram',
        'Chưa gửi được cảnh báo.'
      );
    }
  }

  // ========================================
  // NGẮT KẾT NỐI
  // ========================================

  stop() {
    this.running = false;
    ++this.generation;

    this.chatId = null;

    for (const abort of this.aborts) {
      abort.abort();
    }

    this.c.telegram = {
      connected: false,
      paired: false,
      text: 'Đã ngắt kết nối'
    };
  }
}

module.exports = { Telegram };
