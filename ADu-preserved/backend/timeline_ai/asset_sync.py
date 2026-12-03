"""Phase 1 — 关联工程素材同步。

当 FinishingStudio 打开一个 voiceover / screenplay project 时，自动
拉取它的 sister 工程已生成的 shot mp4 + 元数据，让用户的素材箱不需
要手动 import。

核心 API（计划中，未实施）：

  list_related_assets(project_id) -> list[RelatedAsset]
    遍历 project.json 的 source_kind / popcut.shot_cards 等，找出所有
    "已渲染"且 mp4 文件还在 disk 上的 shot，返回结构化清单：
      [{shot_id, source_project, mp4_path, duration_ms, title, cover_path}]

  sync_to_finishing_assets(project_id, selected_shot_ids) -> list[Asset]
    把选中的 shot 转成 frontend Project.assets 里的条目，前端 setAssets
    后即出现在素材箱。包含双向 link 元数据，方便后续"回到分镜重生成"。

实施时机：当用户在 FinishingStudio 顶部点 "导入工程素材" 按钮时。
"""

from __future__ import annotations

# TODO V0.4.1+: implement
# - read voiceover/project.json + screenplay/popcut data
# - filter shots with non-null committed_clip_path / video history
# - return JSON for FE consumption
