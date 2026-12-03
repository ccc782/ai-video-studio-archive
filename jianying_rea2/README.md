# 剪映 11.6.0.14552 —— 原理层全量逆向总账

> 本轮目标：**底层原理**（机制、数据结构、状态机、调用链），不是"能不能用"。
> 采样：2026-11-24，软件运行中；工程 `批量剪辑视频`、`11月24日`
> 上一轮（事实层/命令面）在 `C:\AI Video Studio工程参考\jianying_rea\`，本轮在其上做**机制层**，并**修正了上一轮的 10 处错误**（见 §4）。
> 所有脚本、原始返回、样本、二进制导出都保留，未删一项。

---

## 1. 全系统一张图

```
┌ 进程（实测）──────────────────────────────────────────────────────────────┐
│ JianyingProTray.exe                                                        │
│  └ JianyingPro.exe 39656（壳）                                             │
│     └ JianyingPro.exe 18384 主进程  474 线程 / 12,679 句柄                  │
│         ├ gpu-process            ── GLES → ANGLE → D3D11                   │
│         ├ utility: NetworkService / StorageService                          │
│         ├ service: ExceptionMonitorService / DeepAgentService               │
│         ├ renderer ×2   (CEF 121 网页壳: 商城/模板/Hub)                     │
│         └ vebun.exe        (Bun 运行时，跑 canvas_agent 的 .mjs/skills)     │
│                                                                            │
│ 主进程常驻: VECreator 261MB · libcef 213MB · lens 85MB · videoeditor 69MB    │
│             lynx 21.8MB · Qt6(Quick/Qml/Widgets/Gui/OpenGL) · lyra_cli_client│
└────────────────────────────────────────────────────────────────────────────┘
        │ Qt 自绘主窗口                   │ 命名管道 \\.\pipe\videoeditor-runtime-<pid>
        ▼                                 ▼
┌ 界面层 ─────────────┐        ┌ 网页层（CEF renderer）──────────┐
│ 时间线/轨道 = QML   │        │ 商城/模板/Hub h5 · external video│
│ 参数面板 = QML      │        │ source 直接吃管道里的解码帧       │
└─────────┬───────────┘        └──────────────────────────────────┘
          │ lyra_cli_client.dll（进程内，无门禁）
          ▼
┌ 引擎层 videoeditor.dll（32,996 导出，MSVC 符号可读）───────────────┐
│ 草稿模型: 节点树 + dirty 标记 + stash/restore + patch 差分          │
│ 时间: 帧号为准，AutoAlignDraftFrameTime 强量化                     │
│ 编辑: split / time-range / move / ripple / closeGap                │
│ 撤销: restore_by_diff + escape_history_nodes（不是操作回放）        │
│ 加密: base64 + 流密码，无压缩无头，首字节 '{' 即明文               │
└─────────┬──────────────────────────────────────────────────────────┘
          │ 草稿落盘
          ▼
  draft_info.json（UI 细粒度视图，明文）   ←→  Timelines\<id>\draft_content.json（引擎体，权威）
