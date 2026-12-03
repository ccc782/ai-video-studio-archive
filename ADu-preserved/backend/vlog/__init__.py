"""VLOG 工坊 agent layer.

5 agents share a thin design: each takes structured input + an LLM callable
(injected from ``services.llm_service``) and returns a dataclass-compatible
dict for direct insertion into ``VlogProject``/``VlogEDL``.

  - ClipAnalysisAgent   — per-clip phrase scoring, gem detection, beat hints.
  - NarrativeAgent      — across clips, build 5-act skeleton with time budgets.
  - EDLAgent            — per-scene take selection with word-snapped ranges.
  - AltCutsAgent        — generate alt-cut versions in parallel.
  - AuditAgent          — cleanup log + character arcs.

All agents are pure functions of (state, LLM). Don't put I/O here — caller
(handler) owns persistence and locking.
"""

from vlog.pack_transcripts import pack_phrases_from_scribe  # noqa: F401
from vlog.clip_analysis_agent import run_clip_analysis  # noqa: F401
from vlog.narrative_agent import run_narrative  # noqa: F401
from vlog.narrative_insight_agent import run_narrative_insight  # noqa: F401
from vlog.editorial_blueprint_agent import run_editorial_blueprint  # noqa: F401
from vlog.edl_agent import run_edl  # noqa: F401
from vlog.alt_cuts_agent import run_alt_cuts  # noqa: F401
from vlog.audit_agent import run_audit  # noqa: F401
from vlog.markdown_exporter import edl_to_markdown  # noqa: F401
from vlog.share_html_exporter import edl_to_share_html  # noqa: F401
from vlog.technique_library import (  # noqa: F401
    all_techniques, get_technique, techniques_by_section,
)
from vlog.technique_selector import run_select_techniques  # noqa: F401
from vlog.take_detection import run_take_detection  # noqa: F401
from vlog.user_profile import (  # noqa: F401
    VlogUserProfile, load_profile, save_profile,
    record_technique_pin, record_technique_ban, record_override,
    render_profile_for_prompt,
)

# Explicit re-export list — these names are the package's public API
# (handlers import them from ``vlog``). Declaring ``__all__`` marks them as
# intentional re-exports so pyright stops flagging reportUnusedImport.
__all__ = [
    "pack_phrases_from_scribe",
    "run_clip_analysis",
    "run_narrative",
    "run_narrative_insight",
    "run_editorial_blueprint",
    "run_edl",
    "run_alt_cuts",
    "run_audit",
    "edl_to_markdown",
    "edl_to_share_html",
    "all_techniques",
    "get_technique",
    "techniques_by_section",
    "run_select_techniques",
    "run_take_detection",
    "VlogUserProfile",
    "load_profile",
    "save_profile",
    "record_technique_pin",
    "record_technique_ban",
    "record_override",
    "render_profile_for_prompt",
]
