# Studio 工具与粗剪资源交接

这是本 Skill 的工具适配说明。线上场景选择和时序规则在 `SKILL.md`，不在这里重新定义。

下方稿件和 TTS 调用是需要生成对应内容时的交接示例，不是所有任务的必经步骤。用户已有最终稿时可直接使用；已有可用配音时复用其真实资源引用及完整 ASR，不默认再次生成稿件或音频。资源是否需要结构稿件文件，以本次 FlairRead 的契约为准。

## AnalyzeAsset → 口播稿

视觉和完整 ASR 分别执行，可用独立请求，视频也可使用下方 `transcript="full"` 合并请求交给 Host 拆分。固定素材使用本轮真实 `artifactRef`；时间线素材使用目标时间线冻结快照里的 `segment_ids`，两种选择器不混传。成功回执按素材身份一一归属；只有对应 `uploads` 成功后的 URI 可传稿件工具。

以下用嵌套 `sources` 展示当前仍支持的契约；`artifact://project_video1` 仅为格式示例，执行时必须换成本轮真实引用：

```json
{
  "sources": [{"source": {"artifactRef": "artifact://project_video1"}}],
  "analysis_profile": "visual_events",
  "upload": {"visual": true},
  "execution": {"mode": "complete"}
}
```

```json
{
  "sources": [{"source": {"artifactRef": "artifact://project_video1"}}],
  "analysis_profile": "transcript_only",
  "full_transcript": true,
  "upload": {"asr": true},
  "execution": {"mode": "complete"}
}
```

若采用工具显示的 `items` 写法，完整 ASR 使用 `items[].transcript="only"`；不与顶层 `full_transcript` 或 `analysis_profile="transcript_only"` 混传。视觉使用 `analysis_profile="visual_events"`，不附 `transcript`。不把旧工具的 `with_uri`、`asr_type` 直接塞进 AnalyzeAsset。

两份独立请求示例（均替换为同一个本轮授权源引用）：

```json
{"items":[{"ref":"artifact://project_video1"}],"analysis_profile":"visual_events","execution":{"mode":"complete"}}
```

```json
{"items":[{"ref":"artifact://project_video1","transcript":"only"}],"upload":{"asr":true},"execution":{"mode":"complete"}}
```

最终视频项同时填写该素材的 `visual_file=analysis_files.visual.ref` 和 `asr_file=analysis_files.asr.ref`；独立配音项另外填写配音自己的 ASR。原视频输出静音只改变落轨音量，不删除用于选画的原片台词。

视频同时需要完整 ASR 和视觉事件时，也可按当前工具契约使用合并请求；首次就声明需要的上传，不等到稿件参数里才传本地文件。固定来源仍使用 Host 核实的当前时间线源窗口，示例不代表识别完整原片：

```json
{"items":[{"ref":"artifact://project_video1","transcript":"full"}],"upload":{"asr":true,"visual":true},"execution":{"mode":"complete"}}
```

`artifact://` 仅用于 AnalyzeAsset 选择源素材或 Flair 读取本地证据；稿件工具的新调用使用成功返回的 TOS URI。只有本地证据时，沿用同一素材及窗口补请求对应上传，复用已完成分析，不切换整片普通概览。Host 仍兼容旧调用的本地引用补上传；成功结果的 `analysis_input_receipt.material_content_list` 记录实际派发给 Native 的 URI，Trace 的原始模型 input 不会被改写，排查时应同时核对这个回执。

图片使用普通概览：省略 `analysis_profile`，设置 `upload.visual=true`。它返回图片描述，没有视频事件时间；不调用图片 ASR。分析结果另有 `analysis_files.asr` / `analysis_files.visual` 的 `ref` 和摘要，供 Flair 直接使用原始正文。云上传失败但本地文件已发布时，文件仍可用于 Flair；口播工具仍须使用成功上传的 URI。

确需生成或修改稿件时，稿件工具输入示例：

```json
{
  "user_prompt": "把这段录屏剪一下，使用我的原稿生成能对上画面的配音并成片",
  "user_script": "用户提供的完整原稿，不因分段而遗漏",
  "material_content_list": [
    {
      "material_id": "本次授权视频assetId",
      "material_type": "video",
      "asr_content": "本次AnalyzeAsset成功上传返回的asr_uri",
      "visual_content": "本次AnalyzeAsset成功上传返回的visual_uri"
    }
  ]
}
```

无用户原稿时省略 `user_script`，不自己写一份冒充用户原稿。视频超过 2 小时时省略未生成的 `asr_content`。场景 2 的独立音频另外申报 `material_type="audio"` 和其真实 ASR URI。实际返回的 `segments` 用于 TTS 文本；`tos_uri` 用于保留完整稿件，二者用途不同。

## 口播稿 → TTS → 完整 ASR

假设稿件真实返回 `segments=["第一段。","第二段。"]`、`is_need_tts=true`，调用形状为：

```json
{
  "prompt": "第一段。第二段。",
  "title": "解说配音",
  "gen_mode": "tts",
  "model": "TTS",
  "gen_target": "new_node",
  "is_draft": false,
  "use_llm": false,
  "auto_insert_to_timeline": false,
  "voice_resource_id": "稿件返回的tone_info.resource_id"
}
```

有已确认音色资源 ID 时原样保留；只有真实 effect ID 时传 `vendor_params: [{"key":"tone_effect_id","value":"已确认effect ID"}]`；只有描述时传 `voice_keyword`，不把音色说明拼进朗读正文。指定 ID 优先于关键词，不因未命中自动换音色。

