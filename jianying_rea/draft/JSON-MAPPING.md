# 剪映 11.6 草稿 JSON ↔ XMLDraft 字段映射表

> 目标：把 `draft_info.json`（剪映真实草稿）与 `xmldraft/v1`（XML 协议）逐字段对上，供 AI 视频工作站双向转换。
> 生成日期：2026-11-23 ｜ 版本：JianyingPro 11.6.0.14552
> 证据文件：`C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\视频切片\draft_info.json`（4,064,348 B，**明文**）

## 0. 证据口径（先说清哪些是实测）

| 标记 | 含义 |
| --- | --- |
| **实测** | 在本机明文草稿里直接读到该字段与该取值 |
| **表名实测 / 字段推断** | 素材表名（`materials.audios` 等）在明文草稿中真实存在，但本机草稿里该表为空，表内字段名未直接观察 |
| **推断** | 由文档语义 + 结构对称性推导 |

明暗对照（本机实测）：

| 项目 | `draft_info.json` | `draft_content.json` |
| --- | --- | --- |
| `视频切片` | **明文 JSON，4.06 MB** ✅ | 加密，2.40 MB（`AbcabdtD…` 开头） |
| `1.飘柔直接宣告倒闭_八卦线` | 加密，341 KB | 加密，130 KB |
| `11月21日` | 无此文件 | 加密，1,136 B |
| `11月23日` | 无此文件 | 加密，16,928 B |
| `Cache\AiShorts\drafts\*\draft_content.json` | — | 全部加密（120–250 KB） |

→ **全机唯一明文全量草稿就是 `视频切片\draft_info.json`，它只有 video + text 两类轨道。** 音频/转场/蒙版/贴纸/滤镜特效的**表内字段**因此无实测样本，本文严格标注。

`draft_info.json` 与 `draft_content.json` 是同一份草稿的两种落盘形式（明文 / 加密），`template-2.tmp` 是同一份的上次保存副本（本机三者字节一致对应的明文/密文对）。

---

## 1. 顶层结构 ↔ `<draft>`

### 1.1 顶层键（实测，29 个）

```
id, name, path, source, version, new_version, canvas_config, fps, duration,
color_space, tracks, materials, config, platform, last_modified_platform,
keyframes, keyframe_graph_list, cover, create_time, update_time, extra_info,
free_render_index_mode_on, render_index_track_mode_on, group_container,
mutable_config, relationships, retouch_cover, static_cover_image_path, time_marks
```

### 1.2 映射表

| XML（`<draft>` 属性） | draft_info.json | 单位 | 证据 |
| --- | --- | --- | --- |
| `width` | `canvas_config.width` | 像素 | **实测** `1920` |
| `height` | `canvas_config.height` | 像素 | **实测** `1080` |
| `ratio` | `canvas_config.ratio` | 字符串 | **实测** `"original"`（不是 `"16:9"`，说明它只是声明值） |
| `fps` | `fps` | 帧/秒 | **实测** `30` |
| `background_color` | `canvas_config` 无此键；【推断】落在 `materials.canvases` 或渲染默认色 | — | **推断** |
| `version="1"` | ❌ 无对应（见下） | — | 实测 |
| `loudness_normalize` | ❌ 无同名键；【推断】对应 `materials.loudnesses` 表（本机 0 条） | — | 表名实测/字段推断 |
| —（不写） | `duration` | **微秒** | **实测** `894633323`，等于主轨累计 |
| — | `version`=360000 / `new_version`="110.0.0" | — | **实测**，是 draft JSON schema 版本，与 XML `version="1"` 无关 |
| — | `color_space`=0 | — | **实测** |

**关键结论：XML 不写草稿总时长。** `duration` 由主轨自动累计，实测 `894,633,323 µs` = 433 段 `target_timerange.duration` 之和（差异 0）。生成 XML 时给对每段 `duration` 即可。

### 1.3 `config` 与 `keyframes`（草稿级状态，XML 不直接对应）

