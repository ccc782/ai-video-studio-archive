"""F14 — VLOG user preference profile.

Cross-project memory that accumulates the editor's choices over time:
which techniques they always pin / ban, what gem_score overrides they
make, what narration style they prefer. The handler updates the profile
incrementally on every override / pin/ban / saved goal. Agents inject
a profile summary into their prompts so the AI converges to user taste.

Stored as a single JSON file under the user's projects root:
``<projects_root>/vlog_user_profile.json``. Decay: each "click" adds
weight 1; weights below a floor get pruned. Optional reset via the
``clear_profile`` route.
"""

from __future__ import annotations

import json
import logging
from dataclasses import asdict, dataclass, field
from pathlib import Path

from services.fs_utils import atomic_write_text

from vlog._llm_utils import as_list, as_obj

_logger = logging.getLogger(__name__)

# Soft caps so the profile never bloats unbounded.
_MAX_TECHNIQUES = 50
_MAX_OVERRIDES = 200
_PROMPT_TECH_TOP_N = 8


@dataclass
class VlogUserProfile:
    """Persistent cross-project preference picture.

    All fields are append-only counters. The profile decays only via
    explicit ``clear_profile`` — we never auto-evict, since editors care
    deeply about preferences they set once 6 months ago.
    """
    # technique_id -> times pinned. Higher = stronger preference signal.
    technique_pin_counts: dict[str, int] = field(default_factory=dict[str, int])
    # technique_id -> times banned.
    technique_ban_counts: dict[str, int] = field(default_factory=dict[str, int])
    # Recent gem_score overrides — capped list of (clip_id, phrase_text_excerpt, from→to).
    # Lets the agent see "user often bumps emotional-anchor lines to 5".
    recent_overrides: list[dict[str, object]] = field(
        default_factory=list[dict[str, object]],
    )
    # Free-form notes from narration text edits — the agent learns the
    # editor's voice (formal / conversational / first-person ...).
    narration_style_hint: str = ""


def _path(projects_root: Path) -> Path:
    return projects_root / "vlog_user_profile.json"


def load_profile(projects_root: Path) -> VlogUserProfile:
    p = _path(projects_root)
    if not p.is_file():
        return VlogUserProfile()
    try:
        raw = as_obj(json.loads(p.read_text(encoding="utf-8")))
        return VlogUserProfile(
            technique_pin_counts={
                str(k): int(v) for k, v in as_obj(raw.get("technique_pin_counts")).items()
            },
            technique_ban_counts={
                str(k): int(v) for k, v in as_obj(raw.get("technique_ban_counts")).items()
            },
            recent_overrides=list(as_list(raw.get("recent_overrides")))[-_MAX_OVERRIDES:],
            narration_style_hint=str(raw.get("narration_style_hint") or ""),
        )
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        _logger.warning("vlog user profile load failed: %s", exc)
        return VlogUserProfile()


def save_profile(projects_root: Path, profile: VlogUserProfile) -> None:
    p = _path(projects_root)
    try:
        atomic_write_text(p, json.dumps(asdict(profile), ensure_ascii=False, indent=2))
    except OSError as exc:
        _logger.warning("vlog user profile save failed: %s", exc)


def record_technique_pin(profile: VlogUserProfile, technique_id: str) -> None:
    """User pinned this technique. Bump its count and trim opposite."""
    if not technique_id:
        return
    profile.technique_pin_counts[technique_id] = (
        profile.technique_pin_counts.get(technique_id, 0) + 1
    )
    # If user pins something they once banned, decay the ban signal.
    if technique_id in profile.technique_ban_counts:
        profile.technique_ban_counts[technique_id] = max(
            0, profile.technique_ban_counts[technique_id] - 1,
        )
        if profile.technique_ban_counts[technique_id] == 0:
            profile.technique_ban_counts.pop(technique_id, None)
    _trim_counts(profile)


def record_technique_ban(profile: VlogUserProfile, technique_id: str) -> None:
    if not technique_id:
        return
    profile.technique_ban_counts[technique_id] = (
        profile.technique_ban_counts.get(technique_id, 0) + 1
    )
    if technique_id in profile.technique_pin_counts:
        profile.technique_pin_counts[technique_id] = max(
            0, profile.technique_pin_counts[technique_id] - 1,
        )
        if profile.technique_pin_counts[technique_id] == 0:
            profile.technique_pin_counts.pop(technique_id, None)
    _trim_counts(profile)


def record_override(
    profile: VlogUserProfile,
    *,
    clip_id: str,
    phrase_excerpt: str,
    field_name: str,
    from_value: object,
    to_value: object,
) -> None:
    """Append a gem/role/cleanup override event so the agent prompts can
    show the LLM what the editor tends to upgrade/downgrade."""
    entry: dict[str, object] = {
        "clip_id": clip_id,
        "phrase_excerpt": (phrase_excerpt or "")[:80],
        "field": field_name,
        "from": from_value,
        "to": to_value,
    }
    profile.recent_overrides.append(entry)
    if len(profile.recent_overrides) > _MAX_OVERRIDES:
        profile.recent_overrides = profile.recent_overrides[-_MAX_OVERRIDES:]


def _trim_counts(profile: VlogUserProfile) -> None:
    """Cap the pin/ban dicts at _MAX_TECHNIQUES entries; drop lowest counts."""
    for d in (profile.technique_pin_counts, profile.technique_ban_counts):
        if len(d) <= _MAX_TECHNIQUES:
            continue
        # Sort by count asc, drop the weakest until we hit the cap.
        items = sorted(d.items(), key=lambda kv: kv[1])
        for k, _ in items[: len(d) - _MAX_TECHNIQUES]:
            d.pop(k, None)


def render_profile_for_prompt(profile: VlogUserProfile) -> str:
    """Compact text summary the agents can inject into their system prompts.

    Returns empty string when the profile is brand-new — the prompts then
    fall through to their default heuristics without spurious memory tags.
    """
    bits: list[str] = []
    if profile.technique_pin_counts:
        top = sorted(
            profile.technique_pin_counts.items(),
            key=lambda kv: -kv[1],
        )[:_PROMPT_TECH_TOP_N]
        bits.append(
            "User typically pins: " + ", ".join(f"{tid}(×{c})" for tid, c in top)
        )
    if profile.technique_ban_counts:
        top = sorted(
            profile.technique_ban_counts.items(),
            key=lambda kv: -kv[1],
        )[:_PROMPT_TECH_TOP_N]
        bits.append(
            "User typically bans: " + ", ".join(f"{tid}(×{c})" for tid, c in top)
        )
    if profile.recent_overrides:
        # Show last 5 to keep prompt compact.
        bits.append(
            "Recent user corrections: " + " / ".join(
                f'{o.get("phrase_excerpt", "?")} → {o.get("field", "?")}={o.get("to", "?")}'
                for o in profile.recent_overrides[-5:]
            )
        )
    if profile.narration_style_hint:
        bits.append(f"Narration style preference: {profile.narration_style_hint}")
    return "\n".join(bits)


__all__ = [
    "VlogUserProfile",
    "load_profile", "save_profile",
    "record_technique_pin", "record_technique_ban", "record_override",
    "render_profile_for_prompt",
]
