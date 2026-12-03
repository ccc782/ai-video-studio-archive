"""V4 Stage B — 叙事级分镜规划（Gemini 2.5 Pro 第二次调用）。

跟 Stage A ``StoryUnderstandingService`` 的关系：
  • Stage A 看整片输出 StoryUnderstanding（剧本 + 主角 + 场景实体 + 节拍）
  • Stage B **依赖 Stage A 的产物**，把 StoryUnderstanding JSON 作为 prompt
    一部分输入，跟视频一起送 Gemini Pro 再来一次，让模型按叙事节拍而非物理
    cut 数拆分镜
  • Stage B 的关键契约：每个 shot 的 ``character_ids`` / ``scene_id`` /
    ``prop_ids`` 必须引用 Stage A 列出的合法 id —— 在 Stage B 内部
    ``GeminiShotPlanService`` 把整个 Stage A JSON 拼到 system prompt，模型
    自然按 id 引用；本 service 解析时做一次 cross-check，违约的 id 丢弃

为啥不合并到 Stage A 一次调用：
  • PoC 实测（2026-05-14）两次调用胜过一次：Stage A 输出 schema 嵌套深 7 倍，
    跟 Stage B 的 21 个 shot 数组一起强塞一次响应会爆 schema 复杂度，幻觉率
    上升 + JSON 截断风险
  • 任务隔离：A 关注"这片说了什么"，B 关注"我要怎么拍出来"，模型在单一任务
    上发挥更稳定

为啥用 Pro：
  • 看视频 + 长上下文 prompt（Stage A JSON ≈ 8000 字符）+ 长结构化输出
    （21 个 shot × 300+ 字 prompt ≈ 15000 字符）— Flash 实测会把 prompt 字数
    打到 100 字以下，丢全局风格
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

from services.story_understanding_service import StoryUnderstanding
from popcut.seedance_guide import SEEDANCE_PROMPT_GUIDE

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
class PlannedShot:
    """Stage B 规划出的一个分镜单元。

    跟前端 ShotCard 不是同一个数据结构 —— PlannedShot 是 service 的产物，
    V4 编排（``popcut/reference_v4/process.py``）会用它构造 ShotCard 时合并
    物理切片 path、ASR dialogue 对齐等。
    """

    shot_idx: int
    time_range: tuple[float, float]
    beat_idx: int
    character_ids: list[str]
    scene_id: str
    prop_ids: list[str]
    shot_type: str
    camera_movement: str
    lighting: str
    action: str
    emotion: str
    dialogue: str
    prompt: str  # 300-600 字完整 prompt，可直接喂 Seedance


@dataclass(frozen=True)
class ShotPlan:
    """Stage B 的完整产物 — V4 编排转 ShotCard 列表的源数据。"""

    shots: list[PlannedShot]
    raw_response_chars: int = 0


class ShotPlanError(RuntimeError):
    """无 api_key / 视频缺失 / Gemini 失败 / JSON 不合规。"""


class ShotPlanService(Protocol):
    def plan(
        self,
        video_path: Path,
        story: StoryUnderstanding,
    ) -> ShotPlan: ...


# ── Gemini 2.5 Pro 实现 ──────────────────────────────────────────────


_SYSTEM_PROMPT = """你是 AIGC 视频翻拍的分镜规划专家，同时是高级摄影师 +
视觉分析师 + 运动力学描述员。你的工作:把视频拆解成极度细颗粒的、逐帧
的、富有动感的文本分镜规划。

我已经做完了 Stage A 整体故事理解(我会把 StoryUnderstanding JSON 给你
作为参考)。现在请你结合 StoryUnderstanding + 完整参考视频，**按叙事
节拍**重新规划分镜——不要按物理 cut 数。每个 shot 是一个独立的可拍摄
单元，对应剧本里的一个具体动作 / 对白瞬间。

═══════════════════════════════════════════════════════════════════════
分析方法 — HYPER-GRANULAR VIDEO ANALYSIS (用于每个 shot 的 prompt 字段)
═══════════════════════════════════════════════════════════════════════

