'use strict';
const fs=require('node:fs'),path=require('node:path');
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22 || (major===22 && minor<9)){console.error('Cần Node.js từ 22.9 trở lên. Hãy cài Node.js 24 LTS từ nodejs.org rồi mở lại.');process.exit(1);}
try{
 const c=JSON.parse(fs.readFileSync(path.join(__dirname,'../cau-hinh.json'),'utf8'));
 if(!Number.isInteger(c.port)||c.port<1024||c.port>65535)throw new Error();
 if(!c.deviceId||!c.mqtt?.url||!c.mqtt?.prefix||!Array.isArray(c.telegram?.allowedUserIds))throw new Error();
 console.log('Node.js và file cấu hình hợp lệ.');
}catch{console.error('File cau-hinh.json bị thiếu hoặc sai cấu trúc. Khôi phục bản đi kèm.');process.exit(1);}
