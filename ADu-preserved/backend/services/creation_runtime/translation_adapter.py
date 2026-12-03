"""Deterministic intake and launch adapter for Translation projects.

The adapter is intentionally model-free. An LLM may later extract a brief or
choose this registered route, but file truth, readiness and executable actions
come from code. The only launch operations are statically bound methods on the
``TranslationLaunchPort`` protocol.
"""

from __future__ import annotations

import hashlib
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, Protocol

from handlers.subtitle_handler import SubtitleHandler
from services.video_probe_service import VideoProbeResult
from state.creation_session_state import (
    CreationBrief,
    CreationProjectType,
    IntakeAttachmentRef,
    LaunchReceipt,
    ReadinessIssue,
    ReadinessReport,
)

TRANSLATION_MEDIA_ROUTE = "translation.media-to-subtitles"
TranslationLaunchActionId = Literal[
    "project.ensure",
    "subtitle.source.import",
    "subtitle.target-language.apply",
]

_VIDEO_SUFFIXES = {
    ".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".mts", ".m2ts",
}
_AUDIO_SUFFIXES = {
    ".mp3", ".m4a", ".aac", ".wav", ".flac", ".ogg", ".opus", ".wma",
}
_IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp"}


@dataclass(frozen=True)
class AttachmentFacts:
    attachment_id: str
    display_name: str
    kind: Literal["video", "audio", "image", "unsupported"]
    readable: bool
    size_bytes: int
    duration_seconds: float | None = None
    width: int | None = None
    height: int | None = None
    has_audio: bool | None = None
    fps: float | None = None
    codec: str | None = None
    rotation: int | None = None
    error_code: str | None = None
    error_message: str | None = None


class AttachmentInspector(Protocol):
    def inspect(self, attachment: IntakeAttachmentRef) -> AttachmentFacts: ...


class VideoMetadataProbe(Protocol):
    def probe(self, video_path: Path) -> VideoProbeResult: ...


class LocalAttachmentInspector:
    """Inspect only files staged below explicitly allowed local roots."""

    def __init__(
        self,
        *,
        allowed_roots: list[Path],
        video_probe: VideoMetadataProbe,
        audio_duration_probe: Callable[[Path], float],
    ) -> None:
        self._allowed_roots = [root.resolve() for root in allowed_roots]
        self._video_probe = video_probe
        self._audio_duration_probe = audio_duration_probe

    def inspect(self, attachment: IntakeAttachmentRef) -> AttachmentFacts:
        path = Path(attachment.local_path).expanduser().resolve()
        if not self._is_allowed(path):
            return self._error(
                attachment,
                kind=self._infer_kind(attachment, path),
                code="attachment.path-not-staged",
                message="附件尚未进入阿杜导演的安全暂存区",
            )
        if not path.is_file():
            return self._error(
                attachment,
                kind=self._infer_kind(attachment, path),
                code="attachment.not-found",
                message="附件文件不存在或已被移动",
            )
        try:
            size_bytes = path.stat().st_size
        except OSError:
            return self._error(
                attachment,
                kind=self._infer_kind(attachment, path),
                code="attachment.unreadable",
                message="附件无法读取",
            )
        if size_bytes <= 0:
            return self._error(
                attachment,
                kind=self._infer_kind(attachment, path),
                code="attachment.empty",
                message="附件是空文件",
            )

        kind = self._infer_kind(attachment, path)
        if kind == "unsupported":
            return self._error(
                attachment,
                kind=kind,
                code="attachment.unsupported-media",
                message="翻译助手需要音频或视频素材",
                size_bytes=size_bytes,
            )

        try:
            if kind == "video":
                result = self._video_probe.probe(path)
                return AttachmentFacts(
                    attachment_id=attachment.id,
                    display_name=attachment.display_name,
                    kind="video",
                    readable=True,
                    size_bytes=size_bytes,
                    duration_seconds=max(0.0, result.duration_ms / 1000.0),
                    width=result.width,
                    height=result.height,
                    has_audio=result.has_audio,
                    fps=result.fps,
                    codec=result.codec,
                    rotation=result.rotation,
                )
            if kind == "image":
                from PIL import Image  # noqa: PLC0415

                with Image.open(path) as image:
                    width, height = image.size
                    image.verify()
                if width <= 0 or height <= 0:
                    raise ValueError("invalid image dimensions")
                return AttachmentFacts(
                    attachment_id=attachment.id,
                    display_name=attachment.display_name,
                    kind="image",
                    readable=True,
                    size_bytes=size_bytes,
                    width=width,
                    height=height,
                )
            duration = max(0.0, self._audio_duration_probe(path))
            return AttachmentFacts(
                attachment_id=attachment.id,
                display_name=attachment.display_name,
                kind="audio",
                readable=True,
                size_bytes=size_bytes,
                duration_seconds=duration,
                has_audio=True,
            )
        except (OSError, RuntimeError, ValueError) as exc:
            return self._error(
                attachment,
                kind=kind,
                code="attachment.probe-failed",
                message=f"无法读取媒体信息：{exc}",
                size_bytes=size_bytes,
            )

    def _is_allowed(self, path: Path) -> bool:
        return any(path == root or path.is_relative_to(root) for root in self._allowed_roots)

    @staticmethod
    def _infer_kind(
        attachment: IntakeAttachmentRef,
        path: Path,
    ) -> Literal["video", "audio", "image", "unsupported"]:
        suffix = path.suffix.lower()
        if suffix in _VIDEO_SUFFIXES and attachment.kind in ("video", "unknown"):
            return "video"
        if suffix in _AUDIO_SUFFIXES and attachment.kind in ("audio", "unknown"):
            return "audio"
        if suffix in _IMAGE_SUFFIXES and attachment.kind in ("image", "unknown"):
            return "image"
        return "unsupported"

    @staticmethod
    def _error(
        attachment: IntakeAttachmentRef,
        *,
        kind: Literal["video", "audio", "image", "unsupported"],
        code: str,
        message: str,
        size_bytes: int = 0,
    ) -> AttachmentFacts:
        return AttachmentFacts(
            attachment_id=attachment.id,
            display_name=attachment.display_name,
            kind=kind,
            readable=False,
            size_bytes=size_bytes,
            error_code=code,
            error_message=message,
        )


