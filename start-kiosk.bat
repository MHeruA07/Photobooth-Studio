@echo off
REM ==========================================================
REM  Photobooth Studio - MODE KIOSK (layar penuh + cetak tanpa dialog)
REM  --kiosk-printing : langsung cetak ke printer DEFAULT Windows
REM  Pastikan HiTi P525L sudah dijadikan printer default.
REM  Keluar dari kiosk: Alt+F4
REM ==========================================================
title Photobooth Studio - Kiosk
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js belum terpasang. Unduh di https://nodejs.org
  pause
  exit /b 1
)

REM Jalankan server di jendela terpisah (diminimalkan)
start "Photobooth Server" /min cmd /c "node server.js --port 8080"
timeout /t 2 /nobreak >nul

set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"

if not exist "%CHROME%" (
  echo [!] Chrome / Edge tidak ditemukan. Buka manual: http://localhost:8080
  pause
  exit /b 1
)

start "" "%CHROME%" --kiosk --kiosk-printing --user-data-dir="%~dp0.kiosk-profile" --autoplay-policy=no-user-gesture-required --disable-pinch --overscroll-history-navigation=0 http://localhost:8080/index.html
