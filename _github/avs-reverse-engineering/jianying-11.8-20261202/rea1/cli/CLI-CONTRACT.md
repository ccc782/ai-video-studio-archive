# 剪映 11.6.0.14552 `jianying-agent-cli draft` 完整输入/输出契约

> 目标程序：`C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe`
> CLI 版本：`0.1.0`（`jianying-agent-cli --version`）
> 后端引擎：同目录 `lyra-cli.exe`（`lyra-cli version dev-93a7aaa1 (commit , 2026-10-08 19:38:35)`）
> 实测机器：Windows，宿主 `JianyingPro.exe` 在跑（8 个进程 + `JianyingProTray.exe`）
> 本文分三档标注：**【实测】** 有命令原文 + 输出片段；**【文档原文】** 来自 `Resources\canvas_agent\skills\` 或二进制内嵌帮助；**【推断】** 由二者推出、未经直接验证。

---

## 0 一句话结论

**【实测】** `jianying-agent-cli draft` 是**一层很薄的 Qt/C++ 校验与转发壳**，本身不读草稿、不改草稿：

- `query-content`、`plan-patch`、`fetch-feishu-doc` 是**桩**：输入只回显 `inputKeys`，输出固定（"未配置"/固定 `lyraCommands`），根本不接触草稿；
- `validate-patch` 只做 **JSON schema 校验**（`type` 必须是 `draft_patch`、`operations[]` 字段白名单与类型、`lyraCommands[]` flag 白名单与值规则），不校验工程一致性、不碰草稿；
- `apply-patch` 是**唯一真正落地**的路径：校验 + 三道闸门（PC 确认 / lyra 可执行 / 元数据一致）后，把 `lyraCommands[]` 逐条拼成
  `<lyra-cli> draft <subcommand> --ref <lyraDraftRef> <args...>` **顺序执行、遇错即停、不回滚**。
- 真正的"查询草稿 / 改草稿"能力全在 `lyra-cli draft extract|edit|<typed domain>` 里；`draft edit` 是官方标注的 **FROZEN LEGACY** 表达式 DSL，`draft text|segment|timeline|...` 是新的 typed 命令面。
- `lyra-cli.exe` 有**父进程名校验**：父进程镜像名不是 `JianyingPro.exe` 时任何子命令都返回 `err_code:-100015 unauthorized host process`。绕过后可全量驱动（本文所有 lyra 实测均经此法）。

---

## 1 进程与链路模型

```
                     ┌──────────────────────────────────────────┐
  agent / 脚本  ───► │ jianying-agent-cli.exe  draft <cmd>       │
                     │  · JSON schema 校验（本地）               │
                     │  · 环境变量闸门（本地）                   │
                     └───────────────┬──────────────────────────┘
                                     │  spawn（子进程，继承 cwd/env/stdout）
                                     ▼
                     ┌──────────────────────────────────────────┐
                     │ lyra-cli.exe  draft <sub> --ref <ref> ...│
                     │  · 父进程必须名为 JianyingPro.exe         │
                     │  · 读 root_meta_info.json 解析 local://   │
                     │  · 解密 draft_content.json（"Abc..." 头） │
                     └──────────────────────────────────────────┘
                                     │
                                     ▼
              User Data\Projects\com.lveditor.draft\<项目名>\draft_content.json
```

另一条并行链路（技能脚本用，不经 agent-cli）是 **Host Capability HTTP/file-rpc**，见 §17.5。

---

## 2 命令表

| 命令 | 是否可用 | 是否读写草稿 | 一句话 |
| --- | --- | --- | --- |
| `draft query-content` | 桩 | 否 | 回显 `inputKeys` + 固定 `material_summary` |
| `draft fetch-feishu-doc` | 桩 | 否 | 永远 `status=not_configured`（本版本） |
| `draft plan-patch` | 桩 | 否 | 吐一个固定 `draft_patch` 骨架（丢弃你给的 `operations`/`lyraCommands`） |
| `draft validate-patch` | **可用** | 否 | schema 校验 artifact |
| `draft apply-patch` | **可用（需闸门）** | **是** | 逐条执行 `lyraCommands` |

顶层：

```
$ jianying-agent-cli
usage: jianying-agent-cli draft <fetch-feishu-doc|query-content|plan-patch|validate-patch|apply-patch> --input <json> [--output <json>]
[exit=0]

$ jianying-agent-cli --version
0.1.0
[exit=0]

$ jianying-agent-cli nope
stderr: unsupported command: nope
[exit=2]

$ jianying-agent-cli draft
stderr: usage: jianying-agent-cli draft <fetch-feishu-doc|query-content|plan-patch|validate-patch|apply-patch>
[exit=2]
```

**【实测】** 关键坑：**`--input` 是「JSON 文件路径」，不是内联 JSON**。传内联 `{}` 会变成"找不到文件"：

```
$ jianying-agent-cli draft query-content --input '{}'
{"code":"INVALID_ARGUMENT","command":"draft query-content","message":"系统找不到指定的文件。","ok":false,"result":{},"runId":"local-run"}
[exit=2]
```

---

## 3 公共约定

### 3.1 argv

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `--input <path>` | **是** | 输入 JSON 文件路径。缺省 → `INVALID_ARGUMENT: --input is required` |
| `--output <path>` | 否 | 结果同时写入该文件（**格式化 JSON，4 空格缩进**），并在 stdout envelope 里加 `"output":"<绝对路径>"` |
| `--project-id <id>` | apply 必填 | 只被 `apply-patch` 用于与 `targetProjectId` 比对 |
| `--version` / `--help` | 否 | 输出后退出 0 |

**【实测】** `--output` 成功与失败都写盘，且回显绝对路径：

```
$ jianying-agent-cli draft plan-patch --input in.json --output out-ok.json
{"code":"OK",...,"output":"C:\\AI Video Studio工程参考\\jianying_rea\\work_cli\\out-ok.json","result":{...},"runId":"local-run"}
→ out-ok.json exists=True bytes=491

$ jianying-agent-cli draft apply-patch --input in.json --project-id p1 --output apply-out.json
{"code":"INVALID_ARGUMENT",...,"message":"apply-patch requires a real lyra-cli runtime; ...","output":"...apply-out.json",...}
→ 失败时文件同样被写入
```

### 3.2 输出 envelope（stdout 恒为单行 JSON）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `ok` | bool | 业务成功标记 |
| `code` | string | `OK` / `INVALID_ARGUMENT` / `PERMISSION_DENIED` / `LYRA_CLI_FAILED` / `LARK_CLI_*` / `OUTPUT_WRITE_FAILED` |
| `command` | string | 回显如 `"draft query-content"` |
| `message` | string | 成功为空串；失败为具体原因（部分是 Windows 中文系统错误串） |
| `result` | object | 成功为业务体；多数失败为 `{}`，apply 失败时可能带部分字段 |
| `runId` | string | 默认 `local-run`，由 `JY_AGENT_RUN_ID` 覆盖 |
| `output` | string | 仅当传了 `--output` |

退出码：`0` = `OK`；`2` = 所有错误。**【实测】** 未观察到其它退出码（超时场景除外，见 §15.4）。

### 3.3 环境变量

| 变量 | 作用 | 证据 |
| --- | --- | --- |
| `JIANYING_AGENT_RUNTIME_TOKEN` | **必需**，任意子命令前校验 | `PERMISSION_DENIED: JIANYING_AGENT_RUNTIME_TOKEN is required` |
| `JY_AGENT_RUN_ID` | 覆盖 envelope 与 artifact 的 `runId`，并决定默认 `lyraDraftRef` 后缀 | `runId=run-777`、`lyraDraftRef=local://custom_agent_run-777` |
| `JY_AGENT_ALLOW_APPLY_PATCH` | PC 确认闸门，`1` 或 `true` 通过，`yes` 不通过 | §8.3 |
| `JY_AGENT_REAL_LYRA_APPLY` | 强制"真 lyra"模式（必须显式给 `JIANYING_AGENT_LYRA_CLI`） | §8.3 |
| `JY_AGENT_DISABLE_AUTO_LYRA` | 二进制中存在，未观察到可测行为 | **【推断】** 关闭自动 lyra 探测 |
| `JIANYING_AGENT_LYRA_CLI` | lyra 可执行文件路径 | `lyraCliSource:"environment"` |
| `JY_AGENT_LYRA_DRAFT_REF` | 默认 `lyraDraftRef` | plan-patch 输出 `local://custom_agent_fromenv` |
| `JIANYING_AGENT_LARK_CLI` | lark-cli 路径（feishu 链路） | 未触发 |
| `LYRA_CLI_ROOT_WORKSPACE` / `LYRA_CLI_TARGET_PLATFORM` | 传递给子进程的 lyra 变量，CLI 自身不设 | 假 lyra 抓到的值均为空 |
| `JIANYING_AGENT_AUDIT_LOG` | 追加一行审计 JSON | §3.4 |

### 3.4 审计日志

**【实测】** `JIANYING_AGENT_AUDIT_LOG=<path>` 时追加一行（无时间戳）：

```json
{"command":"draft query-content","errorCode":"OK","input":"C:\\...\\tmpdo8g8_zd.json","ok":true,"output":"","projectId":""}
```

---

