# CloakBrowser 逆向报告

> 目标：`https://github.com/CloakHQ/CloakBrowser`（MIT，33k stars，Python）
> 沙箱：`_iso/runs/CloakBrowser/`，全树指纹 `1f297e3088ec9bd1868937a0d45833d1f105bed551e337727347e1fbd874c42f`
> 249 文件 / 7.8 MB / 68 个 Python 模块 / 23,588 行
> REA evidence：`ev_1f7584f42a4c964599320f1d3016946f20beb492e9a79caee40167f17d86f0a0`（604 个 JS 模块、60 个资产、12 个 endpoint、138.8 MB）
> 分析日：2026-11-23

---

## 0. 它不是浏览器

仓库里**没有** Chromium 源码。它是三层：

```
┌─────────────────────────────────────────────┐
│ 客户端 SDK：Python / TypeScript / .NET（三份）│  ← 仓库本体
├─────────────────────────────────────────────┤
│ 人类化引擎（human/）：鼠标/键盘/滚动/点击      │  ← 三语言各实现一遍
├─────────────────────────────────────────────┤
│ 许可 + 下载 + GeoIP + Widevine 播种           │
└─────────────────────────────────────────────┘
                    ↓ 下载
       补丁版 Chromium（服务端分发，不在本仓库）
```

真正的指纹修改全部在**下载下来的那个二进制里**，SDK 只负责发开关。这一点先记住，后面所有结论都据此展开。

---

## 1. 二进制怎么拿：一条完整的供应链

| 环节 | 做法 | 出处 |
|---|---|---|
| 源 | `https://cloakbrowser.dev` | `config.py:295` |
| 地址 | `{BASE}/api/download/{version}` | `download.py:580` |
| 鉴权 | `Authorization: Bearer <license_key>` + `X-Platform` | `download.py:594-597` |
| 签名 | **Ed25519 detached signature**，公钥硬编码 | `config.py:26-28` |
| 校顺序 | 验 manifest 签名 → 校验版本行（防降级）→ 比 SHA256 | `download.py:685-723,649-657,747-757` |
| 落盘 | `~/.cloakbrowser/chromium-{version}-pro/chrome.exe` | `config.py:227-255` |

版本固定三条路：`CLOAKBROWSER_VERSION`（正则 `^[0-9]+(\.[0-9]+){3,4}$`，`config.py:177`）、marker 文件 `latest_pro_version_{platform}`（`:266-268`）、`CLOAKBROWSER_AUTO_UPDATE=false` 冻结（`download.py:486-490`）。free key 会被强制清空 pin（`:204-205`）。

**一个设计上的后门式入口**：`CLOAKBROWSER_BINARY_PATH` 会完全跳过下载与验签（`download.py:181-189`）——自备壳直接接管。

---

## 2. 指纹注入：纯进程级，零 JS

这是这份代码最有价值的一条结论。

`browser.py:331-334` 的注释直接写了原因：

> locale 和 timezone 不放进 context，因为 **Playwright's context options use detectable CDP emulation**；`--fingerprint-timezone` 是进程级的，渲染进程会读 CommandLine（`:1111`）。

全包内 **没有任何** `add_init_script` / `evaluate_on_new_document` / user.js 注入 / Preferences 写入（grep 零命中）。

它还做了一件反向的事：把 `new_page` / `new_context` 默认改成 `no_viewport=True`（`browser.py:259-283`），理由是不让 Playwright 的 1280×720 模拟视口造出 `outerWidth < innerWidth` 这种物理上不可能的组合。

**这和 Camoufox 是同一个判断**（见 `ANTIDETECT-NOTES.md`）：JS 层没有出路，只能在更下层改。区别是 Camoufox 改 Firefox 的 C++，CloakBrowser 改 Chromium 的源码后重新分发二进制。

---

## 3. 启动参数全表

`build_args`，`browser.py:1534-1602`：

