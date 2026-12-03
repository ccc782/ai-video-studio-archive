"""State model for the VLOG 工坊 module.

Mirrors ``backend/state/subtitle_state.py`` shape: one ``VlogProject`` per
parent project, stored under ``<projects_root>/<project_id>/vlog/`` with a
``project.json`` blob (asdict-dump). Held in handler in-memory dict; reload
on backend restart.

Pipeline (see docs/VLOG_ASSISTANT_PLAN.md):
  1. ``add_clip``      — register source file(s) + ffprobe metadata.
  2. ``transcribe_all`` — ElevenLabs Scribe per source, cached on disk.
                          Writes ``VlogClip.phrases`` + ``transcript_cache_path``.
  3. ``set_goal``      — user brief: theme/length/platform/aspect/tone/cast.
  4. ``analyze``       — ClipAnalysisAgent: per-clip gems + candidate beats.
  5. ``plan``          — NarrativeAgent + EDLAgent: 5-act skeleton +
                          word-snapped EDL ranges with quote/reason.
  6. ``audit``         — AuditAgent: cleanup_log + character_arcs.
  7. ``alt_cuts``      — AltCutsAgent: parallel sub-agents for 30s/60s/3min
                          alternative versions.
  8. ``to_timeline``   — VlogEDL → Project.timeline conversion (frontend side).

This file is the *single source of truth* for the EDL contract. The frontend
mirror lives in ``frontend/types/project.ts`` (VlogEDL et al). Keep both in
sync — schema version bumps on either side need a migration on this side.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal


# ── Literal enums (mirror frontend) ───────────────────────────────────────

VlogSourceKind = Literal["main", "bcam", "dji", "screen", "broll", "archive"]
VlogAct = Literal["HOOK", "SETUP", "DISCOVERY", "PAYOFF", "REFLECTION"]
VlogSceneType = Literal[
    "talking_head", "b_roll", "comedy_beat", "transition",
    "emotional_peak", "knowledge_insert", "reaction", "cold_open", "outro",
]
VlogRangeRole = Literal["A_camera", "reaction", "cutaway", "broll", "insert"]
VlogAudioEvent = Literal["laugh", "silence", "gasp", "applause", "breath"]
VlogPace = Literal["fast", "medium", "slow", "hold"]
VlogPlatform = Literal[
    "douyin", "wechat", "youtube", "bilibili", "xiaohongshu", "reels",
]
VlogAspect = Literal["16:9", "9:16", "1:1", "4:5"]
VlogOverlayStyle = Literal[
    "title_main", "subtitle", "chyron", "callout", "correction_footnote",
]
VlogSubtitleStyle = Literal["bold_overlay", "natural_sentence", "tiktok_pages"]
VlogClipStatus = Literal["pending", "transcribing", "ready", "error"]
VlogPipelineStage = Literal[
    "idle", "triaging", "transcribing", "analyzing", "planning",
    "auditing", "alt_cutting", "ready", "error",
]
VlogPlanningAttemptStatus = Literal[
    "running", "succeeded", "failed", "canceled", "superseded",
]
GemScore = Literal[1, 2, 3, 4, 5]


# ── ASR phrase / word (the LLM's primary reading view) ────────────────────


@dataclass
class VlogPhrase:
    """Phrase-level transcript line — pack_transcripts output.

    Phrases break on silence ≥0.5s OR speaker change.
    Most enrichment fields are None at ingest time and filled by
    ClipAnalysisAgent during the analyze step.
    """
    start: float            # seconds, 3 decimals
    end: float
    speaker: str            # "S0" | "S1" | "host" | ...
    text: str               # verbatim ASR — never edited
    language: str | None = None        # BCP-47, ISO 639-1 e.g. "zh" / "ru" / "en"
    translation: str | None = None     # Translation into goal.primary_language; null when source IS primary
    # Legacy alias — older project.json files have ``translation_zh`` populated.
    # Kept for backward-compat read; new writes use ``translation`` only.
    translation_zh: str | None = None
    # The words as they were said, where the ASR misheard (an expert's plan `fixes`): subtitles show this; `text`
    # stays the ASR's own. None when nothing was corrected.
    corrected: str | None = None
    gem_score: int | None = None       # 1..5 once analyzed
    beat_hint: str | None = None       # one of VlogAct values, candidate beat
    narrative_role: str | None = None  # see _ROLES in clip_analysis_agent.py
    cleanup_directive: str | None = None  # see _DIRECTIVES in clip_analysis_agent.py
    audio_event: str | None = None     # one of VlogAudioEvent values
    insight: str | None = None         # 1-2 sentence editorial note from LLM
    # F05 user overrides — explicit corrections the editor made on top of
    # the AI's per-phrase analysis. These are PRESERVED across re-runs of
    # ``analyze`` / ``plan`` and INJECTED into the next prompts so the
    # LLM aligns to user preference instead of redoing the same call.
    user_override_gem_score: int | None = None      # editor-chosen 1-5
    user_override_role: str | None = None           # editor-chosen narrative_role
    user_override_cleanup: str | None = None        # editor-chosen cleanup_directive
    user_override_note: str | None = None           # short freeform "why" the editor changed it
    # V3.5 · Word-level timestamps preserved from the source ASR
    # (Gemini multilang ASR's MultilangAsrSegment.words → ScribePhrase.words
    # → here). Powers ASS karaoke / per-word-highlight subtitles for
    # 综艺式字幕 burn-in without needing a second ASR (no WhisperX).
    # Empty list = legacy phrase from before the pipeline was wired (or
    # source ASR didn't return words). Frontend should fall back to
    # phrase-level highlighting in that case.
    words: list["VlogWord"] = field(default_factory=list["VlogWord"])


@dataclass
class VlogWord:
    """Word-level — kept for word-snapped cut precision (Hard Rule 6/8)."""
    start: float
    end: float
    text: str
    speaker: str | None = None


# ── Clip (one source file) ────────────────────────────────────────────────


@dataclass
class VlogVisualProfile:
    """P0-V (2026-06) — what the VISION model saw in this clip's frames.

    Before this, the entire pipeline was transcript-only: silent clips
    (45% of a real shoot) were invisible to the EDL agent and every
    ``visual_note`` was the LLM *imagining* the picture from text. The
    profile is produced once per (clip, file_hash) by
    ``vlog/visual_analysis_agent.py`` during the analyze stage and cached
    on the clip — re-analysis only when the file changes.
    """
    # Framing + camera motion in the cut's primary language, e.g.
    # "中景手持跟拍" / "远景固定". Empty = not analyzed.
    shot_type: str = ""
    # People / salient subjects visible ("薇拉", "雪山", "牦牛火锅").
    subjects: list[str] = field(default_factory=list[str])
    # Technical defects worth excluding footage over. Enum-ish strings:
    # blur / shake / overexposed / underexposed / accidental / obstructed.
    quality_flags: list[str] = field(default_factory=list[str])
    # Seconds (clip-local) of the visually strongest moments — lets the
    # EDL agent pick a window INSIDE a long silent B-roll.
    highlight_ts: list[float] = field(default_factory=list[float])
    # One-line scene description in the primary language (≤40 chars).
    visual_summary: str = ""
    # Shot-boundary timestamps from local scene-change detection (s).
    scene_changes: list[float] = field(default_factory=list[float])
    analyzed_at: float = 0.0
    # Source file hash at analysis time — cache key.
    file_hash: str = ""
    # 1–5: how good this clip looks as travel B-roll / montage material (5 = stunning landscape, good light; 1 = unusable).
    # 0 = not judged. Lets a large shoot's digest point the editor at the shots worth showing.
    appeal: int = 0


@dataclass
class VlogTriage:
    """素材筛选 (2026-06) — per-clip screening verdict.

    Produced by ``vlog/material_triage.py`` during the triage pass:
    near-duplicate visuals (perceptual-hash groups), repeated speech
    (cross-clip transcript similarity), quality defects (vision flags),
    and ASR-skip marks (ultra-short clips / iPhone Live-Photo videos).

    The pass only *suggests*: ``decided_by="auto"`` rows surface in the
    Materials tab's review panel where the user confirms or flips each
    one. ``decided_by="user"`` decisions are NEVER overwritten by a
    re-run — the user always wins.
    """
    # Effective decision the pipeline honors. "exclude" clips are skipped
    # by transcribe/analyze/plan; sources stay registered (no file ops).
    decision: str = "keep"          # "keep" | "exclude"
    # "" = never triaged; "auto" = suggested by the pass (pending user
    # review); "user" = explicitly confirmed/overridden in the panel.
    decided_by: str = ""
    # Why the pass flagged this clip. Stable tokens the UI maps to copy:
    # "near_duplicate" / "repeated_speech" / "quality:<flag>" /
    # "ultra_short" / "live_photo".
    reasons: list[str] = field(default_factory=list[str])
    # Near-duplicate group id ("d01"...) — clips sharing a group are
    # visually interchangeable; the pass keeps the best one. Speech-repeat
    # groups use the "s01"... namespace. Empty = not grouped.
    dup_group: str = ""
    # True → never spend ASR on this clip (it can still be used as
    # b-roll via its visual profile). Ultra-short + live-photo videos.
    skip_asr: bool = False
    # 64-bit dHash of the clip's representative frame, hex — cached so
    # re-runs only hash new clips.
    phash: str = ""
    triaged_at: float = 0.0


@dataclass
class VlogClip:
    """One uploaded source clip. Identity is the auto-generated ``id``.

    ``transcript_cache_path`` is the on-disk path under
    ``<project_dir>/transcripts/<id>.json`` holding the raw ElevenLabs
    Scribe response. Persistent across runs — never re-transcribe a
    source whose file hash hasn't changed (immutable outputs of immutable inputs).
    """
    id: str
    path: str               # absolute path to source media
    label: str              # "主机位 #1"
    kind: str               # one of VlogSourceKind
    duration_s: float
    fps: float
    width: int
    height: int
    has_audio: bool
    added_at: int           # unix ms
    status: str             # one of VlogClipStatus
    error_message: str | None = None
    num_speakers: int | None = None
    transcript_cache_path: str | None = None
    phrases: list[VlogPhrase] = field(default_factory=list[VlogPhrase])
    pre_scan_notes: list[str] = field(default_factory=list[str])
    # Display rotation in degrees (0/90/180/270). iPhone & Android often
    # tag vertical / upside-down footage with rotation metadata that
    # FinishingStudio's canvas renderer needs explicitly — without this
    # field, vertical phone takes show up sideways or upside-down on the
    # editing timeline. 0 when source has no rotation tag (most desktop
    # exports, DJI footage, etc.).
    rotation: int = 0
    # Cached thumbnail JPEG for the materials tab. ffmpeg pulls a frame
    # at the video's mid-point on register; image files reuse the file
    # itself as thumbnail (path identity). Background generation —
    # missing thumbnails are tolerated; the UI falls back to a generic
    # icon. Path is absolute under <project>/thumbnails/<clip_id>.jpg.
    thumbnail_path: str | None = None
    # POSIX seconds. For mtime-based "shoot date" sorting in the
    # materials tab. ffprobe's creation_time would be better but isn't
    # populated by every camera; mtime is universally available.
    source_mtime: float = 0.0
    # P0-V — vision-model profile of the clip's frames. None = not yet
    # analyzed (visual analysis runs inside the analyze stage; clips
    # added later get profiled on the next analyze pass).
    visual: VlogVisualProfile | None = None
    # 素材筛选 — screening verdict. None = the triage pass never ran for
    # this clip (old projects keep working: None ≡ keep + transcribe).
    triage: VlogTriage | None = None
    # Capture facts from the file's own metadata (filled lazily before an expert digest): local wall-clock time it was
    # shot ("2026-06-10T14:32", the camera's offset applied) and where ([lat, lon, altitude m] from the QuickTime
    # ISO 6709 tag / photo EXIF). Travel styles turn them into DAY cards and 「海拔 2690m」 stamps.
    shot_at: str = ""
    geo: list[float] | None = None


# ── EDL primitives ────────────────────────────────────────────────────────


@dataclass
class VlogRange:
    """One source segment used by a scene — the machine-executable atom.

    The ``start`` / ``end`` MUST be word-snapped to the Scribe transcript:
    pick the nearest word boundary, then apply ``pad_in_ms`` / ``pad_out_ms``
    at render time (default 50/80). The EDLAgent enforces this; never
    write mid-word cuts.
    """
    source: str             # VlogClip.id
    start: float            # word-snapped, seconds (3 dec)
    end: float
    role: str               # VlogRangeRole
    quote_verbatim: str     # word-for-word from Scribe — NOT a paraphrase
    quote_translation: str | None = None      # Translation into goal.primary_language; null when speaker IS primary
    quote_translation_zh: str | None = None   # Legacy alias; read-only for v1 projects
    speaker: str | None = None
    audio_event: str | None = None
    gem_score: int = 3
    pad_in_ms: int | None = None    # None → renderer applies default 50
    pad_out_ms: int | None = None   # None → renderer applies default 80
    reason: str = ""        # "Only take without false start"
    cleanup_directive: str | None = None
    """If the underlying phrases agreed on a cleanup hint (e.g.
    'trim_to_punchline'), surface it here so the editor sees the call-to-
    action without diving back to phrase-level data."""
    # Director-level shot instruction filled by EDLAgent. Reference-HTML
    # field: "用堵车+雨刷+车流远景 1.5\" 开场，配呼吸感的环境音" /
    # "⭐ 节奏点：每说一个人，切一个人物特写 0.6\"". Concrete framing /
    # transition / sfx guidance. Optional; b-roll inserts and reaction
    # shots benefit most.
    visual_note: str | None = None
    # When true, the editor should treat this range as THE bolded "killer
    # line" of the scene (reference HTML uses ⭐⭐⭐ on these). Distinct
    # from ``gem_score`` which scores every range — this is the agent's
    # pick of the ONE line per scene worth special emphasis.
    is_killer_line: bool = False


@dataclass
class VlogOverlay:
    """Title card / chyron / callout — rendered as overlay on top of cut."""
    text: str
    style: str              # VlogOverlayStyle
    start_in_scene_s: float
    duration_s: float
    anchor: str | None = None   # 'top' | 'center' | 'bottom_third' | 'lower_third'
    # 节奏模板(专家方案):这个字对着素材里的哪一刻(那个词开口的时间)。给了就按这一刻在片子上的位置出现
    # (删停顿、卡拍以后也跟得上),不再按 start_in_scene_s。
    source: str | None = None       # VlogClip.id
    source_time: float | None = None


@dataclass
class VlogMusicCue:
    """Music action at a specific point inside the scene."""
    action: str             # 'start' | 'continue' | 'fade_out' | 'silence'
    mood: str               # "空灵 atmosphere / 钟磬 + 洞箫底"
    start_in_scene_s: float
    fade_in_s: float | None = None
    fade_out_s: float | None = None
    asset_path: str | None = None


@dataclass
class VlogFactualCorrection:
    """Auto-detected factual claim that needs a footnote overlay.

    Example: the reference HTML's '1974 年开始建造' which is actually
    Tang dynasty 713-803 — corrected as a small overlay at claim time.
    """
    claim_at_s: float       # relative to scene start
    issue: str
    correction: str
    suggest_overlay: bool = True


@dataclass
class VlogScene:
    """A semantic scene — group of source ranges with shared editorial intent."""
    id: str                 # "s00" | "s01" | ...
    label_zh: str           # "教爸爸拜佛" — poetic short scene title
    type: str               # VlogSceneType
    output_range_s: tuple[float, float]   # (in, out) on output timeline
    ranges: list[VlogRange] = field(default_factory=list[VlogRange])
    voiceover_line: str | None = None     # Legacy single-line VO. Prefer narration_suggestion (kept for v2 read).
    overlays: list[VlogOverlay] = field(default_factory=list[VlogOverlay])
    music_cue: VlogMusicCue | None = None
    color_grade: str | None = None        # preset name or raw ffmpeg filter
    pace: str = "medium"                  # VlogPace
    notes: str | None = None              # Legacy "intent" field; superseded by scene_goal.
    factual_corrections: list[VlogFactualCorrection] = field(
        default_factory=list[VlogFactualCorrection]
    )
    # Editor's single-sentence intent for this scene (reference HTML field:
    # "3秒内甩出本集核心钩子" / "把'亲家两边'的人在 45 秒里立起来 — 谁是谁谁说什么").
    # NarrativeAgent writes this. EDLAgent reads it to constrain range
    # selection. Distinguished from generic ``notes`` so we can rely on it.
    scene_goal: str | None = None
    # Cross-cutting tags filled by NarrativeAgent: 钩子 / 见面 / 温情 / 笑点 /
    # 文化梗 / 反差 / 节奏点 / 情感峰 / 知识 / 转场 / 收尾 (multi-select,
    # 1-3 per scene). Reference HTML shows these as colored chips next to
    # the scene title. Distinct from ``type`` (singular categorical) —
    # tags layer on top.
    scene_tags: list[str] = field(default_factory=list[str])
    # Director's full narration paragraph (2-3 sentences). Replaces single-
    # line ``voiceover_line``. Reference HTML: "薇拉的爸妈已经在中国了。今
    # 天，是我的爸妈跟他们的第一次见面。我比他们紧张……" Editable on the
    # frontend; the agent's draft is a strong starting point.
    narration_suggestion: str | None = None
    # Free-text per-scene music direction ("静默 → 雨声/雨刷节奏 → 主标题处
    # 轻 BGM 起"). Sits alongside the structured ``music_cue`` for editors
    # who think in arcs rather than timestamps.
    music_note: str | None = None
    # Free-text title/caption design intent ("主标题压底：亲家见面 · 第一次
    # / 副标题：薇拉爸妈在中国 · 第 5 集"). Editor uses this to design
    # overlays in their renderer of choice.
    subtitle_design_note: str | None = None
    # VlogTechnique.id list — which named patterns (from the bundled
    # technique library) this scene executes. EDLAgent fills these so the
    # editor sees "this is the 翻译来回 + 反应镜节奏 scene" without having
    # to infer from the cuts alone. Multiple techniques can stack on one
    # scene (e.g. 翻译来回 + 文化解释插入). Empty if no named pattern fits.
    applied_technique_ids: list[str] = field(default_factory=list[str])
    # F09 — editor's freeform per-scene comment ("我犹豫这段是否保留" /
    # "Q: 这里的字幕要不要 punch in"). Doesn't influence the agent;
    # persists across re-runs of analyze/plan so it lives with the cut.
    editor_note: str | None = None
    # 节奏模板(风格模板 score):这一场属于节奏谱的哪一段(hook / story / rally / ending)、第几章(换章=换配乐)。
    # None = 按 type 推断(cold_open→hook,outro→ending,其余 story)。专家方案写这两个。
    section: str | None = None
    chapter: int | None = None
    # 旅行类风格的包装(专家方案写):这一场在哪(地点卡「📍 大二普」)、第几天(换天出 DAY 卡)、一句文艺短句(章首或结尾上屏)。
    place: str | None = None
    day: int | None = None
    say: str | None = None


@dataclass
class VlogSkeletonBlock:
    """One of the 5 acts in the narrative skeleton."""
    act: str                # VlogAct
    label_zh: str           # "钩子 · 出发"
    output_range_s: tuple[float, float]
    scene_ids: list[str] = field(default_factory=list[str])


@dataclass
class VlogCleanupEntry:
    """Auditor's note: what got added/removed/reordered and why."""
    type: str               # 'added' | 'removed' | 'reordered' | 'redistributed'
    anchor_source: str      # VlogClip.id
    anchor_time_s: float
    reason: str