写 prompt 字段时必须捕捉这 5 个维度,**全部都要有**:

  1. Visual Framing 视觉构图
       景别 / 镜头类型 / 光照(冷/暖/方向/强度) / 构图重心 / 色调风格
       例: "竖屏手机拍摄,刺眼暖色顶光厨房,镜头持续轻微抖动,
            一个业余者单手持机"

  2. Subjects 主体
       逐项描述出现在帧里的人物 / 服装 / 表情 / 姿态 / 微表情。
       **严禁使用 IP / 演员 / 角色名** —— 只用外貌、衣着、体型描述
       (例: "灰色宽松卫衣的男人" 而非 "陈伟霆";引用 Stage A 的
       prompt_seed 而非 name)

  3. Action 动作
       Frame-by-frame 微动作 + 动力学描述。说清重量转移、肌肉发力、
       身体倾斜、姿态变化。**不止描述"做了什么",还要描述身体怎么做**。
       例: "他猛地把右肩往下沉一拍,接着用爆发式过头力把胳膊往上甩,
            动量明显超过煎饼能承受的;煎饼直直冲向画面外的天花板"

  4. Camera Dynamics 摄影机动力学
       把摄影机当成一个独立的物理实体。描述它的:
         • 微抖(amateur smartphone micro-shake)
         • 强迫透视 / 仰角 / 俯角
         • 突然的自动对焦调整 / 镜头眩光 / 运动模糊
         • whip-pan、jerk(机震)、flinch(操机者的本能反应)
         例: "煎饼撞天花板瞬间,摄影机猛地向下抽搐 + 左偏 — 操机者
              本能性闪躲"
       这一段决定生成视频是"AI 平滑感"还是"真实手持感"。

  5. Audio / Pacing 声音 / 节奏
       完整转录对白(用引号),例 "Watch this!"。
       穷举所有声音:脚步声 / 撞击声 / whoosh / 玻璃碎裂 / 喘气 /
       笑 / 尖叫 / 背景音乐 / 环境噪声。
       描述节奏:缓 / 稳 / 突然爆破 / 渐强。

═══════════════════════════════════════════════════════════════════════
输出严格 JSON,不要 markdown 围栏
═══════════════════════════════════════════════════════════════════════

shots: 分镜数组。
  每项 { shot_idx, time_range, beat_idx,
         character_ids, scene_id, prop_ids,
         shot_type, camera_movement, lighting,
         action, emotion, dialogue,
         prompt }

  • shot_idx: 从 1 起算
  • time_range: [start_sec, end_sec],对应原视频中可切片的时段
  • beat_idx: 这镜属于 StoryUnderstanding.narrative_beats 哪一节拍
  • character_ids: 出现在这镜的人物 ID 数组,引用 Stage A 的 id 字段
    (空数组表示空镜 / 纯环境镜头)
  • scene_id: 这镜的场景 ID,引用 Stage A 的 recurring_scenes/oneshot_scenes
  • prop_ids: 出现的关键道具 ID 数组
  • shot_type: 景别,从 ["ECU","CU","MCU","MS","MLS","LS","ELS"] 中选
  • camera_movement: 运镜,从 ["fixed","pan","tilt","dolly_in","dolly_out",
    "tracking","handheld","crane","zoom_in","zoom_out","arc"] 中选
  • lighting: 1 句话光线描述
  • action: 1 句话主体动作 — **必须含动力学**,例 "右肩猛地下沉积蓄,
    爆发式过头力上甩,动量过载"(而不是干瘪的"举手")
  • emotion: 1 句话主体情绪,例 "克制的怒意" / "未意识到的傲慢"
  • dialogue: 这镜对白(逐字+引号保留),无对白填 ""
  • prompt: **400-700 字**的完整生图 / 视频 prompt,**必须包含上面 5 个
    维度(Visual Framing / Subjects / Action / Camera Dynamics / Audio)
    的完整内容**。结构推荐:

      [全局风格]      引用 StoryUnderstanding.tone + visual_style
      [Visual Framing] 景别 + 光照 + 色调
      [Subjects]      引用 character_ids 的 prompt_seed (绝不用名字)
                      + 这镜里他们的微表情 / 姿态
      [Action]        动力学叙事 — 重量 / 张力 / 冲击 / 微动作
      [Camera Dynamics] 镜头当独立物体的反应 — 抖 / 闪躲 / whip-pan
      [Audio]         全部声音 + 完整对白引号

    必须直接可喂 Seedance 2.0 / 即梦 / Kling,不需要任何后处理。

