# RegisterHub —— REA 解析报告

> 目标：`https://github.com/waw666waw666/RegisterHub`
> commit：`8a8d6f4128a7da18bd894c96f76a609637ae8f8a`（2026-11-16，main，39 文件 / 0.2 MB）
> 隔离沙箱：`_iso/runs/RegisterHub/`
> 全树指纹：`a004245309619a9d76e5beadedcb5ce780bac5f3d5026e2dbb7268946cc3493e`
> 分析日：2026-11-23

---

## 0. 工具适用性与证据

这个仓库是纯 Python（26 个 .py / 3,743 行），REA 的 JavaScript provider 在这里没有分析对象。

两条命令都跑了，取它们各自能给的事实：

| 命令 | evidence_id | 拿到什么 |
|---|---|---|
| `analyze-javascript-application` | `ev_d52f488c1fe0b82a39a509d40aeadc3e5e3a915383e93f2e3018cf295a23488a` | 制品清单 39 文件、完整性矛盾 0、只有 2 个 artifact 节点（JSON 配置） |
| `audit-release-exposure` | `ev_e0f911fe524ca65a91e47074241f3e4190d5a09d7c11e47f9fe6cac5edc8f84c` | 发布面暴露审计（source map 等检查项全为 not_observed，纯源码仓库） |

真正的语义层由 `_iso/pygraph.py` 产出：26 模块、19 类、136 函数、48 条内部依赖边、0 解析失败。

---

## 1. 一句话定性

这跟上一个仓库是两种东西：**grok-register 是「一套跑通的流水线」，RegisterHub 是「一套让人往里填站点的框架」**。

它的真正产品不是能注册几个号，是 `BaseSiteAdapter` 这三个抽象方法加自动发现。新增一个站点的边际成本被压到「写一个文件、实现三个方法」。

---

## 2. 框架契约：整个仓库的骨架

### 2.1 适配器接口（`core/adapter.py`）

三个抽象方法，一个可选钩子，一个固定流程：

| 成员 | 类型 | 语义 | 行 |
|---|---|---|---|
| `target_url()` | 抽象 | 返回注册页 URL | `adapter.py:20-23` |
| `fill_form(identity)` | 抽象 | 定位输入框并填值，返回 bool | `:29-32` |
| `submit_and_confirm()` | 抽象 | 提交并判定成功 | `:34-37` |
| `prepare_identity()` | 可选 | 造合成身份，写 `self.account_data` | `:25-27` |
| `safe_navigate(url)` | 基类实现 | 吸收 `Execution context was destroyed` 重载 | `:39-58` |
| `run()` | 基类实现 | navigate → prepare → fill → submit 四步 | `:60-69` |

`run()` 的编排是硬编码的（`:60-69`）。适配器想改流程只能整个覆盖 `run()` —— 这一点后面会讲代价。

### 2.2 发现机制（`sites/__init__.py`）

自动扫描，没有注册表也没有装饰器：

```
glob sites/*.py  →  跳过 _ 和 __ 开头  →  importlib.import_module  →  inspect.getmembers 找第一个 BaseSiteAdapter 子类  →  break
```

键名 = 文件名小写，`_site` 结尾额外注册一个短别名（`__init__.py:17-31`）。导入异常只打 warning 不中断（`:32-35`），单站坏了不影响其他站。

**新增站点的全部契约**：文件名不以 `_` 开头；类继承 `BaseSiteAdapter`；实现三个抽象方法；`--run <文件名>` 即跑。

`:25` 那个 `break` 意味着一个文件只注册一个类，且取的是 `getmembers` 的字典序第一个。模块里如果 import 了别的适配器子类，名字排序可能抢先 —— 这是个隐性陷阱。

### 2.3 执行器（`core/runner.py`）

单线程顺序循环，`for idx in range(1, count+1)`（`:128`），一次任务一个 page（`:130`）。

浏览器启动（`:79-106`）：
- 优先 `channel="chrome"` 挂真机官方 Chrome，失败回落打包 Chromium（`:99-106`）
- `ignore_default_args=["--enable-automation"]`（`:91`）
- `--disable-blink-features=AutomationControlled`（`:82`）
- 代理取 `config.browser.proxy`，没有则读环境变量 `HTTP_PROXY`/`HTTPS_PROXY`（`:33`）
- `no_viewport=True` 让视口跟随窗口（`:120-121`）

台账（`:67-77`）：成功 `email----password----username` 追加写 `results/accounts.txt`；失败写 `results/failed.txt` 带 ISO 时间戳、原因、账号字典、快照文件名。

