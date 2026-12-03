# 四项静态攻坚：JSBridge 协议 / 白名单差集 / QML 结论 / deepagent.db

> 时间：2026-11-24 16:5x（剪映关闭，纯静态）
> 证据：`kernel\_scratch\cefquery-context.md`、`security\PRESIGN-DIFF.md`、`kernel\_scratch\qres-scan.md`、`kernel\_scratch\deepagent-probe.md`

---

## 1. CEF ⇄ Qt 的 JSBridge 协议（完整拿到，可复刻）

h5 面板（Hub/商城/模板）与宿主通信，实现是 **`window.Capcut.JSBridge` 单例 + 双后端**。实测源码片段：

```js
var r = {SUCCESS:1, FAIL:0, NO_PERMISSION:-1, NO_METHOD:-2};

function Bridge() {
  this._callbackId = 0;
  this._callbackMap = {};
  this._eventMap = {};

  if (window.Capcut?.JSBridge?._instance) return window.Capcut.JSBridge._instance;

  if (window.cefQuery) {                       // Windows: CEF 后端
    this._stub = function (callType, params, cb) {
      var callbackId = self._registerCallback(callType, cb);
      window.cefQuery({
        request: JSON.stringify({ callType: callType, data: { callbackId: callbackId, params: params } })
      });
      return callbackId;
    };
  } else if (window.webkit?.messageHandlers) { // macOS: WKWebView 后端
    this._stub = function (callType, params, cb) { … window.webkit.messageHandlers[callType].postMessage(…) … };
  }

  window.Capcut = {
    JSBridge: {
      _handleCallbackFromNative: function (e) { … },   // 宿主回调 JS
      _handleEventFromNative:    function (e) { … },   // 宿主推事件 JS
      _instance: this
    }
  };
}
```

### 协议规格（【实测】）

| 项 | 内容 |
|---|---|
| 请求通道 | `window.cefQuery({request: "<JSON 字符串>"})` |
| 请求体 | `{"callType":"<命令名>","data":{"callbackId":<int>,"params":{…}}}` |
| 回调通道 | 宿主调 `Capcut.JSBridge._handleCallbackFromNative({callbackId, code, data})` |
| 事件通道 | 宿主调 `Capcut.JSBridge._handleEventFromNative({...})` |
| 返回码 | `1 SUCCESS` / `0 FAIL` / `-1 NO_PERMISSION` / `-2 NO_METHOD` |
| 跨平台 | Windows=cefQuery，macOS=webkit.messageHandlers，同一套代码 |
| 实例保护 | 单例（`_instance`），重复构造返回同一实例 |

> `callType` 的具体命令名不是字面量（在 76 个 js 里按 `callType:"xxx"` 扫是 0 命中），说明由上层枚举或映射表生成。要列全命令名得动态挂 renderer 抓 `cefQuery` 调用——**这件事需要进程活着**。

---

## 2. `preSign.dat` 差集（校验是"放行式"，不是"全覆盖"）

修正口径后重算（按相对路径匹配，白名单 99 项 vs 磁盘 317 个可执行文件）：

### 名单里有、磁盘上没有：**4 个**

```
renderkit_windows.dll
AGFX.dll
raw_r.dll
VEExceptMonitor.dll
```

→ 前三个是历史/其他平台组件；`VEExceptMonitor.dll` 值得记一笔（可能内联进主程序或按需下发）。
→ **含义**：校验遇到"名单有但文件不在"不会报错，是放行式判断。

### 磁盘上有、名单里没有：**213 个**

其中真正关键的（非 `api-ms-win-*` CRT 转发）：

```
agent_runtime_addon.node
aicreator.dll      aiep_ipc.dll      aiep_vm.dll
7z.dll             bytebench.dll     …（共 213 项）
```

→ **含义（实操级）**：`preSign.dat` 只对"名单内且存在"的文件做校验。**不在这 99 项里的 DLL 即便被替换，也不在这个校验面内**。这比"全覆盖哈希"松得多。

---

## 3. QML 结论：剪映**没有自己的 QML 资源包**

全盘扫 Qt 资源魔数 `qres`（0x71726573），命中 5 处，但**版本号全不是 1/2/3**（Qt RCC 合法版本），全是二进制里的巧合字符串：

```
avcodec-61.dll                 off=0x1014b20 ver=0        ← 假命中
deepagents_capi.dll            off=0x174cd08 ver=1869379173
vebun.exe                      off=0x3deaeb2 ver=1879073136
canvas-draft.exe               off=0x3deaeb2 ver=1879073136
lark-cli.exe                   off=0x1446974 ver=1702109283
```

### 结论【实测+推断】

- 磁盘上 354 个 `.qml` **全部是 Qt 运行时库**（Controls/Dialogs/GraphicalEffects/NativeStyle）
- **没有 RCC 资源包** → 剪映自己的界面**不是 QML 资源**形式
- `globalSetting` 里那两个开关（`enableQtTrackQmlCallBack` / `enableQtTrackAnimatedImage`）说明存在"用 QML 绘制轨道"的**可选路径**，但实现是 **C++ 注册类型 + 代码内构建**（qmlcachegen 生成 C++ 编译进 DLL），没有可解包的文件
- 要看界面真实实现，只能反汇编 `videoeditor.dll` 的 `lvve::VPlayerWin`（133 个方法）等类 —— 需要 Ghidra/IDA

**这条路到此为止**，不继续。

---

## 4. `deepagent.db`：4096 页对齐的加密容器

```
大小 159,744 B = 156 KB = 39 × 4096（mod 4096 = 0）
熵   7.999 bits/byte（近乎完美随机）
头   2a b8 fe 9f 95 0b 7d 31 …
```

| 尝试 | 结果 |
|---|---|
| zlib / lzma / bz2 整体解压 | 全失败 |
| zlib 跳过 1–8192 字节 | 全失败 |
| 含 `SQLite format 3` 头 | 否 |
| 熵 | 7.999 → **加密，不是压缩** |
| 所有草稿大小完全一致（159,744） | **预分配的空库模板** |

### 结论

- 它是 **SQLite 页对齐（4096）的加密库**：39 页预分配，加密后无明文头（典型 SQLCipher 行为，或自研 AES 容器）
- 所有草稿的 `deepagent.db` 都是同一尺寸且从未写入 → **空模板**
- 要解需要 key，key 在 `DeepAgentsService.dll` / `agent_runtime_addon.node` 里，且大概率 DPAPI 或机器绑定（同类手法已在 `safe_guard.dat` 上见过）
- **当前没有数据可解**（空库），解出来也没内容 → 优先级降到最低

---

## 5. 四项收口

| # | 目标 | 结果 |
|---|---|---|
| 1 | JSBridge 协议 | ✅ **完整规格**（含请求/回调/事件/错误码/跨平台双后端）；命令名清单需动态抓 |
| 2 | preSign 差集 | ✅ **放行式校验**（4 个幽灵项、213 个未纳管文件） |
| 3 | QML 解包 | ❌ **不存在自有 QML 资源**，剪映 UI 走 C++ 注册类型，需反汇编 |
| 4 | deepagent.db | ✅ **4096×39 页加密容器、空模版**，无数据可解 |

### 纯静态能做的，到此基本见底

剩下三件都必须在进程活着时做：

1. `VEFileVerify.exe` 读什么、比什么（启动即可）
2. 命名管道帧头（打开工程 + 播放）
3. JSBridge 的 callType 全量清单 + 吸附阈值（挂 renderer / 挂 Qt）