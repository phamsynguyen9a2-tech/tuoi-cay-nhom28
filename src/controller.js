'use strict';

const { EventEmitter } = require('node:events');

class Controller extends EventEmitter {
    constructor(config = {}, clock = () => Date.now()) {
        super();

        this.clock = clock;

        this.config = {
            deviceId: 'esp32_soil_01',
            offlineMs: 15000,
            ackMs: 5000,
            safetyMs: 300000,
            lowAlertBelow: 20,
            lowResetAt: 25,
            ...config
        };

        // Ngưỡng do Dashboard quản lý
        this.thresholds = {
            onBelow: 35,
            offAt: 60
        };

        this.source = 'SIM';
        this.mode = 'AUTO';

        this.online = true;
        this.broker = false;

        this.moisture = 50;
        this.pump = 'OFF';

        this.lastSeen = clock();
        this.pumpSince = null;
        this.pending = null;

        this.safetyLocked = false;
        this.lowLatched = false;

        this.seq = 0;

        this.history = [];
        this.events = [];

        this.lastSample = -Infinity;

        this.simOnline = true;
        this.simAckAt = null;

        this.rtt = null;

        this.testSafetyMs = null;

        this.notice = '';

        this.telegram = {
            connected: false,
            paired: false,
            text: 'Chưa kết nối'
        };

        this.log(
            'Hệ thống',
            'Sẵn sàng. Ngưỡng tưới được quản lý tại Dashboard.'
        );
    }

    log(kind, text) {
        const item = {
            id: ++this.seq,
            time: this.clock(),
            kind,
            text
        };

        this.events.unshift(item);
        this.events = this.events.slice(0, 80);

        this.emit('log', item);
    }

    feedback(text) {
        this.notice = text;
        this.log('Thông báo', text);
        return text;
    }

    onlineNow() {
        if (this.source === 'SIM') {
            return this.simOnline;
        }

        return (
            this.broker &&
            this.clock() - this.lastSeen < this.config.offlineMs
        );
    }

    snapshot() {
        const connected = this.onlineNow();

        return {
            source: this.source,

            mode: this.mode,

            online: connected,

            broker: this.broker,

            moisture: this.moisture,

            pump: connected
                ? this.pump
                : 'UNKNOWN',

            lastSeen: this.lastSeen,

            timestamp: this.clock(),

            pending: this.pending
                ? {
                    kind: this.pending.kind,
                    target: this.pending.target
                }
                : null,

            safetyLocked: this.safetyLocked,

            safetySeconds:
                (this.testSafetyMs || this.config.safetyMs) / 1000,

            elapsedSeconds:
                this.pumpSince === null
                    ? 0
                    : Math.floor(
                        (this.clock() - this.pumpSince) / 1000
                    ),

            rtt: this.rtt,

            history: this.history,

            events: this.events.slice(0, 18),

            telegram: {
                ...this.telegram
            },

            notice: this.notice,

            deviceId: this.config.deviceId,

            thresholds: {
                onBelow: this.thresholds.onBelow,
                offAt: this.thresholds.offAt,
                alertBelow: this.config.lowAlertBelow
            }
        };
    }

    // ===============================
    // ĐỔI SIM / MQTT
    // ===============================

    changeSource(source) {
        if (
            !['SIM', 'MQTT'].includes(source) ||
            source === this.source
        ) {
            return;
        }

        if (
            this.source === 'MQTT' &&
            this.pump === 'ON'
        ) {
            this.emit(
                'command',
                {
                    kind: 'pump',
                    payload: {
                        action: 'OFF',
                        source: 'DASHBOARD',
                        command_id: this.newId()
                    }
                }
            );
        }

        this.source = source;

        this.history = [];
        this.lastSample = -Infinity;

        this.mode = 'AUTO';

        this.moisture =
            source === 'SIM'
                ? 50
                : null;

        this.pump =
            source === 'SIM'
                ? 'OFF'
                : 'UNKNOWN';

        this.simOnline = true;

        this.pumpSince = null;

        this.pending = null;

        this.safetyLocked = false;

        this.lowLatched = false;

        this.testSafetyMs = null;

        this.rtt = null;

        this.lastSeen =
            source === 'SIM'
                ? this.clock()
                : -Infinity;

        this.notice =
            source === 'SIM'
                ? 'Đang dùng dữ liệu mô phỏng.'
                : 'Đang chờ dữ liệu độ ẩm từ Wokwi qua MQTT.';

        this.log(
            'Nguồn dữ liệu',
            source === 'SIM'
                ? 'Chuyển sang mô phỏng.'
                : 'Chuyển sang Wokwi / MQTT.'
        );

        this.emit(
            'source',
            source
        );
    }

