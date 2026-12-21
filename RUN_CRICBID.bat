@echo off
title HammerSold - Cricket Auction & Live LED Broadcast
echo ============================================================
echo   Starting HammerSold Complete Website at http://127.0.0.1:8000
echo ============================================================
echo.
echo   Demo Organizer Login: organizer / cricbid123
echo   Demo Operator Login:  operator  / cricbid123
echo.
echo   Keep this window open while using the website.
echo   Press Ctrl+C to stop the server.
echo ============================================================
echo.

cd /d "%~dp0backend"
start "" "http://127.0.0.1:8000"
".venv\Scripts\daphne.exe" -b 127.0.0.1 -p 8000 config.asgi:application
pause