【实测】`config`（24 键）：
```json
{"adjust_max_index":1,"attachment_info":[],"combination_max_index":1,"export_range":null,
 "extract_audio_last_index":1,"lyrics_recognition_id":"","lyrics_sync":true,"lyrics_taskinfo":[],
 "maintrack_adsorb":false,"material_save_mode":0,"multi_language_current":"none",
 "multi_language_list":[],"multi_language_main":"none","multi_language_mode":"none",
 "original_sound_last_index":1,"record_audio_last_index":1,"sticker_max_index":1,
 "subtitle_keywords_config":null,"subtitle_recognition_id":"","subtitle_sync":true,
 "subtitle_taskinfo":[],"system_font_list":[],"video_mute":false,"zoom_info_params":null}
```
- `subtitle_recognition_id` / `subtitle_taskinfo` / `subtitle_sync` / `subtitle_keywords_config` ←→ XML 的 `<subtitle_recognize>`（识别声明落成真实字幕后仍保留这些状态键）。**推断**：`subtitle_keywords_config` 对应 `keywords=true` 的划重点配置。
- `lyrics_recognition_id` / `lyrics_taskinfo` / `lyrics_sync` ←→ `<lyric_recognize>`。
- `sticker_max_index` / `adjust_max_index` / `combination_max_index` 等是各类物料的**自增序号**；新增节点时与之相关但 XML 侧不写。【推断】

【实测】`keyframes`（8 键，全空）：`{"adjusts":[],"audios":[],"effects":[],"filters":[],"handwrites":[],"stickers":[],"texts":[],"videos":[]}`
→ 与 XML 的 `no-support`（关键帧不支持）一致：这套结构由引擎写，协议不给关键帧入口。

---

## 2. `tracks[]` ↔ `<main>` / `<multi>`

### 2.1 实测轨道结构

```json
// tracks[0]  ← 主轨
{"id":"e3d3aeba8b174c00ba752b4b7a5ec165","type":"video","name":"","is_default_name":true,
 "attribute":0,"flag":0,"segments":[ ... 433 段 ... ]}
// tracks[1]  ← 文字/字幕轨
{"id":"5876339C-08E3-4D88-A9CF-D9868596912A","type":"text","name":"","is_default_name":true,
 "attribute":0,"flag":0,"segments":[ ... 615 段 ... ]}
```

轨道键固定 7 个：`id, type, name, is_default_name, attribute, flag, segments`（实测）。

### 2.2 映射

| XML | draft_info.json | 证据 |
| --- | --- | --- |
| `<main>` | `tracks[]` 中 `type="video"` 且 `attribute=0`、`render_index=0` 的那一条（主轨只有一条） | **推断**（实测该轨 433 段全部 `render_index=0`、`track_render_index=0`，且总时长 = `draft.duration`） |
| `<multi>` | 其余所有轨道（`attribute` 区分：0=正常轨；文字轨实测 `attribute=0` 但 `render_index=14000`） | **推断** |
| main 的**文档顺序** | `tracks[].segments[]` 的数组顺序 | **实测**（顺序即时间顺序，首尾相接） |
| multi 的片段位置 | 由每段 `target_timerange.start` 决定，与数组顺序无关 | **推断**（文档：multi 用 `start` 定位） |
| `z_order`（video/image） | `render_index`（同层越大越靠前） | **推断**；实测主轨 0、文字 14000 |
| 轨道显示名 `name` | `tracks[].name`（空串 + `is_default_name=true`） | **实测** |

轨道 `type` 取值【实测】：`"video"`、`"text"`。其余取值（`"audio"`、`"sticker"`、`"effect"`、`"filter"`、`"image"`…）本机无样本 → **推断**（与 XML 的 multi 子标签族一一对应）。

---

## 3. `segments[]` ↔ Segment 节点

### 3.1 视频段完整字段（实测 25 键）

```json
{"id":"1bb4c4ac983148428081466b1319d50d",
 "material_id":"b9c2cf496c9243fba777b41726d85415",
 "extra_material_refs":["583eb42fc8624a779e2a89900990f9eb"],
 "source_timerange":{"start":1083933333,"duration":1733333},
 "target_timerange":{"start":0,"duration":1733333},
 "speed":1,"volume":1,"last_nonzero_volume":1,"visible":true,"reverse":false,
 "is_tone_modify":false,"render_index":0,"track_render_index":0,"track_attribute":0,
 "common_keyframes":[],"keyframe_refs":[],
 "enable_adjust":true,"enable_color_curves":true,"enable_color_wheels":true,"enable_lut":true,
 "enable_color_correct_adjust":false,"enable_color_match_adjust":false,"enable_smart_color_adjust":false,
 "clip":{"alpha":1,"flip":{"horizontal":false,"vertical":false},"rotation":0,
         "scale":{"x":1,"y":1},"transform":{"x":0,"y":0}},
 "uniform_scale":{"on":true,"value":1}}
```

