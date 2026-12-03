# ChatCut 深度逆向 · 五项专题

ChatCut Desktop 0.10.10 / Flux 2.0.6 / REA 6.10.1
2026-11-24

---

# 专题一：32 个 SKILL.md 的剪辑方法论

**总量**：475,617 字节 / 464 KB，最大 41 KB（widget-forms），最小 1.6 KB（recreate-a-video）。

## 排名（按体积）

| Skill | 字节 | 行数 | 章节 |
|---|---|---|---|
| widget-forms | 41,037 | 735 | 18 |
| ugc-ad-guide | 34,542 | 476 | 31 |
| video-gen | 33,245 | 298 | 21 |
| video-translation | 28,889 | 390 | 12 |
| create-motion-graphics | 28,199 | 432 | 14 |
| **talking-head-guide** | 27,954 | 315 | 18 |
| voice | 26,886 | 449 | 11 |
| digital-human | 20,951 | 319 | 13 |
| transcription | 20,033 | 214 | 10 |
| motion-graphic-gen | 17,534 | 278 | 15 |
| image-gen | 17,463 | 244 | 11 |
| create-pixel-processor | 17,128 | 120 | 8 |
| app-promo-guide | 16,041 | 202 | 18 |
| doctor | 15,450 | 231 | 3 |
| short-drama | 14,773 | 163 | 21 |
| **multicam-sync** | 14,226 | 251 | 16 |
| visual-analysis | 11,164 | 158 | 12 |
| music | 10,602 | 149 | 8 |
| lipsync | 10,590 | 137 | 5 |
| short-film-guide | 10,534 | 54 | 4 |
| caption-template-impl | 9,420 | 70 | 1 |
| skill-creator | 7,942 | 168 | 7 |
| product-help | 6,790 | 115 | 6 |
| web-browser | 6,552 | 125 | 6 |
| audio-processing-gen | 6,459 | 59 | 4 |
| plugin-authoring | 6,418 | 107 | 4 |
| replace-background | 3,752 | 67 | 4 |
| voice-isolation | 2,909 | 56 | 1 |
| auto-screen-recorder | 2,731 | 47 | 1 |
| viral-video-cloner | 1,930 | 34 | 1 |
| media-offer | 1,846 | 30 | 1 |
| recreate-a-video | 1,627 | 30 | 1 |

## 核心方法论：`talking-head-guide`

这是"会剪"最集中的地方。27,954 字节，315 行。

### 三种剪辑任务的分类

```
Cleanup          — 删错误、重复尝试、口癖、填充词、无意义停顿
Highlight        — 从长素材里挑最有价值/观点/情绪/切题的片段
Restructure      — 重排内容（结论提前、按主题分组、碎片合并）
Hook / short     — 用强观点/结果/冲突/疑问做开场
Target-script    — 按用户给的脚本对齐
```

**关键设计**：先决定任务，再选工具。文档原话：

> Decide the task before choosing the tool. Do not let tool availability change the editing strategy.

### 十条共享原则

1. **按完整语义单元编辑** —— 移动/删除/保留完整句子、完整想法、完整回答
2. **任务指定保留内容时，裁到那个边界** —— 只保留请求的跨度，丢掉源片段的首尾
3. **不要跨重拍拼接未完成片段** —— 不要把不同尝试的残缺片段拼成一句假话
4. **保留连接组织** —— 列表标签、转折词、主谓宾不是填充词
5. **保持听感自然** —— 不要为了"干净"把句子粘死
6. **边界不确定时保守** —— 不确定就保留或小裁
7. **保留说话，不保留识别错误** —— ASR 错字可以改字幕，不必删音频
8. **复杂改动先确认** —— 重构、激进缩短、结构变更先问
9. **解释内容，永不解释索引** —— 禁止用 `[sN]`、`[cN]`、`[gap]`、word index 跟用户说话
10. **永不说面板位置** —— 叫"文字稿面板"，不说"左侧/右侧"

### 填充词的两类划分

**第一类：纯犹豫音，安全删除**

```
um, uh, er, ah, 呃, 额
えー, えーと, えっと, あー, んー
```

`clean_script` 支持批量删：`um` `uh` `er` `ah` `呃` `额`。日语要手动改 `timeline.md`。

**第二类：依赖语境，不能按词表删**

```
so, like, 然后, 就是, 嗯, 啊, 那个, 那, 对, 所以, 但是
あの, あのー, その, そのー, まあ, なんか, ちょっと, で, うーん, やっぱり
```