等待最终音频资产 ready 后，以返回的 `analysis_sources[].artifactRef` 再次请求完整 ASR，材料身份使用对应 `assetId`。`asset_id`/`asset_ref` 是最终音频资产，`blueprint_ref` 是后续资源绑定键；本步骤不写时间线，不依赖旧工具的片段 ID。`degraded=true`、`content_complete=false` 表示旧降级策略跳过了最终失败段，`skipped_ranges` 是原稿 UTF-16 区间：保留原稿与缺失信息，对实际音频照常做完整 ASR 并交给 Flair，不补写不存在的语音或时间戳，也不重放整篇 TTS。

配音的 `items` 调用示例如下；`artifact://project_audio1` 仅为格式示例，执行时原样替换为该配音成功回执的真实 `analysis_sources[].artifactRef`：

```json
{"items":[{"ref":"artifact://project_audio1","transcript":"only"}],"execution":{"mode":"complete"},"upload":{"asr":true}}
```

此写法不附加顶层 `full_transcript`、`analysis_profile` 或 `sources`。缺少 `upload.asr=true` 时可能只有展示用 `transcript_ref`，无法直接交给粗剪原始证据文件入口；应对同一真实音频补取 ASR 文件并确认 `analysis_files.asr.ref`，不重做 TTS、不手写转写或时间戳。`asr_file` 原样使用该 JSON 文件引用，不能将展示文本文件当作已发布的 ASR JSON。

`tone_info.is_need_tts` 是工具回执字段；完整稿件文件内部使用 `meta.tone_info.is_need`。Agent 不拿简化回执自行拼一份“等价”稿件，否则会丢失 `scenario`、`source_material_id`、源时间和其他原始信息。

## 受管文件 → Flair

顶层参数和素材项字段以本次 FlairRead 返回的规则为准。以下是当前资源的交接示例，不是固定字段白名单；资源新增或修改业务参数时，模型按新契约填写，Host 保留其他业务字段。

| 字段 | 内容 |
| --- | --- |
| `user_prompt` | 当前时间线的完整剪辑需求。 |
| `materials_file` | 必填，用 Write 保存材料数组后返回的本任务 `script-workspace:///` 引用。 |
| `talking_head_script_file` | 调用过稿件工具时必填，原样传它返回的同名文件引用；Host 核验摘要，保留原始 JSON。 |

`materials_file` 保存资源要求的完整材料数组，每项对应一个真实素材。例如：

```json
[
  {
    "material_id": "video-business-id",
    "material_type": "video",
    "visual_file": "artifact://video-visual-from-analysis-files"
  },
  {
    "material_id": "tts-business-id",
    "material_type": "audio",
    "asr_file": "artifact://tts-asr-from-analysis-files"
  }
]
```

- 示例 ID 不是可执行凭据。按当前时间线获授权的实际素材选择；无 TTS 场景删除音频项，有外部音频则选择它自己的业务身份。Host 不会自动加入清单以外的素材。
- `material_id` 取本轮 `source_material_bindings` 的 `assetId`，或新音频 `analysis_sources` 的 `assetId`；不是 `blueprintRef`（如 `video1`）、片段 ID、TOS URI。
- Host 根据真实资源表绑定 `asset_id`；此字段可省略，误填业务 ID 时由 Host 修正为对应资源键。`material_type` 按资源契约填写，Host 不改写分组；图片在当前资源中归 `video` 组，真实绑定类型保持图片。
- 按资源契约选择所需证据，`asr_file` / `visual_file` 原样引用对应素材 `analysis_files.asr.ref` / `analysis_files.visual.ref`。Host 保留选中的证据版本，按摘要读取原始字节；省略字段时不自动加入其他分析结果。
- 误填展示用 `transcript_ref` / `visual_ref` 时，Host 只根据同素材、同成功回执映射到对应 `analysis_files`，不猜测未知引用或使用其他素材的证据。
- 内联 `asr_content` / `visual_content` 是否支持，以资源契约为准；有用户提供或工具产出的原始正文时按契约传入，Host 保留内容。已有 AnalyzeAsset 文件时直接引用，不用模型重写正文。
- 稿件中的 Native 来源 ID 由 Host 根据口播工具冻结映射注入 `source_material_id`，模型不自行编造。
- 时间使用源素材秒数，如 `start/end` 或 `start_time/end_time`。`creation.analysis-asr-upload.v1` 已是秒；其他毫秒格式由受管适配明确转换，不能靠模型估算或直接当秒。
- Studio Host 解析上述任务和 artifact 引用，在受管租约内建立 SDK 可读取的临时文件，并保持正文逐字不变；资源不直接读取这些 URI。无需 Agent 换算相对路径或猜测宿主目录。
- 若稿件已执行而完整文件无法准备，停止交接，不省略它“试一下”；原始 JSON 中 `scenario`、`meta.tone_info.is_need` 和原声区间会影响规划。
- 输入 XML、resource map、当前草稿帧率由业务 Host 提供。音频时长来自真实媒体，不用稿件字数推算；业务参数只按本次资源声明填写。

完成材料清单写入和前置工具后执行：

```json
{
  "unique_key": "实际召回名称#Ab12C",
  "params": {
    "user_prompt": "当前时间线的完整剪辑需求",
    "materials_file": "script-workspace:///materials.json",
    "talking_head_script_file": "口播工具返回的talking_head_script_file原值"
  },
  "apply": true
}
```

未调用稿件工具的场景省略 `talking_head_script_file`。新增普通业务字段按最新资源契约填写；若资源需要新的文件交接或工具能力，而 Host 尚未接入，应报告具体缺口，不能把 URI 当成可读本地路径。

若执行回执明确为 `failure_stage=input_preparation`、`executed=false`、`native_state_changed=false`，修正材料文件并等待 Write/Edit 成功后，可以发起新的 FlairExecute 调用。文件内容不变的重复调用仍会拦截；已执行、apply 失败或结果未知不适用这条重试规则。