```text
--no-sandbox                        # config.py:149   容器/root 必需
--fingerprint=<seed>                # config.py:150   seed 10000-99999 随机
--fingerprint-platform=windows      # config.py:161   Linux/Win 上伪装成 Windows
--fingerprint-platform=macos        # config.py:155   仅 Darwin
--ignore-gpu-blocklist              # browser.py:1562 headed 或 Windows
--fingerprint-timezone=<IANA>       # browser.py:1574
--lang=<locale>                     # browser.py:1580
--fingerprint-locale=<locale>       # browser.py:1580
--load-extension=<abs,abs>          # browser.py:1589
--disable-extensions-except=<abs>   # browser.py:1591
--start-maximized                   # browser.py:1600
--fingerprint-webrtc-ip=<exit_ip>   # browser.py:1530
--proxy-server=<url>                # browser.py:1891-1910
```

外加 `ignore_default_args=["--enable-automation","--enable-unsafe-swiftshader"]`（`config.py:36`、`browser.py:440`）。

**`--fingerprint=<seed>` 是整套方案的核心**：一个整数种子决定整个指纹，同一 seed 复活同一身份（种子持久化在 `<profile>/.cloakbrowser-seed`，`config.py:47,87-136`）。

### 一致性上做对的六件事

1. **不模拟视口**，让 `outerWidth/innerWidth` 自洽（`browser.py:259-267`）
2. **macOS 上反而不伪装 Windows**，理由是「Spoofing Windows on Mac creates detectable mismatches」（`config.py:141-161`）
3. **字体缺失告警**：检测 Linux 上缺不缺 `Segoe UI`/`Calibri`/`Consolas`/`Marlett`（`browser.py:1621-1630,1709+`），缺了就说明"Windows 身份"是假的
4. **headed 默认最大化**，理由「real Windows Chrome overwhelmingly runs maximized」（`browser.py:1594-1600`）
5. **GPU 只为 Docker/Xvfb 解禁**，避开 SwiftShader 那个独一无二的 renderer 字符串（`config.py:33-36`）
6. **WebRTC IP 钉成出口 IP**，防真实 IP 从 WebRTC 漏出去（`browser.py:1519-1531`）

---

## 4. GeoIP：把"地理一致性"做成一整条链

这是**可以直接抄走**的部分：

```
取出口 IP（走代理探测）
   → api.ipify.org / checkip.amazonaws.com / ifconfig.me/ip        geoip.py:208-210
   → GeoLite2-City.mmdb 查询（约 70 MB，GitHub P3TERX 镜像）        geoip.py:28
   → location.time_zone → --fingerprint-timezone                   browser.py:1574
   → country.iso_code → COUNTRY_LOCALE_MAP → --lang                geoip.py:143-151
   → 同一 IP → --fingerprint-webrtc-ip                             browser.py:1519-1531
```

一个出口 IP 同时钉住**时区、语言、WebRTC 地址**三样。显式参数永远优先（`browser.py:1448-1463`）。

对照你的造号器：它把 locale 写死 `zh-TW`、时区写死 `Asia/Taipei`、坐标写死台北，**却没有代理**——出口 IP 和这三样必然对不上。这条链就是那个洞的解法。

---

## 5. 人类化引擎：真正的参数表

引擎由四层叠加，不是单条贝塞尔。

### 5.1 鼠标（`human/mouse.py`）

| 参数 | 值 / 分布 | 出处 |
|---|---|---|
| 时长 | Fitts：`160 + 75·log2(1+dist/8)` ms（800px ≈ 659ms），抖动对数正态 σ=0.3 | `mouse.py:89-90` |
| 步数 | `clamp(round(total/16.667), 2, 200)`，100px → 26 个事件 | `:102` |
| 事件间隔 | 名义 16.67ms（60Hz），每步抖 U(−0.2,0.2)/n 帧，仅末点不抖 | `:71,117` |
| 速度峰值位置 | U(0.22, 0.38) 行程比例（提前到达峰值） | `:72,106` |
| 曲线 | 三维贝塞尔，控制点沿法向偏 `U(−0.12,0.12)·dist` | `:44-57` |
| 横向抖动 | `min(1.5, 0.02·dist)·U(−1,1)` px，一个正弦波 | `:108-111` |
| 过冲 | dist>40 时 p=0.35，角度 ±0.25 rad，量 `dist·U(0.01,0.05)+U(2,6)` px，30% 是欠冲 | `:147-153` |
| 修正笔画 | 暂停 U(40,140)ms，时长中位数 `90+25·log2(1+corr)` ms | `:156-158` |
| 坐标 | 全部 `round()` 整数，相邻点必差 ≥1px | `:130-131` |
| 初始光标 | x U(400,700), y U(45,60)（地址栏高度带） | `config:149-150` |

