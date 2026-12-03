# 智能剪口播：面板 UI + 内部管线（全明文，可直接复刻）

> 目标：JianyingPro 11.6.0.14552
> 面板 QML 在 `VECreator.dll` 的 qrc 里；**管线代码在本地技能包，全是明文 mjs + prompt**
> 路径：`User Data\custom_agent\user-data\remote-skills\current\skills\studio.edit.speaker_cut\`
> 分档：【实测】

---

## 0. 你问的那个面板，两端都在

| 层 | 位置 | 形态 |
|---|---|---|
| **面板 UI**（左边弹出的口播文字区）| `qrc:/TextEditor/Views/TranscriptEdit/TranscriptEditViewContainer.qml` | QML（编译进 `VECreator.dll`，压缩态，只拿到路径名）|
| 面板配套 | `TranscriptEditRecordDialog.qml`、`qrc:/TextEditor/TextEditOverdub/Record/VoiceComparisonRecordWindow.qml` | QML |
| 识别设置窗 | `qrc:/MaterialPanel/text/captions/ai_accurate_recognize/AIAccurateRecognizeSettingWindowV3.qml` | QML |
| **内部过程**（真正的算法链）| `studio.edit.speaker_cut\`（125 文件 / 13.76 MB）| **明文 mjs + prompt + schema** |

QML 清单里与"口播/转写"相关的 17 个组件：

```
qrc:/TextEditor/Views/TranscriptEdit/TranscriptEditViewContainer.qml     ← 主面板容器
qrc:/TextEditor/Views/TranscriptEdit/TranscriptEditRecordDialog.qml
qrc:/TextEditor/TextEditOverdub/Record/VoiceComparisonRecordWindow.qml
qrc:/MaterialPanel/text/captions/ai_accurate_recognize/AIAccurateRecognizeSettingWindow.qml
qrc:/MaterialPanel/text/captions/ai_accurate_recognize/AIAccurateRecognizeSettingWindowV3.qml
qrc:/MaterialPanel/new_panel/text/LocalSubtitleMenu.qml
qrc:/Agent/view/chat_message/ChatTranscriptMessage.qml
qrc:/Agent/view/chat_message/ChatTranscriptV2Message.qml
qrc:/FunctionPanel/audio/lyrics_adaptation/DraftInspectorAudioLyricsAdapted.qml
qrc:/FunctionPanel/text/lyrics/DraftInspectorTextLyrics.qml
…（共 17 个）
```

---

## 1. 技能包结构（全明文）

```
studio.edit.speaker_cut\
├─ SKILL.md                 16.5 KB   流程规范（首选流程/工具前置/草稿平台/事实Query/清稿分段/默认后缀）
├─ model-tasks.json          2.4 KB   10 个 LLM 任务定义（prompt + schema + thinking 策略）
├─ skill-runtime.json        0.2 KB
├─ model\                   10 组 prompt + schema（合计 ~120 KB）
├─ scripts\
│   ├─ speaker_cut_cli.mjs   1.2 KB   CLI 入口
│   ├─ lib\                  30 个模块（见 §3）
│   ├─ semantic-pipeline\
│   ├─ red-reference\
│   ├─ templates\
│   └─ tests\                         含 xml-semantic-units / xml-review 等测试（可反向读出契约）
├─ assets\
└─ references\
```

版本：`3.1.7`，模型任务 schema 版本 `custom-agent.skill-model-tasks.v1`。

---

## 2. 十个 LLM 任务（`model-tasks.json` 实测）

| 任务 | prompt | schema |
|---|---|---|
| `review_deletions` | `model/review-deletions.md` **21,970 B** | `review-deletions.schema.json` |
| `organize_semantic_units` | `organize-semantic-units.md` 5,442 B | `.schema.json` 535 B |
| `review_repetitions` | `review-repetitions.md` 5,123 B | 1,215 B |
| `review_retained_repetitions` | `review-retained-repetitions.md` 5,364 B | 1,782 B |
| `review_fillers_pauses` | `review-fillers-pauses.md` 5,996 B | 1,376 B |
| `review_retained_fillers_pauses` | `review-retained-fillers-pauses.md` 5,733 B | 1,938 B |
| `recall_topic_units` | `recall-topic-units.md` 3,087 B | 830 B |
| `compose_topic_manuscript` | `compose-topic-manuscript.md` 6,428 B | 1,887 B |
| `review_topic_manuscript` | `review-topic-manuscript.md` 6,933 B | 3,745 B |
| `plan_red_reference_layers` | `plan-red-reference-layers.md` 8,040 B | **12,454 B** |

全部 `thinking: disabled`；`plan_red_reference_layers` 带分页预算：`maxInput 64000 tokens / maxOutput 12288 / maxCuesPerPage 64`。

---

## 3. `cleanup.mjs`（43,866 B）—— 九阶段管线

导出函数（实测）：

```
analysisResult  analysisPagePayload  analysisRequestReserveTokens  compactAnalysisAsset
compactBoundaryContext  exactAdjacentRepeatRuns  normalizedExactRepeatText
terminalUtteranceEvidence  expandedAnalysisPage  expandedAnalysisAsset
cleanupAnalysisPages  splitAnalysisPieceByInputBudget  pageWithBoundaryContext
readOnlyBoundaryUtterance  splitAnalysisRange  splitAnalysisRangeByDuration
splitAnalysisRangeByUnitCount  analysisAssetSlice  stableAnalysisId  analysisAsset
finalizeResult  nativeSentenceRows  xmlCleanupContext  semanticUnitsResult
deletionValidationResult  retainedReviewResult  xmlDataPage  finalizeXmlCleanup
compiledCleanup  pagedRetainedRuns  normalizedReviewPages
partitionReviewDeletionsByPageOwnership  mergedAnalysis  splitAnalysisInputs
projectUtteranceToRanges  assertOutputSize  normalizedUtterances  normalizedWord
addressableGaps  normalizedDeletions
```

从函数名还原的流程：

```
① 归一化    normalizedUtterances / normalizedWord / addressableGaps
            → utterance(ordinal,startMs,endMs,speaker,words) + word(unitId,text,startOffsetMs,durationMs) + gap(unitId,startMs,durationMs,before/afterUnitId)