@dataclass(frozen=True)
class TranslationLaunchPlan:
    id: str
    idempotency_key: str
    project_id: str
    project_type: CreationProjectType
    route_id: str
    source: IntakeAttachmentRef
    source_kind: Literal["video", "audio"]
    target_language: str | None
    language_hints: list[str]
    actions: tuple[TranslationLaunchActionId, ...] = ()


class TranslationLaunchPort(Protocol):
    def ensure_project(self, project_id: str) -> None: ...

    def import_source(
        self,
        *,
        project_id: str,
        attachment: IntakeAttachmentRef,
        source_kind: Literal["video", "audio"],
    ) -> None: ...

    def set_target_language(self, project_id: str, target_language: str) -> None: ...

class SubtitleTranslationLaunchPort:
    """Static bridge into the existing SubtitleHandler state machine."""

    def __init__(self, subtitle: SubtitleHandler) -> None:
        self._subtitle = subtitle

    def ensure_project(self, project_id: str) -> None:
        self._subtitle.get_or_create(project_id)

    def import_source(
        self,
        *,
        project_id: str,
        attachment: IntakeAttachmentRef,
        source_kind: Literal["video", "audio"],
    ) -> None:
        snapshot = self._subtitle.snapshot_dict(project_id)
        existing_path = Path(str(snapshot.get("source_path") or "")) if snapshot else None
        if (
            snapshot is not None
            and snapshot.get("source_filename") == attachment.display_name
            and snapshot.get("source_kind") == source_kind
            and snapshot.get("status") not in ("uploading", "error")
            and existing_path is not None
            and existing_path.is_file()
            and existing_path.stat().st_size == Path(attachment.local_path).stat().st_size
        ):
            # Names and byte counts are not media identity. Hash streams outside
            # the handler lock so a retry cannot silently reuse different media.
            with existing_path.open("rb") as existing, Path(attachment.local_path).open("rb") as staged:
                if hashlib.file_digest(existing, "sha256").digest() == hashlib.file_digest(staged, "sha256").digest():
                    return
        self._subtitle.import_source_path(
            project_id=project_id,
            source_path=Path(attachment.local_path),
            filename_hint=attachment.display_name,
            source_kind=source_kind,
        )

    def set_target_language(self, project_id: str, target_language: str) -> None:
        self._subtitle.set_primary_language(project_id, target_language)