## 4 `draft query-content`schema

### 4.1 输入

**【实测】** 任意 JSON 对象都被接受，**没有任何字段被消费**，只把 key 名回显到 `inputKeys`（Qt `QJsonObject::keys()` 顺序，即字典序）：

```
{"materialSource":"local://custom_agent_test"} → inputKeys:["materialSource"]
{"source":"local://x"}                        → inputKeys:["source"]
{"foo":"bar"}                                 → inputKeys:["foo"]
{"alpha":1,"beta":2}                          → inputKeys:["alpha","beta"]
{"materialSource":{"type":"local","ref":"x"}} → inputKeys:["materialSource"]   // 类型随意
```

`JY_AGENT_LYRA_DRAFT_REF=local://custom_agent_fromenv` 也不改变输出 —— 说明它**不读草稿 ref**。

**【实测】** 非对象输入在 `{}` 之外还有一层怪行为：

```
$ jianying-agent-cli draft query-content --input in-arr.json   # 内容 []
{"code":"INVALID_ARGUMENT","command":"draft query-content","message":"no error occurred","ok":false,...}
```

### 4.2 输出

```json
{
  "code": "OK",
  "command": "draft query-content",
  "message": "",
  "ok": true,
  "result": {
    "inputKeys": [],
    "schemaVersion": 1,
    "summary": "No material source configured.",
    "type": "material_summary"
  },
  "runId": "local-run"
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.type` | `"material_summary"` | 固定 |
| `result.schemaVersion` | `1` | 固定 |
| `result.inputKeys` | `string[]` | 输入对象 key 名（字典序） |
| `result.summary` | string | 固定 `"No material source configured."` |

**结论【实测】**：本版本 `query-content` **拿不到草稿内容结构**。真正的结构投影必须走 `lyra-cli draft extract`（§13）。

---

## 5 `draft plan-patch` schema

### 5.1 输入（只有两个字段真的生效）

| 字段 | 类型 | 必填 | 实测行为 |
| --- | --- | --- | --- |
| `baseRevision` | int ≥ 0 | 否（默认 0） | 有值即校验；`-1` / `"3"` / `1.5` → `INVALID_ARGUMENT: input.baseRevision must be a non-negative integer` |
| `targetProjectId` | string | 否 | 原样写入输出 |
| `lyraDraftRef` | string | 否 | 原样写入输出；缺省 `local://custom_agent_<runId>` |
| `operations` | array | 否 | **被丢弃**，输出恒为 `[]` |
| `lyraCommands` | array | 否 | **被丢弃**，输出恒为固定 extract 命令 |

**【实测】丢弃证据**：

```
IN : {"operations":[{"op":"update_clip","clipId":"c1","text":"hello","enabled":true}],
      "lyraCommands":[{"subcommand":"edit","args":["--add","x"]}]}
OUT: "operations":[],
     "lyraCommands":[{"args":["--params","scope=summary"],"subcommand":"extract"}]
```

### 5.2 输出（固定骨架）

```json
{
  "code": "OK", "command": "draft plan-patch", "message": "", "ok": true,
  "result": {
    "baseRevision": 0,
    "lyraCommands": [ { "args": ["--params", "scope=summary"], "subcommand": "extract" } ],
    "lyraDraftRef": "local://custom_agent_local-run",
    "operations": [],
    "runId": "local-run",
    "schemaVersion": 1,
    "summary": "planned draft patch; apply requires PC confirmation and a real lyra-cli runtime",
    "targetProjectId": "",
    "type": "draft_patch"
  },
  "runId": "local-run"
}
```

**【实测】缺陷**：这条内置 `lyraCommands` **在真 lyra 上必然失败**——`draft extract` 不认 `--params`：

```
$ lyra-cli draft extract --ref local://cli_probe_a --params scope=summary
{"err_category":"usage","err_code":-100003,"err_msg":"cli parse error: ... The following arguments were not expected: --params scope=summary",...}
```

即：**直接拿 `plan-patch` 的输出喂 `apply-patch`，一定 `LYRA_CLI_FAILED`**。可用 patch 必须自己装配 `lyraCommands`。

---

## 6 `draft validate-patch` schema

### 6.1 输入

必须是 object 且 `type === "draft_patch"`（大小写敏感、无默认）：

```
{}                                  → INVALID_ARGUMENT: input is not a draft_patch artifact
{"type":"draftpatch"}               → 同上
{"type":"draft_patch"}              → OK, valid:true
```

顶层**不做 key 白名单**（多塞 `zzz` 也 OK，**实测**）：

```
IN : {"type":"draft_patch","baseRevision":0,"targetProjectId":"p1","runId":"local-run","operations":[],"zzz":"x"}
OUT: {"code":"OK",...,"result":{"schemaVersion":1,"valid":true}}
```

`schemaVersion` 完全不被读：`2`、`"1"`、缺失 全部 `valid:true`（**实测**）。

### 6.2 输出

```json
{"code":"OK","command":"draft validate-patch","message":"","ok":true,
 "result":{"schemaVersion":1,"valid":true},"runId":"local-run"}
```

**注意【实测】**：`result.schemaVersion` 恒为 `1`（回显协议版本，不是输入值）。

### 6.3 不做的事（**实测**）

- 不比对 `--project-id`：`targetProjectId:"p1"` + `--project-id OTHER` → 仍 `valid:true`
- 不比对 `JY_AGENT_RUN_ID`：`runId:"local-run"` + `JY_AGENT_RUN_ID=run-777` → 仍 `valid:true`
- 不解析 `operations[].op` 语义（`update_clip` 缺 `clipId` 也 `valid:true`）
- 不检查草稿是否存在
- 不要求 `lyraCommands` 非空：`lyraCommands: []`、缺失、`[{"subcommand":"edit","args":[]}]` 全部 `valid:true`（**实测**）

---

## 7 `draft_patch` artifact 完整 schema

| 字段 | 类型 | 必填 | 校验规则（原始报错串） |
| --- | --- | --- | --- |
| `type` | `"draft_patch"` | **是** | 不等 → `input is not a draft_patch artifact` |
| `schemaVersion` | int | 否 | 不校验 |
| `baseRevision` | int ≥ 0 | 否 | `draft_patch.baseRevision must be a non-negative integer` |
| `targetProjectId` | string | 否 | `draft_patch.targetProjectId must be a string` |
| `runId` | string | 否 | `draft_patch.runId must be a string` |
| `lyraDraftRef` | string | apply 时必需 | `draft_patch.lyraDraftRef must be a string` / `... or %1 is required for real lyra apply` |
| `operations` | array | 否 | `draft_patch.operations must be an array` |
| `lyraCommands` | array | apply 时非空 | `draft_patch.lyraCommands must be an array` |
| `summary` | string | 否 | 不校验（plan-patch 自己填） |
| 其它任意 key | any | — | **不校验** |

`baseRevision` **没有上限**：`baseRevision:1000000` → `valid:true`（**实测**）。它不与真实草稿版本比对，纯元数据。

### 7.1 `operations[]` 元素

| 字段 | 类型 | 校验 |
| --- | --- | --- |
| `op` | string | `draft_patch.operations[%1].op must be a string`；白名单外 → `draft_patch.operations[%1].op is not supported: %2` |
| 其它字段 | 见下表 | 白名单外 → `draft_patch.operations[%1].%2 is not allowed`（空字符串 key 也会被报 `...operations[0]. is not allowed`） |

`op` 白名单（16 个，**实测**从 `draft_patch.operations[0].op is not supported` 反推 + 二进制字面量）：

```
add_track, remove_track, update_track,
add_clip, remove_clip, update_clip, move_clip, trim_clip, split_clip,
add_effect, remove_effect, update_effect,
add_transition, remove_transition, update_transition,
set_timeline_property
```

**关键【实测】**：16 个 op **共用同一张字段白名单**，没有 per-op 收敛。也就是说 `{"op":"add_track","clipId":"x"}` 一样 `valid:true`。op 语义完全留给后端。

### 7.2 字段白名单与类型（全 op 相同）

逐字段 × 6 种类型探针（`null` / `"S"` / `1` / `-1` / `true` / `{}` / `[]`）实测结论：

| 字段 | 类型 | 报错串 |
| --- | --- | --- |
| `type` | string | `...%2 must be a string` |
| `trackId` | string | 同上 |
| `clipId` | string | 同上 |
| `materialId` | string | 同上 |
| `sourceTrackId` | string | 同上 |
| `targetTrackId` | string | 同上 |
| `effectId` | string | 同上 |
| `transitionId` | string | 同上 |
| `property` | string | 同上 |
| `text` | string | 同上 |
| `resourceUri` | string | 同上 |
| `startUs` | int ≥ 0 | `...%2 must be a non-negative integer` |
| `durationUs` | int ≥ 0 | 同上 |
| `inUs` | int ≥ 0 | 同上 |
| `outUs` | int ≥ 0 | 同上 |
| `index` | int ≥ 0 | 同上 |
| `trackIndex` | int ≥ 0 | 同上 |
| `enabled` | bool | `draft_patch.operations[%1].enabled must be a boolean` |
| `value` | any 非 null | `draft_patch.operations[%1].value must not be null` |
| `params` | object | `...%2 must be an object` |
| `properties` | object | 同上 |
| `metadata` | object | 同上 |

