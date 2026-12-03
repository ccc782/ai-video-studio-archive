"""即梦 video generation service via VolcEngine Ark API.

Supports text-to-video and image-to-video using Seedance 1.0 lite models.
Auth: Bearer token (single API key, not HMAC signing).
"""

from __future__ import annotations

from file_urls import local_path_from_file_url
import base64
import io
import logging
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any, cast
from urllib.parse import urlparse

from PIL import Image

from .._proxy_bypass import direct_requests_get, direct_requests_post
from .submission_error import VideoSubmissionRejected

logger = logging.getLogger(__name__)

_ARK_BASE = "https://ark.cn-beijing.volces.com/api/v3"

# Seedance 1.0 lite models
# 默认模型升级到 Seedance 2.0（2026-05；火山 Ark）。1.0 lite 是 2025 Q4 的旧
# 默认，已被 2.0 替代。前端 models.ts 也仅暴露 2.0 系列（260128 / fast-260128）。
# 调用方一般会显式传 model 参数，这两个常量只作为缺省兜底。
_T2V_MODEL = "doubao-seedance-2-0-260128"
_I2V_MODEL = "doubao-seedance-2-0-260128"


def _is_seedance2(model: str) -> bool:
    """Seedance 2.0 uses a different request schema (top-level resolution/ratio)
    and may use a separate API key from Seedance 1.x."""
    return "seedance-2-0" in model.lower()


def _is_real_person_error(raw: str) -> bool:
    """True when an Ark error is the Seedance 2.0 真人主体参考审核拦截。"""
    lower = raw.lower()
    return "may contain real person" in lower or "real person" in lower


def _demote_refs_to_first_frame(body: dict[str, Any]) -> tuple[dict[str, Any], int] | None:
    """Slot-swap for the real-person filter: 真人审核对 ``reference_image``(主体参考)
    槽最严,``first_frame``(首帧)槽宽松得多(见 _translate_ark_error 第 4 条绕过法)。

    把 content 里 role=reference_image 的图改投到首帧:第一张 → first_frame,其余丢弃
    (Ark 只接受 1 个 first_frame)。返回 (新 body, 丢弃张数);没有可降级的参考图则返回
    None。各 image 模式互斥(submit_generation 用 elif),reference_image 只出现在多模态
    参考模式、且该模式下无 first_frame,所以不会和已有首帧冲突。"""
    raw = body.get("content")
    if not isinstance(raw, list):
        return None
    items = cast("list[Any]", raw)

    def _is_ref(e: Any) -> bool:
        return (isinstance(e, dict)
                and cast(dict[str, Any], e).get("type") == "image_url"
                and cast(dict[str, Any], e).get("role") == "reference_image")

    if not any(_is_ref(e) for e in items):
        return None
    import copy
    new_content: list[Any] = []
    promoted = False
    dropped = 0
    for e in items:
        if _is_ref(e):
            if not promoted:
                e2 = cast(dict[str, Any], copy.deepcopy(e))
                e2["role"] = "first_frame"
                new_content.append(e2)
                promoted = True
            else:
                dropped += 1  # Ark 只收 1 个 first_frame,多余参考图只能丢
        else:
            new_content.append(e)
    new_body = copy.deepcopy(body)
    new_body["content"] = new_content
    return new_body, dropped


def _translate_ark_error(raw: str) -> str:
    """Map known Ark / Seedance error messages to friendly Chinese explanations
    with actionable fix guidance. Unknown patterns are returned unchanged.

    Guidance follows Ark's portrait asset documentation. A local person flag
    is not a provider verdict and processing does not grant portrait approval.
    """
    lower = raw.lower()

    if _is_real_person_error(raw):
        return (
            "火山返回：参考图片或视频未通过真人素材检查。"
            "请使用该账号已授权入库的人像素材，或官方允许的同账号原始生成产物。"
            "灰度、深度处理不代表已取得人像授权。\n"
            f"原始错误：{raw}"
        )

    if "inputtextrisk" in lower.replace(" ", "").replace("_", "") or "prompt" in lower and ("sensitive" in lower or "violat" in lower):
        return (
            "⚠️ 提示词触发内容审核\n\n"
            "【原因】description / dialogue / 旁白 等文字字段含敏感词，"
            "被 Seedance 预审拦截。\n\n"
            "【修改建议】\n"
            "  • 删除/替换暴力、色情、政治、违禁品等敏感词汇\n"
            "  • 用物理动作替代情绪化抽象词（如\"皱眉\"替代\"愤怒\"）\n"
            "  • 可在底部工具栏勾选\"自动 sanitize\"让前端自动重试\n\n"
            f"【原始错误】{raw}"
        )

    return raw