② 分页      cleanupAnalysisPages / splitAnalysisRange{ByDuration,ByUnitCount}
            / splitAnalysisPieceByInputBudget / analysisRequestReserveTokens
            → 按 token 预算 + 时长 + 单元数三维切页，每页带 pageIndex/pageCount

③ 边界上下文 pageWithBoundaryContext / compactBoundaryContext / readOnlyBoundaryUtterance
            → 每页附前后各 ≤6 条只读句段（不含可执行 ID）

④ 结构事实  exactAdjacentRepeatRuns / normalizedExactRepeatText（NFKC + 去空白逐字相等）
            terminalUtteranceEvidence（末句是否闭合 + 片尾 gap）
            → 这些是 Processor 给的事实，模型不得质疑

⑤ 语义单元  semanticUnitsResult（调 organize_semantic_units）
            → 输出 unitEnds（只给末词 ID，单元起点自动衔接）

⑥ 删除候选  deletionValidationResult / normalizedDeletions / partitionReviewDeletionsByPageOwnership
            → pauseDeletions(只 gapUnitId) + spokenDeletions(startUnitId,endUnitId,reasonCode)

⑦ 保留项复审 retainedReviewResult / pagedRetainedRuns（对"拟保留"的重复/水词再查一遍）

⑧ 预算守卫  assertOutputSize / analysisAssetSlice / mergedAnalysis

⑨ 产出      compiledCleanup / finalizeXmlCleanup / xmlDataPage
            → 转成 XML 编辑计划，交 DraftEditing 落草稿