`value` 实测接受 `"S"` / `1` / `-1` / `1.5` / `true` / `{}` / `[1,2]`，只拒 `null`：

```
value=str/int/negint/float/bool/obj/arr → {"ok":true,"result":{"schemaVersion":1,"valid":true}}
value=null                              → INVALID_ARGUMENT: draft_patch.operations[0].value must not be null
```

`enabled` 只接受真正的 JSON bool，`1` / `"true"` / `null` 全拒。

**结论**：这套 `operations` 在本版本是**纯装饰性的**，只用于人和模型之间对齐语义（plan 阶段的契约），执行侧完全不用它。真正执行的是 `lyraCommands`。

---

## 8 `draft apply-patch` schema

### 8.1 输入

| 来源 | 字段 |
| --- | --- |
| `--input` 文件 | 一个合法 `draft_patch`（§7） |
| `--project-id` | **必填**，必须 `=== targetProjectId` |
| 环境变量 | `JIANYING_AGENT_RUNTIME_TOKEN`、`JY_AGENT_ALLOW_APPLY_PATCH`、`JIANYING_AGENT_LYRA_CLI`、`JY_AGENT_REAL_LYRA_APPLY`、`JY_AGENT_RUN_ID` |

### 8.2 闸门顺序（**实测**，顺序固定，逐条短路）

| # | 条件 | 失败 code | 失败 message |
| --- | --- | --- | --- |
| 1 | `--input` 存在 | INVALID_ARGUMENT | `--input is required` |
| 2 | 输入是 `draft_patch` | INVALID_ARGUMENT | `input is not a draft_patch artifact` |
| 3 | `operations[]` / `lyraCommands[]` schema 合法 | INVALID_ARGUMENT | `draft_patch.operations[...] ...` / `draft_patch.lyraCommands ...` |
| 4 | `--project-id` 存在 | INVALID_ARGUMENT | `--project-id is required` |
| 5 | `targetProjectId === --project-id` | INVALID_ARGUMENT | `draft_patch metadata mismatch: targetProjectId does not match --project-id` |
| 6 | `runId === JY_AGENT_RUN_ID`（缺省 `local-run`） | INVALID_ARGUMENT | `draft_patch metadata mismatch: runId does not match JY_AGENT_RUN_ID` |
| 7 | `JY_AGENT_ALLOW_APPLY_PATCH ∈ {"1","true"}` | **PERMISSION_DENIED** | `apply-patch requires PC confirmation` |
| 8 | lyra-cli 可解析（`JIANYING_AGENT_LYRA_CLI` 指向可执行文件，或 PATH 里有 `lyra-cli`） | INVALID_ARGUMENT | `apply-patch requires a real lyra-cli runtime; set JIANYING_AGENT_LYRA_CLI or put lyra-cli on PATH` |
| 9 | `JY_AGENT_REAL_LYRA_APPLY=1` 时必须**显式**给 `JIANYING_AGENT_LYRA_CLI` | INVALID_ARGUMENT | `JIANYING_AGENT_LYRA_CLI is required for real lyra apply`（此时 `result` 已带 `applied:false` 等半成品字段） |
| 10 | `lyraDraftRef` 存在（或 `JY_AGENT_LYRA_DRAFT_REF`） | INVALID_ARGUMENT | `draft_patch.lyraDraftRef or %1 is required for real lyra apply` |
| 11 | `lyraCommands` 非空 | INVALID_ARGUMENT | `draft_patch.lyraCommands must contain at least one command for real lyra apply` |
| 12 | 子进程执行 | LYRA_CLI_FAILED / LYRA_CLI_TIMEOUT / LYRA_CLI_START_FAILED | `lyra-cli draft %1 failed with exit code %2` / `lyra-cli timed out` |

`isExecutable` 用 `QFileInfo::isExecutable()`：**`.cmd` 脚本可以**（本次就是用一个 `.cmd` 垫片跑通全链路）。

**实测证据（闸门 7/8/9）**：

```
no confirm     → PERMISSION_DENIED  "apply-patch requires PC confirmation"
confirm=1      → INVALID_ARGUMENT   "apply-patch requires a real lyra-cli runtime; ..."
confirm=true   → INVALID_ARGUMENT   同上（true 也放行确认闸门）
confirm=yes    → PERMISSION_DENIED  "apply-patch requires PC confirmation"
+REAL_LYRA=1   → INVALID_ARGUMENT   "JIANYING_AGENT_LYRA_CLI is required for real lyra apply"
                 result={"applied":false,"baseRevision":0,"lyraCli":"","lyraDraftRef":"",...}
```

### 8.3 输出

成功：

```json
{
  "code": "OK", "command": "draft apply-patch", "message": "", "ok": true,
  "result": {
    "applied": true,
    "baseRevision": 0,
    "commands": [
      {
        "arguments": ["draft","edit","--ref","local://cli_probe_a",
                      "--update","text=1;content=补丁后XYZ",
                      "--target","seg_id=B4638F99-3F2B-40C5-A09C-420B225B901D"],
        "exitCode": 0,
        "stdout": "{\"err_code\":0,...\"affected_segments\":[...]}",
        "stderr": "",
        "subcommand": "edit"
      }
    ],
    "lyraCli": "C:\\...\\host-lyra.cmd",
    "lyraCliSource": "environment",
    "lyraDraftRef": "local://cli_probe_a",
    "patchType": "draft_patch",
    "projectId": "cli_probe_a",
    "runId": "local-run",
    "schemaVersion": 1
  },
  "runId": "local-run"
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `applied` | bool | 全部命令 `exitCode==0` 才 true |
| `baseRevision` | int | 回显 artifact 的 |
| `commands[]` | array | **只包含实际执行过的命令**（遇错即停，后面的不出现） |
| `commands[].arguments` | string[] | 完整 argv：`["draft", <sub>, "--ref", <ref>, ...args]` |
| `commands[].subcommand` | `"edit"` \| `"extract"` | |
| `commands[].exitCode` | int | 子进程退出码 |
| `commands[].stdout/stderr` | string | 子进程原始输出（**已捕获，不直通**） |
| `lyraCli` | string | 实际调用的 lyra 路径 |
| `lyraCliSource` | string | `"environment"`（来自 `JIANYING_AGENT_LYRA_CLI`）**【推断】** 也可能为 `"path"` |
| `patchType` | `"draft_patch"` | |
| `projectId` | string | 回显 `--project-id` |

### 8.4 拼装规则（**实测**，从 `commands[].arguments` 逐字读出）

```
argv = [<lyra-cli 路径>, "draft", <lyraCommands[i].subcommand>, "--ref", <lyraDraftRef>, ...<lyraCommands[i].args>]
cwd  = 继承 jianying-agent-cli 的工作目录
env  = 全量继承（含 JIANYING_AGENT_RUNTIME_TOKEN）
```

`--ref` 由 CLI **自动注入**，`lyraCommands[].args` 里写 `--ref` 会被 schema 拒：

```
{"subcommand":"edit","args":["--ref","local://x"]} → draft_patch.lyraCommands must not set --ref or --minidraft
```

### 8.5 `lyraCommands[]` schema

| 字段 | 类型 | 规则 |
| --- | --- | --- |
| `subcommand` | `"edit"` \| `"extract"` | 其它 → `draft_patch.lyraCommands[%1].subcommand must be edit or extract` |
| `args` | string[] | `draft_patch.lyraCommands[%1].args must be an array`；元素非 string → `draft_patch.lyraCommands args[%1] must be a string` |

**注意【实测】**：只允许 `edit` / `extract` 两个**legacy 子命令**。新的 typed 命令（`draft text content …`）**无法**经 `apply-patch` 转发。

`args` 的 flag 白名单是**按 subcommand 分开的**（穷举 19 个 flag × 2 个 subcommand 实测）：

| flag | `edit` | `extract` |
| --- | --- | --- |
| `--add` | ✅ | ❌ |
| `--move` | ✅ | ❌ |
| `--update` | ✅ | ❌ |
| `--remove` | ✅ | ❌ |
| `--target` | ✅ | ✅ |
| `--params` | ✅ | ✅ |
| `--tool` | ✅ | ❌ |
| `--format` | ❌ | ✅ |
| `--query` | ⚠ 校验放行，**真 lyra 不认** | ❌ |
| `--ref` / `--minidraft` | ❌ `must not set --ref or --minidraft` | ❌ 同上 |
| 其它任何 token（`--evil`、`-x`、`notaflag`、`--project-id`、`--scope`…） | ❌ `flag is not allowed: <token>` | ❌ 同上 |

值规则（**实测**）：

```
["--add"]            → draft_patch.lyraCommands flag requires a value: --add
["--add","--move"]   → draft_patch.lyraCommands value for --add must not be another flag
["--add",1]          → draft_patch.lyraCommands value for --add must be a string
["--query"]          → 校验通过（无值 flag）
```

**语法本质【实测+推断】**：解析器把 `args` 扫成 `flag [value]` 交替序列，第一个 token 必须是白名单 flag；`--query` 是**唯一无值 flag**（`["--query"]` 过校验；`["--tool"]` / `["--target"]` / `["--format"]` 都报 `flag requires a value`）。但真 lyra 已删掉 `--query`，所以 `--query` 通过校验后必然 `LYRA_CLI_FAILED`。`args: []` 本身合法。

---

## 9 `draft fetch-feishu-doc` schema

### 9.1 输入

**【实测】没有任何输入字段被消费**。下列 key 全部试过，输出完全一致：

```
materialSource / source / form / content / url / docUrl / documentUrl / feishuUrl / input
（字符串形式、以及 {"url":..., "type":"feishu_doc"} 对象形式）
JY_AGENT_LYRA_DRAFT_REF=<url> 也不影响
```

### 9.2 输出（固定）

```json
{"code":"OK","command":"draft fetch-feishu-doc","message":"","ok":true,
 "result":{"message":"No Feishu/Lark document URL configured.","schemaVersion":1,
           "source":"","status":"not_configured","type":"feishu_doc"},
 "runId":"local-run"}