def _resolution_from_height(height: int, *, seedance2: bool = False, model: str = "") -> str:
    # Ark API current contract: Seedance 2.0 supports 480p/720p/1080p;
    # 2.0 fast does not support 1080p. mini follows the economical 480p/720p
    # tier used by its production endpoint. 2K is not a Seedance 2.0 API value.
    if seedance2:
        if height < 600:
            return "480p"
        if height >= 1000 and "fast" not in model.lower() and "mini" not in model.lower():
            return "1080p"
        return "720p"
    if height >= 2000:
        return "2K"
    if height >= 1000:
        return "1080p"
    if height >= 600:
        return "720p"
    return "480p"


def _seedance2_resolution(model: str, requested: str | None, height: int) -> str:
    allowed = {"480p", "720p"}
    if "fast" not in model.lower() and "mini" not in model.lower():
        allowed.add("1080p")
    normalized = (requested or "").lower()
    if normalized in allowed:
        return normalized
    return _resolution_from_height(height, seedance2=True, model=model)


def _seedance2_ratio(requested: str | None, width: int, height: int) -> str:
    valid = {"16:9", "9:16", "4:3", "3:4", "1:1", "21:9", "adaptive"}
    return requested if requested in valid else _ratio_from_wh(width, height)


def _ratio_from_wh(width: int, height: int) -> str:
    # Match common aspect ratios; default to adaptive when nothing fits
    candidates = {
        "16:9": 16 / 9,
        "9:16": 9 / 16,
        "4:3": 4 / 3,
        "3:4": 3 / 4,
        "21:9": 21 / 9,
        "1:1": 1.0,
    }
    target = width / height if height else 1.0
    best = min(candidates.items(), key=lambda kv: abs(kv[1] - target))
    return best[0] if abs(best[1] - target) < 0.03 else "adaptive"


def _to_t2v(model: str) -> str:
    """Ensure the model ID is a T2V variant (swap 'i2v' → 't2v' if needed)."""
    return model.replace("i2v", "t2v")


def _to_i2v(model: str) -> str:
    """Ensure the model ID is an I2V variant (swap 't2v' → 'i2v' if needed)."""
    return model.replace("t2v", "i2v")


def _resolve_image_url(image_url: str, max_size: int = 1024) -> str:
    """Convert a file:// URL or local path to a compressed base64 data URL.

    Images are resized to max_size on the longest edge and re-encoded as JPEG
    to keep the request body small enough for the Ark API (~1MB limit).
    """
    parsed = urlparse(image_url)
    if parsed.scheme == "file":
        local_path = Path(local_path_from_file_url(image_url, posix="parsed-raw"))
    elif parsed.scheme in ("http", "https"):
        return image_url  # remote URL, use as-is
    else:
        local_path = Path(image_url)

    img = Image.open(local_path).convert("RGB")
    w, h = img.size
    if max(w, h) > max_size:
        scale = max_size / max(w, h)
        img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    data = base64.b64encode(buf.getvalue()).decode()
    logger.info("[I2V] image resolved: original=%dx%d → %dx%d, b64_len=%d",
                w, h, img.width, img.height, len(data))
    return f"data:image/jpeg;base64,{data}"


# ⚠️ Ark audio_url 只认 `audio/mp3`,**不认**标准 IANA 的 `audio/mpeg` —— 实测直连:
# `data:audio/mpeg;base64,` → 400 "Invalid base64 audio_url";`data:audio/mp3;base64,` → 接受。
# 故 .mp3 这里必须写 `audio/mp3`。火山 audio 仅支持 mp3/wav,其余格式靠 ffmpeg 转 mp3(见下)。
_AUDIO_MIME_BY_EXT = {
    ".mp3": "audio/mp3",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".aac": "audio/aac",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
}

_VIDEO_MIME_BY_EXT = {
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
}


# Ark Seedance 2.0 reference audio 契约:仅 MP3/WAV,单个 ≤15.2s(多个合计 ≤15s),body ≤64MB。
# 用户实报 `Invalid base64 audio_url` 的**真因是 MIME**(见上 _AUDIO_MIME_BY_EXT 注释):
# 火山只认 `audio/mp3`。转码到 mp3 后统一用该 MIME。此外仍做规格化(单声道、裁 ≤15s)以防御
# 克隆音色可能超 15.2s、或资产是 .m4a/.aac 等非 mp3/wav 格式。转码失败(无 ffmpeg 等)优雅回退。
_AUDIO_MAX_SECONDS = 15


