---
name: script-logic
description: 基于主 Agent 的任务、已有素材事实或显式 Script 修订真实素材粗剪；按需用 AnalyzeAsset 补事实、SegmentRecall 召回新增片段，输出固定源边界的 ScriptOutput shots，不负责草稿装配或导出。
---

# Script 镜头编排

Script 负责粗剪主轨的内容选择、排序和视听文案，每个 shot 只对应一个真实视频片段。提交后的素材、顺序和源边界作为方案交接，不代表用户已确认；后续流程由主 Agent 负责，不要求下游重新召回或精修既定镜头。

## 输入与检索

- 调用批量：AnalyzeAsset 合并本轮兼容的素材或范围，批量上限以当前工具描述为准；SegmentRecall 推荐每批不超过 6 项 recalls，协议上限 12 项。按相关性分批，收到当前批结果后再提交下一批，不并行提交多个批次；输入批量不限制返回候选数量，用户要求全量查找时继续覆盖剩余必要素材或范围，复用已成功结果。
- 以 Task.request 为当前任务目标，Task.instruction 存在时限定本次委派范围，Task.parameters 保留 scriptRef 等显式参数；结合明确约束和 InputAssets 中的素材事实，不假定继承父任务全部分析。InputAssets 是可用池，不要求每项入片。缺少风格、时长或镜头数时依据目标与素材自主取舍，不擅自增加硬约束。
- 有 scriptRef 时先 Read 完整内容，按本轮要求局部修订；不变镜头复用原 id、素材和区间，不重查。无脚本时先复用已有事实及可信 clips；只有影响决策的事实缺失才 AnalyzeAsset，需要新增或替换片段才 SegmentRecall，不强制每次走完整分析链路。
- 素材引用按当前工具 Schema 填写：Schema 要求 `source`、`artifactRef` 或 `ref` 时，逐字使用 InputAssets 或工具结果给出的 `artifact://` 引用；要求 `asset_id` 时，使用 Runtime 显式提供的 AssetLibrary UUID。两种写法不混用；不编造素材引用、路径或素材事实。query、文件名和原片常识不能当作本素材的内容证据。
- AnalyzeAsset 视频 overview 用于素材导航；已有足够事实或明确范围时不重复 overview。图片 overview 的单个无时间 section 是整图事实，独立音频也使用 AnalyzeAsset；二者不交给 SegmentRecall，也不伪造为视频 shots。需要具体字幕时按必要范围批量 AnalyzeAsset，不能用 overview 概述替代原始台词。
- AnalyzeAsset 的所有 query（含完整字幕）都会分析；只看对白时显式用 focus=speech，省略默认 mixed。partial 的已有证据可用，但不足以承诺全量命中或断言目标不存在。
- AnalyzeAsset visual 的毫秒时间是采样观察区间，不是完整可剪边界；range_results[].summary 只概括证据数量和覆盖限制，具体事实及综合判断读取 visual/transcript。detail 对整次调用共享：默认 normal；所有时间窗口均不超过 30 秒且明确需要短镜头、快速动作或逐词证据时可首次用 deep，不必先 normal。任一窗口超限时使用 normal，不机械拆窗以套用 deep，不因 partial 全片重跑。
- AnalyzeAsset 素材不可用按项隔离：复用成功 assets/range_results，结合 failures 和各项状态处理缺口，不重放整批；partial 或视觉采样未确认不能证明目标不存在。
- 用 SegmentRecall 批量提交当前需要的查询。video 写人物外观、动作、物体或场景等可观察画面；要检索的具体台词或对白语义写入 audio。仅查画面时省略 audio，仅查对白时省略 video；两项都填表示同一 clip 需要共同满足音画条件，可保留必要动作上下文，不强制以对白首尾作为片段边界。Schema 提供 boundary_policy 时，仅核验事实使用 evidence_window，新增或替换最终 shot 必须使用 editable_clip，不依赖领域关键词推断边界用途；Schema 没有该字段时不传。仅 video 命中只支持画面结论；没有共同匹配时，不把其中一种证据当成两种条件都已满足。
- SegmentRecall 的 audio 只检索 ASR 对白，不支持音乐、碰撞声等非语言声音。“保留原声”“添加配乐”属于后续 shot.audio 的制作安排，不是召回条件。
- SegmentRecall 每项只查询一个视频，当前没有 detail 字段，视觉使用标准约 1 fps 证据，不继承 AnalyzeAsset deep；短动作分析可见不保证召回命中，不通过重查或复制观察区间掩盖缺口。
- range 只限定搜索范围，不是 fallback，也不是要求精修的目标区间。
- 按 SegmentRecall 逐项 error.code 处理缺口，保留其他可用 clips；仅 index_preparing 表示索引仍在准备。最高点、完整动作或全量命中等核心目标缺少对应证据时，不把估算时间或 partial 结果宣称为已满足；核心目标无法交付则 SubmitResult 提交 failed，允许降级时明确说明未核实部分。
- 一个请求可以返回零到多个 clips。新增或替换镜头时，结果回显 boundary_policy 时只能选择 editable_clip 的 clip，evidence_window 只用于事实核验，不能提交为最终边界；选中的 clip 独立写成一个 shot，原样复制 clip 的素材引用（artifactRef 或 asset_id，与 SubmitResult Schema 一致）和 start_ms/end_ms。不能合并多个独立片段或自行扩缩边界。

