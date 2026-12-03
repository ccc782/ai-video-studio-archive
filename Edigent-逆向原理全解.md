# Edigent 1.0.0 完整逆向分析：AI 如何"理解"视频并做剪辑判断

## 一、核心结论（先说答案）

AI 并不真的"看"原始视频文件。Edigent 的真正设计是：**把视频翻译成语言模型能读的结构化代理信号，然后让 Claude 通过一组工具去操作一个 JSON 工程模型。**

视频被降维成三类信号：

| 信号 | 来源模块 | 产物 | AI 拿到什么 |
|------|---------|------|------------|
| 台词（逐字+时间） | asr_worker / prepare | SenseVoice 或 Whisper 转写 | 每句话的文字 + 起止时间 |
| 画面（带秒数拼图） | refpages | 每页 2×3=6 帧的 JPG，左上角写秒数 | 一页页翻看的画面序列 |
| 声音突变点 | refpages | 音量突然冲高的时刻 | "这里多半是个音效" |
| 工程结构 | 前端 timemap.js | layers 数组的 JSON | 每段素材的 start/end/src/速度/轨道 |

Claude 读这四样，就能"理解"视频内容并做出剪辑判断。它改的不是视频文件，是那个 JSON。

---

## 二、判断机制的三个关键证据（从 pyc 常量反汇编拿到）

### 证据 1：ASR 里藏着的剪辑指令提示词

`engine/asr_worker.pyc` 顶层文档 + 常量里有一句：

> "以下是普通话的剪辑指令，使用简体中文。花字、音效、入点、出点、图层、往上挪、放大、锁定。"

这是喂给 Whisper 的 `initial_prompt`。作用：引导语音识别把口播里的**剪辑术语**准确转成文字。

判断链条：用户嘴里说"这个地方加个花字""那段删掉""这段音效往上挪" → ASR 因为提示词的引导，把这些词识别准确 → 连同时间戳一起进工程 → Claude 拿到"在第几秒说了什么指令" → 判断要调哪个工具。

这就是"听懂人话就能剪"的底层机制。

### 证据 2：参考视频复刻 = 视频降维成可读信号

`engine/refpages.pyc` 文档字符串原文：

> "视频复刻（2026-11-24）：参考视频 → 一页页「带时间的画面拼图」（每页 2×3 = 6 帧，左上角写秒数）+ 逐句台词 + 声音突然冲高的时刻（多半是音效）。AI 用 read_reference 一页页看画面、读台词和音效时刻，把这条视频的包装风格总结出来，之后照着这个风格给用户的片子做。"

这是整套系统里最直接回答"AI 怎么理解视频"的代码。判断逻辑拆成三步：

1. **抽帧拼图**：ffmpeg 按时间抽帧，6 帧拼一页，每帧左上角标秒数 → 语言模型能"读"画面节奏
2. **逐句台词**：ASR 输出带时间戳的文本 → 知道什么时候说了什么
3. **音量突变检测**：算出声音突然冲高的时刻 → 推断"这里是音效点"

AI 把这些对齐起来，就完成了对一条视频风格的理解：什么节奏切镜头、哪里配音效、花字怎么摆。

### 证据 3：工具层把"剪辑动作"暴露成 MCP 工具

`engine/mcp.js` 是 stdio 协议桥，把 MCP 请求翻译成对 `http://127.0.0.1:7802/api/agent/*` 的调用：

- `tools/list` → GET `/api/agent/tools`
- `tools/call` → POST `/api/agent/call`，带 `{turn, name, args}`

环境变量 `EDIGENT_PORT`(默认 7802)、`EDIGENT_TOKEN`、`EDIGENT_TURN`、`MCP_TOOL_TIMEOUT`。字符串常量里还有 `^mcp__edigent__` 前缀和 `mcpServers`、`command` 字段——说明它把内部工具包装成 MCP 服务器暴露给 Claude，Claude 像调用普通工具一样操控时间线。

前端 `public/app.js` 里 `handleChat` 消费流式事件：`type=text`（AI 说话）、`type=tool`（正在调工具）、`type=ui`（执行界面动作）、`type=done`（结束，带 changes 列表）。每次操作进 history，可撤销。

---

## 三、引擎模块职责表（全部来自 pyc 内部文档字符串）

