@echo off
setlocal
cd /d "%~dp0\.."

if not exist ".venv\Scripts\uvicorn.exe" (
    echo Setting up Python virtual environment...
    if not exist ".venv\Scripts\python.exe" (
        python -m venv .venv
        if errorlevel 1 exit /b 1
    )
    call ".venv\Scripts\pip.exe" install -r backend\requirements.txt
    if errorlevel 1 exit /b 1
)

if not exist ".venv\Scripts\pyinstaller.exe" (
    echo Installing PyInstaller...
    ".venv\Scripts\pip.exe" install pyinstaller
    if errorlevel 1 exit /b 1
)

pushd frontend
if not exist "node_modules" (
    echo Installing frontend dependencies...
    call npm install
    if errorlevel 1 (
        popd
        exit /b 1
    )
)
echo Building frontend for local mode...
set "RUN_LOCAL=true"
set "VITE_API_URL=/api"
if not defined APP_VERSION set "APP_VERSION=dev"
call npm run build --workspace web
if errorlevel 1 (
    popd
    exit /b 1
)
popd

echo Packaging dist\CodeMap.exe...
".venv\Scripts\pyinstaller.exe" ^
    --noconfirm --clean --onefile ^
    --name CodeMap ^
    --paths . ^
    --add-data "frontend\apps\web\dist;web_dist" ^
    --add-data "Main_Algo_draft\tests\fixtures\seeded_project;Main_Algo_draft\tests\fixtures\seeded_project" ^
    --hidden-import uvicorn.logging ^
    --hidden-import uvicorn.loops.asyncio ^
    --hidden-import uvicorn.protocols.http.h11_impl ^
    --hidden-import uvicorn.lifespan.on ^
    --exclude-module supabase ^
    scripts\run_local.py
if errorlevel 1 exit /b 1

echo.
echo Built dist\CodeMap.exe
endlocal
