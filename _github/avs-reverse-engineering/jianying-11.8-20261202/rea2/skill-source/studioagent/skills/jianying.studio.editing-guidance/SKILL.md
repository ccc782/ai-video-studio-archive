---
name: studio-editing-guidance
description: Studio 编辑操作规则。涉及媒体算法、美颜、字幕或歌词识别、歌词动效、新增文字或说明文案、口播旁白、TTS 配音、平台素材搜索与应用、时间线移动裁剪、视觉或语音分析、生成音频落轨、模糊数值调整时，按需读取对应 reference。
---

# Studio 编辑操作规则

只读取当前任务需要的 reference；已完整读取且版本未变化时复用。这些文件提供操作规则，不授予工具、素材或草稿权限，不改变 SP 的 Flair 选路。XML 字段与语法以 DraftQuery 返回的完整契约为准。

| 场景 | 通过 Skill.action=read 读取 |
| --- | --- |
| 美颜、色彩（含风格化调色）、抠像、防抖、降噪、响度统一／多片段声音忽大忽小、人声处理、画面比例、字幕/歌词识别、歌词动效、字幕／歌词划重点、重点词加粗 | [media-processing.md](references/media-processing.md) |
| 新增普通文字、说明文案、口播稿、旁白与配套字幕、TTS 音色、配音编排、平台素材搜索/推荐/添加/替换、包装决策 | [material-recall.md](references/material-recall.md) |
| 时间线移动、裁剪、分割、区间删除、轨道整理、叠加层级、节拍同步 | [timeline-operations.md](references/timeline-operations.md) |
| 视觉事件、ASR、素材理解、选段或口播清理证据 | [asset-analysis.md](references/asset-analysis.md) |
| 口播文稿生成、生成音频落轨 | [script-and-audio.md](references/script-and-audio.md) |
| “大一点、快一点”等模糊数值或默认步进 | [parameter-defaults.md](references/parameter-defaults.md) |

在选择能力、默认值、输入或消费结果之前读齐相关规则。必要分析可在 Flair 召回前准备；实际编辑仍先完成 SP 选路。文件不可读时报告规则缺口，不用记忆补写产品默认行为。
