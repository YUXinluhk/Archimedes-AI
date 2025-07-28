@echo off
CHCP 65001 > nul
setlocal

:: =================================================
:: ==      Project Archimedes Startup Script      ==
:: =================================================
ECHO.
ECHO =================================================
ECHO ==      Starting Project Archimedes Services     ==
ECHO =================================================
ECHO.

:: --- Backend Server ---
ECHO [1/4] Preparing to start Backend Server...
IF NOT EXIST "backend\venv\Scripts\activate.bat" (
    ECHO ERROR: Backend virtual environment not found.
    ECHO Please run the following commands first:
    ECHO   cd backend
    ECHO   python -m venv venv
    ECHO   .\venv\Scripts\activate
    ECHO   pip install -r requirements.txt
    ECHO.
    pause
    exit /b 1
)

ECHO      - Virtual environment found.
ECHO      - Starting FastAPI server in a new window...
start "Backend" cmd /c ".\backend\venv\Scripts\activate.bat && uvicorn backend.main:app --reload"
ECHO.

:: --- Frontend Server ---
ECHO [2/4] Starting Frontend Server...
ECHO      - Starting Python HTTP server in a new window...
start "Frontend" cmd /c "cd frontend && python -m http.server 8080"
ECHO.

:: --- Wait for Servers ---
ECHO [3/4] Waiting for servers to initialize...
timeout /t 5 /nobreak >nul
ECHO      - Done.
ECHO.

:: --- Open Browser ---
ECHO [4/4] Opening application in the default browser...
start http://localhost:8080
ECHO.
ECHO =================================================
ECHO ==          All services are running.          ==
ECHO =================================================
ECHO.

endlocal