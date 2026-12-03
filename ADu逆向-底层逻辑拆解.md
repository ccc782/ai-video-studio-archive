# ADu Director 1.5.3 底层逻辑拆解

> 分析对象：`C:\Users\xinwang\AppData\Local\Programs\ADu Director`（Electron，未混淆）
> 结论先行：**AI 不剪视频。AI 只做「选意思」，把创意翻译成受约束的结构化文档；切画面的是确定性代码 + 渲染器。**

这句话不是我总结的，是他们源码注释里写的原话：

> `popcut/polish_plan.py`：**设计原则：agent 出创意，代码保正确。**

---

## 一、技术栈：四个进程

```
Electron 主进程 (ADu Director.exe, 249 MB)
├── resources/backend/        Python FastAPI 服务（视频/音频/AI 全部在这）
├── resources/deep-agent/     opencode 1.19.5 agent runtime（211 MB exe）
├── resources/motion-studio/  渲染器 + 剪辑器（23,209 个文件）
├── resources/python/         内置 Python 8,090 个文件
└── resources/contracts/      文档契约（motion.schema.json，1,011 行）
```

关键路由文件（`backend/_routes/`）：

| 文件 | 大小 | 干什么 |
|---|---|---|
| `popcut.py` | 151 KB | 镜头表工程的全部读写 |
| `timeline_ai.py` | 45 KB | AI 体检 / 精剪 / BGM / 字幕 |
| `vlog.py` | 42 KB | VLOG 自动成片 |
| `motion.py` | 38 KB | Motion 文档（页面式动画） |
| `subtitle.py` | 27 KB | 字幕引擎 |
| `bgm_library.py` | 24 KB | 曲库 + 推荐 |

`backend/app_handler.py` 107 KB —— 单一巨型 handler。

Agent 的系统提示词就是明文文件：
`deep-agent/instructions/production.md`（135 行，18 KB）。

---

## 二、核心架构：三层彻底分离

这是整个产品能成立的原因。

### 第 1 层 · 语义层（LLM 说话，但没权力）

`backend/motion/director.py` 文件开头：

```python
"""Semantic proposals with server-owned clocks, identities and template policy.

The model selects meanings and registered IDs. It cannot supply frame times,
paths, code, audio events or confirmation. Proposals are never build approval.
"""
```

翻译：**模型只能选「什么意思」和「已注册的 ID」。它给不了帧时间、文件路径、代码、音频事件，也不能替用户确认。提案永远不等于开工许可。**

模型能返回的结构（`DirectorReply`）：

```python
class DirectorReply(StrictDTO):        # extra="forbid", strict=True
    mode: Literal["inspect", "plan"]
    reply: str
    blocks: list[BlockChoice]          # 最多 512 个
    handoffs: list[HandoffChoice]

class BlockChoice(StrictDTO):
    action: Literal["keep", "create", "edit"]
    cue_ids: list[str]                 # 引用线索 ID，不写秒数
    texts: list[TextChoice]            # {slot_id, text}
    materials: list[MaterialChoice]    # {slot_id, asset_id}
    numbers: list[NumberChoice]        # {slot_id, value}
```

注意全是 `slot_id` / `asset_id` / `cue_id`。**没有一处能填 `startTime: 3.2`。**

`pydantic` 的 `strict=True` + `extra="forbid"`：多一个字段直接报错，不是忽略。

### 第 2 层 · 契约层（确定性代码把关）

`popcut/polish_plan.py`：

```python
"""改动清单(polish plan)引擎 —— 外部 agent 深度打磨的结构化编辑契约。

设计原则：**agent 出创意，代码保正确**。agent 只提交本模块定义的改动清单 JSON；
schema 校验/锚点插入/order 重排/id 唯一化/打标/时长钳/台词剥前缀/音色校验，
全部由这里的确定性代码完成，应用前自动跑 seedance_lint（error 即拒绝）。
"""
```

Agent 提交的东西长这样：

