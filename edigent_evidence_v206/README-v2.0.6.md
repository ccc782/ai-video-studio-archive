# Edigent v2.0.6 增量逆向 · 证据包

生成时间：2026-12-04
对照基线：`edigent_evidence/`（v1.0.0 / v1.0.3，第 1 轮）

本目录只放 **v2.0.6 相对 1.0.3 的增量**。1.0.x 的原始证据仍在同级 `edigent_evidence/`，不覆盖、不改写。

---

## 0. 一句话结论

安装包 SHA256 与官方 remote-config 完全一致；`core.bin` 容器格式与密钥推导 **未变**，用打包的 Node v26.13.0 加载 `cachedDataRejected = false`；后端可独立启动并返回 `x-edigent-build: 202612031607`；Python 模块从 15 个增到 22 个，**新增 7 个全部在本机真实素材上跑通**；最大新增是自研 Remotion 兼容渲染引擎 `engine/motion`，两次真实出片成功。

---

## 1. 版本与哈希（全部实测）

| 项 | 值 |
|---|---|
| remote-config | `{"version":"2.0.6","build":202612031607,"size":1023505869,"sha256":"30eb2a40…f67d7","date":"2026-12-03"}` |
| 安装包 | `Edigent-Setup-2.0.6.exe`，1,023,505,869 B，SHA256 `30EB2A40D42C833046A5176AB855FFD953D006C3E4DBC0A74890C7B8E58F67D7` ✅ 一致 |
| 隔离安装目录 | `D:\edigent-206\install`（不碰 `C:\AI`） |
| `version.json` | `{"version":"2.0.6","build":202612031607}`，SHA256 `0EC0FE01ED6EC23C96D8E7B32A6EA8B60A2A0E1BB23B4C36C23CC11C5A912A60` |
| `engine\core.bin` | 3,231,464 B，SHA256 `92CA4614476477A12A483E124A89D8A8BE0E389BC386E923222AFD54F7F4D000` |
| `server.js` | 与 1.0.3 **逐字节相同**，SHA256 `B8EE2D7A6890F00290AC4ED3392ADBF555B5A817246F095CF82477F6754D83A5` |

安装器是 Inno Setup 7.1.1：官方 `innoextract 1.9` 与 1.10-dev 都报 `Unexpected setup loader revision: 2`，改用静默安装 `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR=… /LOG=…`，exit=0。

---

## 2. core.bin 解密与 V8 加载

容器格式与 1.0.3 相同（`server.js` 未变即可推断，实测确认）：

```
0x00  4B   magic "EDG1"
0x04  4B   sourcePadLen
0x08  16B  IV
0x18  ..   AES-256-CTR 密文（尾部 64B 校验）
key = SHA256("edigent-core|" + iv.hex + "|" + sourcePadLen)
```

产物：`core_v206.cached`，3,231,376 B（= core.bin − 88）。

**关键坑（已写入脚本）**：V8 `cachedData` 必须用**打包的那份 node** 验证。
本机 node v24 会误报 `cachedDataRejected: true`；换成 `install\runtime\node\node.exe`（v26.13.0）后：

```
v1.0.3 → cachedDataRejected: false
v2.0.6 → cachedDataRejected: false
```

两者 V8 头前缀一致（`a906dec052bdff97…`）。

---

## 3. 后端真实启动

```
install\runtime\node\node.exe server.js
→ 监听 7802
GET /                → 200 (11,386 B)
响应头 x-edigent-build → 202612031607   （1.0.3 为 202611271926）
GET /api/tools       → 401（路由存在，需 token）
GET /api/version     → 401
GET /api/state       → 401
```

---

## 4. Python 模块：15 → 22

| 模块 | v1.0.3 | v2.0.6 | 变化 |
|---|---:|---:|---|
| archive | — | 14,980 | **新增** |
| cliplocate | — | 6,966 | **新增** |
| facetrack | — | 7,506 | **新增** |
| fixnames | — | 8,509 | **新增** |
| music | — | 19,072 | **新增** |
| people | — | 15,757 | **新增** |
| qa_faces | — | 5,005 | **新增** |
| export | 56,321 | 57,862 | +1,541（图层缩放 `OV_UP`/`OV_FRAME`） |
| mediafx | 30,911 | 31,560 | +649（rotate） |
| prepare | 31,601 | 36,488 | +4,887（`_sv_words` 字级对齐 / 横竖屏 / `scale_cuda`） |
| refpages | 11,037 | 11,230 | +193（PyMuPDF → pypdfium2） |
| track | 9,514 | 19,912 | +10,398（YuNet 逐帧找脸 + pts 第 4 维 `s`） |
| asr_worker / cutout / cutsnap / fx / matte / replay_sfx / separate / timemap / usage_report / userpy | — | — | SHA256 相同，未改 |

