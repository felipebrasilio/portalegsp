$ErrorActionPreference = "Stop"

$SchedulerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ScriptPath = Join-Path $SchedulerDir "daily_sync.ps1"
$TaskName = "PortalTransparenciaEG_MidnightSync"

$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ScriptPath`""
$Trigger = New-ScheduledTaskTrigger -Daily -At "00:00"
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Description "Busca automática diária às 00h00 de novos contratos, despesas, leis e sócios (Embu-Guaçu/SP)" -Force | Out-Null
Get-ScheduledTask -TaskName $TaskName | Format-List TaskName, State
(Get-ScheduledTask -TaskName $TaskName).Triggers | Format-List Enabled, StartBoundary

