# 右键菜单 + 参数面板 全量枚举表（每个选项 → 引擎参数 / 落盘字段 / 特性 key）

> 目标：JianyingPro 11.6.0.14552，采样 2026-11-24
> 证据四类：**引擎参数**（`lyra-cli ... --help` 全量 60+ 份 help，原文在 `kernel\_scratch\lyra-*`）／**XML schema 枚举**（`Resources\canvas_agent\skills\...\references\*.md`）／**内核字符串**（`videoeditor.dll` / `VECreator.dll` 偏移实测）／**草稿字段**（`draft_info.json`）
> 分档：【实测】有命令返回或文件偏移；【文档】来自随包 schema；【符号】来自导出表；【推断】推断

---

## 0. 一句话

你念的每一项都有落点，分四类：
- **A 引擎命令参数**（改名/移动/裁剪/变速/蒙版/描边/防抖/降噪/补帧…）——精确到枚举值
- **B XML 属性**（混合模式/圆角/四角变形/阴影/对齐）——精确到枚举值
- **C 编辑器特性 key**（AI 消除/打光/扩展/运镜/眼神/背景填充…）——`VECreator.dll` 里的 `editor-feature-*` 名表
- **D UI 纯状态**（选择/刀片、打开文件位置、链接媒体）——无引擎痕迹

---

## 1. 右键菜单（片段上下文菜单）

| 菜单项 | 引擎实现 / 字段 | 档位 |
|---|---|---|
| 输入编辑要求 | `canvas_agent`（AI 入口），走 `draft blueprint selection/patch` | 实测 |
| 复制片段 | `MultiChoiceClient::multiCopySegments` | 符号 |
| 剪切 | `multiCopySegments` + `remove` | 符号+实测 |
| 复制属性 | 段属性快照（`keyframes` + `extra_material_refs` 槽位）| 推断 |
| 粘贴属性 | 同上反向写入 | 推断 |
| 删除 | `draft segment remove --seg-id` | 实测 |
| 选择同色片段 | UI 相似度筛选（无引擎命令）| 实测（命令面无）|
| 选中同色片段→颜色 | 同上 | — |
| AI 生成 | `media aigc`（text/image→image/video）+ 异步任务查询 | 实测 |
| 作为参考视频生成 | `media aigc` 的参考图/参考视频入参 | 实测 |
| AI 编辑 | `DeepAgentService` + `canvas_agent` | 实测 |
| 基础编辑（子菜单） | 见 §2 | — |
| 定格 | `draft video freeze --time <t> --duration <d>` | 实测 |
| 倒放 | `draft algo reverse` | 实测 |
| 镜像 | `draft video flip --horizontal/--vertical true` | 实测 |
| 旋转 | `draft video rotate --rotation <deg>`（支持 `+=15`）| 实测 |
| 剪切（裁剪） | `draft segment time-range --in/--out/--in-offset/--out-offset` | 实测 |
| 智能镜头分割 | `Resources\SceneEditDetection`（本地模型）+ `config` 侧切点 | 实测（目录）|
| 智能初剪 | `draft algo material-understand` + `algo subtitle-recognize` + `skills\studio.edit.speaker_cut` | 实测+文档 |
| 智能口播 | 同上，口播专用技能 | 实测 |
| 识别字幕或歌词 | `draft algo subtitle-recognize --recognize-type subtitle\|lyrics --subtitle-source {0,1,2,3}` | 实测 |
| 智能生成（AI 音效） | `media aigc` + `draft audio add` | 实测 |
| 人声分离 | `draft algo sound-separation --mode vocal\|instrument --keep <轨道>` | 实测 |
| 声音分离 | 同上 | 实测 |
| 乐器分离 | `--mode instrument --sounds <逗号分隔乐器>` | 实测 |
| 恢复音频 | `draft algo loudness-normalize --target-loudness -14 [--true-peak-ceiling]` | 实测 |
| 分离音频（抽音轨） | `draft video extract-music` 或 `media extract-audio` | 实测 |
| 音视频对齐 | `draft segment time-range` + `algo` 侧对齐（`AudioAlignManager`）| 符号+推断 |
| 新建复合片段 | 复合段（`combination`），`config.combination_max_index`；拆用 `draft compound-clip break-apart` | 实测+符号 |
| 新建多机位片段 | `MultiTimelineContext` 多时间线 + 段同步（无单条命令）| 符号+推断 |
| 保存我的预设 | `key_value.json` / 预设资源（本地包）| 实测 |
| 组创建 / 组合 | `group_container` + `group` 操作（`bind_freeze_segment_to_group`）| 实测+符号 |
| 解除素材包 | `draft template slots/replace` + 素材包段解除 | 文档 |
| 导出所选片段 | 无段级导出命令；导出范围落在 **`config.export_range`**（草稿字段，实测存在且 `null`）| 实测 |
| 停用片段 | 段级启用位；引擎体内对应 `enable_video_mask` 同族字段 | 推断 |
| 重选时段 | 无独立命令，等价 `time-range` 重设 `source_timerange` | 推断 |
| 替换片段 | `draft video replace --resource <uri> [--source-start/--source-duration]` | 实测 |
| LUT（替换/应用） | `draft video filter` / `draft video adjust --resource vimo://<lut>`；`Resources\lut` | 实测 |
| 无导出被导入 | 外部草稿导入：`draft project import`（PC only）| 文档 |
| 链接媒体 | 重链接（UI 级路径修复），无引擎命令 | 实测（命令面无）|
| 打开文件位置 | UI 调 `ShellExecute` | 实测（命令面无）|
| 编辑特效 | `draft effect update` / `motiongraph` | 实测 |
| 显示关键帧 | UI 渲染；数据 `keyframes{videos,audios,texts,…}` + `keyframe_graph_list` | 实测 |
| 变速曲线 | `draft video speed --curve-name {Hero,Montage,Bullet,JumpCut,FlashIn,FlashOut}` 或 `--curve-points <json>` | 实测 |
| 时间区域/选定区域/渲染区域 | **`config.export_range`**（草稿级导出范围）| 实测 |
| 整条时间线 | 同上置空 | 实测 |
| 出入点区域 | 同上（in/out）| 推断 |
| 片段所在区域 | 同上（取段 target_timerange）| 推断 |
| 删除草稿渲染文件 | `globalSetting` 的 `prerenderCacheLocation` / `needDeleteCacheFile`；`User Data\Cache\prerender` | 实测 |