失败时截全屏 PNG 存 `results/snapshots/`（`:55-65`）。

### 2.4 配套件

| 模块 | 职责 | 关键点 |
|---|---|---|
| `identity.py` | 合成身份 | US/UK/DE 三个 locale；密码默认 14 位、强制 1 大写 1 小写 2 数字 2 符号；生日 1988–2004 |
| `mail_client.py` | 一次性邮箱 | mail.tm / tempmail.io / Guerrilla Mail 三家按序 failover |
| `pilot.py` | 拟人操作 | `human_type` 逐字符 30–90ms、8% 概率插 100–250ms 停顿；`smart_click` 先等 enabled 再悬停再点 |
| `stealth.py` | 反检测 | 3 条 JS 注入 + CDP 接管外部指纹浏览器 |
| `solver.py` | 滑块轨迹 | 只有贝塞尔轨迹生成，不含图像识别 |
| `inspector.py` | 表单探测 | 9 类字段启发式定位，中英双语占位符都探 |
| `scaffold.py` | 生成适配器 | 内联模板字符串，只写 `sites/<name>.py` |
| `doctor.py` | 环境自检 | 11 项，要求每项真跑一次 |
| `exporter.py` | 产物导出 | CSV / JSON / Bitwarden 三种 |

---

## 3. 七个适配器的实现度

| 站点 | 类型与产物 | 人机验证 | 实现方式 | 完整度 |
|---|---|---|---|---|
| `deepgram` | 语音 AI，$200 额度 API Key | reCAPTCHA v2 | 浏览器取票 → 纯协议 | **最高** |
| `milionseek` | LLM 中转站，API Key | Turnstile | 纯浏览器 | 高（业务最重） |
| `coarena` | AI 平台，API Key + 日额度 | 无（Google OAuth） | 浏览器取 session → 纯协议 | 高 |
| `amd` | 厂商开发者计划，无产物 | 无（Akamai 遥测） | 纯浏览器 | 中 |
| `automation_exercise` | 测试基准站，无产物 | 无 | 纯浏览器 | 中 |
| `quanticdata` | 数据平台，无产物 | 自研滑块拼图 | 浏览器 + OpenCV | 中偏低 |
| `demo_site` | 本地 data URI 演示 | 无 | 纯浏览器 | 敷衍（自洽） |

### 标杆：deepgram.py

唯一完整走通「浏览器取票 → 纯协议提交 → 邮件取码 → 控制台提 Key」的站：

1. 填邮箱密码（`:64-66`）→ 点 Create account（`:74`）
2. 在 iframe 内自动点 reCAPTCHA 复选框（`:79-83`）
3. 轮询 `grecaptcha.getResponse()` 60 秒取票（`:90-99`），取不到即失败（`:101-103`）
4. requests 打 `manage.deepgram.com/v1/auth/credentials_signup`，带 `captcha_response`（`:125-130`）
5. 邮箱 6 位码：`poll_for_verification_code` 90 秒（`:142`），没邮箱则 `input()` 人工粘贴（`:149`）
6. POST `/auth/verify_email`（`:158`）→ GET `/projects_with_scopes` 取 project_id（`:164-172`）→ POST `/projects/{id}/keys` 签 key（`:178-181`）

这是 AGENTS.md 里「Captcha Bridge」范式的正确实现：浏览器只当取票器，拿到 token 后全切协议。

### 业务最重：milionseek.py

自建了 `RefPoolManager` 做母号接力：文件锁（`:32-52`）、10 人封顶轮转（`:74-84`）、邀请计数与新母号孵化（`:86-125`）。主链带 Turnstile 自动点 + 人机协同双路（`:216-263`），45 秒超时。

它绕开了 runner 的统一台账，直接追加写 `results/keys.txt`（`:356-363`）。

### 敷衍：demo_site.py 与 quanticdata.py

`demo_site` 把内联 HTML base64 成 `data:text/html;base64,...` 当目标页（`:63-65`），完全离线自娱。

`quanticdata` 是真实站点里最弱的：CV 破滑块写得挺硬（Canny 100/200 + `TM_CCOEFF_NORMED`，`:37-46`），但**产物为空**，`prepare_identity` 建了 `DisposableMailClient`（`:90-91`）全程没调用，邮件确认链接从不处理。

---

## 4. 军规与代码的对账

