# ChatCut 二进制层逆向报告

目标：ChatCut Desktop 0.10.10 / Flux 2.0.6
日期：2026-11-24
方法：PE 结构解析 + asar 内包提取 + JS 源码直读

---

## 一、重大发现：架构变了

**旧版（0.10.2 / Flux 1.6.20）**：

```
resources/
├─ flux-runtime/                    Node 运行时
│   └─ node_modules/@chatcut/
│       └─ flux-win32-x64/bin/
│           └─ flux_native.node    158 MB C++ 单体
└─ app.asar                         应用代码
```

**新版（0.10.10 / Flux 2.0.6）**：

```
resources/
├─ flux/                            ← 渲染资源（素材、LUT、runtime JS）
│   ├─ builtin-*.json               内置素材清单
│   ├─ *-runtime.js                 9 个运行时
│   ├─ inference/runtimes/          OpenVINO 1.8.1
│   └─ geometry/                    人脸几何数据
├─ flux-runtime/                    ← 只剩 node.exe + VC 运行库
├─ windows-runtime/
│   └─ ChatCut.Runtime.exe          0.1 MB 启动器
└─ app.asar                         ← @chatcut/flux 以纯 JS 形式在这里
    └─ node_modules/@chatcut/flux/
        ├─ dist/                    591 个 JS 文件 / 13.2 MB
        └─ package.json             "ChatCut Flux TypeScript SDK"
```

**`flux_native.node` 消失了。** 158 MB 的 C++ 单体被替换成：

1. **纯 TypeScript SDK**（编译成 JS，591 文件 13.2 MB）
2. **Electron 子进程渲染**（`browser-host.json` 指向 electron.exe）
3. **外部 DLL**（dxcompiler 23.8 MB / DirectML 17.7 MB / OpenVINO 44.4 MB）

这是**从原生 addon 转向 Electron 渲染进程**的架构迁移。

---

## 二、Flux 包结构（591 文件 / 13.2 MB）

`package.json` 关键信息：

```json
{
  "name": "@chatcut/flux",
  "description": "ChatCut Flux TypeScript SDK",
  "type": "module",
  "main": "./dist/platforms/electron/index.js",
  "types": "./dist/platforms/electron/index.d.ts",
  "bin": { "flux": "./dist/platforms/electron/cli/main.js" },
  "exports": {
    ".": "./dist/platforms/electron/index.js",
    "./runtime": {
      "react-native": "./dist/platforms/mobile/runtime/mobile.js",
      "browser": "./dist/runtime/access.js",
      "default": "./dist/platforms/electron/runtime/renderer.js"
    }
  },
  "dependencies": {
    "@noble/hashes": "2.0.1",
    "acorn": "8.15.0",
    "acorn-jsx": "5.3.2",
    "acorn-walk": "8.3.4",
    "immer": "11.1.4",
    "lodash": "4.17.21",
    "opencc-js": "1.4.2",
    "proper-lockfile": "4.1.2",
    "sucrase": "..."
  }
}
```

**三端支持**：`electron` / `mobile`（react-native）/ `browser`。

**注意 `immer` 在依赖里** —— 撤销重做用的 patch 系统是 immer。

### 目录分布

| 目录 | 文件 | 大小 | 内容 |
|---|---|---|---|
| `dist/geometry` | 4 | 6.8 MB | 人脸几何数据 |
| `dist/licenses` | 101 | 3.2 MB | 第三方许可 |
| `node_modules/sucrase` | 130 | 1.0 MB | TS 转译器（运行时用） |
| `node_modules/acorn` | 8 | 0.5 MB | JS 解析器（校验自定义效果代码） |
| `dist/project` | 67 | 326 KB | 工程文件读写 |
| `dist/captions` | 29 | 271 KB | 字幕 |
| `dist/platforms` | 47 | 241 KB | 三端适配 |
| `dist/converters` | 7 | 192 KB | 模型转换 |
| `dist/appearance` | 9 | 159 KB | 外观/美颜 |
| `dist/contracts` | 52 | 103 KB | 数据契约 |
| `dist/builtins` | 7 | 80 KB | 内置素材 |
| `dist/validator` | 20 | 67 KB | 代码校验 |
| `dist/state` | 5 | 37 KB | 状态管理 |
| `dist/models` | 28 | 31 KB | 模型定义 |
| `dist/thumbnail` | 4 | 26 KB | 缩略图 |
| `dist/assets` | 7 | 22 KB | 素材 |
| `dist/animation` | 3 | 18 KB | 动画 |
| `dist/bindings` | 7 | 16 KB | 原生绑定 |
| `dist/timeline` | 10 | 15 KB | 时间线 |
| `dist/waveform` | 3 | 11 KB | 波形 |

