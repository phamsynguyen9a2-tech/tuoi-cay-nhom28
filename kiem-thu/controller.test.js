'use strict';
const {test}=require('node:test'); const assert=require('node:assert/strict');
const {Controller}=require('../src/controller');
function fixture(){let now=1000000;const c=new Controller({},()=>now);return {c,advance(ms){now+=ms;c.tick();},ack(){now+=200;c.tick();}};}
test('Đất khô bật, vùng giữa giữ trạng thái, đủ ẩm dừng',()=>{
 const {c,advance,ack}=fixture();c.handle({type:'moisture',value:30});advance(1);
 assert.equal(c.pump,'OFF');assert.equal(c.pending.target,'ON');ack();assert.equal(c.pump,'ON');
 c.handle({type:'moisture',value:50});advance(1);assert.equal(c.pump,'ON');assert.equal(c.pending,null);
 c.handle({type:'moisture',value:60});advance(1);ack();assert.equal(c.pump,'OFF');
 c.handle({type:'moisture',value:35});advance(1);assert.equal(c.pump,'OFF');
});
test('Thủ công không bị tự động ghi đè',()=>{
 const {c,ack,advance}=fixture();c.handle({type:'moisture',value:90});c.handle({type:'pump',value:'ON'});ack();
 assert.equal(c.mode,'MANUAL');assert.equal(c.pump,'ON');advance(4000);assert.equal(c.pump,'ON');
 c.handle({type:'mode',value:'AUTO'});advance(1);ack();assert.equal(c.pump,'OFF');
});
test('Giới hạn 5 phút khóa bảo vệ và không tự bật lại khi đất khô',()=>{
 const {c,advance,ack}=fixture();c.handle({type:'moisture',value:10});advance(1);ack();
 advance(300001);assert.equal(c.safetyLocked,true);ack();assert.equal(c.pump,'OFF');
 advance(10000);assert.equal(c.pump,'OFF');assert.equal(c.mode,'MANUAL');
 c.handle({type:'pump',value:'ON'});assert.equal(c.pending,null);
 c.handle({type:'unlock'});assert.equal(c.safetyLocked,false);assert.equal(c.mode,'MANUAL');
});
test('Thử nhanh chỉ rút ngắn trong mô phỏng',()=>{
 const {c,advance,ack}=fixture();c.handle({type:'timeoutDemo'});ack();advance(10001);ack();
 assert.equal(c.pump,'OFF');assert.equal(c.safetyLocked,true);
 c.handle({type:'unlock'});assert.equal(c.snapshot().safetySeconds,300);
 c.changeSource('MQTT');c.handle({type:'timeoutDemo'});assert.equal(c.snapshot().safetySeconds,300);
});
test('Mất kết nối khi đang tưới: báo chưa xác định và khóa tự động',()=>{
 const {c,advance,ack}=fixture();c.handle({type:'pump',value:'ON'});ack();c.handle({type:'simConnection',value:false});advance(1);
 assert.equal(c.snapshot().pump,'UNKNOWN');assert.equal(c.safetyLocked,true);
 c.handle({type:'simConnection',value:true});advance(1);assert.equal(c.pump,'OFF');assert.equal(c.mode,'MANUAL');
});
test('Không đổi nguồn khi bơm đang bật hoặc đang chờ ACK',()=>{
 const {c,ack}=fixture();c.handle({type:'pump',value:'ON'});c.changeSource('MQTT');assert.equal(c.source,'SIM');
 ack();c.changeSource('MQTT');assert.equal(c.source,'SIM');
});
test('Cảnh báo đất rất khô có chốt, chỉ tái kích khi hồi đến 25%',()=>{
 const {c,advance}=fixture();let alerts=0;c.on('alert',a=>{if(a.type==='LOW_MOISTURE')alerts++;});
 c.handle({type:'moisture',value:15});advance(1);c.handle({type:'moisture',value:18});advance(1);assert.equal(alerts,1);
 c.handle({type:'moisture',value:24});c.handle({type:'moisture',value:15});assert.equal(alerts,1);
 c.handle({type:'moisture',value:25});c.handle({type:'moisture',value:15});assert.equal(alerts,2);
});
test('MQTT chỉ nhận dữ liệu mới đúng thiết bị và đúng schema',()=>{
 const {c,advance}=fixture();c.changeSource('MQTT');c.broker=true;
 const p={dev_id:'esp32_soil_01',moisture_pct:40,pump_state:'OFF'};
 assert.equal(c.ingest(p,true),false);assert.equal(c.ingest({...p,dev_id:'khac'}),false);
 assert.equal(c.ingest({...p,moisture_pct:101}),false);assert.equal(c.ingest({...p,moisture_pct:'40'}),false);
 assert.equal(c.ingest(p),true);advance(1);assert.equal(c.onlineNow(),true);advance(15001);assert.equal(c.onlineNow(),false);
});
test('MQTT không tự chạy luật của tầng 3; lệnh thủ công chờ ACK chế độ',()=>{
 const {c,advance}=fixture();const commands=[];c.on('command',x=>commands.push(x));
 c.changeSource('MQTT');c.broker=true;c.ingest({dev_id:'esp32_soil_01',moisture_pct:10,pump_state:'OFF'});advance(1);
 assert.equal(commands.length,0);
 c.handle({type:'pump',value:'ON'});assert.equal(c.pending.kind,'mode');assert.equal(commands[0].kind,'mode');
 const modeId=c.pending.id;c.acknowledge({mode:'MANUAL',command_id:modeId},'mode');
 assert.equal(c.pending.kind,'pump');assert.equal(commands[1].payload.action,'ON');
 assert.equal(c.pump,'OFF');const pumpId=c.pending.id;
 c.acknowledge({state:'ON',command_id:pumpId});assert.equal(c.pump,'ON');assert.equal(c.pending,null);
});
test('ACK cũ/retained không xác nhận lệnh, timeout không báo thành công',()=>{
 const {c,advance}=fixture();c.changeSource('MQTT');c.broker=true;
 c.ingest({dev_id:'esp32_soil_01',moisture_pct:50,pump_state:'OFF'});c.mode='MANUAL';
 c.handle({type:'pump',value:'ON'});const id=c.pending.id;
 assert.equal(c.acknowledge({state:'ON',command_id:id},'pump',true),false);
 c.acknowledge({state:'ON',command_id:'lenh-cu'});assert.ok(c.pending);
 advance(5001);assert.equal(c.safetyLocked,true);assert.equal(c.pending.target,'OFF');
});
test('Telemetry không được dùng để giả xác nhận ACK',()=>{
 const {c}=fixture();c.changeSource('MQTT');c.broker=true;c.mode='MANUAL';
 c.ingest({dev_id:'esp32_soil_01',moisture_pct:50,pump_state:'OFF'});c.handle({type:'pump',value:'ON'});
 c.ingest({dev_id:'esp32_soil_01',moisture_pct:50,pump_state:'ON'});assert.ok(c.pending);assert.equal(c.rtt,null);
});
test('Không thể mở khóa khi bơm chưa xác nhận tắt',()=>{
 const {c,ack}=fixture();c.handle({type:'pump',value:'ON'});ack();c.handle({type:'stop'});c.handle({type:'unlock'});
 assert.equal(c.safetyLocked,true);ack();c.handle({type:'unlock'});assert.equal(c.safetyLocked,false);
});
