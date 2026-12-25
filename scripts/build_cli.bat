@echo off
setlocal
cd /d "%~dp0\.."

if not exist ".venv\Scripts\python.exe" (
    echo Setting up Python virtual environment...
    python -m venv .venv
    if errorlevel 1 exit /b 1
)
".venv\Scripts\python.exe" -m pip install -q -r backend\requirements.txt pyinstaller
if errorlevel 1 exit /b 1

echo Packaging dist\codemap-cli-windows.zip...
".venv\Scripts\python.exe" scripts\build_cli.py
if errorlevel 1 exit /b 1
endlocal
