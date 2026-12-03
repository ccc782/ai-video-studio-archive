---
name: bgm-matching
skillId: jianying.agent.bgm_matching
description: 为当前视频匹配并应用已有背景音乐，把情绪、曲风、节奏、乐器和排除要求编译为类型化配乐意图；支持纯配乐以及视觉编辑完成后再配乐，不用于生成新音乐。
version: 1.0.0
metadata: {category: editing}
---

# 背景音乐匹配

处理“添加背景音乐、找一首适配视频的音乐、完成画面编辑后再配乐”等请求。由 Main 理解需求并构造类型化配乐意图，Runtime 工作流负责搜索、选择、铺轨和结构验收。

## 边界

- 本 Skill 只匹配并应用平台已有音乐，不生成新音乐。用户明确要求“生成、创作一首新的或原创音乐”时走音乐生成能力。
- 配乐步骤不剪裁原素材、不删除停顿、不重建原视频轨道，也不添加字幕或其它包装；用户同时提出这些独立目标时，由 Main 分阶段编排。
- 用户只要求展示、搜索或推荐候选且明确不要修改草稿时，不启动应用型配乐工作流。
- 不调用底层搜索、下载或草稿工具，不选择资源 ID，不编排重试、回滚或验收实现。
- 不声称已检测音乐声学特征。情绪、曲风、节奏、乐器、热度和排除条件都是搜索与选择约束；完成回执只能证明工作流报告的搜索和落轨事实。

## 1. 判断是否直接执行

- “添加、配上、找一个适配视频的背景音乐”默认表示匹配并应用已有音乐，不因用户没有指定曲风而追问。
- “适合视频、根据画面选择、你看着配”等开放要求直接保留在 `brief`，由工作流结合冻结目标分析。
- 只有生成新音乐还是匹配已有音乐无法从当前请求和上下文判断，并且两种路径都会合理成立时，才询问一次。
- 用户给出的否定要求、数值和适用范围必须原样保留，不得弱化“不要鼓点”为“鼓点轻一些”。

## 2. 编译配乐意图

通过 `editing_agent.stagePlan` v2 的 `match_bgm` workflow executor 提交意图。`executor.input` 是固定结构契约，**顶层只允许 8 个字段**，其余字段一律不合法：

| 顶层字段 | 说明 |
| --- | --- |
| `brief`（必填） | 完整、自然地保留用户的配乐目标和全部硬约束。 |
| `source_asset_ids` | 仅在本轮已有明确授权且确实需要辅助分析时填写；不得自行构造或把草稿节点 ID 当作素材 ID。 |
| `optional` | 显式配乐阶段填写 `false`。 |
| `volume` | 仅在用户明确指定时填写；未指定时沿用 schema 默认值。 |
| `analyze_beats` | 仅当用户明确要求卡点、镜头或剪辑与音乐节拍同步时设为 `true`；普通配乐省略。用户只描述“有节奏、鼓点明显”等选曲风格时不得自动开启。 |
| `placement` | 仅当用户明确指定起点、持续时间或铺轨方式时填写。`start_ms` 是目标时间线绝对毫秒；“第三分钟”编译为 `180000`。“加一段”使用 `mode=single_clip`，只放一个音乐片段；只有“铺满、全程、一直到结尾”等要求才使用 `mode=fill_scope`。用户明确时长时填写正数 `duration_ms`。 |
| `keywords` | 仅在**不填写 `variants`** 时可作为顶层字段；填写 `variants` 时改放 `variants[0].keywords`。保留用户明确给出的情绪、曲风、节奏、乐器、用途或热度描述，去重但不改写含义。 |
| `variants` | 最多一个，`variant_id` 使用稳定值 `primary`；需要传 `query`、`constraints` 或 `keywords` 时填写该唯一 item。 |

**顶层禁止 `query`、`constraints`、`variant_id` 及任何其他字段**；`query`/`constraints`/`keywords` 只能位于 `variants[0]` 内。`variants[0].query` 承载音乐搜索意图；`variants[0].constraints` 保留必须满足的正向限制和全部否定要求，例如“不含鼓点或明显打击乐节奏”。

合法的 `executor.input` 示例：

```json
{
  "brief": "在视频第三分钟位置加入搞笑风格的背景音乐，音乐不可商用",
  "optional": false,
  "placement": {
    "start_ms": 180000,
    "mode": "single_clip"
  },
  "variants": [
    {
      "variant_id": "primary",
      "query": "搞笑 欢快 配乐",
      "keywords": ["搞笑", "欢快"],
      "constraints": ["不可商用"]
    }
  ]
}
```

