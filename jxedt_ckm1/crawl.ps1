# 驾考宝典 C1科目一 顺序练习 全量爬取
# 用法: pwsh -File crawl.ps1 [-From 1] [-To 15000] [-Out ".\jxedt_ckm1"]
# 产出: jxedt_ckm1_full.json / 题库_全量.md / 题库_全量.csv / 本题技巧_汇总.md

param(
    [int]$From = 1,
    [int]$To = 15000,
    [int]$Concurrency = 12,
    [string]$Out = "$PSScriptRoot"
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Net.ServicePointManager]::DefaultConnectionLimit = 100

$UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
$REF = 'https://m.jxedt.com/mnks/ckm1/sxlx/'

function Get-Question($id) {
    # 题目：单题接口，含 question / an1..an4 / answertrue / explain / skillInfo
    $r = Invoke-WebRequest -Uri "https://m.jxedt.com/mnksnew/g.asp?id=$id" -UseBasicParsing `
        -TimeoutSec 25 -Headers @{ 'User-Agent' = $UA; 'Referer' = $REF }
    $t = $r.Content
    # 服务端对空号返回模板占位符 $question.id，丢掉
    if ($t -match '\$question\.id') { return $null }
    if ($t -notmatch '"question"\s*:\s*"[^"]+') { return $null }
    return $t
}

function Get-Comments($id) {
    # 考友互动：分页接口，pagesize 放大到 500 一次拉完
    $r = Invoke-WebRequest -Uri "https://m.jxedt.com/questioncomment?id=$id&page=1&pagesize=500" -UseBasicParsing `
        -TimeoutSec 25 -Headers @{ 'User-Agent' = $UA; 'Referer' = $REF }
    return $r.Content
}

$questions = [ordered]@{}
$comments = @{}
$sw = [Diagnostics.Stopwatch]::StartNew()

for ($i = $From; $i -le $To; $i += $Concurrency) {
    $batch = $i..([Math]::Min($i + $Concurrency - 1, $To))
    $jobs = foreach ($id in $batch) {
        [PSCustomObject]@{ id = $id; job = (Start-ThreadJob -ScriptBlock {
                    param($id, $UA, $REF)
                    try {
                        $q = Invoke-WebRequest -Uri "https://m.jxedt.com/mnksnew/g.asp?id=$id" -UseBasicParsing -TimeoutSec 25 -Headers @{ 'User-Agent' = $UA; 'Referer' = $REF }
                        $c = Invoke-WebRequest -Uri "https://m.jxedt.com/questioncomment?id=$id&page=1&pagesize=500" -UseBasicParsing -TimeoutSec 25 -Headers @{ 'User-Agent' = $UA; 'Referer' = $REF }
                        [PSCustomObject]@{ id = $id; q = $q.Content; c = $c.Content }
                    } catch { [PSCustomObject]@{ id = $id; q = $null; c = $null } }
                } -ArgumentList $id, $UA, $REF) }
    }
    foreach ($j in $jobs) {
        $res = Receive-Job -Job $j.job -Wait -AutoRemoveJob -ErrorAction SilentlyContinue
        if ($null -eq $res -or $null -eq $res.q) { continue }
        if ($res.q -match '\$question\.id') { continue }
        if ($res.q -notmatch '"question"\s*:\s*"[^"]+') { continue }
        $questions[$res.id] = ($res.q -replace '\r', ' ' -replace '\n', ' ' -replace '\t', ' ')
        if ($res.c) { $comments[$res.id] = ($res.c -replace '\r', ' ' -replace '\n', ' ' -replace '\t', ' ') }
    }
    if (($i % 1000) -lt $Concurrency) {
        Write-Host ("{0}s  进度 {1}  已收 {2}" -f [int]$sw.Elapsed.TotalSeconds, $i, $questions.Count)
    }
}

# 写全文 JSON
$sb = New-Object System.Text.StringBuilder
$sb.Append('{"meta":{"source":"https://mnks.jxedt.com/ckm1/sxlx/"') | Out-Null
$sb.Append(',"crawledAt":"' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '"') | Out-Null
$sb.Append(',"totalQuestions":' + $questions.Count) | Out-Null
$sb.Append('},"questions":[') | Out-Null
$first = $true
foreach ($k in ($questions.Keys | Sort-Object { [int]$_ })) {
    if (-not $first) { $sb.Append(',') | Out-Null }
    $obj = $questions[$k].Trim()
    if ($obj.EndsWith('}')) { $obj = $obj.Substring(0, $obj.Length - 1).TrimEnd(',', ' ', "`r", "`n") }
    $c = if ($comments.ContainsKey($k)) { $comments[$k] } else { '[]' }
    $sb.Append($obj + ',"comments":' + $c + '}') | Out-Null
    $first = $false
}
$sb.Append(']}') | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText((Join-Path $Out 'jxedt_ckm1_full.json'), $sb.ToString(), $utf8)

Write-Host ("完成: {0} 题 / {1} 题有互动 / 耗时 {2}s" -f $questions.Count, $comments.Count, [int]$sw.Elapsed.TotalSeconds)
Write-Host "下一步: pwsh -File export_md.ps1 生成 Markdown 与 CSV"
