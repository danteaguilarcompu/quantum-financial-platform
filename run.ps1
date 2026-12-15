# QUANTUM — arranque local con dirección personalizable.
# Uso:  .\run.ps1 [-BackendPort 8000] [-FrontendPort 5173] [-HostAddr 127.0.0.1]
# Ejemplo: .\run.ps1 -FrontendPort 3000 -BackendPort 9000   ->  http://127.0.0.1:3000
param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 5173,
    [string]$HostAddr = "127.0.0.1"
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Variables de entorno para que Vite (proxy) y el backend coincidan con los puertos elegidos
$env:QUANTUM_BACKEND_PORT = "$BackendPort"
$env:QUANTUM_BACKEND_HOST = $HostAddr
$env:QUANTUM_FRONTEND_PORT = "$FrontendPort"
$env:QUANTUM_FRONTEND_HOST = $HostAddr
$env:QUANTUM_CORS_ORIGINS = "http://$HostAddr`:$FrontendPort"

Write-Host "QUANTUM: backend http://$HostAddr`:$BackendPort  frontend http://$HostAddr`:$FrontendPort" -ForegroundColor Cyan

$backend = Start-Process -FilePath "python" -ArgumentList "-m","uvicorn","app.main:app","--host",$HostAddr,"--port","$BackendPort" `
    -WorkingDirectory (Join-Path $root "backend") -PassThru -WindowStyle Minimized

Start-Sleep -Seconds 2
if (-not (Test-Path (Join-Path $root "frontend\node_modules"))) {
    Write-Host "Instalando dependencias frontend (primera vez)..." -ForegroundColor Yellow
    Push-Location (Join-Path $root "frontend"); npm install; Pop-Location
}
$frontend = Start-Process -FilePath "npm" -ArgumentList "run","dev" `
    -WorkingDirectory (Join-Path $root "frontend") -PassThru -WindowStyle Minimized

Write-Host "Abre http://$HostAddr`:$FrontendPort  (Ctrl+C aquí detendrá ambos al cerrar esta ventana)" -ForegroundColor Green
try { Wait-Process -Id $frontend.Id } finally {
    Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
    Stop-Process -Id $frontend.Id -Force -ErrorAction SilentlyContinue
}
