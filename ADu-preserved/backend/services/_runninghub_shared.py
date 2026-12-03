"""RunningHub 跨服务共用小件 —— 任务失败分类。

RunningHub 任务中途 FAILED(errorCode 805「工作流运行失败」)时,``failedReason`` 带
ComfyUI 节点异常详情。其中 **GPU 显存溢出**(``torch.OutOfMemoryError`` @
WanVideoSampler 等)是平台侧机器抽签问题:默认档跑在 24G 共享卡上,同机负载高就
炸,与我们的输入无关、**可重试** —— 且重试应升级 ``instanceType: "plus"``
(48G 显存独占,0.4 RH币/s,默认档 0.2 的 2 倍价)从根上消除 OOM。
其余 805(输入非法、节点缺资源等)是确定性失败,重试只会白烧钱,不重试。

photo_avatar(WanVideo2.1 multitalk)与 lipsync(InfiniteTalk)两个 RunningHub
服务共用本判定,保持口径一致。
"""

from __future__ import annotations

import logging
import time
import urllib.error
import urllib.request
from typing import Protocol

_logger = logging.getLogger(__name__)

_OOM_MARKERS = (
    "outofmemoryerror",       # torch.OutOfMemoryError / torch.cuda.OutOfMemoryError
    "out of memory",          # "CUDA out of memory. Tried to allocate ..."
    "cuda oom",
    "allocation on device",   # torch 新版 OOM 文案 "Allocation on device 0 would exceed ..."
)


def is_gpu_oom_failure(detail: str) -> bool:
    """失败详情(错误信息/failedReason JSON 串)是否为云端 GPU 显存溢出。"""
    low = detail.lower()
    return any(m in low for m in _OOM_MARKERS)


class _ResponseLike(Protocol):
    """urlopen 响应的最小面(with 语句 + read)。"""

    def read(self) -> bytes: ...
    def __enter__(self) -> "_ResponseLike": ...
    def __exit__(self, *exc: object) -> object: ...


class _OpenerLike(Protocol):
    """urllib OpenerDirector 的最小面(便于测试注入 fake)。"""

    def open(self, req: urllib.request.Request, /, *, timeout: float) -> _ResponseLike: ...


def open_direct_with_retry(
    req: urllib.request.Request, *, timeout: float, opener: "_OpenerLike",
    attempts: int = 3, retry_wait: float = 2.0,
) -> bytes:
    """``opener.open`` 读全量响应字节,**瞬态网络错误自动重试**(指数退避)。

    RunningHub 直连线路偶发 SSL UNEXPECTED_EOF / connection reset / 超时 —— 单发裸调
    会把跑了几十分钟的云端任务整个判死(实测:双人驱动第 20 分钟一次 SSL 抖动 →
    整侧报废重扣费)。URLError/TimeoutError/OSError 重试;**HTTPError 不重试**直接抛
    (4xx 语义错误重试无意义,交调用方转成业务错误)。耗尽后抛最后一次异常。"""
    delay = retry_wait
    for attempt in range(1, attempts + 1):
        try:
            with opener.open(req, timeout=timeout) as resp:
                return bytes(resp.read())
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            if attempt >= attempts:
                raise
            _logger.warning(
                "[runninghub] 网络瞬断(%d/%d): %s,%.0fs 后重试",
                attempt, attempts, str(exc)[:120], delay)
            time.sleep(delay)
            delay = min(delay * 2, 10.0)
    raise AssertionError("unreachable")  # pragma: no cover
