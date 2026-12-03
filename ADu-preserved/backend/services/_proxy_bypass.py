"""CN-only 服务的代理旁路 opener(RunningHub / 国内站点统一直连)。

国内站点(www.runninghub.cn 等)永远不该走海外代理。backend 进程常带
``HTTPS_PROXY``(v2rayN 等),而 urllib 默认吃环境代理 → CN 站被路由到海外节点 →
``Connection refused``(用户实报:双人口播 RunningHub 驱动连不上)。直连实测秒通。

``DIRECT_OPENER`` 用空 ``ProxyHandler`` 强制**直连**,绕过环境代理,且不依赖
``NO_PROXY`` 是否恰好列了对应域名。``opener.open()`` 每次新建连接,模块级单例可在多
线程间共享。

用法:把 ``urllib.request.urlopen(req, timeout=t)`` 换成 ``DIRECT_OPENER.open(req, timeout=t)``。
"""
from __future__ import annotations

import urllib.request
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import requests

# ── urllib 用 ───────────────────────────────────────────────────────────────
# 空 ProxyHandler = 不走任何代理(直连)。CN 站专用。RunningHub 等用它。
DIRECT_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


# ── requests 用 ──────────────────────────────────────────────────────────────
# 火山(openspeech.bytedance.com)等用 requests 的 CN 服务。``trust_env=False`` 让
# Session 忽略 HTTP(S)_PROXY/NO_PROXY 等环境变量 → 直连,不被 v2rayN 代理路由到海外。
# 实测病症:代理关着时 requests 仍试连 127.0.0.1:10808 → ProxyError;代理开着则把
# CN 站路由到海外节点 → 拒连。两种都靠直连根治。
def _direct_session() -> "requests.Session":
    import requests  # noqa: PLC0415 — 延迟导入,避免无谓依赖

    s = requests.Session()
    s.trust_env = False  # 忽略 HTTP(S)_PROXY / NO_PROXY 等环境变量
    return s


def direct_requests_post(url: str, **kwargs: object) -> "requests.Response":
    """等价 ``requests.post``,但**强制直连**(忽略环境代理)。

    用于:① CN 站(火山);② 国内直连可达、但走代理反而失败的海外站(WaveSpeed —— 实测
    国内直连 HTTP 通,而 backend 的 HTTPS_PROXY 指向的 v2ray 关着时走代理会 ProxyError)。"""
    return _direct_session().post(url, **kwargs)  # type: ignore[arg-type]


def direct_requests_get(url: str, **kwargs: object) -> "requests.Response":
    """等价 ``requests.get``,但**强制直连**(忽略环境代理)。配套 ``direct_requests_post``。"""
    return _direct_session().get(url, **kwargs)  # type: ignore[arg-type]


def direct_download_to_file(
    url: str, target: "object", *, retries: int = 3, timeout: float = 300.0,
) -> None:
    """直连流式下载到本地文件,**瞬断自动重试**(海外/东京线路偶发 Connection aborted /
    RemoteDisconnected / SSL record layer failure;实测 WaveSpeed/OmniHuman 下载成片踩过)。
    每次重试重新发起整个下载并覆盖写。``target`` 为 Path/str。失败抛最后一次异常。"""
    import logging  # noqa: PLC0415
    import time  # noqa: PLC0415
    from pathlib import Path  # noqa: PLC0415
    _log = logging.getLogger(__name__)
    tgt = Path(str(target))
    last: Exception | None = None
    for attempt in range(retries):
        try:
            r = _direct_session().get(url, timeout=timeout, stream=True)
            r.raise_for_status()
            with open(tgt, "wb") as f:
                for chunk in r.iter_content(chunk_size=1 << 20):
                    if chunk:
                        f.write(chunk)
            return
        except Exception as exc:  # noqa: BLE001 — 网络瞬断 → 重试
            last = exc
            _log.warning("[download] 第%d次下载失败(%s),重试…", attempt + 1, str(exc)[:120])
            time.sleep(1.5 * (attempt + 1))
    if last is not None:
        raise last
