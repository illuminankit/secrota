# Registers a free local Windows Task Scheduler job to update SecRota's NSE EOD snapshot
# every weekday at 18:45 IST (and again at 20:30 IST in case NSE publishes late).
#
# Run once in PowerShell from the project root:
#   powershell -ExecutionPolicy Bypass -File scripts/register-daily-sync.ps1
#
# To remove later:
#   Unregister-ScheduledTask -TaskName "SecRota Daily NSE EOD Sync" -Confirm:$false

$TaskName = "SecRota Daily NSE EOD Sync"
$ProjectDir = (Resolve-Path "$PSScriptRoot\..").Path
$NodeExe = (Get-Command node -ErrorAction Stop).Source
$ScriptPath = Join-Path $ProjectDir "scripts\sync-nse-eod.mjs"

$Action = New-ScheduledTaskAction `
  -Execute $NodeExe `
  -Argument "`"$ScriptPath`" --incremental" `
  -WorkingDirectory $ProjectDir

# Trigger 1: Mon-Fri at 18:45 local time (IST)
$Trigger1 = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 18:45
# Trigger 2: Mon-Fri at 20:30 local time (catch-up if NSE posts late)
$Trigger2 = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 20:30

$Settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $Action `
  -Trigger @($Trigger1, $Trigger2) `
  -Settings $Settings `
  -Description "Incrementally fetches official NSE India EOD index archives into SecRota." `
  -Force | Out-Null

Write-Host "Registered scheduled task: $TaskName" -ForegroundColor Green
Write-Host "Runs Mon-Fri at 18:45 and 20:30 (with catch-up when PC wakes)."
Write-Host "Verify with: Get-ScheduledTask -TaskName '$TaskName'"
