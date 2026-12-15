@echo off
rem Sets Windows to run the Vansakhi backup by itself every day at 1:30 pm: the database, and any new photos,
rem videos and sound (only new ones are downloaded, so it's quick). A run missed because the laptop was off
rem happens at the next start. Double-click once. Run it again any time; nothing is duplicated.
set "RUNNER=%~dp0backup.cmd"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "foreach ($old in 'Vansakhi backup - database','Vansakhi backup - photos and videos') { Unregister-ScheduledTask -TaskName $old -Confirm:$false -ErrorAction SilentlyContinue };" ^
  "$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 6);" ^
  "$run = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c \"\"' + $env:RUNNER + '\" --db --media\"');" ^
  "Register-ScheduledTask -TaskName 'Vansakhi backup' -Action $run -Trigger (New-ScheduledTaskTrigger -Daily -At '13:30') -Settings $s -Description 'Copies the Vansakhi database and new photos, videos and sound to the Vansakhi Backups folder.' -Force | Out-Null;" ^
  "Write-Host 'Done. Windows will back up Vansakhi every day at 1:30 pm: the database and any new photos, videos and sound.'"
pause
