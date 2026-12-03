"""What is said in the footage, heard by MotionGit's recognition (用户 11-13：转写走 MotionGit 的节奏，正常扣积分).

The voice screen (`voice_activity`) has already picked what to hear: nothing of a clip without a voice, the whole of a
short clip, the padded voiced stretches of a long one. Each piece is cut out here as a small wav (the clip's FIRST
audio track: an iPhone's spatial-audio track will not decode) and all of them go to MotionGit as ONE task through the
backend's `MotionGitAsrService.transcribe_batch` (joined with half a second of silence, paid by the total minutes —
三亚's 45 voiced clips are about 6 minutes, 30 credits, where one task a clip would be 225 — and sliced back per
piece). No glossary hint (a hint made words up on short noisy clips: 「干杯」 eight times where nothing was said).
mg-asr's dialogue options (MotionGit 11-13) are asked for: language "auto" with zh / ru / en as the languages that may be
spoken (each sentence then says its own language — a Russian line inside a Chinese clip is ru) and speakers (S1, S2…,
stable across the whole batch since it is one joined track). Not verbatim: the September template subtitles this text
as it is, so kept fillers and stutters would show on screen (MotionGit can keep them, with their own word times).

A clip's speech: {"language", "source": "motiongit", "segments": [{start, end, text, no_speech, logprob, lang,
speaker, confidence, words: [[start, end, text], …]}]} in the clip's own seconds; `no_speech` 0 and `logprob` 0
(MotionGit gives no such scores; what it returns is speech); `lang` is MotionGit's per sentence (its letters when it
gives none); `speaker` S1… or None; `confidence` 0–1 (below ~0.3: worth a look) or None for languages it does not time.
Cached per clip and pieces, so the same footage is not heard (or paid for) twice.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Protocol

logger = logging.getLogger(__name__)

VERSION = "mg-asr/2"   # 11-15: per-sentence language, speakers
# no verbatim: the template subtitles this text as it is, and fillers / stutters (「嗯，这个这个」) would show on screen
DIALOGUE_OPTIONS = {"language": "auto", "languages": ["zh", "ru", "en"], "diarization": True}
MAX_SEGMENTS = 400


class _Batch(Protocol):
    def available(self) -> bool: ...
    def transcribe_batch(self, media_paths: list[Path], *, language_hint: str | None = None, idempotency_key: str,
                         cancel: Any = None, context: str | None = None, options: dict[str, Any] | None = None) -> list[Any]: ...


def motiongit() -> _Batch | None:
    """The backend's MotionGit recognition with the linked account's Key (read each time, never logged), or None when
    no account is linked here.

    总指挥 11-21（B261122-04：VLOG 模板「每次都不能完成素材分析，一直无法进入工程页面」）: an app whose Python is missing a
    package the recognition needs (that report: `idna`, under requests) cannot hear with MotionGit — said, and None: the
    footage is still looked at (heard locally, or left unheard), never the whole analysis failing on it."""
    from services.app_paths import app_data_root
    try:
        from services.voiceover_asr_service.motiongit_asr_service import (
            MotionGitAsrService, motiongit_base_url, read_motiongit_key_file,
        )
    except ImportError as exc:
        logger.warning("MotionGit recognition unavailable here (%s missing): the footage is analysed without it", exc.name or exc)
        return None
    service = MotionGitAsrService(lambda: read_motiongit_key_file(os.environ.get("ADUDIR_MOTIONGIT_KEY_FILE")),
                                  base_url=motiongit_base_url(os.environ.get("ADUDIR_MOTIONGIT_BASE_URL")),
                                  client_version=os.environ.get("ADUDIR_APP_VERSION", "footage-analysis"),
                                  orders_dir=app_data_root() / "motiongit-asr-orders")
    return service if service.available() else None


def lang(text: str) -> str:
    """A sentence's language by its letters (when MotionGit's own per-sentence language is missing)."""
    if re.search(r"[Ѐ-ӿ]", text):
        return "ru"
    if re.search(r"[가-힯]", text):
        return "ko"
    if re.search(r"[぀-ヿ]", text):
        return "ja"
    if re.search(r"[一-鿿]", text):
        return "zh"
    return "en" if re.search(r"[A-Za-z]", text) else ""


CHINESE = {"zh", "yue", "cmn", "wuu", "nan", "hak"}


def _said_lang(code: str) -> str:
    """MotionGit's BCP-47 code as the main language: Chinese of any variety (粤语 yue …) is zh — written in Chinese
    characters and subtitled as such — the rest as their main code (ru, en, ja …)."""
    main = code.split("-")[0].lower()
    return "zh" if main in CHINESE else main


def _key(path: Path, duration: float, pieces: list[list[float]]) -> str:
    st = path.stat()
    return hashlib.sha1(f"{path.resolve()}|{st.st_size}|{int(st.st_mtime)}|{duration}|{json.dumps(pieces)}|{VERSION}".encode()).hexdigest()[:16]


def _cut(path: Path, a: float, b: float, out: Path) -> bool:
    """[a, b] seconds of the clip's first audio track as 16 kHz mono wav (ffmpeg's own pick when that will not decode)."""
    for pick in (["-map", "0:a:0"], []):
        r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", f"{a:.3f}", "-to", f"{b:.3f}", "-i", str(path), *pick,
                            "-vn", "-ac", "1", "-ar", "16000", str(out)], capture_output=True)
        if r.returncode == 0 and out.exists() and out.stat().st_size > 44:
            return True
    return False


def simplified(text: str) -> str:
    """Chinese in simplified characters (the recognition sometimes writes traditional ones: 我們兩個人); other letters
    as they are."""
    import zhconv
    return zhconv.convert(text, "zh-cn") if re.search(r"[\u4e00-\u9fff]", text) else text


def speech_of(results: list[tuple[float, Any]]) -> dict:
    """One clip's speech from its pieces' results: (the piece's start in the clip, VoiceoverAsrResult), times moved
    into the clip's seconds, Chinese simplified."""
    segments = []
    for offset, r in results:
        for s in r.segments:
            words = [[round(offset + w.start_ms / 1000, 3), round(offset + w.end_ms / 1000, 3), simplified(w.text)] for w in s.words]
            said = getattr(s, "language", None)
            confidence = getattr(s, "confidence", None)
            segments.append({"start": round(offset + s.start_ms / 1000, 2), "end": round(offset + s.end_ms / 1000, 2),
                             "text": simplified(s.text.strip())[:500], "no_speech": 0.0, "logprob": 0.0,
                             "lang": _said_lang(said) if said else lang(s.text), "speaker": getattr(s, "speaker", None),
                             "confidence": round(confidence, 3) if isinstance(confidence, (int, float)) else None, "words": words})
    segments.sort(key=lambda x: x["start"])
    langs = [s["lang"] for s in segments if s["lang"]]
    return {"language": max(set(langs), key=langs.count) if langs else None, "source": "motiongit", "segments": segments[:MAX_SEGMENTS]}


def hear(items: list[tuple[str, Path, float, list[list[float]]]], cache: Path | None, service: _Batch | None) -> dict[str, dict] | None:
    """{clip id: speech} for (id, file, duration, pieces to hear) — the clips with no pieces get none. Already heard
    pieces come from the cache; the rest go to MotionGit in one batch. None when MotionGit cannot hear them (no
    account, or the call failed): the caller listens locally instead."""
    if service is None:
        return None
    out: dict[str, dict] = {}
    todo: list[tuple[str, Path, float, list[list[float]], str]] = []
    for cid, path, duration, pieces in items:
        if not pieces:
            continue
        k = _key(path, duration, pieces)
        kept = cache / f"heard-{k}.json" if cache else None
        if kept and kept.exists():
            sp = json.loads(kept.read_text())
            for seg in sp.get("segments", []):          # heard before Chinese was simplified here: simplified now
                seg["text"] = simplified(seg["text"])
                seg["words"] = [[a, b, simplified(t)] for a, b, t in seg.get("words", [])]
            out[cid] = sp
        else:
            todo.append((cid, path, duration, pieces, k))
    if not todo:
        return out
    if cache:
        cache.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="adudir-footage-heard-", dir=str(cache) if cache else None) as tmp:
        wavs: list[Path] = []
        where: list[tuple[int, float]] = []          # (index in todo, the piece's start in its clip)
        for i, (cid, path, duration, pieces, k) in enumerate(todo):
            for j, (a, b) in enumerate(pieces):
                wav = Path(tmp) / f"{i:04d}-{j:03d}.wav"
                if _cut(path, a, b, wav):
                    wavs.append(wav)
                    where.append((i, a))
        if not wavs:
            return out
        idem = "adudir-footage-" + hashlib.sha256("|".join(t[4] for t in todo).encode()).hexdigest()[:40]
        try:
            results = service.transcribe_batch(wavs, idempotency_key=idem, options=DIALOGUE_OPTIONS)
        except Exception as exc:  # noqa: BLE001 — a failed recognition is reported and the clips are heard locally
            logger.warning("MotionGit could not hear the footage (%s): heard locally instead", exc)
            return None
    per: dict[int, list[tuple[float, Any]]] = {}
    for (i, a), r in zip(where, results):
        per.setdefault(i, []).append((a, r))
    for i, (cid, path, duration, pieces, k) in enumerate(todo):
        sp = speech_of(per.get(i, []))
        out[cid] = sp
        if cache:
            cache.mkdir(parents=True, exist_ok=True)
            (cache / f"heard-{k}.json").write_text(json.dumps(sp, ensure_ascii=False))
    return out