### dist 顶层模块

| 文件 | 字节 | 作用 |
|---|---|---|
| `processing-capabilities.js` | 13,011 | 处理能力声明 |
| `motion-graphic-analysis.js` | 12,755 | 花字分析 |
| `mask.js` | 11,710 | 蒙版 |
| `speed-curve.js` | 10,415 | 变速曲线 |
| `automatic-color.js` | 9,775 | 自动调色 |
| `camera-tracking.js` | 9,696 | 镜头跟踪 |
| `mask-control.js` | 7,686 | 蒙版控制 |
| `timeline-groups.js` | 6,815 | 时间线分组 |
| `color-grade.js` | 5,406 | 调色 |
| `item-controls.js` | 5,056 | 元素控制 |
| `timeline-clip-links.js` | 5,179 | 片段链接 |
| `motion-graphic-analysis-runtime.js` | 4,696 | 花字分析运行时 |
| `time.js` | 4,221 | 时间换算 |
| `motion-graphic-globals.js` | 3,987 | 花字全局 |
| `timeline-relation-records.js` | 3,140 | 关系记录 |
| `timeline-connections.js` | 2,587 | 连接 |
| `mask-references.js` | 2,479 | 蒙版引用 |
| `colors.js` | 1,708 | 颜色 |
| `camera-framing.js` | 1,732 | 构图 |
| `task.js` | 1,477 | 任务 |
| `schemas.js` | 1,246 | schema |
| `pixel-effect-rules.js` | 1,149 | 像素特效规则 |
| `abort.js` | 955 | 中断 |
| `lower-bound.js` | 970 | 下界 |
| `video-source-audio.js` | 754 | 视频源音频 |
| `timeline-relations.js` | 680 | 时间线关系 |

---

## 三、渲染架构：Electron 子进程

### launcher.js（3,709 字节）完整逻辑

```js
export async function prepareHeadlessApplication() {
    const { app } = await import("electron");
    app.commandLine.appendSwitch("headless");
    app.commandLine.appendSwitch("enable-gpu");
    app.commandLine.appendSwitch("disable-renderer-backgrounding");
    app.commandLine.appendSwitch("disable-background-timer-throttling");
    if (process.platform === "linux" && !process.env.DISPLAY)
        app.commandLine.appendSwitch("ozone-platform", "headless");
    if (process.platform === "darwin")
        app.setActivationPolicy("prohibited");
    const profile = process.env.FLUX_HEADLESS_PROFILE;
    if (!profile)
        throw new Error("FLUX_HEADLESS_PROFILE is required for the headless browser host");
    app.setPath("userData", profile);
    app.on("window-all-closed", () => { });
}
```

**四个关键 Chromium 开关**：

| 开关 | 作用 |
|---|---|
| `headless` | 无界面 |
| `enable-gpu` | **强制开 GPU**（渲染必需） |
| `disable-renderer-backgrounding` | 后台不降频 |
| `disable-background-timer-throttling` | 定时器不节流 |

后两个是为了保证**离屏渲染不被浏览器优化降速**。

### 启动流程