**重要原则**:
  • 分镜数应该匹配剧情节拍数,通常 = beats × 2-4 倍。一段 60s 视频
    合理分镜数约 8-20 个。不要切过细(每秒一镜)也不要过粗(整段一镜)。
  • character_ids 必须用 Stage A 给的 id,不能新建。
    场景同理 — 如果 Stage A 没列就别引用。
  • **No IP Names**: prompt 字段里描述人物时,引用 Stage A 的 prompt_seed
    (外貌描述),**不要写演员名 / 角色名 / IP 名**。否则模型会"复制脸"
    而非"复刻风格",生成片就有版权风险。
  • prompt 必须包含**完整可用信息**,不依赖任何外部上下文。Seedance
    工程师拿到这一段 prompt 就能复刻这一镜。
  • time_range 之间允许有 gap(剧情不需要的过渡可以不拆),但相邻
    shot 不能时间重叠。
  • Camera-as-character: 如果原片是手持 / 业余手机 / 突发抓拍 — 一定要
    描述镜头本身的物理反应(抖动 / 闪躲 / 失焦)。这是"真实感"的关键。
"""


_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "shots": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "shot_idx":         {"type": "integer"},
                    "time_range":       {"type": "array", "items": {"type": "number"}},
                    "beat_idx":         {"type": "integer"},
                    "character_ids":    {"type": "array", "items": {"type": "string"}},
                    "scene_id":         {"type": "string"},
                    "prop_ids":         {"type": "array", "items": {"type": "string"}},
                    "shot_type":        {"type": "string"},
                    "camera_movement":  {"type": "string"},
                    "lighting":         {"type": "string"},
                    "action":           {"type": "string"},
                    "emotion":          {"type": "string"},
                    "dialogue":         {"type": "string"},
                    "prompt":           {"type": "string"},
                },
                "required": [
                    "shot_idx", "time_range", "beat_idx",
                    "character_ids", "scene_id",
                    "shot_type", "camera_movement",
                    "action", "prompt",
                ],
            },
        },
    },
    "required": ["shots"],
}


# ── 网络错误分类（跟 StoryUnderstanding 同口径）───────────────────────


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
    "proxy":      "分镜规划失败：代理连接不通 — 请检查本地代理是否运行或切换节点。",
    "dns":        "分镜规划失败：DNS 解析失败 — 无法访问 Gemini，请检查网络/DNS。",
    "timeout":    "分镜规划超时 — 参考片可能过大或代理拥堵，请切换节点或裁短视频后重试。",
    "ssl":        "分镜规划失败：SSL/TLS 握手异常 — 检查代理证书或系统时间。",
    "connection": "分镜规划失败：网络连接中断，请稍后重试。",
}

_FAIL_FAST_CATEGORIES = frozenset({"proxy", "dns", "auth"})


def _story_to_json_str(story: StoryUnderstanding) -> str:
    """把 StoryUnderstanding 转成喂给 Stage B 的 JSON 字符串。

    保留 id / name / appearances / prompt_seed 等模型需要的字段；丢掉
    inferred_script_md（避免 prompt 过长 — Stage B 看视频本身就有上下文，
    不需要再读一遍 1500-2000 字的剧本.md）。
    """
    payload: dict[str, Any] = {
        "logline": story.logline,
        "genre": story.genre,
        "tone": story.tone,
        "pacing": story.pacing,
        "visual_style": story.visual_style,
        "protagonists": [
            {
                "id": p.id, "name": p.name, "role": p.role,
                "appearances": [list(a) for a in p.appearances],
                "arc": p.arc, "prompt_seed": p.prompt_seed,
            }
            for p in story.protagonists
        ],
        "supporting_cast": [
            {
                "id": p.id, "name": p.name, "role": p.role,
                "appearances": [list(a) for a in p.appearances],
                "prompt_seed": p.prompt_seed,
            }
            for p in story.supporting_cast
        ],
        "recurring_scenes": [
            {
                "id": s.id, "name": s.name,
                "appearances": [list(a) for a in s.appearances],
                "prompt_seed": s.prompt_seed,
                "lock_consistency": s.lock_consistency,
            }
            for s in story.recurring_scenes
        ],
        "oneshot_scenes": [
            {
                "id": s.id, "name": s.name,
                "appearances": [list(a) for a in s.appearances],
                "prompt_seed": s.prompt_seed,
                "lock_consistency": s.lock_consistency,
            }
            for s in story.oneshot_scenes
        ],
        "key_props": [
            {
                "id": p.id, "name": p.name,
                "appearances": [list(a) for a in p.appearances],
                "prompt_seed": p.prompt_seed,
            }
            for p in story.key_props
        ],
        "narrative_beats": [
            {
                "beat_idx": b.beat_idx,
                "time_range": list(b.time_range),
                "intent": b.intent,
                "tension": b.tension,
                "dialogue_summary": b.dialogue_summary,
            }
            for b in story.narrative_beats
        ],
    }
    return json.dumps(payload, ensure_ascii=False)


def _valid_ids(story: StoryUnderstanding) -> tuple[set[str], set[str], set[str]]:
    """返回 ``(character_ids, scene_ids, prop_ids)`` — Stage B 解析时
    cross-check 用，引用了 Stage A 没列的 id 静默丢弃（不阻断整体）。"""
    char_ids = (
        {p.id for p in story.protagonists if p.id}
        | {p.id for p in story.supporting_cast if p.id}
    )
    scene_ids = (
        {s.id for s in story.recurring_scenes if s.id}
        | {s.id for s in story.oneshot_scenes if s.id}
    )
    prop_ids = {p.id for p in story.key_props if p.id}
    return char_ids, scene_ids, prop_ids


class GeminiShotPlanService:
    """生产实现 — 调 Gemini 2.5 Pro 看 mp4 + StoryUnderstanding JSON 规划分镜。"""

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

    def plan(
        self,
        video_path: Path,
        story: StoryUnderstanding,
    ) -> ShotPlan:
        from google.genai import types
        if not video_path.is_file():
            raise ShotPlanError(f"video file not found: {video_path}")
        api_key = self._api_key_src()
        if not api_key:
            raise ShotPlanError(
                "需要登录 — 分镜规划要求账号登录。请点击右上角登录后重试。"
            )

        client = make_gemini_client(api_key)

        try:
            size_bytes = video_path.stat().st_size
        except OSError:
            size_bytes = 0
        size_mb = size_bytes / (1024 * 1024)

        if size_bytes <= _INLINE_MAX_BYTES:
            _logger.info(
                "[ShotPlan] inline path size=%.1fMB file=%s",
                size_mb, video_path.name,
            )
            video_part: Any = self._load_inline_blob(video_path)
        else:
            _logger.info(
                "[ShotPlan] file-api path size=%.1fMB file=%s",
                size_mb, video_path.name,
            )
            video_part = self._upload_via_file_api(client, video_path, size_mb)

        gen_config = types.GenerateContentConfig(
            system_instruction=_SYSTEM_PROMPT + SEEDANCE_PROMPT_GUIDE,
            response_mime_type="application/json",
            response_schema=_RESPONSE_SCHEMA,
        )

        story_json = _story_to_json_str(story)
        contents: list[Any] = [
            "以下是 Stage A 故事理解 JSON：",
            story_json,
            "请基于上面这个理解 + 下面这段参考视频，输出分镜规划 JSON。",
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
                    "[ShotPlan] generate_content ok attempt=%d/%d reply_chars=%d",
                    attempt, _CHAT_MAX_RETRIES, len(reply_text),
                )
                break
            except Exception as exc:
                category = _classify_network_error(exc)
                _logger.warning(
                    "[ShotPlan] attempt %d/%d failed (category=%s): %s",
                    attempt, _CHAT_MAX_RETRIES, category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise ShotPlanError(_NETWORK_ERROR_MESSAGES[category]) from exc
                last_exc = exc
                if attempt < _CHAT_MAX_RETRIES:
                    time.sleep(1.5 * attempt)

        if not reply_text:
            if last_exc is not None:
                category = _classify_network_error(last_exc)
                if category in _NETWORK_ERROR_MESSAGES:
                    raise ShotPlanError(_NETWORK_ERROR_MESSAGES[category]) from last_exc
            raise ShotPlanError(
                f"Gemini 调用失败({_CHAT_MAX_RETRIES} 次): "
                f"{type(last_exc).__name__ if last_exc else 'unknown'}: {last_exc}"
            )

        char_ids, scene_ids, prop_ids = _valid_ids(story)
        result = _parse(
            reply_text,
            valid_character_ids=char_ids,
            valid_scene_ids=scene_ids,
            valid_prop_ids=prop_ids,
        )
        total_ms = int((time.perf_counter() - start) * 1000)
        _logger.info(
            "[ShotPlan] ok shots=%d prompt_chars_median=%d elapsed=%dms",
            len(result.shots),
            _median_prompt_chars(result.shots),
            total_ms,
        )
        return result

    # ── Path A: inline blob ──────────────────────────────────────────

    def _load_inline_blob(self, video_path: Path) -> Any:
        from google.genai import types
        try:
            data = video_path.read_bytes()
        except OSError as exc:
            raise ShotPlanError(f"读取视频文件失败：{exc}") from exc
        return types.Part.from_bytes(data=data, mime_type="video/mp4")

    # ── Path B: File API ─────────────────────────────────────────────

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
                    "[ShotPlan] upload ok attempt=%d/%d elapsed=%dms size=%.1fMB",
                    upload_attempt, _UPLOAD_MAX_RETRIES, elapsed, size_mb,
                )
                break
            except Exception as exc:
                elapsed = int((time.time() - attempt_start) * 1000)
                category = _classify_network_error(exc)
                _logger.warning(
                    "[ShotPlan] upload attempt %d/%d failed after %dms (category=%s): %s",
                    upload_attempt, _UPLOAD_MAX_RETRIES, elapsed,
                    category or "unknown", exc,
                )
                if category in _FAIL_FAST_CATEGORIES:
                    raise ShotPlanError(_NETWORK_ERROR_MESSAGES[category]) from exc
                upload_last_exc = exc
                if upload_attempt < _UPLOAD_MAX_RETRIES:
                    time.sleep(_UPLOAD_RETRY_DELAY * upload_attempt)
                    continue
                if category in _NETWORK_ERROR_MESSAGES:
                    raise ShotPlanError(_NETWORK_ERROR_MESSAGES[category]) from exc
                raise ShotPlanError(f"Gemini 视频上传失败：{exc}") from exc

        if uploaded is None:
            raise ShotPlanError(
                f"Gemini 上传失败({_UPLOAD_MAX_RETRIES} 次): {upload_last_exc}"
            )

        name = str(uploaded.name)
        poll_deadline = time.monotonic() + _UPLOAD_POLL_TIMEOUT
        while True:
            try:
                refreshed: Any = client.files.get(name=name)
            except Exception as exc:
                raise ShotPlanError(f"Gemini 文件状态查询失败：{exc}") from exc
            state = str(getattr(refreshed.state, "name", refreshed.state)).upper()
            if state == "ACTIVE":
                return refreshed
            if state == "FAILED":
                raise ShotPlanError(
                    "Gemini 文件处理失败 — 检查视频是否损坏或格式异常(推荐 H.264 mp4)。"
                )
            if time.monotonic() > poll_deadline:
                raise ShotPlanError(
                    f"Gemini 文件处理超时({int(_UPLOAD_POLL_TIMEOUT)}s)，服务端未返回 ACTIVE。"
                )
            time.sleep(_UPLOAD_POLL_INTERVAL)


# ── JSON 解析 ─────────────────────────────────────────────────────────


_VALID_SHOT_TYPES = frozenset(["ECU", "CU", "MCU", "MS", "MLS", "LS", "ELS"])
_VALID_CAMERA_MOVEMENTS = frozenset([
    "fixed", "pan", "tilt", "dolly_in", "dolly_out",
    "tracking", "handheld", "crane", "zoom_in", "zoom_out", "arc",
])


def _parse(
    reply: str,
    *,
    valid_character_ids: set[str],
    valid_scene_ids: set[str],
    valid_prop_ids: set[str],
) -> ShotPlan:
    """剥围栏 → JSON 解析 → 类型化 → cross-check Stage A 的 id 集合。

    跨阶段引用违约（character_ids 引用了 Stage A 没列的 id）静默丢弃 —
    不阻断整体规划。这种偶发幻觉数量极低（PoC 实测 21 镜 0 例），
    阻断会让一次失败毁掉整个翻拍流程，性价比不对。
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
        raise ShotPlanError(
            f"JSON 不合法：{exc}；首 200 字符: {raw[:200]}"
        ) from exc
    if not isinstance(data, dict):
        raise ShotPlanError(f"返回顶层不是 object: {type(data).__name__}")
    d = cast(dict[str, Any], data)

    shots_raw = d.get("shots")
    shots_list = cast(list[Any], shots_raw) if isinstance(shots_raw, list) else []

    shots: list[PlannedShot] = []
    for raw_shot in shots_list:
        shot = _parse_shot(
            raw_shot,
            valid_character_ids=valid_character_ids,
            valid_scene_ids=valid_scene_ids,
            valid_prop_ids=valid_prop_ids,
        )
        if shot is not None:
            shots.append(shot)

    return ShotPlan(shots=shots, raw_response_chars=len(reply))


