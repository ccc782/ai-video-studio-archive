"""Windows 长路径的文件读写入口。

制作尝试目录位于用户数据目录深处，冻结的引擎副本（runtime/packs、runtime/node_modules）
再叠加七八十个字符的相对路径，整条路径会超过 Windows 默认的 260 字符上限（MAX_PATH）。
系统未开启 LongPathsEnabled 时，普通路径的 mkdir/open/stat 会报 WinError 3 或 206；
加上 \\\\?\\ 前缀的扩展路径不受此限制。只在真正做 IO 的调用处转换，记录、清单和
relative_to 仍使用原始路径，macOS/Linux 原样返回。
"""
from __future__ import annotations

import os
from pathlib import Path

_EXTENDED = "\\\\?\\"
_DEVICE = "\\\\.\\"


def io_path(path: Path) -> Path:
    """返回可用于文件读写的路径：Windows 上为扩展长度形式，其它系统不变。

    已带 \\\\?\\ 或 \\\\.\\ 前缀的路径原样返回；UNC 路径（\\\\server\\share）转为
    \\\\?\\UNC\\server\\share。扩展路径不会再被系统规范化，所以先用 abspath 统一
    分隔符并消去 . 与 ..。
    """
    if os.name != "nt":
        return path
    text = str(path)
    if text.startswith((_EXTENDED, _DEVICE)):
        return path
    text = os.path.abspath(text)
    if text.startswith("\\\\"):
        return Path(_EXTENDED + "UNC\\" + text[2:])
    return Path(_EXTENDED + text)