@dataclass
class VlogCharacterArc:
    """Per-person narrative arc across the cut."""
    person: str             # "妈妈"
    arc_zh: str             # "温柔旁观者 → 文化对话者 + 隐藏战略家"
    key_scene_ids: list[str] = field(default_factory=list[str])


@dataclass
class VlogAuditRevision:
    """One round of audit/revision (multiple rounds allowed for iteration)."""
    version: int
    timestamp: int          # unix ms
    summary: str
    additions: list[str] = field(default_factory=list[str])
    removals: list[str] = field(default_factory=list[str])
    arc_changes: list[str] = field(default_factory=list[str])
    # V3.5 · CutClaw 3-axis Reviewer rubric (2026-05-26). Each score is
    # 0.0-1.0 — 0.0 = severe issue, 1.0 = perfect on this axis. Optional
    # so old audit_revision_log entries hydrate cleanly (default = None
    # means "this revision predates the 3-axis rubric").
    review_score_semantic: float | None = None
    """Does the cut preserve identity (who, what, why)? Penalize: misnamed
    people, lost cultural context, missed gem moments, character voice
    flattened by trim."""
    review_score_temporal: float | None = None
    """Does the cut respect speech/event boundaries? Penalize: mid-syllable
    cuts, swapping clip order in chronological mode, missing breath room
    after emotional beats, pacing too uniform or too jittery."""
    review_score_perceptual: float | None = None
    """How does the cut LOOK and SOUND? Penalize: jump cuts on the same
    subject, audio pops at boundaries, subtitle text bleeding past frame,
    framing mismatches across adjacent ranges."""
    review_axis_issues: list[str] = field(default_factory=list[str])
    """Top 1-3 specific issues identified across the three axes,
    1 sentence each. Surfaces in Plan tab as a 3-axis radar/issue list."""


