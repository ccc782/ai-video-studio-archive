"""V4 Stage A — 整片故事理解（Gemini 2.5 Pro 一次性输出）。

跟 V3 ``ScriptReverseService`` 的关系：
  • ScriptReverse 只产 7 个全片级字段（logline / genre / tone / ...）
  • StoryUnderstanding 是它的**超集**，多出主角识别 / 配角 / recurring vs
    oneshot 场景区分 / 关键道具 / 叙事节拍 / 推断剧本.md
  • V4 用这个 service 替代 V3 的 ``script_reverse`` + per-shot VLM 聚合，
    把"故事 + 实体 + 节拍"做成一次 Pro 调用，下游 ShotPlanService 在此基础
    上做分镜规划

为啥不直接扩 ScriptReverseService：
  • 输出 schema 嵌套深 7 倍，跟原有调用方完全不同形状
  • V3 还在生产跑，扩字段会污染兼容性
  • V4 上线 30 天后稳定再删 V3

为啥用 Pro 不用 Flash：
  • 主角识别 + 跨时段实体一致性 + 推断剧本要长 context 理解
  • Flash 实测会把同一人物在不同年龄段当成两人
  • PoC 验证（2026-05-14）3/3 主角 + 2/2 recurring scene + 0 实体冲突

文件大小分流跟 ScriptReverseService 同口径：
  • ≤ 18MB → inline blob
  • > 18MB → File API resumable upload
"""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass, field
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
_UPLOAD_POLL_TIMEOUT = 180.0
_UPLOAD_POLL_INTERVAL = 2.0


# ── 输出数据类型 ──────────────────────────────────────────────────────


@dataclass(frozen=True)
class StoryProtagonist:
    """主角 — 跨阶段 ID 引用主体。

    ``id`` 必须在 ShotPlanService Stage B 的 character_ids 里唯一可查；
    Stage B 的 schema 强制只能引用 Stage A 列出的 id，不允许幻觉新角色。

    ``appearances`` 是浮点秒数对的列表：``[[start_s, end_s], ...]``。空列表
    表示该角色没有明确出现时段（罕见，通常是 LLM 没把握）。"""

    id: str
    name: str
    role: str
    screen_time_pct: int
    visual_anchor_ts: float
    appearances: list[tuple[float, float]]
    arc: str
    prompt_seed: str


@dataclass(frozen=True)
class StoryScene:
    """场景。``lock_consistency`` 是 V4 的核心新概念：

    • recurring_scenes 全部 lock_consistency=True — 同一场景在多 shot 复用，
      下游生图必须保持视觉一致（同一咖啡馆的不同角度仍是同一咖啡馆）
    • oneshot_scenes 全部 lock_consistency=False — 一闪而过的过场，每镜
      重新生成不影响连贯性
    """

    id: str
    name: str
    appearances: list[tuple[float, float]]
    visual_anchor_ts: float
    prompt_seed: str
    lock_consistency: bool


@dataclass(frozen=True)
class StoryProp:
    """关键道具 — 反复出现且与剧情相关。一闪而过的背景物件不进这个列表。"""

    id: str
    name: str
    appearances: list[tuple[float, float]]
    visual_anchor_ts: float
    prompt_seed: str


@dataclass(frozen=True)
class NarrativeBeat:
    """叙事节拍 — 整片按戏剧结构切的 3-7 段。**不是分镜**，Stage B 才拆分镜。

    每个 beat 通常对应 2-4 个 shot。``tension`` 1-5 整数，5 = 高潮。
    """

    beat_idx: int
    time_range: tuple[float, float]
    intent: str
    tension: int
    dialogue_summary: str


