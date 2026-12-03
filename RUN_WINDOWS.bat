@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum tersedia. Pasang Node.js 24 LTS, lalu buka ulang file ini.
  pause
  exit /b 1
)
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo npm belum tersedia. Periksa instalasi Node.js.
  pause
  exit /b 1
)
call npm.cmd run dev
if errorlevel 1 pause
endlocal
