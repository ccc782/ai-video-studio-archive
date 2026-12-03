# grok-register —— REA 解析报告

> 目标：`https://github.com/AaronL725/grok-register`
> commit：`b66d69cbe88650e19a08e86a19fff98361a4db92`（2026-11-18，main，146 文件）
> 隔离沙箱：`_iso/runs/grok-register/`
> 全树指纹：`8fbce0594393e6e2a528b3564ad22aaf7eb35f070558e710c5e0961c22208004`
> 分析日：2026-11-23

---

## 0. 这轮怎么做的，以及为什么是两层

REA 6.10.1 的静态 provider 只吃 JavaScript/Electron/Web bundle。这个仓库主体是 Python（100 个模块 / 27,187 行），REA 只能覆盖 16 个前端与 Web 文件。

所以拆成两层，谁证谁：

| 层 | 工具 | 覆盖 | 产物 |
|---|---|---|---|
| A | REA `analyze-javascript-application` | 前端 React + 原生 JS 控制台 | `out/rea-facts.json`（23.1 MB）/ `out/summary.md` |
| B | 自写 AST 抽取器（`_iso/pygraph.py`） | 100 个 Python 模块 | `out/py-graph.json` / `out/py-report.md` |

B 层的纪律跟 A 一样：每条结论挂 `file:line`，机器可查，不手填数字。

**REA 侧事实**：evidence_id `ev_22caf26a3fb9d272c574243e3f12da9f73a7379a60187fd59321f9d8370544cf`，AST 节点 22,706，findings 292，解析失败 0，完整性矛盾 0。检出 176 个 JS 模块、15 个 network endpoint。

**Python 侧事实**：100 模块、223 类、1,617 函数、310 条内部依赖边、34 条 FastAPI 路由、19 处网络调用点、5 处进程拉起、18 处文件写、0 解析失败。

---

## 1. 一句话定性

一个**单进程、本机运行、把「造号」拆成五条独立供给线**的自动化工厂：Chromium 真浏览器走完 xAI 注册，邮箱池供验证码，代理池供出口，SQLite 供存证，下游把 SSO 换成 API 凭证再卖出去。

它的技术含量不在"能注册"，在于**每条供给线都做了失败隔离**——邮箱挂了不拖累代理，风控命中不污染已成功账号，写盘失败还有 pending 兜底。

---

## 2. 架构全景

```
┌─────────────── 入口层（三壳一引擎）───────────────┐
│  Tk GUI          CLI            WebUI (FastAPI)   │
│  grok_register_ttk.py            web/server.py    │
│       └──────────────┬───────────────────┘        │
│             run_registration_common()             │
└──────────────────────┬────────────────────────────┘
                       ▼
┌────────────── 编排层 ──────────────┐
│ registration_flow.py  单账号状态机 │
│ registration_parallel.py 1-8 线程  │
└──────────────────────┬─────────────┘
                       ▼
┌────────────── 执行层 ──────────────────────────────┐
│ registration_browser.py   DrissionPage + 反检测    │
│ browser_runtime.py        浏览器生命周期/扩展      │
└───┬──────────────┬──────────────┬──────────────┬───┘
    ▼              ▼              ▼              ▼
┌────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐
│ 邮箱线 │  │  代理线  │  │ 风控闸   │  │  下游发布线  │
│mail_   │  │proxy_    │  │sso_risk  │  │account_outputs│
│service │  │pool_v3   │  │.py       │  │grok2api / CPA│
│outlook_│  │proxy_    │  └──────────┘  └──────────────┘
│mail    │  │bridge    │
└────────┘  └──────────┘
    ▼              ▼
┌────────────────────────────────────┐
│ storage/  SQLite（8 表 / schema v7）│
└────────────────────────────────────┘
```

模块职责（按行数排序，取前 12）：

