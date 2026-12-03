---
name: BGM Matching
skillId: bgm_matching_v2
description: 为当前剪辑匹配并应用背景音乐，通过共享工作流统一完成分析、召回、铺轨、回读与补偿。
version: 2.1.0
metadata: {category: editing}
---

# BGM Matching

处理“配乐、匹配 BGM、添加背景音乐”等请求时使用。

## 唯一执行入口

只调用一次 `MatchBgm`，并传入：

- `brief`：保留用户对情绪、节奏、风格和使用场景的原始要求。
- `source_asset_ids`：可选；仅传本轮已授权的素材 ID，用于增强语音和画面分析。没有素材或分析失败时仍继续匹配。
- `keywords`：可选的结构化音乐关键词，保持业务优先级顺序。工作流先组合搜索，再按顺序逐个降级。
- `volume`：可选的线性音量，`1.0` 为原始音量，范围 `0..10`，省略时为 `1.0`。
- `optional`：召回等写入前失败时是否允许无配乐继续；省略时为 `true`。用户明确要求必须有配乐时传 `false`。
- `variants`：可选且最多一个版本；需要指定版本内检索词时传稳定 `variant_id`、`query` 和可选 `keywords`，否则省略并使用默认版本。

不要为同一请求自行串联 `AnalyzeAsset`、`MaterialRecall` 或 `DraftEditing`。这些能力由 `SharedBgmWorkflow` 内部按固定状态机调用；召回会复用同一 `requirement_id`，只重试明确标记为可恢复的失败。

## 结果处理

- `completed`：单个版本已通过权威回读验收。
- `partial`：写入已产生可交付草稿，但仍有诊断或补偿未完全成功；必须保留 partial 语义。
- `skipped`：仅当 `optional=true` 且召回等写入前必要步骤失败时返回；素材分析属于尽力增强，不单独导致 skipped。
- `failed`：没有可交付版本，或写入已成功回滚。

不得把 `partial` 提升为成功。不得根据音乐标题、资源编号或路径自行构造草稿引用。