@dataclass
class VlogGoal:
    """User-supplied brief — the EDL's intent constraint."""
    theme: str = ""
    target_length_s_min: int = 180
    target_length_s_max: int = 360
    platform: str = "bilibili"     # VlogPlatform
    aspect: str = "16:9"            # VlogAspect
    tone: str = ""
    cast: list[dict[str, str]] = field(default_factory=list[dict[str, str]])
    # Free-text "must-keep" and "must-cut" moments for the EDLAgent to honor.
    must_keep: list[str] = field(default_factory=list[str])
    must_cut: list[str] = field(default_factory=list[str])
    # Primary language for the cut: BCP-47 code. Determines what
    # ``phrase.translation`` / ``range.quote_translation`` are written in,
    # and which language the LLM uses for editorial copy (summary, arc,
    # voiceover_line, overlays, etc.). All non-primary-language source
    # phrases get translated INTO this. Defaults to "zh" — change in the
    # Analysis tab's brief form.
    primary_language: str = "zh"
    # ASR engine picked per project. Empty ("") = let the backend choose its
    # preferred engine (local ``whisper`` when available → ``gemini`` →
    # ``elevenlabs``); this keeps routine transcription local + free.
    # ``whisper`` is offline whisper.cpp (free; clean zh/en monologue).
    # ``gemini`` goes through GeminiMultilangAsrService (strong zh + per-
    # segment language detection — best for multilang clips). ``elevenlabs``
    # uses ElevenLabs Scribe (word-level + diarization). ``fake`` is the test
    # double. Switching takes effect on the NEXT transcribe pass.
    asr_engine: str = ""
    # ISO date string or freeform date label for the shoot. Rendered in
    # the script header so the editor can locate the day's footage at
    # a glance. Optional — old projects keep working without it.
    shoot_date: str | None = None
    # F06 — editor controls over the technique selector + narrative agent.
    # ``pinned_techniques`` MUST be present in the cut's selection.
    # ``banned_techniques`` MUST NOT be used. Either list can be empty.
    pinned_techniques: list[str] = field(default_factory=list[str])
    banned_techniques: list[str] = field(default_factory=list[str])
    # Optional scene-count guidance (0 = let the agent decide). NarrativeAgent
    # adapts pacing to hit ``target_scene_count ± 2``.
    target_scene_count: int = 0
    # Editor's preferred scene pacing — biases NarrativeAgent's per-scene
    # duration choices. Values: "short" (<30s) / "medium" / "long" (>60s).
    scene_length_hint: str = ""
    # V3 · Template-driven editing. The active VlogTemplate id from
    # ``vlog/template_library.py`` (e.g. "family_reunion_travel"). Empty
    # means "no template, fall back to generic 5-act prompt". When set,
    # the template's scene_skeleton / rhythm / forbidden_techniques /
    # narrative_prompt_addendum get injected into the 4-agent pipeline.
    template_id: str = ""
    # How the narrative agent is allowed to arrange clips:
    #  "chronological" — must follow shoot-time order; no clip reused.
    #                    Default for family / travel / kid / daily vlogs.
    #  "story_arc"     — Casey Neistat 5-act, may pull punchlines forward
    #                    and reuse clips for callbacks. Used for tutorial,
    #                    explainer, branded vlogs.
    # Template defaults this when one is selected; user can still override.
    narrative_mode: str = "chronological"
    # 用户换成自己的一首歌当配乐(导入时复制进 <应用数据>/bgm-library/user/,拍点算好放旁边):整片卡这首歌的拍。
    # 空 = 用风格模板自带的配乐。music_title 是给人看的歌名(原文件名)。
    music_file: str = ""
    music_title: str = ""


