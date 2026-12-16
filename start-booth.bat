@echo off
REM ==========================================================
REM  Photobooth Studio - jalankan server lokal + buka browser
REM  Membutuhkan Node.js (https://nodejs.org) versi 16 ke atas
REM ==========================================================
title Photobooth Studio Server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [!] Node.js belum terpasang.
  echo      Unduh di https://nodejs.org lalu jalankan file ini lagi.
  echo      Alternatif: jika Python terpasang, jalankan  python -m http.server 8080
  echo.
  pause
  exit /b 1
)

node server.js --port 8080 --open
pause
