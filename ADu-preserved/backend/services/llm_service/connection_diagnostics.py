"""Explicit tiny GPT probe: no project data and no provider/model fallback."""
import time
from typing import Any, Callable, cast

from services.llm_service.llm_router import LLMRouter
from services.llm_service.model_policy import model_for_role
from services.llm_service.llm_service import LLMService
from services.llm_service._error_classify import classify_network_error


def test_connection(router: LLMRouter | None, purpose: str) -> dict[str, Any]:
    model = model_for_role(purpose)
    if router is None:
        return {"ok": False, "model": model, "purpose": purpose, "code": "not_ready",
                "message": "本地 AI 服务正在启动，请稍后重试。"}
    service = router.resolve(provider="chatgpt", model=model)
    started = time.monotonic()
    inspect = cast(Callable[[], dict[str, bool]] | None, getattr(service, "configuration_status", None))
    if callable(inspect) and not all(inspect().values()):
        return {"ok": False, "model": model, "purpose": purpose, "code": "not_configured",
                "message": "AI 连接尚未配置，请先登录阿杜账号并等待服务就绪。"}
    try:
        bounded = cast(Callable[[], LLMService] | None, getattr(service, "for_connection_test", None))
        if callable(bounded):
            service = bounded()
        text = service.chat(messages=[{"role": "user", "content": "Reply with exactly ADUDIR_OK."}],
            system_prompt="This is a connection test. Reply only ADUDIR_OK.",
            model=model, max_output_tokens=256, fail_on_truncation=True)
        ok = text.strip() == "ADUDIR_OK"
        return {"ok": ok, "model": model, "purpose": purpose,
                "latency_ms": round((time.monotonic() - started) * 1000),
                "code": "connected" if ok else "unexpected_reply",
                "message": "连接成功。" if ok else "服务已响应，但未通过连接测试。"}
    except Exception as exc:
        # Upstream payloads may contain internal URLs or credential fragments.
        category = classify_network_error(exc) or ("timeout" if "超时" in str(exc) else "request_failed")
        messages = {"auth": "AI 服务鉴权失败，请检查账号登录或服务配置。",
                    "rate_limit": "AI 服务暂时限流或配额不足，请稍后重试。",
                    "timeout": "AI 服务响应超时，请稍后重试。",
                    "connection": "AI 服务连接中断，请检查网络后重试。"}
        return {"ok": False, "model": model, "purpose": purpose, "code": category,
                "latency_ms": round((time.monotonic() - started) * 1000),
                "message": messages.get(category, "AI 连接测试失败，请查看本地服务日志并检查账号、网络或模型可用性。")}