    // ===============================
    // CÀI NGƯỠNG
    // ===============================

    setThresholds(onBelow, offAt) {
        const on = Number(onBelow);
        const off = Number(offAt);

        if (
            !Number.isFinite(on) ||
            !Number.isFinite(off)
        ) {
            return this.feedback(
                'Ngưỡng độ ẩm không hợp lệ.'
            );
        }

        if (
            on < 0 ||
            on > 99 ||
            off < 1 ||
            off > 100
        ) {
            return this.feedback(
                'Ngưỡng độ ẩm phải nằm trong khoảng 0–100%.'
            );
        }

        if (on >= off) {
            return this.feedback(
                'Ngưỡng bật phải nhỏ hơn ngưỡng tắt.'
            );
        }

        this.thresholds.onBelow =
            Math.round(on);

        this.thresholds.offAt =
            Math.round(off);

        this.notice =
            'Đã lưu ngưỡng tưới cho phiên chạy hiện tại.';

        this.log(
            'Cài đặt',
            'Bật bơm dưới ' +
            this.thresholds.onBelow +
            '%, tắt bơm từ ' +
            this.thresholds.offAt +
            '%.'
        );

        this.evaluateAuto();

        return this.notice;
    }

    // ===============================
    // AUTO / MANUAL
    // ===============================

    requestMode(
        mode,
        after,
        origin = 'DASHBOARD'
    ) {
        if (
            !['AUTO', 'MANUAL'].includes(mode)
        ) {
            return this.feedback(
                'Chế độ không hợp lệ.'
            );
        }

        if (!this.onlineNow()) {
            return this.feedback(
                'Thiết bị chưa kết nối.'
            );
        }

        if (this.pending) {
            return this.feedback(
                'Đang chờ xác nhận lệnh trước.'
            );
        }

        if (
            this.safetyLocked &&
            mode === 'AUTO'
        ) {
            return this.feedback(
                'Bơm đang bị khóa bảo vệ.'
            );
        }

        // AUTO / MANUAL do Node-RED quản lý,
        // không gửi mode xuống Wokwi.
        this.mode = mode;

        this.notice =
            mode === 'AUTO'
                ? 'Đã bật chế độ tự động.'
                : 'Đã chuyển sang điều khiển thủ công.';

        this.log(
            'Chế độ',
            this.notice
        );

        if (after) {
            return this.commandPump(
                after,
                origin
            );
        }

        if (mode === 'AUTO') {
            this.evaluateAuto();
        }

        return this.notice;
    }

    newId() {
        return (
            'qt-' +
            this.clock() +
            '-' +
            (++this.seq)
        );
    }

    // ===============================
    // GỬI LỆNH BƠM
    // ===============================

    commandPump(
        target,
        origin = 'DASHBOARD',
        force = false
    ) {
        if (
            !['ON', 'OFF'].includes(target)
        ) {
            return this.feedback(
                'Lệnh bơm không hợp lệ.'
            );
        }

        if (!this.onlineNow()) {
            return this.feedback(
                'Thiết bị đang mất kết nối.'
            );
        }

        if (
            this.safetyLocked &&
            target === 'ON'
        ) {
            return this.feedback(
                'Không bật bơm khi đang khóa bảo vệ.'
            );
        }

        if (
            this.pending &&
            !force
        ) {
            return this.feedback(
                'Đang chờ phản hồi của lệnh trước.'
            );
        }

        if (
            this.pump === target &&
            !force
        ) {
            return this.feedback(
                target === 'ON'
                    ? 'Bơm đã bật.'
                    : 'Bơm đã tắt.'
            );
        }

        const id = this.newId();

        this.pending = {
            kind: 'pump',
            target,
            at: this.clock(),
            id,
            origin
        };

        this.log(
            'Gửi lệnh',
            (
                target === 'ON'
                    ? 'Yêu cầu bật bơm'
                    : 'Yêu cầu tắt bơm'
            ) +
            (
                this.source === 'SIM'
                    ? ' — mô phỏng.'
                    : ' — gửi Wokwi qua MQTT.'
            )
        );

        if (this.source === 'SIM') {
            this.simAckAt =
                this.clock() + 180;
        } else {
            this.emit(
                'command',
                {
                    kind: 'pump',

                    payload: {
                        action: target,
                        source: origin,
                        command_id: id
                    }
                }
            );
        }

        this.notice =
            'Đã gửi lệnh, đang chờ phản hồi.';

        return this.notice;
    }

