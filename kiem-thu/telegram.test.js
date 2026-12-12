'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {Controller}=require('../src/controller');const {Telegram}=require('../src/telegram');
function setup(){const calls=[];const c=new Controller();const t=new Telegram(c,{allowedUserIds:[123],chatId:'',username:'test',token:'test'},async(method,body)=>{calls.push({method,body});return true;});return {c,t,calls};}
const message=text=>({text,from:{id:123},chat:{id:123,type:'private'},date:Math.floor(Date.now()/1000)});
test('Bot chỉ nhận người được phép và cần /start trước',async()=>{
 const {c,t,calls}=setup();await t.processMessage(message('/pump_on'));assert.equal(c.pending,null);
 await t.processMessage({...message('/start'),from:{id:999}});assert.equal(calls.length,0);
 await t.processMessage(message('/start'));assert.equal(t.chatId,123);assert.match(calls[0].body.text,/MÔ PHỎNG/);
});
test('Các lệnh status, pump_on, pump_off đúng ngữ nghĩa tiếng Việt',async()=>{
 const {c,t,calls}=setup();await t.processMessage(message('/start'));await t.processMessage(message('/status'));
 assert.match(calls.at(-1).body.text,/Độ ẩm: 50%/);
 await t.processMessage(message('/pump_on'));assert.equal(c.pending.target,'ON');assert.equal(c.mode,'MANUAL');
 assert.match(calls.at(-1).body.text,/đang chờ phản hồi/);
 c.acknowledge({state:'ON',command_id:c.pending.id});await t.processMessage(message('/pump_off'));assert.equal(c.pending.target,'OFF');
});
test('Không xử lý lệnh Telegram tồn từ quá 60 giây',async()=>{
 const {c,t}=setup();await t.processMessage(message('/start'));
 await t.processMessage({...message('/pump_on'),date:Math.floor(Date.now()/1000)-120});assert.equal(c.pending,null);
});
test('Tin cảnh báo gắn nhãn mô phỏng và chống lặp',async()=>{
 const {c,t,calls}=setup();await t.processMessage(message('/start'));t.running=true;c.telegram.connected=true;
 const a={type:'LOW_MOISTURE',text:'Đất rất khô: 15%.',simulated:true};
 await t.sendAlert(a);await t.sendAlert(a);assert.equal(calls.length,2);assert.match(calls.at(-1).body.text,/MÔ PHỎNG/);
 t.stop();assert.equal(t.chatId,null);
});
