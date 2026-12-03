"""Stage 2 编排:逐镜头反推 + 关联到 Stage 1 的角色/场景/道具。

输入:已经跑过 Stage 1 的 ``ReferenceAnalysis``(全局上下文)+ 用户编辑/
默认 scenedetect 出的 ``boundaries``(每段镜头的时间区间)。
输出:``ReferenceShotPlan[]`` —— 每段挂 description / shot_type /
camera_movement / lighting + 关联到 Stage 1 角色名/场景名/道具名 +
切好的 dialogue_text。

跟 V0 ``video_caption_service`` 的核心区别:
  • 每段都把全局上下文(故事线 / 角色清单 / 场景清单 / 道具清单)塞进
    prompt,LLM 不再瞎猜,直接从清单里挑名字
  • dialogue 由我们从 ASR segments 时间窗切片,不靠 LLM 看口型(那是
    V0 的硬伤,看 3 张静态帧基本永远填 null)
  • 每段只抽 1 张中间帧给 LLM 看(V0 抽 3 张),Flash 调用 + 1 张帧
    成本可控

为啥不通过 LLMService 抽象:Gemini multimodal 是天然图像 + 文本调用,
LLMService.chat() 只接受文本 messages。给 chat 加 images 参数会改很多
调用点;直接走 ``genai`` 反而干净。同样的做法 Stage 1 的
``ReferenceVideoAnalysisService`` 已经在用。
"""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, TYPE_CHECKING, cast

from google import genai
from google.genai import types

from gemini_client_factory import make_gemini_client

if TYPE_CHECKING:
    from services.reference_video_analysis_service import ReferenceAnalysis
    from services.video_probe_service import VideoProbeService

_logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "gemini-flash-latest"
_MAX_ATTEMPTS = 2
_RETRY_SLEEP_SECONDS = 1.5


@dataclass(frozen=True)
class ReferenceShotPlan:
    """一段镜头的翻拍计划。``character_names`` / ``scene_name`` /
    ``prop_names`` 是 Stage 1 已知清单里的名字 — Stage 3 apply 时按名
    字匹配到 ``popcut.assets`` 里同名 entry,不需要 LLM 输出 entry id。"""
    start_ms: int
    end_ms: int
    description: str
    shot_type: str           # ECU/CU/MCU/MS/MLS/LS/ELS
    camera_movement: str     # fixed/dolly_in/dolly_out/.../handheld
    lighting: str
    character_names: list[str]
    scene_name: str          # "" = 无场景关联
    prop_names: list[str]
    dialogue_text: str       # 从 ASR 切的当段台词,可能为空


class ReferenceShotPlanError(RuntimeError):
    """LLM 调用失败 / JSON 解析失败 / 抽帧失败时抛。单段失败不阻断整体,
    上层决定是跳过还是降级。"""


_SYSTEM_PROMPT_TEMPLATE = """你是 AIGC 视频翻拍方案专家。你看过整段参考视频,已经抽出全局结构。现在你要逐镜头给出"翻拍"所需的提示词字段。

## 全局上下文(整段视频共用)
- 故事:{story_arc}
- 题材:{genre}
- 视觉风格:{visual_style}

## 角色清单(必须从这里挑名字,不能新创角色)
{characters_block}

## 场景清单(必须从这里挑,不能新创场景)
{scenes_block}

## 道具清单(必须从这里挑,可空)
{props_block}

## 当前镜头(用户输入的具体段)
- 时间:{start_ms}ms → {end_ms}ms({duration_s:.1f}s)
- ASR 切片(该时段的旁白/台词,可能为空):
  ---
  {dialogue}
  ---
- 关键帧:在下方(中间一帧)

## 输出要求
严格 JSON:
{{
  "shot_type": "ECU/CU/MCU/MS/MLS/LS/ELS 之一",
  "camera_movement": "fixed/dolly_in/dolly_out/dolly_left/dolly_right/jib_up/jib_down/handheld/none 之一",
  "description": "中文 1-2 句描述这段镜头视觉,**只描述视觉,不要写'XXX 说...'之类的台词**(台词由 dialogue 字段处理)。例:'男子站在书房窗前,光从左侧打入,神情凝重。'",
  "lighting": "光线一句话",
  "character_names": ["..."],   // 必须是上面角色清单里出现的 name 字段值;如果该镜头没角色,填空数组 []
  "scene_name": "...",           // 必须是上面场景清单里出现的 name;无法关联填空字符串 ""
  "prop_names": ["..."]          // 必须是上面道具清单里出现的 name;无关填 []
}}

不要 markdown 围栏,不要解释,不要废话。"""


