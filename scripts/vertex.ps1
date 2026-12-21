param([ValidateSet("setup","dev","preview","verify","build")][string]$Task = "setup")
$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot "..")
try {
  & node scripts/tasks.mjs $Task
  if ($LASTEXITCODE -ne 0) { throw "Vertex task failed ($LASTEXITCODE)" }
} finally { Pop-Location }
