'use strict';
const fs = require('node:fs');
const path = require('node:path');
function buildFlow(root) {
 const flow = [
  {id:'qt-tab',type:'tab',label:'Quang Trãi • Buổi 4',disabled:false,info:'Chạy bằng CHAY_DEMO.bat. Giao diện Dashboard 2; bộ điều khiển được nạp bởi src/server.js. Không nhập riêng luồng này vào Node-RED khác khi chưa cấu hình global.qt.'},
  {id:'qt-base',type:'ui-base',name:'Vườn nhỏ • Nhóm 28',path:'/vuon',includeClientData:false,acceptsClientConfig:[],showPathInSidebar:false,headerContent:'none',navigationStyle:'none',titleBarStyle:'hidden',showReconnectNotification:false,showDisconnectNotification:false,allowInstall:false},
  {id:'qt-theme',type:'ui-theme',name:'Vườn xanh',colors:{surface:'#ffffff',primary:'#2b7658',bgPage:'#f3f6f3',groupBg:'#f3f6f3',groupOutline:'#f3f6f3'},sizes:{density:'default',pagePadding:'0px',groupGap:'0px',groupBorderRadius:'0px',widgetGap:'0px'}},
  {id:'qt-page',type:'ui-page',name:'Tưới cây tự động',ui:'qt-base',path:'/tuoi-cay',icon:'sprout',layout:'grid',theme:'qt-theme',order:1,className:'qt-page-layout',visible:true,disabled:false,breakpoints:[{name:'Điện thoại',px:0,cols:12},{name:'Máy tính',px:768,cols:12}]},
  {id:'qt-group',type:'ui-group',name:'Bảng điều khiển',page:'qt-page',width:12,height:1,order:1,showTitle:false,className:'qt-group-panel',visible:true,disabled:false,groupType:'default'},
  {id:'qt-tick',type:'inject',z:'qt-tab',name:'Cập nhật mỗi nửa giây',props:[{p:'payload'}],repeat:'0.5',once:true,onceDelay:'1',payload:'',payloadType:'date',x:190,y:140,wires:[['qt-snapshot']]},
  {id:'qt-snapshot',type:'function',z:'qt-tab',name:'Đọc trạng thái hệ thống',func:'const qt = global.get("qt");\nif (!qt) return null;\nreturn {payload:qt.snapshot()};',outputs:1,noerr:0,initialize:'',finalize:'',libs:[],x:470,y:140,wires:[['qt-ui']]},
  {id:'qt-ui',type:'ui-template',z:'qt-tab',group:'qt-group',page:'',ui:'',name:'Giao diện tiếng Việt',order:1,width:12,height:0,head:'',format:fs.readFileSync(path.join(root,'giao-dien/bang-dieu-khien.vue'),'utf8'),storeOutMessages:true,passthru:false,resendOnRefresh:true,templateScope:'local',className:'qt-template',x:740,y:140,wires:[['qt-action']]},
  {id:'qt-action',type:'function',z:'qt-tab',name:'Nhận thao tác người dùng',func:'const qt = global.get("qt");\nif (qt && msg.payload?.type) qt.action(msg.payload);\nreturn null;',outputs:0,noerr:0,initialize:'',finalize:'',libs:[],x:750,y:250,wires:[]},
  {id:'qt-note1',type:'comment',z:'qt-tab',name:'Mở trình diễn tại /vuon/tuoi-cay',info:'Toàn bộ trạng thái chạy phía máy chủ. Giao diện chỉ gửi yêu cầu và nhận trạng thái. Đèn bơm không đổi giả ngay khi bấm.',x:280,y:60,wires:[]},
  {id:'qt-note2',type:'comment',z:'qt-tab',name:'MQTT và Telegram: src/mqtt-adapter.js, src/telegram.js',info:'Mặc định mô phỏng nội bộ. Chỉ khi chọn MQTT mới kết nối máy chủ. Telegram chỉ bắt đầu khi bấm nút Kết nối Telegram. Không có token trong luồng giao diện.',x:440,y:350,wires:[]}
 ];
 return flow;
}
module.exports = { buildFlow };