| 模块 | 行数量级 | 职责 |
|---|---|---|
| `grok_register_ttk.py` (83 KB) | 2,000+ | 引擎本体 + Tk GUI + CLI 分派（`main()` at :1961-2001） |
| `registration_browser.py` (66 KB) | — | 浏览器全流程动作与判定 |
| `mail_service.py` (58 KB) | — | 5 家临时邮箱 provider |
| `proxy_pool_v3.py` (49 KB) | — | 代理池、健康度、租约、探测 |
| `frontend/src/app/App.tsx` (49 KB) | — | React 主壳，7 个页面 |
| `outlook_mail.py` (40 KB) | — | Outlook IMAP + Graph 双通道 |
| `storage/database.py` (34 KB) | — | 8 表 schema + 迁移 + 事务 |
| `registration_flow.py` (30 KB) | — | 状态机、重试语义、风控闸 |
| `account_outputs.py` (30 KB) | — | 明文 txt 输出 + pending 恢复 |
| `web/server.py` (29 KB) | — | 34 条 FastAPI 路由 |
| `cpa_xai/*` | — | device-code OAuth + 浏览器确认 + 原子写 JSON |

---

## 3. 主链路：单个账号的状态机

入口 `run_batch` → `_run_batch_managed` → `register_one_account`（`registration_flow.py:681 / :530 / :207`）。阶段常量在 `registration_flow.py:26-36`。

| # | 阶段 | 函数 | 位置 | 超时 |
|---|---|---|---|---|
| 1 | lease_acquire | `begin_registration_slot` | `registration_flow.py:547` | 代理租约 30s |
| 2 | browser_start | `start_browser` | `registration_browser.py:248` | 重试 4 次，退避 `min(1.5*n, 4)`（:253, :291） |
| 3 | page_open | `open_signup_page` → `click_email_signup_button` | `:428` / `:358` | 点击 10s |
| 4 | email_submit | `fill_email_and_submit` | `:536` / `:564` | 45s |
| 5 | code_wait | `get_oai_code` | `:883` | **180s，轮询 3s** |
| 6 | code_submit | `fill_code_and_submit` | `:865` | 页面切换确认 15s（:1041） |
| 7 | profile_submit | `fill_profile_and_submit` | `:1274` | 120s |
| 8 | sso_wait | `wait_for_sso_cookie` | `:1446` | 120s |
| 9 | 风控闸 | `ensure_sso_eligible` → `screen_sso` | `registration_flow.py:262 / :283` | HTTP 20s |
| 10 | postprocess | `persist_account_result` | `registration_flow.py:281` | — |

**重试语义是这套代码最讲究的地方**（`registration_retry_disposition`，`registration_flow.py:69-80`）：

| 阶段失败 | 处置 | 含义 |
|---|---|---|
| 提交前 | `SAFE_NEW_LEASE` | 换代理重来，没脏数据 |
| code_wait | 同租约恢复 | 邮箱已绑，不换出口 |
| email / code / profile / sso | `OUTCOME_UNCERTAIN` | **不重放**，计入 `uncertain_count` |
| 已确认 | `NO_RETRY` | 收工 |

这条设计的实质：**宁可丢一个可能已创建的号，也不拿同一身份再注册一次**。这是对"账号被平台判重"的防御，不是对"少丢号"的让步。

**成功判定**全部落在 DOM 上，不在 HTTP 码上：
- 邮箱填成功 = 输入框出现且 `input.value===email` 通过 `checkValidity()`（`registration_browser.py:659-668`），且明确注释"只算已触发，不算服务端接受"（:843-849）
- 验证码成功 = 资料页出现 givenName/familyName/password 三输入（`registration_browser.py:509-521`）
- SSO 成功 = cookie 里 `name=="sso"` 且有值（`:1551-1566`）

**注册后的三个动作**（`registration_browser.py:117-198`）：

| 动作 | 端点 | 载荷 |
|---|---|---|
| 接受 TOS | `accounts.x.ai/auth_mgmt.AuthManagement/SetTosAcceptedVersion` | gRPC-web：`\x00` + 4 字节大端长度 + `0x08 0x01` |
| 设生日 | `grok.com/rest/auth/set-birth-date` | `{"birthDate": ...}`，年龄 20–40 随机（`:84`） |
| 开 NSFW | `grok.com/auth_mgmt.AuthManagement/UpdateUserFeatureControls` | 字段 `always_show_nsfw_content` |