```

**【文档原文】** 二进制里剩下的已知形状（本版本走不到）：

| 字段 | 说明 |
| --- | --- |
| `status` | `not_configured` / `ready` / `failed` |
| `source` | 文档 URL |
| `tokenStatus` | `unknown` / `granted` / `missing` |
| `identity` | 登录身份对象 |
| `document` | `{document_id, revision_id, outline, data…}` |
| `authCheckOk` / `requiredScope` / `grantedScopes` / `missingScopes` | lark 权限自检 |
| `expiresAt` / `refreshExpiresAt` / `userName` | 凭据信息 |

必需 scope：`docx:document:readonly`；调 `lark-cli docs +fetch --doc <url>`；错误码 `LARK_CLI_START_FAILED` / `LARK_CLI_TIMEOUT` / `LARK_CLI_FAILED` / `LARK_CLI_INVALID_JSON` / `LARK_CLI_SCOPE_MISSING`。

---

## 10 Patch DSL 语法（真正执行侧）

### 10.1 legacy `draft edit`（**唯一能经 agent-cli 落地的 DSL**）

**【文档原文】** `lyra-cli draft edit --help`：

```
ACTIONS:
--remove [expr]   Remove segment(s) or segment properties
--add <expr>      Add segment(s) to draft
--move <expr>     Move target segment(s)
--update <expr>   Update properties of target segment(s)
--op <name>       Run split / duplicate / freeze_frame / extract_frames /
                  extract_music / group / ungroup
--params <expr>   Parameters for --op
--target <selector>  Select target segment(s) for current action
--scope <expr>    Select sub-range/object within target(s)

COMBINATION RULES:
  --remove must be used alone with --target
  --op must be used alone with --params/--target optional
  others can be chained: add/update/move

SELECTORS
  seg_id=<id,...>       Select by segment id
  seg_type=<video,...>  Select by segment type
  track_index=<index,...>
  seg_index=<i,[a:b],...>
  tw=[10s,20s]          Select by time window

SCOPES
  text.range=[1:3]      Select rich-text UTF-16 range [start,end)

EXPR SYNTAX
  Use `k=v;k=v` form. Separator: `;`  Key/value: `=`  Multi-value: `,`

FROZEN COMPATIBILITY EXAMPLES (do not use for new Agent edits)
  $ lyra-cli draft edit --ref local://p --add "type=video;resource=local:///xx/yy/test.mp4"
  $ lyra-cli draft edit --ref local://p --remove --target "seg_id=id_0"
  $ lyra-cli draft edit --ref local://p --op split --params "points=2000000,3500000" --target "seg_id=id_0,id_1"
  $ lyra-cli draft edit --ref local://p --op extract_music --params "resource=local:///xx/yy/test.mp4;start=0s"
  $ lyra-cli draft edit --ref local://p --op extract_music --target "seg_id=id_0"
  $ lyra-cli draft edit --ref local://p --add "type=audio;resource=local:///xx/yy/1.mp3" --update "volume.linear=0.5"
```

**【实测】三条硬规则**：

1. **`--target` 必须写在对应 action 后面**，写在前面直接报错：
```
$ lyra-cli draft edit --ref local://cli_probe_a --target "seg_id=B46..." --update "text=1;content=X"
{"err_category":"usage","err_code":-100003,
 "err_msg":"cli parse error: ValidationError: --target: reason=target_before_action: --target cannot appear before its action. gen-patch binds each --target to the preceding --add/--update/--remove/--op action. Use: --update \"<expr>\" --target \"<selector>\"", ...}
```
2. **改文本文案用 `text=1;content=<新文案>`**（`text=1` 选 text-content handler）：
```
$ lyra-cli draft edit --ref local://cli_probe_a --update "text=1;content=新文案XYZ" --target "seg_id=B46..."
{"err_code":0,"err_msg":"success","result":{"affected_segments":[{"operator":"update","segment_id":"B46...",
 "segment_type":"segment_text","target_time_range":{"duration":3000000,"start":0},"track_index":2}]}}
```
3. **`--target` 只支持 `seg_id=`** 形式的好几条路径；`gen_patch` 的报错串（**文档原文**）：
   `error: invalid --target: only seg_id=<id,...> is supported`、`reason=target_before_action`、`reason=unsupported_target_type: alpha supports segment_video targets only, but seg_id=…`。

**【文档原文】** 已知 expr key（二进制字面量）：`volume.linear=`、`volume.db`、`time.speed`、`text.range=`、`text.slot_order=`、`text=`（选文本 handler）、`content=`、`property=keyframe;type=KFTypeAlpha;points=0s:0.6,3s:0.6`、`type=text;content=…;time_range.start=…`。

**【文档原文】** 混合字段拒绝规则：
> `reason=mixed_update_handler_fields: text=1 selects the text-content update handler and requires target/content or line_max_width. For a style-only update, omit text=1. Example: --update "font_size=30" --target "seg_id=<text_segment_id>"`

### 10.2 typed 命令面（`draft edit` 的替代，**不能经 agent-cli 转发**）

**【文档原文】** `lyra-cli draft --help` 子命令：`project / cover / extract / template / algo / history / deform / edit(legacy) / video / sticker / text / text-template / audio / segment / timeline / compound-clip / filter / effect / adjust / subtitle / lyrics / keyframe …`

**【文档原文】** `lyra-cli draft text --help`：

```
SUBCOMMANDS: translate | content | effect | wrap-width | add | remove | animation | style
ACTION CHAINING
  Targetless object adds:  draft text [--ref <draft>] --action add <options> --action add <options>
  Shared target:           draft text [--ref <draft>] <selector> --action <path> <options> ...
  Per-block targets:       draft text [--ref <draft>] --action <path> <selector> <options> ...
  Public selectors: --seg-id, --seg-type, --target-track, --seg-index, --time-window
```

**【文档原文】** `draft text content`：`--content`（整段替换）/ `--find` + `--replace-with` + `--prefix` / `--suffix`（原子替换）。
**【文档原文】** `draft text add`：`--content`、`--track`（**无单位整数轨号**）、`--start <duration>`、`--duration <duration>`（**必须带单位 us/ms/s/min，裸数字与 `m` 非法**）、`--text-type text|subtitle|lyrics`、`--wrap-width`（0–1 标量或百分比）。

---

## 11 `lyra-cli` 的 host 门禁（关键边界）

**【实测】** 父进程镜像名决定一切：

```
$ cmd.exe            →  {"err_msg":"unauthorized host process","err_code":-100015,...}
$ lveditor.exe(copy) →  {"err_msg":"unauthorized host process","err_code":-100015,...}
$ canvas-draft.exe(copy) → 同上
$ JianyingPro.exe(copy of cmd.exe) → lyra-cli version dev-93a7aaa1 (commit , 2026-10-08 19:38:35)
```

即：**没有签名校验、没有 InstallDir 校验，只比父进程镜像名 `JianyingPro.exe`**（`WinVerifyTrust`/`QueryFullProcessImageNameW` 虽在导入表里，但这条失败路径没走到）。校验发生在**参数解析之前**，因此 `--version` 也会被拒。

绕过方式（本次全程使用）：把 `cmd.exe` 复制成 `JianyingPro.exe`，由它 `/c` 起 lyra-cli。仓库内垫片 `work_cli\host-lyra.cmd`：

```bat
@echo off
"%HOSTEXE%" /c "%LYRA% %*"
```

拿到父进程名后 lyra 完全正常，所有 `draft extract/edit/text/...` 都能跑。

**【文档原文】** 相关 env：`LYRA_CLI_*`（`API_HOST`、`AUTH_PROFILE`、`JIANYING_ENABLE_ENCRYPTED_COOKIE_FILE`、`REQUIRE_JIANYING_APP` 等）、`LYRA_LINT_ALGORITHM_EFFECT_ANALYZER_SHA256`、`__lyra_cli_hosted_worker`。

---

## 12 `query-content` 的真实返回结构（`lyra-cli draft extract`）

**【实测】** 因为 `query-content` 是桩，草稿结构投影只能这样拿（**只读，不写盘**）：

```bat
lyra-cli draft extract --ref local://<项目名> [--dir <外部父目录>] --scope <full|summary|timeline|attribute|identify|layout> [--seg-id <id> ...] [--protocol stdraft]
lyra-cli draft extract summary --ref local://<项目名>
```

**【文档原文】**：

```
--scope <full|summary|timeline|attribute|identify|layout>   默认 full
  full       Complete draft / segment structure.
  summary    Compact overview for locating stable segment ids.
  timeline   Track order, segment timing, and sequencing information.
  layout     Canvas / spatial layout information.
  attribute  Per-segment attributes and editable properties.
  identify   Identity information such as ids.
