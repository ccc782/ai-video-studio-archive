"""全片级 Gemini 2.5 Pro 剧本反拆 — V3 翻拍的"导演意图"上下文。

跟 ShotInsight 的关系:
  • ShotInsight 看**单段切片** → 每段镜头的画面/动作/情绪
  • ScriptReverse 看**整部参考片** → 全片的 logline / 角色弧线 / 风格基调
  • 两者产物在 Stage 2 拼装 prompt 阶段合并:每个 shot prompt =
    全片基调(本服务)+ 本段细节(ShotInsight)

为什么单独建 service 而不是扩展 ShotInsight:
  • 这是"看 1 次整段"的任务,跟"看 N 次切片"的并发模型不同
  • Pro 模型在"叙事提炼"和"逐段描述"是两类 prompt,合并会让模型
    在两个粒度之间分心 — 单独调用各自专注
  • 单独 service 便于成本控制:加一个开关就能整体关掉降级到 Flash

为什么用 Pro 不用 Flash:
  • 全片 = 多 shot,叙事关联 + 角色弧线需要长 context 理解,Flash 实测
    经常漏掉"角色 A 和角色 B 是同一人的不同时段"这种连续性信号
  • 调用频率低(1 次/翻拍,不是 N 次/翻拍),5× 单价可接受

输入输出:
  • 输入: 一段 mp4 文件路径(用户上传的整段参考片)
  • 输出: ``ScriptReverse`` 结构(logline / genre / tone / pacing /
    character_arcs / visual_style / key_themes)

文件大小分流跟 voiceover ASR 同口径:
  • ≤ 18MB → inline blob 走 chat 接口(网络兼容性好)
  • > 18MB → File API resumable upload(分片,可恢复)
"""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, Callable, Protocol, cast

if TYPE_CHECKING:
    from google import genai

from gemini_client_factory import make_gemini_client

_logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gemini-2.5-pro"
_INLINE_MAX_BYTES = 18 * 1024 * 1024
_CHAT_MAX_RETRIES = 3
_UPLOAD_MAX_RETRIES = 3
_UPLOAD_RETRY_DELAY = 2.0
_UPLOAD_POLL_TIMEOUT = 120.0
_UPLOAD_POLL_INTERVAL = 2.0


@dataclass(frozen=True)
class ScriptReverse:
    """全片级反拆结果。空字段(空字符串/空列表/空字典)表示模型对该项
    没有自信判断 — 调用方应当当成"没信息"处理,不要拼到 prompt 里。"""

    logline: str                       # 1 句话故事核心
    genre: str                         # "古装权谋" / "都市悬疑" / ...
    tone: str                          # 整片基调 1 句话
    pacing: str                        # "fast" / "medium" / "slow"
    character_arcs: dict[str, str]     # 角色名 → 1 句话弧线
    visual_style: str                  # 镜头美学 1 句话
    key_themes: list[str]              # 反复出现的视觉/叙事母题


class ScriptReverseError(RuntimeError):
    """无 api_key / 文件缺失 / Gemini 失败 / JSON 不合规。调用方决定降级
    还是阻断 — 本 service 不做兜底数据(那会污染下游 prompt)。"""


class ScriptReverseService(Protocol):
    def reverse(self, video_path: Path) -> ScriptReverse: ...


# ── Gemini 2.5 Pro 实现 ──────────────────────────────────────────────


