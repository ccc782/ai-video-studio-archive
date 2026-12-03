"""VLOG assistant quality scoring — 100-point rubric.

Reads one project's persisted state (project.json + transcripts/*.json
+ optional ASS export round-trip) and computes a per-dimension score
totaling 100. A run is "production-grade usable" at total ≥ 90 with
no single dimension below 70.

Usage:
    cd backend
    uv run python -m scripts.vlog_quality_score <project_id>
    uv run python -m scripts.vlog_quality_score --list      # list known projects
    uv run python -m scripts.vlog_quality_score --root /custom/path <project_id>

Default project root: ``~/Movies/ADu Director Assets``.

Output: per-dimension table + total + concrete failure reasons.
Designed to run repeatedly while iterating fixes.
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path

# Import handler-shape dataclasses so we can hand the EDL to the ASS
# generator without re-implementing hydrate logic in this script.
import state  # noqa: E402,F401 — load state package first
from handlers.vlog_handler import _hydrate_project  # type: ignore
from state.vlog_state import VlogProject  # noqa: E402


# ── Dimension config ─────────────────────────────────────────────────────


@dataclass
class DimensionScore:
    key: str
    label: str
    weight: int          # max points for this dimension
    score: float = 0.0   # 0 .. weight
    reasons: list[str] = field(default_factory=list)

    @property
    def pct(self) -> float:
        return 100.0 * self.score / self.weight if self.weight else 0.0


# 8 dimensions × weight sums to 100 (总负责 11-14: ASS 字幕导出已删，它的 10 分并入方案结构).
_DIMENSIONS: list[tuple[str, str, int]] = [
    ("clips_registered",     "素材完整性",        10),
    ("transcribe_success",   "听写成功率",        15),
    ("word_coverage",        "词级时间戳覆盖率",   10),
    ("analysis_coverage",    "分析评分覆盖",      10),
    ("edl_structure",        "方案结构完整",      25),
    ("rubric_scores",        "3-axis rubric 分",  15),
    ("template_lock",        "模板 + 时序模式",   5),
    ("clean_state",          "无错误状态",        10),
]


# ── Scoring functions ────────────────────────────────────────────────────


def _score_clips_registered(p: VlogProject, ds: DimensionScore) -> None:
    clips = p.clips
    if not clips:
        ds.reasons.append("0 clips — 没素材")
        return
    n_total = len(clips)
    # Each missing piece deducts proportionally.
    with_label = sum(1 for c in clips if c.label and c.label.strip())
    with_path = sum(1 for c in clips if c.path and Path(c.path).is_file())
    with_thumb = sum(1 for c in clips if c.thumbnail_path)
    with_mtime = sum(1 for c in clips if c.source_mtime > 0)
    parts = [with_label / n_total, with_path / n_total, with_thumb / n_total, with_mtime / n_total]
    avg = sum(parts) / len(parts)
    ds.score = ds.weight * avg
    if with_label < n_total:
        ds.reasons.append(f"{n_total - with_label}/{n_total} clip 缺 label")
    if with_path < n_total:
        ds.reasons.append(f"{n_total - with_path}/{n_total} clip 源文件不在磁盘上")
    if with_thumb < n_total:
        ds.reasons.append(f"{n_total - with_thumb}/{n_total} clip 缺缩略图")
    if with_mtime < n_total:
        ds.reasons.append(f"{n_total - with_mtime}/{n_total} clip 缺 source_mtime")


def _score_transcribe_success(p: VlogProject, ds: DimensionScore) -> None:
    clips = p.clips
    if not clips:
        ds.reasons.append("0 clips — 跳过")
        return
    video_clips = [c for c in clips if c.kind == "main"]
    if not video_clips:
        ds.score = ds.weight  # only images is fine
        return
    ready = sum(1 for c in video_clips if c.status == "ready")
    errored = sum(1 for c in video_clips if c.status == "error")
    pending = sum(1 for c in video_clips if c.status in ("pending", "transcribing"))
    n_total = len(video_clips)
    ds.score = ds.weight * (ready / n_total)
    if errored:
        ds.reasons.append(f"{errored}/{n_total} video clip 听写失败")
    if pending:
        ds.reasons.append(f"{pending}/{n_total} video clip 状态停在 pending/transcribing")


def _score_word_coverage(p: VlogProject, ds: DimensionScore) -> None:
    # Word-level timestamps preserved on ready clips with non-empty
    # phrases (silent clips don't count against this dimension).
    speaking_clips = [
        c for c in p.clips
        if c.status == "ready" and c.kind == "main" and c.phrases
    ]
    if not speaking_clips:
        ds.score = ds.weight  # no speech to measure
        ds.reasons.append("无含语音 clip — 维度跳过满分")
        return
    total_phrases = sum(len(c.phrases) for c in speaking_clips)
    phrases_with_words = sum(
        1 for c in speaking_clips for ph in c.phrases if ph.words
    )
    ratio = phrases_with_words / total_phrases if total_phrases else 0
    ds.score = ds.weight * ratio
    if ratio < 1.0:
        ds.reasons.append(
            f"{total_phrases - phrases_with_words}/{total_phrases} phrase 没有 words[] —"
            " 综艺字幕降级到 phrase 级"
        )


def _score_analysis_coverage(p: VlogProject, ds: DimensionScore) -> None:
    speaking_clips = [
        c for c in p.clips
        if c.status == "ready" and c.kind == "main" and c.phrases
    ]
    if not speaking_clips:
        ds.score = ds.weight
        ds.reasons.append("无含语音 clip — 维度跳过满分")
        return
    total = sum(len(c.phrases) for c in speaking_clips)
    scored = sum(
        1 for c in speaking_clips
        for ph in c.phrases if ph.gem_score is not None
    )
    ratio = scored / total if total else 0
    ds.score = ds.weight * ratio
    if scored < total:
        ds.reasons.append(f"{total - scored}/{total} phrase 没 gem_score —"
                          " 分析没跑或失败")


def _score_edl_structure(p: VlogProject, ds: DimensionScore) -> None:
    if p.edl is None:
        ds.reasons.append("没有 EDL — 还没生成剪辑方案")
        return
    edl = p.edl
    scenes = edl.scenes
    skeleton = edl.skeleton
    if not scenes:
        ds.reasons.append("EDL 有 0 个 scene")
        return
    if not skeleton:
        ds.reasons.append("EDL skeleton 为空")
    n_scenes = len(scenes)
    scenes_with_ranges = sum(1 for s in scenes if s.ranges)
    total_ranges = sum(len(s.ranges) for s in scenes)
    ranges_with_quote = sum(
        1 for s in scenes for r in s.ranges
        if r.quote_verbatim and r.quote_verbatim.strip()
    )
    scenes_with_goal = sum(1 for s in scenes if (s.scene_goal or s.notes))
    # 4 sub-scores
    sub_scenes_ratio = scenes_with_ranges / n_scenes
    sub_quote_ratio = (ranges_with_quote / total_ranges) if total_ranges else 0
    sub_goal_ratio = scenes_with_goal / n_scenes
    sub_skel = 1.0 if skeleton else 0.0
    avg = (sub_scenes_ratio + sub_quote_ratio + sub_goal_ratio + sub_skel) / 4
    ds.score = ds.weight * avg
    if scenes_with_ranges < n_scenes:
        ds.reasons.append(
            f"{n_scenes - scenes_with_ranges}/{n_scenes} scene 没 ranges (EDL agent fallback)"
        )
    if total_ranges == 0:
        ds.reasons.append("总共 0 个 range — EDL 完全空")
    elif ranges_with_quote < total_ranges:
        ds.reasons.append(
            f"{total_ranges - ranges_with_quote}/{total_ranges} range 没 quote_verbatim"
        )
    if scenes_with_goal < n_scenes:
        ds.reasons.append(
            f"{n_scenes - scenes_with_goal}/{n_scenes} scene 没 scene_goal"
        )


def _score_rubric_scores(p: VlogProject, ds: DimensionScore) -> None:
    if p.edl is None or not p.edl.audit_revision_log:
        ds.reasons.append("没 audit revision — 还没跑过审计")
        return
    latest = p.edl.audit_revision_log[-1]
    scores = [
        latest.review_score_semantic,
        latest.review_score_temporal,
        latest.review_score_perceptual,
    ]
    present = [s for s in scores if isinstance(s, float)]
    if not present:
        ds.reasons.append("最新 audit 没 3-axis 分数 — 旧版 audit_agent 跑的")
        return
    avg = sum(present) / len(present)
    ds.score = ds.weight * avg
    weakest = min(present)
    if weakest < 0.5:
        ds.reasons.append(f"最弱维度 {weakest:.2f} — 已跌入红色色带")
    if latest.review_axis_issues:
        ds.reasons.append(
            f"轴问题 × {len(latest.review_axis_issues)}: "
            + latest.review_axis_issues[0]
        )


def _score_template_lock(p: VlogProject, ds: DimensionScore) -> None:
    has_template = bool(p.goal.template_id)
    is_chrono = p.goal.narrative_mode == "chronological"
    if has_template and is_chrono:
        ds.score = ds.weight
    elif has_template or is_chrono:
        ds.score = ds.weight * 0.5
        ds.reasons.append("模板或 chronological 二缺一")
    else:
        ds.reasons.append("template_id 为空 + narrative_mode 非 chronological")


def _score_clean_state(p: VlogProject, ds: DimensionScore) -> None:
    sub = 1.0
    if p.pipeline_stage not in ("idle", "ready"):
        sub -= 0.5
        ds.reasons.append(f"pipeline_stage 卡在 {p.pipeline_stage!r}")
    if p.pipeline_error:
        sub -= 0.5
        ds.reasons.append(f"pipeline_error: {p.pipeline_error[:80]}")
    zombie = [c for c in p.clips if c.status == "transcribing"]
    if zombie:
        sub -= 0.3
        ds.reasons.append(f"{len(zombie)} clip 卡在 transcribing 僵尸态")
    sub = max(0.0, sub)
    ds.score = ds.weight * sub


_SCORERS = {
    "clips_registered":   _score_clips_registered,
    "transcribe_success": _score_transcribe_success,
    "word_coverage":      _score_word_coverage,
    "analysis_coverage":  _score_analysis_coverage,
    "edl_structure":      _score_edl_structure,
    "rubric_scores":      _score_rubric_scores,
    "template_lock":      _score_template_lock,
    "clean_state":        _score_clean_state,
}


# ── Loader + driver ──────────────────────────────────────────────────────


def load_project(root: Path, project_id: str) -> VlogProject | None:
    """Read project.json + hydrate to VlogProject. Returns None if missing."""
    pj = root / project_id / "vlog" / "project.json"
    if not pj.is_file():
        return None
    raw = json.loads(pj.read_text(encoding="utf-8"))
    return _hydrate_project(raw)


def score_project(p: VlogProject) -> tuple[list[DimensionScore], float]:
    """Return (per-dim list, total). Per-dim is in declaration order."""
    out: list[DimensionScore] = []
    for key, label, weight in _DIMENSIONS:
        ds = DimensionScore(key=key, label=label, weight=weight)
        try:
            _SCORERS[key](p, ds)
        except Exception as exc:  # noqa: BLE001
            ds.reasons.append(f"scorer 异常：{exc}")
        out.append(ds)
    total = sum(ds.score for ds in out)
    return out, total


def render_report(dims: list[DimensionScore], total: float) -> str:
    PASS_THRESHOLD = 90.0
    MIN_PER_DIM_PCT = 70.0
    lines: list[str] = []
    lines.append("=" * 72)
    lines.append(f"VLOG quality score: {total:.1f} / 100")
    lines.append("=" * 72)
    lines.append("")
    for ds in dims:
        bar_full = int(round(ds.pct / 5))     # 20-char bar
        bar = "█" * bar_full + "░" * (20 - bar_full)
        status_mark = "✗" if ds.pct < MIN_PER_DIM_PCT else "✓"
        lines.append(
            f"  {status_mark} {ds.label:18s} {ds.score:5.1f}/{ds.weight:2d}  "
            f"[{bar}] {ds.pct:5.1f}%"
        )
        for r in ds.reasons:
            lines.append(f"      · {r}")
    lines.append("")
    lines.append("=" * 72)
    if total >= PASS_THRESHOLD and all(d.pct >= MIN_PER_DIM_PCT for d in dims):
        lines.append(f"✅ PASS — total {total:.1f} ≥ {PASS_THRESHOLD}, 所有维度 ≥ {MIN_PER_DIM_PCT:.0f}%")
    elif total >= PASS_THRESHOLD:
        weakest = [d for d in dims if d.pct < MIN_PER_DIM_PCT]
        lines.append(
            f"⚠️  NEAR PASS — total {total:.1f} ≥ {PASS_THRESHOLD} 但 "
            f"{len(weakest)} 维度 < {MIN_PER_DIM_PCT:.0f}%: "
            + ", ".join(d.key for d in weakest)
        )
    else:
        lines.append(
            f"❌ FAIL — total {total:.1f} < {PASS_THRESHOLD}，缺 "
            f"{PASS_THRESHOLD - total:.1f} 分"
        )
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--root", type=Path,
        default=Path.home() / "Movies" / "ADu Director Assets",
        help="VLOG projects root directory",
    )
    parser.add_argument("--list", action="store_true",
                        help="List known project IDs and exit")
    parser.add_argument("project_id", nargs="?",
                        help="Project ID to score")
    args = parser.parse_args()

    root: Path = args.root
    if args.list:
        if not root.exists():
            print(f"ERR: root not found: {root}")
            return 2
        ids = sorted(
            (p.parent.parent.name for p in root.glob("*/vlog/project.json")),
        )
        for pid in ids:
            print(pid)
        return 0

    if not args.project_id:
        print("usage: vlog_quality_score [--list] <project_id>")
        return 2

    proj = load_project(root, args.project_id)
    if proj is None:
        print(f"ERR: project not found: {args.project_id} (under {root})")
        return 2

    dims, total = score_project(proj)
    print(render_report(dims, total))
    return 0 if total >= 90 else 1


if __name__ == "__main__":
    sys.exit(main())
