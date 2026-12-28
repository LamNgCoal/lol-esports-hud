@echo off
cd /d "%~dp0"
echo Starting HUD LMHT Live on http://127.0.0.1:7880 ...
echo   HUD (OBS/vMix): http://127.0.0.1:7880/
echo   Control Room  : http://127.0.0.1:7880/control
echo   OCR Reader    : http://127.0.0.1:7880/ocr
node server.cjs