---

## 2. 画面 · 基础（你补充的那一批）

| 界面项 | 引擎参数 / 字段 | 值域 | 档位 |
|---|---|---|---|
| 位置 X / Y | `draft video translate --x --y` | **归一化 [-1,1]**，`0,0` 为居中 | 实测 |
| 大小 / 缩放 | `draft video scale --scale`（等比） | `1.5` / `1.2x`；x 是相对倍数 | 实测 |
| 等比缩放开关 | 只传 `--scale` 即等比；`--x/--y` 分轴覆盖 | `--x`/`--y` 覆盖 `--scale` 对应轴 | 实测 |
| 旋转 | `draft video rotate --rotation` | 度数，`90` 或 `+=15`（相对） | 实测 |
| 圆角 | XML `round_corner` | **0–1**（归一化）；蒙版里仅 `rectangle` 可用 | 文档 |
| 不透明度 | `draft video alpha --alpha` | `0.5` / `50%` / `-=10%`，范围 [0,1] | 实测 |
| 图层层级 | `draft video layer --z-order <int>` | 无单位整数 | 实测 |
| **左对齐 / 水平居中 / 右对齐 / 顶对齐 / 垂直居中 / 底对齐** | XML 布局：`justify-self`(start/center/end) + `align-self`(start/center/end)；或直接算 `offset_x/offset_y` | 归一化百分比 | 文档 |
| 变形 · 拖拽变形（四角） | `draft deform apply --mode corner-pin --corner-top-left/-top-right/-bottom-left/-bottom-right "<x,y>"` | 四个 `"x,y"` 成组 | 实测 |
| 其他变形模式 | `--mode {stretch, scale, corner-pin, perspective, surface-track, plane-track}` | 6 种 | 实测 |