    setPump(state) {
        if (
            state === 'ON' &&
            this.pump !== 'ON'
        ) {
            this.pumpSince =
                this.clock();
        }

        if (state === 'OFF') {
            this.pumpSince = null;
        }

        this.pump = state;
    }

    // ===============================
    // ACK TỪ WOKWI
    // ===============================

    acknowledge(
        payload,
        retained = false
    ) {
        if (
            retained ||
            !payload ||
            typeof payload !== 'object'
        ) {
            return false;
        }

        if (
            payload.dev_id &&
            payload.dev_id !==
            this.config.deviceId
        ) {
            return false;
        }

        if (
            !['ON', 'OFF'].includes(
                payload.state
            )
        ) {
            return false;
        }

        if (
            this.source === 'MQTT' &&
            !this.broker
        ) {
            return false;
        }

        this.lastSeen =
            this.clock();

        const p =
            this.pending;

        // Nếu đang chờ ACK của một lệnh,
        // phải đúng command_id.
        if (
            p &&
            p.kind === 'pump'
        ) {
            if (
                payload.command_id &&
                payload.command_id !== p.id
            ) {
                return false;
            }

            if (
                payload.state !== p.target
            ) {
                return false;
            }

            this.setPump(
                payload.state
            );

            this.rtt =
                this.clock() -
                p.at;

            this.pending = null;

            this.simAckAt = null;

            this.notice =
                payload.state === 'ON'
                    ? 'Đã xác nhận: bơm bật.'
                    : 'Đã xác nhận: bơm tắt.';

            this.log(
                'Xác nhận',
                this.notice +
                ' ' +
                this.rtt +
                ' ms.'
            );

            return true;
        }

        // Không có pending:
        // đây chỉ là trạng thái thực từ ESP32.
        this.setPump(
            payload.state
        );

        return true;
    }

    // ===============================
    // NHẬN % ĐỘ ẨM
    // ===============================

    ingest(
        payload,
        retained = false
    ) {
        if (
            retained ||
            this.source !== 'MQTT'
        ) {
            return false;
        }

        // Chỉ bắt buộc:
        // dev_id + moisture_pct.
        const valid =
            payload &&
            typeof payload === 'object' &&

            payload.dev_id ===
            this.config.deviceId &&

            typeof payload.moisture_pct ===
            'number' &&

            Number.isFinite(
                payload.moisture_pct
            ) &&

            payload.moisture_pct >= 0 &&
            payload.moisture_pct <= 100;

        if (!valid) {
            this.log(
                'Dữ liệu',
                'Bỏ qua gói MQTT sai định dạng hoặc khác thiết bị.'
            );

            return false;
        }

        this.moisture =
            payload.moisture_pct;

        this.lastSeen =
            this.clock();

        // pump_state là tùy chọn.
        if (
            ['ON', 'OFF'].includes(
                payload.pump_state
            )
        ) {
            if (
                this.pending &&
                this.pending.kind === 'pump' &&
                payload.pump_state === this.pending.target
            ) {
                this.acknowledge({
                    dev_id: payload.dev_id,
                    state: payload.pump_state
                });
            } else {
                this.setPump(
                    payload.pump_state
                );
            }
        }

        this.sample(true);

        this.checkLow();

        // Node-RED tự quyết định
        // khi nào bật/tắt.
        this.evaluateAuto();

        return true;
    }

    sample(force = false) {
        if (
            this.moisture === null ||
            !this.onlineNow()
        ) {
            return;
        }

        if (
            force ||
            this.clock() -
            this.lastSample >=
            3000
        ) {
            this.history.push({
                time: this.clock(),
                value: this.moisture
            });

            this.history =
                this.history.slice(-120);

            this.lastSample =
                this.clock();
        }
    }

