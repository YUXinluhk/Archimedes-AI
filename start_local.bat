@echo off
TITLE Project Archimedes Launcher

ECHO =================================================
ECHO ==      Starting Project Archimedes Services     ==
ECHO =================================================
ECHO.

REM Check if backend virtual environment exists
IF NOT EXIST .\backend\venv\Scripts\activate.bat (
    ECHO ERROR: Backend virtual environment not found.
    ECHO Please run the following commands first:
    ECHO   cd backend
    ECHO   python -m venv venv
    ECHO   pip install -r requirements.txt
    PAUSE
    EXIT /B 1
)

ECHO Starting Backend Server (Uvicorn)...
START "Backend Server" cmd /k "cd backend && .\venv\Scripts\activate && uvicorn main:app --reload"

ECHO Starting Frontend Server (HTTP)...
START "Frontend Server" cmd /k "cd frontend && python -m http.server 8080"

ECHO.
ECHO Waiting for servers to initialize...
timeout /t 2 /nobreak > nul

ECHO Opening application in your default browser...
start http://localhost:8080

ECHO.
ECHO =================================================
ECHO == All services are starting in new windows.   ==
ECHO == Backend: http://localhost:8000              ==
ECHO == Frontend: http://localhost:8080             ==
ECHO =================================================
ECHO.