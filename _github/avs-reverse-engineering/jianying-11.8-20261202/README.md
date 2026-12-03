# 剪映逆向工程 · 总目录

> **根路径：`C:\AI Video Studio工程参考\`**
> 目标版本：JianyingPro **11.8.0.14778**（2026-12 升级；早期数据来自 11.6.0.14552）
> 时间跨度：2026-11-23 ~ 2026-12-02
> 最后更新：2026-12-02 14:40

---

## 一、先看这五个（按顺序）

| # | 路径 | 内容 | 大小 |
|---|---|---|---|
| 1 | `jianying_rea2\README.md` | **总账**：十一条核心结论 + 修正上一轮 10 处 + 全文档索引 | 15 KB |
| 2 | `jianying_rea2\SPEAKER-CUT.md` | **智能剪口播全链路**：面板 QML + 10 个 LLM 任务 + 九阶段管线 + 数据流 | 9 KB |
| 3 | `jianying_rea2\TIMELINE-KERNEL.md` | **时间线内核**：帧坐标 / 双模型 / 主副轨不变量 / 双时间线 | 22 KB |
| 4 | `jianying_rea2\UI-SOURCE.md` | **主窗口 + 时间线组件树**：1767 个 QML 类型、136 个时间线类 | 8 KB |
| 5 | `jianying_rea2\CAPTURE-1220.md` | **最新运行时抓取实录**（12-02 实机）：操作时间线 + 11.8 四条新发现 | 7 KB |

---

## 二、两个主目录

```
C:\AI Video Studio工程参考\
├─ jianying_rea\            707 文件 / 210.6 MB   ← 第一轮：事实层
├─ jianying_rea2\        20,075 文件 / 372.4 MB   ← 第二轮：原理层 + 最新抓取
├─ jianying-rea-package\      411.6 MB            ← 打包归档（3 个 zip + 解压副本）
└─ 剪映逆向-INDEX.md                              ← 本文件
```

### 2.1 `jianying_rea\`（第一轮：能不能用）

| 子目录 | 文件 | 大小 | 内容 |
|---|---|---|---|
| `rea\` | 16 | 142.1 MB | REA 证据包（`evidence-canvas-agent.json` 等）|
| `crypto\` | 250 | 56.9 MB | 加密结构解剖 + 样本 |
| `work_cli\` | 403 | 11.4 MB | CLI 实测证据（lyra 调用日志、`host-lyra.cmd`、草稿副本）|
| `draft\` | 13 | 0.1 MB | **XML-SCHEMA.md**（744 行，xmldraft/v1 全规范）+ 样例 + 校验器 |
| `cli\` | 2 | 0.1 MB | **CLI-CONTRACT.md**（lyra / agent-cli 全契约，18 章）|
| `tools\` | 22 | — | 字符串提取 / keystore 解析 / 草稿统计脚本 |
| `JIANYING-逆向报告.md` | — | — | 第一轮主报告 |

### 2.2 `jianying_rea2\`（第二轮：为什么这样 + 最新实机）

| 子目录 | 文件 | 大小 | 内容 |
|---|---|---|---|
| `materials\` | 19,033 | **304.2 MB** | **361 个素材包**（shader/material/mesh/lua/音效全在）|
| `render\` | 92 | 50.1 MB | 渲染管线 + 资产格式 + 导出参数 + 30 个样本 |
| `draft\` | 64 | 9.7 MB | **DRAFT-MODEL.md**（63 KB，19 条不变量）+ 草稿副本 |
| `kernel\` | 306 | 4.9 MB | 全部脚本 + `_scratch\` 原始证据 |
| `crypto\` | 33 | 0.8 MB | **CRYPTO-MODEL.md**（不压缩实证 / 明文分派）|
| `qml-extracted\` | 320 | 0.6 MB | **319 个明文 QML**（从 VECreator .rdata 提取）|
| `skill-source\` | 104 | 0.6 MB | **AI 粗剪技能源码**（`studioagent\` 全套明文归档）|
| `security\` | 27 | 0.3 MB | 安全五件套 / DPAPI / VMProtect / 白名单差集 |
| `materials-test\` | 75 | 0.2 MB | 下载器测试（可删）|

### 2.3 关键单文件

| 文件 | 内容 |
|---|---|
| `jianying_rea2\README.md` | 总账（十一条结论）|
| `jianying_rea2\PACK-INDEX.md` | 上一版打包索引 |
| `jianying_rea2\TIMELINE-ADSORB.md` | 吸附类层次 + 246 参数 + 80 标识符 |
| `jianying_rea2\ADSORB-EXPERIMENT.md` | 吸附实机实验（主轨锁死 / ripple / 副轨自由）|
| `jianying_rea2\UI-FEATURE-MAP.md` | 界面每项 → 引擎 API / 落盘字段 / 存储位置 |
| `jianying_rea2\UI-MENU-ENUMS.md` | 右键菜单 + 参数面板全量枚举 |
| `jianying_rea2\UI-QML.md` | QML 在 VECreator.dll（779 组件清单）|
| `jianying_rea2\RUNTIME-ARCHITECTURE.md` | 进程 / mojo / 命名管道帧通路 |
| `jianying_rea2\MODELS-AND-LOCALIZATION.md` | 191 个模型全账 + 本地化三档 |
| `jianying_rea2\MODEL-ORIGINAL-VS-OPEN.md` | 原生方案 vs 开源替代 |
| `jianying_rea2\MATERIAL-SYSTEM.md` | 素材体系：四平台 / 接口协议 / 资源 ID / 包格式 |
| `jianying_rea2\MATERIAL-LIBRARY.md` | 素材库落地实录（361 包 / 304 MB）|
| `jianying_rea2\MATERIAL-CATALOG.csv` | 985 行素材目录 |
| `jianying_rea2\STATIC-4-ITEMS.md` | JSBridge 协议 / preSign 差集 / QML 结论 / deepagent.db |
| `jianying_rea2\CAPTURE-1220.md` | **12-02 运行时抓取实录** |
| `jianying_rea2\monitor.jsonl` | 372 条监控原始日志 |
| `jianying_rea2\security\SECURITY-MECHANISM.md` | 安全五件套 + 可写开关 |
| `jianying_rea2\security\VMProtect.md` | VMProtect 边界（静态反汇编不可行）|
| `jianying_rea2\security\BINARY-FORMATS.md` | DPAPI 解密 / 台账 schema / draft.extra |

---

## 三、AI 粗剪源码在哪

**明文源码，已归档**：

```
jianying_rea2\skill-source\studioagent\skills\
├─ jianying.studio.roughcut\SKILL.md                23,260 B  智能粗剪总规范（139 行）
│   └─ references\tool-handoff.md                   11,297 B  工具交接契约
├─ jianying.studio.spoken_video_cut\SKILL.md         1,588 B  口播剪辑（薄层）
├─ jianying.studio.spoken_video_packaging\           6,980 B  口播包装
├─ jianying.studio.timeline_prepare\SKILL.md         4,799 B  时间线准备
├─ jianying.studio.editing-guidance\                 7 个文档
│   ├─ references\timeline-operations.md            15,063 B
│   ├─ references\media-processing.md               17,619 B
│   ├─ references\material-recall.md                10,077 B
│   ├─ references\script-and-audio.md                4,682 B
│   └─ references\parameter-defaults.md              4,187 B
└─ _lib\                                            9 个模型绑定 mjs
    ├─ skill-model-survivor-binding.mjs              8,792 B
    ├─ skill-model-kept-speech.mjs                   5,034 B
    ├─ skill-model-partition-binding.mjs             5,900 B
    ├─ skill-model-take-groups.mjs                   3,534 B
    ├─ skill-model-decision-blocks.mjs               3,099 B
    ├─ skill-model-sequence-binding.mjs              3,582 B
    ├─ skill-model-take-group-issues.mjs             3,465 B
    ├─ skill-model-id-binding.mjs                    2,037 B
    └─ processor-script-sdk.mjs                      3,641 B
