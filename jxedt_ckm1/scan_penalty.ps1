$ErrorActionPreference = 'Stop'
$d = "C:\AI Video Studio工程参考\jxedt_ckm1"
$raw = [IO.File]::ReadAllText((Join-Path $d "jxedt_ckm1_full.json"))
$m = [regex]::Match($raw, '"questions":\[(.*)\]\}\s*$', 'Singleline')
$arr = $m.Groups[1].Value

function Split-Objects($s) {
    $list = New-Object System.Collections.ArrayList
    $depth = 0; $start = -1; $inStr = $false; $esc = $false
    for ($i = 0; $i -lt $s.Length; $i++) {
        $ch = $s[$i]
        if ($inStr) {
            if ($esc) { $esc = $false } elseif ($ch -eq '\') { $esc = $true } elseif ($ch -eq '"') { $inStr = $false }
            continue
        }
        if ($ch -eq '"') { $inStr = $true; continue }
        if ($ch -eq '{') { if ($depth -eq 0) { $start = $i }; $depth++ }
        elseif ($ch -eq '}') { $depth--; if ($depth -eq 0 -and $start -ge 0) { $null = $list.Add($s.Substring($start, $i - $start + 1)); $start = -1 } }
    }
    return $list
}
function F($o, $n) {
    $mm = [regex]::Match($o, '"' + $n + '":"((?:[^"\\]|\\.)*)"')
    if ($mm.Success) { return ($mm.Groups[1].Value -replace '\\"', '"' -replace '\\\\', '\') }
    return ''
}

$objs = Split-Objects $arr
Write-Host "objects: $($objs.Count)"

# 记分/罚款/吊销 类题目全量
$pen = @()
foreach ($o in $objs) {
    $q = F $o 'question'
    $o1 = (F $o 'an1'); $o2 = (F $o 'an2'); $o3 = (F $o 'an3'); $o4 = (F $o 'an4')
    $all = $q + ' ' + $o1 + ' ' + $o2 + ' ' + $o3 + ' ' + $o4
    if ($all -match '记\d+分|扣\d+分|12分|9分|6分|3分|1分|吊销|罚款|拘留|终生|终身|\.{0,1}元') {
        $pen += [PSCustomObject]@{ id = (F $o 'id'); q = $q; o = ($o1 + ' / ' + $o2 + ' / ' + $o3 + ' / ' + $o4); ans = (F $o 'answertrue'); skill = (F $o 'skillInfo'); ch = (F $o 'chapterid') }
    }
}
Write-Host "penalty-related: $($pen.Count)"
$pen | Export-Csv -Path (Join-Path $d "扣分罚款题_原始.csv") -NoTypeInformation -Encoding UTF8

# 统计"记X分"选项出现的题目
$scoreQs = @($pen | Where-Object { $_.o -match '记\d+?分|12分|9分|6分|3分|1分' })
Write-Host "scoring-point questions: $($scoreQs.Count)"
$scoreQs | Select-Object -First 40 | ForEach-Object { "[" + $_.id + "] " + $_.q + "  ||  " + $_.o + "  ||ans=" + $_.ans + " ||skill=" + $_.skill }