```

---

## 2. 九条"底裤"结论

### ① 运行时不是 Electron，是四种东西拼的
Qt6（主窗口自绘）+ Chromium/CEF 121（网页壳，`--no-sandbox`）+ mojo 服务（`DeepAgentService` 等）+ Bun（`vebun.exe` 跑 agent 脚本）。视频预览**不走网络**，走 `\\.\pipe\videoeditor-runtime-<主进程PID>` 命名管道直推解码帧给 renderer。
→ `RUNTIME-ARCHITECTURE.md`

### ② 时间线的唯一真坐标是帧号
`round(帧号 × 1e6/fps)` 才是微秒。给引擎 `2.53s`（75.9 帧）它存 `2,533,333µs`（76 帧）；给 `1.2345s` 它存 `1,233,333µs`（37 帧）。**输入被强制改写**。
→ `TIMELINE-KERNEL.md` §1 §3.2

### ③ 吸附是两级，引擎根本不知道"吸附"这回事
引擎 API 面（`move/time-range/split` 全部参数查过）**没有任何 snap/align 参数**。UI 做候选覆盖，内核只做帧量化。数据实证：音频轨 100% 落在画面切点上，字幕只有 37%——候选集按轨道类型分层。
→ `TIMELINE-KERNEL.md` §3.0–3.4

### ④ 同一个草稿目录里躺着两个不同粒度的模型
`draft_info.json`：主轨 25 段；`Timelines\<id>\draft_content.json`：主轨 **1 个链节点 64.033s**。切一刀后变 2 个节点。主轨是"无隙链"（25 段间隙全 0），副轨是自由层。
→ `TIMELINE-KERNEL.md` §2

### ⑤ 三个最容易踩的存储机制
- `draft.duration` = **全轨最大 end**，不是主轨求和（删主轨末段 5.7s，总时长只掉 33ms）
- `material.id` 是**插入时现铸**，不是按源文件去重（294 条 videos 只服务 2 个源文件）
- `extra_material_refs` 是**定长位置槽位**（video 6 槽），往末尾 append 等于往 `placeholder_infos` 槽里塞脏数据
→ `draft\DRAFT-MODEL.md`

### ⑥ 渲染内核是 cccreator，不是 VECreator
`cccreator.dll` 里内嵌 1,130 条 `C:\79014\CCCreator\` 源路径 = 完整模块清单；`VECreator.dll` 是**特效资源平台客户端**。9 种资产（scene/material/mesh/rt/xshader/frag/vert/lua…）全是同一个 `%SerializedFormat%@` 容器，载荷是"字段名哈希 → 带类型变体"表，939/939 文件铺满。
→ `render\RENDER-PIPELINE.md`、`render\ASSET-FORMAT.md`

### ⑦ 调色不是查表，是先把曲线烘成 LUT
`curveLut.frag` 在 fragment 里跑 20 次二分反解三次贝塞尔，烘成 **1024×1 RGBA8**（`LUTR.rt` 实测 width=1024 height=1），用 `a+b/255+c/255²+符号位` 在 8bit 上模拟高精度；第二个 pass 采样 `vec2(src,0.5)`。
滑杆→uniform 的三段链也全可见：`ImageBusinessSlider.json`（值域/绑定）→ `.lua`（两段折线 remap，折点 0.65）→ 材质 `light∈[-1,1]` → `u_brightnessParam` → `1-pow(1-x,p)`。

### ⑧ 加密：base64 + 流密码，不压缩，无 IV 头，明文直接放行
- **不压缩**：`.backup` 里 10:37:47 明文 1,638,099 B → 10:37:51 密文 raw 1,641,493 B，比值 **1.0021**（若 zlib 会是 6–12 倍差）
- 容器：标准 base64，`file = 4·ceil(raw/3)`，115 个密文文件全吻合；`raw % 16` 散布 10 个取值 → 无填充、无定长头
- 8 个样本 × 32 字节无可疑恒定位置 → **无 IV 存储，IV 由明文派生**（推断）
- `lvmiddlelayer_*_code` 是**性能埋点名**，30 字符表是 `buf[i]=T[buf[i]%30]` 的有损短码映射（与本密文无关，已证伪）
- **允许明文的机关**：`0x137f380` 前 5 字节 `memchr('{')` → 首字节像 JSON 就走直读，否则解密；`0x137df90` 取反当"是否密文"标志
→ `crypto\CRYPTO-MODEL.md`

### ⑨ 界面开关的存储是三种粒度
| 开关 | 存哪 | 粒度 |
|---|---|---|
| 主轨磁吸 | `draft_info.json → config.maintrack_adsorb` | 草稿级 |
| 联动 / 预览轴 / 音频预览 | `Config\ToolbarCfg → linkageEnable / previewEnable / audioPreviewTimelineEnable` | 全局 |
| 轨道高度 | `draft_biz_config.json → track_settings.<trackId>.height` | 草稿级 |
| 自动吸附 / 全局预览缩放 | **无持久键**，UI 内存态 | 会话级 |
→ `UI-FEATURE-MAP.md` §4

---

## 3. 文档导航

| 文档 | 内容 | 规模 |
|---|---|---|
| `RUNTIME-ARCHITECTURE.md` | 进程树、模块表、mojo 服务、命名管道帧通路、三条外部接口面 | 10 KB |
| `TIMELINE-KERNEL.md` | 三层坐标系、双模型、主副轨不变量、吸附两级、落点索引、撤销机制、播放头、多时间线、索引故障根因 | 22 KB |
| `UI-FEATURE-MAP.md` | **界面上每个按钮 → 引擎 API / 落盘字段 / 存储位置**（时间线工具栏 33 项、素材面板 21 类、右侧参数 38 项、开关台账 16 项）| 20 KB |
| `UI-MENU-ENUMS.md` | **右键菜单 70 项 + 参数面板全量枚举**：混合模式 13 值、蒙版 11 种、描边 4 类映射、四角变形、AI 特性 key 全表、抠像三类、美颜原子项 | 12 KB |
| `MODELS-AND-LOCALIZATION.md` | **191 个本地模型全账 + 时间线 + 纯本地化三档转换方案**（ONNX 直跑 / byteNN 三条路 / 必须云） | 14 KB |
| `MODEL-ORIGINAL-VS-OPEN.md` | **原生方案对照**：每项能力剪映用什么模型（格式/大小/后端/架构证据），开源替代放备选列（AIGC 除外） | 10 KB |
| `security\SECURITY-MECHANISM.md` | **安全/反调试/完整性五件套**：VESafeGuard 策略、gp 系反作弊（API 全隐藏）、metasecml 签名、preSign 99 行白名单、lv_safe_guard.ini 可写开关 | 8 KB |
| `security\BINARY-FORMATS.md` | 二进制容器攻坚：**safe_guard.dat DPAPI 已解出策略 JSON**、agent 台账 7 表 schema、draft.extra TLV、ptl/VEFileVerify 排除 | 7 KB |
| `STATIC-4-ITEMS.md` | **JSBridge 协议完整规格**、preSign 放行式校验、QML 不存在结论、deepagent.db 加密容器 | 6 KB |
| `UI-QML.md` | **界面 QML 在 VECreator.dll 里**：1451 条 qrc 路径、779 个 qml、时间线组件全清单（含 `MainTimeLineTrackAudioAdsorb.qml`）、已提取 319 个明文 QML | 9 KB |
| `TIMELINE-ADSORB.md` | **吸附机制类层次**（UI→VM→Model→Param→Req）+ 246 个时间线参数常量 + 80 个 Adsorb 标识符 + 工具栏动作 key | 7 KB |
| `security\VMProtect.md` | **VECreator 被 VMProtect 虚拟化**（.vmp0/1/2 共 19MB）+ Detours；静态反汇编无效的硬边界；内存可读实测 + 实现级日志串 | 7 KB |
| `ADSORB-EXPERIMENT.md` | **吸附实机实验**：主轨 in 点被锁死（改 in 只改 duration）、后续段 ripple 自动前移、副轨完全自由、move 必须带 --track | 6 KB |
| `MATERIAL-SYSTEM.md` | **素材体系全图**：四平台/类型/版权分层、接口协议（分页+签名URL+md5）、资源ID体系、素材包三层格式、本地 625 包库存 | 10 KB |
| `MATERIAL-INVENTORY.csv` | 本地 625 个素材包全量清单（resource_id/文件数/大小/名称/类型）| — |
| `MATERIAL-LIBRARY.md` | **素材库落地实录**：361 包 / 19,010 文件 / 305 MB 已落地；下载器用法；包结构完整清单 | 6 KB |
| `SPEAKER-CUT.md` | **智能剪口播全链路**：面板 QML 路径、技能包结构、10 个 LLM 任务、cleanup.mjs 九阶段管线、三个核心 prompt 规则、完整数据流 | 9 KB |
| `UI-SOURCE.md` | **主窗口 + 时间线组件树**（11.8 实测）：1767 个 QML 类型、136 个时间线类、QML 源码可得性边界 | 8 KB |
| `CAPTURE-1220.md` | **运行时抓取实录**（12-02 实机 14 分钟）：操作时间线、产物清单、11.8 四条新发现、操作指纹表 | 7 KB |
| `render\RENDER-PIPELINE.md` | 解码→纹理→着色器→合成→编码全链、cccreator 模块清单、GLES/ANGLE/D3D11、FFmpeg configure 实测 | 42 KB |
| `render\ASSET-FORMAT.md` | `%SerializedFormat%@` 容器规范、9 种资产字段表、YAML↔二进制对照 | 26 KB |
| `crypto\CRYPTO-MODEL.md` | 不压缩实证、容器算式、IV 派生推断、明文分派机关、`lvmiddlelayer` 证伪 | 见目录 |
| `draft\DRAFT-MODEL.md` | 六节 + 三张 mermaid 图 + 19 条不变量；引用模型/时间模型/槽位/状态机/三视图对照 | 见目录 |

---

## 4. 上一轮被本轮修正/证伪的 10 处（这是本轮最硬的部分）

| # | 上一轮说法 | 本轮实测 | 证据 |
|---|---|---|---|
| 1 | 草稿加密是 AES 类分组密码 | **流密码**：长度 1:1、`raw%16` 散布、无块重复、无 keystream 复用 | `raw%16` 10 个取值 / 115 文件吻合 |
| 2 | 加密前可能先压缩（"压缩比 ~0.44"推测） | **不压缩**，比值 1.0021 | 明文 load.bak vs 密文 save.bak raw 长度 |
| 3 | `lvmiddlelayer_encrypt_code` 是中间层编码 | **性能埋点名**（四名同块，全程拼日志） | `videoeditor.dll 0x137ecf0` |
| 4 | `视频切片` 密文首字节 `01 b7 1a 6d` | **`8b 7d 03 0f`**；`01 b7…` 是把 base64 串 `Abc…` 当字节解出的错觉 | 8 样本 head32 对照 |
| 5 | `MTJ4` / `NCk6N` 是密钥线索 | 256 B 随机块里的**可打印碰撞**（160 个不同值，非置换） | 区块统计 |
| 6 | `SetEncryptCallback` 与草稿加密有关 | 是 **TTNet 下载器**回调；`pc_kms_decryption_failed`/`get_public_key` 也只在 VECreator/agent addon 的 URL 表里，`videoeditor.dll` 0 命中 | 导出/字符串交叉 |
| 7 | 素材表按"源文件"去重 | 按 **`material.id`**，插入时现铸；294 条 videos 只服务 2 个源文件 | `DRAFT-MODEL` §引用模型 |
| 8 | `draft.duration` ≈ 主轨累计 | **全轨最大 end**；删主轨末段 5.7s 总时长只掉 33ms | `gc_plan.py` 实测 |
| 9 | `extra_material_refs` 是引用集合 | **定长位置槽位表**（video 6 槽、audio 4 槽、text 1 槽） | 引擎体逐槽还原 |
| 10 | `VECreator.dll` 是渲染内核；354 个 `.qml` 全是 Qt 第三方库 | 渲染内核是 **`cccreator.dll`**；VECreator 是特效资源平台客户端；**轨道 UI 确实是 QML 渲染路径**（`enableQtTrackQmlCallBack`） | 内嵌源路径 1,130 条 / 全局 ini 键 |

顺带一条：`draft_meta_info.json` 上一轮样本全是密文，本轮实测**已是明文 JSON**（6,793 B）——同一版本两种形态并存，与 ⑧ 的分派机制一致。

---

## 5. 复现入口（全部可直接跑）

```powershell
$app='C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552'
$shim='C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd'

