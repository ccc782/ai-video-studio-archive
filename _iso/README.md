# _iso —— 多仓库 REA 隔离分析台

每个仓库一个沙箱，互不污染。一条命令从原始目录跑到摘要报告。

## 布局

```
_iso/
  iso.ps1                     入口：复制 → 指纹 → REA → 摘要 → 清单
  summarize.py                Stage-2：把 evidence 压成 summary.json / summary.md
  runs/<slug>/
    src/                      原始仓库的净副本（只读分析对象）
    evidence/                 预留：抓包 / 二次证据
    out/
      rea-facts.json          REA 规范证据（全量，机器可读）
      rea.stdout.log          原始 stdout
      rea.stderr.log          进度 / 报错
      summary.json            Stage-2 结构化摘要
      summary.md              Stage-2 人读报告
    manifest.json             时间 / 指纹 / 版本 / evidence_id / 产物索引
```

## 用法

```powershell
cd "C:\AI Video Studio工程参考\_iso"

# 小中型仓库：复制进沙箱（推荐，原目录零改动）
.\iso.ps1 -Target "C:\path\to\repo1"

# 大仓库（几 GB / 带 node_modules）：只读引用，不复制
.\iso.ps1 -Target "C:\path\to\repo2" -Mode link

# 只要入口层，排除 node_modules：把源码路径逐个点名
.\iso.ps1 -Target "C:\path\to\repo3" -Slug repo3 `
          -SourcePaths "dist/main.js,dist/preload.js"

# 只建沙箱不跑分析
.\iso.ps1 -Target "C:\path\to\repo" -SkipAnalyze
```

## 隔离契约

| 保证 | 做法 |
|---|---|
| 原仓库不可变 | `copy` 模式先复制再分析；`link` 模式只读挂载，REA 不回写 |
| 结果不串味 | `runs/<slug>/` 按仓库物理隔离，证据 / 日志 / 摘要全在里面 |
| 可复现 | `manifest.json` 记录 `tree_sha256`（全树逐文件哈希）、REA 版本、Node 版本、耗时 |
| 可追溯 | 每条结论对应 `evidence_id`；摘要里的数字全部来自证据，不手填 |
| 不吞错 | REA 的 `limitations` 原样搬运，没证的地方标没证 |

## 已知边界

- 工具链：REA 6.10.1 + 便携 Node v24.22.3（`_rea_tools/`）。系统 Node 24.18.0 不满足 `engines`，所以直连 `rea.mjs`，不走 npm shim。
- 中文路径：PowerShell 5.1 把非 ASCII 参数按 ANSI 交给子进程，会把 CJK 路径写坏成乱码，进而破坏 JSON。全部改成 8.3 短路径（`C:\AIVIDE~1\...`）后解决。
- 长字符串：`Out-String` 会按控制台宽度折行，把 JSON 字符串打断。改为 .NET `Process` 直连 + UTF-8 解码，不经过 PowerShell 管道。
- 引擎：Ghidra / IDA / jadx / Hopper 未安装，PE / APK / Mach-O 走不了。JS / Electron / Web bundle 这条线完整可用。
- 单文件证据体量：ChatCut 那轮 284 MB，JSON 全解析占内存到 GB 级；超过 1 GB 的拆 `--source-path` 分批跑。

## 一次跑完的产物

```
out/summary.md      ← 人读：事实 + 数字 + 边界
out/summary.json    ← 结构化：可直接喂下一阶段或对比
out/rea-facts.json  ← 原始证据：任何结论都能回查
manifest.json       ← 复现凭据
```