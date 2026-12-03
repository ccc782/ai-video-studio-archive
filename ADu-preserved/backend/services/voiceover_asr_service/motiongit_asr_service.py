"""MotionGit 口播识别（C10 `asr.transcribe`，模型 `mg-asr`）。

用户关联了 MotionGit Key 时，时间线字幕生成改走这里：只扣 MotionGit 积分（每分钟 5 积分），
阿杜账号不再为识别扣费。流程见 AduVideoSys contracts/C10-asr.md §1–§3、§6：

    抽出口播音轨（m4a） → 申请上传 → PUT 音轨 → 报价 → 提交（Idempotency-Key）
    → 轮询任务 → narration 换算成毫秒 segments → 删除上传的音轨

Key 每次现读（账户切换立即生效），不写日志、不进返回值。只上传这次要识别的音轨，
不传画面、本地路径或工程文件。
"""

from __future__ import annotations

import hashlib
import json
import logging
import math
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Callable, Protocol, cast

import requests
import zhconv  # type: ignore[import-untyped]

from services.home_http import home_http
from services.voiceover_asr_service.media_clock import MOVIE_AUDIO_FILTER, has_motion_picture, is_standalone_audio_path
from services.voiceover_asr_service.voiceover_asr_service import (
    VoiceoverAsrError,
    VoiceoverAsrResult,
    VoiceoverAsrSegment,
    VoiceoverAsrWord,
)

logger = logging.getLogger(__name__)

MODEL = "mg-asr"
CAPABILITY = "asr.transcribe"
# 缓存身份里的实现版本：请求参数（words / 语种 / 选项）、批量拼接切回、narration 解析有改动时加一，
# 让旧的已识别结果不再复用。不放应用版本号：升级应用不改变识别结果，不该让用户为同一段口播再扣一次积分。
CACHE_REVISION = "motiongit-asr/1"
MAX_UPLOAD_BYTES = 32 * 1024 * 1024
MAX_DURATION_MS = 60 * 60 * 1000
_AUDIO_MIME = {".m4a": "audio/mp4", ".mp4a": "audio/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav"}
_TERMINAL = ("succeeded", "failed", "cancelled")
_RATE = 16000
_PCM_BYTES_PER_S = _RATE * 2
_GAP_BYTES = _PCM_BYTES_PER_S // 2  # 片段之间垫 0.5 秒静音
CONTEXT_MAX_CHARS = 2000
BATCH_MAX_S = 55 * 60  # 单个任务上限 60 分钟，留余量；64 kbps 时 55 分钟约 26 MB，也在 32 MB 以内
ORDER_MAX_AGE_S = 3 * 24 * 3600  # 识别单记录保留 3 天；更早的不再去接（MotionGit 那边的任务也可能已清掉）


_KEY_RE = re.compile(r"^(?:mg_|mgk_)[A-Za-z0-9_-]+$")


def read_motiongit_key_file(path: str | None) -> str | None:
    """和 Electron 的 readMotionGitAccountKey 同规则：普通文件、非链接、≤16KB、`adu-key:v1` 头、mg_/mgk_ 前缀。"""
    if not path:
        return None
    try:
        file = Path(path)
        if file.is_symlink() or not file.is_file() or file.stat().st_size > 16384:
            return None
        raw = file.read_text(encoding="utf-8")
    except OSError:
        return None
    key = raw[len("adu-key:v1\n"):].strip() if raw.startswith("adu-key:v1\n") else ""
    return key if _KEY_RE.match(key) else None


def motiongit_base_url(value: str | None) -> str:
    """只允许 https://motiongit.com 或本机 http（隔离测试的代理），其它一律回到正式地址。"""
    from urllib.parse import urlsplit
    base = (value or "").strip() or "https://motiongit.com/api/v1"
    parts = urlsplit(base)
    ok = (parts.scheme == "https" and parts.hostname == "motiongit.com" and not parts.port) or (
        parts.scheme == "http" and parts.hostname in ("127.0.0.1", "localhost", "::1"))
    if not ok or parts.username or parts.password or parts.query or parts.fragment:
        return "https://motiongit.com/api/v1"
    return base.rstrip("/")


