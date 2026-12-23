# Starts MySQL (XAMPP), the API and the website. Two small windows stay open; closing them stops the software.
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
if (-not (Test-Path $portFile)) { Fail "Run windows\install.bat first." }
$api, $web = Get-Content $portFile
$php = UsePhp
StartMySql
if (Listening $api) { Say "The API is already running on port $api" } else {
    Push-Location "$root\backend"
    & $php artisan config:cache | Out-Null
    & $php artisan route:cache | Out-Null
    Pop-Location
    $router = "$root\backend\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php"
    $a = (FastPhp $php) + @("-S", "127.0.0.1:$api", "`"$router`"")
    Start-Process -FilePath $php -ArgumentList $a -WorkingDirectory "$root\backend\public" -WindowStyle Minimized
}
if (Listening $web) { Say "The website is already running on port $web" } else {
    $env:PORT = "$web"
    Start-Process cmd -ArgumentList "/c title Thaan POS website && npm run start || pause" -WorkingDirectory "$root\frontend" -WindowStyle Minimized
}
foreach ($i in 1..60) { if ((Listening $api) -and (Listening $web)) { break }; Start-Sleep 1 }
if (-not ((Listening $api) -and (Listening $web))) { Fail "It did not start. Look at the two small windows for the reason." }
Say "RUNNING http://localhost:$web and http://localhost:$web/admin" "Green"
if (-not $env:THAAN_NO_BROWSER) { Start-Process "http://localhost:$web" }
