@echo off
setlocal
cd /d "%~dp0"
node scripts\scout.cjs status >nul
if not errorlevel 1 goto open
echo Checking the Scout database...
node --env-file=.env scripts/check-db.cjs --app-only
if "%errorlevel%"=="3" goto owner
if "%errorlevel%"=="2" goto schema
if errorlevel 1 goto failed
goto launch

:schema
echo Connected to PostgreSQL but Scout tables are missing.
choice /C YN /N /M "Apply the Scout migration to the database in .env? [Y/N] "
if errorlevel 2 exit /b 1
call node_modules\.bin\prisma.cmd migrate deploy
if errorlevel 1 goto failed
node --env-file=.env scripts/check-db.cjs --app-only
if "%errorlevel%"=="3" goto owner
if errorlevel 1 goto failed
goto launch

:owner
node --env-file=.env -e "process.exit(process.env.SCOUT_PASSWORD ? 0 : 1)"
if errorlevel 1 (
  call npm.cmd run auth:setup
) else (
  call npm.cmd run auth:init
)
if errorlevel 1 goto failed

:launch
if exist node_modules\@vis.gl\react-google-maps\package.json goto build
echo Installing Google Maps for Scout...
call npm.cmd install "@vis.gl/react-google-maps@1.10.2" --save-exact --no-audit --no-fund --ignore-scripts --fetch-retries=1
if errorlevel 1 goto build
call node node_modules\next\dist\bin\next build --webpack
if errorlevel 1 goto failed
:build
if not exist .next\BUILD_ID call npm.cmd run build
if errorlevel 1 goto failed
call node_modules\.bin\tsc.cmd -p tsconfig.worker.json
if errorlevel 1 goto failed
:open
node scripts\scout.cjs start
if errorlevel 1 goto failed
echo Scout runs in the background. Use Stop Scout.cmd to close it.
start "" "http://127.0.0.1:3102"
exit /b 0

:failed
echo Scout could not start. Check the diagnostic output above.
pause
exit /b 1
