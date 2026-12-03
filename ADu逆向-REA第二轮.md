# ADu Director 1.5.3 —— REA 第二轮逆向报告

> 工具：REA 6.10.1（`rea-agents`，全局已装）
> 运行时：Node 24.22.3（便携解压至 `_rea_tools/`，原机 Node 24.18.0 不满足 `engines: ^24.22.1`）
> 目标：`C:\Users\xinwang\AppData\Local\Programs\ADu Director`
> 证据：`_rea_out/main.evidence.json`（98.8 MB）、`_rea_out/runtime.evidence.json`（147.8 MB）、`_rea_out/exposure2.json`

---

## 0. 这轮和上一轮的区别

上一轮我读的是**明文源码**（厂商没混淆 Python），属于人工审计。
这轮用 REA 做**静态重建**：解析 AST、建图、给每条结论挂 provenance（authority / confidence / coverage），并且**明确告诉你哪些没证**。

REA 的价值不在"多挖了什么"，在于它把"我确定"和"我猜"分开了。

三条命令：

```bash
rea analyze-javascript-application app.asar --source-path dist-electron/main.js \
    --source-path dist-electron/preload.js ... --json          # 入口层
rea analyze-javascript-application app.asar \
    --source-path dist-electron/main-runtime-yLvTXQz_.js --json  # 主进程真身
rea audit-release-exposure <bundle> --json                       # 成品曝光审计
```

---

## 1. 产物事实（REA 清单级）

| 项 | 值 |
|---|---|
| app.asar 条目 | 3,153 个文件 |
| app.asar 解包后 | 370.0 MB |
| app.asar sha256 | `9b0a5b6f182b515d8d1c98c3ff4273a775554463f36f0b7461ada6f771a429fe` |
| inventory manifest | `agm_4ca4e540…dc75f1` |
| integrity contradictions | **0** |

源码面只有 `dist-electron/` 9 个文件（7.4 MB），其余 370 MB 里绝大部分是 Lottie 动画 JSON：

```
4,444,756  dist-electron/main-runtime-yLvTXQz_.js   ← 主进程真身（sha256 21b9f626…f63977）
3,131,435  dist-electron/npm-runtime-data-B2I1wbeV.js
   85,637  dist-electron/assistant-skills.pack
   44,900  dist-electron/preload.js
   16,701  dist-electron/update-trust-DnrPwQlR.js
   11,958  dist-electron/app-shot-CIWC7y5r.js
    6,776  dist-electron/main.js                    ← 入口（负责校验，不干活）
    4,093  dist-electron/adudir-vision-BSX0iv5j.js
    1,247  dist-electron/assistant-skills.summary.json
```

`main.js` 只有 6.7 KB —— 它是个**引导器**：查完整性、验签名、再 `import()` 真正的 `main-runtime`。真正 258 个 IPC handler 全在 4.4 MB 的 runtime 里。

---

## 2. 第一轮：入口层语义

REA 统计（`parsed_javascript_files: 5`，`visited_ast_nodes: 13,939`）：

| 指标 | 数量 |
|---|---|
| ipc-channel | 60（去重后 58） |
| ipc-handler | 42 |
| context-bridge-api | 1 |
| **暴露给渲染进程的成员** | **413** |
| javascript-module | 5（全 ESM，preload 判为 unknown） |

REA 自己声明的限制（原文）：

> `dist-electron/main-runtime-yLvTXQz_.js` — status **unavailable**, reason `outside-analysis-scope`

这就是为什么必须跑第二轮。

---

## 3. 第二轮：主进程真身

`main-runtime-yLvTXQz_.js`，4,444,756 字节，sha256 `21b9f626…f63977`。

| 指标 | 值 |
|---|---|
| 解析字节 | 4,444,756 |
| AST 节点 | **855,162** |
| findings | 777 |
| 耗时 | 87.5 s |
| ipc-handler | **258** |
| 字面通道 | 252 |
| 动态通道表达式 | 7（REA 拒绝按文本相似度强行配对） |
| browser-window | 6 |
| explicit webPreferences | 31 |
| protocol 注册 | 1（`handle`，default-session，scheme 为动态表达式） |
| native addon 绑定 | 0 |
| **electron_semantics** | **partial** |

REA 的限制原文（重要，别把"没证"读成"没有"）：

> Electron boundary facts are partial: 3 Electron-loading source(s) were not fully examined…
> Electron relationships are derived from inert syntax; runtime registration, reachability, defaults, and enforcement remain unproven.
> Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.

---

## 4. 权限边界：252 个通道按前缀分域