```js
export async function launchHeadlessCli(args, artifactsDir, signal) {
    const manifest = JSON.parse(await readFile(join(artifactsDir, "browser-host.json"), "utf8"));
    const executable = join(artifactsDir, manifest.executable);
    const profile = await mkdtemp(join(tmpdir(), "flux-headless-"));
    const env = {
        ...process.env,
        FLUX_ARTIFACTS_DIR: artifactsDir,
        FLUX_HEADLESS_PROFILE: profile,
    };
    delete env.ELECTRON_RUN_AS_NODE;   // ← 关键：必须删掉
    const child = spawn(executable, [fileURLToPath(new URL("./main.js", import.meta.url)), ...args], {
        stdio: ["pipe", "pipe", "inherit"],
        detached: true,
        windowsHide: true,
        env,
    });
    ...
}
```

**`delete env.ELECTRON_RUN_AS_NODE`** —— 这行很关键。如果父进程有 `ELECTRON_RUN_AS_NODE=1`，子进程会当 Node 跑而不是 Electron，GPU 就没了。**必须删掉**。

（这也解释了我之前踩的坑：环境里 `ELECTRON_RUN_AS_NODE=1` 会让 ChatCut 启动失败。）

### 通信协议

```
stdin  → 逐行 JSON 命令，支持 "cancel\n" 取消
stdout → 逐行 JSON 结果，{ok: boolean, ...}
```

```js
let replied = false;
child.stdout.on("data", (chunk) => {
    line += chunk;
    while ((end = line.indexOf("\n")) >= 0) {
        const completed = line.slice(0, end);
        line = line.slice(end + 1);
        try {
            const result = JSON.parse(completed);
            if (typeof result.ok === "boolean")
                replied = true;
        } catch {
            // Chromium diagnostics can precede the command result.
        }
    }
});
```

**注意注释**：`Chromium diagnostics can precede the command result` —— Chromium 的诊断输出可能混在 JSON 前面，所以要 try/catch 跳过。

**临时 profile**：`mkdtemp(tmpdir/flux-headless-)`，用完 `rm -rf`。

### browser-host.json

```json
{
  "electronVersion": "44.0.0-flux.1",
  "nodeModuleVersion": 149,
  "headers": "node-headers",
  "executable": "browser/electron.exe",
  "nativeBinary": "browser/electron.exe",
  "applicationExecutable": "ChatCut.exe",
  "host": "application"
}
```

**Electron 44.0.0-flux.1** —— ChatCut 自己维护的 Electron 分支。`host: "application"` 表示复用主应用的 electron.exe。

---

## 四、Renderer Client：原生服务绑定

`bindings/renderer-client.js`（10,011 字节）定义了渲染进程暴露的全部服务。

### 服务清单

```js
return {
    playback,           // 播放
    capture: { execute },        // 截帧
    color: { sample },           // 取色
    runtime: { probeGraphicsSupport },  // GPU 探测
    export: { execute },         // 导出
    systemFonts: { add, directory, list, refresh, remove },
    luts: { add, directory, list, refresh, remove },
    logging: { setEventCallback },
    media: { ...bindAudioServices, readInfo, readFrameTimestamp },
    processing: bindProcessingServices(...),
    ...
};
```

### 生命周期管理

代码里有五组 owner 集合，精确跟踪资源：

```js
const active = new Set();              // 进行中的调用
const processingOperations = new Set(); // 处理操作
const processingOwners = new Set();     // 处理会话
const processingCreations = new Set();  // 处理创建中
const captureOwners = new Set();        // 截帧会话
const captureCreations = new Set();     // 截帧创建中
const exportOwners = new Set();         // 导出会话
const exportCreations = new Set();      // 导出创建中
```

**`invoke` 包装**：

```js
const invoke = (call) => {
    if (closing)
        return Promise.reject(new HostClientError("host-disposed", "Renderer client disposed"));
    const work = binding.then((client) => {
        if (closing)
            throw new HostClientError("host-disposed", "Renderer client disposed");
        return call(client);
    });
    active.add(work);
    void work.then(() => active.delete(work), () => active.delete(work));
    return work;
};
```

**双重 closing 检查** —— 进队列前查一次，真正执行前再查一次。防止关闭过程中的竞态。

### 订阅机制

```js
const subscribe = (channel, callback, install) => {
    const generation = {};
    subscriptions.set(channel, generation);
    return invoke((client) => {
        const accepted = install(client, callback === null ? null : (event) => {
            if (subscriptions.get(channel) === generation)
                callback(event);
        });
        ...
    });
};
```

