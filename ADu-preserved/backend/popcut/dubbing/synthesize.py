"""Stage 3b — synthesize dubbed audio for each line at natural speed.

Each line is voiced with its character's resolved voice (see casting.py).
Short-drama clips are fixed length, but we **do not time-stretch** to fit:
speeding speech up to cram a slot sounds chipmunked and unnatural. Length
matching happens upstream by rewriting the translation shorter (translate.py
的字数预算 + ``condense`` 的 AI 精简). Here we synthesize once at natural speed
and only flag the slot relationship:

    natural   TTS output fits the slot (within tolerance) → keep it
    overflow  output ran longer than the slot → kept FULL (never clipped),
              flagged so the UI prompts the user to shorten the translation

The export layer does the final mix/placement.
"""

from __future__ import annotations

import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Callable, Protocol

from services.billing_client import CREDITS_PER_RMB, HoldHandle, rmb_to_credits
from services.tts_service.tts_service import TtsResult

from .casting import ResolvedVoice
from .types import DialogueLine, DubbingAudio, DubbingLang

logger = logging.getLogger(__name__)

# Treat a line as "fitting" if it's within this fraction of its slot —
# dialogue lines have small gaps so a little overflow is harmless.
FIT_TOLERANCE = 1.10


class DubbingBusyError(RuntimeError):
    """同一 (project, lang) 已有合成在跑 —— 重入会互删文件 + 双份扣费，路由转 409。"""


# TTS 配音的厂商成本估算（¥/千字，**按 provider**）。hold 按它估、settle 按它记
# vendor_cost_rmb；markup 由 rmb_to_credits 统一加（用户套餐的加价率，未知时按免费档默认）。这也是
# ``/dubbing/pricing`` 报价端点的数据源——前端 CTA 上的积分预估读它。
# 费率现统一走 services.pricing_client(读 admin price_entries + 集中回退),
# 不再在此/前端硬编码;改 admin 定价表(service_kind=popcut_dubbing)即生效。
DUBBING_MODEL_BY_PROVIDER = {
    "volcengine": "volcengine-tts-v3",
    "gemini": "gemini-tts",
}


def vendor_rmb_per_1k(provider: str) -> float:
    """该 provider 的厂商成本（¥/千字）。未知 provider 按火山兜底。"""
    from services.pricing_client import get_pricing_client
    model = DUBBING_MODEL_BY_PROVIDER.get(provider, DUBBING_MODEL_BY_PROVIDER["volcengine"])
    return get_pricing_client().per_1k_chars_rmb("popcut_dubbing", provider, model)

# 逐句 TTS 的并发 worker 数。每句是独立 HTTP 合成调用（requests.post，无共享
# Session），3 路并发对火山/relay 都很保守，长剧集整片合成耗时 ≈ 串行的 1/3。
TTS_MAX_WORKERS = 3


class TtsV1Like(Protocol):
    def synthesize(
        self,
        *,
        text: str,
        voice_type: str,
        out_dir: Path,
        basename: str,
        speed_ratio: float = 1.0,
        cluster: str | None = None,
    ) -> TtsResult: ...


class BillingLike(Protocol):
    def hold(
        self, *, ref_id: str, estimated_credits: int,
        meta: dict[str, object] | None = ..., reason: str = ...,
    ) -> HoldHandle: ...
    def settle(
        self, handle: HoldHandle, *, actual_credits: int,
        meta: dict[str, object] | None = ..., reason: str = ...,
    ) -> int: ...
    def release(self, handle: HoldHandle, *, reason: str = ...) -> int: ...


ResolveVoiceFn = Callable[[DialogueLine], ResolvedVoice]
ProgressFn = Callable[[float, str], None]


def _fit_one(
    *,
    tts: TtsV1Like,
    text: str,
    voice: ResolvedVoice,
    slot_ms: int,
    out_dir: Path,
    basename: str,
) -> tuple[TtsResult, str]:
    """Synthesize ``text`` at natural speed; classify vs ``slot_ms``.

    Returns (result, fit_method). 不变速、不裁剪：超时长只标 ``overflow``，靠
    用户去精简译文，音频始终是完整自然语速的。
    """
    base_rate = voice.speech_rate if voice.speech_rate > 0 else 1.0
    result = tts.synthesize(
        text=text, voice_type=voice.voice_type, out_dir=out_dir,
        basename=basename, speed_ratio=base_rate,
    )
    dur = int(result["duration_ms"])
    method = "natural" if (slot_ms <= 0 or dur <= slot_ms * FIT_TOLERANCE) else "overflow"
    return result, method


