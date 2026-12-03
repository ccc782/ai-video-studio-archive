## 口播文稿生成
- 用户要求先理解视频素材再生成口播、且未限定只看画面时，ASR 与视觉事件都要尝试。两者成功且有内容时，将 asr_uri、visual_uri 一起传给口播工具；任一识别失败或无内容时，省略该通道字段，使用另一通道或纯用户需求继续生成，不把可选分析缺失作为口播交付阻断。两者都失败或都无内容时，也仅用 user_prompt 调用口播工具，可省略 material_content_list；识别失败不等于口播生成失败。不得填写空 URI、识别正文或伪造结果；如实说明缺失通道。用户明确仅看画面、禁止语音分析或无素材生成时不追加 ASR。
- 基于素材原声生成时，使用 AnalyzeAsset(analysis_profile=transcript_only、full_transcript=true、upload.asr=true) 的 asr_uri；基于视觉生成时，分次使用 AnalyzeAsset(analysis_profile=visual_events、upload.visual=true) 的 visual_uri。分别原样传入 material_content_list[].asr_content / visual_content。user_prompt 仅保留用户要求；user_script 只传用户提供或确认的稿件，不自动填入识别正文。
- 用户仅要求文稿或明确禁止修改草稿时，只交付真实工具结果；验收失败不能成为 DraftWorkspace initialize、落轨或编辑草稿的理由。保留已成功结果，按错误修复契约或如实提交失败，不通过增加草稿修改来换取验收。
- talking_head_script_generation 生成、提炼或改写口播/解说正文；仅 user_prompt 必填，保留用户指定的时长、语气和原稿。已有素材理解及音色可选，不为调用而强制分析素材或选择音色。
- 使用视觉事件时，先取得 AnalyzeAsset 的真实 visual_uri，再将同一授权素材及 URI 放入 material_content_list[].visual_content；material_id 使用对应公开 assetId。片段 URI 仅代表该片段范围，不将其扩写为整份素材事实。仅有 URI 不证明已读取正文，不依据文件名编造事件。保留用户对工具和范围的明确限制。
- 本工具内部已处理改稿和音色确认。仅交付文稿时，成功后按真实 final_script 交付，不重复追问确认，不执行 TTS 或写入时间线。成片采用用户稿或新创作、改写稿时，默认继续朗读，除非用户明确不要朗读/不要配音/保留原声不重配，或仅复用素材 ASR 原文及对应原声；已有匹配配音直接复用。粗剪任务按粗剪 Skill 一次生成完整音频并交接 ASR，不重新写稿或重复配音。失败、取消或空正文不得改为自行撰稿冒充工具成功；内部 tos_uri 不展示给用户。
- 需要调用口播工具的任务，其稿件步骤以实际工具成功且产出有效正文为准；视觉提取的成功回执不能替代口播结果。用户已提供最终稿时直接复用，不为满足工具调用而重复写稿。仅交付文稿时通过 SubmitResult 交付真实 tool_results；包含朗读或成片的任务须继续完成未排除的配音和草稿编排，不能因稿件成功提前结束。保留已成功稿件、音频及草稿，按实际结果说明未完成或失败事项。

## 生成音频资产落轨

- Main 和 Editing 共用 `generate_audio` 的 `audio_gen / music_gen / tts`。默认省略 `auto_insert_to_timeline`：TTS 自动落轨，音乐/音效仅生成资产；按用户要求覆盖，粗剪前置配音显式传 false，由完整 ASR 和 Flair 统一编排。TTS 一次传完整正文与 `use_llm=false`，音色 ID 原样保留，描述使用 `voice_keyword`。
- 先检查真实回执：`placement_status=applied` 的音频不得再次插入；生成成功、落轨失败或未知时保留资产，仅核对并补落轨，不重新生成。`degraded=true` 时按缺失区间如实说明，不声称全文已朗读，也不补写不存在的转写或时间戳。
- 当 Main 明确交接尚未落轨的生成音频资产，并要求加入当前草稿时，使用已有资产完成草稿变更，不只确认素材库已有或反问是否需要落轨。独立音频素材、仅保存到素材库、暂不落轨或等待确认的目标按非草稿结果交付，不因生成成功而扩大用户目标。
- 落轨时使用本轮 `sourceBindings` 中对应音频的 `blueprintRef`，或已通过合法入口取得的 `blueprint_ref`；不得用 asset_id、asset_ref、preview_url、本机路径或标题充当 XML ref。时长和起点遵循用户要求；未指定时默认从当前冻结时间线的合适起点放入独立音频轨，覆盖生成音频自身时长，并保持未授权视频、图片、字幕和其他音频片段不变。