@dataclass
class VlogSourceSummary:
    """Compact source row inside EDL.sources — enough for renderer to find
    the file without full VlogClip blob."""
    id: str
    path: str
    label: str
    kind: str
    duration_s: float
    fps: float
    rotation: int = 0     # 0/90/180/270 — frontend applies on projection


@dataclass
class VlogAltCut:
    """Alternative cut from the same source pool (30s 钩子 / 60s 爆款 / ...).

    Each alt-cut is a complete renderable EDL on its own — own skeleton,
    own scenes, own subtitles. The only thing it borrows from the parent
    is the source files. ``edl`` is intentionally *not* a full ``VlogEDL``
    so we avoid nested alt_cuts (no recursive trees).
    """
    id: str
    label_zh: str           # "30s 钩子 · 文化梗"
    pitch: str              # 社媒文案预案
    target_platform: str
    target_aspect: str
    target_length_s: int
    workload_est: str       # 'light' | 'medium' | 'heavy'
    # Inline EDL core (no recursive alt_cuts)
    goal: VlogGoal = field(default_factory=VlogGoal)
    sources: dict[str, VlogSourceSummary] = field(default_factory=dict[str, VlogSourceSummary])
    skeleton: list[VlogSkeletonBlock] = field(default_factory=list[VlogSkeletonBlock])
    scenes: list[VlogScene] = field(default_factory=list[VlogScene])
    cleanup_log: list[VlogCleanupEntry] = field(default_factory=list[VlogCleanupEntry])
    character_arcs: list[VlogCharacterArc] = field(default_factory=list[VlogCharacterArc])
    subtitles_master_srt_path: str | None = None
    subtitles_style: str = "natural_sentence"
    subtitles_burn_in: bool = False


