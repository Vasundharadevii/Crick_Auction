# HammerSold Local Development Launcher
Write-Host "Starting HammerSold Backend (Daphne ASGI on :8000) and Frontend (Vite on :5173)..." -ForegroundColor Cyan

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; .\.venv\Scripts\Activate.ps1; daphne -b 127.0.0.1 -p 8000 config.asgi:application"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev"

Write-Host "Backend API:  http://127.0.0.1:8000/api/health/" -ForegroundColor Green
Write-Host "Frontend App: http://localhost:5173" -ForegroundColor Green
