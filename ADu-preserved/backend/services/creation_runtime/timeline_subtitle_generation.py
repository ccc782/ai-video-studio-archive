"""Content-bound subtitle reuse and clip checkpoints around the billed executor.

The ProductionRun remains the only result ledger. Media is opened only after
the route's authorizer accepts it, and network work never holds its lock.
"""
from __future__ import annotations

import hashlib
import json
import logging
import os
import shutil
import stat
import subprocess
import threading
import time
import uuid
import weakref
from collections.abc import Callable, Iterator, Sequence
from contextlib import ExitStack, contextmanager, nullcontext
from dataclasses import asdict, dataclass, replace
from pathlib import Path
from typing import BinaryIO, Protocol, cast

import user_token
from services.creation_runtime.timeline_subtitle_projector import TimelineSubtitleProductionProjector
from services.creation_runtime.subtitle_input_workspace import recover_subtitle_workspaces, subtitle_workspace
from services.llm_service.llm_service import LLMService
from services.voiceover_asr_service.media_clock import MOVIE_AUDIO_FILTER, has_motion_picture, is_standalone_audio_path
from services.voiceover_asr_service.voiceover_asr_service import VoiceoverAsrResult, VoiceoverAsrService
from state.production_run_state import ProjectTypeStr
from timeline_ai.subtitle_engine import (
    GeneratedSubtitles, SubtitleEntry, SubtitleTranslationCache,
    TRANSLATION_POLICY_REVISION, subtitle_translation_model,
)
from timeline_ai.subtitle_transcript import restore_transcript, transcript_payload

_logger = logging.getLogger(__name__)
_MEDIA_COPY_LIMIT = 2 * 1024**3
_READ_FLAGS = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
_MAX_RESULT_BYTES = 8 * 1024**2
_UNSCOPED_PROCESS = uuid.uuid4().hex
_unknown_services: weakref.WeakKeyDictionary[object, str] = weakref.WeakKeyDictionary()
_identity_lock = threading.Lock()


class BilledGenerator(Protocol):
    def __call__(
        self, clips: list[tuple[str, Path, str | None]], target_languages: list[str],
        asr: VoiceoverAsrService, llm: LLMService | None, provider: str,
        billing_ref_prefix: str | None = None,
        expected_account_token: str | None = None,
        assert_current: Callable[[], None] | None = None,
        cached_transcripts: dict[str, VoiceoverAsrResult] | None = None,
        on_transcribed: Callable[[str, VoiceoverAsrResult], None] | None = None,
        translation_caches: dict[str, SubtitleTranslationCache] | None = None,
    ) -> tuple[list[GeneratedSubtitles], list[str]]: ...


class SubtitleGenerationError(ValueError):
    def __init__(self, message: str, *, status: int = 409, code: str = "subtitle_input_changed", run_id: str = ""):
        super().__init__(message)
        self.status = status
        self.code = code
        self.run_id = run_id


# What the person reads for each refusal of projector.start (T4 11-16: one shared sentence blamed a backend restart on
# changed material).
_CONFLICT_MESSAGES = {
    "subtitle_cancelled": "字幕任务已取消，未继续识别。",
    "subtitle_interrupted_by_restart": "本地 AI 服务刚重启，上一次字幕生成被中断了；请再点一次「生成」继续。",
    "input_fingerprint_mismatch": "素材或参数已改变，请重新确认生成字幕。",
    "already_running": "这个工程的字幕正在生成，请等它完成后再试。",
    "another_timeline_subtitle_run_is_active": "这个工程的字幕正在生成，请等它完成后再试。",
}


@dataclass(frozen=True)
class SubtitleGenerationResult:
    clips: list[dict[str, object]]
    errors: list[str]
    run_id: str
    replayed: bool = False


def _digest(value: object) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                     separators=(",", ":")).encode()).hexdigest()


