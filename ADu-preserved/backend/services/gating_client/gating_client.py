"""GatingClient — thin HTTP wrapper around admin-panel /gating/{check,consume}.

会员配额门控:在「用量计费(credits hold/settle)」之外,另一类不直接花钱、但要
按会员档限流的功能(对话次数、功能性 LLM 试用),走这个 client。

两类门控:

  • **每日对话上限**(``feature_key="daily_chat"``):免费用户每天 30 次基础 LLM
    对话(短剧/视编/AI 项目 chat、timeline copilot、优化提示词共享一个日配额),
    PRO 无限。超限 → ``QuotaExceededError`` (402)。
  • **功能性 LLM 门控**(``feature_key="func_llm"``):免费用户**累计** 1 次功能性
    LLM 操作(配乐推荐 / 分段配乐 / 发布元数据 / 素材搜索 CJK 英译…),PRO 无限。
    超限 → ``QuotaExceededError`` (402)。

调用模式(check→do→consume,与 billing hold→work→settle 同形):

    gating = GatingClient()
    gating.check(feature_key="daily_chat")     # 超限直接抛 QuotaExceededError(402)
    reply = run_llm(...)                        # 真正干活
    gating.consume(feature_key="daily_chat")    # 计一次用量(best-effort)

或用上下文管理器 ``gated()`` 把 check→do→consume 包起来(只在正常退出时 consume,
异常不计数):

    with gating.gated(feature_key="daily_chat"):
        reply = run_llm(...)

为什么单独一个 module + stdlib urllib(不用 httpx):与 ``billing_client`` 完全一致
的理由 —— 低频(每次对话/功能一发,不是每帧),复用同一鉴权模型(Bearer
user_access = ``user_token.get()``)与 admin-panel base URL,避免再引一份 httpx 表面。

失败策略(infra 不可用 / 5xx / 网络错):**按门控类别区分**,由调用方在 check/consume
显式传 ``fail_open``:

  • **对话门控 fail-open**(``fail_open=True``,默认):admin 面板挂了不能把用户的
    对话也一起堵死 —— UX 优先,放行。只有服务端**明确**回 402(真超限)才拦。
  • **功能门控 fail-closed**(``fail_open=False``):功能性 LLM 试用关系到付费转化,
    admin 不可达时**保守拦截**(抛 ``GatingUnavailableError`` → 路由翻 503),
    宁可让用户重试,也不白送一次本该计入累计上限的额度。

错误:
  • 402 → ``QuotaExceededError``(服务端带友好中文 detail,路由原样 402 给前端,
    触发"升级 PRO / 明日再来"弹窗)。
  • 401 / "Invalid token" → ``user_token.NotAuthenticatedError``(前端静默刷新登录态)。
  • 其它非 2xx / 网络 → ``GatingError``;经 ``check()`` 时按 ``fail_open`` 决定吞/抛。
"""
from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from contextlib import contextmanager
from typing import Any, Iterator

import user_token
from services.home_http import home_urlopen

_logger = logging.getLogger(__name__)

# Admin panel base URL — 与 billing_client / app_handler 同一值,独立保存避免
# 循环 import。本地/staging 用 ADUDIR_ADMIN_BASE 覆盖。
_ADMIN_BASE = os.environ.get("ADUDIR_ADMIN_BASE", "https://adudir.com/api")
_TIMEOUT_SEC = 8.0

# 已知 feature_key(与 admin-panel plans/quota 定义保持一致)。
FEATURE_DAILY_CHAT = "daily_chat"   # 免费 30/天,PRO 无限(对话门控,fail-open)
FEATURE_FUNC_LLM = "func_llm"       # 免费累计 1 次,PRO 无限(功能门控,fail-closed)


class GatingError(RuntimeError):
    """任何非成功门控响应的基类(网络 / 5xx / 畸形响应等)。"""


class QuotaExceededError(GatingError):
    """402 from admin-panel —— 当前会员档已用完该功能配额。

    路由捕获后应 ``HTTPError(402, detail=str(exc))``,前端据此弹"升级 PRO /
    明日再来"。"""


class GatingUnavailableError(GatingError):
    """门控服务不可达,且调用方要求 fail-closed(功能门控)。

    路由捕获后翻 503,提示用户稍后重试 —— 不白送本该计入上限的额度。"""


def _post_json(path: str, body: dict[str, Any]) -> dict[str, Any]:
    """POST JSON 到 admin-panel,带当前用户 Bearer token。

    402 → ``QuotaExceededError``;401 / "Invalid token" → ``NotAuthenticatedError``;
    其它非 2xx / 网络错 → ``GatingError``(由调用方按 fail-open/closed 处理)。"""
    token = user_token.require()  # 未登录直接抛 NotAuthenticatedError
    url = f"{_ADMIN_BASE.rstrip('/')}{path}"
    payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": f"Bearer {token}",
        },
        method="POST",
    )
    try:
        with home_urlopen(req, timeout=_TIMEOUT_SEC) as resp:
            raw = resp.read()
            return json.loads(raw.decode("utf-8")) if raw else {}
    except urllib.error.HTTPError as exc:
        body_text = ""
        try:
            body_text = exc.read().decode("utf-8")
        except Exception:
            pass
        if exc.code == 402:
            detail = body_text
            try:
                parsed = json.loads(body_text)
                detail = str(parsed.get("detail", body_text))
            except Exception:
                pass
            raise QuotaExceededError(detail) from exc
        # 鉴权类失败:与 billing_client 同款两通道判定,翻 NotAuthenticatedError
        # 让前端静默刷新登录态。
        if (
            exc.code == 401
            or "Invalid token" in body_text
            or "Invalid admin token" in body_text
            or "Invalid user token" in body_text
        ):
            raise user_token.NotAuthenticatedError(
                "需要登录 — 用户 token 已过期或无效,请刷新登录态后重试。"
            ) from exc
        raise GatingError(f"admin-panel {path} → {exc.code}: {body_text[:200]}") from exc
    except urllib.error.URLError as exc:
        raise GatingError(f"admin-panel {path} unreachable: {exc.reason}") from exc


