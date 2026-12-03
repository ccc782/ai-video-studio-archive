$ErrorActionPreference = 'Stop'
$d = "C:\AI Video Studio工程参考\jxedt_ckm1"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw = [IO.File]::ReadAllText((Join-Path $d "jxedt_ckm1_full.json"))
$m = [regex]::Match($raw, '"questions":\[(.*)\]\}\s*$', 'Singleline')
$arr = $m.Groups[1].Value

# Split by balanced braces so inner braces/quotes never break objects
function Split-Objects($s) {
    $list = New-Object System.Collections.ArrayList
    $depth = 0; $start = -1; $inStr = $false; $esc = $false
    for ($i = 0; $i -lt $s.Length; $i++) {
        $ch = $s[$i]
        if ($inStr) {
            if ($esc) { $esc = $false }
            elseif ($ch -eq '\') { $esc = $true }
            elseif ($ch -eq '"') { $inStr = $false }
            continue
        }
        if ($ch -eq '"') { $inStr = $true; continue }
        if ($ch -eq '{') { if ($depth -eq 0) { $start = $i }; $depth++ }
        elseif ($ch -eq '}') {
            $depth--
            if ($depth -eq 0 -and $start -ge 0) { $null = $list.Add($s.Substring($start, $i - $start + 1)); $start = -1 }
        }
    }
    return $list
}

$objs = Split-Objects $arr
Write-Host "parsed objects: $($objs.Count)"

function Field($o, $name) {
    $mm = [regex]::Match($o, '"' + $name + '":"((?:[^"\\]|\\.)*)"')
    if ($mm.Success) { return ($mm.Groups[1].Value -replace '\\"', '"' -replace '\\\\', '\' -replace '\\/', '/') }
    return ''
}

$catMap = @{ '1' = '判断题'; '2' = '单选题'; '3' = '多选题'; '4' = '多选题' }
$letters = @('A', 'B', 'C', 'D')

# ---------- 1) Markdown full bank ----------
$sb = New-Object System.Text.StringBuilder
$sb.AppendLine('# 驾考宝典 C1 科目一 顺序练习 全题库') | Out-Null
$sb.AppendLine('') | Out-Null
$sb.AppendLine('- 来源: https://mnks.jxedt.com/ckm1/sxlx/') | Out-Null
$sb.AppendLine('- 抓取时间: ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')) | Out-Null
$sb.AppendLine('- 题量: ' + $objs.Count + ' 道') | Out-Null
$sb.AppendLine('') | Out-Null
$sb.AppendLine('---') | Out-Null
$sb.AppendLine('') | Out-Null

$skillRows = New-Object System.Text.StringBuilder
$skillRows.AppendLine('| 题号 | 题目 | 答案 | 本题技巧 |') | Out-Null
$skillRows.AppendLine('|---|---|---|---|') | Out-Null
$skillCount = 0
$cmtCount = 0
$totalCmts = 0

foreach ($o in $objs) {
    $id = Field $o 'id'
    $q = Field $o 'question'
    if ($q -eq '') { continue }
    $type = Field $o 'type'
    $ans = Field $o 'answertrue'
    $explain = Field $o 'explain'
    $skill = Field $o 'skillInfo'
    $img = Field $o 'imageurl'
    $typeName = if ($catMap.ContainsKey($type)) { $catMap[$type] } else { '题目' }
    $opts = @((Field $o 'an1'), (Field $o 'an2'), (Field $o 'an3'), (Field $o 'an4')) | Where-Object { $_ -ne '' }
    $opts = @($opts)
    $ansText = ''
    if ($ans -match '^\d+$') { $ai = [int]$ans - 1; if ($ai -ge 0 -and $ai -lt $opts.Count) { $ansText = $letters[$ai] + '. ' + $opts[$ai] } }

    $sb.AppendLine('### ' + $id + '. ' + $q) | Out-Null
    $sb.AppendLine('') | Out-Null
    $sb.AppendLine('`' + $typeName + '`') | Out-Null
    $sb.AppendLine('') | Out-Null
    for ($i = 0; $i -lt $opts.Count; $i++) { $sb.AppendLine('- ' + $letters[$i] + '. ' + $opts[$i]) | Out-Null }
    $sb.AppendLine('') | Out-Null
    $sb.AppendLine('**答案**: ' + $ansText) | Out-Null
    if ($skill -ne '') {
        $skillCount++
        $sb.AppendLine('') | Out-Null
        $sb.AppendLine('**本题技巧**: ' + $skill) | Out-Null
        $sq = $q -replace '\|', '／'; $ss = $skill -replace '\|', '／'
        $skillRows.AppendLine('| ' + $id + ' | ' + $sq + ' | ' + $ansText + ' | ' + $ss + ' |') | Out-Null
    }
    if ($explain -ne '') { $sb.AppendLine('') | Out-Null; $sb.AppendLine('**解析**: ' + $explain) | Out-Null }
    if ($img -ne '') { $sb.AppendLine('') | Out-Null; $sb.AppendLine('**图示**: ' + $img) | Out-Null }

    $cm = [regex]::Match($o, '"comments":\[(.*)\]\s*\}?\s*$', 'Singleline')
    if ($cm.Success) {
        $body = $cm.Groups[1].Value.Trim()
        if ($body -ne '') {
            $cobjs = Split-Objects $body
            if ($cobjs.Count -gt 0) {
                $cmtCount++; $totalCmts += $cobjs.Count
                $sb.AppendLine('') | Out-Null
                $sb.AppendLine('**考友互动** (' + $cobjs.Count + '条):') | Out-Null
                foreach ($c in $cobjs) {
                    $cu = Field $c 'u'
                    $cc = Field $c 'c'
                    $sb.AppendLine('- **' + $cu + '**: ' + $cc) | Out-Null
                }
            }
        }
    }
    $sb.AppendLine('') | Out-Null
}
[IO.File]::WriteAllText((Join-Path $d "题库_全量.md"), $sb.ToString(), $utf8)
[IO.File]::WriteAllText((Join-Path $d "本题技巧_汇总.md"), ('# C1科目一 本题技巧汇总（秒懂技巧 / 关键字答题 / 速记口诀）' + "`r`n`r`n" + $skillRows.ToString()), $utf8)

# ---------- 3) CSV ----------
$csv = New-Object System.Text.StringBuilder
$csv.AppendLine('id,type,question,A,B,C,D,answer,answerText,skill,explain,chapterid,imageurl,commentCount,comments') | Out-Null
foreach ($o in $objs) {
    $q = Field $o 'question'
    if ($q -eq '') { continue }
    $id = Field $o 'id'; $ans = Field $o 'answertrue'
    $opts = @((Field $o 'an1'), (Field $o 'an2'), (Field $o 'an3'), (Field $o 'an4'))
    $ansText = ''
    if ($ans -match '^\d+$') { $ai = [int]$ans - 1; if ($ai -ge 0 -and $ai -lt 4) { $ansText = $opts[$ai] } }
    $cc = @()
    $cm = [regex]::Match($o, '"comments":\[(.*)\]\s*\}?\s*$', 'Singleline')
    if ($cm.Success -and $cm.Groups[1].Value.Trim() -ne '') {
        foreach ($c in (Split-Objects $cm.Groups[1].Value)) { $cc += ((Field $c 'u') + '：' + (Field $c 'c')) }
    }
    $row = @($id, (Field $o 'type'), $q, $opts[0], $opts[1], $opts[2], $opts[3], $ans, $ansText, (Field $o 'skillInfo'), (Field $o 'explain'), (Field $o 'chapterid'), (Field $o 'imageurl'), $cc.Count, ($cc -join ' || '))
    $esc = foreach ($x in $row) { '"' + (($x -as [string]) -replace '"', '""') + '"' }
    $csv.AppendLine(($esc -join ',')) | Out-Null
}
[IO.File]::WriteAllText((Join-Path $d "题库_全量.csv"), $csv.ToString(), $utf8)

Write-Host "DONE questions=$($objs.Count) skills=$skillCount qWithComments=$cmtCount totalComments=$totalCmts"