def _service_identity(service: object) -> object:
    method = getattr(service, "cache_identity", None)
    if callable(method):
        # Snapshot the declaration before paid work; only its digest is saved
        # in the ledger. Built-ins return implementation/model revisions and
        # endpoint digests, never credentials.
        return json.loads(json.dumps(method(), sort_keys=True))
    with _identity_lock:
        # Unknown implementations may be reused by the same live instance, but
        # never inherit another instance's or process's cached result.
        try:
            return {"opaque_instance": _unknown_services.setdefault(service, uuid.uuid4().hex)}
        except TypeError:
            return {"opaque_instance": uuid.uuid4().hex}


def _policy(provider: str, asr: object, llm: LLMService) -> dict[str, object]:
    return {"pipeline": "adudir.timeline-subtitles/4", "provider": provider,
            "asr": _service_identity(asr), "translation": _service_identity(llm),
            "translation_model": subtitle_translation_model(llm),
            "translation_policy": TRANSLATION_POLICY_REVISION}


def _translation_policy(llm: LLMService) -> dict[str, object]:
    return {"pipeline": TRANSLATION_POLICY_REVISION, "translation": _service_identity(llm),
            "model": subtitle_translation_model(llm)}


def _asr_policy(provider: str, asr: object) -> dict[str, object]:
    return {"pipeline": "adudir.timeline-original-asr/1", "provider": provider,
            "asr": _service_identity(asr)}


def _scope(token: str | None, provider: str, asr_policy: dict[str, object]) -> str:
    # MotionGit 识别按 Key 计费，识别身份里有该账户的不可逆指纹（取自本次快照，与 policy 同源）：
    # 有它就用它作范围，登录与否都一样。阿杜的登录凭据会刷新，用它作范围时，重启后凭据一变，
    # 同一段口播就会再识别一次、再扣一次 MotionGit 积分（69 用测试 Key 实测 11-16）。换 Key 一定换范围。
    asr = asr_policy.get("asr")
    account = cast(dict[str, object], asr).get("account_sha256") if isinstance(asr, dict) else None
    if provider == "motiongit" and isinstance(account, str) and account:
        return _digest({"motiongit_account": account})
    if token:
        return _digest({"credential": token})
    return _digest({"credential": _UNSCOPED_PROCESS})


def _request_service(service: object, account_token: str | None) -> object:
    factory = getattr(service, "for_request", None)
    return factory(account_token) if callable(factory) else service


_SourceSignature = tuple[int, int, int, int, int]


def _signature(info: os.stat_result) -> _SourceSignature:
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def _path_signature(path: Path) -> _SourceSignature:
    # Compare fstat with fstat: on Windows (Python >= 3.12) os.stat by name
    # reports st_ctime as the birth time, os.fstat as the last metadata change.
    fd = os.open(path, _READ_FLAGS)
    try:
        return _signature(os.fstat(fd))
    finally:
        os.close(fd)


