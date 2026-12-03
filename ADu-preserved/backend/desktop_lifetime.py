"""后端的生命期跟随启动它的桌面主进程。

桌面主进程启动后端时把自己的 PID 放在 ADUDIR_PARENT_PID 里。主进程崩溃或被强杀（任务管理器、覆盖安装）时来不及
结束后端，后端和它启动的 ffmpeg、git、辅助 Python 就会一直留着，占着安装目录里的程序，下次覆盖安装也关不掉它们。
所以后端自己：

- 开一个守护线程等主进程退出，等到就立即退出。Windows 上用 OpenProcess + WaitForSingleObject 阻塞等待，不占 CPU，
  也不受 PID 复用影响（句柄指向的是那个进程本身）；其他平台每隔一会儿用 kill(pid, 0) 探测一次。
- 在 Windows 上把自己放进一个 KILL_ON_JOB_CLOSE 的 Job：后端不论因为什么结束，内核都会连带结束它的子孙。
  其他平台不做这一步。

没有这个变量（开发时单独运行后端、测试）就什么都不做，后端照常一直运行。
"""
from __future__ import annotations

from collections.abc import Callable, Mapping
import logging
import os
import threading
import time
from typing import Any

logger = logging.getLogger(__name__)

PARENT_PID_ENV = "ADUDIR_PARENT_PID"
# 非 Windows 平台探测主进程的间隔：主进程不在后最多晚这么久退出，同时几乎不占 CPU
POSIX_POLL_SECONDS = 1.5

_SYNCHRONIZE = 0x00100000
_INFINITE = 0xFFFFFFFF
_WAIT_FAILED = 0xFFFFFFFF
# OpenProcess 对已经不存在的 PID 报这个错误
_ERROR_INVALID_PARAMETER = 87

# 进程存活期间一直持有，不能关闭：关闭句柄就会结束 Job 里的所有进程
_job: list[Any] = []


def desktop_parent_pid(environ: Mapping[str, str]) -> int | None:
    """环境变量里的主进程 PID；没有、不是正整数或者就是自己时返回 None（不监视）。"""
    raw = (environ.get(PARENT_PID_ENV) or "").strip()
    if not (raw.isascii() and raw.isdigit()):
        return None
    pid = int(raw)
    if pid <= 0 or pid == os.getpid():
        return None
    return pid


def _windows_parent_waiter(pid: int) -> Callable[[], None]:
    """打开主进程的同步句柄，返回一个阻塞到它退出为止的函数；主进程已经不在时返回立即结束的函数。"""
    import ctypes
    from ctypes import wintypes

    kernel32: Any = getattr(ctypes, "WinDLL")("kernel32", use_last_error=True)
    open_process = kernel32.OpenProcess
    open_process.argtypes, open_process.restype = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD], wintypes.HANDLE
    wait = kernel32.WaitForSingleObject
    wait.argtypes, wait.restype = [wintypes.HANDLE, wintypes.DWORD], wintypes.DWORD
    handle = open_process(_SYNCHRONIZE, False, pid)
    if not handle:
        error = getattr(ctypes, "get_last_error")()
        if error == _ERROR_INVALID_PARAMETER:
            return lambda: None
        raise OSError(error, f"OpenProcess 失败（Windows 错误 {error}）")

    def block() -> None:
        if wait(handle, _INFINITE) == _WAIT_FAILED:
            error = getattr(ctypes, "get_last_error")()
            raise OSError(error, f"WaitForSingleObject 失败（Windows 错误 {error}）")

    return block


def _posix_alive(pid: int) -> bool:
    # 只在非 Windows 平台调用：Windows 上 os.kill(pid, 0) 是 TerminateProcess，会把主进程结束掉
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def posix_parent_waiter(pid: int, *, alive: Callable[[int], bool] = _posix_alive,
                        parent: Callable[[], int] = os.getppid, sleep: Callable[[float], object] = time.sleep,
                        poll: float = POSIX_POLL_SECONDS) -> Callable[[], None]:
    """非 Windows 平台：返回一个轮询到主进程不在为止的函数。

    后端是主进程的直接子进程时，被过继（getppid 变了）也算主进程已退出：已退出但还没被回收的主进程对
    kill(pid, 0) 仍有应答。经过包装程序启动时直接父进程不是主进程，只看 kill(pid, 0)。
    """
    direct = parent() == pid

    def block() -> None:
        while alive(pid) and (not direct or parent() == pid):
            sleep(poll)

    return block


def parent_waiter(pid: int) -> Callable[[], None]:
    return _windows_parent_waiter(pid) if os.name == "nt" else posix_parent_waiter(pid)


def watch_parent(block: Callable[[], None], on_parent_exit: Callable[[], None]) -> None:
    """等 `block` 返回（主进程已退出）后调用 `on_parent_exit`；等待本身出错时后端继续运行，不能因此误退出。"""
    try:
        block()
    except OSError as exc:
        logger.warning("等待桌面主进程时出错，后端不再随它退出：%s", exc)
        return
    on_parent_exit()


def _leave_now() -> None:
    # 主进程已经不在，没有人再读后端的输出，也没有人等它收尾；正常的关闭流程可能卡在已断开的管道或网络上
    os._exit(0)


def _contain_descendants() -> None:
    from services.motion_template_service.process_windows import contain_current_process

    try:
        _job.append(contain_current_process())
    except OSError as exc:
        logger.warning("无法把后端放进 Windows Job，后端异常结束时它启动的程序可能留下：%s", exc)


def bind_to_desktop(environ: Mapping[str, str] = os.environ, *,
                    on_parent_exit: Callable[[], None] = _leave_now) -> bool:
    """让后端随桌面主进程退出（在启动任何子进程之前调用）。返回是否在监视主进程。"""
    pid = desktop_parent_pid(environ)
    if pid is None:
        return False
    if os.name == "nt" and not _job:
        _contain_descendants()
    try:
        block = parent_waiter(pid)
    except OSError as exc:
        logger.warning("无法监视桌面主进程（PID %s），后端不会随它退出：%s", pid, exc)
        return False
    threading.Thread(target=watch_parent, args=(block, on_parent_exit), name="desktop-parent-watch", daemon=True).start()
    logger.info("后端随桌面主进程（PID %s）退出", pid)
    return True