反汇编全文：`dis/*.pyc.dis.txt`（22 个，1.9 MB）。
字节码 diff：`diff/diff_*.txt`（5 个改动模块）。

---

## 5. 新增 7 模块 · 实测结果（7/7 通过）

素材统一为真实直播原片 `1.飘柔直接宣告倒闭？.mp4`（3840×2160 / 50fps / 220.45s / 1.32 GB）。

| 模块 | 调用 | 实测数据 | 结论 |
|---|---|---|---|
| `archive.pyc` | 全片场记 | **63.12 s**，22 shots / 456 faces / 440 loud 点，输出 213,854 B JSON | PASS |
| `cliplocate.pyc` | 6 s 切片反查原片位置 | `{"offset":20.0,"score":1.0,"by":"audio"}` | PASS |
| `facetrack.pyc` | 90 s / step 0.5 | 180 帧脸框，坐标 0–1 | PASS |
| `fixnames.pyc` | 4 组同音错字 | `宋亚宣→宋亚轩`、`照太阳→赵太阳`、`宋雅轩→宋亚轩`、`松亚轩→宋亚轩` 全命中；`check` / `tr` 两模式均通，逐字时间戳保留 | PASS |
| `music.pyc` | beats / text / index | `beats` → bpm 99.4 + 9 个 downbeats；`text` → 512 维向量；`index` → 4 文件建库，1.76 s | PASS |
| `people.pyc` | 全片聚人 | 聚出 **4 人**：P1 220 帧 / P2 181 / P3 40 / P4 15，4 张头像 jpg 落盘，2.89 s | PASS（见下注） |
| `qa_faces.pyc` | 单帧找脸 | 飘柔帧 → 3 张脸 | PASS |

**注（必须如实说明）**：`people.pyc` 的 `people_piaorou.out` 最后一行返回 `{"error": "'out'"}` —— 我这次调用没传 `out` 字段。**文件本身已生成**（`people_piaorou.json` 2,331 B + 4 张头像），错误只发生在最后一行回执。属调用契约问题，不是模块缺陷。

**注 2**：`music.pyc` 首次 `index` 调用我误把 `index` 当成布尔/字符串，返回 `{"error": "'index'"}`；按 docstring 传入**索引文件路径**后通过。`music_db.json` 4 条：happy 99.4 bpm / calm 83.4 / sneaky 126 / ding 0。

---

## 6. `prepare.pyc` 全链路（本轮补完上一轮失败项）

上一轮卡在 `sensevoice-small\model.int8.onnx` 找不到 —— 因为 `transcribe()` 用 `os.path.join(models, "sensevoice-small", …)`，`models` 取自请求里的 `models` 字段（默认空串），**不是**环境变量 `EDIGENT_MODELS`。

传入 `"models": "D:\\edigent-206\\install\\models"` 后全链路通过：

```
12:50:07 开始准备 … 大小 1322607827
12:50:08 原片 {'width':3840,'height':2160,'fps':50.0,'duration':220.45,'hasAudio':True}
12:50:09 编码器 libx264
12:52:48 预览视频做完，用时 159 秒
```

产物（`runtest/prep_full/`）：

| 文件 | 大小 |
|---|---:|
| p480.mp4 | 35,636,335 |
| p720.mp4 | 61,139,791 |
| p1080.mp4 | 111,300,652（实测 1920×1080 / h264+aac / 220.450 s） |
| thumbs.jpg | 377,706 |
| peaks.json | 147,975 |
| transcript.json | 31,352 |

`transcript.json`：**19 段 / 1142 个带时间戳的字 / 0.00–216.76 s**，SHA256 `D6538F7DC945B6CA24F73DF91AD9B1A4A45E00B3B6740BAA4E0B861FB326EEDA`。

整条链路总耗时 **177.59 s**（预览 159 s + 缩略图 + 波形 + ASR 约 18 s）。

**这直接回答了一个旧问题**：`transcript.json` 与单独跑 `only:"transcript"` 的产物**哈希完全相同**（`D6538F7D…`），说明 ASR 段本身确定性可复现。

