# ADu Director 1.5.3 · 全量逆向总报告

> 目标：`C:\Users\xinwang\AppData\Local\Programs\ADu Director`
> 工具：REA 6.10.1（Node 24.22.3 便携）/ 自建 Python AST 建图 / SQLite / 引擎源码直读
> 结论一句话：**它不是"AI 剪辑软件"，它是一台把 LLM 关进笼子里的确定性渲染机。**

---

## 0. 覆盖面

| 层 | 方法 | 规模 |
|---|---|---|
| 打包完整性 | asar 解析 + REA `audit-release-exposure` | 3,153 文件 / 370 MB |
| Electron 主进程 | REA `analyze-javascript-application` ×2 | 855,162 AST 节点 / 777 findings |
| 渲染进程 | asar 清单 + 引擎源码直读 | 556 bundle / 12.2 MB |
| 渲染引擎 | 源码 165 模块 + SPEC.md + MANUAL.md | 5 MB 可读 ESM |
| Python 后端 | 自建 AST 建图 | **577 模块 / 135,778 行** |
| HTTP 面 | 路由装饰器扫描 | **284 端点** |
| IPC 面 | REA 图查询 | **252 字面通道 / 258 handler** |
| 契约 | JSON Schema 全解 | 9 顶层 + 16 $defs |
| 数据层 | SQLite schema dump | 4 张业务表 |
| 动态 | REA `capture-electron-scenario` | **被 fuse 拒绝**（取证） |

---

## 1. 五层架构

```
L4 渲染/编码   ffmpeg + headless Chromium（每帧截图 → 编码）
        ↑ 并行、可只重渲一镜、可分数帧
L3 引擎        motion-studio（165 ESM 模块）
               composition.html = 时间线    page = window.film.frame(t)
        ↑ IPC motion-film:*
L2 后端        Python FastAPI 577 模块 / 284 端点
               popcut(分镜) · motion(文档) · vlog · timeline_ai · video_reverse
        ↑ IPC deep-agent:* / assistant-gateway:invoke
L1 Agent       opencode 1.19.5 + production.md + 7 个封存技能包
        ↑ 校验/签名
L0 完整性      Electron fuse · launch-guard · Ed25519 overlay 清单
```

---

## 2. L3 引擎：真正的核心

### 2.1 一句话说清架构

`SPEC.md` 第 3 行：

> A film is a web page, `composition.html`, that cuts pages, footage, pictures and sound together.
> **A page is a web page that can draw any moment of itself.**

```
composition.html        ← 时间线（人能看、能手改的部分）
  <section>             = 一条轨道
    <video/audio/img/iframe> = 一个片段
      at / src#t=in,out / speed / volume
      style: left top width height rotate
      overrides='[...]'   ← 人的改动，JSON
pages/*.html            ← 每个镜头一页
  window.film = { frame(t), duration, ready, width, height }
```

### 2.2 一条铁律：frame 是 t 的纯函数

`SPEC.md` §3：

> For the same `t`, `frame` MUST produce the same picture, whatever was drawn before it and in whatever order frames are requested.

为了做到这一点，宿主把**页面里所有时钟钉在 t**（`host.mjs` 的 `FILM_CLOCK`）：

| 来源 | 被钉成 |
|---|---|
| `performance.now()` | t（毫秒） |
| `requestAnimationFrame` 时间戳 | t |
| `Date` | epoch 2026-01-01 + t |
| CSS / Web Animations | 停在 t（进行中的过渡视为已完成） |
| `Math.random` | 用 t 当种子 |
| 页面自己的库 | `timeline.seek(t)` / `animation.currentTime = t*1000` / `p5.redraw()` |

**这就是为什么它能"AI 剪辑"**：视频不是被"剪"出来的，是被**逐帧求值**出来的。
- 拖进度条 = 换个 t 求值
- 并行渲染 = 多开几个 page 实例，各自算不同 t
- 只重渲一镜 = 只对那一页求值
- 运动模糊 = 一个帧时间内采样多个分数帧

### 2.3 Cue：时间用引用，不用数字

`cues.json` 是命名时刻表，页面 `filmHost.cue('burst')` 取值：