### 3.2 文字/字幕段完整字段（实测 35 键，与视频段的差异已标）

```
id, material_id, extra_material_refs, source_timerange(常为 null), target_timerange,
render_timerange, speed, volume, last_nonzero_volume, visible, reverse, is_tone_modify,
hdr_settings, clip, uniform_scale, render_index, track_render_index, track_attribute,
common_keyframes, keyframe_refs, source("segmentsourcenormal"), template_scene("default"),
state(0), is_loop(false), is_placeholder(false),
responsive_layout{enable,horizontal_pos_layout,size_layout,target_follow,vertical_pos_layout},
enable_adjust(false), enable_lut(false), enable_color_curves, enable_color_wheels,
enable_hsl_curves, enable_video_mask, enable_color_correct_adjust,
enable_color_match_adjust, enable_smart_color_adjust
```

文字段比视频段多出：`render_timerange`、`hdr_settings`、`source`、`template_scene`、`state`、`is_loop`、`is_placeholder`、`responsive_layout`、`enable_hsl_curves`、`enable_video_mask`。

### 3.3 Segment 字段 ↔ XML 属性总映射

| XML | Segment 字段 | 换算 | 证据 |
| --- | --- | --- | --- |
| `<video id>` / `<text id>` … | `segments[].id` | 直接 | **实测**（UUID 形态；视频段是小写 32 位 hex，文字段是带连字符 UUID） |
| `ref` | `segments[].material_id` → 到 `materials.<表>[]` 里找 `id == material_id` 的那条 | 直接 | **实测**（`material_id` 命中 `materials.videos[0].id`；文字段命中 `materials.texts[].id`） |
| `extra_material_refs`（XML 无直接对应） | `segments[].extra_material_refs[]` 指向附属材质：变速、动画、淡入淡出、转场、画布、蒙版等 | 直接 | **实测**：433 个视频段首元素全部命中 `materials.speeds[].id`；615 个文字段首元素全部命中 `materials.material_animations[].id` |
| `<time start>` | `target_timerange.start` | **ms × 1000 = µs** | **实测** `0` |
| `<time duration>` | `target_timerange.duration` | ms × 1000 | **实测** `1733333 µs` = 1733.333 ms |
| `<time material_start>` | `source_timerange.start` | ms × 1000 | **实测** `1083933333 µs`（= 1083.933 s 入点） |
| `material_start + duration*speed` 上限 | `materials.videos[].duration` | — | **实测**：源末点 1,666,000,000 ≤ 素材 1,911,240,000 ✅ |
| `<time speed>` | `segments[].speed` **与** `materials.speeds[].speed` | 同值 | **实测** 两处都 `1` |
| `volume`（0–1000） | `segments[].volume`（0–1 浮点） | **XML/100 = JSON**（100↔1.0） | **推断**（实测 `volume:1` 且在 UI 中为"原音量"；`last_nonzero_volume` 同步） |
| `<alpha value>` | `clip.alpha` | 直接（0–1） | **实测** `clip.alpha:1` |
| `<transform x/y>` | `clip.transform.x` / `.y` | 直接（0=中心，y 正=上） | **实测**：视频 `{x:0,y:0}`；文字 `{x:0,y:-0.8}`（靠下） |
| `<transform scale>` | `clip.scale.{x,y}` **与** `uniform_scale.{on,value}` | 直接 | **实测** 均 1；【推断】等比时 `uniform_scale.on=true` 且 `value` 与 `scale.x` 同步 |
| `<transform rotation>` | `clip.rotation` | 直接（度，逆时针为负） | **实测** `0` |
| `<transform` 的 `flip` 能力 | `clip.flip.{horizontal,vertical}` | 布尔 | **实测** 字段存在（XML schema 未单列 flip 属性 → 见 §8 缺口） |
| `<transform fit>` | 【推断】`materials.videos[].crop_ratio` + `crop_scale` | — | **推断** |
| `<transform crop>` | 【推断】`materials.videos[].crop`（4 角归一化坐标）+ `crop_ratio`（实测 `"free"`） | — | 字段**实测**存在，XML 对应**推断** |
| `<transition>` | 【推断】`materials.transitions[]` + 挂在**左段** `extra_material_refs` 里 | — | 表名实测（本机 0 条） |
| `<mask>` | 【推断】`materials.common_mask[]` + 挂在宿主段 `extra_material_refs` | — | 表名实测（本机 0 条） |
| `<canvas type|blur>` | 【推断】`materials.canvases[]` + `extra_material_refs` | — | 表名实测（本机 0 条） |
| `<fade in|out>` | 【推断】`materials.audio_fades[]`（音乐/原声）+ 视频原声 `audio_fade` | — | 表名实测 + `materials.videos[0].audio_fade:null` 实测 |