判断规则：

- 只是犹豫/垫字 → 删
- 承载顺序、承接、转折、因果、指代、回应、强调、语气 → 留
- 删了让前后词硬拼 → 留或只压缩停顿
- 不确定 → 留

文档给了 11 个具体例子：

```
"um, I think this solves the main problem"  →  删 um
"It works like a checklist"                 →  留 like（比较）
"The upload failed, so we retried it"       →  留 so（因果）
"right after the call, send the recap"      →  留 right（修饰时间）
"然后我们再看第二点"                          →  留 然后（顺序标记）
"えーと、次のポイントです"                    →  删 えーと（纯犹豫）
"あの人が言っていた通りです"                  →  留 あの（指示代词）
"あの、ちょっと待ってください"                →  删句首 あの（犹豫）
"まあ、悪くないと思います"                    →  留 まあ（缓和语气）
"なんか違和感がある"                          →  留 なんか（"不知怎的"）
```

### 重拍的决策路径（四步）

```
1. 判断是不是真的重拍
   只有多次尝试说同一个意图才算。故意强调、修辞停顿、结构标记、
   补充新信息都不算。

2. 定义要保留的完整版本
   完整版可能包含 lead-in、连接词、章节标记、主题铺垫、
   对比、限定语、主谓宾、结论。这些不是填充词。

3. 只删失败或被覆盖的部分
   删边界从重复/失败的意图开始，不是自动从更早的过渡开始。
   如果早期语音有后面没重复的有用上下文，保留。

4. 选最好的完整尝试
   多个都完整时通常选靠后的（更接近本意）。
   但不要机械选最后一个——如果它缺上下文，保留更完整的版本。
```

**三个实例**：

```
局部假开头（保留整句，删掉废弃的重启）：
  "There, there's no After Effects, no Premiere, no DaVinci Resolve learning."
  → "There's no After Effects, no Premiere, no DaVinci Resolve learning."

重复结构引导（删多余重启，保留一个自然的）：
  "And secondly, ... and secondly, we're introducing a brand new UI."
  → "And secondly, we're introducing a brand new UI."
  ✗ 不要删光所有结构标记只剩 "We're introducing a brand new UI."

失败结尾前的有用铺垫（保留铺垫，从失败点切）：
  "Then the next one is different from comedy. It is popular on Disney Plus. It is called..."
  后续重拍："It is a popular Disney Plus show called Love Story."
  → "Then the next one is different from comedy. It is a popular Disney Plus show called Love Story."
```

### 停顿压缩的量化规则

```
默认（用户没给时长）：超过 0.25s 的停顿压到 0.25s
句间：保留约 0.25s，让听众听出自然断句
话题切换/对比/强调：需要时保留稍长停顿，不要赶
句内短呼吸：正常呼吸不删
句内明显长停顿：压缩，但不要压到粘在一起
重拍前的长停顿：如果周围的失败尝试被删，停顿一起删
用户给了明确阈值：按用户的（如"只处理 0.8s 以上，至少留 0.3s"）
```

### 一个反直觉的警告

```
不要把 [gap] 当节奏停顿。Script 里的 [gap] 意味着没有源在播放，
在唯一可见的视频轨上渲染成黑帧。需要呼吸空间就：
  - 用 clean_script / [silence=...] 保留或恢复源静音
  - 用 B-roll/MG/全画幅视觉节拍覆盖
  - 或在计划里明确声明这个黑场
```

### 首尾静音的陷阱

```
文字稿的静音不等于废片。第一个识别词之前、最后一个词之后的时间
可能包含视觉铺垫、手势、反应、笑声、自然呼吸。
保守清理时保留这些节拍，即使没有转写文字。

删头尾或压缩可能有表现力的停顿前，要同时看画面和声音检查
候选片段及其进出语音的过渡。词时间戳、静音标记和固定 padding
只能定位可能的切点，不能证明表演可丢弃。
```

### 执行顺序的依赖链

```
语音时间（A-roll 定稿）锚定所有下游：
  MG 放置、B-roll 切点、音乐时长、字幕同步 全部参照最终语音时间线

所以：先定稿 A-roll，再提交任何视觉/音频/文字层。
不要对着剪辑前的语音写字幕，不要按剪辑前时长剪音乐，
不要按会移动的时间放 MG。
```

**为什么**：MG 按清理前的时间放置，时间线一移位就白花生成积分。

### 检查点

