# AI Video Studio 工程参考 · 全量归档

这是 `C:\AI Video Studio工程参考` 的完整公开归档，包含剪映 / ChatCut / ADu / Edigent 的逆向资料、源码树、证据包、工具链、教程与文献索引。

## 目录结构

| 目录 | 内容 |
|---|---|
| `jianying_rea` / `jianying_rea2` / `jianying-rea-package` | 剪映逆向：REA 工具源码、crypto 样本、draft 解析、11.8 抓取归档 |
| `ChatCut逆向包` / `ChatCut逆向包-分卷` | ChatCut 全量逆向：源码、二进制层、Agent 接入、证据包（分卷压缩） |
| `chatcut_full` / `chatcut_ui` / `chatcut_rea` / `chatcut_agent_src` | ChatCut 解包产物、UI 资源、REA 证据、Agent 源码 |
| `ADu-preserved` / `adu-director` / `adudir-tutorials` | ADu 桌面端 asar 解包、motion-studio 源码、24 集教程 |
| `edigent_re` | Edigent 逆向原理与产物（第一轮探索） |
| `edigent_evidence` | **Edigent 1.0.x 证据包**：两版 core.bin、解密参数、V8 校验、15 个 pyc 反汇编、可复现脚本 |
| `edigent_evidence_v206` | **Edigent 2.0.6 增量证据包**：22 个 pyc 反汇编、5 个模块字节码 diff、motion 渲染引擎实测出片、prepare 全链路 |
| `_rea` / `_rea_out` / `_rea_tools` / `_node24` | REA 工具主仓、运行产物、Node 24 工具链 |
| `_iso` / `_upstream` | 隔离运行环境快照、上游仓库副本（含各自 .git） |
| `_bin` / `_tools` / `tools` / `tools26` / `package` | 二进制工具、脚本、打包产物 |
| `_github` | 已发布到 GitHub 的两个仓库工作副本（ai-video-studio-research / avs-reverse-engineering） |
| `docs` | 文献与工程资料索引（前两轮汇总）、本归档说明 |

### Edigent 证据包索引

- `edigent_evidence/证据报告.md` — 1.0.0 / 1.0.3 完整报告（EDG1 容器格式、密钥推导、MCP 桥、回放样片）
- `edigent_evidence/新模块说明.txt` — 从 pyc docstring 还原的开发者原始注释（cutsnap 修剪口为何要留 0.08/0.12 秒）
- `edigent_evidence_v206/README-v2.0.6.md` — 2.0.6 增量报告（版本对比、7 个新模块实测、motion 引擎、GPU 实况、已验证/未验证分栏）
- `edigent_evidence_v206/runtest/prep_full/transcript.json` — 真实直播素材的逐字时间轴（19 段 / 1142 字 / 0–216.76 s）

## 大文件

33 个 >100MB 的文件（24 集教程 mp4、asar 原件、逆向证据大 JSON）未入库，清单见 [RELEASE-ASSETS.md](RELEASE-ASSETS.md)，统一挂在 Release 附件。

`.gitignore` 现在**只排除 33 个 >100MB 的大文件**（走 Release 附件）。其余全部入库：`node_modules/`（73 个目录 / 14,433 文件）、`__pycache__/`（31 个）、`*.pyc`（含 `_bin/TraeAccountCreator` 的 508 个 PyInstaller 解包产物）、被上游 `.gitignore` 挡住的构建产物，一个不落。

### 嵌套 Git 仓库的处理方式

Git 不会跟踪任何包含 `.git` 的目录。为了把 16 个嵌套仓库（`_rea`、`_upstream/*`、`_iso/runs/*/src`、`_github/*`）的**全部字节**也归档，入库时目录名改为 `.git-archive`：

```
_upstream/openfilm/.git          →  _upstream/openfilm/.git-archive
_rea/.git                        →  _rea/.git-archive
_github/avs-reverse-engineering/.git → .../.git-archive
```

内容逐字节一致（含 `objects/pack/*.pack`、`refs`、`logs`）。要恢复成可用仓库，把目录名改回去即可：

```powershell
Move-Item '.git-archive' '.git'   # 在对应子目录内执行
git -C . log --oneline -3
```

共 16 个，合计 131 MB。


## 归档完整性核验

| 项目 | 数值 |
|---|---|
| 源目录文件数 | 81,838 |
| Git 树内文件数 | 81,903（含 README / RELEASE-ASSETS / .gitignore / 证据包索引等归档自身新增文件） |
| Release 附件 | 33（>100MB，7.45 GB） |
| 入库字节 | 3.63 GB |

核验方式（本地实测，非声明）：

1. **逐字节比对**：81,838 个源文件按路径映射到仓库（`.git` → `.git-archive`），逐个 SHA256 对比暂存区工作副本，除 33 个大文件外 **81,805 / 81,805 全部一致**。
2. **大文件比对**：33 个 >100MB 文件用 GitHub Release API 返回的 `size` + `digest`（sha256）与本地文件比对，**33 / 33 完全一致**，见 [RELEASE-ASSETS.md](RELEASE-ASSETS.md)。
3. **换行符说明**：25 个 Windows 脚本（`.bat` / `.vbs` / `.cmd` / `push.ps1`）在 Git 树内按 LF 存储，因为上游自带的 `.gitattributes` 声明了 `*.bat text eol=crlf`。`git checkout` 后自动还原为 CRLF，与源文件逐字节一致（**25 / 25 实测全部 match**）。这是有意保留的上游行为，不是丢失。
4. **空目录**：源目录里 `innounp/` 和 `installed/` 两个空文件夹 Git 无法表示，内容为 0 字节，无文件丢失。
5. **唯一路径改写**：16 个嵌套仓库的 `.git` 目录改名为 `.git-archive`（Git 硬限制，见上节），内容逐字节一致。
## 相关仓库

- [ccc782/ai-video-studio-research](https://github.com/ccc782/ai-video-studio-research) — 技术底座研究、架构选型、路线图
- [ccc782/avs-reverse-engineering](https://github.com/ccc782/avs-reverse-engineering) — 剪映 11.7/11.8、达芬奇 21.2、AE 27.0 代码级逆向
- [ccc782/RefCut](https://github.com/ccc782/RefCut) — 本地优先的 AI 视频剪辑软件

## 说明

归档内容为研究与工程记录，包含第三方软件的逆向产物。仅用于互操作研究与技术学习，不包含再分发授权；引用第三方代码时请遵守其原始许可证。