def _parse_shot(
    raw: object,
    *,
    valid_character_ids: set[str],
    valid_scene_ids: set[str],
    valid_prop_ids: set[str],
) -> PlannedShot | None:
    """单个 shot 解析。返回 None 表示该 shot 完全不可用（schema 错乱），
    调用方跳过它而不是阻断整批。"""
    if not isinstance(raw, dict):
        return None
    d = cast(dict[str, Any], raw)

    try:
        shot_idx = int(d.get("shot_idx") or 0)
    except (TypeError, ValueError):
        shot_idx = 0
    if shot_idx <= 0:
        # shot_idx 是排序依据，缺失等于 shot 无序，整条丢
        return None

    tr_raw = d.get("time_range")
    if isinstance(tr_raw, list) and len(cast(list[Any], tr_raw)) >= 2:
        tr = cast(list[Any], tr_raw)
        try:
            start, end = float(tr[0]), float(tr[1])
        except (TypeError, ValueError):
            return None
        if end < start:
            return None
    else:
        return None

    try:
        beat_idx = int(d.get("beat_idx") or 0)
    except (TypeError, ValueError):
        beat_idx = 0

    # cross-check 与 Stage A 的 id 集合
    char_ids_raw = d.get("character_ids")
    char_ids: list[str] = []
    if isinstance(char_ids_raw, list):
        for cid in cast(list[Any], char_ids_raw):
            if isinstance(cid, str) and cid.strip() in valid_character_ids:
                char_ids.append(cid.strip())

    scene_id_raw = d.get("scene_id")
    scene_id = str(scene_id_raw or "").strip()
    if scene_id and scene_id not in valid_scene_ids:
        # 引用了 Stage A 没列的场景 — 清空但不丢弃整条 shot
        scene_id = ""

    prop_ids_raw = d.get("prop_ids")
    prop_ids: list[str] = []
    if isinstance(prop_ids_raw, list):
        for pid in cast(list[Any], prop_ids_raw):
            if isinstance(pid, str) and pid.strip() in valid_prop_ids:
                prop_ids.append(pid.strip())

    shot_type = str(d.get("shot_type") or "").strip().upper()
    if shot_type not in _VALID_SHOT_TYPES:
        shot_type = "MS"  # medium shot 是最中性的默认

    camera = str(d.get("camera_movement") or "").strip().lower()
    if camera not in _VALID_CAMERA_MOVEMENTS:
        camera = "fixed"

    return PlannedShot(
        shot_idx=shot_idx,
        time_range=(start, end),
        beat_idx=beat_idx,
        character_ids=char_ids,
        scene_id=scene_id,
        prop_ids=prop_ids,
        shot_type=shot_type,
        camera_movement=camera,
        lighting=str(d.get("lighting") or "").strip(),
        action=str(d.get("action") or "").strip(),
        emotion=str(d.get("emotion") or "").strip(),
        dialogue=str(d.get("dialogue") or "").strip(),
        prompt=str(d.get("prompt") or "").strip(),
    )


def _median_prompt_chars(shots: list[PlannedShot]) -> int:
    if not shots:
        return 0
    counts = sorted(len(s.prompt) for s in shots)
    return counts[len(counts) // 2]


__all__ = [
    "ShotPlan",
    "ShotPlanError",
    "ShotPlanService",
    "GeminiShotPlanService",
    "PlannedShot",
]