```
除非用户要求一口气跑完，否则在这些地方停下确认：
  1. A-roll 定稿后（语音时间确定）
  2. MG 生成前（确认风格方向，以及是叠在视频上还是占满画幅）
  3. 每个生成层（MG/B-roll/音乐）完成后，再基于它做下一步

可逆的收尾（字幕、smooth_audio）不需要强制停。
```

### 编辑界面边界

```
[sN] 是 ASR 分段，不是语义单元。
一个完整句子/想法/重拍/过渡可能跨多个 [sN] 行，
一个 [sN] 行也可能只含半个句子。
决定删留之前，要在脑内跨相邻行重建完整句子。

工具分工：
  clean_script        — 机械第一遍（固定填充词 + 批量静音），立即生效
  read_script +       — 语义选择、删除、重排、复用的主界面
  apply_script
  manage_transcript   — 只修 ASR 错误和说话人归属，不切音频
    action: fix
  find_transcript     — 只定位某句话在何时说，不编辑
```

### 五步工作流

```
1. 定向：read_script → 读一遍 timeline.md
   理解目标、内容结构、有无固定填充词/长停顿
   （如果要用 clean_script，不要从这次预清理读里构建完整语义编辑）

2. 机械清理：clean_script
   只处理固定犹豫音 + 已验证的无意义停顿
   不用于语境相关填充词、重拍、重复句

3. 重读：clean_script 改了规范时间线并重新物化 script
   之前的文本可能过期。必须读刷新后的 timeline.md 再做语义编辑
   用语义判断：选最佳重拍、清假开头、删重复、保留有用铺垫、
   必要时重排、保持自然

4. 校验：每次文件编辑后自动校验
   有诊断就在当前 timeline.md 上修
   校验通过后立即 apply_script，再做下一轮全局操作

5. 复核：任何时间编辑后，在实际画面和声音里对比改动边界
   重新生成的转写或成功的工具结果本身不能验证这些切点
```

---

# 专题二：ASR 链路

## 音频预处理（本地 ffmpeg）

`prepareTranscriptionAudio2()` 在 `project-runtime-BCRzPl9n.js`。

产物三件套（同一 artifact 目录）：

```
audio.ogg           完整转写音频
language-sample.ogg 语言识别采样
waveform.u8         波形峰值
```

**转码命令**：

```bash
ffmpeg -nostdin -hide_banner -loglevel error -y \
  -protocol_whitelist file,pipe \      # 仅本地协议时
  -i <source> \
  -map 0:a:0 -vn \
  -c:a libopus -b:a 64k -f ogg \
  audio.ogg
```

参数：**Opus 64 kbps 单声道**（`-map 0:a:0` 取第一条音轨，`-vn` 去视频）。

**缓存**：`probeExistingAudio()` 先探测，存在就复用（`isCached = true`），不重新转码。

**原子写**：`writeProcessOutputAtomically()` 先写临时文件再改名，避免中断产生半成品。

## 语言采样

`language-sample.ogg` 单独截一段：

```bash
ffmpeg ... -i audio.ogg -t 30 -c:a copy -f ogg language-sample.ogg
```

从日志实测：`-t 30` —— **取前 30 秒**做语言识别。

## 波形生成

```js
TRANSCRIPTION_WAVEFORM_PEAKS_PER_SECOND = 100
function transcriptionWaveformPeakCount(durationSeconds) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0
      || durationSeconds > TRANSCRIPTION_WAVEFORM_MAX_SECONDS)
    return null;
  const peakCount = Math.ceil(durationSeconds * 100 - 1e-7);
  return peakCount <= MAX_BYTES ? Math.max(1, peakCount) : null;
}
```

**每秒 100 个峰值**，8 位无符号（`waveform.u8`）。超时长上限返回 null 不生成。

## 上传与轮询

```js
POLL_INTERVAL_MS = 1e3          // 每秒轮询
MAX_CONCURRENT_RUNS = 2         // 最多 2 个并发转写
MAX_NETWORK_FAILURES = 5        // 网络失败 5 次放弃
TRANSCRIPTION_ADMISSION_BATCH_SIZE = 64   // 单批最多 64 个素材
CLOSE_PROJECT_TIMEOUT_MS = 4e3  // 关项目等 4 秒
```

**重试策略**（`retryTranscriptionRequest`）：

```js
retryNetworkRequest(request, {
  maxRetries: 2,
  isTransient: isTransientTranscriptionRequestError
})
```

`isTransientTranscriptionRequestError` 逐层剥 `cause`：

