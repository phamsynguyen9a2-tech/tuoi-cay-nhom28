@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Cài đặt demo Quang Trãi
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
echo Đang tải các thư viện. Cần có Internet trong lần cài đầu tiên.
call npm ci --no-audit --no-fund
if errorlevel 1 (
 echo Cài đặt chưa thành công. Kiểm tra Internet rồi chạy lại.
 pause
 exit /b 1
)
echo.
echo ĐÃ CÀI XONG. Mở CHAY_DEMO.bat để trình diễn.
pause