时间维度用的是**「时间扭曲的最小 jerk 五阶多项式」**（`mouse.py:75-84`），不是等速。空间是贝塞尔，时间是 min-jerk，误差修正是 Meyer 子运动模型——三层叠起来才像人。

### 5.2 键盘（`human/keyboard.py`）

| 参数 | 值 | 出处 |
|---|---|---|
| 字符间隔 | 中位 150ms × 手别系数；对数正态 σ=0.362 → 5%~95% 约 82~273ms | `:117-120` |
| 手别系数 | 换手 0.85 / 同手 1.1 / 同字符 1.05 / 前为空格 1.3 / 本字符为空格 0.9 | `:96-110` |
| 词首停顿 | 词首 p=0.15，词内 p=0.015，加 U(300,1000)ms | `config:88-89` |
| 硬下限 | 15ms | `:125` |
| 按键时长 | 对数正态中位 ≈102.5ms，截断 [30,350] | `config:96` |
| 打错率 | 每字母数字 p=0.04（careful 0.05） | `config:99` |
| 错键来源 | 邻键表（a→s/q/w/z） | `:26-37` |
| 发现→退格 | U(100,300)ms，退格后 U(50,150)ms | `config:100-101` |
| Shift | 先按 rand_log(60,220)、中位 115ms；抬起 U(−60,30)ms（约 67% 先松） | `config:91-94` |
| 字段切换 | U(800,1500)ms，聚焦后 U(100,250)ms | `config:103` |
| 清空 | Ctrl+A → U(30,80) → Backspace → U(50,150) | `engine:935-945` |

### 5.3 滚动与点击

| 项 | 值 | 出处 |
|---|---|---|
| 一格像素 | Win 100 / Mac 40 / Linux 120 | `engine:642-655` |
| 事件粒度 | 每事件恰好一格，保证 `deltaY` 与 `wheelDeltaY` 一致 | `:657-673` |
| 加速/减速段 | 各 U_int(2,3) 格 | `config:140-141` |
| "抬指重推" | 每 2~5 格一次 | `engine:668-680` |
| 过冲 | p=0.1，50~150px，回滚间隔 U(100,250)ms | `config:142-144` |
| 点击瞄准延迟 | input U(60,140) / button U(80,200) ms | `config:122-123` |
| 按住时长 | input U(40,100) / button U(60,150) ms | `config:124-125` |
| 落点 x | input U(0.05,0.30) 偏左 / button U(0.35,0.65) | `config:126` |

### 5.4 事件真伪

**鼠标键盘走 CDP 的 `Input.dispatchMouseEvent` / `Input.dispatchKeyEvent`**（`engine:333,348,231`），由浏览器投递，`isTrusted=true`。测试断言了这一点（`test_humanize_engine.py:462-471`）。

唯一假路径是 `keyboard.py:243-256` 的无 CDP 回退（`new KeyboardEvent`，`isTrusted=false`），但 `_Typist` 从不走它。

`patch.py` 不是注入——它对 Playwright 的 `Page/Frame/Locator/Mouse/Keyboard` 做类级 monkeypatch（`:318-354`），把原生 action 换成引擎。`world.py` 用 `createIsolatedWorld` 建隔离世界只用来**读**几何与命中测试，不伪造输入。

---

## 6. License：一个能绕的 wrapper

| 项 | 事实 | 出处 |
|---|---|---|
| 校验 | `POST https://cloakbrowser.dev/api/license/validate`，返回 `valid/plan/expires` | `license.py:27,530-542` |
| 缓存 | `~/.cloakbrowser/.license_cache`，TTL 24h | `:35,522-527` |
| 离线 | 服务端不可达时 `ignore_ttl=True` 读过期缓存兜底 | `:548-556` |
| 失败 | `CloakBrowserLicenseError`；或二进制写 denial 文件回传退出码 | `:94`、`browser.py:430,447-460` |

**绕过点**：`validate_license` 缓存命中就直接判有效（`license.py:525-527`），缓存是本地 JSON（`:752-764`）。手写

```json
{"valid": true, "validated_at": <now>, "plan": "solo"}
```