@dataclass(frozen=True)
class StoryUnderstanding:
    """V4 Stage A 的完整产物 — Stage B 的输入。

    任何 ``StoryProtagonist`` / ``StoryScene`` / ``StoryProp`` / 配角 的
    ``id`` 都必须在该实例内全局唯一，因为 Stage B 的 ``character_ids`` /
    ``scene_id`` / ``prop_ids`` 跨命名空间查找：实现时 Stage B 把整个
    Stage A JSON 作为 prompt 喂给 Gemini，模型自然按 id 引用。
    """

    logline: str
    genre: str
    tone: str
    pacing: str
    visual_style: str
    protagonists: list[StoryProtagonist]
    supporting_cast: list[StoryProtagonist]   # 跟主角同 schema，戏分较少
    recurring_scenes: list[StoryScene]
    oneshot_scenes: list[StoryScene]
    key_props: list[StoryProp]
    narrative_beats: list[NarrativeBeat]
    inferred_script_md: str
    # 元信息 — 调用方便于日志/排查，不影响下游
    raw_response_chars: int = field(default=0)


class StoryUnderstandingError(RuntimeError):
    """无 api_key / 文件缺失 / Gemini 失败 / JSON 不合规。调用方决定降级
    还是阻断 — 本 service 不做兜底数据。"""


class StoryUnderstandingService(Protocol):
    def understand(self, video_path: Path) -> StoryUnderstanding: ...


# ── Gemini 2.5 Pro 实现 ──────────────────────────────────────────────


# Prompt 来自 backend/scripts/v4_replication_poc.py，PoC 已验证（2026-05-14）
# 跑 31MB / 131s 短剧片段：3/3 主角识别 + 2/2 recurring scene + 0 实体冲突
# + 1650 字推断剧本。

