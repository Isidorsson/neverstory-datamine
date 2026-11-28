# One-time setup: Python venv with pinned packages, plus ilspycmd for decompiling.
# Run from anywhere: & "<datamine>\tools\setup.ps1"
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$venv = Join-Path $root '.venv'
$tools = Join-Path $root '.tools'
$ilspyVersion = '11.2.0.10050'

if (-not (Test-Path (Join-Path $venv 'Scripts\python.exe'))) {
    python -m venv $venv
}
& (Join-Path $venv 'Scripts\python.exe') -m pip install --quiet -r (Join-Path $PSScriptRoot 'requirements.txt')

$installed = Get-ChildItem -Path (Join-Path $tools ".store\ilspycmd\$ilspyVersion") -ErrorAction SilentlyContinue
if (-not $installed) {
    dotnet tool install ilspycmd --version $ilspyVersion --tool-path $tools
}
Write-Host "Setup done. Run: & '$root\mine.ps1'"