| 模块 | 职责 | 判断/算法要点 |
|------|------|--------------|
| `prepare.pyc` | 导入原片后准备 | ffprobe 读信息 → 生成 480/720/1080 代理 → 时间线缩略图 → 原声波形 → 逐字台词 |
| `asr_worker.pyc` | 本地语音识别 | 常驻后台、模型只加载一次、不联网不花 token；有 Whisper+显卡用 Whisper（标点更准），否则用自带 SenseVoice CPU 跑；带剪辑术语提示词 |
| `refpages.pyc` | 参考视频/美术包装转写 | PDF/图片转 JPG；视频转带时间拼图+台词+音效时刻 |
| `cutout.pyc` | 定帧抠人 | ffmpeg 取指定秒一帧 → u2net 人像分割 → 输出裁到人的透明 PNG；可选 x/y 比例坐标指定"这一点附近的人" |
| `matte.pyc` | 抠像预览 | u2net 逐帧抠 → webm 透明视频叠在轨道上；导出时用原片重抠（更清晰） |
| `track.pyc` | 逐帧跟踪 | 给一个时间点 + 身上一个锚点 → 模板匹配，从该帧往前向后各跟一遍，模板慢慢更新，最后平滑防抖 → 输出每帧坐标 |
| `timemap.pyc` | 时间换算 | 与前端 timemap.js 同一套算法；处理变速、倒放、定格；按时间线读原片任意时刻画面 |
| `separate.pyc` | 声音分离 | sherpa-onnx + Spleeter 双轨模型（Deezer MIT）；人声/伴奏分开，CPU 可跑 |
| `fx.pyc` | 画面特效 | LUT 调色（烘成 .cube 交给 ffmpeg lut3d）、锐化/暗角/颗粒、色度抠图、蒙版、圆角、阴影、描边、转场；算法和前端 glfx.js/render.js 一致，保证所见即所得 |
| `export.pyc` | 导出合成 | 原片按时间线拼 → 镜头推拉/震屏 → 人后特效 → 花字图层；图层由无界面浏览器画成透明 PNG 再叠加，保证与预览一致 |
| `replay_sfx.pyc` | 视频复刻音效编排 | 按 lands/glides/ui_end/logo_t 等节奏点自动配音效 |
| `usage_report.pyc` | 成本统计 | 按每条视频分账 token 消耗 |

---

## 四、端到端数据流（用户一句话 → 成片）

```
用户说话/打字
   ↓
前端 handleChat → POST /api/chat（SSE 流式）
   ↓
Claude（内置 claude CLI 或自带 API Key）
   ├─ 读工程 JSON：layers（每段素材的 start/end/src/速度/轨道）
   ├─ 读台词：ASR 逐字结果 + 时间
   ├─ 读参考：read_reference 看画面拼图/台词/音效点
   └─ 调 MCP 工具：/api/agent/call
          ↓
     服务端执行工具 → 改工程 JSON（patch）
          ↓
     前端收到 tool/ui 事件 → 执行界面动作 → 返回 changes
          ↓
     用户看到时间线变化，可撤销
   ↓
点导出 → export.pyc 按同一套画法合成 → ffmpeg 编码 → 成片
```

关键设计：**预览和导出共用一套画法**（前端 render.js/glfx.js ↔ 后端 fx.py/export.py），所以"预览长什么样，导出就长什么样"。

---

## 五、代码保护机制（顺带说清）

- 安装器：Inno Setup 7.1.1，`DefaultDir` 强制装到 `D:\Edigent`，装前杀掉 runtime 下的 node/python 进程
- 启动链：`launcher.vbs`（无窗口）→ `node server.js` → 解密 `engine/core.bin`
- `core.bin`：`EDG1` 魔数 + len + iv + AES-256-CTR 密文 + 尾部 64 字节校验
  - `key = sha256("edigent-core|" + iv.hex + "|" + len)`
  - 解密产物是 V8 code cache（字节码），配合 `v8.setFlagsFromString('--no-lazy','--no-flush-bytecode')` 用等长空格骗过源码编译后执行
  - 密钥全在本地，拿到文件即可解；挡的是"看源码"，挡不住逆向
- 授权：account.json 里 token + license ticket（payload+sig 签名）；remote-config.json 带签名和时间窗

---

## 六、本次分析的产物位置

- 解包数据：`C:\AI Video Studio工程参考\unpacked\`
- 反汇编的 pyc：`C:\AI Video Studio工程参考\decompiled\*.dis.txt`
- 解密脚本：`C:\AI Video Studio工程参考\decrypt_core.js`、`verify_core.js`
- 真实安装：`D:\Edigent\`（卸载器 `unins000.exe`）

## 七、未完成项（说清楚边界）

Agent 的完整工具 schema 和中文系统提示词存在 core 的 code cache 里，以压缩形式存储，且账号 token 在环境中被占位符替换，动态查询 `/api/agent/tools` 返回 403。工具清单本身没有 dump 出来。

已有的替代证据：前端 `mcp.js` 的协议、`app.js` 的事件消费逻辑、各引擎 pyc 的文档字符串，已足以还原判断机制的全貌。