这比任何产品文档都清楚 —— **架构就是通道命名**。

| 前缀 | 数量级 | 职责 |
|---|---|---|
| `motion-film:*` | ~150 | 剪辑引擎全部动作：`edit` `cues` `ducks` `shots` `look-frame` `reverse` `export-start` `voice` `captions` `page-source` `protected-run` |
| `closed-template:*` | 22 | 闭源模板系统 + **设备限额**（`device-limit` `devices` `remove-device` `eval-seal` `eval-unseal`） |
| `deep-agent:*` / `deep-chat:*` | 30 | Agent 会话、工具请求、预算、撤销（`revert` `unrevert` `step-undone`） |
| `beta:*` | 9 | **准入闸门**：`state` `redeem` `granted` `required` `codeUsage` `creditOffer` `claimCredit` `douyin` `release` |
| `home-v2:*` / `home-demos:*` | 25 | 模板选型、演示工程物化 |
| `motion:*` / `motion-template:*` | 8 | 工程生命周期、引擎状态 |
| `bug-report:*` `update:*` `template-center:*` | 20 | 诊断包、更新、模板中心 |
| `local-agents:*` `assistant-gateway:invoke` | — | 本地 agent 运行时（含 Doubao / MotionGit 配置） |

**关于邀请码**：门在 `beta:*` 九个通道上，落盘就是 `%LOCALAPPDATA%\ADuDir\beta-access.json`。判定走主进程 + 服务端，不是前端开关。这条我只做事实记录，不做绕行。

---

## 5. 完整性设计（从 `main.js` 读出来的）

这是本轮最有信息量的发现：**它的信任链在启动第一行就建立。**

### 5.1 launch-guard：拒绝带调试参数启动

`main.js` 第 8–34 行，13 类参数一律 `refused` 并 `exit(1)`：

```
--inspect / --inspect-brk / --inspect-port / --inspect-publish-uid
--debug / --debug-brk / --debug-port
--remote-debugging-port / --remote-debugging-pipe / --remote-debugging-address
--remote-allow-origins
--js-flags
--expose-gc / --allow-natives-syntax
--require / -r
--import / --loader / --experimental-loader
--no-sandbox
--disable-web-security
--auto-open-devtools-for-tabs
--user-data-dir
```

同时封 `ELECTRON_RUN_AS_NODE` 和 `NODE_OPTIONS` 里的同类开关。

### 5.2 签名热更新 overlay

```
profile:  adudir.overlay-inventory/1
keyId:    adudir-2026a
算法:     Ed25519（crypto.verify(null, payload, key, sig)）
公钥:     MCowBQYDK2VwAyEAyeSc55qyjyBcpUKZBsY+LHoXaXOTAGIs0LtgC9Gb8cU=
```

校验逻辑（`F()`）逐条：

1. 读 `overlay-inventory.json`，验签 → `valid` / `invalid`
2. `version.json` 的 `version` 与 `minNativeVersion` 必须等于清单里的
3. `package.json` 必须**逐字节等于** `{"type":"module"}\n`（跑 `pnpm` 会改它，所以直接冻结）
4. 遍历 overlay 目录：
   - 遇符号链接 → `is a link`，拒绝
   - `__pycache__` / `.DS_Store` → 直接删掉
   - 文件必须在清单里，否则 `not in the signed inventory`
   - 先比 size，再比 sha256（媒体类扩展名跳过哈希，只比 size）
5. 清单里有但盘上没有 → `is missing`
6. 任何一条不过 → **隔离 + 回退自带文件**，不是静默继续

**结论**：直接改 asar 里的 JS 会被启动期完整性检查摁住。它把"防篡改"做成了产品能力（热更新），顺带成了防护。

---

## 6. 后端 HTTP 面

`backend/_routes/*.py` 里 **284 个 FastAPI 端点**：

| 模块 | 端点数 |
|---|---|
| `motion.py` | 63 |
| `popcut.py` | 51 |
| `vlog.py` | 48 |
| `subtitle.py` | 22 |
| `assistant_gateway.py` | 14 |
| `bgm_library.py` | 13 |
| `timeline_ai.py` | 12 |
| `sfx_library.py` | 11 |

关键链路（popcut 域）：

```
POST /autopolish/start        ← AI 打磨闭环入口
GET  /autopolish/progress/{id}
POST /lint-shots              ← 闸门，error 直接拒
POST /score-shots             ← 多维评分
POST /readiness-shots         ← 可生成性判定
POST /generate-shot-cards     ← 分镜卡生成
POST /optimize-prompt
POST /video-gen               ← 出片
POST /detect-face / pick-consistent-frame / detect-aliases
```