三个都认 `200<=status<300`，云盾单独判 `403/429/503` + server/text 含 cloudflare（`:98-113`）。

---

## 4. 五条供给线

### 4.1 邮箱线：5 家 provider，一套取码协议

分发入口 `get_email_and_token`（`mail_service.py:1059`）/ `get_oai_code`（`:1145`），按 provider 字符串分支（`:1130`）。

| provider | 类/函数 | 基址 | 证据 |
|---|---|---|---|
| DuckMail（默认） | `create_account` / `get_messages` | `https://api.duckmail.sbs` | `mail_service.py:18,885,1139` |
| YYDS | `yyds_*` | `https://maliapi.215.im/v1` | `:20,1235-1414` |
| Cloudflare（自建 cf-temp-email） | `cloudflare_*` | 读配置，无硬编码域 | `:1013,334-547` |
| Cloud Mail（maillab） | `cloudmail_*` | 读配置，默认 `/api/public/emailList` | `:1028-1039` |
| Outlook（真邮箱池） | `OutlookTaskRuntime` | IMAP + Graph | `outlook_mailbox_pool.py:293` |

取码流程：`get_domains → 选域 → generate_username → 创建地址 → 轮询列表 → normalize_mail_message → extract_verification_code`。
轮询 **180s / 3s**（`mail_service.py:423-431` 等四处一致），**没有最大次数上限**，只靠 deadline（`:435`）；每 35s 触发一次重发回调（`:437`），但 DuckMail 不支持重发（`:895-902` 无 `resend_callback` 参数）。

验证码识别用共享正则（`mail_service.py:951-952`）：

```
(?<![A-Z0-9])(?:[A-Z0-9]{3}-[A-Z0-9]{3}|(?=[A-Z0-9]{0,7}\d)[A-Z0-9]{4,8})(?![A-Z0-9])
```

优先级：主题专用前缀 → 主题语义 → 正文语义（含中文 `验证码|确认码|校验码|一次性密码`）→ 后缀语义 → `XXX-XXX` 兜底（`:963-1007`）。

Outlook 独立一套：IMAP `outlook.office365.com:993` + `XOAUTH2`（`outlook_mail.py:23-24,319-326`），Graph `graph.microsoft.com/v1.0`（`:25`），OAuth2 refresh 单次 POST、`timeout=30`（`:251-296`），scope 分别是 `IMAP.AccessAsUser.All offline_access` 与 `Mail.Read offline_access`（`:302,312`）。额外做了发件人域校验（`x.ai`/`grok.com`）才允许裸 `\d{6}` 兜底（`:147-153`）。

### 4.2 代理线：三级 tier + 双指数退避

数据结构 `ProxyNode`（`proxy_pool_v3.py:59-92`）带 `health / failure_count / cooldown_until / inflight / probe_status / ipv4_probe / ipv6_probe`。

选型算法（`:556-581`）：
1. 可用集 = `enabled and not retired and inflight < capacity`，且冷却到期（rotating 节点跳过冷却）
2. 按 tier 分：0=探测新鲜且健康，1=未知/过期，2=不健康；新鲜度 `max(60, probe_interval*2)` = 1,800s（`:564`）
3. 只从最小 tier 里选，同 tier 按 `worker:slot:N` 的 SHA256 前 8 字节取模做亲和
4. 命中节点 `health<0.8` 且候选 >1 时改取 `max(health, -inflight, id)`（`:579-581`）

健康度数学：
- 成功 `+0.1` 封顶 1.0，清零失败计数（`:698`）
- 传输失败 `health = max(0.05, health*0.7)`，冷却 `min(600, 30*2^min(n-1,4))` → 30/60/120/240/480/600s（`:728-730`）
- runtime 启动失败另一套：`min(60, 5*2^min(n-1,4))` → 5/10/20/40/60s（`:618`）
- 配置/兼容错误直接 `enabled=False` 永久摘除（`:609-610,713`）