@dataclass(frozen=True)
class SubtitleMedia:
    clip_id: str
    path: Path
    canonical: Path
    language: str | None
    sha256: str
    size: int
    authorize: Callable[[str], Path | None]
    checkpoint: Callable[[], None] | None = None
    source_signature: _SourceSignature | None = None

    @contextmanager
    def _open_source(self) -> Iterator[tuple[BinaryIO, _SourceSignature]]:
        if self.checkpoint is not None:
            self.checkpoint()
        approved = self.authorize(str(self.path))
        if approved is None:
            raise SubtitleGenerationError("素材访问权限已改变，请重新选择素材。")
        canonical = approved.resolve(strict=True)
        if canonical != self.canonical:
            raise SubtitleGenerationError("素材路径已改变，请重新确认字幕生成。")
        fd = os.open(canonical, _READ_FLAGS)
        with os.fdopen(fd, "rb") as source:
            info = os.fstat(source.fileno())
            if not stat.S_ISREG(info.st_mode):
                raise SubtitleGenerationError("字幕素材必须是普通文件。", status=400)
            before = _signature(info)
            if self.size > _MEDIA_COPY_LIMIT and before != self.source_signature:
                raise SubtitleGenerationError("素材内容已改变，请重新确认字幕生成。")
            yield source, before
            after = _signature(os.fstat(source.fileno()))
            current = self.authorize(str(self.path))
            if (current is None or current.resolve(strict=True) != canonical
                    or before != after or after != _path_signature(canonical)):
                raise SubtitleGenerationError("素材在读取期间发生变化，请重新确认字幕生成。")

    def _read(self, destination: BinaryIO | None = None) -> tuple[str, _SourceSignature]:
        with self._open_source() as (source, signature):
            size = signature[2]
            if destination is not None and size > _MEDIA_COPY_LIMIT:
                raise SubtitleGenerationError("素材大小已改变，请重新确认字幕生成。")
            digest = hashlib.sha256()
            count = 0
            while block := source.read(1024 * 1024):
                if self.checkpoint is not None:
                    self.checkpoint()
                count += len(block)
                if count > size:
                    raise SubtitleGenerationError("字幕素材在读取期间变大，请重新确认。")
                digest.update(block)
                if destination is not None:
                    destination.write(block)
            if count != size:
                raise SubtitleGenerationError("素材在读取期间发生变化，请重新确认字幕生成。")
        return digest.hexdigest(), signature

    def assert_current(self) -> None:
        try:
            if self.size > _MEDIA_COPY_LIMIT:
                # The initial SHA-256 still keys reuse. Check the same file revision
                # here without reading gigabytes again after every paid step.
                with self._open_source():
                    return
            digest, signature = self._read()
        except OSError as exc:
            raise SubtitleGenerationError("素材已移走或无法读取，旧字幕结果未写入当前时间线。") from exc
        if (digest, signature[2]) != (self.sha256, self.size):
            raise SubtitleGenerationError("素材内容已改变，旧字幕结果未写入当前时间线。")

    def _extract_audio(self, frozen: Path) -> None:
        ffmpeg = os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg")
        if not ffmpeg:
            raise SubtitleGenerationError("找不到 ffmpeg，无法提取大文件的口播音轨。")
        # fd: is seekable for a regular file, so MP4 metadata may sit at the
        # end. The child reads the already checked handle, never reopens a path.
        # Anchor audio to the container clock and fill gaps before encoding;
        # otherwise a delayed audio stream starts at zero in the ASR response.
        with self._open_source() as (source, _):
            has_picture = has_motion_picture(ffmpeg, source)
            if self.checkpoint is not None:
                self.checkpoint()
            deadline = time.monotonic() + 900
            with subprocess.Popen([
                ffmpeg, "-nostdin", "-loglevel", "error", "-n", "-copyts", *([] if has_picture else ["-start_at_zero"]),
                "-protocol_whitelist", "fd", "-fd", "0", "-i", "fd:", "-vn", "-sn", "-dn",
                *(["-map", "0:a:0"] if has_picture else []),
                "-ac", "1", "-af", MOVIE_AUDIO_FILTER, "-c:a", "aac", "-b:a", "64k",
                "-fs", str(_MEDIA_COPY_LIMIT), str(frozen),
            ], stdin=source, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) as process:
                try:
                    while True:
                        remaining = deadline - time.monotonic()
                        if remaining <= 0:
                            raise SubtitleGenerationError("提取口播音轨超时，请先分段再识别。")
                        try:
                            returncode = process.wait(timeout=min(0.2, remaining))
                            break
                        except subprocess.TimeoutExpired:
                            if self.checkpoint is not None:
                                self.checkpoint()
                finally:
                    if process.poll() is None:
                        process.kill()
                        process.wait()
            if self.checkpoint is not None:
                self.checkpoint()
        if returncode != 0 or not frozen.is_file() or frozen.stat().st_size == 0:
            raise SubtitleGenerationError("抽取口播音轨失败，请确认素材包含可读取的声音。")
        if frozen.stat().st_size >= _MEDIA_COPY_LIMIT:
            raise SubtitleGenerationError("口播音轨过大，请先分段再识别。")

    @contextmanager
    def frozen(self) -> Iterator[Path]:
        # The workspace owns its audio derivative or independent file copy.
        # Mutable project media is never hard-linked into the workspace.
        large = self.size > _MEDIA_COPY_LIMIT
        with subtitle_workspace(".m4a" if large else self.path.suffix.lower()) as frozen:
            if large:
                self._extract_audio(frozen)
            else:
                with frozen.open("xb") as destination:
                    digest, signature = self._read(destination)
                    destination.flush()
                    os.fsync(destination.fileno())
                if (digest, signature[2]) != (self.sha256, self.size):
                    raise SubtitleGenerationError("素材内容已改变，请重新确认字幕生成。")
            yield frozen

    @classmethod
    def inspect(
        cls, clip: tuple[str, str, str | None], authorize: Callable[[str], Path | None],
        checkpoint: Callable[[], None] | None = None,
    ) -> SubtitleMedia:
        clip_id, raw_path, language = clip
        approved = authorize(raw_path)
        if approved is None:
            raise SubtitleGenerationError(f"{clip_id}: invalid media_path {raw_path}", status=400)
        source = cls(clip_id, approved, approved.resolve(strict=True), language, "", 0, authorize, checkpoint)
        digest, signature = source._read()
        return replace(source, sha256=digest, size=signature[2], source_signature=signature)

    def identity(self, *, movie_clock: bool) -> dict[str, object]:
        identity: dict[str, object] = {"sha256": self.sha256, "size": self.size,
                                      "suffix": self.path.suffix.lower(), "language": self.language}
        # Invalidate results from the old movie audio preparation without discarding audio-only receipts.
        if (movie_clock or self.size > _MEDIA_COPY_LIMIT) and not is_standalone_audio_path(self.path):
            identity["audio_clock"] = "movie/1"
        return identity