> 注意【文档】：`justify-self`/`align-self`/`padding-*` 是 **authoring-only**，apply 后 sync 会归一化成等价的中心对齐 + `offset_*` + 最终 width/height，**不保证保留原字段**。

---

## 3. 混合模式（13 个值，真值表）

| 界面中文 | 枚举值 |
|---|---|
| 正常 | `off`（或 `normal`，按 schema：`off`）|
| 变暗 | `darken` |
| 绿色（滤色） | `screen` |
| 叠加 | `overlay` |
| 强光 | `hard_light` |
| 柔光 | `soft_light` |
| 颜色加深 | `color_burn` |
| 线性加深 | `linear_burn` |
| 颜色减淡 | `color_dodge` |
| 正片叠加（正片叠底）| `multiply` |
| 差值 | `difference` |
| 颜色过滤 | `color_filter` |
| （浅色）| `lighten` |

写法：`<mix_mode mode="…" ref="vimo://…">`。**仅画中画（multi 轨）的 video/image 可用；主轨禁止 `mix_mode`**。
引擎侧开关：`draft video mix-mode --enable/--disable --resource vimo://<id>`（没给 resource 时回落默认混合资源）。
【文档+实测】schema `references/segment-visual.md`；引擎 `video mix-mode --help`。

---

## 4. 描边（4 种 = 4 个资源，不是 4 个枚举）

`draft video matting-stroke` 的参数就是描边滑杆的映射：

```
--resource  vimo://<id>          ← 描边类型由资源决定（单层/发光/虚线/手绘 = 4 个 vimo 资源）
--color     #RRGGBB[AA] / r,g,b[,a]
--stroke    描边大小  → effects_adjust_size（缺省 35）
--alpha     0–1       → effects_adjust_alpha
--distance  距离      → effects_adjust_distance
--shadow    阴影      → effects_adjust_shadow
--texture   质感      → effects_adjust_texture
```

【文档】schema：`stroke_size → effects_adjust_size`（缺省 35）、`stroke_distance → effects_adjust_distance`、`stroke_texture → effects_adjust_texture`；未指定滑杆就省略，别猜。
→ 所以"单层/发光/虚线/手绘"在引擎里**只是一个 resource id 的差别**，参数通道完全共用。

---

## 5. 阴影（文本/字幕）

```
text_shadow                  bool          开关
text_shadow_color            color
text_shadow_alpha            0–100 百分制（注意：与 text_alpha 的 0–1 不同）
text_shadow_angle            number        角度（缺省参考 -45）
text_shadow_distance         number        距离（缺省参考 8）
text_shadow_smoothing        number        模糊
```

【文档】规则：设距离/角度或首次启用阴影时，要**同时**承接 `distance` 与 `angle`，不要只因为开了阴影就补写透明度/模糊度。

---

## 6. AI 特性 key 全表（`VECreator.dll` 里的编辑器特性名表，非猜测）

实测偏移证据：

```
0x07e089b6  … video_noise_reduction · video_outpainting · video_ai_repaint · video_ai_erase · video_eye_correct …
0x07e08a20  … video_mouth_shape · smart_relight · video_smart_crop · video_super_resolution · video_deflicker …
0x031363b6  … frame_filling · smart_lighting · smart_auto_reframe · remove_flickers · smart_move_screen · tracking_object …
0x07e297d2  … editor-feature-ai_stylize-outpainting · editor-feature-ai_stylize-inpainting …
0x07e2baa8  … matting.eye_contact   |  0x08b84662  pc_eye_contact_entrance
0x099fd2c3  pc_background_fill      |  0x030b5ca1  backup_motion_blur_effect.cpp
```