@dataclass
class VlogKeyThread:
    """A recurring narrative theme that spans phrases / scenes.

    Populated by NarrativeInsightAgent. The reference HTML calls these
    "结构化的二剪角度" — themes you could spin into alt-cuts. We track
    them separately so the UI can render a thread navigator.
    """
    label_zh: str
    summary_zh: str
    phrase_refs: list[str] = field(default_factory=list[str])
    """``"<clip_id>:<phrase_index>"`` strings; UI deep-links from these."""


@dataclass
class VlogPhraseRef:
    """A pointer back to a specific phrase with editorial rationale."""
    clip_id: str
    phrase_index: int
    quote_excerpt: str = ""
    reason_zh: str = ""


@dataclass
class VlogSceneSlot:
    """One slot in a VlogTemplate's scene_skeleton.

    Slots are STATIC structural promises a template makes — "a family
    reunion vlog has a cold-open hug, then an arrival act, then a meal
    act, then a goodbye outro". The narrative agent's job is to fill
    each slot with real scenes from the user's material; the audit
    agent later checks whether each slot got the clip types it asked for.
    Empty slots (``required_clip_types`` not satisfied) surface as
    "missing reaction shot" warnings in the Plan tab.
    """
    section: str            # "cold_open" | "act_1" | "act_2" | "climax" | "outro"
    target_duration_sec: tuple[float, float]
    required_clip_types: list[str] = field(default_factory=list[str])
    """Clip labels the slot needs at least one of — e.g.
    ['talking_head', 'reaction']. The audit agent uses these as
    a delivery-promise check (template promised reaction → did the
    edit deliver one?)."""
    framing_diversity: int = 1
    """Minimum number of distinct framings (wide/medium/close/detail)
    the slot should contain. Reading the Li Ziqi playbook: every
    cooking step ideally has 4 framings."""
    technique_hint: str | None = None
    """Recommended VlogTechnique id for this slot (technique_selector
    is biased toward picking it). Not a hard requirement."""
    voiceover_hint: str = ""
    """≤1 sentence hint to the narrative_agent for how this slot's
    narration should sound. e.g. '一句话点城市/区域名 + 周几'."""


