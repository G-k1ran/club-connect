param(
    [ValidateRange(1024,65535)][int]$Port = 8090,
    [ValidatePattern('^[a-z_][a-z0-9_]*$')][string]$Database = 'clubconnect_demo'
)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$local=Join-Path $root '.local'
$config=ConvertFrom-StringData (Get-Content -Raw -LiteralPath (Join-Path $local 'v2.env'))
foreach ($setting in $config.GetEnumerator()) {
    [Environment]::SetEnvironmentVariable($setting.Key,$setting.Value,'Process')
}
$listener=Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
$jar=Join-Path $local "backend-$Port.jar"
if ($listener) {
    $process=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    $previous=Join-Path $local 'backend-current.jar'
    if (!$process.CommandLine.Contains($jar) -and !$process.CommandLine.Contains($previous)) {
        throw "Port $Port is occupied by a different application."
    }
    Stop-Process -Id $process.ProcessId
}
Copy-Item -LiteralPath (Join-Path $root 'backend/target/club-connect-2.0.0-SNAPSHOT.jar') -Destination $jar -Force
$env:SPRING_PROFILES_ACTIVE='dev'
$env:SECURE_COOKIE='false'
$env:SERVER_ADDRESS='127.0.0.1'
$env:PORT=$Port
$env:DATABASE_URL="jdbc:postgresql://127.0.0.1:5433/$Database"
$env:UPLOAD_DIRECTORY=Join-Path $local "files-$Database"
Start-Process -FilePath (Get-Command java.exe).Source -ArgumentList @('-jar', ('"'+$jar+'"')) -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $local "backend-$Port.log") -RedirectStandardError (Join-Path $local "backend-$Port-error.log")
