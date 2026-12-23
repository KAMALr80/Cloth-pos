# Starts MySQL (XAMPP), the API and the website. Two small windows stay open; closing them stops the software.
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
if (-not (Test-Path $portFile)) { Fail "Run windows\install.bat first." }
$api, $web = Get-Content $portFile
$php = UsePhp
StartMySql
if (Listening $api) { Say "The API is already running on port $api" } else {
    Start-Process cmd -ArgumentList "/k title Thaan POS API && `"$php`" artisan serve --host=127.0.0.1 --port=$api" -WorkingDirectory "$root\backend" -WindowStyle Minimized
}
if (Listening $web) { Say "The website is already running on port $web" } else {
    $env:PORT = "$web"
    Start-Process cmd -ArgumentList "/k title Thaan POS website && npm run start" -WorkingDirectory "$root\frontend" -WindowStyle Minimized
}
foreach ($i in 1..60) { if ((Listening $api) -and (Listening $web)) { break }; Start-Sleep 1 }
if (-not ((Listening $api) -and (Listening $web))) { Fail "It did not start. Look at the two small windows for the reason." }
Say "RUNNING http://localhost:$web and http://localhost:$web/admin" "Green"
if (-not $env:THAAN_NO_BROWSER) { Start-Process "http://localhost:$web" }