def synthesize_lines(
    *,
    tts: TtsV1Like,
    lines: list[DialogueLine],
    target_lang: DubbingLang,
    resolve_voice: ResolveVoiceFn,
    out_dir: Path,
    project_id: str = "",
    billing: BillingLike | None = None,
    progress_cb: ProgressFn | None = None,
    provider: str = "volcengine",
    model: str = "volcengine-tts-v1",
    shot_labels: dict[str, str] | None = None,
    prune: bool = False,
    out_dir_for: "Callable[[DialogueLine], Path] | None" = None,
) -> list[DialogueLine]:
    """Synthesize ``line.audio[target_lang]`` for every line. Mutates + returns lines.

    Billing follows the established hold→settle/release pattern. Per-line TTS
    failures abort the run (and release the hold) so the user isn't charged
    for a partial dub.

    ``shot_labels`` maps ``shot_id`` → 分镜视频文件名词干（如
    ``storyboard_2_9102``），让配音文件名与对应分镜文件名对齐，便于人工核对。
    每个分镜内的多句按出现顺序编号 ``_l{idx}``，文件名形如
    ``storyboard_2_9102_l0_ru.mp3``。无 label 时回落到 ``{line.id}_{lang}``。

    **防堆积清理**（out_dir 是单语言/单集目录，里面只该有这次该有的文件）：
      • 逐分镜覆盖：每个被这次合成触及的分镜，**全部成功后**删掉该分镜同语言这次
        没重写的旧文件（``{label}_l*_{lang}.*``），避免「上次 3 句这次 2 句」留孤儿。
        删除推迟到成功提交点——中途失败不动旧文件，前端工程里引用的旧音频不悬空
        （同名文件被 TTS 覆盖写属正常重配，不算丢失）。
      • ``prune=True``（整片「生成配音」用）：全部成功写完后，把目录里**这次没写的
        任何文件**也删掉——清掉删句 / 重抽后不再存在的分镜遗留的孤儿。per-shot
        「配音本镜」/ 单句重配传 ``prune=False``，只覆盖自己那几句、不动别人。

    ``out_dir_for``：可选，按 line 决定写入目录（用于「全部集」模式把每句落到它所属
    集的 ``dubbing/<lang>/ep_<集号>/`` 子目录，而非全堆 ``all/``）。不给则全用 ``out_dir``。
    清旧 / prune 都按「实际写入的各个目录」逐目录进行。
    """
    n = len(lines)
    resolve_dir: "Callable[[DialogueLine], Path]" = out_dir_for or (lambda _ln: out_dir)
    written: set[Path] = set()              # 这次实际写出的完整路径（含 .srt）
    shots_touched: set[tuple[Path, str]] = set()  # 这次触及的 (目录, 分镜 label) —— 成功后清旧
    dirs_touched: set[Path] = set()         # 这次写过的所有目录（prune 逐目录清孤儿）

    # 每个分镜内台词的出现序号 → 文件名 _l{idx}（与分镜文件名对应、稳定）。
    line_seq: dict[str, int] = {}
    _shot_counter: dict[str, int] = {}
    for ln in lines:
        idx = _shot_counter.get(ln.shot_id, 0)
        line_seq[ln.id] = idx
        _shot_counter[ln.shot_id] = idx + 1

    def _basename(line: DialogueLine) -> str:
        label = (shot_labels or {}).get(line.shot_id, "").strip()
        if label:
            return f"{label}_l{line_seq.get(line.id, 0)}_{target_lang}"
        return f"{line.id}_{target_lang}"

    def _emit(frac: float, label: str) -> None:
        if progress_cb is not None:
            progress_cb(frac, label)

    total_chars = sum(len(ln.translations.get(target_lang, ln.source_text)) for ln in lines)
    vendor_rmb = (total_chars / 1000.0) * vendor_rmb_per_1k(provider)
    handle: HoldHandle | None = None
    if billing is not None and total_chars > 0:
        handle = billing.hold(
            ref_id=f"popcut_dubbing:{project_id}:{target_lang}:{int(time.time())}",
            estimated_credits=max(1, rmb_to_credits(vendor_rmb)),
            meta={
                "service_kind": "popcut_dubbing",
                "module": "dubbing",
                "provider": provider,
                "model": model,
                "chars": total_chars,
                "line_count": n,
                "target_lang": target_lang,
                "project_id": project_id,
            },
            reason=f"短剧配音 · {target_lang} · {n} 句",
        )

    try:
        # 预处理（主线程串行）：目录创建 / 触及记录 / 待合成清单。worker 只做 TTS。
        todo: list[tuple[DialogueLine, str, Path]] = []
        for line in lines:
            text = (line.translations.get(target_lang) or line.source_text).strip()
            if not text:
                continue
            d = resolve_dir(line)
            d.mkdir(parents=True, exist_ok=True)
            dirs_touched.add(d)
            # 记录触及的分镜——旧文件的删除推迟到全部成功后（见循环后），中途失败
            # 不删任何旧产物，前端工程引用的旧音频不会悬空。
            label = (shot_labels or {}).get(line.shot_id, "").strip()
            if label:
                shots_touched.add((d, label))
            todo.append((line, text, d))

        state_lock = threading.Lock()
        done_count = 0

        def _synth_one(item: tuple[DialogueLine, str, Path]) -> None:
            nonlocal done_count
            line, text, d = item
            voice = resolve_voice(line)
            slot_ms = max(0, line.end_ms - line.start_ms)
            result, method = _fit_one(
                tts=tts, text=text, voice=voice, slot_ms=slot_ms,
                out_dir=d, basename=_basename(line),
            )
            # 每句写各自的 line.audio（无共享对象）；written/进度计数加锁。
            line.audio[target_lang] = DubbingAudio(
                path=result["audio_path"],
                duration_ms=int(result["duration_ms"]),
                fit_method=method,  # type: ignore[arg-type]
                speaker_id_used=voice.voice_type,
            )
            with state_lock:
                written.add(Path(result["audio_path"]))
                if result.get("caption_path"):
                    written.add(Path(result["caption_path"]))
                done_count += 1
                _emit(done_count / max(1, len(todo)), f"配音合成 {done_count}/{len(todo)}")

        workers = min(TTS_MAX_WORKERS, max(1, len(todo)))
        if workers <= 1:
            for item in todo:
                _synth_one(item)
        else:
            # 有界并发：首个失败立刻取消未启动的任务并整体 abort（保持「单句失败
            # 全程放弃 + release hold」语义，不让用户为残缺配音付费）。
            with ThreadPoolExecutor(max_workers=workers) as pool:
                futures = [pool.submit(_synth_one, item) for item in todo]
                try:
                    for fut in as_completed(futures):
                        exc0 = fut.exception()
                        if exc0 is not None:
                            raise exc0
                except BaseException:
                    for f in futures:
                        f.cancel()
                    raise
    except Exception as exc:
        if billing is not None and handle is not None:
            try:
                billing.release(handle, reason=str(exc)[:200])
            except Exception as rel_exc:  # noqa: BLE001
                logger.warning("[dubbing/synth] billing release failed: %s", rel_exc)
        raise

    # 成功提交点 —— 到这里全部句子都已写出，才开始删旧（失败已 raise，不会走到）：
    # ① 触及的每个分镜：删同语言这次没重写的旧文件（句数变少不留孤儿）。
    for d, label in shots_touched:
        for old in d.glob(f"{label}_l*_{target_lang}.*"):
            if old not in written:
                old.unlink(missing_ok=True)
    # ② prune（整片「生成配音」）：这次写过的每个目录里、本次没写的文件（被删句 /
    # 重抽后消失的分镜遗留）全删。
    if prune:
        for d in dirs_touched:
            for p in d.iterdir():
                if p.is_file() and p not in written:
                    p.unlink(missing_ok=True)

    if billing is not None and handle is not None:
        try:
            # settle meta 必须带财务拆解（admin-panel 对账约定）：Finance 页直接用
            # vendor_cost_rmb / markup_rmb / markup_percent 算 P&L，不 join 价格表。
            charged_rmb = handle.held_credits / CREDITS_PER_RMB
            billing.settle(
                handle, actual_credits=handle.held_credits,
                meta={
                    "line_count": n, "chars": total_chars, "target_lang": target_lang,
                    "provider": provider, "model": model,
                    "vendor_cost_rmb": round(vendor_rmb, 4),
                    "markup_rmb": round(charged_rmb - vendor_rmb, 4),
                    "markup_percent": (
                        round((charged_rmb / vendor_rmb - 1.0) * 100.0, 1)
                        if vendor_rmb > 0 else 0.0
                    ),
                },
            )
        except Exception as exc:  # noqa: BLE001 — admin reconciles later
            logger.warning("[dubbing/synth] billing settle failed: %s", exc)
    return lines