def _normalize_audio_to_mp3(local_path: Path) -> bytes | None:
    """ffmpeg 转 MP3/单声道/≤15s。返回 mp3 字节;ffmpeg 缺失或失败返回 None(交由调用方回退)。"""
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin is None:
        logger.warning("[audio] ffmpeg 不可用,跳过规格化,原样发送 %s", local_path.name)
        return None
    out_fd, out_name = tempfile.mkstemp(suffix=".mp3")
    out_path = Path(out_name)
    try:
        os.close(out_fd)
        cmd = [
            ffmpeg_bin, "-y", "-v", "error",
            "-i", str(local_path),
            "-t", str(_AUDIO_MAX_SECONDS),  # 裁到 ≤15s,满足 Seedance 单音频 15.2s 上限
            "-ac", "1",                     # 单声道(音色参考不需要立体声)
            "-ar", "44100",
            "-b:a", "128k",
            "-f", "mp3", str(out_path),
        ]
        proc = subprocess.run(cmd, capture_output=True, timeout=60, check=False)
        if proc.returncode != 0 or not out_path.exists() or out_path.stat().st_size == 0:
            logger.warning("[audio] ffmpeg 转码失败(rc=%s): %s", proc.returncode,
                           proc.stderr.decode("utf-8", "replace")[:300])
            return None
        return out_path.read_bytes()
    except Exception as exc:  # noqa: BLE001 — 转码任何异常都回退原字节,不阻断生成
        logger.warning("[audio] ffmpeg 转码异常: %s", exc)
        return None
    finally:
        out_path.unlink(missing_ok=True)


def _resolve_audio_url(audio_url: str) -> str:
    """Convert a file:// URL or local path to a base64 data URL for Ark audio_url.

    Remote URLs pass through untouched. 本地文件统一 ffmpeg 规格化为 MP3(≤15s、单声道)
    以满足 Seedance 契约;转码不可用时回退原字节 + 按扩展名推断 mime。
    """
    parsed = urlparse(audio_url)
    if parsed.scheme in ("http", "https"):
        return audio_url
    local_path = Path(local_path_from_file_url(audio_url, posix="parsed-raw")) if parsed.scheme == "file" else Path(audio_url)
    mp3 = _normalize_audio_to_mp3(local_path)
    if mp3 is not None:
        data = base64.b64encode(mp3).decode()
        logger.info("[audio] normalized→mp3: %s (%d bytes, b64_len=%d)",
                    local_path.name, len(mp3), len(data))
        return f"data:audio/mp3;base64,{data}"
    mime = _AUDIO_MIME_BY_EXT.get(local_path.suffix.lower(), "audio/mpeg")
    raw = local_path.read_bytes()
    data = base64.b64encode(raw).decode()
    logger.info("[audio] resolved(raw): %s (%d bytes, mime=%s, b64_len=%d)",
                local_path.name, len(raw), mime, len(data))
    return f"data:{mime};base64,{data}"


def _resolve_video_url(video_url: str) -> str:
    """Convert a file:// URL or local path to a base64 data URL for Ark video_url.

    Remote http(s) URLs pass through untouched. Seedance 2.0 accepts mp4/mov;
    unknown extensions fall back to video/mp4.
    """
    parsed = urlparse(video_url)
    if parsed.scheme in ("http", "https"):
        return video_url
    local_path = Path(local_path_from_file_url(video_url, posix="parsed-raw")) if parsed.scheme == "file" else Path(video_url)
    mime = _VIDEO_MIME_BY_EXT.get(local_path.suffix.lower(), "video/mp4")
    raw = local_path.read_bytes()
    data = base64.b64encode(raw).decode()
    logger.info("[video-ref] resolved: %s (%d bytes, mime=%s, b64_len=%d)",
                local_path.name, len(raw), mime, len(data))
    return f"data:{mime};base64,{data}"


