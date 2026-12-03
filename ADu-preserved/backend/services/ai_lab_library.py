"""AI 工坊素材库 — playground 产物统一落到用户素材目录,分类存放。

产品约定(2026-06 方案 A 重定位):工坊生成的素材不再散落在
``app_data_root()/videos|images`` 和 ``cache/<provider>/``(用户找不到的
应用数据目录),而是统一进用户设置的「工程素材保存目录」(projects_root,
默认 ``~/Movies/ADu Director Assets``)下的分类文件夹:

    <projects_root>/AI 工坊/视频/   — 文生 / 图生视频(云端模型下载落地)
    <projects_root>/AI 工坊/图像/   — 文生图(各 provider 统一)
    <projects_root>/AI 工坊/配音/   — TTS 合成(带 collect 标志的请求)

(11-17:原来扫描这些目录的历史抽屉 /api/history 随 Playground 一起删了。)
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal

from services.app_paths import projects_root

AiLabKind = Literal["image", "video", "audio"]

_SUBDIR: dict[AiLabKind, str] = {
    "image": "图像",
    "video": "视频",
    "audio": "配音",
}


def ai_lab_root() -> Path:
    """工坊素材库根目录(不自动创建 —— 由首次写入的 ``ai_lab_dir`` 创建)。"""
    return projects_root() / "AI 工坊"


def ai_lab_dir(kind: AiLabKind) -> Path:
    """分类子目录,确保存在后返回。"""
    d = ai_lab_root() / _SUBDIR[kind]
    d.mkdir(parents=True, exist_ok=True)
    return d


__all__ = ["AiLabKind", "ai_lab_root", "ai_lab_dir"]
