[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('Compress', 'Expand')]
  [string]$Mode,
  [Parameter(Mandatory = $true)]
  [string]$SourcePath,
  [Parameter(Mandatory = $true)]
  [string]$DestinationPath
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$source = [System.IO.Path]::GetFullPath($SourcePath)
$destination = [System.IO.Path]::GetFullPath($DestinationPath)

if ($Mode -eq 'Compress') {
  if (-not (Test-Path -LiteralPath $source -PathType Container)) {
    throw "Release staging directory does not exist: $source"
  }
  New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
  if (Test-Path -LiteralPath $destination) {
    Remove-Item -LiteralPath $destination -Force
  }
  [System.IO.Compression.ZipFile]::CreateFromDirectory(
    $source,
    $destination,
    [System.IO.Compression.CompressionLevel]::Optimal,
    $false
  )
  exit 0
}

if (Test-Path -LiteralPath $destination) {
  Remove-Item -LiteralPath $destination -Recurse -Force
}
New-Item -ItemType Directory -Path $destination -Force | Out-Null
[System.IO.Compression.ZipFile]::ExtractToDirectory($source, $destination)