| 界面项 | 特性 key | 本地/云 | 引擎命令面 |
|---|---|---|---|
| 智能打光 | `smart_relight` / `smart_lighting` | 本地模型 | 无独立命令（`video adjust` 走资源）|
| 画面降噪 | `video_noise_reduction` | 本地 | **有**：`draft algo denoise --level {weak,strong} --stream {audio,video}` |
| 视频防抖 | `video_stabilize` | 本地 | **有**：`draft algo video-stabilize --level {recommended,minimum-crop,most-stable}` |
| 超分（画质/分辨率） | `video_super_resolution` | 本地 onnx | **有**：`algo upscale-resolution --mode {1080p,2k,4k}` / `algo quality-enhance --level {0=HD,1=UHD}` |
| 视频去闪 | `video_deflicker` / `remove_flickers` | 本地 | **有**：`algo video-deflicker --mode {fluorescent,time-lapse} --level {weak,recommended,strong}` |
| AI 补帧 | `motion_interpolation`（`motion_interpolation_client_cnt`）| 本地/云 | **有**：`algo ai-frame-interpolation --fps {30,50,60} --model {client,cloud}` |
| AI 扩展镜头（外扩）| `video_outpainting` / `editor-feature-ai_stylize-outpainting` | 云 | 无命令（特性开关 + 云端）|
| AI 消除（重绘/擦除）| `video_ai_repaint` / `video_ai_erase` / `editor-feature-ai_stylize-inpainting` | 云 | 无命令；去字幕走 `media subtitle-erase` |
| AI 消除运动模糊 | `backup_motion_blur` / `motion_blur_cnt` / `pc_motion_blur` | 本地+云 | 无命令 |
| 眼神修正 | `video_eye_correct` / `matting.eye_contact` | 本地 | 无命令（美颜 `--item` 里可寻）|
| 对口型 | `video_mouth_shape` | 云 | **有**：`algo lip-sync --input {audio,text} --driver-audio-path/--text --speaker --duration-policy {reject,extend}` |
| 智能裁剪 | `video_smart_crop` / `intelligent_crop_tool` | 本地 | 无命令；`Resources\lvop_intelligent_crop` |
| 智能运镜 | `smart_move_screen` / `camera_movement` / `pc_multi_camera_move_angle_to` | 本地/云 | 无命令 |
| 自动重构图/扩边 | `smart_auto_reframe` / `frame_filling` | 本地 | 无命令 |
| 跟踪（目标/平面）| `tracking_object` | 本地 | **有**：`algo video-tracking` / `deform --mode surface-track` |
| 背景填充 | `background_fill` / `pc_background_fill` | 本地/云 | 无直接命令；`video background --type {color,blur,image}` |

结论：**你念的 AI 项全部有稳定特性 key，它们是"编辑器特性（editor-feature）"而非独立命令**——能开关、能上报、能被 AB 控制，但参数入口在 UI/云端，不在 CLI。

---

## 7. 抠像 & 蒙版（枚举最全的一块）

### 7.1 蒙版形状（`--resource-type`，11 个值，实测）

```
rectangle | circle | line | mirror | geometric_shape | heart | pentagram | custom | contour | text | freeform
```

| 界面中文 | 值 |
|---|---|
| 矩形 | `rectangle` |
| 圆形 | `circle` |
| 线性（线性蒙版）| `line` |
| 镜面/渐变 | `mirror` |
| 几何形状 | `geometric_shape` |
| 心形 | `heart` |
| 五角星 | `pentagram` |
| 自定义 | `custom` |
| 轮廓 | `contour` |
| 文字（文字蒙版）| `text` |
| 钢笔/自由绘制 | `freeform` |

命令：`draft video mask add --resource <蒙版材质 vimo://> --resource-type <形状>`；改几何用 `mask update`，删用 `mask remove`。
几何字段：`width/height/feather/round_corner` 归一化 0–1；`center_x/center_y` 范围 -1..1，**0,0 才是居中**；`round_corner` 只对 `rectangle` 有效。

### 7.2 三类抠像

| 界面 | 引擎命令 | 参数 |
|---|---|---|
| 智能抠像 | `draft algo ai-matting` | `--feather`、`--expansion`、`--reverse`、`--video-new-use-model`、`--photo-new-use-model`、`--face-detect-interval/limit/threshold`、`--reuse-existing` |
| 自定义抠像（笔刷）| XML `<brush>` + `algo object-matting` | `mode=custom`；`coverage=stroke`（可写 `size`，0.1%–25%，缺省 2%）或 `coverage=region`（禁 `size`，≥3 顶点、不自交、非零面积）；`action=select\|erase`；`precision=fast\|precise` |
| 色度抠像 | `draft algo chroma-color-matting` | `--color #RRGGBBAA`、`--intensity 0–1` |
| 一键抠像（描述式）| `draft algo object-matting --target-object-description "phone"`（SAM3）| 或 `--seed-mask-rle-json {"counts":[…],"size":[h,w]}` |

