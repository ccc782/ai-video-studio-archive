"""Visual Analysis Agent — P0-V of the V4 upgrade (2026-06).

Gives the VLOG pipeline EYES. Before this agent, every downstream decision
(EDL range picking, visual_note, the judge's 视听 axis) ran on transcript
text alone — silent clips (45% of a real shoot) were invisible and "visual"
notes were hallucinated from dialogue. This agent looks at sampled frames
per clip and emits a structured :class:`VlogVisualProfile`.

Design:
  · ``VisionChatFn`` is injected (frames + system + user → reply text) so
    tests run a fake and the app wires Gemini vision through the same
    relay/credential path as every other Gemini call (see app_handler).
  · Frame extraction is the HANDLER's job (it owns ffmpeg + HDR tonemap);
    this module only builds the prompt and parses the reply.
  · The reply contract is strict JSON; ``extract_json`` tolerates fences.

Anchors: FunClip / FireRed-OpenStoryline do ASR-only understanding;
HKUDS VideoAgent and Gemini's native video mode informed the
frame-sampling + single-call-per-clip shape (cheap, cacheable).
"""

from __future__ import annotations

import logging
import time
from pathlib import Path
from typing import Any, Callable

from state.vlog_state import VlogClip, VlogGoal, VlogVisualProfile
from vlog._llm_utils import VlogAgentError, extract_json, lang_label

_logger = logging.getLogger(__name__)

# (frame_paths, system_prompt, user_text) -> raw reply text.
# Implementations MUST raise on failure (the caller decides retry policy).
VisionChatFn = Callable[[list[Path], str, str], str]

_MAX_ATTEMPTS = 2
_RETRY_SLEEP_S = 2.0


_SYSTEM_PROMPT_TEMPLATE = """You are a senior cinematographer + editor reviewing RAW FOOTAGE frames for a vlog edit. You receive N sampled frames from ONE source clip (timestamps provided) plus shoot context. Report what is actually IN the picture — downstream agents pick cuts based on your report, so be concrete and honest.

Output STRICT JSON only:
{{
  "shot_type": str,          // framing + camera motion in {label}, ≤12 chars. e.g. "中景手持跟拍" "远景固定" "特写"
  "subjects": [str, ...],    // ≤5 salient people/objects/places, in {label}. Use cast names when a listed person is clearly identifiable.
  "quality_flags": [str, ...], // ONLY from: "blur","shake","overexposed","underexposed","accidental","obstructed". Empty if clean. "accidental" = pocket shot / ground / lens cap.
  "highlight_ts": [float, ...], // ≤3 timestamps (SECONDS, pick from the provided frame timestamps) of the visually strongest moments. Empty if uniform.
  "visual_summary": str      // ONE line in {label}, ≤40 chars: what the shot shows + light/mood. e.g. "雪山下温泉池冒着热气，逆光"
}}

Rules:
- Judge ONLY from the frames. Do not invent content between frames.
- quality_flags: flag a defect only when it affects USABILITY (slight handheld motion in a vlog is normal, not "shake").
- Cast (may appear): {cast}
- The frames are in temporal order; timestamps are in the user message."""


def build_system_prompt(goal: VlogGoal) -> str:
    cast = ", ".join(
        f"{c.get('name', '')}({c.get('role', '')})" for c in goal.cast
    ) or "(unknown)"
    return _SYSTEM_PROMPT_TEMPLATE.format(
        label=lang_label(goal.primary_language), cast=cast,
    )


def build_user_text(
    clip: VlogClip, frame_ts: list[float], scene_changes: list[float],
) -> str:
    lines = [
        f"Clip: {clip.label} (id={clip.id}, duration={clip.duration_s:.1f}s, "
        f"kind={clip.kind}, has_audio={clip.has_audio})",
        "Attached frame timestamps (seconds, temporal order): "
        + ", ".join(f"{t:.1f}" for t in frame_ts),
    ]
    if scene_changes:
        lines.append(
            "Local shot-boundary detection found cuts at: "
            + ", ".join(f"{t:.1f}s" for t in scene_changes)
        )
    if clip.phrases:
        # First lines of speech anchor WHO is talking — helps subject naming.
        snippet = " / ".join(p.text for p in clip.phrases[:3])[:160]
        lines.append(f"Speech in this clip (context only): {snippet}")
    lines.append("Emit the JSON profile per system prompt.")
    return "\n".join(lines)