```

**旧版（11.6）的口播管线**（125 文件 / 13.76 MB，已被新版本替换）：结构记录在 `jianying_rea2\SPEAKER-CUT.md`。

**算法层不在客户端**：`jianying.agent.roughcut` 0.0.87（场景规划 + 候选草稿生成）是 Flair 云端资源。

---

## 四、常见查询对应到文件

| 想查 | 去哪个文件 |
|---|---|
| 时间线吸附怎么实现 | `TIMELINE-ADSORB.md` + `ADSORB-EXPERIMENT.md` |
| 界面某个按钮对应什么 API | `UI-FEATURE-MAP.md` / `UI-MENU-ENUMS.md` |
| 草稿文件格式与字段 | `draft\DRAFT-MODEL.md` + `draft\JSON-MAPPING.md` |
| 草稿加密怎么工作 | `crypto\CRYPTO-MODEL.md` |
| XML 草稿怎么写 | `jianying_rea\draft\XML-SCHEMA.md` |
| CLI 怎么调 | `jianying_rea\cli\CLI-CONTRACT.md` |
| 渲染/导出参数 | `render\RENDER-PIPELINE.md` + `render\EXPORT-PARAMS-REPORT.md` |
| 有哪些本地模型 | `MODELS-AND-LOCALIZATION.md` |
| 素材怎么下载 | `MATERIAL-SYSTEM.md` + `kernel\mat_download.py` |
| 主窗口/时间线有哪些组件 | `UI-SOURCE.md` |
| 安全/反调试有哪些开关 | `security\SECURITY-MECHANISM.md` |
| 11.8 改了什么 | `CAPTURE-1220.md` |

---

## 五、脚本入口（都在 `jianying_rea2\kernel\`）

```powershell
# 运行时抓取
python jianying_rea2\kernel\monitor.py --seconds 1800 --interval 1.5
python jianying_rea2\kernel\monitor_report.py

# 草稿分析
python jianying_rea2\kernel\snap_probe.py          # 帧网格 / 间隙
python jianying_rea2\kernel\snap_targets.py        # 吸附命中率
python jianying_rea2\kernel\measure_snap.py        # 测量副轨吸附偏移

# 引擎调用（父进程门禁垫片）
& jianying_rea\work_cli\host-lyra.cmd draft extract --ref local://<草稿> --scope full

# 素材
python jianying_rea2\kernel\mat_download.py --ids-file ids.txt --type effect --out-dir D:\materials

# QML / 类型表
python jianying_rea2\kernel\qrc_inventory.py
python jianying_rea2\kernel\qml_type_registry.py
```

---

## 六、打包归档

`jianying-rea-package\` 下已有：

```
jianying-rea-full-20261124.zip    84.5 MB / 1492 条目
jianying-rea-docs-20261124.zip    49.2 MB / 1482 条目
jianying-rea-lite-20261124.zip     1.0 MB /  337 条目
extracted\                       解压副本 276.9 MB
MANIFEST.txt                     SHA256 清单
```

> 11-24 之后新增的内容（`CAPTURE-1220.md`、`UI-SOURCE.md`、`skill-source\`、`materials\`）不在这些 zip 里，需要重新打包。