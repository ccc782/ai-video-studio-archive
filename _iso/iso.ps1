<#
  iso.ps1 - per-repository isolated REA analysis.
  One sandbox per target: clean copy + private evidence + private out. No cross-contamination.
  Usage:
    .\iso.ps1 -Target "C:\path\to\repo"
    .\iso.ps1 -Target "C:\path\to\repo" -Mode link            # do not copy huge repos
    .\iso.ps1 -Target "C:\path\to\repo" -SourcePaths "dist/main.js,dist/preload.js" -Slug chatcut
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$Target,
  [string]$Slug,
  [ValidateSet('copy','link')][string]$Mode = 'copy',
  [string]$SourcePaths,
  [string]$NodeExe = "",
  [string]$ReaEntry = "C:\Users\xinwang\AppData\Roaming\npm\node_modules\rea-agents\scripts\rea.mjs",
  [int]$TimeoutSec = 3600,
  [switch]$SkipAnalyze
)

$ErrorActionPreference = 'Stop'
$IsoRoot = $PSScriptRoot
$Runs    = Join-Path $IsoRoot 'runs'

# portable node shipped next to the isolation root (original file must stay ASCII for PS 5.1)
if (-not $NodeExe) {
  $NodeExe = Join-Path (Split-Path -Parent $IsoRoot) '_rea_tools\node-v24.22.3-win-x64\node.exe'
}

