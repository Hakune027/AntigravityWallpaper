@echo off
setlocal
cd /d "%~dp0"
node setup.mjs install
if errorlevel 1 pause