### 3.4 实测取值分布（可直接当生成基线）

【实测：`视频切片`】

| 字段 | 分布 | 含义 |
| --- | --- | --- |
| 视频段 `volume` | 433/433 = `1` | 原音量 |
| 视频段 `speed` | 433/433 = `1` | 原速 |
| `render_index` | 视频 433/433 = `0`；文字 615/615 = `14000` | 主轨 0，文字层 14000 |
| `track_render_index` | 视频 `0`；文字 `1` | 轨道层级 |
| `visible` | 全 `true` | |
| `reverse` | 全 `false` | |
| 文字段 `clip` | 615/615 = `{"alpha":1,"flip":{...},"rotation":0,"scale":{"x":1,"y":1},"transform":{"x":0,"y":-0.8}}` | **字幕统一贴底 y=-0.8**，这是剪映字幕的典型排版值 |
| 文字段 `state`/`source`/`template_scene` | 全 `0`/`"segmentsourcenormal"`/`"default"` | 普通非模板文字 |

### 3.5 帧对齐（重要工程细节）

【实测】`fps=30` → 单帧 33,333.33 µs；实测所有 `duration` 都是整数帧：

| µs | 帧数 |
| --- | --- |
| 166,667 | 5 |
| 233,333 | 7 |
| 600,000 | 18 |
| 1,733,333 | 52 |
| 2,700,000 | 81 |

→ 生成 XML（ms）时按帧取整（`ms = round(frames * 1000/30)`）可避免几百段后累积漂移；实测 433 段拼接误差为 0。

---

## 4. `materials` 45 张表 ↔ XML 资源

### 4.1 实测表清单（含本机条目数）

```
ai_translates 0      audio_balances 0      audio_effects 0     audio_fades 0
audio_track_indexes 0 audios 0              beats 0             canvases 0
chromas 0            color_curves 0        common_mask 0       digital_humans 0
drafts 0             effects 0             flowers 0           green_screens 0
handwrites 0         hsl 0                 images 0            log_color_wheels 0
loudnesses 0         manual_deformations 0 material_animations 615  material_colors 0
multi_language_refs 0 placeholders 0       plugin_effects 0    primary_color_wheels 0
realtime_denoises 0  shapes 0              smart_crops 0       smart_relights 0
sound_channel_mappings 0  speeds 433       stickers 0          tail_leaders 0
text_templates 0     texts 615             time_marks 0        transitions 0
video_effects 0      video_trackings 0     videos 1            vocal_beautifys 0
vocal_separations 0
```

### 4.2 表 ↔ XML 节点