def _validated_result(raw: object, clip_id: str) -> dict[str, object]:
    if not isinstance(raw, dict):
        raise ValueError("字幕结果格式不完整")
    payload = cast(dict[str, object], raw)
    if not isinstance(payload.get("detected_lang"), str):
        raise ValueError("字幕结果格式不完整")
    by_lang = payload.get("by_lang")
    if not isinstance(by_lang, dict) or not by_lang:
        raise ValueError("字幕结果缺少语种")
    for lang, entries in cast(dict[object, object], by_lang).items():
        if not isinstance(lang, str) or not isinstance(entries, list):
            raise ValueError("字幕结果格式不完整")
        for entry in cast(list[object], entries):
            if not isinstance(entry, dict):
                raise ValueError("字幕条目格式不完整")
            item = cast(dict[str, object], entry)
            start, end, text = item.get("start_ms"), item.get("end_ms"), item.get("text")
            if (type(start) is not int or type(end) is not int or start < 0
                    or end < start or not isinstance(text, str)):
                raise ValueError("字幕时间或文本格式不完整")
            for word in cast(list[object], item.get("words") or []):
                timed = cast(dict[str, object], word) if isinstance(word, dict) else {}
                ws, we = timed.get("start_ms"), timed.get("end_ms")
                if type(ws) is not int or type(we) is not int or ws < 0 or we < ws or not isinstance(timed.get("text"), str):
                    raise ValueError("字幕逐词时间格式不完整")
    result: dict[str, object] = {"clip_id": clip_id, "detected_lang": payload["detected_lang"],
                                 "by_lang": cast(dict[str, object], by_lang)}
    if len(json.dumps(result, ensure_ascii=False).encode()) > _MAX_RESULT_BYTES:
        raise ValueError("字幕结果过大")
    return result