    // ===============================
    // CẢNH BÁO
    // ===============================

    checkLow() {
        if (
            typeof this.moisture !==
            'number'
        ) {
            return;
        }

        if (
            this.moisture <
            this.config.lowAlertBelow &&
            !this.lowLatched
        ) {
            this.lowLatched = true;

            this.alert(
                'LOW_MOISTURE',
                'Đất rất khô: ' +
                this.moisture +
                '%. Cần kiểm tra nước tưới.'
            );
        }

        else if (
            this.moisture >=
            this.config.lowResetAt
        ) {
            this.lowLatched = false;
        }
    }

    alert(type, text) {
        this.log(
            'Cảnh báo',
            text
        );

        this.emit(
            'alert',
            {
                type,
                value: this.moisture,
                text,
                simulated:
                    this.source === 'SIM'
            }
        );
    }

    // ===============================
    // BẢO VỆ
    // ===============================

    tripSafety(text) {
        if (!this.safetyLocked) {
            this.safetyLocked = true;

            this.mode =
                'MANUAL';

            this.alert(
                'PUMP_TIMEOUT',
                text
            );
        }

        if (
            this.onlineNow() &&
            this.pump !== 'OFF'
        ) {
            this.commandPump(
                'OFF',
                'SAFETY',
                true
            );
        }
    }

    // ===============================
    // LUẬT TƯỚI TỰ ĐỘNG
    // ===============================

    evaluateAuto() {
        if (
            this.mode !== 'AUTO' ||
            this.safetyLocked ||
            this.pending ||
            !this.onlineNow()
        ) {
            return;
        }

        if (
            typeof this.moisture !==
            'number'
        ) {
            return;
        }

        if (
            this.moisture <
            this.thresholds.onBelow &&
            this.pump !== 'ON'
        ) {
            this.commandPump(
                'ON',
                'AUTO'
            );

            return;
        }

        if (
            this.moisture >=
            this.thresholds.offAt &&
            this.pump !== 'OFF'
        ) {
            this.commandPump(
                'OFF',
                'AUTO'
            );
        }
    }

    // ===============================
    // TICK
    // ===============================

    tick() {
        const now =
            this.clock();

        // ACK giả lập
        if (
            this.source === 'SIM' &&
            this.simOnline
        ) {
            this.lastSeen = now;

            if (
                this.pending &&
                this.simAckAt !== null &&
                now >= this.simAckAt
            ) {
                this.acknowledge({
                    state:
                        this.pending.target,

                    command_id:
                        this.pending.id
                });
            }
        }

        const connected =
            this.onlineNow();

        if (
            this.online &&
            !connected
        ) {
            this.log(
                'Kết nối',
                'Mất kết nối thiết bị.'
            );

            if (
                this.pump === 'ON' ||
                this.pending?.target === 'ON'
            ) {
                this.safetyLocked = true;

                this.mode =
                    'MANUAL';

                if (
                    this.source === 'SIM'
                ) {
                    this.setPump(
                        'OFF'
                    );
                }

                this.alert(
                    'OFFLINE',
                    'Mất kết nối khi đang tưới. Đã khóa tự động.'
                );
            }

            this.pending = null;

            this.simAckAt = null;
        }

        if (
            !this.online &&
            connected
        ) {
            this.log(
                'Kết nối',
                'Thiết bị đã kết nối trở lại.'
            );
        }

        this.online =
            connected;

        // Timeout ACK
        if (
            this.pending &&
            now -
            this.pending.at >=
            this.config.ackMs
        ) {
            const p =
                this.pending;

            this.pending = null;

            this.simAckAt = null;

            this.feedback(
                'Chưa nhận được xác nhận sau 5 giây.'
            );

            if (
                p.target === 'ON'
            ) {
                this.tripSafety(
                    'Lệnh bật bơm không được xác nhận. Đã khóa tự động.'
                );
            } else {
                this.safetyLocked = true;

                this.mode =
                    'MANUAL';
            }
        }

        if (!connected) {
            return;
        }

        this.sample();

        this.checkLow();

        const safetyMs =
            this.testSafetyMs ||
            this.config.safetyMs;

        if (
            !this.safetyLocked &&
            this.pump === 'ON' &&
            this.pumpSince !== null &&
            now -
            this.pumpSince >=
            safetyMs
        ) {
            this.tripSafety(
                'Bơm đã chạm giới hạn ' +
                Math.round(
                    safetyMs / 1000
                ) +
                ' giây.'
            );
        }

        if (
            this.safetyLocked &&
            this.pump === 'ON' &&
            !this.pending
        ) {
            this.commandPump(
                'OFF',
                'SAFETY',
                true
            );
        }

        this.evaluateAuto();
    }

