"""参考视频翻拍 V2 — Stage 1 全局理解 service。

跟原 ``video_caption_service``(逐镜头碎片分析)不同,这个 service 一次性
看整段视频的稀疏关键帧 + ASR 全文,让 Gemini Pro 给出**贯穿性的故事/角
色/场景/道具结构**,作为后续 Stage 2(镜头拆解 + 关联)和 Stage 3(用
户改写种子)的数据源。

为啥不用现有的 ``video_caption_service``:
  • 它只看 3 张静态关键帧、每段独立分析,看不出动作连贯、剧情线
  • 它不读 ASR 文本,旁白/台词全丢
  • 它输出的 dialogue 字段几乎永远 null(从静态帧看不出口型)
  • 它没有"角色清单 / 场景清单"概念,反推结果是 30 张明信片,拼不成
    剧本 — 用户期望"翻拍这个视频但换主角",当前流程要逐 card 改

输出:``ReferenceAnalysis`` —
  • characters / scenes / props 各自带 ``ref_frame_ts_ms`` 字段,
    Stage 3 apply 时会从这个时间戳抽帧作 ``AssetEntry.referenceImages``
    的初始内容,用户后续在 assets 页"换脸"时直接覆盖即可
  • story_arc / visual_style — Stage 2 反推每个 shot 时作上下文,
    保证镜头描述连贯
  • narration_full_text — Phase 3 配音模块的输入

Schema 用 dict-style JSON Schema 而非 pydantic,因为
``_schema_to_gemini`` 已经能把 dict 直接吃下,简化依赖。
"""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Protocol, cast

from gemini_client_factory import make_gemini_client
from services.video_probe_service import VideoProbeService

_logger = logging.getLogger(__name__)

# Gemini Pro 处理跨镜头叙事比 Flash 强很多;一次性大调用值得这个钱。
# 用户在 settings 改 ASR 模型不影响这里 — 这是独立的"全局理解"通道。
_DEFAULT_MODEL = "gemini-pro-latest"
_MAX_ATTEMPTS = 2
_RETRY_SLEEP_SECONDS = 2.0
# 抽帧密度:每 2 秒一张。1 分钟视频 = 30 帧,5 分钟 = 150 帧。Gemini 单
# 次 inline 输入限制约 20MB,30 帧 ≤ 50KB JPEG = 1.5MB,150 帧 = 7.5MB,
# 都安全。超长视频(> 8 分钟)会触发上限,我们 cap 到 240 帧。
_FRAME_INTERVAL_SECONDS = 2.0
_MAX_FRAMES = 240


class ReferenceVideoAnalysisError(RuntimeError):
    """无 API key / Gemini 调用失败 / JSON 不合规 / 抽帧失败时抛。"""


@dataclass(frozen=True)
class ReferenceCharacter:
    """一个被识别的角色。``ref_frame_ts_ms`` 指向这个角色"长相最清晰"
    的那一帧的时间戳(不是关键帧序号),后续 apply 时从原视频 seek 到这
    个时间戳抽一张 PNG 作为 ``AssetEntry.referenceImages[0]``。用户在
    assets 页面看到这张图,然后点"换脸"上传/生成新角色形象。"""
    name: str                  # "小少爷" / "管家"
    role: str                  # "主角" / "配角" / "路人"
    traits: str                # "年轻男性,长发,着白色长衫" — 短形容词串
    visual_description: str    # 详细描述,直接写入 AssetEntry.prompt
    ref_frame_ts_ms: int       # 在原视频中的时间戳(用于 keyframe 截取)


@dataclass(frozen=True)
class ReferenceScene:
    name: str                  # "古代书房" / "雨夜街角"
    description: str
    ref_frame_ts_ms: int


@dataclass(frozen=True)
class ReferenceProp:
    name: str                  # "玉佩" / "雨伞" / "古书"
    description: str
    ref_frame_ts_ms: int


@dataclass(frozen=True)
class NarrationSegment:
    """ASR 切出来的单段台词/旁白。Stage 2 plan_reference_shots 切对应
    时间窗的 dialogue 时按 start/end 范围聚合;前端配音模块也直接读这
    个数组(精确时间戳比拼好的字符串好处理)。"""
    start_ms: int
    end_ms: int
    text: str


