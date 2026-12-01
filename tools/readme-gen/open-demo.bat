@echo off
rem Opens the README generator dashboard: starts a small local server here and the browser. Close this window to stop it.
cd /d "%~dp0"

set PY=python
where python >nul 2>nul || set PY=py
where %PY% >nul 2>nul || (
  echo Python is needed to run the dashboard. Install it from https://www.python.org and try again.
  pause
  exit /b 1
)

rem The browser waits a moment so the server is ready when the page loads.
start "" /b powershell -NoProfile -Command "Start-Sleep 2; Start-Process 'http://localhost:8799/demo/'"
echo README generator dashboard: http://localhost:8799/demo/
echo Close this window to stop it.
%PY% -m http.server 8799 --bind 127.0.0.1
