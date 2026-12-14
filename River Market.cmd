@echo off
setlocal
cd /d "%~dp0"
echo.
echo  RIVER MARKET - VALLEY PHYSICS
echo  Keep this window open while playing.
echo.
node tools\quickstart.mjs --launch=valley
echo.
echo  River Market launcher finished. Startup messages are shown above.
echo  Run this file again whenever the local page is unavailable.
pause