@dataclass
class VlogTemplate:
    """One curated "VLOG-type craft package" — a senior editor's SOP
    encoded as data for a specific vlog type (family reunion, food
    探店, kid growth, city walk, tutorial...).

    Templates DRIVE the entire LLM pipeline: when a project has a
    template_id set, the narrative agent must honor the scene_skeleton
    (no inventing new acts), the technique_selector can only pick from
    encouraged ∪ must_use - forbidden, the EDL agent gets rhythm rules
    as hard constraints, and the audit agent treats scene_skeleton as
    a delivery-promise checklist.

    Catalog lives in ``vlog/template_library.py``; fetched by the
    frontend via ``/api/vlog/template-library``. Not persisted per
    project — VlogGoal only stores ``template_id`` referencing this
    catalog so we can ship new templates without migrating old projects.
    """
    id: str
    label_zh: str
    label_en: str
    description_zh: str
    # ── Auto-suggest signals ──────────────────────────────────────────
    typical_duration: tuple[int, int]
    target_platforms: list[str] = field(default_factory=list[str])
    """Platforms this template targets, e.g. ['bilibili','xiaohongshu']."""
    required_material_signals: dict[str, object] = field(default_factory=dict[str, object])
    """Conditions for the auto-suggester. Free-form keys like
    ``{'multi_language_speech': True, 'min_people_count': 3}``;
    interpreted by ``material_profiler.py`` (not yet implemented)."""
    # ── Structure ─────────────────────────────────────────────────────
    scene_skeleton: list[VlogSceneSlot] = field(default_factory=list[VlogSceneSlot])
    narrative_mode: str = "chronological"
    """Defaults the project's narrative_mode when this template is chosen.
    See VlogGoal.narrative_mode for the two values."""
    # ── Rhythm ────────────────────────────────────────────────────────
    avg_cut_duration_sec: tuple[float, float] = (1.5, 3.0)
    cut_density_per_min: int = 20
    music_beat_lock_ratio: float = 0.4
    """0.0-1.0 — fraction of cuts that should fall within ±100ms of a
    BGM downbeat. EDL agent honors as soft target. Food 探店 / 张同学
    style ≈ 0.85; family reunion ≈ 0.3."""
    # ── Voiceover / Subtitle ──────────────────────────────────────────
    narration_mode: str = "diary_first_person"
    """One of: 'none' | 'diary_first_person' | 'host_to_camera' |
    'post_voiceover' | 'two_person_dialog'. Drives the narration_suggestion
    field the narrative agent writes per scene."""
    subtitle_style_id: str = ""
    """References a Remotion subtitle template id. Empty = use platform
    preset (the current behavior). Non-empty = override during projection."""
    subtitle_density: str = "normal"
    """'sparse' | 'normal' | 'burst'. EDL agent uses this to decide how
    aggressively to put text on screen."""
    # ── Technique lock-in ────────────────────────────────────────────
    must_use_techniques: list[str] = field(default_factory=list[str])
    """technique_selector MUST include these (after filtering for
    catalog presence)."""
    encouraged_techniques: list[str] = field(default_factory=list[str])
    """Boost these in the selector but not mandatory."""
    forbidden_techniques: list[str] = field(default_factory=list[str])
    """technique_selector MUST NOT pick any of these — even if the
    material would normally trigger them."""
    # ── BGM ───────────────────────────────────────────────────────────
    bgm_mood_tags: list[str] = field(default_factory=list[str])
    """Free-text mood tags for the BGM matcher: 'warm','acoustic',
    'lo_fi','upbeat',..."""
    bgm_bpm_range: tuple[int, int] = (60, 120)
    # ── Color ─────────────────────────────────────────────────────────
    lut_id: str | None = None
    color_grade_prompt: str = ""
    """Free-text description of the look — fed to a future color_grade
    tool. For now used in EDL hints + UI display only."""
    # ── Reference ─────────────────────────────────────────────────────
    reference_creators: list[str] = field(default_factory=list[str])
    """Style anchors — '拉宏桑', 'Emma Chamberlain'. Surfaced in the LLM
    prompt so the narrative agent has a stylistic target it knows."""
    # ── Prompt injection ─────────────────────────────────────────────
    narrative_prompt_addendum: str = ""
    """Free-form paragraph appended to the narrative agent's user prompt.
    Where the template's editorial philosophy lives (e.g. 'preserve
    bilingual originals, do not translate kid speech, no dramatic
    rephrasing')."""
    edl_prompt_addendum: str = ""
    """Same for the EDL agent — usually rhythm-rule reminders."""