class TranslationCreationAdapter:
    project_type: CreationProjectType = "translation"
    route_id = TRANSLATION_MEDIA_ROUTE

    def __init__(self, inspector: AttachmentInspector) -> None:
        self._inspector = inspector

    def inspect_attachments(
        self,
        attachments: list[IntakeAttachmentRef],
    ) -> list[AttachmentFacts]:
        return [self._inspector.inspect(item) for item in attachments]

    def evaluate_readiness(
        self,
        facts: list[AttachmentFacts],
        *,
        model_work_available: bool,
    ) -> ReadinessReport:
        if not facts:
            return ReadinessReport(
                level="collecting",
                blockers=[ReadinessIssue(
                    code="translation.source-required",
                    field="attachments",
                    message="请添加一段需要识别或翻译的音频或视频",
                )],
            )
        if len(facts) != 1:
            return ReadinessReport(
                level="blocked",
                blockers=[ReadinessIssue(
                    code="translation.single-source-required",
                    field="attachments",
                    message="一次翻译工程先选择一段主素材",
                )],
            )
        source = facts[0]
        blockers: list[ReadinessIssue] = []
        if not source.readable:
            blockers.append(ReadinessIssue(
                code=source.error_code or "attachment.unreadable",
                field="attachments",
                message=source.error_message or "素材无法读取",
            ))
        elif source.kind == "video" and source.has_audio is False:
            blockers.append(ReadinessIssue(
                code="translation.video-has-no-audio",
                field="attachments",
                message="视频没有可识别的音轨",
            ))
        elif source.kind == "unsupported":
            blockers.append(ReadinessIssue(
                code="attachment.unsupported-media",
                field="attachments",
                message="翻译助手需要音频或视频素材",
            ))

        can_materialize = source.readable and source.kind in ("video", "audio")
        can_local_prep = can_materialize and not blockers
        warnings: list[ReadinessIssue] = []
        if can_local_prep and not model_work_available:
            warnings.append(ReadinessIssue(
                code="translation.asr-unavailable",
                message="工程可以先建立；开始字幕识别前需要登录或完成模型配置",
            ))
        can_model_work = can_local_prep and model_work_available
        return ReadinessReport(
            level="ready" if can_local_prep else "blocked",
            can_materialize_workspace=can_materialize,
            can_start_local_prep=can_local_prep,
            can_start_model_work=can_model_work,
            blockers=blockers,
            warnings=warnings,
        )

    def build_launch_plan(
        self,
        *,
        session_id: str,
        idempotency_key: str,
        brief: CreationBrief,
        attachments: list[IntakeAttachmentRef],
        facts: list[AttachmentFacts],
        readiness: ReadinessReport,
        language_hints: list[str] | None = None,
    ) -> TranslationLaunchPlan:
        if readiness.level != "ready" or not readiness.can_start_local_prep:
            raise ValueError("translation creation session is not ready")
        if len(attachments) != 1 or len(facts) != 1:
            raise ValueError("translation launch requires exactly one source")
        source_kind = facts[0].kind
        if source_kind not in ("video", "audio"):
            raise ValueError("translation source must be audio or video")
        stable_digest = hashlib.sha256(
            f"{session_id}:{idempotency_key}".encode("utf-8")
        ).hexdigest()[:16]
        return TranslationLaunchPlan(
            id=f"tlp_{stable_digest}",
            idempotency_key=idempotency_key,
            project_id=f"project-creation-{stable_digest}",
            project_type="translation",
            route_id=self.route_id,
            source=attachments[0],
            source_kind=source_kind,
            target_language=brief.target_language,
            language_hints=list(dict.fromkeys(language_hints or [])),
            actions=(
                "project.ensure",
                "subtitle.source.import",
                *(("subtitle.target-language.apply",) if brief.target_language else ()),
            ),
        )

    def execute_launch(
        self,
        plan: TranslationLaunchPlan,
        *,
        port: TranslationLaunchPort,
        completed_steps: list[str] | None = None,
        on_step_completed: Callable[[str], None] | None = None,
    ) -> LaunchReceipt:
        completed = list(dict.fromkeys(completed_steps or []))
        try:
            for action in plan.actions:
                if action in completed:
                    continue
                if action == "project.ensure":
                    port.ensure_project(plan.project_id)
                elif action == "subtitle.source.import":
                    port.import_source(
                        project_id=plan.project_id,
                        attachment=plan.source,
                        source_kind=plan.source_kind,
                    )
                elif action == "subtitle.target-language.apply":
                    if plan.target_language:
                        port.set_target_language(plan.project_id, plan.target_language)
                completed.append(action)
                if on_step_completed is not None:
                    on_step_completed(action)
        except Exception as exc:  # noqa: BLE001 — return a typed recoverable receipt
            return LaunchReceipt(
                id=f"lr_{uuid.uuid4().hex[:24]}",
                status="partial" if completed else "failed",
                project_id=plan.project_id,
                project_type=plan.project_type,
                route_id=plan.route_id,
                completed_steps=completed,
                created_at=time.time(),
                opened_surface="subtitle-studio" if completed else None,
                error_code=f"translation.launch-failed:{type(exc).__name__}",
            )
        return LaunchReceipt(
            id=f"lr_{uuid.uuid4().hex[:24]}",
            status="succeeded",
            project_id=plan.project_id,
            project_type=plan.project_type,
            route_id=plan.route_id,
            completed_steps=completed,
            created_at=time.time(),
            opened_surface="subtitle-studio",
        )


__all__ = [
    "AttachmentFacts",
    "AttachmentInspector",
    "LocalAttachmentInspector",
    "SubtitleTranslationLaunchPort",
    "TRANSLATION_MEDIA_ROUTE",
    "TranslationCreationAdapter",
    "TranslationLaunchPlan",
    "TranslationLaunchPort",
    "VideoMetadataProbe",
]
