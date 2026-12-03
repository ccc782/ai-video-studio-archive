"""统一的 Gemini (google-genai) 客户端构造入口。

全后端所有 ``genai.Client(...)`` 都应经此工厂构造，收口原先散落 12 处的重复构造
（见 docs/TECH_STACK_STANDARDS.md §2.4 / docs/TECH_STACK_UNIFICATION_PLAN.md Phase 1）。
一处改动（超时 / base_url 处理 / 重试包装）即全后端生效。

冷启动优化：``google.genai`` 在函数内懒加载，``import gemini_client_factory`` 不会把
genai 拉进启动路径（保持 Phase A 的 genai 延迟）；``genai_http_options`` 同样懒加载 types。
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from gemini_endpoint import genai_http_options
from services.llm_service.request_limits import attempt_limit, request_timeout_ms

if TYPE_CHECKING:
    from google import genai


def make_gemini_client(
    api_key: str,
    *,
    headers: dict[str, str] | None = None,
) -> "genai.Client":
    """构造一个遵循 ``GEMINI_BASE_URL`` 的 ``genai.Client``。

    与历史 12 处调用点字节等价：``genai.Client(api_key=str(api_key), **genai_http_options())``。
    不在此做 key 非空校验——各调用点保留各自的登录/报错逻辑（行为不变）。
    """
    from google import genai
    options = genai_http_options(headers=headers)
    timeout_ms = request_timeout_ms()
    if attempt_limit(5) == 1 or timeout_ms is not None:
        from google.genai import types
        existing = options.get("http_options") or types.HttpOptions()
        updates: dict[str, object] = {}
        if attempt_limit(5) == 1:
            updates["retry_options"] = types.HttpRetryOptions(attempts=1)
        if timeout_ms is not None:
            updates["timeout"] = min(existing.timeout, timeout_ms) if existing.timeout else timeout_ms
        options["http_options"] = existing.model_copy(update=updates)
    return genai.Client(
        api_key=str(api_key),
        **options,
    )