@dataclass
class VlogTechnique:
    """One entry in the canonical VLOG editing technique catalog.

    These are STATIC patterns shipped with the code — opener moves like
    快闪开场, body patterns like 翻译来回, emotional moves like 静默重击.
    The agent picks 4-7 per cut and applies them as constraints inside
    NarrativeAgent (skeleton-level) and EDLAgent (per-scene). Not stored
    per-project; the catalog lives in ``vlog/technique_library.py`` and
    is fetched by the frontend via ``/api/vlog/technique-library``.
    """
    id: str                 # snake_case, "fast_flash_opener"
    label_zh: str           # "快闪开场"
    label_en: str           # "Fast-flash opener"
    section: str            # "opener" | "body" | "emotional" | "closing" | "rhythm"
    when_to_use: str        # 1 sentence — what kind of material triggers it
    how_to_execute: str     # 2-3 sentences — concrete editor instruction
    compatible_scene_types: list[str] = field(default_factory=list[str])
    """VlogSceneType values this technique can attach to. Empty = global."""
    prompt_snippet: str = ""
    """≤120 chars 2nd-person directive the LLM agent prompts inject — e.g.
    'Pull 4-8 short beats forward into a 5-8s cold open ending in a
    sound-effected title drop.'"""


@dataclass
class VlogSelectedTechnique:
    """One technique the LLM agent picked for THIS cut.

    Persisted on VlogEDL so the editor can see (and override) the
    AI's pattern decisions without re-running the agent.
    """
    technique_id: str       # matches VlogTechnique.id from the library
    scope: str              # "global" | "act:<HOOK|SETUP|...>" | "scene:<id>"
    rationale_zh: str = ""  # 1-2 sentences in primary language — why THIS cut


@dataclass
class VlogInsight:
    """NarrativeInsightAgent's full output. Persisted on the EDL so the UI
    can render a top-level "what the AI sees in this material" section
    without re-running the agent."""
    summary_zh: str = ""
    character_arcs: list[VlogCharacterArc] = field(default_factory=list[VlogCharacterArc])
    key_threads: list[VlogKeyThread] = field(default_factory=list[VlogKeyThread])
    delete_candidates: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    hidden_gems: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    hook_candidates: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    payoff_candidates: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    # Top-3 emotional landings — the ⭐⭐⭐ moments. Separated from
    # ``hidden_gems`` because reference HTML treats these as the cut's
    # spine: every episode pivots on 1-3 such anchors. The agent ranks
    # them; the UI displays as the top of the audit block.
    emotional_core_top3: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])
    # 200-word strategy paragraph in the primary language. Reference HTML:
    # "本集主线是'两边父母第一次见面'。不要陷入对白堆砌 — 用 翻译来回 +
    # 反应镜 + 桌上手势 编织氛围。情感落在 S11，欢笑落在 S04/S06/S10..."
    # Tells the editor WHY this cut serves the theme.
    narrative_strategy: str = ""
    # Concrete cleanup recommendations with phrase counts — the kind of
    # call-outs an editor immediately understands. Examples:
    # "'拿铁' × 7 → 留 3 次节奏点" / "'你好' × 5 → 留 2 段最有眼神交流的".
    # Free-text; the agent generates one per recurring filler / repeat.
    cleanup_concrete: list[str] = field(default_factory=list[str])
    # Hidden punchlines / running gags worth surfacing on top of the cut.
    # Reference HTML "本集隐藏笑点" block. Distinct from hook_candidates
    # (cold-open material) — these are MID-CUT gold the editor shouldn't
    # bury. The agent typically returns 3-6 entries.
    hidden_punchlines: list[VlogPhraseRef] = field(default_factory=list[VlogPhraseRef])


@dataclass
class VlogEDL:
    """The complete editing plan — single source of truth for what the user
    sees on the Plan tab and what gets projected onto the timeline.

    Schema ``version`` bumps mean a migration step is required.
    v3 (May 2026): scene_goal / scene_tags / narration_suggestion /
    music_note / subtitle_design_note / range.visual_note / is_killer_line /
    insight.emotional_core_top3 / narrative_strategy / cleanup_concrete /
    hidden_punchlines / goal.shoot_date.
    """
    version: int = 3
    generated_at: int = 0           # unix ms
    goal: VlogGoal = field(default_factory=VlogGoal)
    sources: dict[str, VlogSourceSummary] = field(default_factory=dict[str, VlogSourceSummary])
    skeleton: list[VlogSkeletonBlock] = field(default_factory=list[VlogSkeletonBlock])
    scenes: list[VlogScene] = field(default_factory=list[VlogScene])
    cleanup_log: list[VlogCleanupEntry] = field(default_factory=list[VlogCleanupEntry])
    character_arcs: list[VlogCharacterArc] = field(default_factory=list[VlogCharacterArc])
    subtitles_master_srt_path: str | None = None
    subtitles_style: str = "natural_sentence"
    subtitles_burn_in: bool = False
    alt_cuts: list[VlogAltCut] = field(default_factory=list[VlogAltCut])
    audit_revision_log: list[VlogAuditRevision] = field(
        default_factory=list[VlogAuditRevision]
    )
    insight: VlogInsight | None = None
    # Top-level cut-wide editing pattern picks (4-7 entries typically).
    # Populated by run_select_techniques before NarrativeAgent runs.
    # Drives both global structural decisions (skeleton allocation) and
    # per-scene cut choices (via VlogScene.applied_technique_ids). The
    # frontend renders this as "本片采用的剪辑手法" carousel.
    techniques: list[VlogSelectedTechnique] = field(default_factory=list[VlogSelectedTechnique])
    # B1 (2026-06 重构):编导蓝图的旁白脊柱(有序第一人称句,第1句即钩子)。
    # 由 EditorialBlueprintAgent 产出、handler 存到这里,让 renderer 按它合成 VO,
    # 取代 edl 顺手产的 narration_suggestion 空话。空 = 回退旧行为。
    narration_script: list[str] = field(default_factory=list[str])
    # 专家方案(vlogplan/1)按哪套风格模板剪、系列标题是什么:编译片子时默认用它们
    style_id: str | None = None
    title: str | None = None


