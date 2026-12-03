# 剪映专业版 11.6.0.14552 —— REA 逆向报告

> 工具：REA 6.10.1（`rea`，全局已装；Node 24.22.3 便携版 `_node24/`）
> 目标：`C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552`
> 用户数据：`C:\Users\xinwang\AppData\Local\JianyingPro\User Data`
> 分析时间：2026-11-23
> 证据包：`jianying_rea\rea\`（`evidence-canvas-agent.json`、`pe-imports-*.json`、`native-exports-*.json`）

---

## 0. 一句话结论

剪映 11.6 的草稿有**三层**，从外到内是：

| 层 | 形态 | 外部能否直接用 |
|---|---|---|
| **① 明文 XML 草稿** | `current_draft.xml` / `target_draft.xml` + Selection Expression，由 `DraftEditing` 应用 | 能，协议 `xmldraft/v1`，schema 完整随包发布 |
| **② 命令行引擎** | `jianying-agent-cli draft apply-patch` → `lyra-cli draft edit/extract`（真引擎，带父进程门禁） | **能，已实测写通**（改文案 → 落盘 → 回读） |
| **③ 落盘二进制** | `Timelines\<timelineId>\draft_content.json`（**权威**）+ 根目录同名旧副本 | **实测：引擎接受明文 JSON 并原样写回明文**；它自己写的那份才是 `Abc…` 密文 |

**给你的 AI 工作站选路：① 当"要改成什么样"的描述层，② 当执行手；追加一条最省的路——直接投喂明文 JSON（§3.5），剪映引擎认。别一上来硬啃 ③ 的 AES。**

佐证 1（加密不是门槛）：把明文 JSON 塞进 `Timelines\<id>\draft_content.json`，`lyra-cli` 读得出、改得回，**写回还是明文**。
佐证 2（写链路闭合）：`apply-patch` 实测——文本段 `新文案XYZ` → `补丁后XYZ`，`apply` 后 `extract` 立即读到。

---

## 1. 产物事实

### 1.1 安装结构

```
Apps\11.6.0.14552\
  JianyingPro.exe            438 KB   ← 引导器，只导入 Qt6Core
  Qt6Quick/Qml/Widgets …               ← UI 壳（Qt 6.5 系）
  cef\libcef.dll             217 MB   ← 内嵌 Chromium（h5 面板）
  lynx.dll                    22.7 MB ← 字节 Lynx 引擎（模板页/商城页）+ lynx_core.js
  quickjs_cache\              …        ← QuickJS 脚本缓存
  videoeditor.dll             72.5 MB ← 剪辑内核（草稿/加密/合成）
  VECreator.dll              272 MB   ← 渲染/导出内核
  cccreator.dll              158 MB
  lens.dll                    88 MB
  agent_runtime_addon.node     8.2 MB ← Node 原生扩展（agent 运行时桥）
  videoeditor_addon.node       3.9 MB ← Node 原生扩展（编辑器桥）
  lyra-cli.exe                13.5 MB ← **草稿真引擎**（读/解密/改/回写 draft_content.json）
  jianying-agent-cli.exe     120 KB   ← 草稿编辑 CLI（薄壳，只链 Qt6Core，转发给 lyra-cli）
  Resources\
    canvas_agent\                     ← Agent 前端 + 运行时 + 技能（本报告主战场）
    agent_runtime_env\                ← Agent 沙箱（canvas-draft.exe / jq / rg / fd / hubcli）
    lynx_config\                      ← videofusion:// 页面路由表
    lumi_js_resources\                ← LV 特效 JS 插件
    DefaultAdjustBundle\ models\ …    ← 调色/模型资源