class GatingClient:
    """单例式 client。app init 时建一次,跨全部门控点共享。鉴权按调用走当前
    user_token,无状态,一个实例服务所有登录用户。"""

    def check(
        self,
        *,
        feature_key: str,
        fail_open: bool = True,
        meta: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """干活前查配额。**不计数** —— 只问"现在还能不能用"。

        · 服务端明确 402(真超限)→ ``QuotaExceededError``(无论 fail_open)。
        · 服务端 200(放行,含 PRO 无限)→ 返回响应体(含 ``remaining`` / ``limit``
          / ``plan`` 等,best-effort,字段缺失不报错)。
        · infra 不可达 / 5xx / 网络错:
            - ``fail_open=True``(对话门控)→ 吞掉,返回 ``{"allowed": True,
              "degraded": True}``,放行(UX 优先)。
            - ``fail_open=False``(功能门控)→ 抛 ``GatingUnavailableError``
              (路由翻 503,让用户重试)。

        无登录 token(未登录 / fake 测试环境)→ 放行(degraded)。门控不该比后续
        真正的 LLM 调用(它会 user_token.require())更严:没登录的人会被 LLM 自己
        拦在"需登录",门控只对"已登录用户"做按账户的次数限额。"""
        try:
            _tok = user_token.get()
        except Exception:  # noqa: BLE001
            _tok = None
        if not _tok:
            return {"allowed": True, "degraded": "no-token"}
        body: dict[str, Any] = {"feature_name": feature_key}
        if meta:
            body["meta"] = meta
        try:
            resp = _post_json("/gating/check", body)
        except (QuotaExceededError, user_token.NotAuthenticatedError):
            raise
        except GatingError as exc:
            if fail_open:
                _logger.warning(
                    "[gating] check(%s) degraded (fail-open, 放行): %s",
                    feature_key, exc,
                )
                return {"allowed": True, "degraded": True}
            _logger.warning(
                "[gating] check(%s) unavailable (fail-closed, 拦截): %s",
                feature_key, exc,
            )
            raise GatingUnavailableError(
                "配额服务暂不可用,请稍后重试。"
            ) from exc
        # admin-panel 用 200 + 权威字段 ``allowed`` 表达放行与否(超限不是 402)。
        # 所以这里必须读 body 判定,而非只靠 HTTP 状态码——否则超限会被当成放行。
        if not resp.get("allowed", True) and not resp.get("unlimited", False):
            raise QuotaExceededError(str(resp.get("reason", "配额已用尽")))
        return resp

    def consume(
        self,
        *,
        feature_key: str,
        amount: int = 1,
        meta: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """干活成功后计一次用量(daily_chat 当天计数 +amount;func_llm 累计 +amount)。

        **best-effort,绝不向上抛 ``GatingError``** —— 用户已经拿到结果,计数失败
        不该回滚价值(顶多让 admin 那边少计一次,下次 check 时补正)。真超限
        (402)与未登录(401)仍向上抛,因为它们代表本次本不该执行/计数。

        PRO 用户服务端可直接 no-op;client 不区分,照常调用。
        无登录 token → 不计数(与 check 放行对称:没登录身份无从按账户计数)。"""
        try:
            _tok = user_token.get()
        except Exception:  # noqa: BLE001
            _tok = None
        if not _tok:
            return {"recorded": False, "degraded": "no-token"}
        body: dict[str, Any] = {"feature_name": feature_key, "amount": int(amount)}
        if meta:
            body["meta"] = meta
        try:
            return _post_json("/gating/consume", body)
        except (QuotaExceededError, user_token.NotAuthenticatedError):
            raise
        except GatingError as exc:
            _logger.warning(
                "[gating] consume(%s, +%d) failed (best-effort, 忽略): %s",
                feature_key, amount, exc,
            )
            return {"recorded": False, "degraded": True}

    @contextmanager
    def gated(
        self,
        *,
        feature_key: str,
        fail_open: bool = True,
        amount: int = 1,
        meta: dict[str, Any] | None = None,
    ) -> Iterator[dict[str, Any]]:
        """check→do→consume 一把梭:进入时 ``check``(超限抛 402),正常退出时
        ``consume``(异常不计数 —— 没产出就不该耗配额)。

        用法:
            with gating.gated(feature_key=FEATURE_DAILY_CHAT):
                reply = run_llm(...)

        yield 出 check 的响应体(可读 remaining 等)。"""
        info = self.check(feature_key=feature_key, fail_open=fail_open, meta=meta)
        yield info
        # 仅在 with 块正常结束(无异常)才计数。
        self.consume(feature_key=feature_key, amount=amount, meta=meta)