```json
{
  "version": 1,
  "changes": [
    {"ref": "E2#7", "action": "modify", "description": "...", "dialogue": "...",
     "speaker": "妈妈", "durationSec": 6, "shotType": "MS", "reason": "..."},
    {"ref": "after E2#10", "action": "new"},
    {"ref": "E5#0",  "action": "delete", "reason": "..."}
  ],
  "assets": [{"name": "爷爷 林守义", "voiceId": "v2_dongfanghaoran"}]
}
```

`ref` 语法是**锚点**，不是时间：`EX#N` 改/删，`after EX#N` / `before EX#N` 插。
同一锚点多条 new 按数组顺序插入。

代码负责擦屁股：
- `_DLG_PREFIX_RE` 把台词里的「角色名：」前缀剥掉（不剥的话 TTS 会把"妈妈："念出来）
- `_PROMPT_SLOP` 黑名单：电影感 / 氛围感 / 高级感 / 大片既视感 / 8K / masterpiece / Unreal Engine / RAW —— 全是模型爱写但没有任何信息量的词
- `_TIMED_DESCRIPTION_RE` 抓「0s–」这种模型自作主张写的时间轴描述
- 时长钳位、id 唯一化、order 重排

### 第 3 层 · 执行层（零 AI）

- 渲染：Remotion（`bgm_engine.py` 注释里点名）+ ffmpeg
- QC：`timeline_ai/quality_detector.py`、`pacing_detector.py` —— 纯几何，零媒体访问
- 合成：确定性 filter graph

---

## 三、Lint 才是「AI 剪辑」能成立的真正原因

`popcut/seedance_lint.py`，110 行的规则常量，把「模型提示词里的规范」派生成**纯函数检查**：

```python
DURATION_MIN, DURATION_MAX = 4, 15          # Seedance 2.0 API 范围

_DURATION_BY_MODEL = (                       # 按模型分档，别拿 Seedance 判 veo
    ("veo",   (4, 8)),
    ("grok",  (1, 10)),
    ("kling", (5, 10)),
)

DIALOGUE_MAX_CHARS = 68                      # 口型音频 ≤15.2s，中文≈4.5字/秒
VALID_SHOT_TYPES = {"ECU","CU","MCU","MS","MWS","WS","EWS"}
VALID_MOVEMENTS  = {"static","push","pull","pan","tilt","track","orbit","handheld"}
```

细节里全是血泪：

| 规则 | 为什么存在（源码注释原话） |
|---|---|
| 台词 ≤68 字 | 口型音频上限 15.2s，中文 4.5 字/秒倒推 |
| 必须剥「角色名：」 | TTS 会照念前缀 |
| 一镜一说话人（检测 ≥2 个 `X：`） | 多说话人混一镜，口型对不上 |
| 9:16 竖屏 EWS 报警告 | 竖屏大全景容易人物畸形 |
| 时长按模型分档 | 「veo 工程的 4s 镜被 Seedance 档误报」 |

> 2026-06 实战依据：agent 打磨轮产出过 **4s 时长、台词双前缀、非法景别枚举、重复 id、@图N 引用不存在、音色配错** —— 全部靠这套检查扫出。

同一套规则有三个出口，语义零分叉：
`CLI（离线）` / `HTTP /api/popcut/lint-shots（生成前预检）` / `cli/verify.py（回归）`

**这就是答案的核心：LLM 输出不可靠，但检查器可靠。把「对不对」从模型手里拿走。**

---

## 四、时间不是数字，是引用

AI 剪片子最容易崩的就是「第 3.2 秒切」。他们的解法：

1. **Cue 系统**：`cues` 设一个有名字的线索（`burst`、`reveal`），页面用
   `filmHost.cue('名字')` 取时间。**没人算秒。**

2. **逐字 VTT**：配音旁边自动出逐字时间戳，画面跟着「词」走而不是跟着「秒」走。
   口播有重说/卡壳时用 `roughcut` 粗剪，不让模型逐句删。

3. **相对阈值判节奏**，不写死秒数（`pacing_detector.py`）：

