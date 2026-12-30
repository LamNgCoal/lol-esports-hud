@echo off
cd /d "%~dp0"
echo Starting AOV (Lien Quan) HUD on http://127.0.0.1:7900 ...
echo   HUD (OBS/vMix): http://127.0.0.1:7900/
echo   OCR Binder    : http://127.0.0.1:7900/ocr
echo   Control Room  : http://127.0.0.1:7900/control
node server.cjs