顺带确认「乐不思蜀」在原始 ASR 里的真实位置：第 1 段 `0.00–8.86 s` 末尾 `7.98–8.82 s`，第 3 段 `26.62–28.18 s` 又出现一次。这是 RefCut 第 113 轮字幕错配问题可以对照的**原片真值**。

---

## 7. motion 渲染引擎（本轮最大新增）

| 文件 | 大小 | 作用 |
|---|---:|---|
| `engine/motion/job.mjs` | 21,025 | Remotion 兼容层 + esbuild 打包 + Chrome Headless Shell + CDP 逐帧截图 + ffmpeg 编码 + 混音 |
| `engine/motion/runtime.jsx` | 11,719 | `useCurrentFrame` / `useVideoConfig` / `interpolate` / `spring` / `Sequence` / `Series` / `Loop` / `Freeze` / `Audio` / `Video` / `Img` / `staticFile` / `AbsoluteFill` / `Easing` / `random` / `measureSpring` |
| `engine/motion/ext/*.jsx` | 15 个 | transitions / shapes / paths / noise / animation-utils / layout-utils / motion-blur / media-utils / gif / captions / lottie / three / rive … |

浏览器：`runtime/motion/browser/chrome-headless-shell-win64/chrome-headless-shell.exe`（约 260 MB）。
依赖：`runtime/motion/node_modules`（react 19.1.0 / three 0.187 / lottie-web / @rive-app / esbuild 0.28.1 / @react-three/fiber 9.8.2）。

**实测 1（纯 CSS 动画）**：bundle 149 ms，90 帧 3.96 s → `motion-test/out.mp4`，1280×720 / 30fps / 90 帧 / h264+aac / 243,716 B。抽帧 `shot_0006.png`、`shot_0054.png` 确认 spring 弹入 + interpolate 位移 + Sequence 定时插入 `tomato.png` 全部生效。

**实测 2（真实视频帧）**：`Comp2.tsx` 用 `<Video src={staticFile("tutorial/main720.mp4")}>` → `motion-test/out2.mp4`，373,159 B，4.4 s 出片；抽帧 `out2_f36.png` 确认 `/vframe` 取到真实视频帧，花字叠在上层。

job JSON 必填：`work / ffmpeg / w / h / fps / frames / comp / deps / browser / publicDir / assets / transparent / concurrency / gl / out`。

---

## 8. 前端：45 → 84 文件

新增 4 个 js + 整套教学工程：

| 新增 | 大小 | 作用 |
|---|---:|---|
| `blackbox.js` | 12,324 | 自动错误上报 + 录屏诊断 |
| `music.js` | 3,956 | 音乐库界面 |
| `setup.js` | 15,717 | 五步向导 |
| `tutorial.js` | 58,699 | 教学流程 |
| `tutorial/` | 40 个文件 | main480 / main720 / dance / prep + 3 bgm + narration + 9 sfx + project.json + transcript.json + people.json + 3 头像 + 参考图 |

改动 23 个（按体积增量排序，前 8）：`app.js` +10,222、`style.css` +7,119、`dropzones.js` +6,601、`studio.js` +6,019、`render.html` +5,284、`abilities.js` +4,357、`jyui.js` +3,563、`exportui.js` +2,553。

清单：`public_diff.json`（new / gone / changed）。

---

## 9. core.bin 增量（字符串层）

新增能力（语义字符串比对，非推测）：

- 路由：`/api/(chat|agent/|sfx/|track|snapshot|claude/|music/|extmusic|ext/|takes)`、`/api/projects/<id>/(refs|assets|package|export|rename|remove|matte|afx|sublines|versions|retranscribe|assetinfo|setsource|reprepare|mediafx)`、`/names`、`/people(/name|/rebuild)?`、`/api/report`、`/api/setup/`
- Agent 工具 19 个：`get_transcript` / `look_at_frames` / `look_at_result` / `look_at_image` / `look_at_pointing` / `update_layers` / `delete_layers` / `search_sounds` / `read_reference` / `edit_voice_volume` / `save_style_notes` / `make_animation` / `look_at_web_images` / `add_web_images` / `add_web_sounds` / `add_web_music` / `search_free_images` / `replace_media` / `process_media`
- 剪映字段族 22 个：`roughcut_time_range` / `subtitle_keywords` / `track_render_index` / `curve_speed` 等
- **`x-edigent-build` 在 v2.0.6 的 core 里 0 次命中（v1.0.3 有 1 次）**，但响应头仍存在 —— 说明该头由 core 之外写入