```

### 1.2 关键版本事实

| 项 | 值 |
|---|---|
| 客户端版本 | `11.6.0.14552`（`Apps\Configure.ini: last_version`） |
| agent 前端 | `canvas_agent 1.0.0`，`build_ts=20261008-161643`，`git_hash=30ca035f…` |
| 前端构建目标 | `platforms: ["darwin-arm64"]`（macOS 构建产物直接随 Windows 包发布，实测） |
| 草稿协议版本 | `xmldraft/v1`，schema `status=complete`，`diagnostics=0` |
| 草稿文件版本 | `draft_info.json` 内 `new_version: "110.0.0"`、`version: 360000` |
| 编辑代理提示词 | `jianying.hub.editing_agent_identity_prompt_text_v3`（`prompts\editing-agent-fornax-sp.md`） |

### 1.3 REA 原生层证据（`inspect-pe-imports` / `inspect-native-exports`）

| 二进制 | 链入的关键依赖 | 结论 |
|---|---|---|
| `jianying-agent-cli.exe` | 仅 `Qt6Core` + CRT | 纯壳：只做 JSON schema 校验，真活转发给 `lyra-cli.exe`（实测） |
| `videoeditor_addon.node` | `videoeditor.dll`、`clipflow_sdk.dll`、`lyra_cli_client.dll`、`VEConfig.dll` | 编辑器桥 = 内核对 Node 的绑定 |
| `agent_runtime_addon.node` | `videoeditor.dll`、`vm_sdk.dll`、`mmkv.dll`、`Settings.dll`、`sscronet.dll`、`uploader.dll`、`clipflow_sdk.dll` | agent 运行时 = 内核 + 字节基础库 |
| `canvas-draft.exe` | 独立自足（108 MB） | 离线"画布草稿"工具：`inspect` / `downgrade`，**不碰** `draft_content.json` |

`agent_runtime_addon.node` 导出面：`napi_register_module_v1` 一套标准 NAPI + **`SetEncryptCallback`**（加密回调注册，见 §5）。

### 1.4 REA 静态重建结果（`canvas_agent`）

```text
输入        Resources\canvas_agent（目录，root sha256 a981c292…5e7d6）
选中源码    8 个（runtime 4 + speaker_cut 2 + canvas-cli 2），实际解析 7，跳过 1
未选中      485（webpack 分包 + node_modules）
读取字节    10,313,444      AST 节点 230,355      findings 553      解析失败 0
证据包      jianying_rea\rea\evidence-canvas-agent.json（133,104,666 B）
evidence_id ev_378f20645af1fe10b7537e9a97ed3064e355586fd0fd473bf767341eecdd1c11
```

| 图谱族 | 保留关系 | unknown |
|---|---|---|
| data-flow | 25,730 | 18,928 |
| call-flow | 21,181 | 3,426 |
| closure | 10,599 | 415 |
| object-flow | 2,930 | 17,615 |
| promise-ownership | 60 | 456 |
| boundary | 14 | 420 |
| event / request / timer / resource-lifecycle / configuration / child-process | 9 / 5 / 0 / 0 / 0 / 0 | 各 415–416 |

**Electron 边界全 0**（`browser_windows=0`、`ipc.operations=0`、`context_bridge_apis=0`）——`canvas_agent` 是**纯 web 包**，不是 Electron 应用。剪映的进程边界不在这里，在 `videoeditor.dll` / `.node` 扩展（§1.3）。

**REA 自报的硬限制**（原文摘）：
- 第一次（8 文件）：`runtime/app-server.mjs: Owned JavaScript worker exhausted its 1024 MiB V8 old-space heap … during static` → 9.2 MB 单文件超出默认堆，语义图 `partial`。
- 第二次（单跑 app-server.mjs，`--max-heap-mb 6144`）：堆够了，改撞别名上限 ——
  `JavaScript member-mutation analysis scheduled more than 524288 alias states for one source`，
  结果 `parsed_javascript_files=1`、`visited_ast_nodes=0`、12 个语义族保留关系全 0。
  → **REA 静态语义对 9.2 MB 单行 minified bundle 走不通**，这条文件只能用定点 grep + 随包 schema 文档取证（本报告 §4 走的就是这条路）。
- `semantic nodes per file` / `semantic unknowns per file` 双双触顶 20,000；`Alias selection expansion` 触顶 512。
- `graph.coverage.status is partial`；两次运行分别残留 `43,751` / `5,064` 条 semantic unknown 在父证据里。

> 这就是 REA 的正确用法：**它不负责"多挖"，负责把"确定/推断/未知"分开**，并且把"哪条路走不通"也变成一条有证据的结论。上面每条都能回到证据包的 record。

---

## 2. 架构分层

```
┌ 壳  Qt6 Quick/Qml  ── CEF (h5 面板) ── Lynx (videofusion:// 页面)
│
├ Agent 层  canvas_agent\runtime\
│   app-server.mjs            9.2 MB   agent 服务端（工具编排 + 草稿工作区 + 持久化）
│   hub-agent-tool-worker.mjs  882 KB  工具 worker
│   videoeditor-service.mjs    129 KB  编辑器服务（播放器/画面）
│   agent-runtime-addon-preload.mjs 78 KB  原生扩展预载
│   skills\  231 个文件（XML 编排、字幕切分、包装、lark 文档、canvas 画布…）
│   prompts\ 4 个系统提示词（editing / director / script）
│
├ 沙箱  agent_runtime_env\     canvas-draft.exe / jq / rg / fd / hubcli / lark-cli / lyra
│
└ 内核  videoeditor.dll(72MB) / VECreator(272MB) / cccreator(158MB) / lens(88MB)
        草稿读写、加密、合成、导出
```

证据：`Resources\canvas_agent\` 目录清单；`app-server.mjs` 内 `DraftEditing` 出现 **236** 次、`current_draft.xml` **26** 次、`target_draft.xml` **14** 次、`draft.apply()` **39** 次。

---

## 3. 草稿数据层（全部实测）

### 3.1 磁盘布局

```
User Data\Projects\com.lveditor.draft\
  root_meta_info.json                 ← 明文索引：所有草稿的路径/时间/封面/draft_id
  <草稿名>\
    draft_content.json                ← 密文/旧副本（**不是**权威，见 3.2）
    Timelines\<timelineId>\
      draft_content.json              ← **权威草稿本体**（lyra 实际读写这一份）
      attachment_editing.json  attachment_pc_common.json  common_attachment\…
    draft_meta_info.json              ← 密文（纯 base64 无 Abc 头），封面/时间等元信息
    draft_info.json                   ← **明文**全量草稿 JSON（工作副本，见 3.3）
    template-2.tmp                    ← 与 draft_content.json 同尺寸的临时写入
    draft_content.json.bak            ← 每次保存前的上一版
    <ts>_<hash>.save.bak / .load.bak / .close.bak   ← 保存/加载/关闭三态备份
    draft_cover.jpg  draft_settings  key_value.json  timeline_layout.json
    attachment_editing.json  attachment_pc_common.json  draft_biz_config.json  draft.extra
    agent_adoption_ledger.db  deepagent.db          ← agent 采纳账本/深度 agent 库
    subdraft\<subId>\draft_content.json             ← **明文**子草稿（见 3.4）
```

### 3.2 权威文件是 `Timelines\<id>\draft_content.json`（实测）

判别实验：把副本的**根** `draft_content.json` 删掉，`lyra-cli draft extract` 照样成功且内容不变 → 引擎根本不读根目录那份。
同一份草稿两份文件的头部实测：

| 草稿 | 根 `draft_content.json` | `Timelines\<id>\draft_content.json` |
|---|---|---|
| 11月23日 | 16,928 `iCC5SKu7…` | 16,928 `iCC5SKu7…`（同内容） |
| 视频切片 | 2,399,304 `AbcabdtD…` | 2,399,304 `AbcabdtD…`（同内容） |
| cli_probe_a（被 lyra 改过） | 16,928 `iCC5SKu7…`（**旧**） | 18,156 `ch82Z72b…`（**新**） |

→ 写操作只更新 `Timelines\` 那份；根目录那份是兼容用的旧镜像。**任何外部读写都该对准 `Timelines\`。**

### 3.3 密文的两种头部形态（实测）

| 草稿 | `draft_content.json` 大小 | 头部 ASCII |
|---|---|---|
| 视频切片 | 2,399,304 | `AbcabdtDiaJXkJEDsYJSfA90…` |
| 1.飘柔直接宣告倒闭_八卦线 | 130,192 | `Abc` 系（base64 体） |
| 11月23日 | 16,928 | `iCC5SKu7…`（**无 Abc 头**） |
| 11月21日 | 1,136 | `BAA4ckgH…`（无 Abc 头） |

`Abc` 不是魔数，只是标准 base64 的开头三个字符（`crypto\CRYPTO.md` 实测坐实）：解码后是**长度保持的流式密文**（mod 16 ≠ 0，无块重复），头部长度不固定。所以"有没有 Abc 头"取决于正文首字节和编码，不是两种算法。

### 3.4 `draft_info.json` 是明文全量草稿

`视频切片\draft_info.json` 4,064,348 B，直接可读。实测统计（脚本 `tools\_draftstat.py`）：

| 项 | 值 |
|---|---|
| 顶层键 | 29 |
| `canvas_config` | `1920×1080`，`ratio: original` |
| `fps` | 30 |
| `duration` | `894,633,323 µs` = 894.63 s |
| `version` / `new_version` | `360000` / `110.0.0` |
| `id` | `AFC9E2C5-EC83-4C61-80F3-14ADDDFB3BAD`（与 `timeline_layout.json:activeTimeline` 一致） |
| `materials` 表 | 45 张 |
| 轨道 | `video` 433 段 + `text` 615 段 = **1,048 段** |
| 素材 | `videos` 表 1 条长视频被切成 433 段；`texts`/`material_animations` 各 615 条 |

→ 一条素材切 433 刀 + 615 条字幕，是典型的"口播切片"草稿形态，也说明**轨道的 segments 与 materials 表是 1:1 引用关系**（详见 `draft\JSON-MAPPING.md`）。

### 3.5 明文草稿能直接被引擎读、写回明文（**本轮最关键实测**）

三步实验（全部在副本上，产物已清理）：

| 步 | 动作 | 结果 |
|---|---|---|
| 1 | 复制 `cli_probe_a` → `plain_probe_tp`，把 `Timelines\<id>\draft_content.json` 换成**明文 JSON**（取自 `视频切片\subdraft\D15F83FA…`，171,906 B） | `lyra-cli draft extract --ref local://plain_probe_tp` **成功**，返回的是**新文件的内容**（draft id `76060343…`、1 条 21,633 ms 视频段），不是旧内容 |
| 2 | 在同一个明文草稿上 `lyra-cli draft text add --content "明文写入测试" --track 0 --start 0s --duration 2s` | `err_code:0`，返回新 segment id |
| 3 | 检查写回后的文件 | 头仍是 `{"canvas_config"`，**仍是明文 JSON**（49,935 B，16 个顶层键，2 条轨道） |

结论（实测）：

1. **`Timelines\<id>\draft_content.json` 可以是明文 JSON**，引擎照读不误。
2. **引擎在明文草稿上写回时也写明文**，不会强制升格成密文。
3. 顺带发现：引擎会把草稿**规范化重写**（171,906 B / 36 键 → 49,935 B / 16 键），也就是它只保留自己认识的字段——**外部生成时字段名必须严格按 `JSON-MAPPING.md`，多余字段会被静默丢弃**。
4. `subdraft\<subId>\draft_content.json` 本身就是明文（实测 `{"canvas_config"`、36 键、`json.loads` 通过），说明"子草稿不加密"是产品行为，不是残留。

→ **所以不需要破 AES 也能生成草稿**：写一份明文 draft JSON 到 `Timelines\<id>\`，再让引擎/剪映打开即可。密文只在"脱离引擎、纯静态改文件"时才成为障碍。

> 未验证的一步：**剪映 GUI 是否直接接受这样一份明文草稿并正常打开**（本轮只在引擎层验证；GUI 需要人肉点开一次确认）。

补充实测（登记面）：`root_meta_info.json` 是**明文索引**，结构 `{all_draft_store:[…], draft_ids:[…], root_path}`，每条含 `draft_id` / `draft_fold_path` / `draft_cover` 等。
我新建的 `plain_probe_tp` 目录**被 lyra 自动登记进了索引**（没有手工写），说明"目录即草稿、`local://<目录名>` 即 ref"成立；收尾时已把这条探针条目从索引里清掉（备份 `root_meta_info.json.bak-cleanup-20261123202702`）。

---

## 4. 草稿编辑接口层（可以直接用的写入口）

官方给 agent 的写入口只有一个：**`DraftEditing`**，参数是 `selection_expression` —— 一段 jQuery 风格的 Selection 程序，作用在草稿 XML 上。

```js
draft.select("multi").appendXml('<text id="title"><time start="0" duration="3000"/><content><sub text="标题文案"/></content></text>');
draft.apply();
```

配套事实（实测/文档）：

| 项 | 内容 | 来源 |
|---|---|---|
| 协议 | `xmldraft/v1`，根 `<draft width height fps loudness_normalize version>` | `skills\jianying.hub.studio_lyra_xml_timeline_builder_v2\SKILL.md` |
| 容器 | `main`（主轨，只能放 video/image）、`multi`（多轨，text/subtitle/sticker/audio/…） | 同上 |
| 时间单位 | XML **毫秒**；JSON **微秒**；换算 ×1000 | `draft\JSON-MAPPING.md` |
| 音量 | XML `0-100`；JSON `0.0-1.0` | 同上 |
| 两条语句分隔 | 英文 `;`，最后一条必须 `draft.apply();` | `prompts\editing-agent-fornax-sp.md` |
| 工作区 | `current_draft.xml`（已落地）/ `target_draft.xml`（暂存） | `app-server.mjs` |
| 单次上限 | 影响 ≤3 个片段可一次提交；>3 或 selectAll 需拆两步 | `SKILL.md` L41 |
| 明确不支持 | 关键帧、人声分离、人声美化 | `references\no-support.md` |

完整节点树/属性表/互斥矩阵/报错修正表见 `jianying_rea\draft\XML-SCHEMA.md`（744 行），XML↔JSON 字段映射见 `jianying_rea\draft\JSON-MAPPING.md`。

### 4.1 CLI 面的真实形态（实测，全文见 `cli\CLI-CONTRACT.md`）

`jianying-agent-cli draft <…>` **只是校验转发壳**，五个子命令里三个是桩：

| 子命令 | 真伪 | 干什么 |
|---|---|---|
| `query-content` | **桩** | 只回显 `inputKeys`，不读草稿 |
| `fetch-feishu-doc` | **桩** | 恒返回 `not_configured` |
| `plan-patch` | **桩** | 吐固定 `draft_patch` 骨架，把你给的 `operations`/`lyraCommands` 丢掉 |
| `validate-patch` | 可用 | 只做 JSON schema 校验（`type=draft_patch`、`operations[]` 白名单、`lyraCommands[]` flag 白名单） |
| `apply-patch` | **可用（唯一写入口）** | 把 `lyraCommands[]` 逐条拼成 `<lyra-cli> draft <sub> --ref <ref> <args>` 顺序执行 |

三条硬事实：

1. **真引擎是 `lyra-cli.exe`**（`version dev-93a7aaa1`），它才是读草稿、解密 `Abc` 头、改草稿、再写回去的那一层。
2. **`lyra-cli` 有父进程门禁**：父进程镜像名不是 `JianyingPro.exe` 就一律 `err_code:-100015 unauthorized host process`（连 `--version` 都拒）。校验在参数解析之前，不过签名不过 InstallDir。
   绕过方式（本次全程使用）：把 `cmd.exe` 复制成 `JianyingPro.exe`，由它 `/c` 起 lyra（`work_cli\host-lyra.cmd`）。
3. **`apply-patch` 是伪事务**：顺序执行、遇错即停、**不回滚**。实测「第 1 条成功 + 第 2 条失败」→ `applied:false` 但**第 1 条留在草稿里**。

### 4.2 实测跑通的写入闭环

```
lyra-cli draft project duplicate --ref local://11月23日 --to local://cli_probe_a
lyra-cli draft text add --ref local://cli_probe_a --content "原始文案ABC" --track 0 --start 0s --duration 3s
jianying-agent-cli draft apply-patch --input patch.json --project-id cli_probe_a
  └─ 内含 {"subcommand":"edit","args":["--update","text=1;content=补丁后XYZ","--target","seg_id=B46…"]}
lyra-cli draft extract --ref local://cli_probe_a --scope attribute     ← 复核
```

复核结果：`attributes.content.text` 由 `新文案XYZ` → `补丁后XYZ`，`apply` 后立即 `extract` 可见。
**这条链路对 `draft_content.json` 的写入是闭合的，加密/解密由 lyra 内部完成。**

### 4.3 legacy DSL（唯一能经 agent-cli 落地的语法）

```
--add/--update/--remove/--move <expr>   表达式 k=v;k=v，多值用 ,
--target <selector>                     seg_id= / seg_type= / track_index= / seg_index= / tw=[10s,20s]
--op <split|duplicate|freeze_frame|extract_frames|extract_music|group|ungroup> --params <expr>
```

实测两条硬规则：`--target` **必须写在对应 action 之后**（否则 `reason=target_before_action`）；改文案用 `--update "text=1;content=<新文案>"`（`text=1` 选文本 handler）。
`draft edit` 在官方帮助里被标为 **FROZEN LEGACY**，新命令面是 typed 的 `draft text|segment|timeline|…`（**不能**经 agent-cli 转发，只能直连 lyra）。

---

## 5. 加密层（定位到模块，key 未破）

### 5.1 已定位的事实

`videoeditor.dll` 内加密模块（偏移为文件偏移，实测 hexdump）：

| 偏移 | 内容 |
|---|---|
| `0x031e67b0` | `jianying_draft_encrypt_v2`（方案标识） |
| `0x031e67d0`–`0x031e68cf` | 一段 256 B 高熵数据，夹着可打印片段 `MTJ4`、`NCk6N` |
| `0x031e77d8` | `SHA-1` |
| `0x031e7d80` | `decrypt error encryptStr = {:.{}}, content_length = {}, read_content_length = {}, decryptStr = {} header_length = {}` |
| `0x031e7e00` | `C:\32139\videoeditor\lyra\trash_src\encrypt\encrypt_utils_2.cpp` |
| `0x031e7f10` | `0123456789abcdefghijABCDEFGHIJ`（30 字符表；**与密文编码无关**——标准 base64 已能完整解出，见 5.2） |
| `0x031e8180` | `encrypt` / `lvmiddlelayer_encrypt_code` / `lvmiddlelayer_decrypt_code` / `lvmiddlelayer_encrypt_cost` |
| `0x031e8208` | `encrypt_utils decryptFileStream paramJson empty` |
| `0x031e8238` | `decryptFileStream` |
| `0x031e8250` | `...\encrypt\encrypt_utils_impl.cpp` |
| 同区 | Crypto++ 特征串：`SecBlock: buffer overflow`、`BufferedTransformation: this object can't be reinitialized`、`OAEP-`、`MGF1`、`StreamTransformation: this object doesn't support random access` |

### 5.2 结构解剖结论（实测，`crypto\CRYPTO.md` 全文）

| 样本 | 文件字节 | base64 解出 | mod 16 | 熵 |
|---|---|---|---|---|
| 视频切片 | 2,399,304 | 1,799,477 | 5 | 8.000 |
| 11月21日 | 1,136 | 852 | 4 | 7.773 |
| 11月23日 | 16,928 | 12,695 | 7 | 7.983 |
| 1.飘柔…八卦线 | 130,192 | 97,642 | 10 | 7.998 |

1. **没有 `Abc` 魔数**：全文是**标准 base64**（`A-Za-z0-9+/=`），`Abc` 只是字符串开头三个字符。`11月21日` 首个字符就是 `B`，照样合法。
2. **长度保持的流式密文**：mod 16 = 5/4/7/10，不存在能对齐的头部长度；`(len-h)%16==0` 无解 → **无填充、无定长 IV 头、明文长度 == 密文长度**。ECB/CBC 排除，走 CTR/CFB/OFB/RC4 一类。
3. **同一明文 → 同一密文**（`draft_content.json` 与 `.backup\…close.bak` 逐字节相同，sha256 前缀 `f621eeb6d6cdbf9a…`），但**跨文件 keystream 不复用**（两两异或前 96 字节几乎无零字节）。
   → **已知明文攻击、keystream 复用路线全灭**，别再试。

### 5.3 本地 key store 不含草稿 key（实测）

`User Data\Config\crypto_key_store.dat`（2,654 B）= 4 字节头 `00 00 2f 1f` + **zlib 流**（偏移 4 起 `78 01`），解压得 12,063 B 自定义 TLV：

```
keys → 81 条 { cipher_key(16 B), cipher_type=2, optional_context=0, uri }
uri 分布：recognize 76 条 / onlineMaterial 3 条 / VideoAlgorithm 2 条
```

里面 **0 条**与草稿相关。第二份 `User Data\Cache\limitfree\crypto_key_store.dat`（174 B）只有 2 条，同样全是 cache。

### 5.4 顺带实证：cache 类密文就是单字节 XOR

用库里 `9c91db7a…m4a` 的 key 验证：文件首字节 `26 26 26 3a …`，**整文件 XOR 0x26 即得合法 MP4**（`ftypM4A` / `moov` / `mdat` / `Lavc61.3.100`）。尾部 0x44 字节是明文尾记录 `bdve` + `crpt` 盒。
→ `cipher_type=2` 在 cache 链路上是**单字节 XOR 混淆**；草稿链路用的是真流密码，两者实现不同。工具 `crypto\cache_xor26.py` 可还原该类缓存媒体。

### 5.5 key 来源与开关（实测 + 推断）

- `agent_runtime_addon.node` 里 `SetEncryptCallback` 在偏移 7,710,460，是 **TTNet 下载器**的回调，**与草稿加密无关**（先前的怀疑已排除）。
- `debug_encrypt_draft_enable` 在偏移 5,022,352，处在一张 feature-flag 名表里；`User Data` 下全部 ini/json 全量 grep **零命中** → 这类 flag 由服务端下发，**本地没有可写落点**，改 ini 不可行。
- `pc_kms_decryption_failed` + `/lv/v1/encrypt/get_public_key` + Crypto++ 的 `OAEP/MGF1/SHA-1` → 存在 RSA 包裹的 KMS 密钥链路（推断）。

本轮**没有**拿到可用的对称 key。

### 5.6 加密不是拦路虎（实测，两条独立证据）

1. **`lyra-cli` 自带透明加解密**：它读写的正是密文 `draft_content.json`，内部解密、写回加密；`apply-patch` 改文案后立刻可读。
2. **明文直接可用**：把明文 JSON 放进 `Timelines\<id>\draft_content.json`，引擎照读照写（§3.5）。

→ "能不能写草稿"这个问题**不需要破解算法就有答案**；破解只在"绕过引擎、纯静态改密文文件"时才必要。

---

## 6. 与 ChatCut 已有 `jianying` 通道的关系

`chatcut_full\_raw\out\main\application-Buoe_VPC.js` 里已有 10 个通道：

```
jianying:detect / detect-refresh / export / import-draft / import-draft-from-folder
jianying:list-drafts / open / export-progress / scratch-create / scratch-dispose
```

并且实现了完整的关键帧映射：`KFTypeAlpha/PositionX/PositionY/Rotation/Scale/ScaleX/ScaleY/Volume` + 三次贝塞尔归一化（`normalizedBezier`）。

**含义**：ChatCut 侧已有"项目 ⇄ 剪映草稿"的双向映射代码，缺的只是落盘那一层（它的 main 里查不到 `draft_content.json`）。本报告的 §4 XML 规范正好补这一层——两边可以拼起来。

---

## 7. 集成方案矩阵（给你的工作站选路）

| # | 方案 | 怎么做 | 状态 | 代价 |
|---|---|---|---|---|
| **A** | **明文 JSON 直投**（**最省**） | 生成 draft JSON → 写 `Timelines\<id>\draft_content.json` → 让引擎/剪映打开 | **引擎层实测通过**（§3.5），GUI 未验 | 字段必须精确（多余字段被引擎丢弃）；需自造 `Timelines\<id>\` 目录与 `timeline_layout.json` 指向 |
| **B** | **直连 `lyra-cli`** | `draft project duplicate` → `draft text/segment/timeline/...` typed 命令 → `draft extract` 回读 | **实测跑通** | 需要 `JianyingPro.exe` 父进程名垫片（一行 .cmd） |
| **C** | **`jianying-agent-cli draft apply-patch`** | 走官方 agent 的门：`lyraCommands[]` → `draft edit` legacy DSL | **实测跑通** | 三个子命令是桩；伪事务不回滚，要自己做事务 |
| **D** | **XML + `DraftEditing`** | 生成 `target_draft.xml` + Selection Expression | 文档完整（`xmldraft/v1`），需 runtime 上下文 | 需要 agent runtime 在场 |
| **E** | **只读：`draft_info.json` / `lyra draft extract`** | 直接读 | **实测可用** | 只读 |
| **F** | **破解 `jianying_draft_encrypt_v2`** | 还原算法 + key，纯 Python 写密文 | **未完成**（key 不在本地 key store，已知明文攻击不成立） | 只在"绕过引擎直接改密文文件"时才需要 |

排期建议：**A（最省，先做 GUI 验证）→ B（能力最全，读写闭合）→ D（批量化表达力）**；F 降级为"永远不需要"。

---

## 8. 未证 / 未知（不许当成已知）

1. `jianying_draft_encrypt_v2` 的对称算法与 key 派生：**未还原**。已知 Crypto++ 痕迹、长度保持的流式密文、`header_length` 动态头；`0123456789abc…` 那张 30 字符表**已证与本层编码无关**。
2. 草稿 key 与设备标识的绑定方式：**未知**（KMS 链路只看到 `pc_kms_decryption_failed` 与 `get_public_key` 符号，没跑通）。
3. `debug_encrypt_draft_enable` 效果：**本地不可写**（User Data 下全部 ini/json 全量 grep 零命中，flag 走服务端下发）。
4. `Abc` 头已解释（标准 base64 的开头三字符，非魔数）；但"密文首字节为何因草稿而异"仍**未知**。
5. `draft_info.json` 与 `draft_content.json` 是否同快照：`视频切片` 两者尺寸差 1.7 MB，**不能假定一致**。
6. `deepagent.db` / `agent_adoption_ledger.db` 是 SQLCipher 或 mmkv 格式（`sqlite3` 报 `file is not a database`），内容**未解析**。
7. `canvas-draft.exe` 的 `inspect`/`downgrade` 只处理"画布草稿包"，与 `draft_content.json` 无关（已实测 `--help`）。
8. `lyra-cli` 的父进程门禁只比镜像名 `JianyingPro.exe`——**这条是实测**，但"升级后门禁是否加签名校验"**未知**，垫片方案需随版本回归。
9. `lyra-cli` 回写草稿时用的头部形式（`Abc` 头的出现条件）与 `11月21日`/`11月23日` 无头版本的关系：**未验证**。
10. `apply-patch` 不回滚（实测）——工作站侧必须自己做"先 duplicate 副本、再改、再切换"的事务包装。
11. **剪映 GUI 是否接受外部生成的明文草稿**：引擎层已过（§3.5），界面层**未点开验证**。这是下一步最该做的一次人工验证。
12. 引擎规范化重写会丢字段（171,906 B/36 键 → 49,935 B/16 键）——**哪些字段是"引擎不认识的"目前只有两侧样本对照，未穷举**。

---

## 9. 复现命令

```powershell
$env:Path='C:\AI Video Studio工程参考\_node24\node-v24.22.3-win-x64;'+$env:Path
$root='C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\Resources\canvas_agent'

# 1) JS 静态重建（选定入口文件，别全量扫 493 个）
rea analyze-javascript-application $root --artifact-format directory --detail summary `
  --max-semantic-nodes 60000 --analysis-timeout-ms 1800000 `
  --source-path runtime/app-server.mjs `
  --source-path runtime/agent-runtime-addon-preload.mjs `
  --source-path runtime/videoeditor-service.mjs `
  --evidence_output 'jianying_rea\rea\evidence-canvas-agent.json' --json

# 2) 原生导入面（加密 API 证据）
rea inspect-pe-imports '<app>\agent_runtime_addon.node' --json
rea inspect-native-exports '<app>\agent_runtime_addon.node' --json

# 3) 字符串/偏移取证
python jianying_rea\tools\pe_strings.py '<app>\videoeditor.dll' 'jianying_draft_encrypt' 6 40

# 4) 草稿真引擎（父进程名垫片，见 cli\CLI-CONTRACT.md §11）
lyra-cli draft project list
lyra-cli draft extract --ref local://<项目名> --scope summary
lyra-cli draft extract --ref local://<项目名> --scope full --seg-id <id>
```

---

## 10. 交付物索引

| 文件 | 内容 |
|---|---|
| `jianying_rea\JIANYING-逆向报告.md` | 本文件 |
| `jianying_rea\draft\XML-SCHEMA.md` | 草稿 XML 权威结构 + Selection DSL 语法（744 行） |
| `jianying_rea\draft\JSON-MAPPING.md` | XML ↔ `draft_info.json` 字段映射（29 KB） |
| `jianying_rea\draft\samples\*.xml` | 最小草稿 / 画中画+转场+蒙版样例（校验 0 error） |
| `jianying_rea\draft\_tools\validate_xml.py` | 草稿 XML 静态校验器 |
| `jianying_rea\cli\CLI-CONTRACT.md` | `jianying-agent-cli` / `lyra-cli` 全契约（64 KB，18 章） |
| `jianying_rea\work_cli\` | CLI 实测证据：`lyra-calls.jsonl`、`probe*.log`、`flow.log`、`host-lyra.cmd`、副本 `drafts\dr_a/b/c` |
| `jianying_rea\crypto\CRYPTO.md` | 加密结构解剖、keystore 解析、已知明文攻击反证 |
| `jianying_rea\crypto\*.py` | `probe_structure.py` / `keystore_dump.py` / `cache_xor26.py` / `verify_findings.py` |
| `jianying_rea\rea\*.json` | REA 证据包（JS 图 133 MB + app-server 7.9 MB + PE 导入/导出） |
| `jianying_rea\tools\*.py` | 字符串提取 / key store 解析 / 草稿统计 / 窗口 hexdump |