_SYSTEM_PROMPT = """你是 AIGC 视频翻拍方案的故事理解专家。我会给你一段
完整的参考视频(短剧片段)。请通读整段后**整体提炼**，不要逐帧描述。
输出严格 JSON，不要 markdown 围栏，不要解释。

字段定义：

logline: 1 句话故事核心，包含主角身份 + 核心冲突。
  例: "落魄少爷被未婚妻退婚，被迫领悟人间冷暖"

genre: 风格类型，2-6 字。例: "古装权谋" / "都市悬疑" / "校园甜宠"

tone: 整片基调，1 句话，情绪 + 视觉两个维度。
  例: "压抑克制，低饱和，大量近景与剪影"

pacing: 必须三选一：fast / medium / slow。

visual_style: 镜头美学 1 句话。
  例: "手持镜头，大量过肩，低光暖调，浅景深"

protagonists: 主角数组（**最多 3 人**），按戏分排序。
  每项 { id, name, role, screen_time_pct, visual_anchor_ts,
         appearances, arc, prompt_seed }
  • id: 短小英文 ID 如 "p1" / "p2"，跨阶段引用
  • name: 中文简称（"少爷" / "未婚妻"），不要用视觉描述
  • role: "男主" / "女主" / "反派" 等
  • screen_time_pct: 戏分占比 0-100 整数
  • visual_anchor_ts: 该角色最清晰的露脸/可识别瞬间时间戳（秒，小数）
  • appearances: [[start_sec, end_sec], ...] 全片出现区间
  • arc: 1 句话角色弧线
  • prompt_seed: 30-80 字的"角色原型描述"。**这是翻拍场景 — 描述
    角色"应该是什么类型的人"，不是原片演员长什么样。** 应包含：
      ✓ 年龄段（"二三十岁" / "中年" / "老年"）
      ✓ 性别 / 整体体型（"瘦削" / "敦实"）
      ✓ 气质/气场（"沉稳内敛" / "桀骜不驯" / "温婉腼腆"）
      ✓ 服装时代风格（"古装长袍" / "民国学生装" / "都市西装"）
      ✗ **不要写具体的五官细节**（脸型、眼形、鼻型、痣、疤等）
      ✗ **不要写具体发型**（"短发" / "齐肩长发" 等 — 只说"打理整齐"等
        风格描述即可）
      ✗ **不要描述原片演员特有的面部表情**（"泪流满面" / "面容沧桑" 等
        瞬时状态属于动作/情绪，不是角色原型）
    例:
      ✓ "二三十岁、男、瘦削、农村青年的拘谨与坚毅，朴素深色夹克年代感强"
      ✗ "三十岁中国男人，面容沧桑、有胡茬、留短发、穿蓝色夹克、泪流满面"
    这个 seed 给后续 V4 生图用：一个**新演员**饰演同样原型的角色。

supporting_cast: 配角数组（**主角之外**的所有有戏份的人物），同 schema。
  路人 / 群演不放这里，只放有明确身份的配角。prompt_seed 同主角规则
  （类型 + 气质 + 时代，不是面部特征）。

recurring_scenes: **出现 2 次以上**的关键场景，需要保持视觉一致性。
  每项 { id, name, appearances, visual_anchor_ts, prompt_seed,
         lock_consistency: true }
  • lock_consistency 恒为 true（这是 recurring 场景的语义）
  • prompt_seed: 30-80 字的"场景原型描述"。**这是翻拍场景 — 描述
    场景"应该是什么类型的地方"，不是原片那家具体咖啡馆/院落的具体外观。**
    应包含：
      ✓ 场景类型（"农家小院" / "老式中学走廊" / "建筑工地办公室"）
      ✓ 年代感（"上世纪八九十年代" / "民国" / "古代"）
      ✓ 整体氛围（"昏暗压抑" / "明亮温馨" / "杂乱忙碌"）
      ✓ 关键空间特征（室内/室外、规模、建筑风格）
      ✗ **不要描述具体的家具陈设细节**（"墙上挂着锦旗、桌上有一只青花瓷瓶"
        这种太具体的细节会绑死视觉，要靠后期生图自己选）
      ✗ **不要描述原片特有的色调/打光方向**
    例:
      ✓ "上世纪八九十年代中国南方农村土坯院落，泥土地面，年代感强，温暖怀旧"
      ✗ "院里中央有一棵歪脖子枣树，墙上挂着褪色的福字，地上摆着两条长木凳"

oneshot_scenes: **仅出现 1 次** 的过场场景。
  同 schema，lock_consistency 恒为 false。prompt_seed 同上（类型+年代+
  氛围，不写具体陈设）。

key_props: 反复出现且与剧情相关的关键道具。同 protagonists schema 的
  简化版 { id, name, appearances, visual_anchor_ts, prompt_seed }。
  一闪而过的背景物件不放这里。
  • prompt_seed: 30-80 字的"道具原型描述"。**翻拍语境 — 描述道具"是
    什么类型的物件"，不是原片那只具体玉佩长什么样。** 应包含：
      ✓ 物件大类（"一封婚书" / "一只玉佩" / "一本作业本"）
      ✓ 年代/材质（"古代宣纸朱砂印" / "民国铜质"）
      ✓ 大致尺寸/形态类别
      ✗ **不要描述具体图案、字体、刻纹细节**（生图时会用更合适的具体设计）
    例：
      ✓ "古代退婚书，对开宣纸，朱砂印泥，文人正楷书写"
      ✗ "退婚书写着'兹有李氏退还王氏聘礼'共 27 个字，红色印泥盖在右下角"

narrative_beats: 叙事节拍（不是分镜！）。把整片按戏剧结构切 3-7 段。
  每项 { beat_idx, time_range, intent, tension, dialogue_summary }
  • intent: 这段戏要传达的意图，1 句话
  • tension: 情绪强度 1-5
  • dialogue_summary: 这段戏的对白核心，1-2 句

inferred_script_md: 从画面 + 台词推断的完整剧本.md 字符串。
  按 "# 第一场 [场景名]\\n[动作描述]\\n[角色 A]: 台词\\n..." 的格式。
  这是后续 ShotPlan 拆分镜的剧本来源。**500-2000 字之间**。

**重要原则**：
  • 所有判断基于实际看到的画面 + 听到的对白
  • 不确定的字段宁可填空字符串 "" / 空数组 []，不要瞎编
  • protagonists.id / scene.id 跨阶段引用，必须唯一稳定
  • 同一人物在不同时段出现 = 同一 id，不要因为造型变化建多条
"""