```

配套模块：`xml-edit-plan.mjs`(9.6KB)、`xml-semantic-units.mjs`(11.3KB)、`xml-review-pages.mjs`(8.8KB)、`xml-repetition.mjs`(5.6KB)、`topic-cut.mjs`(5.7KB)、`topic-protocol.mjs`(8.4KB)、`draft-input.mjs`(8.3KB)、`draft-xml-syntax.mjs`(1.4KB)。

---

## 4. 三个核心 prompt 的规则（原文摘要）

### 4.1 `review-deletions.md` —— 高召回候选规划器

**角色定位**（原文）：
> 你是口播剪辑的高召回候选规划器……下游独立终审器会结合局部拼接上下文逐项决定删留；你不能在候选阶段代替终审器要求"确定可删"。你只提出有局部证据的候选，不计算时间、不改写台词、不输出原文。**最终成片只能是原始 ASR 的有序子集**：禁止通过删除计划暗示增词、改词、转译、重排或拼接不同表达。

**输入协议**（`studio.edit.speaker-cut.analysis.v14`）：

| layout | 字段 | 规则 |
|---|---|---|
| `utterance` | `utteranceOrdinal,startMs,endMs,speaker,words` | 句段正文 = words 的 text 顺序连接，不重复传全文 |
| `word` | `unitId,text,startOffsetMs,durationMs` | 真实起点 = 所属 utterance.startMs + startOffsetMs |
| `gap` | `unitId,startMs,durationMs,beforeUnitId?,afterUnitId?` | **gap 是至少 300ms 且不覆盖 spoken word 的权威结构事实** |
| `exactRepeat` | `startUtteranceOrdinal,endUtteranceOrdinal` | 脚本按 NFKC、去空白后逐字相等得到的连续句段闭区间；每个 run 只保留一个完整实例 |
| `terminal` | `utteranceOrdinal,trailingGapId,trailingGapDurationMs` | 本页覆盖素材尾部时出现，必须单独审计末句闭合与片尾 gap |
| `boundaryContext` | `side(previous/next),text,speaker` | 每侧 ≤6 条，**不含可执行 unit ID，不得据此生成删除范围** |

**输出协议**（`review-deletions.v5`）：两个数组，`pauseDeletions[gapUnitId]`、`spokenDeletions[startUnitId,endUnitId,reasonCode]`。

**关键约束**：
- 删除范围**永远不得跨 asset**（同一素材的不同片段实例不能共用删除地址）
- 失败重录候选最多覆盖 **3 个连续 utterance**，跨句时必须首句首词到末句末词
- 短 unit ID 作用域 = `analysisId + pageIndex`
- 标签 `<sil>/IM/RM/C` 不在输入里，不得臆造声学分类

**判断原则**（原文）：
> 长 gap 只证明没有 ASR word，不能单独证明左侧表达被废弃；必须阅读 gap 右侧及 boundaryContext，若右侧继续补全左侧的主谓宾、数量、条件、因果或列举，则只审计 gap 和最小水词。**只有后文明确放弃旧结构并重新开句、切换话题**，或真实 terminal 后已无后文，才可把未完成 spoken 内容提为候选。

> 用户原始意图只是"剪口播/精剪口播"且没有其它内容选择要求时，启用标准口播清理，审计无意义犹豫、明显无效停顿、相邻重复、口误和失败重录；**它不授权主题删减、观点压缩或情绪改写**。

### 4.2 `organize-semantic-units.md` —— 语义单元边界

**核心原则（原文）**：
> **试说边界优先于句子完整性**：前一次说到一半又从头开始，应在新起点前结束前一片段，不能为凑成完整句把两次尝试装进同一单元。

原文例子：
```
"我们准备在／我们准备下周上线"   → 前段"我们准备在"独立为失败尝试
"我们准备在／下周上线"           → 是继续补全，属同一次讲法
```
> 区别来自**是否重新建立表达**，不是停顿多长、字数多少或是否换了 ASR 行。

输入用 XML：`<editable>` / `<readonly>` / `<asset id="aN">` / `<asr_sentence id="asr_sN">` / `<word id="wN">` / `<pause duration_ms>` / `<splice/>` / `clipped="true"` / `<unaddressable>`。
输出 `semantic-unit-plan.v6`：**只输出 `unitEnds`（末词 ID 数组）**，起点自动衔接，严格递增，每个 partitionRange 的 to 必须覆盖。

### 4.3 `review-fillers-pauses.md` —— 局部初审

**停顿阈值（原文）**：
> Query 有阈值就按其要求；**未给阈值时 >2000ms 或真实首尾长静音是无效停顿强证据，普通 300–1000ms 自然换气通常保留**。

**删词验证法（原文）**：
> 每处拟删都比较删除前与删除后的实际原词：谓语及其宾语是否仍表达同一动作／关系，可能性、否定、程度、条件和因果是否仍在，指代是否仍有对象。**能靠常识猜回意思不等于原声完整**；删除使两个名词直接相接、只剩话题没有陈述，或丢失比较／区别关系，均不能标为 filler。

> 不能借 misspeak 把完整解释压缩或重选为另一套讲法。

---

## 5. 完整数据流

```
用户右击 → 智能剪口播
   ↓