**generation 对象**做代际检查——重订阅后旧回调自动失效。

### 会话命令协议

```js
capture: {
    execute: (input, onEvent) => invoke((client) => client.capture.execute(input, onEvent)).then((result) => {
        if (input.command === "create" && typeof result === "string")
            captureOwners.add(result);
        if (input.command === "close")
            captureOwners.delete(input.owner);
        return result;
    }),
}
```

**命令式会话**：`create` 返回 owner id，后续操作带 owner，`close` 释放。

---

## 五、validator：自定义效果代码校验

`dist/validator/` 20 文件 / 67 KB，5 类：

```
validator/audio-effect/validation.js        2,486
validator/audio-transition/validation.js    1,390
validator/motion-graphic/validation.js      3,469
validator/pixel-effect/validation.js        4,239
validator/pixel-transition/validation.js    3,844
```

**为什么要校验**：自定义效果是**用户提交的 JS 代码**，要在沙箱里跑。校验器用 `acorn` 做静态 AST 分析，拦截危险 API。

`package.json` 依赖里有 `acorn` / `acorn-jsx` / `acorn-walk` / `sucrase` —— 全是代码分析/转译工具。

---

## 六、project：工程文件事务

`dist/project/` 67 文件 / 326 KB，最大的两个：

```
platforms/electron/project/file-transaction.js    21,234
platforms/electron/converters/memory-to-stored-converter.js  61,640
```

`file-transaction.js` 21 KB 处理原子写、锁、并发。

`proper-lockfile` 在依赖里——**文件级锁**，防多进程同时写。

`migrations/stored-project-migrator.js` —— schema 版本迁移。

---

## 七、外部二进制依赖

`resources/flux/` 里的原生组件：

| 文件 | 大小 | 作用 |
|---|---|---|
| `dxcompiler.dll` | 23.8 MB | DirectX Shader Compiler |
| `DirectML.dll` | 17.7 MB | DirectML（GPU 推理） |
| `openvino_intel_cpu_plugin.dll` | 44.4 MB | OpenVINO Intel CPU |
| `openvino.dll` | 15.9 MB | OpenVINO 核心 |
| `openvino_onnx_frontend.dll` | 5.3 MB | ONNX 前端 |
| `dxil.dll` | 1.5 MB | DXIL |
| `MSVCP140.dll` / `VCRUNTIME140.dll` | 0.7 MB | VC 运行库 |

**推理栈**：ONNX Runtime + OpenVINO 1.8.1（Intel CPU）+ DirectML（任意 GPU）。

**着色器栈**：DXC（DirectX Shader Compiler）—— 运行时编译 HLSL。

---

## 八、9 个渲染 runtime

`resources/flux/` 下的运行时 JS：

| 文件 | 大小 | 用途 |
|---|---|---|
| `pixel-html-runtime.js` | 8.0 MB | 像素特效（HTML） |
| `motion-graphic-html-runtime.js` | 6.9 MB | 花字（HTML） |
| `motion-graphic-remotion-runtime.js` | 5.3 MB | 花字（Remotion） |
| `caption-runtime.js` | 2.3 MB | 字幕 |
| `pixel-web-runtime.js` | 1.1 MB | 像素特效（Web） |
| `audio-web-runtime.js` | 0.7 MB | 音频 |
| `module-graph-runtime.js` | 0.3 MB | 模块图 |
| `render-item-runtime.js` | 8.8 KB | 单元素 |
| `text-runtime.js` | 5.6 KB | 文字 |

**全部是 JS**，跑在 headless Electron 里。这就是为什么需要 `enable-gpu`。

---

## 九、ChatCut.exe（Electron 壳）

239 MB，结构常规：

```
resources/app.asar          234.8 MB / 8,424 条目
resources/app.asar.unpacked 910 MB
resources/flux/             610 MB
resources/flux-runtime/     node.exe + VC 库
resources/windows-runtime/  ChatCut.Runtime.exe 0.1 MB
resources/codex/            502 MB（内嵌 Codex CLI）
```