    // ===============================
    // ACTION TỪ UI / TELEGRAM
    // ===============================

    handle(
        action,
        origin = 'DASHBOARD'
    ) {
        if (
            !action ||
            typeof action !== 'object'
        ) {
            return;
        }

        switch (action.type) {

            case 'source':

                return this.changeSource(
                    action.value
                );

            case 'moisture':

                if (
                    this.source !== 'SIM'
                ) {
                    return this.feedback(
                        'Chỉ thay đổi độ ẩm bằng tay trong chế độ mô phỏng.'
                    );
                }

                if (
                    !Number.isFinite(
                        action.value
                    ) ||
                    action.value < 0 ||
                    action.value > 100
                ) {
                    return;
                }

                this.moisture =
                    Math.round(
                        action.value
                    );

                this.sample(true);

                this.checkLow();

                this.log(
                    'Mô phỏng',
                    'Đặt độ ẩm đất ' +
                    this.moisture +
                    '%.'
                );

                this.evaluateAuto();

                return;

            case 'thresholds':

                return this.setThresholds(
                    action.value?.onBelow,
                    action.value?.offAt
                );

            case 'mode':

                return this.requestMode(
                    action.value,
                    undefined,
                    origin
                );

            case 'pump':

                if (
                    this.mode !== 'MANUAL'
                ) {
                    return this.requestMode(
                        'MANUAL',
                        action.value,
                        origin
                    );
                }

                return this.commandPump(
                    action.value,
                    origin
                );

            case 'stop':

                this.safetyLocked = true;

                this.mode =
                    'MANUAL';

                return this.commandPump(
                    'OFF',
                    'SAFETY',
                    true
                );

            case 'unlock':

                if (
                    !this.onlineNow() ||
                    this.pump !== 'OFF' ||
                    this.pending
                ) {
                    return this.feedback(
                        'Chỉ mở khóa sau khi đã xác nhận bơm tắt và có kết nối.'
                    );
                }

                this.safetyLocked = false;

                this.testSafetyMs = null;

                return this.feedback(
                    'Đã mở khóa. Hệ thống giữ chế độ thủ công.'
                );

            case 'simConnection':

                if (
                    this.source !== 'SIM'
                ) {
                    return;
                }

                this.simOnline =
                    !!action.value;

                return;

            case 'timeoutDemo':

                if (
                    this.source !== 'SIM'
                ) {
                    return this.feedback(
                        'Thử nhanh chỉ áp dụng trong mô phỏng.'
                    );
                }

                if (
                    this.safetyLocked
                ) {
                    return this.feedback(
                        'Hãy mở khóa bảo vệ trước khi thử.'
                    );
                }

                this.testSafetyMs =
                    10000;

                this.mode =
                    'MANUAL';

                if (
                    this.pump === 'ON'
                ) {
                    this.pumpSince =
                        this.clock();
                }

                this.log(
                    'Mô phỏng',
                    'Thử ngắt sau 10 giây.'
                );

                return this.commandPump(
                    'ON',
                    'TEST'
                );

            case 'reset':

                if (
                    this.source !== 'SIM'
                ) {
                    return;
                }

                this.pending = null;

                this.simAckAt = null;

                this.simOnline = true;

                this.setPump(
                    'OFF'
                );

                this.mode =
                    'AUTO';

                this.safetyLocked = false;

                this.testSafetyMs = null;

                this.moisture = 50;

                this.lowLatched = false;

                this.history = [];

                this.lastSample =
                    -Infinity;

                this.notice =
                    'Đã đưa mô phỏng về ban đầu.';

                this.log(
                    'Mô phỏng',
                    this.notice
                );

                return;
        }
    }
}

module.exports = {
    Controller
};