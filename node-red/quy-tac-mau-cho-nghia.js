// Dán vào Function node có 3 đầu ra: lệnh bơm, trạng thái chế độ, cảnh báo.
// Luồng mẫu để GHÉP NHÓM, không chạy trong bản mô phỏng mặc định của Trãi.
// Prefix n28 và dev_id cần khớp cấu hình cả nhóm.
const now = Date.now();
const prefix = 'n28';
let s = context.get('trangThai') || {mode:'MANUAL',pump:'OFF',since:null,lastSeen:0,moisture:null,locked:false,lastCommandAt:0};
let p = msg.payload;
if (typeof p === 'string') { try { p=JSON.parse(p); } catch { return null; } }
if (msg.retain === true) return null;
const command=[], status=[], alert=[];
const sendPump=(action,source)=>{
 command.push({topic:prefix+'/actuator/pump/command',payload:JSON.stringify({action,source,mode:s.mode,command_id:'nghia-'+now}),retain:false,qos:'0'});
 s.lastCommandAt=now;
};
const updatePump=state=>{
 if(state==='ON' && s.pump!=='ON')s.since=now;
 if(state==='OFF')s.since=null;
 s.pump=state;
};
if (msg.topic===prefix+'/sensor/soil_moisture') {
 if(!p||p.dev_id!=='esp32_soil_01'||typeof p.moisture_pct!=='number'||!Number.isFinite(p.moisture_pct)||p.moisture_pct<0||p.moisture_pct>100||!['ON','OFF'].includes(p.pump_state))return null;
 s.lastSeen=now;s.moisture=p.moisture_pct;updatePump(p.pump_state);
} else if (msg.topic===prefix+'/actuator/pump/status') {
 if(!p||!['ON','OFF'].includes(p.state))return null;
 if(p.dev_id&&p.dev_id!=='esp32_soil_01')return null;
 updatePump(p.state);
} else if (msg.topic===prefix+'/system/mode/command') {
 if(!p||!['AUTO','MANUAL'].includes(p.mode))return null;
 if(p.mode==='AUTO'&&s.locked&&s.pump!=='OFF')return null;
 if(p.mode==='AUTO'&&s.pump==='OFF')s.locked=false;
 s.mode=p.mode;
 status.push({topic:prefix+'/system/mode/status',payload:JSON.stringify({mode:s.mode,command_id:p.command_id}),retain:false,qos:'0'});
}
const fresh=s.lastSeen>0&&now-s.lastSeen<15000;
if(s.pump==='ON'&&s.since!==null&&now-s.since>=300000&&!s.locked){
 s.locked=true;s.mode='MANUAL';sendPump('OFF','SAFETY');
 alert.push({topic:prefix+'/system/alert',payload:JSON.stringify({type:'PUMP_TIMEOUT',dev_id:'esp32_soil_01',msg:'Bơm chạy quá 5 phút'}),retain:false,qos:'0'});
 status.push({topic:prefix+'/system/mode/status',payload:JSON.stringify({mode:'MANUAL'}),retain:false,qos:'0'});
}
if(!fresh&&s.pump==='ON'&&!s.locked){
 s.locked=true;s.mode='MANUAL';sendPump('OFF','SAFETY');
 status.push({topic:prefix+'/system/mode/status',payload:JSON.stringify({mode:'MANUAL'}),retain:false,qos:'0'});
}
if(s.locked&&s.pump==='ON'&&now-s.lastCommandAt>=5000)sendPump('OFF','SAFETY');
if(fresh&&s.mode==='AUTO'&&!s.locked&&now-s.lastCommandAt>=3000){
 if(s.moisture<35&&s.pump==='OFF')sendPump('ON','AUTO');
 else if(s.moisture>=60&&s.pump==='ON')sendPump('OFF','AUTO');
}
context.set('trangThai',s);
node.status({fill:fresh?'green':'yellow',shape:'dot',text:(s.mode==='AUTO'?'Tự động':'Thủ công')+(s.locked?' · khóa bảo vệ':'')});
return [command.length?command:null,status.length?status:null,alert.length?alert:null];