_SYSTEM_PROMPT = """你是 AIGC 视频翻拍方案的剧本反拆专家。我会给你一段
完整的参考片(短剧片段)。你的任务是**整段叙事提炼**,不是逐帧描述。
输出严格 JSON,不要 markdown 围栏,不要解释。

字段定义:
  logline: 1 句话故事核心。包含主角身份 + 核心冲突。
    例: "落魄少爷被未婚妻退婚,被迫领悟人间冷暖"
    例: "都市白领发现合租室友是连环凶手"

  genre: 风格类型,2-6 字。
    例: "古装权谋" / "都市悬疑" / "校园甜宠" / "末世废土"

  tone: 整片基调 1 句话,包含情绪 + 视觉两个维度。
    例: "压抑克制,低饱和,大量近景与剪影"
    例: "明亮欢快,高饱和暖色,镜头多平移"

  pacing: 必须是 fast / medium / slow 三选一。
    fast = 平均镜头时长 ≤ 2s,频繁切换,快剪节奏
    medium = 2-5s,常规叙事节奏
    slow = ≥ 5s,长镜头,情绪铺陈

  character_arcs: 主要角色 → 1 句话弧线(身份 + 情感转折),字典形式。
    Key 用片中能识别的简短身份("少爷"/"未婚妻"/"管家"),不要用视觉
    描述("白衫男子")。如果只有 1 个角色就只有 1 项;完全无角色填 {}。
    例: {"少爷": "从傲气到隐忍,意识到自己一无所有",
         "未婚妻": "决绝退婚的强势女主,后悔留到结局"}

  visual_style: 镜头美学 1 句话。包含运镜风格 + 光线 + 景别偏好。
    例: "手持镜头,大量过肩,低光暖调,浅景深"

  key_themes: 反复出现的视觉/叙事母题数组,3-7 项。具体物件 / 场景 /
    动作,不要抽象概念。
    例: ["雨夜街角","空酒杯","退还的玉佩","背影远去"]
    完全没明显母题填 []。

注意:**所有判断必须基于实际看到的画面**。看不出来宁可填空字符串 ""
或空数组 [],不要瞎编 — 错误信息比无信息伤害更大,下游 prompt 会被污染。
"""


_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "logline":         {"type": "string"},
        "genre":           {"type": "string"},
        "tone":            {"type": "string"},
        "pacing":          {"type": "string"},
        "character_arcs":  {"type": "object"},
        "visual_style":    {"type": "string"},
        "key_themes":      {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "logline", "genre", "tone", "pacing",
        "character_arcs", "visual_style", "key_themes",
    ],
}


# ── 网络错误分类 — 跟 voiceover_asr 同口径 ───────────────────────────
# 复制不导入是有意的:跨 service 互依赖会让 PR 评审看不清楚边界,
# 内容只有 ~20 行,后续可以抽到 gemini_endpoint 公共模块。

def _classify_network_error(exc: BaseException) -> str | None:
    s = str(exc).lower()
    # auth 必须最先 — 关键字 "需要登录" 让前端 backendFetch silent
    # refresh access token,所有 relay 401 都走这里。
    if (
        "401" in s
        or "invalid or expired user token" in s
        or "permission_denied" in s
        or "permissiondenied" in s
        or "unauthenticated" in s
    ):
        return "auth"
    if "unable to connect to proxy" in s or "proxyerror" in s or "socks" in s:
        return "proxy"
    if "name or service not known" in s or "nodename nor servname" in s or "getaddrinfo failed" in s:
        return "dns"
    if "timeout" in s or "timed out" in s or "errno 60" in s:
        return "timeout"
    if "ssl" in s or "tls" in s or "certificate" in s:
        return "ssl"
    if "connection" in s or "eof" in s or "remote end closed" in s or "broken pipe" in s:
        return "connection"
    return None


_NETWORK_ERROR_MESSAGES: dict[str, str] = {
    # "需要登录" 前缀是前端 silent refresh 的关键字,不能改。
    "auth":       "需要登录 — 用户 token 已过期或无效,请刷新登录态后重试。",
    "proxy":      "剧本反拆失败:代理连接不通 — 请检查本地代理是否运行或切换节点。",
    "dns":        "剧本反拆失败:DNS 解析失败 — 无法访问 Gemini,请检查网络/DNS。",
    "timeout":    "剧本反拆超时 — 参考片可能过大或代理拥堵,请切换节点或裁短视频后重试。",
    "ssl":        "剧本反拆失败:SSL/TLS 握手异常 — 检查代理证书或系统时间。",
    "connection": "剧本反拆失败:网络连接中断,请稍后重试。",
}

# proxy / dns / auth 一般等不来恢复,fast-fail 给清晰错误比死磕 3×60s 强。
_FAIL_FAST_CATEGORIES = frozenset({"proxy", "dns", "auth"})