def motiongit_account_fingerprint(key: str, base_url: str) -> str:
    """MotionGit 账户的不可逆指纹：带用途前缀的 SHA-256（Key + 服务地址），只用来区分账户，推不回 Key。"""
    material = json.dumps({"purpose": "adudir.motiongit-account/1", "base_url": base_url, "key": key},
                          sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(material.encode()).hexdigest()


class _Http(Protocol):
    def request(self, method: str, url: str, **kwargs: Any) -> requests.Response: ...


class MotionGitAsrCancelled(VoiceoverAsrError):
    """用户取消：排队中的任务已请求取消（全额退回）；已开始识别的任务会跑完并扣费。"""


class _AsrBillingRefusal(VoiceoverAsrError):
    """MotionGit confirmed that the ASR billing check refused this request."""


# 总指挥 11-20（用户定：不给体验积分；后台反馈里「积分不足」被当成 500 自动上报，Mac 1.3.38 ×4、Windows 1.3.33 ×4）：账户积分不足
# 是用户能自己处理的情况，不是服务故障。路由据此回 402 insufficient_credits；给用户的话只说「积分不足」和怎么办，不写积分数目。
INSUFFICIENT_CREDITS_TEXT = "MotionGit 账户积分不足：请到 MotionGit 充值，或兑换阿杜导演邀请码，再识别字幕。"


BUDGET_REFUSED_TEXT = "MotionGit 拒绝了这次计费，可能是账户或 Key 的预算到了上限：请到 MotionGit 查看预算设置，或联系 MotionGit 核查。"


def billing_refusal_text(text: str) -> str | None:
    """A billing refusal said somewhere in `text` (a clip's failure is kept as words only): the sentence to say, or None."""
    for said in (INSUFFICIENT_CREDITS_TEXT, BUDGET_REFUSED_TEXT, *_BUDGET_ERRORS.values()):
        if said in text:
            return said
    return None


def billing_refusal_of(exc: BaseException | None) -> VoiceoverAsrError | None:
    """The MotionGit billing refusal (积分不足 / 预算到顶) somewhere in this exception's chain, if any."""
    seen: set[int] = set()
    while exc is not None and id(exc) not in seen:
        seen.add(id(exc))
        if isinstance(exc, _AsrBillingRefusal):
            return exc
        exc = exc.__cause__ or exc.__context__
    return None


def credits_for_duration_ms(duration_ms: int) -> int:
    """C10 §6.1：max_credits = 5 × ⌈⌈ms ÷ 1000⌉ ÷ 60⌉，识别成功后实扣就是这个数。"""
    return 5 * math.ceil(math.ceil(max(0, duration_ms) / 1000) / 60) if duration_ms > 0 else 0


def _language(hint: str | None) -> str | None:
    value = (hint or "").strip().lower()
    if value.startswith("zh") or value in ("cn", "chinese", "中文"):
        return "zh"
    if value.startswith("en") or value in ("english", "英文"):
        return "en"
    return None


def _asr_options(options: dict[str, Any] | None) -> dict[str, Any]:
    """mg-asr 选项（MotionGit 11-13，都可省略、省略时与原来一致）：language（"auto" 或语种代码）、languages（≤5 种可能出现的语种，
    只作提示）、diarization（说话人 S1/S2…）、verbatim（保留口头语、重复、卡壳，各有字词时间）。不认识的键不发。"""
    out: dict[str, Any] = {}
    if not options:
        return out
    language = options.get("language")
    if isinstance(language, str) and re.fullmatch(r"auto|[a-z]{2,3}(-[A-Za-z0-9]{2,8})?", language):
        out["language"] = language
    languages: Any = options.get("languages")
    if isinstance(languages, list):
        hints = [str(x) for x in cast(list[Any], languages) if isinstance(x, str) and re.fullmatch(r"[a-z]{2,3}", x)][:5]
        if hints:
            out["languages"] = hints
    for flag in ("diarization", "verbatim"):
        if options.get(flag) is True:
            out[flag] = True
    return out


def _obj(value: Any) -> dict[str, Any]:
    return cast(dict[str, Any], value) if isinstance(value, dict) else {}


def _items(value: Any) -> list[Any]:
    return cast(list[Any], value) if isinstance(value, list) else []


def _ms(seconds: Any) -> int | None:
    if isinstance(seconds, bool) or not isinstance(seconds, (int, float)) or not math.isfinite(seconds) or seconds < 0:
        return None
    return int(round(seconds * 1000))


_PUNCT = re.compile(r"^[\s，。！？、；：,.!?;:…“”\"'（）()《》〈〉【】\[\]—\-]+$")


def simplified(text: str, language: str | None = None) -> str:
    """教程走查 11-16（总指挥）：mg-asr 按 "zh" 识别有时给繁体（「我的網盤下載鏈接」），导出会直接烧进画面。
    中文一律转成简体；日文、韩文不动（汉字写法不同）。只转字形，不改字数，逐字时间仍对得上。"""
    if not text or text.isascii():
        return text
    lang = (language or "").strip().lower()
    if lang.startswith(("ja", "ko")):
        return text
    try:
        return cast(str, zhconv.convert(text, "zh-cn"))  # type: ignore[reportUnknownMemberType]
    except Exception:  # noqa: BLE001 - 转不了就照原样，不能因此丢掉识别结果
        return text


def narration_to_result(payload: dict[str, Any], *, allow_empty: bool = False) -> VoiceoverAsrResult:
    """C10 §3 的 narration（秒）→ VoiceoverAsrResult（毫秒）。

    逐字 / 逐词时间按句子范围夹紧并保持递增；只剩标点的词跳过（标点挂在前一个字上，不单独成词）。
    """
    narration = _obj(payload.get("narration"))
    if not isinstance(narration.get("sentences"), list):
        raise VoiceoverAsrError("MotionGit 识别没有返回口播句子")
    segments: list[VoiceoverAsrSegment] = []
    code = str(_obj(payload.get("transcription")).get("language_code") or "")
    for raw_sentence in _items(narration.get("sentences")):
        sentence = _obj(raw_sentence)
        said = sentence.get("language") if isinstance(sentence.get("language"), str) and sentence.get("language") else code
        text = simplified(str(sentence.get("text") or "").strip(), said)
        start, end = _ms(sentence.get("start")), _ms(sentence.get("end"))
        if not text or start is None or end is None or end <= start:
            continue
        words: list[VoiceoverAsrWord] = []
        cursor = start
        for raw_word in _items(sentence.get("words")):
            word = _obj(raw_word)
            word_text = str(word.get("text") or "")
            a, b = _ms(word.get("start")), _ms(word.get("end"))
            if not word_text.strip() or _PUNCT.match(word_text) or a is None or b is None:
                continue
            a, b = max(a, cursor, start), min(b, end)
            if b <= a:
                continue
            words.append(VoiceoverAsrWord(text=simplified(word_text, said), start_ms=a, end_ms=b))
            cursor = b
        conf = sentence.get("confidence")
        segments.append(VoiceoverAsrSegment(
            start_ms=start, end_ms=end, text=text, words=words,
            language=str(sentence["language"])[:8] if isinstance(sentence.get("language"), str) and sentence["language"] else None,
            speaker=str(sentence["speaker"])[:8] if isinstance(sentence.get("speaker"), str) and sentence["speaker"] else None,
            confidence=float(conf) if isinstance(conf, (int, float)) and not isinstance(conf, bool) else None,
        ))
    if not segments and not allow_empty:
        raise VoiceoverAsrError("没有识别到口播内容，请检查素材的声音")
    language = "zh" if code.startswith("zh") else "en" if code.startswith("en") else code[:2] or "zh"
    return VoiceoverAsrResult(language=language, full_text="".join(s.text for s in segments), segments=segments)


def _slice(result: VoiceoverAsrResult, start_ms: int, end_ms: int) -> VoiceoverAsrResult:
    """把合并识别的结果切回一个片段：句子按中点归属，时间减去片段起点并夹在片段范围内。"""
    length = end_ms - start_ms
    segments: list[VoiceoverAsrSegment] = []
    for seg in result.segments:
        if not start_ms <= (seg.start_ms + seg.end_ms) // 2 < end_ms:
            continue
        a, b = max(0, seg.start_ms - start_ms), min(length, seg.end_ms - start_ms)
        if b <= a:
            continue
        words: list[VoiceoverAsrWord] = []
        cursor = a
        for w in seg.words:
            wa, wb = max(cursor, w.start_ms - start_ms), min(b, w.end_ms - start_ms)
            if wb > wa:
                words.append(VoiceoverAsrWord(text=w.text, start_ms=wa, end_ms=wb))
                cursor = wb
        segments.append(VoiceoverAsrSegment(start_ms=a, end_ms=b, text=seg.text, words=words,
                                            language=seg.language, speaker=seg.speaker, confidence=seg.confidence))
    return VoiceoverAsrResult(language=result.language, full_text="".join(s.text for s in segments), segments=segments)


class MotionGitAsrService:
    """实现和 VoiceoverAsrService 相同的 ``transcribe``；另有 ``last_charge`` 记录本次 MotionGit 扣费。"""

    def __init__(
        self,
        key_source: Callable[[], str | None],
        *,
        base_url: str | None = None,
        client_version: str = "backend",
        http: _Http | None = None,
        ffmpeg: str | None = None,
        poll_interval_s: float = 3.0,
        timeout_s: float = 1800.0,
        sleep: Callable[[float], None] = time.sleep,
        orders_dir: Path | None = None,
    ) -> None:
        self._key_source = key_source
        self._base = (base_url or "https://motiongit.com/api/v1").rstrip("/")
        self._client = f"adudir/{re.sub(r'[^\w.+-]', '', client_version) or 'backend'}"
        # 用户反馈 B261121-02：先直连，连不上再走系统代理（services/home_http.py，后端连 MotionGit / adudir 共用）
        self._http: _Http = http or home_http()
        self._ffmpeg = ffmpeg or shutil.which("ffmpeg")
        self._poll = poll_interval_s
        self._timeout = timeout_s
        self._sleep = sleep
        self._local = threading.local()
        self._unlinked_instance = uuid.uuid4().hex
        # 已提交、还没取回结果的识别单（W0033：识别途中后端被杀，重发会再扣一次）。不给目录就不记（测试用）。
        self._orders = _OrderJournal(orders_dir) if orders_dir is not None else None

    # --- 对外 ---------------------------------------------------------------
    def available(self) -> bool:
        try:
            return bool((self._key_source() or "").strip())
        except OSError:
            return False

    def cache_identity(self) -> dict[str, object]:
        """字幕结果缓存用的识别身份（只有摘要进 ledger，不含 Key）。

        同一个 MotionGit 账户（同一 Key、同一服务地址）跨实例、跨进程稳定，后端 / 应用重启后已识别的片段
        直接复用、不再扣积分；换 Key / 换账户 / 换服务地址，身份随之改变，绝不复用别的账户的结果。
        没关联 Key 时和以前一样按实例随机（这时也不会走 MotionGit 识别）。
        """
        try:
            key = (self._key_source() or "").strip()
        except OSError:
            key = ""
        identity: dict[str, object] = {
            "implementation": CACHE_REVISION, "capability": CAPABILITY, "model": MODEL,
            "endpoint_sha256": hashlib.sha256(self._base.encode()).hexdigest(),
        }
        if key:
            identity["account_sha256"] = motiongit_account_fingerprint(key, self._base)
        else:
            identity["unlinked_instance"] = self._unlinked_instance
        return identity

    @property
    def last_charge(self) -> dict[str, Any] | None:
        """本线程最近一次识别的 {task_id, credits, quote_id}，供 run 记录使用（不含 Key）。"""
        return getattr(self._local, "charge", None)

    def quote_credits(self, duration_ms: int) -> int:
        return credits_for_duration_ms(duration_ms)

    def transcribe(
        self,
        media_path: Path,
        *,
        language_hint: str | None = None,
        idempotency_key: str | None = None,
        cancel: threading.Event | None = None,
    ) -> VoiceoverAsrResult:
        self._local.charge = None
        key = (self._key_source() or "").strip()
        if not key:
            raise VoiceoverAsrError("没有关联 MotionGit 账户，无法用 MotionGit 识别口播")
        if not media_path.is_file():
            raise VoiceoverAsrError(f"找不到要识别的素材：{media_path.name}")
        with tempfile.TemporaryDirectory(prefix="adudir-mg-asr-") as tmp:
            audio = self._audio(media_path, Path(tmp))
            return self._transcribe_audio(key, audio, language_hint, idempotency_key or f"asr:{uuid.uuid4().hex}", cancel)

    def transcribe_batch(
        self,
        media_paths: list[Path],
        *,
        language_hint: str | None = None,
        idempotency_key: str,
        cancel: Any = None,
        context: str | None = None,
        options: dict[str, Any] | None = None,
    ) -> list[VoiceoverAsrResult]:
        """同一次操作的多个片段合成一个任务识别（C10 §6.2）：mg-asr 每个任务按分钟向上取整、至少 5 积分，
        逐片段各发一个会多扣好几倍。按顺序拼成一条音轨（片段之间垫 0.5 秒静音），超过 55 分钟就在片段边界
        切成几个任务；结果按每段的起止偏移切回去，时间减去该段起点。返回值和 media_paths 一一对应。"""
        self._local.charge = None
        key = (self._key_source() or "").strip()
        if not key:
            raise VoiceoverAsrError("没有关联 MotionGit 账户，无法用 MotionGit 识别口播")
        if not media_paths:
            return []
        if not self._ffmpeg:
            raise VoiceoverAsrError("找不到 ffmpeg，无法抽取口播音轨")
        charges: list[dict[str, Any]] = []
        results: list[VoiceoverAsrResult | None] = [None] * len(media_paths)
        with tempfile.TemporaryDirectory(prefix="adudir-mg-asr-batch-") as tmp_name:
            tmp = Path(tmp_name)
            pcm: list[bytes] = []
            for index, path in enumerate(media_paths):
                if not path.is_file():
                    raise VoiceoverAsrError(f"找不到要识别的素材：{path.name}")
                data = self._pcm(path)
                if len(data) > _PCM_BYTES_PER_S * BATCH_MAX_S:
                    raise VoiceoverAsrError(f"片段 {index + 1} 超过 55 分钟，请先分段再识别")
                pcm.append(data)
            groups: list[list[int]] = [[]]
            total = 0
            for index, data in enumerate(pcm):
                need = len(data) + (_GAP_BYTES if groups[-1] else 0)
                if groups[-1] and total + need > _PCM_BYTES_PER_S * BATCH_MAX_S:
                    groups.append([])
                    total, need = 0, len(data)
                groups[-1].append(index)
                total += need
            for number, group in enumerate(groups):
                offsets: list[tuple[int, int, int]] = []  # (index, start_ms, end_ms)
                joined = bytearray()
                for index in group:
                    if joined:
                        joined += b"\x00" * _GAP_BYTES
                    start = len(joined) * 1000 // _PCM_BYTES_PER_S
                    joined += pcm[index]
                    offsets.append((index, start, len(joined) * 1000 // _PCM_BYTES_PER_S))
                audio = self._encode(bytes(joined), tmp / f"batch-{number}.m4a")
                idem = idempotency_key if len(groups) == 1 else f"{idempotency_key}:{number + 1}"
                combined = self._transcribe_audio(key, audio, language_hint, idem, cancel, allow_empty=True, context=context,
                                                  options=options, content_sha256=hashlib.sha256(joined).hexdigest())
                if self.last_charge:
                    charges.append(dict(self.last_charge))
                for index, start, end in offsets:
                    results[index] = _slice(combined, start, end)
        self._local.charge = {"model": MODEL, "tasks": charges,
                              "credits": sum(int(c.get("credits") or 0) for c in charges)}
        return [r if r is not None else VoiceoverAsrResult(language="zh", full_text="", segments=[]) for r in results]

    def _transcribe_audio(self, key: str, audio: Path, language_hint: str | None, idem: str, cancel: Any,
                          *, allow_empty: bool = False, context: str | None = None,
                          options: dict[str, Any] | None = None, content_sha256: str | None = None) -> VoiceoverAsrResult:
        size = audio.stat().st_size
        if size > MAX_UPLOAD_BYTES:
            raise VoiceoverAsrError("口播音轨超过 32 MB，请先分段再识别")
        params = _quote_params(language_hint, context, options)
        entry: str | None = None
        if self._orders is not None:
            # 同一账户、同一段音轨、同样参数上次已经提交过、结果没取回（后端被杀 / 重启）：先接回那一单，不重新上传、报价、提交
            entry = self._order_entry(key, content_sha256 or _file_sha256(audio), params)
            resumed = self._resume(key, entry, cancel, allow_empty=allow_empty)
            if resumed is not None:
                return resumed
        asset_id = self._upload(key, audio, size)
        try:
            return self._run(key, asset_id, params, idem, cancel, allow_empty=allow_empty, entry=entry)
        finally:
            self._delete_asset(key, asset_id)

    def _order_entry(self, key: str, content_sha256: str, params: dict[str, Any]) -> str:
        """识别单记录的文件名：账户指纹 + 音轨内容 + 识别参数的摘要（不含 Key，推不回音轨）。"""
        return self._order_key(key, {"capability": CAPABILITY, "model": MODEL, "audio_sha256": content_sha256, "params": params})

    def _order_key(self, key: str, request: dict[str, Any]) -> str:
        """一单记录的文件名：账户指纹 + 这一单请求内容的摘要（不含 Key）。"""
        material = json.dumps({"purpose": "adudir.motiongit-asr-order/1", "account": motiongit_account_fingerprint(key, self._base),
                               **request}, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        return hashlib.sha256(material.encode()).hexdigest()

    def _resume(self, key: str, entry: str, cancel: Any, *, allow_empty: bool) -> VoiceoverAsrResult | None:
        """接回上次提交了、结果没取回的识别单。没有记录、那一单已失败退款或已不在了，返回 None（这次正常建单）。"""
        picked = self._pick_up(key, entry)
        if picked is None:
            return None
        task_id, state, record = picked
        submit = _obj(record.get("submit"))
        asset_id = _obj(submit.get("input")).get("asset_id")
        logger.info("MotionGit 识别：接回上次没取回结果的识别单 %s（%s），不重新提交", task_id, state.get("status") or "查询中")
        self._local.charge = {"task_id": task_id, "quote_id": submit.get("quote_id"), "credits": record.get("credits"),
                              "model": MODEL, "resumed": True}
        try:
            return self._await_task(key, task_id, cancel, allow_empty=allow_empty, entry=entry, state=state, submit=submit)
        finally:
            if isinstance(asset_id, str) and self._orders is not None and not self._orders.holds(entry):
                self._delete_asset(key, asset_id)

    def _pick_up(self, key: str, entry: str) -> tuple[str, dict[str, Any], dict[str, Any]] | None:
        """本机记着的、提交了还没取回结果的那一单：(单号, 现在的状态, 记录)。没有记录、单子不在了或已失败退款时返回 None。"""
        orders = self._orders
        record = orders.read(entry) if orders is not None else None
        if orders is None or record is None:
            return None
        submit, idem = _obj(record.get("submit")), str(record.get("idem") or "")
        asset_id = _obj(submit.get("input")).get("asset_id")
        task_id = record.get("task_id")
        try:
            if not isinstance(task_id, str):
                # 上次提交途中断开、不知道 MotionGit 收没收到：同一个 Key、同一份请求再发一次，
                # 收到过就回原来那一单（不再扣），没收到过就这次建单（只扣这一次）
                task = self._call(key, "POST", "/generations", submit, idem=idem)
                task_id = task.get("task_id")
                if not isinstance(task_id, str):
                    raise VoiceoverAsrError("MotionGit 没有返回识别任务")
                record["task_id"] = task_id
                orders.write(entry, record)
            state = self._call(key, "GET", f"/tasks/{task_id}")
        except _Transient as exc:
            # 连不上时不另开一单：那一单可能已经扣过，等能连上再接
            raise VoiceoverAsrError(f"{exc}；上次的识别还没取回结果，请稍后再试") from exc
        except _AsrBillingRefusal:
            orders.remove(entry)
            if isinstance(asset_id, str):
                self._delete_asset(key, asset_id)
            raise
        except (VoiceoverAsrError, _IdempotencyConflict):
            orders.remove(entry)  # 单子不在了 / 报价已失效：这次正常识别
            return None
        status = str(state.get("status") or "").lower()
        if status in ("failed", "cancelled"):  # 那一单没做成，积分已退回：这次正常做
            if status == "failed" and submit.get("capability") == CAPABILITY and _error_code(state) in _BILLING_CODES:
                return task_id, state, record  # Let ASR report the billing refusal before attempting another order.
            orders.remove(entry)
            if isinstance(asset_id, str):
                self._delete_asset(key, asset_id)
            return None
        return task_id, state, record

    def _pcm(self, media_path: Path) -> bytes:
        has_picture = bool(self._ffmpeg and not is_standalone_audio_path(media_path)
                           and has_motion_picture(self._ffmpeg, media_path))
        proc = subprocess.run(
            [str(self._ffmpeg), "-nostdin", "-loglevel", "error", *(["-copyts"] if has_picture else []),
             "-i", str(media_path), "-vn", *(["-map", "0:a:0", "-af", MOVIE_AUDIO_FILTER] if has_picture else []), "-ac", "1",
             "-ar", str(_RATE), "-f", "s16le", "-"],
            capture_output=True, timeout=900,
        )
        if proc.returncode != 0:
            raise VoiceoverAsrError(f"抽取口播音轨失败：{media_path.name} 可能没有声音")
        return proc.stdout[: len(proc.stdout) // 2 * 2]

    def _encode(self, pcm: bytes, out: Path) -> Path:
        proc = subprocess.run(
            [str(self._ffmpeg), "-nostdin", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(_RATE), "-ac", "1",
             "-i", "-", "-c:a", "aac", "-b:a", "64k", str(out)],
            input=pcm, capture_output=True, timeout=900,
        )
        if proc.returncode != 0 or not out.is_file() or out.stat().st_size == 0:
            raise VoiceoverAsrError("合成口播音轨失败")
        return out

    # --- 步骤 ---------------------------------------------------------------
    def _audio(self, media_path: Path, tmp: Path) -> Path:
        if media_path.suffix.lower() in _AUDIO_MIME:
            return media_path
        if not self._ffmpeg:
            raise VoiceoverAsrError("找不到 ffmpeg，无法抽取口播音轨")
        out = tmp / "voice.m4a"
        has_picture = has_motion_picture(self._ffmpeg, media_path)
        proc = subprocess.run(
            [self._ffmpeg, "-nostdin", "-loglevel", "error", "-y", *(["-copyts"] if has_picture else []),
             "-i", str(media_path), "-vn", *(["-map", "0:a:0", "-af", MOVIE_AUDIO_FILTER] if has_picture else []), "-ac", "1", "-ar", "16000",
             "-c:a", "aac", "-b:a", "64k", str(out)],
            capture_output=True, text=True, timeout=600,
        )
        if proc.returncode != 0 or not out.is_file() or out.stat().st_size == 0:
            raise VoiceoverAsrError("抽取口播音轨失败：素材可能没有声音")
        return out

    def _call(self, key: str, method: str, route: str, body: Any = None, *, idem: str | None = None,
              timeout: float = 60) -> dict[str, Any]:
        headers = {"Authorization": f"Bearer {key}", "X-MotionGit-Client": self._client}
        if idem:
            headers["Idempotency-Key"] = idem
        try:
            resp = self._http.request(method, f"{self._base}{route}", json=body, headers=headers, timeout=timeout)
        except requests.RequestException as exc:
            raise _Transient("连不上 MotionGit") from exc
        if resp.status_code >= 500:
            raise _Transient(f"MotionGit 暂时不可用（{resp.status_code}）")
        try:
            data: Any = resp.json() if resp.content else {}
        except ValueError:
            data = {}
        if resp.status_code in (401, 403):
            raise VoiceoverAsrError("MotionGit 账户 Key 无效或权限不足，请在设置里重新关联 MotionGit")
        if resp.status_code >= 400:
            code = _error_code(data)
            logger.warning("MotionGit %s %s → %s %s", method, route, resp.status_code, code or "(no code)")
            if route in ("/quotes", "/generations") and _obj(body).get("capability") == CAPABILITY:
                stage = "识别报价" if route == "/quotes" else "识别提交"
                refusal = self._asr_billing_refusal(key, code, _obj(body), stage)
                if refusal is not None:
                    raise refusal
            if resp.status_code == 409 and code == "idempotency_conflict":
                raise _IdempotencyConflict(_error_text(data, resp.status_code))
            raise VoiceoverAsrError(_error_text(data, resp.status_code))
        return _obj(data)

    def _asr_billing_refusal(self, key: str, code: str, submit: dict[str, Any], stage: str) -> _AsrBillingRefusal | None:
        if code not in _BILLING_CODES:
            return None
        prefix = f"MotionGit {stage}："
        if code in _BUDGET_ERRORS:
            return _AsrBillingRefusal(prefix + _BUDGET_ERRORS[code])
        quoted = submit.get("max_credits")
        if type(quoted) is not int or not 0 <= quoted <= _MAX_SAFE_CREDITS:
            return _AsrBillingRefusal(INSUFFICIENT_CREDITS_TEXT)

        # The same Key's /me credits.total is the available balance. Do not disclose it, and never retry a charge on this basis.
        try:
            account = self._call(key, "GET", "/me", timeout=5)
        except (VoiceoverAsrError, _Transient):
            account = {}
        available = _obj(account.get("credits")).get("total")
        duration_ms = _obj(submit.get("input")).get("duration_ms")
        duration = f"源素材音轨 {duration_ms / 1000:g} 秒，" if type(duration_ms) is int and 0 < duration_ms <= MAX_DURATION_MS else ""
        quote = f"（{duration}本次报价 {quoted} 积分）"
        logger.info("MotionGit %s refused for credits %s", stage, quote)
        if isinstance(available, (int, float)) and 0 <= available <= _MAX_SAFE_CREDITS and available >= quoted:
            # the balance covers it and MotionGit still refused: a Key / account budget, not credits — said so, no numbers
            return _AsrBillingRefusal(prefix + BUDGET_REFUSED_TEXT)
        return _AsrBillingRefusal(INSUFFICIENT_CREDITS_TEXT)

    def _upload(self, key: str, audio: Path, size: int) -> str:
        mime = _AUDIO_MIME.get(audio.suffix.lower(), "audio/mp4")
        for attempt in range(2):  # 上传失败：重新申请上传会话（C10 §6.1）
            try:
                session = self._call(key, "POST", "/assets/uploads", {"mime": mime, "max_bytes": size, "purpose": "voiceover"})
                url, asset_id = session.get("upload_url"), session.get("asset_id")
                if not isinstance(url, str) or not isinstance(asset_id, str):
                    raise VoiceoverAsrError("MotionGit 没有返回上传地址")
                # 上传地址可能是相对路径（/api/v1/assets/uploads/…，MotionGit 自己的接口，要带 Key），
                # 也可能是别的域名的预签名地址（不带 Key）
                from urllib.parse import urljoin, urlsplit
                target = urljoin(self._base + "/", url)
                headers = {"Content-Type": mime}
                if urlsplit(target).netloc == urlsplit(self._base).netloc:
                    headers.update({"Authorization": f"Bearer {key}", "X-MotionGit-Client": self._client})
                with audio.open("rb") as stream:
                    put = self._http.request("PUT", target, data=stream, headers=headers, timeout=300)
                if put.status_code >= 400:
                    raise _Transient(f"上传口播音轨失败（{put.status_code}）")
                return asset_id
            except (_Transient, requests.RequestException) as exc:
                if attempt == 1:
                    raise VoiceoverAsrError(f"上传口播音轨失败：{exc}") from exc
        raise VoiceoverAsrError("上传口播音轨失败")

    def _run(self, key: str, asset_id: str, params: dict[str, Any], idem: str,
             cancel: Any, *, allow_empty: bool = False, entry: str | None = None) -> VoiceoverAsrResult:
        quote_input: dict[str, Any] = {"asset_id": asset_id, **params}
        try:
            quote = self._call(key, "POST", "/quotes", {"capability": CAPABILITY, "model": MODEL, "input": quote_input})
        except _Transient as exc:
            raise VoiceoverAsrError(str(exc)) from exc
        duration_ms = _obj(quote.get("input")).get("duration_ms")
        if isinstance(duration_ms, int) and duration_ms > MAX_DURATION_MS:
            raise VoiceoverAsrError("口播超过 60 分钟，请先分段再识别")
        submit = {"quote_id": quote.get("quote_id"), "capability": CAPABILITY, "model": MODEL,
                  "input": quote.get("input"), "max_credits": quote.get("max_credits")}
        task: dict[str, Any] = {}
        idem = _bounded_key(idem)
        record: dict[str, Any] = {"version": 1, "created_at": time.time(), "idem": idem, "submit": submit,
                                  "credits": quote.get("max_credits")}
        conflicted = False
        attempt = 0
        while True:  # 只重试 /generations，同一个 Idempotency-Key（C10 §6.1）
            # 提交前先记下这一单：提交途中或识别途中后端被杀，下次识别同一段音轨时接回它，不另开一单（W0033）
            self._remember(entry, record)
            try:
                task = self._call(key, "POST", "/generations", submit, idem=idem)
                break
            except _IdempotencyConflict as exc:
                # 这个 Key 已绑在另一份报价上（另一单），而本机没有那一单的记录（修复前留下的）：
                # 按这份报价派生一个新 Key 只重提一次（与 motion-studio providers/motiongit.mjs 的 409 处理一致）。
                if conflicted:
                    self._forget(entry)
                    raise VoiceoverAsrError(str(exc)) from exc
                conflicted = True
                logger.warning("MotionGit 识别：Idempotency-Key 已用于另一份报价，本机没有那一单的记录，按这份报价换 Key 重提")
                digest = hashlib.sha256(str(quote.get("quote_id")).encode()).hexdigest()[:12]
                idem = f"{idem[:48]}-q{digest}"
                record["idem"] = idem
            except _Transient as exc:
                attempt += 1
                if attempt == 3:
                    raise VoiceoverAsrError(str(exc)) from exc  # 不知道收没收到：记录留着，下次同一个 Key 再发
                self._sleep(2 * attempt)
            except VoiceoverAsrError:
                self._forget(entry)  # 明确被拒（积分不足、参数不对）：没有建单
                raise
        task_id = task.get("task_id")
        if not isinstance(task_id, str):
            raise VoiceoverAsrError("MotionGit 没有返回识别任务")
        record["task_id"] = task_id
        self._remember(entry, record)
        self._local.charge = {"task_id": task_id, "quote_id": quote.get("quote_id"),
                              "credits": quote.get("max_credits"), "model": MODEL}
        return self._await_task(key, task_id, cancel, allow_empty=allow_empty, entry=entry, submit=submit)

    def _await_task(self, key: str, task_id: str, cancel: Any, *, allow_empty: bool, entry: str | None,
                    submit: dict[str, Any], state: dict[str, Any] | None = None) -> VoiceoverAsrResult:
        """轮询到结果。取回结果（成功，或失败已退款）就删掉识别单记录；取消、超时时留着，下次再查这一单。"""
        deadline = time.monotonic() + self._timeout
        while True:
            if cancel is not None and cancel.is_set():
                try:
                    self._call(key, "POST", f"/tasks/{task_id}/cancel", {})
                except (VoiceoverAsrError, _Transient):
                    pass
                raise MotionGitAsrCancelled("已取消识别（排队中的任务全额退回，已开始识别的会照常扣费）")
            if state is None:
                try:
                    state = self._call(key, "GET", f"/tasks/{task_id}")
                except _Transient:
                    state = {}
            status = state.get("status")
            if status == "succeeded":
                self._forget(entry)
                return narration_to_result(state, allow_empty=allow_empty)
            if status in ("failed", "cancelled"):
                self._forget(entry)
                if status == "failed":
                    refusal = self._asr_billing_refusal(key, _error_code(state), submit, "识别任务")
                    if refusal is not None:
                        raise refusal
                raise VoiceoverAsrError(_error_text(state, 0, "MotionGit 识别失败，积分已退回"))
            if time.monotonic() > deadline:
                raise VoiceoverAsrError("MotionGit 识别超时，请稍后在任务里查看结果")
            state = None
            self._sleep(self._poll)

    def _remember(self, entry: str | None, record: dict[str, Any]) -> None:
        if entry is not None and self._orders is not None:
            self._orders.write(entry, record)

    def _forget(self, entry: str | None) -> None:
        if entry is not None and self._orders is not None:
            self._orders.remove(entry)

    def translate_lines(self, texts: list[str], *, target: str, source: str | None = None,
                        continue_requested: Callable[[], bool] = lambda: True) -> list[str | None]:
        """总指挥 11-15（免登录：粘贴 MotionGit Key 即可用）：字幕逐条翻译走 MotionGit ``text.translate``，
        和识别同一个 Key、照常静默扣 MotionGit 积分，不需要阿杜账号。一条一条对应：返回和 ``texts`` 等长的列表，
        某条没译出来是 None。只支持 ``TRANSLATE_TARGETS`` 里的目标语种。"""
        if target not in TRANSLATE_TARGETS:
            raise VoiceoverAsrError(f"MotionGit 翻译不支持 {target}")
        key = (self._key_source() or "").strip()
        if not key:
            raise VoiceoverAsrError("还没有关联 MotionGit 账户")
        out: list[str | None] = []
        for start in range(0, len(texts), TRANSLATE_BATCH):
            if not continue_requested():
                raise MotionGitAsrCancelled("已取消翻译")
            out.extend(self._translate_batch(key, texts[start:start + TRANSLATE_BATCH], target, source, continue_requested))
        # 译成中文的也一律简体（同上）
        return [simplified(t) if t and target == "zh" else t for t in out]

    def _translate_batch(self, key: str, texts: list[str], target: str, source: str | None,
                         continue_requested: Callable[[], bool]) -> list[str | None]:
        lang = source if source in TRANSLATE_SOURCE_LANGS else None
        items = [{"text": text[:2000], **({"lang": lang} if lang else {})} for text in texts]
        request = {"capability": TRANSLATE_CAPABILITY, "model": TRANSLATE_MODEL,
                   "input": {"items": items, "target": target, "mode": "single", "layout": "landscape"}}
        entry: str | None = None
        if self._orders is not None:
            # W0033（Windows）：翻译的 Key 由报价派生，每次报价都变；翻译途中后端被杀，重发会再开一单、再扣一次。
            # 和识别一样，提交前先记下这一单，同一账户、同样的句子和目标语种再来时先接回它。
            entry = self._order_key(key, {"capability": TRANSLATE_CAPABILITY, "model": TRANSLATE_MODEL,
                                          "input": request["input"]})
            picked = self._pick_up(key, entry)
            if picked is not None:
                task_id, state, _record = picked
                logger.info("MotionGit 翻译：接回上次没取回结果的翻译单 %s（%s），不重新提交", task_id, state.get("status") or "查询中")
                return self._await_translation(key, task_id, len(texts), continue_requested, entry=entry, state=state)
        try:
            quote = self._call(key, "POST", "/quotes", request)
            quote_id = quote.get("quote_id")
            if not isinstance(quote_id, str):
                raise VoiceoverAsrError("MotionGit 翻译没有给出报价")
            submit = {"quote_id": quote_id, "capability": TRANSLATE_CAPABILITY, "model": TRANSLATE_MODEL,
                      "input": quote.get("input") or request["input"], "max_credits": quote.get("max_credits")}
            idem = _bounded_key(f"adudir-{quote_id}")
            record: dict[str, Any] = {"version": 1, "created_at": time.time(), "idem": idem, "submit": submit,
                                      "credits": quote.get("max_credits")}
            self._remember(entry, record)
            try:
                task = self._call(key, "POST", "/generations", submit, idem=idem)
            except _Transient:
                raise  # 不知道收没收到：记录留着，下次同一个 Key、同一份请求再发
            except (VoiceoverAsrError, _IdempotencyConflict):
                self._forget(entry)  # 明确被拒：没有建单
                raise
        except (_Transient, _IdempotencyConflict) as exc:
            raise VoiceoverAsrError(str(exc)) from exc
        task_id = task.get("task_id") or _obj(task.get("task")).get("id")
        if not isinstance(task_id, str):
            self._forget(entry)
            raise VoiceoverAsrError("MotionGit 没有返回翻译任务")
        record["task_id"] = task_id
        self._remember(entry, record)
        return self._await_translation(key, task_id, len(texts), continue_requested, entry=entry)

    def _await_translation(self, key: str, task_id: str, count: int, continue_requested: Callable[[], bool], *,
                           entry: str | None, state: dict[str, Any] | None = None) -> list[str | None]:
        """轮询翻译单。取回结果（成功，或失败已退款）就删掉记录；取消、超时时留着，下次再查这一单。"""
        deadline = time.monotonic() + TRANSLATE_TIMEOUT_S
        while True:
            if not continue_requested():
                try:
                    self._call(key, "POST", f"/tasks/{task_id}/cancel", {})
                except (VoiceoverAsrError, _Transient):
                    pass
                raise MotionGitAsrCancelled("已取消翻译")
            if state is None:
                try:
                    state = self._call(key, "GET", f"/tasks/{task_id}")
                except _Transient:
                    state = {}
            status = str(state.get("status") or "").lower()
            if status in ("succeeded", "partially_succeeded"):
                self._forget(entry)
                return translations_of(state, count)
            if status in ("failed", "cancelled"):
                self._forget(entry)
                raise VoiceoverAsrError("MotionGit 翻译没有完成，可以重试")
            if time.monotonic() > deadline:
                raise VoiceoverAsrError("MotionGit 翻译超时，请稍后再试")
            state = None
            self._sleep(min(self._poll, 2.0))

    def _delete_asset(self, key: str, asset_id: str) -> None:
        try:
            self._call(key, "DELETE", f"/assets/{asset_id}")
        except Exception:  # 删除失败不影响结果；素材 30 天后过期
            logger.info("MotionGit asset cleanup skipped for %s", asset_id)


TRANSLATE_CAPABILITY = "text.translate"
TRANSLATE_MODEL = "aripu-1"
# MotionGit text.translate v2 targets (electron/motion-editor/closed-dialogue.ts translateRequest)
TRANSLATE_TARGETS = frozenset({"zh", "en"})
TRANSLATE_SOURCE_LANGS = frozenset({"zh", "en", "ru", "ja", "ko", "fr", "de", "es", "it", "pt", "th", "vi"})
TRANSLATE_BATCH = 150
TRANSLATE_TIMEOUT_S = 300.0


class MotionGitSubtitleTranslator:
    """timeline_ai.subtitle_engine.SubtitleTranslator over a MotionGitAsrService (its Key, its HTTP)."""

    def __init__(self, service: "MotionGitAsrService") -> None:
        self._service = service

    def supports(self, lang: str) -> bool:
        return lang in TRANSLATE_TARGETS and self._service.available()

    def translate(self, texts: list[str], *, target: str, source: str | None,
                  continue_requested: Callable[[], bool]) -> list[str | None]:
        return self._service.translate_lines(texts, target=target, source=source, continue_requested=continue_requested)


def translations_of(task: dict[str, Any], count: int) -> list[str | None]:
    """A finished text.translate task → one text per line asked, in order (None: that line was not translated)."""
    holder = _obj(task.get("translation")) or _obj(_obj(task.get("result")).get("translation"))
    rows = _items(holder.get("translations"))
    out: list[str | None] = []
    for i in range(count):
        row = _obj(rows[i]) if i < len(rows) else {}
        text = row.get("text")
        out.append(text.strip() if isinstance(text, str) and text.strip() and row.get("route") != "none" else None)
    return out


def _quote_params(language_hint: str | None, context: str | None, options: dict[str, Any] | None) -> dict[str, Any]:
    """报价 input 里除音轨（asset_id）以外的部分：逐字时间、mg-asr 选项、提示词表、语种。"""
    params: dict[str, Any] = {"words": True, **_asr_options(options)}
    # C10 §2：口播稿 / 原字幕 / 名词表（≤2000 字），专名更准；不带也能识别
    hint = (context or "").strip()[:CONTEXT_MAX_CHARS]
    if hint:
        params["context"] = hint
    language = _language(language_hint)
    if language:
        params["language"] = language
    return params


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


class _OrderJournal:
    """已提交、还没取回结果的 MotionGit 识别单，每单一个小文件（单号、报价、Idempotency-Key；不含 Key）。

    W0033（Windows 真机）：识别途中后端被杀，这一单在 MotionGit 已经扣了积分（或还在识别），结果却没拿回来；
    重发时重新上传、重新报价，再用原 Key 提交被 409，换 Key 又开了一单，同一段口播扣两次。现在提交前先记下这一单，
    下次识别同一账户、同一段音轨、同样参数时先接回它。取回结果（成功，或失败已退款）就删掉；取消、超时留着。"""

    def __init__(self, root: Path) -> None:
        self._root = root

    def _path(self, entry: str) -> Path:
        return self._root / f"{entry}.json"

    def holds(self, entry: str) -> bool:
        return self._path(entry).is_file()

    def read(self, entry: str) -> dict[str, Any] | None:
        try:
            data: Any = json.loads(self._path(entry).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        record = _obj(data)
        created = record.get("created_at")
        if not isinstance(created, (int, float)) or time.time() - created > ORDER_MAX_AGE_S:
            self.remove(entry)
            return None
        return record

    def write(self, entry: str, record: dict[str, Any]) -> None:
        target = self._path(entry)
        tmp = target.with_name(f"{entry}.{uuid.uuid4().hex[:8]}.tmp")
        try:
            self._root.mkdir(parents=True, exist_ok=True)
            tmp.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, target)
        except OSError as exc:
            logger.warning("MotionGit 识别单记录没写进去（%s）：这一单中途断开时接不回", type(exc).__name__)
            try:
                tmp.unlink(missing_ok=True)
            except OSError:
                pass
            return
        self._prune()

    def remove(self, entry: str) -> None:
        try:
            self._path(entry).unlink(missing_ok=True)
        except OSError:
            pass

    def _prune(self) -> None:
        cutoff = time.time() - ORDER_MAX_AGE_S
        try:
            for item in self._root.iterdir():
                if item.suffix in (".json", ".tmp") and item.stat().st_mtime < cutoff:
                    item.unlink(missing_ok=True)
        except OSError:
            pass


def _bounded_key(idem: str) -> str:
    """Idempotency-Key 太长时换成同一输入同一结果的短哈希（长 Key 可能被服务端截断而和别的单撞上）。"""
    return idem if len(idem) <= 64 else f"asr-{hashlib.sha256(idem.encode()).hexdigest()[:40]}"


class _IdempotencyConflict(Exception):
    pass


class _Transient(Exception):
    """网络错误或 5xx：可以重试。"""


_MAX_SAFE_CREDITS = (1 << 53) - 1
_BALANCE_CODES = frozenset({"insufficient_credits", "insufficient_balance"})
_BUDGET_ERRORS = {
    "account_budget_exceeded": "账户已达预算上限，请检查 MotionGit 的账户预算设置。",
    "key_budget_exceeded": "此 Key 已达预算上限，请检查 MotionGit 的 Key 预算设置。",
    "budget_exceeded": "此 Key 已达预算上限，请检查 MotionGit 的 Key 预算设置。",
    "request_budget_exceeded": "本次识别超出单次预算，请检查 MotionGit 的单次请求预算设置。",
    "payment_required": "本次识别未通过计费检查，请核对 MotionGit 的账户余额和预算设置。",
}
_BILLING_CODES = _BALANCE_CODES | _BUDGET_ERRORS.keys()


def _error_code(data: Any) -> str:
    return str(_obj(_obj(data).get("error")).get("code") or "")


_ERROR_TEXT = {
    "invalid_input": "识别参数不对",
    "unsupported_input_asset": "素材不是 wav / mp3 / m4a 音频",
    "unsupported_audio_duration": "口播时长需要在 1 秒到 60 分钟之间",
    "input_duration_mismatch": "提交的时长和报价不一致，请重试",
    "not_found": "上传的音轨已过期或不存在，请重试",
    "insufficient_credits": "MotionGit 积分不足",
    "insufficient_balance": "MotionGit 积分不足",
}


def _error_text(data: Any, status: int, fallback: str | None = None) -> str:
    error = _obj(_obj(data).get("error"))
    if error:
        code = str(error.get("code") or "")
        details = [str(d) for d in _items(error.get("details"))[:5]]
        where = f"（{', '.join(details)}）" if details else ""
        return f"MotionGit 识别：{_ERROR_TEXT.get(code, str(error.get('message') or code or '请求失败'))}{where}"
    return fallback or f"MotionGit 识别请求失败（{status}）"