# ── Project (the persistent root) ─────────────────────────────────────────


@dataclass
class VlogEvaluation:
    """F17 — one user-submitted evaluation of an AI cut. Recorded after
    the user makes their final edit so we can track plan→final retention
    + satisfaction over time. Aggregated weekly/monthly for the eval page."""
    project_id: str
    plan_version_n: int            # which plan_history snapshot they evaluated
    submitted_at: float            # POSIX seconds
    rating: int                    # 1-5 stars
    feedback_text: str = ""
    # AI-method retention: how many ranges from the AI plan ended up in the
    # final timeline (computed from snapshot_timeline diff). 0-1 fraction.
    plan_retention: float = 0.0
    # The model tier used for this plan ("gemini-pro-latest" etc) so the
    # eval page can chart satisfaction by model.
    model_used: str = ""


@dataclass
class VlogSeries:
    """F15 — a named series ("薇拉爸妈") that binds multiple VLOG projects.

    Shared properties propagate at project-create time only — editing a
    Series field later doesn't retroactively rewrite child projects.
    Cross-episode character arc tracking reads from the linked projects'
    edl.insight.character_arcs.
    """
    id: str                 # ULID/uuid
    name: str               # "薇拉爸妈"
    description: str = ""
    created_at: float = 0.0
    updated_at: float = 0.0
    project_ids: list[str] = field(default_factory=list[str])
    # Shared brief defaults applied at project create. Subset of VlogGoal fields.
    shared_tone: str = ""
    shared_platform: str = ""
    shared_aspect: str = ""
    shared_cast: list[dict[str, str]] = field(default_factory=list[dict[str, str]])
    shared_primary_language: str = ""


@dataclass
class VlogLlmCallRecord:
    """One LLM round-trip's cost tally. Persisted on VlogProject so the
    materials/plan UI can show "this project burned ¥X across N calls".
    """
    when: float            # POSIX seconds
    model: str             # vendor model id ("gemini-pro-latest" / "claude-...")
    prompt_chars: int      # rough proxy for input tokens
    reply_chars: int       # rough proxy for output tokens
    estimated_cny: float   # rate-table * (chars / 4) approximation


@dataclass
class VlogProject:
    """Top-level VLOG 工坊 project. Backed by
    ``<project_id>/vlog/project.json``. Held in handler's in-memory dict,
    reloaded from disk on backend restart.
    """
    project_id: str
    version: int = 1                # bump on schema migration

    clips: list[VlogClip] = field(default_factory=list[VlogClip])
    goal: VlogGoal = field(default_factory=VlogGoal)

    pipeline_stage: str = "idle"    # VlogPipelineStage
    pipeline_error: str | None = None
    pipeline_started_at: float | None = None    # POSIX seconds; UI 显示运行时长
    # Fine-grained progress for long-running pipeline stages (esp. /plan).
    # Updated in-place by handler stage callbacks; frontend's poll loop
    # picks it up. ``stage`` is human-readable: "insight" / "techniques" /
    # "skeleton" / "scenes (7/14)" / "audit" / "alt-cuts". ``current`` /
    # ``total`` are optional sub-progress (scenes filled count, etc.).
    plan_progress_stage: str | None = None
    plan_progress_current: int = 0
    plan_progress_total: int = 0
    # A5 — ownership token for the asynchronous planning chain. These
    # fields are deliberately additive: legacy readers continue to use
    # ``pipeline_stage`` while newer readers wait for this exact attempt's
    # terminal status. A worker may write results only while both ids still
    # match and status == "running".
    planning_run_id: str | None = None
    planning_attempt_id: str | None = None
    planning_attempt_stage: str | None = None
    planning_attempt_status: str | None = None  # VlogPlanningAttemptStatus
    planning_attempt_error: str | None = None
    planning_attempt_started_at: float | None = None
    planning_attempt_finished_at: float | None = None
    planning_attempt_completed_stages: list[str] = field(default_factory=list[str])
    # Compact tombstones let diagnostics distinguish a superseded callback
    # from a random mismatched id without retaining entire historical EDLs.
    planning_superseded_attempt_ids: list[str] = field(default_factory=list[str])
    # F16 budget tracking — every LLM call appends a record so the
    # materials/plan UI can show "本工程已用 ¥X.XX (N 次 LLM call)".
    # Capped at 1000 entries; oldest dropped if exceeded.
    llm_calls: list[VlogLlmCallRecord] = field(default_factory=list[VlogLlmCallRecord])
    llm_spend_cny: float = 0.0

    edl: VlogEDL | None = None      # written by plan stage

    # Last successful "export as markdown" cache — the reference-HTML-style
    # human script. Persisted so re-opening the Plan tab shows it without
    # re-running the LLM.
    exported_markdown: str | None = None
    exported_markdown_at: float | None = None

    # When the user clicks "导入时间线", we record the target timeline.id
    # so the UI can show "已生成过时间线" even if user later clears the EDL.

    # 分享剪辑脚本 — the last public share link created for this project's
    # script (hosted on adudir.com). Persisted so the UI can show 复制/打开/
    # 撤销 without re-uploading. ``share_token`` is the revoke handle.
    # None = never shared (or revoked).
    share_url: str | None = None
    share_token: str | None = None
    shared_at: float | None = None      # POSIX seconds

    created_at: float = 0.0
    updated_at: float = 0.0
