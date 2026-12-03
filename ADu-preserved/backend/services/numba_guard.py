"""numba 能不能用，先在子进程里试一次（B261117-10）。

签名发布版的随包 Python 是 hardened runtime、且没有 JIT 权限（entitlements 为空）：``import numba``（llvmlite 申请
可执行内存）时系统直接 SIGKILL（"Code Signature Invalid"）整个进程，没有 Python 异常可接。librosa 依赖 numba，所以
任何 ``import librosa`` 在那样的环境里都会把调用它的进程杀掉：参考视频分析、节拍检测、VLOG 导入音乐都是。

这里先用子进程探测（被杀的是子进程，不是我们）；不能用就让调用方走「不用 librosa」的路，而不是整个进程没了。
正式修复是把随包 Python 签上 allow-jit（整包）；这是它之前和之后都无害的保护。
"""
from __future__ import annotations

import os
import subprocess
import sys
import threading

_lock = threading.Lock()
_result: bool | None = None
_reason = ""


class NumbaUnavailable(RuntimeError):
    """The analysis libraries (numba → librosa) cannot run on this computer (the system stops them)."""


MESSAGE = "节拍和音乐分析在这台电脑上用不了（系统拦住了分析库）"


def usable() -> bool:
    """True when ``import numba`` works in a child process of this interpreter (asked once per process)."""
    global _result, _reason
    forced = os.environ.get("ADUDIR_NUMBA")
    if forced in ("1", "ok", "on"):
        return True
    if forced in ("0", "off"):
        _reason = "ADUDIR_NUMBA=off"
        return False
    with _lock:
        if _result is None:
            try:
                done = subprocess.run([sys.executable, "-c", "import numba"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                      stderr=subprocess.DEVNULL, timeout=120, env=os.environ.copy())
                _result = done.returncode == 0
                if not _result:
                    _reason = f"exit {done.returncode}"
            except Exception as exc:  # noqa: BLE001 — a probe that cannot run is as good as numba not working
                _result = False
                _reason = f"{type(exc).__name__}: {exc}"
    return bool(_result)


def reason() -> str:
    return _reason


def require() -> None:
    if not usable():
        raise NumbaUnavailable(f"{MESSAGE}（{_reason}）")


class _LazyLibrosa:
    """``librosa`` as a module that is imported (after the check) on first use, never at import time."""

    def __getattr__(self, name: str):
        require()
        import librosa as real  # type: ignore[import-untyped]
        return getattr(real, name)


librosa = _LazyLibrosa()
