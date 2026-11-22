@echo off
title CricBid - Set Your Website Admin Login
echo ============================================================
echo   Set Your Personal CricBid Website Super-Admin Account
echo ============================================================
echo.
set /p ADMIN_NAME="Enter Your Name (e.g. Rahul): "
set /p ADMIN_EMAIL="Enter Your Admin Email: "
set /p ADMIN_PASS="Enter Your Admin Password: "
echo.
cd /d "%~dp0backend"
".venv\Scripts\python.exe" manage.py set_admin --name "%ADMIN_NAME%" --email "%ADMIN_EMAIL%" --password "%ADMIN_PASS%" --remove-demo-admin
echo.
echo Done! You can now log in at http://127.0.0.1:8000/login using your email and password.
pause
