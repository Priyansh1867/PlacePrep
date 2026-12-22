# Run an isolated PlacePrep showcase with synthetic accounts for all eight roles.
$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$project = Split-Path -Parent $backend
$vite = Join-Path $project 'node_modules/vite/bin/vite.js'
if (!(Test-Path -LiteralPath $vite)) {
    throw 'Run npm ci from the repository root before starting the showcase.'
}
foreach ($port in 5175, 8083) {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
    try {
        $listener.Start()
    } catch {
        throw "Showcase port $port is already in use."
    } finally {
        $listener.Stop()
    }
}

$runtime = New-Item -ItemType Directory -Path (Join-Path $backend 'target/showcase-runtime') -Force
$seed = Join-Path $PSScriptRoot 'showcase-users.sql'
$env:SPRING_PROFILES_ACTIVE = 'test'
$env:SERVER_ADDRESS = '127.0.0.1'
$env:PORT = '8083'
$env:SPRING_DATASOURCE_URL = 'jdbc:h2:mem:placeprep_showcase'
$env:SPRING_DATASOURCE_USERNAME = 'sa'
$env:SPRING_DATASOURCE_PASSWORD = ''
$env:SPRING_SQL_INIT_DATA_LOCATIONS = ([uri]$seed).AbsoluteUri
$env:SPRING_SQL_INIT_MODE = 'always'
$env:SPRING_JPA_DEFER_DATASOURCE_INITIALIZATION = 'true'
$env:SPRING_JPA_HIBERNATE_DDL_AUTO = 'create-drop'
$env:PLACEPREP_SHOWCASE_REGISTRATION = 'true'
$env:GEMINI_API_KEY = ''
$env:GROQ_API_KEY = 'local-demo'
$env:GROQ_BASE_URL = 'http://127.0.0.1:9'
$env:PLACEPREP_JUDGE0_ENABLED = 'false'
$env:VITE_PLACEPREP_SHOWCASE = 'true'
$env:VITE_API_PROXY_TARGET = 'http://127.0.0.1:8083'
$env:VITE_API_BASE_URL = '/api'

$frontend = Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory $project `
    -ArgumentList @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5175', '--strictPort') `
    -WindowStyle Hidden -PassThru
Push-Location $backend
try {
    Write-Host 'Demo sign-in will be available at http://127.0.0.1:5175/#auth-portal after Spring starts.'
    mvn.cmd -B '-Dspring-boot.run.useTestClasspath=true' "-Dspring-boot.run.workingDirectory=$($runtime.FullName)" spring-boot:run
    exit $LASTEXITCODE
} finally {
    Pop-Location
    if (!$frontend.HasExited) {
        Stop-Process -InputObject $frontend
    }
}
