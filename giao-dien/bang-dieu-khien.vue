<template>
    <div class="qt-app">

        <header class="qt-header">
            <div class="qt-brand">
                <span class="qt-logo">❧</span>

                <div>
                    <strong>VƯỜN NHỎ</strong>
                    <span>Tưới cây tự động · Nhóm 28</span>
                </div>
            </div>

            <div class="qt-owner">
                <b>Võ Quang Trãi</b>
                <span>Buổi 4 · Giao diện & điều khiển</span>
            </div>
        </header>


        <div v-if="stale"
             class="qt-warning">
            Chưa nhận được cập nhật từ chương trình.
            Kiểm tra cửa sổ chạy Node-RED.
        </div>


        <div class="qt-topline">

            <span class="qt-source"
                  :class="{real:s.source==='MQTT'}">
                <i></i>

                {{
        s.source==='SIM'
          ? 'Đang mô phỏng'
          : 'Wokwi qua MQTT'
                }}
            </span>

        </div>


        <section class="qt-hero">

            <div>

                <div class="qt-eyebrow">
                    HỆ THỐNG TƯỚI CÂY NHÓM 28
                </div>

                <h1>
                    Đủ ẩm, cây thêm xanh.
                </h1>

                <p>
                    {{
          s.source==='SIM'
            ? 'Đang sử dụng dữ liệu mô phỏng trên máy tính.'
            : 'Độ ẩm đang được nhận từ ESP32 Wokwi thông qua HiveMQ.'
                    }}
                </p>

            </div>


            <div class="qt-hero-status">

                <span class="qt-dot"
                      :class="{on:s.online&&!stale}"></span>

                <div>

                    <b>
                        {{
            s.online&&!stale
              ? 'Thiết bị đang kết nối'
              : 'Thiết bị mất kết nối'
                        }}
                    </b>

                    <small>
                        {{
            s.source==='SIM'
              ? 'Thiết bị mô phỏng'
              : s.deviceId
                        }}
                    </small>

                </div>

            </div>

        </section>


        <div class="qt-layout">

            <main class="qt-main">

                <div class="qt-metrics">

                    <!-- ĐỘ ẨM -->

                    <section class="qt-card qt-moisture">

                        <div class="qt-cardtitle">

                            <h2>
                                Độ ẩm đất
                            </h2>

                            <span class="qt-chip"
                                  :class="moistureClass">
                                {{moistureText}}
                            </span>

                        </div>


                        <div class="qt-gauge">

                            <svg viewBox="0 0 260 150">

                                <path d="M 25 125 A 105 105 0 0 1 235 125"
                                      fill="none"
                                      stroke="#e9f0ed"
                                      stroke-width="18"
                                      stroke-linecap="round" />

                                <path d="M 25 125 A 105 105 0 0 1 235 125"
                                      fill="none"
                                      :stroke="gaugeColor"
                                      stroke-width="18"
                                      stroke-linecap="round"
                                      pathLength="100"
                                      :stroke-dasharray="(s.moisture??0)+' 100'" />

                                <text x="130"
                                      y="111"
                                      text-anchor="middle"
                                      class="qt-gauge-number">
                                    {{displayMoisture}}

                                    <tspan v-if="s.moisture!==null"
                                           font-size="22">
                                        %
                                    </tspan>

                                </text>

                                <text x="23"
                                      y="149"
                                      class="qt-axis">
                                    0%
                                </text>

                                <text x="211"
                                      y="149"
                                      class="qt-axis">
                                    100%
                                </text>

                            </svg>

                        </div>


                        <div class="qt-gauge-legend">

                            <span>
                                <i style="background:#d65e4e"></i>
                                Dưới {{onThreshold}}%
                            </span>

                            <span>
                                <i style="background:#d1a12d"></i>
                                {{onThreshold}}–{{offThreshold-1}}%
                            </span>

                            <span>
                                <i style="background:#228265"></i>
                                Từ {{offThreshold}}%
                            </span>

                        </div>


                        <p class="qt-muted qt-small">
                            {{
              s.online
                ? 'Số đo hiện tại'
                : 'Chưa nhận dữ liệu mới'
                            }}
                        </p>

                    </section>


                    <!-- MÁY BƠM -->

                    <section class="qt-card qt-pump-card"
                             :class="{watering:s.pump==='ON'}">

                        <div class="qt-cardtitle">

                            <h2>
                                Máy bơm
                            </h2>

                            <span class="qt-live"
                                  :class="{
                on:s.pump==='ON',
                unknown:s.pump==='UNKNOWN'
              }"></span>

                        </div>


                        <div class="qt-pump-icon">

                            <svg viewBox="0 0 80 80">

                                <path d="M40 10C34 22 19 36 19 49a21 21 0 0 0 42 0C61 36 46 22 40 10Z"
                                      fill="currentColor" />

                            </svg>

                        </div>


                        <strong class="qt-pump-title">
                            {{pumpText}}
                        </strong>


                        <p>
                            {{
              s.pending
                ? 'Đang chờ xác nhận từ ESP32…'
                : s.pump==='ON'
                  ? 'Đang cấp nước cho cây'
                  : s.pump==='OFF'
                    ? 'Bơm đang tắt'
                    : 'Chưa xác định trạng thái bơm'
                            }}
                        </p>


                        <div class="qt-pump-footer">

                            <span>
                                {{
                s.mode==='AUTO'
                  ? 'Chế độ tự động'
                  : 'Chế độ thủ công'
                                }}
                            </span>

                            <b>
                                {{s.elapsedSeconds}} giây
                            </b>

                        </div>

                    </section>

                </div>


                <!-- BIỂU ĐỒ -->

                <section class="qt-card qt-chart-card">

                    <div class="qt-cardtitle">

                        <div>

                            <h2>
                                Độ ẩm theo thời gian
                            </h2>

                            <p class="qt-muted qt-small">
                                {{s.history?.length||0}}
                                số đo gần nhất
                            </p>

                        </div>

                        <span class="qt-chart-key">
                            <i></i>
                            Độ ẩm (%)
                        </span>

                    </div>


                    <svg class="qt-chart"
                         viewBox="0 0 700 230">

                        <g v-for="v in [0,25,50,75,100]"
                           :key="v">

                            <line x1="40"
                                  x2="686"
                                  :y1="chartY(v)"
                                  :y2="chartY(v)"
                                  stroke="#e8eeec" />

                            <text x="29"
                                  :y="chartY(v)+4"
                                  text-anchor="end"
                                  class="qt-axis">
                                {{v}}
                            </text>

                        </g>


                        <line x1="40"
                              x2="686"
                              :y1="chartY(onThreshold)"
                              :y2="chartY(onThreshold)"
                              stroke="#d65e4e"
                              stroke-dasharray="5 5" />


                        <line x1="40"
                              x2="686"
                              :y1="chartY(offThreshold)"
                              :y2="chartY(offThreshold)"
                              stroke="#228265"
                              stroke-dasharray="5 5" />


                        <polygon v-if="points"
                                 :points="areaPoints"
                                 fill="#228265"
                                 opacity="0.09" />


                        <polyline v-if="points"
                                  :points="points"
                                  fill="none"
                                  stroke="#228265"
                                  stroke-width="3"
                                  stroke-linejoin="round" />


                        <circle v-if="s.history?.length"
                                :cx="lastPoint.x"
                                :cy="lastPoint.y"
                                r="4"
                                fill="#228265" />


                        <text x="41"
                              y="224"
                              class="qt-axis">
                            {{firstTime}}
                        </text>


                        <text x="685"
                              y="224"
                              text-anchor="end"
                              class="qt-axis">
                            {{lastTime}}
                        </text>


                        <text v-if="!s.history?.length"
                              x="360"
                              y="110"
                              text-anchor="middle"
                              class="qt-axis">
                            Đang chờ số đo đầu tiên
                        </text>

                    </svg>


                    <div class="qt-thresholds">

                        <span>
                            Bật bơm khi dưới
                            <b>{{onThreshold}}%</b>
                        </span>

                        <span>
                            Tắt bơm từ
                            <b>{{offThreshold}}%</b>
                        </span>

                        <span>
                            Khoảng giữa:
                            giữ trạng thái hiện tại
                        </span>

                    </div>

                </section>


                <!-- NHẬT KÝ -->

                <section class="qt-card qt-events">

                    <div class="qt-cardtitle">

                        <h2>
                            Nhật ký hoạt động
                        </h2>

                        <a href="/nhat-ky.csv"
                           class="qt-textlink"
                           download>
                            Tải nhật ký
                        </a>

                    </div>


                    <div class="qt-event-list">

                        <div v-for="e in (s.events||[]).slice(0,8)"
                             :key="e.id"
                             class="qt-event">

                            <time>
                                {{time(e.time)}}
                            </time>

                            <span class="qt-event-dot"
                                  :class="{warn:e.kind==='Cảnh báo'}"></span>

                            <div>

                                <b>
                                    {{e.kind}}
                                </b>

                                <p>
                                    {{e.text}}
                                </p>

                            </div>

                        </div>

                    </div>

                </section>

            </main>


            <!-- CỘT PHẢI -->

            <aside class="qt-side">


                <!-- ĐIỀU KHIỂN -->

                <section class="qt-card qt-controls">

                    <div class="qt-cardtitle">

                        <h2>
                            Điều khiển tưới
                        </h2>

                        <span class="qt-section-no">
                            01
                        </span>

                    </div>


                    <label class="qt-label">
                        Chế độ vận hành
                    </label>


                    <div class="qt-segment">

                        <button :class="{active:s.mode==='AUTO'}"
                                :disabled="blocked||s.safetyLocked"
                                @click="act('mode','AUTO')">
                            Tự động
                        </button>


                        <button :class="{active:s.mode==='MANUAL'}"
                                :disabled="blocked"
                                @click="act('mode','MANUAL')">
                            Thủ công
                        </button>

                    </div>


                    <p class="qt-small qt-muted">

                        {{
            s.mode==='AUTO'
              ? 'Dashboard tự quyết định bật/tắt bơm theo ngưỡng đã cài.'
              : 'Bạn chủ động bật hoặc tắt bơm.'
                        }}

                    </p>


                    <div class="qt-pump-buttons">

                        <button class="qt-btn primary"
                                :disabled="blocked||s.safetyLocked"
                                @click="act('pump','ON')">
                            Bật bơm
                        </button>


                        <button class="qt-btn"
                                :disabled="blocked"
                                @click="act('pump','OFF')">
                            Tắt bơm
                        </button>

                    </div>


                    <p class="qt-small qt-muted">
                        Bấm bật/tắt sẽ chuyển sang
                        chế độ thủ công.
                    </p>


                    <div v-if="s.safetyLocked"
                         class="qt-lock">

                        <b>
                            Đang khóa bảo vệ
                        </b>

                        <p>
                            Kiểm tra bơm rồi mở khóa.
                        </p>

                        <button class="qt-btn"
                                :disabled="
              stale ||
              !s.online ||
              s.pump!=='OFF' ||
              !!s.pending
            "
                                @click="act('unlock')">
                            Đã kiểm tra · mở khóa
                        </button>

                    </div>


                    <button class="qt-stop"
                            :disabled="stale||!s.online"
                            @click="act('stop')">
                        Dừng và khóa bơm
                    </button>


                    <div class="qt-notice">
                        {{
            s.notice ||
            'Hệ thống sẵn sàng.'
                        }}
                    </div>

                </section>


                <!-- SETTING NGƯỠNG -->

                <section class="qt-card qt-settings">

                    <div class="qt-cardtitle">

                        <h2>
                            Cài đặt tưới tự động
                        </h2>

                        <span class="qt-section-no">
                            02
                        </span>

                    </div>


                    <p class="qt-small qt-muted">
                        Ngưỡng được xử lý tại Node-RED.
                        Wokwi chỉ gửi độ ẩm và thực hiện lệnh bơm.
                    </p>


                    <div class="qt-number-row">

                        <label>

                            <span>
                                Bật bơm khi dưới
                            </span>

                            <div class="qt-number-box">

                                <input type="number"
                                       min="0"
                                       max="99"
                                       v-model.number="thresholdOnDraft"
                                       @focus="editingThresholds=true" />

                                <b>%</b>

                            </div>

                        </label>

                    </div>


                    <div class="qt-number-row">

                        <label>

                            <span>
                                Tắt bơm từ
                            </span>

                            <div class="qt-number-box">

                                <input type="number"
                                       min="1"
                                       max="100"
                                       v-model.number="thresholdOffDraft"
                                       @focus="editingThresholds=true" />

                                <b>%</b>

                            </div>

                        </label>

                    </div>


                    <p v-if="!thresholdValid"
                       class="qt-threshold-error">
                        Ngưỡng bật phải nhỏ hơn ngưỡng tắt
                        và nằm trong 0–100%.
                    </p>


                    <button class="qt-btn primary full"
                            :disabled="stale||!thresholdValid"
                            @click="saveThresholds">
                        Lưu ngưỡng tưới
                    </button>


                    <p class="qt-small qt-muted">

                        Hiện tại:
                        bật dưới

                        <b>
                            {{onThreshold}}%
                        </b>,

                        tắt từ

                        <b>
                            {{offThreshold}}%
                        </b>.

                    </p>

                </section>


                <!-- MÔ PHỎNG -->

                <section v-if="s.source==='SIM'"
                         class="qt-card qt-simulator">

                    <div class="qt-cardtitle">

                        <h2>
                            Thay đổi tình huống
                        </h2>

                        <span class="qt-section-no">
                            03
                        </span>

                    </div>


                    <label class="qt-label"
                           for="qt-moisture-slider">
                        Độ ẩm mô phỏng

                        <b>
                            {{draft}}%
                        </b>
                    </label>


                    <input id="qt-moisture-slider"
                           type="range"
                           min="0"
                           max="100"
                           :value="draft"
                           :disabled="stale"
                           @pointerdown="editingMoisture=true"
                           @input="draft=Number($event.target.value)"
                           @change="
            act('moisture',draft);
            editingMoisture=false
          "
                           @blur="editingMoisture=false" />


                    <div class="qt-presets">

                        <button :disabled="stale"
                                @click="setMoisture(simDry)">
                            <b>
                                {{simDry}}%
                            </b>
                            Khô
                        </button>


                        <button :disabled="stale"
                                @click="setMoisture(simMiddle)">
                            <b>
                                {{simMiddle}}%
                            </b>
                            Vùng giữ
                        </button>


                        <button :disabled="stale"
                                @click="setMoisture(simWet)">
                            <b>
                                {{simWet}}%
                            </b>
                            Đủ ẩm
                        </button>

                    </div>


                    <button class="qt-btn full"
                            :disabled="stale"
                            @click="
            act(
              'simConnection',
              !s.online
            )
          ">
                        {{
            s.online
              ? 'Thử mất kết nối'
              : 'Kết nối lại thiết bị'
                        }}
                    </button>


                    <button class="qt-btn full"
                            :disabled="
            blocked ||
            s.safetyLocked
          "
                            @click="act('timeoutDemo')">
                        Thử ngắt bơm sau 10 giây
                    </button>


                    <button class="qt-textbutton"
                            :disabled="stale"
                            @click="act('reset')">
                        Đưa mô phỏng về ban đầu
                    </button>

                </section>


                <!-- TELEGRAM -->

                <section class="qt-card qt-telegram">

                    <div class="qt-cardtitle">

                        <h2>
                            Điều khiển qua Telegram
                        </h2>

                        <span class="qt-section-no">
                            04
                        </span>

                    </div>


                    <a href="https://t.me/quangtrai_tuoicay28_bot"
                       target="_blank"
                       rel="noopener"
                       class="qt-bot">
                        @quangtrai_tuoicay28_bot ↗
                    </a>


                    <p class="qt-telegram-state">

                        <span class="qt-dot"
                              :class="{on:s.telegram?.connected}"></span>

                        {{
            s.telegram?.text ||
            'Chưa kết nối'
                        }}

                    </p>


                    <button class="qt-btn full"
                            :disabled="stale"
                            @click="
            act(
              s.telegram?.connected
                ? 'telegramStop'
                : 'telegramStart'
            )
          ">

                        {{
            s.telegram?.connected
              ? 'Ngắt Telegram'
              : 'Kết nối Telegram'
                        }}

                    </button>


                    <div class="qt-command-list">

                        <span>
                            <code>/status</code>
                            Xem tình trạng
                        </span>

                        <span>
                            <code>/pump_on</code>
                            Bật bơm
                        </span>

                        <span>
                            <code>/pump_off</code>
                            Tắt bơm
                        </span>

                    </div>


                    <p class="qt-small qt-muted">
                        Cảnh báo đất rất khô do
                        Node-RED xử lý.
                    </p>

                </section>


                <!-- NGUỒN DỮ LIỆU -->

                <section class="qt-card qt-source-card">

                    <div class="qt-cardtitle">

                        <h2>
                            Nguồn dữ liệu
                        </h2>

                        <span class="qt-section-no">
                            05
                        </span>

                    </div>


                    <div class="qt-segment">

                        <button :disabled="stale"
                                :class="{active:s.source==='SIM'}"
                                @click="act('source','SIM')">
                            Mô phỏng
                        </button>


                        <button :disabled="stale"
                                :class="{active:s.source==='MQTT'}"
                                @click="act('source','MQTT')">
                            Wokwi / MQTT
                        </button>

                    </div>


                    <p class="qt-small">

                        {{
            s.source==='SIM'
              ? 'Dữ liệu được tạo trong máy tính.'
              : s.broker
                ? 'Đã kết nối HiveMQ. Đang nhận dữ liệu Wokwi.'
                : 'Đang kết nối HiveMQ.'
                        }}

                    </p>

                </section>


                <div class="qt-side-meta">

                    <span>

                        Phản hồi lệnh gần nhất

                        <b>
                            {{
              s.rtt===null
                ? 'Chưa có'
                : s.rtt+' ms'
                            }}
                        </b>

                    </span>


                    <span>

                        Giới hạn bơm

                        <b>
                            {{s.safetySeconds}} giây
                        </b>

                    </span>

                </div>

            </aside>

        </div>


        <footer class="qt-footer">
            <span>
                Đề tài 20 · Tưới cây tự động theo độ ẩm đất
            </span>
        </footer>

    </div>
