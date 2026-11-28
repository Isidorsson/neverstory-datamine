# Run the pipeline: & "<datamine>\mine.ps1" [all|code|data|scenes|assets]
$ErrorActionPreference = 'Stop'
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path $python)) { throw "No .venv yet: run tools\setup.ps1 first" }
Push-Location (Join-Path $PSScriptRoot 'tools')
# -E -s: ignore PYTHON* env vars and user site-packages; the tools folder itself stays importable.
try { & $python -E -s -m neverstory_mine @args } finally { Pop-Location }