class _TranslationReceipts:
    """Per-language projections of the existing ProductionRun, never a second task store."""
    def __init__(self, *, projector: TimelineSubtitleProductionProjector, run_id: str, attempt: int,
                 project_id: str, identity: dict[str, object], policy: dict[str, object],
                 llm: LLMService, check: Callable[[], None]) -> None:
        self.projector, self.run_id, self.attempt = projector, run_id, attempt
        self.project_id, self.identity, self.policy = project_id, identity, policy
        self.llm, self.check = llm, check

    def _key(self, source_lang: str, entries: list[SubtitleEntry], target_lang: str) -> tuple[str, str]:
        source = _digest({"language": source_lang, "entries": [asdict(entry) for entry in entries]})
        return _digest({**self.identity, "source": source, "target_language": target_lang, "policy": self.policy}), source

    def cached(self, source_lang: str, entries: list[SubtitleEntry], target_lang: str) -> list[str] | None:
        self.check()
        key, source = self._key(source_lang, entries, target_lang)
        cached = self.projector.cached_clip(self.project_id, key, stage="translation")
        if cached is None:
            return None
        texts = cached.get("texts")
        if (cached.get("language") != target_lang or cached.get("source_sha256") != source
                or not isinstance(texts, list) or len(cast(list[object], texts)) != len(entries)
                or any(not isinstance(text, str) or not text.strip() for text in cast(list[object], texts))):
            raise SubtitleGenerationError("已有翻译记录无法核对，请检查字幕任务后重试。")
        return list(cast(list[str], texts))

    def begin(self, source_lang: str, entries: list[SubtitleEntry], target_lang: str) -> None:
        self.check()
        key, _source = self._key(source_lang, entries, target_lang)
        self.projector.begin_clip(self.run_id, self.attempt, key, stage="translation")

    def finish(self, source_lang: str, entries: list[SubtitleEntry], target_lang: str, texts: list[str] | None) -> None:
        # The bound service belongs to the initiating account. A stop or account
        # switch must not discard a returned paid result or apply it to a new edit.
        if _translation_policy(self.llm) != self.policy:
            raise SubtitleGenerationError("翻译配置已改变，返回内容未登记为可复用翻译。")
        key, source = self._key(source_lang, entries, target_lang)
        result: dict[str, object] | None = None
        if texts is not None:
            if len(texts) != len(entries) or any(not text.strip() for text in texts):
                raise ValueError("翻译结果不满足逐条对应要求")
            result = {"language": target_lang, "source_sha256": source, "texts": texts}
            if len(json.dumps(result, ensure_ascii=False).encode()) > _MAX_RESULT_BYTES:
                raise ValueError("翻译结果过大")
        self.projector.finish_clip(self.run_id, self.attempt, key, result, stage="translation", allow_cancelled=True)


class _CheckCancel:
    """把「还要不要继续」接成 MotionGit 识别的取消检查：check() 抛错（取消 / 账号或配置改变）即视为取消。"""

    def __init__(self, check: Callable[[], None]) -> None:
        self._check = check

    def is_set(self) -> bool:
        try:
            self._check()
        except Exception:
            return True
        return False


