@echo off
rem Vansakhi backup. Double-click to back up everything now, or run with --db (database only) or --media.
rem The copies go to the "Vansakhi Backups" folder next to the Vansakhi folder.
cd /d "%~dp0.."
node scripts\backup.mjs %*
if errorlevel 1 (
  echo.
  echo The backup did not finish. See "Vansakhi Backups\backup.log" for what went wrong.
)
if "%~1"=="" pause