```bash
adu-motion cues set burst '{"word":"偷偷","clip":"vo-o8"}'      # 台词里第 1 次说"偷偷"
adu-motion cues set drop  '{"bar":76,"clip":"music-4"}'        # 音乐第 76 小节
adu-motion cues set sting '{"clip":"sfx-sting","edge":"start"}' # 音效起点
adu-motion cues set logo  '{"at":101.2}'                       # 手输秒数
```

关键行为：**cue 跟着片段走**。片段移了、裁了、变速了，cue 自动跟着；台词重写了一样，cue 会被标 `?` 重新找词，找不到标 `✗`。

### 2.4 `adu-motion edit`：18 个受检操作

不是"替换文本"，是**按语义改**，整批校验通过才落盘，可 `--undo`。

```
move  trim  set  fade  attr  text  style  param  stage
add   remove  cue  shift  ripple  box  track  music
revoice  replace
```

`music` 这个 op 最能说明设计水平——它把**一首歌按小节切开、各段对齐 cue**：

```json
{"op":"music","src":"assets/audio/music/main.mp3","hits":[
  {"at":0,"bar":1},
  {"at":"part2","bar":17},
  {"at":"broll","song":"assets/audio/music/broll.mp3"},
  {"at":"endcard","tail":true}]}
```

画面 B-roll 一换，音乐自动换歌、换调、淡出淡入，**不用人再对一次点**。

### 2.5 声音：角色级压低（duck）

```html
<audio data-adudir-duck='{"v":1,"under":["voice"],"speech":-17,"pause":-13,
                          "ratio":3,"over":[[61.2,66,-9]]}'>
```

- `under` 可以是角色（voice / footage / sfx / music）、轨道 id、片段 id
- 说话时压 −17dB，词间 −13dB，61.2–66s 再压 −9dB（给标题/高潮让位）
- 每个声源的响度按内容缓存在 `.adudir-motion/cache/duck/`，渲染 10 秒只读那 10 秒附近的文件

### 2.6 关键帧扩展（ADuDir 自有格式 v1）

通道 `x/y/sx/sy/r/opacity`，`t` 用**页面自己的源秒**，不是节目时间。
缓动支持 `linear/hold/ease/ease-in/ease-out/ease-in-out` 或 `cubic-bezier([x1,y1,x2,y2])`，时间用反解 x 坐标实现，**乱序 seek 结果一致**。

限额：每通道 1–256 点、每片段 ≤4096 点、时间 0–86400s、贝塞尔 x∈[0,1]，越界/重复/未知字段全部在读文档阶段拒绝。

### 2.7 版本固定的库

`adu-motion lib add motion-primitives@0.1.1` — 必须写死版本，不许 `latest`。
内置：`motion-primitives@0.1.1`（`tw`/`spring`/`pop`/`count`/`stamp`/`scramble`，纯 t 的函数，无 DOM 无时钟无随机）、`three@0.170.0`（含 EffectComposer/Bloom/Bokeh/SMAA/GLTF/SVG/SimplexNoise…）、`film-motion@0.1.0`（靠 `data-in`/`data-text`/`data-cam`/`data-beat` 属性驱动，一次 `paint(body, t)`）。

### 2.8 构图规则（`adudir-rules.default.json`）

```json
"layout": { "safe": 0.05, "subtitles": true, "uprightCenter": 0.04 }
```
- 字不能进字幕带
- 竖屏整体不能偏一侧超过 4% 宽
- 5% 安全框是"用户自己开才检查"的附加项

---

## 3. L2 后端：577 模块 / 135,778 行

### 3.1 分层依赖（实测）

```
app_handler.py (2,142 行)
   ├── _routes/*     29 文件 10,595 行  ← 284 端点
   ├── handlers/*    24 文件 19,703 行
   └── services/*   291 文件 53,218 行  ← 44 个能力包
        ├── popcut/*      33 文件  5,531 行
        ├── motion/*      26 文件  4,178 行
        ├── vlog/*        38 文件 12,378 行
        ├── timeline_ai/* 16 文件  2,578 行
        └── video_reverse/* 27 文件 5,318 行
```

### 3.2 44 个能力包（挑 14 个）