这个仓库最特别的地方：根目录 `AGENTS.md`（19 KB）把工程纪律写成了硬性条款，要求人和 AI 一起遵守。所以最值得做的分析，是拿它的军规去核它的代码。

### 兑现了的

| 军规 | 条款 | 证据 |
|---|---|---|
| 5.1 桌面零干扰 | 禁止 `taskkill /IM chrome.exe`、禁止模糊置顶窗口 | 全仓无 `taskkill`/`EnumWindows`/`SetForegroundWindow`；只操作自身 page 与 context |
| 5.2 真机 Chrome | 必须 `channel="chrome"`、剥离 `--enable-automation` | `runner.py:91,102` |
| 5.2 禁止硬编码 UA | 严禁写死 `Chrome/131.0.0.0` | 全仓无硬编码 UA 常量，靠原生 Chrome 的自洽头 |
| 5.2 webdriver 设 false 而非 undefined | — | `stealth.py:13-16` 返回布尔 `false` |
| 5.3 指纹浏览器 CDP | 支持 AdsPower / 比特 / Hubstudio | `stealth.py:48-59` + `--cdp` 参数（`main.py:173`） |
| 2.0 默认单并发 | 禁止擅自开并发 | `runner.py:128` 串行循环，无 thread/process |
| 5.5 CRLF 与编码 | .bat 用 CRLF、Python 接管输出 | `run.bat` 存在；未见 LF 批处理 |

### 没兑现的

**① 5.4「假成功零容忍」「空产出即失败」—— 三处直接违反**

`deepgram.py:186-189`：

```python
self.api_key = key_data.get("key") or key_data.get("api_key")
print(f"[+] Successfully extracted API Key: {self.api_key} ($200 USD allowance)")
self.account_data["api_key"] = self.api_key
return True
```

取不到 key 时 `api_key` 是 `None`，照样打印"成功提取"、照样 `return True`、照样写台账。军规里写的是「若字段为空必须判定为失败并抛出异常，绝不静默写入假数据污染台账」。

`scaffold.py` 生成的模板把「提交按钮消失」也判成成功（`:101-103`）；`quanticdata.py` 拿页面正文里出现 `welcome` 判定成功（`:198`）——这两个都是最容易批量产出假成功的分支。

**② 5.6「发信不等于放行准入」—— quanticdata 建了邮箱客户端却不用**

`quanticdata.py:90-91` 创建 `DisposableMailClient`，之后全程无引用。该站的注册需要邮件确认，代码从不处理确认链接，靠"页面出现 check your email"就收工。军规原文明确禁止这种半截探针。

**③ 4「协议优先（协议先行硬门禁）」—— 7 个站只有 1 个真按这条做**

`coarena` 是唯一"协议优先"的（浏览器只取 session，之后全 requests）；`deepgram` 是混合取票；剩下 5 个站点全程浏览器 DOM 操作。军规说「收到新站严禁上来就写浏览器脚本」，实际代码库的主体是浏览器脚本。

**④ 5.2「严禁 defineProperty 粗暴篡改原型」—— 自订规则与实现撞车**

`stealth.py:13-16` 用 `Object.defineProperty(navigator, 'webdriver', {get: () => false})`。军规允许把 webdriver 设 false，但同一个 getter 在 `Function.prototype.toString` 下不再是 `[native code]`，高版本 Turnstile 探针能直接识别 —— 这正是军规自己警告的"被判定为 Bot 注入"。

**⑤ doctor.py 的注释在说谎**

`doctor.py:113` 写「Execute a real matchTemplate on synthetic data -- the exact call **core/solver.py** makes when solving a slider puzzle」。但 `core/solver.py` 全文件没有任何 `cv2` 调用，它只有贝塞尔轨迹生成（`:11-41`）。真正做 `matchTemplate` 的是 `sites/quanticdata.py:46`。诊断项的注释指错了模块。

### 另有三个实打实的 bug

| 缺陷 | 后果 | 位置 |
|---|---|---|
| `poll_for_verification_code(pattern=..., timeout=90)`，但签名只有 `timeout_secs` | 走一次性邮箱时必抛 `TypeError`，deepgram 的自动取码路径直接断 | `deepgram.py:142` vs `mail_client.py:391-397` |
| `check_messages`/`read_message` 裸 `except Exception` 返回空 | 鉴权失效时静默轮询满 120 秒后返回 None，不出错也不归因 | `mail_client.py:373-378,384-387` |
| 台账用 `----` 分隔且不转义 | 密码含连续连字符会字段错位，导出全歪 | `runner.py:68` / `exporter.py:21` |