class GeminiScriptReverseService:
    """生产实现 — 调 Gemini 2.5 Pro 看整段 mp4 + JSON schema 输出反拆。"""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        model: str = _DEFAULT_MODEL,
    ) -> None:
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._model = model

    def reverse(self, video_path: Path) -> ScriptReverse:
        from google.genai import types
        if not video_path.is_file():
            raise ScriptReverseError(f"video file not found: {video_path}")
        api_key = self._api_key_src()
        if not api_key:
            # "需要登录" 前缀必须保留 — 前端 backendFetch 拦截这个字符串
            # 触发 silent token refresh,这条文案不能改。
            raise ScriptReverseError(
                "需要登录 — 剧本反拆要求账号登录。请点击右上角登录后重试。"
            )

        try:
            client = make_gemini_client(api_key)
        except Exception as exc:
            raise ScriptReverseError(
                f"Gemini 客户端初始化失败：{exc}"
            ) from exc

        try:
            size_bytes = video_path.stat().st_size
        except OSError:
            size_bytes = 0
        size_mb = size_bytes / (1024 * 1024)

        if size_bytes <= _INLINE_MAX_BYTES:
            _logger.info(
                "[ScriptReverse] inline path size=%.1fMB file=%s",
                size_mb, video_path.name,
            )
            video_part: Any = self._load_inline_blob(video_path)
        else:
            _logger.info(
                "[ScriptReverse] file-api path size=%.1fMB file=%s (>18MB inline cap)",
                size_mb, video_path.name,
            )
            video_part = self._upload_via_file_api(client, video_path, size_mb)

        gen_config = types.GenerateContentConfig(
            system_instruction=_SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=_RESPONSE_SCHEMA,
        )

        contents: list[Any] = [
            "请对该参考片做整段剧本反拆,严格按 JSON schema 输出。",
            video_part,
        ]

        start = time.perf_counter()
        last_exc: Exception | None = None
        reply_text = ""
        for attempt in range(1, _CHAT_MAX_RETRIES + 1):
            try:
                resp: Any = client.models.generate_content(
                    model=self._model,
                    contents=contents,
                    config=gen_config,
                )
                reply_text = str(resp.text or "")
                _logger.info(
                    "[ScriptReverse] generate_content ok attempt=%d/%d reply_chars=%d",
                    attempt, _CHAT_MAX_RETRIES, len(reply_text),
                )
                break
            except Exception as exc:
                category = _classify_network_error(exc)
                _logger.warning(
                    "[ScriptReverse] attempt %d/%d failed (category=%s): %s",
                    attempt, _CHAT_MAX_RETRIES, category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise ScriptReverseError(_NETWORK_ERROR_MESSAGES[category]) from exc
                last_exc = exc
                if attempt < _CHAT_MAX_RETRIES:
                    time.sleep(1.5 * attempt)

        if not reply_text:
            if last_exc is not None:
                category = _classify_network_error(last_exc)
                if category in _NETWORK_ERROR_MESSAGES:
                    raise ScriptReverseError(_NETWORK_ERROR_MESSAGES[category]) from last_exc
            raise ScriptReverseError(
                f"Gemini 调用失败({_CHAT_MAX_RETRIES} 次): "
                f"{type(last_exc).__name__ if last_exc else 'unknown'}: {last_exc}"
            )

        result = _parse(reply_text)
        total_ms = int((time.perf_counter() - start) * 1000)
        _logger.info(
            "[ScriptReverse] ok logline=%r genre=%r pacing=%s themes=%d elapsed=%dms",
            result.logline[:60], result.genre, result.pacing,
            len(result.key_themes), total_ms,
        )
        return result

    # ── Path A: inline blob ──────────────────────────────────────────

    def _load_inline_blob(self, video_path: Path) -> Any:
        from google.genai import types
        try:
            data = video_path.read_bytes()
        except OSError as exc:
            raise ScriptReverseError(f"读取视频文件失败:{exc}") from exc
        return types.Part.from_bytes(data=data, mime_type="video/mp4")

    # ── Path B: File API(> 18MB)───────────────────────────────────

    def _upload_via_file_api(
        self, client: genai.Client, video_path: Path, size_mb: float,
    ) -> Any:
        from google.genai import types
        uploaded: Any = None
        upload_last_exc: BaseException | None = None
        for upload_attempt in range(1, _UPLOAD_MAX_RETRIES + 1):
            attempt_start = time.time()
            try:
                uploaded = client.files.upload(
                    file=str(video_path),
                    config=types.UploadFileConfig(display_name=video_path.name),
                )
                elapsed = int((time.time() - attempt_start) * 1000)
                _logger.info(
                    "[ScriptReverse] upload ok attempt=%d/%d elapsed=%dms size=%.1fMB",
                    upload_attempt, _UPLOAD_MAX_RETRIES, elapsed, size_mb,
                )
                break
            except Exception as exc:
                elapsed = int((time.time() - attempt_start) * 1000)
                category = _classify_network_error(exc)
                _logger.warning(
                    "[ScriptReverse] upload attempt %d/%d failed after %dms (category=%s): %s",
                    upload_attempt, _UPLOAD_MAX_RETRIES, elapsed,
                    category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise ScriptReverseError(_NETWORK_ERROR_MESSAGES[category]) from exc
                upload_last_exc = exc
                if upload_attempt < _UPLOAD_MAX_RETRIES:
                    time.sleep(_UPLOAD_RETRY_DELAY * upload_attempt)
                    continue
                if category in _NETWORK_ERROR_MESSAGES:
                    raise ScriptReverseError(_NETWORK_ERROR_MESSAGES[category]) from exc
                raise ScriptReverseError(f"Gemini 视频上传失败: {exc}") from exc

        if uploaded is None:
            raise ScriptReverseError(
                f"Gemini 上传失败({_UPLOAD_MAX_RETRIES} 次): {upload_last_exc}"
            )

        # File API 上传完不是立即可用,要 poll 到 state=ACTIVE
        name = str(uploaded.name)
        poll_deadline = time.monotonic() + _UPLOAD_POLL_TIMEOUT
        while True:
            try:
                refreshed: Any = client.files.get(name=name)
            except Exception as exc:
                raise ScriptReverseError(f"Gemini 文件状态查询失败: {exc}") from exc
            state = str(getattr(refreshed.state, "name", refreshed.state)).upper()
            if state == "ACTIVE":
                return refreshed
            if state == "FAILED":
                raise ScriptReverseError(
                    "Gemini 文件处理失败 — 检查视频是否损坏或格式异常(推荐 H.264 mp4)。"
                )
            if time.monotonic() > poll_deadline:
                raise ScriptReverseError(
                    f"Gemini 文件处理超时({int(_UPLOAD_POLL_TIMEOUT)}s),服务端未返回 ACTIVE。"
                )
            time.sleep(_UPLOAD_POLL_INTERVAL)


def _parse(reply: str) -> ScriptReverse:
    """剥 markdown 围栏 → json.loads → 强类型化每个字段。所有字符串都
    .strip(),空数据按"无信息"处理(空字符串 / 空列表 / 空字典)。"""
    raw = reply.strip()
    # response_mime_type=application/json 通常不会有围栏,但模型偶尔漏出
    # ```json ... ``` 包装,保险起见剥一下。
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ScriptReverseError(
            f"JSON 不合法:{exc};首 200 字符: {raw[:200]}"
        ) from exc
    if not isinstance(data, dict):
        raise ScriptReverseError(f"返回顶层不是 object: {type(data).__name__}")
    d = cast(dict[str, Any], data)

    def _str_list(v: object) -> list[str]:
        if not isinstance(v, list):
            return []
        items_typed = cast(list[Any], v)
        return [
            str(x).strip() for x in items_typed
            if isinstance(x, str) and str(x).strip()
        ]

    def _str_dict(v: object) -> dict[str, str]:
        if not isinstance(v, dict):
            return {}
        items_typed = cast(dict[Any, Any], v)
        out: dict[str, str] = {}
        for k, val in items_typed.items():
            if isinstance(k, str) and isinstance(val, str):
                k_clean, v_clean = k.strip(), val.strip()
                if k_clean and v_clean:
                    out[k_clean] = v_clean
        return out

    pacing = str(d.get("pacing") or "medium").strip().lower()
    if pacing not in ("fast", "medium", "slow"):
        pacing = "medium"

    return ScriptReverse(
        logline=str(d.get("logline") or "").strip(),
        genre=str(d.get("genre") or "").strip(),
        tone=str(d.get("tone") or "").strip(),
        pacing=pacing,
        character_arcs=_str_dict(d.get("character_arcs")),
        visual_style=str(d.get("visual_style") or "").strip(),
        key_themes=_str_list(d.get("key_themes")),
    )


__all__ = [
    "ScriptReverse",
    "ScriptReverseError",
    "ScriptReverseService",
    "GeminiScriptReverseService",
]
