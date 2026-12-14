@echo off
setlocal
cd /d "%~dp0"
echo.
echo  MOKPO - NEIGHBORHOOD DRIVE
echo  Keep this window open while playing.
echo.
node tools\quickstart.mjs --launch=mokpo
echo.
echo  Mokpo launcher finished. Startup messages are shown above.
pause
