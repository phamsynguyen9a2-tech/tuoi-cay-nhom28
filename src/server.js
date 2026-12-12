
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const root = path.resolve(__dirname, '..');

const { Controller } = require('./controller');
const { MqttAdapter } = require('./mqtt-adapter');
const { Telegram } = require('./telegram');
const { buildFlow } = require('./build-flow');

const express = require('express');
const RED = require('node-red');

// Đọc cấu hình hệ thống
const config = JSON.parse(
  fs.readFileSync(path.join(root, 'cau-hinh.json'), 'utf8')
);

const port = Number(process.env.PORT || config.port || 1880);
const runtime = path.join(root, '.du-lieu-chay');

// Tạo thư mục dữ liệu và nhật ký
fs.mkdirSync(runtime, { recursive: true });
fs.mkdirSync(path.join(root, 'nhat-ky'), { recursive: true });

// Khởi tạo luồng Node-RED
const flow = buildFlow(root);

fs.writeFileSync(
  path.join(root, 'node-red/luong-quang-trai.json'),
  JSON.stringify(flow, null, 2)
);

fs.writeFileSync(
  path.join(runtime, 'flows.json'),
  JSON.stringify(flow, null, 2)
);

// Khởi tạo bộ điều khiển
const controller = new Controller({
  deviceId: config.deviceId
});

// Khởi tạo MQTT
const mqttAdapter = new MqttAdapter(
  controller,
  config.mqtt
);

// Khởi tạo Telegram
const telegram = new Telegram(
  controller,
  config.telegram
);

// Nhật ký hoạt động
const logPath = path.join(
  root,
  'nhat-ky',
  'hoat-dong-' + new Date().toISOString().slice(0, 10) + '.jsonl'
);

controller.on('log', item => {
  fs.appendFile(
    logPath,
    JSON.stringify(item) + '\n',
    () => {}
  );

  // Hiển thị nhật ký Telegram trong CMD
  if (item.kind === 'Telegram') {
    console.log('[TELEGRAM]', item.text);
  }
});

// Cầu nối Node-RED với hệ thống
const bridge = {
  snapshot: () => controller.snapshot(),

  action: action => {
    if (!action || typeof action !== 'object') return;

    if (action.type === 'telegramStart') {
      telegram.start();
    } else if (action.type === 'telegramStop') {
      telegram.stop();
    } else {
      controller.handle(action);
    }
  }
};

// Khởi tạo Express
const app = express();

app.disable('x-powered-by');

// Trang chính
app.get('/', (req, res) => {
  res.redirect('/vuon/tuoi-cay');
});

// Trang hướng dẫn
app.get('/huong-dan', (req, res) => {
  res.sendFile(path.join(root, 'HUONG_DAN.html'));
});

// Kiểm tra tình trạng hệ thống
app.get('/tinh-trang', (req, res) => {
  res.json({
    san_sang: true,
    phien_ban: '1.0.0',
    nguon: controller.source,
    telegram: {
      connected: controller.telegram.connected,
      paired: controller.telegram.paired,
      text: controller.telegram.text
    }
  });
});

// Xuất nhật ký CSV
app.get('/nhat-ky.csv', (req, res) => {
  const quote = v =>
    '"' + String(v).replaceAll('"', '""') + '"';

  const rows = controller.events
    .slice()
    .reverse()
    .map(e => [
      new Date(e.time).toLocaleString('vi-VN'),
      e.kind,
      e.text
    ].map(quote).join(','));

  res.set('Content-Type', 'text/csv; charset=utf-8');

  res.set(
    'Content-Disposition',
    'attachment; filename="nhat-ky-quang-trai.csv"'
  );

  res.send(
    '\ufeffThời gian,Loại sự kiện,Nội dung\r\n' +
    rows.join('\r\n')
  );
});

// Tạo máy chủ HTTP
const server = http.createServer(app);

