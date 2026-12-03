"""Fake ``ReferenceVideoAnalysisService`` for tests — no Gemini, no
network, no ffmpeg. Returns a deterministic ``ReferenceAnalysis`` derived
from the input file path so tests can assert on the wiring without paying
real LLM cost or being flaky on offline runs.

The fake intentionally produces enough variety(2 characters / 2 scenes /
1 prop)to cover the apply-stage code paths that branch on category
counts. If your test needs different shape, override
``analysis_override`` on construction.
"""

from __future__ import annotations

from pathlib import Path

from .reference_video_analysis_service import (
    NarrationSegment,
    ReferenceAnalysis,
    ReferenceCharacter,
    ReferenceProp,
    ReferenceScene,
)


class FakeReferenceVideoAnalysisService:
    def __init__(self, *, analysis_override: ReferenceAnalysis | None = None) -> None:
        self._override = analysis_override
        # Track call count + last args for assertion access in tests.
        self.call_count = 0
        self.last_video_path: Path | None = None
        self.last_asr_text: str = ""

    def analyze(
        self,
        video_path: Path,
        *,
        asr_text: str = "",
        thumbnail_dir: Path | None = None,  # noqa: ARG002
    ) -> ReferenceAnalysis:
        self.call_count += 1
        self.last_video_path = video_path
        self.last_asr_text = asr_text
        if self._override is not None:
            return self._override
        return ReferenceAnalysis(
            story_arc="测试故事:小少爷在书房里发现密信,雨夜出走。",
            genre="古装短剧",
            visual_style="民国年代感,暖色调,中景为主",
            characters=[
                ReferenceCharacter(
                    name="小少爷",
                    role="主角",
                    traits="年轻男性,长发,白色长衫,文雅",
                    visual_description="20 出头的青年男子,身着白色长衫,束发,面容清秀。",
                    ref_frame_ts_ms=2000,
                ),
                ReferenceCharacter(
                    name="老管家",
                    role="配角",
                    traits="中年男性,蓝色长衫,严肃",
                    visual_description="50 岁左右的中年男子,蓝色长衫,留短须。",
                    ref_frame_ts_ms=8000,
                ),
            ],
            scenes=[
                ReferenceScene(
                    name="古代书房",
                    description="木质书柜,油灯昏黄,屏风上有山水画。",
                    ref_frame_ts_ms=4000,
                ),
                ReferenceScene(
                    name="雨夜街角",
                    description="石板路湿漉漉,远处灯笼朦胧。",
                    ref_frame_ts_ms=14000,
                ),
            ],
            props=[
                ReferenceProp(
                    name="密信",
                    description="羊皮纸卷轴,有红色火漆印。",
                    ref_frame_ts_ms=6000,
                ),
            ],
            narration_full_text=asr_text or "(无 ASR)",
            narration_segments=[
                NarrationSegment(start_ms=0, end_ms=3000, text="测试旁白第一段"),
                NarrationSegment(start_ms=3000, end_ms=7000, text="测试旁白第二段"),
            ],
            estimated_shot_count=8,
        )


__all__ = ["FakeReferenceVideoAnalysisService"]