原始串表：`core_v206.cached.ascii.txt` / `.u16.txt`；增量：`new_206.json` / `gone_206.json`。

---

## 10. 本机 GPU 实况（重要，纠正一个旧结论）

```
AMD Radeon RX 7650 GRE  4 GB  (驱动 32.0.21001.9024)
GameViewer Virtual Display Adapter
无 NVIDIA，无 nvidia-smi
```

ffmpeg 支持的硬件编码器：`h264_amf / hevc_amf / av1_amf / h264_nvenc / hevc_nvenc / h264_qsv / hevc_qsv / av1_qsv`。
实测 `h264_amf` **可用**（3 s 测试片 1,546,116 B，rc=0，`runtest/amf_test.mp4`）。

两个模块的行为**不一样**，不能一概而论：

- `prepare.pyc`：只试 `h264_nvenc`，失败 → 回退 `libx264`。本机日志 `编码器 libx264`。**AMD 机器上预览永远走 CPU**。
- `export.pyc`：编码器候选表里**有** `hevc_amf` / `h264_amf` / `h264_qsv`（`('h264_nvenc','h264_amf','h264_qsv')`），即导出支持 AMF。

结论：**预览链路对 AMD 不友好，导出链路支持 AMD**。

---

## 11. 已验证 / 部分验证 / 未验证

### 已验证（有命令输出与产物）

1. 安装包哈希一致、隔离安装成功
2. core.bin 解密 + 打包 node 下 V8 接受
3. 后端独立启动、`/` 200、`x-edigent-build` 正确
4. 22 个 pyc 全部反汇编，5 个改动模块 diff 出字节码差异
5. 新增 7 模块全部真实跑通
6. prepare 全链路（含 ASR）跑通，transcript 可复现
7. motion 引擎两次真实出片（含真实视频帧）
8. 前端 84 文件清单与增量
9. Agent 19 工具名 / 路由增量 / 字段族
10. 本机 GPU 与编码器可用性

### 部分验证

- `people.pyc`：结果文件与头像正确，最后一行回执因缺 `out` 报错
- `music.pyc`：三种模式均通，但 `index` 首调参数名给错（已修正）
- motion 引擎：只验证了 720p / 90 帧短合成，未验证长时长、多轨、透明通道
- `export.pyc` 的 AMF 分支：只验证了 ffmpeg 层 `h264_amf` 可用，未跑完整导出

### 未验证

- 完整 2.0.6 客户端 GUI 全流程（未启动界面）
- 云端 `jianying.agent.roughcut` 类在线能力（无凭据、未联网）
- 长视频（>10 min）在 motion 引擎下的性能与内存
- `refpages` 的 pypdfium2 替换在复杂 PDF 上的表现

---

## 12. 副作用与还原（如实交代）

安装器做了两件会影响 1.0.3 的事，**均已还原**：

1. 注册表 `HKCU\…\Uninstall\{A7E4C2B9-…}_is1` 被改成 2.0.6 / `D:\edigent-206\install` → 已用 `reg-uninstall-before.reg` 还原为 1.0.3 / `C:\AI`。
   ⚠️ 遗留：`install\unins000.exe` 仍在，运行会重建该键。
2. 桌面 + 开始菜单快捷方式被改指向 `D:\edigent-206\install` → 已改回 `wscript.exe "C:\AI\launcher.vbs"`（工作目录 `C:\AI`，图标 `C:\AI\public\icon.ico`）。

`C:\AI` 目录本身**未改动**：`core.bin` 仍 2,144,368 B / `C9056CDB…57AF6`，`version.json` 仍 1.0.3。

`C:\AI Video Studio工程参考` 原始目录未动；所有实验都在 `D:\edigent-206`。

---

## 13. 复现方式

```
python  install\runtime\python\python.exe
node    install\runtime\node\node.exe          # 必须用这份，v24 会误判 cachedData
ffmpeg  install\runtime\ffmpeg\ffmpeg.exe
models  install\models\  （sensevoice-small / face / clap / speaker / spleeter-2stems / u2net）
```

环境变量：`EDIGENT_FFMPEG` / `EDIGENT_FFPROBE` / `EDIGENT_MODELS` / `EDIGENT_U2NET`。
**注意**：`prepare.pyc` 的 `models` 走请求字段，不走环境变量。

脚本见 `scripts/t_*.py`，反汇编见 `dis/`，diff 见 `diff/`。
