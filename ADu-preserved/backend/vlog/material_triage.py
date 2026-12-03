"""素材筛选 (material triage) — pure decision logic.

Screens a registered clip pool BEFORE the expensive pipeline stages:

  · 近似重复画面  — perceptual-hash (dHash) grouping, keep the best take
  · 重复口播      — cross-clip transcript similarity (repeated takes of
                    the same line shot as separate files)
  · 质量问题      — vision-model quality flags (accidental pocket shots
                    auto-suggested for exclusion)
  · 听写跳过      — ultra-short clips / iPhone Live-Photo videos / silent
                    videos never go to ASR (they can still serve as b-roll
                    through their visual profile)

dHash over pHash: equally robust for "same scene, same framing" burst
shots and re-takes (the imagededup / czkawka default for this job), and
it's 20 lines of Pillow with no scipy/DCT dependency.

This module is PURE — frame extraction / ffprobe live-photo detection
live in the handler (which owns ffmpeg). Functions here take facts and
return verdicts, so tests run without media files.

The pass only *suggests* (``decided_by="auto"``); the Materials tab's
review panel is where the user confirms. ``decided_by="user"`` rows are
never overwritten by a re-run.
"""

from __future__ import annotations

import re
import time
from difflib import SequenceMatcher
from pathlib import Path
from typing import TYPE_CHECKING

from state.vlog_state import VlogClip, VlogTriage

if TYPE_CHECKING:
    from PIL.Image import Image as PILImage

# ── Tunables ───────────────────────────────────────────────────────────────

# Max hamming distance (out of 64 bits) for "visually the same shot".
# 8 ≈ 87% bit agreement — catches burst photos + same-framing re-takes
# while leaving genuinely different compositions alone.
DUP_HAMMING_MAX = 8
# Transcript similarity ratio for "repeated take of the same line".
SPEECH_DUP_RATIO = 0.80
# Minimum normalized transcript length to even consider speech-dup
# (short utterances like "好" repeat naturally — not re-takes).
SPEECH_DUP_MIN_CHARS = 10
# Videos shorter than this never go to ASR.
ULTRA_SHORT_S = 2.0
# Vision flags that auto-suggest exclusion (vs merely surfacing).
_EXCLUDE_FLAGS = ("accidental",)


# ── Perceptual hash ────────────────────────────────────────────────────────


def dhash_image(img: "PILImage", hash_size: int = 8) -> int:
    """64-bit difference hash: grayscale → 9×8 → adjacent-pixel gradient."""
    g = img.convert("L").resize((hash_size + 1, hash_size), 2)  # 2 = BILINEAR
    px = list(g.tobytes())  # mode "L" → one byte per pixel, row-major
    bits = 0
    for row in range(hash_size):
        for col in range(hash_size):
            left = px[row * (hash_size + 1) + col]
            right = px[row * (hash_size + 1) + col + 1]
            bits = (bits << 1) | (1 if left > right else 0)
    return bits


def dhash_file(path: Path) -> int | None:
    """dHash of an image file. None when Pillow can't decode it (HEIC
    without plugin, truncated file...) — clip simply skips dup grouping."""
    try:
        from PIL import Image
        with Image.open(path) as img:
            return dhash_image(img)
    except Exception:  # noqa: BLE001 — any decode failure → no hash
        return None


def hamming64(a: int, b: int) -> int:
    return bin(a ^ b).count("1")


# ── Grouping ───────────────────────────────────────────────────────────────


def group_near_duplicates(
    hashes: dict[str, int], *, max_distance: int = DUP_HAMMING_MAX,
) -> list[list[str]]:
    """Union-find over pairwise hamming distance. Returns groups of ≥2
    clip ids, deterministic order (insertion order of ``hashes``)."""
    ids = list(hashes)
    parent = {cid: cid for cid in ids}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            if hamming64(hashes[a], hashes[b]) <= max_distance:
                ra, rb = find(a), find(b)
                if ra != rb:
                    parent[rb] = ra
    groups: dict[str, list[str]] = {}
    for cid in ids:
        groups.setdefault(find(cid), []).append(cid)
    return [g for g in groups.values() if len(g) >= 2]


_PUNCT_RE = re.compile(r"[\s,，。.!！?？、;；:：'\"“”‘’\-—…~]+")


def normalized_speech(clip: VlogClip) -> str:
    """Whole-clip transcript, lowercased, punctuation stripped."""
    return _PUNCT_RE.sub("", " ".join(p.text for p in clip.phrases)).lower()


def group_repeated_speech(
    clips: list[VlogClip], *, min_ratio: float = SPEECH_DUP_RATIO,
) -> list[list[str]]:
    """Cross-clip repeated-take detection on normalized transcripts.

    O(n²) SequenceMatcher with the cheap ``real_quick_ratio`` upper-bound
    short-circuit — ~260 speech clips → ~34k comparisons, instant."""
    speech = [(c.id, normalized_speech(c)) for c in clips]
    speech = [(cid, txt) for cid, txt in speech if len(txt) >= SPEECH_DUP_MIN_CHARS]
    parent = {cid: cid for cid, _ in speech}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i, (a, ta) in enumerate(speech):
        for b, tb in speech[i + 1:]:
            sm = SequenceMatcher(None, ta, tb, autojunk=False)
            if sm.real_quick_ratio() < min_ratio:
                continue
            if sm.quick_ratio() < min_ratio or sm.ratio() < min_ratio:
                continue
            ra, rb = find(a), find(b)
            if ra != rb:
                parent[rb] = ra
    groups: dict[str, list[str]] = {}
    for cid, _ in speech:
        groups.setdefault(find(cid), []).append(cid)
    return [g for g in groups.values() if len(g) >= 2]


# ── Best-of-group ──────────────────────────────────────────────────────────

