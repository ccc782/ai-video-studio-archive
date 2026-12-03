---
name: 剪口播
skillId: jianying.studio.spoken_video_cut
version: 0.0.2
description: 对授权口播视频执行整项清理或内容剪辑，遵从用户删留与顺序要求；局部裁切或纯音频处理沿用原链路。
composition:
  requires:
    - jianying.studio.timeline_prepare
metadata: {category: editing}
---

# 剪口播

开始前加载 `jianying.studio.timeline_prepare`，公共规则由 Studio 包内依赖提供，只加载规则，不在加载时创建时间线。

先复用共用时间线准备规则，再读取实际召回的口播清理资源契约。保持用户指定片段范围和原声；按用户要求完成清理或内容剪辑，未获要求时不改变原意和顺序，不擅自新增字幕、BGM、旁白或包装。实际能力和参数以本次资源契约为准，不将所有任务固定为 cleanup_only。

使用真实 ASR 和资源要求的输入；已有有效证据按授权范围复用，不为本入口重复生成稿件或音频。通过 FlairAcquire/FlairRead 取得当前可用资源，不写死历史 unique_key。按现有 FlairExecute 契约在副本上执行，SDK/Host 负责候选和受管应用。

若任务还要求口播包装，剪辑成功后将真实结果时间线和授权范围交给口播包装 Skill，由它按单片段复制或多片段导出导入流程建立独立包装目标；保留剪口播结果，不强制沿用同一副本。仅剪口播时不主动追加包装。结果未知先核对；已应用结果不重复执行。按实际清理结果、时长和未完成事项交付。