def _motiongit_batch(projector: TimelineSubtitleProductionProjector, project_id: str, inputs: list["SubtitleMedia"], *,
                     scope: str, project_type: str, policy: dict[str, object], asr_policy: dict[str, object],
                     target_languages: Sequence[str], asr: object, idempotency_key: str,
                     check: Callable[[], None], context: str | None = None) -> dict[str, VoiceoverAsrResult]:
    pending: list[SubtitleMedia] = []
    for media in inputs:
        identity = media.identity(movie_clock=True)
        key = _digest({"scope": scope, "project_type": project_type, "policy": policy,
                       "media": identity, "target_languages": list(target_languages)})
        raw_key = _digest({"scope": scope, "project_type": project_type, "policy": asr_policy, "media": identity})
        if projector.cached_clip(project_id, key) is None and projector.cached_clip(project_id, raw_key, stage="asr") is None:
            pending.append(media)
    transcribe_batch = getattr(asr, "transcribe_batch", None)
    if len(pending) < len(inputs):
        # W0033：日志里要看得出「没调用」——已有识别结果的片段直接复用，不上传、不扣费
        _logger.info("MotionGit 识别：%d 段已有识别结果直接复用，%d 段需要识别", len(inputs) - len(pending), len(pending))
    if not pending or not callable(transcribe_batch):
        return {}
    check()
    language = next((m.language for m in pending if m.language), None)
    with ExitStack() as stack:
        frozen = [stack.enter_context(media.frozen()) for media in pending]
        check()
        results = cast(list[VoiceoverAsrResult], transcribe_batch(
            [Path(f) for f in frozen], language_hint=language, idempotency_key=idempotency_key, cancel=_CheckCancel(check),
            context=context))
    check()
    return {media.clip_id: result for media, result in zip(pending, results)}


def generate_timeline_subtitles(
    *, projector: TimelineSubtitleProductionProjector, billed_generate: BilledGenerator,
    project_id: str, project_type: ProjectTypeStr, source_action_id: str, base_revision: str,
    provider: str, asr: VoiceoverAsrService, llm: LLMService,
    clips: Sequence[tuple[str, str, str | None]], target_languages: list[str],
    authorize: Callable[[str], Path | None],
    execution_id: str | None = None,
    asr_context: str | None = None,
) -> SubtitleGenerationResult:
    with projector.generation_claim(project_id):
        return _generate_timeline_subtitles_owned(
            projector=projector, billed_generate=billed_generate, project_id=project_id, project_type=project_type,
            source_action_id=source_action_id, base_revision=base_revision, provider=provider, asr=asr, llm=llm,
            clips=clips, target_languages=target_languages, authorize=authorize, execution_id=execution_id, asr_context=asr_context,
        )