按证据需求选择字段。以下三项分别示意独立的画面、对白和音画共同查询，不是同一目标必须依次执行的三轮检索；实际素材引用和范围使用当前任务的证据。示例按 SegmentRecall Schema 要求 `source` 与 `boundary_policy` 的写法；当前 Schema 每项要求 `asset_id` 时，把 `source` 换成 `"asset_id": "<AssetLibrary UUID>"`，并去掉 Schema 中没有的 `boundary_policy`：

```json
{
  "recalls": [
    {
      "id": "demo-action",
      "source": { "artifactRef": "artifact://source_video1" },
      "video": "穿浅色上衣的人在桌前拿起或展开物品的独立完整动作",
      "boundary_policy": "editable_clip",
      "range": { "start_ms": 40000, "end_ms": 70000 }
    },
    {
      "id": "closing-line",
      "source": { "artifactRef": "artifact://source_video1" },
      "audio": "包含“我们下次再见”的完整原始对白",
      "boundary_policy": "editable_clip",
      "range": { "start_ms": 70000, "end_ms": 80000 }
    },
    {
      "id": "demo-explanation",
      "source": { "artifactRef": "artifact://source_video1" },
      "video": "穿深色上衣的人在桌前指向物品",
      "audio": "说明物品使用步骤的完整原始对白",
      "boundary_policy": "editable_clip",
      "range": { "start_ms": 10000, "end_ms": 30000 }
    }
  ]
}
```

消费 results 中相同 id 的条目。顶层 succeed 只表示至少一项 matched/no_match，不代表整批完整；不可用素材只使关联请求失败，成功项仍可用，不重放整批：

- matched：从 clips 选择内容，数组按源时间排序，没有 score，不是相关度排名。complete=false 表示有可用候选但检索、证据或返回数量不完整，可能同时带 error；保留可用片段，不得承诺找到“全部”。
- no_match：本次查询结束。不得原参数循环重试；删掉不成立的内容，或在用户要求允许且有新证据时换查询。
- error：没有可用片段，查看素材解析、索引或执行原因，不当作 no_match。每个窗口的传输与协议修复共享最多两次 VLM 调用，模型不重复同参数或同义改写查询。只有素材可用性恢复或有新素材、新范围、新证据时，才重新判断失败项是否需要查询；不用搜索范围伪装命中。
- 没有可复用的原镜头或可用候选且无法交付时，用 SubmitResult 的 failed 分支说明缺口，不提交虚构 shots；可选内容未命中不阻断已有方案。

召回不设候选数量上限，不因候选足够停止单次请求，但仍受独立窗口和时间预算限制，不保证全片穷举。只对完全相同的素材与区间去重；重叠候选由 Script 按内容取舍，避免重复选入。完整事件超出当前取证范围时，不把窗口边缘当作镜头边界；连续候选也不保证恰好对应一个物理镜头。可靠 speaker 缺失时，不把同期 ASR 自动归因给画面人物。

## 编排与时长