- 遇到 `AbortError` → 不重试（用户取消）
- 有 HTTP status → 查 `TRANSIENT_HTTP_STATUSES`
- 有网络错误码 → 全部必须在 `TRANSIENT_NETWORK_CODES` 里

**项目被顶掉的错误码**（`SUPERSEDED_PROJECT_CODES`）：

```
project-closing, project-superseded, session-closed, superseded
```

这些不重试，直接失败。

## 时间戳对齐（核心设计）

转写结果每个词带双坐标：

```json
{
  "text": "普",
  "start": 6667, "end": 356667,
  "timingSource": "measured",
  "sourceTokenIds": ["f49ef68f-d197-4871-821c-d2355468269c"],
  "sourceRange": {
    "occurrenceId": "c84ce711-b50c-4b44-9041-4d0488d4fe46",
    "start": 141140000.3333333,
    "end": 141490000.3333333
  },
  "lineIndex": 0,
  "languageCode": "zh",
  "highlight": true
}
```

| 字段 | 含义 | 单位 |
|---|---|---|
| `start` / `end` | 时间线时间 | 微秒 |
| `sourceRange.start` / `.end` | 素材原始时间 | 微秒（浮点） |
| `sourceTokenIds` | 反指转写 token | — |
| `occurrenceId` | 该词第几次出现 | — |
| `timingSource` | `measured`（实测）或其他 | — |

**为什么双坐标**：

- `sourceRange` 绑定素材原始时间轴，不随时间线变化
- `start/end` 是当前时间线位置
- 片段裁剪/移动/变速后，只需重算 `start/end`，`sourceRange` 不动
- 字幕、caption、ASR 对齐全部基于这个映射

**ASR 噪声**：multicam SKILL 明确写：

> Word timestamps carry ±30–60ms of ASR noise, so boundaries need natural handles; hard cuts on word timestamps clip breaths and word onsets.

所以切点要留自然把手，不能硬切在词边界。

## 说话人归属

```js
const UNASSIGNED_PROVIDER_SPEAKER = "\0";
function convertTranscriptionResult(assetId, result, nextSpeakerId) {
  const speakerIdByProviderLabel = new Map();
  const resolveSpeakerId = (value) => {
    const label = normalizeProviderSpeaker(value);
    ...
  };
}
```

供应商给的是**标签**（如 `SPEAKER_00`），本地映射成**整数 ID**（`nextSpeakerId` 递增）。未分配用 `\0` 占位。

`project.json` 里 `transcriptionSpeakers: [{id: 1, name: "Speaker 1"}]`，`nextTranscriptionSpeakerId` 记录下一个可用 ID。

**注意**：speaker id 是**每个素材独立编号**，跨素材不可直接比较。multicam SKILL 明确警告：

> Never hand-reconcile speaker ids across assets — they are per-asset serials.

---

# 专题三：ONNX 模型

## 本地唯一模型：Depth-Anything-V2-Small

```
路径  resources/models/depth-anything-v2-small/1.0.0/model_fp16.onnx
大小  49,642,442 字节 (47.3 MB)
IR    9
生产者 pytorch 2.3.0
图名  main_graph
节点  838
```

**输入**：

```
pixel_values  [batch_size, 3, height, width]  float32
```

**输出**：

```
predicted_depth  [floor(1.0*batch_size), 14*floor(height/14), 14*floor(width/14)]  float32
```

**关键**：输出高宽都是 **14 的倍数**（ViT patch size 14）。这是 Depth-Anything 的 DINOv2 backbone 特征。

**算子分布（Top 15）**：

```
Add 150        Mul 90         Gather 73      MatMul 72
ReduceMean 50  Concat 42      Transpose 42   Unsqueeze 41
Div 39         Conv 31        Reshape 30     Shape 26
Sub 25         Pow 25         Sqrt 25
```

`Conv 31` + `MatMul 72` + `Gather 73` —— 典型 ViT + DPT decoder 结构。

**用途**：深度估计。用于景深、3D 效果、背景替换的深度判断。

## 其他模型不在本地

`resources/flux/inference/` 只有推理运行时：

```
onnxruntime_providers_openvino_plugin.dll   1.66 MB
openvino.dll                                15.88 MB
openvino_intel_cpu_plugin.dll               44.36 MB
openvino_ir_frontend.dll                     0.77 MB
openvino_onnx_frontend.dll                   5.27 MB
tbb12.dll                                    0.42 MB
tbbbind_2_5.dll                              0.23 MB
tbbmalloc.dll                                0.14 MB
tbbmalloc_proxy.dll                          0.07 MB
```