# response_schema 跟 PoC 完全一致 — PoC 已经验证 Gemini Pro 对这个 schema
# 配合良好（无幻觉、无 schema violation）
_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "logline":       {"type": "string"},
        "genre":         {"type": "string"},
        "tone":          {"type": "string"},
        "pacing":        {"type": "string"},
        "visual_style":  {"type": "string"},
        "protagonists": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "role":             {"type": "string"},
                    "screen_time_pct":  {"type": "integer"},
                    "visual_anchor_ts": {"type": "number"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "arc":         {"type": "string"},
                    "prompt_seed": {"type": "string"},
                },
                "required": ["id", "name", "role", "screen_time_pct", "appearances", "prompt_seed"],
            },
        },
        "supporting_cast": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "role":             {"type": "string"},
                    "screen_time_pct":  {"type": "integer"},
                    "visual_anchor_ts": {"type": "number"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "arc":         {"type": "string"},
                    "prompt_seed": {"type": "string"},
                },
                "required": ["id", "name", "appearances", "prompt_seed"],
            },
        },
        "recurring_scenes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "visual_anchor_ts": {"type": "number"},
                    "prompt_seed":      {"type": "string"},
                    "lock_consistency": {"type": "boolean"},
                },
                "required": ["id", "name", "appearances", "prompt_seed", "lock_consistency"],
            },
        },
        "oneshot_scenes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "visual_anchor_ts": {"type": "number"},
                    "prompt_seed":      {"type": "string"},
                    "lock_consistency": {"type": "boolean"},
                },
                "required": ["id", "name", "appearances", "prompt_seed", "lock_consistency"],
            },
        },
        "key_props": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id":               {"type": "string"},
                    "name":             {"type": "string"},
                    "appearances": {
                        "type": "array",
                        "items": {"type": "array", "items": {"type": "number"}},
                    },
                    "visual_anchor_ts": {"type": "number"},
                    "prompt_seed":      {"type": "string"},
                },
                "required": ["id", "name", "appearances", "prompt_seed"],
            },
        },
        "narrative_beats": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "beat_idx":         {"type": "integer"},
                    "time_range":       {"type": "array", "items": {"type": "number"}},
                    "intent":           {"type": "string"},
                    "tension":          {"type": "integer"},
                    "dialogue_summary": {"type": "string"},
                },
                "required": ["beat_idx", "time_range", "intent", "tension"],
            },
        },
        "inferred_script_md": {"type": "string"},
    },
    "required": [
        "logline", "genre", "tone", "pacing", "visual_style",
        "protagonists", "supporting_cast",
        "recurring_scenes", "oneshot_scenes",
        "key_props", "narrative_beats", "inferred_script_md",
    ],
}


# ── 网络错误分类 ─────────────────────────────────────────────────────
# 跟 script_reverse_service / voiceover_asr 同口径，跨 service 复制不抽公共，
# 内容只有 ~20 行；如果将来 4+ service 都用同一份，再抽到 gemini_endpoint。


def _classify_network_error(exc: BaseException) -> str | None:
    s = str(exc).lower()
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
    "auth":       "需要登录 — 用户 token 已过期或无效，请刷新登录态后重试。",
    "proxy":      "故事理解失败：代理连接不通 — 请检查本地代理是否运行或切换节点。",
    "dns":        "故事理解失败：DNS 解析失败 — 无法访问 Gemini，请检查网络/DNS。",
    "timeout":    "故事理解超时 — 参考片可能过大或代理拥堵，请切换节点或裁短视频后重试。",
    "ssl":        "故事理解失败：SSL/TLS 握手异常 — 检查代理证书或系统时间。",
    "connection": "故事理解失败：网络连接中断，请稍后重试。",
}

# proxy / dns / auth 一般等不来恢复，fast-fail 给清晰错误比死磕 3×60s 强。
_FAIL_FAST_CATEGORIES = frozenset({"proxy", "dns", "auth"})