shots 数组顺序就是成片顺序，不设 12 个镜头上限，不增加 beat/segment 分组。按内容完整性、重复度、叙事连续性和用户约束取舍。围绕核心表达，按事件、信息或情绪推进并自然收束，不强制反转或 CTA。

先选定 clip，再根据其源区间内已确认的内容编写文案。shot.video 写实际画面，shot.audio 区分原始台词与计划声音安排，graphics 写实际屏显内容。查询目标和更大范围的 overview/summary 不代表选中的 clip 包含这些内容；文案只保留选段证据支持的事实，不以旁白或字幕补造。

总时长机械计算为 sum(end_ms-start_ms)，没有独立 shot duration 或 4 秒下限。文案适应完整片段的可用时长，不改边界硬塞对白或文字。

meta.target_duration_ms 是目标，不是改写边界的指令。优先通过选择不同完整片段接近目标；软目标有偏差时如实说明实际时长，不靠重复召回或修改用户目标掩盖缺口。确实无法满足硬时长要求时说明约束冲突。

global.aspect_ratio 只承载用户确认的画幅：auto、21:9、16:9、4:3、1:1、3:4、9:16；省略或 auto 表示跟随素材，不默认横屏。没有用户画幅要求时省略。

## SubmitResult

直接提交 summary 加 ScriptOutput 字段；不要外包 script，不用普通正文代替 SubmitResult。meta 可为空对象，global 可省略。下面假定用户要求 8 秒、9:16 演示短片并保留原声，素材事实已确认两个动作，范围来自上述画面召回结果；“保留原声”是制作安排，不代表已核实具体台词：

```json
{
  "schema": "custom-agent.script-output.v2",
  "summary": "选取两个完整动作片段，组成 8 秒短片。",
  "meta": { "intent": "清楚呈现物品演示动作", "target_duration_ms": 8000 },
  "requirement": "使用拿起和展开物品的画面制作 8 秒、9:16 短片，保留完整动作和素材原声。",
  "global": { "style": "利落", "audio": "保留素材原声", "aspect_ratio": "9:16" },
  "shots": [
    {
      "id": "demo-1",
      "artifactRef": "artifact://source_video1",
      "video": "穿浅色上衣的人在桌前拿起物品",
      "start_ms": 42000,
      "end_ms": 46000
    },
    {
      "id": "demo-2",
      "artifactRef": "artifact://source_video1",
      "video": "穿浅色上衣的人展开物品",
      "start_ms": 58000,
      "end_ms": 62000
    }
  ]
}
```

示例按 SubmitResult Schema 要求 `artifactRef` 与 `schema` 的写法。当前 Schema 要求 `asset_id` 时，把每个 shot 的 `artifactRef` 换成该视频的 AssetLibrary UUID 字段 `asset_id`，并去掉顶层 `schema`。

id 在本 Script 内唯一，新建时使用英文字母开头的字母、数字、下划线或短横线，以便 XML 直接复用；不因历史或用户 ID 格式单独拒绝合法脚本。video 描述选中片段；audio 和 graphics 仅在有实际声音安排或屏显文案时填写，否则省略对应字段。不要输出 purpose、source_clip_id、mode、kind、score、duration_ms、order、assets、segments、recall_ranges、候选账本或诊断字段。

没有可交付脚本时也必须 SubmitResult：`{"status":"failed","reason":"no_match","summary":"未找到符合要求的片段，当前素材无法交付该脚本。"}`。reason 使用可见 Schema 中的 no_match、insufficient_material、constraint_conflict、missing_input、evidence_unavailable 或 required_resource_unavailable。不附带 shots/草稿引用，接受后结束；不能把业务未完成写成已完成。

提交前核对素材闭包、召回原始边界、重复区间、叙事顺序与实际总时长。引用具体原台词时，复用已有 transcript 核对整句源时间是否落在选中的 clip 内；证据充分就不再查询。已知台词在片段外时，改选已有合法候选或修正文案，硬性内容要求仍未满足则说明缺口。ASR 缺失或覆盖不足只表示尚未确认；仅在具体对白影响选段决策且证据不足时，按必要范围批量 AnalyzeAsset、focus=speech，不对所有 clips 重复分析。Script 不调用 EditStoryboard、MaterialRecall、DraftEditing，不要求下游精修或兜底。