失败分五类：`compatibility / configuration / hard_transport / suspected_transport / application`（`:178-219`）。`suspected` **不立刻降权**，先探针，探针不过才罚（`:752-758`）。

协议支持（`proxy_protocols.py:426-452`）：http/https/socks4/socks4a/socks5/socks5h 走本地桥 `proxy_bridge.py`；vless/vmess/trojan/hysteria2/tuic/ss 走 sing-box 子进程（`:239-246`），HTTP inbound 由内核分配端口（`proxy_protocol_runtime.py:81-101`）。

`proxy_bridge.py` 的定位要看准：它是**协议转换 + 本地出口**，不是固定端口映射。上游带认证时浏览器收不了认证，所以桥成 `http://127.0.0.1:<随机>` 无凭据代理再交给 Chromium（`:411-428`）；`CONNECT` 时注入 `Proxy-Authorization: Basic`（`:151-165`）；`socks5` 本地解析 DNS，`socks5h` 交远端（`:287-294`）。

出口 IP 探测：默认 `https://1.1.1.1/cdn-cgi/trace`，IPv6 走 `https://[2606:4700:4700::1111]/cdn-cgi/trace`，可选 ipinfo（`:760-775`）；用 `ipaddress` 校验版本与探测族一致（`:786-790`）；周期 900s（`:267`）。

### 4.3 浏览器线：DrissionPage + 三个反检测动作

不用 Playwright/Selenium，用 **DrissionPage**（`requirements.txt`：`>=4.1.1.2,<4.2`）+ `curl_cffi` 做 TLS 指纹伪装。

| 手段 | 具体值 | 位置 |
|---|---|---|
| TLS 指纹 | `impersonate="chrome120"` / `chrome` | `registration_browser.py:216`、`browser_runtime.py:6` |
| UA 固定 | `Chrome/138.0.0.0` | `app_config.py:56` |
| 端口 | `auto_port()` 随机 | `browser_runtime.py:177` |
| 扩展 | `turnstilePatch` | `:29,183` |
| React 受控输入欺骗 | 原生 setter + 清 `_valueTracker` + 派发 `beforeinput/input/change` | `registration_browser.py:650-657,945-954` |
| gRPC-web 头伪造 | `x-user-agent: connect-es/2.1.1` | `:152` |
| 进程参数 | `--proxy-server` / `--no-sandbox` / `--disable-dev-shm-usage` | `:153,169,171` |

Turnstile 的处理方式要单独说：**不程序化求解**，只读状态然后等人工（`_read_turnstile_state` 明确注释不重置不点击，`:1083`；等待提示 `:1229`；Turnstile 超时 60s，`:1193`）。这是产品定位决定的——它是"半自动"的。

### 4.4 风控闸：fail-open 的三条判定

`sso_risk.py` 拿 SSO 去读 `https://grok.com/`（`:10`），带 `sso`/`sso-rw` cookie（`:157`）+ `impersonate="chrome"`（`:160`）+ `timeout=20`（`:142`），**只认 HTTP 200**（`:173`），从 RSC 数据里正则抓 `botFlagSource`（`:68`）与 `botFlagDetails`（`:71`，按 `k=v` 拆 policy/event/risk，`:41-58`）。

拦截条件（命中任一）：
- 任一 `policy == "deny"`（`:215-218`）
- 任一 `botFlagSource ∈ {1,2}`（`:220-223`）
- 出现 `denied`

命中后写隔离文件（`:297`，`FileLock timeout=30`）并抛 `RegistrationRiskDenied`（`:443`），`registration_flow.py:615-618` 只计失败、**不入库、不发给下游**。

读不到字段或非 200 → **fail-open 继续入库**（`:447-448`）。这是刻意的：云盾 403/429/503 被单独标注"可能是出口问题"后仍放行（`:173-181`），避免批量任务被误伤。开关 `sso_risk_gate_enabled=false` 时整体跳过（`:415`）。

### 4.5 下游发布：两条出口

**grok2api 入池**：本地池写 token 文件，远端池走 admin API（`app_config.py` 里 `grok2api_remote_base/app_key/admin_username/admin_password`）。

