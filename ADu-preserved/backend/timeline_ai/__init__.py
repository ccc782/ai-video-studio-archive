"""Timeline AI services for the Finishing Studio (V0.4.0+).

把"AI 内容感知"的能力集中到这一层，避免散落到 voiceover_handler /
popcut_handler / 时间线 service。所有 timeline AI 入口走这里：

  • subtitle_engine  — 自动多语种字幕
  • bgm_engine       — 自动 BGM + duck envelope
  • quality_detector — AI 精剪：素材质量 (黑屏/模糊/静止) + 重复素材
  • metadata_engine  — 发布元数据生成（标题/描述/标签/章节）

每个子模块都是无状态的纯函数集合（输入数据 → 输出数据），方便测试 +
被 finishing handler / 路由层组合调用。

设计原则：
1. 复用 voiceover_handler / popcut_handler 已有的 ASR / 翻译 / TTS
   service —— 不重复造轮子
2. 不持有 LLM / 模型实例，由调用方注入（Service Protocol 模式）
3. 输入数据是时间线的 clip / track 数据结构（来自 frontend
   Project.timelines）；输出是新的字幕轨 / BGM envelope / 建议标记
"""
