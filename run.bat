@echo off
setlocal
title CodeMap
cd /d "%~dp0"

if not exist ".venv\Scripts\uvicorn.exe" (
    echo Setting up Python virtual environment...
    if not exist ".venv\Scripts\python.exe" (
        python -m venv .venv
        if errorlevel 1 (
            pause
            exit /b 1
        )
    )
    call ".venv\Scripts\activate.bat"
    pip install -r backend\requirements.txt
    if errorlevel 1 (
        pause
        exit /b 1
    )
)

pushd frontend
if not exist "node_modules" (
    echo Installing frontend dependencies...
    call npm install
    if errorlevel 1 (
        popd
        pause
        exit /b 1
    )
)
echo Building frontend...
set "VITE_API_URL=/api"
call npm run build --workspace web
if errorlevel 1 (
    popd
    pause
    exit /b 1
)
popd

echo.
echo Starting CodeMap at http://127.0.0.1:8000 (respects .env RUN_LOCAL)
".venv\Scripts\uvicorn.exe" backend.app.main:app --reload --host 127.0.0.1 --port 8000
if errorlevel 1 pause
endlocal
