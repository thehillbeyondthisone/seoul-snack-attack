@echo off
setlocal
pushd "%~dp0" || exit /b 1
if exist ".\Midnight.exe" goto packed
if not exist ".\_work\Midnight-Delivery\Midnight.exe" (
    echo Building the offline game from this checkout...
    node tools\midnight-release.mjs
    if errorlevel 1 goto failed
)
echo Using the offline build. Run npm run midnight:release to rebuild after source changes.
".\_work\Midnight-Delivery\Midnight.exe"
if errorlevel 1 goto failed
goto done
:packed
".\Midnight.exe"
if errorlevel 1 goto failed
:done
popd
exit /b 0
:failed
echo Could not launch Midnight Delivery. See the message above.
popd
pause
exit /b 1