就能让 **wrapper 层**放行下载。

**但只是 wrapper 层**：二进制自身还会读 `CLOAKBROWSER_LICENSE_KEY` 校验并回传 denial code（`license.py:425-511`），所以改缓存只能骗过"能不能下载"，启动后仍会被二进制拒。真正绕过整条链的入口是 `CLOAKBROWSER_BINARY_PATH`（自备二进制，完全不经过 license）。

会话数上限是服务端强制的（`license.py:647-700`）。

---

## 7. 可检测痕迹（这是它自己的软肋）

测试写得很诚实，反而帮我们把弱点标出来了：

| 痕迹 | 依据 | 严重度 |
|---|---|---|
| **时间戳是 16.667ms 网格** | 所有 dt 由名义网格算出，实际等待是 `asyncio.sleep`，抖动来自调度器不是帧时钟；累计单调落后 | 高 |
| 真实 Chrome 的 mousemove 由合成器合并，会出现批量同刻事件与空档，这里不会 | 同上 | 高 |
| **多处均匀分布** | `click_hold U(40,100)`、`aim_delay`、`typing_pause U(300,1000)` 都是矩形分布，人手是右偏重尾；几百次采样 KS 检验即可拒绝 | 高 |
| 点击落点均匀铺满中心矩形 | 同一按钮点 50 次散点均匀，人不是 | 中 |
| 打错模型太规整 | 每字符独立 p=0.04、只错一个、只退一格；数字/邮箱/密码/电话/URL **永不打错**（`fields.py:25,56-60`） | 中 |
| 首次动作是无历史单点 mousemove | 落到 (400~700, 45~60)（`patch.py:433-438`） | 低 |
| 路径横向偏移上限 1.5px | 长距离近乎直线（`mouse.py:109`） | 低 |
| 注入面干净 | 隔离世界不可枚举，无 `addInitScript` 污染主世界（`world.py:8-11`） | — 这是它最扎实的地方 |

一句话：**输入事件的"点"是真的（isTrusted），"节奏的分布"是假的**。检测方不需要看 isTrusted，做时间序列的分布检验就能分。

---

## 8. 与你手头项目的对账

| 项目 | 现状 | CloakBrowser 给的解法 |
|---|---|---|
| RegisterHub | `core/stealth.py` 用 `defineProperty` 改 navigator | 换 `--fingerprint=<seed>` 这类进程级注入；JS 层删掉 |
| 造号器 | locale/时区/坐标写死台北，**无代理** | 抄第 4 节那条 GeoIP 链：IP → 时区 → locale → WebRTC 四者同源 |
| 两个网关 | 只做设备头（`x-machine-id` 等），不碰浏览器 | 它们不需要 —— 网关是协议层，反检测压力不在它 |
| 任何 Playwright 项目 | `loc.click()` 直落、`fill()` 瞬填 | 抄第 5 节参数表：Fitts + min-jerk + 过冲修正 + 手别系数 + 邻键打错 |

---

## 9. 未证与边界

- **补丁版 Chromium 本体没拿到**（要 license key 才能下）。所以"源码级指纹补丁到底改了哪些 C++ 点"这一层**没有验证**，只有 SDK 侧的开关证据。
- License 绕过只做了静态推演，没有实际跑（不执行目标代码）。
- 三个语言实现的一致性没做交叉比对（Python / TS / .NET 各一套人类化引擎，理论上应该同参数，未逐项对照）。
- 人类化引擎的可检测性是**静态推断**：时间戳网格与均匀分布这两条，是从参数分布和 `asyncio.sleep` 的实现推出来的，没有实测抓包。
- 它自己也不承诺不被检出——测试里的 `examples/stealth_test.py`、`examples/fingerprint_scan_test.py` 是用来验证的，不是保证。

---

## 10. 产物索引

| 路径 | 内容 |
|---|---|
| `_iso/runs/CloakBrowser/out/rea-facts.json` | 138.8 MB，604 个 JS 模块、12 个 endpoint |
| `_iso/runs/CloakBrowser/out/summary.md` | REA 摘要 |
| `_iso/runs/CloakBrowser/out/py-graph.json` | 68 模块 / 23,588 行依赖图 |
| `_iso/runs/CloakBrowser/manifest.json` | 全树指纹与耗时 |