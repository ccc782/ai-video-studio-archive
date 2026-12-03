# 剪映运行时架构（进程 / 模块 / IPC / 帧通路）

> 目标：JianyingPro 11.6.0.14552，采样时刻 2026-11-24 15:4x（剪映正在运行）
> 方法：`Get-CimInstance Win32_Process` 取进程树与命令行；`Get-Process -Module` 取主进程模块表
> 分档：【实测】来自进程/模块快照；【符号】来自导出表；【推断】由证据推出

---

## 0. 一句话

**剪映不是 Electron，也不是纯 Qt —— 是「Qt 界面 + Chromium(CEF 121) 多进程 + mojo 服务 + 自研内核 DLL + Bun 运行时」的混合体**，而且视频帧不经过网络，走**命名管道**直接喂进 renderer。

---

## 1. 进程树（实测）

```
JianyingProTray.exe (16388)                     ← 托盘常驻
└─ JianyingPro.exe (39656)                      ← 外壳/启动器
   └─ JianyingPro.exe (18384)  主进程 474 线程 / 12,679 句柄
       ├─ JianyingPro.exe (27288)  --type=gpu-process --no-sandbox
       ├─ JianyingPro.exe (36324)  --type=utility --utility-sub-type=network.mojom.NetworkService
       ├─ JianyingPro.exe (19888)  --type=utility --utility-sub-type=storage.mojom.StorageService
       ├─ JianyingPro.exe (11764)  --service-name=exception_monitor_service.mojom.ExceptionMonitorService
       ├─ JianyingPro.exe (38744)  --service-name=deepagents_service.mojom.DeepAgentService
       ├─ JianyingPro.exe (35736)  --type=renderer  --renderer-client-id=6
       ├─ JianyingPro.exe (13304)  --type=renderer  --renderer-client-id=5
       └─ vebun.exe      (36848)  --external-crash-reporter --preload …
```

判定依据：

| 现象 | 结论 |
|---|---|
| `--type=gpu-process` / `--type=renderer` / `--type=utility --utility-sub-type=network.mojom.NetworkService` | 这是 **Chromium 多进程模型**，不是 Electron（Electron 的 renderer 会带 `--type=renderer` 但主进程是 node，这里主进程是 Qt C++）|
| `--service-name=…mojom.…` | 自定义 **mojo 服务**注册在主进程（`DeepAgentService`、`ExceptionMonitorService`）|
| `--user-agent-product="JIANYING_PC/11.6.0 Chrome/121.0.6167.86"` | 内嵌 **CEF / Chromium 121** |
| `--no-sandbox` | **CEF 沙箱关闭**（渲染进程与内核同权限）|
| `--user-data-dir="…\User Data\CEF"` | 网页侧存储隔离在 CEF 目录 |
| `vebun.exe --preload …` 由主进程拉起 | agent 脚本跑在 **Bun 运行时**里（`vebun.exe` 102 MB），对应 `Resources\canvas_agent\runtime\*.mjs` |

`--lang=zh-cn`、`--device-scale-factor=1`、`--num-raster-threads=4`、`--enable-main-frame-before-activation` 都是 Chromium 标准开关。

---

## 2. 主进程加载的模块（339 个，实测）

| 模块 | 常驻 | 角色 |
|---|---|---|
| `VECreator.dll` | **261.3 MB** | 渲染/导出内核（最大的一块）|
| `libcef.dll` | **213.6 MB** | Chromium 引擎 |
| `lens.dll` | 85.1 MB | 视觉/理解算法（对比度、构图等）|
| `videoeditor.dll` | 69.2 MB | 剪辑内核（32,996 个导出，草稿/时间线/加密）|
| `avcodec-61.dll` | 25.2 MB | FFmpeg 7.x 解码 |
| `lynx.dll` | 21.8 MB | 字节 Lynx 引擎（模板/商城页）|
| `audioeffect.dll` | 13.4 MB | 音频特效 |
| `lyra_cli_client.dll` | 10.6 MB | **引擎客户端**（UI 通过它调 lyra/内核）|
| `sscronet.dll` | 9.0 MB | 字节网络栈 |
| `Qt6Gui/Widgets/Core/Quick/Qml/OpenGL` | 5–7 MB 各 | Qt 6 界面栈 |
| `clipflow_sdk.dll` | 3.2 MB | 素材/剪辑流 SDK |
| `EffectPlatform.dll` | 1.5 MB | 特效平台（素材下发）|
| `parfait.dll` / `nuro.dll` / `uploader.dll` | 0.9–1.3 MB | 崩溃上报 / 内部工具 / 上传 |
| `mmkv.dll` / `Settings.dll` | 0.2–0.3 MB | 键值存储 / 配置 |

**关键推论【实测+推断】**：