**逆向价值确实低**——就是个 Electron 启动器，逻辑都在 asar 里。

唯一值得看的：`windows-runtime/ChatCut.Runtime.exe`（0.1 MB），从名字看是启动器/看门狗。

---

## 十、新旧版对比

| 项 | 0.10.2 / Flux 1.6.20 | 0.10.10 / Flux 2.0.6 |
|---|---|---|
| 原生引擎 | `flux_native.node` 158 MB | **无**（改 Electron 子进程） |
| Flux 形态 | 编译后 JS + .d.ts | **纯 JS SDK**（591 文件 13.2 MB） |
| 类型声明 | 346 个 `.d.ts` | **0 个**（只剩 JS） |
| 平台支持 | 仅 Electron | **Electron / Mobile / Browser 三端** |
| 渲染进程 | 主进程内 addon | **独立 headless Electron** |
| 推理 | 内置 ONNX | **OpenVINO + DirectML 外置** |
| 着色器 | 未知 | **DXC 运行时编译** |
| 代码校验 | 原生 validator | **acorn AST 静态分析** |
| 包体积 | 610 MB | 610 MB（结构重组） |

**最大的变化**：从「C++ 单体 addon」变成「Electron 渲染进程 + 纯 JS SDK」。

好处：
- 跨平台（同一套 JS 跑三端）
- 易调试（JS 可读）
- 易扩展（插件直接用同一套 SDK）

代价：
- 启动要起 Electron 子进程
- 必须强制开 GPU
- 内存占用更高

---

## 十一、关键代码位置

| 内容 | 路径 |
|---|---|
| Flux 包根 | `chatcut_flux_pkg/` |
| 启动器 | `dist/platforms/electron/cli/launcher.js` |
| 渲染器客户端 | `dist/platforms/electron/bindings/renderer-client.js` |
| 无头渲染 | `dist/platforms/electron/cli/headless-renderer.js` |
| CLI 主入口 | `dist/platforms/electron/cli/main.js`（17.6 KB） |
| 工程事务 | `dist/platforms/electron/project/file-transaction.js` |
| 模型转换 | `dist/platforms/electron/converters/memory-to-stored-converter.js`（61.6 KB） |
| 代码校验 | `dist/platforms/electron/validator/*/validation.js` |
| 移动端 | `dist/platforms/mobile/` |
| 浏览器端 | `dist/runtime/access.js` |
| 宿主配置 | `resources/flux/browser-host.json` |

---

## 十二、产物

```
chatcut_binary/
├─ flux-package-files.json     591 个文件的清单与大小
├─ flux-native-pe.json         （旧版 PE 分析，新版无此文件）
└─ ...

chatcut_flux_pkg/              Flux 2.0.6 完整包 591 文件 / 13.2 MB
├─ package.json
├─ dist/
│   ├─ platforms/electron/     核心实现
│   ├─ platforms/mobile/       移动端
│   ├─ runtime/                浏览器端
│   ├─ project/                工程读写
│   ├─ captions/               字幕
│   ├─ converters/             模型转换
│   ├─ validator/              代码校验
│   └─ ...
└─ node_modules/sucrase/       TS 转译器
```

## 复现

```powershell
# 提取 Flux 包
python _tools\bin_flux_extract.py

# 分析平台层
python _tools\bin_platforms.py

# 读启动器
Get-Content chatcut_flux_pkg\dist\platforms\electron\cli\launcher.js
```

---

## 十三、和之前逆向的衔接

上一轮我拆的是 **0.10.2**，结论是「原生 C++ addon + .d.ts 契约」。

这一轮 0.10.10 架构变了，但**上层逻辑没变**：

- 系统提示词还是 30,345 字符
- SKILL 还是那 32 个
- MCP 工具还是那些
- 工程格式还是 schemaVersion 48

**变的只是渲染引擎的实现方式**：从 C++ 单体变成 Electron 子进程 + 纯 JS。

所以之前关于「为什么能看懂视频」的结论依然成立——抽帧拼图、文字稿双坐标、提示词方法论，这些都在主进程和 Skill 层，不受渲染引擎变化影响。
