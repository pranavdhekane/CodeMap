@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\uvicorn.exe" (
    echo Setting up Python virtual environment...
    if not exist ".venv\Scripts\python.exe" (
        python -m venv .venv
    )
    call ".venv\Scripts\activate.bat"
    pip install -r backend\requirements.txt
)

if not exist "frontend\node_modules" (
    echo Installing frontend dependencies...
    pushd frontend
    call npm install
    popd
)

echo Starting CodeMap Backend (http://127.0.0.1:8000)...
start "CodeMap Backend" cmd /k "cd /d "%~dp0" && call .venv\Scripts\activate.bat && uvicorn backend.app.main:app --reload"

echo Starting CodeMap Frontend (http://localhost:5173)...
start "CodeMap Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev --workspace web"

echo.
echo CodeMap is starting in two windows:
echo   Frontend: http://localhost:5173
echo   Backend:  http://127.0.0.1:8000
endlocal
