# Trae 生态逆向总报告 —— 6 个目标的横向拆解

> 分析日：2026-11-23
> 隔离台：`_iso/runs/<slug>/`、`_iso/bin/`
> 工具链：REA 6.10.1 + 便携 Node v24.22.3、自写 `pygraph.py` / `binid.py` / `pyiextract.py` / `goid.py`

---

## 0. 六个目标，两种东西

这一批不是零散的六个仓库，是**同一条产业链的六段**：

| # | 目标 | 形态 | 角色 |
|---|---|---|---|
| 3 | `wangqi233/trae2api` | Node.js，52 个 .js | 网关 A：账号 → OpenAI/Anthropic API |
| 4 | `shuishuipingan/trae2api-hub` | Python，39k 行 | 网关 B：同功能，工程度高一个量级 |
| 5 | `connectedGraph/trae2api-web` | Go，27 个 .go | 网关 C：自带站点面板 + 独立上游实现 |
| 6 | `911218sky/Trae-Account-Creator` | Python，2.7k 行 | 造号器：产账号喂给上面三家 |
| — | `Buddyx-1.0.1.exe` | Go 1.25.9 + Wails v3 | 消费端管理器：切号、保险库、对接商业平台 |
| — | `TraeAccountCreator-Windows\` | PyInstaller + Python 3.12 | #6 的发行版（源码 + 内嵌 Chromium） |

**一句话概括这条链**：`造号器`产出账号 → `三个网关`把账号包装成 API 卖 → `Wails 客户端`帮终端用户管理账号并从 `ai876.xyz` 买订单。

三家网关是**三个独立团队对同一个私有协议的三次逆向**，这是这批材料最值钱的地方：同一件事的三种解法摆在一起，能直接看出哪些是协议硬约束、哪些是实现选择。

---

## 1. 生态全景

```
                    ┌──────────────────────────┐
                    │  Trae-Account-Creator    │  trae.ai 国际站注册
                    │  Playwright + IMAP 取码   │  → cookies / jwt_token
                    └──────────┬───────────────┘
                               │ accounts/{email}.json
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
    ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
    │  trae2api    │  │ trae2api-hub │  │trae2api-web  │
    │  Node/Express│  │ Python 39k   │  │  Go net/http │
    │  :19950      │  │ :8791        │  │  :8080       │
    └──────┬───────┘  └──────┬───────┘  └──────┬───────┘
           │                 │                 │
           └────────┬────────┴────────┬────────┘
                    ▼                 ▼
        ┌─────────────────┐  ┌──────────────────┐
        │ trae-api-cn     │  │ core(-normal)    │
        │ .mchost.guru    │  │ trae.ai / .us    │
        │ llm_utils_chat  │  │ llm_raw_chat     │
        └─────────────────┘  └──────────────────┘
                    ▲
                    │ 客户端侧
        ┌───────────┴────────────┐
        │  Buddyx (Go + Wails3)  │  切号 / 保险库 / 签到 / 买订单
        │  → work-api.ai876.xyz  │  商业平台
        └────────────────────────┘
