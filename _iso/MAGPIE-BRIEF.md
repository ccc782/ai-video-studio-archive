# magpie 速览

> `https://github.com/yetone/magpie` · MIT · Go · 40,354 stars · 创建于 2026-09-23（两个月）
> 本地副本：`_iso/_upstream/magpie/`，10,869 文件 / 166 MB
> 读法：README + AGENTS.md + docs/subsystems 目录结构 + 定向 grep。未编译、未运行。

---

## 1. 它是什么

**一个本地网关，让任何 AI 编程 agent 用任何模型。**

一句话产品定义（README 原话）：

> Every agent's model. One place. Claude Code on Kimi. Codex on DeepSeek. Gemini CLI on GLM. OpenCode on your ChatGPT plan.

三层结构：

```
agent（80+ 种） → 本地网关 127.0.0.1:3425 → provider（API key / 订阅 / 本地模型）
```

网关**同时说四种协议**并在它们之间翻译：OpenAI Chat、OpenAI Responses、Anthropic Messages、Gemini。流式、工具调用、reasoning 都覆盖。

对 agent 的接入方式是**改它自己的配置文件里那一个 key**，不是塞一个 SDK 进去。注释、顺序、格式保持原样，原子写。

---

## 2. 规模：这跟前面那批不是一个量级

| 包 | Go 文件 | 行数 |
|---|---|---|
| `internal/gateway` | 1,793 | **396,437** |
| `internal/provider` | 1,061 | 216,659 |
| `internal/agent` | 707 | 158,433 |
| `internal/gui` | 720 | 95,136 |
| `internal/library` | 347 | 88,770 |
| `internal/sessions` | 359 | 72,441 |
| `internal/cli` | 249 | 43,185 |
| `internal/usage` | 221 | 37,537 |
| `internal/plugin` | 160 | 32,682 |
| `internal/davsync` | 75 | 17,083 |
| 其余 ~80 个包 | — | — |

单文件最大：`gateway.go` 500 KB、`claude_subscription.go` 314 KB、`fallback.go` 200 KB、`codex_backend.go` 178 KB、`routing.go` 131 KB。

**文档密度更夸张**：`docs/subsystems/` 17 篇设计文档，`gateway-routing.md` 一篇 798 KB，`agent-wiring.md` 341 KB，`providers-accounts.md` 313 KB。另有 `LESSONS.md` 108 KB（"最近合并的代码错在哪、哪条规则本可以拦住"）。

这套东西的工程纪律是：**协议级文档 + 教训清单 + 给 AI 的契约（AGENTS.md/CLAUDE.md）**。

---

## 3. 核心机制

### 3.1 订阅复用（最有意思的一层）

它读 agent 自己的登录态——Claude Code 和 Codex 的文件、macOS Keychain——把你的**订阅变成 provider**，供给所有其他 agent。

> An agent you're signed in to is a subscription with models behind it, so magpie offers it as a provider to every other agent.

- **Claude**：驱动本机真实的 `claude` 二进制，通过 MCP 把 agent 的工具桥过去（`claude_subscription.go` 314 KB）
- **Codex / ChatGPT**：你的 ChatGPT 套餐模型出现在别的 agent 里
- 多账号：每个订阅可加多个账号，额度用完自动换下一个

可关：`Settings → Privacy → Subscription accounts` 或 `accounts discovery off`。

### 3.2 路由组：五种策略

一个组 = 多个模型，agent 只看见一个名字 `group/daily-coding`。

| 模式 | 策略 |
|---|---|
| `smart` | 在有额度的订阅里，用最早重置的那个（少浪费） |
| `order` | 按顺序，第一个不行换下一个 |
| `rotate` | 每轮换下一个成员 |
| `usage` | 用得最少的优先 |
| `pace` | 按"每周剩余额度 ÷ 到重置的小时数"最高的优先 |

**对话黏性**：只要厂商的 prompt cache 还值钱，这轮对话就留在回答它的那个账号上（`affinity.go` 67 KB）。组可以嵌套组。另有 **intent routing**：让一个小模型读每个新回合，测试走强模型、快问走便宜模型。

### 3.3 隐私遮罩

开了之后**在本机**把 prompt 里的密钥/密码/邮箱换成占位符 `{{API_KEY_k3v9x2mq}}`，请求才出去；回复里再换回来——包括流式文本和工具调用参数，所以 agent 真正执行的命令里是真 key。

- 两路识别：规则（API key、私钥、token、邮箱、校验和过得去的卡号/证件号）+ 可选本地模型（1.6 GB，CPU 跑，找规则抓不到的人名地址密码）
- 同一个值永远同一个占位符 → 对话、prompt cache、thinking 签名都保持有效
- **只存内存**，落盘的记录只有类型/长度/前几个字符
- 开着却跑不起来 → 直接 503 扣住，不按明文发
- 三档处置：Mask / Warn / Block

### 3.4 插件运行时