</template>


<script>
    export default {

        data() {
            return {

                draft: 50,

                editingMoisture: false,

                editingThresholds: false,

                thresholdOnDraft: 35,

                thresholdOffDraft: 60,

                receivedAt: 0,

                now: Date.now(),

                heartbeat: null
            };
        },


        computed: {

            s() {

                return this.msg?.payload?.source
                    ? this.msg.payload
                    : {
                        source: 'SIM',
                        mode: 'AUTO',
                        pump: 'OFF',
                        online: false,
                        broker: false,
                        moisture: null,
                        pending: null,
                        history: [],
                        events: [],
                        telegram: {},
                        rtt: null,
                        safetySeconds: 300,
                        elapsedSeconds: 0,
                        notice: '',
                        deviceId: 'esp32_soil_01',

                        thresholds: {
                            onBelow: 35,
                            offAt: 60,
                            alertBelow: 20
                        }
                    };
            },


            stale() {
                return (
                    this.now -
                    this.receivedAt >
                    5000
                );
            },


            blocked() {
                return (
                    this.stale ||
                    !this.s.online ||
                    !!this.s.pending
                );
            },


            onThreshold() {
                return Number(
                    this.s.thresholds?.onBelow ??
                    35
                );
            },


            offThreshold() {
                return Number(
                    this.s.thresholds?.offAt ??
                    60
                );
            },


            thresholdValid() {

                const on =
                    Number(
                        this.thresholdOnDraft
                    );

                const off =
                    Number(
                        this.thresholdOffDraft
                    );

                return (
                    Number.isFinite(on) &&
                    Number.isFinite(off) &&
                    on >= 0 &&
                    on <= 99 &&
                    off >= 1 &&
                    off <= 100 &&
                    on < off
                );
            },


            displayMoisture() {

                return (
                    this.s.moisture === null
                        ? '—'
                        : Math.round(
                            this.s.moisture
                        )
                );
            },


            moistureClass() {

                if (
                    this.s.moisture === null
                ) {
                    return '';
                }

                if (
                    this.s.moisture <
                    this.onThreshold
                ) {
                    return 'dry';
                }

                if (
                    this.s.moisture >=
                    this.offThreshold
                ) {
                    return 'wet';
                }

                return 'good';
            },


            moistureText() {

                if (
                    this.s.moisture === null
                ) {
                    return 'Chưa có số đo';
                }

                if (
                    this.s.moisture <
                    this.onThreshold
                ) {
                    return 'Đất khô';
                }

                if (
                    this.s.moisture >=
                    this.offThreshold
                ) {
                    return 'Đủ ẩm';
                }

                return 'Vùng giữ';
            },


            gaugeColor() {

                if (
                    this.s.moisture <
                    this.onThreshold
                ) {
                    return '#d65e4e';
                }

                if (
                    this.s.moisture >=
                    this.offThreshold
                ) {
                    return '#228265';
                }

                return '#d1a12d';
            },


            pumpText() {

                return this.stale
                    ? 'Chưa cập nhật'
                    : (
                        {
                            ON: 'Đang bật',
                            OFF: 'Đã tắt',
                            UNKNOWN:
                                'Chưa xác định'
                        }[this.s.pump] ||
                        'Chưa xác định'
                    );
            },


            coords() {

                const h =
                    this.s.history || [];

                const start =
                    h[0]?.time || 0;

                const span =
                    Math.max(
                        30000,

                        (
                            h[
                                h.length - 1
                            ]?.time || 0
                        ) - start
                    );

                return h.map(
                    p => ({
                        x:
                            40 +
                            (
                                p.time -
                                start
                            ) /
                            span *
                            645,

                        y:
                            this.chartY(
                                p.value
                            )
                    })
                );
            },


            points() {

                return this.coords
                    .map(
                        p =>
                            p.x +
                            ',' +
                            p.y
                    )
                    .join(' ');
            },


            areaPoints() {

                return this.coords.length
                    ? (
                        '40,196 ' +
                        this.points +
                        ' ' +
                        this.lastPoint.x +
                        ',196'
                    )
                    : '';
            },


            lastPoint() {

                return (
                    this.coords[
                    this.coords.length - 1
                    ] ||
                    {
                        x: 40,
                        y: 196
                    }
                );
            },


            firstTime() {

                return this.s.history?.length
                    ? this.time(
                        this.s.history[0].time
                    )
                    : '';
            },


            lastTime() {

                const h =
                    this.s.history || [];

                return h.length
                    ? this.time(
                        h[
                            h.length - 1
                        ].time
                    )
                    : '';
            },


            simDry() {

                return Math.max(
                    0,
                    this.onThreshold - 5
                );
            },


            simMiddle() {

                return Math.round(
                    (
                        this.onThreshold +
                        this.offThreshold
                    ) / 2
                );
            },


            simWet() {

                return Math.min(
                    100,
                    this.offThreshold + 5
                );
            }

        },


        watch: {

            msg: {

                deep: true,

                handler(value) {

                    if (
                        !value?.payload?.source
                    ) {
                        return;
                    }

                    this.receivedAt =
                        Date.now();


                    if (
                        !this.editingMoisture
                    ) {

                        this.draft =
                            Math.round(
                                value.payload
                                    .moisture ??
                                50
                            );
                    }


                    if (
                        !this.editingThresholds
                    ) {

                        this.thresholdOnDraft =
                            Number(
                                value.payload
                                    .thresholds
                                    ?.onBelow ??
                                35
                            );

                        this.thresholdOffDraft =
                            Number(
                                value.payload
                                    .thresholds
                                    ?.offAt ??
                                60
                            );
                    }
                }
            }
        },


        methods: {

            act(type, value) {

                this.send({
                    payload: {
                        type,
                        value
                    }
                });
            },


            saveThresholds() {

                if (
                    !this.thresholdValid
                ) {
                    return;
                }

                this.act(
                    'thresholds',
                    {
                        onBelow:
                            Number(
                                this.thresholdOnDraft
                            ),

                        offAt:
                            Number(
                                this.thresholdOffDraft
                            )
                    }
                );

                this.editingThresholds =
                    false;
            },


            setMoisture(value) {

                this.draft =
                    value;

                this.act(
                    'moisture',
                    value
                );
            },


            time(t) {

                return new Date(t)
                    .toLocaleTimeString(
                        'vi-VN',
                        {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                        }
                    );
            },


            chartY(v) {

                return (
                    196 -
                    v * 1.7
                );
            }

        },


        mounted() {

            this.receivedAt =
                Date.now();

            this.heartbeat =
                setInterval(
                    () => {
                        this.now =
                            Date.now();
                    },
                    1000
                );
        },


        unmounted() {

            clearInterval(
                this.heartbeat
            );
        }
    };