| XML 节点 | materials 表 | 证据 |
| --- | --- | --- |
| `<video>` | `videos` | **实测**（1 条，被 433 段共用） |
| `<image>` | `images` | 表名实测，字段推断 |
| `<audio>` | `audios` | 表名实测，字段推断 |
| `<sound>` | 【推断】`audios`（按 `type` 区分）或独立 `sound` 表 —— 本机无 `sounds` 表 | 推断（表清单里没有 `sounds`，最可能是并入 `audios`） |
| `<text>` | `texts` | **实测**（615 条） |
| `<subtitle>` | `texts`（同一张表；靠 `words/current_words` 与 `config.subtitle_*` 区分） | **实测**：轨道 `type="text"`、材质 `type="text"`、`config.subtitle_sync=true`；`words` 结构存在但本机为空（未跑识别） |
| 文字模板 | `text_templates` | 表名实测，字段推断 |
| `<sticker>` | `stickers` | 表名实测，字段推断 |
| `<animation>` | `material_animations` | **实测**：615 条 `{"type":"sticker_animation","animations":[],"multi_language_current":"none"}`，被 615 个文字段的 `extra_material_refs[0]` 全部引用 |
| `<time speed>` / `<speed_curve>` | `speeds` | **实测**：`{"id","type":"speed","speed":1,"mode":0,"curve_speed":null}`；`mode=0` 恒速、`curve_speed` 非空即曲线变速 |
| `<fade in|out>` | `audio_fades`（声音）；视频原声用 `videos[].audio_fade` | 表名实测 + 字段实测（`audio_fade:null`） |
| `<transition>` | `transitions` | 表名实测 |
| `<mask>` | `common_mask` | 表名实测（本机没有 `masks` 表） |
| `<canvas type|blur>` | `canvases` | 表名实测 |
| `<beats>` | `beats` | 表名实测 |
| `<filter>` / `<effect>`（片段与局部） | `video_effects` / `effects` / `plugin_effects` | 表名实测；**本机无 `filters` 表**，说明滤镜材质很可能与特效共用 `video_effects`（按 `type` 区分）→ **推断** |
| `<matting>` 描边 | `flowers`？/ `shapes`？ | **推断不足**，无样本，按 "未验证" 处理 |
| `<tracking>` | `video_trackings` | 表名实测，字段推断 |
| 美颜/美体 | `smart_crops`? / `manual_deformations`? / `green_screens`（绿幕抠像）? | **推断不足** |
| 调色 | `color_curves`、`hsl`、`primary_color_wheels`、`log_color_wheels`、`material_colors`、`chromas`、`smart_relights` | 表名实测；XML 协议无对应节点 |
| 人声分离/美化 | `vocal_separations`、`vocal_beautifys` | 表名实测；XML 明确 no-support |
| 音频响度/均衡 | `loudnesses`、`audio_balances`、`audio_effects`、`sound_channel_mappings` | 表名实测；对应 `loudness_normalize`（推断） |
| 复合片段 | `drafts` | 表名实测；对应 XML `<compounds>`（推断） |
| 占位素材 | `placeholders` | 表名实测；对应 `<template_package>` 槽位原素材（推断） |

### 4.3 引用链（必须按这个方向走）

```
XML <video id ref="video1">
        │
        ├─ ref ──────────► materials.videos[].id  (素材本体: path/duration/width/height/crop)
        │
        └─ 无 XML 对应 ──► segments[].material_id ──► materials.videos[].id
                           segments[].extra_material_refs[0] ──► materials.speeds[].id
                           segments[].extra_material_refs[1] ──► materials.material_animations[].id
```

即：**XML 的 `ref` 对应的是 `material_id` 指向的素材条目，不是 segment 的 `id`**。segment 的 `id` 对应 XML 的 `id`（用于 `align_start_to`、`target_seg_id`、`tracking`）。

---

## 5. 文字/字幕：深一层映射（实测）

### 5.1 材质本体（`materials.texts[]`，32 键全量相同）

```json
{"id":"3C7B42F7-7A91-47C4-8864-6E17E096F07E","type":"text",
 "content":"{\"styles\":[{\"fill\":{\"alpha\":1,\"content\":{\"render_type\":\"solid\",\"solid\":{\"alpha\":1,\"color\":[1,1,1]}}},\"font\":{\"id\":\"\",\"path\":\"...\\Resources\\Font\\SystemFont\\zh-hans.ttf\"},\"range\":[0,12],\"size\":5}],\"text\":\"你他妈哪学的这东西啊你？\"}",
 "alignment":1,"typesetting":0,"letter_spacing":0,"line_spacing":0.02,"line_feed":1,
 "line_max_width":0.82,"force_apply_line_max_width":true,"check_flag":7,"global_alpha":1,
 "font_size":5,"font_path":"...zh-hans.ttf","font_title":"none","text_color":"#FFFFFF",
 "text_alpha":1,"text_size":30,"layer_weight":1,"initial_scale":1,"inner_padding":-1,
 "fixed_width":-1,"fixed_height":-1,"background_alpha":1,"background_height":0.14,
 "background_width":0.14,"border_alpha":1,"border_width":0.08,
 "multi_language_current":"none","combo_info":{"text_templates":[]},
 "words":{"end_time":[],"start_time":[],"text":[]},
 "current_words":{"end_time":[],"start_time":[],"text":[]}}
```