# 跟 reference_video_analysis_service 的 schema 一致风格,sanitizer 友好。
_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "shot_type": {"type": "string"},
        "camera_movement": {"type": "string"},
        "description": {"type": "string"},
        "lighting": {"type": "string"},
        "character_names": {"type": "array", "items": {"type": "string"}},
        "scene_name": {"type": "string"},
        "prop_names": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "shot_type", "camera_movement", "description", "lighting",
        "character_names", "scene_name", "prop_names",
    ],
}


def plan_reference_shots(
    video_path: Path,
    analysis: "ReferenceAnalysis",
    *,
    boundaries: list[tuple[int, int]],
    api_key_source: Callable[[], str],
    probe: "VideoProbeService",
    model: str = _DEFAULT_MODEL,
    progress_cb: Callable[[int, int], None] | None = None,
) -> list[ReferenceShotPlan]:
    """逐镜头反推 + 关联,串行调用(Flash 限流压力小,先串行,后续按需
    加并发)。单段失败 fallback 到"用全局风格 + ASR 切片造一个 plan",
    不阻断整体流程。

    Args:
        video_path: 原视频(已上传)。
        analysis: Stage 1 输出,带 narration_segments(用来切 dialogue)。
        boundaries: ``[(start_ms, end_ms), ...]``。前端可在 UI 编辑;默
            认值由 caller 跑 ``_detect_scene_boundaries`` 拿。
        api_key_source: ``() -> str`` 返回当前 user JWT。
        probe: 抽帧用。
        model: 默认 Flash;特殊场景可换 Pro。
        progress_cb: ``(done, total) -> None``,前端 polling 进度用。

    Returns:
        ``ReferenceShotPlan[]``,长度 = ``boundaries`` 长度(失败段也保留
        占位 plan,description 标记 "[反推失败,使用全局兜底]")。
    """
    if not video_path.is_file():
        raise FileNotFoundError(f"video file not found: {video_path}")
    api_key = api_key_source()
    if not api_key:
        raise ReferenceShotPlanError("需要登录 — Stage 2 镜头反推要求账号登录")

    # 准备全局上下文 prompt block(整段共用,只构造一次)
    chars_block = _format_named_block(
        [(c.name, f"{c.role} · {c.traits}") for c in analysis.characters]
    ) or "(无)"
    scenes_block = _format_named_block(
        [(s.name, s.description) for s in analysis.scenes]
    ) or "(无)"
    props_block = _format_named_block(
        [(p.name, p.description) for p in analysis.props]
    ) or "(无)"

    client = make_gemini_client(api_key)

    # 抽帧目录(单次跑期间复用,跑完整批清理)
    kf_dir = video_path.parent / ".reference_v2_shot_kf"
    kf_dir.mkdir(parents=True, exist_ok=True)

    plans: list[ReferenceShotPlan] = []
    total = len(boundaries)
    for idx, (start_ms, end_ms) in enumerate(boundaries):
        if progress_cb is not None:
            progress_cb(idx, total)
        if end_ms <= start_ms:
            continue
        try:
            plan = _plan_single_shot(
                client=client,
                video_path=video_path,
                start_ms=start_ms, end_ms=end_ms,
                analysis=analysis,
                model_name=model,
                chars_block=chars_block,
                scenes_block=scenes_block,
                props_block=props_block,
                probe=probe,
                kf_dir=kf_dir,
            )
        except Exception as exc:
            _logger.warning(
                "[RefV2/plan] shot %d/%d (%dms-%dms) failed, using fallback: %s",
                idx + 1, total, start_ms, end_ms, exc,
            )
            plan = _fallback_plan(
                start_ms=start_ms, end_ms=end_ms, analysis=analysis,
            )
        plans.append(plan)

    if progress_cb is not None:
        progress_cb(total, total)

    # 清理抽帧目录(失败也清,免得 disk 堆积)
    try:
        for f in kf_dir.iterdir():
            f.unlink(missing_ok=True)
        kf_dir.rmdir()
    except OSError:
        pass

    _logger.info(
        "[RefV2/plan] done shots=%d failures=%d",
        len(plans),
        sum(1 for p in plans if p.description.startswith("[反推失败")),
    )
    return plans


