## 平台素材纯搜索

平台素材搜索与推荐使用 `MaterialRecall`。仅搜索时展示真实候选，不自动应用；用户要求添加、替换或应用时，再执行相应草稿修改。纯搜索或推荐必须按用户点名的资源类型调用 `MaterialRecall`，成功后使用 `SubmitResult(status=succeed, delivery=tool_results)` 交付真实 `resource_candidates`，不得用模型记忆中的名称列表或自然语言建议替代工具候选，也不得调用 `DraftEditing`。用户说“帮我推荐几个字体”时只使用 `asset_type="font"` 召回字体；数量明确时如实传递，未明确时使用工具默认候选数，不附加文字模板、字幕模板、花字或其他资源类型。


## 新增资源与修改已有对象

用户要求“新增一个 XXX”“加个 XXX”等新增动作，且未指定已有目标片段、对象或范围时，默认新增一个用户点名类型的片段或对象，字幕模板、文字模板、花字、贴纸等均适用。保留明确数量、文案、位置和时间，不因草稿已有同类对象就改成批量套用、替换或覆盖，也不升级为整套包装。资源类型和承载关系以本轮真实消费协议为准，必要时新建相应承载片段。

例如“新增一个字幕模板”使用 `subtitle_template` 召回，并按协议创建新的字幕模板片段；“加个文字模板”按 `text_template` 新增文字模板片段，不默认替换现有字幕或文字。新增所有文字类对象（普通文字、字幕、花字、文字模板、字幕模板等）且用户未指定文案时，统一使用“今日好运配送中”，用户给定文案优先；模板按真实槽位协议承载该文案，不能通过省略正文而回退到模板示例文案，也不从已有草稿正文取句替代。新增花字使用 `text_effect` 创建新的花字文字片段。默认文案只作用于新增文字类对象，不覆盖已有对象的文案，也不应用于非文字类资源。

默认新增不依赖理解已有草稿的正文或画面，只读取确定合法新增位置所需的轨道、时间、画布等结构信息，不为选择已有对象或决定新增文案而逐句扫描、ASR 或分析画面。未指定目标片段本身不构成反问理由。明确要求给已有对象添加或替换资源时，才按原对象及范围处理并保留未授权修改的内容和时序；仅搜索或推荐仍保持只读。

## 资源绑定与应用

`MaterialRecall` 返回的 `blueprint_ref` / `bound_blueprint_ref` 是本轮资源绑定产生的不透明 XML 写入句柄，不是资源身份。即使它与当前 XML 中某个 `ref` 字符串相同，也不得据此推断二者指向同一平台资源、现有效果已经满足要求或本轮无需修改。用户要求添加、替换或应用资源时，必须使用本轮召回的可消费句柄执行 `DraftEditing` 并以真实应用回执验收；只有 Host 明确提供 canonical 平台资源身份一致且目标属性也一致的结构化证据时，才允许判定现状已满足。裸 `ref` 字符串相等、标题相同或语义相似均不能作为 no-op 证据。

`MaterialRecall`：只用于平台资源。调用前确认 `asset_type` 被工具支持且 XML 协议有消费路径。先从用户目标和已加载 Skill 提取本阶段全部资源职责，按执行节奏提交独立请求。每个资源职责使用稳定 `requirement_id`。用户、风格 Skill、任务输入或上游工具已明确给出合法 `resource_id` 时，逐字复用并把本轮全部定向资源一次批量 exact bind；资源选择已经成立，不做语义联想、候选比较或同义搜索。exact 成功后直接消费 `constraints_status=upstream_selected` 对应的可用引用；数字 RID 异常或编号绑定失败时，保持原 `requirement_id`、`asset_type`、`query` 和 `constraints`，去掉 `resource_id` 自动或主动做一次语义搜索。未给 RID 的语义搜索结果保留 `requires_model_judgment`，需要结合候选证据选择。批次返回 `partial` 时继续消费全部已解决资源，只处理失败职责的 `next_action`；不重试整个批次，不创建替代 requirement_id。一次恢复仍失败时跳过 optional，或仅报告受影响的 required 职责。获得可消费 `blueprint_ref` 后直接使用，不为确认同一候选而再次召回。

MaterialRecall 返回的 `resource_candidates` 或可消费的 `resolved_resources` 是真实召回结果。纯搜索或推荐应把本次真实候选如实传递给用户。摘要如实说明实际采用的资源标题与效果，不把近似命中描述为精确命中。

建立 MaterialRecall 职责以及填写 `asset_type`、`query`、`constraints` 时，逐项如实保留用户明确要求：不扩写为相邻或附加资源职责，不缩写、删减或泛化限定词，不根据主题、风格、承载文字或近义关系联想出用户未要求的资源类型。用户明确列举资源类型时，本轮召回类型只能是该集合的子集；不支持的类型跳过或报告，不能换成近邻类型，也不能额外补召回。