### 5.2 `content` 这层 JSON（嵌套字符串，不是对象）

```json
{"styles":[{"fill":{"alpha":1,"content":{"render_type":"solid","solid":{"alpha":1,"color":[1,1,1]}}},
            "font":{"id":"","path":"…zh-hans.ttf"},
            "range":[0,12],
            "size":5}],
 "text":"你他妈哪学的这东西啊你？"}
```
- `styles[].range` = `[start,end)` 字符索引 ←→ XML `<sub range_start range_end>`
- `styles[].size` ←→ XML `<sub size>`（实测 `5`）
- `styles[].fill.content.solid.color` = `[r,g,b]` 0–1 浮点 ←→ XML `<sub color="#RRGGBB">`（**格式不同：XML 是 hex，JSON 是 0–1 三分量**）
- `styles[].font.path` ←→ XML `font_ref`（**JSON 存的是字体文件绝对路径，XML 只认资源 ref**）
- 顶层 `text` ←→ XML `<sub text>`

### 5.3 属性对照

| XML | `materials.texts[]` | 换算 | 证据 |
| --- | --- | --- | --- |
| `<sub text>` | `content.text`（JSON 内嵌字符串） | 解析/序列化 | **实测** |
| `<sub size>` | `content.styles[].size` **及各段同值** 的 `font_size` | 同值 | **实测** 双处都是 `5` |
| `<sub color>` | `content.styles[].fill.content.solid.color` + `text_color` | `#RRGGBB` ↔ `[r,g,b]`(0–1) | **实测** `text_color:"#FFFFFF"`、`color:[1,1,1]` |
| `<sub text_alpha>` | `text_alpha` / `global_alpha` | 直接 0–1 | **实测** 均 `1` |
| `<text/subtitle letter_spacing>` | `letter_spacing` | **口径不同**：XML 写"滑杆值"（如 10），JSON 实测 `0` | **实测字段**，换算**推断**（无法从单点确定缩放） |
| `<text/subtitle line_spacing>` | `line_spacing` | **口径不同**：JSON 实测 `0.02`（比值形态），XML 示例 `10` | **实测字段**，换算**推断**（大概率 JSON = XML/500 或类似比值换算，需多组样本标定） |
| `<text_alignment>` | `alignment`（整数） | 【推断】`0=left / 1=center / 2=right` | 字段**实测** `1`（字幕居中），枚举**推断** |
| `<text_typesetting>` | `typesetting`（整数） | 【推断】`0=horizontal / 1=vertical` | 字段**实测** `0`，枚举**推断** |
| `<transform max_width>` | `line_max_width`(0.82) + `force_apply_line_max_width`(true) | 【推断】`max_width="82%"` ↔ 0.82 | 字段**实测**，语义**推断**（数值形态高度吻合） |
| `<text_typesetting=vertical>` | `line_feed`(1) | 【推断】 | 字段实测 |
| 无对应 | `fixed_width`/`fixed_height` = -1 | -1 = 未固定 | **实测** |
| 无对应 | `check_flag`(7)、`layer_weight`(1)、`initial_scale`(1)、`inner_padding`(-1)、`font_title`("none")、`multi_language_current`("none")、`combo_info` | 引擎内部状态 | **实测** |
| `<keyword>` / 划重点 | `words`/`current_words` 与 `config.subtitle_keywords_config` | 【推断】 | 字段实测（空数组） |
| `<template ref>` | `combo_info.text_templates[]` / `materials.text_templates[]` | 【推断】 | 表名实测（0 条） |

### 5.4 ⚠️ 字号真实值 vs 文档预算（必须知道）

- 【实测】615 条 1080p **横屏**字幕：`font_size=5`、`styles[].size=5`、`text_size=30`。
- 【文档：`segment-text-sticker.md` L65-L67】预算：横屏字幕 9–12、标题 14–16。
- 结论：**文档给的是"排版偏好/设计预算"，剪映自己写入的 `sub.size` 是 5**。外部生成时若要贴近剪映观感，按 **5–6（1080p 横屏字幕）** 起步；若要"醒目大字"再按文档预算往上走。这两个口径不要混用。

---

## 6. 音频相关映射（表名实测 / 字段推断）

本机无音频样本，以下为协议侧确定的语义 + 表位置，字段名标推断：

