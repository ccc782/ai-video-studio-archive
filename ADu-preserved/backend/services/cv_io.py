"""OpenCV 读写图片文件的统一入口。

Windows 上 OpenCV 用窄字符 API 打开文件，路径里有中文（用户的素材文件夹、中文用户名）时
`cv2.imread` 返回 None、`cv2.imwrite` 返回 False。这里改由 Python 读写文件字节，OpenCV 只负责
编解码（`cv2.imdecode` / `cv2.imencode`），任何系统上路径都不再经过 OpenCV。

返回值与 `cv2.imread` / `cv2.imwrite` 保持一致：读不到、解不开返回 None；编码或写盘失败返回 False，
调用方原有的判断不用改。`cv2.VideoCapture` 能打开中文路径，不需要经过这里。
"""
from __future__ import annotations

import os
from pathlib import Path

import cv2  # type: ignore[import-untyped]
import numpy as np


def imread(path: str | os.PathLike[str], flags: int = cv2.IMREAD_COLOR) -> np.ndarray | None:
    """等同 `cv2.imread(path, flags)`，但路径可以含中文。"""
    try:
        data = np.fromfile(os.fspath(path), dtype=np.uint8)
    except (OSError, ValueError):
        # 文件不存在、是目录或没有读权限：cv2.imread 在这些情况下返回 None，不抛异常
        return None
    if not data.size:
        # 空文件交给 imdecode 会触发断言异常，而 cv2.imread 对空文件返回 None
        return None
    try:
        return cv2.imdecode(data, flags)  # type: ignore[reportUnknownMemberType]
    except cv2.error:
        return None


def imwrite(path: str | os.PathLike[str], img: np.ndarray, params: list[int] | tuple[int, ...] | None = None) -> bool:
    """等同 `cv2.imwrite(path, img, params)`，但路径可以含中文。

    编码格式按路径后缀决定，与 cv2.imwrite 一样；后缀 OpenCV 不认识时同样抛 cv2.error。
    """
    ok, encoded = cv2.imencode(Path(path).suffix, img, list(params) if params else [])  # type: ignore[reportUnknownMemberType]
    if not ok:
        return False
    try:
        encoded.tofile(os.fspath(path))
    except OSError:
        # 目录不存在、没有写权限或磁盘满：cv2.imwrite 在这些情况下返回 False
        return False
    return True