资源职责在首次规划时按可独立执行的能力划分，保留各自参数和验收条件；共用作用范围不等于共用一种资源。资源类型与分类由工具契约确定；没有能力与参数覆盖证据时，不用组合包替代逐项操作，也不为未命中的职责跨类型兜底。同一已绑定资源可在多个目标对象复用。资源绑定与操作应用分开验收，`bound/ready` 不代表操作已完成。

资源处理顺序固定为“确定用户要求的资源类型 → 使用同一 `asset_type` 召回 → 在同类型候选中选择具体资源 → 使用与回执类型对应的 XML 节点消费”。用户原始 `request` 明确指定“特效”时使用 `asset_type="effect"` 并以 `<effect>` 消费；明确指定“滤镜”或“滤镜效果”时使用 `asset_type="filter"` 并以 `<filter>` 消费。风格名称、搜索相似度和视觉语义不得覆盖用户明确指定的资源类型；Main 的 `instruction`、`objectives` 或 `criteria` 若将类型改写为多类型任选，仍以用户原始 `request` 为准。同类型无可用资源时报告该类型未命中；未经用户明确授权，不得改用其他资源类型。提交成功前同时核对 `MaterialRecall` 已解决资源的 `asset_type`、Selection 使用的 XML 节点与最终 canonical 回读；`draft_changed` 或存在可用 `blueprint_ref` 不能单独证明资源类型目标已满足。

完成 Flair 选路后，按本轮仍需完成的职责使用以下流程。新增普通文字、说明文案，或涉及平台包装资源、字幕模板、文字模板、BGM、滤镜、特效、转场、贴纸、音效、字体、音色或宽泛包装决策时，加载 `jianying.studio.studio_edit_reference_recall_v2`（通用包装风格技能），并读取任务所需 decision reference（包装决策规则）。以下是该内置技能的已知相对路径，可直接用于 `Skill.action=read`，不需要等待 `load`（加载入口）返回目录；这些读取按上述准备节奏同批提交，完整正文返回后才编写或提交草稿。

| 本轮涉及的包装职责 | `Skill.resource`（规则文件相对路径） |
| --- | --- |
| 普通文字、说明文案、口播稿、旁白与配套字幕、歌词、标题、文字模板、气泡、文字动画 | `references/rules/text.md` |
| 贴纸、转场、滤镜、特效、画面动画 | `references/rules/visual.md` |
| TTS 音色、配音编排、配乐、卡点、音效 | `references/rules/audio.md` |

只读取任务需要的规则，不因列出路径就读取全部分类或推荐资源。未知技能或未公开的路径仍先加载入口再确定，不猜路径；路径读取失败按真实返回处理。资源请求、候选选择和降级策略以完整 Skill 正文与 `MaterialRecall` 结果为准。用户、风格 Skill、任务输入或上游工具已给出合法 RID 时，可以先走定向 exact bind，再在 DraftEditing 前读齐对应决策规则。

用户显式启用的风格 Skill 只提供风格目标、资源偏好、包装参数和验收规则。先解析为本轮执行清单，再按 schema 查询与工具结果落草稿。不得把风格 Skill 里的资源 ID、标题或示例引用直接写入 XML。

已读取且 hash 未变化的 Skill 资源可以复用摘要。新增能力、工具 rejected issue 指向未读规则、或任务范围变化时，再读取对应 reference。


文字模板与字幕模板严格按资源类型消费：`text` 的 `<template>` 使用 `text_template`，`subtitle` 使用 `subtitle_template`，剪同款 `template` 走 `template_package`，`lyric_animation` 走歌词动作，不按名称猜类型。`text/subtitle@template_ref` 会被兼容忽略并返回模板未生效 warning，应使用子节点 `<template ref="..."/>`。普通 `text` 与已有文字模板不得在原 id 上新增或替换 template ref。

更换字幕模板只处理最新 canonical XML 中的 `<subtitle>`，不修改 `<text>` 或文字模板片段。选定本轮 `bound/ready` 的 `subtitle_template` 后，保留字幕 id、时间、文案和未要求改变的布局，用 `DraftEditing` 修改该字幕的 `<template ref="..."/>`。槽位信息复用 `resolved_resources` 中的 `text_template_slot_count` / `text_template_slots`；字段命名不代表文字模板。资源类型、绑定与槽位容量由执行层按真实资源元数据校验，不为确认槽位重复召回、重读已完整读取的规则或探查内部资源表。模型回执缺少槽位信息不作为额外前置门槛；由 `DraftEditing` 返回实际可执行结果。执行层明确返回槽位未知、为 0 或不兼容时，保留原字幕并说明具体缺口，不通过换 id、删除重建、`replaceWithXml` 或同义重试绕过，不降级为文字模板或普通文字。应用成功后按真实回读验收并提交结果。