**CPA / xAI OIDC 导出**（默认开启，`cpa_export_enabled: true`）：
1. `cpa_export.py:139-180` 把 SSO 注成 `sso`/`sso-rw` cookie 塞进 `.x.ai` 域（`:156-163`）
2. `cpa_xai` 走 device-code OAuth：`client_id b1a00492-…`、scope 含 `offline_access`（`oauth_device.py:12-15`），浏览器确认（`browser_confirm.py`），原子写 JSON（`writer.py:30-44`）
3. 产物 `xai-<email>.json`（`schema.py:27-34`），14 个字段：`type:"xai"` / `access_token` / `refresh_token` / `token_type:"Bearer"` / `expires_in` / `expired` / `last_refresh` / `email` / `sub` / `base_url` / `redirect_uri` / `token_endpoint` / `auth_kind:"oauth"` / 可选 `id_token`（`schema.py:117-133`）
4. 失败追加 `cpa_auth_failed.txt`（`email----error----时间戳`，`:210-216`）

---

## 5. 落库：8 张表，schema v7，凭证明文

SQLite，`PRAGMA journal_mode = WAL`（`storage/database.py:207-209`），统一 `BEGIN IMMEDIATE`（`:192-202`），`busy_timeout=30000` + `foreign_keys=ON`（`:177-180`），迁移用 `FileLock(path+".init.lock")` 互斥、`PRAGMA user_version` 记版本（`:205,218-221`）。

| 表 | 主键 / 唯一约束 | 位置 |
|---|---|---|
| `registration_runs` | `id` | `:18` |
| `accounts` | `id`，**UNIQUE(email, sso)** | `:31`，唯一约束 `:45` |
| `registration_attempts` | `id`，FK run CASCADE | `:47` |
| `account_artifacts` | `id`，UNIQUE(account_id, artifact_type, path) | `:61,68` |
| `job_runs` | `id` | `:70` |
| `legacy_imports` | `path` | `:97` |
| `account_tombstones` | `identity_hash` | `:120` |
| `job_accounts` | `id`，UNIQUE(job_id, account_id) | `:133,141` |

关键列：`accounts.email / password / sso / email_provider / registration_status / authorization_status / source / profile_json / registration_run_id`（`:35`）。**凭证字段名就叫 `sso`**，与 `password` 一样是普通 `TEXT`，直接 `INSERT` 原值（`:291`）。

**明文存储已被证实**：全仓 grep `encrypt|sqlcipher|Fernet|pbkdf2|chacha` 只命中代理加密套件名（`proxy_protocols.py:417-418`），无字段级加密。唯一保护是文件权限 `chmod 0o600`（`database.py:172`，`writer.py:37-44`）。

拿 `grok-register.sqlite3` 一个文件 = 全部账号可离线接管，因为 `sso` 就是浏览器会话 cookie 值（`cpa_export.py:159-162`）。

**明文账号文件**格式：`{email}----{password}----{sso}\n`（`account_outputs.py:19-23`），落 `accounts_YYYYmmdd_HHMMSS.txt`。写失败降级到 `path + ".pending.jsonl"`（含 `save_error`、`queued_at`，`:162-177`），可幂等恢复；主文件与 pending 都失败则停止下游发布。所有写走 `FileLock(path+".lock", 30)` + 临时文件 + `os.replace`（`:32-33,40,69-78`）。

---

## 6. 权限边界：这东西在你机器上能碰什么

