$ErrorActionPreference = 'Stop'
$d = "C:\AI Video Studio工程参考\jxedt_ckm1"
$utf8 = New-Object System.Text.UTF8Encoding($false)

# 1) collect all question key:value blocks from full_* files
$qblocks = New-Object 'System.Collections.Specialized.OrderedDictionary'
$srcFiles = @("full_1_1200.json", "full_1201_3000.json", "full_3001_5000.json", "full_rest_questions.json")
foreach ($f in $srcFiles) {
    $p = Join-Path $d $f
    if (-not (Test-Path $p)) { continue }
    $t = [IO.File]::ReadAllText($p)
    $m = [regex]::Match($t, '"questions":\s*\{(.*?)\}\s*,\s*"comments"', 'Singleline')
    if (-not $m.Success) { Write-Host "skip $f (no questions block)"; continue }
    $body = $m.Groups[1].Value
    foreach ($mm in [regex]::Matches($body, '"(\d+)":\s*(\{[^{}]*\})')) {
        $key = $mm.Groups[1].Value
        if (-not $qblocks.Contains($key)) { $qblocks[$key] = $mm.Groups[2].Value }
    }
    Write-Host "$f -> total now $($qblocks.Count)"
}

# 2) collect all comments: keep the longest array per id (non-empty wins)
$cblocks = @{}
foreach ($f in (Get-ChildItem $d -Filter "full_*.json") + (Get-ChildItem $d -Filter "comments_*.json")) {
    $t = [IO.File]::ReadAllText($f.FullName)
    $m = [regex]::Match($t, '"comments":\s*\{(.*)\}\s*\}\s*$', 'Singleline')
    if (-not $m.Success) { $m = [regex]::Match($t, '"comments":\s*\{(.*)\}', 'Singleline') }
    if (-not $m.Success) { continue }
    $body = $m.Groups[1].Value
    foreach ($mm in [regex]::Matches($body, '"(\d+)":\s*(\[[^\]]*\])')) {
        $key = $mm.Groups[1].Value
        $val = $mm.Groups[2].Value
        if (-not $cblocks.ContainsKey($key) -or $cblocks[$key].Length -lt $val.Length) { $cblocks[$key] = $val }
    }
}
Write-Host "questions: $($qblocks.Count)  comments: $($cblocks.Count)"

# 3) merge into final JSON
$sb = New-Object System.Text.StringBuilder
$sb.Append('{"meta":{') | Out-Null
$sb.Append('"source":"https://mnks.jxedt.com/ckm1/sxlx/"') | Out-Null
$sb.Append(',"crawledAt":"' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '"') | Out-Null
$sb.Append(',"totalQuestions":' + $qblocks.Count) | Out-Null
$withSkill = 0; $withCmt = 0
foreach ($k in $qblocks.Keys) {
    if ($qblocks[$k] -match '"skillInfo":"[^"]+"') { $withSkill++ }
}
foreach ($k in $cblocks.Keys) { if ($cblocks[$k].Length -gt 2) { $withCmt++ } }
$sb.Append(',"withSkill":' + $withSkill) | Out-Null
$sb.Append(',"withComments":' + $withCmt + '"') | Out-Null
$sb.Append('},"questions":[') | Out-Null
$first = $true
$keys = $qblocks.Keys | Sort-Object { [int]$_ }
foreach ($k in $keys) {
    if (-not $first) { $sb.Append(',') | Out-Null }
    $obj = $qblocks[$k].Trim()
    $cm = if ($cblocks.ContainsKey($k)) { $cblocks[$k] } else { '[]' }
    $obj = $obj.TrimEnd('}') + ',"comments":' + $cm + '}'
    $sb.Append($obj) | Out-Null
    $first = $false
}
$sb.Append(']}') | Out-Null
[IO.File]::WriteAllText((Join-Path $d "jxedt_ckm1_full.json"), $sb.ToString(), $utf8)

# 4) CSV
$sb2 = New-Object System.Text.StringBuilder
$sb2.AppendLine('id,type,question,A,B,C,D,answer,answerText,explain,skillInfo,chapterid,imageurl,commentCount') | Out-Null
foreach ($k in $keys) {
    $o = $qblocks[$k]
    function G($name) {
        $mm = [regex]::Match($o, '"' + $name + '":"((?:[^"\\]|\\.)*)"')
        if ($mm.Success) { $mm.Groups[1].Value -replace '\\"', '"' } else { '' }
    }
    $ans = G 'answertrue'
    $opts = @(G 'an1', G 'an2', G 'an3', G 'an4')
    $at = ''
    if ($ans -match '^\d+$') { $idx = [int]$ans - 1; if ($idx -ge 0 -and $idx -lt 4) { $at = $opts[$idx] } }
    $cc = 0
    if ($cblocks.ContainsKey($k) -and $cblocks[$k].Length -gt 2) { $cc = ([regex]::Matches($cblocks[$k], '"c":')).Count }
    $row = @($k, (G 'type'), (G 'question'), $opts[0], $opts[1], $opts[2], $opts[3], $ans, $at, (G 'explain'), (G 'skillInfo'), (G 'chapterid'), (G 'imageurl'), $cc)
    $esc = foreach ($x in $row) { '"' + (($x -as [string]) -replace '"', '""') + '"' }
    $sb2.AppendLine(($esc -join ',')) | Out-Null
}
[IO.File]::WriteAllText((Join-Path $d "jxedt_ckm1_full.csv"), $sb2.ToString(), $utf8)

Write-Host "DONE questions=$($qblocks.Count) skill=$withSkill comments=$withCmt"
