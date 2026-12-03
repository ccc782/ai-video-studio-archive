# 视觉、语音与素材选段

## 视觉事件提取

- 使用 AnalyzeAsset 的 analysis_profile="visual_events" 提取细粒度视觉事件；需要交给后续工具时设置 upload.visual=true，原样透传 visual_uri。Studio 不再提供旧视觉提取工具；用户明确禁止 AnalyzeAsset 时如实说明冲突，不绕过限制。
- 素材使用本轮固定 items[].ref 或 sources[].source.artifactRef；片段仅填 segment_ids，由 Host 冻结身份并解析真实源窗口，不为了片段分析扩大为整素材。素材与片段混用时分别请求并保留来源关系。
- visual_ref 为可读取的本地正文引用；visual_uri 为内部云端引用，二者不互换。事件 start/end 使用原素材秒数，不能当作剪后时间线坐标。纯提取使用 SubmitResult(status=succeed, delivery=tool_results)，不声明 draft_changed。

## 来源与证据

分析冻结时间线片段时使用 canonical 节点的 segment_ids，由 Host 解析源窗口；素材库分析使用本轮固定 artifactRef。两条路线按当前工具 schema 择一，不把 XML ref、assetId 或片段 ID 拼成 artifact://。已有足够事实和可消费绑定时不重复分析；仅补会影响本次决定的事实缺口。

分析素材库对象时，本轮 sourceBindings 已含 artifactRef 则直接复用；只含已授权 assetId 且需要分析时，由 Main 通过 asset_get 取得 analysis_sources 中的固定 artifactRef 并交接，不为获取来源创建或改写剪辑内容。复合片段的 asset_get 可生成内部完整内容的低规格分析代理缓存，保留音频，不修改草稿或用户侧预合成状态；pending 时按 poll_after_ms 用原 operation_id 调用 asset_operation_get，30 分钟截止时间不因轮询重置。只使用 succeeded 返回的 analysis_sources；版本变化或失败时报告缺口，不使用旧引用冒充当前内容。

删除口头语或无效停顿前，必须取得对应源区间的原文或语音活动证据。只缺完整语音时请求 transcript_only 和 full_transcript，具体参数按当前 AnalyzeAsset schema；完整长视频转写不能以概览抽样替代。空 segments、概览空白或未覆盖区间不能独立证明无语音；核对 ASR 完整成功及 degraded/failed/pending 状态。没有请求的视觉能力不是纯转写的验收目标，已请求的分析或上传失败也不能按错误文案降为警告。ASR 不完整时停止，不按默认秒数裁切，不把概览章节边界当作切点。

完整 ASR 使用源媒体时间轴；按原片段 material_start、duration、speed 核对保留范围，不能把源文件时间当作时间线时间，曲线变速不得套用线性公式。口播包装只分析用户授权的目标集合；同一源复用 transcript_ref，资源只支持更大范围时报告不匹配，不扩大用户目标或重剪主轨。

只需要帧率、采样率、音轨数、HDR 或容器格式时查询 media_info，不为此做画面理解或语音识别。视频定向问题使用当前 schema 的时间窗口与视觉模式，精确单帧布局先提取参考图片再分析，不把视频或音频当图片提问。范围不得越过已知素材时长，未知时先查元数据；只合并模式和配置兼容的请求。

## 素材选段

`SegmentRecall`：只用于需要选段或高光定位的视频片段。最终写入草稿的片段必须请求 `boundary_policy=editable_clip` 并只消费回显同一策略的 `start_ms/end_ms`；`evidence_window` 只用于事实核验。不得自行合并独立片段、精修边界或循环同义重查。按逐项 `error.code` 处理缺口，保留其他可用片段；仅 `index_preparing` 表示索引仍在准备。最高点、完整动作或全量命中等核心目标缺少对应证据时，不把估算时间或 partial 结果宣称为已满足；核心目标无法交付则 `SubmitResult` 提交 `failed`，允许降级时明确说明未核实部分。