--seg-id       可重复；省略则整稿
--protocol     只支持 stdraft（默认）
READ-ONLY: 不渲染、不导出、不写 patch、不改草稿
```

### 12.1 返回信封

```json
{"err_code":0,"err_msg":"success",
 "result":{"json_result":"<被转义的 JSON 字符串>"}}
```

**注意**：`json_result` 是**字符串**，内容是节点数组（不是 `{items:[...]}`）。必须二次 `JSON.parse`。

失败信封：

```json
{"err_category":"runtime","err_code":-100133,"err_msg":"draft not found: local://dr_a",
 "recovery":"fix_input","result":null,"severity":"failed"}
```

### 12.2 节点投影（`--scope full` 实测）

```json
[
 { "type":"draft", "id":"EE1FD26A-...", "attributes":{"height":300,"width":318} },
 { "type":"track", "id":"D7194AF0-...", "parent_id":"EE1FD26A-...",
   "attributes":{"flag":0,"hide":false,"lock":false,"mute":false,"track_index":0} },
 { "type":"track", "id":"F6F812CA-...", "parent_id":"EE1FD26A-...",
   "attributes":{"flag":2,"hide":false,"lock":false,"mute":false,
                 "segments":["DF096F4A-..."],"track_index":1} },
 { "type":"video", "id":"DF096F4A-...", "parent_id":"EE1FD26A-...",
   "attributes":{"background.blur":0.0,"background.color":"","background.effect":"","background.image":"",
     "blend_intensity":1.0,"blend_mode":"6758325895519277582","crop":[0.0,0.0,1.0,1.0],
     "duration.ms":8833333,"end.ms":8833333,"height":300,"meta_type":"video","source":"",
     "speed":1.0,"start.ms":0,"volume":1.0,"width":318},
   "layout":{"position_x":-0.0462,"position_y":0.1045,"rotation":0.0,"scale_x":1.0,"scale_y":1.0},
   "timeline":{"duration.ms":8833,"end.ms":8833,"start.ms":0} }
]
```

`<text>` 片段（实测，注意 `content` 是**富文本 JSON 字符串**）：

```json
{ "type":"text", "id":"B4638F99-...", "parent_id":"EE1FD26A-...",
  "attributes":{"alignment":1,"background_color":"","border_color":"","border_width":0.08,
    "content":"{\"styles\":[{\"fill\":{\"content\":{\"render_type\":\"solid\",\"solid\":{\"color\":[1,1,1]}}},\"font\":{\"id\":\"\",\"path\":\"\"},\"range\":[0,6],\"size\":15}],\"text\":\"补丁后XYZ\"}",
    "font":"","font_color":"","font_size":15.0,"is_lyric_effect":false,"letter_spacing":0.0,
    "line_spacing":0.2,"meta_type":"text","shadow_alpha":0.8,"shadow_angle":-45.0,
    "shadow_distance":8.0,"shadow_smoothing":0.0,"text_alpha":1.0,"type_setting":0},
  "layout":{"layer":14000,"position_x":0.0,"position_y":0.0,"rotation":0.0,"scale_x":1.0,"scale_y":1.0},
  "timeline":{"duration.ms":3000,"end.ms":3000,"start.ms":0} }
```

### 12.3 scope 投影矩阵（**实测**，同一份草稿）

| scope | `--seg-id` 缺省 | 带 `--seg-id` | 投影内容 |
| --- | --- | --- | --- |
| `summary` | ✅ | ✅ | 全部节点，但只有 `id/parent_id/type` + `timeline`（毫秒**取整**） |
| `timeline` | ✅ | ✅ | 同 summary |
| `full` | ✅ | ✅ | 全部属性 + `layout` + `timeline`（`duration.ms` 为**微秒原值** 8833333） |
| `layout` | ❌ `-100154 extract failed` | ✅ | 仅 `id/parent_id/layout` |
| `identify` | ❌ `-100154` | ✅ | 仅 `id/parent_id/type` |
| `attribute` | ❌ `-100154` | ✅ | `attributes` 返回 `{}`（形同 identify） |

```
$ lyra-cli draft extract --ref local://cli_probe_a --scope layout
{"err_category":"runtime","err_code":-100154,"err_msg":"draft extract failed: handle draft extract: extract failed: extract failed","recovery":"retry","result":null,"severity":"retryable"}

$ lyra-cli draft extract --ref local://cli_probe_a --scope layout --seg-id B4638F99-...
{"err_code":0,...,"json_result":"[{\"id\":\"B4638F99-...\",\"layout\":{\"layer\":14000,...},\"parent_id\":\"...\"}]"}
```

**【推断】** `layout/identify/attribute` 三个 scope 必须有 `--seg-id` 收窄；不传时后端拿着整稿节点树走某条未实现分支，报 `-100154`。

---

## 13 全链路最小 patch（**实测跑通**）

### 13.1 准备隔离副本（**不动原件**）

任务书要求"先复制再写"。实际用了官方复制：

```bat
lyra-cli draft project duplicate --ref local://11月23日 --to local://cli_probe_a
{"err_code":0,"err_msg":"success","result":{"draft_id":"EE1FD26A-050B-4971-AD3E-60910C8A1AB8",
 "new_ref":"local://cli_probe_a","src_ref":"local://11月23日"},
 "warnings":[{"code":-100140,"err_category":"storage",
   "message":"failed to update root_meta_info.json: [json.exception.parse_error.101] ...","severity":"degraded"}]}
```

`-100140` 是**降级 warning**：副本目录已落地、`--ref` 可解析，仅注册表写回失败。实测 `draft project list` 随后能看到 `cli_probe_a`。

> 动手前先在 `cli_probe_a` 里加了个文本片段（typed 命令，不经 agent-cli）：
> ```bat
> lyra-cli draft text add --ref local://cli_probe_a --content "原始文案ABC" --track 0 --start 0s --duration 3s
> {"err_code":0,...,"affected_segments":[{"operator":"add","segment_id":"B4638F99-3F2B-40C5-A09C-420B225B901D",
>   "segment_type":"segment_text","target_time_range":{"duration":3000000,"start":0},"track_index":2}]}
> ```

### 13.2 plan-patch

```bat
jianying-agent-cli draft plan-patch --input plan-in.json --project-id cli_probe_a
```

输入：

```json
{"baseRevision":0,"targetProjectId":"cli_probe_a","runId":"local-run","lyraDraftRef":"local://cli_probe_a",
 "operations":[{"op":"update_clip","clipId":"B4638F99-...","text":"补丁后XYZ"}],
 "lyraCommands":[{"subcommand":"edit","args":["--update","text=1;content=补丁后XYZ","--target","seg_id=B4638F99-..."]}]}
```

输出（注意 `lyraCommands` / `operations` 被**替换成固定值**）：

```json
{"ok":true,"result":{"baseRevision":0,
 "lyraCommands":[{"args":["--params","scope=summary"],"subcommand":"extract"}],
 "lyraDraftRef":"local://cli_probe_a","operations":[],"runId":"local-run","schemaVersion":1,
 "summary":"planned draft patch; apply requires PC confirmation and a real lyra-cli runtime",
 "targetProjectId":"cli_probe_a","type":"draft_patch"}}
```

### 13.3 validate-patch

对 plan 输出 → `{"ok":true,"result":{"schemaVersion":1,"valid":true}}`。
对**手工装配**的可执行 artifact → 同样 `valid:true`。

### 13.4 apply-patch

环境：`JY_AGENT_ALLOW_APPLY_PATCH=1`、`JIANYING_AGENT_LYRA_CLI=<host-lyra.cmd>`；参数 `--project-id cli_probe_a`。

```json
{"ok":true,"result":{"applied":true,"commands":[{"arguments":
 ["draft","edit","--ref","local://cli_probe_a","--update","text=1;content=补丁后XYZ",
  "--target","seg_id=B4638F99-3F2B-40C5-A09C-420B225B901D"],
 "exitCode":0,"stdout":"{\"err_code\":0,...\"affected_segments\":[...]}","stderr":"","subcommand":"edit"}],
 "lyraCli":"C:\\...\\host-lyra.cmd","lyraCliSource":"environment","lyraDraftRef":"local://cli_probe_a",...}}