① ASR            本地 ONNX（asr-model-encoder/decoder/punc，见 MODELS-AND-LOCALIZATION.md）
                 → sentences + words(带 start/duration)
   ↓
② 草稿事实        DraftQuery / draft extract → asset 切片、playback.speed、已有 splice
   ↓
③ analysis 归一化  normalizedUtterances/Words/Gaps → analysis.v14（分页 + 边界上下文）
   ↓
④ 语义单元        LLM: organize_semantic_units → unitEnds
   ↓
⑤ 删除候选        LLM: review_deletions → pauseDeletions + spokenDeletions
   ↓
⑥ 重复/水词双检   LLM: review_repetitions / review_fillers_pauses（初审）
                 → review_retained_*（保留项复审）
   ↓
⑦ 主题模式（可选） recall_topic_units → compose_topic_manuscript → review_topic_manuscript
   ↓
⑧ 编辑计划        xml-edit-plan / xml-semantic-units → Selection / XML patch
   ↓
⑨ 落草稿          DraftEditing / lyra segment remove+time-range（主轨 ripple 自动补位）
   ↓
⑩ 面板刷新        TranscriptEditViewContainer.qml 绑定草稿 texts + subtitle_recognize 结果
                 → 左边弹出区域显示逐句文字、删除线、保留/移除状态
```

**面板文字的来源**：不是单独的数据源，就是**草稿里的 `materials.texts` + `subtitle_recognize` 结果**。面板只是把这些绑定出来显示，所以删改后草稿一变，面板文字就跟着变。

---

## 6. 复刻要点（要自己做一套的话）

| 环节 | 关键设计 |
|---|---|
| ASR 后处理 | 必须产出 **sentence + word 两级带时间**，且 word 用短 ID（`wN`）寻址 |
| 结构事实 | gap ≥300ms、NFKC 去空白逐字相等的 exactRepeat、terminal 片尾 gap —— **这三类由脚本算，不给模型判断** |
| 分页 | 按 token/时长/单元数三维切，每页带前后只读上下文（≤6 条），跨页不可执行 |
| 候选 → 终审分离 | 高召回候选（模型）+ 独立终审（再看拼接上下文）——**两阶段，不是一个 prompt 解决** |
| 寻址 | 删除只引用 `unitId`，不输出时间戳、不复述正文（避免模型算错时间） |
| 安全边界 | 不跨 asset、失败重录 ≤3 utterance、成片必须是原 ASR 的有序子集 |
| 阈值 | 停顿 >2000ms 判无效、300–1000ms 保留（默认值）|

---

## 7. 文件位置

```
技能包（明文，可直接读）
User Data\custom_agent\user-data\remote-skills\current\skills\studio.edit.speaker_cut\
  ├─ SKILL.md
  ├─ model-tasks.json
  ├─ model\review-deletions.md 等 10 组
  └─ scripts\lib\cleanup.mjs 等 30 模块

面板 QML（路径名，内容在 VECreator.dll 的压缩段）
qrc:/TextEditor/Views/TranscriptEdit/TranscriptEditViewContainer.qml
```

> 注：`next\skills\` 下同一份技能的 mtime 是 2026-11-24 15:43（比 `current` 的 13:05 新），说明当天灰度过一版。