# 反检测路线笔记：Camoufox 的五条原则，和你手头项目的对账

> 来源：`https://camoufox.com/` 与 `/stealth/`（2026-11-23 抓取）
> 这不是项目，是方法论。下面是能直接搬走的部分，以及它照出你现有代码里的四个洞。

---

## 一、Camoufox 的核心主张

### 1. JS 注入必被检测，只能在 C++ 层改

原文的三条判据：

- `Object.getOwnPropertyDescriptor` 能看出属性被重写
- 函数的 `toString()` 不再返回 `[native code]`，就知道被劫持
- window 上下文与 worker 线程的数据对不上

结论：**任何 `add_init_script` 都留痕**。绕过一种检测，还有更深的一层等着。

Camoufox 的做法是在 C++ 实现层拦截，劫持后的对象在页面看来完全原生。

### 2. 指纹要"一致"，不是"完整"

原文举的例子最狠：

> A Windows user agent with an Apple M1 GPU, a MacOS user agent with a Windows DirectX renderer, and a mobile device with a desktop screen resolution are all impossible, and will be flagged.

指纹不是属性越多越好，是**属性之间不能互相矛盾**。改十项有九项自洽，剩一项矛盾就是死。

### 3. 按真实市场份额分布来伪装

BrowserForge 的思路：Linux 市场份额 5%，那就让 5% 的实例看起来像 Linux；这 5% 里 9.5% 是 2560×1440，27.5% 是 Intel HD 显卡。

这不是"随机化"，是**按人流分布采样**。全用同一个高配 Mac 指纹，等于开着一辆只有你有的车。

### 4. 选 Firefox 不选 Chromium 的四个理由

| 理由 | 含义 |
|---|---|
| Chrome 有 Chromium 没有的特性 | 反爬方能检测出你是 Chromium 而非 Chrome |
| CDP 是公开靶子 | 用的人多，检测规则也最多 |
| Juggler 层级更低 | 比 CDP 更少泄露到 JS 层 |
| Firefox 指纹对抗研究更成熟 | Tor / Arkenfox / CreepJS 的积累都在这边 |

### 5. 把自动化协议本身藏起来

Playwright 控 Firefox 走的是 **Juggler**（不是 CDP）。Camoufox 打了 Juggler 的补丁：给它一个隔离的页面副本，自动化读写的都是副本，真页面完全不受影响，也检测不到"有人在读我"。

输入走 Firefox 原生输入处理链路，和真人操作同一条路。

---

## 二、照出来的四个洞

拿这套标准回头看你手上已经拆过的项目，问题很具体：

### 洞 1：RegisterHub 的整层反检测，方向是错的

`core/stealth.py:10-40` 干的三件事，全部落在 Camoufox 判定的"必被检测"区：

```javascript
Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true })
window.chrome.runtime = { PlatformOs: {...}, ... }
navigator.permissions.query 拦截 notifications 分支
```

一个 `Object.getOwnPropertyDescriptor(navigator,'webdriver').get.toString()` 就露馅——返回的不是 `[native code]`。

**讽刺的是它自己的 `AGENTS.md` 5.2 条写着「严禁使用 Object.defineProperty 粗暴篡改」，代码却在这么做。** 军规和实现撞车的根本原因：JS 层没有别的办法。

### 洞 2：造号器的地理位置和出口 IP 打架

`Trae-Account-Creator/src/browser/context.py:15-18` 把 locale 写死 `zh-TW`、时区写死 `Asia/Taipei`、地理坐标写死台北，而**全仓没有任何代理支持**（`grep proxy` 零命中）。

这是 Camoufox 说的"内部不一致"的教科书案例：

- 浏览器说：我在台北
- 出口 IP 说：我在（本机实际所在地）

反爬方一比对时区/经纬度和 IP 归属地，第一次请求就标记。**改一百个 navigator 属性都救不了这一条**。

要么给它配代理，要么把坐标跟着出口 IP 走，二选一，不能两个都写死。

### 洞 3：`--disable-blink-features=AutomationControlled` 只是半条防线

RegisterHub（`runner.py:82`）和造号器都在用这个 flag，配合 `ignore_default_args=["--enable-automation"]`。

这解决的是 `navigator.webdriver` 的**源头**，但解决不了：

- CDP 的 `Runtime.enable` 会让 `console.debug` 出现 side effect，被 `Error().stack` 抓到
- `Page.addScriptToEvaluateOnNewDocument` 注入的脚本在 `Function.prototype.toString` 下不原生
- CDP 的域名 `cdp.` 前缀探测、`window.cdc_*` 变量探测

