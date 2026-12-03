---
name: audio_voice_first
description: 在用户明确要求人声优先，或脚本依赖口播、对白、采访时，为 Script 的人声保护和声音策略提供建议。
---

# 音频人声优先

这是 additive creative knowledge，不是 Agent 或 Tool 执行器。用于在 Script 阶段把人声优先需求转成 `shots[].audio` 和 `global.audio` 策略。

## 使用规则

- 复用已有可靠语音证据；缺失的对白事实通过 AnalyzeAsset transcript 了解。用户指定的时间窗只是分析范围，不能证明其中存在目标对白。
- 新增或替换对白镜头时，用 SegmentRecall.audio 检索视频 ASR 对白，并采用所选 clip 的原始区间；已有 Script 未修改镜头直接复用。“保留原声”或混音意图不作为召回查询。
- 只要脚本依赖口播、对白、采访或关键信息传达，就优先保护 intelligibility，而不是先追求音乐、音效或高密度切换。
- 没有可确认的人声证据前，不把具体降噪、混音、配乐音量或切换策略写成固定执行要求。

## 边界

- 不在 Script 阶段输出混音参数、波形标记或镜头切换计划。
- 不产出 Timeline、Storyboard 规划、草稿剪辑指令或召回候选列表。