`internal/plugin` + `host.js`（170 KB，Node）+ bun 运行时（`bun.go` 14 KB、`bunready.go`、`bunupdate.go`）。插件是 OpenCode 风格的 npm 包。

---

## 4. 最该看的一段：他们主动砍掉了自己的功能

`AGENTS.md` 里写得很直白：

> These built-in subscriptions are retired. **Reaching them can break their vendors' terms, so they moved out of magpie into community OpenCode plugins, which keeps magpie itself from being banned.**

退役清单（内置 provider → 社区插件）：

| 订阅 | 插件 |
|---|---|
| Antigravity | `@magpie-community/opencode-antigravity-auth` |
| Command Code | `opencode-commandcode-auth` |
| Cursor | `opencode-cursor-auth` |
| Devin | `opencode-devin-auth` |
| Factory | `opencode-factory-auth` |
| Grok | `opencode-grok-auth` |
| Kiro | `opencode-kiro-auth` |
| Xiaomi MiMo | `opencode-mimo-auth` |
| Qoder / Qoder CN | `opencode-qoder-auth` |
| WorkBuddy / WorkBuddy AI | `opencode-workbuddy-auth` |
| ZCode | `opencode-zcode-auth` |
| Zed | `opencode-zed-auth` |

而且 **Antigravity 的插件对新用户撤回了**，原因写得毫不含糊：

> Google bans accounts it sees on Code Assist through Antigravity's own client.

保留下来的只有 Gemini CLI 和 agy agent。

`movers` 机制还有一层工程细节：`internal/provider/migrate*.go` 里每个 mover 有 `min` 版本号，`keepMovedCurrent` 据此给已迁移用户升级插件；`TestMovedBuiltinsSayTheirPlugin` 在 mover 没有提示文案时直接失败。

**这是一个成熟项目对"这活能不能合法干"给出的答案：核心别碰，把它推给插件生态，责任和风险一起推出去。**

---

## 5. 跟你手头东西的关系

这是你正在做的那个东西的**工业化版本**，同一个品类（账号/订阅 → API 网关），差距在三个维度：

| 维度 | 你的三个网关 | magpie |
|---|---|---|
| 协议面 | trae2api 覆盖 OpenAI + Anthropic；其余只 OpenAI | 四种协议互译（Chat/Responses/Anthropic/Gemini），含流式与工具调用 |
| 账号调度 | 有冷却/熔断，无策略 | 5 种路由策略 + prompt-cache 亲和 + 意图路由 |
| 生命周期 | 无（我上次说的那个断层） | 每日 warm-up 对准 5 小时窗口、quota 面板、pace 按剩余额度算 |
| 隐私 | 无 | 本机遮罩 + 同值同占位 + 内存only |
| 风险处理 | 内置拿到 vendor 脸上 | 内置退役，推给 plugin 生态 |

**可以直接借的四件事**：

1. **路由组的 `pace` 策略**——按"剩余额度 ÷ 到重置小时数"排序，这是把配额当资源调度的正确建模方式。你的网关现在只有"冷却到期"这种粗暴判断。
2. **对话亲和**——只要 prompt cache 还值钱就粘住同一个账号。你的三家每次请求都可能换号，等于把 cache 全扔掉。
3. **warm-up**——在固定时间点起一个账号的 5 小时窗口，让多个账号的窗口错开。这是"额度利用率"的正解。
4. **遮罩的"同值同占位"**——不破坏对话连续性和 thinking 签名。这个细节很值钱，随手做一个随机替换就会把 cache 打废。

---

## 6. 怎么用这份材料

三条路，按投入排序：

1. **抄设计，不抄代码**（半天）：读 `docs/subsystems/gateway-routing.md`，把 5 种策略和亲和模型画成自己的状态机。那篇文档 798 KB，是全网对"LLM 网关该怎么路由"写得最细的一份。
2. **抄结构**（几天）：`internal/gateway` 的 `routing.go` / `affinity.go` / `fallback.go` 三个文件，把"选择 → 失败 → 重试"拆成了三层，你的网关现在是一坨 `if`。
3. **直接装**（十分钟）：`curl -fsSL https://usemagpie.ai/install.sh | sh`，用它的网关接你的 agent，把 Trae 账号挂成自定义 provider（`provider add` 支持任意 OpenAI/Anthropic 兼容 URL）。

---

## 7. 没做的

- **没编译没运行**（1.3M 行 Go + 网络依赖，构建成本高）。
- 没做 REA 的 JS 分析：主体是 Go，REA 那层在这里没意义。
- `LESSONS.md`（108 KB）只读了开头——这是全仓最可能藏着"踩坑清单"的文件，值得单独过一遍。
- 4971 个 open issues 没看，那里通常是最真实的失败模式。
- 未核实它读 Keychain 的具体实现（`internal/provider` 1061 个文件，没逐个读）。

---

## 8. 一句话

前面那批是"几个人逆向了一个私有协议做成网关"；这个是"一个成熟团队把网关这件事做成了产品和基础设施，还顺手解决了法律风险"。

对着看，能看出你的东西缺的不是功能，是**调度模型**。