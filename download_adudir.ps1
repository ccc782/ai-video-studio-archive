$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

$page = 'https://adudir.com/tutorials/'
$outDir = Join-Path (Get-Location).Path 'adudir-tutorials'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$r = Invoke-WebRequest -Uri $page -UseBasicParsing -TimeoutSec 60
$html = [Text.Encoding]::UTF8.GetString([Text.Encoding]::GetEncoding(28591).GetBytes($r.Content))
$urls = [regex]::Matches($html, '"video":\s*"([^"]+)"') | ForEach-Object { $_.Groups[1].Value }

$items = for ($i = 0; $i -lt $urls.Count; $i++) {
    $n = $i + 1
    $name = [Uri]::UnescapeDataString(($urls[$i] -split '/')[-1]) -replace '\.mp4$', ''
    $safe = $name -replace '[\\/:*?<>|]', '_'
    [pscustomobject]@{
        Num   = $n
        Url   = $urls[$i]
        Path  = Join-Path $outDir ('EP{0:D2}_{1}.mp4' -f $n, $safe)
    }
}

"Count=$($items.Count)  OutDir=$outDir"

$running = @()
foreach ($item in $items) {
    if (Test-Path -LiteralPath $item.Path) {
        "SKIP $($item.Num) exists $([math]::Round((Get-Item -LiteralPath $item.Path).Length/1MB,1)) MB"
        continue
    }
    $tmp = $item.Path + '.part'
    $argLine = '--fail --location --retry 4 --retry-delay 3 --connect-timeout 30 --max-time 7200 --silent --show-error -o "{0}" "{1}"' -f $tmp, $item.Url
    while (@($running | Where-Object { -not $_.HasExited }).Count -ge 4) { Start-Sleep -Seconds 3 }
    $p = Start-Process -FilePath curl.exe -ArgumentList $argLine -NoNewWindow -PassThru
    $running += $p
    "START $($item.Num) pid=$($p.Id)"
}
$running | Wait-Process

"Done. Files:"
Get-ChildItem -LiteralPath $outDir -Filter *.mp4 | Sort-Object Name | ForEach-Object { '{0}  {1:N1} MB' -f $_.Name, ($_.Length/1MB) }
