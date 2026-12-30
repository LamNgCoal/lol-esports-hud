@echo off
title HUD
cd /d "%~dp0"
start "" http://127.0.0.1:3088/
"C:\Program Files\nodejs\node.exe" server.cjs
pause
