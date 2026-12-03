# 剪映（JianyingPro 11.6.0.14552）草稿 XML 编写规范 · XMLDraft v1

> 目标读者：外部 AI 视频工作站。用途：直接生成剪映 11.6 能打开/能应用的草稿 XML，并准确理解每个字段。
> 生成日期：2026-11-23
> 协议标识：`xmldraft/v1`，根节点 `version="1"`（省略按 1 处理）
> 协议状态：`complete`，诊断 `0`（可用于正式编写）

## 0. 结论标注约定（必读）

本文每条结论都带来源标签，三类含义严格区分：

| 标签 | 含义 | 来源 |
| --- | --- | --- |
| **【文档】** | 生成式协议文档原文（剪映自带 skill） | `Apps\11.6.0.14552\Resources\canvas_agent\skills\jianying.hub.studio_lyra_xml_timeline_builder_v2\` 下的 `SKILL.md` / `references\*.md`，以及 `prompts\editing-agent-fornax-sp.md` |
| **【实测】** | 本机真实明文草稿里直接观察到的字段与取值 | `User Data\Projects\com.lveditor.draft\视频切片\draft_info.json`（4,064,348 B，明文，唯一可读全量草稿） |
| **【推断】** | 由文档+实测结构推导，未经直接证据闭环 | 标出推导依据 |

**重要事实：** `11月21日`、`11月23日`、`1.飘柔直接宣告倒闭_八卦线` 的 `draft_info.json` / `draft_content.json` 在本机是**加密二进制**（Base64 形态、无 `{` 开头），不可作为明文字段证据。全机只有 `视频切片` 一个项目是明文全量草稿（433 个视频段 + 615 个文字段）。因此：视频/文字两类片段的 JSON 映射是【实测】，音频/转场/蒙版/贴纸/滤镜特效的表内字段是【推断】+ 表名【实测】。

---

## 1. 三层模型：完整 XML / Selection / 缓存

【文档：`SKILL.md`「使用前核实」第 3 条、`references/selection.md`「提交边界」】

| 层 | 是什么 | 谁消费 |
| --- | --- | --- |
| **完整 XML**（canonical draft） | 目标草稿的**完整状态**，根 `<draft>` | 生成、审阅、导出 |
| **Selection Expression** | 对最新缓存 `target_xml` 的**显式局部修改**，未触达节点保持不变 | `DraftEditing` 唯一写入口 |
| **target_xml / current_xml** | `target_xml`=缓存区待应用草稿（不代表已落地）；`current_xml`=最近一次 sync 的真实草稿 | Runtime 每轮作为最后一条消息注入 |

硬规则：

1. 【文档：`SKILL.md` L33】每轮都必须保证候选 `target_xml` 的 `<draft>` 显式保留**成对的正整数 `width`/`height`**，即使只改子节点也不许缺；不得只写 `ratio`，不得依赖宿主默认值。
2. 【文档：`SKILL.md` L34】已有草稿的 `fps` 只有用户/上游明确要求才改，否则沿用。
3. 【文档：`references/selection.md` L9-L10、`prompts/editing-agent-fornax-sp.md` L180】影响 ≤3 个去重片段时可在同一次表达式末尾 `draft.apply();`；>3 个片段或命中数无法确认时，先只提交 mutation（宿主缓存为 target_xml），核对后再单独 `draft.apply();`。

---

## 2. 单位与数值约定（全局）

| 类别 | 单位 | 证据 |
| --- | --- | --- |
| 所有时间属性（`time.*`、`fade.in/out`、`animation.start/duration`、`transition.duration`、`matting.segment_time`） | **裸毫秒**，不带任何后缀 | 【文档：`references/timeline.md` L92「所有时间属性只接受不带单位后缀的裸数字，统一按毫秒解释；us、ms、s、min、m 等单位后缀均非法」】 |
| `brush.at` | 唯一例外：可带 `us/ms/s/min` 或相对片段时长百分比 | 【文档：`references/segment-visual.md` L18】 |
| 音量 `volume`（video/audio/sound） | 0–1000 滑杆值，**100 = 原始音量**，200 = 两倍，0 = 静音；默认 100 | 【文档：`references/segment-audio.md` L47；`references/segment-visual.md` L253】 |
| 不透明度 `alpha.value` | 0–1 裸数（0.5 = 50%） | 【文档：`references/segment-visual.md` L33】 |
| 滤镜 `intensity` | 0–100 面板百分值（70% 写 70） | 【文档：`references/segment-effects.md` L42】 |
| 蒙版几何 `width/height/feather/round_corner` | 归一化 0–1；`center_x/center_y` 范围 -1–1，**0,0 才是居中** | 【文档：`references/segment-visual.md` L142、L150-L159】 |
| `transform.x/y` | 归一化，0=画布中心，x：-1 左边界/1 右边界；y：**1 上边界/-1 下边界**（向上为正） | 【文档：`references/transform.md` L92-L93】 |
| `transform.width/height/padding-*/offset_*/max_width/max_height` | 百分比字面量（必须带 `%`） | 【文档：`references/transform.md` L56】 |
| `sub.size` | 剪映字号数值，非像素 | 【文档：`references/segment-text-sticker.md` L77】 |
| 画布 `width/height` | 像素 | 【文档：`references/timeline.md` L34、L38】 |
| 颜色 | `#RRGGBB` | 【文档：`references/segment-text-sticker.md` L39】 |
| 布尔 | `true`/`false`；仅字段明确要求时用 `1`/`0` | 【文档：`SKILL.md` L69；`references/segment-text-sticker.md` L80-L85 用 1/0】 |

时长语义（易错点）：

- 【文档：`references/timeline.md` L106】`duration` 是**时间线占用时长**，不随 `speed` 改写。`duration="3000"` 恒为成片 3 秒；`speed="2"` 时消耗 6 秒源素材。
- 【文档：`references/timeline.md` L97、`references/segment-audio.md` L32】源区间约束：`material_start + duration * speed ≤ 源素材真实时长`（speed 缺省 1）。`material_start>0` 时 `duration ≤ (素材时长 − material_start)/speed`。
- 【文档：`references/timeline.md` L96】`material_start` 是素材内入点，**不能代替 `start`**（时间线起点）。

---

## 3. 节点树总览

```
<draft>                         根，声明画布，唯一
├── <compounds>?                最多 1；复合片段定义容器
│   └── <compound id members>   子: <member segment_id>, <time>, <tracking>
├── <lyric_recognize>?          最多 1（整草稿歌词识别）
├── <main>?                     最多 1；唯一主轨，按文档顺序连续排列
│   ├── <video>
│   └── <image>
├── <multi>?                    最多 1；副轨容器（音频/文字/字幕/贴纸/画中画/滤镜/特效/包）
│   ├── <video> <image>         画中画
│   ├── <audio> <sound>
│   ├── <text> <subtitle> <sticker>
│   ├── <filter> <effect>       独立滤镜/特效片段
│   ├── <material_package> <template_package>
│   └── <lyric_recognize>? <subtitle_recognize>?
└── <subtitle_recognize>?       整草稿字幕识别
```

【文档：`references/timeline.md` L40-L41、L54、L70-L71；`references/extensions.md` L9、L25】

- `main` 子标签**只有** `video`、`image`；`replaceChildrenXml` 选中 `main` 时只能传这两类，**不能包 `<main>`**。【文档：`references/timeline.md` L54；`references/selection.md` L63】
- `multi` 是音频、文字、字幕、贴纸、画中画、独立滤镜/特效、包类片段的**唯一合法父节点**。【文档：`references/segment-audio.md` L37；`references/segment-text-sticker.md` L98/L109/L141】

### 3.1 各 Segment 允许的子标签矩阵

| Segment | 允许子标签 | 出现限制 |
| --- | --- | --- |
| `<video>` | `subtitle_recognize`, `lyric_recognize`, `alpha`, `animation`, `body_reshape`, `canvas`, `effect`, `face_beauty`, `fade`, `filter`, `mask`, `matting`, `mix_mode`, `speed_curve`, `time`, `tracking`, `transform`, `transition` | `lyric_recognize` ≤1；位于 main 时 `filter` ≤1 |
| `<image>` | `alpha`, `animation`, `body_reshape`, `canvas`, `effect`, `face_beauty`, `filter`, `mask`, `matting`, `mix_mode`, `time`, `tracking`, `transform`, `transition` | 位于 main 时 `filter` ≤1 |
| `<audio>` | `lyric_recognize`, `subtitle_recognize`, `beats`, `fade`, `time` | `lyric_recognize` ≤1 |
| `<sound>` | `subtitle_recognize`, `beats`, `fade`, `time` | — |
| `<text>` | `animation`, `content`, `speech`, `template`, `time`, `tracking`, `transform` | — |
| `<subtitle>` | `animation`, `content`, `keyword`, `template`, `time`, `transform` | — |
| `<sticker>` | `animation`, `time`, `tracking`, `transform` | — |
| `<filter>`（片段） | `slider_params`, `time` | — |
| `<effect>`（片段） | `slider_params`, `time` | — |
| `<material_package>` | `time` | — |
| `<template_package>` | `slot`, `time` | 至少 1 个可唯一寻址的 slot |
| `<compound>` | `member`, `time`, `tracking` | — |

【文档：`references/segment-visual.md` L242/L256；`references/segment-audio.md` L49/L64；`references/segment-text-sticker.md` L106/L138/L170；`references/segment-effects.md` L31/L45；`references/segment-packages.md` L104/L118；`references/timeline.md` L16】

注意：`tracking` **不在** `subtitle` 的允许子标签里（`subtitle` 只有 `animation/content/keyword/template/time/transform`），字幕做不了运动跟踪。【文档：`references/segment-text-sticker.md` L138】

---

## 4. 根节点 `<draft>`

### 4.1 属性表【文档：`references/timeline.md` L30-L38】

| 属性 | 类型 | 单位 | 约束 | 默认 | 必填 | 语义 |
| --- | --- | --- | --- | --- | --- | --- |
| `width` | number | pixel | — | — | **是（成对）** | 画布像素宽 |
| `height` | number | pixel | — | — | **是（成对）** | 画布像素高 |
| `ratio` | string | — | — | — | 否 | 画布宽高比字符串 |
| `fps` | number | — | > 0（minimum_exclusive） | — | 否 | 帧率 |
| `background_color` | color | — | — | — | 否 | 画布背景色 `#RRGGBB` |
| `loudness_normalize` | enum | — | `on`\|`off` | — | 否 | 草稿级响度均衡；**只能按用户/上游明确决策写**，不得凭存在音轨推断 |
| `version` | enum | — | `1` | `1` | 否 | 协议版本 |

### 4.2 实测对应

【实测：`视频切片/draft_info.json` → `canvas_config` + 顶层】

```json
"canvas_config": { "width": 1920, "height": 1080, "ratio": "original" },
"fps": 30, "duration": 894633323, "color_space": 0,
"version": 360000, "new_version": "110.0.0"
```

- `width`/`height`/`ratio`/`fps` 与 XML 同名同义，直接对应。
- 注意实测 `ratio` 值是 `"original"`（不是 `"16:9"`）：说明 `ratio` 只是**声明性字符串**，**真正决定画布的是 width/height**。这佐证了【文档】"必须显式写成对正整数 width/height、不得只写 ratio" 的要求。
- `version: 360000` / `new_version: "110.0.0"` 是 **draft JSON 的 schema 版本**，与 XMLDraft 的 `version="1"` 是两套东西，别混。
- `duration`（µs）= 主轨所有片段 `target_timerange.duration` 之和，实测完全相等（894,633,323）。→ **草稿时长由主轨自动累计，XML 里不需要也不能写 `duration`**。

### 4.3 画布与比例的硬规则

- 【文档：`references/timeline.md` L43】上游给 `presentation_aspect_ratio` / `recommended_canvas` 时必须服从：`presentation_aspect_ratio=3:4` 或 `recommended_canvas 1080x1440` → 就写 3:4 画布，**禁止**凭素材直觉写 1080x1920。
- 【文档：`SKILL.md` L35】改比例不会自动重排版式；同一批编辑里必须复查所有 `video/image/text/subtitle/sticker` 的 `transform/canvas/fit/crop`。
- 【文档：`references/timeline.md` L34 与 `SKILL.md` L34】`auto` 优先于模型自填比例；用户指定比例须先在上游契约中体现。

---

## 5. `<main>` 主轨

【文档：`references/timeline.md` L46-L54】

- 唯一；按**文档顺序**承载连续主画面片段（顺序即播放顺序）。
- 子标签只有 `video`、`image`。
- **主轨片段不写 `start`**，只写 `duration`（+ 可选 `material_start`）。【文档：`references/timeline.md` L96「main 片段不写 start」】
- 在已有主轨开头插入 `video/image` 时，底层 apply 会**自动联动后移** multi 内已有片段；此时 Selection 里只写主轨结构变更，**不要**再对既有副轨 `time.start` 加相同偏移。联动后必须先完整 sync 再改下一批。【文档：`references/timeline.md` L50；`references/selection.md` L74】

实测校验【实测：`视频切片`】：主轨 433 段首尾严格相接（`start` 恒等于上一段 `start+duration`，不连续处 = 0），累计 894,633,323 µs = `draft.duration`。所有 `duration` 均为 30fps 整数帧（33333.33 µs/帧：166667=5 帧、233333=7 帧、600000=18 帧）。→ **生成主轨时按帧对齐能避免累积漂移**。

---

## 6. `<multi>` 副轨

【文档：`references/timeline.md` L64-L71】

- 所有副轨片段（音频/文字/字幕/贴纸/画中画/滤镜/特效/包）都在这里，无轨道序号概念，靠 `time.start` + `z_order`/`render_index` 排序。
- **写 `duration` 时必须同时写 `start` 或 `align_start_to`**。【文档：`references/timeline.md` L96】
- 画中画 = `multi` 里的 `video`/`image`，与主轨同一套 Segment 定义。

【实测：`视频切片`】文字轨 `tracks[].type="text"`，片段 `render_index=14000`、`track_render_index=1`；主轨视频 `render_index=0`、`track_render_index=0`。→ 层级由 `render_index` 决定，越大越靠前。【推断】XML `z_order`（"数值越大越靠前"）映射到 `render_index`/轨道 `track_render_index`。

---

## 7. 片段族：视频 / 图片

### 7.1 `<video>`

【文档：`references/segment-visual.md` L245-L257】

| 属性 | 类型 | 约束 | 默认 | 必填 |
| --- | --- | --- | --- | --- |
| `id` | id | 草稿内唯一 | — | **是**（定位/引用/动画锚点） |
| `ref` | resource_ref | 必须命中本轮 `blueprint_ref` 白名单 | — | **是** |
| `volume` | number | 0–1000，100=原音量 | 100 | 否 |
| `z_order` | integer | 越大越靠前 | — | 否 |

必填子节点：`<time>`（主轨只写 `duration`，副轨写 `start`+`duration`）。

### 7.2 `<image>`

【文档：`references/segment-visual.md` L233-L243】属性只有 `id`、`ref` —— **`image` 没有 `volume`、没有 `z_order`**。图片做画中画时层级由顺序/轨道决定。

### 7.3 三个"引用"名词必须先分清

| 名词 | 出现位置 | 是什么 | 能不能进 XML |
| --- | --- | --- | --- |
| `blueprintRef` / `blueprint_ref` | 工具结果：`AnalyzeAsset`、`MaterialRecall`、`sourceBindings[]` | 宿主可消费的**草稿素材引用**，是 XML `ref` 的合法取值 | ✅ 它的**值**就是 `ref` |
| `ref` | XML 属性（所有 Segment、`mask`、`transition`、`filter`、`effect`、`animation`、`template`、`speed_curve`、`slot`、`speech`、`text_glow_ref`、`brush`/`matting` 的 `mask_ref`/`stroke_ref`） | 协议里唯一的资源引用字段 | ✅ 只能填绑定值 |
| `source` | （1）`AnalyzeAsset` 入参 `source:{artifactRef:...}`；（2）draft JSON 里 text 段的 `source:"segmentsourcenormal"` | 都不是 XML 字段 | ❌ XML 里没有 `source` 属性 |
| `asset_id` / `resource_id` / `material_id` | 工具结果 / draft JSON | 素材标识，**不是** XML 引用 | ❌ 直接写进 `ref` 会被判未绑定 |

【文档：`SKILL.md` L13/L20；`prompts/editing-agent-fornax-sp.md` L53-L55；`AnalyzeAsset` 协议说明 `source:{artifactRef:...}`】

补充：`<matting>` 用的是 `mask_ref`（sam3 用），`<mask>` 用的是 `ref`；`<brush>` 的笔划没有 ref。`<animation>` 的 `ref` 也必须是已绑定动画资源。

### 7.4 `ref` 的唯一合法来源

- 【文档：`SKILL.md` L13/L20；`prompts/editing-agent-fornax-sp.md` L53-L55】用户视频/图片/音频只能来自 `AnalyzeAsset` 的 `blueprint_ref`（或 `sourceBindings[].blueprintRef`）；平台音乐、音效、字体、模板、蒙版、转场只能来自 `MaterialRecall` 的 `resolved_resources[].blueprint_ref`。
- **`asset_id`、`resource_id`、RID、标题、URL、路径、诊断 ref 都不是 XML ref。**
- 编号（`videoN`/`imageN`/`audioN`/`soundN`/`musicN`/`filterN`/`effectN`/`fontN`）必须**逐字命中**本轮白名单，禁止按素材数量、顺序、名称猜。【文档：`SKILL.md` L13】

---

## 8. 片段族：音频 / 音效

### 8.1 `<audio>`（音乐、配乐、旁白、独立音频）

【文档：`references/segment-audio.md` L36-L50】

| 属性 | 类型 | 约束 | 默认 |
| --- | --- | --- | --- |
| `id` | id | 唯一 | — |
| `ref` | resource_ref | 白名单内 | — |
| `volume` | number | 0–1000，100=原音量 | 100 |

子标签：`lyric_recognize`(≤1)、`subtitle_recognize`、`beats`、`fade`、`time`。

混音起点参考【文档：`references/segment-audio.md` L40】：配乐要轻于原声时 `volume="30"`–`"60"`；突出音乐 `"120"`–`"200"`。这只是起点，实际响度须试听。

### 8.2 `<sound>`（音效/提示音）

同 `audio` 结构，子标签为 `subtitle_recognize`、`beats`、`fade`、`time`（无 `lyric_recognize`）。【文档：`references/segment-audio.md` L52-L64】

### 8.3 源区间硬约束（音频/音效必查）

【文档：`references/segment-audio.md` L30-L34】
- 写 `<time>` 前必须核对 `ref` 的**真实 `duration_ms`**。
- `material_start + duration * speed ≤ duration_ms`。
- 短音效**不允许**为贴画面而拉长源区间；只能缩短 `duration`、换长素材、或拆成多段各自合法的片段。

### 8.4 `<fade>` 淡入淡出

【文档：`references/segment-visual.md` L109-L121】
`<fade in="500" out="1000"/>`（裸毫秒，非负）。挂 `video` 下作用于原声；挂 `audio`/`sound` 下作用于该声音。**不是画面转场**。

### 8.5 `<beats>` 节拍

【文档：`references/segment-audio.md` L5-L14】`mode` 新 XML 固定写数字字面量 `1`；`level` 0–4（越大越密）。目标素材须已有 beats metadata；不得自造节拍点。

---

## 9. 片段族：文字 / 字幕 / 贴纸

### 9.1 `<text>` 与 `<subtitle>` 的共同点

- 文案**只能**写在 `content > sub.text`，或 `draft.select("subtitle#id content sub").attr("text", "...")`。**`content` 不是宿主属性**。【文档：`references/segment-text-sticker.md` L26、L114、L146】
- `letter_spacing` / `line_spacing` 是**宿主属性**：`<subtitle letter_spacing="60" line_spacing="10">`。**禁止**写成 `<letter_spacing="60"/>` 独立标签。【文档：同上 L113、L145；`SKILL.md` L42】
- `max_width` / `max_height` / `overflow` 必须写在 `<transform>`，**不是宿主属性**。【文档：同上 L114、L146】
- 字号：普通文字用 `sub.size`，**不要用 `transform.scale` 代替字号**。【文档：`references/transform.md` L58；`segment-text-sticker.md` L68】
- **禁止 `time.speed`**（即使是 1）。【文档：`references/timeline.md` L93】

### 9.2 宿主属性（text / subtitle 相同）

【文档：`references/segment-text-sticker.md` L118-L136（subtitle）、L150-L168（text）】

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `id` | id | 唯一 |
| `font_ref` | resource_ref | 整段默认字体；必须是已绑定 font 资源 |
| `letter_spacing` | number | 字间距滑杆值，说 10 就写 10 |
| `line_spacing` | number | 行间距滑杆值，同理 |
| `text_alignment` | enum | `left/center/right/top/bottom`；横排用 left/center/right，竖排用 top/center/bottom |
| `text_typesetting` | enum | `horizontal`/`vertical` |
| `text_curve_angle` | number(degree) | 弯曲/弧形排版角度 |
| `text_shadow` | boolean | 阴影开关 |
| `text_shadow_color/alpha/angle/distance/smoothing` | color/number | 阴影细节；`alpha` 是 0–100 百分制（与 `text_alpha` 的 0–1 不同） |
| `text_glow_ref` | resource_ref | 发光资源，新增发光必填 |
| `text_glow_color/range/strength` | color/number | **requires `text_glow_ref`**，不能单独启用 |

阴影规则【文档：同上 L116、L148】：设距离/角度或首次启用阴影时，同时承接 `text_shadow_distance` 与 `text_shadow_angle`（缺现值参考 8 与 -45），不要仅因开阴影就补写透明度/模糊度。

### 9.3 `<sub>` 富文本

【文档：`references/segment-text-sticker.md` L53-L85】

| 属性 | 约束 |
| --- | --- |
| `text` | 文案内容（必填于新增 sub） |
| `size` | 剪映字号，>0 |
| `color` | `#RRGGBB`；新 XML 用 `color`，不要同时写 `text_color` |
| `font_ref` | 局部字体覆盖 |
| `text_alpha` | 0–1 |
| `text_bold` / `text_italic` / `text_bold_italic` / `text_underline` | 1/0；`text_underline` 与文字弯曲互斥 |
| `text_outline_color` / `text_outline_width` | 描边颜色 / 滑杆 |
| `range_start` / `range_end` | 半开区间字符索引，须满足 start < end 且落在文字内 |

模板槽位（宿主含 `<template>`）：
- 【文档：同上 L59-L62】按**文档顺序**映射到 0 起的槽位；**不写 `slot_index`**；一个 sub 内换行不新增槽位；只覆盖较后槽位时，前面必须输出 `<sub text=""></sub>` 空占位；容量以 `metadata.text_template_slot_count` 为准，超容量只保留前 N 个并返回 `text_template.slot_overflow` warning。

字号预算【文档：同上 L65-L67】（**设计预算，不是协议上限**）：
- 竖屏/方屏：标题 12–14，字幕/角标 8–10，未要求大字时 ≤18
- 横屏：标题 14–16，字幕 9–12，未要求大字时 ≤20
- 尺度锚点：`size=10` 常规字幕起点，`16` 横屏标题起点，`32` 明显大字，`160` 极易遮挡主体
- **实测反例（重要）**：`视频切片` 里 615 条 1080p 横屏字幕的 `sub` 字号实际是 **5**（`materials.texts[].font_size=5`、`content.styles[].size=5`，同时 `text_size=30`）。→ 文档字号预算是"排版偏好口径"，**剪映自己写入的字号更小**。接外部渲染时要按实际草稿观测定标，别把 9–12 当成剪映默认值。

### 9.4 `<keyword>` 字幕重点词

【文档：`references/segment-text-sticker.md` L32-L41】`text`（原文匹配）+ `color` + `bold`（true/false）+ `occurrence`（第几次出现，从 1 起，默认 1）。

### 9.5 `<template>` / `<speech>` / `<animation>`

- `<template ref>`：【文档：同上 L87-L95】text/subtitle 的模板资源；**不支持空 ref 移除**；不支持原地替换 template ref，要换模板就整体替换宿主节点（新全局唯一 id）。
- `<speech>`：【文档：同上 L43-L51】文字转语音，`ref`（音色）+ `slot_index` + `speed`（配音语速，**与 `time.speed` 无关**）。
- `<animation>`：【文档：`references/segment-visual.md` L35-L50】`animation_type` 只接受 `in/out/loop/group/caption`（不得写 `combo`）；text/subtitle 独立动画只支持 `in/out/loop`；`caption/group` 只能原样保留模板回读；`ease/easing` 会被忽略，别用它承诺缓动；`slot_index` 仅用于含 `template` 的 text/subtitle。

### 9.6 `<sticker>` 贴纸

【文档：`references/segment-text-sticker.md` L97-L106】必须在 `multi`；属性 `id`、`ref`；子标签 `animation/time/tracking/transform`。贴纸可做运动跟踪（`tracking`）。

---

## 10. 通用属性节点

### 10.1 `<time>` —— 最核心

【文档：`references/timeline.md` L88-L109】

| 属性 | 单位 | 约束 | 场景 |
| --- | --- | --- | --- |
| `start` | ms | ≥0 | 副轨绝对起点（main 禁止） |
| `duration` | ms | ≥0 | 时间线占用时长，不随 speed 改 |
| `material_start` | ms | ≥0 | 素材内入点，不能代替 start |
| `speed` | multiplier | >0；1.25 表示 1.25×，不写 125 | 仅 video/audio/sound |
| `align_start_to` | id_ref | `segment_id.left|right`，主轨整体用 `main.left|main.right` | 锚定 |
| `align_end_to` | id_ref | 同上 | 锚定 |
| `align_start_offset` / `align_end_offset` | ms | 左移负、右移正 | 锚定 |

**互斥与组合（二选一）**：
1. 固定区间：`start` **或** `align_start_to` + `duration`
2. 锚定区间：`align_start_to` + `align_end_to`（**不得再写 `duration`**）

反例（必错）：`<time align_start_to="v1.left" align_end_to="v1.right" duration="1000"/>`
锚定区间的展开结果必须 `start < end`，且端点必须能在候选草稿里解析出、无循环依赖。

### 10.2 `<transform>` 布局

【文档：`references/transform.md` L49-L95】

两种模式，**不得混用**：

- **绝对布局**：`layout="absolute"` + 数值 `x` + `y`（缺一个就非法），可配 `scale`/`rotation`/`crop`/`crop_position`/`crop_rotation`/`fit`
- **相对布局**：`justify-self`(start/center/end) + `align-self`(start/center/end) + `padding-*`(%) + `offset_x/offset_y`(%)；默认不写 `layout=relative`

互斥/依赖清单【文档：同上 L54-L67】：

| 约束 | 说明 |
| --- | --- |
| `fit` × `scale` | 不得同时输出 |
| `width` × `max_width` | 互斥 |
| `height` × `max_height` | 互斥 |
| `padding-left`/`padding-right` × `max_width` | 互斥 |
| `padding-top`/`padding-bottom` × `max_height` | 互斥 |
| `max_width`/`max_height`/`overflow` | **仅** `text`/`subtitle` 宿主 |
| `overflow` 出现 | 必须至少给 `max_width` 或 `max_height` |
| `overflow="wrap"` 横排 | 必须给 `max_width`；竖排必须给 `max_height` |
| 显式 width/height 或同轴双侧 padding | 保留尺寸约束，`scale` 被忽略 |

`fit` 枚举：`cover`/`contain`/`none`/`scale-down`。`crop` 是字符串如 `"1:1"`、`"16:9"`；`crop_position` 枚举 `left/top/right/bottom/left_top/right_top/left_bottom/right_bottom`（省略=居中）。

常用排版配方【文档：同上 L57】：
- 右上角留边：`justify-self="end" align-self="start" padding-right="5%" padding-top="5%"`
- 距底 16%：`align-self="end" padding-bottom="16%"`
- 中心下移 10%：`align-self="center" offset_y="-10%"`（不能用单侧 padding-bottom 代替）
- 文字兜底：`max_width="80%" max_height="80%" overflow="scale-down"`

⚠️ `justify-self`/`align-self`/`padding-*`/`max_width`/`max_height`/`overflow` 是 **authoring-only**：apply 后 sync 会归一化成等价的中心对齐/`offset_*`/最终 width/height/scale，**不保证保留原字段**，当几何等价时不算回读缺口。【文档：同上 L59】

`<deform>`（四角变形）：`type="corner_pin"` + `upper_left/upper_right/lower_left/lower_right` 四个 `"x,y"` 数值对成组出现；只支持 video/image/sticker，text/subtitle 必须阻断。【文档：同上 L7-L20】

### 10.3 `<alpha>` / `<canvas>` / `<mix_mode>`

| 节点 | 适用 | 属性 |
| --- | --- | --- |
| `<alpha value>` | video/image | 0–1，必填；0 全透明，1 不透明 |
| `<canvas type blur|none>` | video/image | `type=blur` 可写 `blur` 0–1（四档参照 0.0625/0.375/0.75/1，缺省 0.75）；`type=none` 不写 blur；**不需要资源 ref**，与 transform 的 fit/crop 独立可共存 |
| `<mix_mode mode ref>` | **仅 multi 里的** video/image（主轨禁止） | `mode` 枚举 `multiply/overlay/screen/darken/lighten/soft_light/hard_light/color_burn/color_dodge/linear_burn/difference/color_filter/off`；`mode=off` 不需要 ref，启用时 ref 必须引用已绑定 mix_mode 资源 |

【文档：`references/segment-visual.md` L27-L33、L67-L77、L196-L206】

### 10.4 `<mask>` 蒙版

【文档：`references/segment-visual.md` L136-L159】

| 属性 | 类型 | 约束 | 默认 |
| --- | --- | --- | --- |
| `ref` | resource_ref | **必填**，必须是 `asset_type=video_mask` 的 blueprint_ref，语义须匹配 `shape` | — |
| `shape` | enum | `rectangle/circle/heart/pentagram/line/mirror/custom/contour/text/heterosexual` | — |
| `width` | 0–1 | 占画布宽比例 | — |
| `height` | 0–1 | 占画布高比例 | — |
| `center_x` | -1–1 | 0 居中，正右负左 | — |
| `center_y` | -1–1 | 0 居中，**正上负下** | — |
| `feather` | 0–1 | 0 硬边；0.05–0.12 常规融合；0.13–0.2 明显柔化；0.21–0.3 强融合；无明确意图不超 0.3 | — |
| `rotation` | degree | 顺时针正 | 0 |
| `invert` | boolean | false 保留内部，true 保留外部 | false |
| `round_corner` | 0–1 | **只用于 rectangle** | — |

像素换算【文档：同上 L142】：
```
w  = width  * canvas_width
h  = height * canvas_height
cx = canvas_width  / 2 + center_x * canvas_width  / 2
cy = canvas_height / 2 - center_y * canvas_height / 2
```
正圆判定：`width*canvas_width == height*canvas_height`（16:9 可写 `width="0.28125" height="0.5"`）。`line` 是**分割线两侧的半平面**，不是窄条。几何字段平铺，**没有 `config` 嵌套**；`mask_ref` 字段名只用于 `matting` 的 sam3，蒙版本身用 `ref`。

初值建议【文档：同上 L145】：矩形 `width/height=0.6`、center 0、`feather 0.05–0.1`；不要猜 custom/contour/text 的参数。

### 10.5 `<matting>` 抠像

【文档：`references/segment-visual.md` L161-L194】`mode`：`ai`/`custom`/`sam3`/`none`（模板 media slot 只允许 `ai`/`none`）。

| 场景 | 必填 | 说明 |
| --- | --- | --- |
| `ai_with_stroke` | `mode="ai"`；`feather` 0–100、`expand` -20–20；描边需真实 `stroke_ref` | 模板槽的 feather/expand 是 0–1000 |
| `custom_flat` | `mode="custom"` + 合法 `brush` 或扁平 custom 参数（`brush_type`/`brush_size`/`brush_shape`/`interactive_time`） | |
| `sam3` | `mode="sam3"` + `mask_ref` + 非负 `segment_time`，**禁止 brush** | |
| `resource_assisted` | `ref` | |

描边滑杆映射【文档：同上 L167】：`stroke_size`→`effects_adjust_size`（缺省 35）、`stroke_distance`→`effects_adjust_distance`、`stroke_texture`→`effects_adjust_texture`。未指定滑杆就省略，别猜。

`<brush>`：【文档：同上 L5-L25】仅 `mode=custom`；`coverage=stroke` 可写 `size`（百分比 0.1%–25%，缺省 2%），`coverage=region` **禁止** `size` 且至少 3 个不同顶点、不自交、非零面积；`action` 只 `select`/`erase`；`precision` 只 `fast`/`precise`；`at` 必须满足 `0 ≤ at < duration` 且用 `(source_time - material_start)/speed` 换算，**不能写源素材绝对时间**。

### 10.6 `<transition>` 转场

【文档：`references/segment-visual.md` L220-L231】

- 挂在**边界左侧**的 `video`/`image` 内；**尾部（最后/唯一）主轨片段禁止**含 transition。
- 属性：`ref`（已绑定转场资源）、`duration`（ms，≥0，属性而不是 `<time>` 子节点）、`id`。
- 转场时长**不计入主轨总时长**。
- 节拍参考：300–800ms 起调（300 较快、800 较缓）；1000ms 对短镜头会明显拖慢。
- 需要结尾淡出时用 `fade` 或 `animation`，不要用 transition 顶。

批量加转场前必须先确认主轨顺序，只给非尾段加。【文档：同上 L224】

### 10.7 `<speed_curve>` 曲线变速（仅视频）

【文档：`references/timeline.md` L73-L86】两种场景二选一：
- `preset`：只写 `ref`（已绑定 `curve_speed` 预设），**不写控制点**
- `custom`：不写 `ref`，至少 2 个有序 `<point x y>`；`x` 0→1 严格递增且首点 x=0、末点 x=1（容差 1e-9）；`y` 是该点速度倍率，有限正数

### 10.8 `<tracking>` 跟踪

【文档：`references/transform.md` L22-L47】`tracker_type`：`motion`（矩形框，用 `center_x/center_y/width/height` + `target_seg_id`）或 `surface`（四角 `left_up_x…right_down_y` + 可选 `surface_name`）。两套字段**不得混用**。`target_seg_id` 必须与宿主不同且时间重叠；**主轨 video/image 不能自跟踪**，只能作为 text/sticker/副轨 video/image 的 follower。

### 10.9 滤镜 / 特效（两种角色，别混）

| 位置 | 节点 | 关键属性 |
| --- | --- | --- |
| `multi` 下的独立片段 | `<filter id intensity ref>` | `intensity` 0–100 面板值；子标签 `slider_params`、`time` |
| `multi` 下的独立片段 | `<effect id ref apply_type>` | `apply_type` = `main`\|`global`；**没有通用强度**，参数只能进 `slider_params` |
| video/image 内的局部 | `<filter ref intensity>` | 主轨单片段最多 1 个局部滤镜 |
| video/image 内的局部 | `<effect ref>` | 同上 |

`<slider_params>`：【文档：`references/segment-effects.md` L5-L15】属性名是**动态**的，只能逐字取本轮召回 `metadata.slider_params` 的 key，数值必须落在声明值域。正例：`<effect ref="effect2"><slider_params effects_adjust_filter="0"/></effect>`；反例：未声明 `intensity` 却写 `intensity="60"`。

判别资源类型【文档：`references/segment-effects.md` L21/L37】：只有召回 `type=effect` 才能生成 `<effect>`；`type=filter` 必须用 `<filter>` + `intensity`。**不得按展示名/搜索词判断。**

### 10.10 包类片段

| 节点 | 用途 | 关键点 |
| --- | --- | --- |
| `<material_package id ref>` | 素材包整体添加 | 子标签仅 `time` |
| `<template_package id ref>` | 剪同款模板包 | 必须至少 1 个 `<slot source_slot_id ...>`；`kind`=media/audio/text/sticker；`kind=text` 写 `content` 不写 ref，其他写 `ref` 不写文字样式；`promote_to_slot=true` 仅用于明确要求把模板原素材晋升为可替换槽位 |

【文档：`references/segment-packages.md` L62-L118】

### 10.11 复合片段 `<compound>` / `<compounds>`

【文档：`references/timeline.md` L7-L24】`<compound id members>` 挂 `<member segment_id>` + `<time>` + `<tracking>`；`<compounds>` 是最多 1 个的容器。

---

## 11. 扩展动作（不是时间线片段，是占位声明）

【文档：`references/extensions.md` 全文】

| 节点 | 合法父节点 | 属性 | 关键约束 |
| --- | --- | --- | --- |
| `<subtitle_recognize>` | `draft`（整草稿）、`video`/`audio`/`sound`（单媒体）、`multi`（**仅旧 XML 兼容**） | `id`（必填，唯一，不得与片段 id 冲突）、`language`（默认 Auto）、`translate_language_code`、`keywords`、`keyword_size`、`keyword_scale`、`font_ref`、`size`、`color`、`text_bold`、`text_shadow*`、`order`、`translation_*`、`subtitle_template_ref`、`clear_previous`（默认 true） | **新 XML 用 draft 或媒体父节点并省略 `target`**；`multi` 下必须写 `target` 且能解析到 video/audio/sound；同一宿主最多 1 个 |
| `<lyric_recognize>` | `draft`、`video`、`audio`、`multi` | `id`、`target`、`animation_ref` | 每草稿最多 1 个；不支持双语/字体/颜色/字号/阴影/排列；`animation_ref` 必须是 `lyric_animation` 资源 |

规则：
- 【文档：`extensions.md` L85-L88】扩展动作**不是最终片段**，先做普通时间线修改，再执行识别；**当前表达式不能预先引用还没生成的识别结果 ID**；`draft.apply()` 后才回读成真实 `subtitle`/`text` 节点。
- 【文档：`extensions.md` L45-L48】三种宿主写法：`<draft><subtitle_recognize id="subrec1"/></draft>`、`<video id="v1" ref="video1"><subtitle_recognize id="subrec1"/></video>`、旧式 `<multi><subtitle_recognize id="subrec1" target="v1"/></multi>`；**禁止** `<multi><subtitle_recognize id="subrec1"/></multi>`（无可推导源，DraftEditing 直接失败）。
- 【文档：`extensions.md` L33-L35】`keywords` 是显式 opt-in，省略/false 时不做关键词检测；`keywords=true` 时全草稿最多一个 subtitle_recognize 可开启。
- 【文档：`SKILL.md` L14】整草稿字幕/歌词识别只用**一个 draft 根级、无 target/mode** 的节点，与本轮时间线修改写入同一 target_xml；不得按主轨片段展开成多个节点。

---

## 12. 必填 vs 可选速查表

| 位置 | 必填 | 依据 |
| --- | --- | --- |
| `<draft>` | `width` + `height`（成对正整数） | 【文档】`SKILL.md` L33 |
| `<video>`/`<image>`/`<audio>`/`<sound>`/`<sticker>`/`<filter>`/`<effect>`/packages | `id`、`ref`、`<time>` | 【文档】各 Segment 表 + 时间线规则 |
| `<text>`/`<subtitle>` | `id`、`<time>`、`<content><sub text="…"/>`（`ref` 不适用；字体可整段省略） | 【文档】`segment-text-sticker.md` |
| `<alpha>` | `value` | 【文档】"必填" |
| `<mask>` | `ref`、`shape` | 【文档】"必填"/枚举 |
| `<transition>` | `ref`、`duration`（属性） | 【文档】 |
| `<matting mode="sam3">` | `mask_ref` + `segment_time` | 【文档】"必须同时写" |
| `<template_package>` | 至少 1 个 `slot`（带 `source_slot_id`） | 【文档】"必须至少提供" |
| `<subtitle_recognize>`/`<lyric_recognize>` | `id` | 【文档】"id 必填" |
| `<speed_curve custom>` | ≥2 个 `point` 带 `x`、`y` | 【文档】"必填" |
| `<brush>` | `action`、`at`、`coverage`、`precision`、`point[]` | 【文档】 |
| 其余属性 | 可选，省略按默认值/资源默认值 | 【文档】 |

`id` 的额外约束：草稿内**唯一**；`subtitle_recognize` 的 id 还不得与时间线片段 id 冲突。【文档：`extensions.md` L30；`references/timeline.md` L13】

---

## 13. 提交前自检清单（漏一条就可能被拒）

来源：`SKILL.md` L42-L43（DraftEditing 硬自检）+ `references/selection.md` 全文。

1. `selection_expression` 是**完整可执行程序**，每条 mutation 以英文分号 `;` 结尾（不带 apply 时最后一条也要分号）。
2. XML fragment 完整、非空、可解析；**禁止** `...`、占位符、解释文字。
3. `replaceChildrenXml` 的参数是"新子节点列表"，**不能**包被选中节点自身（`main` 只传 `video`/`image`；`multi` 只传 multi 合法子节点）。
4. 新增 ref 全部命中本轮白名单；audio/sound 源区间不超素材时长。
5. 未明确要求时**不改 `fps`**；`<draft>` 保留 `width`/`height`。
6. `<time>` 不得同时写 `duration` 与 `align_end_to`；用 `align_*` 时必须能解析出 `start < end`。
7. 文字内容在 `content/sub.text`；`max_width`/`max_height`/`overflow` 在 `transform`；`letter_spacing`/`line_spacing` 是宿主属性，不是独立标签。
8. `layout="absolute"` 必须同时给数值 `x` 和 `y`。
9. text/subtitle/sticker 的 `<time>` 不写 `speed`。
10. 尾部主轨片段不挂 `<transition>`。
11. 影响 >3 片段时先只存 target，核对后再独立 `draft.apply();`。

---

## 14. 不支持清单（命中即停，不做同义重试）

【文档：`references/no-support.md` 全文】

**Schema 标记 `no-support: true`：**

| 能力 | 节点/角色 | 说明 |
| --- | --- | --- |
| 关键帧 | `property:keyframe`、`property:keyframes` | 单个/集合程序化关键帧（时间相对宿主片段起点） |
| MotionGraph 运行时 | `segment:motiongraph_effect` | MotionGraph 特效片段 |
| MotionGraph 运行时 | `element:application_params` | 应用参数容器 |
| MotionGraph 运行时 | `element:plane` | 平面目标 |
| MotionGraph 运行时 | `element:runtime_target` | 运行时目标容器 |
| MotionGraph 运行时 | `element:text_style` | 文本样式参数 |

**额外高频不支持：**

- **人声分离**（分离人声与伴奏）
- **人声美化 / 音色润色**

处理方式（文档原文）：命中任一能力后**直接说明当前暂不支持，不调用素材分析、资源召回、草稿编辑或其他实现工具，也不做同义改写后重试**。

**另有能力边界（不是 no-support，但写不出来）：**
- `image` 无 `volume` / `z_order`
- `subtitle` 无 `tracking`
- `text/subtitle/sticker` 无 `time.speed`
- 主轨 `video/image` 不能作为 tracking follower
- 主轨禁止 `mix_mode`
- `mask` 的 custom/contour/text 形状不能靠猜参数

---

## 15. 错误信息 → 修正动作

| 报错 | 触发条件 | 修正 |
| --- | --- | --- |
| `expected a chained mutation or ';'` | 语句没以英文 `;` 收尾（用空格/换行/中文 `；` 代替），或停留在一个 `)`/引号/fragment 后 | 补英文分号；长 fragment 按 main/multi/text/effect 结构边界拆开，**不要裁短后重试同一大 fragment** |
| `unsupported mutation method: selectAll` | `selectAll` 被放在入口后的链中（`draft.select("draft").selectAll(...)`） | 另起一条以 `draft.selectAll("...")` 开头的语句 |
| `selector matched no nodes` | selector 与最新 target/current XML 不匹配 | 只按最新上下文修正，**不尝试同义 selector** |
| `draft_auto_canvas_mismatch` | 根画布与上游推荐画布不符 | 按推荐 `width/height` 修正并复查版式 |
| `source_range_clamped` | 素材区间被裁切（非阻塞观测） | 不是重放已成功表达式的理由；按需缩短 duration |
| `move postcondition failed: target start not changed` / `Partial draft persisted` | 时间移动未生效 | 只对明确失败节点做**一次**最小修正；start 已等价或原生拒绝移动时改 `duration`/锚点或停止报告 |
| `text_template.slot_overflow` | `<sub>` 数超过模板槽位容量 | 只保留前 N 个槽位；按 `metadata.text_template_slot_count` 裁剪 |
| `applied_with_sync_gap` | apply 成功但 sync 有缺口 | 先 `sync --current-only` 更新观察，保留 target，不用完整 sync 覆盖未完成修改 |
| `quarantined` | 草稿被隔离保护 | 不重放相同/同义 Selection，不走旧成功结果，按工具支持的安全路径恢复 |

【文档：`references/selection.md` L18-L27、L66-L68；`SKILL.md` L34；`extensions.md` L29-L30；`segment-text-sticker.md` L62；`prompts/editing-agent-fornax-sp.md` L180】

---

## 16. Selection Expression DSL 完整语法与约束

来源：`references/selection.md` 全文 + `prompts/editing-agent-fornax-sp.md` L180 + `SKILL.md` L41-L43。

### 16.1 语句形态

```
draft.select("<完整 selector>").mutation(...).mutation(...) ;
draft.selectAll("<完整 selector>").mutation(...) ;
draft.apply() ;
```

- 每条语句（除 `draft.apply()`）**必须**以且仅以一个选择入口开始：`draft.select(...)` 或 `draft.selectAll(...)`。
- 入口之后**只能链接 mutation**，不能再次 `select`/`selectAll`。
- 每条 `select`/`selectAll` 语句**必须至少含一个 mutation**；只有已存在 staged target 时才允许单独提交 `draft.apply();`。
- 每条语句必须以英文 `;` 结束；多语句之间也用英文 `;` 分隔；换行只是排版。
- `draft.apply()` 必须**最后一条**、**只出现一次**、参数 0；省略时只改 target 不落地。

### 16.2 Selector 支持集

```
tag  #id  >  A B(后代)  A, B(分组)
[attr=value] [attr*=value] [attr^=value] [attr$=value]
:first-of-type  :last-of-type  :nth-of-type(n)  :has(selector)
```

- `select` 契约 `exactly_one`（必须恰好命中 1 个）；`selectAll` 契约 `one_or_more`（至少 1 个）。
- 优先按稳定 XML `id` 定位；**不得**用运行时 UUID、素材标题、数组位置、素材顺序、预期时间来猜身份。

### 16.3 Mutation 方法表

| 方法 | 参数数 | 参数类型 |
| --- | --- | --- |
| `attr` | 2 | `attribute_name`, `dom_value` |
| `removeAttr` | 1 | `attribute_name` |
| `text` | 1 | `dom_value` |
| `appendXml` | 1 | `xml_fragment` |
| `prependXml` | 1 | `xml_fragment` |
| `beforeXml` | 1 | `xml_fragment` |
| `afterXml` | 1 | `xml_fragment` |
| `replaceWithXml` | 1 | `xml_fragment` |
| `replaceChildrenXml` | 1 | `xml_fragment` |
| `appendXmlFile` | 1 | `workspace_path` |
| `replaceWithXmlFile` | 1 | `workspace_path` |
| `replaceChildrenXmlFile` | 1 | `workspace_path` |
| `reorderChildrenById` | 1 | `id_list`（逗号分隔直接子节点 id） |
| `remove` | 0 | — |
| `empty` | 0 | — |

参数语义：
- `attribute_name`：xml 属性名
- `dom_value`：解码后的 DOM 字符串（实体按**字面字符**处理）
- `xml_fragment`：序列化 XML 片段（**保留字符要转义**）
- `workspace_path`：workspace 相对或绝对路径（不得逃逸 workspace）
- `resource_ref`：必须逐字来自本轮 `AnalyzeAsset`/`MaterialRecall`/当前草稿未修改的原引用

字符串字面量：双引号 / 单引号 / 反引号（无反引号插值）。

显式变更原则：未触达节点保持原样；**删除节点或属性必须显式 `remove()` / `removeAttr()`，不能靠省略表达删除**。

### 16.4 正确 / 错误样例

```
// 正确：两条语句，各自带 mutation，英文分号收尾
draft.select("#title > content > sub").attr("text", "新标题"); draft.selectAll("text").attr("letter_spacing", "60"); draft.apply();

// 错误：入口后又调 selectAll
draft.select("draft").selectAll("text").attr("letter_spacing", "60"); draft.apply();

// 错误：最后一条语句缺分号
draft.select("main").replaceChildrenXml("<video id=\"v1\"/>")

// 正确
draft.select("main").replaceChildrenXml("<video id=\"v1\"/>");

// 字幕识别（整草稿）
draft.select("draft").appendXml('<subtitle_recognize id="recognize_subtitles"/>'); draft.apply();

// 加一条 0ms 起、3000ms 的文字
draft.select("multi").appendXml('<text id="title"><time start="0" duration="3000"/><content><sub text="标题文案"/></content></text>'); draft.apply();

// 全部普通字幕改字号（不命中普通标题 text）
draft.selectAll("subtitle > content > sub").attr("size", "8");

// 按真实字幕 ID 改文案（保持时间与样式）
draft.select('subtitle[id="实际ID"] > content > sub').attr("text", "用户文字");

// 删除指定字幕
draft.select('subtitle[id="实际ID"]').remove();

// 只改暂存、稍后单独 apply
draft.select("multi").appendXml("<audio id=\"a1\" ref=\"music1\"><time start=\"0\" duration=\"5000\"/></audio>");
```

（`<text id="title">` 示例来自 `prompts/editing-agent-fornax-sp.md` L151 的官方写法。）

### 16.5 表达式限制

| 限制项 | 值 |
| --- | --- |
| `expression_bytes` | 1,048,576 |
| `selector_bytes` | 8,192 |
| `selector_groups` | 64 |
| `fragment_bytes` | 4,194,304 |
| `fragment_nodes` | 100,000 |
| `fragment_depth` | 256 |
| `has_predicates_per_selector` | 8 |
| `statements` | 1,000 |
| `mutations_per_statement` | 100 |

---

## 17. 完整示例

仓库内可直接用的样例（本文件同目录 `samples\`）：

| 文件 | 内容 | 校验 |
| --- | --- | --- |
| `samples\min-001-video-audio-text-subtitle.xml` | 1920×1080/30fps：1 主轨视频 + BGM（含淡入淡出）+ 1 文字 + 1 字幕 | 0 error |
| `samples\complex-002-pip-transition-mask.xml` | 1080×1920/30fps：2 段主轨（v1 尾挂 800ms 转场）+ 画中画图片（矩形蒙版 + 模糊画布 + alpha 0.9）+ BGM（淡入淡出 + 节拍）+ 标题（阴影）+ 字幕（重点词） | 0 error |
| `samples\frag-main-videos.xml` | `replaceChildrenXml` 用于 `main` 的多 `video` 片段 | 0 error（多根节点需宿主包裹或拆分） |
| `samples\frag-multi-overlay.xml` | `appendXml` 用于 `multi` 的 overlay 片段 | 同上 |
| `samples\selection-examples.txt` | 可直接粘贴的 Selection 语句集 | — |

校验脚本：`_tools\validate_xml.py`（静态检查结构/必填/互斥/单位/引用占位），运行：

```powershell
python "C:\AI Video Studio工程参考\jianying_rea\draft\_tools\validate_xml.py"
```

> 注意：`ref` 值（`video1`/`music1`/`font1`/`transition1`/`mask1`）是**占位名**，真实写入前必须逐字替换为本轮 `blueprint_ref`。样例只用来验证结构与字段口径。

---

## 18. 来源索引

| 编号 | 文件 | 大小 | 关键内容 |
| --- | --- | --- | --- |
| D1 | `...\jianying.hub.studio_lyra_xml_timeline_builder_v2\SKILL.md` | 18,785 B | 总纲：ref 白名单、画布硬要求、DraftEditing 自检、版本速查、文件路由 |
| D2 | `...\references\selection.md` | 11,173 B | Selector、Mutation 表、fragment/事务、时间联动、字段语义路由、限制值 |
| D3 | `...\references\timeline.md` | 10,008 B | `<draft>`/`<main>`/`<multi>`/`<time>`/`<speed_curve>`/`<compound>` |
| D4 | `...\references\transform.md` | 12,281 B | `<transform>` 全属性、互斥矩阵、`<deform>`、`<tracking>` |
| D5 | `...\references\segment-visual.md` | 23,762 B | video/image、`alpha/canvas/mask/matting/transition/fade/speed_curve/tracking`、brush |
| D6 | `...\references\segment-audio.md` | 5,103 B | `audio`/`sound`/`fade`/`beats`、源区间约束 |
| D7 | `...\references\segment-text-sticker.md` | 20,440 B | `text`/`subtitle`/`sticker`、`content/sub/keyword/template/speech`、字号预算 |
| D8 | `...\references\segment-effects.md` | 3,872 B | `filter`/`effect` 片段与 `slider_params` |
| D9 | `...\references\segment-packages.md` | 11,265 B | `material_package`/`template_package`/`slot`/`style`、`matting`/`brush` |
| D10 | `...\references\extensions.md` | 14,790 B | `subtitle_recognize`/`lyric_recognize` 全属性 |
| D11 | `...\references\no-support.md` | 1,404 B | 不支持能力清单 |
| D12 | `...\skill-creator\references\reverse\draft.md` | 26 KB | 草稿反解输入边界（明确"只有 draft_info.json 的外部剪映草稿不在该模块范围内"） |
| D13 | `...\skill-creator\references\editing\*.md` | 0.5–5.6 KB/篇 | 同族精简版，与 D1-D11 结论一致（提取了能力上限/单位/取值范围） |
| D14 | `...\prompts\editing-agent-fornax-sp.md` | 28.9 KB | 编辑代理约束：base 规则查询、Selection 规范、常用写法 |
| J1 | `...\Projects\com.lveditor.draft\视频切片\draft_info.json` | 4,064,348 B | 明文全量草稿：433 视频段 + 615 文字段 |

**不可用证据**：`11月21日`、`11月23日`、`1.飘柔直接宣告倒闭_八卦线` 的 `draft_*.json` 均为加密二进制（`Cache\AiShorts\drafts\*` 同），已排除。