| XML | 预期 JSON 位置 | 换算 | 置信 |
| --- | --- | --- | --- |
| `<audio ref>` / `<sound ref>` | `segments[].material_id` → `materials.audios[].id` | 直接 | 表名实测 |
| `<audio volume>` / `<sound volume>` | `segments[].volume` | **XML/100 → 0–1 浮点** | 推断（由视频段 `1`↔100 类推） |
| `<fade in/out>` | `materials.audio_fades[]` + `extra_material_refs`；视频原声用 `materials.videos[].audio_fade` | ms × 1000 | 表名实测 |
| `<beats mode level>` | `materials.beats[]` | `mode` 固定 1；`level` 0–4 | 表名实测 |
| `<time speed>`（音频变速） | `materials.speeds[]`（`mode=0` 恒速；`curve_speed` 曲线） | 直接 | 实测结构 |
| 音量均衡 | `materials.loudnesses` | — | 表名实测 |
| 人声分离/美化 | `materials.vocal_separations` / `vocal_beautifys` | — | 表名实测；**XML no-support** |

源区间规则（与 JSON 侧一致）：`source_timerange.start + source_timerange.duration ≤ materials.audios[].duration`。

---

## 7. 视效节点映射（表名实测 / 字段推断）

| XML | 预期 JSON 位置 | 关键换算 | 置信 |
| --- | --- | --- | --- |
| `<transition ref duration>` | `materials.transitions[]`（`id/type/name/duration/effect_id/resource_id` 一类字段）+ 挂在**左段** `extra_material_refs` | duration：ms × 1000 → µs | 表名实测；字段/挂载点推断 |
| `<mask ref shape width height center_x center_y feather rotation invert round_corner>` | `materials.common_mask[]`（`config` 里放几何）+ 宿主段 `extra_material_refs` | 归一化值直接；`center_y` 正上 ↔ JSON 常见 `center_y` 正上 | 表名实测；字段推断 |
| `<canvas type="blur" blur="0.375">` | `materials.canvases[]` + `extra_material_refs` | 0–1 直接 | 表名实测 |
| `<filter ref intensity>` | `materials.video_effects[]`（按 `type` 区分滤镜/特效） | intensity 0–100 ↔ JSON 常见 `value`/`intensity` | 推断（本机无 `filters` 表） |
| `<effect ref apply_type><slider_params 动态键/></effect>` | `materials.video_effects[]` 或 `effects[]`；`apply_type` 决定影响范围 | slider_params 的 key 直接落到资源参数键 | 推断 |
| `<speed_curve ref|point>` | `materials.speeds[].curve_speed`（`mode≠0`） | `point.x` 0–1、`y` 倍率 | 结构实测（`curve_speed:null` 字段存在） |
| `<tracking>` | `materials.video_trackings[]` + 段上键 | — | 表名实测 |
| `<deform type="corner_pin">` | `materials.manual_deformations[]` | — | 推断 |
| `<matting>` | `materials.green_screens[]`（普通抠像）或 `smart_crops` | — | 推断不足 |
| `<alpha value>` | `clip.alpha` | 直接 | **实测** |
| `<mix_mode>` | 【推断】`materials.effects[]`/`chromas` 类混合材质 + `extra_material_refs` | — | 推断 |

---

## 8. 已知缺口 / 待标定项（别猜，先补样本）

1. **没有明文音频/贴纸/转场/蒙版的草稿**：本机唯一明文草稿只有 video+text 两类轨。要闭环这些字段，需要一份含音频/画中画/转场/蒙版/贴纸的草稿被解密（`jianying_rea\crypto` 那条线）或由剪映 UI 现做一份后用 `draft_info.json` 明文导出。
2. `letter_spacing` / `line_spacing` 的 XML↔JSON 缩放：JSON 实测 `line_spacing:0.02` 而 XML 示例是 `10`，单点无法定标。
3. `filter`/`effect` 到底落哪张表（`video_effects` vs `effects` vs `plugin_effects`）：需要含滤镜的实际草稿。
4. `clip.flip.{horizontal,vertical}`：JSON 有，XML schema 未单列属性 → 建议外部程序不要通过 XML 表达镜像，避免协议不认。
5. `subtitle` 与 `text` 在 JSON 同表：区分依据实测只有 `config.subtitle_*` 与 `words` 结构，若外部直写 JSON 需自建标记，否则剪映会当作普通文字。
6. `background_color`、`loudness_normalize` 的 JSON 落点未定。
7. 文字 `text_size`(30) 与 `font_size`(5) 的双口径：外部生成时改字号必须两处一致（实测两处同值），否则渲染与 UI 显示不一致。
8. `source_timerange` 在文字段为 `null`：文字不受源区间约束，XML 也不要给文字写 `material_start`/`speed`。

