@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Can cai Node.js 22.19 tro len tu https://nodejs.org/ roi mo lai tep nay.
  pause
  exit /b 1
)
node choi.mjs
if errorlevel 1 pause