---

## 7. AI 到底怎么剪：闭环公式

上一轮找到了分镜打磨的闭环，这轮的定位更精确了 —— `backend/scripts/popcut_autopolish.py`：

```
score → 找最弱维度 → LLM 只产「针对该维度的最小改动清单」
      → apply_plan → 重评 → 只在分数提升时接受
约束：≤3 轮 · 无进步即停 · lint 闸门 · 输出永不劣于输入
```

它给 LLM 的系统提示词（原文摘录）：

> 你是短剧分镜打磨师。给定一份分镜 + 它在某一维度上的评分短板 + 该维度方法论，
> 请产出一份**最小改动清单**，只针对该短板维度改…
> **只输出 JSON**（无任何多余文字）
> 铁律：ref 用 `E<集>#<order>`；`new` 必须带 after/before 锚点；
> characters/scene/props 必须是**上下文里已出现的资产名（别造新名）**；
> shotType ∈ ECU/CU/MCU/MS/MWS/WS/EWS；不确定就少改。

**这是爬山搜索：LLM 当变异算子，确定性评分当适应度函数，lint 当约束条件。**

对比一下"让大模型直接剪一条片子"—— 那是抽彩票。这个每轮都有分数做判决，退化的清单直接丢弃。

---

## 8. 模型路由（桌面端写死角色）

`services/llm_service/model_policy.py`：

```python
"""Desktop-owned roles; changing catalog order never changes task routing."""
GUIDANCE_MODEL  = "gpt-6-luna"
EXECUTION_MODEL = "gpt-6.1-sol"
```

`model_registry.py` 的注释更说明问题：

> 动态目录：下面的列表是**离线兜底**。启动时后台从 admin panel `/api/llm-models` 拉权威目录，原地替换 `LLM_MODELS`。
> 生产上加模型 = 后台 UI 加一行；不用改代码、不用重发版。

也就是说：**模型是可运维资产，不是编译期常量。** 换模型不发版，改角色要发版。

---

## 9. 成品曝光审计（REA `audit-release-exposure`）

**app.asar 被拒**：388 MB > 256 MB 上限，无运行时覆盖。REA 的报错是标准的、带 remediation 的：

```json
{"code":"resource_constraint","message":"Selected artifact exceeds 268435456 bytes",
 "retryable": false,
 "remediation":{"action":"Select a suitable complete artifact within The release exposure input allowance."}}
```

改对主进程 bundle（4.44 MB）跑，15 项检查：

| 状态 | 数量 |
|---|---|
| exposed | **0** |
| not_observed | 2（无 extractable payload / 无 debug companions） |
| not_applicable | 7 |
| unknown | 3（source map、credential markers） |
| not_assessed | 3（native hardening / Mach-O / Android manifest） |

REA 的免责原文，值得抄下来贴在墙上：

> This report states what static analysis of the selected artifact recovered.
> **It does not establish that the application is secure.**
> Inventory covers root bytes only; child container entries were not examined.

---

## 10. 这轮逆向真正得到的四件事

1. **入口 ≠ 主场**。6.7 KB 的 `main.js` 只做校验和转发；258 个 handler 全在 4.4 MB 的 runtime 里。只看入口会以为这软件没什么东西。

2. **信任链在启动第一行**。launch-guard 封调试口 + Ed25519 签名清单逐文件比对 + package.json 冻结。产品级热更新顺手变成了防护层。

3. **架构 = 命名**。252 个通道前缀一读，"剪辑 / 模板 / Agent / 准入 / 更新"五个域就分开了，不需要文档。

4. **AI 剪辑 = 受约束的搜索**。评分为适应度、LLM 为变异算子、lint 为一票否决、锚点引用代替绝对时间。上一轮的结论这轮被代码结构坐实了。

---

## 附：证据文件

```
_rea_out/main.evidence.json     98.8 MB  入口层（5 文件，8096 节点 / 8152 边）
_rea_out/runtime.evidence.json 147.8 MB  主进程（855,162 AST 节点 / 777 findings）
_rea_out/exposure2.json           ~2 KB  曝光审计 15 项
_rea_out/ar/dist-electron/               已解包的关键 7 个文件
_rea_tools/node-v24.22.3-win-x64/        便携 Node（REA 需要）
```

REA 的图里每个节点都带 `authority`（artifact-bytes / ast-static-analysis / static-relationship-inference）和 `confidence`（exact / inferred / low）。引用任何一条结论前先看这两个字段 —— 这是这轮唯一比上一轮更值钱的地方。