```python
# marathon_clip：远超中位数的超长未切镜
median = _median([c.duration_sec for c in media])
threshold = max(median * median_mult, floor_sec)   # 默认 max(median×4, 20s)

# choppy_run：连续 N+ 个亚阈值微切堆叠（机关枪剪）
if c.duration_sec >= choppy_clip_sec: flush()      # 默认 0.8s
```

用中位数而不是绝对值 —— 快剪片和慢剪片各用各的基准。这个设计很聪明。

---

## 五、它怎么「看懂」画面：截图回灌，不靠想象

系统提示词第 2 条底线：

> **交付前必须亲眼看过画面。** 你描述的每个时刻都要是用 `look` 或 `compare` 看过的，不能照着代码推想。

具体机制：

| 工具 | 作用 |
|---|---|
| `look` | 看某一镜的第一帧 / 动作落地那一下 / 最后一帧；带 subtitles 检查压字 |
| `compare mark` | 改之前打点 |
| `compare` | 改之后对比，**自动报**：新出现的空白、出画、压字、人物窗被盖、原来在现在不见了/变淡了 |
| `render --verify` | 切点、黑帧、解码、响度 |
| `audit` | 品牌/别家界面检测、人脸马赛克、`!` 阻塞项 |

第 4 节规则写得很硬：

> **原来画面里有的东西只能挪、缩、换行，不能弄没。**
> **自己发现的副作用就是没做完。**

这是 **VLM-in-the-loop 的视觉回归测试**。不是让模型"想象画面改成什么样"，是让它"改完截图给自己看，发现坏了再改"。

---

## 六、video_reverse：纯 CV 拆解参考视频

`backend/video_reverse/`（32 个文件），一条完整 OpenCV 流水线，把任意参考视频逆向成节奏模板。

`analyze.py` 的执行顺序：

```
解码 (decode)                     → frames + fps
visible_rows                      → 黑边 / letterbox 行范围
cell_changes → cuts               → 网格变化率测切点
camera_motion.shot_cameras        → 每镜运镜（失败回退 measure.shot_motion）
text.find + measure.overlays      → OCR 找标题/字幕/水印，reconcile 合并
shot_vote.boundaries              → 多评委投票定切点
transitions.find                  → 溶解/淡入淡出（渐变段取中点当边界）
music.analyze                     → 音乐分析（并行线程）
content.shot_descriptor           → 每镜画面描述
```

产出 `reverse-blueprint/1` JSON，核心是**节奏结构**：

```python
FLASH_MAX = 0.25     # 短于这个算 flash run（快切段）

def sections(shots):
    """Runs of flash shots and the holds between them — 模板要保的就是这个结构"""
    kind = "flash" if s["duration"] <= FLASH_MAX else "hold"
    if sec.kind == "flash":
        sec["every"] = sec["duration"] / sec["shots"]
        # 帧数众数：2 帧的开头或 3 帧的追赶不改变"每 4 帧一刀"
        sec["every_frames"] = int(np.bincount(lengths).argmax())
```

两个狠细节：

1. **水印被单独 mask 掉，永远不画** —— 提示词里明确禁止把参考视频的水印/logo 画出来。
2. **只学节奏和结构，不抄像素、不抄文字、不抄配乐** —— 做出来的是用户原创作品。

然后 `build.py`（34 KB）拿用户自己的素材 + 标题 + 字幕，按 blueprint 重新排一遍。
这就是「AI 照着爆款剪」的真相：**它不是模仿画面，是逆向出时间结构再重排。**

---

## 七、BGM 与情绪：又是「LLM 只给标签，代码查表」

`timeline_ai/bgm_engine.py`：

```python
class _MoodSchema(BaseModel):
    """Gemini structured-output schema 强制 LLM 返合法 JSON —
    避免之前 markdown 包装 / 截断导致 mood 永远走 neutral 兜底。"""
    mood: str; energy: str; description: str; suggested_tags: list[str]
```