@dataclass(frozen=True)
class ReferenceAnalysis:
    """Stage 1 输出。每个字段都是后续 stage 的输入:
    - story_arc / visual_style → Stage 2 镜头反推上下文
    - characters / scenes / props → Stage 3 apply 落到 popcut.assets
    - narration_full_text → 人类阅读 + 配音模块原始旁白文本
    - narration_segments → Stage 2 切 dialogue;Phase 3 配音 TTS 时间对齐
    - estimated_shot_count → 用作 Stage 2 的预期分镜数对账
    """
    story_arc: str
    genre: str
    visual_style: str
    characters: list[ReferenceCharacter]
    scenes: list[ReferenceScene]
    props: list[ReferenceProp]
    narration_full_text: str
    narration_segments: list[NarrationSegment]
    estimated_shot_count: int


class ReferenceVideoAnalysisService(Protocol):
    def analyze(
        self,
        video_path: Path,
        *,
        asr_text: str = "",
        thumbnail_dir: Path | None = None,
    ) -> ReferenceAnalysis: ...


# ── Gemini Pro 实现 ──────────────────────────────────────────────────────


_SYSTEM_PROMPT = """你是 AIGC 视频翻拍方案设计师。我会给你一段短剧视频抽出的稀疏关键帧(每 2 秒一张),按时间顺序排列;以及 ASR 转出来的完整旁白/台词文本(可能为空)。你的任务是看完整体后,输出能驱动"翻拍"流程的全局结构化数据。

要点:
1. **故事线**:用 2-3 句话讲清这段视频在讲什么,起承转合的节奏。
2. **角色清单**:识别画面中出现的所有有名有姓/有身份的人物。同一个人在不同镜头里只算一个。给每个人挑一帧"长相/状态最清晰"的关键帧,记下它的索引(在我给你的关键帧数组中的 0-based 位置)。
   - role 字段:"主角"(贯穿剧情)/"配角"(出现 ≥2 次)/"路人"(只出现一次,不影响剧情)
   - traits:用短形容词串描述,例:"年轻男性,长发,着白色长衫,文雅气质"
   - visual_description:更详细的视觉描述,3-5 句话,会直接作为后续生成新角色形象的 prompt。重点写**外貌特征**(脸型/发型/年龄段/体态/服装款式/配饰),少写情绪/动作。
3. **场景清单**:不同的物理空间各算一个。"古代书房"、"雨夜街角"。挑最能代表场景的关键帧记索引。
4. **道具清单**:剧情关键道具(玉佩、雨伞、古书等),非关键的环境物品忽略。挑最清晰的关键帧记索引。
5. **整体风格**:画面色调/光线/景别偏好/年代感。一句话。
6. **题材**:"古装短剧"/"都市悬疑"/"职场霸总"/"青春校园"等。

如果某类完全不存在(比如没有任何道具),就返回空数组。

输出严格按照 JSON Schema,不要 markdown 围栏,不要解释,不要废话。"""


# JSON Schema for Gemini structured output. 字段名跟上面 dataclass 严格对齐。
_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "story_arc": {"type": "string"},
        "genre": {"type": "string"},
        "visual_style": {"type": "string"},
        "estimated_shot_count": {"type": "integer"},
        "characters": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "role": {"type": "string"},
                    "traits": {"type": "string"},
                    "visual_description": {"type": "string"},
                    "ref_frame_index": {"type": "integer"},
                },
                "required": ["name", "role", "traits", "visual_description", "ref_frame_index"],
            },
        },
        "scenes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "description": {"type": "string"},
                    "ref_frame_index": {"type": "integer"},
                },
                "required": ["name", "description", "ref_frame_index"],
            },
        },
        "props": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "description": {"type": "string"},
                    "ref_frame_index": {"type": "integer"},
                },
                "required": ["name", "description", "ref_frame_index"],
            },
        },
    },
    "required": ["story_arc", "genre", "visual_style", "characters", "scenes"],
}