def _generate_timeline_subtitles_owned(
    *, projector: TimelineSubtitleProductionProjector, billed_generate: BilledGenerator,
    project_id: str, project_type: ProjectTypeStr, source_action_id: str, base_revision: str,
    provider: str, asr: VoiceoverAsrService, llm: LLMService,
    clips: Sequence[tuple[str, str, str | None]], target_languages: list[str],
    authorize: Callable[[str], Path | None],
    execution_id: str | None = None,
    asr_context: str | None = None,
) -> SubtitleGenerationResult:
    recover_subtitle_workspaces()
    if len({clip[0] for clip in clips}) != len(clips):
        raise SubtitleGenerationError("字幕片段 ID 重复，请重新读取时间线。", status=400)
    token = user_token.get()
    execution_id = execution_id or f"legacy:{source_action_id}"
    policy = _policy(provider, asr, llm)
    asr_policy = _asr_policy(provider, asr)

    def preflight() -> None:
        if user_token.get() != token:
            raise SubtitleGenerationError("账号已改变，未继续识别。", code="subtitle_session_changed")
        try:
            projector.assert_not_cancelled(project_id, source_action_id, execution_id)
        except ValueError as exc:
            raise SubtitleGenerationError(str(exc), code="subtitle_cancelled") from exc

    preflight()
    scope = _scope(token, provider, asr_policy)
    inputs: list[SubtitleMedia] = []
    errors: list[str] = []
    for clip in clips:
        try:
            inputs.append(SubtitleMedia.inspect(clip, authorize, preflight))
        except SubtitleGenerationError as exc:
            if exc.code in ("subtitle_cancelled", "subtitle_session_changed"):
                raise
            errors.append(f"{clip[0]}: {exc}")
        except (OSError, ValueError, RuntimeError) as exc:
            errors.append(f"{clip[0]}: {exc}")
    if not inputs:
        raise SubtitleGenerationError(f"字幕生成全部失败：{errors[0]}", status=400)
    movie_clock = provider == "motiongit"
    identity: dict[str, object] = {"scope": scope, "policy": policy,
                "media": [{"clip_id": media.clip_id, **media.identity(movie_clock=movie_clock)} for media in inputs]}
    started = projector.start(
        project_id, project_type=project_type, source_action_id=source_action_id,
        base_revision=base_revision, provider=provider, clips=clips,
        target_languages=target_languages, execution_identity=identity,
        execution_id=execution_id,
    )
    if started.conflict_reason or started.already_running:
        code = started.conflict_reason or "already_running"
        raise SubtitleGenerationError(_CONFLICT_MESSAGES.get(code, _CONFLICT_MESSAGES["input_fingerprint_mismatch"]),
                                      code=code, run_id=started.run_id)

    def check(*, generating: bool = True) -> None:
        preflight()
        if user_token.get() != token or _policy(provider, asr, llm) != policy:
            raise SubtitleGenerationError("账号或识别配置已改变，字幕结果未写入当前时间线。")
        if generating:
            projector.assert_generating(started.run_id, started.attempt)

    try:
        if started.replayed:
            stored = projector.result(started.run_id)
            if stored is None:
                raise SubtitleGenerationError("字幕任务结果不可恢复，请重新发起。")
            for media in inputs:
                media.assert_current()
            check(generating=False)
            return SubtitleGenerationResult(stored[0], stored[1], started.run_id, True)

        output: list[dict[str, object]] = []
        bound_asr, bound_llm = asr, llm
        services_bound = False
        # C10 §6.2：MotionGit 识别按任务向上取整到分钟、至少 5 积分，同一次操作没缓存的片段合成一个任务识别，
        # 结果按片段切回后当作现成转写交给逐片段流程（不再逐段调用识别）。
        batch: dict[str, VoiceoverAsrResult] = {}
        if provider == "motiongit":
            batch = _motiongit_batch(projector, project_id, inputs, scope=scope, project_type=project_type,
                                     policy=policy, asr_policy=asr_policy, target_languages=target_languages,
                                     asr=_request_service(asr, token), idempotency_key=f"asr:timeline:{project_id}:{source_action_id}",
                                     check=check, context=asr_context)
        for media in inputs:
            check()
            media.assert_current()
            media_identity = media.identity(movie_clock=movie_clock)
            key = _digest({"scope": scope, "project_type": project_type,
                           "policy": policy, "media": media_identity,
                           "target_languages": target_languages})
            cached = projector.cached_clip(project_id, key)
            if cached is not None:
                output.append(_validated_result(cached, media.clip_id))
                continue
            raw_key = _digest({"scope": scope, "project_type": project_type,
                               "policy": asr_policy, "media": media_identity})
            raw_payload = projector.cached_clip(project_id, raw_key, stage="asr")
            transcript = restore_transcript(raw_payload) if raw_payload is not None else None
            if transcript is None and media.clip_id in batch:
                transcript = batch[media.clip_id]
                projector.begin_clip(started.run_id, started.attempt, raw_key, stage="asr")
                projector.finish_clip(started.run_id, started.attempt, raw_key, transcript_payload(transcript),
                                      stage="asr", allow_cancelled=True)
            if not services_bound:
                check()
                bound_asr = cast(VoiceoverAsrService, _request_service(asr, token))
                bound_llm = cast(LLMService, _request_service(llm, token))
                if _policy(provider, bound_asr, bound_llm) != policy:
                    raise SubtitleGenerationError("识别配置在准备期间改变，请重新发起。")
                check()
                services_bound = True
            # Cached original words need no temporary media copy or paid ASR.
            # Current permissions and content are still checked on both sides.
            with (media.frozen() if transcript is None else nullcontext(media.path)) as frozen:
                check()
                projector.begin_clip(started.run_id, started.attempt, key)
                if transcript is None:
                    projector.begin_clip(started.run_id, started.attempt, raw_key, stage="asr")
                raw_saved = transcript is not None

                def save_transcript(clip_id: str, result: VoiceoverAsrResult) -> None:
                    nonlocal raw_saved
                    if clip_id != media.clip_id or _asr_policy(provider, bound_asr) != asr_policy:
                        raise SubtitleGenerationError("识别配置已改变，原始转写未登记为可复用结果。")
                    projector.finish_clip(started.run_id, started.attempt, raw_key,
                                          transcript_payload(result), stage="asr", allow_cancelled=True)
                    raw_saved = True

                generated, failures = billed_generate(
                    clips=[(media.clip_id, frozen, media.language)],
                    target_languages=target_languages, asr=bound_asr, llm=bound_llm, provider=provider,
                    billing_ref_prefix=f"timeline_asr:{project_id}:{started.run_id}:attempt-{started.attempt}",
                    expected_account_token=token,
                    assert_current=check,
                    cached_transcripts={media.clip_id: transcript} if transcript is not None else None,
                    on_transcribed=save_transcript,
                    translation_caches={media.clip_id: _TranslationReceipts(
                        projector=projector, run_id=started.run_id, attempt=started.attempt, project_id=project_id,
                        identity={"scope": scope, "project_type": project_type, "media": media_identity},
                        policy=_translation_policy(bound_llm), llm=bound_llm, check=check,
                    )},
                )
                if not raw_saved:
                    # The billed executor returned a known failure before ASR
                    # produced a valid result; its hold has been released.
                    if generated:
                        raise ValueError("字幕执行器缺少原始转写回执，未继续保存结果。")
                    projector.finish_clip(started.run_id, started.attempt, raw_key, None,
                                          stage="asr", allow_cancelled=True)
                if _policy(provider, asr, llm) != policy:
                    raise SubtitleGenerationError("识别配置已改变，旧结果未写入。")
                result = _validated_result(asdict(generated[0]), media.clip_id) if generated else None
                # The receipt describes the frozen bytes, so retain a completed
                # paid result even if the user changed the source meanwhile.
                cacheable = bool(generated and generated[0].cacheable)
                projector.finish_clip(started.run_id, started.attempt, key, result,
                                      reusable=cacheable, allow_cancelled=True)
                check()
                media.assert_current()
                errors.extend(failures)
                if generated and not cacheable:
                    errors.append(f"{media.clip_id}: 部分翻译未完成，原文已保留；该结果不会作为完整结果复用。")
                if result is not None:
                    output.append(result)
        check()
        for media in inputs:
            media.assert_current()
        if not output:
            # 总指挥 11-20：积分不足 / 预算到顶是用户能处理的情况（402，说怎么办），不是 500 服务故障
            from services.voiceover_asr_service.motiongit_asr_service import billing_refusal_text
            refused = next((said for said in map(billing_refusal_text, errors) if said), None)
            if refused is not None:
                raise SubtitleGenerationError(refused, status=402, code="insufficient_credits")
            raise SubtitleGenerationError(f"字幕生成全部失败：{errors[0] if errors else '没有识别结果'}",
                                          status=500, code="subtitle_generation_failed")
        check()
        subtitle_count = sum(len(entries) for clip in output
                             for entries in cast(dict[str, list[object]], clip["by_lang"]).values())
        projector.record_generated(started.run_id, clips=output, errors=errors,
                                   subtitle_count=subtitle_count, expected_attempt=started.attempt)
        return SubtitleGenerationResult(output, errors, started.run_id)
    except BaseException as exc:
        if not started.replayed:
            try:
                projector.record_failed(started.run_id, error=str(exc), expected_attempt=started.attempt)
            except ValueError:
                pass  # A newer attempt owns this run; never fail it from here.
        raise