| 能力包 | 字节 | 职责 |
|---|---|---|
| `motion_template_service` | 248 KB | 模板引擎（最大） |
| `creation_runtime` | 202 KB | 创作运行时 |
| `subtitle_service` | 129 KB | 字幕 |
| `bgm_library_service` | 117 KB | 曲库 |
| `video_gen_service` | 112 KB | 出片（Veo/Seedance…） |
| `llm_service` | 111 KB | Gemini / ChatGPT / Claude + 路由 |
| `voiceover_asr_service` | 103 KB | 配音 + 逐字 |
| `sfx_library_service` | 72 KB | 音效库（约 380 条内置 / 3000 条完整包） |
| `director_production` | 67 KB | 导演制作 |
| `image_gen_service` | 58 KB | 出图 |
| `tts_service` | 57 KB | 语音合成 |
| `lipsync_service` | 41 KB | 口型 |
| `video_probe_service` | 41 KB | 探测 |
| `story_understanding_service` | 39 KB | 剧情理解 |

### 3.3 闭环打磨（已复刻到我们工具里）

`scripts/popcut_autopolish.py`：

```
score → 找最弱维 → LLM 只产「针对该维的最小改动清单」
      → apply_plan → 重评 → 只在分数提升时接受
约束：≤3 轮 · 无进步即停 · lint 闸门 · 输出永不劣于输入
```

**爬山搜索：LLM 是变异算子，评分是适应度，lint 是一票否决。**

---

## 4. L1 Electron：252 通道 / 413 暴露 API

### 4.1 通道按前缀分域

| 前缀 | 数量 | 职责 |
|---|---|---|
| `motion-film:*` | ~150 | 剪辑引擎（`edit` `cues` `ducks` `look-frame` `reverse` `protected-run` `export-start`） |
| `closed-template:*` | 22 | 闭源模板 + **设备限额**（`device-limit` `devices` `remove-device` `eval-seal` `eval-unseal`） |
| `deep-agent:*` `deep-chat:*` | 30 | Agent 会话/工具/预算/撤销 |
| `beta:*` | 9 | 准入：`state` `redeem` `granted` `required` `codeUsage` `creditOffer` `claimCredit` `douyin` `release` |
| `home-v2:*` `home-demos:*` | 25 | 模板选型、演示物化 |
| `motion:*` `motion-template:*` | 8 | 工程生命周期 |
| `bug-report:*` `update:*` `template-center:*` | 20 | 诊断/更新/模板中心 |

`window.electronAPI` 共 **413 个成员**，其中 `motionFilm.*` 独占约 200 个。

### 4.2 邀请码是服务端判定

门在 9 个 `beta:*` 通道上，落盘 `%LOCALAPPDATA%\ADuDir\beta-access.json`。事件式通道（`beta:required` / `beta:granted`）说明判定在主进程 + 远端，不是前端开关。事实记录到此为止。

---

## 5. L0 完整性：三道锁

### 5.1 launch-guard（`main.js` 第 8–34 行）

拒绝 13 类调试参数并 `exit(1)`：`--inspect*` `--debug*` `--remote-debugging-*` `--remote-allow-origins` `--js-flags` `--expose-gc` `--allow-natives-syntax` `--require` `-r` `--import` `--loader` `--experimental-loader` `--no-sandbox` `--disable-web-security` `--auto-open-devtools-for-tabs` `--user-data-dir`，另封 `ELECTRON_RUN_AS_NODE` 和 `NODE_OPTIONS`。

### 5.2 Electron fuse（REA 实测）

```
Target binary disables the EnableNodeCliInspectArguments fuse;
Node CLI inspector arguments are ignored and active scenario capture cannot attach.
```

**这是构建期焊死的，改代码没用。**

### 5.3 Ed25519 签名热更新

```
profile: adudir.overlay-inventory/1
keyId:   adudir-2026a
pubkey:  MCowBQYDK2VwAyEAyeSc55qyjyBcpUKZBsY+LHoXaXOTAGIs0LtgC9Gb8cU=
```

逐文件 sha256 + size 比对、`version.json` 对齐、`package.json` 冻结为 `{"type":"module"}\n`、拒符号链接、清 `__pycache__`；任一条不过 → 隔离 + 回退自带文件。

---

## 6. 动态验证：为什么没成

REA `capture-electron-scenario` 需要注入 inspector：

```json
{"code":"unsupported_target",
 "message":"Target binary disables the EnableNodeCliInspectArguments fuse; ...",
 "remediation":{"action":"Use passive CDP observation tools (inspect_electron_page),
                or launch active capture against an Electron development build or a
                stock Electron runtime with the extracted app."}}
```

