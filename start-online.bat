@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title Mashwiyat Smart - Free Online Link

set "APP_URL=http://127.0.0.1:5000"
set "PY_CMD="
where py >nul 2>nul
if not errorlevel 1 (
    py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
    if not errorlevel 1 set "PY_CMD=py -3"
)
if not defined PY_CMD (
    where python >nul 2>nul
    if not errorlevel 1 (
        python -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
        if not errorlevel 1 set "PY_CMD=python"
    )
)
if not defined PY_CMD goto python_missing

if not exist "%~dp0cloudflared.exe" (
    echo.
    echo Downloading Cloudflare Tunnel from the official GitHub release page...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '%~dp0cloudflared.exe'; if ((Get-Item '%~dp0cloudflared.exe').Length -lt 1000000) { throw 'Downloaded file is unexpectedly small.' }"
    if errorlevel 1 goto download_failed
)

powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -Uri '%APP_URL%/api/health' -TimeoutSec 3; if ($r.StatusCode -eq 200 -and $r.Content -match 'app_version') { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if errorlevel 1 (
    echo.
    echo Starting the local restaurant server...
    start "Mashwiyat Smart - Local Server" /D "%~dp0" cmd /k "%PY_CMD% server.py"
    echo Waiting for the local server...
    set "SERVER_READY=0"
    for /l %%I in (1,1,40) do (
        powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -Uri '%APP_URL%/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200 -and $r.Content -match 'app_version') { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
        if not errorlevel 1 set "SERVER_READY=1"
        if "!SERVER_READY!"=="1" goto server_ready
        timeout /t 2 /nobreak >nul
    )
    echo ERROR: The local server did not start on port 5000.
    echo Check the Mashwiyat Smart server window for the error message.
    pause
    exit /b 1
)

:server_ready
echo.
echo ============================================================
echo Starting your FREE temporary HTTPS link...
echo Keep BOTH windows open while using the online link.
echo Anyone who has the link can reach the login page.
echo ============================================================
echo.
"%~dp0cloudflared.exe" tunnel --url "%APP_URL%"
echo.
echo The online link has stopped. Start this file again to create a new link.
pause
exit /b 0

:python_missing
echo Python 3.10 or newer was not found.
echo Install Python from https://www.python.org/downloads/windows/
echo During setup, enable Add Python to PATH.
pause
exit /b 1

:download_failed
echo Could not download Cloudflare Tunnel automatically.
echo Download cloudflared-windows-amd64.exe from:
echo https://github.com/cloudflare/cloudflared/releases
pause
exit /b 1