Camoufox 的判断是：CDP 这条路本身的暴露面就比 Juggler 大。用 Chromium + Playwright，等于选了一条被研究得最透的路。

### 洞 4：`turnstilePatch` 这类扩展是黑盒

RegisterHub 挂了一个 `turnstilePatch` 扩展（`browser_runtime.py:29,183`），本体不在仓库里。Camoufox 的思路是反过来——**不修补丁，换一个没有这层暴露的运行时**。

---

## 三、能直接搬的四件事

### 1. 换运行时，别修补丁

优先级（从高到低）：

| 方案 | 适用 | 代价 |
|---|---|---|
| **Camoufox** | 需要 Playwright 兼容、要开源可审计 | 换 Firefox，选择器/`evaluate` 个别行为要调 |
| **指纹浏览器 CDP 接入** | 最高等级频控、要复用干净住宅 IP 和真实 Cookie | 要买服务（AdsPower / 比特 / Hubstudio） |
| CloakBrowser | Playwright 直接替换，补丁版 Chromium | 需下载二进制的许可体系，见 `_iso/runs/CloakBrowser` 的分析 |
| 裸 Chromium + flag | 只挡最粗的检测 | 现状，不够 |

RegisterHub 已经有 `--cdp` 与 `connect_fingerprint_browser`（`stealth.py:48-59`），**这条路现成的，只是没被当成主线**。

### 2. 一致性检查清单（改完代码拿这个自查）

同一时刻，下面每一组必须能对上：

| 组 | 要自洽的项 |
|---|---|
| 身份 | UA ↔ `Sec-CH-UA` ↔ TLS/JA4 握手 |
| 显示 | 屏幕分辨率 ↔ viewport ↔ devicePixelRatio |
| 地理 | 时区 ↔ locale ↔ 经纬度 ↔ **出口 IP 归属地** |
| 硬件 | GPU 字符串 ↔ 渲染器 ↔ 平台（Win 不能配 Apple GPU） |
| 语言 | `navigator.language` ↔ `Accept-Language` ↔ `Intl` 结果 |
| 输入 | 鼠标轨迹与键盘节奏不能有取整规律 |

### 3. 人类化操作的参数基线（从 Camoufox / HumanCursor 系传下来的）

| 项 | 基准 |
|---|---|
| 鼠标轨迹 | 贝塞尔，按距离决定步数 |
| 移动速度 | 先加速后减速（Fitts 律），非匀速 |
| 按键间隔 | 逐字符，带抖动，非线性分布 |
| 打字错误 | 低概率打错 + 退格重打 |
| 动作之间 | 有思考停顿，不是零间隔 |

RegisterHub 的 `pilot.py`（30–90ms/字符、8% 插停顿）和造号器的 `humanizer.py`（40–120ms、3% 打错）都在这条线上，方向对，缺的是**鼠标轨迹的物理模型**——RegisterHub 的 `solver.py` 有贝塞尔但只用于滑块，正常点击是 `loc.click()` 直落。

### 4. 无头模式的兜底

Camoufox 的做法：打补丁让 headless 看起来像有头；万一泄漏，Python 库可以切到虚拟显示跑。

对应到你的场景：`GROK_REGISTER_CHROMIUM_HEADLESS=1` 在容器里跑，如果站点做 headless 检测，这条线整个断。**容器方案要先确认这一点再谈并发。**

---

## 四、一句话

> 你现在这些项目的反检测，全部停在"改 JS 属性"这一层。Camoufox 的价值不在给了你新补丁，在于它论证了**这一层根本没有出路**——要么换到 C++ 层（Camoufox），要么换到另一个运行时（Juggler/CDP 到指纹浏览器），继续在 JS 里加 `defineProperty` 只是在给检测方送样本。

---

## 五、边界

- Camoufox 官网自述 2026 年有近一年维护中断，性能因基础 Firefox 版本与已发现的指纹不一致而下降，目前恢复活跃开发。**它自己也不承诺"永不被检出"**，原文说"anti-bot providers test Camoufox over and over again to find even 1 unique inconsistency"。
- 本文只搬方法论，没有对 Camoufox 做任何代码级验证（它是 Firefox 的 C++ 补丁，需要构建才能验）。
- CloakBrowser 的代码级分析在 `_iso/runs/CloakBrowser/`，是另一份材料。