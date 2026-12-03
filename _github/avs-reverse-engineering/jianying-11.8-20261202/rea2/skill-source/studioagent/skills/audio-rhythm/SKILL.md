---
name: audio_rhythm
description: 在用户明确要求音乐驱动或节奏表达时，为 Script 的镜头选择、排列和全局声音策略提供建议。
---

# 音频节奏

这是创作知识，不是工具执行器。

- 用可靠音乐或节奏证据影响已召回完整片段的取舍和排列，以及 global.audio。
- SegmentRecall.audio 只检索 ASR 对白，不用它检测音乐拍点或非语言声音；“保留原声”属于 shots[].audio/global.audio 策略，不是召回查询。
- 新增或替换 shot 的源边界来自所选 SegmentRecall clip，已有 Script 未修改镜头直接复用；不要新增 duration_ms、boundary 或要求下游微调切点。
- 不明确的拍点不写成固定执行参数。目标节奏与现有片段冲突时说明限制，不触发精修循环。
- 不产出节拍表、轨道参数、草稿指令或召回候选列表。
