# 一键复跑（全部只读）
# 用法： pwsh -File _tools\run_all.ps1
$ErrorActionPreference = "Continue"
Set-Location (Split-Path $PSScriptRoot -Parent)

$py = "python"
$steps = @(
    @("01_cipher_structure.py", "115 个密文草稿文件结构普查"),
    @("02_length_model.py",     "长度/压缩第一轮对照"),
    @("02b_anchor.py",          "决定性锚点：明文 1,638,099 vs 密文 raw 1,641,493"),
    @("03_head32.py",           "8 样本解码前 32 字节并排"),
    @("04_alphabet30.py",       "30 字符表职责判定"),
    @("05_dll_xrefs.py",        ".pdata 函数边界 + 字符串 xref"),
    @("07_dll_strings.py",      "加密模块字符串区"),
    @("08_scan_modules.py",     "全 App 模块归属扫描（937 个文件）"),
    @("09_kms_strings.py",      "KMS / 埋点串上下文"),
    @("10_keystore_strings.py", "key store 字符串区"),
    @("11_keystore_evidence.py",".dat 结构 + store 引用点")
)

foreach ($s in $steps) {
    Write-Host ("`n===== " + $s[1] + " (" + $s[0] + ") =====") -ForegroundColor Cyan
    & $py ("_tools\" + $s[0])
}

Write-Host "`n===== 反汇编抽查 =====" -ForegroundColor Cyan
& $py _tools\06_disasm_rva.py 0x137f570 0x1a0   # 30 字符表映射
& $py _tools\06_disasm_rva.py 0x137f380 0x120   # 明文嗅探器 '{'
& $py _tools\06_disasm_rva.py 0x1379a10 0x220   # 加密上下文构造

Write-Host "`n输出在 _out\，模型在 CRYPTO-MODEL.md" -ForegroundColor Green