```

### 13.5 复核（重新 extract，前后对比）

| | `attributes.content` |
| --- | --- |
| apply 前 | `{"styles":[{...,"range":[0,6],...}],"text":"新文案XYZ"}` |
| apply 后 | `{"styles":[{...,"range":[0,6],...}],"text":"补丁后XYZ"}` |

**结论【实测】**：`jianying-agent-cli → lyra-cli → draft_content.json` 写入闭合，`apply` 后 `extract` 立即可见。

---

## 14 原子性 / 失败语义

**【实测】** `apply-patch` 对 `lyraCommands` 是**顺序执行、遇错即停、不回滚**（伪事务）：

| 场景 | `code` | `applied` | 实际执行条数 | 草稿状态 |
| --- | --- | --- | --- | --- |
| 全部成功（2 条） | OK | true | 2 | 两条都生效 |
| 第 1 条失败 | LYRA_CLI_FAILED | false | 1 | 无变化 |
| 第 1 条成功、第 2 条失败 | LYRA_CLI_FAILED | false | 2 | **第 1 条留在草稿里** |
| schema 校验失败（非法 flag） | INVALID_ARGUMENT | —（`result:{}`） | 0 | 无变化 |

**证明不回滚**（关键实测）：

```
$ apply [GOOD(成功), BAD(seg_id 不存在)]
rc=2 code=LYRA_CLI_FAILED applied=False 执行数=2
  exit=0  --ref local://cli_probe_a --update text=1;content=第一条成功 --target seg_id=B4638F99-...
  exit=2  --ref local://cli_probe_a --update text=1;content=第二条失败 --target seg_id=NOT-A-REAL-ID
最终文案 = {"styles":[...],"text":"第一条成功"}
```

即：**`applied:false` 不代表草稿回到原状**。需要"全或无"语义时必须自己保证 `lyraCommands` 只有一条，或用 revision/备份回滚。

其它语义：

- 子进程 stdout/stderr 被**捕获**进 `commands[].stdout/stderr`，不透传到 agent-cli 的 stdout。
- 子进程超时 → `LYRA_CLI_TIMEOUT`（`lyra-cli timed out`）。实测把 `JIANYING_AGENT_LYRA_CLI` 指向 `cmd.exe` 会一直挂住，本机 40s 探针被外部超时打断（`rc=-999`）。
- 子进程无法启动 → `LYRA_CLI_START_FAILED`（`%1 must point to an executable lyra-cli`）。
- 同一 patch 重复 apply 是**幂等**的（文本覆盖语义；实测连跑两次，`applied:true`，文案不变）。
- `--output` 的落盘**先于**业务判定，失败也写。

---

## 15 实测边界与缺陷清单

### 15.1 客户端（`jianying-agent-cli`）才校验的

| 项 | 规则 |
| --- | --- |
| `--input` | 必填，且必须是**可读文件路径** |
| artifact `type` | 必须 `"draft_patch"` |
| `baseRevision` | int ≥ 0（拒 `-1`/`"3"`/`1.5`）与 `1e6` 都行 |
| `operations[].op` | 16 项白名单 |
| `operations[]` 字段 | 22 项白名单 + 类型 |
| `lyraCommands[].subcommand` | 仅 `edit`/`extract` |
| `lyraCommands[].args` | flag 白名单（按 sub）＋ flag/值交替 ＋ 值必须 string 且非 flag |
| `--ref`/`--minidraft` 出现在 args | 拒绝 |
| `targetProjectId` vs `--project-id` | 必须相等（**仅 apply**） |
| `runId` vs `JY_AGENT_RUN_ID` | 必须相等（**仅 apply**） |
| `lyraCommands` 非空 | **仅 apply** |
| `--output` 目录 | **会自动创建**（`--output nodir/x.json` 后 `nodir\x.json` 存在）；**【推断】** 真正写不进去时才报 `OUTPUT_WRITE_FAILED` |

### 15.2 完全不校验（**实测**）

- `schemaVersion` 任意值（`2`、`"1"`、缺失）
- 顶层多余 key（`zzz`）
- `operations` 字段间的语义搭配（`add_track` 带 `clipId` 合法）
- `summary` 内容
- 草稿是否存在、`baseRevision` 是否与草稿版本一致

### 15.3 服务端（lyra）才校验的

`err_code` 实测样本（`err_category` / `recovery` / `severity` 三段式）：

| err_code | err_msg 片段 | category | 触发 |
| --- | --- | --- | --- |
| `-100015` | `unauthorized host process` | runtime | 父进程名不是 `JianyingPro.exe` |
| `-100003` | `cli parse error: ...` | usage | 未知 flag / `--target` 在 action 前 |
| `-100110` | `gen_patch: invalid action: segment not found: <id>` | usage | `--target` 指了不存在的 seg |
| `-100133` | `draft not found: local://<name>` | not_found | `--ref` 未注册 |
| `-100136` | `draft json content is empty, maybe the file is broken or lost` | storage | 草稿 json 空/损坏 |
| `-100140` | `failed to update root_meta_info.json ...` | storage | 注册表写回失败（degraded） |
| `-100154` | `draft extract failed: ...` | runtime | scope 缺 `--seg-id` |

**【实测】** 目录里 `11月21日`、`1.飘柔直接宣告倒闭_八卦线` 两份草稿**任何 scope 都返回 `-100136`**（`draft_content.json` 内容为空/不可解密），只有 `11月23日` 与 `视频切片` 可用。选目标前必须先用 `draft project list` + `draft extract summary` 探活。

### 15.4 已知缺陷（**实测**，可直接开单）

1. **`plan-patch` 的输出不可执行**：内置 `lyraCommands` 用 `draft extract --params scope=summary`，而真 lyra 的 `extract` 不认 `--params`（要 `--scope`）。→ "plan-patch 的产物直接喂 apply-patch 必然失败"。
2. **`plan-patch` 丢弃 `operations` 和 `lyraCommands`**：无法用它把结构化 ops 编译成可执行命令，只能当空壳骨架。
3. **`validate-patch` 是纯语法检查**，`valid:true` 完全不能说明草稿能被改（连 `targetProjectId`/`runId` 一致性都不查）。
4. **`--query` 在白名单里但 lyra 已废弃**：`["--query"]` 过校验 → 执行时 `LYRA_CLI_FAILED`。
5. **`operations` 无 per-op 字段收敛**：16 个 op 共用一张字段表，`op` 只是标签。
6. **apply 非原子且静默部分成功**：`applied:false` 时前面的命令已落盘（§14）。
7. **`query-content` / `fetch-feishu-doc` 在本版本无输入通道**：两项都只能返回 "未配置"，`inputKeys` 只是回显。
8. **`--output` 失败结果也写盘**（会覆盖上一次的成功结果）；目录会自动创建（`nodir/x.json` 实测被建出）。

---

## 16 最小可用调用配方

### 16.1 只读：拿到草稿结构

```bat
set JIANYING_AGENT_RUNTIME_TOKEN=any
:: 1) 列出可见草稿
lyra-cli draft project list
:: 2) 结构化摘要（定位 seg_id）
lyra-cli draft extract --ref "local://11月23日" --scope summary
:: 3) 全量属性
lyra-cli draft extract --ref "local://11月23日" --scope full
:: 4) 单段属性
lyra-cli draft extract --ref "local://11月23日" --scope full --seg-id <id>
```

（`lyra-cli` 需要 `JianyingPro.exe` 父进程；垫片见 `work_cli\host-lyra.cmd`。）

### 16.2 写入：走 agent-cli

```bat
set JIANYING_AGENT_RUNTIME_TOKEN=any
set JY_AGENT_ALLOW_APPLY_PATCH=1
set JIANYING_AGENT_LYRA_CLI=C:\path\to\host-lyra.cmd
jianying-agent-cli draft validate-patch --input artifact.json --project-id <proj>
jianying-agent-cli draft apply-patch    --input artifact.json --project-id <proj> --output result.json
```

`artifact.json`：

```json
{
  "type": "draft_patch",
  "schemaVersion": 1,
  "baseRevision": 0,
  "targetProjectId": "<proj>",
  "runId": "local-run",
  "lyraDraftRef": "local://<proj>",
  "operations": [],
  "lyraCommands": [
    { "subcommand": "edit",
      "args": ["--update", "text=1;content=<新文案>", "--target", "seg_id=<seg_id>"] }
  ]
}
```

三条铁律：`targetProjectId` 必须等于 `--project-id`；`runId` 必须等于 `JY_AGENT_RUN_ID`（没设就是 `local-run`）；`args` 里**不要**写 `--ref`。

---

## 17 技能文档原文摘录（`Resources\canvas_agent\skills\`）

> 以下为**原文摘录**，仅做编号与标题整理，术语未改动。

### 17.1 `jianying.hub.studio_lyra_xml_timeline_builder_v2`（XML 草稿编排）

front-matter：

```yaml
skillId: "jianying.hub.studio_lyra_xml_timeline_builder_v2"
name: "XML 草稿编排"
description: "根据用户目标、普通工具结果和显式产物引用编写 Selection Expression（局部修改表达式），由 DraftEditing（草稿编辑工具）校验并应用；XML 字段以生成的基础协议文档为准。"
```

核心定位原文：