# 时间线：帧网格 / 间隙 / 吸附命中率
python jianying_rea2\kernel\snap_probe.py
python jianying_rea2\kernel\snap_targets.py
python jianying_rea2\kernel\view_contrast.py
python jianying_rea2\kernel\timeline_map.py

# 内核符号：聚类 / 类方法 / 关键词
python jianying_rea2\kernel\grep_sym.py
python jianying_rea2\kernel\class_methods.py

# 界面开关台账
python jianying_rea2\kernel\dump_keys.py
python jianying_rea2\kernel\dump_ini.py
python jianying_rea2\kernel\draft_keys.py
python jianying_rea2\kernel\sidecars.py

# 引擎侧（父进程门禁垫片 + 只在副本上写）
& $shim draft --help
foreach($s in 'video','audio','text','segment','timeline','keyframe','algo','effect','adjust','filter','subtitle','lyrics','text-template','template','compound-clip','deform','history','project','blueprint','config','cover','sticker'){ & $shim draft $s --help }
& $shim draft extract --ref local://snaptest --scope full

# 渲染资产
python jianying_rea2\render\_tools\classify_assets.py
python jianying_rea2\render\_tools\parse_serial.py

# 加密结构
python jianying_rea2\crypto\_tools\01_cipher_structure.py
python jianying_rea2\crypto\_tools\02_length_model.py
```

原始返回与证据：
- `kernel\_scratch\lyra-help\`（24 份 help 原文）
- `kernel\_scratch\settings-keys.txt`（全部 ini 键名）
- `kernel\_scratch\extract-*.json`、`split*.json`、`orig-full.json`
- `render\_tools\out\`（51 MB 的导入/导出/字符串 dump）
- `crypto\_out\`（结构报告 + `videoeditor.dll` 反汇编片段）

---

## 5.5 已动手记录（2026-11-24 16:3x）

- 静态分析安全五件套，产出 `security\SECURITY-MECHANISM.md`
- 管道探测：`videoeditor-runtime-<pid>` **当前不存在**（只在播放/打开草稿时创建）；发现另有 `jianying_data_sync_server__<port>` 业务管道
- `lv_safe_guard.ini` mtime = **2026-10-14 21:18:32**（安装当天，40 天未被服务端覆盖）→ 本地改动大概率持久

## 6. 还没证到的（诚实边界）

| 项 | 状态 |
|---|---|
| 吸附阈值（多少像素内吸附）、候选优先级权重 | 在未导出的 Qt 层，静态符号到不了；需动态调试 |
| 主轨磁吸/联动的**算法**（不是开关） | 同上 |
| 草稿流密码的具体算法与 key 派生 | 未拿到（IV 由明文派生=推断）；**不需要**——引擎按 `{` 分派，明文直接可用 |
| mojo 服务接口定义（`.mojom` 已编译进二进制） | 未提取 |
| 命名管道的帧协议（帧头/像素格式/时间戳） | 未逆向 |
| `draft.extra` 二进制（13 KB） | 未解析 |
| GUI 是否接受外部生成的明文草稿 | 引擎层已通，界面层未点开验证 |
| 草稿双视图（draft_info ↔ draft_content）同步时机 | 只观察到"引擎写 draft_content 时不动 draft_info" |