[CmdletBinding()]
param(
  [int]$Port = 4173,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$healthUrl = "http://127.0.0.1:$Port/health"
$launchToken = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$gameUrl = "http://127.0.0.1:$Port/index.html?launch=$launchToken"
$cacheDir = Join-Path $repoRoot '.cache\local-service'
$stdoutLog = Join-Path $cacheDir 'stdout.log'
$stderrLog = Join-Path $cacheDir 'stderr.log'
$codexPathFile = Join-Path $cacheDir 'codex-path.txt'
$standaloneCodexPath = Join-Path $cacheDir 'standalone-codex\node_modules\@openai\codex-win32-x64\vendor\x86_64-pc-windows-msvc\bin\codex.exe'

function Get-GameServiceHealth {
  try {
    $health = Invoke-RestMethod -Uri $healthUrl -Method Get -TimeoutSec 1
    if ($health.ok -and $health.service -eq 'text-adventure-simulator') {
      return $health
    }
  } catch {
    return $null
  }
  return $null
}

function Open-GamePage {
  if (-not $NoBrowser) {
    Start-Process $gameUrl
  }
}

$existingHealth = Get-GameServiceHealth
if ($existingHealth) {
  Write-Host "Text Adventure Simulator is already running on port $Port."
  Open-GamePage
  exit 0
}

$listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
  $owner = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)" -ErrorAction SilentlyContinue
  $ownerText = if ($owner) { "$($owner.Name) (PID $($owner.ProcessId))" } else { "PID $($listener.OwningProcess)" }
  throw "Port $Port is occupied by $ownerText. Close that process or choose another port."
}

$node = Get-Command node.exe -ErrorAction Stop
New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null
$codexPath = if (Test-Path -LiteralPath $standaloneCodexPath -PathType Leaf) { $standaloneCodexPath } else { $null }
if (-not $codexPath) {
  $codex = Get-Command codex.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $codex) { $codex = Get-Command codex -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 }
  if ($codex -and $codex.Source -notlike '*\WindowsApps\*') { $codexPath = $codex.Source }
}
if ($codexPath -and -not $env:AI_CODEX_PATH) {
  $env:AI_CODEX_PATH = $codexPath
} elseif (-not $env:AI_CODEX_PATH) {
  Write-Warning 'Codex CLI was not found. The game can start, but AI narrative requests will fail until AI_CODEX_PATH is configured.'
}
if ($codexPath) {
  Set-Content -LiteralPath $codexPathFile -Value $codexPath -Encoding UTF8 -NoNewline
} elseif (Test-Path -LiteralPath $codexPathFile) {
  Remove-Item -LiteralPath $codexPathFile -Force
}
$env:AI_BRIDGE_PORT = [string]$Port

$process = Start-Process `
  -FilePath $node.Source `
  -ArgumentList @('scripts/ai-bridge.mjs') `
  -WorkingDirectory $repoRoot `
  -WindowStyle Hidden `
  -RedirectStandardOutput $stdoutLog `
  -RedirectStandardError $stderrLog `
  -PassThru

for ($attempt = 0; $attempt -lt 40; $attempt += 1) {
  Start-Sleep -Milliseconds 250
  $health = Get-GameServiceHealth
  if ($health) {
    Write-Host "Text Adventure Simulator started on port $Port (PID $($process.Id))."
    Open-GamePage
    exit 0
  }
  if ($process.HasExited) {
    break
  }
}

$details = if (Test-Path -LiteralPath $stderrLog) { (Get-Content -Raw -LiteralPath $stderrLog).Trim() } else { '' }
if (-not $details) { $details = "See $stderrLog for details." }
throw "The local service did not become ready. $details"