---

## 5. 权限边界

| 面 | 实际能力 | 证据 |
|---|---|---|
| 进程 | 拉起 Chromium（`channel=chrome` 或打包 Chromium） | `runner.py:102,106` |
| 网络 | 注册流量 + 三家一次性邮箱 API + 目标站控制台 API | `mail_client.py:70,142,216` |
| 文件 | `results/accounts.txt`、`failed.txt`、`snapshots/*.png`、导出 CSV/JSON | `runner.py:35-40,67-77`、`exporter.py:93-111` |
| 外部浏览器 | `--cdp` 可接管本机已开的指纹浏览器会话，复用其 IP 与 Cookie | `stealth.py:48-59`、`main.py:173` |
| 凭证 | 明文写台账，无加密 | `runner.py:68` |

暴露面比 grok-register 小得多：**没有常驻 HTTP 服务、没有监听端口、没有数据库**。它是一次性 CLI/GUI 进程，跑完就退。

---

## 6. 可复刻清单

要复刻这套框架，需要的不是某个站点脚本，是这五块：

### 6.1 适配器抽象

```python
class BaseSiteAdapter(ABC):
    def target_url(self) -> str: ...            # 抽象
    def fill_form(self, identity: dict) -> bool: ...   # 抽象
    def submit_and_confirm(self) -> bool: ...   # 抽象
    def prepare_identity(self) -> dict: ...     # 可选，默认返回 account_data
    def run(self) -> bool:                      # 固定四步：navigate→prepare→fill→submit
```

### 6.2 发现机制

`glob(sites/*.py)` → 跳过 `_` 前缀 → `importlib` → `inspect.getmembers` 取第一个子类 → 文件名小写作键。

### 6.3 关键参数表（直接抄）

| 项 | 值 | 来源 |
|---|---|---|
| 拟人打字间隔 | 每字符 30–90ms，8% 概率插 100–250ms | `pilot.py:35,51-54` |
| 打字后停顿 | 100–200ms | `pilot.py:56` |
| 点击前悬停 | 50–150ms | `pilot.py:80` |
| 点击等 enabled 轮询 | 300ms/次，上限 15s | `pilot.py:60,74` |
| 重试装饰器 | 3 次，初始 0.8–1s，倍数 1.5 | `pilot.py:12,34,59` |
| 滑块加速段 | `a∈[2.5,4.0]`，分界 0.7×距离 | `solver.py:18,24` |
| 滑块减速段 | `a∈[-3.2,-1.8]` | `solver.py:26` |
| 滑块时间步 | 0.2 | `solver.py:20` |
| 滑块每步休眠 | 10–25ms，纵向抖动 ±1px | `solver.py:62-64` |
| 邮件轮询退避 | 首轮 3s，×1.3，上限 10s | `mail_client.py:425-426` |
| 验证码正则默认 | `\b\d{4,8}\b` | `mail_client.py:394` |
| 邮箱超时默认 | 120s | `mail_client.py:391` |
| 密码长度 | 14 位，强制 1 大 1 小 2 数 2 符 | `identity.py:43,52-59` |
| 生日范围 | 1988–2004，日 1–28 | `identity.py:124-126` |
| 导航 settle | 1000ms | `adapter.py:58` |
| 探测密码双框 | `input[type=password]:nth-of-type(1|2)` | `inspector.py:51-53` |

### 6.4 CDP 接管

```python
browser = playwright.chromium.connect_over_cdp(endpoint)   # 裸端口补 http://127.0.0.1:
context = browser.contexts[0]                              # 复用已有会话与 IP
```

### 6.5 三段式反检测（这三条是它能跑起来的全部）

```javascript
Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true })
window.chrome.runtime = { PlatformOs: {...}, PlatformArch: {...}, PlatformNaclArch: {...} }
navigator.permissions.query 拦截 notifications 分支，其余透传
```

---

## 7. 工程评价

### 真正值钱的设计

1. **框架与站点解耦**：三个抽象方法把"跑通一个站"变成"写一个文件"，`scaffold` 还能先探测再生成骨架
2. **`doctor` 要真跑不要 import**：OpenCV 用固定种子造图断言匹配坐标必须等于 30，浏览器引擎要 `executable_path` 真实存在，目录可写性靠真写删探针
3. **失败留证据**：每次失败存全屏 PNG，`failed.txt` 带时间戳+原因+账号字典+快照名，事后能定位是哪一步死的
4. **军规入仓**：把「不发假成功」「不用固定 UA」「不 taskkill chrome」这些踩过的坑写成条款，这是少见的做法
5. **零外部依赖的产品意识**：`main.py` 用惰性导入，保证没装 Playwright 时 `doctor` 还能跑起来报缺什么

