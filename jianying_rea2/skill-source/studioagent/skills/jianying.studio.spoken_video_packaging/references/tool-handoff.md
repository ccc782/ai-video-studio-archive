# 导出、导入与包装交接

仅使用当前工具实际 Schema。示例 ID 和路径必须替换为本次真实回执，不是授权凭据。

## 导出 → 导入

```json
{"timeline_id":"实际来源时间线ID","format":"mp4","resolution":"draft","add_cover_to_video_start":false}
```

局部连续范围可传 time_range:{"start_us":0,"end_us":120000000}，单位微秒；不连续选择先准备受限临时时间线。省略 output_path 使用 Native 自动路径。不要传内部 _agent_export_settings，不改写来源声音和画面。

成功输出包含真实 output_path，原样交接：

```json
{"paths":["导出成功返回的完整output_path"],"destination_folder_name":"口播包装素材"}
```

导入只入库，不落轨。返回 material_ids（路径到真实 Native 素材／目录 ID）、skipped_paths、failed_paths。使用目标视频的映射，不把目录 ID 当视频。Host 成功建立交接时另返回 assets：其中 asset_id 是 Studio 素材身份，material_id 是 Native 身份，artifactRef 是可分析的固定来源；这些身份不能混用或自行推导。交接告警时核对已导入素材，不重复导入。

## 导入 → 最终时间线 → ASR

使用现有 timeline_operation 新建“口播包装时间线”，使用当前 DraftEditing 和资源映射把真实导入视频落轨。Host 绑定、真实回读后开展目标相关处理。该步骤不使用原多个片段冒充合并视频。

导入回执只证明视频进入素材库，timeline_operation.create 只证明新时间线已建立；二者都不代表视频已经落轨。创建后等待 Runtime 将新时间线绑定为当前执行目标；只复用 `sourceBindings` 中 `blueprint_draft_ref` 与该目标一致的 `blueprint_ref`。缺少当前目标绑定时，使用导入回执中的同一 `artifactRef` 调用 AnalyzeAsset，让 Host 按真实导入回执、授权、artifactRef 和 digest 绑定该来源。分析结果可以保持 `partial`；若 Host 返回了当前目标的 `blueprint_ref`，仍可用它落轨，不把 partial 改报为完整分析成功。不得对本地导入视频调用 MaterialRecall，不得猜 `videoN` 或把 `asset_id`、Native `material_id` 当作 XML ref，也不重复导入。

使用 DraftQuery 读取 `base` 与 `video` 的完整 schema，再通过 DraftEditing 的 Selection `appendXml` 将带有该真实 `blueprint_ref` 的 `<video>` 追加到新时间线并调用 `draft.apply()`。成功应用及 Host 回读已确认该视频位于新目标后，不再次导入或追加同一视频；保留现有结果并继续包装。

AnalyzeAsset 使用导入成功交接的真实 artifactRef。当前 items 形式完整 ASR 示例：

```json
{"items":[{"ref":"真实artifactRef","transcript":"only"}],"execution":{"mode":"complete"},"upload":{"asr":true}}
```

不与顶层 full_transcript / analysis_profile 混传，不传旧 with_uri / asr_type。消费真实 analysis_files.asr 文件；需要云 URI 的消费者只使用成功上传回执。按最新 Schema 和 FlairRead 决定字段，保留原文及时间单位。

## ASR → Flair

FlairAcquire / FlairRead 读取口播包装资源契约，按契约准备真实视频和对应完整 ASR。用 Write 保存资源要求的材料文件，等待成功后传其本任务文件引用；FlairExecute 在绑定最终目标上执行。不得猜测 unique_key、字段、路径或素材 ID。用户风格、密度、名称按真实字段透传。

导出和导入均等待真实最终回执；进度 100% 不是完成凭据。部分成功保留成功项，全失败仍检查路径级原因。通信中断或取消结果未知时先核对原执行，不自行重复提交。
