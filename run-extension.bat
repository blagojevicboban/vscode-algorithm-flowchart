@echo off
rem Builds the extension and opens a VS Code window with it loaded (the Extension Development Host).
cd /d "%~dp0"
call node build.mjs
if errorlevel 1 exit /b 1
code --extensionDevelopmentPath="%~dp0." "%~dp0samples"
