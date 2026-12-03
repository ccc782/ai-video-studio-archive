# SKILL.md 结构（8309 B）

# 智能剪口播
## 先选择剪法
## Editing 交接前输入门禁
## 发布平台与画布硬门禁
## 输入与真实 Query
## 按需读取与执行
## 落稿、恢复与交付
## 默认红白后处理

# model/ 任务资产

  compose-topic-manuscript.md                       6428 B
  compose-topic-manuscript.schema.json              1887 B
  organize-semantic-units.md                        5442 B
  organize-semantic-units.schema.json                535 B
  plan-red-reference-layers.md                      8040 B
  plan-red-reference-layers.schema.json            12454 B
  recall-topic-units.md                             3087 B
  recall-topic-units.schema.json                     830 B
  review-deletions.md                              21970 B
  review-deletions.schema.json                      1509 B
  review-fillers-pauses.md                          5996 B
  review-fillers-pauses.schema.json                 1376 B
  review-repetitions.md                             5123 B
  review-repetitions.schema.json                    1215 B
  review-retained-fillers-pauses.md                 5733 B
  review-retained-fillers-pauses.schema.json        1938 B
  review-retained-repetitions.md                    5364 B
  review-retained-repetitions.schema.json           1782 B
  review-topic-manuscript.md                        6933 B
  review-topic-manuscript.schema.json               3745 B

# cleanup.mjs 导出与主要函数

文件 43866 B

  export function analysisResult
  export function finalizeResult
  export function nativeSentenceRows
  export function semanticUnitsResult
  export function deletionValidationResult
  export function retainedReviewResult
  export function compiledCleanup
  export function pagedRetainedRuns

普通函数（前 40）: analysisResult, analysisPagePayload, analysisRequestReserveTokens, compactAnalysisAsset, compactBoundaryContext, exactAdjacentRepeatRuns, normalizedExactRepeatText, terminalUtteranceEvidence, expandedAnalysisPage, expandedAnalysisAsset, cleanupAnalysisPages, splitAnalysisPieceByInputBudget, pageWithBoundaryContext, readOnlyBoundaryUtterance, splitAnalysisRange, splitAnalysisRangeByDuration, splitAnalysisRangeByUnitCount, analysisAssetSlice, stableAnalysisId, analysisAsset, finalizeResult, nativeSentenceRows, xmlCleanupContext, semanticUnitsResult, deletionValidationResult, retainedReviewResult, xmlDataPage, finalizeXmlCleanup, compiledCleanup, pagedRetainedRuns, normalizedReviewPages, partitionReviewDeletionsByPageOwnership, mergedAnalysis, splitAnalysisInputs, projectUtteranceToRanges, assertOutputSize, normalizedUtterances, normalizedWord, addressableGaps, normalizedDeletions

# semantic-pipeline/
  lib                                                  0 B
