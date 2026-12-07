# Daily broadcast email send (run by Windows Task Scheduler: KizunaDailyBroadcast).
# 190 per run to fit the Resend free daily quota; runBroadcast aborts on its own when the quota is hit.
# Already-sent and unsubscribed addresses are excluded, so the same command continues where it left off.
# ASCII only: Windows PowerShell 5.1 reads BOM-less UTF-8 as ANSI.
$ErrorActionPreference = "Stop"
$appDir = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $env:LOCALAPPDATA "kizuna-hp\broadcast-logs"
New-Item -ItemType Directory -Force $logDir | Out-Null
$date = Get-Date -Format "yyyy-MM-dd"
$log = Join-Path $logDir "broadcast-$date.log"

Set-Location $appDir
# Redirect inside cmd.exe so node's UTF-8 output is written as raw bytes.
# (PowerShell 5.1 redirection decodes it with the console codepage and garbles Japanese.)
& cmd.exe /c "npm run broadcast-send -- --name B-daily-$date --limit 190 --yes >> `"$log`" 2>&1"
exit $LASTEXITCODE
