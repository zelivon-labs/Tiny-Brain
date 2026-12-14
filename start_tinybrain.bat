@echo off
chcp 65001 >nul
title Tiny Brain AI Engine
cd /d "%~dp0"

if not exist "venv\Scripts\python.exe" (
    echo [ERROR] Virtual environment not found.
    echo Please create it: python -m venv venv ^&^& venv\Scripts\pip install -r requirements.txt
    pause
    exit /b 1
)

echo ========================================================
echo                 TINY BRAIN AI SYSTEM
echo ========================================================
echo  [1] Start Web Server and Open Browser UI
echo  [2] Start Interactive Terminal Chat Shell (CLI)
echo  [3] Start Server with Cloudflare Public Tunnel
echo  [4] Run Full Test Suite (Verification)
echo ========================================================
set /p choice="Enter your choice (1, 2, 3, or 4): "

if "%choice%"=="1" goto web
if "%choice%"=="2" goto cli
if "%choice%"=="3" goto tunnel
if "%choice%"=="4" goto test
goto web

:web
echo Launching Tiny Brain Web Server on http://localhost:8000 ...
start "Tiny Brain Server" cmd /k "venv\Scripts\python.exe -m uvicorn deploy.app:app --host 127.0.0.1 --port 8000"
timeout /t 3 /nobreak >nul
start http://localhost:8000
exit /b 0

:cli
echo Launching Tiny Brain Terminal Shell ...
venv\Scripts\python.exe -m src.generate
pause
exit /b 0

:tunnel
if not exist "cloudflared.exe" (
    echo [ERROR] cloudflared.exe not found in this folder.
    pause
    exit /b 1
)
start "Tiny Brain Server" cmd /k "venv\Scripts\python.exe -m uvicorn deploy.app:app --host 127.0.0.1 --port 8000"
timeout /t 3 /nobreak >nul
start "Cloudflare Tunnel" cmd /k "cloudflared.exe tunnel --url http://localhost:8000"
exit /b 0

:test
echo Running PyTest Test Suite ...
venv\Scripts\python.exe -m pytest -q
pause
exit /b 0