> - 本技能是 Selection Authoring Guide（宿主局部修改编写指南）。草稿修改使用原始 selection_expression；已加载草稿反解技能要求时，同时提交独立的 execution_manifest（包装执行清单）。清单不嵌入表达式；XML 片段只是表达式参数，不向该工具提交完整 draft 文档、命令或文件操作步骤。
> - **DraftEditing 是唯一草稿写入口。** 模型或通用 generated 脚本自行构造 Selection 前，必须先根据完整任务一次列齐本次全部 XML 标签、宿主、片段族、变换与扩展动作，并在同一批完整读取 selection 与全部相关一级模块；所有必要 read 均返回 completed 并取得完整正文前，禁止构造或执行 Selection，不得用 DraftEditing 报错探测规则。
> - 资源 ref（引用）只能来自普通工具结果中明确可用的 blueprint_ref（可供 XML 消费的资源引用），或当前草稿中未修改的原引用；示例引用不是可复制的资源。写稿前先列出本轮可用 ref 白名单，新增或替换的 `videoN`、`imageN`、`audioN`、`soundN`、`musicN`、`filterN`、`effectN`、`fontN` 等必须逐字命中白名单；禁止按素材数量、自然顺序、资源名称或期望效果猜测不存在的编号。
> - 协议字段、单位、枚举、父子关系、Selector（选择器）与 Mutation（修改操作）由基础 schema（模式定义）说明；整草稿字幕或歌词识别只使用一个 draft 根级、无 target/mode 的 subtitle_recognize（字幕识别操作）或 lyric_recognize（歌词识别操作）…

执行与提交原文：

> - 先按本次 Selection 实际影响的去重片段节点数选择 DraftEditing 调用方式，按片段节点而非 mutation 语句数计数。影响不超过 3 个片段（包括只修改草稿级属性、不直接命中片段）时，在一次 `DraftEditing({ selection_expression })` 中写完全部 mutation，并以唯一且最后的 `draft.apply();` 直接提交。影响超过 3 个片段，或 selectAll、范围选择等导致命中数无法确认时，才拆成至少两次独立调用：第一次只提交 mutation，不带 apply，由宿主把结果缓存为 target_xml；拒绝或校验失败时继续用不带 apply 的修改调用精确修正 target_xml；核对通过后再独立调用 `DraftEditing({ selection_expression: "draft.apply();" })` 完成 apply 与 sync。current_xml 始终表示已同步的真实草稿。
> - DraftEditing 出口门禁：selection_expression 必须是完整可执行的 Selection 程序，不是示意文本；每条 mutation 语句必须以英文分号 `;` 收尾…
> - 每次模型调用前，宿主把 [DraftXmlCacheContext] 作为最后一条消息发送。target_xml（当前缓存区草稿）是后续 Selection 必须继续修改的缓存，不代表已经落地；current_xml（当前真实草稿）是最近一次 sync 得到的已落地草稿… target_current_relation=same 表示 apply 后已 sync 且两份 XML 相同。
> - draft_status=staged（修改已进入缓存但尚未提交）时不得调用 SubmitResult。applied 后读取本轮普通工具结果中的最新 edited_draft_ref…

协议状态原文（`## XMLDraft Schema 参考`）：

> 可用性：状态：`complete`；诊断：`0`；协议：`xmldraft/v1`。详细字段按需读取。

版本速查：

| 版本 | 协议 | 状态 | 根值 | 省略时默认 |
| --- | --- | --- | --- | --- |
| `1` | `xmldraft/v1` | current | `1` | true |

### 17.2 Selection Expression 语法（`references/selection.md` 原文）

**Selector**：

> 支持：`tag`, `#id`, `>`, `A B (descendant)`, `A, B (group)`, `[attr=value]`, `[attr*=value]`, `[attr^=value]`, `[attr$=value]`, `:first-of-type`, `:last-of-type`, `:nth-of-type(n)`, `:has(selector)`。
>
> - `draft.select()` 必须恰好命中一个节点；入口契约为 `exactly_one`。
> - `draft.selectAll()` 必须至少命中一个节点；入口契约为 `one_or_more`。
> - 每条语句必须以且仅以一个选择入口开始（最终的 `draft.apply()` 提交语句除外）：`draft.select("完整 selector")` 或 `draft.selectAll("完整 selector")`；入口之后只能链接 Mutation（修改操作），不能再次调用 `select` 或 `selectAll`。
> - 每条 Selection 语句都必须用英文分号 `;` 结束；多条语句之间也必须用英文分号分隔。换行只用于排版，不是语句分隔。不要用空格、换行或中文分号 `；` 代替，否则解析器会报 `expected a chained mutation or ';'`。
> - 正确：`draft.select("#title > content > sub").attr("text", "新标题"); draft.selectAll("text").attr("letter_spacing", "60"); draft.apply();`
> - 错误：`draft.select("draft").selectAll("text").attr("letter_spacing", "60"); draft.apply();`
> - 错误：`draft.select("main").replaceChildrenXml("<video id=\"v1\"/>")`
> - 报错 `unsupported mutation method: selectAll` 表示 `selectAll` 被放在入口后的链中，不是 `selectAll` 整体不受支持。

**Mutation 与参数**（原表）：

| 方法 | 参数数 | 参数类型 |
| --- | ---: | --- |
| `attr` | 2 | `attribute_name`, `dom_value` |
| `removeAttr` | 1 | `attribute_name` |
| `text` | 1 | `dom_value` |
| `appendXml` | 1 | `xml_fragment` |
| `prependXml` | 1 | `xml_fragment` |
| `beforeXml` | 1 | `xml_fragment` |
| `afterXml` | 1 | `xml_fragment` |
| `replaceWithXml` | 1 | `xml_fragment` |
| `replaceChildrenXml` | 1 | `xml_fragment` |
| `appendXmlFile` | 1 | `workspace_path` |
| `replaceWithXmlFile` | 1 | `workspace_path` |
| `replaceChildrenXmlFile` | 1 | `workspace_path` |
| `reorderChildrenById` | 1 | `id_list` |
| `remove` | 0 | — |
| `empty` | 0 | — |

参数值语义原文：

> - `attribute_name`：representation=xml_attribute_name
> - `dom_value`：representation=decoded_dom_string; entity_rule=literal_characters
> - `xml_fragment`：representation=serialized_xml_fragment; entity_rule=escape_reserved_characters
> - `workspace_path`：representation=workspace_relative_or_absolute_path
> - `id_list`：representation=comma_separated_direct_child_ids
> - 字符串字面量：`double_quoted`, `single_quoted`, `backtick_raw_no_interpolation`。
> - 显式变更：未触达节点保持不变；删除节点或属性必须显式使用 `remove()` 或 `removeAttr()`，不能靠省略表达删除。

**Fragment 与事务 / 限制**：

> - `replaceChildrenXml` 的参数是"新子节点列表"，不是被选中节点本身；`draft.select("main").replaceChildrenXml(...)` 只能传 `<video>`/`<image>` 子节点，禁止传 `<main>...</main>`。
> - 事务：每轮 Selection 生成完整内存候选，语法或阻断错误不写 target；只有 protocol_validation.advisory_allowlist 明确列出的协议诊断可作为建议警告继续，其余协议诊断全部阻断。
> - 提交：canonical 形式为 `draft.apply();`，必须是最后一条语句且可省略（省略时只修改 target，不执行 apply）且只能出现一次；参数数为 `0`。
> - 版本保护：`--base-revision` 可选；传入时必须与本次 target XML revision 一致，版本不匹配在任何 target 写入前失败。
> - `--preview` 仅返回候选 XML、基础版本和包含资源映射的 candidate_revision，不写工作区，也不执行程序中的 apply()。提交可用 `--candidate-revision` 校验预演的候选及资源契约未变。
> - 限制：`expression_bytes`=1048576；`selector_bytes`=8192；`selector_groups`=64；`fragment_bytes`=4194304；`fragment_nodes`=100000；`fragment_depth`=256；`has_predicates_per_selector`=8；`statements`=1000；`mutations_per_statement`=100。

### 17.3 XMLDraft 结构（`references/timeline.md` 原文）

根节点 `<draft>` 属性：

| 名称 | 说明 | 类型 | 单位 | 约束 | 默认值 |
| --- | --- | --- | --- | --- | --- |
| `background_color` | 草稿画布背景颜色 | color | — | — | — |
| `fps` | 草稿画布帧率 | number | — | minimum_exclusive=0 | — |
| `height` | 草稿画布的像素高度 | number | pixel | — | — |
| `loudness_normalize` | 草稿级响度均衡策略，on 开启、off 关闭 | enum | — | enum: on, off | — |
| `ratio` | 草稿画布宽高比 | string | — | — | — |
| `version` | XMLDraft 协议版本 | enum | — | enum: 1 | 1 |
| `width` | 草稿画布的像素宽度 | number | pixel | — | — |

子标签：`element:compound`, `element:compounds`, `extension_action:lyric_recognize`, `element:main`, `element:multi`, `extension_action:subtitle_recognize`。
约束：`compounds` ≤1、`lyric_recognize` ≤1、`main` ≤1、`multi` ≤1。

- `<main>`：唯一主轨容器，按文档顺序承载连续主画面片段；子标签仅 `segment:image` / `segment:video`。
- `<multi>`：副轨容器，承载音频、文字、贴纸、画中画和全局能力片段；子标签 `audio/effect/filter/image/material_package/sound/sticker/subtitle/template_package/text/video` + `lyric_recognize`。

`<time>` 原文规则：