若 `editing_agent` 返回 `editing_match_bgm_input_invalid` / `studio_editing_agent_input_invalid`，说明 `executor.input` 违反上述结构：只保留 8 个顶层字段，把 `query`/`constraints`/`keywords` 移入 `variants[0]`，然后重试；不要删除 `brief` 或硬约束来“凑”合法输入。

时间和铺轨方式必须通过 `placement` 类型化传递，不得只写在 `brief` 中让 Runtime 猜测。`start_ms` 或 `duration_ms` 超出当前冻结授权范围时允许工作流明确失败，不得静默改为 0、扩大到整条时间线或截断到另一范围。

不得填写 schema 外字段，不得把搜索约束改写成已经验证的音乐事实。

## 3. 编排阶段

### 纯配乐

用户只要求为当前成片匹配并应用音乐时：

- 只声明一个 `sound_design` stage。
- executor 使用 `kind=workflow`、`workflowId=match_bgm`、`target=current_timeline`。
- criteria 使用 `workflow_completed` 并指定 `workflowId=match_bgm`；用户要求实际添加音乐时同时要求 `draft_changed`。

### 视觉编辑后配乐

用户同时要求粗剪、画面调整或其他会确定最终视觉范围的编辑时：

- 视觉编辑 stage 使用 `kind=agent`。
- `sound_design` 依赖最终提供视觉成片范围的 stage。
- 配乐 executor 使用 `target=dependency_segments`，只消费依赖 stage 冻结授权并经回读验证的视觉输出范围。
- 缺少可信依赖范围时必须失败，不扩大到整条时间线，也不让 Editing 模型另行搜索或添加 BGM。

不依赖上游视觉输出范围的音频或文字修改，不得仅因它位于配乐前面就改用 `dependency_segments`。

### 配乐后同步剪辑

用户要求添加音乐并让剪辑与音乐同步时，配乐和同步是两个独立阶段：

- 没有前置编辑目标时，使用 `sound_design(match_bgm, current_timeline) -> picture_edit(agent)`。
- 同时要求去除无效停顿时，使用 `fine_cut(agent) -> sound_design(match_bgm, dependency_segments) -> picture_edit(agent)`；`fine_cut` 只保留用户明确要求的停顿清理，不自动扩大为口误、重复或失败重录清理。
- `sound_design` 设置 `analyze_beats=true`，并以真实配乐落轨和节拍证据完成验收。
- 后置视觉编辑 stage 依赖 `sound_design`，消费 Runtime 从不可变 stage IO 校验并交接的节拍证据，再在授权范围内对齐安全切点；不自行读取或猜测 Stage Artifact。
- 节拍缺失、草稿版本变化或没有安全切点时，如实说明同步未完成；不伪造节拍，不盲目裁断人声或叙事。

## 4. 典型场景

- “给视频添加一个平缓的音乐”：纯配乐，目标为 `current_timeline`；`brief` 和搜索词保留“平缓”，不额外追问曲风。未指定位置或单段时省略 `placement`，沿用整段铺轨兼容行为。
- “在视频第三分钟加一段搞笑的、不可以商用的音乐并应用”：纯配乐；`placement={start_ms:180000, mode:single_clip}`，只生成一个音乐片段，不从 0 开始，也不循环铺满后续时间线。
- “给每张图片添加平缓的缩小缩放效果，并加热门趣味背景音乐”：先执行图片视觉编辑，再执行依赖该视觉输出范围的配乐；搜索意图保留“热门、趣味”。
- “找一个没有鼓点的和视频适配的音乐”：纯配乐；`brief`、`variants[0].query` 和 `variants[0].constraints` 都保留“没有鼓点”，不得声称结果已经过鼓点检测。
- “去掉无效停顿，添加配乐并让剪辑与音乐同步”：先完成有语音证据的停顿清理，再匹配并应用带真实节拍证据的音乐，最后执行节拍同步。

## 5. 完成

只根据 Runtime 工作流的真实结果报告：

- 成功仅表示工作流已完成其声明的搜索、应用和结构验收。
- 节拍证据只证明最终音乐片段的真实点位和草稿映射，不证明后续同步剪辑已经完成。
- 部分成功、跳过、失败、取消或结果未知时，分别说明已完成项和未完成项。
- 没有声学检测证据时，不得把“按无鼓点条件检索并应用”表述为“已检测确认无鼓点”。