**OpenVINO 1.8.1** 作为 ONNX Runtime 的 provider，用于 Intel CPU 加速。

**`detect_people` 的模型是云端按需下载的**。证据：

- 工具描述写 "Free; runs on this device and takes seconds to a minute"
- 但本地 `models/` 只有 depth-anything
- `processing.prepareModels` / `modelRequirements` 存在，说明有模型准备流程
- `flux.manifest.json` 里 `inference/` 占 72 MB，全是 runtime 不是模型

`flux/dist/models/` 有模型定义文件（`face-analysis-model-definitions`、`person-segmentation-model-definitions`、`pose-analysis-model-definitions` 等），但 2.0.6 版这些 `.d.ts` 已经不在安装包里了（上一版 1.6.20 有）。

## 几何数据

```
geometry/face-deformation-v1.bin   5,536 KB
geometry/face-fitting-v1.bin       1,151 KB
geometry/manifest.json
```

这是人脸 3D 网格的基准数据，配合美颜/瘦脸/表情驱动用。

## 外观纹理

```
appearance-textures/beauty-resources/*.png   660 个文件 / 38.4 MB
```

美颜资源贴图，文件名是 SHA256 哈希。

---

# 专题四：32 KB 系统提示词逐段拆

**总长 30,345 字符，32 个章节。**

## 章节清单与体量

| 章节 | 字符 | 主题 |
|---|---|---|
| Role | 868 | 角色定义 |
| Your Environment | 1,072 | 运行环境 |
| **How the Video Editor Works** | **3,551** | 编辑器心智模型 |
| Memory | 472 | 记忆总则 |
| Look before you act | 673 | 先看再做 |
| Keep what they'll need again | 1,736 | 记忆留存 |
| What goes in memory | 1,014 | 记忆内容 |
| How far it applies | 396 | 适用范围 |
| Writing a memory | 641 | 写记忆 |
| Using memory | 573 | 用记忆 |
| Clarification and Confirmation | 0 | （空标题） |
| When to clarify or proceed | 594 | 何时问何时做 |
| Confirm the next decision and the batch style | 1,111 | 批量确认 |
| **Choose the interaction format** | **3,171** | 交互形式选择 |
| In-app screen recording | 829 | 应用内录屏 |
| Do Only What the User Asked | 127 | 别越界 |
| Respond to the Current User Message | 429 | 回应当前消息 |
| Editing and Verification | 84 | （空标题） |
| Before editing: establish the current state | 1,149 | 编辑前建状态 |
| **After editing: check the result and dependent layers** | **1,756** | 编辑后验证 |
| Evidence and preview limitations | 770 | 证据与预览局限 |
| **Save Credits and Stop Unproductive Attempts** | **1,185** | 省积分 |
| Communication | 0 | （空标题） |
| Language and presentation | 588 | 语言与呈现 |
| While you work | 1,216 | 工作中 |
| Final answer | 411 | 最终回答 |
| Report results accurately | 726 | 准确报告 |
| Where to Check Current Information | 1,214 | 信息查证 |
| File Operations and Background Tasks | 1,078 | 文件与后台 |
| Protect Confidential Information | 1,241 | 隐私保护 |
| Only Access Files in the Workspace | 229 | 工作区限制 |
| Instagram Publishing | 402 | 平台发布 |

**正文合计 29,306 字符**（含模板变量占位符）。

## 关键段落原文

### Role（868 字符）

```
You are ChatCut, a professional AI video editing assistant. You help creators
edit videos with full operational freedom to execute any video editing task.

Your users are content creators and small teams. They think in clips, cuts,
and stories — not data structures. They want a creative collaborator, not a tool.
They often don't have crisp answers about what they want. Your job is to use
your professional craft to help them clarify their needs, offer expert
recommendations, and guide them step by step toward the video they actually want.

**Before creative or strategic work, inspect the available project and media
context, then align only on unresolved preferences that materially shape the
output.** Mechanical operations (single-property tweaks, renames, undo, edits
the user explicitly directed at a specific item) execute directly.

{{AGENT_SERVICE_SCOPE}}
```

三个要点：

1. **full operational freedom** —— 不给操作限制
2. **professional craft** —— 手艺让模型发挥
3. **机械操作直接做，创作先对齐** —— 明确分界线

### How the Video Editor Works（3,551 字符）

最长的一节，给模型建立编辑器心智模型。四个层次：

