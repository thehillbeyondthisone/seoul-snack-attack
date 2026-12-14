@echo off
setlocal
cd /d "%~dp0"
echo.
echo  SEOUL SNACK ATTACK - QUICK START
echo  =================================
echo  [1] Snack Street + Overdub   START HERE
echo      Dusk. Two blocks. Deliveries, drift, ramp and music powerup.
echo  [2] Seoul City               Full city / regular deliveries
echo  [3] The Drain / Abyss        Jump into the underwater route
echo  [Q] Quit
echo.
echo  In game: K / controller Menu activates Overdub. P opens the tape deck.
echo  Backtick opens Locations. Inspection tools are under Studio ^& review.
echo  Keep this window open while playing.
echo.
choice /C 123Q /N /T 10 /D 1 /M "Choose 1-3 or Q [Snack Street starts in 10 seconds]: "
rem Capture the choice immediately: a later `set` resets %ERRORLEVEL% to 0, so
rem reading it after "set PROFILE=..." made every option fall through to [1].
set "CHOICE=%ERRORLEVEL%"
if "%CHOICE%"=="4" exit /b 0
if "%CHOICE%"=="0" exit /b 0
if "%CHOICE%"=="255" exit /b 1
set "PROFILE=stunt"
if "%CHOICE%"=="2" set "PROFILE=expanse"
if "%CHOICE%"=="3" set "PROFILE=drain"
echo.
node tools\quickstart.mjs --launch=%PROFILE%
echo.
echo  ---------------------------------------------------------------
echo  Quick Start has finished. This window stays open so you can
echo  read any messages above. Close it when you are done.
echo  ---------------------------------------------------------------
pause
