"""Reference video V2 — Stage 1 全局理解 service。

Re-exports the Protocol + dataclasses from the impl module so callers
(``backend/popcut/reference_v2/``) can ``from services.reference_video_analysis_service import ...``
without remembering the inner module path. Mirrors the conventions used
by ``video_caption_service`` etc.
"""

from .reference_video_analysis_service import (
    GeminiReferenceVideoAnalysisService,
    NarrationSegment,
    ReferenceAnalysis,
    ReferenceCharacter,
    ReferenceProp,
    ReferenceScene,
    ReferenceVideoAnalysisError,
    ReferenceVideoAnalysisService,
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
