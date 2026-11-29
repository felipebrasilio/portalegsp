$ErrorActionPreference = "Stop"

$SchedulerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Split-Path -Parent $SchedulerDir
$RootDir = Split-Path -Parent $BackendDir

$PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"
$PipelinePy = Join-Path $SchedulerDir "run_pipeline.py"
$LogDir = Join-Path $RootDir "database\raw_cache"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$LogFile = Join-Path $LogDir "midnight_sync.log"

$Timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
Add-Content -Path $LogFile -Value "[$Timestamp] Iniciando varredura automática diária (00h00)..."

& $PythonExe -u $PipelinePy --trigger "midnight_auto" 2>&1 | Tee-Object -FilePath $LogFile -Append