```

---

## 2. 逐目标拆解

### 2.1 trae2api（Node.js）—— 网关 A

**形态**：Express 4，`PORT` 默认 **19950**，`HOST` 未设时绑 **0.0.0.0**（`src/server.js:60,3337-3342`）。依赖 `node:sqlite`，要求 Node ≥22.5。

**端点 50 条**，主干：

| 端点 | 作用 | 位置 |
|---|---|---|
| `POST /v1/chat/completions` | OpenAI 主链 | `server.js:1419` |
| `POST /v1/messages` | Anthropic 主链 | `server.js:2396` |
| `GET /v1/models` | 58 个模型，全部 `function: chat_v3` | `:137` + `model-config.json` |
| `POST /v1/pool/exhaust` `/revive` | 手动标记耗尽 / 复活 | `:2253,2260` |
| `GET/POST/DELETE /v1/upstream` | 切区域 cn/sg | `:2274-2291` |
| `GET /studio` | 聊天门户，**无鉴权** | `:2032` |

**上游只有一套私有协议**：`POST {chatHost}/api/agent/v3/llm_utils_chat`（`trae-client.js:536`），SSE 回传。

字段映射（`trae-client.js:430-527`）：

| 入参 | 上游 body |
|---|---|
| `messages[]` | `messages[{role, content:[{type:"text",text}]}]`，tool 结果折成文本 |
| `model` | `config_name` 与 `model` **同填**实际模型名（如 `glm-5.2`），经别名双索引解析（`:203-233`） |
| `max_tokens` | `min(值, 128000)`（`:126,501-503`） |
| `temperature/top_p/penalty/stop` | 同名透传（`seed=0` 丢弃，`n≤1` 丢） |
| `tools` | 压成紧凑 prompt 行 + `toolMap`，响应侧解 `<toolcall>` 标签（`openai-format.js:255-330`） |

请求头：`Authorization: Cloud-IDE-JWT <token>` + `X-Cloudide-Token` + `x-app-id` + `x-ide-version` + `x-machine-id`（`auth.js:1162-1193`）。

**账号池状态机**（`auth.js:581-696`）：

```
健康 ─4008 配额耗尽→ exhausted(24h) ─到期→ 健康
健康 ─4010 风控拒绝→ exhausted(120m) ─到期→ 健康
健康 ─1001/401→ dead ─重新登录/revive→ 健康
```

故障转移**只认** `{4008, 1001, 4010}`，`4017`（设备级）刻意不轮换（`auth.js:486-491`）；单请求最多换 4 次号（`trae-client.js:537-586`）。

**两个值得记的缺陷**：
1. 默认 API key 是 `trae-solo-local-api-key`（`server.js:59`），但 `.env.example:6` 和 README 都写 `sk-trae2api-local` —— 照文档配必然 401。
2. 绑 `0.0.0.0` 却只在控制台打印 localhost（`:3337-3342`），同一局域网可直接用。

### 2.2 trae2api-hub（Python）—— 网关 B，正主

39k 行，纯标准库 `http.server` + `ThreadingHTTPServer`（`trae_proxy.py:9380,12573`），默认 `127.0.0.1:8791`。

**规模和 A 不是一个量级**：端点覆盖 OpenAI（`/v1/chat/completions`）、Responses API（`/v1/responses`）、Anthropic（`/v1/messages` + `count_tokens`）、Agent/SOLO（`/v1/agent/chat`）、用量族 12 个端点、账号族 20 个、路由编排、调度器、日志、i18n、自更新。

**上游路径和 A 不同**：hub 走 `/api/ide/v1/llm_raw_chat`（`trae_client.py:121,668-695`），body 是 `model_name` + `messages[].parts`；A 走 `/api/agent/v3/llm_utils_chat`。同一个产品两条不同路径都能出结果，说明上游保留了新旧两套入口。

**账号状态机比 A 细得多**（`trae_accounts.py:1353-1442`）：5 个状态 `disabled / breaker / cooldown / expired / ready`，按上游错误码分窗：

| 触发 | 窗口 | 位置 |
|---|---|---|
| `1001` / `401` / `403` | breaker 300s | `:1418-1421` |
| `4019` 风控 | cooldown 1800s | `:1422-1426` |
| `4015` 拒绝 | cooldown 360s | `:1427-1430` |
| `429` 限速 | cooldown 120s | `:1427-1430` |
| `4023` 模型级 | 单模型 300s | `:1431-1434` |
| 其他 | 指数 30s×2ⁿ 封顶 900s | `:1436-1442` |

**OAuth 是 Authorization Code + PKCE(S256)**，不是 device code（`trae_oauth.py:591-615`），client_id `ono9krqynydwx5`，回调本机随机端口。refresh token **轮换式**，旧 token 立即失效，必须原子回写（`trae_client.py:1084-1085,1186-1201`）——这一点 A 也是（A 默认关闭自动续期，因为会踢掉桌面客户端登录，`auth.js:824`）。

**调度器**：固定 09:00 / 21:00 两次，叠 0–25min 抖动，跑 6 个任务 `daily_checkin / token_keepalive / usage_refresh / catalog_refresh / model_probe / expiry_reminder`（`trae_scheduler.py:40-48`、`trae_tasks.py:77-92`）。无队列无线程池，单飞锁防重入。

**一个必须点出来的落差**：`trae_routing.py` 实现了完整的规则/分层/权重/会话粘性，落盘 `accounts/admin/routing.json`，但**线上选号不走它**——实际用 `AccountPool.pick`（会话粘性 → 饱和闸门 → smooth WRR 按 weight，`trae_accounts.py:2229-2259`）。面板里"保存路由即生效"是假的。

### 2.3 trae2api-web（Go）—— 网关 C

纯标准库 `net/http` + Go 1.22 `ServeMux` 方法路由（`internal/server/handler.go:72`），**不依赖前面两家**，自己实现上游协议。

**双 server 设计**：主服务 + 第二台绑 `127.0.0.1:18080` 只接 OAuth 回调（`cmd/server/main.go:86-105`），端口被占则降级为手动粘贴回调（`:102`）。

端点（`handler.go:72-94`）：

| 端点 | 作用 |
|---|---|
| `POST /v1/chat/completions` | OpenAI 兼容，SSE 透传 |
| `GET /v1/models` | 动态拉取，失败回退 32 条静态表（`:211`） |
| `GET /status` `/healthz` | 池状态 / 存活 |
| `GET /admin` + `/admin/api/*` | 内嵌单页面板（`go:embed admin.html`） |
| `POST /admin/api/login` + `GET /authorize` | 网页登录闭环 |

**存储**：`auths/trae-{uid}.json`（嵌套 `{auth:{accessToken,refreshToken,expiresAt,domain,apiHost,machineId,deviceId}, account:{...}}`，原子写 0600，`auth.go:193-217`）+ `data/state.json`（冷却状态）。**不上数据库**。

**鉴权分层很值得看**：读接口裸奔，写接口 `withAdminAuth` 常量时间比对 Bearer，key 只从环境变量 `TW2A_API_KEY` 读、不落 json（`config.go:18`），空 key 则整体退化为无鉴权。

### 2.4 Trae-Account-Creator（Python）—— 造号器

Playwright **async** API，单浏览器，目标 `https://www.trae.ai/sign-up`（国际站）。

流程（`register.py`）：建邮箱（随机 10 位 + `CUSTOM_DOMAIN`，`src/mail_client.py:93`）→ 填 Email → Send Code → IMAP 轮询取码（`register.py:186`）→ 填码+密码 → Sign Up → `wait_for_url` 离开 `/sign-up` → 响应监听抓 `GetUserToken`（`:163-171`，最多重载 3 次）→ `GetUserInfo`（`:336`）→ 落三份盘（`:417-430`）。

**反检测**（`src/browser/context.py:6-36`）：UA/视口/深浅色随机，locale 默认 `zh-TW`、时区 `Asia/Taipei`、地理坐标写死台北，`add_init_script` 抹 `navigator.webdriver`、改 languages/plugins、补 `window.chrome`。行为层 `humanizer.py`：逐字符 40–120ms 抖动 + 3% 概率打错再退格（`:9-25`）。

**没有代理支持**——全仓 `grep proxy` 零命中，这是它最明显的短板：注册流量和出口 IP 绑死在本机。

**产物**：`accounts/{email}.json` 是**单元素数组**，字段 `jwt_token / cookies / machine_id(uuid4) / plan_type="Free" / region / tenant_id / user_id`（`storage.py:65-78`）；`accounts.txt` 用 **4 个空格**分隔 Email 与 Password（`:32-33`）。

### 2.5 Buddyx-1.0.1.exe —— 消费端管理器

`_iso/binid.py` + `_iso/goid.py` 的结果：

| 项 | 值 |
|---|---|
| 类型 | Go 单文件，x64 GUI，16.31 MB |
| 工具链 | **go1.25.9** |
| 框架 | **wails v3**（WebView2 桌面壳）+ go-ole |
| 模块 | `../buddycrypto (devel)` —— **私有同级模块**，不在任何公开仓库里 |
| 依赖 | modernc.org/sqlite（纯 Go SQLite）、xdg、humanize、isatty、go-strftime、bigfft |
| 构建 | `-tags=production -trimpath CGO_ENABLED=1 GOAMD64=v1` |
| 函数 | 17,500 个，函数名表 21,195 条，`main` 包 **560 个符号**，`main.(*App)` 99 个方法 |

`main` 包的符号把能力面全暴露了：

| 能力组 | 代表符号 |
|---|---|
| 账号发现 | `ScanAccounts` `ScanRoot` `ScanWithMeta` `ScanAccountFiles` |
| 切号 | `SwitchAccount` `SwitchToLocal/Vault/WorkBuddy/CodeBuddyCN/VscodeCodeBuddy/CodeBuddyCLI` |
| 保险库 | `VaultList/SaveJSON/SaveLocal/Remove` + `vaultStore.seal/open/ensureKey` |
| 签到 | `CheckinAll` `CheckinStatus` `checkinCredential` `checkinPost` |
| 用量 | `FetchUsage` `GetRateLimits` `SaveUsageCookie` `computeRateLimits` |
| 商业平台 | `PlatformLogin/Register/Connect/Redeem/Purchase/Shop/Orders/KeyInfo/ImportKeys/Me/Logout` |
| 退款 | `Refund` `refundClearVault` `refundRemoveCurrentAuth` `closeAppForRefund` |
| 设备 | `DeviceID` `DeviceInfo` |
| 服务 | `ServiceStartup`（自启动） |
| IDE 注入 | `buildVSSessionJSON` `EnsureSessionIndexes` `backupTargetJSONL` `appendJSONLLines` |

**它怎么拿凭据**（这是最核心的一层）：二进制里同时存在

```
DPAPI / CryptUnprotectData / "Safe Storage" / encrypted_key / v10 / v11 / chromiusMasterKey
```

说明它会读取目标 Electron/VS Code 系客户端的加密凭据库——`chromiusMasterKey` 是 Chromium 系 cookie 解密的主密钥派生，`encrypted_key` + DPAPI 是 Windows 上解 `Local State` 的标准路径。配套符号 `codebuddyCNSafeStorageDB` / `codebuddyCNSecretRow` / `codebuddyCNStateDB` 直指 CodeBuddy 的 `Safe Storage` SQLite 表。

**它自己的加密**：`AES-GCM` + `scrypt` + `hkdf` + `chacha20` 都在二进制里，`vaultStore.seal/open/ensureKey` 把账号封进本地保险库，密钥由 `buddycrypto`（私有模块）管理。

**它连的平台**（字符串里挖出来的）：

| 地址 | 用途 |
|---|---|
| `https://work-api.ai876.xyz` | 商业平台 API（下单/退款/兑换/商店） |
| `https://ai876.xyz/tutorial2.html` | 前端教程页 |
| `https://www.workbuddy.cn/billing/meter/get-user-resource-summary` | 官方计量接口（读资源用量） |
| `https://www.codebuddy.cn` / `https://www.workbuddy.cn` | 两个官方站 |
| `C:\Program Files` + `codebuddy-ide-cn` | 目标客户端安装路径 |

内嵌的前端（Wails 资源）已抽出并存到 `_iso/bin/Buddyx/webassets/`：一个 202 KB 的 `index.html` + 71 KB vendor + 44 KB app + 27 KB runtime，Vue 应用。REA 对这堆碎片报了 3 个 `parse_failures`（切分出的块不构成完整 JS），所以前端端点没通过 REA 复原，URL 事实以二进制字符串为准。

### 2.6 TraeAccountCreator-Windows —— #6 的发行版

`_iso/pyiextract.py` 自写的 CArchive + PYZ 解析结果：

| 项 | 值 |
|---|---|
| 类型 | PyInstaller onefile，x64 GUI，55.32 MB |
| Python | **3.12**（`PYZ.pyz` 头 `cb0d0d0a`），`python312.dll` |
| CArchive | 1,402 条目（`b`=1389 二进制 / `s`=6 脚本 / `m`=5 模块 / `z`=1 PYZ） |
| PYZ | **497 个模块**，TOC 在 `0x4086AC` |
| 内嵌 | `playwright__driver__node.exe` **85.79 MB**、`base_library.zip` 1.27 MB |
| 同级目录 | `browsers/chromium-1208/chrome-win64/`（448 MB 整个包） |

**逐模块对比结论（这轮最有价值的一条）**：

二进制里的应用模块只有 12 个：
```
register
src.{browser, browser.context, browser.humanizer, config, connection,
     constants, exceptions, logger, mail_client, parser, storage}
```
全部是公开仓库 `Trae-Account-Creator` 的子集，**没有多出任何模块**。

再把 12 个模块的字节码常量全抽出来（429 条字符串常量），逐个比对源码：

| 二进制里的 URL | 源码里有没有 |
|---|---|
| `https://api-sg-central.trae.ai/cloudide/api/v3/common/GetUserToken` | 有 |
| `https://ug-normal.trae.ai/cloudide/api/v3/trae/GetUserInfo` | 有 |
| `https://www.trae.ai/sign-up` | 有 |
| `imap.gmail.com` / `trae.ai` | 有 |

**没有一个字符串是"只在二进制里"**。这个发行版是干净打包，没夹带私货。

---

## 3. 三家网关的横向对比

同一件事，三种解法：

| 维度 | trae2api (Node) | trae2api-hub (Python) | trae2api-web (Go) |
|---|---|---|---|
| HTTP | Express 4 | 标准库 `http.server` | 标准库 `net/http` |
| 默认端口 | 19950，**绑 0.0.0.0** | 8791，绑 127.0.0.1（`--lan` 才开） | 8080 + 18080（回调） |
| 上游聊天路径 | `/api/agent/v3/llm_utils_chat` | `/api/ide/v1/llm_raw_chat` | `/api/agent/v3/llm_utils_chat` |
| 鉴权头 | `Cloud-IDE-JWT` + `X-Cloudide-Token` | `x-ide-token` + `Cloud-IDE-JWT` | 同 A |
| 账号存储 | 文件 `account-<uid>.json` 明文 | 文件 `<uid>.json` 明文 + 0600 | 文件 `trae-{uid}.json` 明文 + 0600 |
| 池状态 | 4 态（健康/耗尽/风控/死） | 5 态（+breaker，按错误码分 6 档窗口） | 冷却表 |
| 协议面 | OpenAI + Anthropic | OpenAI + **Responses** + Anthropic + Agent | OpenAI |
| 端点数量 | 50 | 100+ | 18 |
| 面板 | dashboard.html + studio | dashboard.html（588 KB）+ v3 | 内嵌单页 `go:embed` |
| 实现上游 | 复用客户端 token | 复用 + 设备指纹派生 | 完整 OAuth 闭环（自带登录页） |
| 代码量 | ~10k 行 JS | 39k 行 Python | ~8k 行 Go |
| 明显短板 | 默认 key 与文档不符；0.0.0.0 裸奔 | 路由配置对线上无效；多个端点返回硬编码占位 | 读接口无鉴权 |

**三家共同的协议硬约束**（这才是逆向的真正产出）：

1. 上游**没有** `/v1/chat/completions`，都得自己拼私有 body
2. 鉴权是双头：`Authorization: Cloud-IDE-JWT <token>` + 一个承载 token 的自定义头
3. token 有 `machineId` / `deviceId` 绑定，换机器要重新登录
4. refresh token **轮换式**，回写不原子就会丢号
5. 额度耗尽靠 HTTP 状态码里的业务码（`4008` / `1001` / `4010` / `4019` / `4023`）区分，不是标准 429

---

## 4. 上游域名与路径总表

| 区 | 域名 | 路径 | 出处 |
|---|---|---|---|
| cn | `trae-api-cn.mchost.guru` | `/api/agent/v3/llm_utils_chat`、`/api/ide/v1/get_detail_param` | trae2api `trae-client.js:536,619` |
| cn | `api.trae.cn` | `/trae/api/v2/ug/checkin_credits/*`、`/trae/api/v2/pay/ide_user_ent_usage` | trae2api-web `constants.go:5-24` |
| cn | `api.trae.com.cn` | `/trae/api/v3/oauth/ExchangeToken`、`/cloudide/api/v3/trae/GetUserInfo` | 同上 |
| cn | `trae-api-cn.mchost.guru` | `/api/ide/v1/llm_raw_chat`、`/api/ide/v1/model_list` | hub `trae_client.py:121-122` |
| cn | `api.trae.cn` / `api.trae.com.cn` | 权益包、付费状态、签到 | hub `trae_client.py:127-1324` |
| intl | `core-normal.trae.ai` / `coresg-normal.trae.ai` / `core-normal.traeapi.us` | `/api/ide/v1/llm_raw_chat` | hub `trae_client.py:101-102` |
| intl | `grow-normal.trae.ai` / `grow-normal.traeapi.us` | oauth / pay | hub `:103-110` |
| intl | `www.trae.ai` | `/sign-up`、`/authorization` | 造号器 `register.py:104`、hub `oauth.py:55-58` |
| intl | `api-sg-central.trae.ai` | `/cloudide/api/v3/common/GetUserToken` | 造号器 `src/constants.py` |
| intl | `ug-normal.trae.ai` | `/cloudide/api/v3/trae/GetUserInfo` | 造号器 `register.py:336` |
| 商业 | `work-api.ai876.xyz` | 订单/退款/兑换/商店 | Buddyx 字符串 |
| 商业 | `www.workbuddy.cn` | `/billing/meter/get-user-resource-summary` | Buddyx 字符串 |

---

## 5. 权限边界与暴露面

| 目标 | 监听 | 鉴权 | 最危险的能力 |
|---|---|---|---|
| trae2api | **0.0.0.0:19950** | 单 key，默认弱口令 | 同网段任意人可用完整个账号池 |
| hub | 127.0.0.1:8791（`--lan` 才开） | 多 key + 面板密码（scrypt） | 面板能导出账号、改路由、触发签到 |
| trae2api-web | 127.0.0.1:8080 + 18080 | 写接口 Bearer，**读接口裸奔** | `/admin/api/accounts/{uid}/json` 泄露目录结构 |
| 造号器 | 无 | 无 | 本机无代理直连注册 |
| Buddyx | Wails 本地 | 平台账号 | **能解目标客户端的加密凭据库**、能装自启动服务 |

**贯穿全部的一点**：账号凭证全是**明文落盘**（三家网关 + 造号器都是），唯一保护是 `0600` 或 Windows 上的文件默认 ACL。hub 的 `public()` 只回显"前 3 字符 + 长度"（`trae_accounts.py:298-305`），是这里面唯一做了脱敏的。

---

## 6. 可复刻清单

要从零把这条链做出来，缺的不是代码量，是下面这些**硬参数**：

### 6.1 造号（#6）

| 项 | 值 | 出处 |
|---|---|---|
| 注册页 | `https://www.trae.ai/sign-up` | `register.py:104` |
| 取 token 接口 | `api-sg-central.trae.ai/cloudide/api/v3/common/GetUserToken` | `src/constants.py` |
| 用户信息 | `ug-normal.trae.ai/cloudide/api/v3/trae/GetUserInfo` | `register.py:336` |
| 取码 | IMAP `imap.gmail.com`，轮询 | `src/mail_client.py` |
| 打字节奏 | 逐字符 40–120ms，3% 打错退格 | `humanizer.py:9-25` |
| 指纹 | locale `zh-TW`、时区 `Asia/Taipei`、坐标台北 | `context.py:15-18` |
| 密码 | 必含字母+数字+符号后洗牌 | `register.py:109` |
| 产物 | `jwt_token` + cookies 分号拼接 + `machine_id=uuid4` | `storage.py:65-78` |

### 6.2 网关（任选一家）

| 项 | 值 |
|---|---|
| 鉴权双头 | `Authorization: Cloud-IDE-JWT <token>` + `X-Cloudide-Token` / `x-ide-token` |
| 应用标识 | `x-app-id` 默认 `6eefa01c-…`，`x-ide-version`，`x-machine-id` |
| max_tokens 上限 | 128000（trae2api `trae-client.js:126`） |
| 换票 | `POST {host}/cloudide/api/v3/trae/oauth/ExchangeToken`，body `{ClientID, RefreshToken, ClientSecret:"-", UserID}` |
| ClientID | CN `en1oxy7wnw8j9n`，SG/INTL `ono9krqynydwx5` |
| 续期窗口 | hub 24h 前刷新；trae2api 30min 窗口 |
| 额度码 | 4008 耗尽 / 4010 风控 / 1001 失效 / 4019 风控 / 4023 模型级 |
| 出口探测 | `https://1.1.1.1/cdn-cgi/trace` |

### 6.3 客户端（Buddyx）

| 项 | 值 |
|---|---|
| 框架 | Wails v3（Go + WebView2） |
| 目标路径 | `C:\Program Files\codebuddy-ide-cn` |
| 凭据来源 | `Local State` 的 `encrypted_key` → `CryptUnprotectData`(DPAPI) → AES-GCM 解 `v10/v11` |
| 保险库加密 | AES-GCM + scrypt + hkdf（`buddycrypto` 私有模块） |
| 平台 | `https://work-api.ai876.xyz` |
| 注入 | 写 VS Code 系 `state.vscdb` / JSONL session（`buildVSSessionJSON` + `backupTargetJSONL` 先备份） |

---

## 7. 二进制逆向的方法记录（可复用）

这轮为两个二进制临时写了三个工具，都留在 `_iso/`：

| 工具 | 作用 | 关键点 |
|---|---|---|
| `binid.py` | PE 身份卡 | 头/节表/导入表/CLR/overlay/熵 + 打包标记定位 |
| `pyiextract.py` | PyInstaller 解包 | CArchive cookie → TOC → PYZ；PYZ 的 TOC 是**裸 marshal 无长度前缀**，不是老版的 length-prefixed |
| `goid.py` | Go 元数据 | buildinfo 是 **varint 长度前缀字符串**（不是指针）；函数名直接**切 funcnametab 到 cuOffset 的 blob**，比走 functab 稳 |

三个都踩过坑，坑记在这里：PyInstaller 的 `lengthofPackage` 含 TOC 与 cookie；Go 1.20+ 的 `_func` 布局随版本漂移，只有名字表 blob 的边界（funcnameOffset → cuOffset）是稳的。

---

## 8. 未证与边界

- **没有执行任何目标代码**。所有结论来自静态解析、字符串、符号表与源码阅读。
- **没有对 trae.cn / trae.ai / work-api.ai876.xyz 发过任何请求**，上游协议是按代码复述，不是实测。
- Buddyx 的 `buddycrypto` 是私有模块，只看到符号（`seal/open/ensureKey`）与算法名单（AES-GCM/scrypt/hkdf），具体 KDF 参数未复原。
- Buddyx 的 `vaultStore` 数据格式、平台 API 的请求/响应体结构未复原（前端碎片没能完整解析）。
- `TraeAccountCreator` 只做了"模块集合 + 字符串常量"等价性验证；**字节码级逐行比对没做**，所以"逻辑完全一致"是集合级结论，不是逐行事实。
- 三家网关的运行时行为（真实成功率、真实风控触发率）未观测。
- RegisterHub 单独出过报告，不在本篇。

---

## 9. 产物索引

| 路径 | 内容 |
|---|---|
| `_iso/runs/trae2api/out/rea-facts.json` | 97.4 MB，evidence `ev_061a201d…` |
| `_iso/runs/trae2api-hub/out/rea-facts.json` | 28.9 MB，evidence `ev_11000487…` |
| `_iso/runs/trae2api-web/out/` | Go 仓库（REA JS 面天然为空） |
| `_iso/runs/Trae-Account-Creator/out/py-graph.json` | 15 模块 / 2,669 行 |
| `_iso/bin/TraeAccountCreator/` | 1,402 条目全量解包 + `_pyz_manifest.txt`（497 模块） |
| `_iso/bin/Buddyx/go-identity.txt` | 工具链、14 个依赖、21,195 个函数名 |
| `_iso/bin/Buddyx/main-symbols.txt` | `main` 包 560 个符号 |
| `_iso/bin/Buddyx/url-crypto.txt` | URL 与加密标识符定位 |
| `_iso/bin/Buddyx/webassets/` | 从二进制抽出的内嵌 Vue 前端 |