_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".heic", ".webp", ".tif", ".tiff", ".bmp", ".gif"}


def _is_image(clip: VlogClip) -> bool:
    return Path(clip.path).suffix.lower() in _IMAGE_EXTS


def pick_best(clips: list[VlogClip]) -> str:
    """Which clip of a near-duplicate group to keep.

    Video beats still (motion is more useful in a cut), then clean beats
    flagged, then more speech, then longer, then higher resolution."""
    def score(c: VlogClip) -> tuple[float, ...]:
        flags = c.visual.quality_flags if c.visual else []
        return (
            0.0 if _is_image(c) else 1.0,
            0.0 if flags else 1.0,
            float(len(c.phrases)),
            c.duration_s,
            float(c.width * c.height),
        )
    return max(clips, key=score).id


def pick_best_speech(clips: list[VlogClip]) -> str:
    """Which take of a repeated line to keep: most words spoken (the
    complete take), then later mtime (re-takes improve), then longer."""
    def score(c: VlogClip) -> tuple[float, ...]:
        return (
            float(len(normalized_speech(c))),
            c.source_mtime,
            c.duration_s,
        )
    return max(clips, key=score).id


# ── Assembly ───────────────────────────────────────────────────────────────


def build_triage(
    clips: list[VlogClip],
    *,
    hashes: dict[str, int],
    live_photo_ids: set[str],
    now: float | None = None,
) -> dict[str, VlogTriage]:
    """Assemble per-clip verdicts from detection facts.

    Returns a fresh ``VlogTriage`` per clip id. Caller merges onto the
    project under its lock — preserving any existing ``decided_by="user"``
    decision (see ``merge_triage``).
    """
    ts = now if now is not None else time.time()
    by_id = {c.id: c for c in clips}
    out: dict[str, VlogTriage] = {
        c.id: VlogTriage(decided_by="auto", triaged_at=ts) for c in clips
    }

    # Hash bookkeeping (cached for incremental re-runs).
    for cid, h in hashes.items():
        if cid in out:
            out[cid].phash = f"{h:016x}"

    # ① Near-duplicate visual groups → keep best, suggest-exclude rest.
    for gi, group in enumerate(group_near_duplicates(hashes)):
        members = [by_id[cid] for cid in group if cid in by_id]
        if len(members) < 2:
            continue
        best = pick_best(members)
        gid = f"d{gi + 1:02d}"
        for c in members:
            out[c.id].dup_group = gid
            if c.id != best:
                out[c.id].decision = "exclude"
                out[c.id].reasons.append("near_duplicate")

    # ② Repeated speech (cross-clip re-takes) → keep the complete take.
    speech_clips = [c for c in clips if c.phrases]
    for gi, group in enumerate(group_repeated_speech(speech_clips)):
        members = [by_id[cid] for cid in group if cid in by_id]
        if len(members) < 2:
            continue
        best = pick_best_speech(members)
        gid = f"s{gi + 1:02d}"
        for c in members:
            # Visual-dup grouping wins the group label; reasons still stack.
            if not out[c.id].dup_group:
                out[c.id].dup_group = gid
            if c.id != best and "repeated_speech" not in out[c.id].reasons:
                out[c.id].decision = "exclude"
                out[c.id].reasons.append("repeated_speech")

    # ③ Quality flags from the vision profile.
    for c in clips:
        flags = c.visual.quality_flags if c.visual else []
        for f in flags:
            out[c.id].reasons.append(f"quality:{f}")
        if any(f in _EXCLUDE_FLAGS for f in flags):
            out[c.id].decision = "exclude"

    # ④ ASR-skip marks — never excluded for these alone (a 1.5s flash
    # cut or a Live-Photo pan is perfectly good b-roll).
    for c in clips:
        if _is_image(c):
            continue  # images never transcribe anyway
        t = out[c.id]
        if c.id in live_photo_ids:
            t.skip_asr = True
            t.reasons.append("live_photo")
        elif 0.0 < c.duration_s < ULTRA_SHORT_S:
            t.skip_asr = True
            t.reasons.append("ultra_short")
        elif not c.has_audio:
            t.skip_asr = True
            t.reasons.append("no_audio")

    return out


# 已确认的结论:用户自己点的,和用户请来的专家(专家剪 VLOG 时交的 screen)定的。重跑筛选不改它们。
CONFIRMED_BY = ("user", "expert")


def merge_triage(clip: VlogClip, fresh: VlogTriage) -> None:
    """Apply a fresh verdict onto a clip, preserving user decisions.

    A ``decided_by="user"`` decision survives re-runs verbatim; only the
    informational fields (reasons / group / hash / skip_asr) refresh."""
    prev = clip.triage
    if prev is not None and prev.decided_by in CONFIRMED_BY:
        fresh.decision = prev.decision
        fresh.decided_by = prev.decided_by
    clip.triage = fresh


def is_excluded(clip: VlogClip) -> bool:
    """Pipeline-facing predicate — does this clip get dropped from the cut?

    ONLY user-confirmed decisions count. Auto suggestions (decided_by=
    'auto') are advisory: they surface in the Materials review panel but
    never silently affect transcribe / analyze / plan until the user
    clicks 确认筛选 (which flips decided_by → 'user'). This is what makes
    the 筛选→听写 separation safe — running triage doesn't change costs
    behind the user's back. None triage ≡ keep (old projects)."""
    t = clip.triage
    return t is not None and t.decided_by in CONFIRMED_BY and t.decision == "exclude"


def should_skip_asr(clip: VlogClip) -> bool:
    """Skip ASR only for user-confirmed verdicts (see is_excluded)."""
    t = clip.triage
    return t is not None and t.decided_by in CONFIRMED_BY and (
        t.skip_asr or t.decision == "exclude"
    )