// Cấu hình Node-RED
RED.init(server, {
  httpAdminRoot: '/so-do',
  httpNodeRoot: '/',
  userDir: runtime,
  flowFile: 'flows.json',

  functionGlobalContext: {
    qt: bridge
  },

  functionExternalModules: false,

  editorTheme: {
    page: {
      title: 'Sơ đồ Node-RED của Quang Trãi'
    }
  },

  externalModules: {
    palette: {
      allowInstall: false
    }
  },

  logging: {
    console: {
      level: 'warn',
      metrics: false,
      audit: false
    }
  },

  credentialSecret: 'quang-trai-demo-local',

  runtimeState: {
    enabled: false
  }
});

// Gắn Node-RED vào Express
app.use('/so-do', RED.httpAdmin);
app.use('/', RED.httpNode);

let interval;

// Xử lý lỗi máy chủ
server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      'Cổng ' + port +
      ' đang được sử dụng. Hãy tắt cửa sổ demo cũ.'
    );
  } else {
    console.error(
      'Không mở được chương trình:',
      err.message
    );
  }

  process.exit(1);
});

// =====================================
// TỰ ĐỘNG KHỞI ĐỘNG TELEGRAM
// =====================================

async function startTelegram() {
  console.log('\n========== TELEGRAM ==========');

  if (!config.telegram?.token) {
    console.log('Chưa cấu hình token Telegram.');
    return;
  }

  if (!config.telegram?.username) {
    console.log('Chưa cấu hình tên bot Telegram.');
    return;
  }

  if (
    !Array.isArray(config.telegram.allowedUserIds) ||
    config.telegram.allowedUserIds.length === 0
  ) {
    console.log(
      'Chưa khai báo Telegram User ID được phép sử dụng.'
    );
    return;
  }

  console.log(
    'Bot: @' + config.telegram.username
  );

  console.log(
    'Đang kiểm tra kết nối Telegram...'
  );

  try {
    await telegram.start();

    console.log(
      'Trạng thái: ' + controller.telegram.text
    );

    if (controller.telegram.connected) {
      console.log('Telegram đã kết nối thành công.');
      console.log('Hãy mở Telegram và gửi /start');
      console.log('Sau đó gửi /status để kiểm tra.');
    } else {
      console.log(
        'Telegram chưa kết nối. Kiểm tra trạng thái trên.'
      );
    }
  } catch (err) {
    console.error(
      'Lỗi khởi động Telegram:',
      err.message
    );
  }

  console.log('==============================\n');
}

// =====================================
// KHỞI ĐỘNG HỆ THỐNG
// =====================================

server.listen(port, '127.0.0.1', async () => {
  try {
    await RED.start();

    interval = setInterval(
      () => controller.tick(),
      100
    );

    console.log('\n================================');
    console.log(' HỆ THỐNG TƯỚI CÂY - NHÓM 28');
    console.log('================================');

    console.log('Node-RED: Đã khởi động');

    console.log(
      'Giao diện: http://localhost:' +
      port + '/vuon/tuoi-cay'
    );

    console.log(
      'Sơ đồ: http://localhost:' +
      port + '/so-do'
    );

    console.log(
      'Hướng dẫn: http://localhost:' +
      port + '/huong-dan'
    );

    // Tự động kết nối Telegram
    await startTelegram();

    console.log(
      'Giữ cửa sổ CMD mở trong suốt buổi demo.\n'
    );

    // Tự mở giao diện trên Windows
    if (process.env.QT_NO_OPEN !== '1') {
      setTimeout(() => {
        const { spawn } = require('node:child_process');

        if (process.platform === 'win32') {
          spawn(
            'cmd.exe',
            [
              '/c',
              'start',
              '',
              'http://localhost:' +
                port + '/vuon/tuoi-cay'
            ],
            {
              windowsHide: true,
              stdio: 'ignore'
            }
          );
        }
      }, 2500);
    }

  } catch (err) {
    console.error(
      'Không khởi động được Node-RED:',
      err.message
    );

    process.exit(1);
  }
});

// =====================================
// TẮT CHƯƠNG TRÌNH AN TOÀN
// =====================================

async function stop() {
  console.log('\nĐang dừng hệ thống...');

  clearInterval(interval);

  telegram.stop();

  mqttAdapter.disconnect();

  try {
    await RED.stop();
  } catch (err) {
    console.error('Lỗi dừng Node-RED:', err.message);
  }

  server.close(() => {
    console.log('Đã dừng hệ thống.');
    process.exit(0);
  });
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