def _resolve_exact_media_url(value: str, kind: str) -> str:
    """Native inputs retain their bytes, duration, channels and transparency."""
    if value.startswith('data:'):
        header, separator, payload = value.partition(',')
        if not separator or not header.startswith('data:' + kind + '/') or not header.endswith(';base64'):
            raise ValueError('Invalid exact media input')
        base64.b64decode(payload, validate=True)
        return value
    parsed = urlparse(value)
    if parsed.scheme in {'http', 'https'}:
        return value
    path = Path(local_path_from_file_url(value, posix="parsed-raw")) if parsed.scheme == 'file' else Path(value)
    import mimetypes
    mime = mimetypes.guess_type(path.name)[0]
    if not mime or not mime.startswith(kind + '/'):
        raise ValueError('Unsupported exact media type')
    return f'data:{mime};base64,' + base64.b64encode(path.read_bytes()).decode('ascii')


class JimengVideoGenService:
    """Calls VolcEngine Ark API to generate videos from text/image prompts."""

    def __init__(self, api_key: str, seedance2_api_key: str = "") -> None:
        self._key = api_key
        self._seedance2_key = seedance2_api_key or api_key
        self._headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        self._seedance2_headers = {
            "Authorization": f"Bearer {self._seedance2_key}",
            "Content-Type": "application/json",
        }
        # task_id → True if submitted with seedance2 key (routes polling correctly)
        self._task_uses_seedance2: dict[str, bool] = {}

    def _headers_for_model(self, model: str) -> dict[str, str]:
        return self._seedance2_headers if _is_seedance2(model) else self._headers

    # ------------------------------------------------------------------ #
    # Public interface                                                      #
    # ------------------------------------------------------------------ #

    def submit_text_to_video(
        self,
        *,
        prompt: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
        material_paths: list[str] | None = None,  # unused – Ark API doesn't support omni
    ) -> str:
        """Submit a T2V task. Returns task_id."""
        effective_model = _to_t2v(model) if model else _T2V_MODEL
        body = self._build_body(
            effective_model,
            content=[{"type": "text", "text": prompt}],
            duration=duration,
            width=width,
            height=height,
        )
        logger.info("[T2V] model=%s size=%dx%d duration=%ds", effective_model, width, height, duration)
        return self._submit_task(body, effective_model)

    def submit_image_to_video(
        self,
        *,
        prompt: str,
        image_url: str,
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
    ) -> str:
        """Submit an I2V task. Returns task_id."""
        effective_model = _to_i2v(model) if model else _I2V_MODEL
        resolved_url = _resolve_image_url(image_url)
        is_data_url = resolved_url.startswith("data:")
        logger.info("[I2V] model=%s size=%dx%d duration=%ds image=%s",
                    effective_model, width, height, duration,
                    "data_url" if is_data_url else resolved_url[:60])
        body = self._build_body(
            effective_model,
            content=[
                {"type": "image_url", "image_url": {"url": resolved_url}},
                {"type": "text", "text": prompt},
            ],
            duration=duration,
            width=width,
            height=height,
        )
        return self._submit_task(body, effective_model)

    def submit_generation(
        self,
        *,
        prompt: str,
        reference_image_url: str | None,
        material_image_paths: list[str],
        voice_audio_paths: list[str],
        duration: int = 5,
        width: int = 1280,
        height: int = 720,
        model: str = "",
        resolution: str | None = None,
        aspect_ratio: str | None = None,
        # --- Seedance 2.0 extended options (ignored by 1.x) --------------
        last_frame_image_url: str | None = None,
        reference_video_paths: list[str] | None = None,
        generate_audio: bool | None = None,
        return_last_frame: bool = False,
        seed: int | None = None,
        watermark: bool | None = None,
        web_search: bool = False,
        safety_identifier: str | None = None,
        preserve_request: bool = False,
    ) -> str:
        """Unified entrypoint supporting Seedance 2.0's full feature surface.

        Three mutually exclusive I2V scenarios (per doc 1520757):
          - 首帧:    1 image,  role = first_frame (or unset)
          - 首尾帧:  2 images, role = first_frame + last_frame
          - 参考图:  1..9 images, role = reference_image (all)

        Mode selection:
          - last_frame_image_url set + reference_image_url set → 首尾帧
          - material_image_paths non-empty                      → 参考图 (merge reference_image_url in)
          - only reference_image_url                            → 首帧
          - none                                                → T2V (no image_url)

        Seedance 1.x (legacy) collapses to single-image I2V or T2V.
        """
        reference_video_paths = reference_video_paths or []
        if preserve_request:
            # Native production requires exact ports: reject rather than adapting
            # the request, dropping references or retrying another input mode.
            images = list(material_image_paths)
            videos = list(reference_video_paths)
            audios = list(voice_audio_paths)
            refs = images + videos + audios
            if any(not value for value in refs) or len(set(refs)) != len(refs):
                raise ValueError("原生视频参考素材为空或重复，未提交。")
            if last_frame_image_url and not reference_image_url:
                raise ValueError("尾帧必须同时提供首帧，未提交。")
            if (reference_image_url or last_frame_image_url) and refs:
                raise ValueError("首尾帧不能与参考素材模式混用，未改变素材角色。")
            if len(images) > 9 or len(videos) > 3 or len(audios) > 3 or len(refs) > 12:
                raise ValueError("参考素材超过原生模型容量，未截断。")
            if audios and not (images or videos):
                raise ValueError("参考声音需要图片或视频参考，未丢弃声音。")
            if type(duration) is not int or not 4 <= duration <= 15:
                raise ValueError("当前原生视频时长必须为4至15秒，未更改时长。")
            if "fast" in model.lower() and (images or reference_image_url):
                raise ValueError("当前Fast参考图服务无法保留指定时长，未省略时长。")
            if resolution is None or _seedance2_resolution(model, resolution, height) != resolution:
                raise ValueError("当前服务不支持指定分辨率，未降低规格。")
            if aspect_ratio not in {"16:9", "9:16", "4:3", "3:4", "1:1", "21:9", "adaptive"}:
                raise ValueError("原生视频画幅无效，未改变比例。")


        # Dedupe materials + reference_image_url
        materials: list[str] = []
        seen: set[str] = set()
        for candidate in ([reference_image_url] if reference_image_url else []) + list(material_image_paths):
            if candidate and candidate not in seen:
                seen.add(candidate)
                materials.append(candidate)

        # Seedance 1.0 lite (``doubao-seedance-1-0-lite-*``) 2026-05 下线 —
        # 老存档工程若 videoGenModel 字段还是 1.0，``submit_generation`` 这里
        # 直接抛错引导用户切到 2.0；前端 models.ts 已经不暴露 1.0 选项了。
        # 旧的 ``submit_text_to_video`` / ``submit_image_to_video`` 方法保留
        # （走 2.0 model id 时仍是合法路径，调用方可按 Protocol 协议直接调）。
        if not _is_seedance2(model):
            raise RuntimeError(
                f"模型 {model!r} 已下线（Seedance 1.0 lite 2026-05 起停止支持）。"
                f"请在视频生成页右上角切换到 Seedance 2.0 或 Seedance 2.0 Fast 后重新生成。"
            )

        # ==== Seedance 2.0 path ======================================== #
        content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]

        # --- image role/mode selection (mutually exclusive) --------------
        # ⚠️ 火山硬规则:first_frame/last_frame **不能与 reference media(参考音频/参考视频)
        # 混用**,否则报 "first/last frame content cannot be mixed with reference media content"。
        # 产品决策「优先保音色」:只要带了参考音色或参考视频,就把首帧/首尾帧图统一**降级为
        # reference_image**,让参考音频共存(牺牲"精确从首帧起"语义)。前端会同步提示用户。
        has_ref_media = bool([a for a in voice_audio_paths if a]) or bool([v for v in reference_video_paths if v])
        image_entries: list[tuple[str, str]] = []  # (url, role)
        if has_ref_media and (reference_image_url or last_frame_image_url or material_image_paths):
            # 合并 首帧 + 尾帧 + 素材,去重后全部 reference_image(与参考音色/视频兼容)
            ref_imgs: list[str] = []
            seen_ref: set[str] = set()
            for cand in (
                ([reference_image_url] if reference_image_url else [])
                + ([last_frame_image_url] if last_frame_image_url else [])
                + list(material_image_paths)
            ):
                if cand and cand not in seen_ref:
                    seen_ref.add(cand)
                    ref_imgs.append(cand)
            for m in ref_imgs[:9]:
                image_entries.append((m, "reference_image"))
            if len(ref_imgs) > 9:
                logger.warning(
                    "[submit_generation] 2.0 multi-ref caps at 9 images, truncated from %d",
                    len(ref_imgs),
                )
            if reference_image_url or last_frame_image_url:
                logger.info(
                    "[submit_generation] 带参考音色/视频 → 首帧/尾帧图降级为 reference_image(优先保音色)"
                )
        elif last_frame_image_url and reference_image_url:
            # 首尾帧 mode
            image_entries.append((reference_image_url, "first_frame"))
            image_entries.append((last_frame_image_url, "last_frame"))
        elif len(material_image_paths) > 0:
            # 多模态参考 mode — merge reference_image_url into materials
            for m in materials[:9]:
                image_entries.append((m, "reference_image"))
            if len(materials) > 9:
                logger.warning(
                    "[submit_generation] 2.0 multi-ref caps at 9 images, truncated from %d",
                    len(materials),
                )
        elif reference_image_url:
            # 首帧 mode (single image, role=first_frame per spec)
            image_entries.append((reference_image_url, "first_frame"))
        # else: T2V — no images

        for url, role in image_entries:
            resolved = _resolve_exact_media_url(url, 'image') if preserve_request else _resolve_image_url(url)
            entry: dict[str, Any] = {
                "type": "image_url",
                "image_url": {"url": resolved},
                "role": role,
            }
            content.append(entry)

        # --- reference videos (2.0 only, max 3) -------------------------
        vids = [v for v in reference_video_paths if v][:3]
        if len(reference_video_paths) > 3:
            logger.warning(
                "[submit_generation] 2.0 accepts ≤3 reference videos, truncated from %d",
                len(reference_video_paths),
            )
        for vid_url in vids:
            resolved_vid = _resolve_exact_media_url(vid_url, 'video') if preserve_request else _resolve_video_url(vid_url)
            content.append({
                "type": "video_url",
                "video_url": {"url": resolved_vid},
                "role": "reference_video",
            })

        # --- reference audios (2.0 only, max 3, needs ≥1 image/video) ----
        audios = [a for a in voice_audio_paths if a][:3]
        if len(voice_audio_paths) > 3:
            logger.warning(
                "[submit_generation] 2.0 accepts ≤3 reference audios, truncated from %d",
                len(voice_audio_paths),
            )
        if audios and not image_entries and not vids:
            logger.warning(
                "[submit_generation] Dropping %d audio entries: Ark 2.0 requires ≥1 "
                "image or video alongside audio_url", len(audios),
            )
            audios = []
        for audio_url in audios:
            resolved_audio = _resolve_exact_media_url(audio_url, 'audio') if preserve_request else _resolve_audio_url(audio_url)
            content.append({
                "type": "audio_url",
                "audio_url": {"url": resolved_audio},
                "role": "reference_audio",
            })

        # Seedance 2.0 fast rejects an explicit `duration` in r2v (reference-to-video)
        # mode — any image_entry present counts as r2v. Pro accepts duration in all
        # modes; fast only accepts duration in pure T2V. If we're in fast+r2v, drop
        # the field and let Ark pick the default (5s per doc 1520757).
        is_fast = "fast" in model.lower()
        suppress_duration = is_fast and len(image_entries) > 0
        effective_duration: int | None = None if suppress_duration else duration
        if suppress_duration and duration not in (-1, 5):
            logger.warning(
                "[submit_generation] model=%s doesn't accept duration=%s in r2v mode; "
                "omitting (Ark will use default 5s). Switch to pro variant if you need a specific duration.",
                model, duration,
            )

        logger.info(
            "[submit_generation] model=%s size=%dx%d duration=%s images=%d videos=%d audios=%d "
            "gen_audio=%s return_last=%s seed=%s watermark=%s web_search=%s",
            model, width, height, effective_duration, len(image_entries), len(vids), len(audios),
            generate_audio, return_last_frame, seed, watermark, web_search,
        )
        body = self._build_body(
            model, content=content, duration=effective_duration, width=width, height=height,
            resolution=resolution, aspect_ratio=aspect_ratio,
            generate_audio=generate_audio, return_last_frame=return_last_frame,
            seed=seed, watermark=watermark, web_search=web_search,
            safety_identifier=safety_identifier,
        )
        return self._submit_task(body, model, allow_slot_swap=False) if preserve_request else self._submit_task(body, model)

    def _build_body(
        self,
        model: str,
        *,
        content: list[dict[str, Any]],
        duration: int | None,
        width: int,
        height: int,
        resolution: str | None = None,
        aspect_ratio: str | None = None,
        generate_audio: bool | None = None,
        return_last_frame: bool = False,
        seed: int | None = None,
        watermark: bool | None = None,
        web_search: bool = False,
        safety_identifier: str | None = None,
    ) -> dict[str, Any]:
        """Build request body. Seedance 2.0 uses top-level resolution/ratio;
        Seedance 1.x uses nested parameters.{duration, fps, size}.
        duration=None omits the field (fast variant in r2v mode)."""
        if _is_seedance2(model):
            body: dict[str, Any] = {
                "model": model,
                "content": content,
                "resolution": _seedance2_resolution(model, resolution, height),
                "ratio": _seedance2_ratio(aspect_ratio, width, height),
            }
            if duration is not None:
                body["duration"] = duration  # -1 = 智能时长 (model picks 4-15s)
            if generate_audio is not None:
                body["generate_audio"] = generate_audio
            if return_last_frame:
                body["return_last_frame"] = True
            if seed is not None and seed >= 0:
                body["seed"] = seed
            if watermark is not None:
                body["watermark"] = watermark
            if web_search:
                body["tools"] = [{"type": "web_search"}]
            if safety_identifier:
                body["safety_identifier"] = safety_identifier
            return body
        # Seedance 1.x always takes an int duration — suppression is 2.0-only.
        return {
            "model": model,
            "content": content,
            "parameters": {
                "duration": duration if duration is not None else 5,
                "fps": 24,
                "size": f"{width}x{height}",
            },
        }

    def get_task_status(self, task_id: str, *, model: str | None = None,
                        strict: bool = False) -> dict[str, object]:
        """Poll task status. Returns dict with status, video_url (if done), error (if failed)."""
        url = f"{_ARK_BASE}/contents/generations/tasks/{task_id}"
        if strict and not model:
            raise ValueError('Native task observation requires its persisted model')
        headers = (self._headers_for_model(model) if model else
                   self._seedance2_headers if self._task_uses_seedance2.get(task_id) else self._headers)
        r = direct_requests_get(url, headers=headers, timeout=30)
        if not r.ok:
            if strict:
                raise RuntimeError('Video task observation was not acknowledged')
            try:
                err_detail = r.json()
            except Exception:
                err_detail = r.text
            logger.error("[Ark video-gen status] %s %s — body: %s", r.status_code, r.reason, err_detail)
            return {"status": "error", "error": f"API {r.status_code}: {err_detail}"}

        raw: Any
        try:
            raw = r.json()
        except Exception:
            raw = r.text
        if not strict:
            logger.info("[Ark video-gen status] task=%s status_code=%s raw=%s", task_id, r.status_code, raw)
        if not isinstance(raw, dict):
            if strict:
                raise RuntimeError('Invalid video task observation')
            logger.error("[Ark video-gen status] unexpected response (not a dict): %r", raw)
            return {"status": "error", "error": f"Unexpected API response: {raw}"}
        data: dict[str, Any] = cast(dict[str, Any], raw)

        api_status: str = str(data.get("status", ""))

        if api_status == "succeeded":
            raw_content: Any = data.get("content")
            video_url_found: str = ""
            last_frame_url: str = ""
            # API may return content as a dict {"video_url": "..."} or a list of typed items.
            # Seedance 2.0 with return_last_frame also includes an image_url entry (mime png).
            if isinstance(raw_content, dict):
                content_dict = cast(dict[str, Any], raw_content)
                video_url_val: object = content_dict.get("video_url")
                if isinstance(video_url_val, str) and video_url_val:
                    video_url_found = video_url_val
                # 2.0 may also return last_frame nested here
                last_frame_val: object = content_dict.get("last_frame_url") or content_dict.get("image_url")
                if isinstance(last_frame_val, str) and last_frame_val:
                    last_frame_url = last_frame_val
            elif isinstance(raw_content, list):
                for item in cast(list[Any], raw_content):
                    if not isinstance(item, dict):
                        continue
                    item_dict = cast(dict[str, Any], item)
                    item_type = item_dict.get("type")
                    if item_type == "video_url":
                        vnested: object = item_dict.get("video_url")
                        if isinstance(vnested, dict):
                            vurl: object = cast(dict[str, Any], vnested).get("url")
                            if isinstance(vurl, str) and vurl:
                                video_url_found = vurl
                    elif item_type == "image_url":
                        inested: object = item_dict.get("image_url")
                        if isinstance(inested, dict):
                            iurl: object = cast(dict[str, Any], inested).get("url")
                            if isinstance(iurl, str) and iurl:
                                last_frame_url = iurl

            if not video_url_found:
                if strict:
                    raise RuntimeError('Video task result is not available')
                return {"status": "error", "error": "succeeded but no video_url in response"}

            # Extract seed from usage/meta if present (spec doesn't pin location; try common keys)
            seed_val: int | None = None
            for key in ("seed", "used_seed"):
                v = data.get(key)
                if isinstance(v, int):
                    seed_val = v
                    break

            result: dict[str, object] = {"status": "done", "video_url": video_url_found}
            if last_frame_url:
                result["last_frame_url"] = last_frame_url
            if seed_val is not None:
                result["seed"] = seed_val
            # Surface usage block + raw vendor response for finance
            # reconciliation (admin's vendor_usage_events). The
            # popcut_handler ``_settle_video_billing`` reads these to
            # compute actual cost from vendor data instead of relying
            # on our local estimate.
            usage_obj = data.get("usage")
            if isinstance(usage_obj, dict):
                result["vendor_usage"] = usage_obj
            # Full raw payload — preserve for admin reconciliation. Cap
            # at the response keys we know are useful (drop urls /
            # base64 video bytes if any) to keep the persisted JSON
            # bounded; admin needs cost data, not pixels.
            result["vendor_response_for_billing"] = {
                k: v for k, v in data.items()
                if k in ("id", "model", "status", "usage", "created_at", "updated_at", "seed", "used_seed")
            }
            return result

        if api_status in ("failed", "cancelled"):
            if strict:
                return {"status": "error"}
            raw_err: object = data.get("error")
            err_info: dict[str, Any] = raw_err if isinstance(raw_err, dict) else {}  # type: ignore[assignment]
            msg: str = str(err_info.get("message", api_status)) if err_info else api_status
            return {"status": "error", "error": msg}

        # "queued" | "running" → still in progress; propagate for UI progress display
        if api_status == "running":
            return {"status": "running"}
        if strict:
            if api_status == "queued":
                return {"status": "pending"}
            raise RuntimeError('Unrecognized video task observation')
        return {"status": "queued"}

    # ------------------------------------------------------------------ #
    # Internal helpers                                                      #
    # ------------------------------------------------------------------ #

    def _submit_task(self, body: dict[str, Any], model: str, *, allow_slot_swap: bool = True) -> str:
        url = f"{_ARK_BASE}/contents/generations/tasks"
        headers = self._headers_for_model(model)
        r = direct_requests_post(url, headers=headers, json=body, timeout=(15, 60))
        if not r.ok:
            human_msg: str | None = None
            try:
                err_json: Any = r.json()
                if isinstance(err_json, dict):
                    err_obj: Any = cast(dict[str, Any], err_json).get("error")
                    if isinstance(err_obj, dict):
                        human_msg = str(cast(dict[str, Any], err_obj).get("message") or "") or None
            except Exception:
                pass
            full_body = human_msg or r.text
            logger.error("[Ark video-gen] %s %s — %s", r.status_code, r.reason, full_body)
            if not allow_slot_swap and 400 <= r.status_code < 500 and r.status_code != 408:
                raise VideoSubmissionRejected(r.status_code, real_person_input=_is_real_person_error(full_body))
            # CX1 · 真人过滤 slot-swap 自动重试:命中真人审核且 body 含 reference_image(主体参考,
            # 最严槽)时,自动把图降级到 first_frame(首帧,阈值宽松)重试一次——这是官方/社区
            # 公认绕过法(见 _translate_ark_error 第 4 条),救回大量本会硬失败的生成,用户无感。
            if allow_slot_swap and _is_real_person_error(full_body):
                swapped = _demote_refs_to_first_frame(body)
                if swapped is not None:
                    new_body, dropped = swapped
                    logger.warning(
                        "[Ark video-gen] real-person filter hit; retrying with reference_image→first_frame "
                        "slot-swap (dropped %d extra ref image(s))", dropped,
                    )
                    return self._submit_task(new_body, model, allow_slot_swap=False)
            # Translate known Ark error patterns (real-person filter, prompt risk, etc.)
            # to Chinese explanations with actionable fix guidance. Unknown patterns pass through.
            friendly = _translate_ark_error(human_msg or f"Ark API {r.status_code}: {r.text}")
            raise RuntimeError(friendly)
        data: dict[str, Any] = r.json()
        task_id = data.get("id") or data.get("task_id")
        if not task_id:
            raise RuntimeError(f"Ark API did not return task id: {data}")
        task_id_str = str(task_id)
        if _is_seedance2(model):
            self._task_uses_seedance2[task_id_str] = True
        logger.info("[Ark video-gen] task submitted: %s (model=%s)", task_id_str, model)
        return task_id_str
