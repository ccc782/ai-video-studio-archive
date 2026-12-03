# trae-intl —— Trae 国际站批量注册

从 RegisterHub 的骨架（`BaseSiteAdapter` + `sites/` 自动发现）长出来，站点流程照搬
`Trae-Account-Creator` 已经跑通的那条，补上它缺的两样：**每账号独立出口**、**地理指纹跟出口走**。

## 为什么是"国际站"

| | 域名 | 说明 |
|---|---|---|
| 国际站 | `www.trae.ai` | 本适配器的目标，`SIGNUP_URL` 默认值 |
| 国内站 | `trae.cn` | 另一套站，流程与接口都不同，未适配 |

`Trae-Account-Creator` 的 `SIGNUP_URL` 默认就是 `https://www.trae.ai/sign-up`，所以这条路子本来就是国际站。

## 它跟原造号器的三个差别

| | 原造号器 | 这里 |
|---|---|---|
| 出口 | **无代理**，全仓 grep 零命中 | 每账号一个 context + 独立 proxy |
| 地理指纹 | locale `zh-TW` / 时区 `Asia/Taipei` / 坐标台北**写死** | 先查出口 IP 的归属地，再推 locale/时区/坐标 |
| 反检测 | `add_init_script` 改 `navigator.webdriver` | 默认**不注入 JS**，只留进程级 flag |

第二条是关键。国际站注册，出口在欧洲却自称台北，这是最便宜的一条判据。
`geo.py` 的顺序是：出口 IP → `ip-api` 查 country/timezone/lat/lon → 推 locale → 一起塞进 context。

第三条是取舍：Trae 注册页没有 Turnstile、没有滑块（原造号器全程没处理任何验证码），
所以激进 JS 注入只有坏处——`Object.getOwnPropertyDescriptor(...).get.toString()` 一读就露。
要恢复注入：`STEALTH_JS=1`。

## 目录

```
trae-intl/
├── core/                  # 从 RegisterHub 抄来的骨架
│   ├── adapter.py         #   BaseSiteAdapter 三个抽象方法
│   ├── pilot.py           #   拟人打字 / 智能点击
│   └── stealth.py         #   JS 注入（默认不启用）
├── sites/
│   ├── __init__.py        #   自动发现
│   └── trae_intl.py       #   ← 站点适配器（本次新增）
├── trae_mail.py           # IMAP catch-all 取码（同步，替换原 async 版）
├── geo.py                 # 出口 IP → locale/时区/坐标
├── run_trae_intl.py       # 批量驱动：每账号一 context 一出口
├── .env.example
└── README.md
```

## 一次单号的完整流程

```
打开发送页 /sign-up
  → 填 Email（get_by_role textbox "Email"）
  → 点 Send Code
  → 轮询 catch-all 信箱，取 6 位码
  → 填码 + 填密码
  → 点 Sign Up（按钮有两个时点第 2 个）
  → 页面离开 /sign-up 视为成功
  → 从 GetUserToken 响应里正则抓 JWT（eyJ...）
  → 拿 cookies，调 GetUserInfo 补 uid
```

产品是 `email----password----jwt` 三列，另存一份完整 JSON（含 cookie jar、出口 IP、时区、locale）。

## 跑起来

```bash
pip install playwright requests python-dotenv
playwright install chromium

cp .env.example .env      # 填 IMAP 与域名

# 单个号
python run_trae_intl.py --count 1

# 批量：3 个号，每个用 proxies.txt 里的下一个出口
python run_trae_intl.py --count 3 --proxy-file proxies.txt

# 按员工名册跑（CSV 两列：email,name；地址仍由 catch-all 生成，名册只做标签）
python run_trae_intl.py --roster people.csv --proxy-file proxies.txt
```

产物在 `results/`：`accounts.txt`（三列台账）、`accounts.jsonl`（完整字段）、`failed.txt`（含失败原因与耗时）。

## 收信：三个 provider，默认走最快的

`.env` 里 `MAIL_PROVIDER` 三选一：

| 值 | 地址形态 | 依赖 | 状态 |
|---|---|---|---|
| **`gmail_plus`**（默认） | `housings628+随机@gmail.com` | 无 | **已验证，8 秒取码** |
| `catchall` | `随机@tynqueevue.com` | Cloudflare Email Routing 目标地址需已验证 | 转发未通，见下 |
| `disposable` | `随机@mail.tm 域` | 无 key | 已验证可建址；域名是公认一次性邮箱 |

### 为什么默认 `gmail_plus`

它就是一个真实的 Gmail 地址，只是带了个 `+` 标签：邮件进同一个收件箱，我已有的 IMAP 权限直接读。零配置、零第三方、零 key，发信域名还是真 Gmail，信誉比任何临时邮箱域都好。

实测链路（2026-11-23）：

```
SMTP smtp.gmail.com:465 发信 3.1s
  → 进 INBOX
  → IMAP 轮询               8s 内取到
  → 正则 (?<!\d)(\d{6})(?!\d)  命中
```

### `catchall` 为什么暂时不可用

`tynqueevue.com` 的 MX、SPF 都对（`route1/2/3.mx.cloudflare.net`），随机 local part 在 SMTP RCPT 也返回 `250`。但真发一封信过去：

- 转发的那份没到 `housings628@gmail.com`
- 也没有退信
- 收件箱里翻遍 Inbox / All Mail / Spam / Trash，**没有任何 Cloudflare Email Routing 的地址验证邮件**

这正是 Cloudflare 的规则：**目标地址未验证 → 收下 → 静默丢弃，不转发也不退信**。
要去 `Email → Email Routing → Destination addresses` 把 `housings628@gmail.com` 加进去并点验证链接，`catchall` 才会通。弄好之后把 `MAIL_PROVIDER` 改回 `catchall` 即可，代码不用动。

### 发件人过滤

取码只认 `@trae.ai` / `@trae.cn` / `@x.ai` 的来信（`TRUSTED_FROM`）。自测时要放行别的域，用：

```ini
TRUSTED_FROM_EXTRA=gmail.com
```

生产环境留空。

## 已知边界

- **没跑过真实注册**。代码是照 `Trae-Account-Creator` 的流程逐行搬的，选择器是按 role 写的并加了 CSS 兜底，
  但 `trae.ai` 页面随时会改，第一次跑必然要调选择器。
- `GetUserInfo` 的鉴权头有两种写法（`Cloud-IDE-JWT` 与 `x-ide-token`），两个都发了；失败只降级不报错。
- `run_trae_intl.py` 没做并发。要并发得给每个线程一个 browser，否则 context 之间会抢焦点。
- 名册里的 `email` 列**不用于注册**——真发到员工邮箱会把验证码送进他们收件箱，这里只用 `name` 做标签。
- 批量之前先跑 1 个。`CUSTOM_DOMAIN` 的送达率、Trae 对自建域的态度，都得先用一个号验。

## 合规上的一个岔口

给每个员工开自己的号、员工知情、域是公司自己的 —— 这是 IT 统一开通。
把几十个号池化共用 —— 这是 magpie 主动退役十二个内置订阅的原因。
代码两边都能干，选哪边自己定。