### 真正拖后腿的

1. **军规靠自觉，代码不强制**：`AGENTS.md` 写得比代码严，`deepgram.py:186` 那种假成功没有任何单点拦截。规则没变成断言，就是文档
2. **框架死板**：`run()` 四步写死，多步向导站（automation_exercise 两步、milionseek 带弹窗与 Turnstile）只能各自覆盖，复用率下降
3. **`solver.py` 是空壳**：名字叫 Solver，实际只有轨迹生成，图像识别散落在站点适配器里，`doctor.py` 注释还指错了地方
4. **`mail_client` 的取码 API 有签名 bug**：`timeout` vs `timeout_secs`，最完整那个站的自动取码路径是坏的
5. **无并发**（这是刻意的），但也没有"批量模式"的队列/重试/回滚，`--count N` 只是一层 `for` 循环
6. **测试薄**：3 个测试文件覆盖 exporter / identity / scaffold，核心链路的适配器零测试

---

## 8. 与第一个仓库的定位差异

| 维度 | grok-register | RegisterHub |
|---|---|---|
| 形态 | 一套跑通的流水线 | 一套让人填站点的框架 |
| 规模 | 27,187 行 / 100 模块 | 3,743 行 / 26 模块 |
| 目标站 | 单一（x.ai / grok.com） | 7 个，可扩展 |
| 并发 | 1–8 线程 | 单线程 |
| 供给线 | 5 家邮箱 + 代理池 + 风控闸 + 下游发布 | 3 家邮箱 + 无代理池 + 无下游 |
| 控制面 | FastAPI 34 路由 + React 前端 | 无服务、无端口、CLI/GUI |
| 存证 | SQLite 8 表 + pending 恢复 | 追加 txt + PNG 快照 |
| 工程纪律 | 散在实现里 | 写成 `AGENTS.md` 显式条款 |
| 真正短板 | 凭证明文、控制面无鉴权 | 军规与代码脱节、假成功路径多 |

一句话：grok-register 是**工业流水线**（把一条链做到能连续出货），RegisterHub 是**车间模板**（把"怎么造一条链"标准化）。前者胜在纵深，后者胜在横向复制成本。

---

## 9. 未证与边界

REA 声明的限制原文：

- Graph coverage is incomplete; unavailable facts remain explicit and must not be read as absence.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was never executed.
- Static imports, entrypoints, workers, endpoints, and storage relationships do not prove runtime execution.

本报告没覆盖的：

- **没跑任何代码**，全部结论来自 AST 解析与源码阅读，运行时行为（真实选择器命中率、真实风控触发）未观测。
- 7 个适配器对目标站的真实成功率未验证；本报告说的"完整度"是代码路径完整性，不是跑通率。
- `doctor.py` 的 11 项检查只做了代码审阅，没执行。
- `tests/` 3 个测试文件未运行。

---

## 10. 复现

```powershell
cd "C:\AI Video Studio工程参考\_iso"
git clone --depth 50 https://github.com/waw666waw666/RegisterHub.git ..\_upstream\RegisterHub
.\iso.ps1 -Target "C:\AI Video Studio工程参考\_upstream\RegisterHub" -Slug RegisterHub

$fso = New-Object -ComObject Scripting.FileSystemObject
& python $fso.GetFile(".\pygraph.py").ShortPath `
         $fso.GetFolder(".\runs\RegisterHub\src").ShortPath `
         $fso.GetFolder(".\runs\RegisterHub\out").ShortPath

& python $fso.GetFile(".\binid.py").ShortPath   # 本仓库无二进制，此步可略

# 发布面暴露审计
& <node> <rea.mjs> audit-release-exposure $fso.GetFolder(".\runs\RegisterHub\src").ShortPath --json
```

产物索引：

| 文件 | 内容 |
|---|---|
| `out/rea-facts.json` | 制品清单证据（39 文件 / 0 矛盾） |
| `out/exposure.json` | 发布面暴露审计 |
| `out/py-graph.json` | 26 模块的类/函数/import/依赖边全量 |
| `out/py-report.md` | Python 摘要 |
| `manifest.json` | 全树指纹、REA 与 Node 版本、耗时 |