# Pack a Rhythm Studio zip for existing users.
# Excludes secrets, local databases, browser sessions, and installed modules.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
$outDir = Join-Path $root "market-assets"
$stage = Join-Path $env:TEMP "rhythm-studio-pack-$version"
$zipName = "rhythm-studio-v$version.zip"
$zipPath = Join-Path $outDir $zipName

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage | Out-Null
New-Item -ItemType Directory -Path $outDir -Force | Out-Null

$excludeDirs = @(
  "node_modules", ".git", "data", "coverage", "dist", ".vite",
  "market-assets", "extension-ig", "extension-ig-turboabonnes",
  "android-rhythm", "dokumentasi api prsocial", ".agents"
)
$excludeFiles = @(
  ".env", "dcwebhook.txt", "dev.db", "dev.db-journal", "dev.db-wal", "dev.db-shm"
)

Get-ChildItem -Path $root -Force | ForEach-Object {
  if ($excludeDirs -contains $_.Name) { return }
  if ($_.PSIsContainer) {
    Copy-Item $_.FullName (Join-Path $stage $_.Name) -Recurse -Force
  } else {
    if ($excludeFiles -contains $_.Name) { return }
    if ($_.Name -like "*.zip") { return }
    Copy-Item $_.FullName (Join-Path $stage $_.Name) -Force
  }
}

Get-ChildItem -Path $stage -Recurse -Force -Directory |
  Where-Object { $excludeDirs -contains $_.Name } |
  Sort-Object FullName -Descending |
  ForEach-Object { Remove-Item $_.FullName -Recurse -Force }

Get-ChildItem -Path $stage -Recurse -Force -File |
  Where-Object {
    $excludeFiles -contains $_.Name -or
    $_.Name -like "*.db" -or
    $_.Name -like "*.db-*" -or
    $_.Extension -eq ".env"
  } |
  ForEach-Object { Remove-Item $_.FullName -Force }

if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Compress-Archive -Path (Join-Path $stage "*") -DestinationPath $zipPath -Force

$hash = Get-FileHash -Algorithm SHA256 $zipPath
$hashLine = "$($hash.Hash)  $zipName"
Set-Content -Path (Join-Path $outDir "SHA256SUMS.txt") -Value $hashLine -Encoding ascii

Write-Host "Packed $zipPath"
Write-Host $hashLine
