# 剪映逆向工程 · 交付包总索引

> 目标：JianyingPro **11.6.0.14552**（`C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552`）
> 时间跨度：2026-11-23 ~ 2026-11-24（两轮）
> 工具：REA 6.10.1、capstone 5.0.7、Python 3.12、ctypes（PE 解析 / 内存读 / DPAPI / SendInput）
> 本包两个子目录：`jianying_rea\`（第一轮：事实层）· `jianying_rea2\`（第二轮：原理层）

---

## 0. 先看这十条结论

| # | 结论 | 证据档位 | 文档 |
|---|---|---|---|
| 1 | 时间线唯一真坐标是**帧号**，微秒是投影；引擎强制 `round` 到帧（2.53s→76帧、1.2345s→37帧） | 实测 | `TIMELINE-KERNEL.md` §1 §3.2 |
| 2 | **主轨的 in 点被前段末端锁死**，改 in 只吃 duration；后续段 ripple 自动前移；副轨完全自由 | 实测 | `ADSORB-EXPERIMENT.md` |
| 3 | 引擎 API 面**没有**任何 snap/align 参数——吸附是 UI 候选覆盖 + 内核帧量化两级 | 实测 | `TIMELINE-KERNEL.md` §3.0 |
| 4 | 一个草稿目录两套模型：`draft_info.json`（主轨 25 段）vs `Timelines\<id>\draft_content.json`（主轨 1 个链节点） | 实测 | `TIMELINE-KERNEL.md` §2 |
| 5 | `draft.duration` = **全轨最大 end**；`material.id` 插入时现铸；`extra_material_refs` 是**定长槽位** | 实测 | `draft\DRAFT-MODEL.md` |
| 6 | 草稿加密 = **标准 base64 + 流密码，不压缩、无 IV 头**；引擎按前 5 字节有无 `{` 分派明文/密文 | 实测 | `crypto\CRYPTO-MODEL.md` |
| 7 | 界面 QML **全在 `VECreator.dll`**（1451 条 qrc / 779 个 qml），且该 DLL 被 **VMProtect** 保护 | 实测 | `UI-QML.md`、`security\VMProtect.md` |
| 8 | 渲染内核是 **`cccreator.dll`**（不是 VECreator）；调色先把曲线烘成 **1024×1 RGBA8 LUT** | 实测 | `render\RENDER-PIPELINE.md` |
| 9 | 安全体系五件套：`lv_safe_guard.ini`（可写开关）+ `VESafeGuard` + `gp` 系 + `metasecml`（验签）+ `preSign.dat`（99 行白名单） | 实测 | `security\SECURITY-MECHANISM.md` |
| 10 | `preSign.dat` 是**放行式校验**：名单有磁盘无 4 个、磁盘有名单无 213 个 | 实测 | `security\PRESIGN-DIFF.md` |

---

## 1. 目录结构

```
jianying_rea\                    第一轮：事实层（能力/契约/格式）
├─ JIANYING-逆向报告.md          主报告（架构/草稿/加密/集成选路）
├─ draft\                        XML 协议 + 草稿字段映射
│   ├─ XML-SCHEMA.md               744 行，xmldraft/v1 完整规范
│   ├─ JSON-MAPPING.md             XML ↔ draft_info 字段对照
│   ├─ samples\                    4 个可校验样例
│   └─ _tools\validate_xml.py      校验器（0 error）
├─ cli\CLI-CONTRACT.md           lyra-cli / agent-cli 全契约（18 章）
├─ crypto\CRYPTO.md              加密结构解剖与假设反证
├─ rea\                          REA 证据包（evidence-*.json）
├─ work_cli\                     CLI 实测证据（lyra-calls.jsonl、probe*.log、host-lyra.cmd）
└─ tools\                        字符串提取 / keystore 解析 / 草稿统计

jianying_rea2\                   第二轮：原理层（机制/内核/运行期）
├─ README.md                     ★ 总账（九条结论 + 修正上一轮 10 处）
├─ TIMELINE-KERNEL.md            帧坐标 / 双模型 / 主副轨不变量 / 双时间线 / 索引故障根因
├─ TIMELINE-ADSORB.md            吸附类层次（UI→VM→Model→Param→Req）+ 246 参数 + 80 标识符
├─ ADSORB-EXPERIMENT.md          ★ 吸附实机实验（主轨锁死 / ripple / 副轨自由）
├─ UI-FEATURE-MAP.md             界面每项 → 引擎 API / 落盘字段 / 存储位置
├─ UI-MENU-ENUMS.md              右键菜单 + 参数面板全量枚举（混合模式 13 值、蒙版 11 种）
├─ UI-QML.md                     ★ 界面 QML 在 VECreator.dll（779 个组件清单）
├─ RUNTIME-ARCHITECTURE.md       进程树 / 模块 / mojo / 命名管道帧通路
├─ MODELS-AND-LOCALIZATION.md    191 个模型全账 + 时间线 + 本地化三档
├─ MODEL-ORIGINAL-VS-OPEN.md     原生方案 vs 开源替代
├─ STATIC-4-ITEMS.md             JSBridge 协议 / preSign 差集 / QML 结论 / deepagent.db
├─ draft\DRAFT-MODEL.md          63 KB，六节 + 三图 + 19 条不变量
├─ render\                       渲染管线 + 资产格式 + 导出参数
│   ├─ RENDER-PIPELINE.md          42 KB
│   ├─ ASSET-FORMAT.md             26 KB（%SerializedFormat%@ 容器）
│   ├─ EXPORT-PARAMS-REPORT.md     编码器/五种码控/GOP/NVENC/SSIM 回路
│   └─ samples\                    30 个 shader/material/scene 样本
├─ security\                     安全与加壳
│   ├─ SECURITY-MECHANISM.md       五件套 + 检测手段 + 可写开关
│   ├─ BINARY-FORMATS.md           safe_guard DPAPI 解密、台账 schema、draft.extra TLV
│   ├─ VMProtect.md                ★ .vmp0/1/2 + Detours，静态反汇编硬边界
│   ├─ PRESIGN-DIFF.md             白名单差集
│   └─ EXPORT-NAMES.md             各组件真实导出名
├─ crypto\CRYPTO-MODEL.md        不压缩实证 / 容器算式 / 明文分派
├─ qml-extracted\                ★ 从 VECreator 提取的 319 个明文 QML
└─ kernel\                       全部脚本 + _scratch 原始证据
```

---

## 2. 复现入口（常用五条）

```powershell
# ① REA：JS 静态重建（选定源文件，别全量扫）
rea analyze-javascript-application "<canvas_agent>" --source-path runtime/app-server.mjs \
  --detail summary --evidence_output "evidence.json" --json

# ② 时间线：帧网格 / 间隙 / 吸附命中率
python jianying_rea2\kernel\snap_probe.py
python jianying_rea2\kernel\snap_targets.py

# ③ 引擎操作（父进程门禁垫片）
& jianying_rea\work_cli\host-lyra.cmd draft extract --ref local://<草稿> --scope full

# ④ 界面 QML：路径清单 + 批量提取
python jianying_rea2\kernel\qrc_inventory.py
python jianying_rea2\kernel\qml_extract2.py

# ⑤ 安全：DPAPI 解密 + 白名单差集
python jianying_rea2\kernel\safeguard_dpapi.py
python jianying_rea2\security\presign_diff2.py
```

---

## 3. 两轮的关系

- **第一轮**回答"能不能用"：CLI 契约、XML 协议、加密可行性、明文直投、界面功能映射。
- **第二轮**回答"为什么这样"：帧坐标、双模型、主轨链约束、VMProtect 边界、渲染 LUT、安全五件套。
- 第二轮在 `README.md` §4 列了**修正第一轮的 10 处**（AES→流密码、压缩→不压缩、`lvmiddlelayer` 埋点名、VECreator≠渲染内核、素材去重键、duration 语义、槽位表、QML 结论等）。

---

## 4. 已知边界（未完成项）

| 缺口 | 卡点 |
|---|---|
| 副轨吸附的 **像素阈值** | UI 交互层，像素定位不稳 / 注入被 VMProtect 挡；需真人拖 3 次 + `measure_snap.py` |
| `kSegmentAdsorbedDistance` 数值 | 在 `.vmp2` 与 QML 字节码内 |
| 命名管道帧协议 | `videoeditor-runtime` 只在播放时创建，命令行触发不了 |
| `gp.dll` 内部逻辑 | 939 导出里 932 是 CRT，业务 API 全隐藏，需反汇编但被保护 |
| `deepagent.db` 内容 | 4096×39 页加密空模板 |
| JSBridge callType 全表 | 需挂 renderer（无可用的 CDP 端口） |
| AIGC / 数字人 / MotionGraph | 云端，无本地权重 |

---

## 5. 包内两个压缩件

| 包 | 内容 | 用途 |
|---|---|---|
| `jianying-rea-full-<date>.zip` | 全部（含 REA 证据 127 MB、strings dump 51 MB） | 完整归档 |
| `jianying-rea-docs-<date>.zip` | 文档 + 脚本 + 小体积证据（排除 >3 MB 可再生文件） | 传阅/复现 |