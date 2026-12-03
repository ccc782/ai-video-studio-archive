"""PERF-1 P0 — 进程内事件枢纽(线程 → 事件循环桥)。

后台状态变更发生在**任意线程**:同步路由跑在 anyio 线程池、长任务跑在 daemon 线程;
但 WebSocket 下发必须在 **asyncio 事件循环**上。本枢纽做那座桥:``emit`` 可从任意线程
调用,经 ``loop.call_soon_threadsafe`` 把事件投进各客户端的 ``asyncio.Queue``,``/ws/events``
的协程抽干下发。P0 只推 ``voiceover-status``,前端旁路验证(收事件打日志、不驱动 UI),
现有轮询照跑;P1 起才按 type 分发替换轮询(见 docs/PERF1_EVENT_STREAM_PLAN.md)。

铁律:``emit`` 是**遥测**,绝不能打断业务 —— 全程非阻塞、吞掉一切异常;无客户端连接时
调用方应先 ``has_clients()`` 短路,免去无谓的序列化开销。
"""
from __future__ import annotations

import asyncio
import threading
from typing import Any

# 单客户端积压上限;超了丢最旧(背压保护)。本进程实际只服务 1 个 Electron 渲染端
# (偶尔 + 1 个 CLI),正常根本积不到;设上限只为异常情形不无限涨内存。
_MAX_QUEUE = 256

Event = dict[str, Any]


class EventHub:
    def __init__(self) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._clients: set[asyncio.Queue[Event]] = set()
        self._lock = threading.Lock()

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        """由 WS 协程在连接建立时调用(它本就跑在事件循环上)。幂等。"""
        self._loop = loop

    def has_clients(self) -> bool:
        with self._lock:
            return bool(self._clients)

    def register(self) -> asyncio.Queue[Event]:
        q: asyncio.Queue[Event] = asyncio.Queue(maxsize=_MAX_QUEUE)
        with self._lock:
            self._clients.add(q)
        return q

    def unregister(self, q: asyncio.Queue[Event]) -> None:
        with self._lock:
            self._clients.discard(q)

    def emit(self, event: Event) -> None:
        """从**任意线程**投递事件给所有客户端。线程安全、非阻塞、绝不抛。"""
        loop = self._loop
        if loop is None:
            return
        with self._lock:
            clients = list(self._clients)
        if not clients:
            return
        for q in clients:
            try:
                loop.call_soon_threadsafe(self._offer, q, event)
            except RuntimeError:
                # 事件循环已关闭(进程关停中)—— 忽略。
                pass

    @staticmethod
    def _offer(q: asyncio.Queue[Event], event: Event) -> None:
        # 在事件循环线程执行:队满则丢最旧再放,保证下发不因背压阻塞。
        if q.full():
            try:
                q.get_nowait()
            except asyncio.QueueEmpty:
                pass
        try:
            q.put_nowait(event)
        except asyncio.QueueFull:
            pass


# 进程级单例:app_factory 的 /ws/events 与各 handler 的 emit 共用同一枢纽。
hub = EventHub()