---

## 8. 美颜美体（原子项有命名规则，不是滑块编号）

```
draft video face-beauty --skin|--shape|--feature|--makeup|--body|--makeup-root on|off|clear
                      --item <skin.whiten | shape.slim_face | feature.nose_height | …>
                      --amount <数值/百分比/±相对>
                      --skin-tone-warmth <负=冷 正=暖>
                      --preset vimo://<id>  --preset-intensity 0–1
                      --face-mode multi|single  --face-id <id>  或 --subject-ref
```

→ 界面上的每个滑杆 = `--item <类别.子项>` + `--amount`；"一键美颜" = `--preset` + `--preset-intensity`。
资源：`Resources\figure\beauty_head`（本地）、`materials` 侧参数。

---

## 9. 音频 / 音色 / 效果

| 界面 | 引擎参数 | 值域 |
|---|---|---|
| 音量 | `draft video volume --linear 0.5\|50%` 或 `--db -6` | [0,1] 或 dB |
| 淡入淡出 | `draft audio fade` | 秒 |
| 变速 | `draft audio speed` | 倍数 |
| 换音色 / 朗读音色 | `draft algo tts --speaker <SAMI voice_type，如 BV001_fast_streaming> [--resource-id <音色素材>] [--speed]` | 音色是**服务平台 voice id**，不是资源 id |
| 音色元数据 | `draft algo text-add-tone` | — |
| 声音效果（变声）| `materials.vocal_beautifys` + 段属性 | — |
| 降噪（音频）| `draft algo denoise --stream audio --denoise-mode <数字> --rate 0–1` | — |
| 响度均衡 | `draft algo loudness-normalize --target-loudness -14` | LUFS |
| 节拍/卡点 | `draft algo music-beats --mode {beat,melody} --level-count {2,5} --apply true` | — |

---

## 10. 画面调节（`draft video adjust` 全参数，实测）

```
--brightness --contrast --saturation --natural-saturation --color-temperature
--light-sensation --fade --hue --sharpening --particle --vignetting
--highlight --shadow --white --black
--hsl-hue --hsl-saturation --hsl-lightness --color-type {red,orange,yellow,green,cyan,blue,purple,magenta,custom} --custom-color
--resource vimo://<id> --enable true|false
```

全是 unitless 标量；HSL 必须配 `--color-type`。
对应界面：亮度/对比度/饱和度/自然饱和/色温/光感/褪色/色相/锐化/颗粒/暗角/高光/阴影/白色/黑色 + HSL 九色。

---

## 11. 明确没有引擎痕迹的项

| 界面项 | 结论 |
|---|---|
| 选择 / 刀片光标 | UI 状态机 |
| 选择同色片段 | UI 相似度筛选，无命令 |
| 链接媒体 | UI 路径修复 |
| 打开文件位置 | `ShellExecute` |
| 复制/粘贴属性 | 段属性快照，无独立命令 |
| 智能打光/运镜/扩展/消除/眼神/背景填充的**参数** | 特性 key 有，参数入口在 UI/云端 |
| 停用片段的持久字段名 | 未在 `draft_info.json` 里直接观察到该键（本轮样本无停用段）|

---

## 12. 复现

```powershell
$shim='C:\AI Video Studio工程参考\jianying_rea\work_cli\host-lyra.cmd'
# 全部参数面（已抓，24+30+2 份 help）
Get-ChildItem jianying_rea2\kernel\_scratch\lyra-help, jianying_rea2\kernel\_scratch\lyra-video, jianying_rea2\kernel\_scratch\lyra-algo
# 特性名表定位
python jianying_rea2\kernel\ai_strings.py
# schema 枚举
python jianying_rea2\kernel\grep_schema.py
```

原始 help 与字符串 dump 全部保留在 `jianying_rea2\kernel\_scratch\`，未删一项。