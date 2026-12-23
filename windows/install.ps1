# Installs or updates Thaan POS on Windows, with XAMPP's MySQL or any MySQL 8.
# -Demo: also makes a test admin and a demo shop, writes their logins to windows\demo-login.txt, and starts everything.
param([switch]$Demo)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Set-Content -Path $log -Value "Thaan POS install, $(Get-Date)" -Encoding UTF8
$envFile = "$root\backend\.env"

Say "1. Checking PHP, Composer, Node.js and MySQL" "Cyan"
$php = UsePhp
Say "Using $php"
$mods = (& $php -m) -join "`n"
foreach ($m in "pdo_mysql", "mbstring", "openssl", "fileinfo", "curl") { if ($mods -notmatch "(?im)^$m\s*$") { Fail "Turn on 'extension=$m' in $(& $php -r 'echo php_ini_loaded_file();') and run this again." } }
if (-not (Get-Command composer -ErrorAction SilentlyContinue)) { Fail "Composer was not found. Install it from https://getcomposer.org/download/ and open a new window." }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail "Node.js was not found. Install version 22 from https://nodejs.org/" }
$node = & node -p "process.versions.node"
Say "Node.js $node"
if ([version]$node -lt [version]"20.9") { Fail "Node.js $node is too old. Install version 22 from https://nodejs.org/" }
StartMySql

if (-not (Test-Path $envFile)) {
    Say "2. Making the database" "Cyan"
    $b = New-Object byte[] 18; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    $env:NEW_PW = [Convert]::ToBase64String($b) -replace '[+/=]', 'x'
    $tmp = Join-Path $env:TEMP "thaan-db.php"
    [IO.File]::WriteAllText($tmp, @'
<?php
try {
    $p = new PDO('mysql:host=127.0.0.1;port=3306', 'root', getenv('ROOT_PW') ?: '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
} catch (PDOException $e) {
    exit(2);
}
echo 'MySQL ', $p->query('SELECT VERSION()')->fetchColumn(), "\n";
$pw = $p->quote(getenv('NEW_PW'));
$p->exec('CREATE DATABASE IF NOT EXISTS clothpos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
foreach (['localhost', '127.0.0.1'] as $h) {
    $p->exec("CREATE USER IF NOT EXISTS 'clothpos'@'$h' IDENTIFIED BY $pw");
    $p->exec("ALTER USER 'clothpos'@'$h' IDENTIFIED BY $pw");
    $p->exec("GRANT ALL PRIVILEGES ON `clothpos%`.* TO 'clothpos'@'$h'");
}
echo "Database clothpos and its own user are ready\n";
'@)
    try {
        $env:ROOT_PW = "" # XAMPP's root has no password until somebody sets one
        $out = & $php $tmp; $code = $LASTEXITCODE
        if ($code -eq 2) {
            $sec = Read-Host "MySQL root password" -AsSecureString
            $env:ROOT_PW = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
            $out = & $php $tmp; $code = $LASTEXITCODE
        }
    } finally { Remove-Item $tmp -Force; Remove-Item Env:ROOT_PW -ErrorAction SilentlyContinue }
    $out | ForEach-Object { Say "$_" }
    if ($code -eq 2) { Fail "MySQL did not accept the root password." }
    if ($code -ne 0) { Fail "The database could not be made." }
    $t = [IO.File]::ReadAllText("$root\backend\.env.example") -replace '(?m)^DB_PASSWORD=.*$', "DB_PASSWORD=$env:NEW_PW"
    [IO.File]::WriteAllText($envFile, $t)
}

Say "3. Installing the backend (Laravel)" "Cyan"
StopOurs
Set-Location "$root\backend"
Remove-Item "$root\backend\bootstrap\cache\config.php", "$root\backend\bootstrap\cache\routes-v7.php" -ErrorAction SilentlyContinue
Run "composer" @("install", "--no-dev", "--optimize-autoloader", "--no-interaction", "--no-progress")
if ([IO.File]::ReadAllText($envFile) -match '(?m)^APP_KEY=\s*$') { Run $php @("artisan", "key:generate", "--force") }
Run $php @("artisan", "pos:migrate")

Say "4. Building the frontend (Next.js). This takes a few minutes" "Cyan"
if (Test-Path $portFile) { $api, $web = Get-Content $portFile } else {
    $api = FreePort @(8000, 8010, 8020, 8030); $web = FreePort @(3000, 3010, 3020, 3030)
    Set-Content $portFile @($api, $web)
}
Say "API on port $api, website on port $web"
$env:API_URL = "http://127.0.0.1:$api"; $env:NEXT_TELEMETRY_DISABLED = "1"
Set-Location "$root\frontend"
Run "npm.cmd" @("ci", "--no-audit", "--no-fund")
Run "npm.cmd" @("run", "build")

Set-Location "$root\backend"
$has = (& $php artisan pos:has-admin) -join ""
if ($Demo) {
    $login = Join-Path $PSScriptRoot "demo-login.txt"
    if (-not (Test-Path $login)) {
        Say "5. Adding a test admin and a demo shop" "Cyan"
        $pw = "Demo" + (Get-Random -Minimum 100000 -Maximum 999999)
        if ($has -notmatch "yes") { $env:ADMIN_USERNAME = "admin"; $env:ADMIN_PASSWORD = $pw; Run $php @("artisan", "pos:admin"); Remove-Item Env:ADMIN_PASSWORD }
        & $php artisan pos:demo --password=$pw | Out-Null
        if ($LASTEXITCODE -ne 0) { Fail "The demo shop could not be made." }
        Set-Content $login @("Test logins for this computer only. Change them before real use.", "", "Admin:  http://localhost:$web/admin   username admin   password $pw", "Shop:   http://localhost:$web/login   shop code thaan-cloth-house   username owner   password $pw")
    }
    Say "Logins are in windows\demo-login.txt" "Green"
} elseif ($has -notmatch "yes") {
    Write-Host "Now make your own admin login (for you, the seller of the software)."
    & $php artisan pos:admin
}
Say "READY" "Green"
if ($Demo) { & "$PSScriptRoot\start.ps1" } else { Write-Host "Start with windows\start.bat. Your panel: http://localhost:$web/admin" }
