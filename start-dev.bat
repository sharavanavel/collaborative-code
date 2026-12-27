@echo off
title CollaborativeCode Launcher
echo ============================================
echo   Starting CollaborativeCode on Localhost
echo ============================================
echo.
if not exist "backend\node_modules" (
  echo Installing backend dependencies...
  call npm install --prefix backend
)
if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  call npm install --prefix frontend
)
echo Starting Backend (http://localhost:5000) and Frontend (http://localhost:5173)...
start "CollaborativeCode Backend" cmd /k "cd /d %~dp0backend && npm start"
timeout /t 2 /nobreak >nul
start "CollaborativeCode Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"
echo.
echo Open http://localhost:5173 in your browser!