要知道"258 个 handler 运行时是否真的注册了"，只剩两条路：换 stock Electron 跑解包后的 app，或者改二进制。
**两条都会破坏签名链，停在边界。**

---

## 7. 数据层：Agent 会话模型

`conversations.sqlite3`：

| 表 | 关键字段 | 说明 |
|---|---|---|
| `sessions` | `thread_id` `project_id` `idempotency_key` `revision` `payload` | 会话，带幂等键 + 修订号 |
| `messages` | `session_id` `position` `role` `text` `payload` | 消息流 |
| `turns` | `operation_id` `purpose` `model` `provider` `status` `base_revision` `run_id` | **每轮一次模型调用**，记录了 provider 和 base_revision |
| `turn_events` | `sequence` `operation_id` `kind` `payload` | 轮内事件（工具调用 / 流式增量） |

`base_revision` 是乐观并发：外部改动会让写入失败，而不是覆盖。这和他们"检查写入"的设计一致。

---

## 8. 契约：`motion.schema.json`

9 个顶层字段，16 个 `$defs`：

```
filmPlan     fps / width / height / total_frames / groups[] / package_lock / continuity[]
group        id / package_id / package_version / group_id / start_frame / end_frame
             / source_cue_ids[] / slots{} / cues[]
continuity   from_group_id / to_group_id / kind / visual_intent / audio_intent
cue          id / start_ms / end_ms / text / raw_text / line / index
anchor       id / output_frame / source / word_id
narrationMaster  fps / total_frames / source_asset_id / sha256 / cue_ids[]
             / tracking / edit_map / cue_ranges
tracking     sha256 / timebase / coordinate_space / subject_id / total_frames
audioPlan    policy / mixer_count / narration / events[]
mutation     project_id / base_revision / source_action_id
```

注意：**全部基于帧号（frame），不基于秒**。秒只在页面层和 cue 层出现，文档层是整数帧——避免浮点漂移。

---

## 9. 已搬进我们自己工具的实现（可验证）

参照第 3.3 节，在 `adu-director/` 里落了三件：

| 文件 | 对应的 ADu 构件 | 内容 |
|---|---|---|
| `core/lint.py` | `seedance_lint.py` | 10 类规则：时长按模型分档、景别/运镜枚举、台词 ≤68 字、前缀剥离、一镜一说话人、废话词黑名单、竖屏大全景、重复 id、连三同景别、跳轴 |
| `core/score.py` | `popcut_score.py` | 五维质量分（节奏/变化/语法/连续/密度）+ 独立 `readiness`（素材·配音） |
| `core/autopolish.py` | `popcut_autopolish.py` | 爬山闭环：选最弱维 → 规则变异 → 重评 → 只收涨分 → lint 闸门 → 有界取最优 |

**实测（10 镜剧本）**：

```
评分 94.5（最弱：景别变化 74）
第1轮 景别变化 94.5 → 100.0（1 处改动）✓
第3轮 镜头语法 100.0 → 100.0  分数没涨 ✗ 丢弃
完成 94.5 → 100.0 达标 · lint 9 error（strict 口径）
```

一次接受、一次拒绝、无进步即停——行为与 ADu 同构。

---

## 10. 诚实的未取清单

| 项 | 原因 |
|---|---|
| `assistant-skills.pack` 内容 | 魔数 `ASB1`，二进制封存 + 逐技能 sha256（summary.json 已给出 7 个技能名/版本/哈希） |
| 模板包二进制 | 闭源分发，`eval-seal` / `eval-unseal` 是设备绑定层 |
| 运行时真实注册 | Electron fuse 阻断（§6） |
| 服务端 API / 计费 | 不在本机；`pricing_client` / `billing_client` / `gating_client` 三个客户端可反推出存在，但契约不可见 |
| 模型权重 | 全部走云端 API，本机无权重 |

---

## 11. 一句话总结

这套软件值钱的地方**不是模型，是那套笼子**：

1. **画面是纯函数** → 可并行、可重渲、可验证
2. **时间是引用（cue）** → 改一句台词不炸整条时间线
3. **写入必须过闸门** → LLM 幻觉只能让内容差，不能让片子坏
4. **评分为适应度** → 每一次改动都有判决信号，而不是抽彩票

模型可以换，这四条换不了。