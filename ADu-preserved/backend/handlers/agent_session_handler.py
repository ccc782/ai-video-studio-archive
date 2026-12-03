"""Agent 驾驶模式 —— CLI 接管期间界面上锁 + 实时进度可视化的会话状态机。

交互契约(与 DirectorBridge 同款轮询架构):
  · CLI ``begin`` 开会话 → renderer 轮询 ``current`` 发现 active → 界面进接管态
    (全屏透明遮罩:看得见、点不了,底部实时进度流)。
  · CLI 每步 ``progress`` 上报(同时是心跳);renderer 每轮把新 entry 播报出来,
    并触发打开中的工程视图重拉数据 —— 用户**看着**Claude 一步步改。
  · CLI ``end`` 交还控制权 → renderer 解锁 + 弹总结 toast,用户接着编辑。

安全闸(必须,防"锁死界面"):
  · **心跳超时自动解锁**:上次 progress/心跳距今 > ``STALE_SECONDS`` 视为 agent
    失联,``current()`` 自动把会话转为 ended(总结注明失联),界面解锁。
  · **用户强制接管**:``force_release`` 无条件结束会话(遮罩上的逃生按钮)。
  · **单会话**:已有活跃会话时 begin → 409(一次只允许一个 agent 驾驶)。

纯内存(会话是瞬态,app 重启即清);独立 Lock,不碰 AppState。
"""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field

from _routes._errors import HTTPError
from api_types import (
    AgentSessionBeginResponse,
    AgentSessionCurrentResponse,
    AgentSessionEntry,
)
from services.event_hub import hub as event_hub

# agent 失联判定:CLI 侧约定每步操作都 progress(空 message=纯心跳)。25s 足够
# 覆盖"两条 vo 命令之间的思考间隙";真正的长操作(渲染)由 CLI 在等待循环里补心跳。
STALE_SECONDS = 25.0
_MAX_ENTRIES = 200      # 会话内进度条目上限(防失控刷屏)
_SHOW_ENTRIES = 40      # current() 返回的窗口


@dataclass
class _Session:
    session_id: str
    note: str
    project: str
    started_at: float
    last_beat: float
    entries: list[AgentSessionEntry] = field(default_factory=list[AgentSessionEntry])


class AgentSessionHandler:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._current: _Session | None = None
        self._last_ended_summary: str = ""
        self._last_ended_at: float = 0.0

    # ── agent(CLI)侧 ────────────────────────────────────────────────────

    def begin(self, *, note: str, project: str) -> AgentSessionBeginResponse:
        now = time.time()
        with self._lock:
            self._expire_if_stale_locked(now)
            if self._current is not None:
                raise HTTPError(409, "已有一个 agent 会话在进行(一次只允许一个 agent 驾驶)")
            sid = f"as_{uuid.uuid4().hex[:12]}"
            self._current = _Session(
                session_id=sid, note=note, project=project,
                started_at=now, last_beat=now,
            )
        self._emit()
        return AgentSessionBeginResponse(session_id=sid)

    def progress(self, *, session_id: str, message: str, level: str) -> None:
        now = time.time()
        with self._lock:
            s = self._require_locked(session_id)
            s.last_beat = now
            if message:
                lv = level if level in ("info", "ok", "fail") else "info"
                s.entries.append(AgentSessionEntry(t=now, message=message, level=lv))  # type: ignore[arg-type]
                if len(s.entries) > _MAX_ENTRIES:
                    del s.entries[: len(s.entries) - _MAX_ENTRIES]
        self._emit()

    def end(self, *, session_id: str, summary: str) -> None:
        with self._lock:
            s = self._require_locked(session_id)
            self._finish_locked(s, summary or "操作完成")
        self._emit()

    def _emit(self) -> None:
        """PERF-1 P2a:会话状态变更后向 /ws/events 推 agent-session 快照,前端 overlay 即时更新
        (轮询拉长成兜底)。**必须在 mutation 锁外调用**(current() 自己再取锁,threading.Lock 非可重入)。
        无 WS 客户端时短路;遥测绝不打断业务,全程吞异常。"""
        if not event_hub.has_clients():
            return
        try:
            payload = self.current().model_dump()
            event_hub.emit({"type": "agent-session", "payload": payload, "ts": time.time()})
        except Exception:
            pass

    # ── renderer / 用户侧 ─────────────────────────────────────────────────

    def current(self) -> AgentSessionCurrentResponse:
        now = time.time()
        with self._lock:
            self._expire_if_stale_locked(now)
            s = self._current
            if s is None:
                return AgentSessionCurrentResponse(
                    active=False,
                    last_ended_summary=self._last_ended_summary,
                    last_ended_at=self._last_ended_at,
                )
            return AgentSessionCurrentResponse(
                active=True, session_id=s.session_id, note=s.note, project=s.project,
                started_at=s.started_at, entries=s.entries[-_SHOW_ENTRIES:],
                last_ended_summary=self._last_ended_summary,
                last_ended_at=self._last_ended_at,
            )

    def force_release(self) -> None:
        """用户逃生舱:无条件交还控制权(遮罩上的「强制接管」按钮)。"""
        with self._lock:
            if self._current is not None:
                self._finish_locked(self._current, "(用户强制接管,会话被中断)")
        self._emit()

    # ── 内部(调用方须持锁)────────────────────────────────────────────────

    def _require_locked(self, session_id: str) -> _Session:
        if self._current is None or self._current.session_id != session_id:
            raise HTTPError(404, "会话不存在或已结束")
        return self._current

    def _finish_locked(self, s: _Session, summary: str) -> None:
        self._last_ended_summary = summary
        self._last_ended_at = time.time()
        self._current = None

    def _expire_if_stale_locked(self, now: float) -> None:
        if self._current is not None and now - self._current.last_beat > STALE_SECONDS:
            self._finish_locked(self._current, "(agent 心跳中断,已自动解除锁定)")