# ---- 1. resolve + validate target ----
if (-not (Test-Path -LiteralPath $Target)) { throw "target not found: $Target" }
$src = (Resolve-Path -LiteralPath $Target).ProviderPath
$isoFull = (Resolve-Path -LiteralPath $IsoRoot).ProviderPath
if ($src.TrimEnd('\') -ieq $isoFull.TrimEnd('\')) { throw "target is the isolation root itself: $src" }
if ($src.StartsWith($isoFull + '\', 'OrdinalIgnoreCase')) { throw "target lives inside the isolation root: $src" }

if (-not $Slug) { $Slug = (Split-Path -Leaf $src) }
$Slug = ($Slug -replace '[^\w\.-]', '_')
$runDir   = Join-Path $Runs $Slug
$workSrc  = Join-Path $runDir 'src'
$evidence = Join-Path $runDir 'evidence'
$outDir   = Join-Path $runDir 'out'
foreach ($d in @($runDir, $evidence, $outDir)) { $null = New-Item -ItemType Directory -Path $d -Force }

if (Test-Path (Join-Path $runDir 'manifest.json')) {
  Write-Host "[i] reusing sandbox: $runDir" -ForegroundColor DarkYellow
}

# ---- 2. materialize clean copy ----
$t0 = Get-Date
if ($Mode -eq 'copy') {
  if (Test-Path $workSrc) { Remove-Item $workSrc -Recurse -Force }
  Write-Host "[*] copy -> $workSrc" -ForegroundColor Cyan
  Copy-Item -LiteralPath $src -Destination $workSrc -Recurse -Force -ErrorAction Stop
  $workTarget = $workSrc
} else {
  Write-Host "[*] read-only reference: $src" -ForegroundColor Cyan
  $workTarget = $src
}
$t1 = Get-Date

# ---- 3. fingerprint ----
function Get-TreeDigest([string]$root) {
  $files = Get-ChildItem -LiteralPath $root -Recurse -File -Force -ErrorAction SilentlyContinue |
           Where-Object { $_.FullName -notmatch '\\\.git\\' }
  $lines = New-Object System.Collections.Generic.List[string]
  foreach ($f in $files) {
    $h = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.ToLower()
    $rel = $f.FullName.Substring($root.Length).TrimStart('\')
    $lines.Add(($h + '  ' + $rel))
  }
  $lines.Sort([StringComparer]::Ordinal)
  $joined = [string]::Join("`n", $lines)
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $digest = ([System.BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($joined))) -replace '-', '').ToLower()
  $sum = ($files | Measure-Object Length -Sum).Sum
  [pscustomobject]@{ tree_sha256 = $digest; file_count = $files.Count; total_bytes = $sum }
}

Write-Host "[*] hashing tree..." -ForegroundColor Cyan
$fp = Get-TreeDigest $workTarget
Write-Host ("    tree_sha256 = {0}" -f $fp.tree_sha256)
Write-Host ("    {0} files, {1:N1} MB" -f $fp.file_count, ($fp.total_bytes / 1MB))

# ---- 4. run REA (bypass the npm shim: it resolves system node 24.18.0) ----
if (-not (Test-Path -LiteralPath $NodeExe)) { throw "node not found: $NodeExe" }
if (-not (Test-Path -LiteralPath $ReaEntry)) { throw "rea entry not found: $ReaEntry" }
$env:Path = ((Split-Path -Parent $NodeExe) + ';' + $env:Path)
$reaVer = (& $NodeExe $ReaEntry --version 2>&1 | Out-String).Trim()

$factPath = Join-Path $outDir 'rea-facts.json'
$stdoutP  = Join-Path $outDir 'rea.stdout.log'
$stderrP  = Join-Path $outDir 'rea.stderr.log'
$analysisOk = $false
$analysisSec = $null
$evidenceId = $null

function Get-ShortPath([string]$p) {
  # PS 5.1 hands non-ASCII args to native processes through the ANSI codepage, which
  # corrupts CJK paths inside REA's JSON output. The 8.3 short path is pure ASCII.
  try {
    $fso = New-Object -ComObject Scripting.FileSystemObject
    if (Test-Path -LiteralPath $p -PathType Container) { return $fso.GetFolder($p).ShortPath }
    return $fso.GetFile($p).ShortPath
  } catch { return $p }
}

$reaTarget = Get-ShortPath $workTarget

if (-not $SkipAnalyze) {
  $argList = @('analyze-javascript-application', $reaTarget, '--json')
  if ($SourcePaths) {
    foreach ($sp in ($SourcePaths -split '\s*,\s*' | Where-Object { $_ })) { $argList += @('--source-path', $sp) }
  }
  Write-Host ("[*] REA: " + ($argList -join ' ')) -ForegroundColor Cyan
  $a0 = Get-Date
  # Spawn node directly: no PowerShell stream decoding in the middle, so UTF-8 JSON survives intact.
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName  = $NodeExe
  $allArgs = @($ReaEntry) + $argList
  $psi.Arguments = (($allArgs | ForEach-Object { '"' + ($_ -replace '"', '\"') + '"' }) -join ' ')
  $psi.WorkingDirectory = (Get-ShortPath $IsoRoot)
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow  = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError  = $true
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  $psi.StandardOutputEncoding = $utf8
  $psi.StandardErrorEncoding  = $utf8
  $proc = [System.Diagnostics.Process]::Start($psi)
  $outTask = $proc.StandardOutput.ReadToEndAsync()
  $errTask = $proc.StandardError.ReadToEndAsync()
  if (-not $proc.WaitForExit($TimeoutSec * 1000)) {
    try { $proc.Kill() } catch { }
    throw "REA timeout after ${TimeoutSec}s"
  }
  $text    = $outTask.Result
  $errText = $errTask.Result
  $analysisSec = [math]::Round(((Get-Date) - $a0).TotalSeconds, 1)

  [System.IO.File]::WriteAllText($stdoutP, $text,    $utf8)
  [System.IO.File]::WriteAllText($stderrP, $errText, $utf8)

  $text = $text.Trim()
  $i = $text.IndexOf('{'); $j = $text.LastIndexOf('}')
  if ($i -ge 0 -and $j -gt $i) {
    $json = $text.Substring($i, $j - $i + 1)
    if ($json.StartsWith('{') -and $json.EndsWith('}')) {
      [System.IO.File]::WriteAllText($factPath, $json, $utf8)
      $analysisOk = $true
      $m = [regex]::Match($json, '"evidence_id"\s*:\s*"([^"]+)"')
      if ($m.Success) { $evidenceId = $m.Groups[1].Value }
      if ($evidenceId) { Write-Host "    evidence_id = $evidenceId" -ForegroundColor Green }
      Write-Host ("    facts {0:N1} MB" -f ((Get-Item $factPath).Length / 1MB)) -ForegroundColor Green
    }
  }
  if (-not $analysisOk) {
    Write-Host "[!] no clean JSON payload; see $stdoutP and $stderrP" -ForegroundColor Red
  }
  Write-Host ("[*] elapsed {0}s" -f $analysisSec) -ForegroundColor Cyan
}

# ---- 4b. stage-2 digest ----
$summaryMd = $null
if ($analysisOk) {
  $summarize = Join-Path $IsoRoot 'summarize.py'
  $py = (Get-Command python -ErrorAction SilentlyContinue).Source
  if ($py -and (Test-Path $summarize)) {
    Write-Host "[*] digest..." -ForegroundColor Cyan
    & $py (Get-ShortPath $summarize) (Get-ShortPath $factPath)
    if (Test-Path (Join-Path $outDir 'summary.md')) { $summaryMd = 'out/summary.md' }
  } else {
    Write-Host "[!] python or summarize.py missing; skipped digest" -ForegroundColor DarkYellow
  }
}

# ---- 5. manifest ----
$manifest = [ordered]@{
  slug            = $Slug
  target_origin   = $src
  sandbox         = $runDir
  rea_argument    = $reaTarget
  mode            = $Mode
  isolated_at     = (Get-Date).ToString('o')
  copy_seconds    = [math]::Round(($t1 - $t0).TotalSeconds, 1)
  tree_sha256     = $fp.tree_sha256
  file_count      = $fp.file_count
  total_bytes     = $fp.total_bytes
  rea_version     = $reaVer
  node_version    = (& $NodeExe -v 2>&1 | Out-String).Trim()
  source_paths    = $SourcePaths
  analyze_ok      = $analysisOk
  analyze_seconds = $analysisSec
  evidence_id     = $evidenceId
  facts           = $(if (Test-Path $factPath) { 'out/rea-facts.json' } else { $null })
  digest          = $summaryMd
  stdout_log      = $(if (Test-Path $stdoutP) { 'out/rea.stdout.log' } else { $null })
  stderr_log      = $(if (Test-Path $stderrP) { 'out/rea.stderr.log' } else { $null })
}
$manifestPath = Join-Path $runDir 'manifest.json'
($manifest | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath $manifestPath -Encoding UTF8

Write-Host ""
Write-Host "=== isolated ===" -ForegroundColor Green
Write-Host "  sandbox : $runDir"
Write-Host "  input   : $workTarget"
Write-Host "  digest  : $($fp.tree_sha256)"
Write-Host "  facts   : $factPath"
Write-Host "  manifest: $manifestPath"