- 19 个词的**封闭情绪词表**（`_MOOD_VOCAB`）：uplifting / tense / melancholy / cinematic …
- 库标签必须和这张词表同源，否则命中率 0%
- 稀有 mood 做**同义展开**提高召回（`uplifting` 库里只有 2 条 → 也命中 inspiring/heroic/energetic）
- 中文关键词兜底（`哭了 → melancholy`、`妈/回家 → intimate`）
- **duck 切片完全离线算**：把一条 BGM 切成若干段各带不同 volume 放到新音频轨，不改 schema、不动渲染器

注释里那句审计记录很真实：
> 2026-05-21 audit 发现 cinematic 在 curated 库里 90 条，必须列入 vocab，否则命中不到 → 推荐永远 0%。

---

## 八、总结：AI 剪辑的四条底层原理

### 1. 输出是「文档」，不是「像素」
所有 AI 动作最终落到 `motion.schema.json` 描述的文档上。视频是文档的渲染结果。
→ 可撤销、可比对、可校验、可版本化。

### 2. 语义和时刻分离
LLM 决定「说什么、用哪个素材、什么情绪」；代码决定「第几帧开始、第几帧结束」。
→ 模型幻觉不会让画面崩，只会让内容差。

### 3. 每一次写入都要过闸门
`seedance_lint` 有一票否决权（error 直接拒绝应用）。
→ 把「模型可能出错」变成「系统保证不出错」。

### 4. 视觉结果回灌给模型
`look` / `compare` / `audit` 让模型看见自己改的结果。
→ 从「一次性生成」变成「改-看-改」的闭环，这才是 agent 感。

---

## 附：文件地图

```
resources/
├── contracts/motion/motion.schema.json      文档契约（1,011 行）
├── deep-agent/instructions/production.md     agent 系统提示词（135 行）
├── backend/
│   ├── motion/director.py                    语义提案（模型权力边界，注释就是说明书）
│   ├── motion/planner.py                     提案 → 文档
│   ├── popcut/polish_plan.py                 改动清单引擎（agent 出创意，代码保正确）
│   ├── popcut/seedance_lint.py               机器校验（规则常量全在这）
│   ├── popcut/seedance_guide.py              同一套规则的叙述形态
│   ├── timeline_ai/quality_detector.py       画面质检（黑帧/模糊/静止/重复）
│   ├── timeline_ai/pacing_detector.py        节奏质检（机关枪剪/马拉松镜/同轨重叠）
│   ├── timeline_ai/bgm_engine.py             情绪→BGM 推荐 + duck 切片
│   ├── timeline_ai/subtitle_engine.py        字幕
│   ├── timeline_ai/finishing_*.py            收尾（响度/静音切/近重复/整理/转场）
│   └── video_reverse/                        参考视频逆向（32 文件，OpenCV）
│       ├── analyze.py                        拆解主流程
│       ├── measure.py                        切点/黑边/覆盖层测量（26 KB）
│       ├── camera_motion.py                  运镜识别
│       ├── text.py                           OCR 标题/字幕/水印（35 KB）
│       ├── transitions.py                    溶解/淡入淡出
│       └── build.py                          按 blueprint 重排成片（34 KB）
└── motion-studio/                            渲染器 + 编辑器前端
```

---

## 对我们自己那套工具的三条改造（按性价比排序）

1. **加 Lint 层**（半天）
   把提示词规则变成纯函数检查：时长范围、景别/运镜枚举、台词字数上限、
   「角色名：」前缀剥离、一镜一说话人、废话词黑名单。错就拒绝，别让错提示词跑到模型那边。

2. **时间改用 Cue 引用**（一天）
   字幕和配音之间加一层 id 映射，改一句台词不炸整条时间线。
   现在的实现是按秒累加，改一个字就得重算全表。

3. **加 compare 视觉回归**（两天）
   改前抽帧打点 → 改后抽帧 → 像素差 + 结构比对，自动报「哪里坏了」。
   这是它真正的护城河，也是最难被替代的部分。