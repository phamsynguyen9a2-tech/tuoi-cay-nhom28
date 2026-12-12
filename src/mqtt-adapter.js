'use strict';

const mqtt =
    require('mqtt');

const crypto =
    require('node:crypto');

class MqttAdapter {

    constructor(
        controller,
        config
    ) {
        this.c =
            controller;

        this.cfg =
            config;

        this.client =
            null;

        controller.on(
            'source',
            source => {
                if (
                    source === 'MQTT'
                ) {
                    this.connect();
                } else {
                    this.disconnect();
                }
            }
        );

        controller.on(
            'command',
            command => {
                this.publish(command);
            }
        );
    }

    connect() {

        this.disconnect();

        const c =
            this.c;

        const cfg =
            this.cfg;

        try {

            const client =
                mqtt.connect(
                    cfg.url,
                    {
                        clientId:
                            'quangtrai28-' +
                            crypto
                                .randomBytes(5)
                                .toString('hex'),

                        username:
                            cfg.username ||
                            undefined,

                        password:
                            cfg.password ||
                            undefined,

                        clean: true,

                        reconnectPeriod:
                            3000,

                        connectTimeout:
                            10000,

                        queueQoSZero:
                            false,

                        resubscribe:
                            true
                    }
                );

            this.client =
                client;

            // =============================
            // ERROR
            // =============================

            client.on(
                'error',
                err => {
                    if (
                        this.client !== client
                    ) {
                        return;
                    }

                    c.broker = false;

                    c.notice =
                        'Chưa kết nối được MQTT.';

                    console.error(
                        '[MQTT]',
                        err.message
                    );
                }
            );

            // =============================
            // CONNECT
            // =============================

            client.on(
                'connect',
                () => {

                    if (
                        this.client !== client
                    ) {
                        return;
                    }

                    c.broker =
                        true;

                    c.log(
                        'Kết nối',
                        'Đã kết nối HiveMQ. Đang chờ dữ liệu từ Wokwi.'
                    );

                    console.log(
                        '[MQTT] Đã kết nối broker.hivemq.com'
                    );

                    client.subscribe(
                        [
                            cfg.prefix +
                            '/sensor/soil_moisture',

                            cfg.prefix +
                            '/actuator/pump/status',

                            cfg.prefix +
                            '/system/alert'
                        ],

                        {
                            qos: 0
                        },

                        err => {
                            if (err) {
                                console.error(
                                    '[MQTT] Lỗi subscribe:',
                                    err.message
                                );
                            }
                        }
                    );
                }
            );

            client.on(
                'offline',
                () => {

                    if (
                        this.client === client
                    ) {
                        c.broker =
                            false;
                    }
                }
            );

            client.on(
                'close',
                () => {

                    if (
                        this.client === client
                    ) {
                        c.broker =
                            false;
                    }
                }
            );

            client.on(
                'reconnect',
                () => {

                    console.log(
                        '[MQTT] Đang kết nối lại...'
                    );
                }
            );

            // =============================
            // NHẬN MQTT
            // =============================

            client.on(
                'message',
                (
                    topic,
                    buffer,
                    packet
                ) => {

                    if (
                        this.client !== client
                    ) {
                        return;
                    }

                    if (
                        c.source !== 'MQTT'
                    ) {
                        return;
                    }

                    c.broker = true;

                    if (
                        packet.retain
                    ) {
                        return;
                    }

                    if (
                        buffer.length > 8192
                    ) {
                        return;
                    }

                    console.log(
                        '[MQTT NHẬN]',
                        topic,
                        '=>',
                        buffer.toString()
                    );

                    let payload;

                    try {

                        payload =
                            JSON.parse(
                                buffer.toString()
                            );

                    } catch {

                        c.log(
                            'Dữ liệu',
                            'Bỏ qua MQTT không phải JSON hợp lệ.'
                        );

                        return;
                    }

                    // ===========================
                    // % ĐỘ ẨM
                    // ===========================

                    if (
                        topic.endsWith(
                            '/sensor/soil_moisture'
                        )
                    ) {
                        c.ingest(
                            payload
                        );

                        return;
                    }

                    // ===========================
                    // TRẠNG THÁI / ACK BƠM
                    // ===========================

                    if (
                        topic.endsWith(
                            '/actuator/pump/status'
                        )
                    ) {
                        c.acknowledge(
                            payload,
                            packet.retain
                        );

                        return;
                    }

                    // ===========================
                    // CẢNH BÁO ESP32
                    // ===========================

                    if (
                        topic.endsWith(
                            '/system/alert'
                        ) &&
                        payload &&
                        typeof payload.type ===
                        'string'
                    ) {

                        if (
                            payload.dev_id &&
                            payload.dev_id !==
                            c.config.deviceId
                        ) {
                            return;
                        }

                        if (
                            payload.type ===
                            'TIMEOUT_FORCE_STOP' ||
                            payload.type ===
                            'PUMP_TIMEOUT'
                        ) {

                            c.tripSafety(
                                'ESP32 đã tự ngắt bơm do chạy quá thời gian.'
                            );

                            return;
                        }

                        if (
                            payload.type ===
                            'SYSTEM_ONLINE'
                        ) {

                            c.log(
                                'MQTT',
                                'ESP32 Wokwi đã online.'
                            );

                            return;
                        }

                        c.log(
                            'MQTT',
                            'Nhận cảnh báo từ ESP32: ' +
                            payload.type
                        );
                    }
                }
            );

        } catch (err) {

            c.broker =
                false;

            console.error(
                '[MQTT] Không thể khởi tạo:',
                err.message
            );

            c.feedback(
                'Địa chỉ MQTT không hợp lệ.'
            );
        }
    }

    // ===============================
    // GỬI ON / OFF
    // ===============================

    publish({
        kind,
        payload
    }) {

        if (
            kind !== 'pump'
        ) {
            return;
        }

        if (
            this.c.source !== 'MQTT' ||
            !this.client?.connected
        ) {
            return;
        }

        const topic =
            this.cfg.prefix +
            '/actuator/pump/command';

        const body =
            JSON.stringify(
                payload
            );

        this.client.publish(
            topic,

            body,

            {
                qos: 0,
                retain: false
            },

            err => {

                if (err) {

                    console.error(
                        '[MQTT] Không gửi được lệnh:',
                        err.message
                    );

                } else {

                    console.log(
                        '[MQTT GỬI]',
                        topic,
                        '=>',
                        body
                    );
                }
            }
        );
    }

    // ===============================
    // DISCONNECT
    // ===============================

    disconnect() {

        if (!this.client) {
            this.c.broker =
                false;

            return;
        }

        const client =
            this.client;

        this.client =
            null;

        this.c.broker =
            false;

        client.removeAllListeners(
            'connect'
        );

        client.removeAllListeners(
            'message'
        );

        client.removeAllListeners(
            'offline'
        );

        client.removeAllListeners(
            'close'
        );

        client.removeAllListeners(
            'reconnect'
        );

        // Không xóa listener error
        // trước khi đóng client.
        client.end(
            true,
            () => {
                console.log(
                    '[MQTT] Đã ngắt kết nối.'
                );
            }
        );
    }
}

module.exports = {
    MqttAdapter
};