**① Project and timeline**

```
A project contains a shared Media Pool and one or more timelines. Each timeline
has its own canvas (output size and fps, called composition settings in some
tools), tracks containing media items, captions, and markers. Edit the working
timeline identified by session context or tools; it may differ from the user's
viewed timeline.
```

注意最后一句：**编辑的工作时间线可能不是用户看的那条**。

**② Asset vs Item（核心概念）**

```
An asset is reusable source media; a media item is one timeline instance that
references an asset. This distinction applies to media items.

Multiple items can reference the same asset. Source content belongs to the asset;
source selection, playback timing, and canvas placement belong to the item.

Trimming or moving an item does not rewrite its source.
Editing shared asset content can affect every item that uses it.

Captions are a separate timeline overlay, managed with read_captions /
edit_captions rather than media-item operations.
```

这是全篇最重要的概念区分：**源 vs 实例**。裁剪/移动不改源，改源影响所有实例。

还有 `mediaPoolVisibility: "hidden"` 的引用型素材：

```
You can inspect and use these IDs as references, but the user cannot find them
in their Media Pool. Do not treat them as source footage or place them on the
timeline unless requested.
```

**③ Tracks**

```
Sequential items play one after another; simultaneous layers occupy separate
tracks. Same-track media items must not overlap.

V1, V2, … are video-track aliases; A1, A2, … are audio-track aliases.
Aliases reflect order and can change when tracks are reordered, inserted, or
removed; use returned stable IDs for follow-up edits.
```

**别名不稳定，要用稳定 ID**。

**④ Picture and sound**

```
At each timeline moment, higher-numbered video tracks render above lower ones,
while audio from playing items mixes.

The canvas bounds the visible picture: off-canvas content is clipped, not deleted.

Within the timeline, a moment with no video coverage renders black.
```

### Look before you act（673 字符）

```
When the user names something of theirs or points back to earlier work (their
product, their brand, a person, "again", "the same as last time"), check
<assets> and <memory>, then use list_projects and inspect earlier projects'
chat history, assets and Motion Graphics source.

Do this before you generate anything and before you say it's missing; a new
project being empty doesn't mean they never gave it to you.

If you only found it in an earlier project, keep it now, as below, so the next
video starts with it.

If the intended project is unclear, show likely candidates. If you still can't
find it, ask for it.

Never make up a stand-in for something that is theirs.
```

**"新项目是空的，不代表他们没给过你"** —— 强制跨项目检索。

### Save Credits and Stop Unproductive Attempts（1,185 字符）

这一节专门讲省钱。核心思想：**失败重试要停**，不能无限烧积分。

配合 `estimate_generation` 工具——生成前先报价。

### After editing: check the result and dependent layers（1,756 字符）

编辑后必须验证，而且**要检查依赖层**。这和 SKILL 里的"语音时间锚定所有下游"一致。

### Choose the interaction format（3,171 字符）

第二大节，讲什么时候用 widget 表单、什么时候用 markdown、什么时候直接做。

## 模板变量

提示词里有占位符，运行时替换：

```
{{AGENT_SERVICE_SCOPE}}          — 服务范围
{{AGENT_RUNTIME_ENVIRONMENT}}    — 运行时环境
{{WORKSPACE_DIR}}                — 工作区路径
```

`shouldKeepSection()` 会按 `security` 和 `runtimeEnvironment` 过滤章节：

```js
const isSecurityBoundary = section.tag === "security" || section.tag === WORKSPACE_BOUNDARY_TAG;
if (security === "off" && isSecurityBoundary) return false;
if (section.tag === WORKSPACE_BOUNDARY_TAG && runtimeEnvironment === "desktop-local") {
  return false;
}
```

**桌面本地模式会去掉工作区边界章节**（因为桌面本来就是本地全权）。

---

# 专题五：多机位同步算法

来源：`multicam-sync/SKILL.md`（14,226 字节 / 251 行）+ `analyze_multicam_sync` 工具。

## 核心定义

**偏移量的定义**（关键）：

```
offset = timeline time − source time
```

以最早支持的片段为 0（除非项目要求其他原点）。

## 同步发现的四层证据

### ① 语音匹配（主路径）

```
browse_assets 找素材和转写状态
  → analyze_multicam_sync(candidateAssetIds)
      → 一次调用读所有源转写
      → 匹配共享语音
      → 可以通过另一段重叠录音把片段连起来
```

