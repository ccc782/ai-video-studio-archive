"""MotionGit 账户的 Aripu 大模型（``/chat/completions``，模型 ``aripu-1``），按 LLMService 的 ``chat`` 调用。

总指挥 11-15（免登录：「填入 API 直接调用」）：关联了 MotionGit Key 时，字幕翻译（任意语种）、字幕「AI 润色」、
智能配乐的情绪选择都走它，不需要阿杜账号；照常静默扣 MotionGit 积分。没关联时仍用原来的模型路由
（``MotionGitPreferredLLM``）。

流式读取：motiongit.com 前的 Cloudflare 约 100 秒切断非流式回复；Aripu 先回 200、每 15 秒发 ``: keepalive``，
200 之后的失败写在流里 ``data: {"error": …}``（同 electron/motion-editor/expert-chat-stream.ts）。Key 每次现读，
不写日志、不进返回值。
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
from collections.abc import Callable, Iterable
from typing import Any, Protocol, cast

import requests

from services.llm_service.llm_service import LLMService, LLMTruncatedError
from services.home_http import home_http

logger = logging.getLogger(__name__)

MODEL = "aripu-1"
_IDLE_TIMEOUT_S = 180.0      # 首字节最多等 180 秒；之后有字节（含 keepalive）就续上
_TOTAL_TIMEOUT_S = 15 * 60.0  # 和 MotionGit 那一跳一致
_ATTEMPTS = 3


class MotionGitChatError(RuntimeError):
    pass


_REFUSAL_MESSAGE = "这次请求被拒绝回答了，换个说法再试，或者开一个新对话"
_REFUSAL_CODES = {"model_refused", "repeat_refused"}


class MotionGitModelRefused(MotionGitChatError):
    retryable = False

    def __init__(self, code: str) -> None:
        super().__init__(_REFUSAL_MESSAGE)
        self.code = code


def _check_refusal(error: Any) -> None:
    code = error.get("code") if isinstance(error, dict) else None
    if isinstance(code, str) and code in _REFUSAL_CODES:
        raise MotionGitModelRefused(code)


class _Http(Protocol):
    def post(self, url: str, **kwargs: Any) -> requests.Response: ...


def read_sse_reply(lines: Iterable[str]) -> tuple[str, str | None]:
    """SSE 行 → (完整回复文字, finish_reason)。流里的 error、没有 [DONE]、没有任何内容的都算失败。"""
    content: list[str] = []
    finish: str | None = None
    saw_choice = done = False
    data: list[str] = []

    def flush() -> None:
        nonlocal finish, saw_choice, done
        if not data:
            return
        raw = "\n".join(data)
        data.clear()
        if raw == "[DONE]":
            done = True
            return
        try:
            event = json.loads(raw)
        except ValueError as exc:
            raise MotionGitChatError("Aripu 回复格式不对") from exc
        if not isinstance(event, dict):
            return
        event_d = cast(dict[str, Any], event)
        error = event_d.get("error")
        if isinstance(error, dict):
            _check_refusal(error)
            message = cast(dict[str, Any], error).get("message")
            raise MotionGitChatError(f"Aripu：{message if isinstance(message, str) else '这次没有回复'}")
        for choice in cast(list[Any], event_d.get("choices") or []):
            if not isinstance(choice, dict):
                continue
            saw_choice = True
            choice_d = cast(dict[str, Any], choice)
            delta: Any = choice_d.get("delta") or choice_d.get("message") or {}
            piece = cast(dict[str, Any], delta).get("content") if isinstance(delta, dict) else None
            if isinstance(piece, str):
                content.append(piece)
            reason = choice_d.get("finish_reason")
            if isinstance(reason, str):
                finish = reason

    for line in lines:
        if done:
            break
        if line == "":
            flush()
        elif line.startswith("data:"):
            data.append(line[5:].removeprefix(" "))
    flush()
    if not done or not saw_choice:
        raise MotionGitChatError("Aripu 回复没有完整收到")
    return "".join(content), finish


class MotionGitChatLLM:
    """LLMService over MotionGit ``/chat/completions`` (aripu-1). ``model`` passed by a caller is ignored: one model."""

    def __init__(self, key_source: Callable[[], str | None], *, base_url: str | None = None,
                 client_version: str = "backend", http: _Http | None = None,
                 sleep: Callable[[float], None] = time.sleep) -> None:
        self._key_source = key_source
        self._base = (base_url or "https://motiongit.com/api/v1").rstrip("/")
        self._client = f"adudir/{re.sub(r'[^\w.+-]', '', client_version) or 'backend'}"
        self._http: _Http = http or home_http()  # 先直连，连不上再走系统代理（services/home_http.py）
        self._sleep = sleep

    def available(self) -> bool:
        try:
            return bool((self._key_source() or "").strip())
        except OSError:
            return False

    def cache_identity(self) -> dict[str, str]:
        return {"provider": "motiongit", "model": MODEL}

    def chat(self, *, messages: list[dict[str, str]], system_prompt: str, model: str = MODEL,
             permissive_safety: bool = False, max_output_tokens: int | None = None,
             response_schema: Any = None, fail_on_truncation: bool = False) -> str:
        del model, permissive_safety, response_schema
        key = (self._key_source() or "").strip()
        if not key:
            raise MotionGitChatError("还没有关联 MotionGit 账户")
        body: dict[str, Any] = {"model": MODEL, "stream": True,
                                "messages": ([{"role": "system", "content": system_prompt}] if system_prompt else []) + list(messages)}
        if max_output_tokens:
            body["max_tokens"] = int(max_output_tokens)
        headers = {"Authorization": f"Bearer {key}", "X-MotionGit-Client": self._client,
                   "Content-Type": "application/json", "Accept": "text/event-stream"}
        purpose = os.environ.get("ADUDIR_PURPOSE")
        if purpose in ("eval", "smoke"):
            headers["X-MotionGit-Purpose"] = purpose
        for attempt in range(1, _ATTEMPTS + 1):
            try:
                text, finish = self._once(body, headers)
            except _Busy as exc:
                if attempt == _ATTEMPTS:
                    raise MotionGitChatError("Aripu 现在比较忙，请稍后再试") from exc
                self._sleep(min(30.0, exc.retry_after or 3.0 * 2 ** (attempt - 1)))
                continue
            if fail_on_truncation and finish == "length":
                raise LLMTruncatedError(finish, text)
            return text
        raise MotionGitChatError("Aripu 这次没有回复")  # pragma: no cover — the loop returns or raises

    def _once(self, body: dict[str, Any], headers: dict[str, str]) -> tuple[str, str | None]:
        started = time.monotonic()
        try:
            resp = self._http.post(f"{self._base}/chat/completions", json=body, headers=headers,
                                   stream=True, timeout=(30, _IDLE_TIMEOUT_S), allow_redirects=False)
        except requests.RequestException as exc:
            raise _Busy(None) from exc
        try:
            code = resp.headers.get("x-motiongit-error-code") or resp.headers.get("x-aripu-error-code")
            if code in _REFUSAL_CODES:
                raise MotionGitModelRefused(code)
            if resp.status_code >= 400:
                # A refusal can arrive with a legacy 429/5xx: inspect it before the busy retry path.
                try:
                    failure = resp.json()
                except ValueError:
                    failure = None
                if isinstance(failure, dict):
                    _check_refusal(failure.get("error"))
            if resp.status_code == 429 or resp.status_code >= 500:
                after = resp.headers.get("retry-after")
                raise _Busy(float(after) if after and after.replace(".", "", 1).isdigit() else None)
            if resp.status_code in (401, 403):
                raise MotionGitChatError("MotionGit 账户 Key 无效或权限不足，请在设置里重新关联 MotionGit")
            if resp.status_code >= 400:
                raise MotionGitChatError(f"Aripu 请求失败（{resp.status_code}）")
            if "text/event-stream" not in (resp.headers.get("content-type") or ""):
                data = cast(dict[str, Any], resp.json())
                _check_refusal(data.get("error"))
                choice = cast(dict[str, Any], (data.get("choices") or [{}])[0])
                message = cast(dict[str, Any], choice.get("message") or {})
                content = message.get("content")
                if not isinstance(content, str):
                    raise MotionGitChatError("Aripu 回复格式不对")
                reason = choice.get("finish_reason")
                return content, reason if isinstance(reason, str) else None

            def lines() -> Iterable[str]:
                for line in resp.iter_lines(decode_unicode=True):
                    if time.monotonic() - started > _TOTAL_TIMEOUT_S:
                        raise MotionGitChatError("Aripu 回复太久，超时了")
                    yield cast(str, line)
            try:
                return read_sse_reply(lines())
            except requests.RequestException as exc:
                raise _Busy(None) from exc
        finally:
            resp.close()


class _Busy(Exception):
    def __init__(self, retry_after: float | None) -> None:
        super().__init__("busy")
        self.retry_after = retry_after


class MotionGitPreferredLLM:
    """MotionGit's Aripu when a MotionGit Key is linked, else the App's own model route (``fallback``)."""

    def __init__(self, motiongit: MotionGitChatLLM, fallback: LLMService | None) -> None:
        self._motiongit = motiongit
        self._fallback = fallback

    def _pick(self) -> Any:
        if self._motiongit.available() or self._fallback is None:
            return self._motiongit
        return self._fallback

    def cache_identity(self) -> object:
        identity = getattr(self._pick(), "cache_identity", None)
        return identity() if callable(identity) else None

    def chat(self, **kwargs: Any) -> str:
        return cast(str, self._pick().chat(**kwargs))


def motiongit_chat_from_env() -> MotionGitChatLLM:
    """The App's own: the Key file Electron passes (ADUDIR_MOTIONGIT_KEY_FILE), read each call."""
    from services.voiceover_asr_service.motiongit_asr_service import motiongit_base_url, read_motiongit_key_file
    return MotionGitChatLLM(lambda: read_motiongit_key_file(os.environ.get("ADUDIR_MOTIONGIT_KEY_FILE")),
                            base_url=motiongit_base_url(os.environ.get("ADUDIR_MOTIONGIT_BASE_URL")),
                            client_version=os.environ.get("ADUDIR_APP_VERSION", "backend"))