1. Qt6 与 libcef **同进程加载** → 主窗口是 Qt 自绘（时间线/轨道/滑杆），嵌入的网页区域是 CEF 子窗口。
2. `lyra_cli_client.dll` 在主进程里 → **UI 编辑操作走的就是 lyra 那套 API**（不是另一条私有路径）。这也解释了 `lyra-cli.exe` 为什么有"父进程必须是 `JianyingPro.exe`"的门禁——**它是给本进程用的命令行外壳**，不是给外部用的。
3. `videoeditor.dll` 69 MB 常驻 + `VECreator.dll` 261 MB 常驻 → 引擎是"大单体"，不是按需加载的插件。

---

## 3. 视频帧怎么进网页（这条最有价值）

renderer 的命令行里有：

```
--enable-external-video-source
--external-video-source-endpoint="\\.\pipe\videoeditor-runtime-18384"
```

机制还原：

```
videoeditor.dll (解码/合成, 主进程)
      │  帧数据
      ▼
\\.\pipe\videoeditor-runtime-<主进程PID>        ← Windows 命名管道，进程内唯一
      │
      ▼
CEF renderer 的 <video> / canvas 纹理源（external video source）
```

**画面不是通过 HTTP 或本地文件给网页的，而是走命名管道把解码后的帧直接推给 renderer**。
这解释了几件事：

- 网页里播 4K 时间线预览不经过本地服务器，没有端口；
- 抓包看不到"预览画面"的流量（只有业务 API）；
- 管道名带 PID → 一次运行一个管道，多实例不冲突。

【推断】管道协议是私有的（`videoeditor-runtime` 命名 + 二进制帧头），要接这个管道得自己逆向帧头；这一步本轮没做。

---

## 4. 三条并行的"外部接口"面（实测汇总）

| 面 | 实体 | 谁在用 | 权限 |
|---|---|---|---|
| UI ⇄ 内核 | `lyra_cli_client.dll`（进程内）| Qt 界面 | 全权限，无门禁 |
| 命令行 ⇄ 内核 | `lyra-cli.exe` | 剪映自己的 agent / 外部脚本 | **父进程名必须是 `JianyingPro.exe`**（实测可垫）|
| agent 脚本 ⇄ 工具 | `vebun.exe`（Bun）+ `jianying-agent-cli.exe` | `canvas_agent` 的 skills | schema 校验 + 环境变量闸门 |
| 网页 ⇄ 业务后端 | CEF network service + `sscronet.dll` | h5 面板 / 商城 / 模板 | 登录态 Cookie |
| 渲染帧 | `\\.\pipe\videoeditor-runtime-<pid>` | CEF renderer | 同进程，无鉴权 |

---

## 5. 这个架构解释了什么现象

| 现象 | 解释 |
|---|---|
| 剪映启动慢、内存大 | 主进程常驻 VECreator 261 MB + libcef 213 MB + videoeditor 69 MB |
| 主界面滚动比网页快 | 时间线是 Qt 自绘，不是 DOM |
| 商城/模板页卡 | 那是 CEF renderer + 远程 h5 |
| `lyra-cli` 在 cmd 里跑就报 `-100015 unauthorized host process` | 门禁只看父进程镜像名 |
| 外部改 `draft_content.json` 后剪映"看不到" | 主进程把草稿加载进内存，落盘由引擎控制；索引还指向根目录旧镜像（见 `TIMELINE-KERNEL.md` §5.2）|
| agent 能改草稿但改不了时间线 UI | agent 走 `DraftEditing`/lyra，UI 状态是 Qt 侧的另一份视图 |

---

## 6. 未做/未知

1. 命名管道的帧协议（帧头、像素格式、时间戳字段）——未逆向。
2. mojo 服务的接口定义（`.mojom` 已编译进二进制）——未提取。
3. `DeepAgentService` 与 `vebun.exe` 之间的 IPC 具体形态——只看到进程关系，没抓通道。
4. GPU 进程实际用的后端（D3D11 / ANGLE-GL / Vulkan）——需运行期 GPU 侧观察，本轮只确认 `--type=gpu-process` 与 `VEAngle\libGLESv2.dll` 存在。
5. CEF 的 `--no-sandbox` 是否在特定版本可开——未验证。

---

## 7. 复现

```powershell
# 进程树 + 命令行
Get-CimInstance Win32_Process -Filter "Name like '%Jianying%' or Name like '%vebun%'" |
  Select-Object ProcessId,ParentProcessId,Name,CommandLine

# 主进程模块
(Get-Process -Id (Get-Process JianyingPro | Sort-Object WS -Descending | Select-Object -First 1).Id).Modules |
  Sort-Object ModuleMemorySize -Descending | Select-Object -First 20 ModuleName,ModuleMemorySize
```