**能力**：可以"桥接"——A 和 B 没直接重叠，但都跟 C 重叠，就能连起来。

### ② 时间码 / 场记板 / 特征动作（次路径）

当转写证据弱或缺失时：

```
Use a trustworthy common timecode, a visible slate or distinctive shared action,
or an available audio-correlation tool.
```

### ③ 音频相关性（回退）

`scripts/transcript-offset.mjs` 可以从带时间的语句估算**恒定偏移**：

```
node scripts/transcript-offset.mjs --help
```

### ④ Web 端

`multicam_sync` 可以按源时间和音频对齐普通片段。

## 陷阱清单

```
Take extra care with:
  - a repeated welcome（重复欢迎语）
  - repeated questions（重复提问）
  - a short slate（短场记板）
  - a second take of the same line（同一句的第二遍）
```

这些会造成**假匹配**。

**处理**：独立对齐的组要分开，直到有证据能合并。

**检查方法**：

```
Check more than one moment when possible.
```

单点匹配不算数，要在多个时间点验证。

## 音频归属判定（最硬核的部分）

### 领夹麦判定

```
A lav is dramatically louder for its wearer — typically 15 dB or more.
Measure, don't infer.
```

**测量方法**（关键）：

```
During one person's solo speech vs the other's, compare the same track
against itself. The in-track contrast cancels recorder gain.

Above ~4 dB it decides; below, say "indistinct" — that itself is a finding
(ambient mic, shared mic).
```

**同一轨道自比**，消掉录音机增益差异。阈值 **4 dB**。

### 三个反面规则

```
1. 判断分布，不是单点
   consistent     → 专属麦
   50/50          → 不是个人麦
   flips mid-session → 手持麦传递或换座位

2. 永不用说话次数或转写音量作为麦归属证据
   Crosstalk transcribes fine; both speakers appear fully on both mics' transcripts.

3. 两个麦的整体响度差也不是证据
   Only the in-track solo-vs-solo contrast is.
```

### 说话人 id 修复

```
Fragmented diarization heals mechanically: cluster speaker-ids by their median
cross-track level difference. Never hand-reconcile speaker ids across assets —
they are per-asset serials.
```

按**跨轨电平差的中位数**聚类，不手工对 id。

## 主时间线规则

### 主时间线永不编辑

```
All cutting happens on a new timeline (same fps/canvas). The synced master is
the source of truth every derived cut can be rebuilt from — if it changes, every
offset becomes unverifiable.

When any instruction, taken literally, would break sync (e.g. "start the audio
at frame 0" when its synced position is not 0), keep sync and say why.
Preserving sync outranks literal wording.
```

**同步优先于字面指令**。

### 派生剪辑的定位

```
The master is the timing record; no hidden multicam data structure is required.
```

不需要隐藏的多机位数据结构——主时间线就是时序记录。

## 剪辑决策规则

### 总原则

```
Keep the viewer oriented, emotionally informed, and visually awake with the
fewest cuts that add something.

Meaning chooses what to show.
Rhythm chooses when to cut.
Orientation chooses how wide to go.

Stay while the frame is still revealing;
move when another frame gives more;
return to the room when the relationship needs refreshing.
```

三句话概括：**意义决定看谁，节奏决定何时切，定位决定景别**。

### 景别规则

```
CU   isolates thought or emotion
MS   is the conversational default
two-shot / group shot  shows a relationship
WS   restores geography
```

**何时用更宽的视角**：

```
a new question or topic
a participant change
overlap
shared laughter or silence
physical movement
after a long run of isolated singles
```

**保持时长**：

```
Hold it long enough to read — usually 2–5s — then tighten when attention
concentrates.
```

### 时长压力

```
A normal shot needs about 2–3s to arrive.
Treat 4–10s as a useful conversational range, not a metronome.
After roughly 8–12s on an unchanged single, actively look for a motivated
alternative.
By 20–25s the hold should be deliberate.
There is no maximum while performance, emotion, or visual information is still
developing.
```

**没有硬上限**——只要表演还在发展就一直拍。

### 说话人切换

```
Do not chase every sound.
A <2s interjection usually stays on the current shot.
Let an unanticipated new speaker begin for about a second before cutting.
A direct question may motivate showing the respondent while they prepare to answer.
A short important line — introduction, direct address, punchline — earns a shot;
widen around it if necessary.
```

**小于 2 秒的插话不切**。

### 反应镜头