def run_visual_analysis(
    *,
    vision_chat: VisionChatFn,
    clip: VlogClip,
    goal: VlogGoal,
    frames: list[tuple[float, Path]],
    scene_changes: list[float] | None = None,
    file_hash: str = "",
) -> VlogVisualProfile:
    """One vision call → parsed :class:`VlogVisualProfile`.

    Raises :class:`VlogAgentError` when the model never returns usable
    JSON — the caller (analyze worker) logs and leaves ``clip.visual``
    as None so a later pass can retry.
    """
    if not frames:
        raise VlogAgentError(f"no frames extracted for {clip.id}")
    frame_ts = [t for t, _ in frames]
    frame_paths = [p for _, p in frames]
    system = build_system_prompt(goal)
    user = build_user_text(clip, frame_ts, scene_changes or [])

    last_exc: Exception | None = None
    for attempt in range(_MAX_ATTEMPTS):
        try:
            reply = vision_chat(frame_paths, system, user)
            data: Any = extract_json(reply, expect="object")
            return _parse_profile(data, clip, file_hash=file_hash)
        except Exception as exc:  # noqa: BLE001 — retry once, then surface
            last_exc = exc
            _logger.warning(
                "[vlog-visual] %s attempt %d/%d failed: %s",
                clip.id, attempt + 1, _MAX_ATTEMPTS, exc,
            )
            if attempt < _MAX_ATTEMPTS - 1:
                time.sleep(_RETRY_SLEEP_S)
    raise VlogAgentError(
        f"visual analysis failed for {clip.id}: {last_exc}"
    ) from last_exc


_ALLOWED_FLAGS = {
    "blur", "shake", "overexposed", "underexposed", "accidental", "obstructed",
}


def _parse_profile(
    data: Any, clip: VlogClip, *, file_hash: str,
) -> VlogVisualProfile:
    if not isinstance(data, dict):
        raise VlogAgentError("visual reply is not a JSON object")
    # ``data`` stays Any-subscripted (no isinstance narrowing) so strict
    # pyright doesn't chase Unknown element types out of the JSON dict.
    d: dict[str, Any] = {str(k): data[k] for k in data}  # type: ignore[reportUnknownVariableType]
    raw_subjects: Any = d.get("subjects") or []
    subjects: list[str] = [
        str(s).strip()[:24]
        for s in raw_subjects
        if isinstance(s, str) and s.strip()
    ][:5]
    raw_flags: Any = d.get("quality_flags") or []
    flags: list[str] = [
        str(f).strip().lower()
        for f in raw_flags
        if isinstance(f, str) and str(f).strip().lower() in _ALLOWED_FLAGS
    ]
    highlights: list[float] = []
    raw_ts: Any = d.get("highlight_ts") or []
    for t in raw_ts:
        try:
            tv = float(t)
        except (TypeError, ValueError):
            continue
        # Clamp to the clip; the model sometimes echoes out-of-range numbers.
        if 0 <= tv <= max(clip.duration_s, 0.0) + 0.5:
            highlights.append(round(tv, 2))
    return VlogVisualProfile(
        shot_type=str(d.get("shot_type") or "").strip()[:24],
        subjects=subjects,
        quality_flags=flags,
        highlight_ts=highlights[:3],
        visual_summary=str(d.get("visual_summary") or "").strip()[:80],
        analyzed_at=time.time(),
        file_hash=file_hash,
    )


def render_visual_line(clip: VlogClip) -> str:
    """Compact one-liner for LLM prompts (phrase pool / judge packing).

    Empty string when the clip has no profile — callers concatenate
    unconditionally."""
    v = clip.visual
    if v is None or not (v.visual_summary or v.shot_type):
        return ""
    bits: list[str] = []
    if v.shot_type:
        bits.append(v.shot_type)
    if v.visual_summary:
        bits.append(v.visual_summary)
    if v.quality_flags:
        bits.append("⚠" + ",".join(v.quality_flags))
    if v.highlight_ts:
        bits.append("best@" + ",".join(f"{t:.0f}s" for t in v.highlight_ts))
    return "〔" + " · ".join(bits) + "〕"