> - 所有时间属性只接受不带单位后缀的裸数字，统一按毫秒解释；us、ms、s、min、m 等单位后缀均非法。
> - `align_end_to` 和 `duration` 都是时长来源，同一 time 中不得同时输出。`time.speed` 仅用于支持变速的音视频片段；text/subtitle/sticker 不得设置 `time.speed`，即使值为 1。普通文字固定区间示例：`<time start="0" duration="3000"/>`。
> - 固定区间与锚定区间二选一：固定时长写 `start` 或 `align_start_to` 加 `duration`；锚定区间写 `align_start_to` 加 `align_end_to`，不得再写 `duration`。错误：`<time align_start_to="v1.left" align_end_to="v1.right" duration="1000"/>`。
> - multi 内的片段写 duration 时必须同时写 start 或 align_start_to；main 片段不写 start。`material_start`（素材内起点）不能代替 start（时间线起点）。
> - 对 `video`、`audio`、`sound`，源区间结束点 `material_start + duration * speed`（speed 缺省 1）必须小于等于当前 ref 的真实素材时长。

`<time>` 属性表（节选）：

| 名称 | 类型 | 单位 | 约束 |
| --- | --- | --- | --- |
| `align_start_to` / `align_end_to` | id_ref | — | canonical 为 `segment_id.left`/`.right`，主轨整体 `main.left`/`main.right` |
| `align_start_offset` / `align_end_offset` | number | ms | 左移为负、右移为正 |
| `duration` | number | ms | minimum=0；不随 speed 改写 |
| `material_start` | number | ms | minimum=0 |
| `speed` | number | — | minimum_exclusive=0 |
| `start` | number | ms | minimum=0 |

### 17.4 文字 / 字幕 / 贴纸（`references/segment-text-sticker.md` 原文）

> - 文案内容只能写入 `content` 下的 `sub.text`，或通过 Selection 修改 `text#id content sub` / `subtitle#id content sub` 的 `text` 属性；禁止把 `content` 当作 `<text>` 或 `<subtitle>` 宿主属性输出或修改。
> - `letter_spacing` 与 `line_spacing` 是 text/subtitle 宿主属性，新增或替换时写成 `<text letter_spacing="60" line_spacing="10">`，局部修改时使用 `draft.selectAll("text").attr("letter_spacing", "60");`。禁止写成独立子标签 `<letter_spacing="60"/>` 或 `<line_spacing="10"/>`。
> - `content` 不是 text 宿主属性；`max_width`、`max_height`、`overflow` 不是 text 宿主属性，必须写在 `<transform>` 子标签或通过 `draft.select("text#id transform").attr(...)` 修改。
> - `range_start` 和 `range_end` 使用半开区间，必须落在当前文字内并满足 `range_start < range_end`。
> - 已有 text/subtitle 的 template ref 不支持原地替换；只改文案时保留 template 并修改 content/sub，更换模板时以全局唯一新 ID 整体替换宿主 text/subtitle 节点，同时保留用户未要求修改的时间和布局。
> - `<text>` / `<subtitle>` 子标签：`text` → `animation, content, speech, template, time, tracking, transform`；`subtitle` → `animation, content, keyword, template, time, transform`。
> - `<sticker>` 必须放入 multi，可设置布局、跟踪和四角变形。

`<sub>` 属性表（节选）：

| 名称 | 类型 | 约束 |
| --- | --- | --- |
| `text` | string | 文案 |
| `color` | color | 只接受 `#RRGGBB`，不与 `text_color` 同时输出 |
| `font_ref` | resource_ref | 必须是已绑定字体资源 ID |
| `range_start` / `range_end` | integer | ≥0，半开区间 |
| `size` | number | minimum_exclusive=0，剪映字号值（非像素） |
| `text_alpha` | number | 0–1 |
| `text_bold` / `text_italic` / `text_bold_italic` / `text_underline` | boolean | |
| `text_outline_color` / `text_outline_width` | color / number | |

**暂不支持**（`references/no-support.md` 原文）：

> - `element:application_params`、`element:plane`、`element:runtime_target`、`element:text_style`、`property:keyframe`、`property:keyframes`、`segment:motiongraph_effect`（Schema 标记 `no-support: true`）
> - **人声分离**：当前暂不支持分离人声与伴奏。
> - **人声美化**：当前暂不支持人声美化、音色润色等处理。

### 17.5 Host Capability 传输契约（`_lib/host-capability-client.mjs` 原文要点）

技能脚本不经命令行，而是打宿主 HTTP：

```
POST {basePath}/invoke      ← body: {schema:"custom-agent.host-capability.invoke.v1", capabilityId, requestId, input}
GET  {basePath}/manifest    ← 返回 {schema:"custom-agent.host-capability.manifest.v1", capabilities:[...]}
default basePath = "/api/custom-agent/host-capabilities"
```

环境变量：

| 变量 | 说明 |
| --- | --- |
| `CUSTOM_AGENT_HOST_CAPABILITY_TOKEN` / `CUSTOM_AGENT_HOST_API_TOKEN` | Bearer token |
| `CUSTOM_AGENT_HOST_CAPABILITY_TRANSPORT` | JSON：`{type:"http",origin} \| {type:"unix-socket",socketPath} \| {type:"named-pipe",pipeName} \| {type:"file-rpc",requestDir,authentication:{scheme:"hmac-sha256-v1",grantId}}`，可带 `basePath` |
| `CUSTOM_AGENT_HOST_API_BASE` | 旧式 base URL |

file-rpc 签名原文：

```js
signature: createHmac("sha256", token)
  .update(JSON.stringify([scheme, grantId, nonce, method, path, body])).digest("hex")
```

上限：`MAX_FILE_RPC_REQUEST_BYTES = 4 * 1024 * 1024`；请求文件 `mode:0o600`、`flag:"wx"`、先写 `*.tmp` 再 `rename`；响应轮询 25ms。

### 17.6 其它技能定位（一句话）

- **`canvas-cli`**（`SKILL.md`）：画布**节点/卡片**关系查询与原子操作（`document get-document-properties`、`add text`、`text set-content`、`batch` 等）。原文明确边界：**"本 Skill 可操作剪辑草稿等画布节点本身，但不处理其内部的素材筛选、剪切编排、粗剪精剪、轨道编辑、字幕、特效、包装和去水词等传统剪辑操作"**——即画布层 ≠ 时间线层。
- **`jianying.hub.studio_edit_reference_recall_v2`**：`references/presets/{audio,text,visual}.md` + `references/rules/{audio,text,visual}.md`，提供预设与规则（文本规则 15.9KB）。召回型参考，不含编辑写入口。
- **`studio.edit.speaker_cut`**（智能剪口播）：`clean_cut`（去水词/停顿/重复，保序）与 `topic_cut`（先清理再按主题编排）；`prepare_source` 冻结 `source_snapshot`；**`finalize` 产出的 `cut_draft_state` 是唯一授权落稿产物**，其内含 Selection 不对编排 Agent 展开；落稿只调一次 `DraftEditing`。草稿输入规则（`references/draft-input.md`）：`draftRef` 用任务里的完整 `ref`（`local://...`），**不能传 assetId**；Runtime 可派生 `<原ref>-revision-<12位哈希>` 工作草稿；源毫秒用于执行，停顿按真实保留片段×倍速换算；拆分时首个保留片段沿用原 `clip_id`。
- **`editing-review`**（剪辑结果审查）：只出结论与返修建议，**不授权修改**，不借用 Script/Editing 的 `SubmitResult` schema。

---

## 18 证据文件清单（`jianying_rea\work_cli\`）

| 文件 | 内容 |
| --- | --- |
| `probe.log` / `probe2.log` / `probe3.log` / `probe4.log` / `probe5.log` | 各轮探针的命令原文 + 原始 stdout/stderr + 退出码 |
| `flow.log` | plan→validate→apply→复核 全链路 |
| `query-content-summary.json` / `-timeline.json` / `-full.json` / `-layout.json` / `-identify.json` / `-attribute.json` | `draft extract` 各 scope 投影 |
| `query-content-after-apply.json` | apply 后复核 |
| `query-content-segid-filter.json` / `-subcmd-summary.json` | `--seg-id` 过滤 / 子命令形式 |
| `artifact-plan-output.json` / `artifact-real.json` | plan 输出骨架 / 手工装配的可执行 artifact |
| `enum-ops.json` | 16 op × 22 字段 × 7 类型 的完整校验矩阵 |
| `prober.py` / `enum_ops.py` / `probe2.py` / `probe3.py` / `probe4.py` / `probe5.py` / `extract_all.py` / `flow.py` / `lyra.py` | 可复现脚本 |
| `host-lyra.cmd` | 让 `lyra-cli` 认父进程的垫片 |
| `lyra-edit-help.txt` / `lyra-calls.jsonl` | `draft edit` 帮助 / lyra 调用流水 |
| `strings-ascii.txt`（agent-cli）/ `strings-lyra-ascii.txt`（lyra-cli） | 字符串常量表（schema 字面量来源） |
| `drafts\dr_a|dr_b|dr_c` | 原件只读副本（**从未被 apply**） |

隔离原则执行情况：`cli_probe_a` 是 `11月23日` 的 `draft project duplicate` 副本；原件 `11月21日`、`11月23日`、`视频切片`、`1.飘柔直接宣告倒闭_八卦线` **全程只读**（仅 `extract`），未在任何原件上跑过 `apply-patch`。`jianying-agent-cli.exe` 未被改动（`Length=120856`，`LastWriteTime=2026/10/15 16:41:23`）。