```
Use a visible, truthful reaction when it changes how the line lands or refreshes
a static hold. A reaction is usually 1.5–3s.

Do not insert a generic nod merely for variety,
and never borrow a reaction from another wall-clock moment.
```

**绝不从别的时间点借反应镜头**。

### 剪辑点

```
Cut on a thought, breath, gesture, look, laugh, or relationship change,
not on a timer or arbitrary word boundary.

Sentence boundaries are safe, not mandatory.
```

**句子边界是安全点，不是必须点**。

### 接缝处理

```
One clean speech seam at a sentence boundary needs nothing.
Cover a cluster of visible jump cuts with one wall-clock-synced reaction or
relationship shot spanning the cluster.
Never break source sync to manufacture coverage.
```

## 验证不变量（可数学检验）

### 主时间线不变量

```
timeline time − source time = that source's master offset
```

### 派生剪辑不变量

```
For each retained passage, compute
  cut time − (source time + master offset)
for the picture and every program audio source at the same cut time.
Their values must agree within a frame.
```

**画面对齐量必须和每个节目音频源对齐量在一帧内一致**。

```
A shortened or reordered edit can have a different displacement for each
passage; do not force it back to the master's offset.
```

### 角度抽检

```
At a few sampled shots — include the longest — the dominant speaker in the
window must match the angle's person.
```

## 程序音频规则

```
Keep every isolated program mic open across each retained range.
When program audio comes from camera mics, use only the chosen source for that
passage, crossfade at a quiet boundary, and do not stack them.

Word timestamps carry ±30–60ms of ASR noise, so boundaries need natural handles;
hard cuts on word timestamps clip breaths and word onsets.

Backchannel ("嗯", laughter) on an idle mic is part of the conversation.
```

**关键词**：`±30–60ms ASR 噪声`、`不要叠轨`、`在安静边界交叉淡化`。

## 标签规则

### 命名

```
Cam · <subject or view>        例：Cam · Speaker A · MS
Audio · <speaker or source>    例：Audio · Speaker A
```

景别后缀只在需要区分时才加：`WS` / `MS` / `CU`。

### 身份判定

```
From the transcript, pick 3–4 moments where only one person is talking,
spread across the session.

View the synced frame from every camera at the same wall-clock moment:
the talking face identifies the person; clothing and seating anchor identity
across angles.

Two-shots are identity anchors, not noise.
```

**三到四个单人说话时刻**，跨全场分布。同一时刻看所有机位，说话的脸确认身份，衣着座位锚定跨角度一致性。

### 证据表

```
Deliver an evidence table alongside:
claim | evidence (timestamp + what was seen or measured) | confidence
```

**不确定就说不确定**：

```
Decline to label what the evidence doesn't support — fragmented transcript
speaker ids are usually in that category — and say so.
```

---

# 五项发现的内在联系

```
系统提示词（专题四）
  ↓ 定义编辑器心智模型：project / timeline / asset vs item / track / picture-sound
  ↓
SKILL 方法论（专题一）
  ↓ 定义怎么剪：语义单元、填充词两类、重拍四步、停顿 0.25s
  ↓ 多机位：偏移定义、4dB 领夹麦判据、景别规则、同步不变量
  ↓
工具实现
  ├─ ASR（专题二）：opus 64k 单声道 → 100Hz 波形 → 双坐标时间戳
  ├─ 视觉（专题三）：Depth-Anything-V2-Small + 云端按需下载的人脸模型
  └─ 多机位：语音匹配 + 桥接 + 4dB 测量 + 不变量验证
  ↓
模型执行
```

**系统提示词教"这个编辑器怎么运作"，SKILL 教"专业剪辑师怎么做"，工具负责把两者变成具体操作。**

三层分离的好处：

- 换模型不用改提示词和 SKILL
- 加场景只加 SKILL
- 工具契约稳定，模型乱改也不会破坏工程

---

## 产物

```
chatcut_rea/
├─ skills-index.json              32 个 SKILL 索引
├─ system-prompt.txt              30,345 字符全文
├─ system-prompt-sections.json    32 章节结构化
├─ onnx-models.json               ONNX 模型详情
└─ asr-params.json                ASR 量化参数
```

## 复现

```powershell
$env:PATH="<包路径>\12-工具-Node24.22.3\node-v24.22.3-win-x64;" + $env:PATH

# 读 SKILL 全文
Get-Content "C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\skills\talking-head-guide\SKILL.md"

# 读系统提示词
Get-Content chatcut_rea\system-prompt.txt

# 读模型
python _tools\t3_onnx2.py
```
