$ErrorActionPreference = 'Stop'
$base = 'https://chatcut.io'
$outRoot = 'C:\AI Video Studio工程参考\chatcut_skills_crawl'
$pagesDir = Join-Path $outRoot 'pages'
$presDir = Join-Path $outRoot 'presentations'
New-Item -ItemType Directory -Force -Path $pagesDir, $presDir | Out-Null

$indexBytes = Join-Path $outRoot '_index_raw.html'
Invoke-WebRequest -Uri "$base/zh/skills" -OutFile $indexBytes -UseBasicParsing
$html = [System.IO.File]::ReadAllText($indexBytes, [System.Text.Encoding]::UTF8)

function Strip-Tags([string]$s) {
    if ($null -eq $s) { return '' }
    $s = [regex]::Replace($s, '<[^>]+>', ' ')
    $s = [System.Net.WebUtility]::HtmlDecode($s)
    return [regex]::Replace($s, '\s+', ' ').Trim()
}

$skillRegex = '(?s)<a class="sb-card"[^>]*href="([^"]+)"[^>]*data-skill="([^"]+)"[^>]*>(.*?)</a>'
$cards = [regex]::Matches($html, $skillRegex)
$rows = New-Object System.Collections.Generic.List[object]

for ($i = 0; $i -lt $cards.Count; $i++) {
    $m = $cards[$i]
    $href = $m.Groups[1].Value
    $slug = $m.Groups[2].Value
    $body = $m.Groups[3].Value
    $nameMatch = [regex]::Match($body, '(?s)<span class="sb-name"[^>]*>(.*?)</span>')
    $imgMatch = [regex]::Match($body, '<img[^>]+src="([^"]+)"')
    $vidMatch = [regex]::Match($body, 'data-video="([^"]+)"')
    if ($href.StartsWith('/')) { $href = $base + $href }
    elseif (-not $href.StartsWith('http')) { $href = "$base/zh/skills/$slug" }
    $row = [ordered]@{
        index      = $i + 1
        slug       = $slug
        name       = Strip-Tags $nameMatch.Groups[1].Value
        url        = $href
        poster     = if ($imgMatch.Success) { [System.Net.WebUtility]::HtmlDecode($imgMatch.Groups[1].Value) } else { '' }
        preview    = if ($vidMatch.Success) { [System.Net.WebUtility]::HtmlDecode($vidMatch.Groups[1].Value) } else { '' }
        page_title = ''
        description = ''
        lead       = ''
        detail     = ''
        presentation = ''
    }
    $rows.Add([pscustomobject]$row)
}

Write-Output ("index skills: " + $rows.Count)

$done = 0
foreach ($row in $rows) {
    $safe = ($row.slug -replace '[^a-zA-Z0-9_-]', '_')
    $pagePath = Join-Path $pagesDir ($safe + '.html')
    $presPath = Join-Path $presDir ($safe + '.html')
    try {
        Invoke-WebRequest -Uri $row.url -OutFile $pagePath -UseBasicParsing -TimeoutSec 40
        $detail = [System.IO.File]::ReadAllText($pagePath, [System.Text.Encoding]::UTF8)
        $row.detail = $pagePath

        $tm = [regex]::Match($detail, '(?s)<title>(.*?)</title>')
        if ($tm.Success) { $row.page_title = Strip-Tags $tm.Groups[1].Value }

        $dm = [regex]::Match($detail, '(?s)<meta\s+content="([^"]+)"\s+name="description"')
        if (-not $dm.Success) { $dm = [regex]::Match($detail, '(?s)<meta\s+name="description"\s+content="([^"]+)"') }
        if ($dm.Success) { $row.description = [System.Net.WebUtility]::HtmlDecode($dm.Groups[1].Value).Trim() }

        $hm = [regex]::Match($detail, '(?s)<header class="sk-host-head"[^>]*>\s*<h1[^>]*>(.*?)</h1>\s*<p[^>]*>(.*?)</p>')
        if ($hm.Success) {
            $row.name = Strip-Tags $hm.Groups[1].Value
            $row.lead = Strip-Tags $hm.Groups[2].Value
        }

        $sm = [regex]::Match($detail, '(?s)<iframe class="sk-host-frame"\s+srcdoc="([^"]*)"')
        if ($sm.Success) {
            $decoded = [System.Net.WebUtility]::HtmlDecode($sm.Groups[1].Value)
            [System.IO.File]::WriteAllText($presPath, $decoded, (New-Object System.Text.UTF8Encoding($false)))
            $row.presentation = $presPath
        }
        $done++
        if ($done % 10 -eq 0) { Write-Output ("fetched $done/" + $rows.Count) }
    } catch {
        Write-Output ("FAIL " + $row.slug + " :: " + $_.Exception.Message)
    }
}

$json = $rows | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText((Join-Path $outRoot 'skills_index.json'), $json, (New-Object System.Text.UTF8Encoding($false)))
$rows | Select-Object index, slug, name, url, description, lead | Export-Csv -Path (Join-Path $outRoot 'skills_index.csv') -NoTypeInformation -Encoding UTF8

$md = New-Object System.Collections.Generic.List[string]
$md.Add('# ChatCut Skill 市场全量清单')
$md.Add('')
$md.Add("共 $($rows.Count) 个 Skill，来源：https://chatcut.io/zh/skills")
$md.Add('')
$md.Add('| # | Skill | 名称 | 链接 | 简介 |')
$md.Add('|---|-------|------|------|------|')
foreach ($r in $rows) {
    $desc = ($r.lead -replace '\|', '\|')
    $md.Add("| $($r.index) | $($r.slug) | $($r.name) | [$($r.url)]($($r.url)) | $desc |")
}
[System.IO.File]::WriteAllText((Join-Path $outRoot 'skills_index.md'), ($md -join "`n"), (New-Object System.Text.UTF8Encoding($false)))

Write-Output ("DONE fetched=$done total=$($rows.Count) out=$outRoot")
