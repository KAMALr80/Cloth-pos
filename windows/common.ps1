# Shared by install.ps1 and start.ps1
$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $PSScriptRoot "install.log"
$portFile = Join-Path $PSScriptRoot "ports.txt"

function Say($t, $color = "Gray") { Write-Host $t -ForegroundColor $color; Add-Content -Path $log -Value $t -Encoding UTF8 }
function Fail($t) { Say "ERROR: $t" "Red"; exit 1 }
# Runs a program, shows its output and keeps a copy in install.log
function Run($exe, $a) {
    Say "> $exe $($a -join ' ')" "DarkGray"
    $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"
    & $exe @a 2>&1 | ForEach-Object { Say "$_" }
    $code = $LASTEXITCODE; $ErrorActionPreference = $old
    if ($code -ne 0) { Fail "'$exe $($a -join ' ')' stopped with code $code. The lines above say why." }
}
function Listening($port) {
    $c = New-Object Net.Sockets.TcpClient
    try { $c.Connect("127.0.0.1", $port); return $true } catch { return $false } finally { $c.Close() }
}
function FreePort($list) { foreach ($p in $list) { if (-not (Listening $p)) { return $p } }; Fail "No free port in $($list -join ', ')." }

# Laravel 13 needs PHP 8.3 or newer. Takes the first one found: on PATH, in XAMPP, or in a C:\php folder.
function FindPhp {
    $all = @()
    $cmd = Get-Command php -ErrorAction SilentlyContinue
    if ($cmd) { $all += $cmd.Source }
    $all += "C:\xampp\php\php.exe", "D:\xampp\php\php.exe"
    foreach ($pattern in "C:\xampp*\php\php.exe", "C:\php*\php.exe", "C:\tools\php*\php.exe", "C:\laragon\bin\php\*\php.exe", "C:\wamp64\bin\php\*\php.exe") { $all += Get-ChildItem $pattern -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName } }
    foreach ($p in ($all | Select-Object -Unique)) {
        if (-not (Test-Path $p)) { continue }
        $v = & $p -r "echo PHP_VERSION;"
        Say "PHP $v at $p"
        if ([version]("$v" -replace '[^0-9.].*$', '') -ge [version]"8.3") { return $p }
    }
    Fail "PHP 8.3 or newer was not found. This PHP is too old for Laravel 13."
}
function UsePhp { $p = @(FindPhp)[-1]; $env:PATH = (Split-Path -Parent $p) + ";" + $env:PATH; return $p }
function StartMySql {
    if (Listening 3306) { Say "MySQL is running on port 3306"; return }
    $x = @("C:\xampp", "D:\xampp") | Where-Object { Test-Path "$_\mysql\bin\mysqld.exe" } | Select-Object -First 1
    if (-not $x) { Fail "MySQL is not running. Start it (in XAMPP: MySQL, Start) and try again." }
    Say "Starting MySQL from $x"
    Start-Process -FilePath "$x\mysql\bin\mysqld.exe" -ArgumentList "--defaults-file=$x\mysql\bin\my.ini", "--standalone" -WindowStyle Hidden
    foreach ($i in 1..30) { if (Listening 3306) { return }; Start-Sleep 1 }
    Fail "MySQL did not start. Open the XAMPP Control Panel and look at its MySQL log."
}

# Stops only programs that were started from this folder
function StopOurs {
    $me = $root.ToLower()
    Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='php.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains($me) } | ForEach-Object {
        Say "Stopping the running copy ($($_.Name) $($_.ProcessId))"
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }
}
# XAMPP leaves PHP's code cache off, and then every request reads all of Laravel again
function FastPhp($php) {
    $a = @("-d", "opcache.enable=1", "-d", "opcache.enable_cli=1", "-d", "opcache.memory_consumption=128", "-d", "opcache.max_accelerated_files=20000")
    $has = ((& $php -m) -join "`n") -match "Zend OPcache"
    $dll = Join-Path (Split-Path -Parent $php) "ext\php_opcache.dll"
    if (-not $has -and (Test-Path $dll)) { $a = @("-d", "zend_extension=$dll") + $a }
    return $a
}
