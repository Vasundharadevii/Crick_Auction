@echo off
title HammerSold - Change Website Admin Email & Password
echo ============================================================
echo   Change Your HammerSold Website Admin Email ^& Password
echo ============================================================
echo.
echo   Enter your new Admin email and password below.
echo   (Password input is hidden for security and saved hashed.)
echo.
cd /d "%~dp0backend"
".venv\Scripts\python.exe" manage.py set_admin --remove-demo-admin
if errorlevel 1 (
    echo.
    echo Update did not complete. Please check the message above and try again.
    pause
    exit /b 1
)
echo.
echo Done! Sign in at http://127.0.0.1:8000/admin-login using your new Admin email and password.
pause
