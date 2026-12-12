@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Demo tưới cây - Quang Trãi - Nhóm 28
where node >nul 2>nul
if errorlevel 1 (
 echo Chưa tìm thấy Node.js. Cài Node.js rồi mở lại file này.
 pause
 exit /b 1
)
if not exist cau-hinh.json (
 copy /y cau-hinh.mau.json cau-hinh.json >nul
 echo Đã tạo cau-hinh.json từ cau-hinh.mau.json. Điền token Telegram nếu muốn dùng bot.
)
node src\check.js
if errorlevel 1 (
 pause
 exit /b 1
)
if not exist node_modules\node-red\package.json (
 echo Bạn cần chạy CAI_DAT_LAN_DAU.bat trước.
 pause
 exit /b 1
)
node src\server.js
pause
