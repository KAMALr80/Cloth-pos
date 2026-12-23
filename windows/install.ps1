# Installs or updates Thaan POS on Windows. Needs PHP 8.3+, Composer, Node.js 22 and MySQL 8.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = "$root\backend\.env"
function Fail($t) { Write-Host "ERROR: $t" -ForegroundColor Red; exit 1 }
function Run($exe, $a) { & $exe @a; if ($LASTEXITCODE -ne 0) { Fail "$exe $($a -join ' ')" } }

foreach ($c in "php", "composer", "node") { if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { Fail "'$c' was not found. Install it and open a new window." } }
if ([version](& php -r "echo PHP_MAJOR_VERSION.'.'.PHP_MINOR_VERSION;") -lt [version]"8.3") { Fail "PHP 8.3 or newer is needed." }
$mods = (& php -m) -join "`n"
foreach ($m in "pdo_mysql", "mbstring", "openssl", "fileinfo") { if ($mods -notmatch "(?im)^$m$") { Fail "Turn on 'extension=$m' in $(& php -r 'echo php_ini_loaded_file();')" } }

if (-not (Test-Path $envFile)) {
    Write-Host "MySQL must be running. The database and its own user are made now."
    $sec = Read-Host "MySQL root password (press Enter if there is none)" -AsSecureString
    $env:ROOT_PW = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    $b = New-Object byte[] 18; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    $env:NEW_PW = [Convert]::ToBase64String($b) -replace '[+/=]', 'x'
    $tmp = Join-Path $env:TEMP "thaan-db.php"
    [IO.File]::WriteAllText($tmp, @'
<?php
$p = new PDO('mysql:host=127.0.0.1;port=3306', 'root', getenv('ROOT_PW') ?: '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$pw = $p->quote(getenv('NEW_PW'));
$p->exec('CREATE DATABASE IF NOT EXISTS clothpos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
foreach (['localhost', '127.0.0.1'] as $h) {
    $p->exec("CREATE USER IF NOT EXISTS 'clothpos'@'$h' IDENTIFIED BY $pw");
    $p->exec("ALTER USER 'clothpos'@'$h' IDENTIFIED BY $pw");
    $p->exec("GRANT ALL PRIVILEGES ON `clothpos%`.* TO 'clothpos'@'$h'");
}
'@)
    try { & php $tmp; $ok = $LASTEXITCODE -eq 0 } finally { Remove-Item $tmp -Force; Remove-Item Env:ROOT_PW }
    if (-not $ok) { Fail "Could not log in to MySQL as root." }
    $t = [IO.File]::ReadAllText("$root\backend\.env.example") -replace '(?m)^DB_PASSWORD=.*$', "DB_PASSWORD=$env:NEW_PW"
    [IO.File]::WriteAllText($envFile, $t)
}
Set-Location "$root\backend"
Run "composer" @("install", "--no-dev", "--optimize-autoloader", "--no-interaction")
if ([IO.File]::ReadAllText($envFile) -match '(?m)^APP_KEY=\s*$') { Run "php" @("artisan", "key:generate", "--force") }
Run "php" @("artisan", "pos:migrate")
if ((& php artisan pos:has-admin) -notmatch "yes") { Write-Host "Now make your own admin login (for you, the seller of the software)."; Run "php" @("artisan", "pos:admin") }
Set-Location "$root\frontend"
Run "npm.cmd" @("ci", "--no-audit", "--no-fund")
Run "npm.cmd" @("run", "build")
Write-Host "Ready. Start with windows\start.bat. Your panel: http://localhost:3000/admin" -ForegroundColor Green