def _plan_single_shot(
    *,
    client: genai.Client,
    video_path: Path,
    start_ms: int,
    end_ms: int,
    analysis: "ReferenceAnalysis",
    model_name: str,
    chars_block: str,
    scenes_block: str,
    props_block: str,
    probe: "VideoProbeService",
    kf_dir: Path,
) -> ReferenceShotPlan:
    duration_s = (end_ms - start_ms) / 1000.0
    dialogue_text = _slice_narration(analysis, start_ms, end_ms)

    # 抽中间帧
    mid_ms = (start_ms + end_ms) // 2
    frame_path = kf_dir / f"shot_{start_ms}_{end_ms}.jpg"
    probe.extract_keyframe(video_path, mid_ms, frame_path)

    sys_prompt = _SYSTEM_PROMPT_TEMPLATE.format(
        story_arc=analysis.story_arc or "(无)",
        genre=analysis.genre or "(无)",
        visual_style=analysis.visual_style or "(无)",
        characters_block=chars_block,
        scenes_block=scenes_block,
        props_block=props_block,
        start_ms=start_ms,
        end_ms=end_ms,
        duration_s=duration_s,
        dialogue=dialogue_text or "(无)",
    )

    gen_config = types.GenerateContentConfig(
        system_instruction=sys_prompt,
        response_mime_type="application/json",
        response_schema=_RESPONSE_SCHEMA,
    )
    contents: list[Any] = [
        f"镜头 [{start_ms}ms - {end_ms}ms],中间帧见图。请输出 JSON。",
        types.Part.from_bytes(
            data=frame_path.read_bytes(),
            mime_type="image/jpeg",
        ),
    ]

    last_exc: Exception | None = None
    reply_text = ""
    for attempt in range(1, _MAX_ATTEMPTS + 1):
        try:
            resp: Any = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=gen_config,
            )
            reply_text = str(resp.text or "")
            break
        except Exception as exc:
            last_exc = exc
            if attempt < _MAX_ATTEMPTS:
                time.sleep(_RETRY_SLEEP_SECONDS * attempt)
    if not reply_text:
        raise ReferenceShotPlanError(
            f"Gemini 调用失败({_MAX_ATTEMPTS} 次重试):{last_exc}"
        )

    return _parse_shot(
        reply_text, start_ms=start_ms, end_ms=end_ms, dialogue_text=dialogue_text,
    )


def _slice_narration(
    analysis: "ReferenceAnalysis", start_ms: int, end_ms: int,
) -> str:
    """切 narration_segments 在 [start_ms, end_ms] 时间窗内的文本拼接。
    包含部分重叠的 segment(只要它有 ≥30% 落在窗内就算入)。"""
    if not analysis.narration_segments:
        return ""
    parts: list[str] = []
    for seg in analysis.narration_segments:
        seg_dur = max(1, seg.end_ms - seg.start_ms)
        overlap_start = max(seg.start_ms, start_ms)
        overlap_end = min(seg.end_ms, end_ms)
        overlap = max(0, overlap_end - overlap_start)
        if overlap / seg_dur >= 0.3:
            parts.append(seg.text)
    return "\n".join(parts)


def _format_named_block(items: list[tuple[str, str]]) -> str:
    """[(name, desc), ...] → '- name: desc' 多行串。"""
    return "\n".join(f"- {n}: {d}" for n, d in items if n)


def _parse_shot(
    reply_text: str,
    *,
    start_ms: int,
    end_ms: int,
    dialogue_text: str,
) -> ReferenceShotPlan:
    raw = reply_text.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[1] if "\n" in raw else raw[3:]
        if raw.endswith("```"):
            raw = raw[:-3]
        raw = raw.strip()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise ReferenceShotPlanError(
            f"JSON 不合法:{exc};首 200 字符:{raw[:200]}"
        ) from exc
    if not isinstance(data, dict):
        raise ReferenceShotPlanError(f"返回顶层不是 object:{type(data).__name__}")
    d = cast(dict[str, Any], data)

    def _str_list(v: object) -> list[str]:
        if not isinstance(v, list):
            return []
        items_typed = cast(list[Any], v)
        return [str(x).strip() for x in items_typed if isinstance(x, str) and str(x).strip()]

    return ReferenceShotPlan(
        start_ms=start_ms,
        end_ms=end_ms,
        description=str(d.get("description") or "").strip(),
        shot_type=str(d.get("shot_type") or "MS").strip(),
        camera_movement=str(d.get("camera_movement") or "fixed").strip(),
        lighting=str(d.get("lighting") or "").strip(),
        character_names=_str_list(d.get("character_names")),
        scene_name=str(d.get("scene_name") or "").strip(),
        prop_names=_str_list(d.get("prop_names")),
        dialogue_text=dialogue_text,
    )


def _fallback_plan(
    *, start_ms: int, end_ms: int, analysis: "ReferenceAnalysis",
) -> ReferenceShotPlan:
    """LLM 完全调不通时的兜底 — 用全局风格做一个有意义但通用的 plan。
    用户可以在前端 modal 编辑修正,不会让整批 plan 失败。"""
    return ReferenceShotPlan(
        start_ms=start_ms,
        end_ms=end_ms,
        description=f"[反推失败] 沿用全局风格:{analysis.visual_style or '常规'}",
        shot_type="MS",
        camera_movement="fixed",
        lighting=analysis.visual_style or "",
        character_names=[],
        scene_name="",
        prop_names=[],
        dialogue_text=_slice_narration(analysis, start_ms, end_ms),
    )


__all__ = [
    "ReferenceShotPlan",
    "ReferenceShotPlanError",
    "plan_reference_shots",
]