class GeminiStoryUnderstandingService:
    """生产实现 — 调 Gemini 2.5 Pro 看整段 mp4 + JSON schema 输出故事理解。

    与 ``GeminiScriptReverseService`` 共享：
      • _classify_network_error / _NETWORK_ERROR_MESSAGES
      • File API 上传 + ACTIVE 轮询
      • inline blob ≤ 18MB 路径
      • JSON 解析 + markdown 围栏剥离

    不同之处：
      • output schema 嵌套 7 倍深，解析逻辑要走嵌套对象/数组
      • prompt 是"故事理解"任务而非"剧本反拆"
    """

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

    def understand(self, video_path: Path) -> StoryUnderstanding:
        from google.genai import types
        if not video_path.is_file():
            raise StoryUnderstandingError(f"video file not found: {video_path}")
        api_key = self._api_key_src()
        if not api_key:
            raise StoryUnderstandingError(
                "需要登录 — 故事理解要求账号登录。请点击右上角登录后重试。"
            )

        client = make_gemini_client(api_key)

        try:
            size_bytes = video_path.stat().st_size
        except OSError:
            size_bytes = 0
        size_mb = size_bytes / (1024 * 1024)

        if size_bytes <= _INLINE_MAX_BYTES:
            _logger.info(
                "[StoryUnderstanding] inline path size=%.1fMB file=%s",
                size_mb, video_path.name,
            )
            video_part: Any = self._load_inline_blob(video_path)
        else:
            _logger.info(
                "[StoryUnderstanding] file-api path size=%.1fMB file=%s (>18MB inline cap)",
                size_mb, video_path.name,
            )
            video_part = self._upload_via_file_api(client, video_path, size_mb)

        gen_config = types.GenerateContentConfig(
            system_instruction=_SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=_RESPONSE_SCHEMA,
        )

        contents: list[Any] = [
            "请通读以下参考视频并按 JSON schema 输出故事理解。",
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
                    "[StoryUnderstanding] generate_content ok attempt=%d/%d reply_chars=%d",
                    attempt, _CHAT_MAX_RETRIES, len(reply_text),
                )
                break
            except Exception as exc:
                category = _classify_network_error(exc)
                _logger.warning(
                    "[StoryUnderstanding] attempt %d/%d failed (category=%s): %s",
                    attempt, _CHAT_MAX_RETRIES, category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise StoryUnderstandingError(_NETWORK_ERROR_MESSAGES[category]) from exc
                last_exc = exc
                if attempt < _CHAT_MAX_RETRIES:
                    time.sleep(1.5 * attempt)

        if not reply_text:
            if last_exc is not None:
                category = _classify_network_error(last_exc)
                if category in _NETWORK_ERROR_MESSAGES:
                    raise StoryUnderstandingError(_NETWORK_ERROR_MESSAGES[category]) from last_exc
            raise StoryUnderstandingError(
                f"Gemini 调用失败({_CHAT_MAX_RETRIES} 次): "
                f"{type(last_exc).__name__ if last_exc else 'unknown'}: {last_exc}"
            )

        result = _parse(reply_text)
        total_ms = int((time.perf_counter() - start) * 1000)
        _logger.info(
            "[StoryUnderstanding] ok logline=%r protagonists=%d "
            "recurring_scenes=%d beats=%d script_chars=%d elapsed=%dms",
            result.logline[:60],
            len(result.protagonists),
            len(result.recurring_scenes),
            len(result.narrative_beats),
            len(result.inferred_script_md),
            total_ms,
        )
        return result

    # ── Path A: inline blob ──────────────────────────────────────────

    def _load_inline_blob(self, video_path: Path) -> Any:
        from google.genai import types
        try:
            data = video_path.read_bytes()
        except OSError as exc:
            raise StoryUnderstandingError(f"读取视频文件失败：{exc}") from exc
        return types.Part.from_bytes(data=data, mime_type="video/mp4")

    # ── Path B: File API（> 18MB）────────────────────────────────────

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
                    "[StoryUnderstanding] upload ok attempt=%d/%d elapsed=%dms size=%.1fMB",
                    upload_attempt, _UPLOAD_MAX_RETRIES, elapsed, size_mb,
                )
                break
            except Exception as exc:
                elapsed = int((time.time() - attempt_start) * 1000)
                category = _classify_network_error(exc)
                _logger.warning(
                    "[StoryUnderstanding] upload attempt %d/%d failed after %dms (category=%s): %s",
                    upload_attempt, _UPLOAD_MAX_RETRIES, elapsed,
                    category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise StoryUnderstandingError(_NETWORK_ERROR_MESSAGES[category]) from exc
                upload_last_exc = exc
                if upload_attempt < _UPLOAD_MAX_RETRIES:
                    time.sleep(_UPLOAD_RETRY_DELAY * upload_attempt)
                    continue
                if category in _NETWORK_ERROR_MESSAGES:
                    raise StoryUnderstandingError(_NETWORK_ERROR_MESSAGES[category]) from exc
                raise StoryUnderstandingError(f"Gemini 视频上传失败：{exc}") from exc

        if uploaded is None:
            raise StoryUnderstandingError(
                f"Gemini 上传失败({_UPLOAD_MAX_RETRIES} 次): {upload_last_exc}"
            )

        # File API 上传完不是立即可用，要 poll 到 state=ACTIVE
        name = str(uploaded.name)
        poll_deadline = time.monotonic() + _UPLOAD_POLL_TIMEOUT
        while True:
            try:
                refreshed: Any = client.files.get(name=name)
            except Exception as exc:
                raise StoryUnderstandingError(f"Gemini 文件状态查询失败：{exc}") from exc
            state = str(getattr(refreshed.state, "name", refreshed.state)).upper()
            if state == "ACTIVE":
                return refreshed
            if state == "FAILED":
                raise StoryUnderstandingError(
                    "Gemini 文件处理失败 — 检查视频是否损坏或格式异常(推荐 H.264 mp4)。"
                )
            if time.monotonic() > poll_deadline:
                raise StoryUnderstandingError(
                    f"Gemini 文件处理超时({int(_UPLOAD_POLL_TIMEOUT)}s)，服务端未返回 ACTIVE。"
                )
            time.sleep(_UPLOAD_POLL_INTERVAL)


# ── JSON 解析 ─────────────────────────────────────────────────────────


def _parse(reply: str) -> StoryUnderstanding:
    """剥 markdown 围栏 → json.loads → 强类型化每个字段。

    所有字符串都 .strip()；空数据按"无信息"处理（空字符串 / 空列表）。
    schema 是 required 强制的，理论上不会有 KeyError；防御性兜底全填 ""。
    """
    raw = reply.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise StoryUnderstandingError(
            f"JSON 不合法：{exc}；首 200 字符: {raw[:200]}"
        ) from exc
    if not isinstance(data, dict):
        raise StoryUnderstandingError(f"返回顶层不是 object: {type(data).__name__}")
    d = cast(dict[str, Any], data)

    pacing = str(d.get("pacing") or "medium").strip().lower()
    if pacing not in ("fast", "medium", "slow"):
        pacing = "medium"

    return StoryUnderstanding(
        logline=str(d.get("logline") or "").strip(),
        genre=str(d.get("genre") or "").strip(),
        tone=str(d.get("tone") or "").strip(),
        pacing=pacing,
        visual_style=str(d.get("visual_style") or "").strip(),
        protagonists=[_parse_protagonist(p) for p in _list(d.get("protagonists"))],
        supporting_cast=[_parse_protagonist(p) for p in _list(d.get("supporting_cast"))],
        recurring_scenes=[_parse_scene(s, lock_default=True) for s in _list(d.get("recurring_scenes"))],
        oneshot_scenes=[_parse_scene(s, lock_default=False) for s in _list(d.get("oneshot_scenes"))],
        key_props=[_parse_prop(p) for p in _list(d.get("key_props"))],
        narrative_beats=[_parse_beat(b) for b in _list(d.get("narrative_beats"))],
        inferred_script_md=str(d.get("inferred_script_md") or "").strip(),
        raw_response_chars=len(reply),
    )


def _list(v: object) -> list[Any]:
    return cast(list[Any], v) if isinstance(v, list) else []


def _appearances(v: object) -> list[tuple[float, float]]:
    """``[[start_s, end_s], ...]`` → 严格类型化。无效项静默跳过。"""
    out: list[tuple[float, float]] = []
    for item in _list(v):
        if isinstance(item, list) and len(cast(list[Any], item)) >= 2:
            pair = cast(list[Any], item)
            try:
                a, b = float(pair[0]), float(pair[1])
            except (TypeError, ValueError):
                continue
            if b >= a:
                out.append((a, b))
    return out


def _parse_protagonist(raw: object) -> StoryProtagonist:
    if not isinstance(raw, dict):
        # schema required 保护下不应该到这；防御性返回空 protagonist。
        return StoryProtagonist(
            id="", name="", role="", screen_time_pct=0,
            visual_anchor_ts=0.0, appearances=[], arc="", prompt_seed="",
        )
    d = cast(dict[str, Any], raw)
    try:
        screen_time = int(d.get("screen_time_pct") or 0)
    except (TypeError, ValueError):
        screen_time = 0
    try:
        anchor = float(d.get("visual_anchor_ts") or 0.0)
    except (TypeError, ValueError):
        anchor = 0.0
    return StoryProtagonist(
        id=str(d.get("id") or "").strip(),
        name=str(d.get("name") or "").strip(),
        role=str(d.get("role") or "").strip(),
        screen_time_pct=max(0, min(100, screen_time)),
        visual_anchor_ts=anchor,
        appearances=_appearances(d.get("appearances")),
        arc=str(d.get("arc") or "").strip(),
        prompt_seed=str(d.get("prompt_seed") or "").strip(),
    )


def _parse_scene(raw: object, *, lock_default: bool) -> StoryScene:
    if not isinstance(raw, dict):
        return StoryScene(
            id="", name="", appearances=[], visual_anchor_ts=0.0,
            prompt_seed="", lock_consistency=lock_default,
        )
    d = cast(dict[str, Any], raw)
    try:
        anchor = float(d.get("visual_anchor_ts") or 0.0)
    except (TypeError, ValueError):
        anchor = 0.0
    lock_raw = d.get("lock_consistency")
    lock = bool(lock_raw) if isinstance(lock_raw, bool) else lock_default
    return StoryScene(
        id=str(d.get("id") or "").strip(),
        name=str(d.get("name") or "").strip(),
        appearances=_appearances(d.get("appearances")),
        visual_anchor_ts=anchor,
        prompt_seed=str(d.get("prompt_seed") or "").strip(),
        lock_consistency=lock,
    )


def _parse_prop(raw: object) -> StoryProp:
    if not isinstance(raw, dict):
        return StoryProp(
            id="", name="", appearances=[], visual_anchor_ts=0.0, prompt_seed="",
        )
    d = cast(dict[str, Any], raw)
    try:
        anchor = float(d.get("visual_anchor_ts") or 0.0)
    except (TypeError, ValueError):
        anchor = 0.0
    return StoryProp(
        id=str(d.get("id") or "").strip(),
        name=str(d.get("name") or "").strip(),
        appearances=_appearances(d.get("appearances")),
        visual_anchor_ts=anchor,
        prompt_seed=str(d.get("prompt_seed") or "").strip(),
    )


def _parse_beat(raw: object) -> NarrativeBeat:
    if not isinstance(raw, dict):
        return NarrativeBeat(
            beat_idx=0, time_range=(0.0, 0.0), intent="", tension=1,
            dialogue_summary="",
        )
    d = cast(dict[str, Any], raw)
    try:
        idx = int(d.get("beat_idx") or 0)
    except (TypeError, ValueError):
        idx = 0
    tr_raw = d.get("time_range")
    if isinstance(tr_raw, list) and len(cast(list[Any], tr_raw)) >= 2:
        tr = cast(list[Any], tr_raw)
        try:
            start, end = float(tr[0]), float(tr[1])
        except (TypeError, ValueError):
            start, end = 0.0, 0.0
    else:
        start, end = 0.0, 0.0
    try:
        tension = int(d.get("tension") or 1)
    except (TypeError, ValueError):
        tension = 1
    tension = max(1, min(5, tension))
    return NarrativeBeat(
        beat_idx=idx,
        time_range=(start, end),
        intent=str(d.get("intent") or "").strip(),
        tension=tension,
        dialogue_summary=str(d.get("dialogue_summary") or "").strip(),
    )


__all__ = [
    "StoryUnderstanding",
    "StoryUnderstandingError",
    "StoryUnderstandingService",
    "GeminiStoryUnderstandingService",
    "StoryProtagonist",
    "StoryScene",
    "StoryProp",
    "NarrativeBeat",
]