</script>


<style>
    body {
        background: #f3f6f3 !important
    }

    .v-main {
        padding-top: 0 !important
    }

    .v-app-bar, .v-navigation-drawer {
        display: none !important
    }

    .nrdb-ui-group {
        background: transparent !important;
        box-shadow: none !important;
        border: none !important
    }

    .nrdb-ui-group-title {
        display: none !important
    }

    .nrdb-ui-page,
    .nrdb-ui-template {
        padding: 0 !important
    }

    .v-container {
        max-width: 1600px !important
    }

    .qt-app {
        font-family: "Segoe UI",Arial,sans-serif;
        color: #203b35;
        width: 100%;
        max-width: 1400px;
        margin: 0 auto;
        padding: 26px 32px 18px;
        font-size: 15px;
        line-height: 1.5
    }

        .qt-app * {
            box-sizing: border-box
        }

        .qt-app button,
        .qt-app input {
            font: inherit
        }

        .qt-app button {
            cursor: pointer
        }

            .qt-app button:disabled {
                opacity: .45;
                cursor: not-allowed
            }

    .qt-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-bottom: 24px
    }

    .qt-brand {
        display: flex;
        align-items: center;
        gap: 12px
    }

        .qt-brand strong {
            letter-spacing: 2px;
            font-size: 17px;
            display: block
        }

        .qt-brand span:not(.qt-logo),
        .qt-owner span {
            display: block;
            font-size: 12px;
            color: #6d7c76;
            margin-top: 2px
        }

    .qt-logo {
        width: 48px;
        height: 48px;
        background: #214f40;
        border-radius: 15px;
        display: grid;
        place-items: center;
        color: #e0ecce;
        font-size: 36px
    }

    .qt-owner {
        text-align: right;
        font-size: 14px
    }

    .qt-topline {
        display: flex;
        justify-content: flex-end;
        margin-bottom: 20px
    }

    .qt-source {
        font-size: 12px;
        font-weight: 600;
        border: 1px solid #ddcba1;
        background: #fbf4e3;
        padding: 7px 13px;
        border-radius: 30px;
        color: #8f691f;
        display: flex;
        gap: 7px;
        align-items: center
    }

        .qt-source i {
            width: 6px;
            height: 6px;
            background: currentColor;
            border-radius: 50%
        }

        .qt-source.real {
            background: #e5f1ee;
            color: #216955;
            border-color: #bcd8cd
        }

    .qt-hero {
        background: #234e40;
        color: #fff;
        border-radius: 20px;
        padding: 26px 30px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 22px;
        margin-bottom: 22px
    }

    .qt-eyebrow {
        font-size: 10px;
        letter-spacing: 2px;
        color: #bbd1bf;
        font-weight: 700
    }

    .qt-hero h1 {
        font-size: 32px;
        line-height: 1.2;
        margin: 8px 0
    }

    .qt-hero p {
        font-size: 13px;
        color: #cbdcd2;
        margin: 0
    }

    .qt-hero-status {
        display: flex;
        gap: 10px;
        align-items: center;
        min-width: 220px;
        border-left: 1px solid #6f9383;
        padding-left: 25px
    }

        .qt-hero-status small {
            display: block;
            color: #b9cfbe;
            font-size: 12px
        }

    .qt-dot {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #c47a67;
        flex-shrink: 0
    }

        .qt-dot.on {
            background: #8ecd94;
            box-shadow: 0 0 0 4px #96cda218
        }

    .qt-layout {
        display: grid;
        grid-template-columns: minmax(0,1fr) 345px;
        gap: 20px
    }

    .qt-main,
    .qt-side {
        display: flex;
        flex-direction: column;
        gap: 20px
    }

    .qt-card {
        background: #fff;
        border: 1px solid #e3e9e2;
        border-radius: 17px;
        padding: 23px
    }

        .qt-card h2 {
            font-size: 16px;
            margin: 0;
            color: #294337
        }

        .qt-card p {
            margin: 8px 0
        }

    .qt-cardtitle {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        margin-bottom: 14px
    }

    .qt-muted {
        color: #738176
    }

    .qt-small {
        font-size: 12px;
        line-height: 1.6
    }

    .qt-metrics {
        display: grid;
        grid-template-columns: 1.1fr 1fr;
        gap: 20px
    }

    .qt-chip {
        background: #f0f3ee;
        border-radius: 20px;
        padding: 5px 10px;
        font-size: 11px;
        font-weight: 650
    }

        .qt-chip.dry {
            background: #fbede8;
            color: #b55440
        }

        .qt-chip.good {
            background: #fbf3dd;
            color: #95771f
        }

        .qt-chip.wet {
            background: #e9f4ed;
            color: #327951
        }

    .qt-gauge {
        max-width: 255px;
        margin: 14px auto 10px
    }

        .qt-gauge svg {
            width: 100%
        }

    .qt-gauge-number {
        font-size: 48px;
        font-weight: 650;
        fill: #244237
    }

    .qt-axis {
        font-size: 11px;
        fill: #839087;
        font-family: "Segoe UI",Arial,sans-serif
    }

    .qt-gauge-legend {
        display: flex;
        gap: 12px;
        justify-content: center;
        font-size: 10px;
        color: #768279
    }

        .qt-gauge-legend span {
            display: flex;
            align-items: center;
            gap: 4px;
            white-space: nowrap
        }

        .qt-gauge-legend i {
            width: 6px;
            height: 6px;
            border-radius: 50%
        }

    .qt-moisture > .qt-muted {
        text-align: center
    }

    .qt-live {
        width: 10px;
        height: 10px;
        background: #a9b7ad;
        border-radius: 50%
    }

        .qt-live.on {
            background: #44a370
        }

        .qt-live.unknown {
            background: #ce9565
        }

    .qt-pump-card {
        display: flex;
        flex-direction: column
    }

    .qt-pump-icon {
        width: 76px;
        height: 76px;
        border-radius: 50%;
        background: #f0f5ef;
        color: #a0b1a3;
        margin: 8px auto;
        padding: 12px
    }

        .qt-pump-icon svg {
            width: 100%;
            height: 100%
        }

    .watering .qt-pump-icon {
        background: #e2f2e8;
        color: #348268
    }

    .qt-pump-title {
        font-size: 28px;
        text-align: center
    }

    .qt-pump-card > p {
        font-size: 12px;
        color: #77857c;
        text-align: center
    }

    .qt-pump-footer {
        margin-top: auto;
        border-top: 1px solid #e9eee7;
        padding-top: 14px;
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: #758176
    }

    .qt-chart {
        width: 100%;
        display: block
    }

    .qt-chart-key {
        font-size: 11px;
        color: #75877d;
        display: flex;
        gap: 6px;
        align-items: center
    }

        .qt-chart-key i {
            height: 3px;
            width: 16px;
            background: #228265
        }

    .qt-thresholds {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 16px;
        padding-top: 12px;
        border-top: 1px solid #eef1eb;
        font-size: 11px;
        color: #748276
    }

    .qt-section-no {
        font-size: 12px;
        color: #a4b0a5
    }

    .qt-label {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        font-weight: 600;
        color: #627462;
        margin: 14px 0 9px
    }

    .qt-segment {
        display: flex;
        background: #edf2ec;
        border-radius: 10px;
        padding: 4px
    }

        .qt-segment button {
            flex: 1;
            padding: 9px 5px;
            border: 0;
            background: none;
            border-radius: 7px;
            color: #6e7e70;
            font-weight: 600
        }

            .qt-segment button.active {
                background: #fff;
                color: #226347
            }

    .qt-pump-buttons {
        display: flex;
        gap: 10px;
        margin-top: 17px
    }

        .qt-pump-buttons button {
            flex: 1
        }

    .qt-btn {
        border: 1px solid #dce5da;
        border-radius: 10px;
        padding: 10px 14px;
        background: #fff;
        color: #466044;
        font-weight: 600;
        font-size: 13px !important
    }

        .qt-btn.primary {
            background: #2b7658;
            color: #fff;
            border-color: #2b7658
        }

        .qt-btn.full {
            display: block;
            width: 100%;
            margin-top: 10px
        }

    .qt-stop {
        width: 100%;
        border: 1px solid #edcfca;
        background: #fff8f5;
        border-radius: 10px;
        padding: 10px;
        color: #b35a48;
        font-weight: 600;
        margin-top: 12px
    }

    .qt-notice {
        margin-top: 16px;
        font-size: 12px;
        color: #7b877a
    }

    .qt-lock {
        margin-top: 12px;
        border: 1px solid #e4c295;
        border-radius: 10px;
        padding: 12px;
        background: #fff9eb;
        color: #846028;
        font-size: 12px
    }

    .qt-settings,
    .qt-simulator {
        background: #fbfcf8
    }

    .qt-number-row {
        margin: 14px 0
    }

        .qt-number-row label {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 15px;
            font-size: 12px;
            color: #627462;
            font-weight: 600
        }

    .qt-number-box {
        display: flex;
        align-items: center;
        gap: 6px
    }

        .qt-number-box input {
            width: 75px;
            border: 1px solid #dce5da;
            border-radius: 9px;
            padding: 8px;
            text-align: center;
            color: #244237;
            background: #fff
        }

    .qt-threshold-error {
        font-size: 11px;
        color: #b55440;
        background: #fbede8;
        padding: 8px;
        border-radius: 8px
    }

    .qt-simulator input[type=range] {
        width: 100%;
        accent-color: #397553;
        margin: 5px 0 14px
    }

    .qt-presets {
        display: flex;
        gap: 8px;
        margin-bottom: 16px
    }

        .qt-presets button {
            flex: 1;
            border: 1px solid #e1e8d8;
            background: #fff;
            border-radius: 9px;
            padding: 8px 0;
            font-size: 11px;
            color: #768267
        }

        .qt-presets b {
            display: block;
            font-size: 16px;
            color: #4b6448
        }

    .qt-textbutton {
        border: 0;
        background: none;
        padding: 9px 0 0;
        color: #6c8168;
        font-size: 12px !important;
        text-decoration: underline
    }

    .qt-bot {
        display: block;
        font-size: 12px;
        font-weight: 600;
        color: #3a7d98;
        text-decoration: none
    }

    .qt-telegram-state {
        display: flex;
        gap: 8px;
        align-items: center;
        font-size: 12px;
        color: #7b867e
    }

    .qt-command-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 16px 0
    }

        .qt-command-list span {
            display: flex;
            gap: 9px;
            font-size: 12px;
            color: #7b887b
        }

        .qt-command-list code {
            color: #527f86;
            width: 92px;
            background: #f3f7f6;
            border-radius: 5px;
            padding: 1px 5px
        }

    .qt-event-list {
        max-height: 330px;
        overflow: auto
    }

    .qt-event {
        display: flex;
        gap: 12px;
        margin: 17px 0;
        font-size: 12px
    }

        .qt-event time {
            font-size: 11px;
            color: #99a393;
            min-width: 54px
        }

    .qt-event-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #83ab8a;
        margin-top: 8px;
        flex-shrink: 0
    }

        .qt-event-dot.warn {
            background: #d0804b
        }

    .qt-textlink {
        font-size: 12px;
        color: #487c5e;
        text-decoration: none
    }

    .qt-side-meta {
        font-size: 11px;
        color: #8a9588;
        padding: 0 4px;
        display: flex;
        flex-direction: column;
        gap: 9px
    }

        .qt-side-meta span {
            display: flex;
            justify-content: space-between
        }

    .qt-footer {
        color: #8b9789;
        font-size: 11px;
        margin-top: 28px;
        padding: 16px 3px;
        border-top: 1px solid #e0e7dc
    }

    .qt-warning {
        background: #fff0da;
        color: #8a5c19;
        padding: 12px 20px;
        border-radius: 10px;
        margin-bottom: 15px;
        font-size: 13px
    }

    @media(max-width:760px) {

        .qt-layout {
            grid-template-columns: 1fr
        }

        .qt-metrics {
            grid-template-columns: 1fr
        }

        .qt-owner {
            display: none
        }

        .qt-hero {
            display: block
        }

        .qt-hero-status {
            border: 0;
            padding: 18px 0 0
        }

        .qt-app {
            padding: 16px 10px
        }
    }
</style>