class GeminiReferenceVideoAnalysisService:
    """走 Gemini Pro + structured output 的实现。同样的 callable api_key
    模式,运行时刷新 token 不需要重启。"""

    def __init__(
        self,
        *,
        api_key: str | Callable[[], str],
        probe: VideoProbeService,
        model: str = _DEFAULT_MODEL,
    ) -> None:
        self._api_key_src: Callable[[], str] = (
            api_key if callable(api_key) else (lambda k=api_key: k)
        )
        self._probe = probe
        self._model = model

    def analyze(
        self,
        video_path: Path,
        *,
        asr_text: str = "",
        thumbnail_dir: Path | None = None,
    ) -> ReferenceAnalysis:
        from google.genai import types
        if not video_path.is_file():
            raise ReferenceVideoAnalysisError(f"video file not found: {video_path}")
        api_key = self._api_key_src()
        if not api_key:
            raise ReferenceVideoAnalysisError(
                "需要登录 — 视频翻拍分析要求账号登录"
            )

        # 1) 抽稀疏帧。复用现有的 extract_keyframes_evenly,但我们想控制
        # interval 不是 count,所以先 probe 拿时长再算 count。
        probed = self._probe.probe(video_path)
        duration_s = max(1, probed.duration_ms // 1000)
        target_count = max(4, min(_MAX_FRAMES, int(duration_s / _FRAME_INTERVAL_SECONDS)))
        kf_dir = thumbnail_dir or (video_path.parent / ".reference_v2_kf")
        kf_dir.mkdir(parents=True, exist_ok=True)
        try:
            frames = self._probe.extract_keyframes_evenly(
                video_path, target_count, kf_dir,
            )
        except Exception as exc:
            raise ReferenceVideoAnalysisError(
                f"关键帧抽取失败:{exc}(检查 ffmpeg 是否在 PATH)"
            ) from exc
        if not frames:
            raise ReferenceVideoAnalysisError("关键帧抽取返回空数组")

        # 2) 构造 Gemini Pro 调用。frames 是 [(ts_ms, path)],按 ts 升序。
        client = make_gemini_client(api_key)
        gen_config = types.GenerateContentConfig(
            system_instruction=_SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=_RESPONSE_SCHEMA,
        )

        # 把帧按时间顺序 inline,user_text 给 Gemini 上下文(总时长、ASR、帧总数)
        user_text = (
            f"视频总时长: {duration_s} 秒\n"
            f"关键帧数: {len(frames)}(每 ~{_FRAME_INTERVAL_SECONDS:.0f} 秒一张,按时间顺序)\n"
            f"ASR 文本(完整旁白/台词,可能为空):\n"
            f"---\n{asr_text or '(ASR 未提供或转录为空)'}\n---\n\n"
            "看完关键帧序列后输出结构化 JSON。"
        )
        parts: list[Any] = [user_text]
        for _ts_ms, path in frames:
            parts.append(types.Part.from_bytes(
                data=path.read_bytes(),
                mime_type="image/jpeg",
            ))

        # 3) 调用 + 重试
        last_exc: Exception | None = None
        reply_text = ""
        elapsed_ms = 0
        for attempt in range(1, _MAX_ATTEMPTS + 1):
            t0 = time.time()
            try:
                _logger.info(
                    "[RefVideoAnalysis] start model=%s frames=%d duration=%ds asr_chars=%d attempt=%d/%d",
                    self._model, len(frames), duration_s, len(asr_text or ""),
                    attempt, _MAX_ATTEMPTS,
                )
                resp: Any = client.models.generate_content(
                    model=self._model,
                    contents=parts,
                    config=gen_config,
                )
                reply_text = str(resp.text or "")
                elapsed_ms = int((time.time() - t0) * 1000)
                _logger.info(
                    "[RefVideoAnalysis] ok elapsed=%dms reply_chars=%d",
                    elapsed_ms, len(reply_text),
                )
                break
            except Exception as exc:
                last_exc = exc
                _logger.warning(
                    "[RefVideoAnalysis] attempt %d/%d failed: %s",
                    attempt, _MAX_ATTEMPTS, exc,
                )
                if attempt < _MAX_ATTEMPTS:
                    time.sleep(_RETRY_SLEEP_SECONDS * attempt)

        # 4) 清理关键帧文件(失败也要清,免得堆积)
        for _ts_ms, path in frames:
            try:
                path.unlink(missing_ok=True)
            except OSError:
                pass

        if not reply_text:
            raise ReferenceVideoAnalysisError(
                f"Gemini 调用失败({_MAX_ATTEMPTS} 次重试后):{last_exc}"
            )

        # 5) parse + map ref_frame_index → ref_frame_ts_ms
        return _parse(reply_text, frames=frames, asr_text=asr_text)


# ── parser ────────────────────────────────────────────────────────────────


def _parse(
    reply_text: str,
    *,
    frames: list[tuple[int, Path]],
    asr_text: str,
) -> ReferenceAnalysis:
    """把 LLM 返回的 JSON 字符串解成 dataclass。``ref_frame_index`` 转
    回 ``ref_frame_ts_ms``;越界时 clamp 到 [0, len-1]。"""
    raw = reply_text.strip()
    # response_mime_type=application/json 应该不会有围栏,但兜个底
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()

    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ReferenceVideoAnalysisError(
            f"Gemini JSON 不合法:{exc};首 200 字符:{raw[:200]}"
        ) from exc
    if not isinstance(data, dict):
        raise ReferenceVideoAnalysisError(
            f"Gemini 返回顶层不是 object:{type(data).__name__}"
        )
    d = cast(dict[str, Any], data)

    def _ts_for_frame_index(idx: int) -> int:
        if not frames:
            return 0
        clamped = max(0, min(len(frames) - 1, idx))
        return frames[clamped][0]

    def _parse_chars(items_raw: object) -> list[ReferenceCharacter]:
        out: list[ReferenceCharacter] = []
        if not isinstance(items_raw, list):
            return out
        items = cast(list[Any], items_raw)
        for raw_item in items:
            if not isinstance(raw_item, dict):
                continue
            item = cast(dict[str, Any], raw_item)
            try:
                out.append(ReferenceCharacter(
                    name=str(item.get("name") or "未命名").strip(),
                    role=str(item.get("role") or "配角").strip(),
                    traits=str(item.get("traits") or "").strip(),
                    visual_description=str(item.get("visual_description") or "").strip(),
                    ref_frame_ts_ms=_ts_for_frame_index(int(item.get("ref_frame_index") or 0)),
                ))
            except (ValueError, TypeError):
                continue
        return out

    def _parse_named_items(
        items_raw: object,
    ) -> list[tuple[str, str, int]]:
        """共用 scene/prop 解析(它们 schema 一致:name/description/ref_frame_index)。"""
        out: list[tuple[str, str, int]] = []
        if not isinstance(items_raw, list):
            return out
        items = cast(list[Any], items_raw)
        for raw_item in items:
            if not isinstance(raw_item, dict):
                continue
            item = cast(dict[str, Any], raw_item)
            try:
                out.append((
                    str(item.get("name") or "未命名").strip(),
                    str(item.get("description") or "").strip(),
                    _ts_for_frame_index(int(item.get("ref_frame_index") or 0)),
                ))
            except (ValueError, TypeError):
                continue
        return out

    scenes = [
        ReferenceScene(name=n, description=desc, ref_frame_ts_ms=ts)
        for n, desc, ts in _parse_named_items(d.get("scenes"))
    ]
    props = [
        ReferenceProp(name=n, description=desc, ref_frame_ts_ms=ts)
        for n, desc, ts in _parse_named_items(d.get("props"))
    ]

    return ReferenceAnalysis(
        story_arc=str(d.get("story_arc") or "").strip(),
        genre=str(d.get("genre") or "").strip(),
        visual_style=str(d.get("visual_style") or "").strip(),
        characters=_parse_chars(d.get("characters")),
        scenes=scenes,
        props=props,
        narration_full_text=asr_text,
        narration_segments=[],  # 由 caller(编排层)填,这层不直接接触 ASR segments
        estimated_shot_count=int(d.get("estimated_shot_count") or 0),
    )


__all__ = [
    "ReferenceAnalysis",
    "ReferenceCharacter",
    "ReferenceScene",
    "ReferenceProp",
    "NarrationSegment",
    "ReferenceVideoAnalysisService",
    "ReferenceVideoAnalysisError",
    "GeminiReferenceVideoAnalysisService",
]
