# 剪映剪辑界面全量逆向映射（每个按钮 → 引擎 API / 落盘字段 / 存储位置）

> 目标：JianyingPro 11.6.0.14552，采样 2026-11-24 15:4x（软件正在运行，工程 `批量剪辑视频`、`11月24日`）
> 证据来源分四类：
> - **引擎命令面**：`lyra-cli draft <domain> <sub> --help` 全量抓取（`kernel\_scratch\lyra-help\`，22 个子域）
> - **内核符号**：`videoeditor.dll` 导出表 32,996 条 MSVC 修饰名
> - **落盘字段**：`draft_info.json` 的 29 个顶层键 + 45 张 materials 表（实测值）
> - **UI 存储**：`User Data\Config\` 下 ini 键名全量 dump（`kernel\_scratch\settings-keys.txt`）
> 分档：【实测】【符号】【文档】【推断】

---

## 0. 先说三个真相（决定后面每一项怎么看）

**真相一：界面上的功能分三类，逆向手段完全不同**

| 类别 | 占多少 | 怎么实现的 | 逆向能到什么程度 |
|---|---|---|---|
| ① 引擎能力 | 大多数编辑动作 | `lyra-cli` 命令 → `videoeditor.dll` 内核 → 改草稿 | 能到**命令参数级**（精确）|
| ② 草稿字段 | 参数、开关、标记 | 直接对应 JSON 里的某个键 | 能到**字段路径级**（精确）|
| ③ UI 纯状态 | 鼠标态、缩放、面板布局 | Qt/QML 内存态，或 `Config\*.ini` | 能到**存储位置级**，算法在未导出层 |

**真相二：`draft_info.json` 的 29 个顶层键就是这个界面的"状态快照"**

```
canvas_config  color_space  config  cover  create_time  duration  extra_info  fps
free_render_index_mode_on  group_container  id  keyframe_graph_list  keyframes
last_modified_platform  materials  mutable_config  name  new_version  path  platform
relationships  render_index_track_mode_on  retouch_cover  source  static_cover_image_path
time_marks  tracks  update_time  version
```

**真相三：轨道 UI 是 QML 自绘**。`globalSetting` 里有这两个开关（实测）：

```
enableQtTrackQmlCallBack=…
enableQtTrackAnimatedImage=…
```

→ 轨道条/波形/关键帧的绘制走 QML（Qt Quick 场景图），不是 C++ 直接画。这也解释了为什么上一轮看到的 354 个 `.qml` 全是 Qt 运行时库——剪映自己的 QML 编译进资源，只有控件库以文件形式落地。

---

## 1. 时间线工具栏 / 编辑动作

| 界面项 | 引擎实现（`lyra-cli`）| 落盘字段 / 存储 | 档位 |
|---|---|---|---|
| **新建项目** | `draft project create --ref local://<名>` | 新目录 + `Timelines\<id>\draft_content.json` + `root_meta_info.json` 登记 | 实测 |
| **草稿列表/切换** | `draft project list` / `focus` | `root_meta_info.json: all_draft_store[]` | 实测 |
| **复制项目** | `draft project duplicate --ref A --to B` | 整目录复制 | 实测 |
| **删除项目** | `draft project delete` | `.recycle_bin` | 文档 |
| **外部草稿导入** | `draft project import`（PC only）| `root_meta_info` 重新登记 | 文档 |
| **鼠标：选择 / 分割（刀片）状态** | 无引擎 API | **UI 纯状态**，切换光标与点击语义 | 实测（引擎无对应命令）|
| **分割（Ctrl+B）** | `draft segment split --points <时间> [--absolute]` | 一个段变两个段，`target_timerange` 切开，源区间同步切 | 实测 |
| **向左裁剪（trim in）** | `draft segment time-range --in-offset <±时长>` | `target_timerange.start/duration` + `source_timerange.start/duration` | 实测 |
| **向右裁剪（trim out）** | `draft segment time-range --out-offset <±时长>` 或 `--duration` | 同上 | 实测 |
| **删除** | `draft segment remove --seg-id <id>` | 段数组删除 + 材料引用回收 | 实测 |
| **波纹删除** | `MultiChoiceClient::rippleDeleteSegments`（内核符号）| 后续段整体前移 | 符号 |
| **撤销 Ctrl+Z** | `draft history undo [--steps N]` | `restore_by_diff` + `escape_history_nodes` | 实测+符号 |
| **恢复 Ctrl+Shift+Z** | `draft history redo [--steps N]` | 同上 | 实测 |
| **添加标记** | 引擎命令面**无 marker**（22 个子域全查过）| **`draft_info.json: time_marks`**（当前 `null`）+ `materials.time_marks` 表 | 实测 |
| **AI 按钮** | `Resources\canvas_agent`（agent 前端）+ `DeepAgentService`（mojo 服务）| 不改草稿本体，产出走 `draft_blueprint` / `DraftEditing` | 实测（进程服务名）|
| **定格** | `draft video freeze` | `materials.videos` 派生静帧素材 + 新段 | 文档 |
| **倒放** | `draft algo reverse` | 段属性 + 派生素材 | 文档 |
| **镜像** | `draft video flip`（横/纵）| `clip.flip`（`transform` 侧）| 文档 |
| **旋转** | `draft video rotate` | `clip.rotation` | 文档 |
| **裁剪（画面裁剪）** | `draft video` 的 `--crop`（`draft video --help` 参数）| `clip.crop` = `[x,y,w,h]` 归一化 | 文档+实测（extract 里 `crop:[0.0,0.0,1.0,1.0]`）|
| **重选时段** | 无独立命令 | UI 重新取 `source_timerange`，等价 `time-range` | 推断 |
| **智能延长** | `draft algo ai-frame-interpolation`（补帧）+ 段时长调整 | 派生素材 + `speed` | 推断 |
| **智能剪口播** | **技能**，不是引擎：`skills\studio.edit.speaker_cut\`（231 文件里的整套 pipeline）| 产出 Selection/patch，再由引擎落草稿 | 实测（目录）|
| **智能切割镜头** | `Resources\SceneEditDetection\`（本地模型）| 段切点 | 实测（资源目录）|
| **智能初剪** | `draft algo material-understand` + `draft algo subtitle-recognize` + 技能组合 | 段 + 字幕 + 标记 | 推断 |
| **录音** | 无引擎命令；录制后当音频素材 | `config.record_audio_last_index`、`globalSetting.screenRecordLocation`、`User Data\VideoRecord\` | 实测 |
| **轨道调节选项** | 无引擎命令 | `draft_biz_config.json: track_settings.<trackId>.height`（实测 `height: 76`）| 实测 |
| **轨道头折叠** | 无 | `Config\TrackHeaderCfg: trackHeaderFold=false` | 实测 |
| **预览轴开关** | 无 | `Config\ToolbarCfg: previewEnable` | 实测 |
| **音频预览时间线** | 无 | `Config\ToolbarCfg: audioPreviewTimelineEnable` | 实测 |
| **关闭联动** | 无 | `Config\ToolbarCfg: linkageEnable=true`（+ `linkageEnableTypes`、`isLinkageGuideViewed`）| 实测 |
| **关闭主轨磁吸** | 内核 `multiMoveCloseGapSegments` 执行闭合 | **`draft_info.json: config.maintrack_adsorb`**（当前 `false`）| 实测 |
| **关闭自动吸附** | 无引擎参数（引擎只有帧量化）| **未找到持久键** → UI 内存态，默认常开 | 实测（全量键名里无 snap/adsorb 独立项）|
| **全局预览缩放** | 无 | **未找到持久键** → UI 内存态（缩放不改任何落盘值）| 实测 |

---

## 2. 素材面板（左侧/顶部）

| 界面项 | 实现落点 | 档位 |
|---|---|---|
| **此草稿（媒体池）** | 草稿目录内素材 + `materials.videos/images/audios`（本样本 `videos:1 / audios:2`）| 实测 |
| **我的收藏** | **`key_value.json`**：按 `materialId` 存 `is_favorite:true` + `materialName/materialCategory/searchKeyword/rank/rec_id` 等全量元数据（实测 6,638 B）| 实测 |
| **预设** | `Resources\DefaultAdjustBundle\`（1,472 文件，调色预设，`adjustPreset.webp`）+ `materials.manual_deformations`/`material_colors` | 实测 |
| **品牌素材** | `draft_agency_config.json`（`is_auto_agency_enabled`/`is_single_agency_mode`/`video_resolution:720`）+ `draft_meta_info.json: draft_enterprise_info` | 实测 |
| **AI 生成** | `Resources\models`（120 文件 / 239 MB）+ `agent_runtime_env\bin\canvas-draft.exe` + onnxruntime | 实测 |
| **云素材** | 云端草稿目录 `.cloud_cache_<userId>\`；`draft_meta_info.json` 一批 `cloud_*` 字段 | 实测 |
| **官方素材（热门/所有）** | `EffectPlatform.dll` + `sscronet.dll`（远程拉取），落地 `User Data\Cache\effect\<id>\` | 实测（目录+模块）|
| **极播 AI** | `Resources\canvas_agent`（web 前端）+ `DeepAgentService` | 实测 |
| **剪映 hub** | 同上，`canvas_agent\app\index.html`（Title 就是「剪映 Hub」）| 实测 |
| **音频** | `materials.audios` / `audio_fades` / `audio_effects` / `audio_balances` / `loudnesses` / `beats` / `vocal_separations` / `vocal_beautifys` | 实测（表存在）|
| **文本** | `materials.texts`（本样本 43 条）+ `text_templates` + `material_animations`（43 条）| 实测 |
| **贴纸** | `materials.stickers` + `Resources\template_sticker` / `image_h5_sticker_publish` | 实测 |
| **特效** | `materials.video_effects` / `effects` / `plugin_effects` + `Resources\lumi_js_resources*` | 实测 |
| **转场** | `materials.transitions`（附 `tail_leaders`）| 实测 |
| **字幕** | `materials.texts` + `config.subtitle_recognition_id` / `subtitle_sync` / `subtitle_taskinfo` | 实测 |
| **智能包装** | `draft_meta_info.json: draft_is_ai_packaging_used`；`skills\jianying.hub.studio_edit_reference_recall_v2` | 实测 |
| **滤镜** | `materials.material_colors` / 独立 filter 段 + `Resources\lut` | 实测 |
| **调节** | `materials.color_curves` / `hsl` / `primary_color_wheels` / `log_color_wheels` / `smart_relights` / `manual_deformations` | 实测 |
| **模板** | `materials.text_templates` + `draft template`（publish/render/slots/replace）+ `draft_cloud_template_id` | 实测 |
| **数字人** | `materials.digital_humans` + `Resources\digital_human` + `digital_human_*` 一批远端开关 | 实测 |
| **插件** | `materials.plugin_effects` + `Resources\po` + `attachment_plugin_draft.json` | 实测 |

---

## 3. 右侧参数面板（选中片段后）

| 界面项 | 引擎实现 | 落盘字段 | 档位 |
|---|---|---|---|
| **AI 编辑画面 / AI 剪辑** | `canvas_agent` + `DeepAgentService`；草稿侧走 `draft blueprint selection/patch/apply` | `materials.drafts`、`config.attachment_info` | 实测+文档 |
| **画面 · 基础：位置** | `draft video translate` | `clip.transform.x/y`（归一化） | 文档 |
| **画面 · 大小/缩放** | `draft video scale` | `clip.scale.x/y` | 文档 |
| **画面 · 旋转** | `draft video rotate` | `clip.rotation` | 文档 |
| **画面 · 不透明度** | `draft video alpha` | `clip.alpha` | 文档 |
| **画面 · 混合模式** | `draft video mix-mode --enable/--disable` | `clip.flip`? 否 —— `mix_mode` 字段 | 文档 |
| **画面 · 图层层级** | `draft video layer` | `render_index` + `render_index_track_mode_on` / `free_render_index_mode_on` | 文档+实测 |
| **画面 · 蒙版** | `draft video mask`（mask 子域）| `materials.common_mask` + `clip.mask` | 文档+实测 |
| **画面 · 抠像** | `draft algo ai-matting` / `object-matting` / `chroma-color-matting` / `custom-matting` | `materials.chromas` / `green_screens` / `mattingBlend*` 资源 | 文档+实测 |
| **画面 · 跟踪** | `draft algo video-tracking` / `mask-tracking` | `materials.video_trackings` | 文档+实测 |
| **画面 · 调色** | `draft video color`（color 子域）| `materials.color_curves`/`hsl`/`primary_color_wheels`/`log_color_wheels` | 文档+实测 |
| **画面 · 调节（亮度对比等）** | `draft video adjust` / `draft adjust add` | 独立 adjust 段 + `materials.material_colors` | 文档 |
| **画面 · 背景（画布）** | `draft video background` | `materials.canvases` + `clip.canvas` | 文档+实测 |
| **画面 · 美颜/美体** | `draft video face-beauty --skin/--shape/--feature/--makeup/--body/--preset` | `Resources\figure\beauty_head` + `materials` 侧参数 | 文档+实测 |
| **画面 · 描边** | `draft video matting-stroke --enable/--disable` | 段属性 | 文档 |
| **画面 · 变形/拉伸/四角** | `draft deform apply`（stretch / corner-pin / surface-track）| `materials.manual_deformations` | 文档+实测 |
| **音频 · 音量** | `draft video volume` / 音频段属性 | `clip.volume`（0–1，对应 XML 0–100） | 文档+实测 |
| **音频 · 淡入淡出** | `draft audio fade` | `materials.audio_fades` | 文档+实测 |
| **音频 · 变速** | `draft audio speed` | `materials.speeds`（本样本 35 条） | 文档+实测 |
| **音频 · 变声/换音色** | `draft algo tts`（合成）+ `draft algo text-add-tone`（音色元数据）+ `vocal_beautifys` | `materials.vocal_beautifys` | 文档+实测 |
| **音频 · 降噪/人声分离/响度** | `draft algo denoise` / `sound-separation` / `loudness-normalize` / `voice-enhance` | `materials.realtime_denoises` / `vocal_separations` / `loudnesses` | 文档+实测 |
| **音频 · 节拍/卡点** | `draft algo music-beats` + `draft video beat` | `materials.beats` | 文档+实测 |
| **视频 · 变速（含曲线）** | `draft video speed`（直线 + curve）| `materials.speeds` + `speed_curve` | 文档+实测 |
| **视频 · 动画（入场/出场/组合）** | `draft video animation` / `draft text animation` / `draft text-template animation` / `draft lyrics animation` | **`materials.material_animations`**（本样本 43 条）| 文档+实测 |
| **视频 · 转场/滤镜/特效（局部）** | `draft video transition` / `filter` / `effect` | `materials.transitions` / filter 段 / `video_effects` | 文档+实测 |
| **关键帧** | `draft keyframe update/remove/curve` | `keyframes{adjusts,audios,effects,filters,…}` + `keyframe_graph_list` | 文档+实测 |
| **AI 效果** | `draft effect motiongraph` / `draft effect generate`（MotionGraph 云端）+ `draft algo *` 全家桶 | `materials.effects` + `draft_meta_info: draft_has_unfinished_aigc_video_effect` | 文档+实测 |
| **画面 · 画质（超分/增强/补帧/去闪/稳定）** | `draft algo upscale-resolution` / `quality-enhance` / `ai-frame-interpolation` / `video-deflicker` / `video-stabilize` | 派生素材 + `video_trackings`（稳定矩阵）| 文档 |
| **口型同步** | `draft algo lip-sync` | 派生视频 | 文档 |
| **抽帧/提取音频** | `draft video extract-frames` / `extract-music` | 新素材 + `config.extract_audio_last_index` | 文档+实测 |
| **复合片段** | `draft compound-clip break-apart` | `config.combination_max_index` + `group_container` | 文档+实测 |

---

## 4. 全局开关台账（每个开关到底存在哪）

| 界面开关 | 存储位置 | 实测值 | 性质 |
|---|---|---|---|
| 关闭主轨磁吸 | `draft_info.json → config.maintrack_adsorb` | `false` | 草稿级（跟着草稿走，换机器也生效）|
| 关闭联动 | `Config\ToolbarCfg → linkageEnable` | `true` | 全局（本机所有草稿）|
| 联动细分类型 | `Config\globalSetting → linkageEnableTypes` / `linkageCustomViewed` | — | 全局 |
| 打开预览轴 | `Config\ToolbarCfg → previewEnable` | `false` | 全局 |
| 音频预览时间线 | `Config\ToolbarCfg → audioPreviewTimelineEnable` | `false` | 全局 |
| 轨道头折叠 | `Config\TrackHeaderCfg → trackHeaderFold` | `false` | 全局 |
| 轨道高度 | `draft_biz_config.json → track_settings.<trackId>.height` | `76` | 草稿级 |
| 图层模式默认 | `Config\globalSetting → renderIndexTrackModeDefault` / `trackMixedModeDefault` | `true` / — | 全局 |
| 轨道 QML 渲染 | `globalSetting → enableQtTrackQmlCallBack` / `enableQtTrackAnimatedImage` | — | 全局（决定轨道用 QML 还是旧路径）|
| 时间码样式 | `globalSetting → timeCodeStyle` | `HH:MM:SS + 帧` | 全局 |
| 丢帧时间码 | `globalSetting → isDropFrame` / `fpsNumerator` / `fpsDenominator` | `false` / `30` / `1` | 全局 |
| 硬件解码/编码/渲染 | `globalSetting → hardwareDecodeEnable` / `hardwareEncodeEnable` / `hardwareRenderEnable` | 全 `true` | 全局 |
| 自动预渲染 | `globalSetting → autoPrerenderEnable` / `prerenderEnable` / `prerenderCacheThreshold` | `true` / `1` / `10` | 全局（对应时间线上"预渲染"标记）|
| 自动预合成 | `performance_opt_info.json → need_auto_precombine_segs` | `null` | 草稿级（主轨合并成链的开关）|
| 导出带标记 | `globalSetting → exportMarkFlowSwitch` | `true` | 全局 |
| 自动吸附（开关本身） | **未找到持久键** | — | UI 内存态 |

---

## 5. 编辑统计与草稿生命周期字段（界面上看不到但决定行为）

`draft_settings`（实测）：
```
draft_create_time=1795446149
draft_last_edit_time=1795447422
real_edit_keys=1
real_edit_seconds=1195        ← 真实编辑时长（只统计真实操作）
cloud_last_modify_platform=windows
```

`draft_meta_info.json` 现在在这台机器上是**明文 JSON**（6,793 B），上一轮样本里是密文 —— 同一版本两种形态，进一步说明"加密随路径/场景而异，不是硬门槛"。

---

## 6. 智能功能：本地算还是云端算（判断依据）

| 功能 | 本地 | 云端 | 依据 |
|---|---|---|---|
| 智能切割镜头 | ✅ | | `Resources\SceneEditDetection`（本地模型资源）|
| 智能初剪/素材理解 | 部分 | 部分 | `draft algo material-understand` 写 sidecar；`agent_runtime_env\cli\lyra-resources\models\audiomodel\aed40_10m.model` 本地模型 |
| 抠像/蒙版跟踪 | ✅ | | `Resources\mattingBlend*`、`MaskTrackingService`（内核符号）|
| 补帧/超分/画质增强 | ✅ | | `onnxruntime*.dll` + `Resources\models`（120 文件 239 MB）|
| 智能剪口播 | ✅ 脚本 | | `skills\studio.edit.speaker_cut\scripts\*`（纯 mjs，本地跑）|
| 字幕/歌词识别 | 部分 | ✅ | `config.subtitle_taskinfo` + `algo subtitle-recognize`；`sscronet` 走服务 |
| TTS/音色 | | ✅ | `draft algo tts` + `text-add-tone`；`Resources\tts` 只有 2 文件 |
| MotionGraph / AI 效果 | | ✅ | `draft effect motiongraph` 帮助里写 "cloud generation" |
| 数字人 | | ✅ | `Resources\digital_human` 仅 1 文件，能力在云 |
| 智能包装 | ✅ 技能 | 部分 | `skills\jianying.hub.studio_edit_reference_recall_v2` |

---

## 7. 明确"没有引擎痕迹"的项（这些逆向不到算法，只能到存储位置）

| 界面项 | 结论 |
|---|---|
| 选择/刀片光标状态 | 纯 UI 状态机，无引擎 API |
| 自动吸附（开关与阈值） | 引擎无 `--snap` 参数；阈值在未导出的 Qt 层 |
| 全局预览缩放 | 无持久键；缩放只改 `px_per_frame`，不改落盘 |
| 标记（marker）| 引擎 22 个子域无 marker 命令；只落到 `time_marks` 数据 |
| 录音 | 无引擎命令；录制产物当普通音频素材 |
| 轨道横向滚动/视口 | UI 层；内核只提供 `multiVisibleSegments`（可见段）|
| 工具栏按钮顺序/图标 | UI 资源（QML + svg，`Resources` 里 485 个 svg）|

---

## 8. 复现

```powershell
$shim='C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd'

# 抓全量命令面（22 个子域）
& $shim draft --help
foreach($s in 'video','audio','text','segment','timeline','keyframe','algo','effect','adjust','filter','subtitle','lyrics','text-template','template','compound-clip','deform','history','project','blueprint','config','cover','sticker'){ & $shim draft $s --help }

# 界面开关台账
python jianying_rea2\kernel\dump_keys.py       # → _scratch\settings-keys.txt
python jianying_rea2\kernel\dump_ini.py
python jianying_rea2\kernel\draft_keys.py      # 顶层键 + 45 张 materials 表
python jianying_rea2\kernel\sidecars.py        # 副车文件（key_value/biz/agency/settings）
```

原始 evidence 全在 `jianying_rea2\kernel\_scratch\`，未删任何一项。