| 面 | 实际能力 | 证据 |
|---|---|---|
| 文件系统 | 启动真实 Chromium；写 sqlite / txt / jsonl / png 截图 / proxy_pool_state.json / cpa_auths/*.json | `browser_runtime.py:153-183`、`storage/database.py`、`cpa_xai/writer.py` |
| 进程 | 拉起 Chromium 与 sing-box 子进程 | `proxy_protocol_runtime.py:91-101,168` |
| 网络 | 注册流量走代理；邮箱轮询直连 5 家第三方（DuckMail / YYDS / 自建 CF / Cloud Mail / Microsoft） | `mail_service.py:18-20`、`outlook_mail.py:21-25` |
| 凭证 | 明文保存会话 cookie 与密码；能把这些 cookie 注入浏览器再换 OIDC token | `cpa_export.py:156-163` |
| 控制面 | 本机 HTTP 服务，34 条路由，**无 token 鉴权** | `web/server.py:29,819` |

### 控制面的真实暴露面

`uvicorn.run(host="127.0.0.1", port=8092)`（`web/server.py:819`），唯一中间件是 `TrustedHostMiddleware` 白名单 `127.0.0.1/localhost/testserver`（`:31-35`）。**没有 CORS、没有 token、没有 `Depends`**——全 `web/` 目录 grep 零命中。

鉴权靠每个端点手工调 `_require_local_origin()`（要求 `Sec-Fetch-Site ∈ {none, same-origin}` 且 Origin 同源本机，`:252-261`）。

**没调这个校验的端点**：`/health`（`:264`）、`GET /api/config`（`:297`）、`/api/status`（`:484`）、`/api/logs`（`:489`）、`/api/proxy-pool/status`（`:412`）。

最危险的三个（都只有同源校验兜着）：

1. `POST /api/start`（`:743`）——在宿主机拉起真 Chromium 批量注册，一键消耗代理池、邮箱池、磁盘，产出可交付账号
2. `PUT /api/config`（`:302`）——整包覆盖持久化 `config.json`，字段含代理订阅、Cloudflare API Key、grok2api 远端管理员账号密码（`web/index.html:65`），等于改写出网链路与凭据目标
3. `POST /api/accounts/export`（`:577`）——按 ID 批量导出 `email----password----sso` 明文 `text/plain` 下载（`:591-602`）

同级的还有 `DELETE /api/accounts`（`:541`）、`POST /api/reauth/start`（`:672`）。

绑 127.0.0.1 是唯一的隔离，但端口一旦转发到公网就是全开——`frontend/src/lib/api.ts:3-11` 不带任何认证头，鉴权模型完全建立在"本机 + 同源"假设上。

### 做对了的隔离

- 容器 `security_opt: no-new-privileges:true`、`shm_size: 1gb`、`init: true`（`compose.yaml`）
- 宿主机端口映射写死 `127.0.0.1:8092:8092`（`compose.yaml:11`），不是 `0.0.0.0`
- 截图端点先 `relative_to(diagnostics_dir)` 防目录穿越再返回 PNG（`web/server.py:647-669`）
- 配置保存 mkstemp + fsync + `os.replace` + `chmod 0600`（`app_config.py:282-320`）
- 未知配置键直接拒绝（`:122-124`），8 组枚举白名单，数值范围校验（`register_count 1-2500`、`multi_thread_workers 1-8`、`cpa_mint_timeout_sec 30-1800`，`:136-148`）

---

## 7. 并发模型

`ThreadPoolExecutor`，`max_workers = len(worker_counts)`（`registration_parallel.py:255-256`），worker 默认 4、上限 8（`app_config.py:137`）。任务按 `split_worker_counts` 均分（`:28-34`）。

**隔离手段不常见但很准**：每个 worker 用 `load_isolated_module` 各载一份 `mail_service.py`（`:104`）与 `registration_browser.py`（`:120`）模块实例，绕开模块级全局 `browser/page` 单例争用——因为 `bind_runtime` 直接写 `globals()`（`registration_browser.py:74-77`）。

同步原语：`stats_lock / observer_lock / log_lock / io_lock` + `abort_event`（`:82-86`）。worker 逃逸异常即 `abort_event.set()` 并最终抛 `RuntimeError`（`:270-284`）。重试沿用 `max_slot_retry=3` / `max_mail_retry=3`（`:242-243`）。

写库并发靠"短连接 + IMMEDIATE + 忙等 30s"，高并发下串行排队而非失败——吞吐受单写者限制。

---

## 8. 可复刻清单

从零复刻需要的组件，按依赖顺序，带具体参数：

### 8.1 核心依赖

```
DrissionPage >=4.1.1.2,<4.2     # 浏览器，CDP 直连，不用 webdriver
curl_cffi ==0.13.0              # TLS 指纹伪装
filelock ==3.19.1               # 跨进程锁
lxml / cssselect                # HTML 解析
websocket-client ==1.9.0
requests ==2.32.5
fastapi >=0.115,<0.116 + uvicorn >=0.34,<0.35 + httpx >=0.28,<0.29   # 仅 WebUI
```

### 8.2 必须实现的 6 个抽象

| 抽象 | 契约 | 参照实现 |
|---|---|---|
| 邮箱 provider | `create_address() -> (email, token)` / `poll_code(token, timeout, interval) -> code` | `mail_service.py:1059,1145` |
| 代理租约 | `acquire(affinity) -> lease` / `release(lease, ok, error_class)` | `proxy_pool_v3.py:556-581,647` |
| 浏览器会话 | `start(proxy) -> page` / `wait_for(selector, timeout)` / `get_cookie("sso")` | `registration_browser.py:248,1446` |
| 阶段状态机 | 每阶段带 `retry_disposition ∈ {SAFE_NEW_LEASE, SAME_LEASE, OUTCOME_UNCERTAIN, NO_RETRY}` | `registration_flow.py:69-80` |
| 存证 | `persist_account(email, password, sso)` + pending jsonl 降级 | `storage/account_service.py:7-17`、`account_outputs.py:162-177` |
| 下游发布 | `publish(sso) -> artifacts[]`，单条失败不阻断批次 | `cpa_export.py:139-180` |

### 8.3 关键常量表（复刻时直接抄）

| 项 | 值 | 来源 |
|---|---|---|
| 注册页 | `https://accounts.x.ai/sign-up?redirect=grok-com` | `registration_browser.py:20` |
| 验证码超时 / 轮询 | 180s / 3s | `mail_service.py:423-431` |
| 重发触发点 | 每 35s | `mail_service.py:437` |
| 邮箱填写超时 | 45s | `registration_browser.py:536` |
| 资料页超时 | 120s | `:1274` |
| SSO 等待 | 120s | `:1446` |
| Turnstile 等待 | 60s | `:1193` |
| 风控 HTTP 超时 | 20s | `sso_risk.py:142` |
| 密码模板 | `"N" + hex8 + "!a7#" + urlsafe6` | `registration_browser.py:1271` |
| 生日年龄 | 20–40 | `:84` |
| UA | `Chrome/138.0.0.0` | `app_config.py:56` |
| TLS 指纹 | `chrome120` | `registration_browser.py:216` |
| 代理健康初值 / 失败系数 / 下限 | 1.0 / ×0.7 / 0.05 | `proxy_pool_v3.py:70,728-730` |
| 代理冷却 | `min(600, 30·2^(n-1))` | 同上 |
| 每节点并发 / 租约超时 | 1 / 30s | `app_config.py:36,40` |
| 探测周期 / 超时 | 900s / 15s | `:36,38` |
| 代理源上限 | 2 MiB / 10,000 条 | `proxy_pool_v3.py:24` |
| 线程上限 | 8，默认 4 | `app_config.py:137` |
| Web 端口 / 绑定 | 8092 / 127.0.0.1 | `web/server.py:819` |
| DB | `./data/grok-register.sqlite3`，WAL，schema v7 | `app_config.py:34`、`database.py:14,207` |
| CPA client_id | `b1a00492-…`，scope 含 `offline_access` | `cpa_xai/oauth_device.py:12-15` |

### 8.4 最容易漏的三个坑

1. **React 受控输入**：直接赋值 `input.value` 不触发 React 的 onChange。必须走原生 setter + 清 `_valueTracker` + 手动派发 `beforeinput/input/change`（`registration_browser.py:650-657`）。
2. **gRPC-web 帧格式**：`SetTosAcceptedVersion` 不是 JSON，是 `\x00` + 4 字节大端长度 + `0x08 0x01`，且要伪造 `x-user-agent: connect-es/2.1.1`（`:145-157`）。
3. **带认证的代理浏览器不认**：Chromium `--proxy-server` 不支持 embedded credentials，必须先桥成本地无认证端口再给浏览器（`proxy_bridge.py:411-428`）。

---

## 9. 工程质量观察

### 做对的

- **供给线解耦**：邮箱、代理、浏览器、存证、下游五条各自可失败，互不拖累
- **不确定态单独记账**：`OUTCOME_UNCERTAIN` 不重放，`uncertain_count` 独立统计——这是对"重复注册"的主动防御
- **fail-open 风控**：宁可漏筛也不误杀批量任务，且留诊断记录
- **pending 幂等恢复**：主文件写失败降级 JSONL，可重复恢复不重复入库
- **写盘原子性**：mkstemp + fsync + `os.replace` + 0600，全仓一致
- **每 worker 独立模块实例**：绕开模块级全局单例，比加锁更彻底
- **代理失败分类**：`suspected_transport` 先探针再判罚，不误杀瞬时抖动
- **配置校验严格**：未知键拒绝 + 枚举白名单 + 数值范围

### 缺口

| 缺口 | 后果 | 证据 |
|---|---|---|
| 凭证全明文 | 拿到 sqlite 即全量接管 | `database.py:35,291` |
| 控制面无 token | 本机任意进程可读状态/日志/导出凭证 | `web/server.py:29,252-261` |
| 5 个端点无 Origin 校验 | 可以从无 Origin 的客户端静默读配置与状态 | `:264,297,412,484,489` |
| 无全局熔断 | 上游全挂时只靠超时逐条耗，不快速失败 | 全文无 breaker 状态 |
| 邮箱池健康不落盘 | 进程重启后坏账号重新参与预检，重复耗启动时间 | `outlook_mailbox_pool.py:82-98` |
| 选择器硬编码 | 站点 DOM 一改全链断 | `registration_browser.py:20,184` |
| 桥每连接一线程无上限 | 高并发先撞 fd 而非 CPU | `proxy_bridge.py:137-139` |
| UA 单值固定 | 指纹聚合度高 | `app_config.py:56` |

---

## 10. 未证与边界

REA 自己声明的限制（原文，未改写）：

- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.
- Webpack/Rspack factories were recovered from AST literals; REA did not invoke push handlers or bundle bootstrap code.
- `web/index.html` has 1 inline JavaScript body starting at line 60 that was not analyzed.

本报告没有覆盖的部分：

- **没有运行任何代码**。全部结论来自 AST 静态解析与源码阅读，运行时行为（真实请求头、真实重试序列）未观测。
- `turnstilePatch` 扩展本体不在仓库里，只看到挂载点（`browser_runtime.py:29,183`），其改写逻辑未证。
- sing-box 二进制不在仓库，协议转换的边角行为依赖上游实现。
- 没有对 `accounts.x.ai` / `grok.com` 发任何请求，站点侧的真实风控参数未验证。

---

## 11. 复现这套分析

```powershell
cd "C:\AI Video Studio工程参考\_iso"
git clone --depth 50 https://github.com/AaronL725/grok-register.git ..\_upstream\grok-register
.\iso.ps1 -Target "C:\AI Video Studio工程参考\_upstream\grok-register" -Slug grok-register

# Python 语义层
$fso = New-Object -ComObject Scripting.FileSystemObject
& python $fso.GetFile(".\pygraph.py").ShortPath `
         $fso.GetFolder(".\runs\grok-register\src").ShortPath `
         $fso.GetFolder(".\runs\grok-register\out").ShortPath
```

产物索引：

| 文件 | 内容 |
|---|---|
| `out/rea-facts.json` | REA 全量证据，23.1 MB，evidence_id 可回查 |
| `out/summary.md` | REA 摘要（JS 面） |
| `out/py-graph.json` | Python 模块图 + 每模块的 import / endpoint / 环境变量 / 净调用点 |
| `out/py-report.md` | Python 摘要（100 模块 / 34 路由 / 配置键） |
| `manifest.json` | 时间、全树指纹、REA 与 Node 版本、耗时 |