---

## 9. 双向转换流程

### 9.1 XML → draft JSON（外部生成草稿）

```
[素材] AnalyzeAsset → blueprint_ref  ─┐
[资源] MaterialRecall → blueprint_ref ─┴→ 生成 XML（遵循 XML-SCHEMA.md）
        ↓ DraftEditing(selection_expression) 校验+apply
   target_draft.xml → lyra/Blueprint → draft_info.json（+ 加密的 draft_content.json）
```

落地规则（来自规范）：
1. 时间：ms → µs（×1000）
2. 主轨：按顺序写 `target_timerange.start` 累加，`source_timerange` 由 `material_start` 与 `duration*speed` 推出
3. 副轨：`target_timerange.start` 用 XML 的 `start`
4. 每段必须挂：`extra_material_refs` 至少有 `speeds` 条目（视频/音频）；文字段挂 `material_animations`
5. `draft.duration` = Σ 主轨 duration
6. 字号两处同值（`font_size` 与 `content.styles[].size`）

### 9.2 draft JSON → XML（反解分析）

```
tracks[] ─ 第一轨 video/attribute=0 ─→ <main>
           其余轨 ────────────────────→ <multi>
segments[]:
  id                     → Segment @id
  material_id            → Segment @ref（映射到资源 blueprint_ref，不是原始 UUID）
  target_timerange       → <time start duration>（µs/1000）
  source_timerange.start → <time material_start>
  speed                  → <time speed>
  volume*100             → @volume
  clip.alpha             → <alpha value>
  clip.transform         → <transform layout="absolute" x y>
  clip.rotation          → <transform rotation>
  clip.scale             → <transform scale>（注意与 fit 互斥）
```

> 反解时务必注意：`ref` 是 **workspace 内部 blueprint_ref**，`material_id` 是草稿里的 UUID，两者不能互填。外部工具若只拿到 JSON，必须先走一遍资源绑定（AnalyzeAsset/MaterialRecall）换出 ref，才能写 XML。

---

## 10. 一页速查

| 概念 | XML | JSON | 单位 |
| --- | --- | --- | --- |
| 画布 | `draft@width/height` | `canvas_config.width/height` | px |
| 帧率 | `draft@fps` | `fps` | fps |
| 总时长 | 不写 | `duration` | µs |
| 主轨 | `<main><video/>` | `tracks[type=video].segments[]` | — |
| 副轨 | `<multi><audio/>…` | 其他 `tracks[].segments[]` | — |
| 起点 | `time@start` | `target_timerange.start` | ms ↔ µs |
| 时长 | `time@duration` | `target_timerange.duration` | ms ↔ µs |
| 素材入点 | `time@material_start` | `source_timerange.start` | ms ↔ µs |
| 倍速 | `time@speed` | `segment.speed` + `materials.speeds[].speed` | × |
| 音量 | `@volume` | `segment.volume` | 0–1000 ↔ 0–1 |
| 不透明度 | `alpha@value` | `clip.alpha` | 0–1 |
| 位置 | `transform@x/y` | `clip.transform.x/y` | 归一化 |
| 缩放 | `transform@scale` | `clip.scale.x/y` | × |
| 旋转 | `transform@rotation` | `clip.rotation` | 度 |
| 文案 | `content>sub@text` | `materials.texts[].content`（JSON 字符串里的 `text`） | — |
| 字号 | `sub@size` | `font_size` + `content.styles[].size` | 剪映字号 |
| 字色 | `sub@color` | `text_color` + `styles[].fill...color` | hex ↔ 0–1 RGB |
| 层级 | `@z_order` | `render_index` | 整数 |
| 转场 | `<transition>` | `materials.transitions[]` | ms ↔ µs |
| 蒙版 | `<mask>` | `materials.common_mask[]` | 归一化 |
| 节拍 | `<beats>` | `materials.beats[]` | level 0–4 |